import { test, expect } from './persistentFixtures';
import { showImageBrowser } from './menuBar';
import JSZip from 'jszip';

const original = '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="160"><rect width="240" height="160" fill="#a3bda5"/></svg>';
async function projectFile(staleShortcut = false, folderId = 'kept') {
  const zip = new JSZip();
  zip.file('project.json', JSON.stringify({ format: 'folder-sort-project', version: 2, name: 'Restored study', settings: { clipEnabled: false },
    categories: [{ id: folderId, name: 'Kept', createdAt: 1, layoutInitialized: true }],
    images: [{ id: 'one', path: 'one.svg', file: 'images/one/one.svg', mime: 'image/svg+xml', size: Buffer.byteLength(original), addedAt: 1, categoryId: null, rootOnBoard: false }],
    ...(staleShortcut ? { workspace: { version: 1, board: {}, view: {}, browser: { collapsed: false }, order: {}, sidebar: {},
      review: { shortcuts: { 'folder:deleted': 'h', [`folder:${folderId}`]: 'h' } }, intake: { seen: true } } } : {}),
  }));
  zip.file('images/one/one.svg', original);
  return { name: 'Waiting.sortboard', mimeType: 'application/x-sortboard', buffer: await zip.generateAsync({ type: 'nodebuffer' }) };
}

for (const extension of ['zip', 'sortboard']) test(`an image directory named Research.${extension} is imported as images`, async ({ page }) => {
  await page.goto('/');
  await page.locator('.project-intake').evaluate((element, { original, extension }) => {
    const file = new File([original], 'one.svg', { type: 'image/svg+xml' });
    let read = false;
    const entry = { isDirectory: true, name: `Research.${extension}`, createReader: () => ({
      readEntries: (success: (entries: unknown[]) => void) => {
        success(read ? [] : [{ isFile: true, name: file.name, file: (success: (file: File) => void) => success(file) }]); read = true;
      },
    }) };
    const event = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { files: [new File([], entry.name)], items: [{ kind: 'file', webkitGetAsEntry: () => entry }] } });
    element.dispatchEvent(event);
  }, { original, extension });
  await expect(page.getByRole('main', { name: 'Sorting workspace', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Start with random images', exact: true })).toBeVisible();
  const paths = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('sortboard-image-library-minimal', 2); request.onsuccess = () => resolve(request.result); });
    const images = await new Promise<any[]>(resolve => { const request = db.transaction('images').objectStore('images').getAll(); request.onsuccess = () => resolve(request.result); });
    db.close(); return images.map(image => image.path);
  });
  expect(paths).toEqual([`Research.${extension}/one.svg`]);
});

test('opening a project file cancels an earlier folder scan before the project has finished reading', async ({ page }) => {
  await page.goto('/'); await page.getByRole('textbox', { name: 'New project name', exact: true }).fill('Current study');
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Current study', exact: true })).toBeVisible();
  await page.locator('.project-intake').evaluate((element, original) => {
    const controls = window as unknown as { releaseDiscovery: () => void; releaseProjectRead: () => void };
    const read = FileReader.prototype.readAsArrayBuffer;
    FileReader.prototype.readAsArrayBuffer = function (blob) {
      if ((blob as File).name === 'Waiting.sortboard') controls.releaseProjectRead = () => { FileReader.prototype.readAsArrayBuffer = read; read.call(this, blob); };
      else read.call(this, blob);
    };
    const leaf = { isFile: true, name: 'late.svg', file: (success: (file: File) => void) => success(new File([original], 'late.svg', { type: 'image/svg+xml' })) };
    let rootRead = false, nestedRead = false;
    const nested = { isDirectory: true, name: 'Nested', createReader: () => ({ readEntries: (success: (entries: unknown[]) => void) => { success(nestedRead ? [] : [leaf]); nestedRead = true; } }) };
    const root = { isDirectory: true, name: 'Pending', createReader: () => ({ readEntries: (success: (entries: unknown[]) => void) => {
      if (rootRead) success([]); else { rootRead = true; controls.releaseDiscovery = () => success([nested]); }
    } }) };
    const event = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { files: [new File([], 'Pending')], items: [{ kind: 'file', webkitGetAsEntry: () => root }] } });
    element.dispatchEvent(event);
  }, original);
  await page.getByTestId('project-file-input').setInputFiles(await projectFile());
  await page.waitForFunction(() => typeof (window as any).releaseProjectRead === 'function');
  await page.evaluate(async () => {
    (window as any).releaseDiscovery();
    await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
  });
  await expect(page.getByRole('dialog', { name: 'Choose starting folders', exact: true })).toHaveCount(0);
  await page.evaluate(() => (window as any).releaseProjectRead());
  await expect(page.getByRole('status').filter({ hasText: 'Project imported and saved locally.' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Restored study', exact: true })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Project', exact: true }).locator('option')).toHaveCount(2);
  await expect(page.getByRole('dialog', { name: 'Choose starting folders', exact: true })).toHaveCount(0);
});

for (const folderId of ['kept', 'all']) test(`restoring legacy folder ID ${folderId} preserves All images and its valid shortcut`, async ({ page }) => {
  await page.goto('/'); await page.getByTestId('project-file-input').setInputFiles(await projectFile(true, folderId));
  await expect(page.getByRole('status').filter({ hasText: 'Project imported and saved locally.' })).toBeVisible();
  await page.getByRole('button', { name: 'Open sorting workspace', exact: true }).click(); await showImageBrowser(page);
  const card = page.getByRole('region', { name: 'Image browser', exact: true }).locator('.card');
  await expect(card).toHaveCount(1); await card.dblclick();
  const review = page.locator('.image-review'), key = review.getByRole('button', { name: 'Change shortcut for Kept, currently H', exact: true });
  await expect(key.locator('kbd')).toHaveText('H'); await key.focus(); await page.keyboard.press('h');
  await expect(review.locator('.image-review__title small')).toHaveText('Kept');
});

test('creating a new project stops an earlier directory scan before committing its images', async ({ page }) => {
  await page.goto('/'); await page.getByRole('textbox', { name: 'New project name', exact: true }).fill('Current study');
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Current study', exact: true })).toBeVisible();
  await page.locator('.project-intake').evaluate((element, original) => {
    let read = false, release: () => void;
    const leaf = { isFile: true, name: 'late.svg', file: (success: (file: File) => void) => success(new File([original], 'late.svg', { type: 'image/svg+xml' })) };
    const root = { isDirectory: true, name: 'Pending', createReader: () => ({ readEntries: (success: (entries: unknown[]) => void) => {
      if (read) success([]); else { read = true; release = () => success([leaf]); }
    } }) };
    const event = new Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { files: [new File([], 'Pending')], items: [{ kind: 'file', webkitGetAsEntry: () => root }] } });
    element.dispatchEvent(event);
    // Resolve traversal after React starts creation but before its IDB commit.
    document.addEventListener('submit', () => release(), { once: true });
  }, original);
  await page.getByRole('textbox', { name: 'New project name', exact: true }).fill('Next study');
  await page.getByRole('button', { name: 'New project', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Next study', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Save project', exact: true })).toBeEnabled();
  const count = await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>(resolve => { const request = indexedDB.open('sortboard-image-library-minimal', 2); request.onsuccess = () => resolve(request.result); });
    const count = await new Promise<number>(resolve => { const request = db.transaction('images').objectStore('images').count(); request.onsuccess = () => resolve(request.result); }); db.close(); return count;
  });
  expect(count).toBe(0);
});
