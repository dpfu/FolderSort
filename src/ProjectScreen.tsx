import { version } from '../package.json';
import { PreviewIssues } from './PreviewChecks';
import { useAsyncTask } from './useAsyncTask';
import * as React from 'react';
import { Download, Folder, FolderInput, FolderOpen, GalleryVerticalEnd, ImagePlus, LayoutDashboard, Pencil, Plus, Upload, Save, CircleHelp, ChevronRight } from 'lucide-react';
import ActionMenu from './ActionMenu';
import ExportActions, { StashExportActions } from './ExportActions';
import ProjectSettings from './ProjectSettings';
import Modal from './Modal';
import EmptyStashAction from './EmptyStashAction';
import { categoryColor, categoryCounts, categoryDepth, emptyStashIds } from './categoryTree';
import type { LibraryCategory, LibraryImage, LibraryProject } from './libraryStore';
import './project-screen.css';
import { folderLabelProblem } from './folderLabel';

type Props = {
  project?: LibraryProject; images: LibraryImage[]; categories: LibraryCategory[];
  clipEnabled: boolean; busy: boolean; progress: string; message: string; error: string; canFolder: boolean;
  onOpen: () => void; onOpenStash: (id: string) => void; onBrowse: () => void; onAddFiles: () => void; onAddFolder: () => void;
  onDrop: (transfer: DataTransfer) => void; onClip: (enabled: boolean) => void;
  onRename: () => void; onRenameStash: (id: string, name: string) => Promise<void>;
  onDeleteEmptyStash: (id: string) => Promise<void>;
  onMoveFolder: (id: string) => void;
  onCreateStash: (name: string, parentId: string | null) => Promise<void>;
  onCreateProject: (name: string) => Promise<boolean>; onImportZip: () => void; onImportFolder: () => void;
  onSorted: (format: 'zip' | 'folder') => void; onBackup: (format: 'zip' | 'folder') => void;
  importedCount: number; onShowImported: () => void;
};

/** Project contents, entry points and administration. Sorting belongs to the board. */
export default function ProjectScreen(props: Props) {
  const [dragging, setDragging] = React.useState(false);
  const [newName, setNewName] = React.useState('');
  const [stashName, setStashName] = React.useState(''), [parentId, setParentId] = React.useState('');
  const nameProblem = folderLabelProblem(stashName), nameErrorId = React.useId();
  const [renaming, setRenaming] = React.useState<LibraryCategory>();
  const [renameName, setRenameName] = React.useState(''), [renameError, setRenameError] = React.useState('');
  const { task: renameTask, running: renamingBusy } = useAsyncTask();
  const renameInput = React.useRef<HTMLInputElement>(null);
  React.useEffect(() => { if (renameError && !renamingBusy && !props.busy) renameInput.current?.focus({ preventScroll: true }); }, [renameError, renamingBusy, props.busy]);
  const counts = React.useMemo(() => categoryCounts(props.images, props.categories), [props.images, props.categories]);
  const emptyIds = React.useMemo(() => emptyStashIds(props.images, props.categories), [props.images, props.categories]);
  const assigned = props.images.filter(image => !!image.categoryId).length;
  const total = props.images.length;
  const recovered = props.images.filter(image => image.originalPath !== undefined);
  const renameStash = (stash: LibraryCategory) => {
    setRenameName(stash.name.split('/').at(-1)!); setRenameError(''); setRenaming(stash);
  };
  return <main className="project-screen">
    <header className="project-screen__heading">
      <div><h1>{props.project?.name || 'Folder Sort'}</h1><p>{props.project ? 'Stored in this browser' : 'Add an image folder to start a project.'}</p></div>
      {props.project && <button type="button" className="project-screen__rename" aria-label="Rename project" title="Rename project" disabled={props.busy} onClick={props.onRename}><Pencil size={18} /></button>}
    </header>
    {props.error && <p className="project-screen__error" role="alert">{props.error}</p>}
    {props.busy ? <p className="project-screen__status" role="status">{props.progress || 'Saving…'}</p> : props.message && <p className="project-screen__status" role="status">{props.message}</p>}
    {props.project && <>
      <div className="project-screen__counts" aria-label="Project contents">
        <span><strong>{total.toLocaleString()}</strong> {total === 1 ? 'image' : 'images'}</span>
        <span><strong>{(total - assigned).toLocaleString()}</strong> unsorted</span>
        <span><strong>{props.categories.length.toLocaleString()}</strong> {props.categories.length === 1 ? 'folder' : 'folders'}</span>
      </div>
      <PreviewIssues />
      {recovered.length > 0 && <details className="project-screen__status">
        <summary>View renamed files — {recovered.length} {recovered.length === 1 ? 'duplicate path' : 'duplicate paths'} in this project</summary>
        <p>Folder Sort kept each original. The assignments CSV preserves the original paths. Save a new project file to keep these names.</p>
        {recovered.map(image => <div key={image.id} style={{ overflowWrap: 'anywhere' }}>{image.originalPath} → {image.path}</div>)}
      </details>}
      <div className="project-screen__entry">
        <button type="button" className="library-button" aria-label="Open sorting workspace" disabled={props.busy || !total} onClick={props.onOpen}><LayoutDashboard size={18} />Open board</button>
        <button type="button" className="library-button library-button--quiet" aria-label="Explore project images" disabled={props.busy || !total} onClick={props.onBrowse}><GalleryVerticalEnd size={18} />Browse images</button>
        <button type="button" className="library-button library-button--quiet" title="Download a .sortboard file to reopen in Folder Sort" disabled={props.busy} onClick={() => props.onBackup('zip')}><Save size={18} />Download project copy</button>
        <ActionMenu floating label="Export project" className="project-export" trigger={<><Download size={18} /><span>Export</span></>}>
          <ExportActions projectName={props.project.name} images={props.images} categories={props.categories} busy={props.busy} canFolder={props.canFolder} onSorted={props.onSorted} />
        </ActionMenu>
      </div>
      {props.importedCount > 0 && <div className="project-screen__imported"><ImagePlus size={17} aria-hidden="true" /><span>{props.importedCount.toLocaleString()} {props.importedCount === 1 ? 'image' : 'images'} in the last import</span><button type="button" className="library-link-button" disabled={props.busy} onClick={props.onShowImported}>Show imported images<ChevronRight size={15} /></button></div>}
    </>}
    <section className={`project-intake${dragging ? ' is-dragging' : ''}`} aria-label="Add images"
      onDragEnter={event => { event.preventDefault(); setDragging(true); }}
      onDragOver={event => { event.preventDefault(); event.dataTransfer.dropEffect = 'copy'; setDragging(true); }}
      onDragLeave={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) setDragging(false); }}
      onDrop={event => { event.preventDefault(); setDragging(false); if (!props.busy) props.onDrop(event.dataTransfer); }}>
      <ImagePlus size={24} aria-hidden="true" /><div><h2>{total ? 'Add images' : 'Drop an image folder here'}</h2><p>{total ? 'Drop a folder here, or choose files.' : 'Keep its subfolders, or start with every image unsorted.'}</p></div>
      <div className="project-intake__actions"><button type="button" className="library-button library-button--quiet" disabled={props.busy} onClick={props.onAddFiles}><Plus size={17} />Add files</button><button type="button" className="library-button library-button--quiet" disabled={props.busy} onClick={props.onAddFolder}><FolderOpen size={17} />Add folder</button></div>
      <small>PNG · JPEG · GIF · WebP · AVIF · SVG</small>
    </section>
    {props.project && <ProjectSettings enabled={props.clipEnabled} busy={props.busy} onChange={props.onClip} />}
    {props.project && <details className="project-stashes"><summary><Folder size={17} />Folders <span>{props.categories.length}</span></summary>
      <section className="project-stashes__body" aria-label="Folders">
        <div className="project-stashes__tools"><h2>Folders</h2><ActionMenu label="Export folder structure" icon="export"><StashExportActions projectName={props.project.name} categories={props.categories} images={props.images} busy={props.busy} /></ActionMenu></div>
        <form onSubmit={event => { event.preventDefault(); if (stashName.trim()) void props.onCreateStash(stashName.trim(), parentId || null).then(() => { setStashName(''); setParentId(''); }).catch(() => {}); }}>
          <select aria-label="Parent folder" disabled={props.busy} value={parentId} onChange={event => setParentId(event.target.value)}><option value="">Staging</option>{props.categories.map(stash => <option key={stash.id} value={stash.id}>{stash.name}</option>)}</select>
          <input aria-label="New folder name" aria-invalid={!!nameProblem} aria-describedby={nameProblem ? nameErrorId : undefined} placeholder="Folder name" value={stashName} disabled={props.busy} onChange={event => setStashName(event.target.value)} />
          <button type="submit" className="library-button library-button--quiet" disabled={props.busy || !stashName.trim() || !!nameProblem}><Plus size={17} />Create folder</button>
        </form>
        {nameProblem && <p role="alert" id={nameErrorId}>{nameProblem}</p>}
        {props.categories.length > 0 && <div className="project-stashes__list">{props.categories.map(stash => <div key={stash.id} className="project-stashes__row" style={{ '--category-depth': Math.min(5, categoryDepth(stash.name)), '--category-color': categoryColor(stash.name) } as React.CSSProperties}>
          <button type="button" className="project-stashes__open" disabled={props.busy} aria-label={`Open folder ${stash.name}`} onClick={() => props.onOpenStash(stash.id)}><Folder size={16} /><span className="project-stashes__name">{stash.name}</span><span className="project-stashes__count" title="Including subfolders">{counts.get(stash.id) || 0}</span><ChevronRight size={15} /></button>
          <ActionMenu label={`Folder actions for ${stash.name}`}><button type="button" className="action-menu__item" data-close-menu disabled={props.busy} onClick={() => renameStash(stash)}><Pencil size={16} /><span>Rename</span></button>
            <button type="button" className="action-menu__item" data-close-menu disabled={props.busy} onClick={() => props.onMoveFolder(stash.id)}><FolderInput size={16} /><span>Move folder…</span></button>
            <EmptyStashAction name={stash.name} empty={emptyIds.has(stash.id)} busy={props.busy} onDelete={() => props.onDeleteEmptyStash(stash.id)} />
          </ActionMenu>
        </div>)}</div>}
      </section>
    </details>}
    <details className="library-project-management project-management" open={!total}>
      <summary><FolderInput size={17} />Project management</summary><section aria-label="Project management">
        <form onSubmit={event => { event.preventDefault(); void props.onCreateProject(newName).then(saved => { if (saved) setNewName(''); }); }}>
          <input aria-label="New project name" placeholder="Project name" value={newName} disabled={props.busy} onChange={event => setNewName(event.target.value)} />
          <button type="submit" className="library-button library-button--quiet" disabled={props.busy}><Plus size={17} />New project</button>
        </form>
        <div className="project-management__restore"><button type="button" className="library-link-button" title="Open a .sortboard file or an existing project backup ZIP" disabled={props.busy} onClick={props.onImportZip}><Upload size={17} />Open project</button><button type="button" className="library-link-button" disabled={props.busy} onClick={props.onImportFolder}><FolderInput size={17} />Open project folder</button>
          {props.project && props.canFolder && <button type="button" className="library-link-button" disabled={props.busy} onClick={() => props.onBackup('folder')}><Save size={17} />Save project to folder</button>}</div>
      </section>
    </details>
    <details className="project-help"><summary><CircleHelp size={17} />Help</summary><section aria-label="How Folder Sort works">
      <p><strong>Folder Sort {version}</strong></p>
      <p>Bring unsorted images onto Staging to compare them, then move them into folders. Remove from staging returns images to the waiting queue. Folders can contain images and subfolders.</p>
      <p>Hold one image over another to create a folder, or select images and choose New folder. Use Move to folder to choose an existing destination.</p>
      <p>Changes are saved in this browser. Download project copy creates a .sortboard file with your images, folders, board positions, views and shortcuts. Open project restores it; existing project backup ZIPs also work. Export saves original images in matching folders, plus a CSV.</p>
    </section></details>
    {renaming && <Modal label="Rename folder" className="project-stash-rename" onClose={() => { if (!renamingBusy) setRenaming(undefined); }}>
      <form onSubmit={event => {
        event.preventDefault(); if (props.busy || renamingBusy || !renameName.trim()) return;
        const ticket = renameTask.begin(); if (!ticket) return; setRenameError('');
        void props.onRenameStash(renaming.id, renameName.trim()).then(() => { if (renameTask.complete(ticket)) setRenaming(undefined); }).catch(cause => { if (renameTask.fail(ticket, cause)) setRenameError(cause instanceof Error ? cause.message : 'Could not rename folder.'); });
      }}><h2>Rename folder</h2><label>Name<input ref={renameInput} data-modal-autofocus aria-label="Folder name" aria-invalid={!!renameError} aria-describedby={renameError ? 'project-stash-rename-error' : undefined} value={renameName} disabled={props.busy || renamingBusy} onChange={event => { setRenameName(event.target.value); setRenameError(folderLabelProblem(event.target.value) || ''); }} /></label>
        {renameError && <p id="project-stash-rename-error" role="alert">{renameError}</p>}<div><button type="button" disabled={renamingBusy} onClick={() => setRenaming(undefined)}>Cancel</button><button type="submit" disabled={props.busy || renamingBusy || !renameName.trim() || !!folderLabelProblem(renameName)}>Save</button></div></form>
    </Modal>}
  </main>;
}
