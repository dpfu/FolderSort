import { useAsyncTask } from './useAsyncTask';
import * as React from 'react';
import { Check, Folder, LayoutDashboard, Plus, Search, X } from 'lucide-react';
import { categoryColor, categoryCounts } from './categoryTree';
import type { LibraryCategory, LibraryImage } from './libraryStore';
import Modal from './Modal';
import { folderLabelProblem } from './folderLabel';

type Props = { categories: LibraryCategory[]; images: LibraryImage[]; selected: LibraryImage[]; busy: boolean;
  onChoose: (id: string | null) => Promise<void>; onClose: () => void; onCreate?: (name: string) => Promise<void> };

export function StashPickerContent({ categories, images, selected, busy, onChoose, onClose, onCreate }: Props) {
  const [search, setSearch] = React.useState('');
  const [name, setName] = React.useState('');
  const nameProblem = folderLabelProblem(name), nameErrorId = React.useId();
  const { task, running: pending, state: { error } } = useAsyncTask();
  const counts = React.useMemo(() => categoryCounts(images, categories), [images, categories]);
  const query = search.trim().toLocaleLowerCase();
  const showRoot = !query || 'staging root unsorted images'.includes(query);
  const matches = categories.filter(stash => stash.name.toLocaleLowerCase().includes(query));
  const choose = async (action: () => Promise<void>) => {
    if (busy) return; const ticket = task.begin(); if (!ticket) return;
    try { await action(); if (task.complete(ticket)) onClose(); }
    catch (cause) { task.fail(ticket, cause instanceof Error ? cause.message : 'Could not move images.'); }
  };
  return <div className="stash-picker__content">
    <header><div><h2>Move to folder</h2><p>{selected.length.toLocaleString()} {selected.length === 1 ? 'image' : 'images'} selected</p></div><button type="button" aria-label="Close folder chooser" onClick={onClose}><X size={20} /></button></header>
    <label className="stash-picker__search"><Search size={17} /><input data-modal-autofocus type="search" aria-label="Find folders" placeholder="Find a folder…" value={search} onChange={event => setSearch(event.target.value)} /></label>
    <div className="stash-picker__list">
      {showRoot && <button type="button" disabled={busy || pending} onClick={() => void choose(() => onChoose(null))}><LayoutDashboard size={18} /><span>Staging<small>Working board · removes folder assignment</small></span><b>{images.filter(image => image.categoryId === null && image.rootOnBoard !== false).length}</b></button>}
      {matches.map(stash => <button key={stash.id} type="button" aria-label={`Move ${selected.length === 1 ? selected[0]?.path : `${selected.length} images`} to ${stash.name}`} disabled={busy || pending} onClick={() => void choose(() => onChoose(stash.id))} style={{ '--stash-color': categoryColor(stash.name) } as React.CSSProperties}>
        <Folder size={18} /><span>{stash.name.split('/').at(-1)}{stash.name.includes('/') && <small>{stash.name}</small>}</span><b title="Including subfolders">{counts.get(stash.id) || 0}</b>{selected.length > 0 && selected.every(image => image.categoryId === stash.id) && <Check size={16} />}
      </button>)}
      {!showRoot && !matches.length ? <p role="status">No folders match “{search.trim()}”.</p> : !categories.length && !query && <p>No folders yet.</p>}
    </div>
    {onCreate && <form onSubmit={event => { event.preventDefault(); if (name.trim()) void choose(() => onCreate(name.trim())); }}><input aria-label="New folder name" aria-invalid={!!nameProblem} aria-describedby={nameProblem ? nameErrorId : undefined} placeholder="Or create a folder…" value={name} onChange={event => setName(event.target.value)} disabled={busy || pending} /><button type="submit" disabled={busy || pending || !name.trim() || !!nameProblem}><Plus size={17} />Create folder</button></form>}
    {nameProblem && <p role="alert" id={nameErrorId}>{nameProblem}</p>}
    {error && <p role="alert">{error}</p>}
  </div>;
}

export default function StashPicker(props: Props) {
  return <Modal label="Move to folder" className="stash-picker" onClose={props.onClose}><StashPickerContent {...props} /></Modal>;
}
