import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { Cite, EventImage } from '../types';

/**
 * Thumbnail widths upload.wikimedia.org serves; any other width returns HTTP 400
 * ("Use thumbnail sizes listed on https://w.wiki/GHai"). Each was requested for a real file and returned 200.
 */
export const THUMB_WIDTHS = [250, 330, 500, 960, 1280, 1920] as const;
export const HERO_WIDTH = 960;
export const GALLERY_WIDTH = 330;
export const LIGHTBOX_WIDTH = 1280;

/** Smallest allowed width that is at least `width` (the largest allowed one if `width` exceeds them all). */
export function snapWidth(width: number): number {
  return THUMB_WIDTHS.find((w) => w >= width) ?? THUMB_WIDTHS[THUMB_WIDTHS.length - 1];
}

/** Commons thumbnail URL at (the nearest allowed width above) `width`. Accepts an original (/commons/a/ab/F.jpg) or a /thumb/ URL. */
export function thumbUrl(src: string, requested: number): string {
  const width = snapWidth(requested);
  const u = new URL(src);
  const m = u.pathname.match(/^(\/wikipedia\/commons)\/thumb\/(.+?)\/(?:\d+px-)?[^/]+$/);
  if (m) { u.pathname = u.pathname.replace(/\/\d+px-([^/]+)$/, `/${width}px-$1`); return u.toString(); }
  const o = u.pathname.match(/^(\/wikipedia\/commons)\/([0-9a-f]\/[0-9a-f]{2})\/([^/]+)$/);
  if (!o) return src;
  const name = o[3];
  const png = /\.(svg|tiff?)$/i.test(name) ? '.png' : '';
  u.pathname = `${o[1]}/thumb/${o[2]}/${name}/${width}px-${name}${png}`;
  return u.toString();
}

function CreditLine({ im }: { im: EventImage }) {
  return (
    <p className="img-credit">
      {im.credit} · {im.license} · <a href={im.filePage} target="_blank" rel="noreferrer">Source</a>
    </p>
  );
}

function Frame({ im, width, eager, onOpen }: { im: EventImage; width: number; eager?: boolean; onOpen: (el: HTMLElement) => void }) {
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <button type="button" className="img-frame" aria-label={`Enlarge image: ${im.alt}`} onClick={(e) => onOpen(e.currentTarget)}>
      <img src={thumbUrl(im.src, width)} alt={im.alt} loading={eager ? 'eager' : 'lazy'} decoding="async" onError={() => setFailed(true)} />
    </button>
  );
}

export function Figure({ im, hero, marks, onOpen }: { im: EventImage; hero?: boolean; marks: (c: Cite[]) => ReactNode; onOpen: (im: EventImage, el: HTMLElement) => void }) {
  return (
    <figure className={hero ? 'img-hero' : 'img-thumb'} data-testid={hero ? 'hero-image' : 'gallery-image'}>
      <Frame im={im} width={hero ? HERO_WIDTH : GALLERY_WIDTH} onOpen={(el) => onOpen(im, el)} />
      <figcaption>
        {im.caption}{marks(im.cite)}
        <CreditLine im={im} />
      </figcaption>
    </figure>
  );
}

export function Lightbox({ im, opener, onClose }: { im: EventImage; opener: HTMLElement | null; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    d?.querySelector<HTMLElement>('.lightbox-close')?.focus(); // native modal: Esc closes, background inert; Tab is held on the only control
    return () => { d?.close(); opener?.focus(); };
  }, [opener]);
  return (
    <dialog ref={ref} className="lightbox" aria-label={im.alt} onClose={onClose}
      onKeyDown={(e) => { if (e.key === 'Tab') { e.preventDefault(); ref.current?.querySelector<HTMLElement>('.lightbox-close')?.focus(); } }}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}>
      <button type="button" className="lightbox-close" aria-label="Close image" onClick={onClose}>×</button>
      {!failed && <img src={thumbUrl(im.src, LIGHTBOX_WIDTH)} alt={im.alt} onError={() => setFailed(true)} />}
      <p>{im.caption}</p>
      <CreditLine im={im} />
    </dialog>
  );
}
