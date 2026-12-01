// حول التطبيق: الإصدار وتاريخ الإصدار
import React from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Constants from 'expo-constants';
import { Image } from 'expo-image';
import { T, Card } from '@/components/ui';
import { OrvexCredit } from '@/components/OrvexCredit';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { appVersion, releaseDate } from '@/lib/buildInfo';

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 13, borderBottomWidth: last ? 0 : 0.5, borderBottomColor: colors.line }}>
      <T size={15}>{label}</T>
      <T w="semibold" size={15} color={colors.muted}>{value}</T>
    </View>
  );
}

export default function AboutScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 14 }}>
        <View style={{ alignItems: 'center', gap: 8, paddingVertical: 18 }}>
          <Image source={require('../../assets/icon.png')} style={{ width: 92, height: 92, borderRadius: 22 }} />
          <T w="bold" size={24}>{tr('عراق فيت')}</T>
          <T size={14} color={colors.muted}>{tr('مدربك، في جيبك.')}</T>
        </View>
        <Card style={{ paddingVertical: 2 }}>
          <Row label={tr('الإصدار')} value={appVersion()} />
          <Row label={tr('تاريخ الإصدار')} value={releaseDate() || '—'} />
          <Row label={tr('المنصة')} value={`${Constants.platform?.ios ? 'iOS' : Constants.platform?.android ? 'Android' : 'Web'}`} last />
        </Card>
        <Pressable onPress={() => Linking.openURL('https://app.iraqfit.com').catch(() => {})} accessibilityRole="link" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 16, padding: 14, opacity: pressed ? 0.7 : 1 })}>
          <Ionicons name="globe-outline" size={20} color={colors.accent} />
          <T w="semibold" size={15} style={{ flex: 1 }}>app.iraqfit.com</T>
          <Ionicons name={chev.next} size={18} color={colors.chevron} />
        </Pressable>
        <OrvexCredit />
      </ScrollView>
    </View>
  );
}
