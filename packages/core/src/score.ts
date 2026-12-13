import { addDays, daysBetween, monthStart, parseYmd, range, weekStart, ymd } from './date.ts';
import type { Day, Habit, Item, Log, Mission, Period } from './types.ts';

export interface Data {
  items: Item[];
  habits: Habit[];
  logs: Log[];
  missions: Mission[];
  days: Day[];
}

const PERIOD_DAYS: Record<Period, number> = { day: 1, week: 7, month: 30 };

export function periodStart(p: Period, date: string) {
  return p === 'day' ? date : p === 'week' ? weekStart(date) : monthStart(date);
}

export function periodEnd(p: Period, date: string) {
  if (p === 'day') return date;
  if (p === 'week') return addDays(weekStart(date), 6);
  const d = parseYmd(monthStart(date));
  d.setMonth(d.getMonth() + 1);
  d.setDate(0);
  return ymd(d);
}

/** Index logs by habit and date so scoring stays fast with years of history. */
export function indexLogs(logs: Log[]) {
  const map = new Map<string, Map<string, number>>();
  for (const l of logs) {
    if (l.deleted) continue;
    let m = map.get(l.habitId);
    if (!m) map.set(l.habitId, (m = new Map()));
    m.set(l.date, (m.get(l.date) ?? 0) + l.value);
  }
  return map;
}
export type LogIndex = ReturnType<typeof indexLogs>;

/** Did this habit count as a hit on this date? Avoid habits hit when nothing was logged. */
export function hitOn(h: Habit, idx: LogIndex, date: string): boolean {
  const v = idx.get(h.id)?.get(date) ?? 0;
  if (h.mode === 'avoid') return v === 0;
  if (h.mode === 'amount') return v >= (h.amount ?? 1);
  return v > 0;
}

const activeOn = (h: Habit, date: string) => !h.deleted && !h.archived && ymd(new Date(h.createdAt)) <= date;

export interface Progress {
  hits: number;
  target: number;
  ratio: number;
  /** done: target met; ok: on pace; behind: running out of days (shown amber, never red). */
  status: 'done' | 'ok' | 'behind';
  daysLeft: number;
  doneToday: boolean;
  /** Missed yesterday: today is the "never miss twice" day. */
  missTwiceRisk: boolean;
}

export function progress(h: Habit, idx: LogIndex, today: string): Progress {
  const from = periodStart(h.period, today);
  const to = periodEnd(h.period, today);
  const target = h.mode === 'avoid' ? daysBetween(from, today) + 1 : h.target;
  let hits = 0;
  for (const d of range(from, today)) if (hitOn(h, idx, d)) hits++;
  const daysLeft = daysBetween(today, to) + 1;
  const doneToday = h.mode === 'avoid' ? hitOn(h, idx, today) : (idx.get(h.id)?.get(today) ?? 0) > 0;
  const needed = Math.max(0, target - hits);
  const status = needed === 0 ? 'done' : needed > daysLeft - (doneToday ? 1 : 0) ? 'behind' : 'ok';
  const y = addDays(today, -1);
  const missTwiceRisk = h.period === 'day' && activeOn(h, y) && !hitOn(h, idx, y) && !doneToday;
  return { hits, target, ratio: target ? Math.min(1, hits / target) : 1, status, daysLeft, doneToday, missTwiceRisk };
}

export interface DayScore {
  date: string;
  habits: number | null;
  steps: number | null;
  wins: number | null;
  total: number | null; // 0..100, null when nothing was tracked yet
}

const WEIGHTS = { habits: 0.4, steps: 0.3, wins: 0.2, inbox: 0.1 };

function blend(parts: [number | null, number][]): number | null {
  let w = 0, s = 0;
  for (const [v, wt] of parts) if (v !== null) { s += v * wt; w += wt; }
  return w ? Math.round((s / w) * 100) : null;
}

export function scorer(data: Data) {
  const idx = indexLogs(data.logs);
  const habits = data.habits.filter(h => !h.deleted && !h.archived);
  const missions = data.missions.filter(m => !m.deleted && !m.archived);
  const daysById = new Map(data.days.map(d => [d.date, d]));
  const doneByDay = new Map<string, Item[]>();
  for (const i of data.items) {
    if (i.deleted || !i.doneAt) continue;
    const d = ymd(new Date(i.doneAt));
    doneByDay.get(d)?.push(i) ?? doneByDay.set(d, [i]);
  }
  const stepGoalPerDay = missions.reduce((a, m) => a + (m.weeklyGoal ?? 3), 0) / 7;
  /** Only missions that existed on that date set expectations for it. */
  const goalOn = (date: string) => missions.reduce((a, m) => (ymd(new Date(m.createdAt)) <= date ? a + (m.weeklyGoal ?? 3) : a), 0) / 7;

  function day(date: string): DayScore {
    let exp = 0, got = 0;
    for (const h of habits) {
      if (!activeOn(h, date)) continue;
      const e = h.mode === 'avoid' ? 1 : h.target / PERIOD_DAYS[h.period];
      exp += e;
      if (hitOn(h, idx, date)) got += h.mode === 'avoid' ? 1 : Math.max(e, 1);
    }
    const habitsV = exp ? Math.min(1, got / exp) : null;
    const done = doneByDay.get(date) ?? [];
    const steps = done.filter(i => i.missionId).length;
    const g = goalOn(date);
    const stepsV = g ? Math.min(1, steps / g) : null;
    const rec = daysById.get(date);
    const winsV = rec?.wins.length ? rec.wins.filter(id => done.some(i => i.id === id)).length / rec.wins.length : null;
    return {
      date,
      habits: habitsV,
      steps: stepsV,
      wins: winsV,
      total: blend([[habitsV, WEIGHTS.habits], [stepsV, WEIGHTS.steps], [winsV, WEIGHTS.wins]]),
    };
  }

  /** Rolling 7-day On-Track score ending on `date`. One bad day only dents it. */
  function rolling(date: string, inboxCount?: number) {
    const ds = range(addDays(date, -6), date).map(day);
    const avg = (k: 'habits' | 'wins') => {
      const v = ds.map(d => d[k]).filter((x): x is number => x !== null);
      return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null;
    };
    let stepsDone = 0, stepsGoal = 0;
    for (const d of ds) { const g = goalOn(d.date); if (!g) continue; stepsGoal += g; stepsDone += (doneByDay.get(d.date) ?? []).filter(i => i.missionId).length; }
    const stepsV = stepsGoal ? Math.min(1, stepsDone / stepsGoal) : null;
    const inboxV = inboxCount === undefined ? null : 1 - Math.min(1, inboxCount / 15);
    const parts = { habits: avg('habits'), steps: stepsV, wins: avg('wins'), inbox: inboxV };
    const total = blend([[parts.habits, WEIGHTS.habits], [parts.steps, WEIGHTS.steps], [parts.wins, WEIGHTS.wins], [parts.inbox, WEIGHTS.inbox]]);
    return { total, parts };
  }

  return { day, rolling, idx };
}

/** Days it took to climb back to 60+ after the most recent dip below 50 that has recovered. */
export function bounceBack(series: { total: number | null }[]): number | null {
  let dipStart = -1;
  let last: number | null = null;
  series.forEach((d, i) => {
    if (d.total === null) return;
    if (dipStart < 0 && d.total < 50) dipStart = i;
    else if (dipStart >= 0 && d.total >= 60) { last = i - dipStart; dipStart = -1; }
  });
  return last;
}
