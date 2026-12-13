import type { Auth } from './store.ts';

/** What the desktop puts in its QR code. */
export interface PairPayload {
  server: string;
  session: string;
  code: string;
}

const PREFIX = 'orbit://pair?';

export function encodePair(p: PairPayload): string {
  return PREFIX + new URLSearchParams({ s: p.server, id: p.session, c: p.code }).toString();
}

export function decodePair(text: string): PairPayload | null {
  if (!text.startsWith(PREFIX)) return null;
  const q = new URLSearchParams(text.slice(PREFIX.length));
  const server = q.get('s'), session = q.get('id'), code = q.get('c');
  return server && session && code ? { server, session, code } : null;
}

async function json<T>(res: Response): Promise<T> {
  if (!res.ok) throw new Error((await res.text()) || res.statusText);
  return res.json() as Promise<T>;
}

/** First device on a server makes the account. */
export async function createAccount(server: string, deviceName: string, platform: string): Promise<Auth> {
  const r = await json<Omit<Auth, 'server'>>(
    await fetch(server + '/api/accounts', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ deviceName, platform }) }),
  );
  return { ...r, server };
}

/** Desktop: open a pairing session. The QR expires after `ttl` seconds. */
export async function startPairing(server: string, deviceName: string, platform: string) {
  return json<{ session: string; code: string; pollSecret: string; expiresAt: number }>(
    await fetch(server + '/api/pair', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ deviceName, platform }) }),
  );
}

/** Desktop: ask whether the phone has approved yet. Uses the poll secret, which is never in the QR. */
export async function checkPairing(server: string, session: string, pollSecret: string) {
  return json<{ status: 'waiting' | 'expired' } | ({ status: 'approved' } & Omit<Auth, 'server'>)>(
    await fetch(`${server}/api/pair/${session}?secret=${encodeURIComponent(pollSecret)}`),
  );
}

/** Phone: preview who is asking, then approve. */
export async function peekPairing(p: PairPayload) {
  return json<{ deviceName: string; platform: string; expiresAt: number }>(
    await fetch(`${p.server}/api/pair/${p.session}/info?code=${encodeURIComponent(p.code)}`),
  );
}

export async function approvePairing(auth: Auth, p: PairPayload) {
  return json<{ ok: true }>(
    await fetch(`${auth.server}/api/pair/${p.session}/approve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + auth.token },
      body: JSON.stringify({ code: p.code }),
    }),
  );
}

export interface DeviceInfo {
  id: string;
  name: string;
  platform: string;
  createdAt: number;
  lastSeenAt: number | null;
  current: boolean;
  online: boolean;
}
