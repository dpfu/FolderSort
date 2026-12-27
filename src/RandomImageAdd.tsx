import type { BoardEdit } from './boardEdit';
import * as React from 'react';
import { createPortal } from 'react-dom';
import PreviewAccept from './PreviewAccept';
import { Crosshair, Shuffle, X } from 'lucide-react';
import BoardImagePreviews from './BoardImagePreviews';
import { capturePreviewFrameExit } from './previewFrame';
import { previewBounds } from './previewView';
import SampleGrip from './SampleGrip';
import { useFollowRows, type PreviewCamera } from './useFollowRows';
import { clearRow, footprint, overlaps, previousRow, translateSlots } from './followRows';
import type { BoardBounds } from './pileLayout';
import { placeAnchoredBatch, readIntakeView } from './imageIntakeLayout';
import { MAX_RANDOM_BATCH } from './useRootIntake';
import { shuffled } from './useBrowserOrder';
import { useStableCallback } from './useStableCallback';
import { usePreviewSession } from './usePreviewSession';
import { consumePreview, emptyPreviewBatch, previewLocation, previewMoves, reconcilePreview, resizePreview, togglePreview, type PreviewPlace, type PreviewPlacementActions } from './previewBatch';
import type { BoardMove } from './useImageIntake';
import type { LibraryImage } from './libraryStore';
import type { ImageThumbnailCache } from './imageThumbnails';
import './staging-intake.css';

type Point = { x: number; y: number };
export default function RandomImageAdd({ candidateIds, count, board, pane, zoom, onFrame, groups, history, host, images, thumbnails, urls, disabled, positions, groupLayoutKey, onCount, onAccept, onClose, onPlace, onHover, onPlaceInto, onViewPreview, onMovePreview }: PreviewPlacementActions & PreviewCamera & {
  candidateIds: string[]; count: number; groups: BoardBounds[]; history: BoardMove[][];
  host: HTMLElement | null; images: Map<string, LibraryImage>; thumbnails: ImageThumbnailCache; urls: Map<string, string>;
  disabled: boolean; positions: ReadonlyMap<string, Point>; groupLayoutKey: string; onCount: (count: number) => void;
  onAccept: (moves: BoardMove[]) => BoardEdit; onClose: (restoreFocus?: boolean) => void; onPlace: PreviewPlace; onHover: (point: Point | null) => void;
}) {
  const current = React.useRef({ images, onAccept, onClose, onPlace, disabled }); current.current = { images, onAccept, onClose, onPlace, disabled };
  const controls = React.useRef<HTMLElement>(null), previews = React.useRef<HTMLDivElement>(null);
  const [canvasHost, setCanvasHost] = React.useState<HTMLElement | null>(null);
  const [amount, setAmount] = React.useState(() => Math.max(1, Math.min(MAX_RANDOM_BATCH, count, candidateIds.length)));
  const [pool] = React.useState(() => candidateIds.map(id => ({ id })));
  const { session, state } = usePreviewSession(emptyPreviewBatch<{ id: string }>(), true);
  const owned = React.useRef(new Map<string, string>());
  const allowed = (id: string) => { const image = current.current.images.get(id); return image?.categoryId === null && image.rootOnBoard === false && (!owned.current.has(id) || owned.current.get(id) === previewLocation(image)); };
  const moves = previewMoves(state.data), retained = previewMoves(state.data, true), adding = session.accepting;
  const available = candidateIds.filter(allowed);
  const layoutKey = [...positions].filter(([id]) => !owned.current.has(id)).map(([id, point]) => `${id}:${point.x}:${point.y}`).join('|') + groupLayoutKey;
  const camera = useFollowRows({ board, pane, zoom, onFrame }, state.data.slots, () => 54);
  const occupied = React.useMemo(() => [...groups, ...Array.from(positions.values(), point => ({ ...point, width: 172, height: 172 }))], [positions, groups]);
  const conflict = retained.some(p => occupied.some(r => overlaps(p, r)));
  const move = (point: Point) => session.update(batch => ({ ...batch, slots: translateSlots(batch.slots, point) }));
  const center = () => {
    const view = readIntakeView(board.current, pane.current, zoom, 96);
    if (!view || !state.data.slots.length) return;
    const rect = footprint(state.data.slots);
    move({ x: view.x + (view.width - rect.width) / 2, y: view.y + (view.height - rect.height) / 2 });
  };
  const initialLayout = React.useRef(layoutKey);
  const close = useStableCallback((focus: boolean = false) => {
    const accepted = session.accepted;
    if (session.close(emptyPreviewBatch())) { camera.finish(accepted); current.current.onClose(focus); }
  });
  React.useLayoutEffect(() => {
    setCanvasHost(board.current?.querySelector<HTMLElement>('[data-testid="board-canvas"]') || null);
    const view = readIntakeView(board.current, pane.current, zoom, 96);
    if (!view || !pane.current) return;
    const slots = session.current.data.slots;
    const grid = placeAnchoredBatch(Array.from({ length: amount }, (_, i) => String(i)), { x: 0, y: 0 });
    const origin = slots[0];
    const rect = footprint(grid);
    const previous = previousRow(history, positions);
    if (!slots.length) camera.begin(previous);
    const last = previous.length ? footprint(previous) : undefined;
    // Reserve room for the unscaled handle between rows, even on a phone.
    const width = previewBounds(pane.current).width;
    const gap = Math.ceil(56 / Math.max(.4, Math.min(1, (width - 32) / rect.width)));
    const start = last ? { x: last.x, y: last.y + last.height + gap } : {
      x: Math.max(0, Math.round(view.x + (view.width - rect.width) / 2)),
      y: Math.max(0, Math.round(view.y + (view.height - rect.height) / 2)),
    };
    const points = translateSlots(grid, origin || clearRow({ ...rect, ...start }, occupied));
    session.update(batch => resizePreview({ ...batch, pool, slots: batch.slots.map((slot, i) => points[i]
      ? { ...slot, x: points[i].x, y: points[i].y } : slot) }, points, allowed));
    camera.follow(points);
  }, [amount]);
  React.useEffect(() => { if (!adding) session.update(batch => reconcilePreview(batch, allowed)); }, [images, adding]);
  React.useLayoutEffect(() => { controls.current?.querySelector('button')?.focus({ preventScroll: true }); }, [host]);
  React.useEffect(() => {
    if (layoutKey !== initialLayout.current && !session.accepted && !session.accepting) close();
  }, [layoutKey, close]);
  React.useEffect(() => {
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape' && !(event.target instanceof Element && event.target.closest('[data-context-menu], dialog')) && !session.accepted && !session.accepting) { event.preventDefault(); event.stopPropagation(); close(true); } };
    const outside = (event: PointerEvent) => { if (event.target instanceof Element && !event.target.closest('.undo-control, .workspace-view-controls, .workspace-actions, [data-context-menu], dialog') && !pane.current?.contains(event.target)) close(); };
    document.addEventListener('keydown', escape, true); document.addEventListener('pointerdown', outside, true);
    return () => { document.removeEventListener('keydown', escape, true); document.removeEventListener('pointerdown', outside, true); };
  }, [close, pane]);
  const placeOne = async (id: string, commit: () => BoardEdit) => {
    if (current.current.disabled || !allowed(id) || !session.current.data.slots.some(slot => slot.item?.id === id)) return false;
    const task = session.accept(); if (!task) return false;
    owned.current.set(id, previewLocation(current.current.images.get(id)!));
    try {
      const edit = commit();
      if (edit.status !== 'accepted') { owned.current.delete(id); session.cancel(task); return false; }
      const outcome = await edit.completion;
      if (outcome.status === 'failed') throw new Error(outcome.error);
      session.resume(task, reconcilePreview(consumePreview(session.current.data, id), allowed));
      return true;
    } catch (cause) {
      owned.current.delete(id); session.reject(task, cause instanceof Error ? cause.message : 'Could not place this image.'); return false;
    }
  };
  const refresh = () => {
    const seen = new Set(moves.map(move => move.id));
    const ids = [...shuffled(available.filter(id => !seen.has(id))), ...shuffled(available.filter(id => seen.has(id)))];
    session.update(batch => reconcilePreview({ slots: batch.slots.map(slot => ({ ...slot, item: undefined, included: true, history: [] })), pool: ids.map(id => ({ id })) }, allowed));
  };
  const toggle = (id: string) => session.update(batch => togglePreview(batch, id));
  const accept = () => {
    if (disabled || conflict || !retained.length) return;
    const task = session.accept(); if (!task) return;
    const finishFrame = capturePreviewFrameExit(previews.current);
    try {
      if (current.current.onAccept(retained).status === 'accepted') { session.resolve(task, session.current.data); finishFrame(); close(true); }
      else session.reject(task, 'The board changed. Preview these images again before adding them.');
    } catch (cause) { session.reject(task, cause instanceof Error ? cause.message : 'Could not add these images.'); }
  };
  return <>
    {state.data.slots.length > 0 && <SampleGrip pane={pane} board={board} zoom={zoom} origin={state.data.slots[0]} move={move} disabled={disabled || adding} />}
    <BoardImagePreviews host={canvasHost} previewRef={previews} moves={moves} slots={state.data.slots} images={images} urls={urls} thumbnails={thumbnails} label="Random image previews"
      disabled={disabled || adding} zoom={zoom} onToggle={toggle} onDrop={(id, point, anchor) => placeOne(id, () => current.current.onPlace(id, point, anchor))} onHover={onHover}
      onView={onViewPreview} onAddOne={(id, point) => placeOne(id, () => onPlaceInto(id, null, point))} onMoveOne={id => onMovePreview(id, destination => placeOne(id, () => onPlaceInto(id, destination)))} />
    {host && createPortal(<section ref={controls} className="staging-preview" role="region" aria-label="Random image previews"
      onPointerDown={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
      {conflict && <p className="sample-overlap" role="status">Overlap. Move the sample.
        <button type="button" onClick={() => {
          const point = clearRow(footprint(state.data.slots), occupied);
          move(point);
          camera.follow(translateSlots(state.data.slots, point));
        }}>Move below</button></p>}
      <PreviewAccept placement blocked={conflict} className="staging-preview__accept" previews={previews} pane={pane} images={images} thumbnails={thumbnails}
        moves={moves} retained={retained} destination="Staging" busy={disabled} adding={adding} onToggle={toggle} onAccept={accept} />
      <select aria-label="Number of preview images" value={amount} disabled={disabled || adding || !available.length}
        onChange={event => { const value = Number(event.currentTarget.value); setAmount(value); onCount(value); }}>
        {Array.from({ length: Math.max(amount, Math.min(MAX_RANDOM_BATCH, available.length)) }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
      </select>
      <button type="button" className="staging-preview__icon" aria-label="Try other random images" title="Try other random images" disabled={disabled || adding || available.length <= moves.length} onClick={refresh}><Shuffle size={17} /></button>
      <button type="button" className="staging-preview__icon" aria-label="Bring sample here" title="Move sample to the center of this view" disabled={disabled || adding} onClick={center}><Crosshair size={17} /></button>
      <button type="button" className="staging-preview__icon" aria-label="Dismiss random image previews" title="Dismiss previews · Escape" disabled={adding} onClick={() => close(true)}><X size={17} /></button>
      {state.notice && <p role="alert">{state.notice}</p>}
      <span className="sorting-workspace__visually-hidden" role="status">{retained.length} of {moves.length} images included. Not added yet.</span>
    </section>, host)}
  </>;
}
