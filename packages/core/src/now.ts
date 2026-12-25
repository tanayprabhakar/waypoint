import { progress, type Data, type Progress, indexLogs } from './score.ts';
import type { Energy, Habit, Item, Mission } from './types.ts';

export type Card =
  | { kind: 'item'; id: string; item: Item; mission?: Mission; reason: string; score: number }
  | { kind: 'habit'; id: string; habit: Habit; progress: Progress; reason: string; score: number };

const ENERGY_RANK: Record<Energy, number> = { low: 0, med: 1, high: 2 };

/** The single visible next step of each mission: lowest order, not done. */
export function nextSteps(items: Item[], missions: Mission[]) {
  const out = new Map<string, Item>();
  for (const m of missions) {
    if (m.deleted || m.archived) continue;
    const steps = items
      .filter(i => i.missionId === m.id && !i.deleted && !i.doneAt && i.kind === 'task')
      .sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt));
    if (steps[0]) out.set(m.id, steps[0]);
  }
  return out;
}

/** Loose tasks (not mission steps or sub-steps) grouped for the Tasks screen. Unfinished ones roll over into today by themselves. */
export function taskBuckets(items: Item[], today: string) {
  const open = items.filter(i => i.kind === 'task' && !i.deleted && !i.doneAt && !i.parentId && !i.missionId);
  const live = open.filter(i => !i.someday);
  return {
    today: live.filter(i => !i.due || i.due <= today).sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9')),
    soon: live.filter(i => i.due && i.due > today).sort((a, b) => a.due!.localeCompare(b.due!)),
    someday: open.filter(i => i.someday),
  };
}

/**
 * Rank everything that could be done right now and return it in order.
 * The UI shows only the first; "Not now" moves to the next.
 */
export function rankNow(data: Data, today: string, energy: Energy, wins: string[] = [], now = Date.now()): Card[] {
  const cards: Card[] = [];
  const missions = new Map(data.missions.map(m => [m.id, m]));
  const next = nextSteps(data.items, data.missions);
  const nextIds = new Set([...next.values()].map(i => i.id));
  const parentsWithOpenKids = new Set(data.items.filter(i => i.parentId && !i.doneAt && !i.deleted).map(i => i.parentId!));
  const openIds = new Set(data.items.filter(i => !i.deleted && !i.doneAt).map(i => i.id));

  for (const i of data.items) {
    if (i.deleted || i.doneAt || i.kind !== 'task') continue;
    if (i.someday || (i.snoozedUntil && i.snoozedUntil > now)) continue;
    if (i.due && i.due > today) continue; // its day hasn't come yet
    if (parentsWithOpenKids.has(i.id)) continue; // show its sub-steps instead
    if (i.parentId && !openIds.has(i.parentId)) continue; // parent deleted or done: its steps go too
    if (i.missionId && !nextIds.has(i.id) && !i.parentId) continue; // one step per mission
    let score = 10;
    const why: string[] = [];
    if (wins.includes(i.id)) { score += 60; why.push("Today's win"); }
    if (i.due) {
      if (i.due < today) { score += 40; why.push('Overdue'); }
      else { score += 35; why.push('Due today'); }
    }
    if (i.parentId) { score += 20; why.push('Next tiny step'); }
    if (i.missionId) { score += 12; why.push(`Next step · ${missions.get(i.missionId)?.title ?? 'Mission'}`); }
    const e = i.energy ?? 'med';
    const gap = ENERGY_RANK[e] - ENERGY_RANK[energy];
    score += gap > 0 ? -18 * gap : gap === 0 ? 10 : 4; // low energy days get easy wins
    if (energy === 'low' && (i.minutes ?? 30) <= 15) score += 10;
    // older tasks drift up a little so nothing rots forever
    score += Math.min(10, (now - i.createdAt) / 86400000 / 3);
    cards.push({ kind: 'item', id: i.id, item: i, mission: i.missionId ? missions.get(i.missionId) : undefined, reason: why[0] ?? 'Up next', score });
  }

  const idx = indexLogs(data.logs);
  for (const h of data.habits) {
    if (h.deleted || h.archived || h.mode === 'avoid') continue;
    const p = progress(h, idx, today);
    if (p.status === 'done' || p.doneToday) continue;
    let score = 25;
    let reason = `${p.hits} of ${p.target} ${h.period === 'day' ? 'today' : `this ${h.period}`}`;
    if (p.missTwiceRisk) { score += 30; reason = "Don't miss twice"; }
    if (p.status === 'behind') { score += 20; reason = `${p.target - p.hits} to go, ${p.daysLeft} day${p.daysLeft === 1 ? '' : 's'} left`; }
    if (energy === 'low') score += 5;
    cards.push({ kind: 'habit', id: h.id, habit: h, progress: p, reason, score });
  }

  return cards.sort((a, b) => b.score - a.score);
}
