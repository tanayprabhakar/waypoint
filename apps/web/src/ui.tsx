import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { parseCapture, trainModel, type Item } from '@orbit/core';
import { store, useOrbit } from './store';

/** Progress ring. Mint when done, ink on pace, amber when running out of days. */
export function Ring({ ratio, status, size = 96, label }: { ratio: number; status: 'done' | 'ok' | 'behind'; size?: number; label?: string }) {
  const r = 40, c = 2 * Math.PI * r;
  const color = status === 'done' ? 'var(--pop)' : status === 'behind' ? 'var(--amber)' : 'var(--ink)';
  return (
    <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden>
      <circle cx="50" cy="50" r={r} fill="none" stroke="#262626" strokeWidth="7" />
      <circle cx="50" cy="50" r={r} fill="none" stroke={color} strokeWidth="7" strokeDasharray={`${c * Math.max(ratio, 0.001)} ${c}`} transform="rotate(-90 50 50)" style={{ transition: 'stroke-dasharray .4s' }} />
      {label && <text x="50" y="57" textAnchor="middle" fill="var(--ink)" style={{ font: '400 22px var(--serif)' }}>{label}</text>}
    </svg>
  );
}

// ---- toast with undo ------------------------------------------------------------------
type ToastMsg = { text: string; undo?: () => void; id: number } | null;
let toastState: ToastMsg = null;
const toastSubs = new Set<() => void>();
let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(text: string, undo?: () => void) {
  toastState = { text, undo, id: Date.now() };
  toastSubs.forEach(f => f());
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastState = null; toastSubs.forEach(f => f()); }, 4500);
}
export function Toaster() {
  const t = useSyncExternalStore(f => (toastSubs.add(f), () => toastSubs.delete(f)), () => toastState);
  if (!t) return null;
  return (
    <div className="toast" role="status">
      {t.text}
      {t.undo && <button onClick={() => { t.undo!(); toastState = null; toastSubs.forEach(f => f()); }}>Undo</button>}
    </div>
  );
}

/** Mark an item done with an undo toast. */
export function complete(item: Item) {
  store.update<Item>(item.id, { doneAt: Date.now() });
  toast('Done. Into the jar.', () => store.update<Item>(item.id, { doneAt: undefined }));
}

// ---- capture --------------------------------------------------------------------------
export function Capture({ onClose }: { onClose: () => void }) {
  const s = useOrbit();
  const [text, setText] = useState('');
  const [count, setCount] = useState(0);
  const ref = useRef<HTMLInputElement>(null);
  const model = useMemo(() => trainModel(s.items, s.habits), [s.items, s.habits]);
  const p = text.trim() ? parseCapture(text, model) : null;
  useEffect(() => ref.current?.focus(), []);

  const save = () => {
    if (!p) return;
    store.add<Item>({ type: 'item', kind: 'inbox', title: p.title, guess: p.guess, due: p.due, minutes: p.minutes, energy: p.energy });
    setText('');
    setCount(c => c + 1);
  };

  return (
    <div className="scrim" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-label="Capture">
        <div className="row between"><span className="label">Capture. Sort later.</span><span className="dim small">Enter saves · Esc closes</span></div>
        <input
          ref={ref} id="capture" type="text" value={text} placeholder="Call dentist tomorrow, what if…, gym 3x a week"
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') save(); if (e.key === 'Escape') onClose(); }}
        />
        <div className="row" style={{ minHeight: 28 }}>
          {p && <>
            <span className="pill pop">Looks like {p.guess === 'routine' ? 'a routine' : p.guess === 'idea' ? 'an idea' : 'a ' + p.guess}</span>
            {p.due && <span className="pill">Due {p.due}</span>}
            {p.repeat && <span className="pill">{p.repeat.target}× per {p.repeat.period}</span>}
            {p.minutes && <span className="pill">{p.minutes} min</span>}
            {p.energy && <span className="pill">{p.energy === 'med' ? 'medium' : p.energy} energy</span>}
          </>}
          {count > 0 && !p && <span className="dim small">{count} captured. Keep going or press Esc.</span>}
        </div>
      </div>
    </div>
  );
}

export const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

export function ago(ms: number) {
  const d = Math.floor((Date.now() - ms) / 86400000);
  return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`;
}
