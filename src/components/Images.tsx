import { useEffect, useRef, useState } from 'react';
import type { Cite, EventImage } from '../types';
import { CiteMarks } from './Citations';

/** Commons thumbnail URL at a given width. Accepts an original (/commons/a/ab/F.jpg) or a /thumb/ URL. */
export function thumbUrl(src: string, width: number): string {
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

export function Figure({ im, hero, index, onOpen }: { im: EventImage; hero?: boolean; index: (c: Cite) => number; onOpen: (im: EventImage, el: HTMLElement) => void }) {
  return (
    <figure className={hero ? 'img-hero' : 'img-thumb'} data-testid={hero ? 'hero-image' : 'gallery-image'}>
      <Frame im={im} width={hero ? 640 : 320} onOpen={(el) => onOpen(im, el)} />
      <figcaption>
        {im.caption}<CiteMarks cites={im.cite} index={index} />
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
      {!failed && <img src={thumbUrl(im.src, 1280)} alt={im.alt} onError={() => setFailed(true)} />}
      <p>{im.caption}</p>
      <CreditLine im={im} />
    </dialog>
  );
}
