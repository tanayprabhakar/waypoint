import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import Constants from 'expo-constants';
import {
  approvePairing,
  createAccount,
  decodePair,
  peekPairing,
  type DeviceInfo,
  type PairPayload,
} from '@orbit/core';
import { prefs, store, useOrbit } from '@/lib/store';
import { Body, Card, Input, Label, Mute, PopButton, Row, Serif, success } from '@/ui';
import { Sheet } from '@/ui/Sheet';
import { C, F, S } from '@/theme';

const deviceName = () => Constants.deviceName ?? (Platform.OS === 'ios' ? 'iPhone' : 'Android phone');

const ago = (t: number | null) => {
  if (!t) return 'never';
  const m = Math.round((Date.now() - t) / 60000);
  return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.round(m / 60)} h ago` : `${Math.round(m / 1440)} d ago`;
};

export default function Devices() {
  const s = useOrbit();
  const [server, setServer] = useState(prefs.get('server') ?? '');
  const [scanning, setScanning] = useState(false);
  const [pending, setPending] = useState<{ p: PairPayload; name: string; platform: string } | null>(null);
  const [devices, setDevices] = useState<DeviceInfo[]>([]);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [perm, requestPerm] = useCameraPermissions();

  const refresh = useCallback(async () => {
    if (!store.getSnapshot().auth) return setDevices([]);
    try { setDevices(await store.api<DeviceInfo[]>('/api/devices')); } catch (e) { setMsg(String((e as Error).message)); }
  }, []);
  useEffect(() => { void refresh(); }, [refresh, s.auth]);

  const startScan = async () => {
    setMsg(null);
    if (!perm?.granted) {
      const r = await requestPerm();
      if (!r.granted) return setMsg('Camera access is off. Turn it on in Settings to scan the code.');
    }
    setScanning(true);
  };

  const onScan = async (data: string) => {
    setScanning(false);
    const p = decodePair(data);
    if (!p || !/^https?:\/\/[^\s/?#]+$/.test(p.server)) return setMsg("That QR code isn't a Waypoint pairing code.");
    const current = store.getSnapshot().auth;
    if (current && current.server !== p.server) {
      return setMsg(`That code is from a different server (${p.server}). This phone syncs with ${current.server}. Unlink this phone first if you really want to switch.`);
    }
    try {
      setBusy(true);
      const info = await peekPairing(p);
      setPending({ p, name: info.deviceName, platform: info.platform });
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const approve = async () => {
    if (!pending) return;
    setBusy(true);
    setMsg(null);
    try {
      let auth = store.getSnapshot().auth;
      if (auth && auth.server !== pending.p.server) throw new Error('That code is from a different server.');
      if (!auth) {
        // first link: this phone creates the account on that server and uploads everything it holds
        auth = await createAccount(pending.p.server, deviceName(), Platform.OS);
        await store.link(auth);
        prefs.set('server', pending.p.server);
        setServer(pending.p.server);
      }
      await approvePairing(auth, pending.p);
      success();
      setMsg(`${pending.name} is linked. It will fill up in a few seconds.`);
      setPending(null);
      setTimeout(refresh, 1500);
    } catch (e) {
      setMsg((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const connectOnly = async () => {
    const url = server.trim().replace(/\/+$/, '');
    if (!/^https?:\/\//.test(url)) return setMsg('Use the full address, like http://192.168.1.20:8787');
    setBusy(true);
    try {
      const auth = await createAccount(url, deviceName(), Platform.OS);
      await store.link(auth);
      prefs.set('server', url);
      success();
      setMsg('Backed up to the server.');
    } catch (e) {
      setMsg(`Could not reach ${url}. Is the server running and on the same Wi-Fi?`);
    } finally {
      setBusy(false);
    }
  };

  // the phone is the home device: unlinking it unlinks every computer too, so nothing is left syncing to an orphaned account
  const unlinkPhone = async () => {
    setBusy(true);
    for (const d of devices) if (!d.current) await store.api(`/api/devices/${d.id}`, { method: 'DELETE' }).catch(() => {});
    await store.unlink();
    setDevices([]);
    setBusy(false);
    setMsg('Unlinked. This phone and its computers no longer sync.');
  };

  const unlinkDevice = async (d: DeviceInfo) => {
    await store.api(`/api/devices/${d.id}`, { method: 'DELETE' }).catch(e => setMsg((e as Error).message));
    void refresh();
  };

  // a page served over https can't reach the plain-http server on your computer, so the web version stays local
  if (Platform.OS === 'web') {
    return (
      <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.gutter, gap: 14 }}>
        <Serif size={30}>This is the web version.</Serif>
        <Mute style={{ fontSize: 15 }}>Everything you add is saved in this browser on this device only. It works offline, but it doesn't sync with a computer or another phone.</Mute>
        <Mute style={{ fontSize: 15 }}>For sync and the home-screen widget, install the Android app, or the iPhone app with a cable. Both are on the Waypoint GitHub page.</Mute>
      </ScrollView>
    );
  }

  const status =
    s.sync === 'off' ? 'Only on this phone' :
    s.sync === 'idle' && store.rejectedCount() ? `${store.rejectedCount()} item${store.rejectedCount() === 1 ? '' : 's'} couldn't sync (too large, or the phone's clock is wrong)` :
    s.sync === 'idle' ? `Synced ${ago(s.lastSyncAt)}` :
    s.sync === 'syncing' ? 'Syncing…' :
    s.sync === 'revoked' ? 'This phone was unlinked' : `Offline · ${s.pending} change${s.pending === 1 ? '' : 's'} waiting`;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.gutter, gap: 18, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Serif size={34}>Use Waypoint on your computer.<Text style={{ color: C.mute }}> Scan once.</Text></Serif>
      <Mute style={{ fontSize: 15 }}>Open the Waypoint desktop page on your computer. It shows a QR code. Scan it here and approve.</Mute>

      <Card style={{ gap: 6 }}>
        <Label>Sync</Label>
        <Row>
          <View style={{ width: 8, height: 8, backgroundColor: s.sync === 'idle' ? C.mint : s.sync === 'off' ? C.dim : C.amber }} />
          <Body style={{ fontFamily: F.bold }}>{status}</Body>
        </Row>
        {s.auth && <Mute style={{ fontSize: 13 }}>{s.auth.server}</Mute>}
      </Card>

      {scanning ? (
        <View style={{ height: 340, borderWidth: 1, borderColor: C.mint, overflow: 'hidden' }}>
          <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['qr'] }} onBarcodeScanned={r => void onScan(r.data)} />
          <View pointerEvents="none" style={{ position: 'absolute', left: '20%', right: '20%', top: '18%', bottom: '18%', borderWidth: 2, borderColor: C.mint }} />
          <View style={{ position: 'absolute', bottom: 12, left: 12, right: 12 }}>
            <PopButton title="Cancel" variant="ghost" onPress={() => setScanning(false)} />
          </View>
        </View>
      ) : (
        <PopButton title="Scan QR to link a computer" variant="mint" onPress={startScan} disabled={busy} />
      )}

      {msg && <Body style={{ color: C.amber }}>{msg}</Body>}

      {devices.length > 0 && (
        <View style={{ gap: 0 }}>
          <Label style={{ marginBottom: 8 }}>Linked devices</Label>
          {devices.map(d => (
            <Row key={d.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingVertical: 14 }}>
              <View style={{ flex: 1, gap: 2 }}>
                <Body style={{ fontFamily: F.bold }}>{d.name}{d.current ? ' · this phone' : ''}</Body>
                <Mute style={{ fontSize: 13 }}>{d.online ? 'Online now' : `Last seen ${ago(d.lastSeenAt)}`} · {d.platform}</Mute>
              </View>
              {!d.current && <PopButton small variant="ghost" title="Unlink" onPress={() => unlinkDevice(d)} />}
            </Row>
          ))}
        </View>
      )}

      <View style={{ gap: 10, marginTop: 10 }}>
        <Label>Server</Label>
        <Mute style={{ fontSize: 13 }}>Scanning fills this in. You can also back up to a server without a computer.</Mute>
        <Input value={server} onChangeText={setServer} placeholder="http://192.168.1.20:8787" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
        {!s.auth && <PopButton title="Connect to server" variant="ghost" onPress={connectOnly} disabled={busy || !server.trim()} />}
        {s.auth && <PopButton title="Sync now" variant="ghost" onPress={() => void store.syncNow()} />}
        {s.auth && <PopButton title="Unlink this phone" variant="ghost" onPress={unlinkPhone} />}
      </View>

      <Sheet open={!!pending} onClose={() => setPending(null)} title={pending ? `Link ${pending.name}?` : ''}>
        <Mute style={{ fontSize: 15 }}>
          {pending?.name} ({pending?.platform}) will see and edit everything in Waypoint. You can unlink it from this screen at any time.
        </Mute>
        {pending && !s.auth && (
          <Body style={{ color: C.amber }}>
            Everything on this phone will be copied to {pending.p.server}. Only continue if that is your own computer.
          </Body>
        )}
        <PopButton title={busy ? 'Linking…' : 'Link'} variant="mint" onPress={approve} disabled={busy} />
        <Pressable onPress={() => setPending(null)} style={{ alignItems: 'center', padding: 10 }}>
          <Text style={{ color: C.mute, fontFamily: F.bold }}>Cancel</Text>
        </Pressable>
      </Sheet>
    </ScrollView>
  );
}
