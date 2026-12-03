import { THEATRES } from '../theatres';

const name = (id: string) => THEATRES.find((t) => t.id === id)?.label ?? 'other events';

/** Visible while theatre files are being fetched. Renders nothing otherwise, so it never shifts the layout. */
export default function DataLoading({ theatres }: { theatres: string[] }) {
  return (
    <div className="data-loading" role="status" aria-live="polite" data-testid="data-loading" hidden={theatres.length === 0}>
      {theatres.length > 0 && (<><span className="map-loading-spinner" aria-hidden="true" /><span>Loading {theatres.length > 1 ? `${theatres.length} theatres` : name(theatres[0])}…</span></>)}
    </div>
  );
}
