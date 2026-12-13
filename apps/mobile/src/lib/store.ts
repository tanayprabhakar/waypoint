import { useSyncExternalStore } from 'react';
import { createStore, ymd } from '@orbit/core';
import { getSync, kv, setSync } from './kv';

export const store = createStore(kv, { WebSocket: globalThis.WebSocket });

let loaded: Promise<void> | null = null;
export const loadStore = () => (loaded ??= store.load());

export function useOrbit() {
  return useSyncExternalStore(store.subscribe, store.getSnapshot);
}

/** Small persisted preferences that are not synced (server URL and so on). */
export const prefs = {
  get: (k: string) => getSync('orbit.pref.' + k),
  set: (k: string, v: string) => setSync('orbit.pref.' + k, v),
};

/** Re-render on date change so "today" stays correct when the app stays open past midnight. */
export function useToday() {
  return useSyncExternalStore(
    f => {
      const t = setInterval(f, 60_000);
      return () => clearInterval(t);
    },
    () => ymd(),
  );
}
