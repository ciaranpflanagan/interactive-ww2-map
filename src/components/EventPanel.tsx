import { useState } from 'react';
import { flushSync } from 'react-dom';
import type { Cite, EventImage, Source, WW2Event } from '../types';
import { fmtRange } from '../time';
import { CitationList, CiteMarks } from './Citations';
import Collapsible from './Collapsible';
import { Figure, Lightbox } from './Images';

const REPO = 'https://github.com/ciaranpflanagan/interactive-ww2-map';
const REVIEW_LABEL = {
  unreviewed: 'Unreviewed: imported or drafted, not yet checked',
  'agent-checked': 'Citations checked by an automated agent; awaiting human review',
  approved: 'Reviewed and approved by the maintainer',
} as const;

const LOCATION_TEXT: Record<string, string> = {
  precise: 'precise: the solid outline or line is drawn from a cited map or source.',
  approximate: 'approximate: the dashed outline or line is placed by hand from a described location, not traced from a map.',
  representative: 'representative: a single point standing in for the whole event or area, not an exact position.',
};

interface Props {
  event: WW2Event; sources: Record<string, Source>; byId: Map<string, WW2Event>;
  onSelect: (id: string) => void; onClose: () => void; onOpenMethod: () => void;
  onCopyLink: () => Promise<boolean>;
}

export default function EventPanel({ event: e, sources, byId, onSelect, onClose, onOpenMethod, onCopyLink }: Props) {
  const hero = e.images?.find((i) => i.hero);
  const gallery = e.images?.filter((i) => i !== hero) ?? [];
  const [open, setOpen] = useState<{ im: EventImage; el: HTMLElement } | null>(null);
  // Number citations in order of first appearance, walking the record in the order the panel renders it.
  const list: Cite[] = [];
  const key = (c: Cite) => `${c.source}|${c.locator ?? ''}|${c.quote ?? ''}`;
  const add = (c: Cite) => { if (!list.some((x) => key(x) === key(c))) list.push(c); };
  [...(hero ? [hero.cite] : []), e.time.cite, e.summary.cite, ...(e.facts ?? []).map((f) => f.cite), ...(e.participants ?? []).map((p) => p.cite),
    ...gallery.map((i) => i.cite), ...(e.modern ?? []).flatMap((m) => [m.cite, ...(m.facts ?? []).map((f) => f.cite), ...(m.images ?? []).map((i) => i.cite)]), e.geometry.cite].forEach((cs) => cs.forEach(add));
  // Every field rendered with marks() below must be in this walk, or its markers would read [0].
  const index = (c: Cite) => list.findIndex((x) => key(x) === key(c)) + 1;

  // Long source lists start collapsed, and collapse again when another event is selected.
  const [sourcesOpen, setSourcesOpen] = useState(false);
  const [openFor, setOpenFor] = useState(e.id);
  if (openFor !== e.id) { setOpenFor(e.id); setSourcesOpen(false); }
  const jump = (n: number) => {
    flushSync(() => setSourcesOpen(true));
    const li = document.getElementById(`cite-${n}`);
    li?.scrollIntoView({ block: 'center' });
    li?.focus({ preventScroll: true });
  };
  const [copied, setCopied] = useState<'ok' | 'fail' | null>(null);
  const copy = async () => {
    setCopied((await onCopyLink()) ? 'ok' : 'fail');
    window.setTimeout(() => setCopied(null), 3000);
  };
  const marks = (cites: Cite[]) => <CiteMarks cites={cites} index={index} onJump={jump} />;
  const parent = e.parent ? byId.get(e.parent) : undefined;
  const children = [...byId.values()].filter((x) => x.parent === e.id);
  const issueUrl = `${REPO}/issues/new?template=correction.yml&title=${encodeURIComponent(`Correction: ${e.name}`)}&event=${encodeURIComponent(e.id)}`;

  return (
    <aside className="panel" aria-label={e.name} data-testid="event-panel">
      <button className="close" onClick={onClose} aria-label="Close">×</button>
      {parent && <button className="breadcrumb link" onClick={() => onSelect(parent.id)}>↑ {parent.name}</button>}
      <h2>{e.name}</h2>
      {hero && <Figure im={hero} hero marks={marks} onOpen={(im, el) => setOpen({ im, el })} />}
      <p className="share">
        <button className="link" onClick={copy}>Copy link</button>
        <span role="status" className="muted small" data-testid="copy-status">{copied === 'ok' ? ' Link copied' : copied === 'fail' ? ' Could not copy: copy the address bar instead' : ''}</span>
      </p>
      <p className="when">{fmtRange(e)}{marks(e.time.cite)}</p>
      <p className={`review review-${e.review.status}`}>{REVIEW_LABEL[e.review.status]}</p>

      <p>{e.summary.text}{marks(e.summary.cite)}</p>

      {!!e.facts?.length && (
        <table className="facts">
          <tbody>
            {e.facts.map((f, i) => (
              <tr key={i}>
                <th scope="row">{f.label}</th>
                <td>{f.value}{f.disputed && <span className="disputed" title="Sources disagree"> disputed</span>}{marks(f.cite)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {!!e.participants?.length && (
        <>
          <h3>Forces</h3>
          <ul className="participants">
            {e.participants.map((p, i) => <li key={i} className={`side-${p.side}`}>{p.name}{p.role && ` (${p.role})`}{marks(p.cite)}</li>)}
          </ul>
        </>
      )}

      {!!gallery.length && (
        <>
          <h3>Images</h3>
          <div className="img-gallery">
            {gallery.map((im) => <Figure key={im.src} im={im} marks={marks} onOpen={(i, el) => setOpen({ im: i, el })} />)}
          </div>
        </>
      )}

      {!!e.modern?.length && (
        <>
          <h3>There today</h3>
          <ul className="modern">
            {e.modern.map((m, i) => (
              <li key={i}>
                {m.url ? <a href={m.url} target="_blank" rel="noreferrer">{m.name}</a> : m.name} <span className="muted">({m.kind})</span>
                {marks(m.cite)}
                {!!m.facts?.length && (
                  <dl className="modern-facts">
                    {m.facts.map((f, j) => (
                      <div key={j}>
                        <dt>{f.label}</dt>
                        <dd>{f.value}{f.disputed && <span className="disputed" title="Sources disagree"> disputed</span>}{marks(f.cite)}</dd>
                      </div>
                    ))}
                  </dl>
                )}
                {m.images?.map((im) => <Figure key={im.src} im={im} marks={marks} onOpen={(i, el) => setOpen({ im: i, el })} />)}
              </li>
            ))}
          </ul>
        </>
      )}

      {!!children.length && (
        <>
          <h3>Part of this</h3>
          <ul className="children">
            {children.map((c) => <li key={c.id}><button className="link" onClick={() => onSelect(c.id)}>{c.name}</button></li>)}
          </ul>
        </>
      )}

      <p className="muted small">
        Location: {LOCATION_TEXT[e.geometry.accuracy] ?? e.geometry.accuracy}
        {marks(e.geometry.cite)}{' '}
        <button className="link" onClick={onOpenMethod}>How locations are drawn</button>
      </p>

      <Collapsible id="panel-sources" title="Sources" count={list.length} open={sourcesOpen}
        onToggle={() => setSourcesOpen(!sourcesOpen)}>
        <CitationList cites={list} sources={sources} />
      </Collapsible>
      <p className="small">
        {e.wikipedia && <><a href={e.wikipedia} target="_blank" rel="noreferrer">Wikipedia</a> · </>}
        {e.wikidata && <><a href={`https://www.wikidata.org/wiki/${e.wikidata}`} target="_blank" rel="noreferrer">Wikidata</a> · </>}
        <a href={`${REPO}/blob/main/data/events/${e.id}.json`} target="_blank" rel="noreferrer">Raw record</a> ·{' '}
        <a href={issueUrl} target="_blank" rel="noreferrer">Report a correction</a>
      </p>
      {open && <Lightbox im={open.im} opener={open.el} onClose={() => setOpen(null)} />}
    </aside>
  );
}
