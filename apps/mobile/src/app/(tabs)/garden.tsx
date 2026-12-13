import { useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { weekStart, ymd, type Item } from '@orbit/core';
import { store, useOrbit } from '@/lib/store';
import { promoteIdea } from '@/lib/actions';
import { Body, Card, Empty, Heading, Input, Label, Mute, PopButton, Row, Serif, success } from '@/ui';
import { Sheet } from '@/ui/Sheet';
import { Links, Tags } from '@/ui/LinkCard';
import { C, F, S } from '@/theme';

const DAY = 86400_000;
const ageDays = (i: Item) => Math.floor((Date.now() - (i.touchedAt ?? i.createdAt)) / DAY);

export default function Garden() {
  const s = useOrbit();
  const insets = useSafeAreaInsets();
  const [open, setOpen] = useState<Item | null>(null);
  const ideas = s.items.filter(i => i.kind === 'idea' && !i.composted).sort((a, b) => (b.touchedAt ?? b.createdAt) - (a.touchedAt ?? a.createdAt));

  // one seed to revisit per week, stable for the whole week
  const revisit = useMemo(() => {
    const old = ideas.filter(i => ageDays(i) >= 14);
    if (!old.length) return null;
    const seed = [...weekStart(ymd())].reduce((a, c) => a + c.charCodeAt(0), 0);
    return old[seed % old.length];
  }, [ideas]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: S.gutter, paddingBottom: 40, gap: 16 }}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}><Heading a="Library." b="Ideas and notes, parked safely." /></View>
        <PopButton small variant="ghost" title="Search notes" onPress={() => router.push('/brain')} style={{ marginTop: 6 }} />
      </Row>
      <Mute style={{ fontSize: 15 }}>Water the ones you care about. Untouched seeds fade, and after 60 days they can go to compost guilt-free.</Mute>

      {revisit && (
        <Pressable onPress={() => setOpen(revisit)} accessibilityRole="button">
          <Card raised style={{ gap: 6, borderColor: C.mintShadow }}>
            <Label style={{ color: C.mint }}>Revisit a seed this week</Label>
            <Serif size={24}>{revisit.title}</Serif>
            <Mute style={{ fontSize: 13 }}>Untouched for {ageDays(revisit)} days</Mute>
          </Card>
        </Pressable>
      )}

      {ideas.length === 0 ? (
        <Empty title="No seeds yet" body="Capture anything that starts with 'what if' or 'maybe' and it lands here after the sweep." action={<PopButton title="Capture an idea" onPress={() => router.push('/capture')} />} />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -5 }}>
          {ideas.map(i => {
            const age = ageDays(i);
            const fade = Math.max(0.35, 1 - age / 90);
            return (
              <View key={i.id} style={{ width: '50%', padding: 5 }}>
                <Pressable onPress={() => setOpen(i)} accessibilityRole="button" style={{ opacity: fade, backgroundColor: C.card, borderWidth: 1, borderColor: age >= 60 ? '#4a3a1f' : C.line, padding: 14, gap: 8, minHeight: 120 }}>
                  <Body style={{ fontFamily: F.bold }} numberOfLines={4}>{i.title}</Body>
                  {i.notes ? <Mute style={{ fontSize: 13 }} numberOfLines={2}>{i.notes}</Mute> : null}
                  <Links links={i.links} compact max={1} />
                  <Tags tags={i.tags?.slice(0, 3)} />
                  <View style={{ flex: 1 }} />
                  <Mute style={{ fontSize: 12, color: age >= 60 ? C.amber : C.mute }}>
                    {'●'.repeat(Math.min(5, i.water ?? 0)) || '○'} {age >= 60 ? '· ready to compost' : age === 0 ? '· today' : `· ${age}d`}
                  </Mute>
                </Pressable>
              </View>
            );
          })}
        </View>
      )}
      {open && <SeedSheet key={open.id} idea={open} onClose={() => setOpen(null)} />}
    </ScrollView>
  );
}

function SeedSheet({ idea, onClose }: { idea: Item; onClose: () => void }) {
  const [notes, setNotes] = useState(idea.notes ?? '');
  const water = () => {
    success();
    store.update<Item>(idea.id, { notes: notes.trim() || undefined, water: (idea.water ?? 0) + 1, touchedAt: Date.now() });
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={idea.title}>
      <Mute>Watered {idea.water ?? 0} times · planted {new Date(idea.createdAt).toLocaleDateString()}</Mute>
      <Tags tags={idea.tags} />
      <Links links={idea.links} />
      <Input label="Notes" value={notes} onChangeText={setNotes} multiline placeholder="Links, thoughts, why it matters" style={{ minHeight: 100, textAlignVertical: 'top' }} />
      <PopButton title="Water it" variant="mint" onPress={water} />
      <Row>
        <PopButton title="Make it a mission" style={{ flex: 1.3 }} onPress={() => { success(); const m = promoteIdea({ ...idea, notes: notes.trim() || idea.notes }); onClose(); router.push({ pathname: '/mission/[id]', params: { id: m.id } }); }} />
        <PopButton title="Compost" variant="ghost" style={{ flex: 1 }} onPress={() => { store.update<Item>(idea.id, { composted: true, deleted: true }); onClose(); }} />
      </Row>
      <PopButton title="Open full page" variant="ghost" onPress={() => { onClose(); router.push({ pathname: '/item/[id]', params: { id: idea.id } }); }} />
    </Sheet>
  );
}
