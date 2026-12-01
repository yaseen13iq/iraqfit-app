// المظهر: تلقائي حسب الجهاز، فاتح، أو داكن
import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Card } from '@/components/ui';
import { colors, light, dark, chev } from '@/lib/theme';
import { useTheme, type ThemePref } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

// معاينة صغيرة لشكل المحادثة بكل وضع
function Preview({ p, half }: { p: typeof light; half?: typeof light }) {
  useTheme();
  const box = (q: typeof light) => (
    <View style={{ flex: 1, backgroundColor: q.bg, padding: 8, gap: 5, justifyContent: 'flex-end' }}>
      <View style={{ alignSelf: 'flex-end', width: '62%', height: 12, borderRadius: 6, backgroundColor: q.bubble }} />
      <View style={{ alignSelf: 'flex-start', width: '55%', height: 12, borderRadius: 6, backgroundColor: q.accent }} />
      <View style={{ height: 14, borderRadius: 7, backgroundColor: q.card, marginTop: 4 }} />
    </View>
  );
  return (
    <View style={{ height: 112, borderRadius: 14, overflow: 'hidden', flexDirection: 'row', direction: 'ltr', borderWidth: 1, borderColor: colors.line }}>
      {box(p)}
      {half ? box(half) : null}
    </View>
  );
}

const OPTIONS = (): [ThemePref, string, string][] => ([['system', tr('تلقائي'), tr('حسب إعداد الجهاز')], ['light', tr('فاتح'), tr('دائماً')], ['dark', tr('داكن'), tr('دائماً')]]);

export default function AppearanceScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { pref, setPref, scheme } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 14 }}>
        <T w="bold" size={30} style={{ lineHeight: 42 }}>{tr('المظهر')}</T>
        <Card style={{ gap: 12 }}>
          <T w="semibold" size={16}>{tr('الوضع')}</T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {OPTIONS().map(([k, label, sub]) => {
              const on = pref === k;
              return (
                <Pressable key={k} onPress={() => { Haptics.selectionAsync().catch(() => {}); setPref(k); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={label}
                  style={{ flex: 1, gap: 8, alignItems: 'center' }}>
                  <View style={{ width: '100%', borderRadius: 17, padding: 2, borderWidth: 2, borderColor: on ? colors.accent : 'transparent' }}>
                    <Preview p={k === 'dark' ? dark : light} half={k === 'system' ? dark : undefined} />
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={on ? colors.accent : colors.faint} />
                      <T w="semibold" size={14}>{label}</T>
                    </View>
                    <T size={11} color={colors.muted}>{sub}</T>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </Card>
        <T size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>
          {pref === 'system' ? tr('هسه الجهاز على الوضع {0}، والتطبيق يتبدّل وياه تلقائياً.', scheme === 'dark' ? tr('الداكن') : tr('الفاتح')) : tr('التطبيق يبقى على هذا الوضع حتى لو تغيّر وضع الجهاز.')}
        </T>
      </ScrollView>
    </View>
  );
}
