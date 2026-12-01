import { useCallback, useState } from 'react';

export type Basemap = 'map' | 'satellite';
export const BASEMAP_KEY = 'ww2map-basemap';

// IGN Géoplateforme orthophotos (France only, no key).
export const IGN_TILES = 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM_0_19&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';
// UNCONFIRMED: the terms (https://cartes.gouv.fr/cgu) could not be fetched in the build session. The maintainer must confirm the required wording.
export const IGN_ATTRIBUTION = '© IGN';

function read(): Basemap {
  try { return localStorage.getItem(BASEMAP_KEY) === 'satellite' ? 'satellite' : 'map'; } catch { return 'map'; }
}

export function useBasemap(): [Basemap, (b: Basemap) => void] {
  const [basemap, setState] = useState<Basemap>(read);
  const set = useCallback((b: Basemap) => {
    setState(b);
    try { localStorage.setItem(BASEMAP_KEY, b); } catch { /* private mode */ }
  }, []);
  return [basemap, set];
}
