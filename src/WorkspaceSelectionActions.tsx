import { ActionButton } from './UiActions';
import ArrangeActions from './ArrangeActions';
import type { Arrangement } from './boardArrangement';

/** Selection swaps actions in one reserved slot; navigation and utilities stay put. */
export default function WorkspaceSelectionActions({ count, folders, selectMode, busy, dragging, onSelectMode, onDeselect, onMove, onCreate, removal, onShowSelection, onArrange }: {
  count: number; folders: number; selectMode: boolean; busy: boolean; dragging: boolean;
  onSelectMode: () => void; onDeselect: () => void; onMove: () => void; onCreate: () => void;
  removal?: { label: string; onRemove: () => void };
  onShowSelection?: () => void;
  onArrange?: (mode: Arrangement) => void;
}) {
  const selected = count > 0;
  const images = count - folders;
  const summary = folders ? [images && `${images} ${images === 1 ? 'image' : 'images'}`,
    `${folders} ${folders === 1 ? 'folder' : 'folders'}`].filter(Boolean).join(', ') : `${count.toLocaleString()} selected`;
  const countLabel = <>{count.toLocaleString()}<span className="workspace-selection__suffix"> selected</span></>;
  const createLabel = selected ? `Create folder with ${count.toLocaleString()} ${count === 1 ? 'image' : 'images'}` : 'Create folder';
  return <div className={`workspace-selection${selected ? ' is-selected' : ''}`} role="group" aria-label={folders ? 'Board selection' : 'Image actions'}>
    {selected ? <>
      {onShowSelection ? <button type="button" className="workspace-selection__count" title={'Show selection / ' + summary}
        aria-label="Show selection" disabled={busy || dragging} onClick={onShowSelection}>{countLabel}</button>
        : <span className="workspace-selection__count" title={summary}>{countLabel}</span>}
      <span className="srOnly" role="status">{summary}</span>
      {folders > 0 && selectMode && <ActionButton icon="selected" label="Finish selecting" className="workspace-selection__select" disabled={busy || dragging} onClick={onSelectMode}><span className="workspace-action-label">Done</span></ActionButton>}
      {!folders && <ActionButton key="move" icon="moveToStash" label="Move to folder…" className="workspace-selection__move" disabled={busy || dragging} onClick={onMove}>
        <span className="workspace-action-label workspace-action-full">Move to folder…</span><span className="workspace-action-label workspace-action-short">Move…</span>
      </ActionButton>}
    </> : <ActionButton key="select" icon={selectMode ? 'selected' : 'select'} label="Select multiple images and folders" className="workspace-selection__select"
      title="Select images and folders by tapping or dragging a box" aria-pressed={selectMode} disabled={busy || dragging} onClick={onSelectMode}>
      <span className="workspace-action-label">Select</span>
    </ActionButton>}
    {selected && onArrange && <ArrangeActions busy={busy || dragging} onArrange={onArrange} />}
    {!folders && <ActionButton key="create" icon="createStash" label={createLabel} className="workspace-selection__create"
      disabled={busy || dragging} onClick={onCreate}>
      <span className="workspace-action-label">New folder</span>
    </ActionButton>}
    {selected && !folders && removal && <ActionButton key="remove" icon="removeImage" label={removal.label} title={`${removal.label} — Return to the unsorted waiting queue`}
      className="workspace-selection__remove" disabled={busy || dragging} onClick={removal.onRemove}>
      <span className="workspace-action-label workspace-action-full">{removal.label}</span><span className="workspace-action-label workspace-action-short">Remove</span>
    </ActionButton>}
    {selected && <ActionButton key="deselect" icon="close" label={folders ? 'Deselect items' : 'Deselect images'} disabled={dragging} onClick={onDeselect} />}
  </div>;
}
