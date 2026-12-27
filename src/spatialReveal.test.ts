import { expect, it } from 'vitest';
import { revealTiles } from './useSpatialReveal';

const view = { x: 500, y: 600, zoom: 2 };
const image = { x: 530, y: 610, width: 172, height: 172 };
const folder = { x: 800, y: 560, width: 192, height: 180 };

it('preserves a visible result and pans only the missing axis on Undo', () => {
  expect(revealTiles([image], view, 1000, 800, false)).toBeUndefined();
  expect(revealTiles([image, folder], view, 1000, 800, true)).toBeUndefined();
  expect(revealTiles([folder], view, 1000, 800, true)).toEqual({ x: 750, y: 600, zoom: 2 });
  expect(revealTiles([image, folder], view, 1000, 800, false)).toEqual({ x: 750, y: 600, zoom: 2 });
});

it('keeps a tile in sight instead of centering empty space between distant restored items', () => {
  const items = [folder, { ...image, x: 4800 }];
  expect(revealTiles(items, view, 1000, 800, true)).toEqual({ x: 896, y: 650, zoom: 2 });
  expect(revealTiles(items, view, 1000, 800, false)!.zoom).toBeLessThan(.25);
});
