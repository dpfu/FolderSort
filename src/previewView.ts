// On phones the collapsed folder rail sits over the board instead of beside it.
export function previewBounds(pane: HTMLElement) {
  const box = pane.getBoundingClientRect();
  const rail = pane.closest('.sorting-workspace')?.querySelector('.folder-sidebar')?.getBoundingClientRect();
  const right = rail?.width && rail.left > box.left ? Math.min(rail.left, box.right) : box.right;
  return { left: box.left, right, width: right - box.left, top: box.top, bottom: box.bottom };
}

export function draftColumns(width: number, scale: number) {
  return Math.max(1, Math.min(3, Math.floor(((width - 24) / scale + 12) / 184)));
}

export function needsReview(root: HTMLElement, pane: HTMLElement) {
  const bounds = previewBounds(pane);
  const cells = root.querySelectorAll<HTMLElement>('[data-suggestion-preview]');
  const seen: DOMRect[] = [];
  for (const cell of cells) {
    const rect = cell.getBoundingClientRect();
    if (rect.width < 80 || rect.left < bounds.left - .5 || rect.right > bounds.right + .5 ||
        rect.top < bounds.top - .5 || rect.bottom > bounds.bottom + .5) return true;
    if (seen.some(r => r.left < rect.right - 1 && r.right > rect.left + 1 &&
        r.top < rect.bottom - 1 && r.bottom > rect.top + 1)) return true;
    seen.push(rect);
    const input = cell.querySelector('input');
    if (!input) return true;
    const box = input.getBoundingClientRect();
    if (document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) !== input) return true;
  }
  return false;
}
