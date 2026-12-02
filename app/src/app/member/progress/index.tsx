// تقدّمي
import React from 'react';
import { ProgressView } from '@/components/ProgressView';
import { TabTitle, useTabTop } from '@/components/TabStack';
import { useFeatures } from '@/lib/features';
import { FeatureLocked } from '@/components/FeatureLocked';
import { tr } from '@/lib/i18n';
import { useTheme } from '@/lib/appearance';

export default function MemberProgress() {
  useTheme();
  const top = useTabTop();
  const feature = useFeatures();
  if (!feature('progress').on) return <FeatureLocked f={feature('progress')} title={tr('تقدّمي')} />;
  return <ProgressView nativeInsets top={top} header={<TabTitle title={tr('تقدّمي')} />} />;
}
