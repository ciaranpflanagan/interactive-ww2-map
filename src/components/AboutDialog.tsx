import { useEffect, useRef, useState } from 'react';
import Collapsible from './Collapsible';
import type { Source } from '../types';

export default function AboutDialog({ sources, counts, onClose }: { sources: Record<string, Source>; counts: Record<string, number>; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  const [registerOpen, setRegisterOpen] = useState(false);
  const register = Object.values(sources).sort((a, b) => a.title.localeCompare(b.title));
  return (
    <dialog ref={ref} className="about" onClose={onClose} aria-label="Sources and method">
      <button className="close" onClick={() => ref.current?.close()} aria-label="Close">×</button>
      <h2>Sources &amp; method</h2>
      <p>
        Every date, place, figure and description on this map carries a citation. Records start life <em>unreviewed</em>{" "}
        (imported from Wikidata or drafted by a research agent), are <em>agent-checked</em> when an independent agent has
        confirmed each citation supports its claim, and become <em>approved</em> only after the maintainer reviews them.
        Where reputable sources disagree, figures are shown as ranges and marked disputed.
      </p>
      <p>
        Current status: {counts.approved ?? 0} approved, {counts['agent-checked'] ?? 0} agent-checked, {counts.unreviewed ?? 0} unreviewed.
        All data is open: <a href="https://github.com/ciaranpflanagan/interactive-ww2-map/tree/main/data" target="_blank" rel="noreferrer">browse it on GitHub</a>.
      </p>
      <Collapsible id="source-register" title="Source register" count={register.length} open={registerOpen}
        onToggle={() => setRegisterOpen(!registerOpen)}>
        <ul className="sources">
          {register.map((s) => (
            <li key={s.id}>
              {s.url ? <a href={s.url} target="_blank" rel="noreferrer">{s.title}</a> : s.title}
              {s.author && <>, {s.author}</>}{s.year && <> ({s.year})</>}
              <span className="muted">. {s.type}; {s.license}</span>
            </li>
          ))}
        </ul>
      </Collapsible>
      <h3>How locations are drawn</h3>
      <p className="small">
        <strong>Precise</strong> shapes (solid lines) are drawn from a cited map or source. <strong>Approximate</strong> shapes
        (dashed lines, lighter fill) are placed by hand from a described location. A <strong>representative</strong> point
        stands in for a whole event or area. Arrowheads mark the direction of an axis of advance. Each record cites its location.
      </p>
      <h3>Map</h3>
      <p className="small">Basemap by OpenFreeMap. Map data © OpenMapTiles, © OpenStreetMap contributors. The basemap shows present-day geography.</p>
      <p className="small">
        The Ocean basemap is shaded relief of the GEBCO_2026 Grid, served by the <a href="https://www.gebco.net/data-products/gebco-web-services/web-map-service" target="_blank" rel="noopener">GEBCO web map service</a>:
        “Imagery reproduced from the GEBCO_2026 Grid, GEBCO Compilation Group (2026) GEBCO 2026 Grid (doi:10.5285/4f68d5c7-45eb-f999-e063-7086abc036fa)”.
        GEBCO places the grid in the public domain under its <a href="https://www.gebco.net/data-products/gridded-bathymetry/terms-of-use" target="_blank" rel="noopener">terms of use</a>;
        this site is not endorsed by GEBCO, the IHO or the IOC, and the imagery must not be used for navigation or safety at sea.
        It is the default basemap for the Atlantic theatre unless you choose another.
      </p>
    </dialog>
  );
}
