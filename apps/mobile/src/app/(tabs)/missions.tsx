import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nextSteps, type Item, type Mission } from '@orbit/core';
import { store, useOrbit } from '@/lib/store';
import { Bar, Body, Card, Empty, Heading, Input, Label, Mute, PopButton, Row, Serif, success } from '@/ui';
import { Sheet } from '@/ui/Sheet';
import { C, F, S } from '@/theme';

function missionStats(m: Mission, items: Item[]) {
  const steps = items.filter(i => i.missionId === m.id && !i.parentId && i.kind === 'task');
  const done = steps.filter(i => i.doneAt).length;
  const weekAgo = Date.now() - 7 * 86400_000;
  const thisWeek = items.filter(i => i.missionId === m.id && i.doneAt && i.doneAt > weekAgo).length;
  return { total: steps.length, done, thisWeek };
}

export default function Missions() {
  const s = useOrbit();
  const insets = useSafeAreaInsets();
  const [adding, setAdding] = useState(false);
  const missions = s.missions.filter(m => !m.archived).sort((a, b) => a.createdAt - b.createdAt);
  const next = nextSteps(s.items, s.missions);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: S.gutter, paddingBottom: 40, gap: 16 }}>
      <Heading a="Missions." b="One next step each." />
      {missions.length === 0 && <Empty title="No missions yet" body="A mission is a goal broken into small steps. Only the next step is ever in your face." />}
      {missions.map(m => {
        const st = missionStats(m, s.items);
        const n = next.get(m.id);
        return (
          <Pressable key={m.id} onPress={() => router.push({ pathname: '/mission/[id]', params: { id: m.id } })} accessibilityRole="button">
            <Card style={{ gap: 12 }}>
              <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <Serif size={26} style={{ flex: 1 }}>{m.title}</Serif>
                <Text style={{ fontFamily: F.heavy, color: st.thisWeek ? C.mint : C.mute, fontSize: 13, marginTop: 6 }}>{st.thisWeek} this week</Text>
              </Row>
              <Bar ratio={st.total ? st.done / st.total : 0} />
              <Mute style={{ fontSize: 13 }}>{st.done} of {st.total} steps</Mute>
              {n ? (
                <View style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 12 }}>
                  <Label>Next step</Label>
                  <Body style={{ fontFamily: F.semi, marginTop: 4 }}>{n.title}</Body>
                </View>
              ) : (
                <Mute style={{ color: C.amber }}>No next step. Add one.</Mute>
              )}
            </Card>
          </Pressable>
        );
      })}
      <PopButton title="New mission" onPress={() => setAdding(true)} />
      <NewMission open={adding} onClose={() => setAdding(false)} />
    </ScrollView>
  );
}

function NewMission({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [why, setWhy] = useState('');
  const [first, setFirst] = useState('');
  const save = () => {
    if (!title.trim()) return;
    success();
    const m = store.add<Mission>({ type: 'mission', title: title.trim(), why: why.trim() || undefined, weeklyGoal: 3 });
    if (first.trim()) store.add<Item>({ type: 'item', kind: 'task', title: first.trim(), missionId: m.id, order: 0 });
    setTitle(''); setWhy(''); setFirst('');
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="New mission">
      <Input label="Goal" value={title} onChangeText={setTitle} placeholder="Launch side project" autoFocus />
      <Input label="Why it matters" value={why} onChangeText={setWhy} placeholder="Optional, but it helps on hard days" />
      <Input label="First tiny step" value={first} onChangeText={setFirst} placeholder="Write the problem in one paragraph" />
      <PopButton title="Create mission" variant="mint" onPress={save} disabled={!title.trim()} />
    </Sheet>
  );
}
