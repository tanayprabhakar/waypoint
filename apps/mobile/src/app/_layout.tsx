import { useEffect, useState } from 'react';
import { Platform, Text, View } from 'react-native';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { useFonts } from 'expo-font';
import { DMSerifDisplay_400Regular, DMSerifDisplay_400Regular_Italic } from '@expo-google-fonts/dm-serif-display';
import { Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, Manrope_800ExtraBold } from '@expo-google-fonts/manrope';
import { loadStore, store } from '@/lib/store';
import { JustThisWidget, WIDGET, widgetProps } from '@/widget/JustThis';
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
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let t: ReturnType<typeof setTimeout> | undefined;
    const unsub = store.subscribe(() => {
      clearTimeout(t);
      t = setTimeout(() => void requestWidgetUpdate({ widgetName: WIDGET, renderWidget: () => <JustThisWidget {...widgetProps()} /> }).catch(() => {}), 800);
    });
    return () => { clearTimeout(t); unsub(); };
  }, []);

  // nothing is saved while the stored copy can't be read, so restarting the app can still recover it
  if (loadError) return <View style={{ flex: 1, backgroundColor: C.bg, justifyContent: 'center', padding: 32 }}><Text style={{ color: C.ink, fontSize: 17 }}>Waypoint couldn't read its saved data. Close the app fully and open it again.</Text></View>;
  if (!fonts || !ready) return <View style={{ flex: 1, backgroundColor: C.bg }} />;

  const header = {
    headerStyle: { backgroundColor: C.bg },
    headerTintColor: C.ink,
    headerShadowVisible: false,
    headerTitleStyle: { fontFamily: F.bold, fontSize: 16 },
    contentStyle: { backgroundColor: C.bg },
  };

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: C.bg }}>
      <StatusBar style="light" />
      <Stack screenOptions={header}>
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="capture" options={{ presentation: 'modal', headerShown: false }} />
        <Stack.Screen name="sweep" options={{ presentation: 'fullScreenModal', headerShown: false }} />
        <Stack.Screen name="devices" options={{ title: 'Linked devices' }} />
        <Stack.Screen name="mission/[id]" options={{ title: '' }} />
        <Stack.Screen name="item/[id]" options={{ title: '' }} />
        <Stack.Screen name="brain" options={{ title: '' }} />
        <Stack.Screen name="insights" options={{ title: '' }} />
      </Stack>
    </GestureHandlerRootView>
  );
}
