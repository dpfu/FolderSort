import type { BoardEdit } from './boardEdit';
import * as React from 'react';
import { createPortal } from 'react-dom';
import PreviewAccept from './PreviewAccept';
import { occupiedTiles, overlaps, previousRow, relatedRow, translateSlots, type PlacedRow } from './followRows';
import { useFollowRows, type PreviewCamera } from './useFollowRows';
import { draftColumns, previewBounds } from './previewView';
import { GripVertical, Plus, X } from 'lucide-react';
import { useStableCallback } from './useStableCallback';
import { usePreviewSession } from './usePreviewSession';
import type { ImageThumbnailCache } from './imageThumbnails';
import type { SimilarMatch } from './imageAnalysis';
import type { LibraryImage } from './libraryStore';
import type { BoardBounds } from './pileLayout';
import type { BoardMove } from './useImageIntake';
import { nextSuggestionOrigin, placeAnchoredBatch } from './imageIntakeLayout';
import BoardImagePreviews from './BoardImagePreviews';
import { capturePreviewFrameExit } from './previewFrame';
import { imageOnScopeBoard } from './stashBoard';
import { similarityCopy } from './similarityCopy';
import { consumePreview, emptyPreviewBatch, previewLocation, previewMoves, reconcilePreview, resizePreview, togglePreview, type PreviewBatch, type PreviewPlace, type PreviewPlacementActions } from './previewBatch';
import './board-suggestions.css';

export type SimilarityMethod = 'clip' | 'color';
type Point = { x: number; y: number };
type Draft = { batch: PreviewBatch<SimilarMatch>; cohort?: string; origin?: Point; reference?: Point; movement?: { pointerId: number; point: Point; origin: Point } };
const emptyDraft = (): Draft => ({ batch: emptyPreviewBatch() });
type Props = PreviewPlacementActions & PreviewCamera & {
  openRequest?: number; onOpenRequestHandled?: () => void;
  examples: string[]; destination: string; scopeId: string | null;
  count: number; onCount: (count: number) => void;
  queryKey: string; batches: Map<string, PlacedRow[]>;
  thumbnailCache: ImageThumbnailCache;
  clipEnabled: boolean; contentRevision: number;
  method: SimilarityMethod; disabled: boolean; images: Map<string, LibraryImage>; urls: Map<string, string>;
  positions: ReadonlyMap<string, Point>; groups: BoardBounds[];
  portal: HTMLElement | null; onPreview: (method: SimilarityMethod, count: number) => Promise<SimilarMatch[]>;
  onAdd: (matches: SimilarMatch[], moves: BoardMove[]) => Promise<BoardEdit>;
  onMethod: (method: SimilarityMethod) => void; onThumbnails: (ids: string[]) => void;
  onPlace: PreviewPlace; onHover: (point: Point | null) => void;
};

/** Search and layout are a temporary draft. Acceptance saves that exact draft. */
export default function SimilarImageAdd(props: Props) {
  const { scopeId, method, clipEnabled, contentRevision, queryKey, batches,
    disabled, images, urls, thumbnailCache, board, pane, positions, groups, zoom, portal } = props;
  const latest = React.useRef(props); latest.current = props;
  const button = React.useRef<HTMLButtonElement>(null), panel = React.useRef<HTMLDivElement>(null), previews = React.useRef<HTMLDivElement>(null);
  const [canvasHost, setCanvasHost] = React.useState<HTMLElement | null>(null);
  const { session, state } = usePreviewSession(emptyDraft());
  const open = state.phase !== 'closed', loading = state.phase === 'loading', adding = state.phase === 'accepting';
  const matches = state.data.batch.slots.flatMap(slot => slot.item ? [slot.item] : []), moves = previewMoves(state.data.batch), notice = state.notice;
  const owned = React.useRef(new Map<string, string>());
  const count = Math.min(12, props.count);
  const [choice, setChoice] = React.useState<SimilarityMethod>(method);
  const [draftAnnouncement, setDraftAnnouncement] = React.useState('');
  const [placementError, setPlacementError] = React.useState('');
  const draggingDraft = !!state.data.movement;
  const dockOffset = React.useRef<Point>({ x: 0, y: 0 });
  const cache = React.useRef(new Map<string, Promise<SimilarMatch[]>>());
  const id = React.useId();
  const layoutKey = [...positions].filter(([id]) => !owned.current.has(id)).map(([key, point]) => key + ':' + point.x + ':' + point.y).join('|')
    + groups.map(group => [group.x, group.y, group.width, group.height].join(':')).join('|');
  const allowed = (image: LibraryImage | undefined) => !!image && !imageOnScopeBoard(image, scopeId)
    && image.categoryId === null && (scopeId !== null || image.rootOnBoard === false)
    && (!owned.current.has(image.id) || owned.current.get(image.id) === previewLocation(image));
  const visibleMatches = matches.filter(match => allowed(images.get(match.id)));
  const visibleIds = new Set(visibleMatches.map(match => match.id));
  const visibleMoves = moves.filter(move => visibleIds.has(move.id));
  const retainedIds = new Set(previewMoves(state.data.batch, true).map(move => move.id));
  const retainedMatches = visibleMatches.filter(match => retainedIds.has(match.id)), retainedMoves = visibleMoves.filter(move => retainedIds.has(move.id));
  const occupied = React.useMemo(() => occupiedTiles(positions, groups), [positions, groups]);
  const conflicts = retainedMoves.filter(move => occupied.some(tile => overlaps(move, tile))).length;
  // Consent belongs only to the exact draft shown, including the checked subset.
  const [approved, setApproved] = React.useState<typeof state.data.batch>();
  const blocked = conflicts > 0 && approved !== state.data.batch;
  const batchKey = JSON.stringify([scopeId, props.examples]);
  const choiceCopy = similarityCopy[choice];

  React.useLayoutEffect(() => { setCanvasHost(board.current?.querySelector<HTMLElement>('[data-testid="board-canvas"]') || null); }, [board]);
  React.useEffect(() => () => { latest.current.onThumbnails([]); }, []);
  const columns = React.useRef(3);
  const camera = useFollowRows(props, visibleMoves, () => (panel.current?.offsetHeight ?? 0) + 20);
  const toggle = (id: string) => {
    setPlacementError('');
    session.update(draft => ({ ...draft, batch: togglePreview(draft.batch, id) }));
  };
  const close = useStableCallback((restoreFocus = false) => {
    if (session.accepting) return;
    setApproved(undefined);
    camera.finish(session.accepted);
    if (!session.close(emptyDraft())) return;
    latest.current.onThumbnails([]);
    if (restoreFocus) requestAnimationFrame(() => button.current?.focus({ preventScroll: true }));
  });
  const load = useStableCallback(async (next: SimilarityMethod, amount: number) => {
    if (next === 'clip' && !latest.current.clipEnabled) return;
    const task = session.load(); if (!task) return;
    setChoice(next); setDraftAnnouncement(''); setPlacementError('');
    const cacheKey = next;
    try {
      let pending = cache.current.get(cacheKey);
      // Freeze the cohort: quantity changes retain images and their slots.
      if (!pending) {
        pending = latest.current.onPreview(next, 24);
        cache.current.set(cacheKey, pending);
        if (cache.current.size > 24) cache.current.delete(cache.current.keys().next().value!);
      }
      const result = await pending;
      if (!session.owns(task)) return;
      const origin = session.current.data.origin; if (!origin) return;
      const current = session.current.data;
      const previous = current.cohort === cacheKey ? current.batch : emptyPreviewBatch<SimilarMatch>();
      // A fresh empty search has no slots. Vacancies left by successful drops
      // keep their positions/history so Undo can restore them.
      const slotCount = previous.slots.length ? amount : Math.min(amount, result.length);
      const grid = placeAnchoredBatch(Array.from({ length: slotCount }, (_, i) => String(i)), origin, columns.current);
      const points = current.batch.slots.length ? grid : relatedRow(grid, occupied, current.reference);
      // Expanding a draft at a world edge can translate all its slots together.
      const slots = previous.slots.slice(0, points.length).map((slot, i) => ({ ...slot, x: points[i].x, y: points[i].y }));
      const batch = resizePreview({ slots, pool: result }, points, id => allowed(latest.current.images.get(id)));
      const start = points[0] ?? origin;
      session.resolve(task, { ...current, origin: { x: start.x, y: start.y }, batch, cohort: cacheKey }, result.length ? '' : 'No images available in this search.');
      latest.current.onThumbnails(previewMoves(batch).map(move => move.id));
      if (!result.length) cache.current.delete(cacheKey);
    } catch (cause) {
      cache.current.delete(cacheKey);
      if (session.reject(task, cause instanceof Error ? cause.message : 'Could not find matches. Try again.', { ...session.current.data, batch: emptyPreviewBatch(), cohort: undefined })) latest.current.onThumbnails([]);
    }
  });
  const show = (focusControls: boolean) => {
    if (disabled || session.open) return;
    const references = props.examples.flatMap(id => positions.get(id) || []);
    if (!references.length) return;
    const reference = references.reduce((right, point) => point.x > right.x ? point : right);
    const previous = previousRow(batches.get(batchKey) || [], positions);
    const origin = nextSuggestionOrigin(reference, previous);
    columns.current = draftColumns(pane.current ? previewBounds(pane.current).width : 0, zoom);
    if (!session.show({ ...emptyDraft(), origin, reference: previous ? undefined : reference })) return;
    camera.begin(previous?.points ?? [reference]);
    dockOffset.current = { x: 0, y: 0 }; setDraftAnnouncement(''); void load(method, count);
    if (focusControls) requestAnimationFrame(() => panel.current?.querySelector('select')?.focus({ preventScroll: true }));
  };
  const accept = async () => {
    if (disabled || blocked || !retainedMatches.length || retainedMoves.length !== retainedMatches.length) return;
    const task = session.accept(); if (!task) return;
    const finishFrame = capturePreviewFrameExit(previews.current);
    try {
      const accepted = await latest.current.onAdd(retainedMatches, retainedMoves);
      if (!session.owns(task)) return;
      if (accepted.status === 'accepted') {
        session.resolve(task, session.current.data);
        const row = { left: state.data.batch.slots[0].x, moves: retainedMoves };
        batches.set(batchKey, [...(batches.get(batchKey) || []), row]);
        finishFrame(); close(true);
      } else session.reject(task, 'The board changed. Preview the suggestions again before adding them.');
    } catch (cause) { session.reject(task, cause instanceof Error ? cause.message : 'Could not add these images. Try again.'); }
  };

  React.useEffect(() => { if (props.openRequest) { show(true); props.onOpenRequestHandled?.(); } }, [props.openRequest]);
  const placeOne = async (id: string, commit: () => BoardEdit) => {
    if (latest.current.disabled || !allowed(latest.current.images.get(id)) || !session.current.data.batch.slots.some(slot => slot.item?.id === id)) return false;
    const task = session.accept(); if (!task) return false;
    owned.current.set(id, previewLocation(latest.current.images.get(id)!));
    try {
      const edit = commit();
      if (edit.status !== 'accepted') { owned.current.delete(id); session.cancel(task); return false; }
      const outcome = await edit.completion;
      if (outcome.status === 'failed') throw new Error(outcome.error);
      const current = session.current.data;
      session.resume(task, { ...current, batch: reconcilePreview(consumePreview(current.batch, id), id => allowed(latest.current.images.get(id))) });
      return true;
    } catch (cause) {
      owned.current.delete(id); session.reject(task, cause instanceof Error ? cause.message : 'Could not place this image.'); return false;
    }
  };

  React.useEffect(() => { cache.current.clear(); if (session.open && !session.accepting) void load(choice, count); }, [queryKey, adding]);
  React.useEffect(() => {
    if (!adding && !loading) session.update(draft => ({ ...draft, batch: reconcilePreview(draft.batch, id => allowed(images.get(id))) }));
  }, [images, adding, loading]);
  React.useEffect(() => {
    if (session.open && matches.length) return;
    cache.current.clear();
    // Finished indexing must not replace an already visible, accepted-in-place draft.
    if (session.open && choice === 'clip' && !matches.length && !loading) void load(choice, count);
  }, [contentRevision]);
  React.useEffect(() => { if (session.open && method !== choice) void load(method, count); }, [method]);
  React.useEffect(() => { if (!clipEnabled && session.open && choice === 'clip') void load('color', count); }, [clipEnabled]);
  React.useEffect(() => { if (session.open && !session.accepting) close(); }, [layoutKey]);
  React.useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !(event.target instanceof Element && event.target.closest('[data-context-menu], dialog')) && !session.accepting) { event.preventDefault(); event.stopPropagation(); close(true); }
    };
    const outsideBoard = (event: PointerEvent) => {
      if (event.target instanceof Node && !pane.current?.contains(event.target) && !panel.current?.contains(event.target) && !(event.target instanceof Element && event.target.closest('.undo-control, .workspace-view-controls, .workspace-actions, [data-context-menu], dialog')) && !session.accepting) close();
    };
    document.addEventListener('keydown', escape, true); document.addEventListener('pointerdown', outsideBoard, true);
    return () => { document.removeEventListener('keydown', escape, true); document.removeEventListener('pointerdown', outsideBoard, true); };
  }, [open, close]);
  React.useLayoutEffect(() => {
    if (!open) return;
    const place = () => {
      const bounds = pane.current?.getBoundingClientRect(), control = panel.current;
      const canvas = board.current?.querySelector<HTMLElement>('[data-testid="board-canvas"]'), canvasBounds = canvas?.getBoundingClientRect();
      if (!bounds || !control || !canvas || !canvasBounds || !session.current.data.origin) return;
      const scale = canvasBounds.width / canvas.offsetWidth;
      const frame = previews.current?.querySelector('.board-preview-frame')?.getBoundingClientRect();
      const left = (frame?.left ?? canvasBounds.left + session.current.data.origin!.x * scale - 6) + dockOffset.current.x;
      const top = (frame?.top ?? canvasBounds.top + session.current.data.origin!.y * scale) + dockOffset.current.y;
      const intake = pane.current?.querySelector('.staging-intake')?.getBoundingClientRect();
      const limit = (intake?.top || bounds.bottom) - 12;
      control.style.maxWidth = Math.max(0, bounds.width - 16) + 'px';
      control.style.left = Math.max(bounds.left + 8, Math.min(bounds.right - control.offsetWidth - 8, left)) + 'px';
      control.style.top = Math.max(bounds.top + 8, Math.min(limit - control.offsetHeight, top - control.offsetHeight - 12)) + 'px';
    };
    place(); const observer = new ResizeObserver(place);
    if (panel.current) observer.observe(panel.current); if (pane.current) observer.observe(pane.current);
    const frame = previews.current?.querySelector('.board-preview-frame'); if (frame) observer.observe(frame);
    const watcher = new MutationObserver(place), canvas = board.current?.querySelector('[data-testid="board-canvas"]');
    if (canvas) watcher.observe(canvas, { attributes: true, attributeFilter: ['style'] });
    window.addEventListener('scroll', place, true); window.addEventListener('resize', place);
    return () => { observer.disconnect(); watcher.disconnect(); window.removeEventListener('scroll', place, true); window.removeEventListener('resize', place); };
  }, [open, moves, zoom, notice, loading]);

  React.useLayoutEffect(() => {
    if (open && !loading && panel.current && visibleMoves.length) camera.follow(visibleMoves);
  }, [open, loading, state.data.batch.slots.length]);

  const moveDraft = (point: Point) => {
    setPlacementError('');
    session.update(draft => {
      const slots = translateSlots(draft.batch.slots, point);
      return { ...draft, origin: { x: slots[0].x, y: slots[0].y }, batch: { ...draft.batch, slots } };
    });
  };
  const moveBelow = () => {
    const slots = relatedRow(state.data.batch.slots, occupied);
    if (!slots.length || slots.some(slot => occupied.some(tile => overlaps(slot, tile)))) {
      setPlacementError('No space below. Drag the group to another area.');
      return;
    }
    dockOffset.current = { x: 0, y: 0 };
    moveDraft(slots[0]);
    camera.follow(slots);
    panel.current?.querySelector<HTMLButtonElement>('.board-suggestions__grip')?.focus({ preventScroll: true });
  };
  const pointerPoint = (event: React.PointerEvent): Point | undefined => {
    const canvas = board.current?.querySelector<HTMLElement>('[data-testid="board-canvas"]'), bounds = canvas?.getBoundingClientRect();
    if (!canvas || !bounds) return;
    const scale = bounds.width / canvas.offsetWidth;
    return { x: (event.clientX - bounds.left) / scale, y: (event.clientY - bounds.top) / scale };
  };
  const endDraftDrag = (event: React.PointerEvent<HTMLButtonElement>, cancelled = false) => {
    const drag = session.current.data.movement;
    if (!drag || drag.pointerId !== event.pointerId) return;
    session.update(draft => ({ ...draft, movement: undefined }));
    if (cancelled) moveDraft(drag.origin);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
    setDraftAnnouncement(cancelled ? 'Suggestion move cancelled.' : 'Suggestions moved. Add to place them here.');
  };

  return <>
    <button ref={button} type="button" className={props.examples.length > 1 ? 'selection-similar' : 'similar-image-add'}
      aria-label={props.examples.length > 1 ? undefined : 'Show related image suggestions'}
      title="Preview matches to the closest selected example" aria-expanded={open} aria-controls={open ? id : undefined} disabled={disabled}
      onPointerDown={event => event.stopPropagation()} onClick={event => { event.stopPropagation(); show(event.detail === 0); }}>
      {props.examples.length > 1 ? `Find similar (${props.examples.length})` : <Plus size={20} aria-hidden="true" />}
    </button>
    {open && <BoardImagePreviews host={canvasHost} previewRef={previews} moves={visibleMoves} images={images} urls={urls}
      thumbnails={thumbnailCache} label="Previewed suggestions" slots={state.data.batch.slots} disabled={disabled || loading || adding} zoom={zoom}
      onToggle={toggle} onDrop={(id, point, anchor) => placeOne(id, () => latest.current.onPlace(id, point, anchor))}
      onView={props.onViewPreview} onAddOne={(id, point) => {
        if (occupied.some(tile => overlaps(point, tile)) && (approved !== state.data.batch || !retainedIds.has(id))) {
          setPlacementError('Include this image and allow overlap, or move the group first.');
          return Promise.resolve(false);
        }
        return placeOne(id, () => latest.current.onPlaceInto(id, scopeId, point));
      }} onMoveOne={id => props.onMovePreview(id, destination => placeOne(id, () => latest.current.onPlaceInto(id, destination)))} onHover={props.onHover} />}
    {open && portal && createPortal(<section ref={panel} id={id} role="region" aria-label="Similar image suggestions" className={'board-suggestions' + (draggingDraft ? ' is-moving' : '')}
      aria-busy={loading || adding} onPointerDown={event => event.stopPropagation()} onClick={event => event.stopPropagation()} onKeyDown={event => event.stopPropagation()}>
      {conflicts > 0 && !loading && <div className="board-suggestions__overlap">
        <span role="status">{conflicts} {conflicts === 1 ? 'image overlaps' : 'images overlap'} existing work.</span>
        <button type="button" disabled={disabled || adding} onClick={moveBelow}>Move below</button>
        <label><input type="checkbox" checked={!blocked} disabled={disabled || adding}
          onChange={event => { setPlacementError(''); setApproved(event.target.checked ? state.data.batch : undefined); }} /> Allow overlap</label>
      </div>}
      {props.examples.length > 1 && <div className="board-suggestions__summary">Closest to any of {props.examples.length} selected examples</div>}
      <div className="board-suggestions__controls">
        <button type="button" className="board-suggestions__grip" aria-label="Move suggestions" title="Drag suggestions · Arrow keys to move, Shift for larger steps"
          disabled={disabled || loading || adding || !visibleMoves.length}
          onPointerDown={event => {
            if (event.button !== 0 || !session.current.data.origin) return;
            const point = pointerPoint(event); if (!point) return;
            const control = panel.current?.getBoundingClientRect(), frame = previews.current?.querySelector('.board-preview-frame')?.getBoundingClientRect();
            if (control && frame) dockOffset.current = { x: control.left - frame.left, y: control.top - (frame.top - control.height - 12) };
            event.preventDefault(); event.stopPropagation();
            session.update(draft => ({ ...draft, movement: { pointerId: event.pointerId, point, origin: { ...draft.origin! } } }));
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={event => {
            const drag = session.current.data.movement, point = pointerPoint(event);
            if (drag?.pointerId === event.pointerId && point) moveDraft({ x: drag.origin.x + point.x - drag.point.x, y: drag.origin.y + point.y - drag.point.y });
          }}
          onPointerUp={event => endDraftDrag(event)} onPointerCancel={event => endDraftDrag(event, true)} onLostPointerCapture={event => endDraftDrag(event, true)}
          onKeyDown={event => {
            const delta = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[event.key];
            if (!delta || !session.current.data.origin) return;
            event.preventDefault(); const step = event.shiftKey ? 30 : 10;
            moveDraft({ x: session.current.data.origin!.x + delta[0] * step, y: session.current.data.origin!.y + delta[1] * step });
            setDraftAnnouncement('Suggestions moved. Add to place them here.');
          }}><GripVertical size={15} aria-hidden="true" /></button>
        <select aria-label="Suggestion method" value={choice} disabled={disabled || adding} title={choiceCopy.explanation}
          onChange={event => {
            const next = event.currentTarget.value as SimilarityMethod;
            latest.current.onMethod(next);
            void load(next, count);
          }}>
          {clipEnabled && <option value="clip">Subject</option>}<option value="color">Color</option>
        </select>
        <select aria-label="Number of suggestions" value={count} title="Number of suggestions" disabled={disabled || adding}
          onChange={event => { const amount = Number(event.currentTarget.value); props.onCount(amount); void load(choice, amount); }}>
          {Array.from({ length: 12 }, (_, index) => <option key={index + 1} value={index + 1}>{index + 1}</option>)}
        </select>
        <PreviewAccept className="board-suggestions__accept" previews={previews} pane={pane} images={images} thumbnails={thumbnailCache}
          moves={visibleMoves} retained={retainedMoves} destination={props.destination} busy={disabled} adding={adding} loading={loading}
          blocked={blocked} onToggle={toggle} onAccept={accept} />
        <button type="button" className="board-suggestions__close" aria-label="Close similar image suggestions" title="Dismiss suggestions" disabled={adding} onClick={() => close(true)}><X size={16} /></button>
      </div>
      {placementError && <p className="board-suggestions__notice" role="status">{placementError}</p>}
      {!!draftAnnouncement && !loading && !notice && !blocked && <span className="sorting-workspace__visually-hidden" role="status">{draftAnnouncement}</span>}
      {!loading && !notice && !draftAnnouncement && <span className="sorting-workspace__visually-hidden" role="status">{retainedMoves.length} of {visibleMoves.length} images included.</span>}
      {(loading || notice) && <p role="status" className="board-suggestions__notice">{loading ? 'Finding images…' : notice}
        {!loading && <button type="button" disabled={disabled} onClick={() => { cache.current.clear(); void load(choice, count); }}>Try again</button>}
      </p>}
    </section>, portal)}
  </>;
}
