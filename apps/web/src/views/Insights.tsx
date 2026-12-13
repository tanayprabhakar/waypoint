import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, bounceBack, findPatterns, loadSample, scorer, weekStart, weeklyReport } from '@orbit/core';
import { store, today, useOrbit } from '../store';

const shade = (t: number | null) =>
  t === null ? '#1a1a1a' : t < 40 ? '#ffb84d99' : t < 60 ? '#5ef2b540' : t < 80 ? '#5ef2b599' : '#5ef2b5';

export function Insights() {
  const s = useOrbit();
  const d = today();
  const inbox = s.items.filter(i => i.kind === 'inbox').length;
  const { sc, now, prev, series, heat, bounce, patterns, report } = useMemo(() => {
    const sc = scorer(s);
    const now = sc.rolling(d, inbox);
    const prev = sc.rolling(addDays(d, -7));
    const series = Array.from({ length: 84 }, (_, i) => ({ date: addDays(d, i - 83), ...sc.rolling(addDays(d, i - 83)) }));
    const start = addDays(weekStart(d), -12 * 7);
    const heat = Array.from({ length: 91 }, (_, i) => { const day = addDays(start, i); return day > d ? null : sc.day(day); });
    return { sc, now, prev, series, heat, bounce: bounceBack(series), patterns: findPatterns(s, d), report: weeklyReport(s, d, inbox) };
  }, [s.version]);
  void sc;

  if (!s.habits.length && !s.missions.length && !s.items.length) {
    return (
      <div className="wrap">
        <div className="head"><h1>Insights. <i>How on track were you?</i></h1></div>
        <div className="empty">
          <h2>Nothing to measure yet.</h2>
          <p>Add a few habits and missions, or load eight weeks of sample history to see how this looks. Sample data stays on this computer and can be removed in one click.</p>
          <button className="np" style={{ marginTop: 10 }} onClick={() => loadSample(store)}>Load sample data</button>
        </div>
      </div>
    );
  }

  const delta = now.total !== null && prev.total !== null ? now.total - prev.total : null;
  const pct = (v: number | null) => (v === null ? null : Math.round(v * 100));
  const parts: [string, number | null, string][] = [
    ['Habits hit', pct(now.parts.habits), '40%'],
    ['Mission steps', pct(now.parts.steps), '30%'],
    ['Daily wins', pct(now.parts.wins), '20%'],
    ['Inbox clear', pct(now.parts.inbox), '10%'],
  ];

  return (
    <div className="wrap">
      <div className="head">
        <div>
          <h1>On track: <i>{now.total === null ? 'not yet measured' : now.total >= 70 ? 'yes, mostly.' : now.total >= 50 ? 'getting there.' : 'a dent, not a reset.'}</i></h1>
          <p className="sub">A rolling seven-day score. One bad day only dents it, and bouncing back is the skill being built.</p>
          {store.hasSample() && <button className="ghost" onClick={() => store.removeSample()}>Remove sample data</button>}
        </div>
      </div>

      <div className="cols2">
        <div className="card">
          <div className="row" style={{ alignItems: 'flex-end', gap: 28, marginBottom: 26 }}>
            <div><div className="label">On-track score</div><div className="big">{now.total ?? '—'}</div></div>
            <div className="grid" style={{ gap: 4, paddingBottom: 8 }}>
              {delta !== null && <span className={'delta' + (delta < 0 ? ' neg' : '')}>{delta >= 0 ? '+' : ''}{delta} vs last week</span>}
              {bounce !== null && <span className="muted small">Last dip: back above 60 in {bounce} day{bounce === 1 ? '' : 's'}</span>}
            </div>
          </div>
          <div className="parts">
            {parts.map(([t, v, w]) => (
              <div key={t} className="part">
                <span className="muted">{t} <span className="dim small">· {w}</span></span>
                <div className="t"><i style={{ width: `${v ?? 0}%` }} /></div>
                <b>{v ?? '—'}</b>
              </div>
            ))}
          </div>
          <Trend series={series} />
        </div>

        <div className="grid">
          <div className="flat">
            <div className="row between"><span className="label">Last 13 weeks</span><span className="dim small">Mon → Sun, top to bottom</span></div>
            <div className="heat" style={{ marginTop: 12 }}>
              {heat.map((x, i) => <i key={i} title={x ? `${x.date}: ${x.total ?? 'nothing tracked'}` : ''} style={{ background: x ? shade(x.total) : 'transparent' }} />)}
            </div>
            <div className="row small dim" style={{ marginTop: 10, gap: 6 }}>Less {[null, 30, 50, 70, 90].map((v, i) => <i key={i} style={{ width: 12, height: 12, display: 'inline-block', background: shade(v) }} />)} More</div>
          </div>
          <div className="flat">
            <span className="label">Week report</span>
            {report.lines.map(l => <p key={l} style={{ margin: '8px 0 0' }}>{l}</p>)}
            <p style={{ margin: '12px 0 0', color: 'var(--pop)', fontWeight: 700 }}>{report.suggestion}</p>
          </div>
        </div>
      </div>

      <div className="cols2" style={{ marginTop: 28 }}>
        <div>
          <h2 style={{ marginBottom: 6 }}>What the patterns say</h2>
          {patterns.length ? patterns.map(p => (
            <div key={p.title} className="insight"><b>{p.title}</b><span className="muted">{p.body}</span></div>
          )) : <p className="muted">Patterns show up after a couple of weeks of logging. Nothing is guessed: each one is a real gap between days.</p>}
        </div>
        <div>
          <h2 style={{ marginBottom: 6 }}>Habits this week</h2>
          {report.habitRows.map(r => (
            <div key={r.title} className="part" style={{ padding: '10px 0', borderTop: '1px solid var(--line)' }}>
              <span>{r.title}</span>
              <div className="t"><i style={{ width: `${Math.min(100, (r.hits / Math.max(1, r.target)) * 100)}%`, background: r.hits >= r.target ? 'var(--pop)' : 'var(--ink)' }} /></div>
              <b>{r.hits}/{r.target}</b>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function Trend({ series }: { series: { date: string; total: number | null }[] }) {
  const ref = useRef<SVGSVGElement>(null);
  const [w, setW] = useState(600);
  useEffect(() => {
    const el = ref.current!;
    const ro = new ResizeObserver(() => setW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const h = 180, pad = 24;
  const pts = series.map((p, i) => (p.total === null ? null : [pad + (i / (series.length - 1)) * (w - pad * 2), h - pad - (p.total / 100) * (h - pad * 2)] as const));
  const path = pts.reduce((acc, p, i) => (p ? acc + (acc && pts[i - 1] ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1) : acc), '');
  const y = (v: number) => h - pad - (v / 100) * (h - pad * 2);
  const last = [...pts].reverse().find(Boolean);
  return (
    <div style={{ marginTop: 28 }}>
      <div className="row between"><span className="label">Last 12 weeks</span><span className="dim small">Rolling 7-day score</span></div>
      <svg ref={ref} className="trend" viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none">
        {[50, 75].map(v => <g key={v}><line x1={pad} x2={w - pad} y1={y(v)} y2={y(v)} stroke="#262626" strokeDasharray="3 4" /><text x={w - pad} y={y(v) - 5} textAnchor="end" fill="var(--dim)" fontSize="11">{v}</text></g>)}
        <path d={path} fill="none" stroke="var(--ink)" strokeWidth="2" />
        {last && <circle cx={last[0]} cy={last[1]} r="5" fill="var(--pop)" />}
      </svg>
    </div>
  );
}
