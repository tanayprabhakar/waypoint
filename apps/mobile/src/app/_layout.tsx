import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFonts } from 'expo-font';
import { DMSerifDisplay_400Regular, DMSerifDisplay_400Regular_Italic } from '@expo-google-fonts/dm-serif-display';
import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { loadStore } from '@/lib/store';
import { useWidgetRefresh } from '@/widget/refresh';
import { CONTENT, useWide } from '@/ui';
import { UndoBar } from '@/ui/UndoBar';
import { C, F } from '@/theme';

export default function RootLayout() {
  const [fonts] = useFonts({
    DMSerifDisplay_400Regular,
    DMSerifDisplay_400Regular_Italic,
    Manrope_400Regular,
    Manrope_500Medium,
    Manrope_600SemiBold,
    Manrope_700Bold,
    Manrope_800ExtraBold,
  });
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  useEffect(() => { loadStore().then(() => setReady(true), () => setLoadError(true)); }, []);
  useWidgetRefresh();
  const { wide, width } = useWide();

  // nothing is saved while the stored copy can't be read, so restarting the app can still recover it
  if (loadError) return <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center', padding: 32 }}><Text style={{ color: C.ink, fontSize: 17 }}>Waypoint couldn't read its saved data. Close the app fully and open it again.</Text></View>;
  if (!fonts || !ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;

  const header = {
    headerStyle: { backgroundColor: C.bg },
    headerTintColor: C.ink,
    headerShadowVisible: false,
    headerTitleStyle: { fontFamily: F.bold, fontSize: 16 },
    // pages opened from the sidebar (a task, settings…) keep a readable width on big screens
    contentStyle: { backgroundColor: C.bg, paddingHorizontal: wide ? Math.max((width - CONTENT) / 2, 24) : 0 },
  };

  return (
    // on a laptop browser the app is a centred phone-width column instead of stretching edge to edge
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style="light" />
      <Stack screenOptions={header}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false, contentStyle: { backgroundColor: C.bg } }} />
        <Stack.Screen name="capture" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="sweep" options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="devices" options={{ title: 'Settings' }} />
        <Stack.Screen name="mission/[id]" options={{ title: 'Goal' }} />
        <Stack.Screen name="item/[id]" options={{ title: 'Details' }} />
        <Stack.Screen name="progress" options={{ title: 'Progress' }} />
        <Stack.Screen name="insights" options={{ title: 'Score and patterns' }} />
      </Stack>
      <UndoBar />
    </GestureHandlerRootView>
  );
}
