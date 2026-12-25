import { useRef, type ReactNode } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type StyleProp,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { C, F } from '../theme';

type TP = TextProps & { style?: StyleProp<TextStyle>; children?: ReactNode };

export const Serif = ({ size = 32, style, ...p }: TP & { size?: number }) => (
  <Text {...p} style={[{ fontFamily: F.serif, fontSize: size, lineHeight: size * 1.08, color: C.ink }, style]} />
);
export const Body = ({ style, ...p }: TP) => <Text {...p} style={[t.body, style]} />;
export const Mute = ({ style, ...p }: TP) => <Text {...p} style={[t.body, { color: C.mute, fontSize: 14 }, style]} />;
export const Label = ({ style, ...p }: TP) => <Text {...p} style={[t.label, style]} />;

const t = StyleSheet.create({
  body: { fontFamily: F.body, fontSize: 16, lineHeight: 23, color: C.ink },
  label: { fontFamily: F.bold, fontSize: 12, color: C.mute },
});

/** Laptops and tablets: sidebar navigation and a centred reading column instead of the phone layout. */
export const WIDE = 900;
export const CONTENT = 760;
export function useWide() {
  const { width } = useWindowDimensions();
  return { wide: width >= WIDE, width };
}

export const tap = () => Haptics.selectionAsync().catch(() => {});
export const success = () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});

type Variant = 'ink' | 'mint' | 'ghost';

/** Flat button with a solid offset shadow; pressing pushes the face into the shadow. */
export function PopButton({
  title,
  onPress,
  variant = 'ink',
  small,
  style,
  disabled,
  icon,
}: {
  title: string;
  onPress?: () => void;
  variant?: Variant;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
  icon?: ReactNode;
}) {
  const press = useRef(new Animated.Value(0)).current;
  const off = small ? 2 : 3;
  const go = (v: number) => Animated.timing(press, { toValue: v, duration: 70, useNativeDriver: true }).start();
  const face =
    variant === 'mint' ? { backgroundColor: C.mint, borderColor: C.mint }
    : variant === 'ghost' ? { backgroundColor: C.bg, borderColor: '#444' }
    : { backgroundColor: C.ink, borderColor: C.ink };
  const shadow = variant === 'mint' ? C.mintShadow : variant === 'ghost' ? '#2a2a2a' : C.shadow;
  const color = variant === 'mint' ? C.mintInk : variant === 'ghost' ? C.ink : C.bg;
  const tr = press.interpolate({ inputRange: [0, 1], outputRange: [0, off] });
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={disabled}
      onPressIn={() => go(1)}
      onPressOut={() => go(0)}
      onPress={() => { tap(); onPress?.(); }}
      style={[{ opacity: disabled ? 0.4 : 1, paddingRight: off, paddingBottom: off }, style]}
    >
      <View style={[StyleSheet.absoluteFill, { left: off, top: off, backgroundColor: shadow }]} />
      <Animated.View
        style={[
          { borderWidth: 1, paddingVertical: small ? 8 : 13, paddingHorizontal: small ? 12 : 16, minHeight: small ? 44 : 48, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 6 },
          face,
          { transform: [{ translateX: tr }, { translateY: tr }] },
        ]}
      >
        {icon}
        <Text style={{ fontFamily: F.heavy, fontSize: small ? 13 : 15, color }} numberOfLines={1}>{title}</Text>
      </Animated.View>
    </Pressable>
  );
}

export function Card({ children, style, raised }: { children: ReactNode; style?: StyleProp<ViewStyle>; raised?: boolean }) {
  return (
    <View
      style={[
        { backgroundColor: raised ? C.raised : C.card, borderWidth: 1, borderColor: C.line, borderTopColor: raised ? C.lineHi : C.line, padding: 18 },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export function Ring({ ratio, color, size = 64, stroke = 5, children }: { ratio: number; color: string; size?: number; stroke?: number; children?: ReactNode }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.line} strokeWidth={stroke} fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={color}
          strokeWidth={stroke}
          fill="none"
          strokeDasharray={`${c * Math.max(0, Math.min(1, ratio))} ${c}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

export function Input(p: TextInputProps & { label?: string }) {
  const { label, style, ...rest } = p;
  return (
    <View style={{ gap: 6 }}>
      {label ? <Label>{label}</Label> : null}
      <TextInput
        placeholderTextColor={C.dim}
        selectionColor={C.mint}
        {...rest}
        style={[{ fontFamily: F.body, fontSize: 16, color: C.ink, borderWidth: 1, borderColor: C.line, backgroundColor: C.surface, paddingHorizontal: 14, paddingVertical: 12, minHeight: 48, outlineWidth: 0 }, style]}
      />
    </View>
  );
}

/** Segmented control: sharp, ink-on-selected. */
export function Seg<T extends string>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <View style={{ flexDirection: 'row', borderWidth: 1, borderColor: C.line, padding: 3 }}>
      {options.map(([v, l]) => (
        <Pressable
          key={v}
          accessibilityRole="button"
          accessibilityState={{ selected: v === value }}
          onPress={() => { tap(); onChange(v); }}
          style={{ flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', backgroundColor: v === value ? C.ink : 'transparent' }}
        >
          <Text style={{ fontFamily: F.bold, fontSize: 13, color: v === value ? C.bg : C.mute }}>{l}</Text>
        </Pressable>
      ))}
    </View>
  );
}

/** Thin progress bar. */
export function Bar({ ratio, color = C.ink, height = 4 }: { ratio: number; color?: string; height?: number }) {
  return (
    <View style={{ height, backgroundColor: '#222', overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(Math.max(0, Math.min(1, ratio)) * 100)}%`, height, backgroundColor: color }} />
    </View>
  );
}

export function Row({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 10 }, style]}>{children}</View>;
}

/** Title with a muted second half, like "Five parts. One job each." */
export function Heading({ a, b, size = 34 }: { a: string; b?: string; size?: number }) {
  return (
    <Serif size={size}>
      {a}
      {b ? <Text style={{ color: C.mute }}> {b}</Text> : null}
    </Serif>
  );
}

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <View style={{ paddingVertical: 40, gap: 10 }}>
      <Serif size={26}>{title}</Serif>
      <Mute style={{ fontSize: 15 }}>{body}</Mute>
      {action}
    </View>
  );
}

/** Small choice button, used for filters and capture types. */
export function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" accessibilityState={{ selected: on }}
      style={{ minHeight: 44, paddingHorizontal: 14, justifyContent: 'center', backgroundColor: on ? C.mint : 'transparent', borderWidth: 1, borderColor: on ? C.mint : C.lineHi }}>
      <Text style={{ fontFamily: F.bold, fontSize: 13, color: on ? C.mintInk : C.ink }}>{label}</Text>
    </Pressable>
  );
}

/** Text link with a full-size touch area. */
export function TextLink({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable onPress={() => { tap(); onPress(); }} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.mint }}>{title}</Text>
    </Pressable>
  );
}
