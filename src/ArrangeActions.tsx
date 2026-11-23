import { ChevronDown, LayoutGrid } from 'lucide-react';
import ActionMenu from './ActionMenu';
import { MenuItem } from './UiActions';
import type { Arrangement } from './boardArrangement';

export default function ArrangeActions({ busy, onArrange }: { busy: boolean; onArrange: (mode: Arrangement) => void }) {
  return <ActionMenu label="Arrange" className="workspace-arrange" align="left" floating
    trigger={<><LayoutGrid size={18} aria-hidden="true" /><span className="workspace-arrange__label">Arrange</span><ChevronDown className="workspace-arrange__chevron" size={13} aria-hidden="true" /></>}>
    <MenuItem icon="arrangeRow" label="Row" aria-label="Arrange in a row" disabled={busy} onClick={() => onArrange('row')} />
    <MenuItem icon="arrangeColumn" label="Column" aria-label="Arrange in a column" disabled={busy} onClick={() => onArrange('column')} />
    <MenuItem icon="arrangeCollage" label="Collage" aria-label="Arrange as collage" disabled={busy} onClick={() => onArrange('collage')} />
  </ActionMenu>;
}
