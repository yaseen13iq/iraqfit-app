// زر الرجوع أعلى الشاشات الفرعية
import React from 'react';
import { Pressable } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { T } from './ui';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export function BackLink({ label = tr('رجوع'), fallback = '/' }: { label?: string; fallback?: string }) {
  useTheme();
  return (
    <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace(fallback as any))} accessibilityRole="button" accessibilityLabel={label}
      style={{ flexDirection: 'row', alignItems: 'center', height: 40, alignSelf: 'flex-start', marginStart: -8 }}>
      <Ionicons name={chev.back} size={24} color={colors.accent} />
      <T size={16} color={colors.accent}>{label}</T>
    </Pressable>
  );
}
