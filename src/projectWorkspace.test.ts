// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { captureProjectWorkspace, parseProjectWorkspace, remapProjectWorkspace, restoreProjectWorkspace } from './projectWorkspace';
import { onWorkspaceCapture } from './projectWorkspaceEvents';
import { importProjectFiles, listProjects, listImages, listCategories } from './libraryStore';
import { database } from './libraryDatabase';
import { act, cleanup, renderHook } from '@testing-library/react';
import { useBoardNavigation } from './useBoardNavigation';
import { useFolderSidebar } from './useFolderSidebar';

const folderIds = new Set(['parent', 'child']), imageIds = new Set(['one', 'two']);
function workspace() {
  return parseProjectWorkspace({ version: 1,
    board: { mode: 'free', anchors: { parent: { x: 721, y: 301 }, child: { x: 12, y: 25 } }, expanded: ['parent'], autoNext: true },
    view: { active: 'child', cameras: { root: { x: 380, y: 620, zoom: .65 }, child: { x: 100, y: 200, zoom: 1.6 } } },
    browser: { width: 840, size: 96, collapsed: false, filter: 'sorted', stash: 'parent', inFolder: false, query: 'hands', focus: 2, scrollTop: 915 },
    order: { order: 'name', reversed: true, ids: ['two', 'one'] },
    sidebar: { open: true, width: 301, expanded: ['parent'] },
    review: { open: false, nextAfterMove: true, expanded: ['parent'], shortcuts: { staging: 's', 'folder:child': 'h' } },
    intake: { random: 7, related: 5, seen: true },
  }, folderIds, imageIds)!;
}
const manifest = () => ({ format: 'folder-sort-project', version: 2, name: 'Saved study', settings: { clipEnabled: false },
  categories: [{ id: 'parent', name: 'People', createdAt: 1 }, { id: 'child', name: 'People/Hands', createdAt: 2 }],
  images: [{ id: 'one', path: 'one.svg', file: 'images/one/one.svg', mime: 'image/svg+xml', size: 1, addedAt: 1, categoryId: 'child', boardScope: 'child', boardX: 360, boardY: 240, placement: 'board' }],
  workspace: workspace() });
beforeEach(() => localStorage.clear());
afterEach(() => { cleanup(); vi.useRealTimers(); vi.restoreAllMocks(); });

it('captures mounted views before their debounced storage writes, scoped to the project', () => {
  const saved = workspace(), stop = onWorkspaceCapture('study', 'view', () => saved.view);
  const other = onWorkspaceCapture('other', 'view', () => ({ active: null, cameras: {} }));
  try {
    expect(localStorage.getItem('folder-sort-stash-view:study')).toBeNull();
    expect(captureProjectWorkspace('study', folderIds, imageIds)?.view).toEqual(saved.view);
  } finally { stop(); other(); }
});

it('saves the real camera and sidebar immediately after interaction, before persistence timers fire', () => {
  vi.useFakeTimers();
  const categories = [{ id: 'child', projectId: 'study', name: 'Hands', createdAt: 1 }];
  const { result } = renderHook(() => ({ navigation: useBoardNavigation('study', categories, 1440), sidebar: useFolderSidebar('study', categories, 'child') }));
  act(() => { result.current.navigation.setScopeId('child'); });
  act(() => {
    result.current.navigation.updateBoardWindow({ centerX: 721, centerY: 350, scale: 1.6, viewportW: 960, viewportH: 840 });
    result.current.sidebar[1]({ open: true, width: 310, expanded: ['child'] });
  });
  expect(localStorage.getItem('folder-sort-stash-view:study')).toBeNull();
  expect(localStorage.getItem('folder-sort-folder-sidebar:study')).toBeNull();
  const saved = captureProjectWorkspace('study', folderIds, imageIds)!;
  expect(saved.view).toEqual({ active: 'child', cameras: { child: { x: 721, y: 350, zoom: 1.6 } } });
  expect(saved.sidebar).toEqual({ open: true, width: 310, expanded: ['child'] });
});

it('remaps every reference while preserving positions, views, counts and key bindings', () => {
  const saved = workspace(), mapped = remapProjectWorkspace(saved, new Map([['parent', 'new-parent'], ['child', 'new-child']]), new Map([['one', 'new-one'], ['two', 'new-two']]));
  expect(mapped.board.anchors).toEqual({ 'new-parent': { x: 721, y: 301 }, 'new-child': { x: 12, y: 25 } });
  expect(mapped.view).toEqual({ active: 'new-child', cameras: { root: saved.view.cameras.root, 'new-child': saved.view.cameras.child } });
  expect(mapped.browser).toEqual({ ...saved.browser, stash: 'new-parent' });
  expect(mapped.browser.size).toBe(96); // Do not apply old localStorage migrations to a new file.
  expect(mapped.order.ids).toEqual(['new-two', 'new-one']);
  expect(mapped.sidebar.expanded).toEqual(['new-parent']);
  expect(mapped.review).toEqual({ ...saved.review, expanded: ['new-parent'], shortcuts: { staging: 's', 'folder:new-child': 'h' } });
  expect(mapped.intake).toEqual(saved.intake);
});

it('keeps the All images filter distinct from a legacy folder ID named all', () => {
  const saved = workspace();
  const mapped = remapProjectWorkspace({ ...saved, browser: { ...saved.browser, stash: 'all' } }, new Map([['all', 'restored-folder']]), new Map());
  expect(mapped.browser.stash).toBe('all');
});

it('bounds imported preferences and discards foreign references and arbitrary storage keys', () => {
  const saved = workspace();
  const parsed = parseProjectWorkspace({ ...saved,
    board: { ...saved.board, anchors: { ...saved.board.anchors, outsider: { x: 3, y: 4 } }, expanded: ['parent', 'outsider'] },
    view: { active: 'outsider', cameras: { ...saved.view.cameras, outsider: { x: 0, y: 0, zoom: 1 } } },
    browser: { ...saved.browser, stash: 'outsider', width: 100000, size: -5 },
    order: { ...saved.order, ids: ['one', 'outsider'] },
    review: { ...saved.review, shortcuts: { ...saved.review.shortcuts, 'folder:outsider': 'o', 'arbitrary:key': 'k' } },
    intake: { random: 1000, related: -10 }, 'localStorage': { 'secret': 'changed' },
  }, folderIds, imageIds)!;
  expect(parsed.board.anchors).toEqual(saved.board.anchors); expect(parsed.board.expanded).toEqual(['parent']);
  expect(parsed.view.active).toBeNull(); expect(parsed.view.cameras).toEqual(saved.view.cameras);
  expect(parsed.browser).toMatchObject({ stash: 'all', width: 1200, size: 72 });
  expect(parsed.order.ids).toEqual(['one']); expect(parsed.review.shortcuts).toEqual(saved.review.shortcuts);
  expect(parsed.intake).toEqual({ random: 24, related: 1, seen: false });
  restoreProjectWorkspace('new', parsed); expect(localStorage.getItem('secret')).toBeNull();
  expect([...Object.keys(localStorage)].every(key => key.endsWith(':new') || /:new:(random|related)$/.test(key))).toBe(true);
});

it('discards stale folder bindings before resolving shortcut conflicts', () => {
  const saved = workspace();
  const restored = parseProjectWorkspace({ ...saved, review: { ...saved.review,
    shortcuts: { 'folder:deleted': 'h', 'folder:child': 'h', staging: 's' },
  } }, folderIds, imageIds)!;
  expect(restored.review.shortcuts).toEqual({ 'folder:child': 'h', staging: 's' });
});

it('restores a file into new records and rewrites its workspace to the new IDs', async () => {
  localStorage.setItem('folder-sort-board:original', 'untouched');
  const saved = manifest(), project = await importProjectFiles(async () => JSON.stringify(saved), async () => new Blob(['a']));
  const folders = await listCategories(project.id), [image] = await listImages(project.id);
  const child = folders.find(folder => folder.name === 'People/Hands')!, parent = folders.find(folder => folder.name === 'People')!;
  expect(child.id).not.toBe('child'); expect(image.id).not.toBe('one');
  expect(image).toMatchObject({ categoryId: child.id, boardScope: child.id, boardX: 360, boardY: 240 });
  const restored = captureProjectWorkspace(project.id, new Set(folders.map(folder => folder.id)), new Set([image.id]))!;
  expect(restored.view).toEqual({ active: child.id, cameras: { root: saved.workspace.view.cameras.root, [child.id]: saved.workspace.view.cameras.child } });
  expect(restored.board.anchors[parent.id]).toEqual({ x: 721, y: 301 });
  expect(restored.review.shortcuts).toEqual({ staging: 's', [`folder:${child.id}`]: 'h' });
  expect(restored.order.ids).toEqual([image.id]); expect(restored.browser.stash).toBe(parent.id);
  expect(localStorage.getItem('folder-sort-board-appearance:' + project.id)).toBe('2');
  expect(localStorage.getItem('folder-sort-board:original')).toBe('untouched');
});

it('rejects incompatible workspace metadata before reading or writing originals', async () => {
  const before = await listProjects(), read = vi.fn();
  for (const workspace of [null, { ...manifest().workspace, version: 2 }, { ...manifest().workspace, view: [] }]) {
    await expect(importProjectFiles(async () => JSON.stringify({ ...manifest(), workspace }), read)).rejects.toThrow('Invalid saved project workspace');
  }
  expect(read).not.toHaveBeenCalled(); expect(await listProjects()).toEqual(before); expect(localStorage.length).toBe(0);
});

it('rolls back partial preference writes and imported assets when browser storage is full', async () => {
  const db = await database, before = await Promise.all(['projects', 'images', 'assets', 'categories'].map(store => db.getAllKeys(store as 'projects')));
  localStorage.setItem('existing-project', 'untouched');
  const write = Storage.prototype.setItem;
  let failed = false;
  vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
    if (!failed && key.startsWith('folder-sort-browser:')) { failed = true; throw new DOMException('Full', 'QuotaExceededError'); }
    return write.call(this, key, value);
  });
  await expect(importProjectFiles(async () => JSON.stringify(manifest()), async () => new Blob(['a']))).rejects.toThrow('Could not restore the saved project views');
  expect(failed).toBe(true); expect(Object.keys(localStorage)).toEqual(['existing-project']);
  expect(await Promise.all(['projects', 'images', 'assets', 'categories'].map(store => db.getAllKeys(store as 'projects')))).toEqual(before);
});

it('rolls back saved views and originals if publishing the new project fails', async () => {
  const db = await database, before = await Promise.all(['projects', 'images', 'assets', 'categories', 'meta'].map(store => db.getAllKeys(store as 'projects')));
  localStorage.setItem('existing-project', 'untouched');
  const put = IDBObjectStore.prototype.put;
  vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, value, key) {
    if (this.name === 'meta' && key === 'activeProjectId') throw new DOMException('Full', 'QuotaExceededError');
    return key === undefined ? put.call(this, value) : put.call(this, value, key);
  });
  await expect(importProjectFiles(async () => JSON.stringify(manifest()), async () => new Blob(['a']))).rejects.toThrow('Full');
  expect(Object.keys(localStorage)).toEqual(['existing-project']);
  expect(await Promise.all(['projects', 'images', 'assets', 'categories', 'meta'].map(store => db.getAllKeys(store as 'projects')))).toEqual(before);
});
