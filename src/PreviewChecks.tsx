import * as React from 'react';
import { decodeImage } from './decodeImage';
import { getImageBlob, saveImageMetadata, type LibraryImage } from './imageStore';
import './preview-checks.css';

const Issues = React.createContext<LibraryImage[]>([]);

/** Check originals independently of CLIP and the visible thumbnail window.
 * Cache only successes locally. Retry failures on the next project visit. */
export function PreviewChecks({ images, children }: { images: LibraryImage[]; children: React.ReactNode }) {
  const checked = React.useRef(new Set<string>());
  const [failed, setFailed] = React.useState(new Set<string>());
  const membership = images.map(image => image.id).join(',');
  React.useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const run = async () => {
      const pending = images.filter(image => !image.previewChecked && !checked.current.has(image.id));
      for (let i = 0; i < pending.length; i += 32) {
        const successes: Array<{ id: string; previewChecked: true }> = [];
        const failures: string[] = [];
        for (const { id } of pending.slice(i, i + 32)) {
          if (signal.aborted) return;
          try {
            const blob = await getImageBlob(id);
            if (signal.aborted) return;
            if (!blob) throw new Error('Original unavailable');
            const decoded = await decodeImage(blob, signal);
            decoded.release();
            successes.push({ id, previewChecked: true });
          } catch {
            if (signal.aborted) return;
            failures.push(id);
          }
        }
        if (signal.aborted) return;
        for (const { id } of successes) checked.current.add(id);
        for (const id of failures) checked.current.add(id);
        if (failures.length) setFailed(previous => new Set([...previous, ...failures]));
        // A failed cache write only means rechecking after reload.
        if (successes.length) await saveImageMetadata(pending[i].projectId, successes).catch(() => {});
      }
    };
    void run();
    return () => controller.abort();
  }, [membership]);
  const issues = React.useMemo(() => images.filter(image => failed.has(image.id)), [images, failed]);
  return <Issues.Provider value={issues}>{children}</Issues.Provider>;
}

export function PreviewIssues({ compact = false }: { compact?: boolean }) {
  const images = React.useContext(Issues);
  if (!images.length) return null;
  const count = <span aria-live="polite">{images.length.toLocaleString()} {images.length === 1 ? 'preview' : 'previews'} unavailable</span>;
  if (compact) return <p className="preview-issues__count">{count}. See the project for file names.</p>;
  return <details className="preview-issues">
    <summary>{count}</summary>
    <p>These files are included in the project total. This browser could not display them. Check the originals before removing anything.</p>
    <ul>{images.map(image => <li key={image.id}>{image.path}</li>)}</ul>
  </details>;
}
