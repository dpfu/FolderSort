import { stashTileGeometry } from './stashGeometry';
import type { BoardPoint } from './categoryBoard';
import { database, commitTransaction } from './libraryDatabase';
import { recoverDuplicatePaths, recoverPath } from './imagePaths';
import { nanoid } from 'nanoid';
import { compareNames } from './sortNames';
import type { ImageMetadata } from './imageAnalysis';
import { compareStashImages, hasGridOverflow, stashGrid } from './stashLayout';

export type ProjectSettingsData = { clipEnabled: boolean };

export function projectClipEnabled(project: Pick<LibraryProject, "settings"> | undefined): boolean {
  return project?.settings?.clipEnabled !== false;
}

export type LibraryProject = {
  id: string;
  name: string;
  createdAt: number;
  updatedAt: number;
  settings?: ProjectSettingsData;
  stashSequence?: number;
  /** Invalidate an import's path snapshot when another writer changes the set. */
  imagePathRevision?: number;
};

export type LibraryImage = ImageMetadata & {
  id: string;
  projectId: string;
  path: string;
  originalPath?: string;
  mime: string;
  size: number;
  addedAt: number;
  categoryId: string | null;
  stashOrder?: number;
  /** Unassigned images wait in the browser when false. Omission preserves legacy Staging boards. */
  rootOnBoard?: boolean;
  // Legacy display fields remain readable; stash boards follow membership.
  placement?: 'board' | 'tray';
  /** Compatibility mirror of categoryId. Never a separate working location. */
  boardScope?: string | null;
  boardX?: number;
  boardY?: number;
};

/** Preserve a folder's own layout; discard coordinates borrowed from another board. */
export function normalizeFolderImage(image: LibraryImage): LibraryImage {
  const categoryId = image.categoryId || null;
  const ownLayout = image.placement !== 'tray' && (image.boardScope === undefined || image.boardScope === categoryId);
  const next = { ...image, categoryId, placement: 'board' as const, boardScope: categoryId };
  if (categoryId) delete next.rootOnBoard;
  if (!ownLayout) { delete next.boardX; delete next.boardY; }
  return next;
}

/** One atomic repair per project. Existing assignments win over old comparison locations. */
async function migrateFolderBoards(projectId: string): Promise<void> {
  const db = await database, key = `folder-boards:v1:${projectId}`;
  if (await db.get('meta', key)) return;
  const tx = db.transaction(['images', 'meta'], 'readwrite');
  await commitTransaction(tx, async () => {
    if (await tx.objectStore('meta').get(key)) return;
    const images = await tx.objectStore('images').index('byProject').getAll(projectId);
    await Promise.all(images.map(image => {
      const next = normalizeFolderImage(image);
      return tx.objectStore('images').put(next, image.id);
    }));
    await tx.objectStore('meta').put('1', key);
  });
}

export type LibraryCategory = {
  id: string;
  projectId: string;
  name: string;
  createdAt: number;
  layoutInitialized?: boolean;
  /** Explicit state: a researcher may deliberately name a folder "Untitled folder". */
  unnamed?: boolean;
  namingPrompted?: boolean;
};

export type IncomingImage = { file: File; path: string };

export function cleanRelativePath(value: string): string {
  const parts = value.replaceAll('\\', '/').split('/').filter((part) => part && part !== '.');
  if (!parts.length || parts.some((part) => part === '..' || part.includes('\0'))) {
    throw new Error('Invalid file path');
  }
  return parts.join('/');
}

const imageTypes = new Map(Object.entries({
  png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif',
  webp: 'image/webp', avif: 'image/avif', svg: 'image/svg+xml',
}));

function imageMime(file: File): string | null {
  if (file.type.startsWith('image/')) return file.type;
  return imageTypes.get(file.name.split('.').pop()!.toLowerCase()) ?? null;
}

export function isImageFile(file: File): boolean {
  return Boolean(imageMime(file));
}

// Record this small preference synchronously before starting its IndexedDB write.
// A reload can interrupt a transaction; replay the unfinished change on startup.
const clipJournalPrefix = 'folder-sort:pending-clip:';
function clearClipJournal(id: string, enabled: boolean) {
  try {
    const key = clipJournalPrefix + id;
    if (localStorage.getItem(key) === String(enabled)) localStorage.removeItem(key);
  } catch { /* IndexedDB remains the saved source when localStorage is unavailable. */ }
}

export async function listProjects(): Promise<LibraryProject[]> {
  const pending: Array<[string, boolean]> = [];
  try {
    for (let index = 0; index < localStorage.length; index++) {
      const key = localStorage.key(index);
      if (!key?.startsWith(clipJournalPrefix)) continue;
      const value = localStorage.getItem(key);
      if (value === 'true' || value === 'false') pending.push([key.slice(clipJournalPrefix.length), value === 'true']);
    }
  } catch { /* Private/storage-restricted contexts can still use IndexedDB. */ }
  const db = await database;
  if (pending.length) {
    const tx = db.transaction('projects', 'readwrite');
    for (const [id, clipEnabled] of pending) {
      const project = await tx.store.get(id);
      if (project) await tx.store.put({ ...project, settings: { ...project.settings, clipEnabled }, updatedAt: Date.now() }, id);
    }
    await tx.done;
    for (const [id, enabled] of pending) clearClipJournal(id, enabled);
  }
  return (await db.getAll('projects')).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function getActiveProjectId(): Promise<string | undefined> {
  return (await (await database).get('meta', 'activeProjectId')) || undefined;
}

export async function setActiveProjectId(id: string): Promise<void> {
  await (await database).put('meta', id, 'activeProjectId');
}

export async function createProject(name: string): Promise<LibraryProject> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Enter a project name');
  const now = Date.now();
  const project: LibraryProject = { id: nanoid(), name: trimmed, createdAt: now, updatedAt: now, settings: { clipEnabled: true } };
  const tx = (await database).transaction(['projects', 'meta'], 'readwrite');
  await commitTransaction(tx, async () => {
    await tx.objectStore('projects').put(project, project.id);
    await tx.objectStore('meta').put(project.id, 'activeProjectId');
  });
  return project;
}

export async function renameProject(id: string, name: string): Promise<LibraryProject> {
  const trimmed = name.trim();
  if (!trimmed) throw new Error('Enter a project name');
  const db = await database;
  const tx = db.transaction('projects', 'readwrite');
  const project = await tx.store.get(id);
  if (!project) { await tx.done; throw new Error('Project not found'); }
  const updated = { ...project, name: trimmed, updatedAt: Date.now() };
  await tx.store.put(updated, id);
  await tx.done;
  return updated;
}

/** Settings live with the project, so switching projects and restoring backups keeps them. */
export async function setProjectClipEnabled(id: string, clipEnabled: boolean): Promise<LibraryProject> {
  try { localStorage.setItem(clipJournalPrefix + id, String(clipEnabled)); } catch { /* Fall back to IndexedDB. */ }
  try {
    const db = await database;
    const tx = db.transaction('projects', 'readwrite');
    const project = await tx.store.get(id);
    if (!project) { await tx.done; throw new Error('Project not found'); }
    const updated: LibraryProject = { ...project, settings: { ...project.settings, clipEnabled }, updatedAt: Date.now() };
    await tx.store.put(updated, id); await tx.done;
    return updated;
  } finally { clearClipJournal(id, clipEnabled); }
}

export async function listImages(projectId: string): Promise<LibraryImage[]> {
  await migrateFolderBoards(projectId);
  const db = await database;
  let images = await db.getAllFromIndex('images', 'byProject', projectId);
  // Older builds could save duplicates locally. Re-read inside the write transaction
  // so a concurrent move or deletion cannot be overwritten by the repair.
  if (new Set(images.map(image => image.path)).size !== images.length) {
    const tx = db.transaction(['images', 'projects'], 'readwrite');
    images = await commitTransaction(tx, async () => {
      const store = tx.objectStore('images');
      const current = await store.index('byProject').getAll(projectId);
      const repaired = recoverDuplicatePaths(current);
      if (repaired !== current) {
        const project = await tx.objectStore('projects').get(projectId);
        if (!project) throw new Error('Project not found');
        await Promise.all(repaired.map((row, i) => row === current[i] ? undefined : store.put(row, row.id)));
        await tx.objectStore('projects').put({ ...project, imagePathRevision: (project.imagePathRevision ?? 0) + 1 }, projectId);
      }
      return repaired;
    });
  }
  // Expose old overflow slots as unplaced. Only opening that board rewrites them.
  return images.map(image => {
    const row = { ...image, categoryId: image.categoryId || null };
    if (hasGridOverflow(row)) { delete row.boardX; delete row.boardY; }
    return row;
  }).sort((a, b) => compareNames(a.path, b.path));
}

export async function listCategories(projectId: string): Promise<LibraryCategory[]> {
  const db = await database;
  const tx = db.transaction('categories', 'readwrite');
  const categories = await tx.store.index('byProject').getAll(projectId);
  const known = new Set(categories.map((category) => category.name.toLocaleLowerCase()));
  // Projects created before Folder Sort may have a nested leaf without its parent records.
  for (const category of [...categories]) {
    const parts = category.name.split('/');
    for (let length = 1; length < parts.length; length++) {
      const name = parts.slice(0, length).join('/');
      if (known.has(name.toLocaleLowerCase())) continue;
      const parent = { id: nanoid(), projectId, name, createdAt: category.createdAt };
      await tx.store.put(parent, parent.id);
      categories.push(parent);
      known.add(name.toLocaleLowerCase());
    }
  }
  await tx.done;
  return categories.sort((a, b) => compareNames(a.name, b.name));
}

/** Fill missing positions; every stash member and explicitly added Staging image is visible. */
export async function prepareStashBoard(projectId: string, stashId: string | null, width: number, anchors: Record<string, BoardPoint> = {}): Promise<boolean> {
  await migrateFolderBoards(projectId);
  const tx = (await database).transaction(['images', 'categories'], 'readwrite');
  return commitTransaction(tx, async () => {
    const stash = stashId ? await tx.objectStore('categories').get(stashId) : undefined;
    if (stashId && (!stash || stash.projectId !== projectId)) throw new Error('Folder not found in this project');
    const images = await tx.objectStore('images').index('byProject').getAll(projectId);
    const members = images.filter(image => image.categoryId === stashId && (stashId !== null || image.rootOnBoard !== false)).sort(stashId ? compareStashImages : (a, b) => compareNames(a.path, b.path));
    const keep = members.filter(image => image.boardX !== undefined && image.boardY !== undefined && !hasGridOverflow(image));
    const kept = new Set(keep.map(image => image.id));
    const occupied = keep.map(image => ({ x: image.boardX!, y: image.boardY! }));
    const tiles = stashTileGeometry(await tx.objectStore('categories').index('byProject').getAll(projectId), stashId, width, anchors, occupied);
    const moves = stashGrid(members.filter(image => !kept.has(image.id)).map(image => image.id), width, [...occupied, ...tiles]);
    const byId = new Map(members.map(image => [image.id, image]));
    await Promise.all(moves.map(move => {
      const image = byId.get(move.id)!;
      return tx.objectStore('images').put({ ...image, placement: 'board', boardScope: stashId, boardX: move.x, boardY: move.y }, image.id);
    }));
    if (stash && !stash.layoutInitialized) await tx.objectStore('categories').put({ ...stash, layoutInitialized: true }, stashId!);
    return moves.length > 0 || !!stash && !stash.layoutInitialized;
  });
}

export function cleanCategoryName(value: string): string {
  const name = cleanRelativePath(value.trim());
  if (name.split('/')[0].toLocaleLowerCase() === '_unassigned') throw new Error('This folder name is reserved.');
  return name;
}

/** Stored paths include exact source labels. UI input is trimmed at the leaf only. */
export function storedCategoryName(value: string): string {
  if (cleanCategoryName(value) !== value.trim()) throw new Error('Invalid folder name');
  return value;
}

export async function createCategory(projectId: string, name: string, mode: 'create' | 'source' = 'create'): Promise<LibraryCategory> {
  const cleanName = mode === 'source' ? storedCategoryName(name) : cleanCategoryName(name);
  const db = await database;
  if (!(await db.get('projects', projectId))) throw new Error('Project not found');
  const tx = db.transaction('categories', 'readwrite');
  const existing = await tx.store.index('byProject').getAll(projectId);
  const match = existing.find(category => category.name.toLocaleLowerCase() === cleanName.toLocaleLowerCase());
  if (match) {
    await tx.done;
    if (mode === 'source') return match;
    throw new Error('A folder with this name already exists.');
  }
  const additions: LibraryCategory[] = [];
  let path = '';
  for (const part of cleanName.split('/')) {
    const candidate = path ? `${path}/${part}` : part;
    const present = existing.find((category) => category.name.toLocaleLowerCase() === candidate.toLocaleLowerCase());
    if (present) {
      path = present.name;
    } else {
      const category = { id: nanoid(), projectId, name: candidate, createdAt: Date.now(), layoutInitialized: false };
      additions.push(category);
      existing.push(category);
      path = candidate;
    }
  }
  return commitTransaction(tx, async () => {
    for (const category of additions) await tx.store.put(category, category.id);
    return additions.at(-1)!;
  });
}

export async function renameCategory(id: string, name: string, naming?: Pick<LibraryCategory, 'unnamed' | 'namingPrompted'>): Promise<LibraryCategory> {
  const cleanName = storedCategoryName(name);
  const db = await database;
  const tx = db.transaction('categories', 'readwrite');
  return commitTransaction(tx, async () => {
    const category = await tx.store.get(id);
    if (!category) throw new Error('Folder not found.');
    const existing = await tx.store.index('byProject').getAll(category.projectId);
    const oldPrefix = `${category.name}/`;
    if (cleanName.toLocaleLowerCase().startsWith(oldPrefix.toLocaleLowerCase())) {
      throw new Error('A folder cannot move inside itself.');
    }
    const moving = existing.filter((item) => item.id === id || item.name.toLocaleLowerCase().startsWith(oldPrefix.toLocaleLowerCase()));
    const other = existing.filter((item) => !moving.some((move) => move.id === item.id));
    const additions: LibraryCategory[] = [];
    let parent = '';
    const parts = cleanName.split('/');
    for (const part of parts.slice(0, -1)) {
      const candidate = parent ? `${parent}/${part}` : part;
      const present = other.find((item) => item.name.toLocaleLowerCase() === candidate.toLocaleLowerCase());
      if (present) parent = present.name;
      else {
        const created = { id: nanoid(), projectId: category.projectId, name: candidate, createdAt: Date.now() };
        additions.push(created);
        other.push(created);
        parent = candidate;
      }
    }
    const newName = parent ? `${parent}/${parts.at(-1)}` : parts[0];
    const renamed = moving.map((item) => ({ ...item, ...(item.id === id ? naming || { unnamed: false, namingPrompted: true } : {}), name: item.id === id ? newName : `${newName}${item.name.slice(category.name.length)}` }));
    const names = new Set(other.map((item) => item.name.toLocaleLowerCase()));
    for (const item of renamed) {
      const key = item.name.toLocaleLowerCase();
      if (names.has(key)) throw new Error('A folder with this name already exists.');
      names.add(key);
    }
    for (const item of additions) await tx.store.put(item, item.id);
    for (const item of renamed) await tx.store.put(item, item.id);
    return renamed.find((item) => item.id === id)!;
  });
}

export async function assignImageCategory(imageId: string, categoryId: string | null, boardPosition?: { x: number; y: number }): Promise<void> {
  const image = await (await database).get('images', imageId);
  if (!image) throw new Error('Image not found');
  await assignImageCategories(image.projectId, [{ id: imageId, categoryId, boardPosition }]);
}

export type CategoryAssignment = { id: string; categoryId: string | null; boardPosition?: { x: number; y: number } };

/** Undo only the fields changed by an action, keeping newer analysis metadata. */
export type ImageRestoreState = {
  id: string;
  categoryId?: string | null;
  stashOrder?: number;
  board?: Pick<LibraryImage, 'placement' | 'boardX' | 'boardY' | 'boardScope' | 'rootOnBoard'>;
};

/** Create a folder and move its images together: failure leaves no empty folder behind. */
export async function createStashWithImages(projectId: string, ids: string[], parentId: string | null, label?: string) {
  const clean = cleanCategoryName(label ?? 'Untitled folder');
  if (clean.includes('/')) throw new Error('Use a single folder name. Open a folder to create a subfolder.');
  const db = await database;
  const tx = db.transaction(['categories', 'images', 'projects'], 'readwrite');
  try {
    const uniqueIds = [...new Set(ids)];
    const [project, categories, records] = await Promise.all([
      tx.objectStore('projects').get(projectId), tx.objectStore('categories').index('byProject').getAll(projectId),
      uniqueIds.length > 64 ? tx.objectStore('images').index('byProject').getAll(projectId).then(images => {
        const byId = new Map(images.map(image => [image.id, image])); return uniqueIds.map(id => byId.get(id));
      }) : Promise.all(uniqueIds.map(id => tx.objectStore('images').get(id))),
    ]);
    if (!project) throw new Error('Project not found');
    const parent = parentId ? categories.find(stash => stash.id === parentId) : undefined;
    if (parentId && !parent) throw new Error('Folder not found in this project');
    if (records.some(image => !image || image.projectId !== projectId)) throw new Error('Image not found in this project');
    const prefix = parent ? `${parent.name}/` : '';
    const names = new Set(categories.map(stash => stash.name.toLocaleLowerCase()));
    let name = prefix + clean, suffix = 2;
    while (names.has(name.toLocaleLowerCase())) name = `${prefix}${clean} ${suffix++}`;
    const category: LibraryCategory = { id: nanoid(), projectId, name, createdAt: Date.now(), layoutInitialized: false, ...(label === undefined ? { unnamed: true, namingPrompted: false } : {}) };
    const states: ImageRestoreState[] = records.map(image => ({ id: image!.id, categoryId: image!.categoryId, stashOrder: image!.stashOrder,
      board: { placement: image!.placement, boardX: image!.boardX, boardY: image!.boardY, boardScope: image!.boardScope, rootOnBoard: image!.rootOnBoard } }));
    await tx.objectStore('categories').put(category, category.id);
    let stashSequence = project.stashSequence || 0;
    await Promise.all(records.map(image => {
      const next = { ...image!, categoryId: category.id, boardScope: category.id, rootOnBoard: undefined, placement: 'board' as const, stashOrder: ++stashSequence };
      delete next.boardX; delete next.boardY;
      return tx.objectStore('images').put(next, image!.id);
    }));
    await tx.objectStore('projects').put({ ...project, stashSequence, updatedAt: Date.now() }, projectId);
    await tx.done;
    return { category, states };
  } catch (cause) { try { tx.abort(); } catch { /* Already aborted. */ } await tx.done.catch(() => {}); throw cause; }
}

export async function undoStashCreation(projectId: string, stashId: string, states: ImageRestoreState[]) {
  const db = await database;
  const tx = db.transaction(['categories', 'images', 'projects'], 'readwrite');
  try {
    const [stash, categories, images, project] = await Promise.all([
      tx.objectStore('categories').get(stashId), tx.objectStore('categories').index('byProject').getAll(projectId),
      tx.objectStore('images').index('byProject').getAll(projectId), tx.objectStore('projects').get(projectId),
    ]);
    if (!project || !stash || stash.projectId !== projectId) throw new Error('Folder not found in this project');
    const restoring = new Map(states.map(state => [state.id, state]));
    const members = new Set(images.filter(image => image.categoryId === stashId).map(image => image.id));
    const categoryIds = new Set(categories.map(category => category.id));
    if (categories.some(child => child.name.toLocaleLowerCase().startsWith(`${stash.name.toLocaleLowerCase()}/`)) ||
      images.some(image => image.categoryId === stashId && !restoring.has(image.id))) throw new Error('This folder has new contents. Move them out before undoing its creation.');
    if (states.some(state => !members.has(state.id) || state.categoryId && !categoryIds.has(state.categoryId) || state.board?.boardScope && !categoryIds.has(state.board.boardScope))) throw new Error('Could not restore the previous folder.');
    await Promise.all(images.filter(image => restoring.has(image.id)).map(image => {
      const state = restoring.get(image.id)!;
      const restored = { ...image, categoryId: state.categoryId ?? null };
      delete restored.placement; delete restored.boardX; delete restored.boardY; delete restored.boardScope; delete restored.stashOrder; delete restored.rootOnBoard;
      if (state.stashOrder !== undefined) restored.stashOrder = state.stashOrder;
      return tx.objectStore('images').put(normalizeFolderImage({ ...restored, ...state.board }), image.id);
    }));
    await tx.objectStore('categories').delete(stashId);
    await tx.objectStore('projects').put({ ...project, updatedAt: Date.now() }, projectId);
    await tx.done;
  } catch (cause) { try { tx.abort(); } catch { /* Already aborted. */ } await tx.done.catch(() => {}); throw cause; }
}

export async function restoreImageStates(projectId: string, states: ImageRestoreState[]): Promise<void> {
  if (!states.length) return;
  if (states.some(state => state.board && [state.board.boardX, state.board.boardY].some(value => value !== undefined && (!Number.isFinite(value) || value < 0 || value > 100_000)))) throw new Error('Invalid board position');
  const db = await database;
  const tx = db.transaction(['images', 'projects', 'categories'], 'readwrite');
  try {
    const records = states.length > 64
      ? tx.objectStore('images').index('byProject').getAll(projectId).then(images => {
        const byId = new Map(images.map(image => [image.id, image])); return states.map(state => byId.get(state.id));
      }) : Promise.all(states.map(state => tx.objectStore('images').get(state.id)));
    const [project, images, categories] = await Promise.all([
      tx.objectStore('projects').get(projectId), records,
      Promise.all([...new Set(states.flatMap(state => [state.categoryId, state.board?.boardScope].filter((id): id is string => !!id)))].map(id => tx.objectStore('categories').get(id))),
    ]);
    if (!project) throw new Error('Project not found');
    if (categories.some(category => !category || category.projectId !== projectId)) throw new Error('Folder not found in this project');
    const updates = states.map((state, index) => {
      const image = images[index];
      if (!image || image.projectId !== projectId) throw new Error('Image not found in this project');
      const next = { ...image };
      if ('categoryId' in state) next.categoryId = state.categoryId ?? null;
      if ('stashOrder' in state) { delete next.stashOrder; if (state.stashOrder !== undefined) next.stashOrder = state.stashOrder; }
      if (state.board) {
        delete next.placement; delete next.boardX; delete next.boardY; delete next.boardScope; delete next.rootOnBoard;
        if (state.board.rootOnBoard !== undefined) next.rootOnBoard = state.board.rootOnBoard;
        if (state.board.placement !== undefined) next.placement = state.board.placement;
        if (state.board.boardX !== undefined) next.boardX = state.board.boardX;
        if (state.board.boardY !== undefined) next.boardY = state.board.boardY;
        if (state.board.boardScope !== undefined) next.boardScope = state.board.boardScope;
      }
      next.boardScope = next.categoryId;
      return normalizeFolderImage(next);
    });
    await Promise.all(updates.map(image => tx.objectStore('images').put(image, image.id)));
    await tx.objectStore('projects').put({ ...project, updatedAt: Date.now() }, projectId);
    await tx.done;
  } catch (cause) {
    try { tx.abort(); } catch { /* It may already have aborted. */ }
    await tx.done.catch(() => {}); throw cause;
  }
}

/** Assign a selection in one transaction, merging the latest records (including analysis). */
export async function assignImageCategories(projectId: string, assignments: CategoryAssignment[]): Promise<LibraryImage[]> {
  if (!assignments.length) return [];
  if (assignments.some(({ boardPosition }) => boardPosition && ![boardPosition.x, boardPosition.y].every(value => Number.isFinite(value) && value >= 0 && value <= 100_000))) {
    throw new Error('Invalid board position');
  }
  const db = await database;
  const tx = db.transaction(['images', 'projects', 'categories'], 'readwrite');
  try {
    const project = await tx.objectStore('projects').get(projectId);
    if (!project) throw new Error('Project not found');
    const categoryIds = new Set(assignments.flatMap(item => [item.categoryId].filter((id): id is string => !!id)));
    // Safari pays a substantial cost per database request. For large selections,
    // read the project's records once; keep small, frequent assignments targeted.
    const recordRequest = assignments.length > 64
      ? tx.objectStore('images').index('byProject').getAll(projectId).then(images => {
        const byId = new Map(images.map(image => [image.id, image]));
        return assignments.map(assignment => byId.get(assignment.id));
      })
      : Promise.all(assignments.map(assignment => tx.objectStore('images').get(assignment.id)));
    const [categories, records] = await Promise.all([
      Promise.all([...categoryIds].map(id => tx.objectStore('categories').get(id))),
      recordRequest,
    ]);
    for (const category of categories) {
      if (!category || category.projectId !== projectId) throw new Error('Folder not found in this project');
    }
    const updates: LibraryImage[] = [];
    let stashSequence = project.stashSequence || 0;
    for (const [index, assignment] of assignments.entries()) {
      const image = records[index];
      if (!image || image.projectId !== projectId) throw new Error('Image not found in this project');
      const changed = image.categoryId !== assignment.categoryId;
      const next: LibraryImage = { ...image, categoryId: assignment.categoryId, placement: 'board', boardScope: assignment.categoryId, rootOnBoard: assignment.categoryId ? undefined : true,
        stashOrder: assignment.categoryId ? ++stashSequence : undefined };
      if (changed) { delete next.boardX; delete next.boardY; }
      if (assignment.boardPosition) { next.boardX = Math.round(assignment.boardPosition.x); next.boardY = Math.round(assignment.boardPosition.y); }
      updates.push(next);
    }
    await Promise.all(updates.map(image => tx.objectStore('images').put(image, image.id)));
    await tx.objectStore('projects').put({ ...project, stashSequence, updatedAt: Date.now() }, projectId);
    await tx.done;
    return updates;
  } catch (cause) {
    try { tx.abort(); } catch { /* The transaction may already be aborted. */ }
    await tx.done.catch(() => {});
    throw cause;
  }
}

export async function setImageBoardPosition(imageId: string, x: number, y: number): Promise<void> {
  if (![x, y].every((value) => Number.isFinite(value) && value >= 0 && value <= 100_000)) {
    throw new Error('Invalid board position');
  }
  const db = await database;
  const tx = db.transaction(['images', 'projects'], 'readwrite');
  const image = await tx.objectStore('images').get(imageId);
  if (!image) throw new Error('Image not found');
  await tx.objectStore('images').put({ ...image, placement: 'board', rootOnBoard: image.categoryId ? undefined : true, boardScope: image.categoryId, boardX: Math.round(x), boardY: Math.round(y) }, imageId);
  const project = await tx.objectStore('projects').get(image.projectId);
  if (project) await tx.objectStore('projects').put({ ...project, updatedAt: Date.now() }, project.id);
  await tx.done;
}

export async function placeImagesOnBoard(projectId: string, moves: Array<{ id: string; x: number; y: number; boardScope?: string | null }>): Promise<LibraryImage[]> {
  if (!moves.length) return [];
  if (moves.some(({ x, y }) => ![x, y].every((value) => Number.isFinite(value) && value >= 0 && value <= 100_000))) {
    throw new Error('Invalid board position');
  }
  const db = await database;
  const tx = db.transaction(['images', 'projects', 'categories'], 'readwrite');
  try {
    const [records, project] = await Promise.all([
      moves.length > 64 ? tx.objectStore('images').index('byProject').getAll(projectId).then(images => {
        const byId = new Map(images.map(image => [image.id, image])); return moves.map(move => byId.get(move.id));
      }) : Promise.all(moves.map(move => tx.objectStore('images').get(move.id))),
      tx.objectStore('projects').get(projectId),
    ]);
    if (!project) throw new Error('Project not found');
    const scopes = await Promise.all([...new Set(moves.flatMap(move => move.boardScope ? [move.boardScope] : []))].map(id => tx.objectStore('categories').get(id)));
    if (scopes.some(stash => !stash || stash.projectId !== projectId)) throw new Error('Folder not found in this project');
    let stashSequence = project.stashSequence || 0;
    const updates = moves.map((move, index) => {
      const image = records[index];
      if (!image || image.projectId !== projectId) throw new Error('Image not found in this project');
      const categoryId = move.boardScope === undefined ? image.categoryId : move.boardScope;
      return { ...image, categoryId, boardScope: categoryId, rootOnBoard: categoryId ? undefined : true, placement: 'board' as const, boardX: Math.round(move.x), boardY: Math.round(move.y),
        stashOrder: categoryId ? image.categoryId === categoryId ? image.stashOrder : ++stashSequence : undefined };
    });
    await Promise.all(updates.map(image => tx.objectStore('images').put(image, image.id)));
    await tx.objectStore('projects').put({ ...project, stashSequence, updatedAt: Date.now() }, projectId);
    await tx.done;
    return updates;
  } catch (cause) {
    try { tx.abort(); } catch { /* The transaction may already be aborted. */ }
    await tx.done.catch(() => {}); throw cause;
  }
}

/** Remove direct members from the given board into the unsorted queue, preserving originals. */
export async function removeImagesFromBoard(projectId: string, ids: string[], sourceId: string | null): Promise<LibraryImage[]> {
  if (!ids.length) return [];
  const db = await database;
  const tx = db.transaction(['images', 'projects', 'categories'], 'readwrite');
  try {
    const unique = [...new Set(ids)];
    const [project, records] = await Promise.all([
      tx.objectStore('projects').get(projectId),
      unique.length > 64 ? tx.objectStore('images').index('byProject').getAll(projectId).then(images => {
        const byId = new Map(images.map(image => [image.id, image])); return unique.map(id => byId.get(id));
      }) : Promise.all(unique.map(id => tx.objectStore('images').get(id))),
    ]);
    if (!project) throw new Error('Project not found');
    if (sourceId) {
      const folder = await tx.objectStore('categories').get(sourceId);
      if (!folder || folder.projectId !== projectId) throw new Error('Folder not found in this project');
    }
    const updates = records.map(image => {
      if (!image || image.projectId !== projectId) throw new Error('Image not found in this project');
      if (image.categoryId !== sourceId) throw new Error(sourceId ? 'Only images in this folder can be removed' : 'Only staged images can return to the waiting queue');
      return { ...image, categoryId: null, stashOrder: undefined, rootOnBoard: false, placement: 'board' as const, boardScope: null };
    });
    await Promise.all(updates.map(async image => tx.objectStore('images').put(image, image.id)));
    await tx.objectStore('projects').put({ ...project, updatedAt: Date.now() }, projectId);
    await tx.done;
    return updates;
  } catch (cause) {
    try { tx.abort(); } catch { /* It may already have aborted. */ }
    await tx.done.catch(() => {}); throw cause;
  }
}

/** Compatibility entry point: this action only accepts unassigned images. */
export function removeImagesFromStaging(projectId: string, ids: string[]) {
  return removeImagesFromBoard(projectId, ids, null);
}

export async function getImageBlob(id: string): Promise<Blob | undefined> {
  const db = await database, blob = await db.get('assets', id);
  if (!blob || blob.type.startsWith('image/')) return blob;
  // Older ZIP restores saved untyped Blobs. Recover their type without rewriting originals.
  const image = await db.get('images', id);
  return image?.mime ? blob.slice(0, blob.size, image.mime) : blob;
}

// Derived previews share the asset store but never replace originals or enter
// exports. A versioned key allows changing their resolution/encoding later.
const thumbnailKey = (id: string) => `thumbnail:v1:${id}`;

export async function getImageThumbnail(id: string): Promise<Blob | undefined> {
  return (await database).get('assets', thumbnailKey(id));
}

export async function saveImageThumbnail(id: string, blob: Blob): Promise<void> {
  const tx = (await database).transaction(['images', 'assets'], 'readwrite');
  // A decode finishing after removal must not recreate an orphaned asset.
  if (await tx.objectStore('images').get(id)) await tx.objectStore('assets').put(blob, thumbnailKey(id));
  await tx.done;
}

/** Merge analysis into the latest record so a background job cannot undo a drag
 * or category assignment made while the original was being decoded. */
export async function saveImageMetadata(projectId: string, patches: Array<ImageMetadata & { id: string }>): Promise<void> {
  const tx = (await database).transaction('images', 'readwrite');
  for (const patch of patches) {
    const image = await tx.store.get(patch.id);
    if (!image || image.projectId !== projectId) continue;
    await tx.store.put({ ...image,
      ...(patch.previewChecked ? { previewChecked: true as const } : {}),
      ...(patch.visual ? { visual: patch.visual } : {}),
      ...(patch.clip ? { clip: patch.clip, clipSkipped: undefined } : {}),
      ...(patch.clipSkipped ? { clipSkipped: patch.clipSkipped } : {}),
      ...(patch.fileModifiedAt !== undefined ? { fileModifiedAt: patch.fileModifiedAt } : {}),
    }, image.id);
  }
  await tx.done;
}

/** Rebuild only content features; originals, placement and assignments stay intact. */
export async function clearContentAnalysis(projectId: string): Promise<void> {
  const tx = (await database).transaction('images', 'readwrite');
  let cursor = await tx.store.index('byProject').openCursor(projectId);
  while (cursor) {
    const { clip: _clip, clipSkipped: _skipped, ...image } = cursor.value;
    await cursor.update(image);
    cursor = await cursor.continue();
  }
  await tx.done;
}

/** Each image is committed atomically. The UI displays it only after tx.done. */
export async function addImages(
  projectId: string,
  incoming: IncomingImage[],
  onProgress?: (done: number, total: number) => void,
  initialCategoryByPath?: Map<string, string>,
): Promise<{ added: number; skipped: number; ids: string[] }> {
  const db = await database;
  const project = await db.get('projects', projectId);
  if (!project) throw new Error('Project not found');
  let revision = project.imagePathRevision ?? 0;
  let known = new Set((await listImages(projectId)).map((image) => image.path));
  let added = 0;
  let skipped = 0;
  const ids: string[] = [];
  for (const item of incoming) {
    const mime = imageMime(item.file);
    const path = cleanRelativePath(item.path);
    if (!mime || known.has(path)) {
      skipped++;
      onProgress?.(added + skipped, incoming.length);
      continue;
    }
    const id = nanoid();
    const now = Date.now();
    const categoryId = initialCategoryByPath?.get(path) || null;
    const image: LibraryImage = { id, projectId, path, mime, size: item.file.size, addedAt: now,
      fileModifiedAt: Number.isFinite(item.file.lastModified) ? item.file.lastModified : null,
      categoryId, boardScope: categoryId, rootOnBoard: categoryId ? undefined : false, placement: 'board' };
    const tx = db.transaction(['assets', 'images', 'projects', 'categories'], 'readwrite');
    try {
      const current = await tx.objectStore('projects').get(projectId);
      if (!current) throw new Error('Project not found');
      // IndexedDB serializes writers across tabs. Reuse the batch's path set
      // unless another transaction has changed it since our last commit.
      if ((current.imagePathRevision ?? 0) !== revision) {
        const rows = await tx.objectStore('images').index('byProject').getAll(projectId);
        known = new Set(rows.map(row => row.path));
        revision = current.imagePathRevision ?? 0;
        if (known.has(path)) {
          await tx.done;
          skipped++;
          onProgress?.(added + skipped, incoming.length);
          continue;
        }
      }
      let stashSequence = current.stashSequence || 0;
      if (categoryId) {
        const folder = await tx.objectStore('categories').get(categoryId);
        if (folder?.projectId !== projectId) throw new Error('The import folder is no longer available. Reload and retry the import.');
        image.stashOrder = ++stashSequence;
      }
      await tx.objectStore('assets').put(item.file, id);
      await tx.objectStore('images').put(image, id);
      await tx.objectStore('projects').put({ ...current, stashSequence, imagePathRevision: ++revision, updatedAt: now }, projectId);
      await tx.done;
    } catch (cause) {
      try { tx.abort(); } catch { /* Already aborted. */ }
      await tx.done.catch(() => {}); throw cause;
    }
    known.add(path);
    ids.push(id);
    added++;
    onProgress?.(added + skipped, incoming.length);
  }
  return { added, skipped, ids };
}

export async function removeImage(id: string): Promise<void> {
  await removeImageWithUndo(id);
}

export type RemovedImage = { image: LibraryImage; original?: Blob; thumbnail?: Blob };

export async function removeImageWithUndo(id: string): Promise<RemovedImage | undefined> {
  const db = await database;
  const read = db.transaction(['images', 'assets']);
  const found = await read.objectStore('images').get(id);
  if (!found) { await read.done; return; }
  const [original, thumbnail] = await Promise.all([
    read.objectStore('assets').get(id), read.objectStore('assets').get(thumbnailKey(id)),
  ]);
  await read.done;
  // WebKit can invalidate database-backed Blob data after its record is deleted.
  // Materialize one independent recovery copy before deleting, outside any live
  // IDB transaction. Keep File names/dates when the original is a File.
  const copy = async (blob: Blob | undefined) => {
    if (!blob) return;
    const bytes = await blob.arrayBuffer();
    return blob instanceof File ? new File([bytes], blob.name, { type: blob.type, lastModified: blob.lastModified }) : new Blob([bytes], { type: blob.type });
  };
  const [savedOriginal, savedThumbnail] = await Promise.all([copy(original), copy(thumbnail)]);
  const tx = db.transaction(['images', 'assets', 'projects'], 'readwrite');
  const image = await tx.objectStore('images').get(id);
  if (!image) { await tx.done; return; }
  await tx.objectStore('images').delete(id);
  await tx.objectStore('assets').delete(id);
  await tx.objectStore('assets').delete(thumbnailKey(id));
  const project = await tx.objectStore('projects').get(image.projectId);
  if (project) await tx.objectStore('projects').put({ ...project, imagePathRevision: (project.imagePathRevision ?? 0) + 1, updatedAt: Date.now() }, project.id);
  await tx.done;
  return { image, original: savedOriginal, thumbnail: savedThumbnail };
}

export async function restoreRemovedImage(snapshot: RemovedImage): Promise<void> {
  const db = await database;
  const tx = db.transaction(['images', 'assets', 'projects', 'categories'], 'readwrite');
  try {
    let image = normalizeFolderImage(snapshot.image);
    const [project, present, category] = await Promise.all([
      tx.objectStore('projects').get(image.projectId), tx.objectStore('images').get(image.id),
      image.categoryId ? tx.objectStore('categories').get(image.categoryId) : undefined,
    ]);
    if (!project) throw new Error('Project not found');
    if (present) throw new Error('This image is already in the project');
    if (image.categoryId && (!category || category.projectId !== image.projectId)) throw new Error('Folder not found in this project');
    const rows = await tx.objectStore('images').index('byProject').getAll(image.projectId);
    const reserved = new Set(rows.map(row => row.path));
    if (reserved.has(image.path)) image = recoverPath(image, reserved);
    await tx.objectStore('images').put(image, image.id);
    if (snapshot.original) await tx.objectStore('assets').put(snapshot.original, image.id);
    if (snapshot.thumbnail) await tx.objectStore('assets').put(snapshot.thumbnail, thumbnailKey(image.id));
    await tx.objectStore('projects').put({ ...project, imagePathRevision: (project.imagePathRevision ?? 0) + 1, updatedAt: Date.now() }, project.id);
    await tx.done;
  } catch (cause) {
    try { tx.abort(); } catch { /* It may already have aborted. */ }
    await tx.done.catch(() => {}); throw cause;
  }
}
