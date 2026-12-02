// عناصر الواجهة المشتركة
import { Press } from './Press';
import React from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, TextProps, View, ViewStyle, StyleProp, TextStyle } from 'react-native';
import { Image } from 'expo-image';
import { colors, fonts, radius, initial, dir } from '@/lib/theme';
import { isRTL } from '@/lib/i18n';
import { useTheme } from '@/lib/appearance';
import { Ionicons } from './Icon';

type W = 'regular' | 'medium' | 'semibold' | 'bold';
export function T({ w = 'regular', size = 16, color = colors.text, style, ...p }: TextProps & { w?: W; size?: number; color?: string }) {
  useTheme();
  return <Text {...p} style={[{ fontFamily: fonts[w], fontSize: size, color, lineHeight: Math.round(size * 1.6), writingDirection: isRTL() ? 'rtl' : 'ltr' }, style]} />;
}

export function Card({ style, children, dark }: { style?: StyleProp<ViewStyle>; children: React.ReactNode; dark?: boolean }) {
  useTheme();
  return <View style={[{ backgroundColor: dark ? colors.hero : colors.card, borderRadius: radius.lg, padding: 16 }, style]}>{children}</View>;
}

export function Avatar({ name, size = 44, bg = colors.avatarBg, color = colors.text, online, uri }: { name?: string; size?: number; bg?: string; color?: string; online?: boolean; uri?: string | null }) {
  useTheme();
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
  useTheme();
  const bg = { primary: colors.strong, accent: colors.accent, light: colors.card, ghost: 'transparent', danger: colors.dangerSoft }[kind];
  const fg = { primary: colors.onStrong, accent: colors.white, light: colors.text, ghost: colors.accent, danger: colors.danger }[kind];
  return (
    <Press accessibilityRole="button" accessibilityState={{ disabled: !!(disabled || loading) }} onPress={onPress} disabled={disabled || loading} haptic={kind === 'ghost' ? 'select' : 'light'}
      style={[{ height: 54, borderRadius: radius.md, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, opacity: disabled ? 0.45 : 1, paddingHorizontal: 18 }, style]}>
      {loading ? <ActivityIndicator color={fg} /> : <>{icon}<T w="semibold" size={16} color={fg}>{title}</T></>}
    </Press>
  );
}

export function Chip({ label, count, active, onPress, tone = 'dark' }: { label: string; count?: string | number; active?: boolean; onPress?: () => void; tone?: 'dark' | 'accent' }) {
  useTheme();
  const onBg = tone === 'accent' ? colors.accent : colors.strong;
  const onFg = tone === 'accent' ? colors.white : colors.onStrong;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!active }}
      style={{ height: 36, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: active ? onBg : colors.card, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <T w="semibold" size={14} color={active ? onFg : colors.text2}>{label}</T>
      {count !== undefined ? <T w="medium" size={13} color={active ? onFg : colors.faint} style={active ? { opacity: 0.7 } : undefined}>{String(count)}</T> : null}
    </Pressable>
  );
}

export function Tag({ label, tone = 'neutral' }: { label: string; tone?: 'neutral' | 'warn' | 'success' | 'danger' | 'accent' }) {
  useTheme();
  const map = { neutral: [colors.bubble, colors.text2], warn: [colors.warnSoft, colors.warn], success: [colors.successSoft, colors.success], danger: [colors.dangerSoft, colors.danger], accent: [colors.accentSoft, colors.accent] } as const;
  const [bg, fg] = map[tone];
  return <View style={{ backgroundColor: bg, borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 1 }}><T w="semibold" size={12} color={fg}>{label}</T></View>;
}

export function LargeTitle({ title, kicker, right }: { title: string; kicker?: string; right?: React.ReactNode }) {
  useTheme();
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

// صفحة فارغة مرسومة: رسمة لطيفة تناسب المكان + جملة توجّه المستخدم شنو يسوي (الرقم 10 بالخطة)
type EmptyIcon = React.ComponentProps<typeof Ionicons>['name'];
const EMPTY_PICK: [RegExp, EmptyIcon][] = [
  [/تعذّر|خطأ/, 'cloud-upload-outline'], [/رسال|محادث/, 'chatbubble-ellipses-outline'], [/مكالم/, 'call-outline'],
  [/ملف|وسائط|صور/, 'folder-open-outline'], [/منشور|مجتمع/, 'newspaper-outline'], [/تذكير|موعد/, 'alarm-outline'],
  [/استبيان/, 'clipboard-outline'], [/مشترك/, 'people'], [/بحث|نتائج/, 'search'], [/إشعار/, 'notifications-outline'],
  [/تمرين|مكتبة/, 'barbell'], [/جدول/, 'calendar-outline'], [/ملصق/, 'happy-outline']
];

export function Empty({ title, body, icon, action, onAction }: { title: string; body?: string; icon?: EmptyIcon; action?: string; onAction?: () => void }) {
  useTheme();
  const ic = icon || EMPTY_PICK.find(([re]) => re.test(title))?.[1] || 'sparkles';
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, paddingHorizontal: 28, gap: 8 }}>
      <View style={{ width: 120, height: 120, alignItems: 'center', justifyContent: 'center', marginBottom: 6 }}>
        <View style={{ position: 'absolute', width: 120, height: 120, borderRadius: 60, backgroundColor: colors.accentSoft, opacity: 0.55 }} />
        <View style={{ position: 'absolute', width: 86, height: 86, borderRadius: 43, backgroundColor: colors.accentSoft }} />
        <View style={{ position: 'absolute', top: 12, right: 18, width: 14, height: 14, borderRadius: 7, backgroundColor: colors.accent, opacity: 0.25 }} />
        <View style={{ position: 'absolute', bottom: 16, left: 14, width: 9, height: 9, borderRadius: 5, backgroundColor: colors.accent, opacity: 0.35 }} />
        <Ionicons name={ic} size={40} color={colors.accent} />
      </View>
      <T w="semibold" size={17} style={{ textAlign: 'center' }}>{title}</T>
      {body ? <T size={14} color={colors.muted} style={{ textAlign: 'center', maxWidth: 300, lineHeight: 22 }}>{body}</T> : null}
      {action && onAction ? (
        <Pressable onPress={onAction} accessibilityRole="button" style={{ marginTop: 8, paddingHorizontal: 20, paddingVertical: 10, borderRadius: radius.pill, backgroundColor: colors.accent }}>
          <T w="semibold" size={15} color="#fff">{action}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  useTheme();
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 12 }, style]}>{children}</View>;
}

export const s = StyleSheet.create({
  flex: { flex: 1 },
  sep: { height: StyleSheet.hairlineWidth, backgroundColor: colors.line }
});

// بالويب نشيل إطار التركيز الأسود ونخلي الحقل يصغر داخل الصف
// لون النص يُقرأ وقت الرسم (getter) حتى يتبع الوضع الداكن
export const inputStyle: TextStyle = Object.defineProperty(
  Object.defineProperty(
    { fontFamily: fonts.regular, fontSize: 16, minWidth: 0, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null) },
    'writingDirection', { get: () => (isRTL() ? 'rtl' : 'ltr'), enumerable: true }
  ),
  'color', { get: () => colors.text, enumerable: true }
);
