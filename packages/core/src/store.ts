import type { Data } from './score.ts';
import type { Day, Habit, Item, Log, Mission, Rec, RecType } from './types.ts';
import { ymd } from './date.ts';
import { deriveFromText, safeHttpUrl } from './brain.ts';
import type { LinkPreview } from './types.ts';

/** Where a device keeps its copy. localStorage on web, expo-sqlite kv-store on the phone. */
export interface KV {
  get(key: string): string | null | Promise<string | null>;
  set(key: string, value: string): void | Promise<void>;
  remove?(key: string): void | Promise<void>;
}

export interface Auth {
  server: string; // e.g. http://192.168.1.20:8787
  token: string;
  deviceId: string;
  accountId: string;
}

export type SyncState = 'off' | 'idle' | 'syncing' | 'offline' | 'revoked';

export interface Snapshot extends Data {
  version: number;
  auth: Auth | null;
  sync: SyncState;
  lastSyncAt: number | null;
  pending: number;
}

const KEY = 'orbit.v1';

export function uid(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return 'r' + Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

type NewRec<T extends Rec> = Omit<T, 'id' | 'createdAt' | 'updatedAt'> & Partial<Pick<T, 'id' | 'createdAt'>>;

export function createStore(kv: KV, opts: { deviceName?: string; WebSocket?: typeof WebSocket; wipeOnRevoke?: boolean } = {}) {
  const recs = new Map<string, Rec>();
  const dirty = new Set<string>();
  let cursor = 0;
  let auth: Auth | null = null;
  let sync: SyncState = 'off';
  let lastSyncAt: number | null = null;
  let snap: Snapshot | null = null;
  let version = 0;
  const subs = new Set<() => void>();
  let saveTimer: ReturnType<typeof setTimeout> | null = null;
  let syncTimer: ReturnType<typeof setTimeout> | null = null;
  let ws: WebSocket | null = null;
  let wsRetry = 1000;
  let syncing: Promise<void> | null = null;
  // set when the saved copy couldn't be read: never overwrite it with an empty store
  let loadFailed = false;
  // ids the server refused (too big, bad clock); kept dirty but not resent until they change
  const rejected = new Set<string>();

  function emit() {
    version++;
    snap = null;
    for (const f of subs) f();
  }

  function snapshot(): Snapshot {
    if (snap) return snap;
    const data: Data = { items: [], habits: [], logs: [], missions: [], days: [] };
    for (const r of recs.values()) {
      if (r.deleted) continue;
      if (r.type === 'item') data.items.push(r);
      else if (r.type === 'habit') data.habits.push(r);
      else if (r.type === 'log') data.logs.push(r);
      else if (r.type === 'mission') data.missions.push(r);
      else if (r.type === 'day') data.days.push(r);
    }
    data.items.sort((a, b) => b.createdAt - a.createdAt);
    return (snap = { ...data, version, auth, sync, lastSyncAt, pending: sendable().length });
  }

  function persist() {
    if (saveTimer) return;
    saveTimer = setTimeout(() => void flush(), 150);
  }

  /** Save now. Short-lived callers (a home-screen widget tap) must await this before they exit. */
  async function flush() {
    if (saveTimer) clearTimeout(saveTimer);
    saveTimer = null;
    if (loadFailed) return;
    await kv.set(KEY, JSON.stringify({ recs: [...recs.values()], dirty: [...dirty], cursor, auth, lastSyncAt, dayFix: true }));
  }

  async function load() {
    let raw: string | null;
    try { raw = await kv.get(KEY); }
    catch (e) { loadFailed = true; throw e; }
    if (raw) {
      try {
        const s = JSON.parse(raw);
        for (const r of s.recs ?? []) recs.set(r.id, r);
        for (const id of s.dirty ?? []) dirty.add(id);
        // older servers refused day records ("day:" ids) and they were never resent
        if (!s.dayFix) for (const r of recs.values()) if (r.type === 'day' && !r.id.startsWith('sample-')) dirty.add(r.id);
        cursor = s.cursor ?? 0;
        auth = s.auth ?? null;
        lastSyncAt = s.lastSyncAt ?? null;
      } catch {
        // a corrupt save should not brick the app; start clean but keep the raw copy
        await kv.set(KEY + '.corrupt', raw);
      }
    }
    sync = auth ? 'idle' : 'off';
    emit();
    if (auth) { connect(); void syncNow(); retryPreviews(); }
  }

  const DAY_MS = 86_400_000;
  // a failed preview is tried again a day later, in case the server was just unreachable
  const needsPreview = (l: LinkPreview) => !l.fetchedAt || (l.failed && Date.now() - l.fetchedAt > DAY_MS);
  function retryPreviews() {
    for (const r of recs.values()) if (r.type === 'item' && r.links?.some(needsPreview)) void fetchPreviews(r.id);
  }

  function write(r: Rec) {
    recs.set(r.id, r);
    dirty.add(r.id);
    rejected.delete(r.id);
    persist();
    emit();
    scheduleSync();
  }

  function add<T extends Rec>(r: NewRec<T>): T {
    const now = Date.now();
    let rec = { ...r, id: r.id ?? uid(), createdAt: r.createdAt ?? now, updatedAt: now } as T;
    if (rec.type === 'item') rec = { ...rec, ...deriveFromText(rec) };
    write(rec);
    if (rec.type === 'item') void fetchPreviews(rec.id);
    return rec;
  }

  function update<T extends Rec>(id: string, patch: Partial<T>): T | undefined {
    const cur = recs.get(id);
    if (!cur) return;
    let next = { ...cur, ...patch, id, updatedAt: Math.max(Date.now(), cur.updatedAt + 1) } as T;
    const textChanged = next.type === 'item' && ('title' in patch || 'notes' in patch);
    if (textChanged && next.type === 'item') next = { ...next, ...deriveFromText(next) };
    write(next);
    if (textChanged) void fetchPreviews(id);
    return next;
  }

  /** Ask the server for title, description and image of each new link on an item. */
  const inflight = new Set<string>();
  async function fetchPreviews(id: string) {
    const it = recs.get(id);
    if (!auth || !it || it.type !== 'item' || !it.links) return;
    for (const l of it.links) {
      if (!needsPreview(l) || inflight.has(l.url)) continue;
      inflight.add(l.url);
      let got: LinkPreview;
      try {
        const p = await api<LinkPreview>('/api/preview?url=' + encodeURIComponent(l.url));
        got = {
          url: l.url,
          fetchedAt: Date.now(),
          title: typeof p.title === 'string' ? p.title.slice(0, 300) : undefined,
          description: typeof p.description === 'string' ? p.description.slice(0, 500) : undefined,
          site: typeof p.site === 'string' ? p.site.slice(0, 100) : undefined,
          image: safeHttpUrl(p.image),
        };
      }
      catch { got = { url: l.url, fetchedAt: Date.now(), failed: true }; }
      inflight.delete(l.url);
      const now = recs.get(id);
      if (!now || now.type !== 'item' || !now.links) continue;
      const links = now.links.map(x => (x.url === l.url ? got : x));
      recs.set(id, { ...now, links, updatedAt: Math.max(Date.now(), now.updatedAt + 1) });
      dirty.add(id);
      persist();
      emit();
      scheduleSync();
    }
  }

  const remove = (id: string) => update(id, { deleted: true } as Partial<Rec>);
  const get = <T extends Rec>(id: string) => recs.get(id) as T | undefined;

  // ---- domain helpers -------------------------------------------------------

  function today(date = ymd()): Day {
    return (recs.get('day:' + date) as Day | undefined) ?? { id: 'day:' + date, type: 'day', date, wins: [], createdAt: 0, updatedAt: 0 };
  }

  function setDay(date: string, patch: Partial<Day>) {
    const cur = today(date);
    if (cur.createdAt) update<Day>(cur.id, patch);
    else add<Day>({ ...cur, ...patch, id: cur.id, type: 'day' });
  }

  /** Log a habit for a day. For check habits this toggles. */
  function logHabit(h: Habit, date: string, value?: number) {
    const existing = [...recs.values()].find(
      (r): r is Log => r.type === 'log' && !r.deleted && r.habitId === h.id && r.date === date,
    );
    if (h.mode === 'check' || (h.mode === 'avoid' && value === undefined)) {
      if (existing) return remove(existing.id);
      return add<Log>({ type: 'log', habitId: h.id, date, value: 1 });
    }
    const v = value ?? h.amount ?? 1;
    if (existing) return update<Log>(existing.id, { value: existing.value + v });
    return add<Log>({ type: 'log', habitId: h.id, date, value: v });
  }

  // ---- sync -----------------------------------------------------------------

  function scheduleSync(ms = 600) {
    if (!auth) return;
    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => void syncNow(), ms);
  }

  async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (!auth) throw new Error('Not linked');
    const res = await fetch(auth.server + path, {
      ...init,
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + auth.token, ...(init.headers ?? {}) },
    });
    if (res.status === 401) {
      setRevoked();
      throw new Error('This device was unlinked');
    }
    if (!res.ok) throw new Error((await res.text()) || res.statusText);
    return res.json() as Promise<T>;
  }

  function setRevoked() {
    auth = null;
    sync = 'revoked';
    ws?.close();
    ws = null;
    // a computer unlinked from the phone must not keep a readable copy
    if (opts.wipeOnRevoke) { recs.clear(); dirty.clear(); rejected.clear(); cursor = 0; }
    persist();
    emit();
  }

  async function syncNow(): Promise<void> {
    if (!auth) return;
    if (syncing) return syncing;
    syncing = (async () => {
      sync = 'syncing';
      emit();
      try {
        const changes = sendable().slice(0, 1000).map(id => recs.get(id)!).filter(Boolean);
        const res = await api<{ cursor: number; changes: Rec[]; rejected?: string[] }>('/api/sync', {
          method: 'POST',
          body: JSON.stringify({ cursor, changes }),
        });
        const refused = new Set(res.rejected ?? []);
        // only clear what we sent, the server took, and hasn't changed again since
        for (const r of changes) {
          if (refused.has(r.id)) rejected.add(r.id);
          else if (recs.get(r.id) === r) dirty.delete(r.id);
        }
        for (const r of res.changes) {
          const local = recs.get(r.id);
          if (!local || r.updatedAt > local.updatedAt || (r.updatedAt === local.updatedAt && !dirty.has(r.id))) {
            recs.set(r.id, r);
            dirty.delete(r.id);
          }
        }
        cursor = res.cursor;
        lastSyncAt = Date.now();
        sync = 'idle';
        persist();
      } catch (e) {
        if ((sync as SyncState) !== 'revoked') sync = 'offline';
        scheduleSync(8000);
      } finally {
        syncing = null;
        emit();
      }
      if (sendable().length && sync === 'idle') scheduleSync(200);
    })();
    return syncing;
  }

  // sample records stay on this device; refused ones wait until they are edited
  const sendable = () => [...dirty].filter(id => !rejected.has(id) && !id.startsWith('sample-'));

  /** Live channel: the server pokes us when another device changes something. */
  function connect() {
    const WS = opts.WebSocket ?? globalThis.WebSocket;
    if (!auth || !WS || ws) return;
    const url = auth.server.replace(/^http/, 'ws') + '/ws?token=' + encodeURIComponent(auth.token);
    const sock = new WS(url);
    ws = sock;
    sock.onopen = () => { wsRetry = 1000; void syncNow(); };
    sock.onmessage = ev => {
      try {
        const msg = JSON.parse(String(ev.data));
        if (msg.type === 'changed') void syncNow();
        if (msg.type === 'revoked') setRevoked();
      } catch { /* ignore */ }
    };
    sock.onclose = () => {
      if (ws === sock) ws = null;
      if (auth) setTimeout(connect, (wsRetry = Math.min(wsRetry * 2, 30000)));
    };
    sock.onerror = () => sock.close();
  }

  /** Become linked: everything held locally is queued so the server gets a full copy. */
  async function link(a: Auth, opts2: { pushAll?: boolean } = {}) {
    auth = a;
    cursor = 0;
    if (opts2.pushAll !== false) for (const id of recs.keys()) dirty.add(id);
    sync = 'idle';
    persist();
    emit();
    connect();
    await syncNow();
    retryPreviews();
  }

  async function unlink() {
    if (auth) await api(`/api/devices/${auth.deviceId}`, { method: 'DELETE' }).catch(() => {});
    auth = null;
    sync = 'off';
    ws?.close();
    ws = null;
    dirty.clear();
    for (const id of recs.keys()) dirty.add(id); // so a future link pushes everything
    persist();
    emit();
  }

  return {
    load,
    subscribe(f: () => void) { subs.add(f); return () => void subs.delete(f); },
    getSnapshot: snapshot,
    add, update, remove, get, today, setDay, logHabit,
    syncNow, link, unlink, api, fetchPreviews, flush,
    /** Replace everything (used by import / reset). */
    replaceAll(list: Rec[]) {
      for (const r of recs.values()) if (!list.some(x => x.id === r.id)) write({ ...r, deleted: true, updatedAt: Date.now() });
      for (const r of list) write({ ...r, updatedAt: Date.now() });
    },
    exportAll: () => [...recs.values()].filter(r => !r.deleted),
    hasSample: () => [...recs.keys()].some(id => id.startsWith('sample-')),
    /** Sample records never sync, so removing them is local only. */
    removeSample() {
      for (const id of [...recs.keys()]) if (id.startsWith('sample-')) { recs.delete(id); dirty.delete(id); }
      persist();
      emit();
    },
    /** Records the server refused (too large, or saved with a wrong clock). */
    rejectedCount: () => rejected.size,
  };
}

export type Store = ReturnType<typeof createStore>;
export type { RecType, Item, Habit, Log, Mission, Day };
