// مكتبة التمارين (للمشترك من الجدول، وللمدرب من تبويب المكتبة أيضاً)
import React from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LibraryView } from '@/components/LibraryView';
import { T } from '@/components/ui';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { useFeatures } from '@/lib/features';
import { FeatureLocked } from '@/components/FeatureLocked';

export default function Library() {
  useTheme();
  const insets = useSafeAreaInsets();
  const feature = useFeatures();
  if (!feature('library').on) return <FeatureLocked f={feature('library')} title={tr('مكتبة التمارين')} />;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6, alignSelf: 'flex-start' }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Pressable>
      </View>
      <LibraryView header={<T w="bold" size={30} style={{ lineHeight: 42 }}>{tr('مكتبة التمارين')}</T>} />
    </View>
  );
}
