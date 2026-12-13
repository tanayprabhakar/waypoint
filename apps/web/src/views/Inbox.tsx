import { useEffect } from 'react';
import { parseRepeat, type Habit, type Item, type ItemKind } from '@orbit/core';
import { store, useOrbit } from '../store';
import { toast } from '../ui';

/** Two-minute sweep: one capture at a time, one key per decision. */
export function Inbox() {
  const s = useOrbit();
  const inbox = s.items.filter(i => i.kind === 'inbox').sort((a, b) => a.createdAt - b.createdAt);
  const cur = inbox[0];

  const as = (kind: ItemKind) => {
    if (!cur) return;
    store.update<Item>(cur.id, { kind, touchedAt: Date.now(), water: kind === 'idea' ? 0 : undefined });
    toast(`Sorted as ${kind === 'idea' ? 'an idea' : 'a ' + kind}.`, () => store.update<Item>(cur.id, { kind: 'inbox' }));
  };
  const routine = () => {
    if (!cur) return;
    const r = parseRepeat(cur.title) ?? { target: 1, period: 'day' as const };
    const title = cur.title.replace(/\b(every ?day|daily|every (morning|night|evening|week|month)|weekly|monthly|\d+\s*(x|times)\s*(a|per)\s*(day|week|month)|(once|twice) (a|per) (day|week|month)|every (mon|tue|wed|thu|fri|sat|sun)[a-z]*)\b/gi, '').replace(/\s{2,}/g, ' ').trim() || cur.title;
    const h = store.add<Habit>({ type: 'habit', title: title[0].toUpperCase() + title.slice(1), mode: 'check', target: r.target, period: r.period });
    store.remove(cur.id);
    toast(`New orbit: ${h.title}, ${r.target}× per ${r.period}.`, () => { store.remove(h.id); store.update<Item>(cur.id, { deleted: false }); });
  };
  const drop = () => {
    if (!cur) return;
    store.remove(cur.id);
    toast('Deleted.', () => store.update<Item>(cur.id, { deleted: false }));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea') || e.metaKey || e.ctrlKey) return;
      const map: Record<string, () => void> = { ArrowLeft: () => as('idea'), ArrowRight: () => as('task'), ArrowUp: routine, ArrowDown: drop, n: () => as('note') };
      if (map[e.key]) { e.preventDefault(); map[e.key](); }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  });

  const guess = cur?.guess;
  const opt = (k: string, label: string, key: string, fn: () => void) => (
    <button className={'np ' + (guess === k ? 'g' : 'o')} onClick={fn}>{label}<kbd>{key}</kbd></button>
  );

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <h1>Inbox sweep. <i>{inbox.length ? `${inbox.length} to go.` : 'All clear.'}</i></h1>
          <p className="sub">One decision per capture. The highlighted choice is Waypoint's guess, and it learns from what you pick.</p>
        </div>
      </div>
      {cur ? (
        <div className="sweep">
          <div className="card">
            <span className="label">Captured {new Date(cur.createdAt).toLocaleString(undefined, { weekday: 'short', hour: 'numeric', minute: '2-digit' })}</span>
            <div className="title">{cur.title}</div>
            <div className="row" style={{ justifyContent: 'center' }}>
              {cur.due && <span className="pill">Due {cur.due}</span>}
              {cur.minutes && <span className="pill">{cur.minutes} min</span>}
            </div>
          </div>
          <div className="keys">
            {opt('idea', 'Idea', '←', () => as('idea'))}
            {opt('task', 'Task', '→', () => as('task'))}
            {opt('routine', 'Routine', '↑', routine)}
            {opt('note', 'Note', 'N', () => as('note'))}
            <button className="np o" onClick={drop}>Delete<kbd>↓</kbd></button>
          </div>
        </div>
      ) : (
        <div className="empty"><h2>Head clear.</h2><p>Everything you captured has a home.</p></div>
      )}
    </div>
  );
}
