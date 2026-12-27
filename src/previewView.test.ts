import { expect, it } from 'vitest';
import { draftColumns } from './previewView';
import { placeAnchoredBatch } from './imageIntakeLayout';

it('fits whole columns in the usable board width at the current zoom', () => {
  for (const [width, scale, columns] of [[346, 1, 1], [596, 1, 3], [596, 1.5, 2], [1184, 2, 3]]) {
    expect(draftColumns(width, scale)).toBe(columns);
    const slots = placeAnchoredBatch(['one', 'two', 'three', 'four'], {x: 0, y: 0}, columns);
    expect(slots[columns]).toMatchObject({ x:0, y:184 });
    expect((Math.max(...slots.map(slot => slot.x)) + 172) * scale).toBeLessThanOrEqual(width - 24);
  }
});
