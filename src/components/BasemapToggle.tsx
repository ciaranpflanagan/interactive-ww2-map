import { useId } from 'react';
import { BASEMAPS, basemapOption, type Basemap } from '../basemap';

/** One native <select>: keyboard operable, announces the current choice, and gets the platform picker on phones. */
export default function BasemapToggle({ basemap, onChange }: { basemap: Basemap; onChange: (b: Basemap) => void }) {
  const id = useId();
  const current = basemapOption(basemap);
  return (
    <div className="basemap-toggle">
      <label htmlFor={id} className="basemap-label">Basemap</label>
      <select id={id} value={basemap} onChange={(e) => onChange(e.target.value as Basemap)}>
        {BASEMAPS.map((o) => <option key={o.id} value={o.id}>{o.hint ? `${o.label} (${o.hint})` : o.label}</option>)}
      </select>
      {basemap.startsWith('aerial-') && (
        <p className="basemap-note" data-testid="basemap-note">
          Mosaic of photos taken in different years within {current.label.replace('Aerial ', '')}.{current.hint ? ` ${current.hint[0].toUpperCase()}${current.hint.slice(1)}.` : ''}
        </p>
      )}
    </div>
  );
}
