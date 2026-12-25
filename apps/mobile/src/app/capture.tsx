import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureLines, dayLabel, parseCapture, trainModel, type Guess } from '@orbit/core';
import { useOrbit, useToday } from '@/lib/store';
import { saveCapture } from '@/lib/actions';
import { Chip, Label, Mute, PopButton, Row, success } from '@/ui';
import { C, F, S } from '@/theme';

const KINDS: [Guess, string][] = [['task', 'Task'], ['routine', 'Habit'], ['note', 'Note'], ['idea', 'Idea']];

// opened straight from a link or the widget there is no screen to go back to, so go to Today
const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function Capture() {
  const s = useOrbit();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [picked, setPicked] = useState<Guess>();
  const [count, setCount] = useState(0);
  const model = useMemo(() => trainModel(s.items, s.habits), [s.items, s.habits]);
  const things = captureLines(text, picked, model);
  const kind = picked ?? (things.length === 1 ? things[0].kind : undefined);
  const p = things.length === 1 ? parseCapture(things[0].text) : null;

  const save = (again: boolean) => {
    if (!things.length) return;
    success();
    things.forEach(saveCapture);
    setText('');
    setPicked(undefined);
    setCount(c => c + things.length);
    if (!again) close();
  };

  const noticed = p && [
    kind === 'routine' && p.repeat ? `${p.repeat.target}× a ${p.repeat.period}` : null,
    kind === 'task' && p.due ? dayLabel(p.due, today) : null,
    kind === 'task' && p.minutes ? `${p.minutes} min` : null,
  ].filter(Boolean).join(' · ');
  const hint = things.length > 1 ? `${things.length} things, one per line.${picked ? '' : ' Each is filed by what it looks like.'}`
    : noticed || (count ? `${count} saved.` : 'Add a date or time if you like: "call mom tomorrow 10 min".');
  const label = KINDS.find(([k]) => k === kind)?.[1].toLowerCase();

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? 20 : insets.top + 12, paddingHorizontal: S.gutter, paddingBottom: insets.bottom + 12, gap: 14 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: F.bold, fontSize: 16, color: C.ink }}>Add something</Text>
          <Pressable onPress={close} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close" style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ color: C.mute, fontFamily: F.bold, fontSize: 15 }}>Close</Text>
          </Pressable>
        </Row>
        <TextInput
          autoFocus
          multiline
          value={text}
          onChangeText={setText}
          placeholder="What's on your mind?"
          placeholderTextColor={C.dim}
          selectionColor={C.mint}
          style={{ fontFamily: F.serif, fontSize: 30, lineHeight: 36, color: C.ink, flex: 1, textAlignVertical: 'top', outlineWidth: 0 }}
          accessibilityLabel="What's on your mind"
          // laptops: Cmd/Ctrl+Enter saves, Esc closes
          onKeyPress={e => {
            const k = e.nativeEvent as unknown as { key: string; metaKey?: boolean; ctrlKey?: boolean };
            if (k.key === 'Escape') close();
            else if (k.key === 'Enter' && (k.metaKey || k.ctrlKey)) save(false);
          }}
        />
        <Mute style={{ fontSize: 13 }}>{hint}</Mute>
        <View style={{ gap: 8 }}>
          <Label>Save as</Label>
          <Row style={{ gap: 8 }}>
            {KINDS.map(([k, l]) => <Chip key={k} label={l} on={kind === k} onPress={() => setPicked(k)} />)}
          </Row>
        </View>
        <Row>
          <PopButton title={things.length > 1 ? `Save ${things.length} things` : label ? `Save ${label}` : 'Save'} variant="mint" style={{ flex: 1.4 }} onPress={() => save(false)} disabled={!things.length} />
          <PopButton title="Add another" variant="ghost" style={{ flex: 1 }} onPress={() => save(true)} disabled={!things.length} />
        </Row>
      </View>
    </KeyboardAvoidingView>
  );
}
