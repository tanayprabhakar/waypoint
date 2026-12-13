import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { type Item, type Mission } from '@orbit/core';
import { store, useOrbit } from '@/lib/store';
import { completeItem, splitItem } from '@/lib/actions';
import { Bar, Body, Card, Input, Label, Mute, PopButton, Row, Serif, success, tap } from '@/ui';
import { C, F, S } from '@/theme';

export default function MissionDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useOrbit();
  const m = s.missions.find(x => x.id === id);
  const [showAll, setShowAll] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const [draft, setDraft] = useState('');
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(m?.title ?? '');
  const [why, setWhy] = useState(m?.why ?? '');

  if (!m) return <View style={{ flex: 1, backgroundColor: C.bg, padding: S.gutter }}><Mute>This mission was removed.</Mute></View>;

  const steps = s.items
    .filter(i => i.missionId === m.id && !i.parentId && i.kind === 'task')
    .sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt));
  const open = steps.filter(i => !i.doneAt);
  const done = steps.filter(i => i.doneAt).sort((a, b) => b.doneAt! - a.doneAt!);
  const [next, ...rest] = open;
  const subs = next ? s.items.filter(i => i.parentId === next.id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0)) : [];

  const add = () => {
    if (!draft.trim()) return;
    const maxOrder = Math.max(-1, ...steps.map(x => x.order ?? 0));
    store.add<Item>({ type: 'item', kind: 'task', title: draft.trim(), missionId: m.id, order: maxOrder + 1 });
    setDraft('');
  };

  const move = (i: Item, dir: -1 | 1) => {
    tap();
    const list = [...open];
    const k = list.findIndex(x => x.id === i.id);
    const j = k + dir;
    if (j < 0 || j >= list.length) return;
    [list[k], list[j]] = [list[j], list[k]];
    list.forEach((x, n) => { if ((x.order ?? -1) !== n) store.update<Item>(x.id, { order: n }); });
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.gutter, paddingBottom: 60, gap: 18 }} keyboardShouldPersistTaps="handled">
      {editing ? (
        <View style={{ gap: 12 }}>
          <Input label="Goal" value={title} onChangeText={setTitle} />
          <Input label="Why" value={why} onChangeText={setWhy} />
          <Row>
            <PopButton title="Save" variant="mint" style={{ flex: 1 }} onPress={() => { store.update<Mission>(m.id, { title: title.trim() || m.title, why: why.trim() || undefined }); setEditing(false); }} />
            <PopButton title="Archive" variant="ghost" style={{ flex: 1 }} onPress={() => { store.update<Mission>(m.id, { archived: true }); router.back(); }} />
          </Row>
        </View>
      ) : (
        <Pressable onLongPress={() => setEditing(true)} accessibilityHint="Hold to edit">
          <Serif size={38}>{m.title}</Serif>
          {m.why && <Mute style={{ fontSize: 15, marginTop: 8 }}>{m.why}</Mute>}
        </Pressable>
      )}
      <Bar ratio={steps.length ? done.length / steps.length : 0} color={C.mint} />
      <Mute style={{ fontSize: 13 }}>{done.length} of {steps.length} steps done · hold the title to edit</Mute>

      {next ? (
        <Card raised style={{ gap: 12, padding: 22 }}>
          <Label style={{ color: C.mint }}>Next step</Label>
          <Serif size={28}>{next.title}</Serif>
          {subs.map(sub => (
            <Pressable key={sub.id} onPress={() => { success(); sub.doneAt ? store.update<Item>(sub.id, { doneAt: undefined }) : completeItem(sub.id); }} style={{ flexDirection: 'row', gap: 10, alignItems: 'center' }}>
              <View style={{ width: 18, height: 18, borderWidth: 1.5, borderColor: sub.doneAt ? C.mint : '#555', backgroundColor: sub.doneAt ? C.mint : 'transparent' }} />
              <Body style={{ flex: 1, color: sub.doneAt ? C.mute : C.ink, textDecorationLine: sub.doneAt ? 'line-through' : 'none' }}>{sub.title}</Body>
            </Pressable>
          ))}
          <Row>
            <PopButton title="Done" variant="mint" style={{ flex: 1 }} onPress={() => { success(); completeItem(next.id); }} />
            {subs.length === 0 && <PopButton title="Split" variant="ghost" style={{ flex: 1 }} onPress={() => splitItem(next)} />}
          </Row>
        </Card>
      ) : (
        <Card><Body>All steps done. Add the next one, or archive this mission.</Body></Card>
      )}

      <Row>
        <View style={{ flex: 1 }}><Input value={draft} onChangeText={setDraft} placeholder="Add a step" onSubmitEditing={add} returnKeyType="done" /></View>
        <PopButton title="Add" small onPress={add} />
      </Row>

      {rest.length > 0 && (
        <Pressable onPress={() => setShowAll(x => !x)} accessibilityRole="button">
          <Label>{showAll ? 'Hide' : 'Show'} {rest.length} later step{rest.length > 1 ? 's' : ''}</Label>
        </Pressable>
      )}
      {showAll && rest.map((i, n) => (
        <Row key={i.id} style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 10 }}>
          <Body style={{ flex: 1, color: C.mute }}>{i.title}</Body>
          <Arrow label="Move up" onPress={() => move(i, -1)} t="↑" />
          {n < rest.length - 1 && <Arrow label="Move down" onPress={() => move(i, 1)} t="↓" />}
          <Arrow label="Delete step" onPress={() => store.remove(i.id)} t="×" />
        </Row>
      ))}

      {done.length > 0 && (
        <Pressable onPress={() => setShowDone(x => !x)} accessibilityRole="button">
          <Label>{showDone ? 'Hide' : 'Show'} {done.length} done</Label>
        </Pressable>
      )}
      {showDone && done.map(i => (
        <Pressable key={i.id} onLongPress={() => store.update<Item>(i.id, { doneAt: undefined })}>
          <Body style={{ color: C.dim, textDecorationLine: 'line-through' }}>{i.title}</Body>
        </Pressable>
      ))}
    </ScrollView>
  );
}

function Arrow({ t, onPress, label }: { t: string; onPress: () => void; label: string }) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={label} hitSlop={8} style={{ width: 36, height: 36, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: C.ink, fontFamily: F.bold, fontSize: 16 }}>{t}</Text>
    </Pressable>
  );
}
