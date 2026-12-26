import type { BoardMove } from './useImageIntake';
import type { BoardPoint } from './categoryBoard';
import type { TileLayout } from './tileLayout';

/** Compute the group's travel once, then clamp every preview as a unit. */
export function movementBounds(members: BoardPoint[]) {
  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity;
  for (const { x, y } of members) {
    left = Math.min(left, x); right = Math.max(right, x);
    top = Math.min(top, y); bottom = Math.max(bottom, y);
  }
  return (delta: BoardPoint) => ({
    x: Math.max(-left, Math.min(delta.x, 100_000 - right)),
    y: Math.max(-top, Math.min(delta.y, 100_000 - bottom)),
  });
}

function withOrigins(points: BoardMove[], moves: BoardMove[]) {
  const starts = new Map(points.map(({ id, x, y }) => [id, { x, y }]));
  return moves.map(({ id, x, y }) => ({ id, x, y, from: starts.get(id)! }));
}

export function selectionLayout(scope: string | null, images: BoardMove[], folders: BoardMove[]) {
  const arrange = (cards: BoardMove[], tiles: BoardMove[]): TileLayout => ({
    scope, images: withOrigins(images, cards), folders: withOrigins(folders, tiles),
  });
  const move = (offset: BoardPoint) => {
    const delta = movementBounds([...images, ...folders])({ x: Math.round(offset.x), y: Math.round(offset.y) });
    const translate = ({ id, x, y }: BoardMove) => ({ id, x: x + delta.x, y: y + delta.y });
    return arrange(images.map(translate), folders.map(translate));
  };
  return { arrange, move };
}
