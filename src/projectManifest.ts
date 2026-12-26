import type { LibraryCategory, LibraryImage, ProjectSettingsData } from './imageStore';
import { cleanRelativePath } from './imageStore';
import { hasGridOverflow } from './stashLayout';
import { isVisualAnalysis } from './imageAnalysis';
import { isContentAnalysis } from './contentSimilarity';
import { parseProjectWorkspace, type ProjectWorkspace } from './projectWorkspace';

export type BackupV2 = {
  format: 'folder-sort-project';
  version: 2;
  name: string;
  settings: ProjectSettingsData;
  categories: Array<Omit<LibraryCategory, 'projectId'>>;
  images: Array<Omit<LibraryImage, 'projectId'> & { file: string }>;
  workspace?: ProjectWorkspace;
};

type ParsedBackup = Pick<BackupV2, 'name' | 'settings' | 'categories' | 'images' | 'workspace'>;

export function parseBackup(raw: string): ParsedBackup {
  let value: unknown;
  try { value = JSON.parse(raw); }
  catch { throw new Error('This project file contains invalid project data. Try the original file or another backup.'); }
  if (!value || typeof value !== 'object') throw new Error('Invalid project manifest');
  const backup = value as { format?: unknown; version?: unknown; name?: unknown; images?: unknown; categories?: unknown; settings?: unknown; workspace?: unknown };
  if ((backup.format !== 'folder-sort-project' && backup.format !== 'sortboard-image-library') ||
      (backup.version !== 1 && backup.version !== 2) ||
      typeof backup.name !== 'string' || !backup.name.trim() || !Array.isArray(backup.images)) {
    throw new Error('Unsupported project export');
  }
  const settings = backup.settings;
  if (settings !== undefined && (!settings || typeof settings !== 'object' || Array.isArray(settings) ||
      'clipEnabled' in settings && typeof settings.clipEnabled !== 'boolean')) throw new Error('Invalid project settings');
  const clipEnabled = settings === undefined || !('clipEnabled' in settings) || settings.clipEnabled !== false;
  const categories = backup.version === 2 ? backup.categories : [];
  if (!Array.isArray(categories)) throw new Error('Invalid folder list');
  const images = backup.images as BackupV2['images'];
  const categoryIds = new Set<string>();
  const categoryNames = new Set<string>();
  for (const category of categories) {
    if (!category || typeof category.id !== 'string' || !/^[\w-]+$/.test(category.id) ||
        categoryIds.has(category.id) || typeof category.name !== 'string' ||
        typeof category.createdAt !== 'number' || !Number.isFinite(category.createdAt) || category.createdAt < 0) throw new Error('Invalid folder record');
    // Older builds allowed a nested _unassigned folder to move to the root.
    // Preserve its exact label on restore while still checking path safety.
    const trimmed = category.name.trim();
    if (cleanRelativePath(trimmed) !== trimmed) throw new Error('Invalid folder name');
    if (category.layoutInitialized !== undefined && typeof category.layoutInitialized !== 'boolean') throw new Error('Invalid folder layout');
    if ([category.unnamed, category.namingPrompted].some(value => value !== undefined && typeof value !== 'boolean')) throw new Error('Invalid folder naming state');
    // Older exports can contain leading/trailing spaces. They are valid saved
    // labels, including in parent prefixes; preserve them exactly so importing
    // never silently reparents a child or merges two distinct legacy folders.
    // Canonical separators and traversal checks still apply.
    if (categoryNames.has(category.name.toLocaleLowerCase())) throw new Error('Invalid folder name');
    categoryIds.add(category.id);
    categoryNames.add(category.name.toLocaleLowerCase());
  }
  const ids = new Set<string>();
  for (const image of images) {
    if (!image || typeof image.id !== 'string' || !/^[\w-]+$/.test(image.id) || ids.has(image.id) ||
        typeof image.path !== 'string' || typeof image.file !== 'string' ||
        typeof image.mime !== 'string' || !image.mime.startsWith('image/') ||
        !Number.isSafeInteger(image.size) || image.size < 0 ||
        typeof image.addedAt !== 'number' || !Number.isFinite(image.addedAt) || image.addedAt < 0) throw new Error('Invalid image record');
    if (backup.version === 2 && image.categoryId != null &&
        (typeof image.categoryId !== 'string' || !categoryIds.has(image.categoryId))) {
      throw new Error('Invalid image folder');
    }
    if ((image.boardX != null || image.boardY != null) &&
        (typeof image.boardX !== 'number' || typeof image.boardY !== 'number' ||
         ![image.boardX, image.boardY].every((value) => Number.isFinite(value) && value >= 0 && value <= 100_000))) {
      if (backup.version !== 2 || !hasGridOverflow(image)) throw new Error('Invalid image board position');
      delete image.boardX;
      delete image.boardY;
    }
    if (image.placement != null && image.placement !== 'board' && image.placement !== 'tray') {
      throw new Error('Invalid image placement');
    }
    if (image.rootOnBoard !== undefined && typeof image.rootOnBoard !== 'boolean') throw new Error('Invalid Staging board state');
    if (image.stashOrder !== undefined && (!Number.isSafeInteger(image.stashOrder) || image.stashOrder < 0)) throw new Error('Invalid folder order');
    if (image.boardScope !== undefined && image.boardScope !== null && (typeof image.boardScope !== 'string' || !categoryIds.has(image.boardScope))) throw new Error('Invalid image board scope');
    if (image.visual !== undefined && !isVisualAnalysis(image.visual)) throw new Error('Invalid image analysis');
    if (image.clip !== undefined && !isContentAnalysis(image.clip)) throw new Error('Invalid content analysis');
    if (image.clipSkipped !== undefined && (typeof image.clipSkipped !== 'string' || image.clipSkipped.length > 200 || !/^[\w/@:.-]+$/.test(image.clipSkipped))) throw new Error('Invalid content analysis');
    if (image.fileModifiedAt != null &&
        (typeof image.fileModifiedAt !== 'number' || !Number.isFinite(image.fileModifiedAt) || Math.abs(image.fileModifiedAt) > 8.64e15)) {
      throw new Error('Invalid image file date');
    }
    if (cleanRelativePath(image.path) !== image.path) throw new Error('Invalid image path');
    if (image.originalPath !== undefined && (typeof image.originalPath !== 'string' || cleanRelativePath(image.originalPath) !== image.originalPath)) {
      throw new Error('Invalid original image path');
    }
    if (cleanRelativePath(image.file) !== `images/${image.id}/${image.path.split('/').at(-1)}`) {
      throw new Error('Invalid image asset path');
    }
    ids.add(image.id);
  }
  const workspace = parseProjectWorkspace(backup.workspace, categoryIds, ids);
  return {
    name: backup.name,
    settings: { clipEnabled },
    categories: (categories as BackupV2['categories']).map(({ id, name, createdAt, layoutInitialized, unnamed, namingPrompted }) => ({ id, name, createdAt, ...(layoutInitialized === undefined ? {} : { layoutInitialized }), ...(unnamed === undefined ? {} : { unnamed }), ...(namingPrompted === undefined ? {} : { namingPrompted }) })),
    images: images.map((image) => ({ ...image, categoryId: backup.version === 2 ? image.categoryId || null : null })),
    ...(workspace ? { workspace } : {}),
  };
}
