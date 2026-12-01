// ملفاتي
import React from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FilesView } from '@/components/FilesView';
import { LargeTitle } from '@/components/ui';
import { tr } from '@/lib/i18n';
import { useTheme } from '@/lib/appearance';

export default function MemberFiles() {
  useTheme();
  const insets = useSafeAreaInsets();
  return <FilesView path="/files" top={insets.top + 14} header={<LargeTitle title={tr('ملفاتي')} />} />;
}
