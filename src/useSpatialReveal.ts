import * as React from 'react';
import { BOARD_IMAGE_SIZE } from './boardArrangement';
import { folderParentId } from './folderNesting';
import type { LibraryCategory, LibraryImage } from './libraryStore';
import type { BoardBounds } from './pileLayout';
import { previewBounds } from './previewView';
import { revealBoardItem, type StashCamera } from './stashView';
import type { BoardTargets } from './useActionHistory';
import { useStableCallback } from './useStableCallback';

type Scope = string | null;
type Options = {
  scopeId: Scope; restoredTiles?: BoardTargets; reviewing: boolean; busy: boolean;
  pane: React.RefObject<HTMLElement>; camera: Record<string, StashCamera>;
  cards: ReadonlyMap<string, { x: number; y: number }>; groups: (BoardBounds & { id: string })[];
  images: ReadonlyMap<string, LibraryImage>; categories: LibraryCategory[];
  frame: (view: StashCamera) => void; navigate: (id: Scope) => Promise<void>;
};

// Explicit selection can zoom out. Undo only pans when every affected tile is out of sight.
export function revealTiles(tiles: BoardBounds[], view: StashCamera, width: number, height: number, undo: boolean) {
  if (!tiles.length || width <= 0 || height <= 0) return;
  const x = Math.min(...tiles.map(t => t.x)), y = Math.min(...tiles.map(t => t.y));
  const rect = { x, y, width: Math.max(...tiles.map(t => t.x + t.width)) - x,
    height: Math.max(...tiles.map(t => t.y + t.height)) - y };
  const w = width / (2 * view.zoom), h = height / (2 * view.zoom);
  if (undo) {
    if (tiles.some(t => t.x < view.x + w && t.x + t.width > view.x - w &&
      t.y < view.y + h && t.y + t.height > view.y - h)) return;
    if (rect.width * view.zoom > width - 32 || rect.height * view.zoom > height - 32) {
      // The centre of a widely dispersed group may itself be empty.
      const first = tiles[0];
      return { x: first.x + first.width / 2, y: first.y + first.height / 2, zoom: view.zoom };
    }
  } else if (x >= view.x - w && y >= view.y - h && x + rect.width <= view.x + w && y + rect.height <= view.y + h) return;
  return revealBoardItem(rect, view, width, height);
}

export function useSpatialReveal(options: Options) {
  const { scopeId, restoredTiles, reviewing, busy, pane, camera, cards, groups, images, categories, frame, navigate } = options;
  const [action, setAction] = React.useState<{ label: string; run: () => void }>();
  const show = useStableCallback((targets: BoardTargets, undo: boolean = false, expectedScope: Scope = scopeId) => {
    if (expectedScope !== scopeId) return;
    const region = pane.current, before = camera[scopeId || 'root'];
    if (!region || !before) return;
    const tiles: BoardBounds[] = [];
    for (const id of targets.images || []) {
      const card = cards.get(id);
      if (card) tiles.push({ x: card.x, y: card.y, width: BOARD_IMAGE_SIZE, height: BOARD_IMAGE_SIZE });
    }
    const ids = new Set(targets.folders);
    tiles.push(...groups.filter(group => ids.has(group.id)));
    const bounds = previewBounds(region);
    const right = region.clientWidth - bounds.width;
    const top = Math.max(0, (region.querySelector('.selection-similar')?.getBoundingClientRect().bottom ?? bounds.top) - bounds.top);
    const bottom = bounds.bottom - (region.querySelector('.staging-intake')?.getBoundingClientRect().top ?? bounds.bottom);
    const offsetY = bottom - top;
    const visible = { x: before.x - right / (2 * before.zoom), y: before.y - offsetY / (2 * before.zoom), zoom: before.zoom };
    const next = revealTiles(tiles, visible, bounds.width, region.clientHeight - bottom - top, undo);
    if (!next) return;
    frame({ x: next.x + right / (2 * next.zoom), y: next.y + offsetY / (2 * next.zoom), zoom: next.zoom });
    setAction({ label: 'Back to previous view', run: () => { frame(before); setAction(undefined); } });
  });

  // Consume each successful Undo once, after storage refresh. Never replay it on remount.
  const seen = React.useRef(restoredTiles);
  React.useEffect(() => {
    setAction(undefined);
  }, [scopeId, busy, reviewing]);
  React.useEffect(() => {
    if (seen.current === restoredTiles) return;
    seen.current = restoredTiles;
    if (!restoredTiles || reviewing) return;
    const scopes = new Set<Scope>();
    for (const id of restoredTiles.images || []) {
      const image = images.get(id);
      if (image && (image.categoryId !== null || image.rootOnBoard !== false)) scopes.add(image.categoryId);
    }
    for (const id of restoredTiles.folders || []) {
      const folder = categories.find(f => f.id === id);
      if (folder) scopes.add(folderParentId(folder, categories));
    }
    if (scopes.has(scopeId)) show(restoredTiles, true);
    else if (scopes.size === 1) {
      const [target] = scopes;
      const name = categories.find(f => f.id === target)?.name || 'Staging';
      setAction({ label: 'Show in ' + name, run: async () => {
        await navigate(target);
        show(restoredTiles, false, target);
      } });
    }
  }, [restoredTiles, reviewing, scopeId, categories, images, show]);
  return { action, show };
}
