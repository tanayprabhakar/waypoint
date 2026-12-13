export type Energy = 'low' | 'med' | 'high';
export type ItemKind = 'inbox' | 'task' | 'idea' | 'note';

/** Every synced record shares these fields. Sync is last-write-wins on `updatedAt`. */
export interface Base {
  id: string;
  createdAt: number;
  updatedAt: number;
  deleted?: boolean;
}

/** A capture. Starts as `inbox`, becomes a task, idea or note during the sweep. */
export interface Item extends Base {
  type: 'item';
  kind: ItemKind;
  /** What the classifier guessed at capture time; confirmed or overridden in the sweep. */
  guess?: ItemKind | 'routine';
  title: string;
  notes?: string;
  energy?: Energy;
  minutes?: number;
  due?: string; // YYYY-MM-DD
  missionId?: string;
  parentId?: string; // set on sub-steps from "break it down"
  order?: number;
  doneAt?: number;
  snoozedUntil?: number;
  /** Parked on purpose: kept out of Today and the Now card until brought back. */
  someday?: boolean;
  /** Ideas only: how many times it was watered, and when it was last touched. */
  water?: number;
  touchedAt?: number;
  composted?: boolean;
  /** Second brain: #tags, link previews, and a one-line distilled takeaway. */
  tags?: string[];
  links?: LinkPreview[];
  summary?: string;
  pinned?: boolean;
}

export interface LinkPreview {
  url: string;
  title?: string;
  description?: string;
  image?: string;
  site?: string;
  fetchedAt?: number;
  failed?: boolean;
}

export type HabitMode = 'check' | 'amount' | 'avoid';
export type Period = 'day' | 'week' | 'month';

/** An "orbit": a routine or habit that repeats. */
export interface Habit extends Base {
  type: 'habit';
  title: string;
  mode: HabitMode;
  /** How many hits per period count as on target, e.g. 3 per week. */
  target: number;
  period: Period;
  /** For `amount` habits: how much counts as one hit (e.g. 20 minutes). */
  amount?: number;
  unit?: string;
  /** Optional stack: this habit follows another one. */
  after?: string;
  archived?: boolean;
}

/** One day's entry for a habit. For `avoid` habits a log means "slipped". */
export interface Log extends Base {
  type: 'log';
  habitId: string;
  date: string; // YYYY-MM-DD
  value: number;
}

export interface Mission extends Base {
  type: 'mission';
  title: string;
  why?: string;
  /** Steps per week that count as full momentum for the score. */
  weeklyGoal?: number;
  archived?: boolean;
}

/** One record per calendar day; id is the date. */
export interface Day extends Base {
  type: 'day';
  date: string;
  energy?: Energy;
  wins: string[]; // item ids picked at morning launch
  landed?: string; // evening note
  launchedAt?: number;
  landedAt?: number;
}

export type Rec = Item | Habit | Log | Mission | Day;
export type RecType = Rec['type'];
