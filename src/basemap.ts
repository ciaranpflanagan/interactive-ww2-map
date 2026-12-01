import { useCallback, useState } from 'react';

export type Basemap = 'map' | 'satellite';
export const BASEMAP_KEY = 'ww2map-basemap';

// IGN Géoplateforme orthophotos (France only, no key).
export const IGN_TILES = 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM_0_19&FORMAT=image/jpeg&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}';
// Basis: the IGN CGU (https://cartes.gouv.fr/cgu, version of 15 Oct 2024, as read by the maintainer/foreman) sets no attribution of its own;
// data falls under the licence in each dataset's metadata. The Géoplateforme CSW record IGNF_BD-ORTHO (GetRecordById) states
// "Licence Ouverte / Open License (compatible ODC-BY, CC-BY 2.0)", useLimitation "Aucune contrainte" (re-checked in the build session).
export const IGN_ATTRIBUTION = 'Imagery © <a href="https://cartes.gouv.fr/rechercher-une-donnee/dataset/IGNF_BD-ORTHO" target="_blank" rel="noopener">IGN – BD ORTHO®</a>, '
  + '<a href="https://www.etalab.gouv.fr/wp-content/uploads/2018/11/open-licence.pdf" target="_blank" rel="noopener">Licence Ouverte</a> · '
  + '<a href="https://data.geopf.fr/annexes/ressources/fiches/photographies-aeriennes-RVB/geoportail_dates_des_prises_de_vues_aeriennes-RVB.pdf" target="_blank" rel="noopener">dates of photography</a>';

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
