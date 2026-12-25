import { Pressable, Text, View } from 'react-native';
import { addDays, dayLabel, weekStart, type Guess, type Item } from '@orbit/core';
import { store, useToday } from '@/lib/store';
import { changeKind, removeWithUndo } from '@/lib/actions';
import { C, F } from '../theme';
import { Chip, Label, PopButton, tap } from './index';
import { Sheet } from './Sheet';

const KINDS: [Guess, string][] = [['task', 'Task'], ['routine', 'Habit'], ['note', 'Note'], ['idea', 'Idea']];
const chips = { flexDirection: 'row', flexWrap: 'wrap', gap: 8 } as const;

/** Which of the four things this is; tapping another one converts it. */
export function KindPicker({ kind, onPick }: { kind?: Guess; onPick: (k: Guess) => void }) {
  return <View style={chips}>{KINDS.map(([k, l]) => <Chip key={k} label={l} on={k === kind} onPress={() => { if (k !== kind) onPick(k); }} />)}</View>;
}

export function WhenPicker({ item }: { item: Item }) {
  const today = useToday();
  const options: [string, string | undefined][] = [['Any time', undefined], ['Today', today], ['Tomorrow', addDays(today, 1)], ['Next week', addDays(weekStart(today), 7)]];
  const match = item.someday ? 'Someday' : options.find(([, d]) => d === item.due)?.[0];
  const move = (due?: string, someday?: true) => store.update<Item>(item.id, { due, someday, snoozedUntil: undefined });
  return (
    <View style={{ gap: 8 }}>
      <Label>When{item.due && !match ? ` · ${dayLabel(item.due, today)}` : ''}</Label>
      <View style={chips}>
        {options.map(([l, d]) => <Chip key={l} label={l} on={l === match} onPress={() => move(d)} />)}
        <Chip label="Someday" on={match === 'Someday'} onPress={() => move(undefined, true)} />
      </View>
    </View>
  );
}

/** Change what something is, move it, or delete it, without opening it. */
export function ItemMenu({ item, onClose }: { item?: Item; onClose: () => void }) {
  if (!item) return null;
  return (
    <Sheet open onClose={onClose} title={item.title}>
      <View style={{ gap: 8 }}>
        <Label>This is a</Label>
        <KindPicker kind={item.kind === 'inbox' ? undefined : item.kind} onPick={k => { onClose(); changeKind(item, k); }} />
      </View>
      {item.kind === 'task' && !item.missionId && !item.parentId && <WhenPicker item={item} />}
      <PopButton title="Delete" variant="ghost" onPress={() => { onClose(); removeWithUndo(item); }} />
      <PopButton title="Close" onPress={onClose} />
    </Sheet>
  );
}

export function MoreButton({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityLabel={`Change or delete ${title}`} style={{ width: 44, height: 48, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.heavy, fontSize: 18, color: C.mute }}>⋯</Text>
    </Pressable>
  );
}
