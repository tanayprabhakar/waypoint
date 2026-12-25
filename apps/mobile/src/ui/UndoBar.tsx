import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useUndo } from '@/lib/undo';
import { C } from '../theme';
import { Body, TextLink } from './index';

export function UndoBar() {
  const offer = useUndo();
  const insets = useSafeAreaInsets();
  if (!offer) return null;
  return (
    <View accessibilityLiveRegion="polite" style={{ position: 'absolute', left: 12, right: 12, bottom: insets.bottom + 72, maxWidth: 480, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: C.raised, borderWidth: 1, borderColor: C.mintShadow, paddingHorizontal: 16, minHeight: 52 }}>
      <Body numberOfLines={1} style={{ flex: 1, fontSize: 14 }}>{offer.message}</Body>
      <TextLink title="Undo" onPress={offer.undo} />
    </View>
  );
}
