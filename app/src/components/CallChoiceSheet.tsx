// زر الاتصال عند المشترك: اتصال صوتي الآن، فيديو الآن، أو تحديد موعد
import React from 'react';
import { Pressable, View } from 'react-native';
import { Modal } from '@/components/Modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@/components/Icon';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { T } from './ui';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

function Row({ icon, mci, title, sub, onPress, onClose, color = colors.accent }: { icon?: any; mci?: any; title: string; sub: string; onPress: () => void; onClose: () => void; color?: string }) {
  useTheme();
  return (
  <Pressable onPress={() => { onClose(); setTimeout(onPress, 200); }} accessibilityRole="button" accessibilityLabel={title}
    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 18, backgroundColor: pressed ? colors.bg : colors.card })}>
    <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: color === colors.success ? colors.successSoft : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
      {mci ? <MaterialCommunityIcons name={mci} size={24} color={color} /> : <Ionicons name={icon} size={24} color={color} />}
    </View>
    <View style={{ flex: 1 }}>
      <T w="semibold" size={16}>{title}</T>
      <T size={13} color={colors.muted}>{sub}</T>
    </View>
    <Ionicons name={chev.next} size={18} color={colors.faint} />
  </Pressable>
  );
}

export function CallChoiceSheet({ visible, canCall, canSchedule = true, coachName, onClose, onCall, onSchedule }: {
  visible: boolean; canCall: boolean; canSchedule?: boolean; coachName: string; onClose: () => void; onCall: (k: 'audio' | 'video') => void; onSchedule: () => void;
}) {
  useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={onClose} />
      <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 14, paddingBottom: 18 + insets.bottom, gap: 8 }}>
        <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: colors.handle, marginBottom: 4 }} />
        <T w="bold" size={18} style={{ textAlign: 'center' }}>{tr('الاتصال بـ{0}', coachName)}</T>
        {canCall ? (
          <>
            <Row onClose={onClose} icon="call" title={tr('اتصال صوتي الآن')} sub={tr('مكالمة مباشرة ترنّ لدى المدرب')} color={colors.success} onPress={() => onCall('audio')} />
            <Row onClose={onClose} icon="videocam" title={tr('مكالمة فيديو الآن')} sub={tr('تواصل بالصوت والصورة مباشرة')} color={colors.success} onPress={() => onCall('video')} />
          </>
        ) : (
          <View style={{ flexDirection: 'row', gap: 10, alignItems: 'center', backgroundColor: colors.warnSoft, borderRadius: 16, padding: 12 }}>
            <Ionicons name="information-circle" size={20} color={colors.warn} />
            <T size={13} color={colors.warn} style={{ flex: 1 }}>{tr('أوقف المدرب الاتصال المباشر حالياً، ويمكنك حجز موعد مكالمة.')}</T>
          </View>
        )}
        {canSchedule ? <Row onClose={onClose} mci="calendar-clock" title={tr('تحديد موعد مكالمة')} sub={tr('اختر اليوم والوقت المناسب لك')} onPress={onSchedule} /> : null}
      </View>
    </Modal>
  );
}
