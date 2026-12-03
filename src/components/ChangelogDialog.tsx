import { useEffect, useRef, useState } from 'react';
import { fetchChangelog, type Changelog } from '../data';

const REPO = 'https://github.com/ciaranpflanagan/interactive-ww2-map';
const fmt = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export default function ChangelogDialog({ onClose }: { onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [log, setLog] = useState<Changelog | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => { ref.current?.showModal(); }, []);
  useEffect(() => { fetchChangelog().then(setLog).catch(() => setFailed(true)); }, []);
  return (
    <dialog ref={ref} className="about changelog" onClose={onClose} aria-label="What's new">
      <button className="close" onClick={() => ref.current?.close()} aria-label="Close">×</button>
      <h2>What&rsquo;s new</h2>
      <p className="small muted">Changes to the map and its data, newest first. Days are UTC dates.</p>
      {failed && <p role="alert">The change log could not be loaded.</p>}
      {!log && !failed && <p className="muted">Loading…</p>}
      {log && log.days.length === 0 && <p>No changes recorded yet.</p>}
      {log?.days.map((d) => (
        <section key={d.date} aria-labelledby={`cl-${d.date}`}>
          <h3 id={`cl-${d.date}`}><time dateTime={d.date}>{fmt(d.date)}</time></h3>
          <ul>
            {d.items.map((i) => (
              <li key={i.sha}>
                {i.summary}{' '}
                {i.pr && <a className="pr" href={`${REPO}/pull/${i.pr}`} target="_blank" rel="noreferrer">(#{i.pr}<span className="sr-only"> on GitHub</span>)</a>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </dialog>
  );
}
