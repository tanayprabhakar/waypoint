import { useState } from 'react';
import { useOrbit } from '@/lib/store';
import { logHabit } from '@/lib/actions';
import { Input, Mute, PopButton, Row, success } from './index';
import { Sheet } from './Sheet';

export function AmountSheet({ habitId, onClose }: { habitId: string | null; onClose: () => void }) {
  const s = useOrbit();
  const h = s.habits.find(x => x.id === habitId);
  const [v, setV] = useState('');
  if (!h) return null;
  const quick = [h.amount ?? 10, Math.round((h.amount ?? 10) / 2), (h.amount ?? 10) * 2];
  const save = (n: number) => { if (n > 0) { success(); logHabit(h, n); } setV(''); onClose(); };
  return (
    <Sheet open={!!h} onClose={onClose} title={h.title}>
      <Mute>How much? A hit counts at {h.amount ?? 1} {h.unit ?? ''}.</Mute>
      <Row>{quick.map(q => <PopButton key={q} small variant="ghost" title={`${q} ${h.unit ?? ''}`} onPress={() => save(q)} style={{ flex: 1 }} />)}</Row>
      <Input value={v} onChangeText={setV} keyboardType="numeric" placeholder="Other amount" />
      <PopButton title="Log" variant="mint" onPress={() => save(Number(v))} disabled={!Number(v)} />
    </Sheet>
  );
}
