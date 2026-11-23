import * as React from 'react';
import { actionIcons, type ActionIcon } from './UiActions';

/** All action disclosures share dismissal, keyboard and focus behaviour. */
export default function ActionMenu({ label, icon = 'more', trigger, className = '', children, align = 'right', onOpenChange, autoOpenRequest, floating = false }: {
  label: string; icon?: ActionIcon; trigger?: React.ReactNode; className?: string; children: React.ReactNode;
  align?: 'left' | 'right'; onOpenChange?: (open: boolean) => void; autoOpenRequest?: string;
  /** Escape a zoomed canvas while retaining the menu's native DOM/keyboard order. */
  floating?: boolean;
}) {
  const ref = React.useRef<HTMLDetailsElement>(null);
  const panel = React.useRef<HTMLDivElement>(null);
  const [open, setOpen] = React.useState(false);
  const Icon = actionIcons[icon];
  const close = () => { if (ref.current) ref.current.open = false; ref.current?.querySelector('summary')?.focus({ preventScroll: true }); };
  React.useLayoutEffect(() => {
    const node = panel.current, summary = ref.current?.querySelector('summary');
    if (!floating || !open || !node || !summary || !node.showPopover) return;
    // Native popovers escape transformed ancestors without changing the DOM
    // hierarchy. A clipped, scaled menu otherwise makes Safari scroll the
    // board to reveal its Rename button before the editor can even open.
    node.setAttribute('popover', 'manual'); node.showPopover();
    const place = () => {
      const anchor = summary.getBoundingClientRect(), box = node.getBoundingClientRect(), margin = 8;
      const x = align === 'left' ? anchor.left : anchor.right - box.width;
      const below = anchor.bottom + 7, above = anchor.top - box.height - 7;
      node.style.left = Math.max(margin, Math.min(innerWidth - box.width - margin, x)) + 'px';
      node.style.top = Math.max(margin, Math.min(innerHeight - box.height - margin, below + box.height <= innerHeight - margin ? below : above)) + 'px';
    };
    place(); const observer = new ResizeObserver(place); observer.observe(node);
    window.addEventListener('resize', place); window.addEventListener('scroll', place, true);
    return () => {
      observer.disconnect(); window.removeEventListener('resize', place); window.removeEventListener('scroll', place, true);
      if (node.matches(':popover-open')) node.hidePopover();
      node.removeAttribute('popover'); node.style.removeProperty('left'); node.style.removeProperty('top');
    };
  }, [floating, open, align]);
  React.useLayoutEffect(() => {
    const menu = ref.current;
    // Replacing a submenu removes its initiating button. Keep keyboard focus
    // inside the disclosure so Escape and the next Tab still work.
    if (menu?.open && !menu.contains(document.activeElement)) {
      menu.querySelector<HTMLElement>('[data-menu-autofocus], .action-menu__panel button')?.focus({ preventScroll: true });
    }
  }, [open, children]);
  React.useEffect(() => { if (autoOpenRequest && ref.current) ref.current.open = true; }, [autoOpenRequest]);
  React.useEffect(() => {
    if (!open) return;
    const dismiss = (event: PointerEvent) => {
      if (ref.current?.open && event.target instanceof Node && !ref.current.contains(event.target)) ref.current.open = false;
    };
    document.addEventListener('pointerdown', dismiss);
    return () => document.removeEventListener('pointerdown', dismiss);
  }, [open]);
  return <details ref={ref} className={`action-menu action-menu--${align} ${className}`}
    onToggle={event => { if (event.target !== event.currentTarget) return; const next = event.currentTarget.open; setOpen(next); onOpenChange?.(next); }}
    onKeyDown={event => {
      if (event.key === 'Escape' && ref.current?.open) { event.preventDefault(); event.stopPropagation(); close(); }
      if (event.key === 'Tab') requestAnimationFrame(() => {
        if (ref.current?.open && !ref.current.contains(document.activeElement)) ref.current.open = false;
      });
    }} onClick={event => { if (event.target instanceof Element && event.target.closest('[data-close-menu]')) close(); }}>
    <summary role="button" aria-label={label} title={label} aria-expanded={open}>{trigger || <Icon size={20} aria-hidden="true" />}</summary>
    <div ref={panel} className="action-menu__panel" role="group" aria-label={`${label} actions`}>{children}</div>
  </details>;
}
