import { addDays, range, weekStart } from './date.ts';
import { hitOn, scorer, type Data } from './score.ts';

export interface Insight {
  title: string;
  body: string;
  /** Points difference behind the claim, so the UI can rank them. */
  strength: number;
}

const mean = (a: number[]) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);

/**
 * Plain statistics, no model: compare days with a condition against days without it,
 * and only speak up when both sides have enough days and the gap is real.
 */
export function findPatterns(data: Data, today: string, lookback = 56): Insight[] {
  const s = scorer(data);
  const dates = range(addDays(today, -lookback), addDays(today, -1));
  const scored = dates.map(d => ({ d, sc: s.day(d) })).filter(x => x.sc.total !== null);
  if (scored.length < 10) return [];
  const out: Insight[] = [];
  const launched = new Set(data.days.filter(d => d.launchedAt).map(d => d.date));

  const compare = (has: (d: string) => boolean, field: 'total' | 'habits' | 'steps' = 'total') => {
    const a: number[] = [], b: number[] = [];
    for (const x of scored) {
      const v = x.sc[field];
      if (v === null) continue;
      (has(x.d) ? a : b).push(field === 'total' ? v : v * 100);
    }
    if (a.length < 4 || b.length < 4) return null;
    return { diff: Math.round(mean(a) - mean(b)), n: a.length };
  };

  const ml = compare(d => launched.has(d));
  if (ml && Math.abs(ml.diff) >= 12)
    out.push({
      title: ml.diff > 0 ? 'Mornings set the day' : 'Launch is not helping yet',
      body: ml.diff > 0
        ? `Days that start with a morning launch score about ${ml.diff} points higher.`
        : `Days with a morning launch score ${-ml.diff} points lower. Try picking fewer wins.`,
      strength: Math.abs(ml.diff),
    });

  const habits = data.habits.filter(h => !h.deleted && !h.archived);
  for (const h of habits) {
    // habit done today -> how did the rest of the day go?
    const r = compare(d => hitOn(h, s.idx, d), 'steps');
    if (r && r.diff >= 15)
      out.push({ title: `${h.title} lifts the day`, body: `On days you hit "${h.title}", you finish noticeably more mission steps (+${r.diff}%).`, strength: r.diff });
    // habit missed after the previous day was weak
    if (h.period !== 'day' && h.mode !== 'check') continue;
    const prevBad = compare(d => {
      const p = s.day(addDays(d, -1)).total;
      return p !== null && p < 45;
    }, 'habits');
    if (prevBad && prevBad.diff <= -15 && out.length < 6)
      out.push({ title: 'Bad days ripple', body: `After a low day, your habit hit rate drops by ${-prevBad.diff}%. A tiny version of one habit the next morning breaks the chain.`, strength: -prevBad.diff });
  }

  // which weekday is weakest
  const byDow: number[][] = Array.from({ length: 7 }, () => []);
  for (const x of scored) byDow[new Date(x.d + 'T12:00').getDay()].push(x.sc.total!);
  const avgs = byDow.map(mean);
  const valid = byDow.map((v, i) => [i, v.length] as const).filter(([, n]) => n >= 3).map(([i]) => i);
  if (valid.length >= 5) {
    const worst = valid.reduce((a, b) => (avgs[a] < avgs[b] ? a : b));
    const overall = mean(scored.map(x => x.sc.total!));
    const gap = Math.round(overall - avgs[worst]);
    if (gap >= 12) {
      const name = ['Sundays', 'Mondays', 'Tuesdays', 'Wednesdays', 'Thursdays', 'Fridays', 'Saturdays'][worst];
      out.push({ title: `${name} are hardest`, body: `${name} average ${gap} points below your usual. Plan a lighter one.`, strength: gap });
    }
  }

  const seen = new Set<string>();
  return out.filter(i => !seen.has(i.title) && seen.add(i.title)).sort((a, b) => b.strength - a.strength).slice(0, 4);
}

/** Template-written weekly report card for the Sunday review. */
export function weeklyReport(data: Data, today: string, inboxCount: number) {
  const s = scorer(data);
  const end = addDays(weekStart(today), -1);
  const now = s.rolling(today, inboxCount);
  const last = s.rolling(end);
  const p = now.parts;
  const pct = (v: number | null) => (v === null ? null : Math.round(v * 100));
  const lines: string[] = [];
  const named: [string, number | null][] = [['habits', pct(p.habits)], ['mission steps', pct(p.steps)], ['daily wins', pct(p.wins)]];
  const tracked = named.filter((x): x is [string, number] => x[1] !== null).sort((a, b) => b[1] - a[1]);
  if (tracked.length) {
    const [best] = tracked;
    const worst = tracked[tracked.length - 1];
    lines.push(`Strongest: ${best[0]} at ${best[1]}%.`);
    if (tracked.length > 1 && worst[1] < 70) lines.push(`Slipped: ${worst[0]} at ${worst[1]}%.`);
  }
  if (now.total !== null && last.total !== null) {
    const d = now.total - last.total;
    lines.push(d >= 0 ? `Up ${d} points on last week.` : `Down ${-d} points. That's a dent, not a reset.`);
  }
  if (inboxCount > 10) lines.push(`${inboxCount} captures are waiting in the inbox. A 2-minute sweep clears the head.`);

  const idx = s.idx;
  const habitRows = data.habits
    .filter(h => !h.deleted && !h.archived)
    .map(h => {
      const days = range(addDays(today, -6), today);
      const hits = days.filter(d => hitOn(h, idx, d)).length;
      const target = h.mode === 'avoid' ? 7 : h.period === 'day' ? h.target * 7 : h.period === 'week' ? h.target : Math.ceil(h.target / 4);
      return { title: h.title, hits, target };
    });
  const suggestion =
    p.habits !== null && p.habits < 0.5 ? 'Shrink one habit to a 2-minute version for next week.'
    : p.steps !== null && p.steps < 0.5 ? 'Pick one mission and make its next step tiny enough to start today.'
    : p.wins !== null && p.wins < 0.6 ? 'Pick fewer wins each morning: one done beats three planned.'
    : 'Keep the same plan. Consistency is the win.';
  return { total: now.total, previous: last.total, parts: p, lines, habitRows, suggestion };
}
