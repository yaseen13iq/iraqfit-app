// إضافة تذكير خاص للمدرب
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Modal } from '@/components/Modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Button, Avatar, inputStyle } from './ui';
import { WhenPicker, fmtWhen } from './WhenPicker';
import { api, type InboxItem } from '@/lib/api';
import { notice } from '@/lib/confirm';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export function ReminderSheet({ visible, onClose, onSaved, memberId, memberName }: { visible: boolean; onClose: () => void; onSaved: () => void; memberId?: string; memberName?: string }) {
  useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [at, setAt] = useState<number | null>(null);
  const [who, setWho] = useState<{ id: string; name: string } | null>(memberId ? { id: memberId, name: memberName || '' } : null);
  const [members, setMembers] = useState<InboxItem[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState('');
  const loadMembers = () => { if (!members) api<any>('/coach/inbox').then((r) => setMembers(r.items)).catch(() => setMembers([])); };
  const save = async () => {
    if (!text.trim() || !at) return;
    setBusy(true);
    try { await api('/coach/reminders', { method: 'POST', body: { text, at, memberId: who?.id } }); setText(''); setAt(null); onSaved(); onClose(); }
    catch (e: any) { notice(tr('تعذّر الحفظ'), e.message); } finally { setBusy(false); }
  };
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose} onShow={loadMembers}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.card }} behavior="padding">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 12 }}>
          <T w="bold" size={22}>{tr('تذكير جديد')}</T>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={tr('إغلاق')}><Ionicons name="close" size={26} color={colors.text} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 24, gap: 14 }} keyboardShouldPersistTaps="handled">
          <TextInput value={text} onChangeText={setText} placeholder={tr('مثال: اتصل بعلي واسأله عن الركبة')} placeholderTextColor={colors.faint} multiline maxLength={300} autoFocus
            style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 14, padding: 12, minHeight: 80, textAlignVertical: 'top', fontSize: 17 }]} accessibilityLabel={tr('نص التذكير')} />
          <T w="semibold" size={14} color={colors.muted}>{tr('عن مشترك (اختياري)')}</T>
          {who ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.accentSoft, borderRadius: 14, padding: 10 }}>
              <Avatar name={who.name} size={34} />
              <T w="semibold" size={15} style={{ flex: 1 }}>{who.name}</T>
              {!memberId ? <Pressable onPress={() => setWho(null)} accessibilityRole="button" accessibilityLabel={tr('إزالة')}><Ionicons name="close-circle" size={22} color={colors.accent} /></Pressable> : null}
            </View>
          ) : (
            <>
              <TextInput value={q} onChangeText={setQ} placeholder={tr('ابحث عن مشترك')} placeholderTextColor={colors.faint} style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 12, paddingHorizontal: 12, height: 42 }]} />
              {q.trim() ? (members || []).filter((m) => m.name.includes(q.trim())).slice(0, 5).map((m) => (
                <Pressable key={m.id} onPress={() => { setWho({ id: m.id, name: m.name }); setQ(''); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 6 }}>
                  <Avatar name={m.name} uri={m.avatarUrl} size={34} />
                  <T size={15}>{m.name}</T>
                </Pressable>
              )) : null}
            </>
          )}
          <T w="semibold" size={14} color={colors.muted}>{tr('متى نذكّرك؟')}</T>
          <WhenPicker value={at} onChange={setAt} from={7 * 60} to={23 * 60 + 30} />
          <Button title={at ? tr('حفظ · {0}', fmtWhen(at)) : tr('اختر الوقت')} onPress={save} loading={busy} disabled={!text.trim() || !at} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

