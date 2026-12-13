import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { allTags, resurface, search, type Item, type Mission, type Node } from '@orbit/core';
import { useOrbit, useToday } from '@/lib/store';
import { Body, Card, Input, Label, Mute, Serif } from '@/ui';
import { Links, Tags } from '@/ui/LinkCard';
import { C, F, S } from '@/theme';

const open = (n: Node) =>
  n.kind === 'mission'
    ? router.push({ pathname: '/mission/[id]', params: { id: n.id } })
    : router.push({ pathname: '/item/[id]', params: { id: n.id } });

export default function Brain() {
  const s = useOrbit();
  const today = useToday();
  const [q, setQ] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const tags = useMemo(() => allTags(s.items).slice(0, 20), [s.items]);
  const resurfaced = useMemo(() => resurface(s.items, today), [s.items, today]);

  const results: Node[] = useMemo(() => {
    if (q.trim()) return search(s.items, s.missions, q).filter(n => !tag || ((n.ref as Item).tags ?? []).includes(tag));
    const pool = s.items.filter(i => (i.kind === 'note' || i.kind === 'idea' || i.links?.length) && !i.composted && !i.parentId && (!tag || (i.tags ?? []).includes(tag)));
    return pool
      .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || (b.touchedAt ?? b.updatedAt) - (a.touchedAt ?? a.updatedAt))
      .slice(0, 60)
      .map(i => ({ id: i.id, title: i.title, kind: i.kind, ref: i }));
  }, [s.items, s.missions, q, tag]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ padding: S.gutter, gap: 16, paddingBottom: 60 }} keyboardShouldPersistTaps="handled">
      <Serif size={34}>Brain.<Text style={{ color: C.mute }}> Everything you saved.</Text></Serif>
      <Input value={q} onChangeText={setQ} placeholder="Search notes, ideas, links, missions" autoCorrect={false} returnKeyType="search" />
      {tags.length > 0 && <Tags tags={tags.map(([t]) => t)} active={tag} onPress={t => setTag(x => (x === t ? null : t))} />}

      {resurfaced && !q && !tag && (
        <Pressable onPress={() => router.push({ pathname: '/item/[id]', params: { id: resurfaced.id } })} accessibilityRole="button">
          <Card raised style={{ gap: 8, borderColor: C.mintShadow }}>
            <Label style={{ color: C.mint }}>Resurfaced today</Label>
            <Serif size={24}>{resurfaced.title}</Serif>
            {resurfaced.summary ? <Mute>{resurfaced.summary}</Mute> : null}
            <Links links={resurfaced.links} compact max={1} />
          </Card>
        </Pressable>
      )}

      <Label>{q.trim() ? `${results.length} found` : tag ? `#${tag}` : 'Recent'}</Label>
      {results.length === 0 && <Mute>{q.trim() ? 'Nothing matches. Try fewer words.' : 'Notes, ideas and saved links show up here. Paste a link into a capture to save it.'}</Mute>}
      {results.map(n => {
        const it = n.ref as Item;
        return (
          <Pressable key={n.id} onPress={() => open(n)} accessibilityRole="button" style={{ borderTopWidth: 1, borderColor: C.line, paddingTop: 12, gap: 6 }}>
            <View style={{ flexDirection: 'row', gap: 8, alignItems: 'baseline' }}>
              <Text style={{ fontFamily: F.bold, fontSize: 11, color: n.kind === 'mission' ? C.mint : C.mute }}>{n.kind}{it.pinned ? ' · pinned' : ''}</Text>
            </View>
            <Body style={{ fontFamily: F.semi }} numberOfLines={2}>{n.title}</Body>
            {n.kind === 'mission' ? (n.ref as Mission).why ? <Mute numberOfLines={1}>{(n.ref as Mission).why}</Mute> : null : it.summary ? <Mute numberOfLines={2}>{it.summary}</Mute> : it.notes ? <Mute numberOfLines={2}>{it.notes}</Mute> : null}
            {n.kind !== 'mission' && <Links links={it.links} compact max={1} />}
            {n.kind !== 'mission' && <Tags tags={it.tags} />}
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
