/** @vitest-environment jsdom */
import { act, cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import type { LibraryImage } from './imageStore';
import { PreviewChecks, PreviewIssues } from './PreviewChecks';

const store = vi.hoisted(() => ({ getImageBlob: vi.fn(), saveImageMetadata: vi.fn(), decode: vi.fn() }));
vi.mock('./imageStore', () => store);
vi.mock('./decodeImage', () => ({ decodeImage: store.decode }));
afterEach(() => { cleanup(); vi.resetAllMocks(); });

const image = (id: string): LibraryImage => ({
  id, path: id + '.png', projectId: 'p', mime: 'image/png', size: 12, addedAt: 0, categoryId: null,
});
const report = (images: LibraryImage[]) =>
  <PreviewChecks images={images}><PreviewIssues /></PreviewChecks>;

it('skips previous successes, releases decoded images and reports failures even when caching fails', async () => {
  const release = vi.fn();
  store.getImageBlob.mockResolvedValue(new Blob(['image']));
  store.decode.mockResolvedValueOnce({ release }).mockRejectedValueOnce(new Error('Cannot decode'));
  store.saveImageMetadata.mockRejectedValueOnce(new Error('Quota'));
  const good = image('good'), bad = image('bad');
  const view = render(report([{ ...image('cached'), previewChecked: true }, good, bad]));
  expect(await screen.findByText('bad.png')).toBeTruthy();
  expect(screen.getByText('1 preview unavailable')).toBeTruthy();
  expect(store.getImageBlob.mock.calls).toEqual([['good'], ['bad']]);
  expect(release).toHaveBeenCalledOnce();
  expect(store.saveImageMetadata).toHaveBeenCalledWith('p', [{ id: 'good', previewChecked: true }]);
  view.rerender(report([good]));
  expect(screen.queryByText('bad.png')).toBeNull();
  view.rerender(report([good, { ...bad, path: 'restored.png' }]));
  expect(screen.getByText('restored.png')).toBeTruthy();
  expect(store.getImageBlob).toHaveBeenCalledTimes(2);
});

it('cancels the old project check before reading the next original', async () => {
  store.getImageBlob.mockResolvedValue(new Blob(['image']));
  let finish!: () => void;
  store.decode.mockImplementationOnce(() => new Promise(resolve => { finish = () => resolve({ release: vi.fn() }); }));
  const view = render(report([image('first'), image('second')]));
  await waitFor(() => expect(store.decode).toHaveBeenCalledOnce());
  view.unmount();
  expect(store.decode.mock.calls[0][1].aborted).toBe(true);
  await act(async () => finish());
  expect(store.getImageBlob).toHaveBeenCalledTimes(1);
  expect(store.saveImageMetadata).not.toHaveBeenCalled();
});
