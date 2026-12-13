import { useMemo, useState } from 'react';
import type { Item, Mission } from '@orbit/core';
import { store, useOrbit } from '../store';
import { ago, toast } from '../ui';
import { LinkCard, Tags } from './Brain';

const FADE_DAYS = 60;

export function Garden() {
  const s = useOrbit();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const ideas = s.items.filter(i => i.kind === 'idea' && !i.composted);
  const age = (i: Item) => (Date.now() - (i.touchedAt ?? i.createdAt)) / 86400000;
  const shown = ideas.filter(i => !q || (i.title + ' ' + (i.notes ?? '')).toLowerCase().includes(q.toLowerCase())).sort((a, b) => age(a) - age(b));
  // one old seed resurfaces each week
  const revisit = useMemo(() => {
    const old = ideas.filter(i => age(i) > 14);
    if (!old.length) return null;
    const week = Math.floor(Date.now() / (7 * 86400000));
    return old[week % old.length];
  }, [ideas.length]);

  const water = (i: Item, notes?: string) => store.update<Item>(i.id, { water: (i.water ?? 0) + 1, touchedAt: Date.now(), ...(notes !== undefined ? { notes } : {}) });
  const promote = (i: Item) => {
    const m = store.add<Mission>({ type: 'mission', title: i.title, why: i.notes, weeklyGoal: 3 });
    store.add<Item>({ type: 'item', kind: 'task', title: 'Write what "done" looks like', missionId: m.id, order: 0 });
    store.update<Item>(i.id, { composted: true });
    toast(`"${i.title}" is now a mission.`);
  };
  const compost = (i: Item) => {
    store.update<Item>(i.id, { composted: true });
    toast('Composted. It was worth having.', () => store.update<Item>(i.id, { composted: false }));
  };

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <h1>Idea garden. <i>Out of your head, off your list.</i></h1>
          <p className="sub">Water the ones that stay interesting. Seeds you don't touch for {FADE_DAYS} days fade so you can let them go without guilt.</p>
        </div>
        <input id="g-search" type="text" value={q} onChange={e => setQ(e.target.value)} placeholder="Search ideas" style={{ maxWidth: 260 }} />
      </div>
      {revisit && !q && (
        <div className="card" style={{ marginBottom: 22 }}>
          <span className="label">Revisit a seed · planted {ago(revisit.createdAt)}</span>
          <h2 style={{ margin: '8px 0 12px' }}>{revisit.title}</h2>
          <div className="row">
            <button className="np g sm" onClick={() => { water(revisit); toast('Watered.'); }}>Still interesting</button>
            <button className="np o sm" onClick={() => promote(revisit)}>Make it a mission</button>
            <button className="np o sm" onClick={() => compost(revisit)}>Let it go</button>
          </div>
        </div>
      )}
      {shown.length ? (
        <div className="garden">
          {shown.map(i => {
            const a = age(i);
            const fade = Math.max(0.35, 1 - a / FADE_DAYS);
            return (
              <div key={i.id} className="flat seed" style={{ opacity: open === i.id ? 1 : fade }}>
                <div className="row between small"><span className="dim">{a > FADE_DAYS ? 'Fading' : `Touched ${ago(i.touchedAt ?? i.createdAt)}`}</span><span style={{ color: 'var(--pop)' }}>{'●'.repeat(Math.min(5, i.water ?? 0))}</span></div>
                <h3 style={{ marginTop: 8 }}>{i.title}</h3>
                {open === i.id ? (
                  <>
                    <textarea id={'n-' + i.id} defaultValue={i.notes} placeholder="Notes, links, why it's interesting" onBlur={e => e.target.value !== (i.notes ?? '') && water(i, e.target.value)} />
                    <div className="row" style={{ marginTop: 10 }}>
                      <button className="np g sm" onClick={() => promote(i)}>Make it a mission</button>
                      <button className="np o sm" onClick={() => compost(i)}>Compost</button>
                      <button className="ghost" onClick={() => setOpen(null)}>Close</button>
                    </div>
                  </>
                ) : (
                  <>
                    {i.summary ? <p className="small">{i.summary}</p> : i.notes && <p className="muted small">{i.notes}</p>}
                    {i.links?.slice(0, 1).map(l => <LinkCard key={l.url} link={l} />)}
                    <Tags tags={i.tags} />
                    <div className="row">
                      <button className="ghost" onClick={() => { water(i); toast('Watered.'); }}>Water</button>
                      <button className="ghost" onClick={() => setOpen(i.id)}>Open</button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="empty"><h2>No seeds yet.</h2><p>Capture anything that starts with "what if" and sort it here.</p></div>
      )}
    </div>
  );
}
