/** User-entered labels never define hierarchy. Imports still accept saved paths. */
export function folderLabelProblem(value: string): string | undefined {
  if (/[\/\\]/.test(value)) return 'Use a single name, without / or \\.';
  if (/[\x00-\x1f\x7f]/.test(value) || ['.', '..'].includes(value.trim())) return 'Choose another folder name.';
}

export function folderLabel(value: string): string {
  const problem = folderLabelProblem(value);
  if (problem) throw new Error(problem);
  return value.trim();
}
