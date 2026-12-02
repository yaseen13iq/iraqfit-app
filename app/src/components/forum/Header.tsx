// رأس شاشات المنتدى: رجوع + عنوان + زر اختياري
import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T } from '../ui';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export function FHeader({ title, right, sub }: { title: string; right?: React.ReactNode; sub?: string }) {
  useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 4, paddingBottom: 6, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.card, borderBottomWidth: 0.5, borderBottomColor: colors.line }}>
      <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={chev.back} size={26} color={colors.accent} />
      </Pressable>
      <View style={{ flex: 1 }}>
        <T w="bold" size={18} numberOfLines={1}>{title}</T>
        {sub ? <T size={12} color={colors.muted} numberOfLines={1}>{sub}</T> : null}
      </View>
      {right}
    </View>
  );
}
