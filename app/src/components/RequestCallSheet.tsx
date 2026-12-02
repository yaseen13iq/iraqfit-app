// المشترك يطلب موعد مكالمة مع المدرب
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Modal } from '@/components/Modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Button, inputStyle } from './ui';
import { WhenPicker, fmtWhen } from './WhenPicker';
import { api } from '@/lib/api';
import { notice } from '@/lib/confirm';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export function RequestCallSheet({ visible, onClose, onDone, coachMemberId }: { visible: boolean; onClose: () => void; onDone?: () => void; coachMemberId?: string }) {
  useTheme();
  const insets = useSafeAreaInsets();
  const [at, setAt] = useState<number | null>(null);
  const [kind, setKind] = useState<'video' | 'audio'>('video');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const coach = !!coachMemberId;

  const submit = async () => {
    if (!at) return;
    setBusy(true);
    try {
      await api(coach ? `/coach/members/${coachMemberId}/appointments` : '/appointments', { method: 'POST', body: { at, kind, note } });
      notice(coach ? tr('تم حجز الموعد') : tr('تم إرسال الطلب'), coach ? tr('وصلت رسالة إلى المشترك: {0}', fmtWhen(at)) : tr('سيؤكد المدرب الموعد أو يقترح وقتاً آخر.'));
      setAt(null); setNote('');
      onDone?.();
      onClose();
    } catch (e: any) { notice(tr('تعذّر الإرسال'), e.message); } finally { setBusy(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.card }} behavior="padding">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 12 }}>
          <T w="bold" size={22}>{coach ? tr('تحديد موعد مكالمة') : tr('طلب موعد مكالمة')}</T>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={tr('إغلاق')} hitSlop={8}><Ionicons name="close" size={26} color={colors.text} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 24, gap: 16 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {([['video', tr('فيديو'), 'videocam'], ['audio', tr('صوتية'), 'call']] as const).map(([k, l, icon]) => (
              <Pressable key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ selected: kind === k }}
                style={{ flex: 1, height: 48, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === k ? colors.accent : colors.bg }}>
                <Ionicons name={icon} size={18} color={kind === k ? '#fff' : colors.text} />
                <T w="semibold" size={15} color={kind === k ? '#fff' : colors.text}>{tr('مكالمة {0}', l)}</T>
              </Pressable>
            ))}
          </View>
          <T w="semibold" size={14} color={colors.muted}>{coach ? tr('الوقت (بتوقيت بغداد)') : tr('الوقت المناسب لك (بتوقيت بغداد)')}</T>
          <WhenPicker value={at} onChange={setAt} />
          <TextInput value={note} onChangeText={setNote} placeholder={coach ? tr('ملاحظة للمشترك (اختياري)') : tr('ما الموضوع الذي تودّ مناقشته؟ (اختياري)')} placeholderTextColor={colors.faint} maxLength={300} multiline
            style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 14, padding: 12, minHeight: 70, textAlignVertical: 'top' }]} />
          <Button title={at ? tr('{0} · {1}', coach ? tr('تحديد الموعد') : tr('إرسال الطلب'), fmtWhen(at)) : tr('اختر الوقت')} kind="accent" onPress={submit} loading={busy} disabled={!at} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
