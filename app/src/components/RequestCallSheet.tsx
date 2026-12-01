// المشترك يطلب موعد مكالمة مع المدرب
import React, { useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Button, inputStyle } from './ui';
import { WhenPicker, fmtWhen } from './WhenPicker';
import { api } from '@/lib/api';
import { notice } from '@/lib/confirm';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';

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
      notice(coach ? 'انحجز الموعد' : 'انرسل الطلب', coach ? `وصلت رسالة للمشترك: ${fmtWhen(at)}` : 'المدرب راح يأكد الموعد أو يقترح وقت ثاني.');
      setAt(null); setNote('');
      onDone?.();
      onClose();
    } catch (e: any) { notice('ما انرسل', e.message); } finally { setBusy(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.card }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 12 }}>
          <T w="bold" size={22}>{coach ? 'تحديد موعد مكالمة' : 'طلب موعد مكالمة'}</T>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="إغلاق" hitSlop={8}><Ionicons name="close" size={26} color={colors.text} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 24, gap: 16 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {([['video', 'فيديو', 'videocam'], ['audio', 'صوتية', 'call']] as const).map(([k, l, icon]) => (
              <Pressable key={k} onPress={() => setKind(k)} accessibilityRole="radio" accessibilityState={{ selected: kind === k }}
                style={{ flex: 1, height: 48, borderRadius: 14, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: kind === k ? colors.accent : colors.bg }}>
                <Ionicons name={icon} size={18} color={kind === k ? '#fff' : colors.text} />
                <T w="semibold" size={15} color={kind === k ? '#fff' : colors.text}>مكالمة {l}</T>
              </Pressable>
            ))}
          </View>
          <T w="semibold" size={14} color={colors.muted}>{coach ? 'الوقت (بتوقيت بغداد)' : 'الوقت اللي يناسبك (بتوقيت بغداد)'}</T>
          <WhenPicker value={at} onChange={setAt} />
          <TextInput value={note} onChangeText={setNote} placeholder={coach ? 'ملاحظة للمشترك (اختياري)' : 'شنو تريد تحچي عنه؟ (اختياري)'} placeholderTextColor={colors.faint} maxLength={300} multiline
            style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 14, padding: 12, minHeight: 70, textAlignVertical: 'top' }]} />
          <Button title={at ? `${coach ? 'تحديد الموعد' : 'إرسال الطلب'} · ${fmtWhen(at)}` : 'اختر الوقت'} kind="accent" onPress={submit} loading={busy} disabled={!at} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
