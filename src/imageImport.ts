import { addImages, cleanRelativePath, storedCategoryName, createCategory, isImageFile, listCategories, listImages, type IncomingImage } from './imageStore';
import { proposedSourceCategories, sourceCategoryForPath } from './folderCategories';

/** Only new, supported originals may introduce source-folder stashes. */
export async function importImages(projectId: string, incoming: IncomingImage[], keepFolders: boolean,
  onProgress?: (done: number, total: number) => void) {
  const known = new Set((await listImages(projectId)).map(image => image.path));
  const images: IncomingImage[] = [];
  let duplicates = 0, unsupported = 0;
  for (const item of incoming) {
    if (!isImageFile(item.file)) { unsupported++; continue; }
    const path = cleanRelativePath(item.path);
    if (known.has(path)) { duplicates++; continue; }
    known.add(path); images.push({ ...item, path });
  }
  const assignments = new Map<string, string>();
  if (keepFolders && images.length) {
    const names = proposedSourceCategories(images);
    // Check implicit parent folders as well, before creating any part of the tree.
    for (const name of names) {
      const parts = name.split('/');
      if (parts.some(part => ['', '.', '..'].includes(part.trim())) || parts[0].trim().toLowerCase() === '_unassigned') {
        throw new Error('A source folder has an empty or reserved name. Rename it or choose Start unsorted.');
      }
      storedCategoryName(name);
    }
    const folders = new Map((await listCategories(projectId)).map(folder => [folder.name.toLocaleLowerCase(), folder.id]));
    for (const name of names) {
      const key = name.toLocaleLowerCase();
      if (!folders.has(key)) folders.set(key, (await createCategory(projectId, name, 'source')).id);
    }
    for (const image of images) {
      const name = sourceCategoryForPath(image.path);
      if (!name) continue;
      const folderId = folders.get(name.toLocaleLowerCase());
      if (!folderId) throw new Error('Could not match the source folder for ' + image.path);
      assignments.set(image.path, folderId);
    }
  }
  const skipped = duplicates + unsupported;
  onProgress?.(skipped, incoming.length);
  const result = await addImages(projectId, images, done => onProgress?.(skipped + done, incoming.length), assignments);
  return { added: result.added, ids: result.ids, duplicates: duplicates + result.skipped, unsupported };
}
