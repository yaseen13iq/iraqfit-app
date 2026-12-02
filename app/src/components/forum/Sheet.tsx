// قائمة خيارات من الأسفل (مثل إنستغرام) وشاشة البلاغ
import React, { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Button, inputStyle } from '../ui';
import { Modal } from '../Modal';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, useForum } from '@/lib/forum';
import { notice } from '@/lib/confirm';

export type SheetItem = { label: string; icon: any; danger?: boolean; onPress: () => void };

function Row({ it, onClose, last }: { it: SheetItem; onClose: () => void; last: boolean }) {
  useTheme();
  return (
    <Pressable onPress={() => { onClose(); setTimeout(it.onPress, 250); }} accessibilityRole="button"
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 15, paddingHorizontal: 16, borderBottomWidth: last ? 0 : 0.5, borderBottomColor: colors.line, backgroundColor: pressed ? colors.pressed : 'transparent' })}>
      <Ionicons name={it.icon} size={22} color={it.danger ? colors.danger : colors.text} />
      <T w="medium" size={16} color={it.danger ? colors.danger : colors.text}>{it.label}</T>
    </Pressable>
  );
}

export function ActionSheet({ visible, onClose, items, title }: { visible: boolean; onClose: () => void; items: SheetItem[]; title?: string }) {
  useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={onClose} />
      <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10, paddingBottom: insets.bottom + 12, paddingHorizontal: 12, gap: 10 }}>
        <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: colors.handle }} />
        {title ? <T w="semibold" size={15} color={colors.muted} style={{ textAlign: 'center' }}>{title}</T> : null}
        <View style={{ backgroundColor: colors.card, borderRadius: 18, overflow: 'hidden' }}>
          {items.map((it, i) => <Row key={i} it={it} onClose={onClose} last={i === items.length - 1} />)}
        </View>
        <Pressable onPress={onClose} accessibilityRole="button" style={{ backgroundColor: colors.card, borderRadius: 18, paddingVertical: 15, alignItems: 'center' }}>
          <T w="semibold" size={16}>{tr('إلغاء')}</T>
        </Pressable>
      </View>
    </Modal>
  );
}

export function ReportSheet({ target, onClose }: { target: { type: string; id: string } | null; onClose: () => void }) {
  useTheme();
  const insets = useSafeAreaInsets();
  const { config } = useForum();
  const [reason, setReason] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const reasons = config?.reasons || ['إساءة أو تنمّر', 'محتوى غير لائق', 'إزعاج أو سبام', 'معلومات كاذبة', 'انتحال شخصية', 'غير ذلك'];
  const close = () => { setReason(null); setNote(''); onClose(); };
  const send = async () => {
    if (!target || !reason) return;
    setBusy(true);
    try {
      await fapi('/reports', { method: 'POST', body: { targetType: target.type, targetId: target.id, reason, note } });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      close();
      notice(tr('شكراً على البلاغ'), tr('فريق عراق فيت راح يراجعه بأسرع وقت. هويتك ما تبين لصاحب المحتوى.'));
    } catch (e: any) { notice(tr('ما انرسل'), e.message); } finally { setBusy(false); }
  };
  return (
    <Modal visible={!!target} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={close} />
      <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 16, paddingBottom: insets.bottom + 16, gap: 12 }}>
        <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: colors.handle }} />
        <T w="bold" size={19} style={{ textAlign: 'center' }}>{tr('إبلاغ')}</T>
        <T size={14} color={colors.muted} style={{ textAlign: 'center' }}>{tr('ليش تبلّغ عن هذا؟')}</T>
        <View style={{ backgroundColor: colors.card, borderRadius: 18, overflow: 'hidden' }}>
          {reasons.map((r, i) => (
            <Pressable key={r} onPress={() => setReason(r)} accessibilityRole="radio" accessibilityState={{ selected: reason === r }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14, paddingHorizontal: 16, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.line }}>
              <T w="medium" size={16} style={{ flex: 1 }}>{tr(r)}</T>
              <Ionicons name={reason === r ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={reason === r ? colors.accent : colors.chevron} />
            </Pressable>
          ))}
        </View>
        {reason ? <TextInput value={note} onChangeText={setNote} placeholder={tr('تفاصيل إضافية (اختياري)')} placeholderTextColor={colors.placeholder} style={inputStyle} maxLength={500} accessibilityLabel={tr('تفاصيل إضافية (اختياري)')} /> : null}
        <Button title={tr('إرسال البلاغ')} kind="accent" disabled={!reason} loading={busy} onPress={send} />
      </View>
    </Modal>
  );
}
