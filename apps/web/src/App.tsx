import { useEffect, useState } from 'react';
import { store, useOrbit } from './store';
import { Capture, Toaster } from './ui';
import { Gate, Logo } from './views/Gate';
import { Now } from './views/Now';
import { Inbox } from './views/Inbox';
import { Orbits } from './views/Orbits';
import { Missions } from './views/Missions';
import { Garden } from './views/Garden';
import { Insights } from './views/Insights';
import { Devices } from './views/Devices';
import { Brain } from './views/Brain';

const VIEWS = ['now', 'inbox', 'orbits', 'missions', 'garden', 'insights', 'brain', 'devices'] as const;
type View = (typeof VIEWS)[number];
const LABEL: Record<View, string> = { now: 'Now', inbox: 'Inbox', orbits: 'Habits', missions: 'Missions', garden: 'Garden', insights: 'Insights', brain: 'Second brain', devices: 'Linked devices' };

const fromHash = (): View => (VIEWS as readonly string[]).includes(location.hash.slice(1)) ? (location.hash.slice(1) as View) : 'now';
const LOCAL = 'orbit.local';

export function App() {
  const s = useOrbit();
  const [view, setView] = useState<View>(fromHash);
  const [capture, setCapture] = useState(false);
  const [local, setLocal] = useState(() => { try { return localStorage.getItem(LOCAL) === '1'; } catch { return false; } });
  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => {
    const on = () => setSaveFailed(true);
    addEventListener('waypoint:save-failed', on);
    return () => removeEventListener('waypoint:save-failed', on);
  }, []);

  useEffect(() => {
    const on = () => setView(fromHash());
    addEventListener('hashchange', on);
    return () => removeEventListener('hashchange', on);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input, textarea, select');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setCapture(c => !c); }
      else if (!typing && !e.metaKey && !e.ctrlKey && /^[1-8]$/.test(e.key)) go(VIEWS[Number(e.key) - 1]);
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);

  const go = (v: string) => { location.hash = v; };
  const goLocal = () => { try { localStorage.setItem(LOCAL, '1'); } catch {} setLocal(true); };

  if (!s.auth && !local) {
    return (
      <>
        {s.sync === 'revoked' && <div className="toast">This computer was unlinked from your phone.</div>}
        <Gate onLocal={goLocal} />
      </>
    );
  }

  const inbox = s.items.filter(i => i.kind === 'inbox').length;
  const syncText = !s.auth ? 'Offline on this computer' : s.sync === 'idle' ? 'Synced' : s.sync === 'syncing' ? 'Syncing…' : s.sync === 'offline' ? "Can't reach server, retrying" : 'Unlinked';

  return (
    <div className="app">
      {saveFailed && (
        <div role="alert" style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 50, background: 'var(--amber)', color: '#1a1000', padding: '10px 16px', fontWeight: 700 }}>
          This browser's storage is full, so changes aren't being saved here. {s.auth ? 'They are still synced to your phone.' : 'Link your phone to keep them.'}
        </div>
      )}
      <nav className="side" aria-label="Main">
        <div className="brand"><Logo /> Waypoint</div>
        {VIEWS.map((v, i) => (
          <button key={v} className={'nav' + (view === v ? ' on' : '')} onClick={() => go(v)}>
            {LABEL[v]}
            {v === 'inbox' && inbox > 0 ? <span className="badge">{inbox}</span> : <kbd>{i + 1}</kbd>}
          </button>
        ))}
        <div className="grow" />
        <button className="np g" style={{ margin: '10px 12px' }} onClick={() => setCapture(true)}>Capture <span style={{ opacity: .6, fontSize: 12 }}>Ctrl K</span></button>
        <div className="syncline">
          <span className={'dot ' + s.sync} />{syncText}
          {!s.auth && <button className="ghost" onClick={() => { try { localStorage.removeItem(LOCAL); } catch {} setLocal(false); }}>Link</button>}
        </div>
      </nav>
      <main>
        {view === 'now' && <Now go={go} />}
        {view === 'inbox' && <Inbox />}
        {view === 'orbits' && <Orbits />}
        {view === 'missions' && <Missions />}
        {view === 'garden' && <Garden />}
        {view === 'insights' && <Insights />}
        {view === 'brain' && <Brain />}
        {view === 'devices' && <Devices />}
      </main>
      {capture && <Capture onClose={() => setCapture(false)} />}
      <Toaster />
    </div>
  );
}

