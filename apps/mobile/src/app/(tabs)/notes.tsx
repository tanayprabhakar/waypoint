import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { allTags, resurface, search, type Item, type Mission, type Node } from '@orbit/core';
import { useOrbit, useToday } from '@/lib/store';
import { Body, Card, Empty, Input, Label, Mute, PopButton, Seg, Serif } from '@/ui';
import { Links, Tags } from '@/ui/LinkCard';
import { ItemMenu, MoreButton } from '@/ui/ItemMenu';
import { C, F, S } from '@/theme';

type Show = 'all' | 'note' | 'idea';

const open = (n: Pick<Node, 'id' | 'kind'>) =>
  router.push({ pathname: n.kind === 'mission' ? '/mission/[id]' : '/item/[id]', params: { id: n.id } });

export default function Notes() {
  const s = useOrbit();
  const today = useToday();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [show, setShow] = useState<Show>('all');
  const [tag, setTag] = useState<string | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const tags = useMemo(() => allTags(s.items).slice(0, 20), [s.items]);
  const resurfaced = useMemo(() => resurface(s.items, today), [s.items, today]);
  const searching = !!q.trim();

  const results: Node[] = useMemo(() => {
    // search looks through everything; the list below it is only notes, ideas and saved links
    if (searching) return search(s.items, s.missions, q).filter(n => !tag || ((n.ref as Item).tags ?? []).includes(tag));
    return s.items
      .filter(i => (i.kind === 'note' || i.kind === 'idea' || i.links?.length) && !i.composted && !i.parentId && (show === 'all' || i.kind === show) && (!tag || (i.tags ?? []).includes(tag)))
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (b.touchedAt ?? b.updatedAt) - (a.touchedAt ?? a.updatedAt))
      .map(i => ({ id: i.id, title: i.title, kind: i.kind, ref: i }));
  }, [s.items, s.missions, q, searching, show, tag]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: S.gutter, gap: 16, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
      <Serif size={38}>Notes</Serif>
      <Input value={q} onChangeText={setQ} placeholder="Search everything" accessibilityLabel="Search everything" autoCorrect={false} returnKeyType="search" />
      {!searching && <Seg<Show> value={show} options={[['all', 'All'], ['note', 'Notes'], ['idea', 'Ideas']]} onChange={setShow} />}
      {tags.length > 0 && <Tags tags={tags.map(([t]) => t)} active={tag} onPress={t => setTag(x => (x === t ? null : t))} />}

      {resurfaced && !searching && !tag && show === 'all' && (
        <Pressable onPress={() => open(resurfaced)} accessibilityRole="button">
          <Card raised style={{ gap: 8, borderColor: C.mintShadow }}>
            <Label style={{ color: C.mint }}>From a while ago</Label>
            <Serif size={24}>{resurfaced.title}</Serif>
            {resurfaced.summary ? <Mute>{resurfaced.summary}</Mute> : null}
          </Card>
        </Pressable>
      )}

      {searching && <Label>{results.length} found</Label>}
      {results.length === 0 && (searching || tag ? <Mute>Nothing matches.</Mute> : (
        <Empty title={show === 'idea' ? 'No ideas yet' : 'No notes yet'} body="Keep anything worth remembering here: ideas, links, the wifi password." action={<PopButton title="Add a note" variant="mint" onPress={() => router.push('/capture')} />} />
      ))}
      {results.map(n => {
        const it = n.ref as Item;
        const preview = n.kind === 'mission' ? (n.ref as Mission).why : it.summary ?? it.notes;
        return (
          <View key={n.id} style={{ flexDirection: 'row', borderTopWidth: 1, borderColor: C.line }}>
          <Pressable onPress={() => open(n)} accessibilityRole="button" style={{ flex: 1, paddingTop: 14, gap: 6 }}>
            <Body style={{ fontFamily: F.semi }} numberOfLines={2}>{n.title}</Body>
            {preview ? <Mute numberOfLines={2}>{preview}</Mute> : null}
            {n.kind !== 'mission' && <Links links={it.links} compact max={1} />}
            <Text style={{ fontFamily: F.bold, fontSize: 12, color: C.mute }}>
              {[n.kind === 'mission' ? 'Goal' : n.kind[0].toUpperCase() + n.kind.slice(1), it.pinned && 'Pinned', ...(it.tags ?? []).map(t => '#' + t)].filter(Boolean).join(' · ')}
            </Text>
          </Pressable>
          {n.kind !== 'mission' && <MoreButton title={n.title} onPress={() => setMenu(n.id)} />}
          </View>
        );
      })}
      <ItemMenu item={s.items.find(i => i.id === menu)} onClose={() => setMenu(null)} />
    </ScrollView>
  );
}
