import { addDays, parseYmd, ymd } from './date.ts';
import { uid, type Store } from './store.ts';
import type { Day, Habit, Item, Log, Mission } from './types.ts';

/** Sample ids start with "sample-": they never sync and can be removed in one go. */
const sid = () => 'sample-' + uid();

/** Fills an empty store with eight weeks of believable history, for trying the app out. */
export function loadSample(store: Store, today = ymd()) {
  let seed = 42;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const start = addDays(today, -56);
  const at = (d: string, h = 9) => parseYmd(d).getTime() + h * 3600000;

  const habit = (title: string, mode: Habit['mode'], target: number, period: Habit['period'], extra: Partial<Habit> = {}) =>
    store.add<Habit>({ id: sid(), type: 'habit', title, mode, target, period, createdAt: at(start), ...extra });
  const gym = habit('Gym', 'check', 3, 'week');
  const read = habit('Read', 'amount', 1, 'day', { amount: 20, unit: 'min' });
  const plan = habit('5-min planning', 'check', 1, 'day');
  const phone = habit('No phone after 11pm', 'avoid', 1, 'day');
  const bills = habit('Pay bills', 'check', 1, 'month');
  const gymCallHome = habit('Call home', 'check', 1, 'week');

  const mission = (title: string, why: string, steps: string[], doneCount: number): Mission => {
    const m = store.add<Mission>({ id: sid(), type: 'mission', title, why, weeklyGoal: 2, createdAt: at(start) });
    steps.forEach((t, i) => {
      const doneDay = i < doneCount ? addDays(start, Math.floor(((i + 1) / (doneCount + 1)) * 54)) : undefined;
      store.add<Item>({ id: sid(), type: 'item', kind: 'task', title: t, missionId: m.id, order: i, energy: i % 3 === 0 ? 'high' : 'med', createdAt: at(start), doneAt: doneDay ? at(doneDay, 15) : undefined });
    });
    return m;
  };
  const ms = [
  mission('Launch side project', 'Ship something people can use by March', ['Write the problem in one paragraph', 'Sketch 3 main screens', 'Set up the repo', 'Build capture screen', 'Write the landing page headline', 'Pick a name and domain', 'Show it to 3 friends'], 4),
  mission('Get fit', 'Feel strong and sleep better', ['Book a gym induction', 'Pick a 3-day program', 'Buy proper shoes', 'Run 5k without stopping'], 3),
  mission('Sort finances', 'Stop worrying about money', ['List every subscription', 'Cancel 2 unused ones', 'Set up auto-save', 'Make a simple budget'], 1),
  ];
  const smallSteps = ['Research options', 'Draft notes', 'Message someone for advice', 'Tidy the plan', 'Read one article', 'Try a first version', 'Review progress'];

  for (let d = start; d <= today; d = addDays(d, 1)) {
    const k = (parseYmd(d).getTime() - parseYmd(start).getTime()) / 86400000;
    const good = 0.5 + (k / 56) * 0.4; // slowly improving
    const dow = parseYmd(d).getDay();
    const dip = k >= 34 && k <= 40; // one rough week to bounce back from
    const launched = !dip && rnd() < good + 0.1;
    const p = launched ? good + 0.15 : good - 0.1;
    const pp = dip ? 0.05 : dow === 1 ? p - 0.2 : p;
    if (d === today) break; // leave today for the person
    const wins: string[] = [];
    if (launched) {
      for (const t of ['Answer emails', 'Groceries', 'Laundry'].slice(0, 1 + Math.floor(rnd() * 3))) {
        const w = store.add<Item>({ id: sid(), type: 'item', kind: 'task', title: t, createdAt: at(d, 8), doneAt: rnd() < pp + 0.15 ? at(d, 14) : undefined });
        if (!w.doneAt) store.update<Item>(w.id, { deleted: true });
        wins.push(w.id);
      }
      store.add<Day>({ id: 'sample-day:' + d, type: 'day', date: d, energy: (['low', 'med', 'high'] as const)[Math.floor(rnd() * 3)], launchedAt: at(d, 8), wins });
    }
    if (rnd() < pp * 0.55) {
      const m = ms[Math.floor(rnd() * ms.length)];
      store.add<Item>({ id: sid(), type: 'item', kind: 'task', title: smallSteps[Math.floor(rnd() * smallSteps.length)], missionId: m.id, createdAt: at(d, 9), doneAt: at(d, 16) });
    }
    if (dow === 0 && rnd() < pp + 0.2) store.add<Log>({ id: sid(), type: 'log', habitId: gymCallHome.id, date: d, value: 1, createdAt: at(d, 19) });
    if ([1, 3, 5].includes(dow) && rnd() < pp + 0.1) store.add<Log>({ id: sid(), type: 'log', habitId: gym.id, date: d, value: 1, createdAt: at(d, 18) });
    if (rnd() < pp) store.add<Log>({ id: sid(), type: 'log', habitId: read.id, date: d, value: rnd() < 0.8 ? 20 + Math.round(rnd() * 15) : 10, createdAt: at(d, 22) });
    if (launched) store.add<Log>({ id: sid(), type: 'log', habitId: plan.id, date: d, value: 1, createdAt: at(d, 8) });
    if (rnd() > pp + 0.25) store.add<Log>({ id: sid(), type: 'log', habitId: phone.id, date: d, value: 1, createdAt: at(d, 23) });
    if (d.endsWith('-03')) store.add<Log>({ id: sid(), type: 'log', habitId: bills.id, date: d, value: 1, createdAt: at(d, 12) });
  }

  const task = (title: string, extra: Partial<Item> = {}) => store.add<Item>({ id: sid(), type: 'item', kind: 'task', title, ...extra });
  task('Reply to landlord about the leak', { due: today, energy: 'low', minutes: 10 });
  task('Renew passport', { due: addDays(today, 4), energy: 'med' });
  task('Buy birthday gift for Sam', { due: addDays(today, 2), energy: 'low' });
  task('Clean the desk', { energy: 'low', minutes: 15 });

  const idea = (title: string, notes: string, ageDays: number, water = 0) =>
    store.add<Item>({ id: sid(), type: 'item', kind: 'idea', title, notes, water, createdAt: at(addDays(today, -ageDays)), touchedAt: at(addDays(today, -Math.min(ageDays, 3 + ageDays / 3))) });
  idea('A podcast about building in public', 'Weekly 20 min, solo at first #audio', 12, 2);
  idea('Plant shelf by the window', '', 40);
  idea('Learn to make fresh pasta', 'Saw a class nearby', 6, 1);
  idea('Newsletter of tiny tools I use', '', 52);
  store.add<Item>({ id: sid(), type: 'item', kind: 'note', title: 'Wifi at the cafe: corner table has the best signal', createdAt: at(addDays(today, -20)) });
  const note = (title: string, notes: string, ageDays: number, summary?: string) =>
    store.add<Item>({ id: sid(), type: 'item', kind: 'note', title, notes, summary, createdAt: at(addDays(today, -ageDays)), touchedAt: at(addDays(today, -ageDays)) });
  note('Atomic habits, chapter 2', 'Identity first: "I am someone who trains". Pairs with [[Get fit]] and the #habits orbit ideas. https://jamesclear.com/atomic-habits', 18, 'Every action is a vote for the person you want to become.');
  note('Building a second brain', 'Capture, organise, distil, express. Projects, areas, resources, archive. #pkm https://www.buildingasecondbrain.com', 11, 'Organise by what it is for, not where it came from.');
  note('Podcast gear list', 'Mic shortlist for [[A podcast about building in public]] #audio\nhttps://en.wikipedia.org/wiki/Shure_SM7B', 9);
  note('Focus music that works', 'Brown noise for writing, lo-fi for admin. #focus #adhd', 30, 'Brown noise for deep work.');

  for (const t of ['call dentist tomorrow', 'what if the app had a focus room with others', 'stretch every morning', 'quick: order printer ink'])
    store.add<Item>({ id: sid(), type: 'item', kind: 'inbox', title: t });
}
