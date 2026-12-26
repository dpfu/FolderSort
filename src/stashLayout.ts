import type { LibraryImage } from './libraryStore';
import { compareNames } from './sortNames';

/** Explicit additions outrank legacy members; ties keep a deterministic order. */
export const compareStashImages = (a: LibraryImage, b: LibraryImage) =>
  (b.stashOrder || 0) - (a.stashOrder || 0) || b.addedAt - a.addedAt || compareNames(a.path, b.path);

const step = 214, left = 32, top = 120, limit = 100_000;
const maxColumns = Math.floor((limit - left) / step) + 1;
const maxRows = Math.floor((limit - top) / step) + 1;

/** Old automatic grids could continue below the board. Only re-place those
 * exact slots. User positions and folder assignments stay untouched. */
export function hasGridOverflow({ boardX: x, boardY: y, placement }: Pick<LibraryImage, 'boardX' | 'boardY' | 'placement'>) {
  return placement === 'board' && typeof x === 'number' && typeof y === 'number' &&
    x >= left && x <= limit && y > limit && Number.isSafeInteger(y) &&
    (x - left) % step === 0 && (y - top) % step === 0;
}

/** A compact grid with a spatial occupancy set, including for large stashes. */
export function stashGrid(ids: string[], width: number, occupied: Array<{ x: number; y: number; width?: number; height?: number }> = []) {
  let columns = Math.min(maxColumns, Math.max(1, Math.floor((Math.min(width, 1800) - 64) / step), Math.ceil((ids.length + occupied.length) / 400)));
  const blocked = new Set<number>();
  const free = new Array<number>(maxColumns).fill(maxRows);
  for (const point of occupied) {
    for (let column = Math.max(0, Math.ceil((point.x - left - 184) / step)); column <= Math.min(maxColumns - 1, Math.floor((point.x - left + (point.width || 172) + 12) / step)); column++) {
      for (let row = Math.max(0, Math.ceil((point.y - top - 184) / step)); row <= Math.min(maxRows - 1, Math.floor((point.y - top + (point.height || 172) + 12) / step)); row++) {
        const key = row * maxColumns + column;
        if (!blocked.has(key)) free[column]--;
        blocked.add(key);
      }
    }
  }
  // One occupied photo can block several slots. Widen only when the
  // requested grid really runs out of usable rows.
  let capacity = free.slice(0, columns).reduce((sum, n) => sum + n, 0);
  while (capacity < ids.length && columns < maxColumns) capacity += free[columns++];
  if (capacity < ids.length) throw new Error('There is no space left on this board. Move some images to another folder.');
  let slot = 0;
  return ids.map(id => {
    while (blocked.has(Math.floor(slot / columns) * maxColumns + slot % columns)) slot++;
    const point = { id, x: left + slot % columns * step, y: top + Math.floor(slot / columns) * step };
    slot++; return point;
  });
}
