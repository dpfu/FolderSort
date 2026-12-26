import { showImageBrowser } from './menuBar';
import { test, expect } from './persistentFixtures';
import JSZip from 'jszip';
import fs from 'node:fs/promises';

const broken = { name: 'field.png', mimeType: 'image/png', buffer: Buffer.from('undecodable original') };
const valid = { name: 'paper.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="100" height="90"><rect width="100" height="90" fill="green"/></svg>') };

test('unavailable previews are marked separately from skipped files and originals survive reopening', async ({ page }) => {
  await page.goto('/');
  const button = (name: string) => page.getByRole('button', { name, exact: true }).first();
  const files = page.locator('input[accept="image/*"]');
  await files.setInputFiles([valid, broken, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('notes') }]);
  await expect(page.getByRole('status').filter({ hasText: '2 images added' })).toContainText('1 unsupported file');
  await expect(page.getByRole('region', { name: 'Start with random images' }).getByText('1 preview unavailable')).toBeVisible();
  await button('Add 2 images').click();
  await expect(page.getByRole('region', { name: 'Sorting board area' }).getByText('No preview')).toBeVisible();
  await showImageBrowser(page);
  const browser = page.getByRole('region', { name: 'Image browser', exact: true });
  await expect(browser.getByText('1 preview unavailable', { exact: true })).toBeVisible();
  await expect(browser.getByRole('group', { name: /Card: field.png/ }).getByText('No preview')).toBeVisible();
  await expect(browser.getByRole('group', { name: /Card: paper.svg/ }).locator('img')).toBeVisible();
  await button('Back to project').click();
  const report = page.locator('details').filter({ has: page.locator('summary', { hasText: '1 preview unavailable' }) });
  await expect(report).toBeVisible();
  await report.locator('summary').click();
  await expect(report.getByText('field.png', { exact: true })).toBeVisible();
  await expect(report).not.toContainText('paper.svg');
  await expect(page.getByLabel('Project contents')).toContainText('2 images');
  const pending = page.waitForEvent('download');
  await button('Save project').click();
  const bytes = await fs.readFile((await (await pending).path())!);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const json = await zip.file('project.json')!.async('string');
  expect(json).not.toContain('previewChecked');
  const original = JSON.parse(json).images.find((item: { path: string }) => item.path === broken.name);
  expect(await zip.file(original.file)!.async('nodebuffer')).toEqual(broken.buffer);
  await page.reload();
  await expect(report).toBeVisible();
  await page.getByTestId('project-file-input').setInputFiles({ name: 'copy.sortboard', mimeType: 'application/zip', buffer: bytes });
  await expect(page.getByRole('status').filter({ hasText: 'Project imported' })).toBeVisible();
  await expect(report).toBeVisible();
  await files.setInputFiles([broken, { ...broken, name: 'empty.png', buffer: Buffer.alloc(0) }]);
  await expect(page.getByRole('status').filter({ hasText: '1 image added' })).toContainText('1 duplicate path');
  await expect(page.locator('summary', { hasText: '2 previews unavailable' })).toBeVisible();
  await page.locator('summary', { hasText: 'Project management' }).click();
  await page.getByRole('textbox', { name: 'New project name' }).fill('Clean');
  await button('New project').click();
  await expect(page.getByRole('heading', { name: 'Clean' })).toBeVisible();
  await expect(page.getByText(/previews? unavailable/)).toHaveCount(0);
});

test('project checks include hidden originals with CLIP disabled', async ({ page }) => {
  const zip = new JSZip();
  const images = Array.from({ length: 60 }, (_, i) => {
    const data = i === 59 ? broken : valid;
    const file = 'images/' + i + '/' + data.name;
    zip.file(file, data.buffer);
    return { id: String(i), path: 'Sample/' + i + '/' + data.name, file, size: data.buffer.length, mime: data.mimeType, addedAt: i };
  });
  zip.file('project.json', JSON.stringify({ format: 'folder-sort-project', version: 2, name: 'Hidden', settings: { clipEnabled: false }, images, categories: [] }));
  await page.goto('/');
  await page.getByTestId('project-file-input').setInputFiles({ name: 'hidden.sortboard', mimeType: 'application/zip', buffer: await zip.generateAsync({ type: 'nodebuffer' }) });
  await expect(page.getByLabel('Project contents')).toContainText('60 images');
  await page.locator('summary', { hasText: '1 preview unavailable' }).click({ timeout: 5000 });
  await expect(page.getByText('Sample/59/field.png', { exact: true })).toBeVisible();
});

test('the starter warning and skip control stay clear of the mobile folder sidebar', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 568 });
  await page.goto('/');
  await page.locator('input[accept="image/*"]').setInputFiles([valid, broken]);
  const starter = page.getByRole('region', { name: 'Start with random images' });
  await expect(starter.getByText('1 preview unavailable')).toBeVisible();
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 568 });
    await expect.poll(() => starter.evaluate(node => {
      const box = node.getBoundingClientRect();
      return box.left >= 0 && box.right <= document.querySelector('.folder-sidebar')!.getBoundingClientRect().left &&
        node.scrollWidth <= node.clientWidth;
    })).toBe(true);
    await expect(starter.getByText('1 preview unavailable')).toBeInViewport({ ratio: 1 });
  }
  await starter.getByRole('button', { name: 'Skip starter' }).click();
  await expect(starter).toHaveCount(0);
});
