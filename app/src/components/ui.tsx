// عناصر الواجهة المشتركة
import React from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextProps, View, ViewStyle, StyleProp, TextStyle } from 'react-native';
import { Image } from 'expo-image';
import { colors, fonts, radius, initial, dir } from '@/lib/theme';

type W = 'regular' | 'medium' | 'semibold' | 'bold';
export function T({ w = 'regular', size = 16, color = colors.text, style, ...p }: TextProps & { w?: W; size?: number; color?: string }) {
  return <Text {...p} style={[{ fontFamily: fonts[w], fontSize: size, color, lineHeight: Math.round(size * 1.6), writingDirection: 'rtl' }, style]} />;
}

export function Card({ style, children, dark }: { style?: StyleProp<ViewStyle>; children: React.ReactNode; dark?: boolean }) {
  return <View style={[{ backgroundColor: dark ? colors.ink : colors.card, borderRadius: radius.lg, padding: 16 }, style]}>{children}</View>;
}

export function Avatar({ name, size = 44, bg = '#E4E4EA', color = colors.text, online, uri }: { name?: string; size?: number; bg?: string; color?: string; online?: boolean; uri?: string | null }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
      {uri ? <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} contentFit="cover" transition={120} recyclingKey={uri} />
        : <T w="bold" size={Math.round(size * 0.4)} color={color} style={{ lineHeight: Math.round(size * 0.55), textAlign: 'center' }}>{initial(name)}</T>}
      {online ? <View style={{ position: 'absolute', bottom: 0, ...dir.end(0), width: size * 0.27, height: size * 0.27, borderRadius: size, backgroundColor: colors.online, borderWidth: 2, borderColor: colors.card }} /> : null}
    </View>
  );
}

export function Button({ title, onPress, kind = 'primary', loading, disabled, style, icon }: {
  title: string; onPress?: () => void; kind?: 'primary' | 'accent' | 'light' | 'ghost' | 'danger'; loading?: boolean; disabled?: boolean; style?: StyleProp<ViewStyle>; icon?: React.ReactNode;
}) {
  const bg = { primary: colors.ink, accent: colors.accent, light: colors.card, ghost: 'transparent', danger: colors.dangerSoft }[kind];
  const fg = { primary: colors.white, accent: colors.white, light: colors.ink, ghost: colors.accent, danger: colors.danger }[kind];
  return (
    <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled || loading}
      style={({ pressed }) => [{ height: 54, borderRadius: radius.md, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, opacity: disabled ? 0.45 : pressed ? 0.85 : 1, paddingHorizontal: 18 }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <>{icon}<T w="semibold" size={16} color={fg}>{title}</T></>}
    </Pressable>
  );
}

export function Chip({ label, count, active, onPress, tone = 'dark' }: { label: string; count?: string | number; active?: boolean; onPress?: () => void; tone?: 'dark' | 'accent' }) {
  const onBg = tone === 'accent' ? colors.accent : colors.ink;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!active }}
      style={{ height: 36, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: active ? onBg : colors.card, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <T w="semibold" size={14} color={active ? colors.white : '#3F3F46'}>{label}</T>
      {count !== undefined ? <T w="medium" size={13} color={active ? '#D4D4D8' : colors.faint}>{String(count)}</T> : null}
    </Pressable>
  );
}

export function Tag({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'warn' | 'success' | 'danger' | 'accent' }) {
  const map = { neutral: ['#F0F0F4', '#3F3F46'], warn: [colors.warnSoft, colors.warn], success: [colors.successSoft, colors.success], danger: [colors.dangerSoft, colors.danger], accent: [colors.accentSoft, colors.accent] } as const;
  const [bg, fg] = map[tone];
  return <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 1 }}><T w="semibold" size={12} color={fg}>{label}</T></View>;
}

export function LargeTitle({ title, kicker, right }: { title: string; kicker?: string; right?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
      <View>
        {kicker ? <T w="semibold" size={13} color={colors.accent}>{kicker}</T> : null}
        <T w="bold" size={32} style={{ lineHeight: 44 }}>{title}</T>
      </View>
      {right}
    </View>
  );
}

export function Empty({ title, body }: { title: string; body?: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 24, gap: 6 }}>
      <T w="semibold" size={17} style={{ textAlign: 'center' }}>{title}</T>
      {body ? <T size={14} color={colors.muted} style={{ textAlign: 'center' }}>{body}</T> : null}
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12 }, style]}>{children}</View>;
}

export const s = StyleSheet.create({
  flex: { flex: 1 },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line }
});

// بالويب نشيل إطار التركيز الأسود ونخلي الحقل يصغر داخل الصف
export const inputStyle: TextStyle = { fontFamily: fonts.regular, fontSize: 16, color: colors.text, writingDirection: 'rtl', minWidth: 0, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null) };
