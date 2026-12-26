import { expect, it } from 'vitest';
import { folderLabel, folderLabelProblem } from './folderLabel';

it('rejects path separators and control characters instead of changing hierarchy or silently replacing text', () => {
  for (const value of ['dataviz/infographics', 'data\\charts', '../outside', '..', '.', 'x\0y', 'x\ny']) {
    expect(folderLabelProblem(value)).toBeTruthy();
    expect(() => folderLabel(value)).toThrow();
  }
  expect(folderLabel('  Data & charts  ')).toBe('Data & charts');
  expect(folderLabel('資料 — 100%')).toBe('資料 — 100%');
});
