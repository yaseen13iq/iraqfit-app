// جدولي
import React from 'react';
import { router } from 'expo-router';
import { ScheduleView } from '@/components/ScheduleView';
import { TabTitle, useTabTop } from '@/components/TabStack';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { useFeatures, visible as fVisible, allow } from '@/lib/features';
import { FeatureLocked } from '@/components/FeatureLocked';

export default function MemberSchedule() {
  useTheme();
  const top = useTabTop();
  const feature = useFeatures();
  if (!feature('schedule').on) return <FeatureLocked f={feature('schedule')} title={tr('جدولي')} />;
  const lib = fVisible(feature('library'));
  return (
    <ScheduleView nativeInsets top={top} header={
      <TabTitle title={tr('جدولي')} action={lib ? { label: tr('مكتبة التمارين'), icon: 'play-circle-outline', onPress: () => { if (allow(feature('library'))) router.push('/library'); } } : undefined} />
    } />
  );
}
