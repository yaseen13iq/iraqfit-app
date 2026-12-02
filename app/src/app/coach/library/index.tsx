// مكتبة التمارين عند المدرب
import React from 'react';
import { router } from 'expo-router';
import { LibraryView } from '@/components/LibraryView';
import { TabTitle, useTabTop } from '@/components/TabStack';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export default function CoachLibrary() {
  useTheme();
  const top = useTabTop();
  return (
    <LibraryView coach nativeInsets top={top} header={
      <TabTitle kicker={tr('وضع المدرب')} title={tr('المكتبة')} action={{ label: tr('تمرين'), icon: 'add', strong: true, onPress: () => router.push({ pathname: '/c/exercise/[id]', params: { id: 'new' } }) }} />
    } />
  );
}
