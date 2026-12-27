import * as React from 'react';
import { createPortal } from 'react-dom';
import { GripVertical } from 'lucide-react';
import { previewBounds } from './previewView';
import type { PreviewCamera } from './useFollowRows';

type Point = { x: number; y: number };

export default function SampleGrip({ pane, board, zoom, origin, disabled, move }: Omit<PreviewCamera, 'onFrame'> & {
  origin: Point; disabled: boolean; move: (origin: Point) => void;
}) {
  const grip = React.useRef<HTMLButtonElement>(null);
  const drag = React.useRef<{ id: number; x: number; y: number; start: Point }>();
  React.useLayoutEffect(() => {
    const node = grip.current, region = pane.current, canvas = board.current?.querySelector('[data-testid="board-canvas"]');
    if (!node || !region || !canvas) return;
    const position = () => {
      const area = previewBounds(region), box = canvas.getBoundingClientRect();
      const bottom = region.querySelector('.staging-preview')?.getBoundingClientRect().top || area.bottom;
      const x = box.left + origin.x * zoom - area.left;
      const side = x > node.offsetWidth + 18;
      const y = box.top + origin.y * zoom - area.top - (side ? 0 : node.offsetHeight + 10);
      node.style.left = Math.max(6, Math.min(side ? x - node.offsetWidth - 12 : x, area.width - node.offsetWidth - 6)) + 'px';
      node.style.top = Math.max(6, Math.min(y, bottom - area.top - node.offsetHeight - 8)) + 'px';
    };
    position();
    const observer = new ResizeObserver(position);
    observer.observe(region);
    window.addEventListener('scroll', position, true);
    return () => { observer.disconnect(); window.removeEventListener('scroll', position, true); };
  }, [origin, zoom, board, pane]);
  const stop = (event: React.PointerEvent, cancel: boolean) => {
    const current = drag.current;
    if (current?.id !== event.pointerId) return;
    drag.current = undefined;
    if (cancel) move(current.start);
  };
  return pane.current && createPortal(<button type="button" ref={grip} className="sample-grip" disabled={disabled}
    title="Drag the sample or use arrow keys. Hold Shift for larger steps."
    onPointerDown={event => {
      if (event.button !== 0 || drag.current) return;
      event.stopPropagation(); event.preventDefault();
      event.currentTarget.focus({ preventScroll: true });
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY, start: origin };
    }}
    onPointerMove={event => {
      const d = drag.current;
      if (d?.id === event.pointerId) move({ x: d.start.x + (event.clientX - d.x) / zoom, y: d.start.y + (event.clientY - d.y) / zoom });
    }}
    onPointerUp={event => stop(event, false)} onPointerCancel={event => stop(event, true)} onLostPointerCapture={event => stop(event, true)}
    onKeyDown={event => {
      const direction = ({ ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1] } as Record<string, number[]>)[event.key];
      if (!direction) return;
      event.preventDefault(); event.stopPropagation();
      const step = event.shiftKey ? 30 : 10;
      move({ x: origin.x + direction[0] * step, y: origin.y + direction[1] * step });
    }}><GripVertical size={16} aria-hidden="true" />Move sample</button>, pane.current);
}
