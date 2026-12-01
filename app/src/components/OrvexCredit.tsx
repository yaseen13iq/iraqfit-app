// شارة «تصميم وتطوير أورفيكس» بآخر الإعدادات (نفس الشكل المختصر المعتمد)
import React from 'react';
import { Linking, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { T } from './ui';
import { OrvexMark, ORVEX } from './OrvexMark';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export function OrvexCredit() {
  useTheme();
  return (
    <Pressable onPress={() => router.push('/orvex')} accessibilityRole="button" accessibilityLabel={tr('تصميم وتطوير أورفيكس')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 18, padding: 12, opacity: pressed ? 0.75 : 1, marginTop: 8 })}>
      <View style={{ width: 46, height: 46, borderRadius: 12, backgroundColor: ORVEX.colors.obsidian, alignItems: 'center', justifyContent: 'center' }}>
        <OrvexMark size={28} />
      </View>
      <View style={{ flex: 1 }}>
        <T size={12} color={colors.muted}>{tr('تصميم وتطوير')}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T w="bold" size={16} style={{ letterSpacing: 1.5 }}>ORVEX</T>
          <T size={14} color={colors.muted}>·</T>
          <T w="semibold" size={15}>أورفيكس</T>
        </View>
      </View>
      <Pressable onPress={() => Linking.openURL(ORVEX.site).catch(() => {})} accessibilityRole="link" accessibilityLabel={ORVEX.siteLabel} hitSlop={6}
        style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="globe-outline" size={18} color={colors.text} />
      </Pressable>
      <Pressable onPress={() => Linking.openURL(ORVEX.instagram).catch(() => {})} accessibilityRole="link" accessibilityLabel={ORVEX.igHandle} hitSlop={6}
        style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="logo-instagram" size={18} color={colors.text} />
      </Pressable>
    </Pressable>
  );
}
