// عناوين آيفون الأصلية داخل كل تبويب (الرقم 2 بالخطة): عنوان كبير يصغر لما تنزل بالصفحة، وشريط علوي زجاجي من النظام نفسه.
// على أندرويد ما في عناوين كبيرة أصلية، فنعرض نفس العنوان داخل الصفحة.
import React from 'react';
import { Platform, View } from 'react-native';
import { Stack } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from './Icon';
import { Press } from './Press';
import { LargeTitle, T } from './ui';
import { colors, fonts } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { isRTL } from '@/lib/i18n';
import { getLocales } from 'expo-localization';

// العنوان الأصلي يطلع معكوس (حروفه بالمقلوب) إذا لغة الآيفون إنكليزي والتطبيق عربي، لأن شريط النظام يتبع لغة الجهاز.
// فنستخدمه بس لما اتجاه لغة الجهاز يطابق اتجاه التطبيق، وغير هيچ نعرض العنوان داخل الصفحة مثل أندرويد
const systemRTL = (() => { try { return getLocales()[0]?.textDirection === 'rtl'; } catch { return false; } })();
export const NATIVE_TITLES = Platform.OS === 'ios' && systemRTL === isRTL();

export function TabStack() {
  const { scheme } = useTheme();
  return (
    <Stack screenOptions={NATIVE_TITLES ? {
      headerLargeTitleEnabled: true,
      headerTransparent: true,
      headerShadowVisible: false,
      headerLargeTitleShadowVisible: false,
      headerTitleStyle: { fontFamily: fonts.semibold, color: colors.text },
      headerLargeTitleStyle: { fontFamily: fonts.bold, color: colors.text },
      headerTintColor: colors.accent,
      headerBackButtonDisplayMode: 'minimal',
      headerUserInterfaceStyle: scheme,
      contentStyle: { backgroundColor: colors.bg }
    } : { headerShown: false, contentStyle: { backgroundColor: colors.bg } }} />
  );
}

type Action = { label: string; icon?: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void; strong?: boolean; iconOnly?: boolean };

// عنوان الصفحة: على الآيفون يروح للشريط الأصلي، وعلى أندرويد يبين داخل الصفحة
export function TabTitle({ title, kicker, action }: { title: string; kicker?: string; action?: Action | Action[] }) {
  useTheme();
  const acts = action ? (Array.isArray(action) ? action : [action]) : [];
  if (NATIVE_TITLES) {
    return (
      <Stack.Screen options={{
        title,
        headerRight: acts.length ? () => (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            {acts.map((a) => (
              <Press key={a.label} onPress={a.onPress} haptic="light" accessibilityRole="button" accessibilityLabel={a.label} hitSlop={8}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 4, height: 36 }}>
                {a.icon ? <Ionicons name={a.icon} size={a.iconOnly ? 24 : 20} color={colors.accent} /> : null}
                {a.iconOnly ? null : <T w="semibold" size={16} color={colors.accent}>{a.label}</T>}
              </Press>
            ))}
          </View>
        ) : undefined
      }} />
    );
  }
  return (
    <LargeTitle kicker={kicker} title={title} right={acts.length ? (
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 4 }}>
        {acts.map((a) => (
          <Press key={a.label} onPress={a.onPress} accessibilityRole="button" accessibilityLabel={a.label}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, backgroundColor: a.strong ? colors.strong : colors.card, borderRadius: 999, height: 40, minWidth: 40, paddingHorizontal: a.iconOnly ? 0 : 14 }}>
            {a.icon ? <Ionicons name={a.icon} size={a.iconOnly ? 24 : 18} color={a.strong ? colors.onStrong : colors.text} /> : null}
            {a.iconOnly ? null : <T w="semibold" size={14} color={a.strong ? colors.onStrong : colors.text}>{a.label}</T>}
          </Press>
        ))}
      </View>
    ) : undefined} />
  );
}

// المسافة أعلى المحتوى: على الآيفون النظام يحسبها (تحت الشريط الأصلي)، وعلى أندرويد تحت شريط الحالة
export function useTabTop() {
  const insets = useSafeAreaInsets();
  return NATIVE_TITLES ? 6 : insets.top + 14;
}

// خصائص القائمة القابلة للتمرير حتى تشتغل مع العنوان الكبير وشريط التبويبات بالآيفون
export const scrollInsets = NATIVE_TITLES ? { contentInsetAdjustmentBehavior: 'automatic' as const } : {};
export const Spacer = () => <View style={{ height: 2 }} />;
