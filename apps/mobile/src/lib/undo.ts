import { useSyncExternalStore } from 'react';

type Offer = { message: string; undo: () => void };
let offer: Offer | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

const set = (o: Offer | null) => {
  clearTimeout(timer);
  offer = o;
  if (o) timer = setTimeout(() => set(null), 7000);
  listeners.forEach(f => f());
};

/** Show "message · Undo" at the bottom of the screen for a few seconds. */
export const offerUndo = (message: string, undo: () => void) => set({ message, undo: () => { undo(); set(null); } });

export const useUndo = () => useSyncExternalStore(f => { listeners.add(f); return () => listeners.delete(f); }, () => offer);
