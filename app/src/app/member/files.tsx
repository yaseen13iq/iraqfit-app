// ملفاتي
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FilesView } from '@/components/FilesView';
import { LargeTitle } from '@/components/ui';

export default function MemberFiles() {
  const insets = useSafeAreaInsets();
  return <FilesView path="/files" top={insets.top + 14} header={<LargeTitle title="ملفاتي" />} />;
}
