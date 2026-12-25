import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { breakDown, indexLogs, progress, rankNow, type Card as NowCard, type Energy, type Habit } from '@orbit/core';
import { prefs, store, useOrbit, useToday } from '@/lib/store';
import { finishItem, logHabit, moveToTomorrow, snooze, splitItem } from '@/lib/actions';
import { Bar, Body, Card, Input, Label, Mute, PopButton, Row, Seg, Serif, TextLink, success, tap } from '@/ui';
import { Sheet } from '@/ui/Sheet';
import { ItemMenu } from '@/ui/ItemMenu';
import { AmountSheet } from '@/ui/AmountSheet';
import { C, F, S } from '@/theme';

const TIMER = 5 * 60_000;
// shortcut: fixed 7am–11pm day, make it a setting if people ask
const DAY_START = 7;
const BED = 23;

export default function Today() {
  const s = useOrbit();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const day = store.today(today);
  const energy: Energy = day.energy ?? 'med';
  const [skipped, setSkipped] = useState<string[]>([]);
  const [timer, setTimer] = useState<{ id: string; at: number } | null>(null);
  const [tick, setTick] = useState(Date.now());
  const [calm, setCalm] = useState(prefs.get('calm') === '1');
  const [menu, setMenu] = useState<string | null>(null);
  const [land, setLand] = useState(false);
  const [amountFor, setAmountFor] = useState<string | null>(null);

  useEffect(() => {
    const t = setInterval(() => setTick(Date.now()), timer ? 1000 : 60_000);
    return () => clearInterval(t);
  }, [timer]);

  const cards = useMemo(() => rankNow(s, today, energy, day.wins), [s, today, energy, day.wins]);
  const visible = cards.filter(c => !skipped.includes(c.id));
  const card: NowCard | undefined = visible[0] ?? cards[0];
  const then = visible.slice(1, 3);
  const fresh = !s.items.length && !s.habits.length && !s.missions.length;
  const inbox = s.items.filter(i => i.kind === 'inbox').length;
  const idx = useMemo(() => indexLogs(s.logs), [s.logs]);
  const habits = s.habits.filter(h => !h.archived && h.mode !== 'avoid').slice(0, 4);
  const doneItems = s.items.filter(i => i.doneAt && new Date(i.doneAt).toDateString() === new Date().toDateString()).sort((a, b) => b.doneAt! - a.doneAt!);
  const doneToday = doneItems.length + s.logs.filter(l => l.date === today && s.habits.find(h => h.id === l.habitId)?.mode !== 'avoid').length;

  const now = new Date(tick);
  const hour = now.getHours() + now.getMinutes() / 60;
  const dayRatio = Math.min(1, Math.max(0, (hour - DAY_START) / (BED - DAY_START)));
  const left = Math.max(0, BED - hour);
  const leftText = left <= 0 ? 'Past bedtime. Tomorrow is fine.' : `${Math.floor(left)}h ${Math.round((left % 1) * 60)}m left before bed`;

  const skip = (c: NowCard) => {
    tap();
    if (c.kind === 'item') snooze(c.id);
    else setSkipped(x => [...x, c.id]);
    if (timer?.id === c.id) setTimer(null);
  };
  const done = (c: NowCard) => {
    success();
    if (c.kind === 'item') finishItem(c.item);
    else if (c.habit.mode === 'amount') return setAmountFor(c.habit.id);
    else logHabit(c.habit);
    setTimer(null);
  };
  const tapHabit = (h: Habit) => {
    tap();
    if (h.mode === 'amount') setAmountFor(h.id);
    else logHabit(h);
  };
  const toggleCalm = () => { tap(); prefs.set('calm', calm ? '0' : '1'); setCalm(!calm); };

  const elapsed = timer && card && timer.id === card.id ? tick - timer.at : null;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: insets.top + 12, paddingHorizontal: S.gutter, paddingBottom: 40, gap: 18 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Serif size={38}>Today</Serif>
        <Row style={{ gap: 14 }}>
          <SyncDot state={s.sync} />
          <TextLink title="Progress" onPress={() => router.push('/progress')} />
          <TextLink title="Settings" onPress={() => router.push('/devices')} />
        </Row>
      </Row>

      <View style={{ gap: 8 }} accessible accessibilityLabel={leftText}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Label>{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' })}</Label>
          <Label style={{ color: C.ink }}>{leftText}</Label>
        </Row>
        <Bar ratio={dayRatio} color={C.mint} />
      </View>

      {!fresh && (
        <View style={{ gap: 8 }}>
          <Label>How's your energy?</Label>
          <Seg<Energy> value={energy} options={[['low', 'Low'], ['med', 'Okay'], ['high', 'High']]} onChange={e => store.setDay(today, { energy: e })} />
        </View>
      )}

      {card ? (
        <Card raised style={{ padding: 20, gap: 12, backgroundColor: C.mint, borderColor: C.mint }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Label style={{ color: C.mintInk }}>{card.kind === 'item' ? 'Just this' : 'Just this · habit'}</Label>
            {card.kind === 'item' && card.item.minutes ? <Label style={{ color: C.mintInk }}>~{card.item.minutes} min</Label> : null}
          </Row>
          {card.kind === 'item' && card.mission && <Text style={{ fontFamily: F.semi, fontSize: 13, color: C.mintInk }}>{card.mission.title}</Text>}
          <Serif size={30} style={{ color: C.mintInk }}>{card.kind === 'item' ? card.item.title : card.habit.title}</Serif>
          {card.kind === 'item' ? (
            <View style={{ backgroundColor: '#04140d1a', paddingVertical: 8, paddingHorizontal: 10 }}>
              <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.mintInk }}>Tiny start: {breakDown(card.item.title)[0]}</Text>
            </View>
          ) : (
            <Text style={{ fontFamily: F.semi, fontSize: 13, color: C.mintInk }}>{card.reason}</Text>
          )}

          {elapsed !== null ? (
            <View style={{ gap: 8 }}>
              <Bar ratio={elapsed / TIMER} color={C.mintInk} height={6} />
              <Text style={{ fontFamily: F.semi, color: C.mintInk }}>{elapsed < TIMER ? `Just start · ${fmt(TIMER - elapsed)} left` : 'Five minutes done. Keep going or call it?'}</Text>
              <Row>
                <InkButton title="Done" solid onPress={() => done(card)} />
                <InkButton title={elapsed < TIMER ? 'Stop' : 'Keep going'} onPress={() => setTimer(elapsed < TIMER ? null : { id: card.id, at: Date.now() - TIMER - 1 })} />
              </Row>
            </View>
          ) : (
            <>
              <Row>
                <InkButton title={card.kind === 'habit' && card.habit.mode === 'amount' ? 'Log' : 'Done'} solid onPress={() => done(card)} />
                <InkButton title="Not now" onPress={() => skip(card)} />
              </Row>
              {card.kind === 'item' && (
                <Row>
                  <InkButton title="Start 5 min" onPress={() => { tap(); setTimer({ id: card.id, at: Date.now() }); }} />
                  <InkButton title="Tomorrow" onPress={() => { tap(); moveToTomorrow([card.item]); }} />
                </Row>
              )}
            </>
          )}
          {card.kind === 'item' && elapsed === null && (
            <Pressable accessibilityRole="button" onPress={() => { tap(); setMenu(card.id); }} style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.mintInk, textDecorationLine: 'underline' }}>Change or delete</Text>
            </Pressable>
          )}
          {card.kind === 'item' && !card.item.parentId && elapsed === null && (
            <Pressable accessibilityRole="button" onPress={() => { tap(); splitItem(card.item); }} style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.mintInk, textDecorationLine: 'underline' }}>Too big? Break it into tiny steps</Text>
            </Pressable>
          )}
        </Card>
      ) : fresh ? (
        <Card raised style={{ padding: 22, gap: 14 }}>
          <Serif size={28}>What's on your mind?</Serif>
          <Mute style={{ fontSize: 15 }}>Write it all down, one thing per line. Waypoint then shows you one thing to do at a time.</Mute>
          <PopButton title="Add your first thing" variant="mint" onPress={() => router.push('/capture')} />
        </Card>
      ) : (
        <Card raised style={{ padding: 22, gap: 8, borderColor: C.mint }}>
          <Serif size={28} style={{ color: C.mint }}>That's everything.</Serif>
          <Mute>Rest counts too.</Mute>
        </Card>
      )}

      {then.length > 0 && (
        <View>
          <Row style={{ justifyContent: 'space-between' }}>
            <Label>Up next</Label>
            <TextLink title={calm ? 'Show' : 'Hide'} onPress={toggleCalm} />
          </Row>
          {!calm && then.map(c => (
            <Pressable key={c.id} accessibilityRole="button" onPress={() => (c.kind === 'item' ? router.push({ pathname: '/item/[id]', params: { id: c.id } }) : router.navigate('/habits'))}>
              <Row style={{ minHeight: 48, borderTopWidth: 1, borderColor: C.line }}>
                <Body style={{ flex: 1 }} numberOfLines={1}>{c.kind === 'item' ? c.item.title : c.habit.title}</Body>
                <Mute style={{ fontSize: 13 }}>{c.kind === 'habit' ? 'Habit' : c.item.minutes ? `${c.item.minutes} min` : ''}</Mute>
              </Row>
            </Pressable>
          ))}
        </View>
      )}

      {habits.length > 0 && (
        <View>
          <Row style={{ justifyContent: 'space-between' }}>
            <Label>Habits · tap when done</Label>
            <TextLink title="See all" onPress={() => router.navigate('/habits')} />
          </Row>
          <Row style={{ gap: 8 }}>
            {habits.map(h => {
              const p = progress(h, idx, today);
              const on = p.doneToday;
              return (
                <Pressable key={h.id} onPress={() => tapHabit(h)} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`${h.title}, ${p.hits} of ${p.target}`}
                  style={{ flex: 1, minHeight: 54, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? C.mint : C.card, borderWidth: 1, borderColor: on ? C.mint : C.lineHi, paddingHorizontal: 4 }}>
                  <Text numberOfLines={1} style={{ fontFamily: F.heavy, fontSize: 13, color: on ? C.mintInk : C.ink }}>{h.title}</Text>
                  <Text style={{ fontFamily: F.semi, fontSize: 12, color: on ? C.mintInk : C.mute }}>{p.hits}/{p.target}</Text>
                </Pressable>
              );
            })}
          </Row>
        </View>
      )}

      {inbox > 0 && (
        <Pressable onPress={() => router.push('/sweep')} accessibilityRole="button">
          <Row style={{ borderWidth: 1, borderColor: C.line, padding: 12 }}>
            <Body style={{ flex: 1, fontFamily: F.bold }}>{inbox} thing{inbox === 1 ? '' : 's'} to sort</Body>
            <Mute>Sort →</Mute>
          </Row>
        </Pressable>
      )}

      {doneToday > 0 && (
        <Pressable onPress={() => router.push('/progress')} accessibilityRole="button">
          <Row style={{ borderTopWidth: 1, borderColor: C.line, minHeight: 48 }}>
            <Text style={{ color: C.mint, fontFamily: F.heavy, fontSize: 16 }}>✓</Text>
            <Body style={{ flex: 1, fontFamily: F.bold }}>{doneToday} done today</Body>
            <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.mint }}>See progress</Text>
          </Row>
        </Pressable>
      )}

      {now.getHours() >= 18 && !day.landedAt && (
        <PopButton variant="ghost" title="Wrap up the day" onPress={() => setLand(true)} />
      )}

      <LandSheet open={land} onClose={() => setLand(false)} today={today} doneToday={doneToday} />
      <ItemMenu item={s.items.find(i => i.id === menu)} onClose={() => setMenu(null)} />
      <AmountSheet habitId={amountFor} onClose={() => setAmountFor(null)} />
    </ScrollView>
  );
}

function InkButton({ title, onPress, solid }: { title: string; onPress: () => void; solid?: boolean }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button"
      style={({ pressed }) => ({ flex: solid ? 1.3 : 1, height: 48, alignItems: 'center', justifyContent: 'center', backgroundColor: solid ? C.mintInk : 'transparent', borderWidth: 1.5, borderColor: C.mintInk, opacity: pressed ? 0.7 : 1 })}>
      <Text style={{ fontFamily: F.heavy, fontSize: 14, color: solid ? C.mint : C.mintInk }}>{title}</Text>
    </Pressable>
  );
}

const fmt = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function SyncDot({ state }: { state: string }) {
  if (state === 'off') return null;
  const color = state === 'idle' ? C.mint : state === 'syncing' ? C.ink : C.amber;
  return <View accessibilityLabel={`Sync ${state}`} style={{ width: 8, height: 8, backgroundColor: color }} />;
}

function LandSheet({ open, onClose, today, doneToday }: { open: boolean; onClose: () => void; today: string; doneToday: number }) {
  const [note, setNote] = useState('');
  return (
    <Sheet open={open} onClose={onClose} title="Wrap up the day">
      <Mute style={{ fontSize: 15 }}>{doneToday ? `${doneToday} things done today.` : 'Even one small thing counts.'} What else did you do?</Mute>
      <Input value={note} onChangeText={setNote} placeholder="Called the bank, went for a walk…" multiline style={{ minHeight: 90, textAlignVertical: 'top' }} />
      <PopButton title="Save" variant="mint" onPress={() => { success(); store.setDay(today, { landed: note.trim(), landedAt: Date.now() }); onClose(); }} />
    </Sheet>
  );
}
