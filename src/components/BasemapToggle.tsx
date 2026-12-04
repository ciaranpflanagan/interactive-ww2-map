import { useId } from 'react';
import { BASEMAPS, DEFAULT_SWIPE_POS, NOW_OPTIONS, THEN_OPTIONS, basemapOption, type Basemap, type Swipe } from '../basemap';

interface Props {
  basemap: Basemap;
  onChange: (b: Basemap) => void;
  swipe: Swipe | null;
  onSwipe: (s: Swipe | null) => void;
  /** Whether the map is looking at a place the historical imagery covers (France, for now). */
  hasImagery: boolean;
}

const label = (o: { label: string; hint?: string }) => (o.hint ? `${o.label} (${o.hint})` : o.label);

/** Native <select>s: keyboard operable, announce the current choice, and get the platform picker on phones.
 *  "Then and now" turns the single basemap choice into a pair: the aerial layer on the left, the modern map on the right. */
export default function BasemapToggle({ basemap, onChange, swipe, onSwipe, hasImagery }: Props) {
  const id = useId();
  const current = basemapOption(swipe ? swipe.then : basemap);
  const blocked = !swipe && !hasImagery;
  return (
    <div className="basemap-toggle">
      {swipe ? (
        <>
          <label htmlFor={`${id}-now`} className="basemap-label">Now layer (right of the divider)</label>
          <select id={`${id}-now`} value={basemap} onChange={(e) => onChange(e.target.value as Basemap)}>
            {NOW_OPTIONS.map((o) => <option key={o.id} value={o.id}>Now: {o.label}</option>)}
          </select>
          <label htmlFor={`${id}-then`} className="basemap-label">Then layer (left of the divider)</label>
          <select id={`${id}-then`} value={swipe.then} onChange={(e) => onSwipe({ ...swipe, then: e.target.value as Basemap })}>
            {THEN_OPTIONS.map((o) => <option key={o.id} value={o.id}>Then: {label(o)}</option>)}
          </select>
        </>
      ) : (
        <>
          <label htmlFor={id} className="basemap-label">Basemap</label>
          <select id={id} value={basemap} onChange={(e) => onChange(e.target.value as Basemap)}>
            {BASEMAPS.map((o) => <option key={o.id} value={o.id}>{label(o)}</option>)}
          </select>
        </>
      )}
      <button
        type="button" className="swipe-toggle" aria-pressed={!!swipe} disabled={blocked} aria-describedby={blocked ? `${id}-why` : undefined}
        onClick={() => onSwipe(swipe ? null : { then: THEN_OPTIONS[0].id, pos: DEFAULT_SWIPE_POS })}
      >Then and now</button>
      {blocked && <p className="basemap-note" id={`${id}-why`} data-testid="swipe-why">Then and now needs historical imagery, which is available in France only for now. Move the map to France to use it.</p>}
      {(swipe || basemap.startsWith('aerial-')) && current.id.startsWith('aerial-') && (
        <p className="basemap-note" data-testid="basemap-note">
          Mosaic of photos taken in different years within {current.label.replace('Aerial ', '')}.{current.hint ? ` ${current.hint[0].toUpperCase()}${current.hint.slice(1)}.` : ''}
        </p>
      )}
    </div>
  );
}
