// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useBoardArrangement } from './useBoardArrangement';
import type { LibraryImage } from './libraryStore';

const mocks = vi.hoisted(() => ({ thumbnail: vi.fn(), blob: vi.fn(), decode: vi.fn(), release: vi.fn() }));
vi.mock('./libraryStore', () => ({ getImageThumbnail: mocks.thumbnail, getImageBlob: mocks.blob }));
vi.mock('./decodeImage', () => ({ decodeImage: mocks.decode }));
const images: LibraryImage[] = [0, 1, 2].map(i => ({ id: String(i), projectId: 'p', path: `${i}.png`, categoryId: null, rootOnBoard: true, placement: 'board', boardX: 100 + i * 300, boardY: 100 + i * 100, size: 1, mime: 'image/png', addedAt: 1 }));
const ids = new Set(['0', '1']), board = { current: null };
beforeEach(() => { vi.clearAllMocks(); mocks.thumbnail.mockResolvedValue(new Blob()); mocks.blob.mockResolvedValue(new Blob()); mocks.decode.mockResolvedValue({ image: { naturalWidth: 200, naturalHeight: 100 }, release: mocks.release }); });
afterEach(cleanup);
const deferred = () => { let resolve!: (value: any) => void; const promise = new Promise<any>(yes => { resolve = yes; }); return { promise, resolve }; };

it('reads only the selected images, releases decoders and caches sizes for repeated layouts', async () => {
  const onPlace = vi.fn().mockReturnValue({ status: 'unchanged' }), onNotice = vi.fn();
  const { result, rerender } = renderHook(({ current }) => useBoardArrangement({ scopeId: null, images: current, selectedIds: ids, board, blocked: false, onPlace, onNotice }), { initialProps: { current: images } });
  await act(async () => { await result.current.arrange('collage'); });
  expect(mocks.decode).toHaveBeenCalledTimes(2); expect(mocks.release).toHaveBeenCalledTimes(2);
  expect(onPlace.mock.calls[0][0].map((move: any) => move.id).sort()).toEqual(['0', '1']);
  await act(async () => { await result.current.arrange('column'); });
  const column = onPlace.mock.calls[1][0];
  rerender({ current: images.map(image => ({ ...image, visual: { version: 1, width: 199, height: 100, hash: '0000000000000000' } })) });
  await act(async () => { await result.current.arrange('column'); });
  expect(onPlace.mock.calls[2][0]).toEqual(column);
  expect(mocks.decode).toHaveBeenCalledTimes(2); expect(onNotice).not.toHaveBeenCalled();
});
it('cancels late decoding after selection/navigation changes or Escape without edits', async () => {
  const pending = deferred(), onPlace = vi.fn(), onNotice = vi.fn(); mocks.decode.mockReturnValue(pending.promise);
  const { result, rerender } = renderHook(({ selectedIds, scopeId }) => useBoardArrangement({ scopeId, images, selectedIds, board, blocked: false, onPlace, onNotice }), { initialProps: { selectedIds: ids, scopeId: null as string | null } });
  let done!: Promise<void>;
  act(() => { done = result.current.arrange('collage'); });
  rerender({ selectedIds: new Set(['0', '2']), scopeId: 'other' });
  await act(async () => { pending.resolve({ image: { naturalWidth: 200, naturalHeight: 100 }, release: mocks.release }); await done; });
  expect(onPlace).not.toHaveBeenCalled(); expect(result.current.running).toBe(false);
  rerender({ selectedIds: ids, scopeId: null }); const next = deferred(); mocks.decode.mockReturnValue(next.promise);
  act(() => { done = result.current.arrange('row'); });
  act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  await act(async () => { next.resolve({ image: { naturalWidth: 100, naturalHeight: 100 }, release: mocks.release }); await done; });
  expect(onPlace).not.toHaveBeenCalled(); expect(onNotice).not.toHaveBeenCalled();
});
it('falls back from a corrupt thumbnail to the original, and uses a square for unreadable placeholders', async () => {
  const onPlace = vi.fn().mockReturnValue({ status: 'unchanged' }); mocks.decode.mockRejectedValue(new Error('Unreadable'));
  const { result } = renderHook(() => useBoardArrangement({ scopeId: null, images, selectedIds: ids, board, blocked: false, onPlace, onNotice: vi.fn() }));
  await act(async () => { await result.current.arrange('row'); });
  expect(mocks.blob).toHaveBeenCalledTimes(2); expect(onPlace).toHaveBeenCalledOnce();
  const moves = onPlace.mock.calls[0][0]; expect(Math.abs(moves[0].x - moves[1].x)).toBe(184);
});
it('refuses mixed-board selections, a concurrent move, and duplicate commands while preparing', async () => {
  const onPlace = vi.fn().mockReturnValue({ status: 'unchanged' }), pending = deferred(); mocks.decode.mockReturnValue(pending.promise);
  const { result, rerender } = renderHook(({ current }) => useBoardArrangement({ scopeId: null, images: current, selectedIds: ids, board, blocked: false, onPlace, onNotice: vi.fn() }), { initialProps: { current: images } });
  let done!: Promise<void>; act(() => { done = result.current.arrange('row'); });
  await act(async () => { await result.current.arrange('column'); });
  expect(mocks.thumbnail).toHaveBeenCalledTimes(2);
  rerender({ current: images.map(image => image.id === '0' ? { ...image, boardX: 999 } : image) });
  await act(async () => { pending.resolve({ image: { naturalWidth: 100, naturalHeight: 100 }, release: mocks.release }); await done; });
  expect(onPlace).not.toHaveBeenCalled();
  rerender({ current: images.map(image => image.id === '0' ? { ...image, rootOnBoard: false } : image) });
  await act(async () => { await result.current.arrange('row'); }); expect(onPlace).not.toHaveBeenCalled();
});
