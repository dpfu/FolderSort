import type { LibraryImage } from './libraryStore';
import { imageOnScopeBoard } from './stashBoard';
import type { IntakeView } from './imageIntakeLayout';

/** Replace the source on its board, or use the visible view's centre for a waiting image. */
export function reviewFolderPosition(image: LibraryImage, parentId: string | null,
  viewport?: IntakeView, camera?: { x: number; y: number }) {
  const source = imageOnScopeBoard(image, parentId) && image.boardX !== undefined && image.boardY !== undefined;
  const point = source ? { x: image.boardX!, y: image.boardY! } : viewport
    ? { x: viewport.x + (viewport.width - 200) / 2, y: viewport.y + (viewport.height - 182) / 2 }
    : camera ? { x: camera.x - 100, y: camera.y - 91 } : { x: 32, y: 48 };
  return { x: Math.max(8, Math.round(point.x)), y: Math.max(48, Math.round(point.y)) };
}
