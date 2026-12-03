// مكتبة التمارين عند المدرب (تنفتح من تبويب الإعدادات)
import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LibraryView } from '@/components/LibraryView';
import { BackLink } from '@/components/BackLink';
import { Ionicons } from '@/components/Icon';
import { T } from '@/components/ui';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export default function CoachLibrary() {
  useTheme();
  const insets = useSafeAreaInsets();
  return (
    <LibraryView coach top={insets.top + 4} header={
      <View style={{ gap: 2, marginBottom: 6 }}>
        <BackLink fallback="/coach/more" />
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          <T w="bold" size={32} style={{ flex: 1, lineHeight: 44 }}>{tr('المكتبة')}</T>
          <Pressable onPress={() => router.push({ pathname: '/c/exercise/[id]', params: { id: 'new' } })} accessibilityRole="button" accessibilityLabel={tr('تمرين')} hitSlop={8}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.accent, borderRadius: 999, paddingHorizontal: 14, height: 36 }}>
            <Ionicons name="add" size={18} color="#fff" /><T w="semibold" size={14} color="#fff">{tr('تمرين')}</T>
          </Pressable>
        </View>
      </View>
    } />
  );
}
