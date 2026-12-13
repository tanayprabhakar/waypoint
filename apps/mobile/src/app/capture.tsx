import { useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { parseCapture, trainModel, type Item } from '@orbit/core';
import { store, useOrbit } from '@/lib/store';
import { Label, Mute, PopButton, Row, success } from '@/ui';
import { C, F, S } from '@/theme';

const KIND_LABEL = { task: 'Task', idea: 'Idea', note: 'Note', routine: 'Routine' } as const;

// opened straight from a link or the widget there is no screen to go back to, so go to Today
const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function Capture() {
  const s = useOrbit();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [count, setCount] = useState(0);
  const model = useMemo(() => trainModel(s.items, s.habits), [s.items, s.habits]);
  const p = text.trim().length > 1 ? parseCapture(text, model) : null;

  const save = (again: boolean) => {
    if (!text.trim()) return;
    const parsed = parseCapture(text, model);
    success();
    store.add<Item>({
      type: 'item',
      kind: 'inbox',
      title: text.trim(),
      guess: parsed.guess,
      due: parsed.due,
      minutes: parsed.minutes,
      energy: parsed.energy,
    });
    setText('');
    setCount(c => c + 1);
    if (!again) close();
  };

  const chips = p ? [
    `${KIND_LABEL[p.guess]}${p.confidence < 0.55 ? '?' : ''}`,
    p.repeat ? `${p.repeat.target}× per ${p.repeat.period}` : null,
    p.due ? `due ${p.due}` : null,
    p.minutes ? `${p.minutes} min` : null,
    p.energy ? `${p.energy === 'med' ? 'medium' : p.energy} energy` : null,
  ].filter(Boolean) as string[] : [];

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: C.bg }}>
      <View style={{ flex: 1, paddingTop: Platform.OS === 'ios' ? 20 : insets.top + 12, paddingHorizontal: S.gutter, paddingBottom: insets.bottom + 12, gap: 16 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Label>Capture · sort it later</Label>
          <Pressable onPress={() => close()} hitSlop={12} accessibilityRole="button" accessibilityLabel="Close">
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
          style={{ fontFamily: 'DMSerifDisplay_400Regular', fontSize: 34, lineHeight: 40, color: C.ink, flex: 1, textAlignVertical: 'top', outlineWidth: 0 }}
          accessibilityLabel="Capture text"
          // laptops: Cmd/Ctrl+Enter saves, Esc closes
          onKeyPress={e => {
            const k = e.nativeEvent as unknown as { key: string; metaKey?: boolean; ctrlKey?: boolean };
            if (k.key === 'Escape') close();
            else if (k.key === 'Enter' && (k.metaKey || k.ctrlKey)) save(false);
          }}
        />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, minHeight: 30 }}>
          {chips.map((c, i) => (
            <View key={c} style={{ borderWidth: 1, borderColor: i === 0 ? C.mint : C.line, paddingHorizontal: 10, paddingVertical: 5 }}>
              <Text style={{ fontFamily: F.bold, fontSize: 12, color: i === 0 ? C.mint : C.mute }}>{c}</Text>
            </View>
          ))}
        </View>
        {count > 0 && <Mute style={{ fontSize: 13 }}>{count} saved to the inbox.</Mute>}
        <Row>
          <PopButton title="Save" variant="mint" style={{ flex: 1.4 }} onPress={() => save(false)} disabled={!text.trim()} />
          <PopButton title="Save + next" variant="ghost" style={{ flex: 1 }} onPress={() => save(true)} disabled={!text.trim()} />
        </Row>
      </View>
    </KeyboardAvoidingView>
  );
}
