import 'fake-indexeddb/auto';
import { expect, it } from 'vitest';
import { importImages } from './imageImport';
import { renameCategory, assignImageCategories, createCategory, createProject, getImageBlob, listCategories, listImages, type IncomingImage } from './libraryStore';

const image = (path: string): IncomingImage => ({ path, file: new File([`original ${path}`], path.split('/').at(-1)!, { type: 'image/png' }) });

it('leaves stashes, assignments and originals unchanged when every source image is already imported', async () => {
  const project = await createProject('Duplicate import');
  const incoming = [image('Collection/Old/a.png'), image('Collection/Unused/b.png')];
  await importImages(project.id, incoming, false);
  const initial = await listImages(project.id);
  const renamed = await createCategory(project.id, 'Manual sorting');
  await assignImageCategories(project.id, [{ id: initial[0].id, categoryId: renamed.id }]);
  const before = await listImages(project.id);
  const result = await importImages(project.id, incoming, true);
  expect(result).toEqual({ added: 0, ids: [], duplicates: 2, unsupported: 0 });
  expect((await listCategories(project.id)).map(stash => stash.name)).toEqual(['Manual sorting']);
  const after = await listImages(project.id);
  expect(after).toEqual(before);
  for (const record of after) expect(await (await getImageBlob(record.id))!.text()).toBe(`original ${record.path}`);
});

it('creates source stashes only for novel supported paths and reports distinct skip reasons', async () => {
  const project = await createProject('Mixed repeat import');
  const existing = image('Collection/Old/a.png');
  await importImages(project.id, [existing], false);
  const progress: number[][] = [];
  const result = await importImages(project.id, [existing, image('Collection/New/b.png'), image('Collection\\New\\b.png'),
    { path: 'Collection/Unused/readme.txt', file: new File(['not an image'], 'readme.txt', { type: 'text/plain' }) }], true,
  (done, total) => progress.push([done, total]));
  expect(result).toMatchObject({ added: 1, duplicates: 2, unsupported: 1 });
  expect(result.ids).toHaveLength(1);
  const stashes = await listCategories(project.id);
  expect(stashes.map(stash => stash.name)).toEqual(['New']);
  const after = await listImages(project.id);
  expect(after.find(record => record.path.endsWith('a.png'))?.categoryId).toBeNull();
  expect(after.find(record => record.id === result.ids[0])).toMatchObject({ path: 'Collection/New/b.png', categoryId: stashes[0].id });
  expect(progress.at(-1)).toEqual([4, 4]);
});

it('commits overlapping imports once per project even when both read the same initial paths', async () => {
  const project = await createProject('Two tabs');
  const batch = ['a', 'b', 'c'].map(name => image(`Study/Print/${name}.png`));
  const results = await Promise.all([
    importImages(project.id, [...batch, image('Study/first.png')], true),
    importImages(project.id, [...batch, image('Study/second.png')], true),
  ]);
  expect(results[0].added + results[1].added).toBe(5);
  expect(results[0].duplicates + results[1].duplicates).toBe(3);
  const folders = await listCategories(project.id);
  expect(folders.map(folder => folder.name)).toEqual(['Print']);
  const saved = await listImages(project.id);
  expect(saved).toHaveLength(5);
  expect(saved.filter(row => row.categoryId === folders[0].id)).toHaveLength(3);
  expect(new Set(saved.map(row => row.path)).size).toBe(5);
  for (const row of saved) expect(await (await getImageBlob(row.id))!.text()).toBe(`original ${row.path}`);
});

it('keeps distinct source labels, including spaces on parent and child names', async () => {
  const project = await createProject('Folder fidelity');
  const labels = [' Alpha', 'Alpha', 'Beta ', 'Beta', ' Alpha/ Detail ', 'Alpha/ Detail ', 'Beta /Leaf'];
  await importImages(project.id, labels.map((label, i) => image(`Study/${label}/${i}.png`)), true);
  const folders = await listCategories(project.id);
  expect(folders.map(folder => folder.name).sort()).toEqual([...labels].sort());
  const byId = new Map(folders.map(folder => [folder.id, folder.name]));
  for (const row of await listImages(project.id)) {
    expect(byId.get(row.categoryId!)).toBe(row.path.split('/').slice(1, -1).join('/'));
  }
  await importImages(project.id, [image('Study/ Alpha/ Detail /later.png')], true);
  expect(await listCategories(project.id)).toEqual(folders);
  const later = (await listImages(project.id)).find(row => row.path.endsWith('later.png'))!;
  expect(byId.get(later.categoryId!)).toBe(' Alpha/ Detail ');
  const renamed = await renameCategory(later.categoryId!, ' Alpha/Edited');
  expect(renamed.name).toBe(' Alpha/Edited');
  // Undo passes the original naming state, unlike a second manual rename.
  await renameCategory(later.categoryId!, ' Alpha/ Detail ', { unnamed: undefined, namingPrompted: undefined });
  expect(await listCategories(project.id)).toEqual(folders);
});

it('rejects unusable source labels before creating folders and allows Start unsorted', async () => {
  const project = await createProject('Invalid source');
  const items = [image('Study/First/a.png'), image('Study/Parent/   /Child/b.png')];
  await expect(importImages(project.id, items, true)).rejects.toThrow(/unsorted/i);
  expect(await listCategories(project.id)).toEqual([]);
  expect(await listImages(project.id)).toEqual([]);
  expect((await importImages(project.id, items, false)).added).toBe(2);
});
