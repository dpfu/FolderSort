import { test, expect } from './persistentFixtures';
import type { Page } from '@playwright/test';
import JSZip from 'jszip';
import fs from 'node:fs/promises';

const file = (name: string, label: string) => ({
  name, mimeType: 'image/svg+xml',
  buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="160" height="90"><text y="45">${label}</text></svg>`),
});
const old = file('case.svg', 'original'), replacement = file('case.svg', 'replacement');
const button = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).first();
const add = (page: Page, files: ReturnType<typeof file>[]) => page.locator('input[accept="image/*"]').setInputFiles(files);
const complete = (page: Page) => expect(page.getByRole('status').filter({ hasText: 'Saved locally.' }).first()).toBeVisible();

async function download(page: Page, name: string) {
  const pending = page.waitForEvent('download');
  await button(page, name).click();
  const buffer = await fs.readFile((await (await pending).path())!);
  return { buffer, zip: await JSZip.loadAsync(buffer) };
}

async function open(page: Page, buffer: Buffer) {
  await page.getByTestId('project-file-input').setInputFiles({ name: 'study.sortboard', mimeType: 'application/x-sortboard', buffer });
  await expect(page.getByRole('status').filter({ hasText: 'Project imported and saved locally.' })).toBeVisible();
}

async function verifyCopies(page: Page) {
  await page.locator('summary').filter({ hasText: '1 duplicate path' }).click();
  await expect(page.getByText('case.svg → case (2).svg', { exact: true })).toBeVisible();
  const { buffer, zip } = await download(page, 'Download project copy');
  const manifest = JSON.parse(await zip.file('project.json')!.async('string'));
  const images = manifest.images as { path: string; file: string; originalPath?: string }[];
  expect(new Set(images.map(row => row.path)).size).toBe(images.length);
  for (const [path, original] of [['case.svg', replacement], ['case (2).svg', old]] as const) {
    const row = images.find(row => row.path === path)!;
    expect(row.originalPath ?? row.path).toBe('case.svg');
    expect(await zip.file(row.file)!.async('nodebuffer')).toEqual(original.buffer);
  }
  return buffer;
}

test('Undo after same-path replacement preserves both originals through save and reopen', async ({ page }) => {
  await page.goto('/');
  await add(page, [old, file('other.svg', 'other')]);
  await button(page, 'Skip starter').click();
  await button(page, 'Show image browser').click();
  await button(page, 'Enlarge case.svg').press('Enter');
  await button(page, 'Image actions').click();
  await button(page, 'Delete image from project').click();
  await expect(button(page, 'Undo delete')).toBeEnabled();
  await button(page, 'Back to project').click();
  await add(page, [replacement]);
  await complete(page);
  await button(page, 'Undo delete').click();
  await expect(page.getByLabel('Project contents')).toContainText('3 images');
  const saved = await verifyCopies(page);
  await open(page, saved);
  await expect(page.getByLabel('Project contents')).toContainText('3 images');
  await verifyCopies(page);
});

test('older duplicates keep their own assets, positions, assignments and source paths in CSV', async ({ page }) => {
  const zip = new JSZip();
  const images = [replacement, old].map((source, i) => {
    const path = 'images/id' + i + '/case.svg';
    zip.file(path, source.buffer);
    return { id: 'id' + i, path: 'case.svg', file: path, mime: source.mimeType, addedAt: i, size: source.buffer.length,
      categoryId: i ? 'folder' : null, rootOnBoard: false, boardX: i * 120, boardY: 210 };
  });
  zip.file('project.json', JSON.stringify({ format: 'folder-sort-project', version: 2, name: 'Study',
    settings: { clipEnabled: false }, categories: [{ id: 'folder', name: 'Print', createdAt: 1 }], images }));
  await page.goto('/');
  await open(page, await zip.generateAsync({ type: 'nodebuffer' }));
  const saved = await verifyCopies(page);
  await open(page, saved);
  const reopened = await JSZip.loadAsync(await verifyCopies(page));
  const result = JSON.parse(await reopened.file('project.json')!.async('string'));
  expect(result.images).toContainEqual(expect.objectContaining({
    path: 'case (2).svg', categoryId: result.categories[0].id, boardX: 120, boardY: 210,
  }));
  await button(page, 'Export project').click();
  const sorted = (await download(page, 'Export images (ZIP)')).zip;
  const csv = await sorted.file('assignments.csv')!.async('string');
  expect(csv).toContain('"case.svg","Print","Print/case (2).svg"');
  expect(csv).toContain('"case.svg","","_Unsorted/case.svg"');
  expect(await sorted.file('Print/case (2).svg')!.async('nodebuffer')).toEqual(old.buffer);
});

test('overlapping imports in two tabs save each path once and preserve both unique additions', async ({ page, context }) => {
  await page.goto('/');
  await add(page, [file('base.svg', 'base')]);
  await button(page, 'Skip starter').click();
  await button(page, 'Back to project').click();
  const second = await context.newPage();
  await second.goto('/');
  await expect(second.getByLabel('Project contents')).toContainText('1 image');
  const shared = Array.from({ length: 20 }, (_, i) => file('shared-' + i + '.svg', String(i)));
  await Promise.all([add(page, [...shared, file('first.svg', 'first')]), add(second, [...shared, file('second.svg', 'second')])]);
  await Promise.all([complete(page), complete(second)]);
  const { buffer, zip } = await download(page, 'Download project copy');
  const saved = JSON.parse(await zip.file('project.json')!.async('string'));
  const paths = saved.images.map((row: { path: string }) => row.path);
  expect(paths.sort()).toEqual(['base.svg', 'first.svg', 'second.svg', ...shared.map(item => item.name)].sort());
  await open(page, buffer);
  await expect(page.getByLabel('Project contents')).toContainText('23 images');
  await expect(page.locator('summary').filter({ hasText: 'duplicate path' })).toHaveCount(0);
});
