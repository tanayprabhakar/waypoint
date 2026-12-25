import { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Pressable, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { dayLabel, habitFrom, parseCapture, trainModel, type Guess, type Habit, type Item } from '@orbit/core';
import { store, useOrbit, useToday } from '@/lib/store';
import { removeWithUndo } from '@/lib/actions';
import { Label, Mute, PopButton, Row, Serif, success, tap } from '@/ui';
import { C, F, S } from '@/theme';

type Dest = Guess | 'delete';
const DIRS: Record<'left' | 'right' | 'up' | 'down', Dest> = { left: 'idea', right: 'task', up: 'routine', down: 'delete' };

/** File an unsorted item where it belongs. */
function file(item: Item, dest: Dest) {
  if (dest === 'delete') return removeWithUndo(item);
  if (dest === 'routine') {
    store.add<Habit>({ type: 'habit', ...habitFrom(item.title) });
    return store.remove(item.id);
  }
  store.update<Item>(item.id, {
    kind: dest,
    title: dest === 'task' ? parseCapture(item.title).title : item.title,
    touchedAt: dest === 'idea' ? Date.now() : undefined,
  });
}

export default function Sweep() {
  const s = useOrbit();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const inbox = useMemo(() => s.items.filter(i => i.kind === 'inbox').sort((a, b) => a.createdAt - b.createdAt), [s.items]);
  const model = useMemo(() => trainModel(s.items, s.habits), [s.items, s.habits]);
  const [sorted, setSorted] = useState(0);
  const item = inbox[0];
  const guess = item ? item.guess ?? parseCapture(item.title, model).guess : null;

  const pos = useRef(new Animated.ValueXY()).current;
  const current = useRef<Item | undefined>(undefined);
  current.current = item;

  const fly = (dest: Dest, dx: number, dy: number) => {
    const it = current.current;
    if (!it) return;
    dest === 'delete' ? tap() : success();
    Animated.timing(pos, { toValue: { x: dx, y: dy }, duration: 160, useNativeDriver: true }).start(() => {
      file(it, dest);
      setSorted(n => n + 1);
      pos.setValue({ x: 0, y: 0 });
    });
  };
  const send = (dest: Dest) =>
    dest === 'idea' ? fly(dest, -width, 0) : dest === 'task' ? fly(dest, width, 0) : dest === 'routine' ? fly(dest, 0, -height) : dest === 'delete' ? fly(dest, 0, height) : fly(dest, 0, -height);

  const pan = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) + Math.abs(g.dy) > 8,
      onPanResponderMove: Animated.event([null, { dx: pos.x, dy: pos.y }], { useNativeDriver: false }),
      onPanResponderRelease: (_, g) => {
        const far = 110;
        let dir: keyof typeof DIRS | null = null;
        if (Math.abs(g.dx) > Math.abs(g.dy)) { if (g.dx > far) dir = 'right'; else if (g.dx < -far) dir = 'left'; }
        else if (g.dy < -far) dir = 'up';
        else if (g.dy > far) dir = 'down';
        if (dir) send(DIRS[dir]);
        else Animated.spring(pos, { toValue: { x: 0, y: 0 }, useNativeDriver: false }).start();
      },
    }),
  ).current;

  const rotate = pos.x.interpolate({ inputRange: [-300, 0, 300], outputRange: ['-8deg', '0deg', '8deg'] });
  const hint = (d: Dest, txt: string, style: object, opacity: Animated.AnimatedInterpolation<number>) => (
    <Animated.Text style={[{ position: 'absolute', fontFamily: F.heavy, fontSize: 14, color: d === 'delete' ? C.amber : C.mint, opacity }, style]}>{txt}</Animated.Text>
  );
  const op = (v: Animated.Value, dir: 1 | -1) => v.interpolate({ inputRange: dir > 0 ? [0, 110] : [-110, 0], outputRange: dir > 0 ? [0, 1] : [1, 0], extrapolate: 'clamp' });

  return (
    <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top + 12, paddingBottom: insets.bottom + 16, paddingHorizontal: S.gutter, gap: 16 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Label>{inbox.length} to sort</Label>
        <Pressable onPress={() => router.back()} hitSlop={12} accessibilityRole="button">
          <Text style={{ color: C.mute, fontFamily: F.bold, fontSize: 15 }}>Close</Text>
        </Pressable>
      </Row>

      {item ? (
        <>
          <Serif size={28}>What is this?</Serif>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <Animated.View
              {...pan.panHandlers}
              style={{ transform: [{ translateX: pos.x }, { translateY: pos.y }, { rotate }], backgroundColor: C.raised, borderWidth: 1, borderColor: C.line, borderTopColor: C.lineHi, padding: 24, minHeight: 280, justifyContent: 'center', gap: 14 }}
            >
              {hint('task', 'TASK →', { top: 14, right: 16 }, op(pos.x, 1))}
              {hint('idea', '← IDEA', { top: 14, left: 16 }, op(pos.x, -1))}
              {hint('routine', '↑ HABIT', { top: 14, alignSelf: 'center' }, op(pos.y, -1))}
              {hint('delete', '↓ DELETE', { bottom: 14, alignSelf: 'center' }, op(pos.y, 1))}
              <Serif size={32} style={{ userSelect: 'none' }}>{item.title}</Serif>
              {guess && <Mute>Looks like a <Text style={{ color: C.mint, fontFamily: F.bold }}>{guess === 'routine' ? 'habit' : guess}</Text>{item.due ? ` · ${dayLabel(item.due, today)}` : ''}</Mute>}
            </Animated.View>
          </View>
          <View style={{ gap: 10 }}>
            <Row>
              {(['idea', 'task', 'routine'] as const).map(d => (
                <PopButton key={d} title={d === 'routine' ? 'Habit' : d[0].toUpperCase() + d.slice(1)} variant={guess === d ? 'mint' : 'ghost'} style={{ flex: 1 }} onPress={() => send(d)} />
              ))}
            </Row>
            <Row>
              <PopButton title="Note" variant={guess === 'note' ? 'mint' : 'ghost'} style={{ flex: 1 }} onPress={() => send('note')} />
              <PopButton title="Delete" variant="ghost" style={{ flex: 1 }} onPress={() => send('delete')} />
            </Row>
          </View>
        </>
      ) : (
        <View style={{ flex: 1, justifyContent: 'center', gap: 12 }}>
          <Serif size={40}>All sorted.</Serif>
          <Mute style={{ fontSize: 15 }}>{sorted ? `${sorted} put away.` : 'Nothing waiting.'}</Mute>
          <PopButton title="Done" variant="mint" onPress={() => router.back()} />
        </View>
      )}
    </View>
  );
}
