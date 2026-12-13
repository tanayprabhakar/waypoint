import { breakDown, ymd, type Habit, type Item, type Mission } from '@orbit/core';
import { store } from './store';

/** Mark an item done; when the last sub-step of a task is done, the parent is done too. */
export function completeItem(id: string) {
  const now = Date.now();
  const it = store.update<Item>(id, { doneAt: now });
  if (it?.parentId) {
    const siblings = store.getSnapshot().items.filter(i => i.parentId === it.parentId);
    if (siblings.every(s => s.doneAt)) store.update<Item>(it.parentId, { doneAt: now });
  }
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
