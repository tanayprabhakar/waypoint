import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { indexLogs, progress, type Habit, type HabitMode, type Period } from '@orbit/core';
import { store, useOrbit, useToday } from '@/lib/store';
import { logHabit } from '@/lib/actions';
import { Body, Empty, Heading, Input, Label, Mute, PopButton, Ring, Row, Seg, Serif, success } from '@/ui';
import { Sheet } from '@/ui/Sheet';
import { C, F, S } from '@/theme';
import { AmountSheet } from '@/ui/AmountSheet';

export default function Orbits() {
  const s = useOrbit();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const idx = useMemo(() => indexLogs(s.logs), [s.logs]);
  const habits = s.habits.filter(h => !h.archived).sort((a, b) => a.createdAt - b.createdAt);
  const [edit, setEdit] = useState<Habit | 'new' | null>(null);
  const [amountFor, setAmountFor] = useState<string | null>(null);

  const press = (h: Habit) => {
    if (h.mode === 'amount') return setAmountFor(h.id);
    success();
    logHabit(h);
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: S.gutter, paddingBottom: 40, gap: 18 }}>
      <Heading a="Habits." b="Things that come around." />
      <Mute style={{ fontSize: 15 }}>Tap a ring to log it. Hold to edit. Missed ones turn amber, never red.</Mute>
      {habits.length === 0 ? (
        <Empty title="No orbits yet" body="Add a routine like gym 3 times a week or read 20 minutes a day." />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -6 }}>
          {habits.map(h => {
            const p = progress(h, idx, today);
            const color = p.status === 'done' ? C.mint : p.status === 'behind' || p.missTwiceRisk ? C.amber : C.ink;
            const ratio = h.mode === 'avoid' ? (p.doneToday ? 1 : 0) * p.ratio : p.ratio;
            return (
              <View key={h.id} style={{ width: '50%', padding: 6 }}>
                <Pressable
                  onPress={() => press(h)}
                  onLongPress={() => setEdit(h)}
                  accessibilityRole="button"
                  accessibilityLabel={`${h.title}, ${p.hits} of ${p.target}. Tap to log, hold to edit.`}
                  style={{ backgroundColor: p.doneToday && h.mode !== 'avoid' ? '#13201a' : C.card, borderWidth: 1, borderColor: C.line, padding: 16, alignItems: 'center', gap: 10 }}
                >
                  <Ring ratio={ratio} color={color} size={78} stroke={5}>
                    <Serif size={22}>{h.mode === 'avoid' ? `${p.hits}` : `${p.hits}/${p.target}`}</Serif>
                  </Ring>
                  <Body style={{ fontFamily: F.bold, textAlign: 'center' }} numberOfLines={2}>{h.title}</Body>
                  <Mute style={{ fontSize: 12, textAlign: 'center', color: p.missTwiceRisk ? C.amber : C.mute }}>
                    {p.missTwiceRisk ? "Don't miss twice" : h.mode === 'avoid' ? (p.doneToday ? 'Clean today · tap if slipped' : 'Slipped today') : `${h.target}× per ${h.period}${p.doneToday ? ' · logged' : ''}`}
                  </Mute>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}
      <PopButton title="Add an orbit" variant="ink" onPress={() => setEdit('new')} />
      <HabitSheet habit={edit} onClose={() => setEdit(null)} />
      <AmountSheet habitId={amountFor} onClose={() => setAmountFor(null)} />
    </ScrollView>
  );
}

function HabitSheet({ habit, onClose, initial }: { habit: Habit | 'new' | null; onClose: () => void; initial?: Partial<Habit> }) {
  const h = habit && habit !== 'new' ? habit : null;
  const key = habit === null ? 'closed' : h?.id ?? 'new';
  return habit === null ? null : <HabitForm key={key} h={h} initial={initial} onClose={onClose} />;
}

function HabitForm({ h, initial, onClose }: { h: Habit | null; initial?: Partial<Habit>; onClose: () => void }) {
  const base = h ?? initial ?? {};
  const [title, setTitle] = useState(base.title ?? '');
  const [mode, setMode] = useState<HabitMode>(base.mode ?? 'check');
  const [target, setTarget] = useState(String(base.target ?? 1));
  const [period, setPeriod] = useState<Period>(base.period ?? 'day');
  const [amount, setAmount] = useState(String(base.amount ?? 20));
  const [unit, setUnit] = useState(base.unit ?? 'min');

  const save = () => {
    const data = {
      title: title.trim(),
      mode,
      target: Math.max(1, Number(target) || 1),
      period,
      amount: mode === 'amount' ? Math.max(1, Number(amount) || 1) : undefined,
      unit: mode === 'amount' ? unit.trim() || undefined : undefined,
    };
    if (!data.title) return;
    success();
    if (h) store.update<Habit>(h.id, data);
    else store.add<Habit>({ type: 'habit', ...data });
    onClose();
  };

  return (
    <Sheet open onClose={onClose} title={h ? 'Edit orbit' : 'New orbit'}>
      <Input label="What" value={title} onChangeText={setTitle} placeholder="Gym, read, no phone after 11pm" autoFocus={!h} />
      <Label>Type</Label>
      <Seg<HabitMode> value={mode} options={[['check', 'Done / not'], ['amount', 'Amount'], ['avoid', 'Avoid']]} onChange={setMode} />
      {mode === 'avoid' ? (
        <Mute>Counts every day you don't log a slip.</Mute>
      ) : (
        <>
          <Label>How often</Label>
          <Row>
            <Input value={target} onChangeText={setTarget} keyboardType="numeric" style={{ width: 70, textAlign: 'center' }} />
            <Body>times per</Body>
            <View style={{ flex: 1 }}>
              <Seg<Period> value={period} options={[['day', 'Day'], ['week', 'Week'], ['month', 'Month']]} onChange={setPeriod} />
            </View>
          </Row>
        </>
      )}
      {mode === 'amount' && (
        <Row>
          <View style={{ flex: 1 }}><Input label="One hit is" value={amount} onChangeText={setAmount} keyboardType="numeric" /></View>
          <View style={{ flex: 1 }}><Input label="Unit" value={unit} onChangeText={setUnit} placeholder="min, pages" /></View>
        </Row>
      )}
      <PopButton title={h ? 'Save' : 'Add orbit'} variant="mint" onPress={save} disabled={!title.trim()} />
      {h && (
        <Row>
          <PopButton title="Archive" variant="ghost" style={{ flex: 1 }} onPress={() => { store.update<Habit>(h.id, { archived: true }); onClose(); }} />
          <PopButton title="Delete" variant="ghost" style={{ flex: 1 }} onPress={() => { store.remove(h.id); onClose(); }} />
        </Row>
      )}
    </Sheet>
  );
}
