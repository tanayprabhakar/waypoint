import { useEffect, useState } from 'react';
import type { DeviceInfo } from '@orbit/core';
import { store, useOrbit } from '../store';
import { ago, toast } from '../ui';

export function Devices() {
  const s = useOrbit();
  const [list, setList] = useState<DeviceInfo[] | null>(null);
  const [err, setErr] = useState('');
  const load = () => store.api<DeviceInfo[]>('/api/devices').then(setList, e => setErr(String(e.message ?? e)));
  useEffect(() => { if (s.auth) void load(); }, [s.auth?.deviceId]);

  const exportData = () => {
    const blob = new Blob([JSON.stringify(store.exportAll(), null, 1)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `orbit-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  return (
    <div className="wrap" style={{ maxWidth: 760 }}>
      <div className="head">
        <div>
          <h1>Linked devices.</h1>
          <p className="sub">{s.auth ? <>Synced through <code>{s.auth.server}</code>. Changes reach your other devices within a second.</> : 'This computer is working offline. Link it to your phone from the start screen.'}</p>
        </div>
      </div>
      {err && <p style={{ color: 'var(--amber)' }}>{err}</p>}
      {s.auth && (
        <div className="grid" style={{ gap: 0, border: '1px solid var(--line)' }}>
          {(list ?? []).map(d => (
            <div key={d.id} className="row between" style={{ padding: 18, borderBottom: '1px solid var(--line)' }}>
              <div>
                <b>{d.name}</b>{d.current && <span className="pill pop" style={{ marginLeft: 10 }}>This device</span>}
                <div className="small muted">{d.platform} · linked {ago(d.createdAt)} · {d.online ? 'online now' : d.lastSeenAt ? 'seen ' + ago(d.lastSeenAt) : 'never seen'}</div>
              </div>
              {!d.current && <button className="np o sm" onClick={() => store.api(`/api/devices/${d.id}`, { method: 'DELETE' }).then(() => { toast(`${d.name} unlinked.`); void load(); }, e => toast((e as Error).message))}>Unlink</button>}
            </div>
          ))}
        </div>
      )}
      <div className="row" style={{ marginTop: 24 }}>
        {s.auth && <button className="np o" onClick={() => void store.syncNow()}>Sync now</button>}
        <button className="np o" onClick={exportData}>Download a backup</button>
        {s.auth && <button className="ghost" onClick={() => void store.unlink()}>Unlink this computer</button>}
      </div>
      <p className="dim small" style={{ marginTop: 16 }}>
        {s.pending ? `${s.pending} change${s.pending === 1 ? '' : 's'} waiting to sync. ` : ''}
        {s.lastSyncAt ? `Last synced ${new Date(s.lastSyncAt).toLocaleTimeString()}.` : ''}
      </p>
    </div>
  );
}
