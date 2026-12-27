import { startSample } from './menuBar';
import { test, expect } from './persistentFixtures';
import type { Page } from '@playwright/test';
import JSZip from 'jszip';
import fs from 'node:fs/promises';

const svg = (label: string) => `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><text y="45">${label}</text></svg>`;
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
async function download(page: Page, name: string) {
  const pending = page.waitForEvent('download', { timeout: 6000 });
  await button(page, name).click();
  return fs.readFile((await (await pending).path())!);
}

test('rejects same-size damage in the manifest or original before changing the project', async ({ page }) => {
  const zip = new JSZip();
  const original = svg('Test asset');
  const file = 'images/one/sample.svg';
  zip.file(file, original);
  zip.file('project.json', JSON.stringify({
    format: 'folder-sort-project', version: 2, name: 'Archive test', settings: { clipEnabled: false }, categories: [],
    images: [{ id: 'one', file, path: 'sample.svg', mime: 'image/svg+xml', size: Buffer.byteLength(original), addedAt: 1 }],
  }));
  const bytes = await zip.generateAsync({ type: 'nodebuffer', compression: 'STORE' });
  await page.goto('/');
  await page.getByRole('textbox', { name: 'New project name' }).fill('Existing');
  await button(page, 'New project').click();
  await expect(page.getByRole('heading', { name: 'Existing' })).toBeVisible();
  const open = (buffer: Buffer, name: string) => page.getByTestId('project-file-input').setInputFiles({ name, mimeType: 'application/zip', buffer });
  for (const [label, name] of [['Test asset', 'asset.sortboard'], ['Archive test', 'manifest.zip']]) {
    const damaged = Buffer.from(bytes);
    const index = damaged.indexOf(label);
    expect(index).toBeGreaterThan(0);
    damaged[index] ^= 1;
    await open(damaged, name);
    await expect(page.getByRole('alert')).toContainText('Could not open this project file', { timeout: 2500 });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Existing' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Project', exact: true }).locator('option')).toHaveCount(1);
  }
  await open(bytes, 'valid.sortboard');
  await expect(page.getByRole('heading', { name: 'Archive test' })).toBeVisible();
  await expect(page.getByLabel('Project contents')).toContainText('1 image');
});

test('first current view and whole board PNG exports work without network access', async ({ page, context, browserName }) => {
  await page.goto('/');
  await page.locator('input[accept="image/*"]').setInputFiles({
    name: 'field.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(svg('Field')),
  });
  await startSample(page, 1);
  await expect(page.locator('.sorting-workspace__save-state')).toHaveText('Saved');
  // Playwright WebKit's offline emulation also fails local Blob.text() and blob URLs.
  // Block every HTTP request in that engine while keeping local originals readable.
  if (browserName === 'webkit') await context.route(/^https?:/, route => route.abort());
  else await context.setOffline(true);
  for (const scope of ['Current view (PNG)', 'Entire board (PNG)']) {
    await button(page, 'Export project').click();
    const bytes = await download(page, scope);
    expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
    await expect(page.locator('.sorting-workspace')).toContainText('Board PNG saved');
    await expect(page.locator('.sorting-workspace')).not.toContainText('preview unavailable');
  }
});

test('Keep subfolders preserves exact assignments and sorted ZIP separates equivalent output names', async ({ page }) => {
  const sources = [' Alpha/Leaf/é.svg', ' Alpha/Leaf/e\u0301.svg', 'Alpha/Leaf/é.svg', 'Beta /c.svg', 'Beta/d.svg'];
  const files = sources.map((path, i) => ({ path: 'Sample/' + path, data: svg(String(i)) }));
  await page.goto('/');
  await page.locator('input[webkitdirectory]').first().evaluate((input: HTMLInputElement, items) => {
    const transfer = new DataTransfer();
    for (const { path, data } of items) {
      const file = new File([data], path.split('/').at(-1)!, { type: 'image/svg+xml' });
      Object.defineProperty(file, 'webkitRelativePath', { value: path });
      transfer.items.add(file);
    }
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, files);
  await button(page, 'Keep subfolders').click();
  await button(page, 'Back to project').click();
  await expect(page.getByLabel('Project contents')).toContainText('0 unsorted');
  const backup = await download(page, 'Download project copy');
  await page.getByTestId('project-file-input').setInputFiles({ name: 'reopen.sortboard', mimeType: 'application/zip', buffer: backup });
  await expect(page.getByRole('status').filter({ hasText: 'Project imported and saved locally.' })).toBeVisible();
  await button(page, 'Export project').click();
  const result = await JSZip.loadAsync(await download(page, 'Export images (ZIP)'), { checkCRC32: true });
  const [header, ...rows] = (await result.file('assignments.csv')!.async('string')).trimEnd().split('\r\n');
  expect(header).toBe('original_path,category,exported_path,image_id,status,folder_id,parent_folder_id');
  const saved = await JSZip.loadAsync(await download(page, 'Download project copy'));
  const manifest: { categories: { id: string; name: string }[]; images: { id: string; path: string }[] } =
    JSON.parse(await saved.file('project.json')!.async('string'));
  const ids = new Map(manifest.categories.map(folder => [folder.name, folder.id]));
  expect(rows).toHaveLength(files.length);
  const destinations = new Set<string>();
  for (const { path, data } of files) {
    const folder = path.split('/').slice(1, -1).join('/');
    const prefix = `"${path}","${folder}","`;
    const row = rows.find(line => line.startsWith(prefix));
    expect(row).toBeDefined();
    const [destination, imageId, status, folderId, parentId] = row!.slice(prefix.length, -1).split('","');
    expect(imageId).toBe(manifest.images.find(image => image.path === path)!.id);
    expect(status).toBe('assigned');
    expect(folderId).toBe(ids.get(folder));
    expect(parentId).toBe(ids.get(folder.split('/').slice(0, -1).join('/')) ?? '');
    expect(await result.file(destination)!.async('string')).toBe(data);
    destinations.add(destination.normalize('NFC').toLowerCase());
  }
  expect(destinations.size).toBe(files.length);
});
