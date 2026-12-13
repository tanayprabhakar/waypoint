import { createServer as createHttp, type IncomingMessage, type ServerResponse } from 'node:http';
import { createServer as createHttps } from 'node:https';
import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { fetchPreview } from './preview.ts';

const PORT = Number(process.env.PORT ?? 8787);
const DB_PATH = process.env.ORBIT_DB ?? resolve(import.meta.dirname, '../orbit.db');
const WEB_DIR = resolve(import.meta.dirname, '../../apps/web/dist');
const PAIR_TTL = 60_000;
const MAX_BODY = 20 * 1024 * 1024;
const MAX_CHANGES = 5000;
const MAX_RECORD = 256 * 1024;
const MAX_PAIRS = 200;
const MAX_SOCKETS_PER_ACCOUNT = 20;
const ID_RE = /^[\w:-]{1,128}$/; // day records use ids like day:2026-12-13
// browsers on other origins may call the API only from these (the desktop app is served from this server, so it's same-origin)
const ORIGINS = new Set((process.env.ORBIT_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173,http://localhost:8081').split(',').map(s => s.trim()).filter(Boolean));
const TLS_CERT = process.env.ORBIT_TLS_CERT;
const TLS_KEY = process.env.ORBIT_TLS_KEY;

const db = new DatabaseSync(DB_PATH);
db.exec(`
  PRAGMA journal_mode = WAL;
  CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY, account_id TEXT NOT NULL, name TEXT NOT NULL, platform TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, last_seen_at INTEGER, revoked INTEGER NOT NULL DEFAULT 0
  );
  CREATE TABLE IF NOT EXISTS records (
    account_id TEXT NOT NULL, id TEXT NOT NULL, seq INTEGER NOT NULL, updated_at INTEGER NOT NULL, body TEXT NOT NULL,
    PRIMARY KEY (account_id, id)
  );
  CREATE INDEX IF NOT EXISTS records_seq ON records (account_id, seq);
  CREATE TABLE IF NOT EXISTS previews (url TEXT PRIMARY KEY, body TEXT NOT NULL, fetched_at INTEGER NOT NULL);
`);

const hash = (t: string) => createHash('sha256').update(t).digest('hex');
const sameSecret = (a: unknown, b: string) =>
  typeof a === 'string' && timingSafeEqual(createHash('sha256').update(a).digest(), createHash('sha256').update(b).digest());
const token = () => randomBytes(32).toString('base64url');

function newDevice(accountId: string, name: string, platform: string) {
  const id = randomUUID();
  const t = token();
  db.prepare('INSERT INTO devices (id, account_id, name, platform, token_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(id, accountId, name.slice(0, 80) || 'Device', platform.slice(0, 40) || 'unknown', hash(t), Date.now());
  return { accountId, deviceId: id, token: t };
}

interface Device { id: string; account_id: string; name: string; platform: string }
function authed(req: IncomingMessage, tokenOverride?: string | null): Device | null {
  const t = tokenOverride ?? req.headers.authorization?.replace(/^Bearer /, '');
  if (!t) return null;
  const d = db.prepare('SELECT id, account_id, name, platform FROM devices WHERE token_hash = ? AND revoked = 0').get(hash(t)) as Device | undefined;
  if (d) db.prepare('UPDATE devices SET last_seen_at = ? WHERE id = ?').run(Date.now(), d.id);
  return d ?? null;
}

// ---- pairing sessions live in memory: they last a minute ------------------------------------
interface Pair { code: string; pollSecret: string; deviceName: string; platform: string; expiresAt: number; result?: ReturnType<typeof newDevice> }
const pairs = new Map<string, Pair>();
setInterval(() => { const now = Date.now(); for (const [k, p] of pairs) if (p.expiresAt + 30_000 < now) pairs.delete(k); }, 30_000).unref();

// ---- simple per-address rate limits for the endpoints that don't need a token ----------------
const hits = new Map<string, { n: number; reset: number }>();
setInterval(() => { const now = Date.now(); for (const [k, h] of hits) if (h.reset < now) hits.delete(k); }, 60_000).unref();
function limit(req: IncomingMessage, bucket: string, max: number, windowMs: number) {
  const key = bucket + ' ' + (req.socket.remoteAddress ?? '?');
  const now = Date.now();
  let h = hits.get(key);
  if (!h || h.reset < now) hits.set(key, (h = { n: 0, reset: now + windowMs }));
  if (++h.n > max) throw new HttpError(429, 'Too many requests. Wait a minute and try again.');
}

// ---- live sockets, grouped by account ------------------------------------------------------
const sockets = new Map<string, Set<{ ws: WebSocket; deviceId: string }>>();
function poke(accountId: string, exceptDevice?: string) {
  for (const s of sockets.get(accountId) ?? []) if (s.deviceId !== exceptDevice) s.ws.send(JSON.stringify({ type: 'changed' }));
}
function kick(accountId: string, deviceId: string) {
  for (const s of sockets.get(accountId) ?? []) if (s.deviceId === deviceId) { s.ws.send(JSON.stringify({ type: 'revoked' })); s.ws.close(); }
}

// ---- http ------------------------------------------------------------------------------------
class HttpError extends Error {
  status: number;
  constructor(status: number, msg: string) { super(msg); this.status = status; }
}

function send(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function body<T>(req: IncomingMessage): Promise<T> {
  // JSON only: this also forces browsers on other sites through a CORS preflight
  if (!String(req.headers['content-type'] ?? '').startsWith('application/json')) throw new HttpError(415, 'Send JSON');
  let size = 0;
  const chunks: Buffer[] = [];
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw new HttpError(413, 'Too large');
    chunks.push(c);
  }
  try { return chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : ({} as T); }
  catch { throw new HttpError(400, 'Bad JSON'); }
}

interface RecIn { id: string; updatedAt: number; [k: string]: unknown }

const syncTx = (accountId: string, cursor: number, changes: RecIn[]) => {
  db.exec('BEGIN IMMEDIATE');
  try {
    let seq = (db.prepare('SELECT COALESCE(MAX(seq), 0) AS s FROM records WHERE account_id = ?').get(accountId) as { s: number }).s;
    const getOne = db.prepare('SELECT updated_at FROM records WHERE account_id = ? AND id = ?');
    const upsert = db.prepare(`INSERT INTO records (account_id, id, seq, updated_at, body) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (account_id, id) DO UPDATE SET seq = excluded.seq, updated_at = excluded.updated_at, body = excluded.body`);
    let accepted = 0;
    const rejected: string[] = [];
    const latest = Date.now() + 86_400_000; // a clock far in the future would make a record impossible to edit
    for (const r of changes) {
      if (!r || typeof r !== 'object' || typeof r.id !== 'string' || !ID_RE.test(r.id)) { if (typeof r?.id === 'string') rejected.push(r.id.slice(0, 128)); continue; }
      if (typeof r.updatedAt !== 'number' || !Number.isFinite(r.updatedAt) || r.updatedAt <= 0 || r.updatedAt > latest) { rejected.push(r.id); continue; }
      const json = JSON.stringify(r);
      if (json.length > MAX_RECORD) { rejected.push(r.id); continue; }
      const cur = getOne.get(accountId, r.id) as { updated_at: number } | undefined;
      if (cur && cur.updated_at >= r.updatedAt) continue; // last write wins
      upsert.run(accountId, r.id, ++seq, r.updatedAt, json);
      accepted++;
    }
    const rows = db.prepare('SELECT seq, body FROM records WHERE account_id = ? AND seq > ? ORDER BY seq').all(accountId, cursor) as { seq: number; body: string }[];
    db.exec('COMMIT');
    return { accepted, rejected, cursor: rows.length ? rows[rows.length - 1].seq : Math.max(cursor, seq), changes: rows.map(r => JSON.parse(r.body)) };
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
};

async function api(req: IncomingMessage, res: ServerResponse, url: URL) {
  const p = url.pathname;
  const m = req.method;

  if (m === 'GET' && p === '/api/health') return send(res, 200, { ok: true });
  // addresses a phone on the same Wi-Fi can reach, for QR codes shown from localhost
  if (m === 'GET' && p === '/api/info') return send(res, 200, { lan: lanIps().map(ip => `http://${ip}:${PORT}`) });

  if (m === 'POST' && p === '/api/accounts') {
    limit(req, 'accounts', 10, 10 * 60_000);
    const b = await body<{ deviceName?: string; platform?: string }>(req);
    const accountId = randomUUID();
    db.prepare('INSERT INTO accounts (id, created_at) VALUES (?, ?)').run(accountId, Date.now());
    return send(res, 200, newDevice(accountId, String(b.deviceName ?? 'Phone'), String(b.platform ?? 'phone')));
  }

  if (m === 'POST' && p === '/api/pair') {
    limit(req, 'pair-new', 20, 60_000);
    const b = await body<{ deviceName?: string; platform?: string }>(req);
    if (pairs.size >= MAX_PAIRS) throw new HttpError(503, 'Too many pairing attempts right now. Try again in a minute.');
    const session = randomUUID();
    const code = token();
    const pollSecret = token();
    const expiresAt = Date.now() + PAIR_TTL;
    pairs.set(session, { code, pollSecret, deviceName: String(b.deviceName ?? 'Desktop').slice(0, 80), platform: String(b.platform ?? 'web').slice(0, 40), expiresAt });
    return send(res, 200, { session, code, pollSecret, expiresAt });
  }

  const pm = p.match(/^\/api\/pair\/([\w-]+)(\/info|\/approve)?$/);
  if (pm) {
    limit(req, 'pair', 120, 60_000);
    const pair = pairs.get(pm[1]);
    // the desktop polls with a secret that is never in the QR, so whoever sees the QR can't collect the token
    const isPoll = m === 'GET' && !pm[2];
    const given = m === 'POST' ? (await body<{ code?: string }>(req)).code : url.searchParams.get(isPoll ? 'secret' : 'code');
    if (!pair || !sameSecret(given, isPoll ? pair.pollSecret : pair.code)) throw new HttpError(404, 'Pairing code not found. Refresh the QR code and scan again.');
    const expired = Date.now() > pair.expiresAt;

    if (isPoll) {
      if (pair.result) { pairs.delete(pm[1]); return send(res, 200, { status: 'approved', ...pair.result }); }
      return send(res, 200, { status: expired ? 'expired' : 'waiting' });
    }
    if (m === 'GET' && pm[2] === '/info') {
      if (expired) throw new HttpError(410, 'This QR code expired. A new one is on the screen.');
      return send(res, 200, { deviceName: pair.deviceName, platform: pair.platform, expiresAt: pair.expiresAt });
    }
    if (m === 'POST' && pm[2] === '/approve') {
      const dev = authed(req);
      if (!dev) throw new HttpError(401, 'Sign in on the phone first');
      if (expired) throw new HttpError(410, 'This QR code expired. A new one is on the screen.');
      if (pair.result) throw new HttpError(409, 'Already linked');
      pair.result = newDevice(dev.account_id, pair.deviceName, pair.platform);
      return send(res, 200, { ok: true });
    }
  }

  // everything below needs a device token
  const dev = authed(req);
  if (!dev) throw new HttpError(401, 'Unauthorized');

  if (m === 'POST' && p === '/api/sync') {
    const b = await body<{ cursor?: number; changes?: RecIn[] }>(req);
    if (Array.isArray(b.changes) && b.changes.length > MAX_CHANGES) throw new HttpError(413, 'Too many changes at once');
    const out = syncTx(dev.account_id, Number(b.cursor) || 0, Array.isArray(b.changes) ? b.changes : []);
    if (out.accepted) poke(dev.account_id, dev.id);
    return send(res, 200, { cursor: out.cursor, changes: out.changes, rejected: out.rejected });
  }

  if (m === 'GET' && p === '/api/preview') {
    const target = url.searchParams.get('url') ?? '';
    if (!target || target.length > 2048) throw new HttpError(400, 'Bad link');
    limit(req, 'preview:' + dev.account_id, 60, 60_000);
    const hit = db.prepare('SELECT body, fetched_at FROM previews WHERE url = ?').get(target) as { body: string; fetched_at: number } | undefined;
    if (hit && Date.now() - hit.fetched_at < 7 * 86400000) return send(res, 200, JSON.parse(hit.body));
    let preview;
    try { preview = await fetchPreview(target); }
    catch { throw new HttpError(422, 'No preview for this link'); }
    db.prepare('INSERT OR REPLACE INTO previews (url, body, fetched_at) VALUES (?, ?, ?)').run(target, JSON.stringify(preview), Date.now());
    return send(res, 200, preview);
  }

  if (m === 'GET' && p === '/api/devices') {
    const rows = db.prepare('SELECT id, name, platform, created_at, last_seen_at FROM devices WHERE account_id = ? AND revoked = 0 ORDER BY created_at').all(dev.account_id) as
      { id: string; name: string; platform: string; created_at: number; last_seen_at: number | null }[];
    const online = new Set([...(sockets.get(dev.account_id) ?? [])].map(s => s.deviceId));
    return send(res, 200, rows.map(r => ({ id: r.id, name: r.name, platform: r.platform, createdAt: r.created_at, lastSeenAt: r.last_seen_at, current: r.id === dev.id, online: online.has(r.id) })));
  }

  const dm = p.match(/^\/api\/devices\/([\w-]+)$/);
  if (m === 'DELETE' && dm) {
    const r = db.prepare('UPDATE devices SET revoked = 1 WHERE id = ? AND account_id = ?').run(dm[1], dev.account_id);
    if (!r.changes) throw new HttpError(404, 'No such device');
    kick(dev.account_id, dm[1]);
    return send(res, 200, { ok: true });
  }

  throw new HttpError(404, 'Not found');
}

const MIME: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.woff2': 'font/woff2' };

function serveStatic(res: ServerResponse, path: string) {
  if (!existsSync(WEB_DIR)) {
    res.writeHead(200, { 'content-type': 'text/plain' });
    return res.end('Waypoint server is running. Build the desktop app with `npm run build -w web` to serve it here.');
  }
  let file = normalize(join(WEB_DIR, decodeURIComponent(path)));
  if (!file.startsWith(WEB_DIR + sep) || !existsSync(file) || statSync(file).isDirectory()) file = join(WEB_DIR, 'index.html');
  res.writeHead(200, {
    'content-type': MIME[extname(file)] ?? 'application/octet-stream',
    'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self'; img-src 'self' https: http: data: blob:; connect-src 'self' http: https: ws: wss:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'",
    'cache-control': file.endsWith('index.html') ? 'no-cache' : 'public, max-age=31536000, immutable' });
  res.end(readFileSync(file));
}

const handler = async (req: IncomingMessage, res: ServerResponse) => {
  res.setHeader('x-content-type-options', 'nosniff');
  res.setHeader('x-frame-options', 'DENY');
  res.setHeader('referrer-policy', 'no-referrer');
  res.setHeader('cross-origin-opener-policy', 'same-origin');
  res.setHeader('permissions-policy', 'camera=(), microphone=(), geolocation=()');
  const origin = req.headers.origin;
  if (origin && ORIGINS.has(origin)) {
    res.setHeader('access-control-allow-origin', origin);
    res.setHeader('access-control-allow-headers', 'content-type, authorization');
    res.setHeader('access-control-allow-methods', 'GET, POST, DELETE, OPTIONS');
    res.setHeader('access-control-max-age', '600');
  }
  res.setHeader('vary', 'origin');
  if (req.method === 'OPTIONS') return void res.writeHead(204).end();
  const url = new URL(req.url ?? '/', 'http://x');
  try {
    if (url.pathname.startsWith('/api/')) await api(req, res, url);
    else serveStatic(res, url.pathname);
  } catch (e) {
    const status = e instanceof HttpError ? e.status : 500;
    if (status === 500) console.error(e);
    if (!res.headersSent) { res.writeHead(status, { 'content-type': 'text/plain' }); res.end(e instanceof HttpError ? e.message : 'Server error'); }
  }
};

const server = TLS_CERT && TLS_KEY
  ? createHttps({ cert: readFileSync(TLS_CERT), key: readFileSync(TLS_KEY) }, handler)
  : createHttp(handler);
server.requestTimeout = 60_000;
server.headersTimeout = 20_000;

// clients only listen on this socket, so incoming messages stay tiny
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 1024 });
wss.on('connection', (ws, req) => {
  // an oversized or malformed frame emits 'error'; unhandled, it would crash the server
  ws.on('error', () => ws.terminate());
  const url = new URL(req.url ?? '', 'http://x');
  const dev = authed(req, url.searchParams.get('token'));
  if (!dev) { ws.send(JSON.stringify({ type: 'revoked' })); return ws.close(); }
  const entry = { ws, deviceId: dev.id };
  let set = sockets.get(dev.account_id);
  if (!set) sockets.set(dev.account_id, (set = new Set()));
  if (set.size >= MAX_SOCKETS_PER_ACCOUNT) return ws.close(1013, 'Too many connections');
  ws.on('message', () => {});
  set.add(entry);
  const ping = setInterval(() => ws.ping(), 25_000);
  ws.on('close', () => { clearInterval(ping); set!.delete(entry); });
});

function lanIps() {
  const home = (ip: string) => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
  // home Wi-Fi addresses first, so the QR doesn't point at a VPN or Docker interface
  return Object.values(networkInterfaces()).flat().filter(i => i && i.family === 'IPv4' && !i.internal).map(i => i!.address)
    .sort((a, b) => Number(home(b)) - Number(home(a)));
}

server.listen(PORT, '0.0.0.0', () => {
  const ips = lanIps();
  const scheme = TLS_CERT && TLS_KEY ? 'https' : 'http';
  console.log(`Waypoint server on port ${PORT}`);
  for (const ip of ips) console.log(`  ${scheme}://${ip}:${PORT}   (use this on your phone and desktop)`);
  console.log(`  ${scheme}://localhost:${PORT}`);
  if (scheme === 'http') console.log('  Traffic is not encrypted. Use it on your own Wi-Fi or over Tailscale, not on public Wi-Fi.');
});
