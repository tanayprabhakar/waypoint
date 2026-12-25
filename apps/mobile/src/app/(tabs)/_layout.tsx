import { useEffect } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { Tabs, router, type Href } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { C, F } from '@/theme';
import { CONTENT, tap, useWide } from '@/ui';

const ICONS: Record<string, (c: string) => React.ReactNode> = {
  index: c => <><Circle cx="12" cy="12" r="8" stroke={c} strokeWidth={1.6} fill="none" /><Circle cx="12" cy="12" r="3" fill={c} /></>,
  tasks: c => <Path d="M4 7h3M4 12h3M4 17h3M10 7h10M10 12h10M10 17h10" stroke={c} strokeWidth={1.6} />,
  habits: c => <Path d="M20 12a8 8 0 1 1-2.6-5.9M20 3v4.5h-4.5" stroke={c} strokeWidth={1.6} fill="none" />,
  notes: c => <Path d="M6 3h8l4 4v14H6zM9 11h6M9 15h6" stroke={c} strokeWidth={1.6} fill="none" />,
};

type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

function TabBar(props: BottomTabBarProps) {
  const { wide } = useWide();
  return wide ? <SideBar {...props} /> : <BottomBar {...props} />;
}

const MAIN = ['index', 'tasks', 'habits', 'notes'];
const MORE: [string, Href][] = [['Progress', '/progress'], ['Settings', '/devices']];
// react-native-web adds `hovered` to the pressable state; native platforms never set it
const hov = (st: object) => !!(st as { hovered?: boolean }).hovered;
const isMac = Platform.OS === 'web' && typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);

/** Laptop and tablet navigation: a sidebar with the main screens, a capture button and the extra pages. */
function SideBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const current = state.routes[state.index];
  const go = (key: string, focused: boolean) => {
    tap();
    const e = emitter.emit({ type: 'tabPress', target: key, canPreventDefault: true });
    if (!focused && !e.defaultPrevented) navigateToTab(key);
  };
  return (
    <View style={{ width: 232, backgroundColor: C.bg, borderRightWidth: 1, borderRightColor: C.line, paddingVertical: 28, paddingHorizontal: 16, gap: 4 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 10, marginBottom: 24 }}>
        <Svg width={30} height={30} viewBox="0 0 120 120">
          {[[18, 101], [30.3, 95], [38.1, 83.3], [46, 71.7], [58.1, 65.1], [71.6, 61.8]].map(([x, y]) => <Circle key={x} cx={x} cy={y} r={5} fill={C.ink} />)}
          <Path d="M86 17L104 35L86 53L68 35Z" fill={C.mint} />
        </Svg>
        <Text style={{ fontFamily: F.heavy, fontSize: 18, color: C.ink }}>Waypoint</Text>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Add" onPress={() => { tap(); router.push('/capture'); }}
        style={({ pressed }) => ({ height: 46, backgroundColor: C.mint, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, marginBottom: 18, opacity: pressed ? 0.85 : 1 })}>
        <Text style={{ fontFamily: F.heavy, fontSize: 15, color: C.mintInk }}>+  Add</Text>
        {Platform.OS === 'web' && <Text style={{ fontFamily: F.bold, fontSize: 11, color: C.mintInk }}>{isMac ? '⌘K' : 'Ctrl K'}</Text>}
      </Pressable>
      {MAIN.map((name, i) => {
        const r = state.routes.find(x => x.name === name);
        if (!r) return null;
        const focused = current?.key === r.key;
        const color = focused ? C.ink : C.mute;
        return (
          <Pressable key={r.key} accessibilityRole="tab" accessibilityState={{ selected: focused }} onPress={() => go(r.key, focused)}
            style={st => ({ height: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, backgroundColor: focused ? C.raised : hov(st) ? C.card : 'transparent' })}>
            <Svg width={20} height={20} viewBox="0 0 24 24">{ICONS[name]?.(color)}</Svg>
            <Text style={{ flex: 1, fontFamily: F.bold, fontSize: 15, color }}>{descriptors[r.key].options.title ?? name}</Text>
            {Platform.OS === 'web' && <Text style={{ fontFamily: F.semi, fontSize: 11, color: C.dim }}>{i + 1}</Text>}
          </Pressable>
        );
      })}
      <View style={{ height: 1, backgroundColor: C.line, marginVertical: 16 }} />
      {MORE.map(([label, href]) => (
        <Pressable key={label} accessibilityRole="link" onPress={() => { tap(); router.push(href); }}
          style={st => ({ height: 44, justifyContent: 'center', paddingHorizontal: 10, backgroundColor: hov(st) ? C.card : 'transparent' })}>
          <Text style={{ fontFamily: F.semi, fontSize: 14, color: C.mute }}>{label}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function BottomBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const routes = MAIN.map(n => state.routes.find(r => r.name === n)).filter((r): r is (typeof state.routes)[number] => !!r);
  const current = state.routes[state.index]?.key;
  const items = routes.map(r => {
    const focused = current === r.key;
    const color = focused ? C.ink : C.mute;
    const label = descriptors[r.key].options.title ?? r.name;
    return (
      <Pressable
        key={r.key}
        accessibilityRole="tab"
        accessibilityState={{ selected: focused }}
        accessibilityLabel={label}
        onPress={() => {
          tap();
          const e = emitter.emit({ type: 'tabPress', target: r.key, canPreventDefault: true });
          if (!focused && !e.defaultPrevented) navigateToTab(r.key);
        }}
        style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 4, height: 56 }}
      >
        <Svg width={22} height={22} viewBox="0 0 24 24">{ICONS[r.name]?.(color)}</Svg>
        <Text style={{ fontFamily: F.bold, fontSize: 12, color }}>{label}</Text>
      </Pressable>
    );
  });
  // two tabs either side, add exactly in the middle
  items.splice(
    2,
    0,
    <View key="fab" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', height: 56 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add"
        onPress={() => { tap(); router.push('/capture'); }}
        style={({ pressed }) => ({ width: 48, height: 48, transform: [{ translateX: pressed ? 3 : 0 }, { translateY: pressed ? 3 : 0 }] })}
      >
        {({ pressed }) => (
          <>
            {!pressed && <View style={{ position: 'absolute', left: 3, top: 3, width: 48, height: 48, backgroundColor: C.mintShadow }} />}
            <View style={{ width: 48, height: 48, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={22} height={22} viewBox="0 0 22 22"><Path d="M11 3v16M3 11h16" stroke={C.mintInk} strokeWidth={2.6} /></Svg>
            </View>
          </>
        )}
      </Pressable>
    </View>,
  );
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: '#0b0b0bf5', borderTopWidth: 1, borderTopColor: C.line, paddingBottom: Math.max(insets.bottom, 6), paddingHorizontal: 8 }}>
      {items}
    </View>
  );
}

export default function TabsLayout() {
  const { wide, width } = useWide();

  // keyboard on laptops: Ctrl/Cmd+K adds, 1–4 switch screens
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const paths: Href[] = ['/', '/tasks', '/habits', '/notes'];
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable]');
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); router.push('/capture'); }
      else if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey && /^[1-4]$/.test(e.key)) router.navigate(paths[Number(e.key) - 1]);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  // big screens: sidebar on the left, content in a readable column instead of edge to edge
  const sidePad = wide ? Math.max((width - 232 - CONTENT) / 2, 32) : 0;
  return (
    <Tabs tabBar={p => <TabBar {...p} />} screenOptions={{ headerShown: false, tabBarPosition: wide ? 'left' : 'bottom', sceneStyle: { backgroundColor: C.bg, paddingHorizontal: sidePad } }}>
      <Tabs.Screen name="index" options={{ title: 'Today' }} />
      <Tabs.Screen name="tasks" options={{ title: 'Tasks' }} />
      <Tabs.Screen name="habits" options={{ title: 'Habits' }} />
      <Tabs.Screen name="notes" options={{ title: 'Notes' }} />
    </Tabs>
  );
}
