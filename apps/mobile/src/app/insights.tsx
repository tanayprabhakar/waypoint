import { useMemo } from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { addDays, bounceBack, findPatterns, loadSample, scorer, weekStart, weeklyReport } from '@orbit/core';
import { store, useOrbit, useToday } from '@/lib/store';
import { Bar, Body, Card, Empty, Heading, Label, Mute, PopButton, Row, Serif, success } from '@/ui';
import { C, F, S } from '@/theme';

const shade = (t: number | null) =>
  t === null ? '#1a1a1a' : t < 40 ? '#ffb84d88' : t < 60 ? '#5ef2b533' : t < 80 ? '#5ef2b580' : C.mint;

export default function Insights() {
  const s = useOrbit();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const inbox = s.items.filter(i => i.kind === 'inbox').length;
  const empty = !s.habits.length && !s.missions.length && s.items.length < 3;

  const data = useMemo(() => {
    const sc = scorer(s);
    const now = sc.rolling(today, inbox);
    const prev = sc.rolling(addDays(today, -7));
    const start = weekStart(addDays(today, -12 * 7));
    const heat = Array.from({ length: 13 }, (_, w) => Array.from({ length: 7 }, (_, d) => {
      const date = addDays(start, w * 7 + d);
      return date > today ? null : { date, total: sc.day(date).total };
    }));
    const roll = Array.from({ length: 60 }, (_, i) => sc.rolling(addDays(today, i - 59)));
    return { now, prev, heat, bounce: bounceBack(roll), patterns: findPatterns(s, today), report: weeklyReport(s, today, inbox) };
  }, [s, today, inbox]);

  if (empty)
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: 16, paddingHorizontal: S.gutter }}>
        <Heading a="Insights." b="How on track were you?" />
        <Empty
          title="Nothing to measure yet"
          body="Your score builds from orbits, mission steps and daily wins. Try the app with eight weeks of sample history to see how it looks. Sample data stays on this phone and can be removed in one tap."
          action={<PopButton title="Load sample data" variant="mint" onPress={() => { success(); loadSample(store); }} style={{ marginTop: 8 }} />}
        />
      </View>
    );

  const { now, prev, heat, bounce, patterns, report } = data;
  const delta = now.total !== null && prev.total !== null ? now.total - prev.total : null;
  const parts: [string, number | null][] = [
    ['Habits hit vs target', now.parts.habits],
    ['Mission steps', now.parts.steps],
    ['Daily wins', now.parts.wins],
    ['Inbox kept clean', now.parts.inbox],
  ];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: 16, paddingHorizontal: S.gutter, paddingBottom: 40, gap: 20 }}>
      <Heading a="Insights." b="How on track were you?" />
      {store.hasSample() && <PopButton small variant="ghost" title="Remove sample data" onPress={() => store.removeSample()} style={{ alignSelf: 'flex-start' }} />}

      <Card raised style={{ gap: 14, padding: 22 }}>
        <Label>On-track score · last 7 days</Label>
        <Row style={{ alignItems: 'flex-end', gap: 16 }}>
          <Serif size={84} style={{ lineHeight: 84 }}>{now.total ?? '–'}</Serif>
          {delta !== null && (
            <Text style={{ fontFamily: F.heavy, fontSize: 18, color: delta >= 0 ? C.mint : C.amber, marginBottom: 14 }}>
              {delta >= 0 ? '+' : ''}{delta} vs last week
            </Text>
          )}
        </Row>
        {bounce !== null && <Mute>Last time you dipped, you bounced back in {bounce} day{bounce === 1 ? '' : 's'}.</Mute>}
        {parts.filter(([, v]) => v !== null).map(([l, v]) => (
          <View key={l} style={{ gap: 6 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Mute style={{ fontSize: 13 }}>{l}</Mute>
              <Body style={{ fontFamily: F.bold, fontSize: 14 }}>{Math.round(v! * 100)}%</Body>
            </Row>
            <Bar ratio={v!} color={v! < 0.5 ? C.amber : C.ink} />
          </View>
        ))}
      </Card>

      <View style={{ gap: 10 }}>
        <Label>Last 13 weeks</Label>
        <View style={{ flexDirection: 'row', gap: 4 }}>
          {heat.map((week, w) => (
            <View key={w} style={{ flex: 1, gap: 4 }}>
              {week.map((d, i) => (
                <View key={i} style={{ aspectRatio: 1, backgroundColor: d ? shade(d.total) : 'transparent' }} />
              ))}
            </View>
          ))}
        </View>
        <Row style={{ gap: 6 }}>
          <Mute style={{ fontSize: 12 }}>Less</Mute>
          {[null, 30, 50, 70, 90].map((t, i) => <View key={i} style={{ width: 12, height: 12, backgroundColor: shade(t) }} />)}
          <Mute style={{ fontSize: 12 }}>More · rough days are amber, never red</Mute>
        </Row>
      </View>

      <Card style={{ gap: 10 }}>
        <Label style={{ color: C.mint }}>Weekly report card</Label>
        {report.lines.map(l => <Body key={l}>{l}</Body>)}
        {report.habitRows.map(r => (
          <Row key={r.title} style={{ justifyContent: 'space-between', borderTopWidth: 1, borderColor: C.line, paddingTop: 8 }}>
            <Mute style={{ flex: 1 }}>{r.title}</Mute>
            <Body style={{ fontFamily: F.bold, color: r.hits >= r.target ? C.mint : C.ink }}>{r.hits}/{r.target}</Body>
          </Row>
        ))}
        <View style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 10 }}>
          <Label>Try next week</Label>
          <Body style={{ marginTop: 4 }}>{report.suggestion}</Body>
        </View>
      </Card>

      <View style={{ gap: 4 }}>
        <Label>Patterns</Label>
        {patterns.length === 0 ? (
          <Mute>Patterns appear after a couple of weeks of tracking. Nothing is guessed.</Mute>
        ) : (
          patterns.map(p => (
            <View key={p.title} style={{ borderTopWidth: 1, borderColor: C.line, paddingVertical: 14, gap: 4 }}>
              <Serif size={22}>{p.title}</Serif>
              <Mute style={{ fontSize: 15 }}>{p.body}</Mute>
            </View>
          ))
        )}
      </View>
    </ScrollView>
  );
}
