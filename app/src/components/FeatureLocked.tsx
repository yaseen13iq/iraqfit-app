// شاشة بدل الميزة الموقوفة عن الحساب: السبب ولحد متى
import React from 'react';
import { View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T } from './ui';
import { colors, fmtDate } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import type { FeatureState } from '@/lib/api';

export function FeatureLocked({ f, title }: { f: FeatureState; title: string }) {
  useTheme();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 10, backgroundColor: colors.bg }}>
      <View style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: colors.warnSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="lock-closed" size={34} color={colors.warn} />
      </View>
      <T w="bold" size={22} style={{ textAlign: 'center' }}>{title}</T>
      <T size={15} color={colors.muted} style={{ textAlign: 'center', lineHeight: 24 }}>{f.blocked ? tr('هاي الميزة موقوفة عن حسابك.') : tr('هاي الميزة غير متاحة حالياً.')}</T>
      {f.reason ? <T size={14} color={colors.text2} style={{ textAlign: 'center' }}>{tr('السبب: {0}', f.reason)}</T> : null}
      {f.until ? <T size={13} color={colors.muted}>{tr('ترجع بتاريخ {0}', fmtDate(f.until, true))}</T> : null}
    </View>
  );
}
