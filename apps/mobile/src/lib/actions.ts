import { addDays, breakDown, habitFrom, parseCapture, ymd, type Guess, type Habit, type Item, type Mission } from '@orbit/core';
import { store } from './store';
import { offerUndo } from './undo';

/** Save a capture straight to where it belongs, so nothing has to be sorted twice. */
export function saveCapture({ kind, text, notes }: { kind: Guess; text: string; notes?: string }) {
  if (kind === 'routine') return store.add<Habit>({ type: 'habit', ...habitFrom(text) });
  if (kind !== 'task') return store.add<Item>({ type: 'item', kind, title: text, notes, touchedAt: Date.now() });
  const { title, due, minutes, energy } = parseCapture(text);
  return store.add<Item>({ type: 'item', kind, title: title || text, due, minutes, energy });
}

/** Mark an item done; when the last sub-step of a task is done, the parent is done too. */
export function completeItem(id: string) {
  const now = Date.now();
  const it = store.update<Item>(id, { doneAt: now });
  if (it?.parentId) {
    const siblings = store.getSnapshot().items.filter(i => i.parentId === it.parentId);
    if (siblings.every(s => s.doneAt)) store.update<Item>(it.parentId, { doneAt: now });
  }
}

/** Finish a task from the app, with a way back from a mistaken tap. */
export function finishItem(item: Item) {
  const parent = item.parentId ? store.get<Item>(item.parentId) : undefined;
  completeItem(item.id);
  offerUndo(`Done: ${item.title}`, () => {
    store.update<Item>(item.id, { doneAt: undefined });
    if (parent && !parent.doneAt) store.update<Item>(parent.id, { doneAt: undefined });
  });
}

/** Not today: move to tomorrow, with a way back. */
export function moveToTomorrow(items: Item[]) {
  const due = addDays(ymd(), 1);
  for (const i of items) store.update<Item>(i.id, { due, snoozedUntil: undefined });
  offerUndo(items.length === 1 ? `Tomorrow: ${items[0].title}` : `${items.length} moved to tomorrow`, () => {
    for (const i of items) store.update<Item>(i.id, { due: i.due, snoozedUntil: i.snoozedUntil });
  });
}

const restore = (id: string) => store.update(id, { deleted: false });

export function removeWithUndo(rec: Item | Habit | Mission) {
  store.remove(rec.id);
  offerUndo(`Deleted: ${rec.title}`, () => restore(rec.id));
}

/** Turn a task, habit, note or idea into another of those. */
export function changeKind(rec: Item | Habit, to: Guess) {
  const message = `Now ${{ task: 'a task', routine: 'a habit', note: 'a note', idea: 'an idea' }[to]}: ${rec.title}`;
  if (rec.type === 'item' && to !== 'routine') {
    store.update<Item>(rec.id, { kind: to });
    return offerUndo(message, () => store.update<Item>(rec.id, { kind: rec.kind }));
  }
  const made = saveCapture({ kind: to, text: rec.title });
  store.remove(rec.id);
  offerUndo(message, () => { store.remove(made.id); restore(rec.id); });
}

export function splitItem(item: Item) {
  breakDown(item.title).forEach((title, i) =>
    store.add<Item>({ type: 'item', kind: 'task', title, parentId: item.id, missionId: item.missionId, energy: 'low', minutes: 5, order: i, createdAt: Date.now() + i }),
  );
}

export const snooze = (id: string, hours = 2) => store.update<Item>(id, { snoozedUntil: Date.now() + hours * 3600_000 });

export function promoteIdea(idea: Item) {
  const m = store.add<Mission>({ type: 'mission', title: idea.title, why: idea.notes, weeklyGoal: 3 });
  store.add<Item>({ type: 'item', kind: 'task', title: 'Write what "done" looks like for this', missionId: m.id, order: 0, energy: 'low' });
  store.update<Item>(idea.id, { deleted: true });
  return m;
}

export function logHabit(h: Habit, value?: number) {
  store.logHabit(h, ymd(), value);
}
