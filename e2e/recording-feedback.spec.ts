import { test, expect } from './persistentFixtures';
import type { Page } from '@playwright/test';
import { showImageBrowser } from './menuBar';
import { writeFile } from 'node:fs/promises';

const board = (page: Page) => page.getByTestId('board-root');
const photo = (page: Page) => board(page).locator('.card').first();
async function records(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('sortboard-image-library-minimal', 2); r.onsuccess = () => resolve(r.result); });
    const read = (store: string) => new Promise<any[]>(resolve => { const r = db.transaction(store).objectStore(store).getAll(); r.onsuccess = () => resolve(r.result); });
    const [images, folders] = await Promise.all([read('images'), read('categories')]); db.close();
    return { images, folders };
  });
}
async function seed(page: Page, zoom = 1, nested = false) {
  await page.goto('/');
  await page.locator('input[accept="image/*"]').setInputFiles(Array.from({ length: 8 }, (_, i) => ({ name: `study-${i}.svg`, mimeType: 'image/svg+xml', buffer: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect width="200" height="200" fill="${i % 2 ? '#b8cba2' : '#cba888'}"/></svg>`) })));
  await page.getByRole('button', { name: 'Skip starter', exact: true }).click();
  await page.evaluate(async ({ zoom, nested }) => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('sortboard-image-library-minimal', 2); r.onsuccess = () => resolve(r.result); });
    const tx = db.transaction(['projects', 'images', 'categories'], 'readwrite');
    const read = (store: string) => new Promise<any[]>(resolve => { const r = tx.objectStore(store).getAll(); r.onsuccess = () => resolve(r.result); });
    const [project] = await read('projects'), images = (await read('images')).sort((a, b) => a.path.localeCompare(b.path));
    tx.objectStore('projects').put({ ...project, settings: { clipEnabled: false } }, project.id);
    tx.objectStore('categories').put({ id: 'folder', projectId: project.id, name: 'Records', createdAt: 1, layoutInitialized: true }, 'folder');
    if (nested) for (const [id, name] of [['child', 'Records/Child'], ['grandchild', 'Records/Child/Detail']]) tx.objectStore('categories').put({ id, projectId: project.id, name, createdAt: 1, layoutInitialized: true }, id);
    images.forEach((image, i) => tx.objectStore('images').put({ ...image, categoryId: null, rootOnBoard: i < 2, boardScope: null, placement: 'board', boardX: i < 2 ? 350 + i * 230 : undefined, boardY: i < 2 ? 280 : undefined }, image.id));
    localStorage.setItem(`folder-sort-board:${project.id}`, JSON.stringify({ anchors: { folder: { x: 650, y: 550 } } }));
    // The running workspace flushes its real camera on pagehide. Seed after
    // that flush as well, so reload cannot silently turn zoom checks into 100%.
    const seedCamera = () => localStorage.setItem(`folder-sort-stash-view:${project.id}`, JSON.stringify({ active: null, cameras: { root: { x: 550, y: 440, zoom } } }));
    seedCamera(); window.addEventListener('pagehide', seedCamera, { once: true });
    localStorage.setItem(`folder-sort-board-appearance:${project.id}`, '2');
    await new Promise<void>((resolve, reject) => { tx.oncomplete = () => resolve(); tx.onerror = () => reject(tx.error); }); db.close();
  }, { zoom, nested });
  await page.reload(); await page.getByRole('button', { name: 'Open sorting workspace', exact: true }).click();
  await expect(photo(page)).toBeVisible();
  await expect.poll(() => page.getByTestId('board-canvas').evaluate(el => new DOMMatrix(getComputedStyle(el).transform).a)).toBeCloseTo(zoom, 3);
  await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
}

test('Cmd/Ctrl+A selects board images, while text fields and the browser retain their selection scope', async ({ page }) => {
  await seed(page); await photo(page).click(); await page.keyboard.press('ControlOrMeta+a');
  await expect(board(page).locator('.card.isSelected')).toHaveCount(2);
  await page.keyboard.press('Escape'); await showImageBrowser(page);
  const browser = page.getByRole('region', { name: 'Image browser', exact: true });
  await browser.locator('.card').first().click(); await page.keyboard.press('ControlOrMeta+a');
  await expect(browser.locator('.card.isSelected')).toHaveCount(8);
  const folder = board(page).locator('[data-board-group-id="folder"]');
  await folder.getByRole('button', { name: 'Folder actions for Records', exact: true }).click();
  await folder.getByRole('button', { name: 'Rename folder Records', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Folder name', exact: true });
  await input.fill('Research records'); await input.press('ControlOrMeta+a');
  expect(await input.evaluate((el: HTMLInputElement) => el.selectionEnd! - el.selectionStart!)).toBe(16);
});

for (const zoom of [.55, 1.6]) test(`a single board photo lands without a position animation at ${Math.round(zoom * 100)}% zoom`, async ({ page }) => {
  await seed(page, zoom);
  const image = photo(page), before = (await image.boundingBox())!;
  const start = { x: before.x + before.width / 2, y: before.y + before.height / 2 };
  const target = { x: start.x - 140, y: start.y - 100 };
  await page.mouse.move(start.x, start.y); await page.mouse.down(); await page.mouse.move(target.x, target.y, { steps: 14 });
  await expect(page.locator('.sorting-workspace__drag-ghost')).toBeVisible();
  const samples = image.evaluate(async element => {
    const result: { x: number; y: number }[] = [], started = performance.now();
    while (performance.now() - started < 650) {
      await new Promise(requestAnimationFrame);
      if (Number(getComputedStyle(element).opacity) > .5) { const r = element.getBoundingClientRect(); result.push({ x: r.x, y: r.y }); }
    }
    return result;
  });
  await page.mouse.up();
  const released = await samples;
  expect(released.length).toBeGreaterThan(5);
  const expected = { x: target.x - before.width / 2, y: target.y - before.height / 2 };
  expect(Math.max(...released.map(r => Math.hypot(r.x - expected.x, r.y - expected.y)))).toBeLessThan(3);
});

for (const zoom of [.55, 1, 1.6]) test(`renaming a folder preserves its anchor and camera at ${Math.round(zoom * 100)}% zoom`, async ({ page }, info) => {
  await seed(page, zoom);
  const sample = async (phase: string) => ({ phase, ...await board(page).evaluate(el => {
    const canvas = el.querySelector<HTMLElement>('[data-testid="board-canvas"]')!, tile = el.querySelector<HTMLElement>('[data-board-group-id="folder"]')!;
    const c = canvas.getBoundingClientRect(), t = tile.getBoundingClientRect();
    return { scroll: { x: el.scrollLeft, y: el.scrollTop }, scale: new DOMMatrix(getComputedStyle(canvas).transform).a, canvas: { x: c.x, y: c.y }, tile: { x: t.x, y: t.y }, anchor: { x: tile.style.left, y: tile.style.top }, focus: document.activeElement?.outerHTML.slice(0, 160) };
  }) });
  const samples = [await sample('before')];
  const folder = board(page).locator('[data-board-group-id="folder"]'), before = (await folder.boundingBox())!, images = (await records(page)).images;
  await folder.getByRole('button', { name: 'Folder actions for Records', exact: true }).click();
  await expect(folder.locator('.action-menu__panel')).toBeInViewport({ ratio: 1 });
  samples.push(await sample('menu'));
  await folder.getByRole('button', { name: 'Rename folder Records', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Folder name', exact: true }); await expect(input).toBeFocused();
  samples.push(await sample('focused'));
  await input.fill('Alpha records');
  samples.push(await sample('editing'));
  await input.press('Enter');
  await expect(input).toHaveCount(0);
  samples.push(await sample('saved'));
  await info.attach('rename-camera', { body: JSON.stringify(samples, null, 2), contentType: 'application/json' });
  await writeFile(info.outputPath('rename-camera.json'), JSON.stringify(samples, null, 2));
  const after = (await folder.boundingBox())!;
  expect(Math.hypot(after.x - before.x, after.y - before.y)).toBeLessThan(2);
  expect((await records(page)).images).toEqual(images);
});

test('Space pan can be cancelled with Escape without reloading or moving an image', async ({ page }) => {
  await seed(page); await photo(page).focus(); await page.keyboard.down('Space'); await expect(board(page)).toHaveClass(/isHandMode/);
  await page.keyboard.press('Escape'); await expect(board(page)).not.toHaveClass(/isHandMode/);
  await page.keyboard.up('Space');
  const before = (await photo(page).boundingBox())!;
  await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2); await page.mouse.down();
  await page.mouse.move(before.x + before.width / 2 - 60, before.y + before.height / 2 - 40, { steps: 8 });
  await expect(page.locator('.sorting-workspace__drag-ghost')).toBeVisible(); await page.mouse.up();
});

for (const [zoom, empty] of [[.55, false], [1.6, false], [.55, true], [1.6, true]] as const) test(`random previews retain their exact board positions when added at ${Math.round(zoom * 100)}% zoom${empty ? ' after emptying Staging' : ''}`, async ({ page }) => {
  await seed(page, zoom);
  if (empty) {
    const folder = board(page).locator('[data-board-group-id="folder"]');
    await folder.getByRole('button', { name: 'Folder actions for Records', exact: true }).click();
    await folder.locator('.action-menu__panel').getByRole('button', { name: 'Delete empty folder Records', exact: true }).click();
    await expect(folder).toHaveCount(0);
    await photo(page).click(); await page.keyboard.press('ControlOrMeta+a');
    await page.getByRole('button', { name: 'Remove from staging', exact: true }).click();
    await expect(board(page).locator('.card')).toHaveCount(0);
    await expect(page.locator('.sorting-workspace__save-state')).toHaveText('Saved');
  }
  const before = await records(page);
  await page.getByRole('button', { name: 'Preview 3 random images', exact: true }).click();
  const controls = page.getByRole('region', { name: 'Random image previews', exact: true });
  await controls.getByRole('combobox', { name: 'Number of preview images', exact: true }).selectOption('5');
  const previews = board(page).locator('[data-suggestion-preview]'); await expect(previews).toHaveCount(5);
  const planned = await previews.evaluateAll(elements => elements.map(el => { const node = el as HTMLElement, box = node.getBoundingClientRect(); return { id: node.dataset.suggestionPreview!, x: box.x, y: box.y }; }));
  await controls.getByRole('button', { name: 'Add 5', exact: true }).click();
  await expect(board(page).locator('.card[data-arriving]')).toHaveCount(0);
  for (const item of planned) {
    const box = (await page.getByTestId('card-' + item.id).boundingBox())!;
    expect(Math.hypot(box.x - item.x, box.y - item.y)).toBeLessThan(2);
  }
  const after = await records(page);
  expect(after.images.filter(image => before.images.find(old => old.id === image.id)?.rootOnBoard)).toEqual(before.images.filter(image => image.rootOnBoard));
});

test('a folder created in the fullscreen reviewer replaces its source position and Undo restores the source', async ({ page }) => {
  await seed(page, .55); const before = await records(page), source = photo(page), sourceId = (await source.getAttribute('data-testid'))!.slice(5);
  const box = (await source.boundingBox())!;
  await source.dblclick(); const review = page.locator('.image-review');
  await review.getByRole('button', { name: 'New folder', exact: true }).click();
  await review.getByRole('textbox', { name: 'New folder name', exact: true }).fill('Reviewed');
  await review.getByRole('button', { name: 'Create & move', exact: true }).click();
  await expect(review.locator('.image-review__title small')).toHaveText('Reviewed');
  await review.getByRole('button', { name: 'Close image', exact: true }).click();
  const created = (await records(page)).folders.find(folder => folder.name === 'Reviewed')!;
  const tile = board(page).locator(`[data-board-group-id="${created.id}"]`), placed = (await tile.boundingBox())!;
  expect(Math.hypot(placed.x - box.x, placed.y - box.y)).toBeLessThan(2);
  expect((await records(page)).images.filter(image => image.id !== sourceId)).toEqual(before.images.filter(image => image.id !== sourceId));
  await page.getByRole('button', { name: 'Undo create folder', exact: true }).click();
  await expect.poll(() => records(page)).toEqual(before);
});

test('invalid rename stays editable with inline feedback and never changes the hierarchy', async ({ page }, info) => {
  await seed(page); const before = await records(page), tile = board(page).locator('[data-board-group-id="folder"]');
  await tile.getByRole('button', { name: 'Folder actions for Records', exact: true }).click();
  await tile.getByRole('button', { name: 'Rename folder Records', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Folder name', exact: true });
  for (const name of ['dataviz/infographics', 'dataviz\\infographics']) {
    await input.fill(name); await expect(input).toHaveValue(name); await expect(input).toHaveAttribute('aria-invalid', 'true');
    await expect(tile.getByRole('alert')).toHaveText('Use a single name, without / or \\.');
    await expect(tile.getByRole('button', { name: 'Save', exact: true })).toBeDisabled();
    await input.press('Enter'); expect(await records(page)).toEqual(before);
  }
  await tile.screenshot({ path: info.outputPath('invalid-folder-name.png') });
  await input.fill('Dataviz & infographics'); await expect(input).toHaveAttribute('aria-invalid', 'false'); await input.press('Enter');
  await expect(input).toHaveCount(0); await expect.poll(async () => (await records(page)).folders.find(folder => folder.id === 'folder')?.name).toBe('Dataviz & infographics');
  await page.getByRole('button', { name: 'Undo rename', exact: true }).click(); await expect.poll(() => records(page)).toEqual(before);
});

test('a nested rename retains its parent, descendants and saved tile position', async ({ page }) => {
  await seed(page, .55, true); const before = await records(page);
  await page.getByRole('button', { name: 'Open folder Records', exact: true }).click();
  const tile = board(page).locator('[data-board-group-id="child"]'); await expect(tile).toBeVisible();
  await expect(page.getByRole('region', { name: 'Sorting board area', exact: true })).not.toHaveAttribute('data-stash-navigation');
  const box = (await tile.boundingBox())!;
  await tile.getByRole('button', { name: 'Folder actions for Records/Child', exact: true }).click();
  await tile.getByRole('button', { name: 'Rename folder Records/Child', exact: true }).click();
  const input = page.getByRole('textbox', { name: 'Folder name', exact: true }); await input.fill('Revised'); await input.press('Enter'); await expect(input).toHaveCount(0);
  const after = await records(page); expect(after.folders.find(folder => folder.id === 'child')?.name).toBe('Records/Revised');
  expect(after.folders.find(folder => folder.id === 'grandchild')?.name).toBe('Records/Revised/Detail');
  expect(after.images).toEqual(before.images);
  const renamed = (await tile.boundingBox())!; expect(Math.hypot(renamed.x - box.x, renamed.y - box.y)).toBeLessThan(2);
  await page.getByRole('button', { name: 'Undo rename', exact: true }).click();
  await expect.poll(async () => (await records(page)).folders).toEqual(before.folders);
});

test('a reviewer-created folder for a waiting image appears in the visible board, with no camera jump', async ({ page }, info) => {
  await seed(page, .55); await showImageBrowser(page);
  const before = await records(page), waiting = before.images.find(image => image.path === 'study-2.svg')!;
  const bounds = (await board(page).boundingBox())!;
  await page.getByTestId('browser-card-' + waiting.id).dblclick();
  const review = page.locator('.image-review'); await review.getByRole('button', { name: 'New folder', exact: true }).click();
  const input = review.getByRole('textbox', { name: 'New folder name', exact: true }); await input.fill('Charts/data');
  await expect(input).toHaveAttribute('aria-invalid', 'true'); await expect(review.getByRole('button', { name: 'Create & move', exact: true })).toBeDisabled();
  await expect(review.getByRole('alert').filter({ hasText: 'Use a single name' })).toBeVisible();
  await page.screenshot({ path: info.outputPath('review-folder-name.png') });
  expect(await records(page)).toEqual(before);
  await input.fill('Charts'); await review.getByRole('button', { name: 'Create & move', exact: true }).click();
  await expect(review.locator('.image-review__title small')).toHaveText('Charts');
  await review.getByRole('button', { name: 'Close image', exact: true }).click();
  const created = (await records(page)).folders.find(folder => folder.name === 'Charts')!;
  const box = (await board(page).locator(`[data-board-group-id="${created.id}"]`).boundingBox())!;
  expect(box.x).toBeGreaterThanOrEqual(bounds.x); expect(box.x + box.width).toBeLessThanOrEqual(bounds.x + bounds.width);
  expect(box.y).toBeGreaterThanOrEqual(bounds.y); expect(box.y + box.height).toBeLessThanOrEqual(bounds.y + bounds.height);
  const saved = await records(page); expect(saved.images.filter(image => image.id !== waiting.id)).toEqual(before.images.filter(image => image.id !== waiting.id));
});
