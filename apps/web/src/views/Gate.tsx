import { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { checkPairing, createAccount, encodePair, loadSample, startPairing } from '@orbit/core';
import { defaultServer, deviceName, saveServer, store } from '../store';

/** WhatsApp-Web style: this computer shows a QR, the phone scans and approves it. */
export function Gate({ onLocal }: { onLocal: () => void }) {
  const [server, setServer] = useState(defaultServer);
  const [editing, setEditing] = useState(false);
  const [err, setErr] = useState('');
  const [left, setLeft] = useState(60);
  const [expired, setExpired] = useState(false);
  const [round, setRound] = useState(0);
  const [lanHint, setLanHint] = useState('');
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let stop = false;
    let poll: ReturnType<typeof setInterval>;
    let tick: ReturnType<typeof setInterval>;
    (async () => {
      try {
        setErr('');
        setExpired(false);
        const s = await startPairing(server, deviceName(), 'web');
        if (stop) return;
        // the phone can't reach "localhost": put this computer's Wi-Fi address in the code instead
        let phoneServer = server;
        if (/^https?:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(server)) {
          const info = await fetch(server + '/api/info').then(r => r.json() as Promise<{ lan: string[] }>).catch(() => ({ lan: [] }));
          if (info.lan[0]) phoneServer = info.lan[0];
        }
        setLanHint(phoneServer !== server ? phoneServer : '');
        await QRCode.toCanvas(canvas.current!, encodePair({ server: phoneServer, session: s.session, code: s.code }), { margin: 1, width: 260, color: { dark: '#0b0b0b', light: '#ffffff' } });
        tick = setInterval(() => setLeft(Math.max(0, Math.round((s.expiresAt - Date.now()) / 1000))), 500);
        poll = setInterval(async () => {
          try {
            const r = await checkPairing(server, s.session, s.pollSecret);
            if (r.status === 'approved') {
              clearInterval(poll);
              await store.link({ server, token: r.token, deviceId: r.deviceId, accountId: r.accountId }, { pushAll: false });
            } else if (r.status === 'expired') {
              clearInterval(poll);
              setRound(n => n + 1); // a fresh code, like WhatsApp does
            }
          } catch { /* transient; keep polling */ }
        }, 1500);
      } catch {
        if (!stop) setErr(`Can't reach the Waypoint server at ${server}. Start it with "npm run server", or change the address.`);
      }
    })();
    return () => { stop = true; clearInterval(poll); clearInterval(tick); };
  }, [server, round]);

  useEffect(() => { if (left === 0) setExpired(true); }, [left]);

  const startHere = async () => {
    try {
      await store.link(await createAccount(server, deviceName(), 'web'));
    } catch { setErr(`Can't reach the Waypoint server at ${server}.`); }
  };

  return (
    <div className="gate">
      <div className="l">
        <div className="brand" style={{ padding: 0 }}><Logo /> Waypoint</div>
        <h1>Use Waypoint on <i>this computer.</i></h1>
        <ol>
          <li>Open Waypoint on your phone</li>
          <li>Tap the gear on <b style={{ color: 'var(--ink)' }}>Today</b></li>
          <li>Tap <b style={{ color: 'var(--ink)' }}>Scan QR to link a computer</b> and point it at this code</li>
        </ol>
        <p className="dim small">Your phone stays the home device. You can unlink this computer from the phone at any time.</p>
        {err && <p style={{ color: 'var(--amber)' }}>{err}</p>}
        <div className="row small">
          <span className="dim">Server</span>
          {editing ? (
            <form className="row" onSubmit={e => { e.preventDefault(); saveServer(server); setEditing(false); setRound(n => n + 1); }}>
              <input id="server" type="url" value={server} onChange={e => setServer(e.target.value)} style={{ width: 280 }} />
              <button className="np sm">Save</button>
            </form>
          ) : (
            <><code>{server}</code><button className="ghost" onClick={() => setEditing(true)}>Change</button></>
          )}
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button className="np o sm" onClick={startHere}>No phone yet? Start here</button>
          <button className="ghost" onClick={() => { onLocal(); }}>Use offline on this computer</button>
          <button className="ghost" onClick={() => { loadSample(store); onLocal(); }}>Try with sample data</button>
        </div>
      </div>
      <div className="r">
        <div>
          <div className="qrbox">
            <canvas ref={canvas} width={260} height={260} aria-label="Pairing QR code" />
            {expired && <div className="expired"><button className="np" onClick={() => setRound(n => n + 1)}>New code</button></div>}
          </div>
          <div className="bar"><i style={{ width: `${(left / 60) * 100}%` }} /></div>
          <p className="small" style={{ color: '#5a5a56', marginTop: 8 }}>Code refreshes in {left}s</p>
          {lanHint && <p className="small" style={{ color: '#5a5a56', margin: 0 }}>Phone connects to {lanHint}. Keep both on the same Wi-Fi.</p>}
        </div>
      </div>
    </div>
  );
}

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 120 120" aria-hidden>
      {[[18, 101], [30.3, 95], [38.1, 83.3], [46, 71.7], [58.1, 65.1], [71.6, 61.8]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="5" fill="var(--ink)" />)}
      <path d="M86 17L104 35L86 53L68 35Z" fill="var(--pop)" />
    </svg>
  );
}
