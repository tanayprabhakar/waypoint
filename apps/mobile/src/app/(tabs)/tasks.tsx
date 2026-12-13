import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { nextSteps, parseCapture, taskBuckets, type Item } from '@orbit/core';
import { store, useOrbit, useToday } from '@/lib/store';
import { completeItem } from '@/lib/actions';
import { Body, Label, Mute, PopButton, Row, Seg, Serif, success, tap } from '@/ui';
import { C, F, S } from '@/theme';

type Tab = 'today' | 'soon' | 'someday' | 'sort';
type Filter = 'quick' | 'low' | null;

export default function Tasks() {
  const s = useOrbit();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('today');
  const [filter, setFilter] = useState<Filter>(null);
  const [draft, setDraft] = useState('');
  const b = taskBuckets(s.items, today);
  const inbox = s.items.filter(i => i.kind === 'inbox');
  const next = nextSteps(s.items, s.missions);
  const missions = s.missions.filter(m => !m.archived);

  const list = (tab === 'today' ? b.today : tab === 'soon' ? b.soon : tab === 'someday' ? b.someday : [])
    .filter(i => filter === 'quick' ? (i.minutes ?? 99) <= 5 : filter === 'low' ? i.energy === 'low' : true);

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    const p = parseCapture(text);
    success();
    store.add<Item>({ type: 'item', kind: 'task', title: p.title || text, due: p.due, minutes: p.minutes, energy: p.energy, someday: tab === 'someday' || undefined });
    setDraft('');
  };
  const rollTo = (patch: Partial<Item>) => { tap(); for (const i of b.rolled) store.update<Item>(i.id, patch); };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: S.gutter, paddingBottom: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Serif size={38}>Tasks</Serif>
        <Seg<Tab> value={tab} onChange={setTab} options={[['today', 'Today'], ['soon', 'Soon'], ['someday', 'Someday'], ['sort', inbox.length ? `To sort ${inbox.length}` : 'To sort']]} />

        {tab !== 'sort' && (
          <Row style={{ gap: 8 }}>
            <Chip label="5 min or less" on={filter === 'quick'} onPress={() => setFilter(filter === 'quick' ? null : 'quick')} />
            <Chip label="Low energy" on={filter === 'low'} onPress={() => setFilter(filter === 'low' ? null : 'low')} />
          </Row>
        )}

        {tab === 'today' && b.rolled.length > 0 && (
          <View style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, padding: 14, gap: 10 }}>
            <Body style={{ color: '#b5b5b0', fontFamily: F.bold }}>
              {b.rolled.length} thing{b.rolled.length === 1 ? '' : 's'} rolled over from earlier. No big deal.
            </Body>
            <Row style={{ gap: 8 }}>
              <PopButton small variant="ghost" title="Bring to today" style={{ flex: 1 }} onPress={() => rollTo({ due: today })} />
              <PopButton small variant="ghost" title="Move to someday" style={{ flex: 1 }} onPress={() => rollTo({ due: undefined, someday: true })} />
            </Row>
          </View>
        )}

        {tab === 'sort' ? (
          <View style={{ gap: 12 }}>
            {inbox.length === 0 ? <Mute>Nothing to sort. Your head is clear.</Mute> : (
              <>
                {inbox.slice(0, 5).map(i => <Body key={i.id} numberOfLines={1} style={{ color: '#b5b5b0' }}>{i.title}</Body>)}
                <PopButton title={`Sort ${inbox.length} now`} variant="mint" onPress={() => router.push('/sweep')} />
              </>
            )}
          </View>
        ) : list.length === 0 ? (
          <Mute>{tab === 'someday' ? 'Nothing parked.' : filter ? 'Nothing matches that filter.' : 'Nothing here. Add one below, or rest.'}</Mute>
        ) : (
          <View>
            {list.map(i => <TaskRow key={i.id} item={i} someday={tab === 'someday'} today={today} />)}
          </View>
        )}

        {tab === 'today' && (
          <View style={{ gap: 8 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Label>Bigger things</Label>
              <Pressable onPress={() => router.push('/missions')} accessibilityRole="button" hitSlop={10}>
                <Text style={{ fontFamily: F.bold, fontSize: 12, color: C.mint }}>All missions</Text>
              </Pressable>
            </Row>
            {missions.length === 0 ? (
              <Mute style={{ fontSize: 13 }}>Big goals live here, one next step at a time.</Mute>
            ) : missions.map(m => (
              <Pressable key={m.id} onPress={() => router.push({ pathname: '/mission/[id]', params: { id: m.id } })} accessibilityRole="button"
                style={{ backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, padding: 12, gap: 4 }}>
                <Body style={{ fontFamily: F.heavy }}>{m.title}</Body>
                <Mute style={{ fontSize: 12 }}>{next.get(m.id) ? `Next: ${next.get(m.id)!.title}` : 'No next step yet'}</Mute>
              </Pressable>
            ))}
          </View>
        )}
      </ScrollView>

      <Row style={{ paddingHorizontal: S.gutter, paddingVertical: 10, gap: 8, borderTopWidth: 1, borderColor: C.line }}>
        <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={add} returnKeyType="done" blurOnSubmit={false}
          placeholder="Dump it here, sort later" placeholderTextColor={C.dim} selectionColor={C.mint} accessibilityLabel="Add a task"
          style={{ flex: 1, height: 46, backgroundColor: C.surface, borderWidth: 1, borderColor: C.lineHi, color: C.ink, paddingHorizontal: 12, fontFamily: F.body, fontSize: 15 }} />
        <Pressable onPress={add} accessibilityRole="button" accessibilityLabel="Add task" disabled={!draft.trim()}
          style={{ width: 46, height: 46, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center', opacity: draft.trim() ? 1 : 0.5 }}>
          <Text style={{ fontFamily: F.heavy, fontSize: 22, color: C.mintInk }}>+</Text>
        </Pressable>
      </Row>
    </KeyboardAvoidingView>
  );
}

function TaskRow({ item, someday, today }: { item: Item; someday: boolean; today: string }) {
  const meta = [item.due && item.due !== today ? item.due.slice(5) : null, item.minutes ? `${item.minutes}m` : null].filter(Boolean).join(' · ');
  return (
    <Row style={{ minHeight: 48, borderBottomWidth: 1, borderColor: C.line }}>
      <Pressable onPress={() => { success(); completeItem(item.id); }} accessibilityRole="checkbox" accessibilityState={{ checked: false }} accessibilityLabel={`Done: ${item.title}`} hitSlop={10}
        style={{ width: 24, height: 24, borderWidth: 1.5, borderColor: '#5f5f5b' }} />
      <Pressable style={{ flex: 1, paddingVertical: 12 }} onPress={() => router.push({ pathname: '/item/[id]', params: { id: item.id } })} accessibilityRole="button">
        <Body numberOfLines={2}>{item.title}</Body>
      </Pressable>
      {someday ? (
        <PopButton small variant="ghost" title="Bring back" onPress={() => { tap(); store.update<Item>(item.id, { someday: undefined }); }} />
      ) : meta ? <Mute style={{ fontSize: 12 }}>{meta}</Mute> : null}
    </Row>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ height: 36, paddingHorizontal: 12, justifyContent: 'center', backgroundColor: on ? C.mint : 'transparent', borderWidth: 1, borderColor: on ? C.mint : C.lineHi }}>
      <Text style={{ fontFamily: F.bold, fontSize: 12, color: on ? C.mintInk : C.mute }}>{label}</Text>
    </Pressable>
  );
}
