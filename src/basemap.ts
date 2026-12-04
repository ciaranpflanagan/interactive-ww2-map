import { useCallback, useState } from 'react';

export type Basemap = 'map' | 'satellite' | 'aerial-1950' | 'aerial-1965' | 'aerial-1980';
export const BASEMAP_KEY = 'ww2map-basemap';

export interface BasemapOption {
  id: Basemap;
  label: string;
  /** Short note shown beside the option, in the control. */
  hint?: string;
  /** Raster imagery drawn under the vector style's labels. Absent for the plain map. */
  imagery?: { tiles: string; maxzoom: number; minzoom: number; attribution: string };
}

// All imagery is IGN Géoplateforme (France only, no key, public WMTS on data.geopf.fr).
// Licence basis, read from each dataset's Géoplateforme CSW record (GetRecordById) in the build session:
//  - IGNF_BD-ORTHO: "Licence Ouverte / Open License (compatible ODC-BY, CC-BY 2.0)", useLimitation "Aucune contrainte".
//  - IGNF_BD-ORTHO-HISTO ("BD ORTHO® Historique", the three historical layers share this record): same licence, same useLimitation.
// The IGN CGU (https://cartes.gouv.fr/cgu, version of 15 Oct 2024, as read by the maintainer/foreman) sets no attribution of its own.
const wmts = (layer: string, style: string, matrixSet: string, format: string) =>
  `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${layer}&STYLE=${style}&TILEMATRIXSET=${matrixSet}&FORMAT=${format}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;
const link = (href: string, text: string) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
const LICENCE = link('https://www.etalab.gouv.fr/wp-content/uploads/2018/11/open-licence.pdf', 'Licence Ouverte');
const MODERN = link('https://cartes.gouv.fr/rechercher-une-donnee/dataset/IGNF_BD-ORTHO', 'IGN – BD ORTHO®');
const HISTO = link('https://cartes.gouv.fr/rechercher-une-donnee/dataset/IGNF_BD-ORTHO-HISTO', 'IGN – BD ORTHO® Historique');
const histo = (period: string, extra = '') => `Aerial imagery ${period} © ${HISTO}, ${LICENCE} · a mosaic of photographs taken in different years within ${period}${extra}`;

export const BASEMAPS: BasemapOption[] = [
  { id: 'map', label: 'Map' },
  {
    id: 'satellite', label: 'Satellite (today)',
    imagery: {
      tiles: wmts('ORTHOIMAGERY.ORTHOPHOTOS', 'normal', 'PM_0_19', 'image/jpeg'), minzoom: 0, maxzoom: 19,
      attribution: `Imagery © ${MODERN}, ${LICENCE} · ${link('https://data.geopf.fr/annexes/ressources/fiches/photographies-aeriennes-RVB/geoportail_dates_des_prises_de_vues_aeriennes-RVB.pdf', 'dates of photography')}`,
    },
  },
  {
    id: 'aerial-1950', label: 'Aerial 1950–65', hint: 'nearest to 1944: 1950s',
    imagery: { tiles: wmts('ORTHOIMAGERY.ORTHOPHOTOS.1950-1965', 'BDORTHOHISTORIQUE', 'PM_0_18', 'image/png'), minzoom: 0, maxzoom: 18, attribution: histo('1950–65') },
  },
  {
    id: 'aerial-1965', label: 'Aerial 1965–80',
    imagery: {
      tiles: wmts('ORTHOIMAGERY.ORTHOPHOTOS.1965-1980', 'BDORTHOHISTORIQUE', 'PM_3_18', 'image/png'), minzoom: 3, maxzoom: 18,
      attribution: histo('1965–80', ` (${link('https://data.geopf.fr/annexes/ressources/fiches/photographies-aeriennes-1965-1980/dates_des_prises_de_vues_aeriennes-1965-1980.pdf', 'dates of photography')})`),
    },
  },
  {
    id: 'aerial-1980', label: 'Aerial 1980–95',
    imagery: { tiles: wmts('ORTHOIMAGERY.ORTHOPHOTOS.1980-1995', 'BDORTHOHISTORIQUE', 'PM_3_18', 'image/png'), minzoom: 3, maxzoom: 18, attribution: histo('1980–95') },
  },
];

export const basemapOption = (id: Basemap): BasemapOption => BASEMAPS.find((b) => b.id === id) ?? BASEMAPS[0];

function read(): Basemap {
  try {
    const v = localStorage.getItem(BASEMAP_KEY);
    return BASEMAPS.some((b) => b.id === v) ? (v as Basemap) : 'map';
  } catch { return 'map'; }
}

/** `override` (from a deep link) wins for this visit only: it is never written to the stored preference. */
export function useBasemap(override?: Basemap): [Basemap, (b: Basemap) => void] {
  const [basemap, setState] = useState<Basemap>(() => override ?? read());
  const set = useCallback((b: Basemap) => {
    setState(b);
    try { localStorage.setItem(BASEMAP_KEY, b); } catch { /* private mode */ }
  }, []);
  return [basemap, set];
}

// "Then and now": the swipe compares a historical aerial layer (left of the divider) with the modern map (right).
export const THEN_OPTIONS = BASEMAPS.filter((b) => b.id.startsWith('aerial-'));
export const NOW_OPTIONS = BASEMAPS.filter((b) => !b.id.startsWith('aerial-'));
export const isThen = (id: string | null | undefined): id is Basemap => THEN_OPTIONS.some((b) => b.id === id);
/** IGN imagery covers metropolitan France only. A rough bounding box (west, south, east, north), including Corsica; a gate for the control, not a border. */
export const FRANCE_BBOX: [number, number, number, number] = [-5.5, 41.3, 9.7, 51.2];
export const inFrance = (lon: number, lat: number) => lon >= FRANCE_BBOX[0] && lon <= FRANCE_BBOX[2] && lat >= FRANCE_BBOX[1] && lat <= FRANCE_BBOX[3];
export interface Swipe { then: Basemap; pos: number } // pos: divider position, percent of the map width
export const DEFAULT_SWIPE_POS = 50;
