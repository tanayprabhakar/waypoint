import Storage from 'expo-sqlite/kv-store';
import type { KV } from '@orbit/core';

export const kv: KV = {
  get: key => Storage.getItem(key),
  set: (key, value) => Storage.setItem(key, value),
  remove: key => Storage.removeItem(key),
};

export const getSync = (k: string) => Storage.getItemSync(k);
export const setSync = (k: string, v: string) => Storage.setItemSync(k, v);
