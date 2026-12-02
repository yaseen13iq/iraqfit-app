// الردود الجاهزة: شريط فوق مربع الكتابة عند المدرب
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Modal } from '@/components/Modal';
import { Ionicons } from '@expo/vector-icons';
import { T, Button, inputStyle } from './ui';
import { api, type Message } from '@/lib/api';
import { confirm, notice } from '@/lib/confirm';
import { colors, radius } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

type Reply = { id: string; kind: 'text' | 'audio'; label: string; body: string };

export function SavedReplies({ memberId, upsert }: { memberId: string; upsert: (m: Message) => void }) {
  useTheme();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<Reply[]>([]);
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState('');
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => { api<{ items: Reply[] }>('/coach/replies').then((r) => setItems(r.items)).catch(() => {}); }, []);
  useEffect(() => { if (open) load(); }, [open, load]);

  const send = async (r: Reply) => {
    setBusy(r.id);
    try {
      const m = await api<Message>(`/coach/members/${memberId}/replies/${r.id}`, { method: 'POST' });
      upsert(m);
      setOpen(false);
    } catch (e: any) { notice(tr('تعذّر الإرسال'), e.message); } finally { setBusy(null); }
  };
  const remove = async (r: Reply) => {
    if (!(await confirm(tr('حذف الرد الجاهز'), `«${r.label}»`, tr('حذف'), true))) return;
    await api(`/coach/replies/${r.id}`, { method: 'DELETE' }).catch(() => {});
    load();
  };
  const save = async () => {
    if (!body.trim()) return;
    try {
      await api('/coach/replies', { method: 'POST', body: { kind: 'text', label: label.trim() || body.trim().slice(0, 40), body: body.trim() } });
      setAdding(false); setLabel(''); setBody(''); load();
    } catch (e: any) { notice(tr('تعذّر الحفظ'), e.message); }
  };

  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingTop: 8, gap: 8 }}>
        <Pressable onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: open ? colors.strong : colors.bg, borderRadius: radius.pill, paddingHorizontal: 12, height: 32 }}>
          <Ionicons name="flash" size={14} color={open ? colors.onStrong : colors.accent} />
          <T w="semibold" size={13} color={open ? colors.onStrong : colors.text}>{tr('ردود جاهزة')}</T>
        </Pressable>
      </View>
      {open ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 8, paddingHorizontal: 12, paddingTop: 8 }}>
          {items.map((r) => (
            <Pressable key={r.id} onPress={() => send(r)} onLongPress={() => remove(r)} disabled={!!busy}
              style={{ maxWidth: 220, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accentSoft, borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7, opacity: busy === r.id ? 0.5 : 1 }}>
              {r.kind === 'audio' ? <Ionicons name="mic" size={14} color={colors.accent} /> : null}
              <T w="medium" size={14} color={colors.accent} numberOfLines={1}>{r.label}</T>
            </Pressable>
          ))}
          <Pressable onPress={() => setAdding(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.track, borderStyle: 'dashed', borderRadius: 14, paddingHorizontal: 12, paddingVertical: 7 }}>
            <Ionicons name="add" size={16} color={colors.muted} />
            <T size={14} color={colors.muted}>{tr('رد جديد')}</T>
          </Pressable>
        </ScrollView>
      ) : null}
      <Modal visible={adding} transparent animationType="fade" onRequestClose={() => setAdding(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: 20 }} onPress={() => setAdding(false)}>
          <Pressable style={{ backgroundColor: colors.card, borderRadius: 24, padding: 20, gap: 12 }} onPress={() => {}}>
            <T w="bold" size={19}>{tr('رد جاهز جديد')}</T>
            <TextInput value={label} onChangeText={setLabel} placeholder={tr('اسم مختصر (مثال: طلب صور التقدّم)')} placeholderTextColor={colors.faint} maxLength={40}
              style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 14, paddingHorizontal: 14, height: 48 }]} />
            <TextInput value={body} onChangeText={setBody} placeholder={tr('نص الرد')} placeholderTextColor={colors.faint} multiline
              style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 14, paddingHorizontal: 14, paddingTop: 12, minHeight: 110, textAlignVertical: 'top' }]} />
            <Button title={tr('حفظ')} onPress={save} disabled={!body.trim()} />
            <T size={12} color={colors.faint} style={{ textAlign: 'center' }}>{tr('للحذف: اضغط مطوّلاً على الرد')}</T>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}
