// مكتبة التمارين عند المدرب
import React from 'react';
import { Pressable } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { LibraryView } from '@/components/LibraryView';
import { LargeTitle, T } from '@/components/ui';
import { colors } from '@/lib/theme';

export default function CoachLibrary() {
  const insets = useSafeAreaInsets();
  return (
    <LibraryView coach top={insets.top + 14} header={
      <LargeTitle kicker="وضع المدرب" title="المكتبة" right={
        <Pressable onPress={() => router.push({ pathname: '/c/exercise/[id]', params: { id: 'new' } })} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.ink, borderRadius: 999, height: 40, paddingHorizontal: 14, marginBottom: 4 }}>
          <Ionicons name="add" size={18} color="#fff" />
          <T w="semibold" size={14} color="#fff">تمرين</T>
        </Pressable>
      } />
    } />
  );
}
