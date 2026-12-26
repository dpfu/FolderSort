import { packRectangles } from './packRectangles';
import type { CategoryBoardGroup } from './categoryBoard';
import type { BoardMove } from './useImageIntake';

export type Arrangement = 'row' | 'column' | 'collage';
export const ARRANGEMENT_GAP = 12;
export const BOARD_IMAGE_SIZE = 172;
export type ArrangementImage = { id: string; x: number; y: number; aspect: number };
export type ArrangementTransition = { from: { x: number; y: number }; to: { x: number; y: number } };
const compareId = (a: { id: string }, b: { id: string }) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0;

/** Integer bounds enclose the actual object-fit image, not its square hit target.
 * Rounding outwards keeps the gap safe and repeated arrangements stationary. */
export function imageFootprint(aspect: number) {
  const ratio = Number.isFinite(aspect) && aspect > 0 ? aspect : 1;
  const width = Math.min(BOARD_IMAGE_SIZE, BOARD_IMAGE_SIZE * ratio), height = Math.min(BOARD_IMAGE_SIZE, BOARD_IMAGE_SIZE / ratio);
  const x = Math.floor((BOARD_IMAGE_SIZE - width) / 2), y = Math.floor((BOARD_IMAGE_SIZE - height) / 2);
  return { x, y, width: Math.ceil((BOARD_IMAGE_SIZE + width) / 2) - x, height: Math.ceil((BOARD_IMAGE_SIZE + height) / 2) - y };
}

type Tile = Pick<CategoryBoardGroup, 'id' | 'x' | 'y' | 'width' | 'height'>;
export function arrangeSelection(images: ArrangementImage[], folders: Tile[], mode: Arrangement) {
  // IDs live in separate stores. Use distinct keys even when a folder and an image share an ID.
  const moves = arrangeBoardImages([
    ...images.map(item => ({ ...item, id: 'i' + item.id })),
    ...folders.map(({ id, x, y, width, height }) => ({ id: 'f' + id, x, y, width, height })),
  ], mode);
  const ofKind = (kind: string) => moves.filter(move => move.id.startsWith(kind)).map(move => ({ ...move, id: move.id.slice(1) }));
  return { images: ofKind('i'), folders: ofKind('f') };
}

/** One explicit layout of a selection, independent of occupancy and camera. */
export function arrangeBoardImages(images: (ArrangementImage | Tile)[], mode: Arrangement): BoardMove[] {
  if (images.length < 2) return [];
  if (new Set(images.map(image => image.id)).size !== images.length || images.some(image => !Number.isFinite(image.x) || !Number.isFinite(image.y))) throw new Error('The selection has invalid positions.');
  const items = images.map(image => ({ ...image, fit: 'aspect' in image ? imageFootprint(image.aspect) : { x: 0, y: 0, width: image.width, height: image.height } }));
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const item of items) {
    left = Math.min(left, item.x + item.fit.x); top = Math.min(top, item.y + item.fit.y);
    right = Math.max(right, item.x + item.fit.x + item.fit.width); bottom = Math.max(bottom, item.y + item.fit.y + item.fit.height);
  }
  const boxes = items.map(item => ({ id: item.id, w: item.fit.width + ARRANGEMENT_GAP, h: item.fit.height + ARRANGEMENT_GAP, x: 0, y: 0 }));
  if (mode === 'collage') packRectangles(boxes);
  else {
    const ordered = [...items].sort(mode === 'row' ? (a, b) => a.x - b.x || a.y - b.y || compareId(a, b) : (a, b) => a.y - b.y || a.x - b.x || compareId(a, b));
    const byId = new Map(boxes.map(box => [box.id, box]));
    const crossSize = Math.max(...items.map(item => mode === 'row' ? item.fit.height : item.fit.width));
    let position = 0;
    for (const item of ordered) {
      const box = byId.get(item.id)!;
      box.x = mode === 'row' ? position : Math.floor((crossSize - item.fit.width) / 2);
      box.y = mode === 'column' ? position : Math.floor((crossSize - item.fit.height) / 2);
      position += (mode === 'row' ? item.fit.width : item.fit.height) + ARRANGEMENT_GAP;
    }
  }
  const fitById = new Map(items.map(item => [item.id, item.fit]));
  const moves = boxes.map(box => ({ id: box.id, x: box.x - fitById.get(box.id)!.x, y: box.y - fitById.get(box.id)!.y }));
  const width = Math.max(...boxes.map(box => box.x + box.w)) - ARRANGEMENT_GAP;
  const height = Math.max(...boxes.map(box => box.y + box.h)) - ARRANGEMENT_GAP;
  const minX = Math.min(...moves.map(move => move.x)), maxX = Math.max(...moves.map(move => move.x));
  const minY = Math.min(...moves.map(move => move.y)), maxY = Math.max(...moves.map(move => move.y));
  if (maxX - minX > 100_000 || maxY - minY > 100_000) throw new Error(`This selection is too ${mode === 'row' ? 'wide' : 'tall'} for one ${mode}. Try Collage or fewer images.`);
  const x = Math.max(-minX, Math.min(100_000 - maxX, Math.round((left + right - width) / 2)));
  const y = Math.max(-minY, Math.min(100_000 - maxY, Math.round((top + bottom - height) / 2)));
  return moves.map(move => ({ id: move.id, x: move.x + x, y: move.y + y }));
}
