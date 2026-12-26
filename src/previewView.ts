import type { BoardMove } from './useImageIntake';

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

// Keep the zoom and the draft fixed. An oversized draft uses review instead
// of moving the camera to a different, still incomplete part of the batch.
export function revealOffset(start: number, end: number, min: number, max: number) {
  if (end - start > max - min) return 0;
  if (start < min) return Math.floor(start - min);
  if (end > max) return Math.ceil(end - max);
  return 0;
}

export function revealDraft(board: HTMLElement, pane: HTMLElement, panel: HTMLElement, moves: BoardMove[], zoom: number) {
  const canvas = board.querySelector('[data-testid="board-canvas"]')?.getBoundingClientRect();
  if (!canvas || !moves.length) return;
  const bounds = previewBounds(pane);
  const bottom = pane.querySelector('.staging-intake')?.getBoundingClientRect().top ?? bounds.bottom;
  const left = canvas.left + Math.min(...moves.map(move => move.x)) * zoom;
  const right = canvas.left + (Math.max(...moves.map(move => move.x)) + 172) * zoom;
  const top = canvas.top + Math.min(...moves.map(move => move.y)) * zoom;
  const end = canvas.top + (Math.max(...moves.map(move => move.y)) + 172) * zoom;
  const safeTop = bounds.top + panel.offsetHeight + 28;
  if (end - top > bottom - 12 - safeTop || right - left > bounds.width - 24) return;
  const dx = revealOffset(left, right, bounds.left + 12, bounds.right - 12);
  const dy = revealOffset(top, end, safeTop, bottom - 12);
  if (!dx && !dy) return;
  board.scrollBy(dx, dy);
}

export function needsReview(root: HTMLElement, pane: HTMLElement) {
  const bounds = previewBounds(pane);
  const cells = root.querySelectorAll<HTMLElement>('[data-suggestion-preview]');
  const seen: DOMRect[] = [];
  for (const cell of cells) {
    const rect = cell.getBoundingClientRect();
    if (rect.left < bounds.left - .5 || rect.right > bounds.right + .5 ||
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
