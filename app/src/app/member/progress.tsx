// تقدّمي
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProgressView } from '@/components/ProgressView';
import { LargeTitle } from '@/components/ui';
import { useFeatures } from '@/lib/features';
import { FeatureLocked } from '@/components/FeatureLocked';
import { tr } from '@/lib/i18n';
import { useTheme } from '@/lib/appearance';

export default function MemberProgress() {
  useTheme();
  const insets = useSafeAreaInsets();
  const feature = useFeatures();
  if (!feature('progress').on) return <FeatureLocked f={feature('progress')} title={tr('تقدّمي')} />;
  return <ProgressView top={insets.top + 14} header={<LargeTitle title={tr('تقدّمي')} />} />;
}
