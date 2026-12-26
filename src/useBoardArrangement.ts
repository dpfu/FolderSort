import * as React from 'react';
import { useAsyncTask } from './useAsyncTask';
import { useTimedValue } from './useTimedValue';
import { useStableCallback } from './useStableCallback';
import { decodeImage } from './decodeImage';
import { getImageBlob, getImageThumbnail, type LibraryImage } from './libraryStore';
import { imageOnScopeBoard } from './stashBoard';
import type { CategoryBoardGroup } from './categoryBoard';
import { arrangeSelection, type Arrangement, type ArrangementTransition } from './boardArrangement';
import type { BoardEdit } from './boardEdit';
import type { BoardMove } from './useImageIntake';

const cancelled = () => new DOMException('Arrangement cancelled', 'AbortError');
/** Read only selected originals, two at a time, when saved/visible sizes are missing. */
export function useBoardArrangement({ scopeId, images, selectedIds, folders = [], board, blocked, onPlace, onNotice }: {
  scopeId: string | null; images: LibraryImage[]; selectedIds: ReadonlySet<string>; board: React.RefObject<HTMLDivElement>; blocked: boolean;
  folders?: CategoryBoardGroup[]; onPlace: (moves: BoardMove[], folders: BoardMove[]) => BoardEdit; onNotice: (message: string) => void;
}) {
  const { task, running } = useAsyncTask();
  const controller = React.useRef<AbortController>();
  const ratios = React.useRef(new Map<string, number>());
  const latest = React.useRef({ blocked, scopeId, images, folders }); latest.current = { blocked, scopeId, images, folders };
  const [empty] = React.useState(() => new Map<string, ArrangementTransition>());
  const [transitions, setTransitions] = useTimedValue(empty, 260);
  const selectionKey = JSON.stringify([[...selectedIds].sort(), folders.map(item => item.id).sort()]);
  const cancel = useStableCallback(() => { controller.current?.abort(); task.cancel(); });
  React.useEffect(() => { cancel(); return cancel; }, [scopeId, selectionKey, cancel]);
  React.useEffect(() => {
    if (!running) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') cancel(); };
    document.addEventListener('keydown', escape, true); return () => document.removeEventListener('keydown', escape, true);
  }, [running, cancel]);
  const arrange = useStableCallback(async (mode: Arrangement, ids: string[] = [...selectedIds]) => {
    if (blocked || running || ids.length + folders.length < 2) return;
    const requested = new Set(ids), selected = images.filter(image => requested.has(image.id));
    if (selected.length !== requested.size || selected.some(image => !imageOnScopeBoard(image, scopeId))) return;
    const ticket = task.begin(); if (!ticket) return;
    const abort = new AbortController(); controller.current = abort;
    const mounted = new Map<string, HTMLImageElement | null>();
    for (const node of board.current?.querySelectorAll<HTMLElement>('[data-testid^="card-"]') || []) mounted.set(node.dataset.testid!.slice(5), node.querySelector('img'));
    try {
      const sizes = new Map<string, number>(); let next = 0;
      const prepare = async () => {
        while (next < selected.length) {
          const image = selected[next++], photo = mounted.get(image.id), visual = image.visual;
          // Thumbnail rounding/virtualization must not alter a repeated layout.
          let ratio = ratios.current.get(image.id) || (photo?.naturalWidth && photo.naturalHeight ? photo.naturalWidth / photo.naturalHeight
            : visual?.width && visual.height ? visual.width / visual.height : undefined);
          if (!ratio) {
            for (const read of [getImageThumbnail, getImageBlob]) {
              if (abort.signal.aborted) throw cancelled();
              try {
                const blob = await read(image.id); if (!blob) continue;
                const decoded = await decodeImage(blob, abort.signal);
                try { ratio = decoded.image.naturalWidth / decoded.image.naturalHeight; } finally { decoded.release(); }
                if (ratio) break;
              } catch (cause) { if (abort.signal.aborted) throw cause; }
            }
          }
          if (abort.signal.aborted) throw cancelled();
          sizes.set(image.id, ratio || 1); if (ratio) ratios.current.set(image.id, ratio);
        }
      };
      await Promise.all([prepare(), prepare()]);
      if (!task.owns(ticket)) return;
      // Selection and navigation invalidate the ticket; dragging or a concurrent
      // move must also leave this old plan without an effect.
      const current = latest.current;
      const currentImages = new Map(current.images.map(image => [image.id, image]));
      const positions = new Map(current.folders.map(item => [item.id, item]));
      const moved = folders.some(({ id, x, y }) => positions.get(id)?.x !== x || positions.get(id)?.y !== y);
      if (current.blocked || current.scopeId !== scopeId || moved || selected.some(image => {
        const now = currentImages.get(image.id);
        return !now || !imageOnScopeBoard(now, scopeId) || now.boardX !== image.boardX || now.boardY !== image.boardY;
      })) { task.complete(ticket); return; }
      if (selected.some(image => image.boardX === undefined || image.boardY === undefined)) throw new Error('These images are still being placed. Try Arrange again.');
      const { images: moves, folders: anchors } = arrangeSelection(selected.map(image => ({ id: image.id, x: image.boardX!, y: image.boardY!, aspect: sizes.get(image.id)! })), folders, mode);
      const edit = onPlace(moves, anchors);
      if (edit.status === 'accepted') {
        const before = new Map(selected.map(image => [image.id, image]));
        setTransitions(new Map(moves.filter(move => mounted.has(move.id)).map(move => [move.id, { from: { x: before.get(move.id)!.boardX!, y: before.get(move.id)!.boardY! }, to: { x: move.x, y: move.y } }])));
      }
      task.complete(ticket);
    } catch (cause) {
      if (task.owns(ticket)) { task.complete(ticket); if (!abort.signal.aborted) onNotice(cause instanceof Error ? cause.message : 'Could not arrange images.'); }
    }
  });
  return { arrange, running, transitions };
}
