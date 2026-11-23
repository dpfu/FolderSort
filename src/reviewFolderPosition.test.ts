import { expect, it } from 'vitest';
import { reviewFolderPosition } from './reviewFolderPosition';
import type { LibraryImage } from './libraryStore';

const image = { categoryId: null, rootOnBoard: true, boardX: 350, boardY: 280 } as LibraryImage;
it('replaces the reviewed source in its own parent board without reusing another board’s coordinates', () => {
  const view = { x: 1000, y: 600, width: 800, height: 600 };
  expect(reviewFolderPosition(image, null, view)).toEqual({ x: 350, y: 280 });
  expect(reviewFolderPosition({ ...image, categoryId: 'elsewhere' }, null, view)).toEqual({ x: 1300, y: 809 });
  expect(reviewFolderPosition({ ...image, rootOnBoard: false }, null, view)).toEqual({ x: 1300, y: 809 });
});
it('uses the saved parent camera when the board is not mounted and has a deterministic fresh-project fallback', () => {
  const waiting = { ...image, rootOnBoard: false };
  expect(reviewFolderPosition(waiting, null, undefined, { x: 3000, y: 2000 })).toEqual({ x: 2900, y: 1909 });
  expect(reviewFolderPosition(waiting, null)).toEqual({ x: 32, y: 48 });
});
