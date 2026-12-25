import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayLabel, parseCapture, taskBuckets, type Item } from '@orbit/core';
import { store, useOrbit, useToday } from '@/lib/store';
import { finishItem, moveToTomorrow } from '@/lib/actions';
import { Body, Chip, Mute, PopButton, Row, Seg, Serif, TextLink, success, tap } from '@/ui';
import { Goals } from '@/ui/Goals';
import { ItemMenu, MoreButton } from '@/ui/ItemMenu';
import { C, F, S } from '@/theme';

type Tab = 'today' | 'soon' | 'someday' | 'goals';
type Filter = 'quick' | 'low' | null;

export default function Tasks() {
  const s = useOrbit();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('today');
  const [filter, setFilter] = useState<Filter>(null);
  const [draft, setDraft] = useState('');
  const [menu, setMenu] = useState<string | null>(null);
  const b = taskBuckets(s.items, today);
  const inbox = s.items.filter(i => i.kind === 'inbox');

  const list = (tab === 'today' ? b.today : tab === 'soon' ? b.soon : tab === 'someday' ? b.someday : [])
    .filter(i => filter === 'quick' ? (i.minutes ?? 99) <= 5 : filter === 'low' ? i.energy === 'low' : true);

  const add = () => {
    const text = draft.trim();
    if (!text) return;
    const p = parseCapture(text);
    success();
    store.add<Item>({ type: 'item', kind: 'task', title: p.title || text, due: p.due, minutes: p.minutes, energy: p.energy, someday: tab === 'someday' || undefined });
    setDraft('');
    // follow the task to the list it landed in, so it never seems to vanish
    if (tab !== 'someday') setTab(p.due && p.due > today ? 'soon' : 'today');
    setFilter(null);
  };
  const dated = b.today.filter(i => i.due);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: S.gutter, paddingBottom: 24, gap: 16 }} keyboardShouldPersistTaps="handled">
        <Serif size={38}>Tasks</Serif>
        <Seg<Tab> value={tab} onChange={setTab} options={[['today', 'Today'], ['soon', 'Upcoming'], ['someday', 'Someday'], ['goals', 'Goals']]} />

        {inbox.length > 0 && (
          <Pressable onPress={() => router.push('/sweep')} accessibilityRole="button">
            <Row style={{ borderWidth: 1, borderColor: C.line, paddingHorizontal: 12, minHeight: 48 }}>
              <Body style={{ flex: 1, fontFamily: F.bold }}>{inbox.length} thing{inbox.length === 1 ? '' : 's'} to sort</Body>
              <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.mint }}>Sort now</Text>
            </Row>
          </Pressable>
        )}

        {tab !== 'goals' && (filter || list.length > 5) && (
          <Row style={{ gap: 8 }}>
            <Chip label="5 min or less" on={filter === 'quick'} onPress={() => setFilter(filter === 'quick' ? null : 'quick')} />
            <Chip label="Low energy" on={filter === 'low'} onPress={() => setFilter(filter === 'low' ? null : 'low')} />
          </Row>
        )}

        {tab === 'goals' ? (
          <Goals />
        ) : list.length === 0 ? (
          <Mute>{tab === 'someday' ? 'Things you might do one day go here.' : filter ? 'Nothing matches that filter.' : tab === 'soon' ? 'Nothing coming up. Add a date to a task and it shows here.' : 'Nothing for today. Add one below, or rest.'}</Mute>
        ) : (
          <View>
            {list.map(i => <TaskRow key={i.id} item={i} someday={tab === 'someday'} today={today} onMore={() => setMenu(i.id)} />)}
            {tab === 'today' && !filter && dated.length > 1 && <TextLink title={`Not today? Move ${dated.length} to tomorrow`} onPress={() => moveToTomorrow(dated)} />}
          </View>
        )}

      </ScrollView>

      {tab !== 'goals' && <Row style={{ paddingHorizontal: S.gutter, paddingVertical: 10, gap: 8, borderTopWidth: 1, borderColor: C.line }}>
        <TextInput value={draft} onChangeText={setDraft} onSubmitEditing={add} returnKeyType="done" blurOnSubmit={false}
          placeholder={tab === 'someday' ? 'Add something for someday' : 'Add a task, like "call mom tomorrow"'} placeholderTextColor={C.dim} selectionColor={C.mint} accessibilityLabel="Add a task"
          style={{ flex: 1, height: 46, backgroundColor: C.surface, borderWidth: 1, borderColor: C.lineHi, color: C.ink, paddingHorizontal: 12, fontFamily: F.body, fontSize: 15 }} />
        <Pressable onPress={add} accessibilityRole="button" accessibilityLabel="Add task" disabled={!draft.trim()}
          style={{ width: 46, height: 46, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center', opacity: draft.trim() ? 1 : 0.5 }}>
          <Text style={{ fontFamily: F.heavy, fontSize: 22, color: C.mintInk }}>+</Text>
        </Pressable>
      </Row>}
      <ItemMenu item={s.items.find(i => i.id === menu)} onClose={() => setMenu(null)} />
    </KeyboardAvoidingView>
  );
}

function TaskRow({ item, someday, today, onMore }: { item: Item; someday: boolean; today: string; onMore: () => void }) {
  const meta = [item.due && item.due !== today ? (item.due < today ? 'from ' : '') + dayLabel(item.due, today) : null, item.minutes ? `${item.minutes} min` : null].filter(Boolean).join(' · ');
  return (
    <Row style={{ minHeight: 48, borderBottomWidth: 1, borderColor: C.line }}>
      <Pressable onPress={() => { success(); finishItem(item); }} accessibilityRole="checkbox" accessibilityState={{ checked: false }} accessibilityLabel={`Done: ${item.title}`} hitSlop={11}
        style={{ width: 26, height: 26, borderWidth: 1.5, borderColor: C.mute }} />
      <Pressable style={{ flex: 1, paddingVertical: 12 }} onPress={() => router.push({ pathname: '/item/[id]', params: { id: item.id } })} accessibilityRole="button">
        <Body numberOfLines={2}>{item.title}</Body>
      </Pressable>
      {someday ? (
        <PopButton small variant="ghost" title="Do today" onPress={() => { tap(); store.update<Item>(item.id, { someday: undefined }); }} />
      ) : meta ? <Mute style={{ fontSize: 12 }}>{meta}</Mute> : null}
      <MoreButton title={item.title} onPress={onMore} />
    </Row>
  );
}
