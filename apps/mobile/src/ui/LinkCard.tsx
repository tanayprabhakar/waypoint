import { Image, Linking, Pressable, Text, View } from 'react-native';
import { hostOf, safeHttpUrl, type LinkPreview } from '@orbit/core';
import { C, F } from '../theme';
import { tap } from './index';

export function LinkCard({ link, compact }: { link: LinkPreview; compact?: boolean }) {
  const host = link.site ?? hostOf(link.url);
  const href = safeHttpUrl(link.url);
  const image = safeHttpUrl(link.image);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={`Open ${link.title ?? host}`}
      disabled={!href}
      onPress={() => { if (!href) return; tap(); Linking.openURL(href).catch(() => {}); }}
      style={{ flexDirection: 'row', borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, minHeight: compact ? 48 : 64 }}
    >
      {image && !compact ? (
        <Image source={{ uri: image }} style={{ width: 64, backgroundColor: C.raised }} resizeMode="cover" />
      ) : (
        <View style={{ width: compact ? 40 : 48, alignItems: 'center', justifyContent: 'center', backgroundColor: C.raised }}>
          <Text style={{ color: C.mute, fontFamily: F.heavy, fontSize: 15 }}>{host[0]?.toUpperCase() ?? '↗'}</Text>
        </View>
      )}
      <View style={{ flex: 1, paddingHorizontal: 10, paddingVertical: 8, justifyContent: 'center', gap: 2 }}>
        <Text numberOfLines={compact ? 1 : 2} style={{ color: C.ink, fontFamily: F.semi, fontSize: 14 }}>{link.title ?? link.url}</Text>
        <Text numberOfLines={1} style={{ color: C.mute, fontFamily: F.body, fontSize: 12 }}>{host}{link.failed ? ' · no preview' : ''}</Text>
      </View>
    </Pressable>
  );
}

export function Links({ links, compact, max = 3 }: { links?: LinkPreview[]; compact?: boolean; max?: number }) {
  if (!links?.length) return null;
  return <View style={{ gap: 6 }}>{links.slice(0, max).map(l => <LinkCard key={l.url} link={l} compact={compact} />)}</View>;
}

export function Tags({ tags, active, onPress }: { tags?: string[]; active?: string | null; onPress?: (t: string) => void }) {
  if (!tags?.length) return null;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {tags.map(t => (
        <Pressable
          key={t}
          disabled={!onPress}
          onPress={() => { tap(); onPress?.(t); }}
          accessibilityRole={onPress ? 'button' : 'text'}
          style={{ borderWidth: 1, borderColor: active === t ? C.mint : C.line, backgroundColor: active === t ? C.mint : 'transparent', paddingHorizontal: 8, paddingVertical: 3 }}
        >
          <Text style={{ fontFamily: F.bold, fontSize: 12, color: active === t ? C.mintInk : C.mute }}>#{t}</Text>
        </Pressable>
      ))}
    </View>
  );
}
