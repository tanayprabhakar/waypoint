import * as chrono from 'chrono-node';
import { ymd } from './date.ts';
import type { Energy, Habit, Item, Period } from './types.ts';

export type Guess = 'task' | 'idea' | 'note' | 'routine';
const KINDS: Guess[] = ['task', 'idea', 'note', 'routine'];

export interface Parsed {
  title: string;
  guess: Guess;
  confidence: number;
  due?: string;
  minutes?: number;
  energy?: Energy;
  repeat?: { target: number; period: Period };
}

const WORD_NUM: Record<string, number> = { once: 1, twice: 2, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7 };

/** Detect "every day", "3x a week", "twice a month", "every monday", "weekly". */
export function parseRepeat(text: string): { target: number; period: Period } | undefined {
  const t = text.toLowerCase();
  if (/\b(every ?day|daily|each day|every morning|every night|every evening)\b/.test(t)) return { target: 1, period: 'day' };
  const n = t.match(/\b(\d+|once|twice|one|two|three|four|five|six|seven)\s*(x|times)?\s*(a|per|\/|every)\s*(day|week|month)\b/);
  if (n) {
    const num = Number(n[1]) || WORD_NUM[n[1]] || 1;
    return { target: num, period: n[4] as Period };
  }
  if (/\bevery (mon|tue|wed|thu|fri|sat|sun)[a-z]*\b/.test(t) || /\b(weekly|every week|each week)\b/.test(t)) return { target: 1, period: 'week' };
  if (/\b(monthly|every month|each month)\b/.test(t)) return { target: 1, period: 'month' };
  return undefined;
}

function parseMinutes(t: string): number | undefined {
  const m = t.match(/\b(\d+)\s*(m|min|mins|minutes|h|hr|hrs|hours)\b/i);
  if (!m) return undefined;
  const n = Number(m[1]);
  return /^h/i.test(m[2]) ? n * 60 : n;
}

const RULES: [RegExp, Guess, number][] = [
  [/\b(what if|maybe|could|idea|someday|imagine|would be (cool|nice)|app (for|that)|startup|concept)\b/i, 'idea', 2],
  [/\?\s*$/, 'idea', 1],
  [/^(call|buy|email|text|send|pay|book|fix|finish|submit|clean|write|pick up|schedule|cancel|reply|order|return|renew|check|update|prepare|review|ask|tell|move)\b/i, 'task', 2],
  [/\b(tomorrow|today|tonight|by (mon|tue|wed|thu|fri|sat|sun)|deadline|due)\b/i, 'task', 1.5],
  [/\b(remember that|note:|learned|quote|password hint|my size|wifi|address is)\b/i, 'note', 2],
  [/\b(every|daily|weekly|monthly|habit|routine|times a week|x a week)\b/i, 'routine', 2.5],
];

const tokens = (s: string) => s.toLowerCase().match(/[a-z0-9']+/g)?.filter(w => w.length > 2) ?? [];

/**
 * Naive Bayes trained on what the person actually did with past captures:
 * every sorted item is a labelled example, every habit title counts as a routine.
 * No external model or tokens; it improves with each inbox swipe.
 */
export function trainModel(items: Item[], habits: Habit[]) {
  const counts: Record<string, Record<string, number>> = {};
  const docs: Record<string, number> = {};
  const add = (label: Guess, text: string) => {
    docs[label] = (docs[label] ?? 0) + 1;
    const c = (counts[label] ??= {});
    for (const w of tokens(text)) c[w] = (c[w] ?? 0) + 1;
  };
  for (const i of items) if (!i.deleted && i.kind !== 'inbox' && !i.parentId) add(i.kind as Guess, i.title);
  for (const h of habits) if (!h.deleted) add('routine', h.title);
  const vocab = new Set(Object.values(counts).flatMap(Object.keys)).size || 1;
  const total = Object.values(docs).reduce((a, b) => a + b, 0);

  return (text: string): Record<Guess, number> | null => {
    if (total < 8) return null; // too little history to be useful yet
    const out = {} as Record<Guess, number>;
    for (const k of KINDS) {
      const c = counts[k] ?? {};
      const n = Object.values(c).reduce((a, b) => a + b, 0);
      let lp = Math.log(((docs[k] ?? 0) + 1) / (total + KINDS.length));
      for (const w of tokens(text)) lp += Math.log(((c[w] ?? 0) + 1) / (n + vocab));
      out[k] = lp;
    }
    // softmax into probabilities
    const max = Math.max(...Object.values(out));
    let sum = 0;
    for (const k of KINDS) sum += out[k] = Math.exp(out[k] - max);
    for (const k of KINDS) out[k] /= sum;
    return out;
  };
}

export type Model = ReturnType<typeof trainModel>;

export function parseCapture(raw: string, model?: Model, now = new Date()): Parsed {
  let title = raw.trim().replace(/\s+/g, ' ');
  const repeat = parseRepeat(title);
  const minutes = parseMinutes(title);

  let due: string | undefined;
  if (!repeat) {
    const hit = chrono.parse(title, now, { forwardDate: true })[0];
    if (hit) {
      due = ymd(hit.start.date());
      // strip the date phrase so the title reads cleanly ("call mom tomorrow" -> "call mom")
      const cut = (title.slice(0, hit.index) + title.slice(hit.index + hit.text.length)).replace(/\s+(on|by|at)\s*$/i, '').trim();
      if (cut.length > 2) title = cut.replace(/\s{2,}/g, ' ');
    }
  }

  const score: Record<Guess, number> = { task: 0.5, idea: 0, note: 0, routine: 0 };
  for (const [re, g, w] of RULES) if (re.test(raw)) score[g] += w;
  if (repeat) score.routine += 3;
  if (due) score.task += 1;

  const learned = model?.(raw);
  if (learned) for (const k of KINDS) score[k] += learned[k] * 3;

  const ranked = KINDS.map(k => [k, score[k]] as const).sort((a, b) => b[1] - a[1]);
  const [best, second] = ranked;
  const confidence = Math.max(0.35, Math.min(0.98, (best[1] - second[1]) / (best[1] + 0.5) + 0.4));

  let energy: Energy | undefined;
  if (minutes !== undefined) energy = minutes <= 10 ? 'low' : minutes >= 60 ? 'high' : 'med';
  else if (/\b(quick|small|easy|tiny)\b/i.test(raw)) energy = 'low';
  else if (/\b(deep|plan|design|write|research|build)\b/i.test(raw)) energy = 'high';

  if (title) title = title[0].toUpperCase() + title.slice(1);
  return { title, guess: best[0], confidence, due, minutes, energy, repeat };
}

/** Split a brain dump into things to save: one per line, except a note, which keeps its extra lines as the body. */
export function captureLines(text: string, kind?: Guess, model?: Model): { kind: Guess; text: string; notes?: string }[] {
  const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
  if (kind === 'note' && lines.length) return [{ kind, text: lines[0], notes: lines.slice(1).join('\n') || undefined }];
  return lines.map(l => ({ kind: kind ?? parseCapture(l, model).guess, text: l }));
}

/** Turn "gym 3x a week" into a habit; once a day when no rhythm is given. */
export function habitFrom(text: string): Pick<Habit, 'title' | 'mode' | 'target' | 'period'> {
  const { title } = parseCapture(text);
  const bare = title.replace(/\b(every ?day|daily|every (morning|night|evening|week|month)|weekly|monthly|\d+\s*(x|times)\s*(a|per)\s*(day|week|month))\b/gi, '').replace(/\s{2,}/g, ' ').trim();
  return { title: bare || title, mode: 'check', ...(parseRepeat(text) ?? { target: 1, period: 'day' }) };
}

/** Rule-based "break it down": a few concrete first steps from the task's verb. */
export function breakDown(title: string): string[] {
  const t = title.toLowerCase();
  const plans: [RegExp, string[]][] = [
    [/\b(write|draft|blog|post|essay|report|doc)\b/, ['Open a blank doc and write the title', 'List 3 bullet points you want to say', 'Write one rough sentence per bullet', 'Read it once and fix the worst line']],
    [/\b(email|reply|message|text)\b/, ['Open the thread', 'Write a 2-line reply, no polishing', 'Send it']],
    [/\b(call|phone)\b/, ['Find the number', 'Write the one thing you need from the call', 'Dial']],
    [/\b(book|appointment|dentist|doctor|haircut|reserve)\b/, ['Find the number or booking page', 'Pick a time that works', 'Book it']],
    [/\b(buy|order|shop|groceries|get more)\b/, ['Add it to your cart or shopping list', 'Check out, or go get it']],
    [/\b(clean|tidy|organi[sz]e|declutter)\b/, ['Set a 10-minute timer', 'Clear one surface only', 'Take out anything that is trash']],
    [/\b(pay|bill|tax|invoice|bank)\b/, ['Open the banking app or site', 'Find the amount and due date', 'Pay or schedule it', 'Screenshot the receipt']],
    [/\b(learn|study|course|read)\b/, ['Pick the single next chapter or lesson', 'Do 15 minutes of it', 'Write one line about what stuck']],
    [/\b(build|code|app|feature|fix|bug)\b/, ['Write down what "done" looks like in one line', 'Open the project and find the file', 'Make the smallest change that moves it', 'Run it once']],
    [/\b(plan|organi[sz]e trip|trip|event|party)\b/, ['Write the date and budget', 'List 3 things that must be booked', 'Book the first one']],
    [/\b(apply|application|resume|cv|job)\b/, ['Open the listing and save it', 'Update one section of your resume', 'Fill in the form fields', 'Submit']],
  ];
  for (const [re, steps] of plans) if (re.test(t)) return steps;
  return ['Write what "done" means in one line', 'Do the first 5 minutes of it', 'Decide the next tiny step'];
}
