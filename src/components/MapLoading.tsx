/** Placeholder for the map area while the MapLibre chunk loads. Fills the same box as the map, so nothing shifts when it arrives. */
export default function MapLoading() {
  return (
    <div className="map map-loading" data-testid="map-loading" role="status" aria-live="polite">
      <span className="map-loading-spinner" aria-hidden="true" />
      <span>Loading map…</span>
    </div>
  );
}
