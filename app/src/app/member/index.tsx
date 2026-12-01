// الرئيسية للمشترك
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import * as Haptics from 'expo-haptics';
import { T, Card, Avatar, Tag } from '@/components/ui';
import { fmtWhen } from '@/components/WhenPicker';
import { useSession } from '@/lib/session';
import { useNow } from '@/lib/useNow';
import { api, type Appointment, type Checkin, type DayPlan } from '@/lib/api';
import { notice } from '@/lib/confirm';
import { colors, radius, arNum, fmtDate, fmtDay, fmtRelative } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';

type Today = {
  today: string; weekday: number; plan: DayPlan | null; hasPlan: boolean; done: boolean;
  week: { day: string; weekday: number; planned: boolean; done: boolean; future: boolean }[];
  nextAppointment: Appointment | null; lastCheckin: Checkin | null; survey: { id: string; title: string } | null;
};
const WD_SHORT = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];
const n1 = (v?: number | null) => (v === null || v === undefined ? '—' : arNum(String(Math.round(v * 10) / 10)).replace('.', '.'));

function Quick({ icon, label, onPress }: { icon: any; label: string; onPress: () => void }) {
  useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, height: 44, borderRadius: 14, backgroundColor: colors.inkLine, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, opacity: pressed ? 0.75 : 1 })}>
      <Ionicons name={icon} size={17} color="#fff" />
      <T w="medium" size={13} color="#fff">{label}</T>
    </Pressable>
  );
}

export default function MemberHome() {
  useTheme();
  const { me, refresh } = useSession();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const [today, setToday] = useState<Today | null>(null);
  const [busy, setBusy] = useState(false);
  const now = useNow();
  const loadToday = useCallback(() => api<Today>('/today').then(setToday).catch(() => {}), []);
  useFocusEffect(useCallback(() => { refresh(); loadToday(); }, [refresh, loadToday]));
  if (!me) return null;
  const sub = me.subscription;
  const first = me.name.split(' ')[0];
  const last = me.lastMessage;
  const pinned = me.pinned;
  const active = sub?.state === 'active';
  const weighOld = !today?.lastCheckin || now - today.lastCheckin.at > 6 * 86400000;

  const trained = async () => {
    setBusy(true);
    try {
      await api('/workouts', { method: 'POST', body: {} });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      await loadToday();
    } catch (e: any) { notice('ما انحفظ', e.message); } finally { setBusy(false); }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 18, paddingBottom: 30, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await Promise.all([refresh(), loadToday()]); setRefreshing(false); }} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View>
          <T w="medium" size={13} color={colors.muted}>{fmtDay(now)}</T>
          <T w="bold" size={30} style={{ lineHeight: 42 }}>أهلاً {first}</T>
        </View>
        <Pressable onPress={() => router.push('/member/account')} accessibilityRole="button" accessibilityLabel="حسابي"><Avatar name={me.name} uri={me.avatarUrl} size={46} /></Pressable>
      </View>

      {/* بطاقة المدرب */}
      <Pressable onPress={() => router.push('/member/chat')} accessibilityRole="button" accessibilityLabel="فتح المحادثة مع المدرب">
        <Card dark style={{ padding: 18, gap: 14, borderRadius: radius.xl }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={me.coach?.name} uri={me.coach?.avatarUrl} size={48} bg={colors.accent} color="#fff" online={me.coach?.online} />
            <View style={{ flex: 1 }}>
              <T w="semibold" size={17} color="#fff">{me.coach?.name || 'المدرب'}</T>
              <T size={13} color="#A1A1AA">
                {me.unread ? `${me.unread === 1 ? 'رسالة جديدة' : me.unread === 2 ? 'رسالتين جديدة' : arNum(me.unread) + ' رسائل جديدة'}${last ? ' · ' + fmtRelative(last.at) : ''}` : me.coach?.online ? 'متصل الآن' : last ? 'آخر رسالة ' + fmtRelative(last.at) : 'ابدأ المحادثة'}
              </T>
            </View>
            {me.unread ? <View style={{ minWidth: 26, height: 26, borderRadius: 13, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}><T w="bold" size={13} color="#fff" style={{ lineHeight: 20 }}>{arNum(me.unread)}</T></View> : null}
          </View>
          {last ? (
            <View style={{ backgroundColor: colors.inkSoft, borderRadius: 18, padding: 14 }}>
              <T size={15} color="#E4E4E7" numberOfLines={3}>{last.fromCoach ? '' : 'أنت: '}{last.preview}</T>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Quick icon="chatbubble-outline" label="رسالة" onPress={() => router.push('/member/chat')} />
            <Quick icon="scale-outline" label="وزني" onPress={() => router.push('/member/progress')} />
            <Quick icon="play-circle-outline" label="التمارين" onPress={() => router.push('/library')} />
          </View>
        </Card>
      </Pressable>

      {/* استبيان ينتظر */}
      {today?.survey ? (
        <Pressable onPress={() => router.push({ pathname: '/survey/[id]', params: { id: today.survey!.id } })} accessibilityRole="button">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: colors.accent }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="clipboard" size={22} color={colors.accent} /></View>
            <View style={{ flex: 1 }}>
              <T w="semibold" size={15}>{today.survey.title}</T>
              <T size={13} color={colors.muted}>المدرب يريد رأيك · دقيقة وحدة</T>
            </View>
            <Ionicons name="chevron-back" size={20} color={colors.faint} />
          </Card>
        </Pressable>
      ) : null}

      {/* تمرين اليوم */}
      {today && today.hasPlan ? (
        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <Pressable onPress={() => router.push('/member/schedule')} accessibilityRole="button" style={{ flex: 1 }}>
              <T size={13} color={colors.muted}>تمرين اليوم</T>
              <T w="bold" size={20} numberOfLines={1}>{today.plan && !today.plan.rest ? today.plan.title : 'يوم راحة'}</T>
            </Pressable>
            {today.done ? <Tag label="تم ✓" tone="success" /> : active ? (
              <Pressable onPress={trained} disabled={busy} accessibilityRole="button" style={{ backgroundColor: colors.accent, borderRadius: 12, paddingHorizontal: 14, height: 40, justifyContent: 'center', opacity: busy ? 0.6 : 1 }}>
                <T w="semibold" size={14} color="#fff">تمرّنت ✓</T>
              </Pressable>
            ) : null}
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {today.week.map((d) => (
              <View key={d.day} style={{ alignItems: 'center', gap: 4 }}>
                <View style={{ width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center',
                  backgroundColor: d.done ? colors.success : 'transparent', borderWidth: d.done ? 0 : 1.5,
                  borderColor: d.day === today.today ? colors.accent : d.planned ? (d.future ? '#D4D4DE' : '#F5B4AE') : 'transparent' }}>
                  {d.done ? <Ionicons name="checkmark" size={18} color="#fff" /> : <T size={12} color={d.planned ? colors.text : colors.faint}>{d.planned ? '•' : '—'}</T>}
                </View>
                <T size={11} color={d.day === today.today ? colors.accent : colors.muted}>{WD_SHORT[d.weekday]}</T>
              </View>
            ))}
          </View>
          <T size={12} color={colors.muted}>هذا الأسبوع: {arNum(today.week.filter((d) => d.done).length)} من {arNum(today.week.filter((d) => d.planned).length)} تمارين</T>
        </Card>
      ) : null}

      {/* موعد المكالمة القادم */}
      {today?.nextAppointment ? (
        <Pressable onPress={() => router.push('/member/schedule')} accessibilityRole="button">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name={today.nextAppointment.kind === 'video' ? 'videocam' : 'call'} size={20} color={colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <T w="semibold" size={15}>مكالمة مع المدرب</T>
              <T size={13} color={today.nextAppointment.status === 'requested' ? colors.warn : colors.muted}>{fmtWhen(today.nextAppointment.at)}{today.nextAppointment.status === 'requested' ? ' · بانتظار التأكيد' : ''}</T>
            </View>
            <Ionicons name="chevron-back" size={20} color={colors.faint} />
          </Card>
        </Pressable>
      ) : null}

      {/* الوزن */}
      <Pressable onPress={() => router.push('/member/progress')} accessibilityRole="button">
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: weighOld ? colors.warnSoft : colors.bubble, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="scale-outline" size={22} color={weighOld ? colors.warn : colors.text} />
          </View>
          <View style={{ flex: 1 }}>
            <T w="semibold" size={16}>{today?.lastCheckin?.weight ? `${n1(today.lastCheckin.weight)} كغم` : 'سجّل وزنك'}</T>
            <T size={13} color={weighOld ? colors.warn : colors.muted}>{today?.lastCheckin ? (weighOld ? `آخر تسجيل ${fmtRelative(today.lastCheckin.at)} · وقت الوزن الأسبوعي` : `آخر تسجيل ${fmtRelative(today.lastCheckin.at)}`) : 'حتى يتابع المدرب تقدّمك بالأرقام'}</T>
          </View>
          <Ionicons name="chevron-back" size={20} color={colors.faint} />
        </Card>
      </Pressable>

      {/* الاشتراك */}
      {sub ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <View style={{ alignItems: 'center', minWidth: 64 }}>
            <T w="bold" size={34} color={sub.state === 'active' && sub.daysLeft <= 7 ? colors.warn : sub.state === 'expired' ? colors.danger : colors.text} style={{ lineHeight: 42 }}>{arNum(Math.max(0, sub.daysLeft))}</T>
            <T size={12} color={colors.muted}>يوم</T>
          </View>
          <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: colors.line }} />
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T w="semibold" size={16}>متابعة {sub.planLabel}</T>
              {sub.state === 'active' ? <Tag label="فعّال" tone="success" /> : sub.state === 'paused' ? <Tag label="موقوف" tone="warn" /> : sub.state === 'expired' ? <Tag label="منتهي" tone="danger" /> : <Tag label="قادم" tone="accent" />}
            </View>
            <T size={13} color={colors.muted}>{sub.state === 'expired' ? `انتهى ${fmtDate(sub.endsAt, true)}` : `ينتهي ${fmtDate(sub.endsAt, true)}`}</T>
            {sub.state === 'expired' ? <T size={13} color={colors.danger}>للتجديد راسل المدرب</T> : null}
          </View>
        </Card>
      ) : null}

      {/* المثبّت من المدرب */}
      {pinned && !pinned.deleted ? (
        <Pressable onPress={() => (pinned.kind === 'file' && pinned.mediaUrl ? WebBrowser.openBrowserAsync(pinned.mediaUrl) : router.push('/member/chat'))} accessibilityRole="button">
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ width: 46, height: 54, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              {pinned.kind === 'file' ? <T w="bold" size={12} color={colors.accent}>PDF</T> : <Ionicons name="pin" size={20} color={colors.accent} />}
            </View>
            <View style={{ flex: 1 }}>
              <T w="semibold" size={16} numberOfLines={1}>{pinned.kind === 'text' ? pinned.body : pinned.body || pinned.media?.name || 'مرفق'}</T>
              <T size={13} color={colors.muted}>مثبّت من المدرب · {fmtRelative(pinned.createdAt)}</T>
            </View>
            <Ionicons name="chevron-back" size={20} color={colors.faint} />
          </Card>
        </Pressable>
      ) : null}

      <Pressable onPress={() => router.push('/member/files')} accessibilityRole="button">
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: colors.bubble, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="folder-open-outline" size={22} color={colors.text} />
          </View>
          <View style={{ flex: 1 }}>
            <T w="semibold" size={16}>ملفاتي</T>
            <T size={13} color={colors.muted}>البرامج والصور والفيديوهات اللي تبادلتها مع المدرب</T>
          </View>
          <Ionicons name="chevron-back" size={20} color={colors.faint} />
        </Card>
      </Pressable>
    </ScrollView>
  );
}
