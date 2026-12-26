import 'fake-indexeddb/auto';
import { expect, it, vi } from 'vitest';
import { renameCategory, getImageBlob, addImages, assignImageCategories, createCategory, createProject, exportSortedDirectory, importProjectDirectory, importProjectFiles, prepareStashBoard, listCategories, listImages, listProjects, placeImagesOnBoard } from './libraryStore';
import { parseBackup } from './projectManifest';

const image = { id: 'one', path: 'one.png', file: 'images/one/one.png', mime: 'image/png', size: 1, addedAt: 1, categoryId: null };
const manifest = { format: 'folder-sort-project', version: 2, name: 'Backup', categories: [], images: [image] };
it('rejects non-finite values, fractional sizes, duplicate IDs and invalid asset references before reading assets or writing a project', async () => {
  const before = await listProjects(), read = vi.fn(async () => new Blob(['a']));
  const invalid = [
    JSON.stringify(manifest).replace('"size":1', '"size":1e400'),
    JSON.stringify({ ...manifest, images: [{ ...image, size: 1.5 }] }),
    JSON.stringify(manifest).replace('"addedAt":1', '"addedAt":1e400'),
    JSON.stringify({ ...manifest, images: [image, image] }),
    JSON.stringify({ ...manifest, images: [image, { ...image, id: 'two' }] }),
    JSON.stringify({ ...manifest, images: [{ ...image, originalPath: '../one.png' }] }),
    JSON.stringify({ ...manifest, images: [{ ...image, path: '../one.png' }] }),
    JSON.stringify({ ...manifest, categories: [{ id: 'stash', name: 'Stash', createdAt: -1 }] }),
  ];
  for (const raw of invalid) await expect(importProjectFiles(async () => raw, read)).rejects.toThrow();
  expect(read).not.toHaveBeenCalled(); expect(await listProjects()).toEqual(before);
});
it('whitelists stash fields while keeping old manifests compatible', () => {
  const parsed = parseBackup(JSON.stringify({ ...manifest, categories: [{ id: 's', name: 'Stash', createdAt: 1, unknown: 'discard', layoutInitialized: false }] }));
  expect(parsed.categories).toEqual([{ id: 's', name: 'Stash', createdAt: 1, layoutInitialized: false }]);
  expect(parsed.settings.clipEnabled).toBe(true);
  expect(parseBackup(JSON.stringify({ ...manifest, format: 'sortboard-image-library', version: 1 })).images[0].categoryId).toBeNull();
});
it('round-trips explicit untitled state without interpreting a folder’s literal name', () => {
  const folder = { id: 's', name: 'Untitled folder', createdAt: 1, unnamed: true, namingPrompted: true };
  expect(parseBackup(JSON.stringify({ ...manifest, categories: [folder] })).categories).toEqual([folder]);
  expect(parseBackup(JSON.stringify({ ...manifest, categories: [{ ...folder, unnamed: false }] })).categories[0].unnamed).toBe(false);
  expect(() => parseBackup(JSON.stringify({ ...manifest, categories: [{ ...folder, unnamed: 'true' }] }))).toThrow('naming state');
});
it('restores legacy whitespace in folder names without changing hierarchy, assignments or image positions', async () => {
  const categories = [{ id: 'parent', name: 'Analysis ', createdAt: 1 }, { id: 'child', name: 'Analysis /Detail ', createdAt: 2 }, { id: 'distinct', name: 'Analysis', createdAt: 3 }];
  const backup = { ...manifest, categories, images: [{ ...image, categoryId: 'child', boardScope: 'child', boardX: 320, boardY: 180, placement: 'board' }] };
  const parsed = parseBackup(JSON.stringify(backup));
  expect(parsed.categories).toEqual(categories);
  expect(parseBackup(JSON.stringify({ ...backup, ...parsed })).categories).toEqual(categories);
  const project = await importProjectFiles(async () => JSON.stringify(backup), async () => new Blob(['a']));
  const folders = await listCategories(project.id), [restored] = await listImages(project.id);
  expect(folders.map(folder => folder.name).sort()).toEqual(categories.map(folder => folder.name).sort());
  expect(restored).toMatchObject({ categoryId: folders.find(folder => folder.name === 'Analysis /Detail ')!.id, boardX: 320, boardY: 180 });
  expect(await (await getImageBlob(restored.id))!.text()).toBe('a');
});
it('keeps rejecting unsafe paths and duplicate legacy names', () => {
  for (const name of [' ../Outside ', '/absolute ', 'Parent//Child ', 'Parent\\Child ', 'Parent/./Child ', 'Parent/../Child ', 'Name\0']) {
    expect(() => parseBackup(JSON.stringify({ ...manifest, categories: [{ id: 'f', name, createdAt: 1 }] }))).toThrow();
  }
  expect(() => parseBackup(JSON.stringify({ ...manifest, categories: [{ id: 'one', name: 'Analysis ', createdAt: 1 }, { id: 'two', name: 'analysis ', createdAt: 2 }] }))).toThrow('folder name');
});
it('rolls back imported images and stashes when a later asset is missing', async () => {
  const before = await listProjects();
  const raw = JSON.stringify({ ...manifest, categories: [{ id: 'stash', name: 'Stash', createdAt: 1 }], images: [image, { ...image, id: 'two', path: 'two.png', file: 'images/two/two.png' }] });
  await expect(importProjectFiles(async () => raw, async path => path.includes('/one/') ? new Blob(['a']) : undefined)).rejects.toThrow('Missing or changed original');
  expect(await listProjects()).toEqual(before);
  const db = await (await import('./libraryDatabase')).database;
  const images = await db.getAll('images'), categories = await db.getAll('categories');
  const ids = new Set(before.map(project => project.id));
  expect(images.every(record => ids.has(record.projectId))).toBe(true);
  expect(categories.every(record => ids.has(record.projectId))).toBe(true);
});
it('exports a filename matching a child folder to a distinct path', async () => {
  const project = await createProject('Collision'), parent = await createCategory(project.id, 'Parent');
  await createCategory(project.id, 'Parent/nested.png');
  await addImages(project.id, [{ file: new File(['original'], 'nested.png', { type: 'image/png' }), path: 'nested.png' }]);
  const [record] = await listImages(project.id); await assignImageCategories(project.id, [{ id: record.id, categoryId: parent.id }]);
  const files = new Map<string, Blob>(), folders = new Set<string>();
  const directory = (prefix = ''): FileSystemDirectoryHandle => ({
    getDirectoryHandle: async (name: string) => { const key = prefix + name; if (files.has(key)) throw new Error('File/folder collision'); folders.add(key); return directory(key + '/'); },
    getFileHandle: async (name: string) => { const key = prefix + name; if (folders.has(key)) throw new Error('File/folder collision'); return { createWritable: async () => ({ write: async (blob: Blob) => { files.set(key, blob); }, close: async () => {} }) }; },
  }) as unknown as FileSystemDirectoryHandle;
  await exportSortedDirectory(project.id, directory());
  expect(folders.has('Parent/nested.png')).toBe(true);
  expect(await files.get('Parent/nested (2).png')!.text()).toBe('original');
  expect(await files.get('assignments.csv')!.text()).toContain('Parent/nested (2).png');
});
it('reserves the root CSV filename when naming stash folders', async () => {
  const project = await createProject('CSV collision');
  await createCategory(project.id, 'assignments.csv/Child');
  const files = new Map<string, Blob>(), folders = new Set<string>();
  const directory = (prefix = ''): FileSystemDirectoryHandle => ({
    getDirectoryHandle: async (name: string) => { const key = prefix + name; if (files.has(key)) throw new Error('File/folder collision'); folders.add(key); return directory(key + '/'); },
    getFileHandle: async (name: string) => { const key = prefix + name; if (folders.has(key)) throw new Error('File/folder collision'); return { createWritable: async () => ({ write: async (blob: Blob) => { files.set(key, blob); }, close: async () => {} }) }; },
  }) as unknown as FileSystemDirectoryHandle;
  await exportSortedDirectory(project.id, directory());
  expect(files.has('assignments.csv')).toBe(true);
  expect(folders.has('assignments.csv (2)/Child')).toBe(true);
});

it('exports waiting, staged and assigned originals exactly once, reserving special directory names', async () => {
  const project = await createProject('Staging export');
  const collision = await createCategory(project.id, '_Staging/Child');
  await createCategory(project.id, '_Unsorted');
  await addImages(project.id, ['waiting','staged','assigned'].map(name => ({ path: `${name}.png`, file: new File([name], `${name}.png`, { type: 'image/png' }) })));
  const images = await listImages(project.id);
  await placeImagesOnBoard(project.id, [{ id: images.find(image => image.path === 'staged.png')!.id, x: 10, y: 20 }]);
  await assignImageCategories(project.id, [{ id: images.find(image => image.path === 'assigned.png')!.id, categoryId: collision.id }]);
  const files = new Map<string, Blob>(), folders = new Set<string>();
  const directory = (prefix = ''): FileSystemDirectoryHandle => ({
    getDirectoryHandle: async (name: string) => { folders.add(prefix + name); return directory(prefix + name + '/'); },
    getFileHandle: async (name: string) => ({ createWritable: async () => ({ write: async (blob: Blob) => { files.set(prefix + name, blob); }, close: async () => {} }) }),
  }) as unknown as FileSystemDirectoryHandle;
  await exportSortedDirectory(project.id, directory());
  expect([...files.keys()].sort()).toEqual(['_Staging (2)/Child/assigned.png', '_Staging/staged.png', '_Unsorted/waiting.png', 'assignments.csv']);
  expect(folders.has('_Unsorted (2)')).toBe(true);
  expect(await files.get('_Unsorted/waiting.png')!.text()).toBe('waiting');
  expect(await files.get('_Staging/staged.png')!.text()).toBe('staged');
  const parent = (await listCategories(project.id)).find(folder => folder.name === '_Staging')!;
  const id = (path: string) => images.find(image => image.path === path)!.id;
  const header = 'original_path,category,exported_path,image_id,status,folder_id,parent_folder_id';
  expect(await files.get('assignments.csv')!.text()).toBe([
    header,
    `"assigned.png","_Staging/Child","_Staging (2)/Child/assigned.png","${id('assigned.png')}","assigned","${collision.id}","${parent.id}"`,
    `"staged.png","","_Staging/staged.png","${id('staged.png')}","staged","",""`,
    `"waiting.png","","_Unsorted/waiting.png","${id('waiting.png')}","waiting","",""`,
    '',
  ].join('\r\n'));

  // Rename a parent and move a waiting image into it. Existing IDs stay fixed.
  await renameCategory(parent.id, 'News, "local"');
  await assignImageCategories(project.id, [{ id: id('waiting.png'), categoryId: parent.id }]);
  const before = await listImages(project.id);
  await exportSortedDirectory(project.id, directory());
  const csv = await files.get('assignments.csv')!.text();
  expect(csv).toContain(`"assigned.png","News, ""local""/Child","News, _local_/Child/assigned.png","${id('assigned.png')}","assigned","${collision.id}","${parent.id}"`);
  expect(csv).toContain(`"waiting.png","News, ""local""","News, _local_/waiting.png","${id('waiting.png')}","assigned","${parent.id}",""`);
  expect(await listImages(project.id)).toEqual(before);
});
it.each(['images', 'meta'])('rolls back a synchronous %s write failure during backup restore', async storeName => {
  const before = await listProjects(), db = await (await import('./libraryDatabase')).database;
  const assets = await db.getAllKeys('assets'), images = await db.getAllKeys('images'), categories = await db.getAllKeys('categories');
  const active = await db.get('meta', 'activeProjectId');
  const backup = { ...manifest, categories: [{ id: 'stash', name: 'Restore', createdAt: 1 }], images: [{ ...image, categoryId: 'stash' }] };
  const put = IDBObjectStore.prototype.put;
  let failed = false;
  const spy = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function(this: IDBObjectStore, value, key) {
    if (!failed && this.name === storeName) { failed = true; throw new DOMException('Test write failure', 'QuotaExceededError'); }
    return key === undefined ? put.call(this, value) : put.call(this, value, key);
  });
  try {
    await expect(importProjectFiles(async () => JSON.stringify(backup), async () => new Blob(['a']))).rejects.toThrow('Test write failure');
  } finally { spy.mockRestore(); }
  expect(failed).toBe(true);
  expect(await listProjects()).toEqual(before);
  expect(await db.getAllKeys('assets')).toEqual(assets);
  expect(await db.getAllKeys('images')).toEqual(images);
  expect(await db.getAllKeys('categories')).toEqual(categories);
  expect(await db.get('meta', 'activeProjectId')).toBe(active);
});


it('restores SVG MIME types from the manifest and decodes older untyped restores without changing original bytes', async () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30" fill="green"/></svg>';
  const backup = { ...manifest, images: [{ ...image, path: 'drawing.svg', file: 'images/one/drawing.svg', mime: 'image/svg+xml', size: new Blob([svg]).size }] };
  const project = await importProjectFiles(async () => JSON.stringify(backup), async () => new Blob([svg]));
  const [record] = await listImages(project.id), db = await (await import('./libraryDatabase')).database;
  expect((await db.get('assets', record.id))!.type).toBe('image/svg+xml');
  expect(await (await getImageBlob(record.id))!.text()).toBe(svg);
  await db.put('assets', new Blob([svg], { type: 'application/octet-stream' }), record.id);
  expect((await getImageBlob(record.id))!.type).toBe('image/svg+xml');
  expect(await (await getImageBlob(record.id))!.text()).toBe(svg);
  expect((await db.get('assets', record.id))!.type).toBe('application/octet-stream');
});

it('recovers duplicate paths after validating each original asset and reserving later names', async () => {
  const records = ['one', 'two', 'three', 'four'].map((id, i) => {
    const name = i === 3 ? 'one (2).png' : 'one.png';
    return { ...image, id, path: 'Study.v1/' + name, file: 'images/' + id + '/' + name, boardX: i, boardY: 40 };
  });
  const raw = JSON.stringify({ ...manifest, images: records });
  const before = await listProjects();
  await expect(importProjectFiles(async () => raw, async path =>
    path === records[1].file ? undefined : new Blob(['a']))).rejects.toThrow('Missing or changed original');
  expect(await listProjects()).toEqual(before);
  const read = vi.fn(async (path: string) => new Blob([String(records.findIndex(row => row.file === path))]));
  const project = await importProjectFiles(async () => raw, read);
  const rows = (await listImages(project.id)).sort((a, b) => a.boardX! - b.boardX!);
  expect(rows.map(row => row.path)).toEqual(['Study.v1/one.png', 'Study.v1/one (3).png', 'Study.v1/one (4).png', 'Study.v1/one (2).png']);
  for (const [i, row] of rows.entries()) {
    expect(await (await getImageBlob(row.id))!.text()).toBe(String(i));
  }
});

it('reserves equivalent Unicode names across nested folders, files and the CSV on disk', async () => {
  const project = await createProject('Unicode');
  const one = await createCategory(project.id, 'Café/Print');
  const two = await createCategory(project.id, 'Cafe\u0301/Print');
  await createCategory(project.id, 'Café/Print/É.png');
  const paths = ['é.png', 'e\u0301.png', 'third.png', 'fourth.png', 'other/é.png'];
  await addImages(project.id, paths.map(path => ({ path, file: new File([path], 'test.png', { type: 'image/png' }) })));
  const records = await listImages(project.id);
  await assignImageCategories(project.id, records.map(row => ({ id: row.id, categoryId:
    row.path === 'fourth.png' ? two.id : row.path === 'other/é.png' ? null : one.id })));
  const names = new Map<string, string>(), files = new Map<string, Blob>();
  const claim = (path: string, type: string) => {
    const key = path.normalize('NFC').toLowerCase();
    const previous = names.get(key);
    if (previous && (previous !== path || type === 'file')) throw new Error('Colliding output ' + path);
    names.set(key, path);
  };
  const directory = (prefix = ''): FileSystemDirectoryHandle => ({
    getDirectoryHandle: async (name: string) => { claim(prefix + name, 'directory'); return directory(prefix + name + '/'); },
    getFileHandle: async (name: string) => {
      claim(prefix + name, 'file');
      return { createWritable: async () => ({ write: async (blob: Blob) => { files.set(prefix + name, blob); }, close: async () => {} }) };
    },
  }) as unknown as FileSystemDirectoryHandle;
  await exportSortedDirectory(project.id, directory());
  expect(files.size).toBe(6);
  const csv = await files.get('assignments.csv')!.text();
  for (const [path, blob] of files) {
    if (path === 'assignments.csv') continue;
    const original = await blob.text();
    const folder = original === 'fourth.png' ? two.name : original === 'other/é.png' ? '' : one.name;
    expect(csv).toContain(`"${original}","${folder}","${path}"`);
  }
});

it('refuses ambiguous folders and never borrows a same-size original from a sibling', async () => {
  const entry = (path: string, body: string) => Object.defineProperty(new File([body], path.split('/').at(-1)!), 'webkitRelativePath', { value: path });
  const a = entry('root/AAA/project.json', JSON.stringify(manifest));
  const b = entry('root/BBB/project.json', JSON.stringify({ ...manifest, name: 'Other' }));
  const original = entry('root/AAA/' + image.file, 'A'), sibling = entry('root/BBB/' + image.file, 'B');
  const before = await listProjects();
  for (const files of [[a, original, b, sibling], [b, sibling, a, original], [a, original, original]]) {
    await expect(importProjectDirectory(files)).rejects.toThrow(/one project|duplicate/i);
  }
  await expect(importProjectDirectory([a, sibling])).rejects.toThrow('Missing or changed original');
  expect(await listProjects()).toEqual(before);
  const restored = await importProjectDirectory([a, original, sibling]);
  const [record] = await listImages(restored.id);
  expect(await (await getImageBlob(record.id))!.text()).toBe('A');
});

it('recovers old reserved roots and overflow slots without changing other positions or accepting arbitrary invalid data', async () => {
  const categories = [{ id: 'a', name: '_unassigned', createdAt: 1 }, { id: 'b', name: '_unassigned/Leaf', createdAt: 2 }];
  const placed = { ...image, categoryId: 'b', boardScope: 'b', placement: 'board', boardX: 32, boardY: 120 };
  const overflow = { ...placed, id: 'two', path: 'two.png', file: 'images/two/two.png', boardY: 128306 };
  const backup = { ...manifest, categories, images: [placed, overflow] };
  const restored = await importProjectFiles(async () => JSON.stringify(backup), async path => new Blob([path === image.file ? 'A' : 'B']));
  const folders = await listCategories(restored.id);
  expect(folders.map(f => f.name).sort()).toEqual(categories.map(f => f.name));
  const folder = folders.find(f => f.name === '_unassigned/Leaf')!;
  expect(await prepareStashBoard(restored.id, folder.id, 390)).toBe(true);
  const rows = await listImages(restored.id);
  expect(rows.map(r => [r.categoryId, r.boardX, r.boardY])).toEqual([[folder.id, 32, 120], [folder.id, 32, 334]]);
  expect(await Promise.all(rows.map(async r => (await getImageBlob(r.id))!.text()))).toEqual(['A', 'B']);
  for (const boardY of [100001, -1, 2000000]) {
    expect(() => parseBackup(JSON.stringify({ ...backup, images: [{ ...overflow, boardY }] }))).toThrow('Invalid image board position');
  }
  expect(() => parseBackup(JSON.stringify({ ...backup, categories: [{ ...categories[0], name: '_unassigned/../escape' }] }))).toThrow();
});
