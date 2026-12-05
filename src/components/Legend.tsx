import { useId, useState } from 'react';

/** Compact, collapsible key to the map's shapes. Swatches use the same tokens as the map layers; the panel behind is opaque enough for imagery. */
export default function Legend({ shifted }: { shifted: boolean }) {
  const id = useId();
  const [open, setOpen] = useState(() => window.matchMedia('(min-width: 641px)').matches);
  return (
    <div className={`legend${shifted ? ' legend-shifted' : ''}`} data-testid="legend">
      <button className="legend-toggle" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        Legend <span className="chevron" aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <ul id={id} className="legend-list">
          <li><Swatch><rect x="3" y="4" width="22" height="14" className="lg-fill" /><rect x="3" y="4" width="22" height="14" className="lg-stroke" fill="none" /></Swatch>Area, drawn from a cited map or source</li>
          <li><Swatch><rect x="3" y="4" width="22" height="14" className="lg-fill lg-fill-light" /><rect x="3" y="4" width="22" height="14" className="lg-stroke" fill="none" strokeDasharray="4 3" /></Swatch>Area, approximate (dashed, lighter)</li>
          <li><Swatch><rect x="3" y="4" width="22" height="14" className="lg-timed" /></Swatch>Area that applies only for a time: shown while the timeline is inside its dates</li>
          <li><Swatch><line x1="2" y1="11" x2="18" y2="11" className="lg-stroke" /><path d="M16 5 L26 11 L16 17 Z" className="lg-arrow" /></Swatch>Axis of advance, drawn from a cited map</li>
          <li><Swatch><line x1="2" y1="11" x2="18" y2="11" className="lg-stroke" strokeDasharray="4 3" /><path d="M16 5 L26 11 L16 17 Z" className="lg-arrow" /></Swatch>Axis of advance, approximate (dashed)</li>
          <li><Swatch><circle cx="14" cy="11" r="5" className="lg-point" /></Swatch>Point: one place standing in for the event</li>
        </ul>
      )}
    </div>
  );
}

const Swatch = ({ children }: { children: React.ReactNode }) => (
  <svg className="lg-swatch" viewBox="0 0 28 22" width="28" height="22" aria-hidden="true" focusable="false">{children}</svg>
);
