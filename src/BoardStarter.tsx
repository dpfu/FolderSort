import { PreviewIssues } from './PreviewChecks';
import * as React from 'react';
import { Images, Image as ImageIcon, Minus, Plus, MousePointer2 } from 'lucide-react';
import { motion, useIsPresent, useReducedMotion } from 'framer-motion';
import { clampBatch, MAX_RANDOM_BATCH } from './useRootIntake';
import { useThumbnailUrls } from './useThumbnailUrls';
import type { ImageThumbnailCache } from './imageThumbnails';
import type { CollectionView } from './ImageChoices';
import './board-starter.css';

export function BatchCountPicker({ count, available, onChange, compact = false }: {
  count: number; available: number; onChange: (count: number) => void; compact?: boolean;
}) {
  const value = clampBatch(count, available), max = Math.min(MAX_RANDOM_BATCH, available);
  return <div className={`batch-count${compact ? ' is-compact' : ''}`} role="group" aria-label="Random image batch size">
    <button type="button" aria-label="Fewer random images" disabled={value <= 1} onClick={() => onChange(value - 1)}><Minus size={14} /></button>
    <input aria-label="Number of random images" type="number" min={1} max={max} value={value}
      onChange={event => onChange(clampBatch(event.currentTarget.valueAsNumber, available))} />
    <button type="button" aria-label="More random images" disabled={value >= max} onClick={() => onChange(value + 1)}><Plus size={14} /></button>
  </div>;
}

export default function BoardStarter({ count, available, previewIds, thumbnails, busy, onCount, onStart, onBrowse, onDismiss }: {
  count: number; available: number; previewIds: string[]; thumbnails: ImageThumbnailCache; busy: boolean;
  onCount: (count: number) => void; onStart: () => void; onBrowse: (view: CollectionView) => void; onDismiss: () => void;
}) {
  const reduce = useReducedMotion();
  const present = useIsPresent();
  useThumbnailUrls(thumbnails, previewIds);
  const urls = previewIds.map(id => thumbnails.urls.get(id));
  const amount = clampBatch(count, available);
  return <motion.div className="board-starter" role="region" aria-label="Start sorting"
    aria-hidden={!present} style={!present ? { pointerEvents: 'none' } : undefined}
    initial={reduce ? false : { opacity: 0, x: '-50%', y: '-50%' }}
    animate={{ opacity: 1, x: '-50%', y: '-50%' }} exit={{ opacity: 0 }} transition={{ duration: reduce ? 0 : .12 }}
    onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onDismiss(); } }}>
    <h2>How would you like to start?</h2>
    <p>Use <strong>Add images</strong> on Staging to switch at any time.</p>
    <PreviewIssues compact />
    <div className="board-starter__paths">
      <form onSubmit={event => { event.preventDefault(); if (!busy && present) onStart(); }}>
        <button type="submit" disabled={busy} autoFocus aria-label="Random sample">
          <span className="board-starter__fan" aria-hidden="true">
            {urls.slice(0, amount).map((src, index, cards) => <span key={index} style={{ '--fan-offset': index - (cards.length - 1) / 2 } as React.CSSProperties}>
              {src ? <img src={src} alt="" draggable={false} /> : <ImageIcon size={22} />}
            </span>)}
            {amount > urls.length && <b className="board-starter__more">+{amount - urls.length} more</b>}
          </span>
          <strong>Random sample</strong><small>Preview {amount} waiting {amount === 1 ? 'image' : 'images'}.</small>
        </button>
        <BatchCountPicker count={count} available={available} onChange={onCount} />
      </form>
      <button type="button" disabled={busy} aria-label="Choose an image" onClick={() => onBrowse('one')}>
        <span className="starter-example" aria-hidden="true">{urls[0] ? <img src={urls[0]} alt="" /> : <ImageIcon />}<MousePointer2 /></span>
        <strong>Choose an image</strong><small>Pick one example to place on the board.</small>
      </button>
      <button type="button" disabled={busy} aria-label="Browse all" onClick={() => onBrowse('all')}>
        <span className="starter-grid" aria-hidden="true">{urls.map((url, i) => url ? <img key={i} src={url} alt="" /> : <ImageIcon key={i} />)}<Images /></span>
        <strong>Browse all</strong><small>Look through the collection and choose what to add.</small>
      </button>
    </div>
    <button type="button" className="board-starter__skip" aria-label="Skip starter" disabled={busy} onClick={onDismiss}>Go straight to the board →</button>
  </motion.div>;
}
