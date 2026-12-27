/** Rehearse a Pages update on one isolated origin. See RELEASING.md. */
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { chromium, firefox, webkit, expect } from '@playwright/test';
import JSZip from 'jszip';
import pkg from '../package.json' with { type: 'json' };

const [revision, candidate = 'dist', mirror] = process.argv.slice(2);
assert.match(revision || '', /^[0-9a-f]{40}$/, 'Pass the published 40-character commit SHA');
const base = 'https://folder-sort.test/FolderSort/';
const published = 'https://dpfu.github.io/FolderSort/';

async function readPublished(path) {
  if (mirror) return readFile(join(mirror, path));
  const response = await fetch(published + path, { redirect: 'error', signal: AbortSignal.timeout(60000) });
  assert.equal(response.status, 200, path);
  return Buffer.from(await response.arrayBuffer());
}

const manifest = JSON.parse(await readPublished('site-manifest.json'));
assert.equal(manifest.schema, 'cora.pages-manifest/1');
assert.equal(manifest.repository, 'dpfu/FolderSort');
assert.equal(manifest.revision, revision);
const baseline = new Map();
for (const { path, sha256, size } of manifest.files) {
  assert.match(path, /^[\w./-]+$/);
  assert(!path.startsWith('/') && !path.split('/').includes('..'));
  assert(!baseline.has(path), path);
  const bytes = await readPublished(path);
  assert.equal(bytes.length, size, path);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, path);
  baseline.set(path, bytes);
}
assert(baseline.has('index.html'));
console.log('Verified', baseline.size, 'published files at', revision);

async function fixture(name) {
  const zip = new JSZip();
  const categories = [
    { id: 'a', name: 'Observations', createdAt: 1, layoutInitialized: true },
    { id: 'b', name: 'Observations/Detail', createdAt: 2, layoutInitialized: true },
  ];
  const images = ['a', 'b', null, null].map((categoryId, i) => {
    const id = 'sample-' + i, path = id + '.svg', file = 'images/' + id + '/' + path;
    const source = '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="90"><text y="50">' + name + i + '</text></svg>';
    zip.file(file, source);
    return { id, path, file, size: Buffer.byteLength(source), mime: 'image/svg+xml', addedAt: i,
      categoryId, boardScope: categoryId, placement: 'board', rootOnBoard: i === 2,
      ...(i < 3 ? { boardX: 120 + 80 * i, boardY: 210 + 40 * i } : {}) };
  });
  zip.file('project.json', JSON.stringify({
    format: 'folder-sort-project', version: 2, name, categories, images, settings: { clipEnabled: false },
  }));
  return { name: name + '.zip', mimeType: 'application/zip', buffer: await zip.generateAsync({ type: 'nodebuffer' }) };
}

// Compare durable project data. Thumbnails and preview checks are derived caches.
async function snapshot(page) {
  return page.evaluate(async () => {
    const read = request => new Promise((resolve, reject) => {
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    const db = await read(indexedDB.open('sortboard-image-library-minimal'));
    try {
      const tx = db.transaction(['projects', 'categories', 'images', 'assets', 'meta']);
      const [projects, folders, images, active] = await Promise.all([
        ...['projects', 'categories', 'images'].map(name => read(tx.objectStore(name).getAll())),
        read(tx.objectStore('meta').get('activeProjectId')),
      ]);
      const originals = await Promise.all(images.map(async image => {
        const blob = await read(db.transaction('assets').objectStore('assets').get(image.id));
        return [image.id, blob.type, Array.from(new Uint8Array(await blob.arrayBuffer()))];
      }));
      const anchors = JSON.parse(localStorage.getItem('folder-sort-board:' + active) || '{}').anchors;
      return { dbVersion: db.version, projects, folders, active, originals, anchors,
        images: images.map(({ previewChecked, ...image }) => image) };
    } finally { db.close(); }
  });
}

for (const engine of [chromium, firefox, webkit]) {
  const profile = await mkdtemp(join(tmpdir(), 'folder-sort-upgrade-'));
  let context;
  try {
    context = await engine.launchPersistentContext(profile, { headless: true, serviceWorkers: 'block' });
    let updated = false;
    await context.route(/^https?:/, async route => {
      const url = route.request().url();
      if (!url.startsWith(base)) return route.abort();
      const path = new URL(url).pathname.slice('/FolderSort/'.length) || 'index.html';
      if (!/^(index\.html|assets\/[\w.-]+)$/.test(path)) return route.abort();
      if (updated) return route.fulfill({ path: join(candidate, path) });
      const body = baseline.get(path);
      if (!body) return route.abort();
      const types = { js: 'text/javascript', css: 'text/css', html: 'text/html', wasm: 'application/wasm' };
      return route.fulfill({ body, contentType: types[path.split('.').at(-1)] });
    });
    const page = await context.newPage();
    page.setDefaultTimeout(12000);
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const button = name => page.getByRole('button', { name, exact: true }).first();
    const heading = name => page.getByRole('heading', { name, exact: true }).waitFor();
    await page.goto(base);
    for (const name of ['First study', 'Active study']) {
      await page.locator('input[accept*=".zip"]').setInputFiles(await fixture(name));
      await heading(name);
    }
    await button('Open sorting workspace').click();
    const handle = button('Move folder Observations');
    const tile = page.locator('[data-board-group-id]').first();
    const position = () => tile.evaluate(node => ({ x: node.offsetLeft, y: node.offsetTop }));
    const first = await position();
    await handle.press('ArrowRight');
    const moved = { ...first, x: first.x + 16 };
    await expect.poll(position).toEqual(moved);
    await button('Show image browser').click();
    const slider = page.getByRole('slider', { name: 'Browser thumbnail size' });
    await slider.fill('144');
    await button('Back to project').click();
    await heading('Active study');
    const before = await snapshot(page);
    const root = before.folders.find(folder => folder.projectId === before.active && folder.name === 'Observations');
    assert.deepEqual(before.anchors[root.id], moved);
    assert.equal(before.projects.length, 2);
    assert.equal(before.folders.length, 4);
    assert.equal(before.images.length, 8);
    assert.equal(before.projects.find(project => project.id === before.active)?.name, 'Active study');

    for (const project of before.projects) {
      const folders = before.folders.filter(folder => folder.projectId === project.id);
      const images = before.images.filter(image => image.projectId === project.id);
      assert.deepEqual(folders.map(folder => folder.name).sort(), ['Observations', 'Observations/Detail']);
      assert.equal(images.length, 4);
      for (const folder of folders) assert.equal(images.filter(image => image.categoryId === folder.id).length, 1);
      assert.equal(images.filter(image => !image.categoryId && image.rootOnBoard).length, 1);
      assert.equal(images.filter(image => !image.categoryId && !image.rootOnBoard).length, 1);
      for (let i = 0; i < 3; i++) {
        const image = images.find(item => item.path === 'sample-' + i + '.svg');
        assert.deepEqual([image.boardX, image.boardY], [120 + 80 * i, 210 + 40 * i]);
      }
    }

    updated = true;
    await page.reload();
    await heading('Active study');
    await page.locator('.project-help summary').click();
    await expect(page.locator('.project-help')).toContainText('Folder Sort ' + pkg.version);
    assert.deepEqual(await snapshot(page), before);
    await button('Open sorting workspace').click();
    await expect.poll(position).toEqual(moved);
    await expect(slider).toHaveValue('144');
    await expect(page.getByTestId('board-root').locator('.card--sort')).toHaveCount(1);
    await button('Back to project').click();
    const pending = page.waitForEvent('download');
    await button('Download project copy').click();
    const saved = await JSZip.loadAsync(await readFile(await (await pending).path()), { checkCRC32: true });
    const backup = JSON.parse(await saved.file('project.json').async('string'));
    const activeImages = before.images.filter(image => image.projectId === before.active);
    assert.deepEqual(backup.workspace.board.anchors[root.id], moved);
    assert.equal(backup.images.length, activeImages.length);
    for (const image of activeImages) {
      const entry = backup.images.find(item => item.id === image.id);
      const bytes = await saved.file(entry.file).async('uint8array');
      assert.deepEqual([...bytes], before.originals.find(([id]) => id === image.id)[2]);
    }
    await page.reload();
    await heading('Active study');
    assert.deepEqual(await snapshot(page), before);
    await page.getByRole('combobox', { name: 'Project', exact: true }).selectOption({ label: 'First study' });
    await heading('First study');
    await expect(page.getByLabel('Project contents')).toContainText('4 images');
    assert.deepEqual(errors, []);
    console.log(engine.name(), 'passed. Two projects, four folders, eight originals, assignments, image and folder positions, panel preference and save verified.');
  } finally {
    await context?.close();
    await rm(profile, { recursive: true, force: true });
  }
}
