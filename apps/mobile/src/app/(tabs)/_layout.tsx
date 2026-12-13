import { Pressable, Text, View } from 'react-native';
import { Tabs, router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { C, F } from '@/theme';
import { tap } from '@/ui';

const ICONS: Record<string, (c: string) => React.ReactNode> = {
  index: c => <><Circle cx="12" cy="12" r="8" stroke={c} strokeWidth={1.6} fill="none" /><Circle cx="12" cy="12" r="3" fill={c} /></>,
  tasks: c => <Path d="M4 7h3M4 12h3M4 17h3M10 7h10M10 12h10M10 17h10" stroke={c} strokeWidth={1.6} />,
  wins: c => <Path d="M4 12.5l5 5L20 6" stroke={c} strokeWidth={1.6} fill="none" />,
  garden: c => <Path d="M12 21v-8M12 13c0-4 3-7 7-7 0 4-3 7-7 7zM12 15c0-3-2-5-6-5 0 3 2 5 6 5z" stroke={c} strokeWidth={1.6} fill="none" />,
};

type BottomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

function TabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const order = ['index', 'tasks', 'wins', 'garden'];
  const routes = order.map(n => state.routes.find(r => r.name === n)).filter((r): r is (typeof state.routes)[number] => !!r);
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
        <Text style={{ fontFamily: F.bold, fontSize: 11, color }}>{label}</Text>
      </Pressable>
    );
  });
  // two tabs either side, capture exactly in the middle
  items.splice(
    2,
    0,
    <View key="fab" style={{ flex: 1, alignItems: 'center', justifyContent: 'center', height: 56 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Capture"
        onPress={() => { tap(); router.push('/capture'); }}
        style={({ pressed }) => ({ width: 56, height: 56, marginTop: -26, transform: [{ translateX: pressed ? 3 : 0 }, { translateY: pressed ? 3 : 0 }] })}
      >
        {({ pressed }) => (
          <>
            {!pressed && <View style={{ position: 'absolute', left: 4, top: 4, width: 56, height: 56, backgroundColor: C.mintShadow }} />}
            <View style={{ width: 56, height: 56, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' }}>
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
  return (
    <Tabs tabBar={p => <TabBar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}>
      <Tabs.Screen name="index" options={{ title: 'Today' }} />
      <Tabs.Screen name="tasks" options={{ title: 'Tasks' }} />
      <Tabs.Screen name="wins" options={{ title: 'Wins' }} />
      <Tabs.Screen name="garden" options={{ title: 'Library' }} />
      {/* reached from Tasks and Wins, not the tab bar */}
      <Tabs.Screen name="missions" options={{ title: 'Missions', href: null }} />
      <Tabs.Screen name="orbits" options={{ title: 'Habits', href: null }} />
    </Tabs>
  );
}
