import { test } from 'node:test';
import assert from 'node:assert/strict';
import { captureLines, habitFrom, parseCapture, parseRepeat, trainModel } from './classify.ts';
import { addDays, dayLabel, weekStart, ymd } from './date.ts';
import { progress, indexLogs, scorer, bounceBack } from './score.ts';
import { rankNow, taskBuckets } from './now.ts';
import { createStore, type KV } from './store.ts';
import { loadSample } from './sample.ts';
import { findPatterns, weeklyReport } from './insights.ts';
import { decodePair, encodePair } from './pair.ts';
import type { Habit, Item } from './types.ts';

const memKV = (): KV => { const m = new Map<string, string>(); return { get: k => m.get(k) ?? null, set: (k, v) => void m.set(k, v) }; };

test('repeat detection', () => {
  assert.deepEqual(parseRepeat('gym 3x a week'), { target: 3, period: 'week' });
  assert.deepEqual(parseRepeat('stretch every morning'), { target: 1, period: 'day' });
  assert.deepEqual(parseRepeat('call mom twice a month'), { target: 2, period: 'month' });
  assert.deepEqual(parseRepeat('water plants every monday'), { target: 1, period: 'week' });
  assert.equal(parseRepeat('call mom'), undefined);
});

test('capture parsing strips dates and guesses kind', () => {
  const now = new Date(2026, 11, 12, 10);
  const a = parseCapture('call dentist tomorrow', undefined, now);
  assert.equal(a.title, 'Call dentist');
  assert.equal(a.due, '2026-12-13');
  assert.equal(a.guess, 'task');
  assert.equal(parseCapture('what if the app had a focus room', undefined, now).guess, 'idea');
  assert.equal(parseCapture('stretch every morning', undefined, now).guess, 'routine');
  assert.equal(parseCapture('write blog post 45 min', undefined, now).minutes, 45);
});

test('a brain dump saves one thing per line, a note stays whole', () => {
  assert.deepEqual(captureLines('buy milk\n\n gym 3x a week \nwhat if we moved'), [
    { kind: 'task', text: 'buy milk' }, { kind: 'routine', text: 'gym 3x a week' }, { kind: 'idea', text: 'what if we moved' },
  ]);
  assert.deepEqual(captureLines('Wifi\nname: home\npass: x', 'note'), [{ kind: 'note', text: 'Wifi', notes: 'name: home\npass: x' }]);
  assert.deepEqual(captureLines(' \n ', 'note'), []);
});

test('habit from text', () => {
  assert.deepEqual(habitFrom('gym 3x a week'), { title: 'Gym', mode: 'check', target: 3, period: 'week' });
  assert.deepEqual(habitFrom('floss'), { title: 'Floss', mode: 'check', target: 1, period: 'day' });
});

test('dates read like people say them', () => {
  const today = '2026-12-13'; // Sunday
  assert.equal(dayLabel(today, today), 'Today');
  assert.equal(dayLabel('2026-12-14', today), 'Tomorrow');
  assert.equal(dayLabel('2026-12-12', today), 'Yesterday');
  assert.notEqual(dayLabel('2026-12-20', today), dayLabel(today, today));
});

test('learned model follows past sorting', () => {
  const mk = (title: string, kind: Item['kind']): Item => ({ id: title, type: 'item', kind, title, createdAt: 0, updatedAt: 0 });
  const items = [
    ...['guitar riff idea', 'guitar pedal board', 'guitar tone experiment', 'guitar looper song', 'guitar tuning'].map(t => mk(t, 'idea')),
    ...['buy milk', 'buy eggs', 'buy bread', 'pay rent'].map(t => mk(t, 'task')),
  ];
  const model = trainModel(items, []);
  const p = parseCapture('guitar chords', model);
  assert.equal(p.guess, 'idea');
});

test('habit progress and never-miss-twice', () => {
  const today = '2026-12-10'; // Thursday
  const h: Habit = { id: 'g', type: 'habit', title: 'Gym', mode: 'check', target: 3, period: 'week', createdAt: 0, updatedAt: 0 };
  const logs = [{ id: 'l1', type: 'log' as const, habitId: 'g', date: weekStart(today), value: 1, createdAt: 0, updatedAt: 0 }];
  const p = progress(h, indexLogs(logs), today);
  assert.equal(p.hits, 1);
  assert.equal(p.status, 'ok');
  const daily: Habit = { ...h, id: 'd', period: 'day', target: 1 };
  assert.equal(progress(daily, indexLogs([]), today).missTwiceRisk, true);
});

test('store, sample data, score, now, insights all hang together', () => {
  const store = createStore(memKV());
  const today = ymd();
  loadSample(store, today);
  const s = store.getSnapshot();
  assert.ok(s.habits.length >= 5 && s.missions.length === 3);
  const sc = scorer(s);
  const r = sc.rolling(today, 4);
  assert.ok(r.total !== null && r.total > 0 && r.total <= 100, 'score in range: ' + r.total);
  const series = Array.from({ length: 56 }, (_, i) => sc.day(addDays(today, i - 55)));
  assert.ok(series.filter(d => d.total !== null).length > 40);
  const roll = Array.from({ length: 50 }, (_, i) => sc.rolling(addDays(today, i - 49)));
  assert.equal(typeof bounceBack(roll), 'number', JSON.stringify(roll.map(r => r.total)));
  const cards = rankNow(s, today, 'low');
  assert.ok(cards.length > 3);
  // only one step per mission is offered
  const missionCards = cards.filter(c => c.kind === 'item' && c.item.missionId);
  assert.equal(new Set(missionCards.map(c => c.kind === 'item' && c.item.missionId)).size, missionCards.length);
  const rep = weeklyReport(s, today, 4);
  assert.ok(rep.lines.length > 0);
  findPatterns(s, today); // must not throw
});

test('check habits toggle', () => {
  const store = createStore(memKV());
  const h = store.add<Habit>({ type: 'habit', title: 'x', mode: 'check', target: 1, period: 'day' });
  store.logHabit(h, '2026-01-01');
  assert.equal(store.getSnapshot().logs.length, 1);
  store.logHabit(h, '2026-01-01');
  assert.equal(store.getSnapshot().logs.length, 0);
});

test('pair payload round trip', () => {
  const p = { server: 'http://10.0.0.2:8787', session: 'abc', code: 'x y' };
  assert.deepEqual(decodePair(encodePair(p)), p);
  assert.equal(decodePair('hello'), null);
});

test('second brain helpers', async () => {
  const { extractUrls, extractTags, extractWikiLinks, linkGraph, related, deriveFromText } = await import('./brain.ts');
  assert.deepEqual(extractUrls('see https://example.com/a?b=1, and http://x.io.'), ['https://example.com/a?b=1', 'http://x.io']);
  assert.deepEqual(extractTags('#Reading list #adhd and #adhd'), ['reading', 'adhd']);
  assert.deepEqual(extractWikiLinks('ties into [[Launch side project]]'), ['Launch side project']);
  const mk = (id: string, title: string, notes = '', kind: Item['kind'] = 'note'): Item => ({ id, type: 'item', kind, title, notes, ...deriveFromText({ title, notes }), createdAt: 0, updatedAt: 0 });
  const a = mk('a', 'Podcast idea', 'links to [[Audio gear]] #audio', 'idea');
  const b = mk('b', 'Audio gear', 'mic options #audio');
  const g = linkGraph([a, b], []);
  assert.equal(g.back.get('b')?.[0].id, 'a');
  assert.equal(related(b, [a, b])[0].id, 'a');
});

test('task buckets: unfinished rolls into today, soon, someday', () => {
  const t = (id: string, extra: Partial<Item> = {}): Item => ({ id, type: 'item', kind: 'task', title: id, createdAt: 1, updatedAt: 1, ...extra });
  const b = taskBuckets([
    t('old', { due: '2026-12-10' }), t('now', { due: '2026-12-13' }), t('anytime'), t('later', { due: '2026-12-20' }),
    t('park', { someday: true, due: '2026-12-01' }), t('done', { doneAt: 5 }), t('step', { missionId: 'm' }), t('idea', { kind: 'idea' }),
  ], '2026-12-13');
  assert.deepEqual(b.today.map(i => i.id), ['old', 'now', 'anytime']);
  assert.deepEqual(b.soon.map(i => i.id), ['later']);
  assert.deepEqual(b.someday.map(i => i.id), ['park']);
  // someday tasks never surface as the Now card
  const cards = rankNow({ items: [t('park', { someday: true })], habits: [], logs: [], missions: [], days: [] }, '2026-12-13', 'med');
  assert.equal(cards.length, 0);
});

test('a task moved to tomorrow leaves today and comes back tomorrow', () => {
  const task: Item = { id: 't', type: 'item', kind: 'task', title: 't', due: '2026-12-14', createdAt: 1, updatedAt: 1 };
  const data = { items: [task], habits: [], logs: [], missions: [], days: [] };
  assert.equal(rankNow(data, '2026-12-13', 'med').length, 0);
  assert.equal(rankNow(data, '2026-12-14', 'med').length, 1);
  assert.equal(rankNow(data, '2026-12-15', 'med').length, 1);
});

test('steps of a deleted task stop surfacing', () => {
  const t = (id: string, extra: Partial<Item> = {}): Item => ({ id, type: 'item', kind: 'task', title: id, createdAt: 1, updatedAt: 1, ...extra });
  const data = { items: [t('parent', { deleted: true }), t('step', { parentId: 'parent' })], habits: [], logs: [], missions: [], days: [] };
  assert.equal(rankNow(data, '2026-12-13', 'med').length, 0);
});

test('tiny starts for errands', async () => {
  const { breakDown } = await import('./classify.ts');
  assert.equal(breakDown('Buy printer ink')[0], 'Add it to your cart or shopping list');
  assert.equal(breakDown('Book dentist')[0], 'Find the number or booking page');
});
