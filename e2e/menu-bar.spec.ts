import type { Page } from '@playwright/test';
import fs from 'node:fs/promises';
import JSZip from 'jszip';
import { test, expect } from './fixtures';
import { openBoardActions, openWorkspaceExport, createBoardStash, backToProject, openBrowserFilters, navigateOverview } from './menuBar';
import { addBrowserImages, choosePileOrder } from './pileDock';

async function fixture(page: Page) {
  await page.goto('/');
  await page.locator('input[accept="image/*"]').evaluate((input: HTMLInputElement) => {
    const transfer = new DataTransfer();
    for (let i = 0; i < 9; i++) {
      const canvas = document.createElement('canvas'); canvas.width = i % 2 ? 240 : 320; canvas.height = i % 2 ? 320 : 200;
      const context = canvas.getContext('2d')!; context.fillStyle = ['#c18a71', '#759dbc', '#c2c876'][i % 3]; context.fillRect(0, 0, canvas.width, canvas.height);
      const bytes = Uint8Array.from(atob(canvas.toDataURL().split(',')[1]), c => c.charCodeAt(0));
      transfer.items.add(new File([bytes], `photo-${i}.png`, { type: 'image/png' }));
    }
    input.files = transfer.files; input.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await choosePileOrder(page, 'name'); await addBrowserImages(page, 3);
  await expect(page.locator('.sorting-workspace__board .card[data-arriving]')).toHaveCount(0);
  await expect(page.locator('.sorting-workspace__save-state')).toHaveText('Saved');
}
async function records(page: Page) {
  return page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('sortboard-image-library-minimal', 2); request.onsuccess = () => resolve(request.result); });
    const read = (name: string) => new Promise<any[]>(resolve => { const r = db.transaction(name).objectStore(name).getAll(); r.onsuccess = () => resolve(r.result); });
    const [images, stashes] = await Promise.all([read('images'), read('categories')]); db.close(); return { images, stashes };
  });
}
const card = (page: Page, index: number) => page.locator('.sorting-workspace__board').getByRole('group', { name: `Card: photo-${index}.png`, exact: true });

for (const width of [1440, 1024]) {
  test(`one workspace bar keeps utilities stable through selection, folder assignment and export at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 1000 }); await fixture(page);
    const bar = page.getByRole('toolbar', { name: 'Board menu bar', exact: true });
    const actions = bar.getByRole('group', { name: 'Image actions', exact: true });
    const browser = page.getByRole('region', { name: 'Image browser', exact: true });
    await expect(page.getByRole('toolbar', { name: 'Board controls' })).toHaveCount(0);
    const bounds = await bar.boundingBox(), utilityBounds = await bar.locator('.app-bar__actions').boundingBox();
    const browserCard = (index: number) => browser.getByRole('group', { name: new RegExp(`^Card: photo-${index}\\.png\\.`) });
    await browserCard(3).click(); await browserCard(4).click({ modifiers: ['Shift'] });
    await expect(browser.getByRole('button', { name: 'Add to staging', exact: true })).toBeEnabled();
    await expect(actions).toContainText('2 selected');
    await expect(actions.getByRole('button', { name: 'Create folder with 2 images', exact: true })).toBeVisible();
    expect(await bar.boundingBox()).toEqual(bounds); expect(await bar.locator('.app-bar__actions').boundingBox()).toEqual(utilityBounds);
    const slots = await bar.locator(':scope > div').evaluateAll(nodes => nodes.map(node => { const r = node.getBoundingClientRect(); return { left: r.left, right: r.right }; }));
    slots.slice(1).forEach((slot, index) => expect(slot.left).toBeGreaterThanOrEqual(slots[index].right));
    await createBoardStash(page);
    const name = page.getByRole('textbox', { name: 'Folder name', exact: true }); await name.fill('First'); await name.press('Enter');
    await expect(page.getByRole('region', { name: 'Folder First', exact: true })).toContainText('2 images');
    await createBoardStash(page); await name.fill('Second'); await name.press('Enter');
    await browserCard(3).click(); await actions.getByRole('button', { name: 'Move to folder…', exact: true }).click();
    await page.getByRole('dialog', { name: 'Move to folder', exact: true }).getByRole('button', { name: 'Move photo-3.png to Second', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Folder Second', exact: true })).toContainText('1 image');
    await expect(actions.getByRole('button', { name: 'Select multiple images and folders', exact: true })).toBeFocused();
    await page.getByRole('button', { name: 'Undo image move', exact: true }).click();
    await expect(page.getByRole('region', { name: 'Folder First', exact: true })).toContainText('2 images');
    await page.getByRole('button', { name: 'Open folder First', exact: true }).click();
    await expect(page.locator('[data-current-location]')).toHaveText('First');
    await navigateOverview(page);
    await browserCard(4).click(); await actions.getByRole('button', { name: 'Deselect images', exact: true }).click();
    await expect(actions.getByRole('button', { name: 'Select multiple images and folders', exact: true })).toBeFocused();
    await bar.getByRole('button', { name: 'Board zoom', exact: true }).click();
    await page.getByRole('button', { name: 'Zoom in', exact: true }).click();
    await expect(bar.getByRole('button', { name: 'Board zoom', exact: true })).toContainText('115%');
    await page.getByRole('button', { name: 'Fit board', exact: true }).click();
    await expect(page.locator('.workspace-zoom-menu')).not.toHaveAttribute('open', '');
    await openWorkspaceExport(page); const downloading = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Export images (ZIP)', exact: true }).click();
    const archive = await JSZip.loadAsync(await fs.readFile((await (await downloading).path())!));
    expect(archive.file('First/photo-3.png')).toBeTruthy(); expect(archive.file('First/photo-4.png')).toBeTruthy();
    expect(Object.keys(archive.files).some(path => path.endsWith('.csv'))).toBe(true);
    const beforeReload = (await records(page)).images.map(image => ({ path: image.path, stash: image.categoryId }));
    await page.screenshot({ path: test.info().outputPath(`foldersort-single-bar-${width}.png`) });
    await page.reload();
    expect((await records(page)).images.map(image => ({ path: image.path, stash: image.categoryId }))).toEqual(beforeReload);
  });
}

test('creating a stash from the expanded browser returns to the board for naming', async ({ page }) => {
  await fixture(page);
  await page.getByRole('button', { name: 'Expand image browser', exact: true }).click();
  const browser = page.getByRole('region', { name: 'Image browser', exact: true });
  await browser.getByRole('group', { name: /^Card: photo-6\.png\./ }).click();
  await createBoardStash(page);
  await expect(browser).not.toHaveClass(/is-expanded/);
  const name = page.getByRole('textbox', { name: 'Folder name', exact: true }); await expect(name).toBeFocused();
  await name.fill('From browser'); await name.press('Enter');
  await expect(page.getByRole('region', { name: 'Folder From browser', exact: true })).toContainText('1 image');
});

for (const viewport of [{ width: 320, height: 740 }, { width: 390, height: 844 }, { width: 844, height: 390 }]) {
  test(`fixed actions leave images clear at ${viewport.width}×${viewport.height}; compact Undo remains available`, async ({ page }) => {
    await page.setViewportSize(viewport); await fixture(page);
    const header = page.getByRole('toolbar', { name: 'Board menu bar' });
    const originalBounds = await header.boundingBox();
    // Overlaps are allowed at these compact sizes; select the intended cards by keyboard.
    await card(page, 0).press('s'); await card(page, 1).press('Shift+s');
    expect(await header.boundingBox()).toEqual(originalBounds);
    await expect(header.getByRole('button', { name: 'Move to folder…', exact: true })).toBeInViewport({ ratio: 1 });
    await expect(header.getByRole('button', { name: 'Create folder with 2 images', exact: true })).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(viewport.width);
    expect(await page.locator('.stash-selection, .undo-notice, .sorting-workspace__utilities, .stash-board-hint').count()).toBe(0);
    const boardBounds = (await page.locator('.sorting-workspace__board').boundingBox())!;
    await expect(page.getByRole('toolbar', { name: 'Board controls' })).toHaveCount(0);
    expect(boardBounds.y).toBe(originalBounds!.y + originalBounds!.height);
    await openBoardActions(page);
    await expect(page.getByRole('button', { name: 'Remove selected images from board' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Clear board', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Activity', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Project settings', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    const before = (await records(page)).images;
    await createBoardStash(page); const input = page.getByRole('textbox', { name: 'Folder name', exact: true }); await input.fill('Undo check'); await input.press('Enter');
    const undo = page.getByRole('button', { name: 'Undo create folder', exact: true });
    await expect(undo).toBeInViewport({ ratio: 1 }); await expect(page.locator('.undo-control').filter({ has: undo })).toHaveClass(/is-fresh/);
    await page.clock.install(); await page.clock.fastForward(6_000); await expect(undo).toBeEnabled(); await expect(page.locator('.undo-control').filter({ has: undo })).not.toHaveClass(/is-fresh/);
    await undo.click(); expect((await records(page)).images).toEqual(before);
    await page.getByRole('button', { name: 'Collapse image browser' }).click();
    await expect(page.getByRole('button', { name: 'Show image browser' }).first()).toBeInViewport({ ratio: 1 });
    await page.screenshot({ path: test.info().outputPath(`foldersort-menu-bar-${viewport.width}.png`) });
  });
}

test('review stays within the opened board and creates undoable sub-stashes; project Explore uses the same collection browser', async ({ page }) => {
  await fixture(page); await card(page, 0).click(); await card(page, 1).click({ modifiers: ['Shift'] }); await createBoardStash(page);
  const name = page.getByRole('textbox', { name: 'Folder name', exact: true }); await name.fill('Parent'); await name.press('Enter');
  await page.getByRole('button', { name: 'Open folder Parent', exact: true }).click();
  await expect(page.locator('.sorting-workspace__board .card__categoryLabel')).toHaveCount(0);
  await card(page, 0).dblclick(); const review = page.getByRole('dialog', { name: 'photo-0.png', exact: true });
  await expect(review.locator('.image-preview__nav')).toContainText('1 / 2');
  await page.getByRole('button', { name: 'Next image' }).click(); await expect(page.getByRole('dialog', { name: 'photo-1.png', exact: true })).toBeVisible();
  await page.locator('.image-review').getByRole('button', { name: 'New folder', exact: true }).click();
  await page.locator('.image-review').getByRole('textbox', { name: 'New folder name' }).fill('Child'); await page.locator('.image-review').getByRole('textbox', { name: 'New folder name' }).press('Enter');
  await expect(page.locator('.image-review').getByRole('textbox', { name: 'New folder name' })).toHaveCount(0); expect((await records(page)).stashes.map(stash => stash.name)).toContain('Parent/Child');
  await expect(page.locator('.image-review__title small')).toHaveText('Parent/Child');
  await page.getByRole('button', { name: 'Undo create folder' }).click(); await expect(page.locator('.image-review__title small')).toHaveText('Parent');
  expect((await records(page)).stashes.map(stash => stash.name)).toEqual(['Parent']);
  await page.getByRole('button', { name: 'Close image' }).click(); await backToProject(page);
  await page.getByRole('button', { name: 'Explore project images' }).click();
  const browser = page.getByRole('region', { name: 'Image browser', exact: true }); await expect(browser.locator('.card')).toHaveCount(9);
  const expanded = await browser.boundingBox(), bar = await page.getByRole('toolbar', { name: 'Board menu bar' }).boundingBox();
  expect(expanded!.y).toBeCloseTo(bar!.y + bar!.height, 0);
  await openBrowserFilters(page); await browser.getByRole('searchbox', { name: 'Find images' }).fill('photo-0');
  await browser.locator('.card').first().dblclick();
  await expect(page.locator('.image-preview__nav')).toContainText('1 / 1');
  await page.locator('.image-review').getByRole('button', { name: 'Move image to Staging', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'photo-0.png', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Close image' }).click(); await page.reload();
  expect((await records(page)).images.find(image => image.path === 'photo-0.png').categoryId).toBeNull();
});

test('renaming from the current stash menu keeps its parent and descendants', async ({ page }) => {
  await fixture(page); await card(page, 0).click(); await card(page, 1).click({ modifiers: ['Shift'] }); await createBoardStash(page);
  let name = page.getByRole('textbox', { name: 'Folder name', exact: true }); await name.fill('Parent'); await name.press('Enter');
  await page.getByRole('button', { name: 'Open folder Parent', exact: true }).click(); await card(page, 0).click(); await createBoardStash(page);
  name = page.getByRole('textbox', { name: 'Folder name', exact: true }); await name.fill('Child'); await name.press('Enter');
  await page.getByRole('button', { name: 'Open folder Parent/Child', exact: true }).click();
  await openBoardActions(page); await page.getByRole('button', { name: 'Rename folder', exact: true }).click();
  const rename = page.getByRole('dialog', { name: 'Rename folder', exact: true }); await rename.getByRole('textbox', { name: 'Folder name' }).fill('Renamed'); await rename.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(rename).toHaveCount(0); expect((await records(page)).stashes.map(stash => stash.name).sort()).toEqual(['Parent', 'Parent/Renamed']);
  await page.getByRole('button', { name: 'Back to Parent', exact: true }).click(); await expect(page.getByRole('button', { name: 'Open folder Parent/Renamed', exact: true })).toBeVisible();
});
