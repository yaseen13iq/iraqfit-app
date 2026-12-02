// الاستبيان: المشترك يجاوب، والمدرب يشوف النتائج
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, Button, Empty, inputStyle } from '@/components/ui';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { notice } from '@/lib/confirm';
import { colors, arNum, fmtDate, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

type Q = { id: string; type: 'rating' | 'text' | 'choice'; text: string; options?: string[] };

function Results({ id }: { id: string }) {
  useTheme();
  const [r, setR] = useState<any>(null);
  useEffect(() => { api(`/coach/surveys/${id}`).then(setR).catch(() => setR(false)); }, [id]);
  if (r === null) return <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />;
  if (r === false) return <Empty title={tr('تعذّر تحميل النتائج')} />;
  return (
    <View style={{ gap: 14 }}>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <Card style={{ flex: 1 }}><T size={12} color={colors.muted}>{tr('أُرسل إلى')}</T><T w="bold" size={26}>{arNum(r.sent)}</T></Card>
        <Card style={{ flex: 1 }}><T size={12} color={colors.muted}>{tr('أجابوا')}</T><T w="bold" size={26}>{arNum(r.responses.length)}</T></Card>
        <Card style={{ flex: 1 }}><T size={12} color={colors.muted}>{tr('النسبة')}</T><T w="bold" size={26}>{r.sent ? arNum(Math.round((r.responses.length / r.sent) * 100)) + '%' : '—'}</T></Card>
      </View>
      {r.questions.map((q: Q, i: number) => {
        const sm = r.summary[i];
        return (
          <Card key={q.id} style={{ gap: 10 }}>
            <T w="semibold" size={16}>{arNum(i + 1)}. {q.text}</T>
            {q.type === 'rating' ? (
              <>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                  <T w="bold" size={32} color={colors.accent}>{sm.avg ? arNum(String(sm.avg)).replace('.', '.') : '—'}</T>
                  <T size={14} color={colors.muted}>{tr('من 5 · {0} تقييم', arNum(sm.count))}</T>
                </View>
                {[5, 4, 3, 2, 1].map((n) => (
                  <View key={n} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <T size={13} style={{ width: 22 }}>{arNum(n)}★</T>
                    <View style={{ flex: 1, height: 8, borderRadius: 4, backgroundColor: colors.bg, overflow: 'hidden' }}>
                      <View style={{ width: `${sm.count ? (sm.dist[n - 1] / sm.count) * 100 : 0}%`, height: 8, backgroundColor: colors.accent, borderRadius: 4 }} />
                    </View>
                    <T size={12} color={colors.muted} style={{ width: 22 }}>{arNum(sm.dist[n - 1])}</T>
                  </View>
                ))}
              </>
            ) : q.type === 'choice' ? q.options!.map((o, j) => (
              <View key={o} style={{ gap: 4 }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><T size={14}>{o}</T><T size={13} color={colors.muted}>{arNum(sm.options[j])}</T></View>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.bg, overflow: 'hidden' }}>
                  <View style={{ width: `${sm.count ? (sm.options[j] / sm.count) * 100 : 0}%`, height: 8, backgroundColor: colors.accent, borderRadius: 4 }} />
                </View>
              </View>
            )) : (
              r.responses.filter((x: any) => x.answers[q.id]).slice(0, 30).map((x: any) => (
                <View key={x.memberId} style={{ backgroundColor: colors.bg, borderRadius: 12, padding: 10 }}>
                  <T size={14}>{x.answers[q.id]}</T>
                  <T size={12} color={colors.muted}>{x.name} · {fmtDate(x.createdAt)}</T>
                </View>
              ))
            )}
          </Card>
        );
      })}
    </View>
  );
}

export default function Survey() {
  useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const insets = useSafeAreaInsets();
  const coach = me?.role === 'coach';
  const [s, setS] = useState<{ title: string; questions: Q[]; closed: boolean; answers: Record<string, any> | null } | null>(null);
  const [answers, setAnswers] = useState<Record<string, any>>({});
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [title, setTitle] = useState('');

  useEffect(() => {
    if (coach) { api<any>(`/coach/surveys/${id}`).then((r) => setTitle(r.title)).catch(() => {}); return; }
    api<any>(`/surveys/${id}`).then((r) => { setS(r); setTitle(r.title); if (r.answers) { setAnswers(r.answers); setDone(true); } }).catch((e) => notice(tr('تعذّر فتح الاستبيان'), e.message));
  }, [id, coach]);

  const submit = async () => {
    setBusy(true);
    try { await api(`/surveys/${id}/responses`, { method: 'POST', body: { answers } }); setDone(true); } catch (e: any) { notice(tr('تعذّر الإرسال'), e.message); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6, alignSelf: 'flex-start' }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View>
          <T w="semibold" size={13} color={colors.accent}>{coach ? tr('نتائج الاستبيان') : tr('استبيان من المدرب')}</T>
          <T w="bold" size={26} style={{ lineHeight: 38 }}>{title}</T>
        </View>
        {coach ? <Results id={String(id)} /> : !s ? <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} /> : done ? (
          <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 30 }}>
            <Ionicons name="checkmark-circle" size={54} color={colors.success} />
            <T w="bold" size={20}>{tr('شكراً على رأيك')}</T>
            <T size={14} color={colors.muted} style={{ textAlign: 'center' }}>{tr('وصلت إجاباتك إلى المدرب، وستساعده على تطوير المتابعة.')}</T>
            {!s.closed ? <Pressable onPress={() => setDone(false)} hitSlop={8}><T w="semibold" size={14} color={colors.accent}>{tr('تعديل الإجابات')}</T></Pressable> : null}
          </Card>
        ) : s.closed ? <Empty title={tr('الاستبيان مغلق')} /> : (
          <>
            {s.questions.map((q, i) => (
              <Card key={q.id} style={{ gap: 12 }}>
                <T w="semibold" size={16}>{arNum(i + 1)}. {q.text}</T>
                {q.type === 'rating' ? (
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Pressable key={n} onPress={() => setAnswers((a) => ({ ...a, [q.id]: n }))} accessibilityRole="radio" accessibilityState={{ selected: answers[q.id] === n }} accessibilityLabel={tr('{0} من 5', n)}
                        style={{ width: 54, height: 54, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: answers[q.id] >= n ? colors.accent : colors.bg }}>
                        <Ionicons name="star" size={24} color={answers[q.id] >= n ? '#fff' : colors.chevron} />
                      </Pressable>
                    ))}
                  </View>
                ) : q.type === 'choice' ? (
                  <View style={{ gap: 8 }}>
                    {q.options!.map((o) => (
                      <Pressable key={o} onPress={() => setAnswers((a) => ({ ...a, [q.id]: o }))} accessibilityRole="radio" accessibilityState={{ selected: answers[q.id] === o }}
                        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: 14, backgroundColor: answers[q.id] === o ? colors.accentSoft : colors.bg }}>
                        <Ionicons name={answers[q.id] === o ? 'radio-button-on' : 'radio-button-off'} size={20} color={answers[q.id] === o ? colors.accent : colors.faint} />
                        <T size={15}>{o}</T>
                      </Pressable>
                    ))}
                  </View>
                ) : (
                  <TextInput value={answers[q.id] || ''} onChangeText={(v) => setAnswers((a) => ({ ...a, [q.id]: v }))} multiline placeholder={tr('اكتب رأيك بصراحة')} placeholderTextColor={colors.faint}
                    style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 14, padding: 12, minHeight: 90, textAlignVertical: 'top' }]} />
                )}
              </Card>
            ))}
            <Button title={tr('إرسال')} kind="accent" onPress={submit} loading={busy} disabled={!Object.values(answers).some((v) => v !== '' && v !== undefined)} />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
