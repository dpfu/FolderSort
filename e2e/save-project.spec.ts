import { test, expect, createStorageContext } from './persistentFixtures';
import type { Page } from '@playwright/test';
import { backToProject, navigateOverview, openBoardActions, openProjectActions, saveProject, showImageBrowser, zoomBoard } from './menuBar';
import JSZip from 'jszip';
import fs from 'node:fs/promises';

const originals = Array.from({ length: 6 }, (_, i) => `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" fill="${i % 2 ? '#a8bca1' : '#cba888'}"/><text x="15" y="50">Image ${i}</text></svg>`);
async function file() {
  const categories = [{ id: 'people', name: 'People', createdAt: 1, layoutInitialized: true }, { id: 'hands', name: 'People/Hands', createdAt: 2, layoutInitialized: true }];
  const images = originals.map((source, i) => ({ id: `image-${i}`, path: `image-${i}.svg`, file: `images/image-${i}/image-${i}.svg`, mime: 'image/svg+xml', size: Buffer.byteLength(source), addedAt: 1,
    categoryId: i < 2 ? 'hands' : null, boardScope: i < 2 ? 'hands' : null, rootOnBoard: i === 2 || i === 3, placement: 'board', boardX: 300 + i % 2 * 220, boardY: 300 }));
  const workspace = { version: 1,
    board: { mode: 'free', anchors: { people: { x: 440, y: 310 }, hands: { x: 390, y: 340 } }, expanded: [], autoNext: false },
    view: { active: 'hands', cameras: { root: { x: 560, y: 410, zoom: .8 }, hands: { x: 440, y: 350, zoom: 1.2 } } },
    browser: { width: 540, size: 96, collapsed: true, filter: 'all', stash: 'all', inFolder: false, query: '', focus: 0, scrollTop: 0 },
    order: { order: 'name', reversed: true, ids: images.map(image => image.id).reverse() },
    sidebar: { open: true, width: 280, expanded: ['people'] },
    review: { open: true, nextAfterMove: false, expanded: ['people'], shortcuts: { staging: '0', 'folder:hands': 'h' } },
    intake: { random: 7, related: 5, seen: true },
  };
  const zip = new JSZip(); zip.file('project.json', JSON.stringify({ format: 'folder-sort-project', version: 2, name: 'Portable study', settings: { clipEnabled: false }, categories, images, workspace }));
  images.forEach((image, i) => zip.file(image.file, originals[i]));
  return zip.generateAsync({ type: 'nodebuffer' });
}
async function openFile(page: Page, buffer: Buffer, name = 'Renamed project.zip') {
  await page.getByTestId('project-file-input').setInputFiles({ name, mimeType: 'application/zip', buffer });
  await expect(page.getByRole('status').filter({ hasText: 'Project imported and saved locally.' })).toBeVisible();
}
async function records(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('sortboard-image-library-minimal', 2); r.onsuccess = () => resolve(r.result); });
    const read = (name: string) => new Promise<any[]>(resolve => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); });
    const [projects, folders, images] = await Promise.all([read('projects'), read('categories'), read('images')]); db.close(); return { projects, folders, images };
  });
}
async function checkedFixtureRecords(page: Page) {
  // Let the background preview check finish before comparing every stored field.
  await expect.poll(async () => (await records(page)).images.filter(image => image.previewChecked).length)
    .toBe(originals.length);
  return records(page);
}
async function downloadProject(page: Page) {
  const downloading = page.waitForEvent('download'); await saveProject(page);
  const download = await downloading; expect(download.suggestedFilename()).toBe('Portable-study.sortboard');
  const buffer = await fs.readFile((await download.path())!), zip = await JSZip.loadAsync(buffer);
  return { buffer, zip, manifest: JSON.parse(await zip.file('project.json')!.async('string')) };
}

test('save and reopen in a fresh browser preserves originals, positions, views and usable shortcuts', async ({ page, browser, browserName, baseURL }, info) => {
  const errors: Error[] = []; page.on('pageerror', error => errors.push(error));
  await page.goto('/'); await openFile(page, await file());
  await expect(page.getByRole('button', { name: 'Download project copy', exact: true })).toBeVisible();
  await openProjectActions(page);
  await expect(page.locator('.project-export')).toContainText('Export images (ZIP)');
  await expect(page.locator('.project-export')).not.toContainText('Project backup');
  await page.keyboard.press('Escape');
  await page.screenshot({ path: info.outputPath('save-project-entry.png') });
  await page.getByRole('button', { name: 'Open sorting workspace', exact: true }).click();
  await expect(page.locator('[data-current-location]')).toHaveText('Hands');
  await expect(page.getByTestId('board-canvas')).toHaveCSS('transform', /matrix\(1\.2,/);
  await showImageBrowser(page);
  await page.getByRole('slider', { name: 'Browser thumbnail size' }).fill('144');
  const sidebar = page.getByRole('complementary', { name: 'Folders', exact: true });
  const resize = sidebar.getByRole('separator', { name: 'Resize folders sidebar' });
  await resize.focus(); await resize.press('ArrowLeft');
  await zoomBoard(page, 'in');
  const saved = await downloadProject(page), { manifest } = saved;
  expect(manifest.workspace.browser).toMatchObject({ size: 144, collapsed: false, width: 540 });
  expect(manifest.workspace.sidebar).toMatchObject({ open: true, width: 290 });
  const hand = manifest.categories.find((folder: any) => folder.name === 'People/Hands'), parent = manifest.categories.find((folder: any) => folder.name === 'People');
  expect(manifest.workspace.view).toMatchObject({ active: hand.id, cameras: { [hand.id]: { zoom: 1.35 }, root: { zoom: .8 } } });
  expect(manifest.workspace.board.anchors[parent.id]).toEqual({ x: 440, y: 310 });
  expect(manifest.workspace.intake).toMatchObject({ random: 7, related: 5 });
  for (const image of manifest.images) expect(await saved.zip.file(image.file)!.async('string')).toBe(originals[Number(image.path.match(/\d+/)[0])]);
  const storage = await createStorageContext(browser, browserName, { baseURL, viewport: { width: 1440, height: 1000 } });
  try {
    const reopened = await storage.context.newPage(); reopened.on('pageerror', error => errors.push(error));
    await reopened.goto('/'); await openFile(reopened, saved.buffer, 'Renamed study.sortboard');
    const data = await records(reopened), newHand = data.folders.find(folder => folder.name === 'People/Hands'), newParent = data.folders.find(folder => folder.name === 'People');
    expect(data.projects).toHaveLength(1); expect(data.images).toHaveLength(6); expect(newHand.id).not.toBe(hand.id);
    for (const image of data.images) {
      const before = manifest.images.find((item: any) => item.path === image.path);
      expect(image).toMatchObject({ boardX: before.boardX, boardY: before.boardY });
      expect(image.categoryId).toBe(before.categoryId ? newHand.id : null);
    }
    await reopened.getByRole('button', { name: 'Open sorting workspace', exact: true }).click();
    await expect(reopened.locator('[data-current-location]')).toHaveText('Hands');
    await expect(reopened.getByTestId('board-canvas')).toHaveCSS('transform', /matrix\(1\.35,/);
    await expect(reopened.getByRole('slider', { name: 'Browser thumbnail size' })).toHaveValue('144');
    await expect(reopened.getByRole('separator', { name: 'Resize folders sidebar' })).toHaveAttribute('aria-valuenow', '290');
    await reopened.getByTestId('board-root').locator('.card').first().dblclick();
    const review = reopened.locator('.image-review');
    const shortcut = review.locator(`[data-review-shortcut="folder:${newHand.id}"]`);
    await expect(shortcut.locator('kbd')).toHaveText('H');
    await shortcut.focus(); await reopened.keyboard.press('0');
    await expect(review.locator('.image-review__title small')).toHaveText('Staging');
    await reopened.keyboard.press('h');
    await expect(review.locator('.image-review__title small')).toHaveText('People/Hands');
    await review.getByRole('button', { name: 'Undo image move', exact: true }).click();
    await expect(review.locator('.image-review__title small')).toHaveText('Staging');
    await review.getByRole('button', { name: 'Close image', exact: true }).click();
    await navigateOverview(reopened);
    const tile = reopened.locator(`[data-board-group-id="${newParent.id}"]`);
    await expect(tile).toHaveCSS('left', '440px'); await expect(tile).toHaveCSS('top', '310px');
    await expect(reopened.getByTestId('board-canvas')).toHaveCSS('transform', /matrix\(0\.8,/);
    await reopened.screenshot({ path: info.outputPath('restored-workspace.png') });
    await reopened.reload(); await reopened.getByRole('button', { name: 'Open sorting workspace', exact: true }).click();
    await expect(reopened.locator(`[data-board-group-id="${newParent.id}"]`)).toHaveCSS('left', '440px');
    expect(errors).toEqual([]);
  } finally { await storage.close(); }
});

test('bad files and mistaken image exports leave the open project and storage intact', async ({ page }) => {
  await page.goto('/'); await openFile(page, await file());
  const before = await checkedFixtureRecords(page);
  const keys = await page.evaluate(() => Object.keys(localStorage).sort());
  const cases: Array<{ zip?: JSZip; buffer?: Buffer; message: string }> = [
    { buffer: Buffer.from('broken file'), message: 'Could not open this project file' },
    { zip: new JSZip().file('assignments.csv', 'original_path,category,exported_path'), message: 'This ZIP is an image export' },
    { zip: new JSZip().file('project.json', JSON.stringify({ format: 'folder-sort-project', version: 99 })), message: 'Unsupported project export' },
  ];
  const missing = await JSZip.loadAsync(await file()); missing.remove('images/image-5/image-5.svg'); cases.push({ zip: missing, message: 'Missing or changed original' });
  cases.push({ zip: new JSZip().file('project.json', '{broken'), message: 'This project file contains invalid project data' });
  for (const item of cases) {
    await page.getByTestId('project-file-input').setInputFiles({ name: 'Study.sortboard', mimeType: 'application/x-sortboard', buffer: item.buffer || await item.zip!.generateAsync({ type: 'nodebuffer' }) });
    await expect(page.getByRole('alert')).toContainText(item.message);
    expect(await records(page)).toEqual(before);
    expect(await page.evaluate(() => Object.keys(localStorage).sort())).toEqual(keys);
  }
});

test('a saved project can be dropped into intake without overwriting the current project', async ({ page }) => {
  await page.goto('/'); await openFile(page, await file());
  await page.locator('.project-intake').evaluate((element, base64) => {
    const bytes = Uint8Array.from(atob(base64), character => character.charCodeAt(0)), dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([bytes], 'Dropped.sortboard', { type: 'application/x-sortboard' }));
    element.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
  }, (await file()).toString('base64'));
  await expect.poll(async () => (await records(page)).projects.length).toBe(2);
  const data = await records(page); expect(data.images).toHaveLength(12); expect(data.folders).toHaveLength(4);
});

test('a missing original prevents an incomplete save and allows a successful retry', async ({ page }) => {
  await page.goto('/'); await openFile(page, await file());
  const before = await checkedFixtureRecords(page), image = before.images.find(image => image.path === 'image-0.svg');
  const downloads: string[] = []; page.on('download', download => downloads.push(download.suggestedFilename()));
  await page.evaluate(async id => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('sortboard-image-library-minimal', 2); request.onsuccess = () => resolve(request.result); });
    const tx = db.transaction('assets', 'readwrite'); tx.objectStore('assets').delete(id);
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); db.close();
  }, image.id);
  await saveProject(page); await expect(page.getByRole('alert')).toContainText('Missing original: image-0.svg');
  expect(downloads).toEqual([]); expect(await records(page)).toEqual(before);
  await expect(page.getByRole('button', { name: 'Download project copy', exact: true })).toBeEnabled();
  await page.evaluate(async ({ id, source }) => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('sortboard-image-library-minimal', 2); request.onsuccess = () => resolve(request.result); });
    const tx = db.transaction('assets', 'readwrite'); tx.objectStore('assets').put(new Blob([source], { type: 'image/svg+xml' }), id);
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); db.close();
  }, { id: image.id, source: originals[0] });
  const saved = await downloadProject(page); expect(saved.manifest.images).toHaveLength(6);
  expect(await saved.zip.file(saved.manifest.images.find((record: any) => record.path === image.path).file)!.async('string')).toBe(originals[0]);
  expect(downloads).toEqual(['Portable-study.sortboard']);
});

test('empty projects can be saved offline and reopened as a renamed project file', async ({ page, context }) => {
  await page.goto('/'); await page.getByRole('textbox', { name: 'New project name' }).fill('Portable study');
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Portable study', exact: true })).toBeVisible();
  await context.route(/^https?:\/\//, route => route.abort('internetdisconnected'));
  const { buffer, manifest } = await downloadProject(page); expect(manifest.images).toEqual([]);
  await openFile(page, buffer, 'Empty renamed.sortboard');
  await expect(page.getByLabel('Project contents')).toContainText('0 images');
  expect((await records(page)).projects).toHaveLength(2);
});

test('save controls stay usable on wide, small desktop and narrow screens', async ({ page }, info) => {
  await page.goto('/'); await openFile(page, await file());
  for (const width of [1920, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole('button', { name: 'Download project copy', exact: true })).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
  }
  await page.setViewportSize({ width: 1440, height: 1000 }); await page.getByRole('button', { name: 'Open sorting workspace', exact: true }).click();
  for (const width of [1440, 1024, 390]) {
    await page.setViewportSize({ width, height: 900 });
    if (width === 390) await openBoardActions(page);
    await expect(page.getByRole('button', { name: 'Download project copy', exact: true })).toBeInViewport({ ratio: 1 });
    expect(await page.locator('.app-bar').evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: info.outputPath(`save-controls-${width}.png`) });
    await page.keyboard.press('Escape');
  }
});
