// جدولي
import React from 'react';
import { Pressable } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { ScheduleView } from '@/components/ScheduleView';
import { LargeTitle, T } from '@/components/ui';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export default function MemberSchedule() {
  useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScheduleView top={insets.top + 14} header={
      <LargeTitle title={tr('جدولي')} right={
        <Pressable onPress={() => router.push('/library')} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.card, borderRadius: 999, height: 38, paddingHorizontal: 14, marginBottom: 6 }}>
          <Ionicons name="play-circle-outline" size={18} color={colors.text} />
          <T w="semibold" size={14}>{tr('مكتبة التمارين')}</T>
        </Pressable>
      } />
    } />
  );
}
