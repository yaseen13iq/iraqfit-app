// تقدّمي: صفحة تنفتح من الرئيسية والإعدادات (مو تبويب، حتى يبقى الشريط خمس تبويبات)
import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ProgressView } from '@/components/ProgressView';
import { BackLink } from '@/components/BackLink';
import { T } from '@/components/ui';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export default function ProgressScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ProgressView top={insets.top + 4} header={
      <View style={{ gap: 2, marginBottom: 6 }}>
        <BackLink fallback="/member" />
        <T w="bold" size={32} style={{ lineHeight: 44 }}>{tr('تقدّمي')}</T>
      </View>
    } />
  );
}
