import type { KV } from '@orbit/core';

// Browser preview: localStorage instead of SQLite.
const ls = () => { try { return globalThis.localStorage; } catch { return undefined; } };

export const kv: KV = {
  get: key => ls()?.getItem(key) ?? null,
  set: (key, value) => { try { ls()?.setItem(key, value); } catch {} },
  remove: key => ls()?.removeItem(key),
};

export const getSync = (k: string) => ls()?.getItem(k) ?? null;
export const setSync = (k: string, v: string) => { try { ls()?.setItem(k, v); } catch {} };
