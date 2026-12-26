import { acceptSuggestionPreview, addAllUnsortedToBoard, backToProject, browserSelectAll, createBoardStash, fitBoard, openBrowserFilters, openWorkspaceExport, renameUntitledFolder } from './menuBar';
import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';
import fs from 'node:fs/promises';
import JSZip from 'jszip';

const browser = (page: Page) => page.getByRole('region', { name: 'Image browser', exact: true });
const board = (page: Page) => page.getByRole('region', { name: 'Sorting board area', exact: true });
const file = (i: number) => `image-${String(i).padStart(2, '0')}.svg`;
const svg = (i: number) => `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="400"><rect width="600" height="400" fill="#98b9a5"/><text x="20" y="40">Image ${i}</text></svg>`;
async function idle(page: Page) { await expect(page.locator('.sorting-workspace__save-state')).toHaveText('Saved'); await expect(board(page)).not.toHaveAttribute('data-stash-navigation'); }
async function records(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const r = indexedDB.open('sortboard-image-library-minimal', 2); r.onsuccess = () => resolve(r.result); });
    const rows = await new Promise<any[]>(resolve => { const r = db.transaction('images').objectStore('images').getAll(); r.onsuccess = () => resolve(r.result); }); db.close();
    return rows.map(({ id, path, categoryId, boardX, boardY, stashOrder }) => ({ id, path, categoryId, boardX, boardY, stashOrder })).sort((a, b) => a.path.localeCompare(b.path));
  });
}
async function seed(page: Page, count = 18) {
  await page.goto('/'); await page.locator('input[accept="image/*"]').setInputFiles(Array.from({ length: count }, (_, i) => ({ name: file(i), mimeType: 'image/svg+xml', buffer: Buffer.from(svg(i)) })));
  await expect(browser(page)).toBeVisible(); await idle(page); await addAllUnsortedToBoard(page);
  await expect.poll(async () => (await records(page)).every(image => image.boardX !== undefined)).toBe(true);
}
async function select(page: Page, ids: number[]) {
  await openBrowserFilters(page);
  for (const [i, id] of ids.entries()) {
    await page.getByRole('searchbox', { name: 'Find images', exact: true }).fill(file(id));
    await browser(page).getByRole('group', { name: new RegExp(`^Card: ${file(id)}\\.`) }).click(i ? { modifiers: ['ControlOrMeta'] } : {});
  }
  await page.getByRole('searchbox', { name: 'Find images', exact: true }).fill('');
  await page.getByRole('button', { name: 'Filters & view', exact: true }).click();
}
async function create(page: Page, name: string, ids: number[]) {
  await select(page, ids); await createBoardStash(page);
  const input = page.getByRole('textbox', { name: 'Folder name', exact: true }); await input.fill(name); await input.press('Enter'); await idle(page);
}
async function enter(page: Page, name: string) { await page.getByRole('button', { name: `Open folder ${name}`, exact: true }).click(); await idle(page); }
async function suggestions(page: Page, id: number) {
  await board(page).getByRole('group', { name: `Card: ${file(id)}`, exact: true }).click();
  await page.getByRole('button', { name: 'Show related image suggestions', exact: true }).click();
  return page.getByRole('region', { name: 'Similar image suggestions', exact: true });
}
async function camera(page: Page) {
  return page.getByTestId('board-root').evaluate(element => {
    const root = element.getBoundingClientRect(), canvas = element.querySelector('[data-testid="board-canvas"]')!.getBoundingClientRect();
    const scale = canvas.width / (element.querySelector('[data-testid="board-canvas"]') as HTMLElement).offsetWidth;
    return { x: (root.left + root.width / 2 - canvas.left) / scale, y: (root.top + root.height / 2 - canvas.top) / scale, scale };
  });
}

test('compact folder suggestions use unsorted images and never take images from another folder', async ({ page }) => {
  await seed(page, 8); await create(page, 'Plants', [0]); await create(page, 'Travel', [1]); await enter(page, 'Plants');
  const before = await records(page), travel = before[1].categoryId;
  let preview = await suggestions(page, 0);
  await acceptSuggestionPreview(page, 'color'); await idle(page);
  expect((await records(page))[1].categoryId).toBe(travel);
  await expect(browser(page).getByRole('button', { name: 'Sorted 5', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Undo image move', exact: true }).click(); await idle(page); expect(await records(page)).toEqual(before);
  await browser(page).getByRole('button', { name: 'Unsorted 6', exact: true }).click(); await browserSelectAll(page);
  await page.getByRole('button', { name: 'Move to folder…', exact: true }).click();
  await page.getByRole('dialog', { name: 'Move to folder', exact: true }).getByRole('button', { name: 'Move 6 images to Travel', exact: true }).click(); await idle(page);
  const sorted = await records(page); preview = await suggestions(page, 0);
  await expect(preview.getByRole('checkbox', { name: 'Include other folders' })).toHaveCount(0);
  await preview.getByRole('combobox', { name: 'Suggestion method' }).selectOption('color');
  await expect(preview).toHaveAttribute('aria-busy', 'false');
  await expect(board(page).locator('.board-suggestion')).toHaveCount(0);
  await expect(preview.getByRole('button', { name: 'No suggestions', exact: true })).toBeDisabled();
  expect(await records(page)).toEqual(sorted);
});

test('Locate on board reveals existing members without edits and browser-created stashes keep the camera steady', async ({ page }) => {
  await seed(page, 30);
  const original = await records(page);
  // Intake uses a shuffled browser. Locate a distant card and group the two closest to the origin.
  const ordered = original.map((image, index) => ({ ...image, index }))
    .sort((a, b) => a.boardY - b.boardY || a.boardX - b.boardX);
  const target = ordered.at(-1)!;
  await select(page, [target.index]);
  await browser(page).getByRole('button', { name: 'Locate on board', exact: true }).click();
  await expect(board(page).getByRole('group', { name: `Card: ${file(target.index)}`, exact: true })).toBeInViewport({ ratio: 1 });
  expect(await records(page)).toEqual(original);
  await expect(page.getByRole('button', { name: 'Undo add images', exact: true })).toBeEnabled();
  const grouped = ordered.slice(0, 2).map(item => item.index);
  await select(page, grouped);
  const before = await camera(page);
  await page.getByRole('button', { name: 'Create folder with 2 images', exact: true }).click();
  // Check placement before clicking the folder, since Playwright scrolls click targets into view.
  await expect(board(page).locator('.stash-tile')).toBeInViewport({ ratio: 1 });
  const after = await camera(page);
  expect(Math.abs(before.x - after.x)).toBeLessThan(2);
  expect(Math.abs(before.y - after.y)).toBeLessThan(2);
  await renameUntitledFolder(page);
  const input = page.getByRole('textbox', { name: 'Folder name', exact: true });
  await input.fill('Nearby'); await input.press('Enter'); await idle(page);
  await expect(page.getByRole('region', { name: 'Folder Nearby', exact: true })).toBeInViewport({ ratio: 1 });
  const renamed = await camera(page);
  expect(Math.abs(before.x - renamed.x)).toBeLessThan(2);
  expect(Math.abs(before.y - renamed.y)).toBeLessThan(2);
  const untouched = (_image: unknown, index: number) => !grouped.includes(index);
  expect((await records(page)).filter(untouched)).toEqual(original.filter(untouched));
});

test('Fit and folder cameras remain visually stable across navigation and reopening a tall desktop workspace', async ({ page }) => {
  await page.setViewportSize({ width: 989, height: 1459 }); await seed(page); await create(page, 'Plants', [0, 1]); await create(page, 'Travel', [16, 17]); await fitBoard(page);
  await expect(page.getByRole('region', { name: 'Folder Plants', exact: true })).toBeInViewport({ ratio: .99 });
  await expect(page.getByRole('region', { name: 'Folder Travel', exact: true })).toBeInViewport({ ratio: .99 });
  const before = await camera(page); await enter(page, 'Plants');
  const navigation = page.getByRole('navigation', { name: 'Folder navigation', exact: true });
  await navigation.getByRole('button', { name: 'Choose folder', exact: true }).click();
  await navigation.getByRole('button', { name: 'Staging', exact: true }).click(); await idle(page);
  let after = await camera(page); expect(Math.abs(before.x - after.x)).toBeLessThan(2); expect(Math.abs(before.y - after.y)).toBeLessThan(2);
  await backToProject(page); await page.getByRole('button', { name: 'Open sorting workspace', exact: true }).click(); await idle(page);
  after = await camera(page); expect(Math.abs(before.x - after.x)).toBeLessThan(2); expect(Math.abs(before.y - after.y)).toBeLessThan(2);
});

test('export names the entire project and current board explicitly and preserves all originals and nested folders', async ({ page }) => {
  await seed(page); await create(page, 'Plants', [0, 1]); await enter(page, 'Plants'); await create(page, 'Details', [2]);
  await openWorkspaceExport(page);
  await expect(page.getByRole('heading', { name: 'Entire project · images + CSV', exact: true })).toBeVisible();
  await expect(page.locator('.workspace-export')).toContainText('18 images · 15 unsorted');
  await expect(page.getByRole('heading', { name: 'Current board · Plants', exact: true })).toBeVisible();
  const downloading = page.waitForEvent('download'); await page.getByRole('button', { name: 'Export images (ZIP)', exact: true }).click();
  const zip = await JSZip.loadAsync(await fs.readFile((await (await downloading).path())!));
  expect(Object.keys(zip.files).filter(path => path.endsWith('.svg'))).toHaveLength(18);
  expect(await zip.file(`Plants/${file(0)}`)!.async('string')).toBe(svg(0));
  expect(await zip.file(`Plants/Details/${file(2)}`)!.async('string')).toBe(svg(2));
  expect(await zip.file('assignments.csv')!.async('string')).toContain(`"${file(3)}","","_Staging/${file(3)}"`);
});
