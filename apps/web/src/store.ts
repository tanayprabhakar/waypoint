import { useSyncExternalStore } from 'react';
import { createStore, ymd, type KV } from '@orbit/core';

const kv: KV = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => {
    try { localStorage.setItem(k, v); }
    catch { dispatchEvent(new Event('waypoint:save-failed')); } // storage full or blocked: App shows a banner
  },
};

export const store = createStore(kv, { wipeOnRevoke: true });

// another tab saved: reload so this tab can't overwrite that save with an older copy
addEventListener('storage', e => { if (e.key === 'orbit.v1') location.reload(); });
export const ready = store.load();

export function useOrbit() {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

/** Server URL: same origin when the server hosts this page, otherwise the last one used. */
export function defaultServer() {
  const saved = kv.get('orbit.server') as string | null;
  if (saved) return saved;
  if (location.port === '8787') return location.origin;
  return `${location.protocol}//${location.hostname}:8787`;
}
export const saveServer = (s: string) => kv.set('orbit.server', s.replace(/\/+$/, ''));

export const today = () => ymd();

export function deviceName() {
  const ua = navigator.userAgent;
  const os = /Mac/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows PC' : /Linux/.test(ua) ? 'Linux' : 'Computer';
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Browser';
  return `${os} · ${br}`;
}
