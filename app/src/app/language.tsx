// اللغة: العربية (الافتراضية)، کوردی سۆرانی، کوردی بادینی، English
import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Card } from '@/components/ui';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { LANGS, tr } from '@/lib/i18n';

export default function LanguageScreen() {
  const insets = useSafeAreaInsets();
  const { lang, setLang } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 14 }}>
        <T w="bold" size={30} style={{ lineHeight: 42 }}>{tr('اللغة')}</T>
        <Card style={{ paddingVertical: 4 }}>
          {LANGS.map((l, i) => {
            const on = lang === l.code;
            return (
              <Pressable key={l.code} onPress={() => { Haptics.selectionAsync().catch(() => {}); setLang(l.code); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={l.native}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, opacity: pressed ? 0.6 : 1, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.line })}>
                <View style={{ flex: 1 }}>
                  <T w="semibold" size={16} style={{ writingDirection: l.code === 'en' ? 'ltr' : 'rtl' }}>{l.native}</T>
                  <T size={13} color={colors.muted}>{l.name}</T>
                </View>
                {on ? <Ionicons name="checkmark-circle" size={24} color={colors.accent} /> : <Ionicons name="ellipse-outline" size={24} color={colors.chevron} />}
              </Pressable>
            );
          })}
        </Card>
        <T size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('تتغيّر لغة التطبيق على هذا الجهاز فقط. الرسائل اللي تكتبها أنت والمدرب تبقى مثل ما هي.')}</T>
      </ScrollView>
    </View>
  );
}
