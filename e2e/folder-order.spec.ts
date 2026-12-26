import { test, expect } from './persistentFixtures';
import type { Page } from '@playwright/test';
import JSZip from 'jszip';
import fs from 'node:fs/promises';
import { CLIP_CACHE_KEY, normalizeVector, packVector } from '../src/contentSimilarity';
import { mockClipInference } from './clipFixtures';
import { backToProject, navigateOverview, openBoardActions, openBrowserFilters, saveProject } from './menuBar';

test.use({ viewport: { width: 1440, height: 1000 } });
const browser = (page: Page) => page.getByRole('region', { name: 'Image browser', exact: true });
const order = (page: Page) => browser(page).getByRole('combobox', { name: 'Image browser order' });
const refresh = (page: Page) => browser(page).getByRole('button', { name: 'Refresh folder similarity' });
const idle = (page: Page) => expect(page.locator('.sorting-workspace__save-state')).toHaveText('Saved');
const expected = ['02-balanced.svg', '05-balanced-2.svg', '06-lean-a.svg', '01-only-a.svg', '03-only-b.svg', '04-unrelated.svg'];
const embedded = (x: number, y = 0, z = 0) => {
  const vector = new Float32Array(512); vector.set([x, y, z]); return packVector(normalizeVector(vector));
};
async function file(options: { pending?: boolean; unreadable?: boolean } = {}) {
  const categories = [
    { id: 'focus', name: 'Focus', createdAt: 1, layoutInitialized: true },
    { id: 'child', name: 'Focus/Child', createdAt: 2, layoutInitialized: true },
    { id: 'other', name: 'Other', createdAt: 3, layoutInitialized: true },
    { id: 'empty', name: 'Empty', createdAt: 4, layoutInitialized: true },
  ];
  const sources = [
    { path: 'ref-a.svg', categoryId: 'focus', clip: embedded(1) },
    { path: 'ref-b.svg', categoryId: 'focus', clip: embedded(0, 1) },
    { path: 'child-a.svg', categoryId: 'child', clip: embedded(0, 0, 1) },
    { path: 'child-b.svg', categoryId: 'child', clip: embedded(0, 0, 1) },
    { path: 'other.svg', categoryId: 'other', clip: embedded(-1) },
    { path: '01-only-a.svg', categoryId: null, clip: embedded(1) },
    { path: '02-balanced.svg', categoryId: null, clip: embedded(1, 1) },
    { path: '03-only-b.svg', categoryId: null, clip: embedded(0, 1) },
    { path: '04-unrelated.svg', categoryId: null, clip: embedded(0, 0, 1) },
    { path: '05-balanced-2.svg', categoryId: null, clip: embedded(1, 1) },
    { path: '06-lean-a.svg', categoryId: null, clip: embedded(1, .3) },
  ];
  const zip = new JSZip();
  const images = sources.map((image, index) => {
    const source = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" fill="${index % 2 ? '#a8bca1' : '#cba888'}"/><text x="10" y="50">${image.path}</text></svg>`;
    const file = `images/image-${index}/${image.path}`; zip.file(file, source);
    const unreadable = options.unreadable && index < 2, pending = options.pending && !image.categoryId;
    return { ...image, id: `image-${index}`, file, clip: unreadable || pending ? undefined : image.clip,
      ...(unreadable ? { clipSkipped: CLIP_CACHE_KEY } : {}), mime: 'image/svg+xml', size: Buffer.byteLength(source), addedAt: index + 1,
      boardScope: image.categoryId, placement: 'board', rootOnBoard: index === 5,
      boardX: 320 + index % 2 * 240, boardY: 240 };
  });
  const workspace = { version: 1,
    board: { mode: 'free', anchors: { focus: { x: 400, y: 240 }, child: { x: 540, y: 550 }, other: { x: 800, y: 240 }, empty: { x: 1000, y: 500 } }, expanded: [], autoNext: false },
    view: { active: 'focus', cameras: { root: { x: 700, y: 450, zoom: .7 }, focus: { x: 500, y: 400, zoom: 1 }, other: { x: 500, y: 400, zoom: 1 }, empty: { x: 500, y: 400, zoom: 1 } } },
    browser: { width: 500, size: 120, collapsed: false, filter: 'unsorted', stash: 'all', inFolder: false, query: '', focus: 0, scrollTop: 0 },
    order: { order: 'name', reversed: false, ids: images.map(image => image.id) },
    sidebar: { open: true, width: 260, expanded: ['focus'] },
    review: { open: false, nextAfterMove: false, expanded: [], shortcuts: {} }, intake: { random: 3, related: 3, seen: true },
  };
  zip.file('project.json', JSON.stringify({ format: 'folder-sort-project', version: 2, name: 'Folder matching', settings: { clipEnabled: true }, categories, images, workspace }));
  return zip.generateAsync({ type: 'nodebuffer' });
}
async function openFile(page: Page, buffer: Buffer) {
  await page.getByTestId('project-file-input').setInputFiles({ name: 'Folder matching.sortboard', mimeType: 'application/zip', buffer });
  await expect(page.getByRole('status').filter({ hasText: 'Project imported and saved locally.' })).toBeVisible();
  await page.getByRole('button', { name: 'Open sorting workspace', exact: true }).click();
  await expect(page.locator('[data-current-location]')).toHaveText('Focus'); await idle(page);
}
async function seed(page: Page, options: { pending?: boolean; unreadable?: boolean } = {}) {
  await mockClipInference(page); await page.goto('/'); await openFile(page, await file(options));
}
async function records(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('sortboard-image-library-minimal', 2); r.onsuccess = () => resolve(r.result); });
    const read = (name: string) => new Promise<any[]>(resolve => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); });
    const active = await new Promise<string>(resolve => { const r = db.transaction('meta').objectStore('meta').get('activeProjectId'); r.onsuccess = () => resolve(r.result); });
    const [images, categories] = await Promise.all([read('images'), read('categories')]); db.close();
    return { images: images.filter(image => image.projectId === active).sort((a, b) => a.path.localeCompare(b.path)), categories: categories.filter(folder => folder.projectId === active) };
  });
}
const placements = async (page: Page) => (await records(page)).images.map(({ id, categoryId, boardX, boardY, boardScope, rootOnBoard }) => ({ id, categoryId, boardX, boardY, boardScope, rootOnBoard }));
const camera = (page: Page) => page.getByTestId('board-canvas').getAttribute('style');
async function displayed(page: Page) {
  return browser(page).locator('.card').evaluateAll(nodes => nodes.map(node => node.getAttribute('aria-label')!.replace(/^Card: /, '').split('. Current area:')[0]));
}
async function rank(page: Page) {
  await order(page).selectOption('folder'); await expect(refresh(page)).toBeEnabled();
  await expect(browser(page)).not.toContainText('Preparing folder similarity');
}
async function navigate(page: Page, name: string) {
  const sidebar = page.getByRole('complementary', { name: 'Folders', exact: true });
  await sidebar.getByRole('button', { name: `Open folder ${name}`, exact: true }).click();
  await expect(page.locator('[data-current-location]')).toHaveText(name.split('/').at(-1)!); await idle(page);
}

test('combined direct-folder profile orders the filtered browser without moving the board', async ({ page }, info) => {
  await seed(page); const before = await placements(page), view = await camera(page);
  await rank(page); await expect(order(page).locator('option:checked')).toHaveText('Similarity to this folder');
  await expect.poll(() => displayed(page)).toEqual(expected);
  const help = browser(page).getByRole('button', { name: 'About image order', exact: true }); await help.focus();
  const panel = page.getByRole('dialog', { name: 'About image order' });
  await expect(panel).toContainText('Ranks images by how closely they match the images in this folder.');
  await expect(panel.getByRole('link')).toHaveAttribute('href', 'https://machinelearning.apple.com/research/mobileclip');
  await page.keyboard.press('Escape');
  await openBrowserFilters(page); await page.getByRole('searchbox', { name: 'Find images', exact: true }).fill('balanced');
  await expect.poll(() => displayed(page)).toEqual(['02-balanced.svg', '05-balanced-2.svg']);
  await page.getByRole('searchbox', { name: 'Find images', exact: true }).fill('');
  await browser(page).getByRole('button', { name: 'Reverse image order' }).click();
  await expect.poll(() => displayed(page)).toEqual([...expected].reverse());
  await browser(page).getByRole('button', { name: 'Reverse image order' }).click();
  await refresh(page).click(); await expect(refresh(page)).toBeEnabled();
  expect(await placements(page)).toEqual(before); expect(await camera(page)).toBe(view);
  await openBoardActions(page); await expect(page.locator('.workspace-actions')).not.toContainText('Find similar to board');
  await page.keyboard.press('Escape');
  await page.screenshot({ path: info.outputPath('folder-similarity-desktop.png') });
});

test('dragging an addition preserves the ranking until Refresh; Undo keeps every existing position', async ({ page }) => {
  await seed(page); await rank(page); await expect.poll(() => displayed(page)).toEqual(expected);
  const data = await records(page), addition = data.images.find(image => image.path === '01-only-a.svg')!;
  const before = await placements(page), card = browser(page).getByTestId(`browser-card-${addition.id}`), box = (await card.boundingBox())!;
  const destination = await page.getByTestId('board-canvas').evaluate(element => { const box = element.getBoundingClientRect(); return { x: box.left + 250, y: box.top + 520 }; });
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(destination.x, destination.y, { steps: 16 }); await page.mouse.up(); await idle(page);
  await expect.poll(async () => (await records(page)).images.find(image => image.id === addition.id)?.categoryId).toBe(data.categories.find(folder => folder.name === 'Focus')!.id);
  await expect(browser(page)).toContainText('Refresh to update');
  await expect.poll(() => displayed(page)).toEqual(expected.filter(path => path !== addition.path));
  expect((await placements(page)).filter(image => image.id !== addition.id)).toEqual(before.filter(image => image.id !== addition.id));
  const dropped = await placements(page), view = await camera(page);
  await refresh(page).click(); await expect(refresh(page)).toBeEnabled();
  await expect.poll(() => displayed(page)).toEqual(['06-lean-a.svg', '02-balanced.svg', '05-balanced-2.svg', '03-only-b.svg', '04-unrelated.svg']);
  expect(await placements(page)).toEqual(dropped); expect(await camera(page)).toBe(view);
  await page.getByRole('button', { name: 'Undo image move', exact: true }).click(); await idle(page);
  expect(await placements(page)).toEqual(before);
  await expect(browser(page)).toContainText('Refresh to update');
  await refresh(page).click(); await expect(refresh(page)).toBeEnabled(); await expect.poll(() => displayed(page)).toEqual(expected);
});

test('folder navigation recomputes the profile; Staging, empty folders and disabled CLIP hide the order', async ({ page }) => {
  await seed(page); await rank(page); await navigate(page, 'Other');
  await expect(refresh(page)).toBeEnabled(); await expect.poll(() => displayed(page)).toEqual(['03-only-b.svg', '04-unrelated.svg', '02-balanced.svg', '05-balanced-2.svg', '06-lean-a.svg', '01-only-a.svg']);
  await navigate(page, 'Empty'); await expect(order(page)).toHaveValue('random'); await expect(order(page).locator('option[value="folder"]')).toHaveCount(0);
  await navigate(page, 'Focus'); await rank(page); await navigateOverview(page);
  await expect(order(page)).toHaveValue('random'); await expect(order(page).locator('option[value="folder"]')).toHaveCount(0);
  await navigate(page, 'Focus'); await rank(page); await backToProject(page);
  await page.getByRole('switch', { name: 'Subject similarity', exact: true }).uncheck();
  await page.getByRole('button', { name: 'Open sorting workspace', exact: true }).click();
  await expect(order(page)).toHaveValue('random'); await expect(order(page).locator('option[value="folder"]')).toHaveCount(0);
});

test('saved projects and reloads restore folder ordering and the active folder', async ({ page }) => {
  await seed(page); await rank(page); await expect.poll(() => displayed(page)).toEqual(expected);
  const downloading = page.waitForEvent('download'); await saveProject(page);
  const buffer = await fs.readFile((await (await downloading).path())!);
  const zip = await JSZip.loadAsync(buffer), manifest = JSON.parse(await zip.file('project.json')!.async('string'));
  expect(manifest.workspace.order.order).toBe('folder');
  const before = (await records(page)).images.map(({ path, boardX, boardY }) => ({ path, boardX, boardY }));
  await backToProject(page); await openFile(page, buffer); await expect(order(page)).toHaveValue('folder');
  await expect(refresh(page)).toBeEnabled(); await expect.poll(() => displayed(page)).toEqual(expected);
  expect((await records(page)).images.map(({ path, boardX, boardY }) => ({ path, boardX, boardY }))).toEqual(before);
  await page.reload(); await page.getByRole('button', { name: 'Open sorting workspace', exact: true }).click();
  await expect(order(page)).toHaveValue('folder'); await expect(refresh(page)).toBeEnabled(); await expect.poll(() => displayed(page)).toEqual(expected);
});

test('the user can change order while folder preparation is pending without a late reshuffle', async ({ page }) => {
  await seed(page, { pending: true }); await order(page).selectOption('folder');
  await expect(browser(page)).toContainText('Preparing folder similarity'); await expect(order(page)).toBeEnabled();
  await order(page).selectOption('name'); await expect.poll(() => displayed(page)).toEqual([...expected].sort());
  await expect.poll(async () => (await records(page)).images.filter(image => image.clip).length).toBe(11);
  await expect(order(page)).toHaveValue('name'); await expect.poll(() => displayed(page)).toEqual([...expected].sort());
  await expect(refresh(page)).toHaveCount(0);
});

test('unreadable references give a recoverable error and do not trap the browser', async ({ page }) => {
  await seed(page, { unreadable: true }); await order(page).selectOption('folder');
  await expect(browser(page).getByRole('alert')).toHaveText('No readable images in this folder.');
  await expect(refresh(page)).toBeEnabled(); await order(page).selectOption('name');
  await expect(browser(page).getByRole('alert')).toHaveCount(0); await expect.poll(() => displayed(page)).toEqual([...expected].sort());
});
