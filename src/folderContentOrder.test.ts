import { expect, it } from 'vitest';
import { contentMatches, folderContentOrder, normalizeVector } from './contentSimilarity';

const vector = (x: number, y = 0) => {
  const values = new Float32Array(512); values[0] = x; values[1] = y; return normalizeVector(values);
};
it('ranks the combined folder theme ahead of a match to only one member', () => {
  const references = [{ id: 'a', vector: vector(1) }, { id: 'b', vector: vector(0, 1) }];
  const candidates = [{ id: 'only-a', vector: vector(1) }, { id: 'shared', vector: vector(1, 1) }, { id: 'only-b', vector: vector(0, 1) }];
  expect(contentMatches(candidates, references, 3)[0].id).toBe('only-a');
  expect(folderContentOrder(candidates, references)).toEqual(['shared', 'only-a', 'only-b']);
  expect(folderContentOrder(candidates, references.reverse())).toEqual(['shared', 'only-a', 'only-b']);
});
it('gives each reference image one vote, retaining deterministic ties and all candidates', () => {
  const a = { id: 'a', vector: vector(1) }, b = { id: 'b', vector: vector(0, 1) };
  expect(folderContentOrder([b, a], [a, a, b])).toEqual(['b', 'a']);
  expect(folderContentOrder([b, a], [])).toEqual([]);
  expect(folderContentOrder([b, a], [a, { id: 'opposite', vector: vector(-1) }])).toEqual(['b', 'a']);
});
it('uses the complete 512-dimensional vectors for a large folder without dropping candidates', () => {
  const axis = (index: number) => { const values = new Float32Array(512); values[index] = 1; return values; };
  const refs = Array.from({ length: 100 }, (_, i) => ({ id: `r${i}`, vector: axis(400) }));
  const candidates = Array.from({ length: 1000 }, (_, i) => ({ id: `c${i}`, vector: axis(i === 997 ? 400 : 2) }));
  const order = folderContentOrder(candidates, refs);
  expect(order[0]).toBe('c997'); expect(new Set(order).size).toBe(1000);
});
