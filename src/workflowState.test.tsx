/** @vitest-environment jsdom */
import * as React from 'react';
import 'fake-indexeddb/auto';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useActionHistory, type ProjectAction } from './useActionHistory';
import { useBoardActions } from './useBoardActions';
import { reverseLayout, saveTileLayout } from './tileLayout';
import { restoreStashAnchor, useBoardPreferences } from './useBoardPreferences';
import { filterBrowserImages, readImageBrowserView, browserGeometry } from './imageBrowserView';
import { fitBoardView, revealBoardItem } from './stashView';
import { addImages, listCategories, createCategory, createProject, listImages, placeImagesOnBoard, saveImageMetadata, type LibraryImage, type LibraryCategory } from './libraryStore';
import { useProjectCommands } from './useProjectCommands';
import { ForegroundOperations } from './foregroundOperations';
import { usePreviewCount } from './useRootIntake';

afterEach(() => { cleanup(); localStorage.clear(); });
it('keeps preview counts separate by project and preview kind', () => {
  const first = renderHook(() => usePreviewCount('count-project', 'related', 12));
  act(() => first.result.current.setCount(5)); first.unmount();
  expect(renderHook(() => usePreviewCount('count-project', 'related', 12)).result.current.count).toBe(5);
  expect(renderHook(() => usePreviewCount('count-project', 'random', 24)).result.current.count).toBe(3);
  expect(renderHook(() => usePreviewCount('other-project', 'related', 12)).result.current.count).toBe(3);
});
it('retains the session count when storage cannot save the updated preference', () => {
  localStorage.setItem('folder-sort-preview-count:quota-project:related', '3');
  const write = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('Quota'); });
  try {
    const first = renderHook(() => usePreviewCount('quota-project', 'related', 12));
    act(() => first.result.current.setCount(7)); first.unmount();
    expect(renderHook(() => usePreviewCount('quota-project', 'related', 12)).result.current.count).toBe(7);
  } finally { write.mockRestore(); }
});
const image = (id: string, categoryId: string | null, placement: 'board' | 'tray' = 'tray'): LibraryImage => ({ id, projectId: 'p', path: `${id}.png`, mime: 'image/png', size: 1, addedAt: 1, categoryId, placement });
const stashes: LibraryCategory[] = ['Parent', 'Parent/Child', 'Other'].map((name, index) => ({ id: String(index), name, projectId: 'p', createdAt: 1 }));

it('keeps assignment filters independent of board placement and includes nested stashes', () => {
  const images = [image('a', null, 'board'), { ...image('waiting', null), rootOnBoard: false }, image('b', '0'), image('c', '1'), image('d', '2', 'board')];
  const view = { filter: 'all' as const, stash: 'all', inFolder: false, query: '' };
  expect(filterBrowserImages(images, stashes, null, { ...view, filter: 'unsorted' }).map(image => image.id)).toEqual(['a', 'waiting']);
  expect(filterBrowserImages(images, stashes, null, { ...view, filter: 'sorted' }).map(image => image.id)).toEqual(['b', 'c', 'd']);
  expect(filterBrowserImages(images, stashes, null, { ...view, stash: '0' }).map(image => image.id)).toEqual(['b', 'c']);
  expect(filterBrowserImages(images, stashes, null, { ...view, inFolder: true }).map(image => image.id)).toEqual(['a', 'waiting']);
  expect(filterBrowserImages(images, stashes, '0', { ...view, inFolder: true }).map(image => image.id)).toEqual(['b']);
  expect(filterBrowserImages(images, stashes, null, { ...view, query: 'child' }).map(image => image.id)).toEqual(['c']);
  expect(images.map(image => image.categoryId)).toEqual([null, null, '0', '1', '2']);
});

it('recovers malformed preferences and computes a scrollable bounded grid for 3000 images', () => {
  localStorage.setItem('folder-sort-browser:p', '{broken');
  expect(readImageBrowserView('p').filter).toBe('all');
  localStorage.setItem('folder-sort-browser:p', JSON.stringify({ width: 9999, size: -10, filter: 'missing', focus: 9 }));
  expect(readImageBrowserView('p')).toMatchObject({ width: 1200, size: 72, filter: 'all', focus: 0 });
  const grid = browserGeometry(344, 96, 3000);
  expect(grid.columns).toBe(3);
  expect(grid.imageWidth * grid.columns + 12 * (grid.columns - 1) + grid.padding * 2).toBeCloseTo(344);
  expect(grid.rowHeight).toBeGreaterThan(grid.imageHeight + 24);
  expect(grid.height).toBeGreaterThan(grid.imageHeight * 1000);
});

it('updates legacy browser defaults while retaining intentional sizing and filters', () => {
  localStorage.setItem('folder-sort-browser:p', JSON.stringify({ width: 344, size: 96, filter: 'sorted', query: 'test' }));
  expect(readImageBrowserView('p')).toMatchObject({ size: 120, filter: 'sorted', query: 'test' });
  expect(readImageBrowserView('p').width).toBeGreaterThan(344);
  localStorage.setItem('folder-sort-browser:p', JSON.stringify({ version: 2, width: 344, size: 96 }));
  expect(readImageBrowserView('p')).toMatchObject({ width: 344, size: 96 });
  localStorage.setItem('folder-sort-browser:p', JSON.stringify({ width: 400, size: 144 }));
  expect(readImageBrowserView('p')).toMatchObject({ width: 400, size: 144 });
});

it('migrates the old folder filter and safely restores the browser position', () => {
  localStorage.setItem('folder-sort-browser:p', JSON.stringify({ version: 2, onBoard: true, scrollTop: 820 }));
  expect(readImageBrowserView('p')).toMatchObject({ inFolder: true, scrollTop: 820 });
  localStorage.setItem('folder-sort-browser:p', JSON.stringify({ inFolder: false, onBoard: true, scrollTop: -10 }));
  expect(readImageBrowserView('p')).toMatchObject({ inFolder: false, scrollTop: 0 });
  expect(readImageBrowserView('other')).toMatchObject({ inFolder: false, scrollTop: 0 });
});

it('restores stash anchors in a new workspace instance without replacing other anchors or projects', () => {
  const first = renderHook(() => useBoardPreferences('p'));
  act(() => first.result.current[1](current => ({ ...current, anchors: { a: { x: 40, y: 80 }, b: { x: 200, y: 80 } } })));
  first.unmount();
  const reopened = renderHook(() => useBoardPreferences('p'));
  const other = renderHook(() => useBoardPreferences('other'));
  act(() => restoreStashAnchor('p', 'a', { x: 24, y: 80 }));
  expect(reopened.result.current[0].anchors).toEqual({ a: { x: 24, y: 80 }, b: { x: 200, y: 80 } });
  expect(other.result.current[0].anchors).toEqual({});
  reopened.unmount();
  act(() => restoreStashAnchor('p', 'a', { x: 8, y: 80 }));
  expect(renderHook(() => useBoardPreferences('p')).result.current[0].anchors.a).toEqual({ x: 8, y: 80 });
});

const action = (projectId: string, message: string): ProjectAction => ({ projectId, kind: 'layout', label: 'Undo move', message, detail: '', restored: '', restore: async () => {} });
it('undoes batched edits in order, rejects stale async records and ends history on project switch', () => {
  const { result, rerender } = renderHook(({ id }) => useActionHistory(id), { initialProps: { id: 'a' } });
  act(() => { result.current.remember(action('a', 'first')); result.current.remember(action('a', 'second')); });
  expect(result.current.current?.message).toBe('second');
  act(() => result.current.pop(result.current.current!.id));
  expect(result.current.current?.message).toBe('first');
  rerender({ id: 'b' });
  act(() => { result.current.remember(action('a', 'late')); result.current.invalidateFrom(0); });
  expect(result.current.current).toBeNull();
  act(() => result.current.remember(action('b', 'new')));
  rerender({ id: 'a' }); expect(result.current.current).toBeNull();
});

it('has no history before a project exists and rejects writes for another project', () => {
  const { result } = renderHook(() => useActionHistory());
  expect(result.current.current).toBeNull();
  act(() => result.current.remember(action('foreign', 'late')));
  expect(result.current.current).toBeNull();
});

it('restores rapid layout and folder moves in order, preserving persisted analysis metadata', async () => {
  const project = await createProject('History');
  await addImages(project.id, [{ path: 'a.png', file: new File(['image'], 'a.png', { type: 'image/png' }) }]);
  const initial = await listImages(project.id);
  const { result } = renderHook(() => {
    const [images, setImages] = React.useState(initial), [saving, setSaving] = React.useState(0);
    const history = useActionHistory(project.id);
    const actions = useBoardActions({ projectId: project.id, images, setImages, onSaving: setSaving,
      onRefresh: async () => setImages(await listImages(project.id)), onMessage: () => {}, onError: cause => { throw new Error(cause); }, remember: history.remember, invalidateFrom: history.invalidateFrom });
    return { images, saving, history, actions, async undo() { const entry = history.current!; await entry.restore(); setImages(await listImages(project.id)); history.pop(entry.id); } };
  });
  act(() => { result.current.actions.place([{ id: initial[0].id, x: 100, y: 200, boardScope: null }]); result.current.actions.place([{ id: initial[0].id, x: 400, y: 500, boardScope: null }]); });
  await waitFor(() => expect(result.current.saving).toBe(0));
  expect((await listImages(project.id))[0].boardX).toBe(400);
  const visual = { version: 1, width: 320, height: 160, hash: '0123456789abcdef' };
  await saveImageMetadata(project.id, [{ id: initial[0].id, visual }]);
  await act(async () => { await result.current.undo(); });
  expect(result.current.images[0]).toMatchObject({ boardX: 100, boardY: 200, visual });
  const folder = await createCategory(project.id, 'Destination');
  act(() => result.current.actions.place([{ id: initial[0].id, x: 32, y: 120, boardScope: folder.id }]));
  await waitFor(() => expect(result.current.saving).toBe(0));
  expect(result.current.images[0].categoryId).toBe(folder.id);
  expect((await listImages(project.id))[0].categoryId).toBe(folder.id);
  await act(async () => { await result.current.undo(); });
  expect(result.current.images[0]).toMatchObject({ placement: 'board', boardX: 100, boardY: 200, visual });
  await act(async () => { await result.current.undo(); });
  expect(result.current.images[0].placement).toBe(initial[0].placement);
  expect(result.current.history.current).toBeNull();
});

it('fits distant images and stashes without mutating their coordinates', () => {
  const items = [{ x: 100, y: 200, width: 172, height: 172 }, { x: 3500, y: 1800, width: 236, height: 248 }];
  const copy = structuredClone(items), view = fitBoardView(items, 900, 700);
  expect(view.zoom).toBeLessThan(.45);
  for (const item of items) {
    expect((item.x - view.x) * view.zoom + 450).toBeGreaterThanOrEqual(31);
    expect((item.x + item.width - view.x) * view.zoom + 450).toBeLessThanOrEqual(869);
  }
  expect(items).toEqual(copy);
  const staged = fitBoardView(items, 390, 400, 80);
  for (const item of items) {
    expect((item.y - staged.y) * staged.zoom + 200).toBeGreaterThanOrEqual(31);
    expect((item.y + item.height - staged.y) * staged.zoom + 200).toBeLessThanOrEqual(400 - 80 - 31);
  }
});

it('reveals a clipped stash with the smallest camera shift, zooming only when the viewport is too small', () => {
  const item = { x: 400, y: 500, width: 200, height: 182 }, camera = { x: 500, y: 600, zoom: 1 };
  expect(revealBoardItem(item, camera, 800, 600)).toEqual(camera);
  const returned = revealBoardItem(item, { x: 500, y: 300, zoom: 1 }, 800, 400);
  expect(returned).toEqual({ x: 500, y: 498, zoom: 1 });
  const narrow = revealBoardItem(item, camera, 180, 160);
  expect(narrow.zoom).toBeLessThan(1);
  expect((item.x - narrow.x) * narrow.zoom + 90).toBeGreaterThanOrEqual(16);
  expect((item.y + item.height - narrow.y) * narrow.zoom + 80).toBeLessThanOrEqual(144);
  expect(item).toEqual({ x: 400, y: 500, width: 200, height: 182 });
});


it('distinguishes optimistic acceptance from a failed save and restores durable state/history', async () => {
  const project = await createProject('Write failure');
  await addImages(project.id, [{ path: 'failure.png', file: new File(['image'], 'failure.png', { type: 'image/png' }) }]);
  const initial = await listImages(project.id), errors: string[] = [];
  const { result } = renderHook(() => {
    const [images, setImages] = React.useState(initial), [saving, setSaving] = React.useState(0);
    const history = useActionHistory(project.id);
    const actions = useBoardActions({ projectId: project.id, images, setImages, onSaving: setSaving,
      onRefresh: async () => setImages(await listImages(project.id)), onMessage: () => {}, onError: error => errors.push(error), remember: history.remember, invalidateFrom: history.invalidateFrom });
    return { images, saving, history, actions };
  });
  const put = IDBObjectStore.prototype.put;
  const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function(this: IDBObjectStore, value, key) {
    if (this.name === 'images') throw new DOMException('Storage full', 'QuotaExceededError');
    return key === undefined ? put.call(this, value) : put.call(this, value, key);
  });
  try {
    let edit!: ReturnType<typeof result.current.actions.place>;
    act(() => { edit = result.current.actions.place([{ id: initial[0].id, x: 42, y: 96, boardScope: null }]); });
    expect(edit.status).toBe('accepted'); expect(result.current.images[0].boardX).toBe(42);
    if (edit.status !== 'accepted') throw new Error('Expected optimistic acceptance');
    const completion = edit.completion;
    await act(async () => { expect(await completion).toEqual({ status: 'failed', error: expect.stringContaining('Storage full') }); });
    expect(result.current.saving).toBe(0); expect(result.current.history.current).toBeNull();
    expect(result.current.images).toEqual(initial); expect(errors).toEqual([expect.stringContaining('Storage full')]);
  } finally { spy.mockRestore(); }
});

it('arrangement records one position-only Undo, ignores repetition and rejects queued or reassigned targets', async () => {
  const project = await createProject('Arrangement history');
  await addImages(project.id, [0, 1, 2].map(i => ({ path: `${i}.png`, file: new File(['image'], `${i}.png`, { type: 'image/png' }) })));
  const imported = await listImages(project.id);
  await placeImagesOnBoard(project.id, imported.slice(0, 2).map((image, i) => ({ id: image.id, x: 100 + i * 300, y: 300 + i * 100 })));
  const initial = await listImages(project.id);
  const onSaved = vi.fn();
  const { result } = renderHook(() => {
    const [images, setImages] = React.useState(initial), history = useActionHistory(project.id);
    const actions = useBoardActions({ projectId: project.id, images, setImages, onSaving: () => {}, onRefresh: async () => setImages(await listImages(project.id)), onMessage: () => {}, onError: () => {}, onSaved, remember: history.remember, invalidateFrom: history.invalidateFrom });
    return { images, setImages, history, actions };
  });
  const options = { intent: 'arrange' as const }, targets = imported.slice(0, 2).map((image, i) => ({ id: image.id, x: 200 + i * 184, y: 350 }));
  act(() => {
    expect(result.current.actions.place([{ id: imported[2].id, x: 1, y: 1 }], options).status).toBe('unchanged');
    expect(result.current.actions.place([{ ...targets[0], boardScope: 'other' }], options).status).toBe('unchanged');
    expect(result.current.actions.place([{ ...targets[0], x: NaN }], options).status).toBe('unchanged');
  });
  expect(result.current.history.current).toBeNull();
  await act(async () => { const edit = result.current.actions.place(targets, options); if (edit.status !== 'accepted') throw new Error('Expected arrangement'); expect(await edit.completion).toEqual({ status: 'saved' }); });
  expect(result.current.history.current).toMatchObject({ kind: 'layout', label: 'Undo arrangement' });
  const entry = result.current.history.current!;
  act(() => { expect(result.current.actions.place(targets, options)).toEqual({ status: 'unchanged' }); });
  expect(result.current.history.current!.id).toBe(entry.id);
  expect(onSaved).toHaveBeenCalledOnce();
  await act(async () => {
    await entry.restore();
    result.current.setImages(await listImages(project.id));
    result.current.history.pop(entry.id);
  });
  expect(result.current.images).toEqual(initial);

  // Another tab moved one selected image. The entire stale arrangement must fail.
  await placeImagesOnBoard(project.id, [{ id: initial[1].id, x: 600, y: 400 }]);
  const newer = await listImages(project.id);
  await act(async () => {
    const edit = result.current.actions.place(targets, options);
    if (edit.status !== 'accepted') throw new Error('Expected an attempted save');
    expect(await edit.completion).toMatchObject({ status: 'failed', error: expect.stringMatching(/board changed/i) });
  });
  expect(await listImages(project.id)).toEqual(newer);
  expect(result.current.images).toEqual(newer);
  expect(result.current.history.current).toBeNull();
});

it('checks large arrangements by ID without reading or writing folder preferences', async () => {
  const { id } = await createProject('Large arrangement');
  await addImages(id, Array.from({ length: 65 }, (_, i) => ({
    path: i + '.png', file: new File([String(i)], i + '.png', { type: 'image/png' }),
  })));
  const rows = await listImages(id);
  expect(rows).toHaveLength(65);
  const positions = rows.map((image, i) => ({ id: image.id, x: 200 * i, y: 120 }));
  await placeImagesOnBoard(id, positions);
  const initial = await listImages(id);
  const layout = { scope: null, folders: [], images: positions.map(({ id, x, y }) => ({ id, from: { x, y }, x: 32, y: x + 120 })).reverse() };
  const get = vi.spyOn(Storage.prototype, 'getItem');
  const set = vi.spyOn(Storage.prototype, 'setItem');
  try {
    await saveTileLayout(id, layout);
    expect((await listImages(id)).map(r => [r.id, r.boardX, r.boardY])).toEqual(rows.map((r, i) => [r.id, 32, 200 * i + 120]));
    await saveTileLayout(id, reverseLayout(layout));
    expect(await listImages(id)).toEqual(initial);
    expect(get).not.toHaveBeenCalledWith('folder-sort-board:' + id);
    expect(set).not.toHaveBeenCalledWith('folder-sort-board:' + id, expect.anything());
  } finally { get.mockRestore(); set.mockRestore(); }
});

it('records a committed edit and consumes its Undo even when both refreshes fail', async () => {
  const project = await createProject('Offline view');
  const folder = await createCategory(project.id, 'Before');
  const operations = new ForegroundOperations();
  const setError = vi.fn();
  const refresh = vi.fn().mockRejectedValue(new Error('Read failed'));
  const { result } = renderHook(() => {
    const history = useActionHistory(project.id);
    const commands = useProjectCommands({
      library: { activeId: project.id, projects: [project], categories: [folder], images: [], setImages: vi.fn(), setProjects: vi.fn() },
      operations, history, boardSaves: 0, setSelected: vi.fn(), refresh, setError, setMessage: vi.fn(),
    });
    return { history, commands };
  });
  await act(async () => { await result.current.commands.renameStash(folder.id, 'After'); });
  expect((await listCategories(project.id))[0].name).toBe('After');
  expect(result.current.history.current?.kind).toBe('rename');
  expect(setError).toHaveBeenLastCalledWith(expect.stringContaining('was saved'));
  await act(async () => { await result.current.commands.undoRecent(); });
  expect((await listCategories(project.id))[0].name).toBe('Before');
  expect(result.current.history.current).toBeNull();
  expect(setError).toHaveBeenLastCalledWith(expect.stringContaining('was saved'));
  expect(operations.busy).toBe(false);
});
