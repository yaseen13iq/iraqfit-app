// لوحة المتابعة: منو يحتاج انتباهك اليوم
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, Avatar, Empty } from '@/components/ui';
import { fmtWhen } from '@/components/WhenPicker';
import { api } from '@/lib/api';
import { realtime } from '@/lib/realtime';
import { notice } from '@/lib/confirm';
import { startCall } from '@/lib/startCall';
import { colors, arNum, fmtRelative, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr, trKey, type TKey } from '@/lib/i18n';
import { useTabBarSpace } from '@/components/TabBar';

type Item = { memberId: string | null; name: string | null; avatarUrl: string | null; detail: string; at: number; appointmentId?: string; reminderId?: string; kind?: 'audio' | 'video'; overdue?: boolean; daysLeft?: number; tk?: TKey };
type Data = { counts: Record<string, number>; sections: Record<string, Item[]> };

const sections = (): { key: string; title: string; icon: any; color: string; bg: string; hint: string }[] => [
  { key: 'reminders', title: tr('تذكيراتك'), icon: 'alarm', color: colors.warn, bg: colors.warnSoft, hint: tr('تذكيرات كتبتها لنفسك') },
  { key: 'requests', title: tr('طلبات مكالمة'), icon: 'call', color: colors.accent, bg: colors.accentSoft, hint: tr('مشتركون طلبوا موعد اتصال') },
  { key: 'today', title: tr('مكالمات اليوم'), icon: 'videocam', color: colors.accent, bg: colors.accentSoft, hint: tr('مواعيد خلال 24 ساعة') },
  { key: 'needsReply', title: tr('ينتظرون ردك'), icon: 'chatbubble-ellipses', color: colors.danger, bg: colors.dangerSoft, hint: tr('رسائل لم تردّ عليها') },
  { key: 'noWorkout', title: tr('لم يتمرّنوا'), icon: 'barbell', color: colors.warn, bg: colors.warnSoft, hint: tr('3 أيام أو أكثر بدون تسجيل تمرين') },
  { key: 'waiting', title: tr('لم يردّوا عليك'), icon: 'hourglass', color: colors.muted, bg: colors.bubble, hint: tr('راسلتهم ولم يردّوا منذ يومين أو أكثر') },
  { key: 'expiring', title: tr('اشتراكهم على وشك الانتهاء'), icon: 'time', color: colors.warn, bg: colors.warnSoft, hint: tr('خلال 7 أيام') },
  { key: 'expired', title: tr('انتهى اشتراكهم'), icon: 'close-circle', color: colors.danger, bg: colors.dangerSoft, hint: tr('خلال آخر أسبوعين ولم يجدّدوا') },
  { key: 'noCheckin', title: tr('لم يسجّلوا أوزانهم'), icon: 'scale', color: colors.success, bg: colors.successSoft, hint: tr('أكثر من أسبوعين') },
  { key: 'notJoined', title: tr('لم يدخلوا التطبيق'), icon: 'person-add', color: colors.muted, bg: colors.bubble, hint: tr('أرسل لهم كود دخول جديد') }
];

export default function Followup() {
  const tabSpace = useTabBarSpace();
  useTheme();
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const load = useCallback(async () => { try { setData(await api('/coach/followup')); setError(null); } catch (e: any) { setError(e.message); } }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const off = realtime.on((ev) => { if (['message', 'appointment', 'workout'].includes(ev.type)) { if (t) clearTimeout(t); t = setTimeout(load, 800); } });
    return () => { off(); if (t) clearTimeout(t); };
  }, [load]);

  const act = async (fn: () => Promise<any>) => { try { await fn(); load(); } catch (e: any) { notice(tr('لم يتم'), e.message); } };
  const total = data ? data.counts.total : 0;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 18, paddingBottom: 30 + tabSpace, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <View>
          <T w="semibold" size={13} color={colors.accent}>{tr('وضع المدرب')}</T>
          <T w="bold" size={32} style={{ lineHeight: 44 }}>{tr('المتابعة')}</T>
        </View>
        <Pressable onPress={() => router.push('/c/reminders')} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.strong, borderRadius: 999, height: 40, paddingHorizontal: 14, marginBottom: 4 }}>
          <Ionicons name="add" size={18} color={colors.onStrong} />
          <T w="semibold" size={14} color={colors.onStrong}>{tr('تذكير')}</T>
        </Pressable>
      </View>

      {!data ? (error ? <Empty title={tr('تعذّر تحميل المتابعة')} body={error} /> : <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />) : total === 0 ? (
        <Card style={{ alignItems: 'center', gap: 8, paddingVertical: 36 }}>
          <Ionicons name="checkmark-done-circle" size={56} color={colors.success} />
          <T w="bold" size={20}>{tr('كل شيء على ما يرام')}</T>
          <T size={14} color={colors.muted} style={{ textAlign: 'center' }}>{tr('لا يوجد من يحتاج متابعة الآن. أحسنت.')}</T>
        </Card>
      ) : (
        <>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {sections().filter((s) => data.counts[s.key]).map((s) => (
              <View key={s.key} style={{ backgroundColor: s.bg, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, minWidth: 96 }}>
                <T w="bold" size={24} color={s.color} style={{ lineHeight: 32 }}>{arNum(data.counts[s.key])}</T>
                <T w="medium" size={12} color={s.color}>{s.title}</T>
              </View>
            ))}
          </ScrollView>
          {sections().filter((s) => data.sections[s.key]?.length).map((s) => {
            const items = data.sections[s.key];
            const closed = collapsed[s.key];
            return (
              <Card key={s.key} style={{ gap: 4, paddingVertical: 12 }}>
                <Pressable onPress={() => setCollapsed((c) => ({ ...c, [s.key]: !c[s.key] }))} accessibilityRole="button" accessibilityState={{ expanded: !closed }} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 2 }}>
                  <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: s.bg, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={s.icon} size={18} color={s.color} /></View>
                  <View style={{ flex: 1 }}>
                    <T w="bold" size={16}>{s.title} <T size={14} color={colors.muted}>({arNum(items.length)})</T></T>
                    <T size={12} color={colors.muted}>{s.hint}</T>
                  </View>
                  <Ionicons name={closed ? 'chevron-down' : 'chevron-up'} size={18} color={colors.faint} />
                </Pressable>
                {!closed ? items.slice(0, 25).map((it, i) => (
                  <Pressable key={(it.memberId || '') + (it.appointmentId || it.reminderId || '') + i}
                    onPress={() => it.memberId ? router.push({ pathname: '/c/chat/[id]', params: { id: it.memberId, name: it.name || '' } }) : undefined}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: 1, borderTopColor: colors.line, opacity: pressed ? 0.7 : 1 })}>
                    {it.memberId ? <Avatar name={it.name || ''} uri={it.avatarUrl} size={40} /> : <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: s.bg, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="alarm" size={18} color={s.color} /></View>}
                    <View style={{ flex: 1 }}>
                      {it.name ? <T w="semibold" size={15} numberOfLines={1}>{it.name}</T> : null}
                      <T size={13} color={it.overdue ? colors.danger : colors.muted} numberOfLines={2}>{trKey(it.tk, it.detail)}{s.key === 'reminders' ? ' · ' + fmtWhen(it.at) : s.key === 'needsReply' ? ' · ' + fmtRelative(it.at) : ''}</T>
                    </View>
                    {s.key === 'requests' && it.appointmentId ? (
                      <View style={{ flexDirection: 'row', gap: 6 }}>
                        <Pressable onPress={() => act(() => api(`/coach/appointments/${it.appointmentId}`, { method: 'PATCH', body: { status: 'cancelled' } }))} accessibilityRole="button" accessibilityLabel={tr('رفض الموعد')} hitSlop={6}
                          style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
                          <Ionicons name="close" size={18} color={colors.muted} />
                        </Pressable>
                        <Pressable onPress={() => act(() => api(`/coach/appointments/${it.appointmentId}`, { method: 'PATCH', body: { status: 'scheduled' } }))} accessibilityRole="button" accessibilityLabel={tr('تأكيد الموعد')} hitSlop={6}
                          style={{ height: 34, borderRadius: 17, backgroundColor: colors.success, paddingHorizontal: 12, justifyContent: 'center' }}>
                          <T w="semibold" size={13} color="#fff">{tr('تأكيد')}</T>
                        </Pressable>
                      </View>
                    ) : s.key === 'today' && it.memberId ? (
                      <Pressable onPress={() => startCall(it.memberId!, it.name || '', it.kind || 'video')} accessibilityRole="button" accessibilityLabel={tr('اتصال')} hitSlop={6}
                        style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name={it.kind === 'audio' ? 'call' : 'videocam'} size={18} color="#fff" />
                      </Pressable>
                    ) : s.key === 'reminders' && it.reminderId ? (
                      <Pressable onPress={() => act(() => api(`/coach/reminders/${it.reminderId}`, { method: 'PATCH', body: { done: true } }))} accessibilityRole="button" accessibilityLabel={tr('تم')} hitSlop={6}
                        style={{ height: 34, borderRadius: 17, borderWidth: 1.5, borderColor: colors.success, paddingHorizontal: 12, justifyContent: 'center' }}>
                        <T w="semibold" size={13} color={colors.success}>{tr('تم ✓')}</T>
                      </Pressable>
                    ) : s.key === 'notJoined' && it.memberId ? (
                      <Pressable onPress={() => router.push({ pathname: '/c/member/[id]', params: { id: it.memberId! } })} accessibilityRole="button" hitSlop={6}>
                        <T w="semibold" size={13} color={colors.accent}>{tr('الكود')}</T>
                      </Pressable>
                    ) : <Ionicons name={chev.next} size={18} color={colors.chevron} />}
                  </Pressable>
                )) : null}
              </Card>
            );
          })}
        </>
      )}
    </ScrollView>
  );
}
