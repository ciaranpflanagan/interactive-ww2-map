import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { WW2Event } from '../types';
import { searchEvents } from '../filters';

const MAX = 50;

/** ARIA 1.2 combobox with a listbox popup. Focus stays in the input; the highlighted option is named by aria-activedescendant. */
export default function Search({ events, onSelect, onUse, loading = false }: { events: WW2Event[]; onSelect: (id: string) => void; onUse?: () => void; loading?: boolean }) {
  const uid = useId();
  const listId = `${uid}-list`, optId = (i: number) => `${uid}-opt-${i}`;
  const [value, setValue] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const root = useRef<HTMLDivElement>(null);
  const results = useMemo(() => searchEvents(events, value).slice(0, MAX), [events, value]);
  const total = useMemo(() => searchEvents(events, value).length, [events, value]);
  const showList = open && value.trim() !== '';

  useEffect(() => setActive(0), [value]);
  useEffect(() => {
    const away = (e: MouseEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, []);

  const choose = (e: WW2Event) => { setValue(e.name); setOpen(false); onSelect(e.id); };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!showList) { setOpen(true); return; }
      if (results.length) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length);
    } else if (e.key === 'Enter') {
      if (showList && results[active]) { e.preventDefault(); choose(results[active]); }
    } else if (e.key === 'Escape') {
      if (showList) { e.preventDefault(); setOpen(false); } else if (value) setValue('');
    }
  };

  const message = value.trim() === '' ? '' : total === 0 && loading ? 'Searching all theatres…' : total === 0 ? 'No matching events' : `${total} matching event${total === 1 ? '' : 's'}${total > MAX ? `, showing the first ${MAX}` : ''}${loading ? ' so far, still loading other theatres' : ''}`;

  return (
    <div className="search" ref={root}>
      <label className="search-label" htmlFor={`${uid}-input`}>Search events by name</label>
      <input
        id={`${uid}-input`} className="search-input" type="text" role="combobox" autoComplete="off" spellCheck={false}
        placeholder="Search events" aria-autocomplete="list" aria-expanded={showList} aria-controls={listId}
        aria-activedescendant={showList && results[active] ? optId(active) : undefined}
        value={value} onChange={(e) => { setValue(e.target.value); setOpen(true); onUse?.(); }} onFocus={() => { setOpen(true); onUse?.(); }} onKeyDown={onKey}
      />
      <div role="status" className="search-label" data-testid="search-status">{message}</div>
      <ul id={listId} role="listbox" aria-label="Matching events" className="search-list" hidden={!showList}>
        {results.map((e, i) => (
          <li key={e.id} id={optId(i)} role="option" aria-selected={i === active} className={i === active ? 'active' : undefined}
            onMouseDown={(ev) => ev.preventDefault()} onClick={() => choose(e)} onMouseMove={() => setActive(i)}>
            <span>{e.name}</span> <span className="search-kind">{e.kind}</span>
          </li>
        ))}
        {showList && total === 0 && <li className="search-empty" role="presentation">{message}</li>}
      </ul>
    </div>
  );
}
