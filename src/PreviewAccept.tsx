import * as React from 'react';
import { createPortal } from 'react-dom';
import { LoaderCircle, Plus } from 'lucide-react';
import { ImageChoices } from './ImageChoices';
import type { ImageThumbnailCache } from './imageThumbnails';
import type { LibraryImage } from './libraryStore';
import type { BoardMove } from './useImageIntake';
import { needsReview } from './previewView';

type Props = {
  previews: React.RefObject<HTMLElement>;
  pane: React.RefObject<HTMLElement>;
  images: Map<string, LibraryImage>;
  thumbnails: ImageThumbnailCache;
  moves: BoardMove[];
  retained: BoardMove[];
  destination: string;
  busy: boolean;
  loading?: boolean;
  placement?: boolean;
  blocked?: boolean;
  adding: boolean;
  className: string;
  onToggle: (id: string) => void;
  onAccept: () => void;
};

/** The review list edits the board's draft, including any previous exclusions. */
export default function PreviewAccept({ previews, pane, images, thumbnails, moves, retained, destination,
  busy, loading, adding, placement, blocked, className, onToggle, onAccept }: Props) {
  const [review, setReview] = React.useState(false);
  const [crowded, setCrowded] = React.useState(false);
  const check = () => !!previews.current && !!pane.current && needsReview(previews.current, pane.current);
  React.useLayoutEffect(() => {
    const root = previews.current, region = pane.current;
    if (!root || !region || review || !moves.length) return;
    let frame = 0;
    const measure = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => setCrowded(check()));
    };
    setCrowded(check());
    const observer = new ResizeObserver(measure);
    observer.observe(region);
    root.addEventListener('load', measure, true);
    window.addEventListener('scroll', measure, true);
    measure();
    return () => {
      observer.disconnect();
      root.removeEventListener('load', measure, true);
      window.removeEventListener('scroll', measure, true);
      cancelAnimationFrame(frame);
    };
  }, [moves, review]);
  const disabled = busy || adding || !!loading;
  const label = loading ? 'Finding…' : !moves.length ? 'No suggestions' :
    crowded ? 'Review ' + moves.length : placement ? 'Place ' + retained.length + ' here' : 'Add ' + retained.length;
  return <>
    <button type="button" className={className} disabled={blocked || disabled || !moves.length || (!crowded && !retained.length)}
      title={label + ' / ' + destination}
      onClick={() => { if (crowded || check()) setReview(true); else onAccept(); }}>
      {loading || adding ? <LoaderCircle size={16} className="is-spinning" /> : !crowded && <Plus size={17} />}{label}
    </button>
    {review && createPortal(<ImageChoices title="Review images" blocked={blocked}
      hint={blocked ? 'Overlap. Go back to move the group or uncheck the overlapping images.' : 'Uncheck to skip an image for this batch only.'}
      images={moves.flatMap(move => images.get(move.id) || [])} thumbnails={thumbnails}
      destination={destination} selected={new Set(retained.map(move => move.id))} busy={disabled}
      onClose={() => setReview(false)} onToggle={onToggle} onAccept={() => { setReview(false); onAccept(); }} />, document.body)}
  </>;
}
