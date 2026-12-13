import { useState } from 'react';
import { progress, indexLogs, type Habit, type HabitMode, type Period } from '@orbit/core';
import { store, today, useOrbit } from '../store';
import { Ring, toast } from '../ui';

export function Orbits() {
  const s = useOrbit();
  const d = today();
  const idx = indexLogs(s.logs);
  const habits = s.habits.filter(h => !h.archived);
  const [edit, setEdit] = useState<Habit | 'new' | null>(null);

  const tap = (h: Habit) => {
    if (h.mode === 'amount') {
      const v = Number(window.prompt?.(`How much ${h.unit ?? ''} for ${h.title}?`, String(h.amount ?? 1)));
      if (v > 0) store.logHabit(h, d, v);
      return;
    }
    store.logHabit(h, d);
    const p = progress(h, indexLogs(store.getSnapshot().logs), d);
    toast(h.mode === 'avoid' ? (p.doneToday ? `${h.title}: clean today.` : `${h.title}: slip noted. No streak to lose.`) : p.doneToday ? `${h.title} logged.` : `${h.title} un-logged.`);
  };

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <h1>Orbits. <i>Things that come round again.</i></h1>
          <p className="sub">Rings fill as you go. A miss turns amber, never red, and there are no streaks to break.</p>
        </div>
        <button className="np" onClick={() => setEdit('new')}>New orbit</button>
      </div>
      {edit && <HabitForm habit={edit === 'new' ? undefined : edit} onClose={() => setEdit(null)} habits={habits} />}
      {habits.length ? (
        <div className="rings">
          {habits.map(h => {
            const p = progress(h, idx, d);
            return (
              <div key={h.id} className="ring" role="button" tabIndex={0} onClick={() => tap(h)} onKeyDown={e => e.key === 'Enter' && tap(h)} onContextMenu={e => { e.preventDefault(); setEdit(h); }}>
                <Ring ratio={p.ratio} status={p.status} label={h.mode === 'avoid' ? `${p.hits}d` : `${p.hits}/${p.target}`} />
                <b>{h.title}</b>
                <span className="small muted">
                  {h.mode === 'avoid' ? 'clean days this ' + h.period : `${h.target}× per ${h.period}`}
                  {h.mode === 'amount' ? ` · ${h.amount} ${h.unit ?? ''}` : ''}
                </span>
                <div className="row" style={{ justifyContent: 'center' }}>
                  {p.missTwiceRisk && <span className="pill amber">Don't miss twice</span>}
                  {p.doneToday && h.mode !== 'avoid' && <span className="pill pop">Done today</span>}
                  {p.status === 'behind' && !p.missTwiceRisk && <span className="pill amber">{p.daysLeft}d left</span>}
                </div>
                <button className="ghost" onClick={e => { e.stopPropagation(); setEdit(h); }}>Edit</button>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="empty"><h2>No orbits yet.</h2><p>Gym 3× a week, read 20 min a day, no phone after 11pm.</p></div>
      )}
      <p className="dim small" style={{ marginTop: 14 }}>Click a ring to log today. Amount habits ask how much.</p>
    </div>
  );
}

function HabitForm({ habit, habits, onClose }: { habit?: Habit; habits: Habit[]; onClose: () => void }) {
  const [f, setF] = useState({
    title: habit?.title ?? '', mode: habit?.mode ?? ('check' as HabitMode), target: habit?.target ?? 1, period: habit?.period ?? ('day' as Period),
    amount: habit?.amount ?? 20, unit: habit?.unit ?? 'min', after: habit?.after ?? '',
  });
  const set = (p: Partial<typeof f>) => setF({ ...f, ...p });
  const save = () => {
    if (!f.title.trim()) return;
    const data = { title: f.title.trim(), mode: f.mode, target: Math.max(1, f.target), period: f.period, amount: f.mode === 'amount' ? f.amount : undefined, unit: f.mode === 'amount' ? f.unit : undefined, after: f.after || undefined };
    if (habit) store.update<Habit>(habit.id, data);
    else store.add<Habit>({ type: 'habit', ...data });
    onClose();
  };
  return (
    <div className="card" style={{ marginBottom: 20, display: 'grid', gap: 14 }}>
      <h2>{habit ? 'Edit orbit' : 'New orbit'}</h2>
      <div className="field"><span className="label">Name</span><input id="h-title" type="text" value={f.title} onChange={e => set({ title: e.target.value })} placeholder="Gym" autoFocus /></div>
      <div className="row" style={{ alignItems: 'flex-end', gap: 16 }}>
        <div className="field"><span className="label">Kind</span>
          <div className="seg">{(['check', 'amount', 'avoid'] as HabitMode[]).map(m => <button key={m} className={f.mode === m ? 'on' : ''} onClick={() => set({ mode: m })}>{m === 'check' ? 'Done / not' : m === 'amount' ? 'Amount' : 'Avoid'}</button>)}</div>
        </div>
        {f.mode !== 'avoid' && <div className="field" style={{ width: 90 }}><span className="label">Times</span><input id="h-target" type="number" min={1} value={f.target} onChange={e => set({ target: Number(e.target.value) })} /></div>}
        <div className="field"><span className="label">Per</span>
          <div className="seg">{(['day', 'week', 'month'] as Period[]).map(p => <button key={p} className={f.period === p ? 'on' : ''} onClick={() => set({ period: p })}>{p}</button>)}</div>
        </div>
        {f.mode === 'amount' && <>
          <div className="field" style={{ width: 90 }}><span className="label">Amount</span><input id="h-amount" type="number" value={f.amount} onChange={e => set({ amount: Number(e.target.value) })} /></div>
          <div className="field" style={{ width: 110 }}><span className="label">Unit</span><input id="h-unit" type="text" value={f.unit} onChange={e => set({ unit: e.target.value })} /></div>
        </>}
      </div>
      <div className="field" style={{ maxWidth: 360 }}><span className="label">Stack after (optional)</span>
        <select id="h-after" value={f.after} onChange={e => set({ after: e.target.value })}>
          <option value="">Nothing</option>
          {habits.filter(h => h.id !== habit?.id).map(h => <option key={h.id} value={h.id}>{h.title}</option>)}
        </select>
      </div>
      <div className="row">
        <button className="np g" onClick={save}>Save</button>
        <button className="np o" onClick={onClose}>Cancel</button>
        {habit && <button className="ghost" style={{ marginLeft: 'auto' }} onClick={() => { store.update<Habit>(habit.id, { archived: true }); toast('Archived.', () => store.update<Habit>(habit.id, { archived: false })); onClose(); }}>Archive</button>}
      </div>
    </div>
  );
}
