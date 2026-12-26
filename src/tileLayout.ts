import type { BoardPoint } from './categoryBoard';
import type { BoardMove } from './useImageIntake';
import { database, commitTransaction } from './libraryDatabase';
import { parentPath } from './stashGeometry';
import { readBoardPreferences } from './categoryBoard';
import { publishAnchors } from './useBoardPreferences';

export type TileMove = BoardMove & { from: BoardPoint };
export type TileLayout = { scope: string | null; images: TileMove[]; folders: TileMove[] };

export function reverseLayout(layout: TileLayout): TileLayout {
  const reverse = ({ id, x, y, from }: TileMove) => ({ id, ...from, from: { x, y } });
  return { scope: layout.scope, images: layout.images.map(reverse), folders: layout.folders.map(reverse) };
}

const stale = () => new Error('The board changed. Reopen the project before moving these items.');
/** Keep the existing two storage formats. A rejected preference write aborts
 * the image transaction. Compensate if the transaction subsequently aborts. */
export async function saveTileLayout(projectId: string, layout: TileLayout) {
  const { scope, images, folders } = layout;
  if ([...images, ...folders].some(move => ![move.x, move.y].every(n => Number.isFinite(n) && n >= 0 && n <= 100000))) {
    throw new Error('Invalid board position');
  }
  const db = await database;
  const tx = db.transaction(['projects', 'categories', 'images'], 'readwrite');
  const key = 'folder-sort-board:' + projectId;
  let rollback: (() => void) | undefined;
  const anchors = Object.fromEntries(folders.map(({ id, x, y }) => [id, { x, y }]));
  try {
    await commitTransaction(tx, async () => {
      const categories = tx.objectStore('categories'), store = tx.objectStore('images');
      const [project, parent, children, records] = await Promise.all([
        tx.objectStore('projects').get(projectId), scope ? categories.get(scope) : undefined,
        Promise.all(folders.map(move => categories.get(move.id))),
        images.length > 64
          ? store.index('byProject').getAll(projectId).then(rows => {
            const byId = new Map(rows.map(row => [row.id, row]));
            return images.map(move => byId.get(move.id));
          })
          : Promise.all(images.map(move => store.get(move.id))),
      ]);
      if (!project || (scope && parent?.projectId !== projectId) ||
        children.some(child => child?.projectId !== projectId ||
          parentPath(child.name).toLocaleLowerCase() !== (parent?.name || '').toLocaleLowerCase())) throw stale();
      const next = records.map((image, i) => {
        const { from, x, y } = images[i];
        if (!image || image.projectId !== projectId || image.categoryId !== scope ||
          (scope === null && image.rootOnBoard === false) || image.placement === 'tray' ||
          image.boardX !== from.x || image.boardY !== from.y) throw stale();
        return { ...image, boardX: x, boardY: y };
      });
      await Promise.all([...next.map(image => store.put(image, image.id)),
        tx.objectStore('projects').put({ ...project, updatedAt: Date.now() }, projectId)]);
      if (!folders.length) return;
      const before = localStorage.getItem(key);
      const prefs = readBoardPreferences(projectId, () => before);
      for (const { id, from } of folders) {
        const saved = prefs.anchors[id];
        if (!saved || saved.x !== from.x || saved.y !== from.y) throw stale();
      }
      const after = JSON.stringify({ ...prefs, anchors: { ...prefs.anchors, ...anchors } });
      localStorage.setItem(key, after);
      rollback = () => {
        if (before && localStorage.getItem(key) === after) localStorage.setItem(key, before);
      };
    });
  } catch (error) {
    rollback?.();
    throw error;
  }
  if (folders.length) publishAnchors(projectId, anchors);
}
