// شارة التصنيف الملوّنة
import React from 'react';
import { View } from 'react-native';
import { T } from './ui';
import { tagColors } from '@/lib/tags';
import { useTheme } from '@/lib/appearance';

export function TagPill({ tag }: { tag: string }) {
  useTheme();
  const [fg, bg] = tagColors(tag);
  return <View style={{ backgroundColor: bg, borderRadius: 999, paddingHorizontal: 8 }}><T w="semibold" size={11} color={fg} style={{ lineHeight: 19 }}>{tag}</T></View>;
}

