// البداية: التوجيه يصير من الهيكل الرئيسي حسب حالة الدخول
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';

export default function Index() {
  useTheme();
  return <View style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={colors.accent} /></View>;
}
