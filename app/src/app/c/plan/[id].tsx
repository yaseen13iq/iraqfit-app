// تحديد الجدول الأسبوعي للمشترك
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Modal } from '@/components/Modal';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, Button, Avatar, inputStyle } from '@/components/ui';
import { ExercisePicker, ExerciseRow } from '@/components/ExercisePicker';
import { api, type DayPlan, type Exercise, type InboxItem } from '@/lib/api';
import { notice } from '@/lib/confirm';
import { colors, arNum, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr, weekdays } from '@/lib/i18n';


const ORDER = [6, 0, 1, 2, 3, 4, 5];
const PRESETS = () => ([tr('صدر وتراي'), tr('ظهر وباي'), tr('أرجل'), tr('أكتاف'), tr('كارديو'), tr('جسم كامل'), tr('بطن وكارديو')]);
const empty = (): DayPlan => ({ rest: true, title: '', note: '', exercises: [] });

export default function PlanEditor() {
  useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [plan, setPlan] = useState<DayPlan[] | null>(null);
  const [name, setName] = useState('');
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [open, setOpen] = useState<number | null>(null);
  const [picker, setPicker] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [applyOpen, setApplyOpen] = useState(false);
  const [members, setMembers] = useState<InboxItem[]>([]);
  const [chosen, setChosen] = useState<string[]>([]);

  useEffect(() => {
    api<any>(`/coach/members/${id}`).then((m) => {
      setName(m.name);
      const p = Array.from({ length: 7 }, (_, i) => (m.weekPlan && m.weekPlan[i]) || empty());
      setPlan(p);
      const today = new Date(Date.now() + 3 * 3600000).getUTCDay();
      setOpen(today);
    }).catch((e) => notice(tr('تعذّر تحميل الجدول'), e.message));
    api<any>('/exercises').then((r) => setExercises(r.items)).catch(() => {});
  }, [id]);
  const exById = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  const setDay = (i: number, p: Partial<DayPlan>) => setPlan((prev) => prev!.map((d, j) => (j === i ? { ...d, ...p } : d)));
  const save = async (andApply?: string[]) => {
    if (!plan) return;
    setBusy(true);
    try {
      await api(`/coach/members/${id}/plan`, { method: 'PUT', body: { weekPlan: plan } });
      if (andApply && andApply.length) await api('/coach/plan/apply', { method: 'POST', body: { weekPlan: plan, memberIds: andApply } });
      notice(tr('تم حفظ الجدول'), andApply && andApply.length ? tr('وتم تطبيقه على {0} مشترك آخر', arNum(andApply.length)) : tr('وصل إشعار إلى المشترك'));
      if (router.canGoBack()) router.back(); else router.replace({ pathname: '/c/member/[id]', params: { id: String(id) } });
    } catch (e: any) { notice(tr('تعذّر الحفظ'), e.message); } finally { setBusy(false); }
  };
  const openApply = async () => {
    setApplyOpen(true);
    if (!members.length) api<any>('/coach/inbox').then((r) => setMembers(r.items.filter((m: InboxItem) => m.id !== id && m.subscription?.state === 'active'))).catch(() => {});
  };
  const days = plan ? plan.filter((d) => !d.rest).length : 0;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace({ pathname: '/c/member/[id]', params: { id: String(id) } }))} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Pressable>
        <Pressable onPress={() => save()} disabled={busy || !plan} accessibilityRole="button" style={{ height: 44, justifyContent: 'center', paddingHorizontal: 12, opacity: busy ? 0.5 : 1 }}>
          <T w="bold" size={16} color={colors.accent}>{tr('حفظ')}</T>
        </Pressable>
      </View>
      {!plan ? <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 10 }} keyboardShouldPersistTaps="handled">
          <View style={{ marginBottom: 6 }}>
            <T w="semibold" size={13} color={colors.accent}>{name}</T>
            <T w="bold" size={28} style={{ lineHeight: 40 }}>{tr('الجدول الأسبوعي')}</T>
            <T size={14} color={colors.muted}>{tr('{0} أيام تمرين · يرى المشترك تمرين كل يوم ويسجّل «تمرّنت اليوم»', arNum(days))}</T>
          </View>
          {ORDER.map((i) => {
            const d = plan[i];
            const expanded = open === i;
            return (
              <Card key={i} style={{ padding: 0, overflow: 'hidden' }}>
                <Pressable onPress={() => setOpen(expanded ? null : i)} accessibilityRole="button" accessibilityState={{ expanded }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14 }}>
                  <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: d.rest ? colors.bg : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name={d.rest ? 'bed-outline' : 'barbell'} size={20} color={d.rest ? colors.faint : colors.accent} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <T w="semibold" size={16}>{weekdays()[i]}</T>
                    <T size={13} color={d.rest ? colors.faint : colors.muted} numberOfLines={1}>{d.rest ? tr('راحة') : tr('{0}{1}', d.title || tr('تمرين'), d.exercises.length ? ' · ' + arNum(d.exercises.length) + tr(' تمارين') : '')}</T>
                  </View>
                  <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={20} color={colors.faint} />
                </Pressable>
                {expanded ? (
                  <View style={{ paddingHorizontal: 14, paddingBottom: 14, gap: 12 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <T size={15}>{tr('يوم تمرين')}</T>
                      <Switch value={!d.rest} onValueChange={(v) => setDay(i, { rest: !v, title: v && !d.title ? PRESETS()[0] : d.title })} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" />
                    </View>
                    {!d.rest ? (
                      <>
                        <TextInput value={d.title} onChangeText={(v) => setDay(i, { title: v })} placeholder={tr('مثال: صدر وتراي')} placeholderTextColor={colors.faint} maxLength={60}
                          style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 14, paddingHorizontal: 14, height: 48 }]} accessibilityLabel={tr('عنوان التمرين')} />
                        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                          {PRESETS().map((p) => (
                            <Pressable key={p} onPress={() => setDay(i, { title: p })} style={{ height: 32, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center', backgroundColor: d.title === p ? colors.strong : colors.bg }}>
                              <T w="medium" size={13} color={d.title === p ? colors.onStrong : colors.text}>{p}</T>
                            </Pressable>
                          ))}
                        </ScrollView>
                        <TextInput value={d.note} onChangeText={(v) => setDay(i, { note: v })} placeholder={tr('ملاحظة لليوم (اختياري): إحماء 10 دقائق، راحة 90 ثانية…')} placeholderTextColor={colors.faint} multiline maxLength={400}
                          style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 14, padding: 12, minHeight: 60, textAlignVertical: 'top' }]} />
                        {d.exercises.map((eid) => {
                          const ex = exById.get(eid);
                          return ex ? (
                            <ExerciseRow key={eid} ex={ex} right={
                              <Pressable onPress={() => setDay(i, { exercises: d.exercises.filter((x) => x !== eid) })} accessibilityRole="button" accessibilityLabel={tr('إزالة')} hitSlop={8}>
                                <Ionicons name="remove-circle" size={24} color={colors.danger} />
                              </Pressable>
                            } />
                          ) : null;
                        })}
                        <Pressable onPress={() => setPicker(i)} accessibilityRole="button" style={{ height: 44, borderRadius: 12, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.accent + '55', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                          <Ionicons name="add" size={18} color={colors.accent} />
                          <T w="semibold" size={14} color={colors.accent}>{tr('إضافة تمارين من المكتبة')}</T>
                        </Pressable>
                      </>
                    ) : null}
                  </View>
                ) : null}
              </Card>
            );
          })}
          <Button title={tr('حفظ وإرسال للمشترك')} onPress={() => save()} loading={busy} style={{ marginTop: 6 }} />
          <Button title={tr('حفظ وتطبيقه على مشتركين آخرين')} kind="light" onPress={openApply} />
        </ScrollView>
      )}
      <ExercisePicker visible={picker !== null} multi title={tr('تمارين اليوم')} selected={picker !== null && plan ? plan[picker].exercises : []}
        onClose={() => setPicker(null)} onDone={(ids) => { if (picker !== null) setDay(picker, { exercises: ids }); setPicker(null); }} />
      <Modal visible={applyOpen} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setApplyOpen(false)}>
        <View style={{ flex: 1, backgroundColor: colors.bg, padding: 18, paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 12, gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T w="bold" size={20}>{tr('نفس الجدول لـ')}</T>
            <Pressable onPress={() => setApplyOpen(false)} accessibilityRole="button" accessibilityLabel={tr('إغلاق')}><Ionicons name="close" size={26} color={colors.text} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ gap: 2 }}>
            {members.map((m) => {
              const on = chosen.includes(m.id);
              return (
                <Pressable key={m.id} onPress={() => setChosen((c) => (on ? c.filter((x) => x !== m.id) : [...c, m.id]))} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                  <Avatar name={m.name} uri={m.avatarUrl} size={40} />
                  <T size={15} style={{ flex: 1 }}>{m.name}</T>
                  <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? colors.accent : colors.faint} />
                </Pressable>
              );
            })}
          </ScrollView>
          <Button title={tr('حفظ وتطبيق على {0} مشترك', arNum(chosen.length))} disabled={!chosen.length} loading={busy} onPress={() => { setApplyOpen(false); save(chosen); }} />
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}
