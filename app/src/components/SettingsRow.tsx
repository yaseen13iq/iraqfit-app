// سطر إعدادات بأيقونة ملوّنة
import React from 'react';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { T } from './ui';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';

export function SettingsRow({ icon, color, label, value, onPress, last }: { icon: any; color: string; label: string; value?: string; onPress?: () => void; last?: boolean }) {
  useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, opacity: pressed ? 0.6 : 1 })}>
      <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={18} color="#fff" /></View>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: last ? 0 : 1, borderBottomColor: colors.line, alignSelf: 'stretch', }}>
        <T size={16}>{label}</T>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {value ? <T size={14} color={colors.muted}>{value}</T> : null}
          <Ionicons name={chev.next} size={18} color={colors.chevron} />
        </View>
      </View>
    </Pressable>
  );
}

