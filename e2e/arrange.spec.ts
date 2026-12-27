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
  if (selectTool) await page.getByRole('button', { name: 'Select multiple images and folders', exact: true }).click();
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

async function mixedFixture(page: Page, nested = false, narrow = false) {
  const zip = await JSZip.loadAsync(await file(nested));
  const project = JSON.parse(await zip.file('project.json')!.async('string'));
  project.categories[1].name = nested ? 'Focus/Archive' : 'Archive';
  project.categories.push({ id: 'child', name: project.categories[1].name + '/Child', createdAt: 3, layoutInitialized: true });
  project.workspace.board.anchors.archive = { x: 1040, y: 450 };
  project.workspace.board.anchors.child = { x: 700, y: 620 };
  project.workspace.board.anchors.focus = { x: 325, y: 70 };
  if (nested) project.workspace.view.cameras.focus.zoom = .8;
  if (narrow) project.workspace.view.cameras.focus = { x: 1040, y: 545, zoom: .6 };
  zip.file('project.json', JSON.stringify(project));
  await page.goto('/');
  await openFile(page, await zip.generateAsync({ type: 'nodebuffer' }));
  if (!narrow) await expect(board(page).locator('.card')).toHaveCount(7);
  await expect(archive(page)).toBeVisible();
}

const archive = (page: Page) => board(page).locator('[data-board-group-id]').filter({ hasText: 'Archive' });
const photo = (page: Page) => board(page).locator('[aria-label="Card: image-5.svg"]');
const handle = (page: Page) => archive(page).locator('.stash-tile__handle');
const snapshot = async (page: Page) => ({ images: await placements(page), folders: await anchors(page) });
async function selectPair(page: Page) {
  // Use pointer coordinates so automation cannot scroll either tile into view.
  const view = await camera(page);
  await page.keyboard.down('Shift');
  for (const tile of [photo(page), archive(page).locator('.stash-tile__top')]) {
    const box = (await tile.boundingBox())!;
    await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  }
  await page.keyboard.up('Shift');
  expect(await camera(page)).toEqual(view);
  await expect(archive(page)).toHaveClass(/isSelected/);
  await expect(board(page).locator('.card.isSelected')).toHaveCount(1);
  await expect(page.getByRole('group', { name: 'Board selection' })).toContainText('2 selected');
  await expect(page.locator('.workspace-selection__move, .workspace-selection__create, .workspace-selection__remove')).toHaveCount(0);
}
async function dragPair(page: Page, source: 'image' | 'folder', dx: number, dy: number, cancel = false) {
  const box = (await (source === 'folder' ? handle(page) : photo(page)).boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y); await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 14 });
  await expect(board(page).locator('[data-board-drag-follower]').first()).toBeVisible();
  if (cancel) await page.keyboard.press('Escape');
  await page.mouse.up();
  await expect(board(page).locator('[data-board-drag-follower]')).toHaveCount(0);
  await idle(page);
}

for (const mode of ['row', 'column', 'collage'] as const) test(`mixed lasso and ${mode} treat a nested folder as one tile with one Undo`, async ({ page }, info) => {
  await mixedFixture(page, true);
  const a = (await photo(page).boundingBox())!, b = (await archive(page).boundingBox())!;
  const before = await snapshot(page);
  await page.keyboard.down('Shift');
  await page.mouse.move(a.x - 6, b.y - 12); await page.mouse.down();
  await page.mouse.move(b.x + 40, a.y + a.height * .6, { steps: 12 }); await page.mouse.up();
  await page.keyboard.up('Shift');
  await expect(archive(page)).toHaveClass(/isSelected/);
  await expect(board(page).locator('.card.isSelected')).toHaveCount(1);
  if (mode === 'row') await page.screenshot({ path: info.outputPath('mixed-selection.png') });
  await arrange(page, mode);
  const after = await snapshot(page);
  expect(after.folders).not.toEqual(before.folders);
  expect(after.images[5]).not.toEqual(before.images[5]);
  expect(after.images.filter((_, i) => i !== 5)).toEqual(before.images.filter((_, i) => i !== 5));
  const id = (await archive(page).getAttribute('data-board-group-id'))!;
  const folder = Object.values(after.folders)[0][id];
  const image = after.images[5];
  if (mode === 'row') expect(image.boardY + 86).toBe(folder.y + 91);
  if (mode === 'column') expect(image.boardX + 86).toBe(folder.x + 100);
  if (mode === 'row') {
    await board(page).evaluate(node => node.scrollBy(0, 1600));
    await expect(photo(page)).not.toBeInViewport();
    await expect(archive(page)).not.toBeInViewport();
    await page.getByRole('button', { name: 'Show selection', exact: true }).click();
    for (const tile of [photo(page), archive(page)]) await expect(tile).toBeInViewport({ ratio: .99 });
    expect(await snapshot(page)).toEqual(after);
  }
  if (mode === 'collage') expect(Math.abs(image.boardX + 86 - folder.x - 100) >= 198 || Math.abs(image.boardY + 86 - folder.y - 91) >= 154).toBeTruthy();
  await page.getByRole('button', { name: 'Undo arrangement', exact: true }).click(); await idle(page);
  expect(await snapshot(page)).toEqual(before);
});

for (const source of ['image', 'folder'] as const) test(`mixed drag from ${source} preserves offsets, cancels and survives reload`, async ({ page }) => {
  await mixedFixture(page, true); await selectPair(page);
  const before = await snapshot(page), view = await camera(page);
  expect(view.scale).toBeCloseTo(.8);
  await dragPair(page, source, -48, -40, true);
  expect(await snapshot(page)).toEqual(before);
  await page.keyboard.press('Escape'); await selectPair(page);
  await dragPair(page, source, -48, -40);
  await expect(page.getByRole('button', { name: 'Undo selection move', exact: true })).toBeEnabled();
  const after = await snapshot(page);
  const expected = structuredClone(before);
  const id = (await archive(page).getAttribute('data-board-group-id'))!;
  Object.values(expected.folders)[0][id].x -= 60;
  Object.values(expected.folders)[0][id].y -= 50;
  expected.images[5].boardX -= 60;
  expected.images[5].boardY -= 50;
  expect(after).toEqual(expected);
  await page.getByRole('button', { name: 'Undo selection move', exact: true }).click(); await idle(page);
  expect(await snapshot(page)).toEqual(before);
  await dragPair(page, source, -48, -40);
  await page.reload(); await page.getByRole('button', { name: 'Open sorting workspace', exact: true }).click(); await idle(page);
  expect(await snapshot(page)).toEqual(expected);
  await expect(archive(page)).toBeVisible();
});

test('mixed selection never reparents or assigns when released on another folder', async ({ page }) => {
  await mixedFixture(page);
  await selectPair(page);
  await expect(photo(page)).toBeInViewport({ ratio: .99 });
  const before = await snapshot(page);
  const a = (await photo(page).boundingBox())!, b = (await board(page).locator('[aria-label="Folder Focus"]').boundingBox())!;
  await dragPair(page, 'image', b.x + 60 - (a.x + a.width / 2), b.y + 80 - (a.y + a.height / 2));
  const after = await snapshot(page);
  expect(after.images.map(record => record.categoryId)).toEqual(before.images.map(record => record.categoryId));
  await page.getByRole('button', { name: 'Undo selection move', exact: true }).click(); await idle(page);
  expect(await snapshot(page)).toEqual(before);
});

for (const failure of ['images', 'preferences', 'late abort'] as const) test(`mixed arrangement rolls back on storage failure (${failure})`, async ({ page }) => {
  await mixedFixture(page); await selectPair(page);
  const before = await snapshot(page);
  await page.evaluate(failure => {
    const put = IDBObjectStore.prototype.put, set = Storage.prototype.setItem;
    let pending: IDBTransaction | undefined;
    IDBObjectStore.prototype.put = function(value: any, key?: IDBValidKey) {
      if (failure === 'images' && this.name === 'images') throw new Error('Rejected layout');
      if (failure === 'late abort' && this.name === 'images') pending = this.transaction;
      return key === undefined ? put.call(this, value) : put.call(this, value, key);
    };
    Storage.prototype.setItem = function(key, value) {
      if (failure === 'preferences' && key.startsWith('folder-sort-board:')) throw new Error('Rejected layout');
      set.call(this, key, value);
      if (pending && key.startsWith('folder-sort-board:')) {
        pending.abort();
        pending = undefined;
        document.body.dataset.abortedLayout = 'true';
      }
    };
  }, failure);
  await arrange(page, 'column');
  if (failure === 'late abort') await expect(page.locator('body')).toHaveAttribute('data-aborted-layout', 'true');
  else await expect(page.locator('.sorting-workspace')).toContainText('Rejected layout');
  await expect(page.getByRole('button', { name: 'Undo arrangement', exact: true })).toHaveCount(0);
  expect(await snapshot(page)).toEqual(before);
});

test('mixed selection toggles individual folders, handles a folders-only layout and cancels a lasso', async ({ page }) => {
  await mixedFixture(page);
  await selectPair(page);
  await handle(page).click({ modifiers: ['Shift'] });
  await expect(archive(page)).not.toHaveClass(/isSelected/);
  await expect(photo(page)).toHaveClass(/isSelected/);
  await page.keyboard.press('Escape');
  await handle(page).focus(); await page.keyboard.press('Space');
  await board(page).locator('[aria-label="Folder Focus"] .stash-tile__handle').click({ modifiers: ['Shift'] });
  await expect(page.locator('.stash-tile.isSelected')).toHaveCount(2);
  const before = await snapshot(page);
  await arrange(page, 'row');
  expect(await placements(page)).toEqual(before.images);
  expect(await anchors(page)).not.toEqual(before.folders);
  await page.getByRole('button', { name: 'Undo arrangement', exact: true }).click(); await idle(page);
  expect(await snapshot(page)).toEqual(before);
  await board(page).evaluate(node => node.focus({ preventScroll: true })); await page.keyboard.press('Escape');
  const box = (await photo(page).boundingBox())!;
  await page.keyboard.down('Shift');
  await page.mouse.move(box.x - 12, box.y - 20); await page.mouse.down();
  await page.mouse.move(box.x + 260, box.y + 110, { steps: 10 });
  await expect(board(page).locator('.boardLasso')).toBeVisible();
  await page.keyboard.press('Escape'); await page.mouse.up(); await page.keyboard.up('Shift');
  await expect(board(page).locator('.boardLasso, .isSelected')).toHaveCount(0);
});

test.describe('mixed touch selection', () => {
  test.use({ hasTouch: true });
  test('tap to select, finish and move a group on a narrow board', async ({ page, browserName }, info) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await mixedFixture(page, true, true);
    await page.getByRole('button', { name: 'Select multiple images and folders', exact: true }).tap();
    await archive(page).locator('.stash-tile__top').tap();
    await photo(page).tap();
    await expect(board(page).locator('.isSelected')).toHaveCount(2);
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      for (const name of ['Finish selecting', 'Arrange', 'Deselect items']) {
        await expect(page.getByRole('button', { name, exact: true })).toBeInViewport({ ratio: 1 });
      }
      expect(await page.locator('.app-bar').evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(1);
    }
    await page.screenshot({ path: info.outputPath('mobile-selection.png') });
    await page.getByRole('button', { name: 'Finish selecting' }).tap();
    await expect(page.locator('.sorting-workspace')).not.toHaveClass(/is-selecting/);
    await page.setViewportSize({ width: 390, height: 844 });
    if (browserName !== 'chromium') return;
    const before = await snapshot(page);
    const session = await page.context().newCDPSession(page);
    const box = (await handle(page).boundingBox())!;
    const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
    for (let i = 1; i <= 8; i++) await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x: start.x - 6 * i, y: start.y + 3 * i }],
    });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.getByRole('button', { name: 'Undo selection move', exact: true })).toBeEnabled();
    expect((await placements(page))[5].boardX).toBe(before.images[5].boardX - 80);
    await page.getByRole('button', { name: 'Undo selection move', exact: true }).tap(); await idle(page);
    expect(await snapshot(page)).toEqual(before);
  });
});

test('mixed positions and nested folder contents survive a portable save and reopen', async ({ page }) => {
  await mixedFixture(page, true); await selectPair(page); await arrange(page, 'collage');
  const moved = await placements(page);
  const oldId = (await archive(page).getAttribute('data-board-group-id'))!;
  const point = Object.values(await anchors(page))[0][oldId];
  const pending = page.waitForEvent('download'); await saveProject(page);
  const buffer = await fs.readFile((await (await pending).path())!);
  const zip = await JSZip.loadAsync(buffer, { checkCRC32: true });
  const project = JSON.parse(await zip.file('project.json')!.async('string'));
  expect(project.workspace.board.anchors[oldId]).toEqual(point);
  expect(project.categories.map((folder: { name: string }) => folder.name)).toContain('Focus/Archive/Child');
  await page.locator('.workspace-project').click(); await openFile(page, buffer);
  const newId = (await archive(page).getAttribute('data-board-group-id'))!;
  expect(newId).not.toBe(oldId);
  expect(Object.values(await anchors(page)).find(entry => newId in entry)?.[newId]).toEqual(point);
  const reopened = await placements(page);
  expect(reopened[8].categoryId).toBe(newId);
  expect(reopened.map(image => [image.path, image.boardX, image.boardY])).toEqual(moved.map(image => [image.path, image.boardX, image.boardY]));
});

test('mixed layout refuses stale image coordinates from another tab without moving folders', async ({ page }) => {
  await mixedFixture(page); await selectPair(page);
  const before = await snapshot(page);
  const other = await page.context().newPage();
  await other.goto('/');
  await other.evaluate(async id => {
    const db = await new Promise<IDBDatabase>(resolve => {
      const request = indexedDB.open('sortboard-image-library-minimal');
      request.onsuccess = () => resolve(request.result);
    });
    const tx = db.transaction('images', 'readwrite'), store = tx.objectStore('images');
    const read = store.get(id);
    read.onsuccess = () => store.put({ ...read.result, boardX: 123 }, id);
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); });
    db.close();
  }, before.images[5].id);
  await other.close();
  await arrange(page, 'column');
  await expect(page.locator('.sorting-workspace')).toContainText('The board changed');
  before.images[5].boardX = 123;
  expect(await snapshot(page)).toEqual(before);
  await expect(page.getByRole('button', { name: 'Undo arrangement', exact: true })).toHaveCount(0);
});

test('image arrangement Undo refuses to overwrite a newer assignment in another tab', async ({ page, context }) => {
  await seed(page);
  await lasso(page);
  const before = await placements(page);
  await arrange(page, 'column');
  const arranged = await placements(page);
  const changed = arranged.find((r, i) => r.boardX !== before[i].boardX)!;
  const other = await context.newPage();
  await other.goto('/');
  await other.getByRole('button', { name: 'Open sorting workspace', exact: true }).click();
  await board(other).getByTestId('card-' + changed.id).click();
  await other.getByRole('button', { name: 'Move to folder…', exact: true }).click();
  await other.getByRole('button', { name: 'Move ' + changed.path + ' to Focus', exact: true }).click();
  await expect.poll(async () => (await placements(other)).find(r => r.id === changed.id)?.categoryId).toBeTruthy();
  await idle(other);
  const newer = await placements(other);
  await page.bringToFront();
  await page.getByRole('button', { name: 'Undo arrangement', exact: true }).click();
  await expect(page.locator('.sorting-workspace')).toContainText('The board changed');
  expect(await placements(page)).toEqual(newer);
});
