import { expect, it } from 'vitest';
import { arrangeBoardImages, imageFootprint, ARRANGEMENT_GAP, type ArrangementImage } from './boardArrangement';

const source: ArrangementImage[] = [
  { id: 'portrait', x: 700, y: 230, aspect: .5 }, { id: 'wide', x: 220, y: 400, aspect: 2 },
  { id: 'square', x: 480, y: 700, aspect: 1 }, { id: 'panorama', x: 300, y: 180, aspect: 4 },
];
const bounds = (images: ArrangementImage[]) => images.map(image => {
  const fit = imageFootprint(image.aspect); return { id: image.id, x: image.x + fit.x, y: image.y + fit.y, w: fit.width, h: fit.height };
});
const box = (images: ArrangementImage[]) => {
  const rects = bounds(images), left = Math.min(...rects.map(rect => rect.x)), top = Math.min(...rects.map(rect => rect.y));
  const width = Math.max(...rects.map(rect => rect.x + rect.w)) - left, height = Math.max(...rects.map(rect => rect.y + rect.h)) - top;
  return { x: left + width / 2, y: top + height / 2, width, height };
};
const apply = (images: ArrangementImage[], mode: 'row' | 'column' | 'collage') => {
  const result = arrangeBoardImages(images, mode);
  expect(result.map(move => move.id).sort()).toEqual(images.map(image => image.id).sort());
  const moves = new Map(result.map(move => [move.id, move]));
  return images.map(image => ({ ...image, ...moves.get(image.id) }));
};
const separated = (images: ArrangementImage[]) => {
  const rects = bounds(images);
  for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
    const a = rects[i], b = rects[j];
    if (a.x + a.w + ARRANGEMENT_GAP <= b.x || b.x + b.w + ARRANGEMENT_GAP <= a.x ||
        a.y + a.h + ARRANGEMENT_GAP <= b.y || b.y + b.h + ARRANGEMENT_GAP <= a.y) continue;
    expect.fail(`Missing gap between images ${a.id} and ${b.id}`);
  }
};
it('rows retain left-to-right order, align image centres and use visible-image gaps', () => {
  const next = apply(source, 'row'), rects = bounds(next).sort((a, b) => a.x - b.x);
  expect(rects.map(rect => rect.id)).toEqual(['wide', 'panorama', 'square', 'portrait']);
  expect(new Set(rects.map(rect => rect.y + rect.h / 2)).size).toBe(1);
  rects.slice(1).forEach((rect, i) => expect(rect.x - rects[i].x - rects[i].w).toBe(ARRANGEMENT_GAP));
  expect(Math.abs(box(next).x - box(source).x)).toBeLessThanOrEqual(.5);
  expect(Math.abs(box(next).y - box(source).y)).toBeLessThanOrEqual(.5); separated(next);
});
it('columns retain top-to-bottom order and align image centres without empty square padding', () => {
  const next = apply(source, 'column'), rects = bounds(next).sort((a, b) => a.y - b.y);
  expect(rects.map(rect => rect.id)).toEqual(['panorama', 'portrait', 'wide', 'square']);
  expect(new Set(rects.map(rect => rect.x + rect.w / 2)).size).toBe(1);
  rects.slice(1).forEach((rect, i) => expect(rect.y - rects[i].y - rects[i].h).toBe(ARRANGEMENT_GAP)); separated(next);
});
it('collage packs mixed proportions compactly, deterministically and without changing its input', () => {
  const original = structuredClone(source), next = apply(source, 'collage'); separated(next);
  expect(source).toEqual(original);
  expect(arrangeBoardImages([...source].reverse(), 'collage')).toEqual(arrangeBoardImages(source, 'collage'));
  const packed = box(next); expect(packed.width * packed.height).toBeLessThan(4 * 184 ** 2);
  expect(Math.abs(packed.x - box(source).x)).toBeLessThanOrEqual(.5);
  expect(Math.abs(packed.y - box(source).y)).toBeLessThanOrEqual(.5);
});
for (const mode of ['row', 'column', 'collage'] as const) it(`${mode} is stationary when repeated, including fractional aspect ratios and boundaries`, () => {
  for (const offset of [0, 100, 99_800]) {
    const input = source.map((image, i) => ({ ...image, x: offset, y: offset, aspect: [1.91, .713, 1.3333, 10][i] }));
    const once = apply(input, mode); let next = once;
    for (let i = 0; i < 40; i++) next = apply(next, mode);
    expect(next).toEqual(once); separated(next);
    expect(next.every(image => Number.isInteger(image.x) && image.x >= 0 && image.x <= 100_000 && Number.isInteger(image.y) && image.y >= 0 && image.y <= 100_000)).toBe(true);
  }
});
it('handles an empty/single selection and fallback sizes; rejects impossible lines and invalid data before saving', () => {
  expect(arrangeBoardImages([], 'row')).toEqual([]); expect(arrangeBoardImages(source.slice(0, 1), 'collage')).toEqual([]);
  expect(imageFootprint(NaN)).toEqual({ x: 0, y: 0, width: 172, height: 172 });
  expect(() => arrangeBoardImages([{ ...source[0], x: NaN }, source[1]], 'row')).toThrow('invalid positions');
  expect(() => arrangeBoardImages([source[0], source[0]], 'collage')).toThrow('invalid positions');
  const many = Array.from({ length: 1000 }, (_, i) => ({ id: String(i), x: 0, y: 0, aspect: 1 }));
  expect(() => arrangeBoardImages(many, 'row')).toThrow('Try Collage'); expect(() => arrangeBoardImages(many, 'column')).toThrow('Try Collage');
  separated(apply(many, 'collage'));
});
