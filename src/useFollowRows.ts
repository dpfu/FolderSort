import * as React from 'react';
import { previewBounds } from './previewView';
import type { StashCamera } from './stashView';
import { useStableCallback } from './useStableCallback';
import { rowCamera } from './followRows';

type Point = { x: number; y: number };
export type PreviewCamera = { board: React.RefObject<HTMLDivElement>; pane: React.RefObject<HTMLDivElement>;
  zoom: number; onFrame: (camera: StashCamera) => void };

function sameView(a: StashCamera, b: StashCamera) {
  return a.zoom === b.zoom && Math.abs(a.x - b.x) * a.zoom < 1 && Math.abs(a.y - b.y) * a.zoom < 1;
}

export function useFollowRows({ board, pane, zoom, onFrame }: PreviewCamera, draft: Point[], inset: () => number) {
  const session = React.useRef<{ before: StashCamera; expected: StashCamera; previous: Point[] }>();
  const current = () => {
    const node = board.current, canvas = node?.querySelector('[data-testid="board-canvas"]')?.getBoundingClientRect();
    if (!node || !canvas) return;
    const box = node.getBoundingClientRect();
    return { x: (box.left + node.clientWidth / 2 - canvas.left) / zoom,
      y: (box.top + node.clientHeight / 2 - canvas.top) / zoom, zoom };
  };
  const begin = (previous: Point[]) => {
    const before = current();
    if (before) session.current = { before, expected: before, previous };
  };
  const follow = (points: Point[]) => {
    const state = session.current, view = current(), region = pane.current;
    if (!state || !view || !region || !points.length) return;
    if (!sameView(view, state.expected)) { session.current = undefined; return; }
    const bounds = previewBounds(region), box = region.getBoundingClientRect();
    const intake = region.querySelector('.staging-intake, .staging-preview')?.getBoundingClientRect();
    // A large draft can temporarily reduce the scale. Fit each new size up to the opening zoom.
    const next = rowCamera({ ...view, zoom: state.before.zoom }, { width: box.width, height: box.height, right: box.right - bounds.right,
      top: inset(), bottom: Math.max(0, intake ? box.bottom - intake.top : 0) }, points, state.previous);
    if (!sameView(next, view)) { state.expected = next; onFrame(next); }
  };
  const reframe = useStableCallback(() => follow(draft));
  React.useEffect(() => {
    const region = pane.current;
    if (!region || !draft.length) return;
    let width = region.clientWidth, height = region.clientHeight, pending = 0;
    const observer = new ResizeObserver(() => {
      if (width === region.clientWidth && height === region.clientHeight) return;
      width = region.clientWidth; height = region.clientHeight;
      // Let the board restore its world center before checking for manual navigation.
      cancelAnimationFrame(pending);
      pending = requestAnimationFrame(reframe);
    });
    observer.observe(region);
    return () => { observer.disconnect(); cancelAnimationFrame(pending); };
  }, [pane, draft.length, reframe]);
  const finish = (accepted: boolean) => {
    const state = session.current, view = current();
    session.current = undefined;
    if (!accepted && state && view && sameView(view, state.expected) && !sameView(view, state.before)) onFrame(state.before);
  };
  return { begin, follow, finish };
}
