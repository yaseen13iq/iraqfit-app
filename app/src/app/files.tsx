// ملفاتي (صفحة فرعية تنفتح من حسابي أو من ملف المدرب)
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FilesView } from '@/components/FilesView';
import { LargeTitle } from '@/components/ui';
import { BackLink } from '@/components/BackLink';
import { tr } from '@/lib/i18n';
import { useTheme } from '@/lib/appearance';

export default function MemberFiles() {
  useTheme();
  const insets = useSafeAreaInsets();
  return <FilesView path="/files" top={insets.top + 4} header={<View><BackLink fallback="/member/account" /><LargeTitle title={tr('ملفاتي')} /></View>} />;
}
