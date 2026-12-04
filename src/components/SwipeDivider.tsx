import { useRef } from 'react';

interface Props { pos: number; onChange: (pos: number) => void; thenLabel: string; nowLabel: string; thenAttribution: string }

const clamp = (n: number) => Math.min(100, Math.max(0, n));
const STEP = 2;

/** The draggable divider of "Then and now". A WAI-ARIA slider: arrow keys move it, Home and End go to the edges.
 *  Also shows what each side is, and the "then" imagery's credit (the main map's attribution control only knows its own layers). */
export default function SwipeDivider({ pos, onChange, thenLabel, nowLabel, thenAttribution }: Props) {
  const bar = useRef<HTMLDivElement>(null);
  const fromPointer = (clientX: number) => {
    const r = bar.current!.parentElement!.getBoundingClientRect();
    onChange(clamp(((clientX - r.left) / r.width) * 100));
  };
  const onKey = (e: React.KeyboardEvent) => {
    const step = e.shiftKey ? STEP * 5 : STEP;
    const next = e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? pos - step : e.key === 'ArrowRight' || e.key === 'ArrowUp' ? pos + step
      : e.key === 'Home' ? 0 : e.key === 'End' ? 100 : null;
    if (next === null) return;
    e.preventDefault();
    onChange(clamp(next));
  };
  return (
    <>
      <div
        ref={bar} className="swipe-bar" data-testid="swipe-divider" role="slider" tabIndex={0} style={{ left: `${pos}%` }}
        aria-label="Then and now divider" aria-orientation="horizontal" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pos)}
        aria-valuetext={`${Math.round(pos)}% ${thenLabel}, ${100 - Math.round(pos)}% ${nowLabel}`}
        onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); fromPointer(e.clientX); }}
        onPointerMove={(e) => { if (e.currentTarget.hasPointerCapture(e.pointerId)) fromPointer(e.clientX); }}
        onKeyDown={onKey}
      ><span className="swipe-grip" aria-hidden="true">⇆</span></div>
      <span className="swipe-tag swipe-tag-then" aria-hidden="true">Then: {thenLabel}</span>
      <span className="swipe-tag swipe-tag-now" aria-hidden="true">Now: {nowLabel}</span>
      <p className="swipe-attrib" data-testid="swipe-attrib" dangerouslySetInnerHTML={{ __html: thenAttribution }} />
    </>
  );
}
