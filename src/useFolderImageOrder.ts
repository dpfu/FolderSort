import * as React from 'react';
import { useAsyncTask } from './useAsyncTask';
import type { LibraryImage } from './libraryStore';
import type { ContentIndex } from './useContentAnalysis';

type Snapshot = { folderId: string; references: string; candidates: string; ids: string[] };
const emptyIds: string[] = [];

/** Freeze one complete folder profile until Refresh or folder navigation.
 * Filters, membership edits and background indexing cannot reshuffle this list. */
export function useFolderImageOrder(active: boolean, folderId: string | null, images: LibraryImage[], content: Pick<ContentIndex, 'folderOrder'>, dragging = false) {
  const references = images.filter(image => image.categoryId === folderId).map(image => image.id);
  const candidates = images.map(image => image.id);
  const referenceKey = references.join(','), candidateKey = candidates.join(',');
  const latest = React.useRef({ references, candidates, referenceKey, candidateKey });
  latest.current = { references, candidates, referenceKey, candidateKey };
  const { task, running, state } = useAsyncTask();
  const [snapshot, setSnapshot] = React.useState<Snapshot>();
  const [prepared, setPrepared] = React.useState<{ ticket: object; snapshot: Snapshot }>();
  const [revision, setRevision] = React.useState(0);
  const requestFolder = React.useRef<string>();
  const enabled = active && !!folderId && references.length > 0;
  const { folderOrder } = content;
  React.useEffect(() => {
    if (!enabled || !folderId) { task.cancel(); return; }
    requestFolder.current = folderId;
    setPrepared(undefined);
    const request = latest.current, ticket = task.begin('replace')!;
    void folderOrder(request.candidates, request.references).then(ids => {
      if (!task.owns(ticket)) return;
      setPrepared({ ticket, snapshot: { folderId, references: request.referenceKey, candidates: request.candidateKey, ids } });
    }).catch(cause => {
      task.fail(ticket, cause instanceof Error ? cause.message : 'Could not prepare folder similarity. Try Refresh.');
    });
    return () => task.cancel();
  }, [enabled, folderId, revision, folderOrder, task]);
  React.useLayoutEffect(() => {
    // A completed request must not move the browser card under an active pointer.
    if (!enabled || dragging || !prepared || prepared.snapshot.folderId !== folderId) return;
    if (task.complete(prepared.ticket)) setSnapshot(prepared.snapshot);
    setPrepared(undefined);
  }, [enabled, dragging, prepared, folderId, task]);
  const current = enabled && snapshot?.folderId === folderId ? snapshot : undefined;
  return {
    ids: current?.ids || emptyIds, loading: enabled && running, error: enabled && requestFolder.current === folderId ? state.error : '',
    stale: !!current && (current.references !== referenceKey || current.candidates !== candidateKey),
    refresh: () => setRevision(value => value + 1),
  };
}
