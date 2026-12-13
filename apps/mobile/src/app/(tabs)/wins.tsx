import { useMemo } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, findPatterns, indexLogs, progress, weekStart, ymd } from '@orbit/core';
import { useOrbit, useToday } from '@/lib/store';
import { Body, Label, Mute, PopButton, Row, Serif } from '@/ui';
import { C, F, S } from '@/theme';

const LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export default function Wins() {
  const s = useOrbit();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const start = weekStart(today);
  const week = Array.from({ length: 7 }, (_, i) => addDays(start, i));

  const doneItems = s.items.filter(i => i.doneAt && !i.deleted).sort((a, b) => b.doneAt! - a.doneAt!);
  const avoid = new Set(s.habits.filter(h => h.mode === 'avoid').map(h => h.id));
  const logs = s.logs.filter(l => !l.deleted && !avoid.has(l.habitId));
  const activeDays = new Set([...doneItems.map(i => ymd(new Date(i.doneAt!))), ...logs.map(l => l.date)]);
  const thisWeek = doneItems.filter(i => ymd(new Date(i.doneAt!)) >= start).length + logs.filter(l => l.date >= start).length;
  const shownUp = week.filter(d => d <= today && activeDays.has(d)).length;

  const idx = useMemo(() => indexLogs(s.logs), [s.logs]);
  const habits = s.habits.filter(h => !h.archived);
  const tip = useMemo(() => findPatterns(s, today)[0], [s, today]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: S.gutter, paddingBottom: 40, gap: 22 }}>
      <View style={{ gap: 6 }}>
        <Label>This week</Label>
        <Serif size={38}>
          {thisWeek ? <>You got <Text style={{ color: C.mint }}>{thisWeek} thing{thisWeek === 1 ? '' : 's'}</Text> done.</> : 'A fresh week.'}
        </Serif>
        <Mute style={{ fontSize: 15 }}>{thisWeek ? "That's more than it feels like." : 'One small thing is a great start.'}</Mute>
      </View>

      <View style={{ gap: 10 }}>
        <Label>Days you showed up · {shownUp} of 7</Label>
        <Row style={{ gap: 6 }}>
          {week.map((d, i) => {
            const on = activeDays.has(d);
            return (
              <View key={d} style={{ flex: 1, alignItems: 'center', gap: 5 }} accessible accessibilityLabel={`${d}: ${on ? 'showed up' : d > today ? 'not yet' : 'rest day'}`}>
                <View style={{ alignSelf: 'stretch', height: 36, backgroundColor: on ? C.mint : 'transparent', borderWidth: 1, borderColor: on ? C.mint : d === today ? C.mute : C.lineHi }} />
                <Mute style={{ fontSize: 11 }}>{LETTERS[i]}</Mute>
              </View>
            );
          })}
        </Row>
        <Mute style={{ fontSize: 12 }}>Missed a day? Just don't miss two. Nothing resets.</Mute>
      </View>

      <View style={{ gap: 10 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Label>Habits</Label>
          <Pressable onPress={() => router.push('/orbits')} accessibilityRole="button" hitSlop={10}>
            <Text style={{ fontFamily: F.bold, fontSize: 12, color: C.mint }}>{habits.length ? 'Edit habits' : 'Add a habit'}</Text>
          </Pressable>
        </Row>
        {habits.length === 0 && <Mute style={{ fontSize: 13 }}>No habits yet.</Mute>}
        {habits.map(h => {
          const p = progress(h, idx, today);
          const cells = Math.min(p.target, 10);
          return (
            <Row key={h.id} style={{ gap: 10 }}>
              <Body numberOfLines={1} style={{ width: 92, fontFamily: F.bold, fontSize: 14 }}>{h.title}</Body>
              <Row style={{ flex: 1, gap: 4 }}>
                {Array.from({ length: cells }, (_, i) => (
                  <View key={i} style={{ flex: 1, height: 10, backgroundColor: i < Math.round(p.ratio * cells) ? C.mint : C.line }} />
                ))}
              </Row>
              <Mute style={{ width: 48, textAlign: 'right', fontSize: 12 }}>{p.hits} / {p.target}</Mute>
            </Row>
          );
        })}
      </View>

      <View>
        <Label style={{ marginBottom: 4 }}>Recent wins</Label>
        {doneItems.length === 0 && <Mute style={{ fontSize: 13 }}>Finished things show up here.</Mute>}
        {doneItems.slice(0, 8).map(i => (
          <Row key={i.id} style={{ minHeight: 38, borderBottomWidth: 1, borderColor: C.line }}>
            <Text style={{ color: C.mint, fontFamily: F.heavy }}>✓</Text>
            <Body numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{i.title}</Body>
            <Mute style={{ fontSize: 11 }}>{ymd(new Date(i.doneAt!)) === today ? 'Today' : new Date(i.doneAt!).toLocaleDateString(undefined, { weekday: 'short' })}</Mute>
          </Row>
        ))}
      </View>

      {tip && (
        <View style={{ borderWidth: 1, borderColor: C.lineHi, backgroundColor: C.card, padding: 14, gap: 4 }}>
          <Label style={{ color: C.mint }}>Noticed</Label>
          <Body style={{ fontFamily: F.semi, fontSize: 14 }}>{tip.title}</Body>
          <Mute style={{ fontSize: 13 }}>{tip.body}</Mute>
        </View>
      )}
      <PopButton small variant="ghost" title="More patterns" onPress={() => router.push('/insights')} style={{ alignSelf: 'flex-start' }} />
    </ScrollView>
  );
}
