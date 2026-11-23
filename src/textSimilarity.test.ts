import { expect, it } from 'vitest';
import { labelMatches, normalizeVector } from './contentSimilarity';
const vector = (x: number, y = 0) => { const value = new Float32Array(512); value[0] = x; value[1] = y; return normalizeVector(value); };
it('ranks names using every image rather than the single best matching image', () => {
  const images = [{ id: 'one', vector: vector(1) }, { id: 'two', vector: vector(0, 1) }];
  const labels = [{ label: 'Shared', vector: vector(1, 1) }, { label: 'Only first', vector: vector(1) }];
  expect(labelMatches(images, labels, 3).map(match => match.label)).toEqual(['Shared', 'Only first']);
  expect(labelMatches([], labels, 3)).toEqual([]);
});
