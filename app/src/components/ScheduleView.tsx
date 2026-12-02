// الجدول: تمرين اليوم و«تمرّنت اليوم»، التقويم الشهري، الجدول الأسبوعي، ومواعيد المكالمات
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@/components/Icon';
import { T, Card, Button, Empty, Tag } from './ui';
import { ExerciseRow } from './ExercisePicker';
import { RequestCallSheet } from './RequestCallSheet';
import { fmtWhen } from './WhenPicker';
import { api, type Appointment, type DayPlan, type Exercise } from '@/lib/api';
import { realtime } from '@/lib/realtime';
import { confirm, notice } from '@/lib/confirm';
import { colors, arNum, chev } from '@/lib/theme';
import { useNow } from '@/lib/useNow';
import { useTheme } from '@/lib/appearance';
import { tr, weekdays, weekdaysShort, months } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';
import { SkeletonCards } from '@/components/Skeleton';
import { cacheGet, cacheSet } from '@/lib/cache';
import { scrollInsets } from '@/components/TabStack';




const FEEL = ['😫', '😕', '🙂', '😀', '🔥'];

type Sched = {
  month: string; today: string; weekday: number; weekPlan: DayPlan[]; exercises: Exercise[];
  workouts: { day: string; at: number; title: string; feeling: number | null; note: string }[];
  appointments: Appointment[];
};

const addMonth = (m: string, d: number) => { const [y, mo] = m.split('-').map(Number); const t = new Date(Date.UTC(y, mo - 1 + d, 1)); return `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}`; };
const dayOf = (t: number) => new Date(t + 3 * 3600000).toISOString().slice(0, 10);

export function ScheduleView({ coach, memberId, top = 0, header, nativeInsets }: { coach?: boolean; memberId?: string; top?: number; header?: React.ReactNode; nativeInsets?: boolean }) {
  useTheme();
  const base = coach ? `/coach/members/${memberId}` : '';
  const [month, setMonth] = useState<string | null>(null);
  const [s, setS] = useState<Sched | null>(() => cacheGet<Sched>('sched:' + base) || null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [request, setRequest] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow();

  const load = useCallback(async (m?: string | null) => {
    try {
      const d = await api<Sched>(`${base}/schedule${m ? '?month=' + m : ''}`);
      const appts = coach ? (await api<{ items: Appointment[] }>(`${base}/appointments`)).items : (await api<{ items: Appointment[] }>('/appointments')).items;
      const v = { ...d, appointments: appts };
      if (!m) cacheSet('sched:' + base, v);
      setS(v);
      setError(null);
    } catch (e: any) { setError(e.message); }
  }, [base, coach]);
  useFocusEffect(useCallback(() => { load(month); }, [load, month]));
  React.useEffect(() => realtime.on((ev) => { if (ev.type === 'plan' || (ev.type === 'message' && ev.message.kind === 'system')) load(month); }), [load, month]);

  const exById = useMemo(() => new Map((s?.exercises || []).map((e) => [e.id, e])), [s]);
  const done = useMemo(() => new Map((s?.workouts || []).map((w) => [w.day, w])), [s]);
  const today = s?.today || dayOf(now);
  const todayPlan = s ? s.weekPlan[s.weekday] : null;
  const hasPlan = !!s?.weekPlan.some((d) => d && !d.rest);
  const todayDone = done.get(today);

  const markDone = async (feeling?: number) => {
    setBusy(true);
    try {
      await api('/workouts', { method: 'POST', body: { feeling } });
      haptic.success();
      await load(month);
    } catch (e: any) { notice(tr('تعذّر الحفظ'), e.message); } finally { setBusy(false); }
  };
  const undo = async () => {
    if (!(await confirm(tr('إلغاء تسجيل التمرين'), tr('هل تريد إلغاء تسجيل تمرين اليوم؟'), tr('إلغاء التسجيل'), true))) return;
    await api(`/workouts/${today}`, { method: 'DELETE' }).catch(() => {});
    load(month);
  };
  const cancelAppt = async (a: Appointment) => {
    if (!(await confirm(tr('إلغاء الموعد'), fmtWhen(a.at), tr('إلغاء الموعد'), true))) return;
    await api(coach ? `/coach/appointments/${a.id}` : `/appointments/${a.id}`, coach ? { method: 'PATCH', body: { status: 'cancelled' } } : { method: 'DELETE' }).catch((e) => notice(tr('لم يتم'), e.message));
    load(month);
  };

  // شبكة التقويم: تبدأ السبت
  const curMonth = s?.month || today.slice(0, 7);
  const grid = useMemo(() => {
    const [y, m] = curMonth.split('-').map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1));
    const daysIn = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const lead = (first.getUTCDay() + 1) % 7;
    const cells: (string | null)[] = Array.from({ length: lead }, () => null);
    for (let d = 1; d <= daysIn; d++) cells.push(`${curMonth}-${String(d).padStart(2, '0')}`);
    while (cells.length % 7) cells.push(null);
    return cells;
  }, [curMonth]);
  const apptDays = useMemo(() => new Set((s?.appointments || []).filter((a) => a.status !== 'cancelled').map((a) => dayOf(a.at))), [s]);
  const sel = selected || today;
  const selWd = new Date(sel + 'T12:00:00Z').getUTCDay();
  const selPlan = s?.weekPlan[selWd];
  const upcoming = (s?.appointments || []).filter((a) => ['requested', 'scheduled'].includes(a.status) && a.at > now - 3600000).sort((a, b) => a.at - b.at);

  return (
    <ScrollView {...(nativeInsets ? scrollInsets : {})} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: top, paddingHorizontal: 18, paddingBottom: 40, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(month); setRefreshing(false); }} />}>
      {header}
      {!s ? (error ? <Empty title={tr('تعذّر تحميل الجدول')} body={error} /> : <SkeletonCards />) : (
        <>
          {/* تمرين اليوم */}
          {!coach ? (
            <Card dark style={{ gap: 12, padding: 18 }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <T size={13} color={colors.heroMuted}>{tr('{0} · تمرين اليوم', weekdays()[s.weekday])}</T>
                {todayDone ? <Tag label={tr('تم ✓')} tone="success" /> : null}
              </View>
              {!hasPlan ? (
                <T size={15} color={colors.heroMuted}>{tr('لم يحدد المدرب جدولك الأسبوعي بعد. سيظهر هنا فور تحديده.')}</T>
              ) : todayPlan && !todayPlan.rest ? (
                <>
                  <T w="bold" size={26} color="#fff" style={{ lineHeight: 36 }}>{todayPlan.title}</T>
                  {todayPlan.note ? <T size={14} color={colors.heroMuted}>{todayPlan.note}</T> : null}
                  {todayPlan.exercises.length ? <T size={13} color={colors.heroMuted}>{tr('{0} تمارين في الجدول، وتجد شرحها بالفيديو في الأسفل', arNum(todayPlan.exercises.length))}</T> : null}
                </>
              ) : (
                <>
                  <T w="bold" size={24} color="#fff">{tr('يوم راحة 😌')}</T>
                  <T size={14} color={colors.heroMuted}>{tr('الراحة جزء من التمرين. إذا تمرّنت اليوم يمكنك تسجيله.')}</T>
                </>
              )}
              {todayDone ? (
                <View style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: 'rgba(31,157,85,0.18)', borderRadius: 14, padding: 12 }}>
                    <Ionicons name="checkmark-circle" size={24} color="#4ADE80" />
                    <T w="semibold" size={15} color="#fff" style={{ flex: 1 }}>{tr('أحسنت! تم تسجيل تمرين اليوم')}</T>
                    <Pressable onPress={undo} hitSlop={8} accessibilityRole="button"><T size={13} color={colors.heroMuted}>{tr('تراجع')}</T></Pressable>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                    <T size={13} color={colors.heroMuted}>{tr('كيف كان التمرين؟')}</T>
                    <View style={{ flexDirection: 'row', gap: 4 }}>
                      {FEEL.map((e, i) => (
                        <Pressable key={i} onPress={() => markDone(i + 1)} accessibilityRole="button" accessibilityLabel={tr('تقييم {0}', i + 1)}
                          style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: todayDone.feeling === i + 1 ? '#fff' : colors.heroLine }}>
                          <T size={18} style={{ lineHeight: 24 }}>{e}</T>
                        </Pressable>
                      ))}
                    </View>
                  </View>
                </View>
              ) : (
                <Button title={tr('تمرّنت اليوم ✓')} kind="accent" onPress={() => markDone()} loading={busy} style={{ height: 52 }} />
              )}
            </Card>
          ) : null}

          {/* تمارين اليوم المختار */}
          {selPlan && !selPlan.rest && selPlan.exercises.length ? (
            <Card style={{ gap: 2 }}>
              <T w="semibold" size={16} style={{ marginBottom: 4 }}>{tr('تمارين {0}: {1}', sel === today ? tr('اليوم') : weekdays()[selWd], selPlan.title)}</T>
              {selPlan.exercises.map((id, i) => {
                const ex = exById.get(id);
                return ex ? (
                  <View key={id} style={{ borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                    <ExerciseRow ex={ex} onPress={() => router.push({ pathname: '/exercise/[id]', params: { id } })} />
                  </View>
                ) : null;
              })}
            </Card>
          ) : null}

          {/* التقويم */}
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Pressable onPress={() => { const m = addMonth(curMonth, -1); setMonth(m); load(m); }} accessibilityRole="button" accessibilityLabel={tr('الشهر السابق')} hitSlop={10}>
                <Ionicons name={chev.back} size={22} color={colors.text} />
              </Pressable>
              <T w="bold" size={17}>{months()[Number(curMonth.slice(5)) - 1]} {arNum(curMonth.slice(0, 4))}</T>
              <Pressable onPress={() => { const m = addMonth(curMonth, 1); setMonth(m); load(m); }} accessibilityRole="button" accessibilityLabel={tr('الشهر التالي')} hitSlop={10}>
                <Ionicons name={chev.next} size={22} color={colors.text} />
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row' }}>
              {[6, 0, 1, 2, 3, 4, 5].map((w) => <T key={w} size={11} color={colors.faint} style={{ flex: 1, textAlign: 'center' }}>{weekdaysShort()[w]}</T>)}
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
              {grid.map((d, i) => {
                if (!d) return <View key={i} style={{ width: `${100 / 7}%`, height: 46 }} />;
                const wd = new Date(d + 'T12:00:00Z').getUTCDay();
                const planned = !!(s.weekPlan[wd] && !s.weekPlan[wd].rest);
                const isDone = done.has(d);
                const isToday = d === today;
                const missed = planned && !isDone && d < today && d >= dayOf(now - 60 * 86400000);
                const isSel = d === sel;
                return (
                  <Pressable key={d} onPress={() => setSelected(d)} accessibilityRole="button" accessibilityLabel={d}
                    style={{ width: `${100 / 7}%`, height: 46, alignItems: 'center', justifyContent: 'center' }}>
                    <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center',
                      backgroundColor: isDone ? colors.success : isSel ? colors.strong : 'transparent',
                      borderWidth: planned && !isDone ? 1.5 : 0, borderColor: missed ? '#F5B4AE' : isToday ? colors.accent : colors.accent + '55' }}>
                      <T w={isToday || isDone ? 'bold' : 'regular'} size={14} color={isDone ? '#fff' : isSel ? colors.onStrong : isToday ? colors.accent : colors.text} style={{ lineHeight: 20 }}>{arNum(Number(d.slice(8)))}</T>
                    </View>
                    {apptDays.has(d) ? <View style={{ position: 'absolute', bottom: 2, width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent }} /> : null}
                  </Pressable>
                );
              })}
            </View>
            <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap', justifyContent: 'center' }}>
              {[[colors.success, tr('تمرّن'), true], [colors.accent + '55', tr('يوم تمرين'), false], [colors.accent, tr('موعد مكالمة'), true]].map(([c, l, fill]: any) => (
                <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: fill ? c : 'transparent', borderWidth: fill ? 0 : 1.5, borderColor: c }} />
                  <T size={11} color={colors.muted}>{l}</T>
                </View>
              ))}
            </View>
            {done.get(sel) ? (
              <T size={13} color={colors.success}>{tr('✓ تمرّن {0}: {1}{2}', sel === today ? tr('اليوم') : tr('بهذا اليوم'), done.get(sel)!.title, done.get(sel)!.feeling ? ' ' + FEEL[done.get(sel)!.feeling! - 1] : '')}</T>
            ) : null}
          </Card>

          {/* المواعيد */}
          <Card style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <T w="semibold" size={16}>{tr('مواعيد المكالمات')}</T>
              <Pressable onPress={() => setRequest(true)} accessibilityRole="button" hitSlop={8} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                <Ionicons name="add-circle" size={18} color={colors.accent} />
                <T w="semibold" size={14} color={colors.accent}>{coach ? tr('موعد جديد') : tr('طلب موعد')}</T>
              </Pressable>
            </View>
            {upcoming.length ? upcoming.map((a, i) => (
              <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={a.kind === 'video' ? 'videocam' : 'call'} size={18} color={colors.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <T w="semibold" size={15}>{fmtWhen(a.at)}</T>
                  <T size={12} color={a.status === 'requested' ? colors.warn : colors.success}>{a.status === 'requested' ? (coach ? tr('طلب من المشترك، بانتظار تأكيدك') : tr('بانتظار تأكيد المدرب')) : tr('مؤكد')}{a.note ? ' · ' + a.note : ''}</T>
                </View>
                {coach && a.status === 'requested' ? (
                  <Pressable onPress={async () => { await api(`/coach/appointments/${a.id}`, { method: 'PATCH', body: { status: 'scheduled' } }).catch((e) => notice(tr('لم يتم'), e.message)); load(month); }} accessibilityRole="button" hitSlop={6}
                    style={{ backgroundColor: colors.success, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 4 }}>
                    <T w="semibold" size={13} color="#fff">{tr('تأكيد')}</T>
                  </Pressable>
                ) : null}
                <Pressable onPress={() => cancelAppt(a)} accessibilityRole="button" accessibilityLabel={tr('إلغاء الموعد')} hitSlop={8}><Ionicons name="close-circle-outline" size={22} color={colors.faint} /></Pressable>
              </View>
            )) : <T size={14} color={colors.muted}>{coach ? tr('لا توجد مواعيد قادمة.') : tr('هل تريد التحدث مع المدرب في وقت محدد؟ اطلب موعداً وسيؤكده لك.')}</T>}
          </Card>

          {/* الجدول الأسبوعي */}
          <Card style={{ gap: 2 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
              <T w="semibold" size={16}>{tr('الجدول الأسبوعي')}</T>
              {coach ? (
                <Pressable onPress={() => router.push({ pathname: '/c/plan/[id]', params: { id: String(memberId) } })} accessibilityRole="button" hitSlop={8}>
                  <T w="semibold" size={14} color={colors.accent}>{hasPlan ? tr('تعديل') : tr('تحديد الجدول')}</T>
                </Pressable>
              ) : null}
            </View>
            {hasPlan ? [6, 0, 1, 2, 3, 4, 5].map((w, i) => {
              const d = s.weekPlan[w];
              return (
                <View key={w} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                  <T w={w === s.weekday ? 'bold' : 'regular'} size={14} color={w === s.weekday ? colors.accent : colors.muted} style={{ width: 70 }}>{weekdays()[w]}</T>
                  <T w="semibold" size={15} color={d && !d.rest ? colors.text : colors.faint} style={{ flex: 1 }} numberOfLines={1}>{d && !d.rest ? d.title : tr('راحة')}</T>
                  {d && !d.rest && d.exercises.length ? <T size={12} color={colors.faint}>{tr('{0} تمارين', arNum(d.exercises.length))}</T> : null}
                </View>
              );
            }) : <T size={14} color={colors.muted}>{coach ? tr('حدّد أيام التمرين ليراها المشترك ونعرف مدى التزامه.') : tr('لم يحدد المدرب جدولك بعد.')}</T>}
          </Card>
        </>
      )}
      <RequestCallSheet visible={request} onClose={() => setRequest(false)} onDone={() => load(month)} coachMemberId={coach ? memberId : undefined} />
    </ScrollView>
  );
}
