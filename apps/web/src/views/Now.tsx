import { useEffect, useMemo, useState } from 'react';
import { breakDown, rankNow, type Energy, type Item } from '@orbit/core';
import { store, today, useOrbit } from '../store';
import { complete, plural, Ring, toast } from '../ui';
import { LinkCard } from './Brain';

const START_SECS = 300;

export function Now({ go }: { go: (v: string) => void }) {
  const s = useOrbit();
  const d = today();
  const day = store.today(d);
  const energy: Energy = day.energy ?? 'med';
  const [skip, setSkip] = useState<string[]>([]);
  const [running, setRunning] = useState<{ id: string; until: number } | null>(null);
  const [now, setNow] = useState(Date.now());
  const cards = useMemo(() => rankNow(s, d, energy, day.wins).filter(c => !skip.includes(c.id)), [s, d, energy, day.wins, skip]);
  const card = cards[0];
  const inbox = s.items.filter(i => i.kind === 'inbox').length;
  const doneToday = s.items.filter(i => i.doneAt && new Date(i.doneAt).toDateString() === new Date().toDateString()).length
    + s.logs.filter(l => l.date === d && s.habits.find(h => h.id === l.habitId && h.mode !== 'avoid')).length;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [running]);

  const left = running && card && running.id === card.id ? Math.max(0, Math.ceil((running.until - now) / 1000)) : null;
  const hour = new Date().getHours();

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <h1>{hour < 12 ? 'Morning.' : hour < 18 ? 'Afternoon.' : 'Evening.'} <i>One thing.</i></h1>
          <p className="sub">The next thing worth doing, picked for how much energy you have right now.</p>
        </div>
        <div className="seg" role="group" aria-label="Energy">
          {(['low', 'med', 'high'] as Energy[]).map(e => (
            <button key={e} className={e === energy ? 'on' : ''} onClick={() => store.setDay(d, { energy: e })}>{e === 'med' ? 'Medium' : e[0].toUpperCase() + e.slice(1)}</button>
          ))}
        </div>
      </div>

      <div className="cols2">
        <div className="grid">
          {!day.launchedAt && <Launch />}
          {card ? (
            <div className="card now">
              <div className="row between">
                <span className="label">{card.reason}</span>
                <span className="dim small">{cards.length > 1 ? `${cards.length - 1} more behind this` : 'Last one'}</span>
              </div>
              {card.kind === 'item' ? (
                <>
                  <div className="title">{card.item.title}</div>
                  <div className="row small muted">
                    {card.mission && <span>{card.mission.title}</span>}
                    {card.item.minutes && <span>about {card.item.minutes} min</span>}
                    {card.item.due && <span>due {card.item.due}</span>}
                    {card.item.energy && <span>{card.item.energy === 'med' ? 'medium' : card.item.energy} energy</span>}
                  </div>
                  {card.item.links?.slice(0, 1).map(l => <div key={l.url} style={{ marginTop: 14, maxWidth: 520 }}><LinkCard link={l} /></div>)}
                </>
              ) : (
                <div className="row" style={{ gap: 22, margin: '10px 0' }}>
                  <Ring ratio={card.progress.ratio} status={card.progress.status} size={110} label={`${card.progress.hits}/${card.progress.target}`} />
                  <div>
                    <div className="title" style={{ margin: 0 }}>{card.habit.title}</div>
                    <span className="muted small">Habit · {card.habit.target}× per {card.habit.period}</span>
                  </div>
                </div>
              )}
              <div style={{ marginTop: 'auto', paddingTop: 24 }}>
                {left !== null && (
                  <>
                    <div className="row between small" style={{ marginBottom: 8 }}>
                      <span className="muted">{left > 0 ? 'Just start. Stop after five minutes if you want.' : 'Five minutes done. Keep going?'}</span>
                      <b>{Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}</b>
                    </div>
                    <div className="timer"><i style={{ width: `${(left / START_SECS) * 100}%` }} /></div>
                  </>
                )}
                <div className="row" style={{ marginTop: 18 }}>
                  {card.kind === 'item' ? (
                    left === null
                      ? <button className="np g" onClick={() => setRunning({ id: card.id, until: Date.now() + START_SECS * 1000 })}>Start · 5 min</button>
                      : <button className="np g" onClick={() => { complete(card.item); setRunning(null); }}>Done</button>
                  ) : (
                    <button className="np g" onClick={() => { store.logHabit(card.habit, d); toast(`${card.habit.title} logged.`); }}>Log it</button>
                  )}
                  {card.kind === 'item' && left === null && <button className="np o" onClick={() => complete(card.item)}>Already done</button>}
                  <button className="np o" onClick={() => {
                    setRunning(null);
                    setSkip(k => [...k, card.id]);
                    if (card.kind === 'item') store.update<Item>(card.id, { snoozedUntil: Date.now() + 2 * 3600000 });
                  }}>Not now</button>
                  {card.kind === 'item' && !card.item.parentId && (
                    <button className="np o" onClick={() => {
                      const steps = breakDown(card.item.title);
                      steps.forEach((t, i) => store.add<Item>({ type: 'item', kind: 'task', title: t, parentId: card.item.id, missionId: card.item.missionId, order: i, energy: 'low', minutes: 5 }));
                      toast(`Split into ${steps.length} tiny steps.`);
                    }}>Break it down</button>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="empty"><h2>Nothing waiting.</h2><p>Capture something with Ctrl K, or enjoy the quiet.</p></div>
          )}
          {hour >= 18 && !day.landedAt && <Land />}
        </div>

        <div className="grid">
          <div className="flat">
            <div className="row between"><span className="label">Done today</span><b style={{ font: '400 28px var(--serif)' }}>{doneToday}</b></div>
            <div className="jar">{Array.from({ length: doneToday }, (_, i) => <i key={i} />)}</div>
            {doneToday === 0 && <p className="dim small" style={{ marginTop: 8 }}>Small things count. They land here.</p>}
          </div>
          <button className="flat" style={{ textAlign: 'left', background: 'none', cursor: 'pointer' }} onClick={() => go('inbox')}>
            <div className="row between"><span className="label">Inbox</span><b style={{ font: '400 28px var(--serif)' }}>{inbox}</b></div>
            <p className="muted small" style={{ margin: '6px 0 0' }}>{inbox ? `${plural(inbox, 'capture')} to sort. About ${Math.max(1, Math.round(inbox / 6))} min.` : 'Clear. Nice.'}</p>
          </button>
          <UpNext cards={cards.slice(1, 4)} />
        </div>
      </div>
    </div>
  );
}

function UpNext({ cards }: { cards: ReturnType<typeof rankNow> }) {
  if (!cards.length) return null;
  return (
    <div className="flat">
      <span className="label">Behind it</span>
      <div style={{ display: 'grid', gap: 8, marginTop: 10 }}>
        {cards.map(c => (
          <div key={c.id} className="row between small">
            <span>{c.kind === 'item' ? c.item.title : c.habit.title}</span>
            <span className="dim">{c.reason}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function Launch() {
  const s = useOrbit();
  const d = today();
  const [picked, setPicked] = useState<string[]>([]);
  const tasks = s.items.filter(i => i.kind === 'task' && !i.doneAt && !i.parentId).slice(0, 8);
  return (
    <div className="card">
      <h2>Morning launch</h2>
      <p className="muted small" style={{ marginTop: 6 }}>Pick one to three wins for today. One done beats three planned.</p>
      <div className="wins" style={{ margin: '14px 0' }}>
        {tasks.map(t => {
          const on = picked.includes(t.id);
          return (
            <button key={t.id} className={'pick' + (on ? ' on' : '')} onClick={() => setPicked(p => (on ? p.filter(x => x !== t.id) : p.length < 3 ? [...p, t.id] : p))}>
              <span className="box" />{t.title}
            </button>
          );
        })}
        {!tasks.length && <p className="dim small">No tasks yet. Launch anyway and capture as you go.</p>}
      </div>
      <div className="row">
        <button className="np" onClick={() => store.setDay(d, { wins: picked, launchedAt: Date.now() })}>Launch the day</button>
        <span className="dim small">{picked.length}/3 picked</span>
      </div>
    </div>
  );
}

function Land() {
  const [note, setNote] = useState('');
  return (
    <div className="flat">
      <h3>Land the day</h3>
      <p className="muted small">What did you do today? Anything counts.</p>
      <textarea id="land" value={note} onChange={e => setNote(e.target.value)} placeholder="Got the leak sorted, read 20 pages" />
      <div className="row" style={{ marginTop: 10 }}>
        <button className="np sm" onClick={() => { store.setDay(today(), { landed: note, landedAt: Date.now() }); toast('Day landed. Good night.'); }}>Land it</button>
      </div>
    </div>
  );
}
