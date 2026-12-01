// تقدّمي
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProgressView } from '@/components/ProgressView';
import { LargeTitle } from '@/components/ui';

export default function MemberProgress() {
  const insets = useSafeAreaInsets();
  return <ProgressView top={insets.top + 14} header={<LargeTitle title="تقدّمي" />} />;
}
