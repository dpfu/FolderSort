import { expect, it } from 'vitest';
import { arrangeSelection } from './boardArrangement';
import { selectionLayout } from './selectionLayout';
import type { BoardPoint } from './categoryBoard';

const image = { id: 'same', x: 10, y: 80, aspect: 2 };
const folder = { id: 'same', x: 40, y: 20, width: 200, height: 182 };

it('clamps a group at each world edge without changing any relative offset', () => {
  const end = { id: 'other', x: 99_987, y: 99_999 };
  const group = selectionLayout(null, [image], [folder, end]);
  const top = group.move({ x: -110, y: -110 });
  expect(top.images[0]).toMatchObject({ x: 0, y: 60, from: { x: 10, y: 80 } });
  expect(top.folders[0]).toMatchObject({ x: 30, y: 0, from: { x: 40, y: 20 } });
  const bottom = group.move({ x: 100, y: 100 });
  expect(bottom.folders[1]).toMatchObject({ x: 100_000, y: 100_000 });
  expect(bottom.images[0]).toMatchObject({ x: 23, y: 81 });
});

for (const mode of ['row', 'column', 'collage'] as const) {
  it(`uses full tile bounds and independent IDs in a mixed ${mode}`, () => {
    const plan = arrangeSelection([image], [folder], mode);
    const a = plan.images[0], b = plan.folders[0];
    expect(a.id).toBe(image.id);
    expect(b.id).toBe(folder.id);
    const center = (item: BoardPoint) => ({ x: item.x + 86, y: item.y + 86 });
    const delta = { x: Math.abs(center(a).x - b.x - 100), y: Math.abs(center(a).y - b.y - 91) };
    expect(delta.x >= 198 || delta.y >= 146).toBe(true);
    if (mode === 'row') expect(delta.y).toBe(0);
    if (mode === 'column') expect(delta.x).toBe(0);
    expect(arrangeSelection([{ ...image, ...a }], [{ ...folder, ...b }], mode)).toEqual(plan);
  });
}
