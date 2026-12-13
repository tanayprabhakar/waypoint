import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createStore, createAccount, startPairing, approvePairing, checkPairing, type KV, type Item } from '../../packages/core/src/index.ts';

const PORT = 18787 + Math.floor(Math.random() * 1000);
const URL_ = `http://127.0.0.1:${PORT}`;
const dir = mkdtempSync(join(tmpdir(), 'orbit-'));
let proc: ChildProcess;
const memKV = (): KV => { const m = new Map<string, string>(); return { get: k => m.get(k) ?? null, set: (k, v) => void m.set(k, v) }; };
const wait = (ms: number) => new Promise(r => setTimeout(r, ms));

before(async () => {
  proc = spawn(process.execPath, ['--experimental-strip-types', 'src/index.ts'], { env: { ...process.env, PORT: String(PORT), ORBIT_DB: join(dir, 'db.sqlite') }, stdio: 'ignore' });
  for (let i = 0; i < 50; i++) { try { if ((await fetch(URL_ + '/api/health')).ok) return; } catch {} await wait(100); }
  throw new Error('server did not start');
});
after(() => { proc.kill(); rmSync(dir, { recursive: true, force: true }); });

test('phone creates account, desktop pairs by QR, changes flow both ways live', async () => {
  const phone = createStore(memKV());
  await phone.load();
  phone.add<Item>({ type: 'item', kind: 'task', title: 'made offline before linking' });
  await phone.link(await createAccount(URL_, 'iPhone', 'ios'));
  assert.equal(phone.getSnapshot().pending, 0);

  // desktop shows a QR; phone scans and approves
  const s = await startPairing(URL_, 'MacBook', 'web');
  assert.equal((await checkPairing(URL_, s.session, s.pollSecret)).status, 'waiting');
  await approvePairing(phone.getSnapshot().auth!, { server: URL_, session: s.session, code: s.code });
  // the QR alone (session + code) must not be enough to collect the token
  await assert.rejects(checkPairing(URL_, s.session, s.code));
  const res = await checkPairing(URL_, s.session, s.pollSecret);
  assert.equal(res.status, 'approved');
  if (res.status !== 'approved') return;
  // the token is handed out once
  await assert.rejects(checkPairing(URL_, s.session, s.pollSecret));

  const desk = createStore(memKV(), { wipeOnRevoke: true });
  await desk.load();
  await desk.link({ server: URL_, token: res.token, deviceId: res.deviceId, accountId: res.accountId });
  assert.deepEqual(desk.getSnapshot().items.map(i => i.title), ['made offline before linking']);

  // live: desktop edit reaches the phone through the websocket poke
  desk.add<Item>({ type: 'item', kind: 'idea', title: 'from desktop' });
  for (let i = 0; i < 40 && phone.getSnapshot().items.length < 2; i++) await wait(100);
  assert.ok(phone.getSnapshot().items.some(i => i.title === 'from desktop'));

  // last write wins
  const id = phone.getSnapshot().items.find(i => i.title === 'from desktop')!.id;
  phone.update<Item>(id, { title: 'renamed on phone' });
  for (let i = 0; i < 40 && !desk.getSnapshot().items.some(x => x.title === 'renamed on phone'); i++) await wait(100);
  assert.ok(desk.getSnapshot().items.some(x => x.title === 'renamed on phone'));

  // day records (ids like day:2026-12-13) sync too
  phone.setDay('2026-12-13', { energy: 'low' });
  for (let i = 0; i < 40 && !desk.getSnapshot().days.some(d => d.energy === 'low'); i++) await wait(100);
  assert.ok(desk.getSnapshot().days.some(d => d.date === '2026-12-13' && d.energy === 'low'));

  // a record the server refuses (clock far in the future) stays pending instead of being dropped
  phone.add<Item>({ type: 'item', kind: 'task', title: 'from the future', createdAt: 1, id: 'future-1' });
  const r = await phone.api<{ rejected: string[] }>('/api/sync', { method: 'POST', body: JSON.stringify({ cursor: 0, changes: [{ id: 'future-1', type: 'item', updatedAt: Date.now() + 10 * 86400000 }] }) });
  assert.deepEqual(r.rejected, ['future-1']);

  // sample records never leave the device
  phone.add<Item>({ type: 'item', kind: 'task', title: 'sample only', id: 'sample-x' });
  await phone.syncNow();
  await wait(300);
  assert.ok(!desk.getSnapshot().items.some(i => i.id === 'sample-x'));
  phone.removeSample();
  assert.ok(!phone.getSnapshot().items.some(i => i.id === 'sample-x'));

  // phone unlinks the desktop: it is told, loses access, and wipes its copy
  const devices = await phone.api<{ id: string; current: boolean }[]>('/api/devices');
  assert.equal(devices.length, 2);
  await phone.api(`/api/devices/${devices.find(d => !d.current)!.id}`, { method: 'DELETE' });
  for (let i = 0; i < 30 && desk.getSnapshot().sync !== 'revoked'; i++) await wait(100);
  assert.equal(desk.getSnapshot().sync, 'revoked');
  assert.equal(desk.getSnapshot().items.length, 0);
});

test('an oversized websocket frame does not crash the server', async () => {
  const ws = new WebSocket(URL_.replace('http', 'ws') + '/ws');
  await new Promise(r => { ws.onopen = r; ws.onerror = r; });
  try { ws.send('x'.repeat(5000)); } catch {}
  await wait(300);
  assert.ok((await fetch(URL_ + '/api/health')).ok);
});
