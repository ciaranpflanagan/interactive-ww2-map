import { useCallback, useState } from 'react';

export type Basemap = 'map' | 'ocean' | 'satellite' | 'aerial-1950' | 'aerial-1965' | 'aerial-1980';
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

// GEBCO ocean bathymetry (shaded relief of the GEBCO Grid) via GEBCO's public WMS, no key.
// Terms, read from https://www.gebco.net/data-products/gridded-bathymetry/terms-of-use in the build session: "The GEBCO Grid is placed in the
// public domain and may be used free of charge"; users must acknowledge the source and must not suggest official status or endorsement
// by GEBCO, the IHO or the IOC; the grid "should NOT be used for navigation or for any other purpose involving safety at sea".
// The WMS page (https://www.gebco.net/data-products/gebco-web-services/web-map-service) and the service's GetCapabilities ask that web use
// acknowledge it in the form "Imagery reproduced from the GEBCO_2026 Grid, GEBCO Compilation Group (2026) GEBCO 2026 Grid
// (doi:10.5285/4f68d5c7-45eb-f999-e063-7086abc036fa)". No rate limit is stated. The 'LATEST' layers move to a newer grid when GEBCO releases one.
const GEBCO_DOI = 'https://doi.org/10.5285/4f68d5c7-45eb-f999-e063-7086abc036fa';
export const GEBCO_WMS = 'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=GEBCO_LATEST&STYLES=&FORMAT=image/png&TRANSPARENT=false&SRS=EPSG:3857&WIDTH=256&HEIGHT=256&BBOX={bbox-epsg-3857}';
const GEBCO_ATTRIBUTION = `Imagery reproduced from the GEBCO_2026 Grid, ${link('https://www.gebco.net/', 'GEBCO Compilation Group')} (2026) ${link(GEBCO_DOI, 'GEBCO 2026 Grid (doi:10.5285/4f68d5c7-45eb-f999-e063-7086abc036fa)')} · not for navigation`;

export const BASEMAPS: BasemapOption[] = [
  { id: 'map', label: 'Map' },
  { id: 'ocean', label: 'Ocean (GEBCO)', hint: 'seabed relief', imagery: { tiles: GEBCO_WMS, minzoom: 0, maxzoom: 9, attribution: GEBCO_ATTRIBUTION } },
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

function read(): Basemap | null {
  try {
    const v = localStorage.getItem(BASEMAP_KEY);
    return BASEMAPS.some((b) => b.id === v) ? (v as Basemap) : null;
  } catch { return null; }
}

/** The basemap a theatre opens on when the reader has not chosen one: the ocean relief for the ocean theatres (Atlantic, Pacific), the plain map elsewhere. */
export const defaultBasemap = (theatre: string): Basemap => (theatre === 'atlantic' || theatre === 'pacific' ? 'ocean' : 'map');

/** `override` (from a deep link) wins for this visit only: it is never written to the stored preference.
 *  Returns null until the reader (or a link, or a stored preference) has chosen, so the caller can apply a per-theatre default. */
export function useBasemap(override?: Basemap): [Basemap | null, (b: Basemap) => void] {
  const [basemap, setState] = useState<Basemap | null>(() => override ?? read());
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
