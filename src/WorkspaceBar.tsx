import { version } from '../package.json';
import FolderRenameDialog from './FolderRenameDialog';
import * as React from 'react';
import { ChevronDown, ChevronRight, CircleHelp, Download, Folder, LayoutDashboard, Pencil, SlidersHorizontal } from 'lucide-react';
import ActionMenu from './ActionMenu';
import MenuBar from './MenuBar';
import { ActionButton, MenuItem } from './UiActions';
import UndoControl, { type UndoView } from './UndoControl';
import ContentIndexBadge from './ContentIndexBadge';
import WorkspaceSelectionActions from './WorkspaceSelectionActions';
import EmptyStashAction from './EmptyStashAction';
import { MIN_BOARD_ZOOM } from './stashView';
import type { LibraryCategory } from './libraryStore';
import type { Arrangement } from './boardArrangement';

type Props = {
  projectName: string; current?: LibraryCategory; breadcrumbs: LibraryCategory[]; parent?: LibraryCategory;
  folderTitle?: React.ReactNode;
  selectedCount: number; folderCount: number; selectMode: boolean;
  busy: boolean; dragging: boolean; zoom: number; undo?: UndoView;
  clipEnabled: boolean; takeOutHover: string | null;
  status: string; error: string; exportActions: React.ReactNode;
  onBack: () => void; onSettings: () => void; onNavigate: (id: string | null) => void; onDeselect: () => void;
  onMove: () => void;
  removal?: { label: string; onRemove: () => void };
  onSelectMode: () => void; onCreate: () => void;
  onShowSelection?: () => void;
  onArrange?: (mode: Arrangement) => void;
  onInspect: () => void; onZoom: (zoom: number) => void;
  onFit: () => void; onRename: (id: string, name: string) => Promise<void>;
  currentEmpty: boolean; onDelete: (id: string) => Promise<void>;
  onMoveFolder: (id: string) => void; onSave: () => void;
};

function BoardZoomControls({ zoom, dragging, onZoom, onFit, includeFit = true }: Pick<Props, 'zoom' | 'dragging' | 'onZoom' | 'onFit'> & { includeFit?: boolean }) {
  return <>
    <div className="workspace-zoom" role="group" aria-label="Board zoom">
      <ActionButton icon="zoomOut" label="Zoom out" disabled={dragging || zoom <= MIN_BOARD_ZOOM}
        onClick={() => onZoom(Math.max(MIN_BOARD_ZOOM, Math.round((zoom - .15) * 100) / 100))} />
      <span>{Math.round(zoom * 100)}%</span>
      <ActionButton icon="add" label="Zoom in" disabled={dragging || zoom >= 2}
        onClick={() => onZoom(Math.min(2, Math.round((zoom + .15) * 100) / 100))} />
    </div>
    {includeFit && <MenuItem icon="fit" label="Fit board" disabled={dragging} onClick={onFit} />}
  </>;
}

export default function WorkspaceBar(props: Props) {
  const [page, setPage] = React.useState<'main' | 'view' | 'export' | 'help'>('main');
  const [rename, setRename] = React.useState(false);
  const selected = props.selectedCount > 0;
  React.useEffect(() => { if (props.error) setPage('main'); }, [props.error]);
  const disabled = props.busy || props.dragging;
  const titles = { main: 'Board actions', view: 'Board view', export: 'Export project', help: 'Help' };
  const subpage = (next: typeof page, icon: React.ReactNode, label: string) => <button type="button" className="action-menu__page-button" onClick={() => setPage(next)}>{icon}<span>{label}</span><ChevronRight size={15} /></button>;
  return <>
    <MenuBar label="Board menu bar" leading={<ActionButton className="workspace-project" title={`Back to project · ${props.projectName}`} icon="back" label="Back to project" onClick={props.onBack}><span>{props.projectName}</span></ActionButton>}
      context={<nav className="workspace-location" aria-label="Folder navigation">
        <button type="button" title="Staging · Working board and top-level folders" className={`workspace-crumb${!props.current ? ' is-current' : ''}${props.takeOutHover === 'root' ? ' is-stash-exit-target' : ''}`}
          aria-label={props.current && !props.parent ? 'Back to Staging' : 'Go to Staging'} aria-current={!props.current ? 'page' : undefined}
          data-folder-destination="root" data-stash-parent={props.current ? 'root' : undefined} onClick={() => props.onNavigate(null)}>
          <span data-current-location={!props.current ? '' : undefined}>Staging</span>
        </button>
        {props.breadcrumbs.filter(stash => stash.id !== props.current?.id).map(stash => <span className={`workspace-ancestor${stash.id === props.parent?.id ? ' is-parent' : ''}`} key={stash.id}>
          <span className="workspace-location__separator" aria-hidden="true">/</span>
          <button type="button" className={`workspace-crumb${props.takeOutHover === stash.id ? ' is-stash-exit-target' : ''}`} title={stash.name}
            aria-label={stash.id === props.parent?.id ? `Back to ${stash.name}` : `Go to ${stash.name}`}
            data-folder-destination={stash.id} data-stash-parent={stash.id === props.parent?.id ? stash.id : undefined} onClick={() => props.onNavigate(stash.id)}>{stash.name.split('/').at(-1)}</button>
        </span>)}
        {props.current && <><span className="workspace-location__separator" aria-hidden="true">/</span>{props.folderTitle || <span className="workspace-current" data-current-location title={props.current.name} aria-current="page">{props.current.name.split('/').at(-1)}</span>}</>}
        {props.current && <ActionMenu label="Choose folder" align="left" className="workspace-location__menu" trigger={<ChevronDown size={15} />}>
          <p>{props.projectName}</p>
          <button type="button" className="action-menu__item" data-close-menu aria-label="Staging" title="Working board and top-level folders" onClick={() => props.onNavigate(null)}><LayoutDashboard size={18} /><span>Staging<small>Working board and top-level folders</small></span></button>
          {props.breadcrumbs.map(stash => <button key={stash.id} type="button" className="action-menu__item" data-close-menu aria-current={stash.id === props.current?.id ? 'page' : undefined} onClick={() => props.onNavigate(stash.id)}><Folder size={18} /><span>{stash.name}</span></button>)}
        </ActionMenu>}
      </nav>}
      tools={<WorkspaceSelectionActions count={props.selectedCount} folders={props.folderCount} selectMode={props.selectMode} busy={props.busy} dragging={props.dragging}
        onSelectMode={props.onSelectMode} onDeselect={props.onDeselect} onMove={props.onMove} onCreate={props.onCreate} removal={props.removal} onShowSelection={props.onShowSelection} onArrange={props.onArrange} />}>
      <div className="workspace-index-slot"><ContentIndexBadge enabled={props.clipEnabled} activeOnly onOpen={props.onSettings} /></div>
      <div className="workspace-view-controls" role="group" aria-label="Zoom and fit">
      <ActionMenu label="Board zoom" className="workspace-zoom-menu" trigger={<><span>{Math.round(props.zoom * 100)}%</span><ChevronDown size={14} /></>}>
        <BoardZoomControls {...props} includeFit={false} />
      </ActionMenu>
      <ActionButton className="workspace-fit" icon="fit" label="Fit board" disabled={props.dragging} onClick={props.onFit} />
      </div>
      <UndoControl action={props.undo} labelled />
      <ActionButton className="workspace-save" icon="save" label="Download project copy" title="Download project copy (.sortboard)" disabled={disabled} onClick={props.onSave} />
      <ActionMenu label="Export project" icon="export" className="workspace-export" trigger={<><Download size={18} /><span>Export</span></>}>
        {props.exportActions}
      </ActionMenu>
      <ActionMenu label="Board actions" autoOpenRequest={props.error} className={`workspace-actions${props.error ? ' has-error' : ''}`} onOpenChange={open => { if (!open) setPage('main'); }}>
        {page !== 'main' && <div className="action-menu__page-heading"><ActionButton data-menu-autofocus icon="back" label="Back to board actions" onClick={() => setPage('main')} /><strong>{titles[page]}</strong></div>}
        {page === 'main' && <>
          {props.error && <p className="workspace-error" role="alert">{props.error}</p>}
          {selected ? <><h3>Selection</h3>
            <MenuItem icon={props.selectMode ? 'selected' : 'select'} label="Select multiple images and folders" aria-pressed={props.selectMode} disabled={disabled} onClick={props.onSelectMode} />
            {!props.folderCount && props.selectedCount === 1 && <MenuItem icon="inspect" label="View image" disabled={disabled} onClick={props.onInspect} />}
          </> : <><h3>{props.current ? 'This folder' : 'Board'}</h3>
            {props.current && <button type="button" className="action-menu__item" data-close-menu disabled={disabled} onClick={() => { setRename(true); }}><Pencil size={18} /><span>Rename folder</span></button>}</>}
          {props.current && <><MenuItem icon="moveToStash" label="Move folder…" disabled={disabled} onClick={() => props.onMoveFolder(props.current!.id)} /><EmptyStashAction key={props.current.id} name={props.current.name} empty={props.currentEmpty} busy={disabled} onDelete={() => props.onDelete(props.current!.id)} /></>}
          <div className="workspace-mobile-actions">{subpage('view', <SlidersHorizontal size={18} />, 'Board view')}</div>
          <h3>Project</h3><div className="workspace-mobile-actions"><MenuItem icon="save" label="Download project copy" disabled={disabled} onClick={props.onSave} />{subpage('export', <Download size={18} />, 'Export project')}</div>
          <button type="button" className="action-menu__item" data-close-menu onClick={props.onSettings}><SlidersHorizontal size={18} /><span>Project settings</span></button>
          <MenuItem icon="back" label="Back to project" onClick={props.onBack} />
          <div className="workspace-index-mobile"><ContentIndexBadge enabled={props.clipEnabled} activeOnly labelled onOpen={props.onSettings} /></div>
          {subpage('help', <CircleHelp size={18} />, 'Help')}
        </>}
        {page === 'view' && <BoardZoomControls {...props} />}
        {page === 'export' && props.exportActions}
        {page === 'help' && <div className="workspace-help">
          <p><strong>Folder Sort {version}</strong></p>
          <p><b>Navigate</b> — pinch with two fingers to zoom and pan. Drag empty board space with one finger. Trackpad pinch also zooms the board. Hold Space and drag to pan with a mouse; Escape exits hand mode.</p>
          <p><b>Browse</b> — filters show project images independently of the open folder. Double-click or double-tap an image to inspect it.</p>
          <p><b>Select</b> — Command-A (macOS) or Ctrl-A (Windows/Linux) selects all images on the focused board or in the filtered browser. Shift-click selects a range in the browser. Command-click (macOS) or Ctrl-click (Windows/Linux) adds or removes individual images. On the board, Shift-click an image or folder to toggle it. Use Select to draw a box or tap individual items. Choose Done to drag a mixed selection.</p>
          <p><b>Arrange</b> — drag a selected image or folder header to move the group on this board. Row, Column and Collage keep folders intact. Undo restores every position.</p>
          <p><b>Actions</b> — right-click an image, folder or empty area for its commands. Use Menu or Shift+F10 from the keyboard. Control-click also opens the menu on macOS.</p>
          <p><b>Create a folder</b> — hold one image over another, then release. Or select images and choose New folder.</p>
          <p><b>Move images</b> — drop onto a folder, or use Move to folder. Moving to the open board puts images in that folder. Drag a folder’s top image out to move it to the current board.</p>
          <p><b>Move folders</b> — drag the header onto another folder or an ancestor breadcrumb. Or choose Move folder… in its menu. Images and subfolders stay together; Undo restores the previous location.</p>
          <p><b>Staging</b> — open Add images to preview a random sample, choose one image or browse all. Select staged images and choose Remove from staging, or drag them back into the browser. Images stay in the project.</p>
          <p><b>Follow rows</b> — each random sample starts below the last one. Drag Move sample or use its arrow keys, then confirm the placement. Pan and choose Bring sample here to start elsewhere. Escape cancels the preview.</p>
          <p><b>Find similar</b> — use + on one image or select several images and choose Find similar. Each match uses its closest example. Review crowded batches in a list. Unchecking skips an image for this batch only.</p>
          <p><b>Open a folder</b> — click its preview or image count. Use the breadcrumbs to return to its parent. You can also drop images on the parent breadcrumb to move them there.</p>
          <p>Staging is a working board for unsorted images. Add images to compare them; remove them to return them to the waiting queue. Folders contain images and subfolders.</p>
          <p><b>Overlap</b> — if related images cover existing work, choose Move below or drag the group. Choose Allow overlap to keep that exact placement.</p>
          <p><b>Show selection</b> — click the selected count to find items on this board. Undo reveals offscreen results. Use Back to previous view to return.</p>
          <p><b>Save</b> — changes save in this browser. Download project copy creates a .sortboard file you can reopen. Export produces research outputs.</p>
          <p>Undo restores recent moves, folder changes and deletions. History ends on project switch or reload.</p>
        </div>}
      </ActionMenu>
      <span className="srOnly sorting-workspace__save-state">{props.busy ? "Saving" : "Saved"}</span><span className="srOnly" role="status" aria-live="polite">{props.status}</span>
    </MenuBar>
    {rename && props.current && <FolderRenameDialog folder={props.current} busy={props.busy} onRename={props.onRename} onClose={() => setRename(false)} />}
  </>;
}
