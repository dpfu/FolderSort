import { recoverDuplicatePaths } from './imagePaths';
import { compareNames } from './sortNames';
import JSZip from 'jszip';
import { nanoid } from 'nanoid';
import { database, commitTransaction } from './libraryDatabase';
import { parseBackup, type BackupV2 } from './projectManifest';
import { captureProjectWorkspace, remapProjectWorkspace, restoreProjectWorkspace } from './projectWorkspace';
import { listImages, listCategories, getImageBlob, cleanRelativePath, projectClipEnabled, normalizeFolderImage, type LibraryProject, type LibraryImage, type LibraryCategory } from './imageStore';

function backupPath(image: Pick<LibraryImage, 'id' | 'path'>): string {
  return `images/${image.id}/${image.path.split('/').at(-1)}`;
}

async function backupSnapshot(projectId: string): Promise<{ backup: BackupV2; images: LibraryImage[] }> {
  const db = await database;
  const project = await db.get('projects', projectId);
  if (!project) throw new Error('Project not found');
  const images = await listImages(projectId);
  const categories = await listCategories(projectId);
  const backup: BackupV2 = {
    format: 'folder-sort-project',
    version: 2,
    name: project.name,
    settings: { clipEnabled: projectClipEnabled(project) },
    categories: categories.map(({ projectId: _projectId, ...category }) => category),
    images: images.map(({ projectId: _projectId, previewChecked: _previewChecked, ...image }) => ({ ...image, file: backupPath(image) })),
    workspace: captureProjectWorkspace(projectId, new Set(categories.map(folder => folder.id)), new Set(images.map(image => image.id))),
  };
  return { backup, images };
}

// Raster formats with their own compression do not benefit from another pass.
// Keep SVG and other uncompressed formats compact in both kinds of ZIP export.
const compressedImageTypes = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/avif', 'image/heic', 'image/heif']);
const imageCompression = (image: LibraryImage) => compressedImageTypes.has(image.mime.toLowerCase().split(';')[0]) ? 'STORE' as const : 'DEFLATE' as const;

export async function exportProjectZip(projectId: string): Promise<Blob> {
  const { backup, images } = await backupSnapshot(projectId);
  const zip = new JSZip();
  zip.file('project.json', JSON.stringify(backup, null, 2));
  for (const image of images) {
    const blob = await getImageBlob(image.id);
    if (!blob) throw new Error(`Missing original: ${image.path}`);
    zip.file(backupPath(image), blob, { compression: imageCompression(image) });
  }
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

async function writeToDirectory(folder: FileSystemDirectoryHandle, path: string, blob: Blob): Promise<void> {
  const parts = cleanRelativePath(path).split('/');
  let target = folder;
  for (const part of parts.slice(0, -1)) target = await target.getDirectoryHandle(part, { create: true });
  const file = await target.getFileHandle(parts.at(-1)!, { create: true });
  const stream = await file.createWritable();
  await stream.write(blob);
  await stream.close();
}

export async function exportProjectDirectory(projectId: string, folder: FileSystemDirectoryHandle): Promise<void> {
  const { backup, images } = await backupSnapshot(projectId);
  // Write originals first, then the manifest. An incomplete export has no valid manifest.
  for (const image of images) {
    const blob = await getImageBlob(image.id);
    if (!blob) throw new Error(`Missing original: ${image.path}`);
    await writeToDirectory(folder, backupPath(image), blob);
  }
  await writeToDirectory(folder, 'project.json', new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' }));
}

type SortedFolder = { id: string; name: string; parentId: string; path: string };
type SortedFile = {
  image: LibraryImage;
  folder?: SortedFolder;
  status: 'waiting' | 'staged' | 'assigned';
  exportedPath: string;
};
type SortedSnapshot = { files: SortedFile[]; folders: string[] };

function safeSegment(segment: string): string {
  return segment.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').replace(/[. ]+$/g, '').trim() || 'Untitled';
}

// Compare destination names independently of locale. Preserve the actual spelling
// for the archive, the CSV and parent lookup in the source hierarchy.
const outputKey = (path: string) => path.normalize('NFC').toLowerCase().normalize('NFC');

function sortedFiles(images: LibraryImage[], categories: LibraryCategory[]): SortedSnapshot {
  const usedPaths = new Set<string>(['_unsorted', '_staging', 'assignments.csv']);
  const folderById = new Map<string, SortedFolder>();
  const folderByCategoryName = new Map<string, SortedFolder>();
  for (const category of [...categories].sort((a, b) =>
    a.name.split('/').length - b.name.split('/').length || compareNames(a.name, b.name))) {
    const parts = category.name.split('/');
    const parentName = parts.slice(0, -1).join('/').toLocaleLowerCase();
    const parent = folderByCategoryName.get(parentName);
    const parentFolder = parent?.path;
    const base = safeSegment(parts.at(-1)!);
    let candidate = parentFolder ? `${parentFolder}/${base}` : base;
    let suffix = 2;
    while (usedPaths.has(outputKey(candidate))) {
      const last = `${base} (${suffix++})`;
      candidate = parentFolder ? `${parentFolder}/${last}` : last;
    }
    usedPaths.add(outputKey(candidate));
    const folder = { id: category.id, name: category.name, parentId: parent?.id ?? '', path: candidate };
    folderById.set(folder.id, folder);
    folderByCategoryName.set(folder.name.toLocaleLowerCase(), folder);
  }
  const files = images.map((image): SortedFile => {
    const folder = image.categoryId ? folderById.get(image.categoryId) : undefined;
    if (image.categoryId && !folder) throw new Error(`Missing folder for ${image.path}. Reload the project and try again.`);
    // Older local records without rootOnBoard are on Staging.
    const status = folder ? 'assigned' : image.rootOnBoard === false ? 'waiting' : 'staged';
    const destination = folder?.path ?? (status === 'waiting' ? '_Unsorted' : '_Staging');
    const originalName = safeSegment(image.path.split('/').at(-1) || 'image');
    const dot = originalName.lastIndexOf('.');
    const stem = dot > 0 ? originalName.slice(0, dot) : originalName;
    const extension = dot > 0 ? originalName.slice(dot) : '';
    let filename = originalName;
    let suffix = 2;
    while (usedPaths.has(outputKey(`${destination}/${filename}`))) filename = `${stem} (${suffix++})${extension}`;
    const exportedPath = `${destination}/${filename}`;
    usedPaths.add(outputKey(exportedPath));
    return { image, folder, status, exportedPath };
  });
  return { files, folders: ['_Unsorted', '_Staging', ...Array.from(folderById.values(), folder => folder.path)] };
}

function assignmentsCsv(files: SortedFile[]): string {
  const cell = (value: string) => `"${value.replaceAll('"', '""')}"`;
  const header = 'original_path,category,exported_path,image_id,status,folder_id,parent_folder_id';
  const rows = files.map(({ image, folder, exportedPath, status }) => [
    image.originalPath ?? image.path, folder?.name ?? '', exportedPath,
    image.id, status, folder?.id ?? '', folder?.parentId ?? '',
  ].map(cell).join(','));
  return [header, ...rows, ''].join('\r\n');
}

async function sortedSnapshot(projectId: string): Promise<SortedSnapshot> {
  const db = await database;
  if (!(await db.get('projects', projectId))) throw new Error('Project not found');
  return sortedFiles(await listImages(projectId), await listCategories(projectId));
}

export async function exportSortedZip(projectId: string): Promise<Blob> {
  const { files, folders } = await sortedSnapshot(projectId);
  const zip = new JSZip();
  for (const folder of folders) zip.folder(folder);
  for (const { image, exportedPath } of files) {
    const blob = await getImageBlob(image.id);
    if (!blob) throw new Error(`Missing original: ${image.path}`);
    zip.file(exportedPath, blob, { compression: imageCompression(image) });
  }
  zip.file('assignments.csv', assignmentsCsv(files));
  return zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
}

export async function exportSortedDirectory(projectId: string, folder: FileSystemDirectoryHandle): Promise<void> {
  const { files, folders } = await sortedSnapshot(projectId);
  for (const path of folders) {
    let target = folder;
    for (const part of path.split('/')) target = await target.getDirectoryHandle(part, { create: true });
  }
  for (const { image, exportedPath } of files) {
    const blob = await getImageBlob(image.id);
    if (!blob) throw new Error(`Missing original: ${image.path}`);
    await writeToDirectory(folder, exportedPath, blob);
  }
  await writeToDirectory(folder, 'assignments.csv', new Blob([assignmentsCsv(files)], { type: 'text/csv;charset=utf-8' }));
}

export async function importProjectFiles(
  readText: () => Promise<string>,
  readAsset: (path: string) => Promise<Blob | undefined>,
): Promise<LibraryProject> {
  const backup = parseBackup(await readText());
  const db = await database;
  const now = Date.now();
  const project: LibraryProject = { id: nanoid(), name: backup.name, createdAt: now, updatedAt: now, settings: backup.settings, stashSequence: backup.images.reduce((max, image) => Math.max(max, image.stashOrder || 0), 0) };
  const written: string[] = [];
  const writtenCategories: string[] = [];
  let rollbackWorkspace: (() => void) | undefined;
  try {
    const categoryIds = new Map<string, string>();
    const imageIds = new Map<string, string>();
    for (const category of backup.categories) {
      const id = nanoid();
      await db.put('categories', { ...category, id, projectId: project.id }, id);
      categoryIds.set(category.id, id);
      writtenCategories.push(id);
    }
    // Validate all referenced assets before exposing the new project in the list.
    // Distinct IDs have independent, validated asset locations. Read the
    // old file reference even when its working name needs a suffix.
    for (const image of recoverDuplicatePaths(backup.images)) {
      const blob = await readAsset(image.file);
      if (!blob || blob.size !== image.size) throw new Error(`Missing or changed original: ${image.path}`);
      const id = nanoid();
      imageIds.set(image.id, id);
      const tx = db.transaction(['assets', 'images'], 'readwrite');
      await commitTransaction(tx, async () => {
        // ZIP entries have no MIME type; preserve the declared image type for SVG decoding.
        await tx.objectStore('assets').put(blob.type === image.mime ? blob : blob.slice(0, blob.size, image.mime), id);
        await tx.objectStore('images').put(normalizeFolderImage({ id, projectId: project.id, path: image.path,
          ...(image.originalPath !== undefined ? { originalPath: image.originalPath } : {}),
          mime: image.mime, size: image.size, addedAt: image.addedAt,
          categoryId: image.categoryId ? categoryIds.get(image.categoryId)! : null,
          placement: image.placement, boardX: image.boardX, boardY: image.boardY, rootOnBoard: image.rootOnBoard, ...(image.stashOrder !== undefined ? { stashOrder: image.stashOrder } : {}),
          ...(image.boardScope !== undefined ? { boardScope: image.boardScope ? categoryIds.get(image.boardScope)! : null } : {}),
          visual: image.visual, clip: image.clip, clipSkipped: image.clipSkipped, fileModifiedAt: image.fileModifiedAt }), id);
      });
      written.push(id);
    }
    if (backup.workspace) rollbackWorkspace = restoreProjectWorkspace(project.id, remapProjectWorkspace(backup.workspace, categoryIds, imageIds));
    const tx = db.transaction(['projects', 'meta'], 'readwrite');
    await commitTransaction(tx, async () => {
      await tx.objectStore('projects').put(project, project.id);
      await tx.objectStore('meta').put(project.id, 'activeProjectId');
    });
    return project;
  } catch (error) {
    rollbackWorkspace?.();
    const tx = db.transaction(['assets', 'images', 'categories'], 'readwrite');
    for (const id of written) {
      await tx.objectStore('assets').delete(id);
      await tx.objectStore('images').delete(id);
    }
    for (const id of writtenCategories) await tx.objectStore('categories').delete(id);
    await tx.done;
    throw error;
  }
}

export async function importProjectZip(file: File): Promise<LibraryProject> {
  let zip: JSZip;
  // Validate the archive before reading the manifest or writing any project data.
  try { zip = await JSZip.loadAsync(file, { checkCRC32: true }); }
  catch { throw new Error('Could not open this project file. It may be damaged or incomplete. Try the original file or another backup.'); }
  const manifest = zip.file('project.json');
  if (!manifest) throw new Error(zip.file('assignments.csv') ? 'This ZIP is an image export. Extract it and use Add folder, or open a saved project file.' : 'Choose a saved project (.sortboard) or a project backup ZIP.');
  return importProjectFiles(
    () => manifest.async('string'),
    async (path) => {
      const item = zip.file(path);
      return item ? item.async('blob') : undefined;
    },
  );
}

export async function importProjectDirectory(entries: File[]): Promise<LibraryProject> {
  const manifests = entries.filter(file => file.webkitRelativePath.endsWith('/project.json'));
  if (!manifests.length) throw new Error('Choose a folder containing project.json');
  if (manifests.length !== 1) throw new Error('Choose one project folder at a time. This selection contains several project.json files.');
  const [manifest] = manifests;
  const root = manifest.webkitRelativePath.slice(0, -'project.json'.length);
  const byPath = new Map<string, File>();
  for (const file of entries) {
    if (!file.webkitRelativePath.startsWith(root)) continue;
    const path = file.webkitRelativePath.slice(root.length);
    if (byPath.has(path)) throw new Error('Duplicate file in project folder: ' + path);
    byPath.set(path, file);
  }
  return importProjectFiles(() => manifest.text(), async (path) => byPath.get(path));
}
