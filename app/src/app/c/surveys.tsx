// الاستبيانات: إنشاء وإرسال ومتابعة النتائج
import React, { useCallback, useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Modal } from '@/components/Modal';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@/components/Icon';
import { T, Card, Button, Empty, inputStyle } from '@/components/ui';
import { BackLink } from '@/components/BackLink';
import { api } from '@/lib/api';
import { confirm, notice } from '@/lib/confirm';
import { colors, arNum, fmtDate, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { SkeletonList } from '@/components/Skeleton';

type Q = { type: 'rating' | 'text' | 'choice'; text: string; options?: string[] };
const TEMPLATE = (): { title: string; questions: Q[] } => ({
  title: tr('رأيك بالمتابعة هذا الشهر'),
  questions: [
    { type: 'rating', text: tr('ما مدى رضاك عن المتابعة بشكل عام؟') },
    { type: 'rating', text: tr('ما مدى رضاك عن سرعة رد المدرب؟') },
    { type: 'choice', text: tr('ما أكثر ما أفادك؟'), options: [tr('برنامج التمرين'), tr('النظام الغذائي'), tr('المحادثة والمتابعة'), tr('المكالمات')] },
    { type: 'text', text: tr('ما الذي تودّ أن نحسّنه؟') }
  ]
});
const TYPE_LABEL = () => ({ rating: tr('تقييم 1-5'), choice: tr('اختيارات'), text: tr('نص') });

export default function Surveys() {
  useTheme();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<any[] | null>(null);
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(TEMPLATE().title);
  const [qs, setQs] = useState<Q[]>(TEMPLATE().questions);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { api<any>('/coach/surveys').then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const setQ = (i: number, p: Partial<Q>) => setQs((l) => l.map((q, j) => (j === i ? { ...q, ...p } : q)));
  const send = async () => {
    if (!(await confirm(tr('إرسال الاستبيان'), tr('يصل إلى جميع المشتركين الفعّالين في محادثاتهم.'), tr('إرسال')))) return;
    setBusy(true);
    try {
      const r = await api<any>('/coach/surveys', { method: 'POST', body: { title, questions: qs.map((q) => ({ ...q, options: q.type === 'choice' ? (q.options || []).filter((o) => o.trim()) : undefined })), audience: { type: 'all' } } });
      notice(tr('تم إرسال الاستبيان'), tr('لـ {0} مشترك', arNum(r.sent)));
      setOpen(false); load();
    } catch (e: any) { notice(tr('تعذّر الإرسال'), e.message); } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 12 }}>
        <BackLink label={tr('المزيد')} fallback="/coach/more" />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T w="bold" size={30} style={{ lineHeight: 42 }}>{tr('الاستبيانات')}</T>
          <Pressable onPress={() => { setTitle(TEMPLATE().title); setQs(TEMPLATE().questions); setOpen(true); }} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.strong, borderRadius: 999, height: 40, paddingHorizontal: 14 }}>
            <Ionicons name="add" size={18} color={colors.onStrong} />
            <T w="semibold" size={14} color={colors.onStrong}>{tr('استبيان')}</T>
          </Pressable>
        </View>
        {!items ? <SkeletonList /> : !items.length ? <Empty title={tr('لم ترسل أي استبيان بعد')} body={tr('تعرّف على رأي المشتركين في المتابعة. أعددنا لك نموذجاً جاهزاً يمكنك تعديله.')} /> : items.map((s) => (
          <Pressable key={s.id} onPress={() => router.push({ pathname: '/survey/[id]', params: { id: s.id } })} accessibilityRole="button">
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="clipboard" size={22} color={colors.accent} /></View>
              <View style={{ flex: 1 }}>
                <T w="semibold" size={15} numberOfLines={1}>{s.title}</T>
                <T size={13} color={colors.muted}>{tr('{0} · أجاب {1} من {2}', fmtDate(s.createdAt, true), arNum(s.responses), arNum(s.sent))}</T>
              </View>
              <Ionicons name={chev.next} size={18} color={colors.chevron} />
            </Card>
          </Pressable>
        ))}
      </ScrollView>
      <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setOpen(false)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 12 }}>
            <T w="bold" size={22}>{tr('استبيان جديد')}</T>
            <Pressable onPress={() => setOpen(false)} accessibilityRole="button" accessibilityLabel={tr('إغلاق')}><Ionicons name="close" size={26} color={colors.text} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 24, gap: 12 }} keyboardShouldPersistTaps="handled">
            <TextInput value={title} onChangeText={setTitle} placeholder={tr('عنوان الاستبيان')} placeholderTextColor={colors.faint} maxLength={100}
              style={[inputStyle, { backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 14, height: 52, fontSize: 18 }]} />
            {qs.map((q, i) => (
              <Card key={i} style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <T w="bold" size={15} color={colors.accent}>{arNum(i + 1)}</T>
                  <View style={{ flex: 1, flexDirection: 'row', gap: 6 }}>
                    {(['rating', 'choice', 'text'] as const).map((t) => (
                      <Pressable key={t} onPress={() => setQ(i, { type: t, options: t === 'choice' ? q.options || ['', ''] : q.options })} style={{ height: 28, paddingHorizontal: 10, borderRadius: 999, justifyContent: 'center', backgroundColor: q.type === t ? colors.strong : colors.bg }}>
                        <T w="medium" size={12} color={q.type === t ? colors.onStrong : colors.text}>{TYPE_LABEL()[t]}</T>
                      </Pressable>
                    ))}
                  </View>
                  <Pressable onPress={() => setQs((l) => l.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={tr('حذف السؤال')} hitSlop={8}><Ionicons name="trash-outline" size={18} color={colors.danger} /></Pressable>
                </View>
                <TextInput value={q.text} onChangeText={(v) => setQ(i, { text: v })} placeholder={tr('نص السؤال')} placeholderTextColor={colors.faint} maxLength={200}
                  style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 12, paddingHorizontal: 12, height: 46 }]} />
                {q.type === 'choice' ? (
                  <View style={{ gap: 6 }}>
                    {(q.options || []).map((o, j) => (
                      <TextInput key={j} value={o} onChangeText={(v) => setQ(i, { options: (q.options || []).map((x, k) => (k === j ? v : x)) })} placeholder={tr('اختيار {0}', arNum(j + 1))} placeholderTextColor={colors.faint} maxLength={80}
                        style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 10, paddingHorizontal: 12, height: 40, fontSize: 15 }]} />
                    ))}
                    {(q.options || []).length < 6 ? <Pressable onPress={() => setQ(i, { options: [...(q.options || []), ''] })}><T w="semibold" size={13} color={colors.accent}>{tr('+ اختيار')}</T></Pressable> : null}
                  </View>
                ) : null}
              </Card>
            ))}
            {qs.length < 12 ? <Button title={tr('إضافة سؤال')} kind="light" onPress={() => setQs((l) => [...l, { type: 'rating', text: '' }])} /> : null}
            <Button title={tr('إرسال لكل المشتركين الفعّالين')} kind="accent" onPress={send} loading={busy} disabled={!title.trim() || !qs.some((q) => q.text.trim())} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}
