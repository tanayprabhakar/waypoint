import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { linkGraph, related, type Item, type ItemKind } from '@orbit/core';
import { store, useOrbit } from '@/lib/store';
import { Input, Label, Mute, PopButton, Row, Seg, Serif, success } from '@/ui';
import { Links, Tags } from '@/ui/LinkCard';
import { C, F, S } from '@/theme';

export default function ItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useOrbit();
  const item = s.items.find(i => i.id === id);
  const [title, setTitle] = useState(item?.title ?? '');
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [summary, setSummary] = useState(item?.summary ?? '');
  const graph = useMemo(() => linkGraph(s.items, s.missions), [s.items, s.missions]);
  const rel = useMemo(() => (item ? related(item, s.items) : []), [item, s.items]);

  if (!item) return <View style={{ flex: 1, backgroundColor: C.bg, padding: S.gutter }}><Mute>This was removed.</Mute></View>;

  const dirty = title !== item.title || notes !== (item.notes ?? '') || summary !== (item.summary ?? '');
  const save = () => {
    success();
    store.update<Item>(item.id, { title: title.trim() || item.title, notes: notes.trim() || undefined, summary: summary.trim() || undefined, touchedAt: Date.now() });
  };
  const back = graph.back.get(item.id) ?? [];
  const out = graph.out.get(item.id) ?? [];
  const go = (nid: string, kind: string) =>
    kind === 'mission' ? router.push({ pathname: '/mission/[id]', params: { id: nid } }) : router.push({ pathname: '/item/[id]', params: { id: nid } });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.gutter, gap: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      {item.kind !== 'inbox' && (
        <Seg<ItemKind> value={item.kind} options={[['note', 'Note'], ['idea', 'Idea'], ['task', 'Task']]} onChange={k => store.update<Item>(item.id, { kind: k })} />
      )}
      <Input value={title} onChangeText={setTitle} multiline style={{ fontFamily: 'DMSerifDisplay_400Regular', fontSize: 28, lineHeight: 34, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0 }} />
      <Tags tags={item.tags} />
      <Input label="Key takeaway" value={summary} onChangeText={setSummary} placeholder="The one line worth remembering" />
      <Input label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Write freely. #tags and links are picked up. Link other notes with [[Their title]]." style={{ minHeight: 160, textAlignVertical: 'top' }} />
      {dirty && <PopButton title="Save" variant="mint" onPress={save} />}
      <Links links={item.links} max={10} />

      {(out.length > 0 || back.length > 0) && (
        <View style={{ gap: 8 }}>
          {out.length > 0 && <Label>Links to</Label>}
          {out.map(n => <NodeRow key={'o' + n.id} title={n.title} kind={n.kind} onPress={() => go(n.id, n.kind)} />)}
          {back.length > 0 && <Label style={{ marginTop: 8 }}>Linked from</Label>}
          {back.map(n => <NodeRow key={'b' + n.id} title={n.title} kind={n.kind} onPress={() => go(n.id, n.kind)} />)}
        </View>
      )}
      {rel.length > 0 && (
        <View style={{ gap: 8 }}>
          <Label>Related</Label>
          {rel.map(r => <NodeRow key={r.id} title={r.title} kind={r.kind} onPress={() => go(r.id, r.kind)} />)}
        </View>
      )}

      <Row style={{ marginTop: 12 }}>
        <PopButton small variant="ghost" title={item.pinned ? 'Unpin' : 'Pin'} style={{ flex: 1 }} onPress={() => store.update<Item>(item.id, { pinned: !item.pinned })} />
        <PopButton small variant="ghost" title="Delete" style={{ flex: 1 }} onPress={() => { store.remove(item.id); router.back(); }} />
      </Row>
      <Mute style={{ fontSize: 12 }}>Saved {new Date(item.createdAt).toLocaleDateString()}</Mute>
    </ScrollView>
  );
}

function NodeRow({ title, kind, onPress }: { title: string; kind: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: C.line, paddingVertical: 10 }}>
      <Text style={{ fontFamily: F.bold, fontSize: 11, color: C.mute, width: 52 }}>{kind}</Text>
      <Text style={{ flex: 1, color: C.ink, fontFamily: F.semi, fontSize: 15 }} numberOfLines={1}>{title}</Text>
      <Text style={{ color: C.mute }}>→</Text>
    </Pressable>
  );
}
