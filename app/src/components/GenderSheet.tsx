// اختيار الجنس (اختياري، للإحصائيات فقط): يطلع مرة وحدة للمشترك، ويقدر يغيّره من حسابي
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T } from './ui';
import { Modal } from './Modal';
import { api } from '@/lib/api';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { useSession } from '@/lib/session';
import { tr } from '@/lib/i18n';

export const GENDER_LABEL: Record<string, string> = { m: 'ذكر', f: 'أنثى', x: 'ما حددت' };

function Opt({ g, icon, label, on, busy, onPick }: { g: 'm' | 'f'; icon: any; label: string; on: boolean; busy: boolean; onPick: (g: 'm' | 'f') => void }) {
  useTheme();
  return (
    <Pressable disabled={busy} onPress={() => onPick(g)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={label}
      style={({ pressed }) => ({ flex: 1, alignItems: 'center', gap: 8, paddingVertical: 20, borderRadius: 20, backgroundColor: on ? colors.accentSoft : colors.card, borderWidth: 2, borderColor: on ? colors.accent : 'transparent', opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={icon} size={34} color={colors.accent} />
      <T w="semibold" size={16}>{label}</T>
    </Pressable>
  );
}

export function GenderSheet({ visible, onClose, first }: { visible: boolean; onClose: () => void; first?: boolean }) {
  useTheme();
  const insets = useSafeAreaInsets();
  const { me, refresh } = useSession();
  const [busy, setBusy] = useState(false);
  const pick = async (g: 'm' | 'f' | 'skip') => {
    setBusy(true);
    Haptics.selectionAsync().catch(() => {});
    try { await api('/me/profile', { method: 'PATCH', body: { gender: g } }); await refresh(); } catch {} finally { setBusy(false); onClose(); }
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => (first ? pick('skip') : onClose())} />
      <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, paddingBottom: insets.bottom + 18, gap: 14 }}>
        <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: colors.handle }} />
        <View style={{ gap: 4 }}>
          <T w="bold" size={20} style={{ textAlign: 'center' }}>{tr('ذكر أم أنثى؟')}</T>
          <T size={14} color={colors.muted} style={{ textAlign: 'center' }}>{tr('اختياري، لنطوّر عراق فيت بشكل أفضل. لا يظهر لأي أحد.')}</T>
        </View>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Opt g="m" icon="man" label={tr('ذكر')} on={me?.gender === 'm'} busy={busy} onPick={pick} />
          <Opt g="f" icon="woman" label={tr('أنثى')} on={me?.gender === 'f'} busy={busy} onPick={pick} />
        </View>
        <Pressable disabled={busy} onPress={() => pick('skip')} accessibilityRole="button" style={{ alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 20 }}>
          <T w="medium" color={colors.muted}>{tr('أفضّل عدم التحديد')}</T>
        </Pressable>
      </View>
    </Modal>
  );
}
