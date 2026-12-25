import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { dayLabel, linkGraph, related, ymd, type Item } from '@orbit/core';
import { store, useOrbit, useToday } from '@/lib/store';
import { changeKind, finishItem, promoteIdea, removeWithUndo } from '@/lib/actions';
import { Input, Label, Mute, PopButton, Row, Serif, success } from '@/ui';
import { KindPicker, WhenPicker } from '@/ui/ItemMenu';
import { Links, Tags } from '@/ui/LinkCard';
import { C, F, S } from '@/theme';

export default function ItemDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const s = useOrbit();
  const today = useToday();
  const item = s.items.find(i => i.id === id);
  const [title, setTitle] = useState(item?.title ?? '');
  const [notes, setNotes] = useState(item?.notes ?? '');
  const [summary, setSummary] = useState(item?.summary ?? '');
  const graph = useMemo(() => linkGraph(s.items, s.missions), [s.items, s.missions]);
  const rel = useMemo(() => (item ? related(item, s.items) : []), [item, s.items]);

  // save shortly after typing stops and on leaving; only edited fields, so changes synced from a computer survive
  const draft = useRef({ title, notes, summary });
  const saved = useRef(draft.current);
  draft.current = { title, notes, summary };
  const save = () => {
    const it = store.get<Item>(id);
    const d = draft.current, was = saved.current;
    if (!it || it.deleted || (d.title === was.title && d.notes === was.notes && d.summary === was.summary)) return;
    saved.current = d;
    store.update<Item>(id, {
      ...(d.title !== was.title && { title: d.title.trim() || it.title }),
      ...(d.notes !== was.notes && { notes: d.notes.trim() || undefined }),
      ...(d.summary !== was.summary && { summary: d.summary.trim() || undefined }),
      touchedAt: Date.now(),
    });
  };
  useEffect(() => { const t = setTimeout(save, 600); return () => clearTimeout(t); }, [title, notes, summary]);
  useEffect(() => save, []);

  if (!item) return <View style={{ flex: 1, backgroundColor: C.bg, padding: S.gutter }}><Mute>This was removed.</Mute></View>;

  const back = graph.back.get(item.id) ?? [];
  const out = graph.out.get(item.id) ?? [];
  const go = (nid: string, kind: string) =>
    kind === 'mission' ? router.push({ pathname: '/mission/[id]', params: { id: nid } }) : router.push({ pathname: '/item/[id]', params: { id: nid } });

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.gutter, gap: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <View style={{ gap: 8 }}>
        <Label>This is a</Label>
        <KindPicker kind={item.kind === 'inbox' ? undefined : item.kind} onPick={k => { save(); changeKind(store.get<Item>(id) ?? item, k); if (k === 'routine') router.back(); }} />
      </View>
      <Input value={title} onChangeText={setTitle} multiline style={{ fontFamily: 'DMSerifDisplay_400Regular', fontSize: 28, lineHeight: 34, borderWidth: 0, backgroundColor: 'transparent', paddingHorizontal: 0 }} />
      <Tags tags={item.tags} />
      {item.kind === 'task' && !item.missionId && !item.parentId && <WhenPicker item={item} />}
      {item.kind !== 'task' && <Input label="Key takeaway" value={summary} onChangeText={setSummary} placeholder="The one line worth remembering" />}
      <Input label="Notes" value={notes} onChangeText={setNotes} multiline placeholder={item.kind === 'task' ? 'Anything that helps' : 'Write freely. Use #tags, or [[a note title]] to link notes.'} style={{ minHeight: item.kind === 'task' ? 90 : 160, textAlignVertical: 'top' }} />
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

      {item.kind === 'task' && (item.doneAt
        ? <PopButton title="Not done yet" variant="ghost" onPress={() => store.update<Item>(item.id, { doneAt: undefined })} />
        : <PopButton title="Mark as done" variant="mint" onPress={() => { success(); finishItem(item); router.back(); }} />)}
      {item.kind === 'idea' && <PopButton title="Turn into a goal" onPress={() => { success(); const m = promoteIdea({ ...item, title: title.trim() || item.title, notes: notes.trim() || undefined }); router.replace({ pathname: '/mission/[id]', params: { id: m.id } }); }} />}

      <Row style={{ marginTop: 12 }}>
        {item.kind !== 'task' && <PopButton small variant="ghost" title={item.pinned ? 'Unpin' : 'Pin'} style={{ flex: 1 }} onPress={() => store.update<Item>(item.id, { pinned: !item.pinned })} />}
        <PopButton small variant="ghost" title="Delete" style={{ flex: 1 }} onPress={() => { removeWithUndo(item); router.back(); }} />
      </Row>
      <Mute style={{ fontSize: 12 }}>Changes save by themselves · added {dayLabel(ymd(new Date(item.createdAt)), today)}</Mute>
    </ScrollView>
  );
}

function NodeRow({ title, kind, onPress }: { title: string; kind: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, borderTopWidth: 1, borderColor: C.line, paddingVertical: 10 }}>
      <Text style={{ fontFamily: F.bold, fontSize: 11, color: C.mute, width: 52 }}>{kind === 'mission' ? 'goal' : kind}</Text>
      <Text style={{ flex: 1, color: C.ink, fontFamily: F.semi, fontSize: 15 }} numberOfLines={1}>{title}</Text>
      <Text style={{ color: C.mute }}>→</Text>
    </Pressable>
  );
}
