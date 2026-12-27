import { MIN_BOARD_ZOOM, type StashCamera } from './stashView';
import type { BoardMove } from './useImageIntake';
import type { BoardBounds } from './pileLayout';
import { movementBounds } from './selectionLayout';

type Point = { x: number; y: number };
const size = 172;
export function footprint(points: Point[]): BoardBounds {
  const x = Math.min(...points.map(p => p.x)), y = Math.min(...points.map(p => p.y));
  return { x, y, width: Math.max(...points.map(p => p.x)) + size - x, height: Math.max(...points.map(p => p.y)) + size - y };
}

export function translateSlots<T extends Point>(points: T[], target: Point): T[] {
  if (!points.length) return [];
  const delta = movementBounds(points)({ x: Math.round(target.x - points[0].x), y: Math.round(target.y - points[0].y) });
  return points.map(p => ({ ...p, x: p.x + delta.x, y: p.y + delta.y }));
}

// Keep the preview column separate from the images actually placed on the board.
export type PlacedRow = { left: number; moves: BoardMove[] };

export function previousRow(history: PlacedRow[], positions: ReadonlyMap<string, Point>) {
  for (let i = history.length - 1; i >= 0; i--) {
    const { left, moves } = history[i];
    const retained = moves.filter(item => positions.has(item.id));
    if (!retained.length) continue;
    const current = retained.map(item => positions.get(item.id)!);
    const dx = current[0].x - retained[0].x, dy = current[0].y - retained[0].y;
    const together = retained.every((p, index) => current[index].x === p.x + dx && current[index].y === p.y + dy);
    const points = together ? current : current.filter((p, index) => p.x === retained[index].x && p.y === retained[index].y);
    if (!points.length) return;
    return { left: Math.max(0, left + (together ? dx : 0)), bottom: Math.max(...points.map(p => p.y)) + size, points };
  }
}

export function occupiedTiles(positions: ReadonlyMap<string, Point>, folders: BoardBounds[]) {
  return [...folders, ...Array.from(positions.values(), point => ({ ...point, width: size, height: size }))];
}

export function overlaps(point: Point, other: BoardBounds) {
  return point.x < other.x + other.width && point.x + size > other.x &&
    point.y < other.y + other.height && point.y + size > other.y;
}

// Skip an obstruction vertically as a unit. Never fill gaps between unrelated images.
export function clearRow(rect: BoardBounds, occupied: BoardBounds[]) {
  let y = rect.y;
  const column = occupied.filter(r => rect.x < r.x + r.width && rect.x + rect.width > r.x).sort((a,b) => a.y - b.y);
  for (const r of column) {
    if (r.y >= y + rect.height) break;
    if (r.y + r.height > y) y = Math.ceil(r.y + r.height + 24);
  }
  return { x: rect.x, y: Math.min(y, 100_000 - (rect.height - size)) };
}

/** Keep an unobstructed first draft beside its example. Otherwise start a row
 * under that example, or continue in the previous batch's chosen column. */
export function relatedRow<T extends Point>(slots: T[], occupied: BoardBounds[], reference?: Point): T[] {
  if (!slots.length || !slots.some(point => occupied.some(tile => overlaps(point, tile)))) return slots;
  const aligned = reference ? translateSlots(slots, { x: reference.x, y: reference.y + size + 24 }) : slots;
  return translateSlots(aligned, clearRow(footprint(aligned), occupied));
}

export type Frame = { width: number; height: number; right: number; top: number; bottom: number };

// Contain the newest two batches, never the entire history. Pan before reducing scale.
export function rowCamera(camera: StashCamera, frame: Frame, draft: Point[], previous: Point[]): StashCamera {
  const { width, height, right, top, bottom } = frame;
  const w = Math.max(1, width - right - 32), h = Math.max(1, height - top - bottom - 32);
  const fit = (r: BoardBounds) => Math.min(w / r.width, h / r.height);
  const row = footprint(draft), both = footprint([...draft, ...previous]);
  // A distant reference must not turn a compact preview into a tiny speck.
  const bounds = fit(both) < Math.min(.38, fit(row) * .38) ? row : both;
  const zoom = Math.max(MIN_BOARD_ZOOM, Math.min(camera.zoom, fit(bounds)));
  const axis = (center: number, start: number, extent: number, space: number, offset: number) => {
    const margin = Math.max(0, space / zoom - extent) / 2;
    const target = start + extent / 2 + offset / (2 * zoom);
    return Math.max(target - margin, Math.min(center, target + margin));
  };
  return { zoom, x: axis(camera.x, bounds.x, bounds.width, w, right),
    y: axis(camera.y, bounds.y, bounds.height, h, bottom - top) };
}
