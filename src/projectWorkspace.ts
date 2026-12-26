import { readBoardPreferences } from './categoryBoard';
import { readStashView } from './stashView';
import { readImageBrowserView } from './imageBrowserView';
import { readBrowserOrder } from './useBrowserOrder';
import { readFolderSidebar } from './useFolderSidebar';
import { readImageReviewPreferences, snapshotImageReviewPreferences, reviewDestinationKey } from './imageReviewPreferences';
import { snapshotIntakePreferences } from './useRootIntake';
import { captureMountedWorkspace } from './projectWorkspaceEvents';

/** Optional, versioned view data alongside the existing v2 image/folder records. */
export type ProjectWorkspace = {
  version: 1;
  board: ReturnType<typeof readBoardPreferences>;
  view: ReturnType<typeof readStashView>;
  browser: ReturnType<typeof readImageBrowserView>;
  order: ReturnType<typeof readBrowserOrder>;
  sidebar: ReturnType<typeof readFolderSidebar>;
  review: ReturnType<typeof readImageReviewPreferences>;
  intake: ReturnType<typeof snapshotIntakePreferences>;
};
const object = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const readValue = (value: unknown) => (_key: string) => JSON.stringify(value);

/** Reuse the views' bounded parsers; saved IDs may reference only this project. */
export function parseProjectWorkspace(value: unknown, folderIds: ReadonlySet<string>, imageIds: ReadonlySet<string>): ProjectWorkspace | undefined {
  if (value === undefined) return;
  if (!object(value) || value.version !== 1 || ['board', 'view', 'browser', 'order', 'sidebar', 'review', 'intake'].some(key => !object(value[key])))
    throw new Error('Invalid saved project workspace.');
  const folders = (ids: string[]) => ids.filter(id => folderIds.has(id));
  const board = readBoardPreferences('', readValue(value.board));
  board.anchors = Object.fromEntries(Object.entries(board.anchors).filter(([id]) => folderIds.has(id)));
  board.expanded = folders(board.expanded);
  const view = readStashView('', readValue(value.view));
  if (view.active && !folderIds.has(view.active)) view.active = null;
  view.cameras = Object.fromEntries(Object.entries(view.cameras).filter(([id]) => id === 'root' || folderIds.has(id)));
  const browser = readImageBrowserView('', readValue({ ...(value.browser as object), version: 2 }));
  if (browser.stash !== 'all' && !folderIds.has(browser.stash)) browser.stash = 'all';
  const order = readBrowserOrder('', readValue(value.order));
  order.ids = order.ids.filter(id => imageIds.has(id));
  const sidebar = readFolderSidebar('', readValue(value.sidebar)); sidebar.expanded = folders(sidebar.expanded);
  // Ignore deleted/foreign destinations before de-duplicating keys, so a stale
  // binding cannot consume a key that belongs to a retained folder.
  const review = readImageReviewPreferences('', readValue(value.review), id => id === 'staging' || id.startsWith('folder:') && folderIds.has(id.slice(7)));
  review.expanded = folders(review.expanded);
  const intake = value.intake as Record<string, unknown>;
  const count = (value: unknown, max: number) => typeof value === 'number' && Number.isFinite(value) ? Math.max(1, Math.min(max, Math.floor(value))) : 3;
  return { version: 1, board, view, browser, order, sidebar, review,
    intake: { random: count(intake.random, 24), related: count(intake.related, 12), seen: intake.seen === true } };
}

export function captureProjectWorkspace(projectId: string, folderIds: ReadonlySet<string>, imageIds: ReadonlySet<string>): ProjectWorkspace | undefined {
  if (typeof window === 'undefined') return;
  const mounted = captureMountedWorkspace(projectId);
  return parseProjectWorkspace({ version: 1,
    board: mounted.board || readBoardPreferences(projectId), view: mounted.view || readStashView(projectId),
    browser: mounted.browser || readImageBrowserView(projectId), order: mounted.order || readBrowserOrder(projectId),
    sidebar: mounted.sidebar || readFolderSidebar(projectId), review: snapshotImageReviewPreferences(projectId),
    intake: snapshotIntakePreferences(projectId) }, folderIds, imageIds);
}

/** Restoring creates fresh records. Rewrite every folder/image reference with them. */
export function remapProjectWorkspace(value: ProjectWorkspace, folderIds: ReadonlyMap<string, string>, imageIds: ReadonlyMap<string, string>): ProjectWorkspace {
  const folders = (ids: string[]) => ids.flatMap(id => folderIds.has(id) ? [folderIds.get(id)!] : []);
  const folderRecord = <T,>(values: Record<string, T>, root = false) => Object.fromEntries(Object.entries(values).flatMap(([id, data]) =>
    id === 'root' && root ? [[id, data]] : folderIds.has(id) ? [[folderIds.get(id)!, data]] : []));
  const shortcuts = Object.fromEntries(Object.entries(value.review.shortcuts).flatMap(([id, key]) => id === 'staging' ? [[id, key]] :
    folderIds.has(id.slice(7)) ? [[reviewDestinationKey(folderIds.get(id.slice(7))!), key]] : []));
  return { ...value,
    board: { ...value.board, anchors: folderRecord(value.board.anchors), expanded: folders(value.board.expanded) },
    view: { active: value.view.active ? folderIds.get(value.view.active) || null : null, cameras: folderRecord(value.view.cameras, true) },
    browser: { ...value.browser, stash: value.browser.stash === 'all' ? 'all' : folderIds.get(value.browser.stash) || 'all' },
    order: { ...value.order, ids: value.order.ids.flatMap(id => imageIds.has(id) ? [imageIds.get(id)!] : []) },
    sidebar: { ...value.sidebar, expanded: folders(value.sidebar.expanded) },
    review: { ...value.review, expanded: folders(value.review.expanded), shortcuts },
  };
}

/** Write only known keys for the new project; roll them back if import cannot finish. */
export function restoreProjectWorkspace(projectId: string, value: ProjectWorkspace): () => void {
  const entries: Array<[string, string | null]> = [
    [`folder-sort-board:${projectId}`, JSON.stringify(value.board)],
    [`folder-sort-stash-view:${projectId}`, JSON.stringify(value.view)],
    [`folder-sort-browser:${projectId}`, JSON.stringify({ ...value.browser, version: 2 })],
    [`folder-sort-browser-order:${projectId}`, JSON.stringify(value.order)],
    [`folder-sort-folder-sidebar:${projectId}`, JSON.stringify(value.sidebar)],
    [`folder-sort-image-review:${projectId}`, JSON.stringify(value.review)],
    [`folder-sort-preview-count:${projectId}:random`, String(value.intake.random)],
    [`folder-sort-preview-count:${projectId}:related`, String(value.intake.related)],
    [`folder-sort-starter:${projectId}`, value.intake.seen ? 'done' : null],
    [`folder-sort-board-appearance:${projectId}`, '2'],
  ];
  const previous: Array<[string, string | null]> = [];
  const rollback = () => previous.forEach(([key, saved]) => { try { if (saved === null) localStorage.removeItem(key); else localStorage.setItem(key, saved); } catch { /* Keep other projects untouched. */ } });
  try {
    for (const [key] of entries) previous.push([key, localStorage.getItem(key)]);
    for (const [key, saved] of entries) { if (saved === null) localStorage.removeItem(key); else localStorage.setItem(key, saved); }
  } catch {
    rollback(); throw new Error('Could not restore the saved project views. Check available browser storage and try again.');
  }
  return rollback;
}
