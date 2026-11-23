import { test, expect } from './persistentFixtures';
import type { Page } from '@playwright/test';
import JSZip from 'jszip';
import fs from 'node:fs/promises';
import { saveProject, showImageBrowser } from './menuBar';

test.use({ viewport: { width: 1440, height: 1000 } });
const board = (page: Page) => page.getByTestId('board-root');
const dimensions = [[400, 200], [160, 320], [240, 240], [600, 140], [140, 350], [400, 240], [240, 240], [240, 240], [240, 240]];
const points = [[300, 240], [560, 280], [800, 220], [380, 520], [640, 560], [840, 520], [1150, 150], [80, 80], [500, 350]];
async function file(folder = false, missingSizes = false) {
  const zip = new JSZip(), categories = [{ id: 'focus', name: 'Focus', createdAt: 1, layoutInitialized: true }, { id: 'archive', name: 'Archive', createdAt: 2, layoutInitialized: true }];
  const images = dimensions.map(([width, height], index) => {
    const source = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="${['#b0c8ac', '#c6a580', '#9eb6c6'][index % 3]}"/><text x="12" y="30">Image ${index}</text></svg>`;
    const id = `image-${index}`, path = `image-${index}.svg`, file = `images/${id}/${path}`; zip.file(file, source);
    const categoryId = index === 8 ? 'archive' : folder && index < 7 ? 'focus' : null;
    return { id, path, file, mime: 'image/svg+xml', size: Buffer.byteLength(source), addedAt: index + 1, categoryId, boardScope: categoryId,
      placement: 'board', rootOnBoard: index !== 7, boardX: points[index][0], boardY: points[index][1],
      visual: missingSizes ? undefined : { version: 1, width, height, hash: '0000000000000000' } };
  });
  const workspace = { version: 1,
    board: { mode: 'free', anchors: { focus: { x: 1100, y: 820 }, archive: { x: 1140, y: 600 } }, expanded: [], autoNext: false },
    view: { active: folder ? 'focus' : null, cameras: { root: { x: 700, y: 450, zoom: 1 }, focus: { x: 700, y: 450, zoom: 1 } } },
    browser: { width: 440, size: 96, collapsed: true, filter: 'all', stash: 'all', inFolder: false, query: '', focus: 0, scrollTop: 0 },
    order: { order: 'name', reversed: false, ids: images.map(image => image.id) },
    sidebar: { open: false, width: 260, expanded: [] }, review: { open: false, expanded: [], shortcuts: {}, nextAfterMove: false },
    intake: { random: 3, related: 3, seen: true },
  };
  zip.file('project.json', JSON.stringify({ format: 'folder-sort-project', version: 2, name: 'Arrangement study', settings: { clipEnabled: false }, categories, images, workspace }));
  return zip.generateAsync({ type: 'nodebuffer' });
}
async function openFile(page: Page, buffer: Buffer) {
  await page.getByTestId('project-file-input').setInputFiles({ name: 'Arrangement.sortboard', mimeType: 'application/zip', buffer });
  await expect(page.getByRole('status').filter({ hasText: 'Project imported and saved locally.' })).toBeVisible();
  await page.getByRole('button', { name: 'Open sorting workspace', exact: true }).click(); await idle(page);
}
async function seed(page: Page, folder = false, missingSizes = false) { await page.goto('/'); await openFile(page, await file(folder, missingSizes)); }
async function idle(page: Page) {
  await expect(page.locator('.sorting-workspace__save-state')).toHaveText('Saved');
  await expect.poll(() => board(page).locator('.card').evaluateAll(nodes => nodes.some(node => node.getAnimations().length > 0))).toBe(false);
}
async function records(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('sortboard-image-library-minimal', 2); r.onsuccess = () => resolve(r.result); });
    const active = await new Promise<string>(resolve => { const r = db.transaction('meta').objectStore('meta').get('activeProjectId'); r.onsuccess = () => resolve(r.result); });
    const images = await new Promise<any[]>(resolve => { const r = db.transaction('images').objectStore('images').getAll(); r.onsuccess = () => resolve(r.result); }); db.close();
    return images.filter(image => image.projectId === active).sort((a, b) => a.path.localeCompare(b.path));
  });
}
const placements = async (page: Page) => (await records(page)).map(({ id, path, boardX, boardY, categoryId, boardScope, rootOnBoard, placement, stashOrder }) => ({ id, path, boardX, boardY, categoryId, boardScope, rootOnBoard, placement, stashOrder }));
async function lasso(page: Page, selectTool = false) {
  if (selectTool) await page.getByRole('button', { name: 'Select multiple images', exact: true }).click();
  const cards = board(page).locator('.card').filter({ has: page.locator('img') });
  await expect(cards).toHaveCount(7);
  const target = await board(page).locator('.card').evaluateAll(nodes => {
    const rects = nodes.filter(node => /^Card: image-[0-5]\.svg$/.test(node.getAttribute('aria-label')!)).map(node => node.getBoundingClientRect());
    return { x: Math.min(...rects.map(rect => rect.left)) - 8, y: Math.min(...rects.map(rect => rect.top)) - 8,
      right: Math.max(...rects.map(rect => rect.right)) + 8, bottom: Math.max(...rects.map(rect => rect.bottom)) + 8 };
  });
  if (!selectTool) await page.keyboard.down('Shift'); await page.mouse.move(target.x, target.y); await page.mouse.down();
  await page.mouse.move(target.right, target.bottom, { steps: 12 }); await page.mouse.up(); if (!selectTool) await page.keyboard.up('Shift');
  await expect(board(page).locator('.card.isSelected')).toHaveCount(6);
  await expect(page.getByRole('button', { name: 'Arrange', exact: true })).toBeVisible();
}
async function arrange(page: Page, mode: 'row' | 'column' | 'collage') {
  await page.getByRole('button', { name: 'Arrange', exact: true }).click();
  await page.getByRole('button', { name: mode === 'collage' ? 'Arrange as collage' : `Arrange in a ${mode}`, exact: true }).click(); await idle(page);
}
async function camera(page: Page) {
  return board(page).evaluate(root => {
    const box = root.getBoundingClientRect(), canvas = root.querySelector<HTMLElement>('[data-testid="board-canvas"]')!, rect = canvas.getBoundingClientRect(), scale = rect.width / canvas.offsetWidth;
    return { x: (box.left + box.width / 2 - rect.left) / scale, y: (box.top + box.height / 2 - rect.top) / scale, scale };
  });
}
async function imageBounds(page: Page) {
  return board(page).locator('.card').evaluateAll(nodes => nodes.filter(node => /^Card: image-[0-5]\.svg$/.test(node.getAttribute('aria-label')!)).map(node => {
    const box = node.getBoundingClientRect(), image = node.querySelector('img')!, scale = Math.min(box.width / image.naturalWidth, box.height / image.naturalHeight);
    const width = image.naturalWidth * scale, height = image.naturalHeight * scale;
    return { name: node.getAttribute('aria-label')!, id: node.getAttribute('data-testid')!.slice(5), x: box.x + (box.width - width) / 2, y: box.y + (box.height - height) / 2, width, height };
  }));
}
async function anchors(page: Page) { return page.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(key => key.startsWith('folder-sort-board:')).map(key => [key, JSON.parse(localStorage.getItem(key)!).anchors]))); }

for (const mode of ['row', 'column', 'collage'] as const) test(`lasso → ${mode} → Undo retains sizes, selection, memberships, neighbours and camera`, async ({ page }, info) => {
  await seed(page); await lasso(page); const original = await placements(page), view = await camera(page), folders = await anchors(page);
  await arrange(page, mode);
  const after = await placements(page); expect(after.slice(6)).toEqual(original.slice(6));
  expect(after.map(({ categoryId, boardScope, rootOnBoard }) => ({ categoryId, boardScope, rootOnBoard }))).toEqual(original.map(({ categoryId, boardScope, rootOnBoard }) => ({ categoryId, boardScope, rootOnBoard })));
  expect(after.slice(0, 6)).not.toEqual(original.slice(0, 6)); await expect(board(page).locator('.card.isSelected')).toHaveCount(6);
  const photos = await imageBounds(page);
  if (mode === 'row') expect(Math.max(...photos.map(photo => photo.y + photo.height / 2)) - Math.min(...photos.map(photo => photo.y + photo.height / 2))).toBeLessThan(1);
  if (mode === 'column') expect(Math.max(...photos.map(photo => photo.x + photo.width / 2)) - Math.min(...photos.map(photo => photo.x + photo.width / 2))).toBeLessThan(1);
  for (let i = 0; i < photos.length; i++) for (let j = i + 1; j < photos.length; j++) {
    const a = photos[i], b = photos[j]; expect(a.x + a.width + 11 <= b.x || b.x + b.width + 11 <= a.x || a.y + a.height + 11 <= b.y || b.y + b.height + 11 <= a.y).toBe(true);
  }
  const nextView = await camera(page); expect(nextView.x).toBeCloseTo(view.x, 1); expect(nextView.y).toBeCloseTo(view.y, 1); expect(nextView.scale).toBe(view.scale); expect(await anchors(page)).toEqual(folders);
  await page.screenshot({ path: info.outputPath(`arranged-${mode}.png`) });
  await arrange(page, mode); expect(await placements(page)).toEqual(after);
  await page.getByRole('button', { name: 'Undo arrangement', exact: true }).click(); await idle(page); expect(await placements(page)).toEqual(original);
});

test('collage photos can each be clicked at their visible edges without a neighbouring invisible card taking the click', async ({ page }) => {
  await seed(page); await lasso(page); await arrange(page, 'collage'); await page.getByRole('button', { name: 'Deselect images', exact: true }).click();
  const photos = await imageBounds(page);
  for (const photo of photos) {
    await page.mouse.click(photo.x + 4, photo.y + photo.height / 2);
    await expect(board(page).locator('.card.isSelected')).toHaveCount(1);
    await expect(page.getByTestId(`card-${photo.id}`)).toHaveClass(/isSelected/);
    // A selected photo's visible +/− controls intentionally sit above neighbours.
    // Clear it so this check targets the next photograph rather than a control.
    await page.getByRole('button', { name: 'Deselect images', exact: true }).click();
  }
  const photo = photos.find(photo => photo.width < photo.height)!;
  await page.mouse.move(photo.x + photo.width / 2, photo.y + photo.height / 2); await page.mouse.down();
  await page.mouse.move(photo.x + photo.width / 2 - 70, photo.y + photo.height / 2 - 100, { steps: 10 }); await page.mouse.up(); await idle(page);
  await expect(page.getByRole('button', { name: 'Undo image move', exact: true })).toBeEnabled();
});

test('a small lasso inside a packed photograph selects its visible image without neighbouring square padding', async ({ page }) => {
  await seed(page); await lasso(page); await arrange(page, 'collage'); await page.getByRole('button', { name: 'Deselect images', exact: true }).click();
  for (const photo of await imageBounds(page)) {
    // Begin in the gap, then intersect only this photograph's visible left edge.
    await page.keyboard.down('Shift'); await page.mouse.move(photo.x - 5, photo.y + photo.height / 2 - 7); await page.mouse.down();
    await page.mouse.move(photo.x + 8, photo.y + photo.height / 2 + 7, { steps: 8 }); await page.mouse.up(); await page.keyboard.up('Shift');
    await expect(board(page).locator('.card.isSelected')).toHaveCount(1); await expect(page.getByTestId(`card-${photo.id}`)).toHaveClass(/isSelected/);
    await page.getByRole('button', { name: 'Deselect images', exact: true }).click();
  }
});

test('right-click arrangement works inside a folder at non-default zoom and leaves its contents assigned', async ({ page }) => {
  await seed(page, true); await lasso(page);
  await page.locator('.workspace-zoom-menu>summary').click(); await page.getByRole('button', { name: 'Zoom out', exact: true }).click(); await page.keyboard.press('Escape');
  const before = await placements(page), view = await camera(page);
  await board(page).locator('.card.isSelected').first().click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'Arrange as collage', exact: true }).click(); await idle(page);
  expect((await records(page)).slice(0, 7).map(image => image.categoryId)).toEqual(before.slice(0, 7).map(image => image.categoryId));
  const after = await camera(page); expect(after.x).toBeCloseTo(view.x, 1); expect(after.y).toBeCloseTo(view.y, 1); expect(after.scale).toBe(view.scale);
  await page.getByRole('button', { name: 'Undo arrangement', exact: true }).click(); await idle(page); expect(await placements(page)).toEqual(before);
});

test('Select tool → lasso → Arrange returns to dragging while retaining the selected group', async ({ page }) => {
  await seed(page); await lasso(page, true); await expect(page.locator('.sorting-workspace')).toHaveClass(/is-selecting/);
  await arrange(page, 'row'); await expect(page.locator('.sorting-workspace')).not.toHaveClass(/is-selecting/);
  await expect(board(page).locator('.card.isSelected')).toHaveCount(6);
  const before = await placements(page), photo = (await imageBounds(page))[0];
  await page.mouse.move(photo.x + photo.width / 2, photo.y + photo.height / 2); await page.mouse.down();
  await page.mouse.move(photo.x + photo.width / 2, photo.y + photo.height / 2 + 70, { steps: 10 }); await page.mouse.up();
  await expect(page.locator('.sorting-workspace__drag-ghost')).toHaveCount(0); await idle(page);
  const after = await placements(page);
  for (let i = 0; i < 6; i++) { expect(after[i].boardX).toBe(before[i].boardX); expect(after[i].boardY - before[i].boardY).toBe(70); }
  expect(after.slice(6)).toEqual(before.slice(6));
  await page.getByRole('button', { name: 'Undo image move', exact: true }).click(); await idle(page); expect(await placements(page)).toEqual(before);
  await expect(page.getByRole('button', { name: 'Undo arrangement', exact: true })).toBeEnabled();
});

test('Arrange is keyboard accessible, stays within narrow viewports and never includes queued browser selections', async ({ page }, info) => {
  await seed(page); await lasso(page);
  for (const width of [1440, 1024, 768, 390, 320]) {
    await page.setViewportSize({ width, height: 1000 }); const control = page.getByRole('button', { name: 'Arrange', exact: true }); await expect(control).toBeInViewport({ ratio: 1 });
    expect(await page.locator('.app-bar').evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
    await control.focus(); await control.press('Enter'); const action = page.getByRole('button', { name: 'Arrange as collage', exact: true }); await expect(action).toBeInViewport({ ratio: 1 });
    await action.focus(); await page.keyboard.press('Escape'); await expect(control).toBeFocused();
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Arrange', exact: true }).press('Enter');
  await page.getByRole('button', { name: 'Arrange as collage', exact: true }).focus(); await page.keyboard.press('Enter'); await idle(page);
  await page.screenshot({ path: info.outputPath('arrange-desktop.png') });
  await showImageBrowser(page); await page.getByRole('region', { name: 'Browse project images' }).focus(); await page.keyboard.press('ControlOrMeta+a');
  await expect(page.getByRole('button', { name: 'Arrange', exact: true })).toHaveCount(0);
});

test('collage coordinates survive reload and a project save/reopen', async ({ page }) => {
  await seed(page); await lasso(page); await arrange(page, 'collage'); const before = (await placements(page)).map(({ id, ...image }) => image);
  const downloading = page.waitForEvent('download'); await saveProject(page); const buffer = await fs.readFile((await (await downloading).path())!);
  await page.reload(); await page.getByRole('button', { name: 'Open sorting workspace', exact: true }).click(); await idle(page);
  expect((await placements(page)).map(({ id, ...image }) => image)).toEqual(before);
  await page.locator('.workspace-project').click(); await openFile(page, buffer);
  const latest = await records(page); expect(latest).toHaveLength(9);
  // Imports remap IDs; each original's persisted coordinates must round-trip.
  const zip = await JSZip.loadAsync(buffer), manifest = JSON.parse(await zip.file('project.json')!.async('string'));
  for (const saved of manifest.images) expect(latest.find(image => image.path === saved.path)).toMatchObject({ boardX: saved.boardX, boardY: saved.boardY });
});

test('a failed arrangement save rolls back the whole selection and permits a clean retry', async ({ page }) => {
  await seed(page); await lasso(page); const before = await placements(page);
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    (window as any).restoreArrangeWrites = () => { IDBObjectStore.prototype.put = original; };
    IDBObjectStore.prototype.put = function(value: any, key?: IDBValidKey) {
      if (this.name === 'images') throw new DOMException('Arrangement storage full', 'QuotaExceededError');
      return key === undefined ? original.call(this, value) : original.call(this, value, key);
    };
  });
  await arrange(page, 'collage'); await expect(page.locator('.sorting-workspace')).toContainText('Arrangement storage full');
  expect(await placements(page)).toEqual(before); await expect(page.getByRole('button', { name: 'Undo arrangement', exact: true })).toHaveCount(0);
  await page.evaluate(() => (window as any).restoreArrangeWrites()); await page.keyboard.press('Escape');
  await arrange(page, 'row'); expect(await placements(page)).not.toEqual(before);
  await expect(page.locator('.sorting-workspace')).not.toContainText('Arrangement storage full');
});

test('uncached proportions are measured only for the selection and reduced motion skips arrangement animation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await seed(page, false, true); await lasso(page);
  await page.evaluate(() => {
    const native = Element.prototype.animate; (window as any).arrangementAnimations = 0;
    Element.prototype.animate = function(frames, options) { if (this.classList.contains('card')) (window as any).arrangementAnimations++; return native.call(this, frames, options); };
  });
  await arrange(page, 'collage'); await expect(page.getByRole('button', { name: 'Undo arrangement', exact: true })).toBeEnabled();
  expect(await page.evaluate(() => (window as any).arrangementAnimations)).toBe(0);
  const photos = await imageBounds(page); expect(photos.every(photo => Number.isFinite(photo.x) && photo.width > 0 && photo.height > 0)).toBe(true);
});

test('explicit arrangement animates only selected photos and leaves their larger frames without shadows', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' }); await seed(page); await lasso(page);
  await page.evaluate(() => {
    const native = Element.prototype.animate; (window as any).arrangementAnimations = [];
    Element.prototype.animate = function(frames, options) {
      if (this.classList.contains('card')) (window as any).arrangementAnimations.push({ label: this.getAttribute('aria-label'), shadow: getComputedStyle(this).boxShadow, frames });
      return native.call(this, frames, options);
    };
  });
  await arrange(page, 'collage'); const calls = await page.evaluate(() => (window as any).arrangementAnimations);
  expect(calls.length).toBeGreaterThan(0); expect(calls.every((call: any) => /^Card: image-[0-5]\.svg$/.test(call.label) && call.shadow === 'none' && call.frames[0].translate)).toBe(true);
});
