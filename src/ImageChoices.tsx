import * as React from 'react';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { useThumbnails, type ImageThumbnailCache } from './imageThumbnails';
import type { LibraryImage } from './libraryStore';
import Modal from './Modal';
import './image-choices.css';

export type CollectionView = 'one' | 'all';
type Shared = {
  images: LibraryImage[];
  thumbnails: ImageThumbnailCache;
  busy: boolean;
  onClose: () => void;
};
type Choices = Shared & {
  title: string;
  hint: string;
  destination: string;
  selected: ReadonlySet<string>;
  onToggle: (id: string) => void;
  onAccept: () => void;
  collection?: boolean;
  blocked?: boolean;
};

const pageSize = 48;
const waiting = (image: LibraryImage) => image.categoryId === null && image.rootOnBoard === false;

export function ImageChoices({ title, hint, destination, images, thumbnails, busy, selected, onToggle, onAccept, onClose, collection, blocked }: Choices) {
  const [query, setQuery] = React.useState('');
  const [page, setPage] = React.useState(0);
  const search = query.trim().toLowerCase();
  const results = React.useMemo(() => search ? images.filter(image => image.path.toLowerCase().includes(search)) : images, [images, search]);
  const last = Math.max(0, Math.ceil(results.length / pageSize) - 1);
  const current = Math.min(page, last);
  const visible = results.slice(current * pageSize, (current + 1) * pageSize);
  useThumbnails(thumbnails, visible.map(image => image.id));
  const grid = React.useRef<HTMLDivElement>(null);
  React.useLayoutEffect(() => { if (grid.current) grid.current.scrollTop = 0; }, [current, search]);

  return <Modal label={title} className="image-choices" onClose={onClose}>
    <h2>{title}</h2><p>{hint}</p>
    {collection && <div className="image-choices__search">
      <input type="search" aria-label="Find images" placeholder="Find images by filename" value={query}
        onChange={event => { setQuery(event.target.value); setPage(0); }} />
      {last > 0 && <>
        <button type="button" aria-label="Previous page" disabled={!current} onClick={() => setPage(current - 1)}><ChevronLeft size={17} /></button>
        <span>{current + 1} / {last + 1}</span>
        <button type="button" aria-label="Next page" disabled={current === last} onClick={() => setPage(current + 1)}><ChevronRight size={17} /></button>
      </>}
    </div>}
    <div ref={grid} className="image-choices__grid">
      {!visible.length && <span>No matching images</span>}
      {visible.map(image => {
        const url = thumbnails.urls.get(image.id);
        const location = collection && !waiting(image) ? image.categoryId ? 'In folder' : 'On Staging' : '';
        const checked = selected.has(image.id);
        return <button key={image.id} type="button" aria-pressed={checked} disabled={busy || !!location}
          title={image.path} onClick={() => onToggle(image.id)}>
          {url ? <img src={url} alt="" draggable={false} /> : <span>{thumbnails.failed.has(image.id) ? 'No preview' : 'Loading…'}</span>}
          <span>{image.path}</span>
          {location && <b>{location}</b>}
          {checked && <Check size={19} aria-hidden="true" />}
        </button>;
      })}
    </div>
    <div className="image-choices__actions">
      <button type="button" onClick={onClose}>{collection ? 'Cancel' : 'Back to board'}</button>
      <button type="button" disabled={blocked || busy || !selected.size} onClick={onAccept}>Add {selected.size} to {destination}</button>
    </div>
  </Modal>;
}

export function CollectionPicker({ view, images, onAdd, ...props }: Shared & {
  view: CollectionView; onAdd: (ids: string[]) => void;
}) {
  const [selection, setSelection] = React.useState<string[]>([]);
  const single = view === 'one';
  const available = React.useMemo(() => images.filter(waiting), [images]);
  const eligible = new Set(available.map(image => image.id));
  const selected = new Set(selection.filter(id => eligible.has(id)));
  return <ImageChoices {...props} collection title={single ? 'Choose an image' : 'Browse all'}
    hint={single ? 'Choose one waiting image. You can ask for similar images on the board.' :
      'Select waiting images to add. Images already on Staging or in folders stay in place.'}
    images={single ? available : images} selected={selected} destination="Staging"
    onToggle={id => setSelection(selected.has(id) ? selection.filter(item => item !== id) : single ? [id] : [...selection, id])}
    onAccept={() => onAdd([...selected])} />;
}
