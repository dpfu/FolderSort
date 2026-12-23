type ImagePath = { path: string; originalPath?: string };

/** Keep the source path for research exports. Only the project's working name changes. */
export function recoverPath<T extends ImagePath>(image: T, reserved: Set<string>, start = 2): T {
  const { path } = image;
  const dot = path.lastIndexOf('.');
  const split = dot > path.lastIndexOf('/') + 1 ? dot : path.length;
  let candidate: string;
  do {
    candidate = path.slice(0, split) + ' (' + start++ + ')' + path.slice(split);
  } while (reserved.has(candidate));
  reserved.add(candidate);
  return { ...image, path: candidate, originalPath: image.originalPath ?? path };
}

/** Reserve every real name first, including names later in the manifest. */
export function recoverDuplicatePaths<T extends ImagePath>(images: T[]): T[] {
  const reserved = new Set(images.map(image => image.path));
  if (reserved.size === images.length) return images;
  const counts = new Map<string, number>();
  return images.map(image => {
    const count = (counts.get(image.path) ?? 0) + 1;
    counts.set(image.path, count);
    return count === 1 ? image : recoverPath(image, reserved, count);
  });
}
