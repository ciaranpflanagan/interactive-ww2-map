import { useEffect, useId, useRef, useState } from 'react';
import { isFiltered, NO_FILTERS, SIDES, STATUSES, type Filters } from '../filters';

interface Props { filters: Filters; onChange: (f: Filters) => void; kinds: string[]; shown: number; total: number; noSide: number }

const toggle = <T extends string>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export default function FilterPanel({ filters, onChange, kinds, shown, total, noSide }: Props) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const toggleBtn = useRef<HTMLButtonElement>(null);
  // Dismiss like a popover: tap/click outside, Esc (focus returns to the opener) or keyboard focus moving out.
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); toggleBtn.current?.focus(); } };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', esc); };
  }, [open]);
  const n = filters.kind.length + filters.side.length + filters.status.length;
  return (
    <div className="filters" ref={root} onBlur={(e) => { const to = e.relatedTarget as Node | null; if (open && to && !e.currentTarget.contains(to)) setOpen(false); }}>
      <button ref={toggleBtn} className="link filters-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        Filters{n ? ` (${n})` : ''}
      </button>
      <span className="filters-count" role="status" data-testid="filter-count">
        {isFiltered(filters) ? `${shown} of ${total} events match` : `${total} events`}
      </span>
      {open && (
        <div id={id} className="filters-panel" role="group" aria-label="Filter events" data-testid="filters-panel">
          <fieldset><legend>Kind</legend>
            {kinds.map((k) => (
              <label key={k}><input type="checkbox" checked={filters.kind.includes(k)} onChange={() => onChange({ ...filters, kind: toggle(filters.kind, k) })} /> {k}</label>
            ))}
          </fieldset>
          <fieldset><legend>Side</legend>
            {SIDES.map((s) => (
              <label key={s}><input type="checkbox" checked={filters.side.includes(s)} onChange={() => onChange({ ...filters, side: toggle(filters.side, s) })} /> {s}</label>
            ))}
            <p className="filters-note" data-testid="side-note">Only events whose participants give a side can match. {noSide} event{noSide === 1 ? ' has' : 's have'} no side and {noSide === 1 ? 'is' : 'are'} hidden while a side is chosen.</p>
          </fieldset>
          <fieldset><legend>Review status</legend>
            {STATUSES.map((s) => (
              <label key={s}><input type="checkbox" checked={filters.status.includes(s)} onChange={() => onChange({ ...filters, status: toggle(filters.status, s) })} /> {s}</label>
            ))}
          </fieldset>
          <button className="link" disabled={!isFiltered(filters)} onClick={() => onChange(NO_FILTERS)}>Clear filters</button>
        </div>
      )}
    </div>
  );
}
