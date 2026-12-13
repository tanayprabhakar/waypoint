import { useState } from 'react';
import { addDays, type Item, type Mission } from '@orbit/core';
import { store, today, useOrbit } from '../store';
import { complete, toast } from '../ui';

export function Missions() {
  const s = useOrbit();
  const missions = s.missions.filter(m => !m.archived).sort((a, b) => a.createdAt - b.createdAt);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [why, setWhy] = useState('');

  return (
    <div className="wrap" style={{ maxWidth: 'none' }}>
      <div className="head">
        <div>
          <h1>Missions. <i>One next step each.</i></h1>
          <p className="sub">Goals broken into small steps. Only the next step reaches your Now card; the rest waits here.</p>
        </div>
        <button className="np" onClick={() => setAdding(true)}>New mission</button>
      </div>
      {adding && (
        <form className="card" style={{ marginBottom: 20, display: 'grid', gap: 12, maxWidth: 640 }} onSubmit={e => {
          e.preventDefault();
          if (!title.trim()) return;
          store.add<Mission>({ type: 'mission', title: title.trim(), why: why.trim() || undefined, weeklyGoal: 3 });
          setTitle(''); setWhy(''); setAdding(false);
        }}>
          <input id="m-title" type="text" value={title} onChange={e => setTitle(e.target.value)} placeholder="Launch side project" autoFocus />
          <input id="m-why" type="text" value={why} onChange={e => setWhy(e.target.value)} placeholder="Why it matters (optional)" />
          <div className="row"><button className="np g">Create</button><button type="button" className="np o" onClick={() => setAdding(false)}>Cancel</button></div>
        </form>
      )}
      {missions.length ? (
        <div className="board">{missions.map(m => <Column key={m.id} m={m} items={s.items} />)}</div>
      ) : (
        <div className="empty"><h2>No missions yet.</h2><p>A mission is a goal with steps, like "Get fit" or "Launch side project".</p></div>
      )}
    </div>
  );
}

function Column({ m, items }: { m: Mission; items: Item[] }) {
  const [step, setStep] = useState('');
  const [showDone, setShowDone] = useState(false);
  const steps = items.filter(i => i.missionId === m.id && i.kind === 'task' && !i.parentId);
  const open = steps.filter(i => !i.doneAt).sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt));
  const done = steps.filter(i => i.doneAt).sort((a, b) => b.doneAt! - a.doneAt!);
  const weekAgo = new Date(addDays(today(), -6) + 'T00:00').getTime();
  const thisWeek = items.filter(i => i.missionId === m.id && i.doneAt && i.doneAt >= weekAgo).length;
  const total = open.length + done.length;

  const move = (i: number, dir: -1 | 1) => {
    const a = open[i], b = open[i + dir];
    if (!a || !b) return;
    const oa = a.order ?? i, ob = b.order ?? i + dir;
    store.update<Item>(a.id, { order: ob });
    store.update<Item>(b.id, { order: oa === ob ? ob - dir : oa });
  };

  return (
    <section className="col">
      <div className="row between">
        <h2>{m.title}</h2>
        <button className="ghost" onClick={() => { store.update<Mission>(m.id, { archived: true }); toast('Mission archived.', () => store.update<Mission>(m.id, { archived: false })); }}>Archive</button>
      </div>
      {m.why && <p className="muted small" style={{ margin: 0 }}>{m.why}</p>}
      <div className="row between small"><span className="pop" style={{ color: 'var(--pop)', fontWeight: 800 }}>{thisWeek} steps this week</span><span className="dim">{done.length}/{total}</span></div>
      <div className="bar"><i style={{ width: total ? `${(done.length / total) * 100}%` : 0 }} /></div>
      {open.map((it, i) => (
        <div key={it.id} className={'step' + (i === 0 ? ' next' : '')}>
          <button className="check" aria-label="Mark done" onClick={() => complete(it)} />
          <div>
            {i === 0 && <div className="label" style={{ color: 'var(--pop)' }}>Next step</div>}
            {it.title}
          </div>
          <div className="acts">
            <button className="ghost" aria-label="Move up" onClick={() => move(i, -1)}>↑</button>
            <button className="ghost" aria-label="Move down" onClick={() => move(i, 1)}>↓</button>
            <button className="ghost" aria-label="Delete" onClick={() => { store.remove(it.id); toast('Step deleted.', () => store.update<Item>(it.id, { deleted: false })); }}>×</button>
          </div>
        </div>
      ))}
      <form onSubmit={e => {
        e.preventDefault();
        if (!step.trim()) return;
        const max = Math.max(-1, ...open.map((x, i) => x.order ?? i));
        store.add<Item>({ type: 'item', kind: 'task', title: step.trim(), missionId: m.id, order: max + 1 });
        setStep('');
      }}>
        <input id={'step-' + m.id} type="text" value={step} onChange={e => setStep(e.target.value)} placeholder="Add a step" />
      </form>
      {done.length > 0 && <button className="ghost" style={{ justifySelf: 'start' }} onClick={() => setShowDone(!showDone)}>{showDone ? 'Hide' : 'Show'} {done.length} done</button>}
      {showDone && done.map(it => (
        <div key={it.id} className="step done">
          <button className="check on" aria-label="Mark not done" onClick={() => store.update<Item>(it.id, { doneAt: undefined })} />
          {it.title}
        </div>
      ))}
    </section>
  );
}
