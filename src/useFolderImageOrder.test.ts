// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { useFolderImageOrder } from './useFolderImageOrder';
import type { LibraryImage } from './libraryStore';
const image = (id: string, categoryId: string | null): LibraryImage => ({ id, categoryId, projectId: 'p', path: `${id}.png`, mime: 'image/png', size: 1, addedAt: 1 });
const images = [image('a', 'folder'), image('b', 'folder'), image('nested', 'child'), image('candidate', null)];
const deferred = () => { let resolve!: (ids: string[]) => void, reject!: (error: Error) => void; const promise = new Promise<string[]>((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
afterEach(cleanup);

it('uses direct members, freezes edits/background updates, and refreshes only on request', async () => {
  const folderOrder = vi.fn().mockResolvedValue(['candidate', 'a', 'b', 'nested']);
  const { result, rerender } = renderHook(({ loaded }) => useFolderImageOrder(true, 'folder', loaded, { folderOrder }), { initialProps: { loaded: images } });
  await act(async () => {});
  expect(folderOrder).toHaveBeenCalledWith(['a', 'b', 'nested', 'candidate'], ['a', 'b']);
  expect(result.current.ids[0]).toBe('candidate');
  const changed = [...images.map(item => item.id === 'candidate' ? { ...item, categoryId: 'folder' } : item), image('new', null)];
  rerender({ loaded: changed });
  expect(folderOrder).toHaveBeenCalledOnce(); expect(result.current.stale).toBe(true);
  expect(result.current.ids).toEqual(['candidate', 'a', 'b', 'nested']);
  await act(async () => { result.current.refresh(); });
  expect(folderOrder).toHaveBeenLastCalledWith(['a', 'b', 'nested', 'candidate', 'new'], ['a', 'b', 'candidate']);
  expect(result.current.stale).toBe(false);
});
it('ignores late results after navigation or leaving folder ordering', async () => {
  const old = deferred(), next = deferred(), folderOrder = vi.fn().mockReturnValueOnce(old.promise).mockReturnValueOnce(next.promise);
  const { result, rerender } = renderHook(({ folder, active }) => useFolderImageOrder(active, folder, images, { folderOrder }), { initialProps: { folder: 'folder', active: true } });
  rerender({ folder: 'child', active: true });
  await act(async () => { next.resolve(['nested', 'candidate']); });
  expect(result.current.ids).toEqual(['nested', 'candidate']);
  await act(async () => { old.resolve(['a', 'b']); });
  expect(result.current.ids).toEqual(['nested', 'candidate']);
  rerender({ folder: 'child', active: false });
  expect(result.current.ids).toEqual([]); expect(result.current.loading).toBe(false);
});
it('keeps the displayed ranking during a failed refresh and supports retry', async () => {
  const folderOrder = vi.fn().mockResolvedValueOnce(['a', 'candidate']).mockRejectedValueOnce(new Error('CLIP is paused')).mockResolvedValueOnce(['candidate', 'a']);
  const { result } = renderHook(() => useFolderImageOrder(true, 'folder', images, { folderOrder }));
  await act(async () => {});
  await act(async () => { result.current.refresh(); });
  expect(result.current.error).toBe('CLIP is paused'); expect(result.current.ids).toEqual(['a', 'candidate']);
  await act(async () => { result.current.refresh(); });
  expect(result.current.error).toBe(''); expect(result.current.ids).toEqual(['candidate', 'a']);
});
it('does not request a ranking for Staging, empty folders, or inactive ordering', async () => {
  const folderOrder = vi.fn();
  const { rerender } = renderHook(({ folder, active }) => useFolderImageOrder(active, folder, images, { folderOrder }), { initialProps: { folder: null as string | null, active: true } });
  rerender({ folder: 'empty', active: true }); rerender({ folder: 'folder', active: false });
  await act(async () => {}); expect(folderOrder).not.toHaveBeenCalled();
});
it('holds completed results until a drag ends without restarting the request', async () => {
  const pending = deferred(), folderOrder = vi.fn().mockReturnValue(pending.promise);
  const { result, rerender } = renderHook(({ dragging }) => useFolderImageOrder(true, 'folder', images, { folderOrder }, dragging), { initialProps: { dragging: false } });
  rerender({ dragging: true });
  await act(async () => { pending.resolve(['candidate', 'a']); });
  expect(result.current.ids).toEqual([]); expect(result.current.loading).toBe(true);
  rerender({ dragging: false });
  expect(result.current.ids).toEqual(['candidate', 'a']); expect(result.current.loading).toBe(false);
  expect(folderOrder).toHaveBeenCalledOnce();
});
