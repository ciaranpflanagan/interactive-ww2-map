import type { Basemap } from '../basemap';

const OPTIONS: { value: Basemap; label: string }[] = [{ value: 'map', label: 'Map' }, { value: 'satellite', label: 'Satellite' }];

export default function BasemapToggle({ basemap, onChange }: { basemap: Basemap; onChange: (b: Basemap) => void }) {
  return (
    <div className="basemap-toggle" role="group" aria-label="Basemap">
      {OPTIONS.map((o) => (
        <button key={o.value} type="button" aria-pressed={basemap === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
      ))}
    </div>
  );
}
