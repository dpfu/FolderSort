import { expect, it } from 'vitest';
import { draftColumns, revealOffset } from './previewView';
import { placeAnchoredBatch } from './imageIntakeLayout';

it('fits whole columns in the usable board width at the current zoom', () => {
  for (const [width, scale, columns] of [[346, 1, 1], [596, 1, 3], [596, 1.5, 2], [1184, 2, 3]]) {
    expect(draftColumns(width, scale)).toBe(columns);
    const slots = placeAnchoredBatch(['one', 'two', 'three', 'four'], {x: 0, y: 0}, columns);
    expect(slots[columns]).toMatchObject({ x:0, y:184 });
    expect((Math.max(...slots.map(slot => slot.x)) + 172) * scale).toBeLessThanOrEqual(width - 24);
  }
});

it('reveals only the missing distance and leaves oversized or visible drafts alone', () => {
  expect(revealOffset(1288, 1828, 60, 1220)).toBe(608);
  expect(revealOffset(-3.2, 168.8, 12, 360)).toBe(-16);
  expect(revealOffset(70, 355, 12, 360)).toBe(0);
  expect(revealOffset(80, 460, 12, 360)).toBe(0);
});
