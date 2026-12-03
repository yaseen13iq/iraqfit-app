// الرئيسية للمشترك (2.0): «يومك» بنظرة وحدة — تمرين اليوم، المدرب، الالتزام، الوزن، الاشتراك، واللي ينتظرك
import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, View, Platform } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@/components/Icon';
import * as WebBrowser from 'expo-web-browser';
import { NameBadge } from '@/components/BadgeIcon';
import { GenderSheet } from '@/components/GenderSheet';
import { newer } from '@/components/UpdateGate';
import { Press } from '@/components/Press';
import { SkeletonCards } from '@/components/Skeleton';
import { useFeatures, visible as fVisible, allow } from '@/lib/features';
import { T, Avatar } from '@/components/ui';
import { fmtWhen } from '@/components/WhenPicker';
import { useSession } from '@/lib/session';
import { useNow } from '@/lib/useNow';
import { api, APP_VERSION, type Appointment, type Checkin, type DayPlan } from '@/lib/api';
import { notice } from '@/lib/confirm';
import { colors, radius, arNum, fmtDate, fmtDay, fmtRelative, chev, greeting } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr, weekdaysLetter } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';
import { cacheGet, cacheSet } from '@/lib/cache';
import { AnnouncementBanner } from '@/components/Announcement';

type Today = {
  today: string; weekday: number; plan: DayPlan | null; hasPlan: boolean; done: boolean;
  week: { day: string; weekday: number; planned: boolean; done: boolean; future: boolean }[];
  streak?: { current: number; best: number };
  nextAppointment: Appointment | null; lastCheckin: Checkin | null; survey: { id: string; title: string } | null;
};

const n1 = (v?: number | null) => (v === null || v === undefined ? '—' : arNum(String(Math.round(v * 10) / 10)));
// شارات الالتزام: كل ما يوصل لرقم منها يفتح شارة
const MILESTONES = [3, 7, 14, 30, 60, 100, 200, 365];

function Section({ title, children }: { title?: string; children: React.ReactNode }) {
  useTheme();
  return (
    <View style={{ gap: 8 }}>
      {title ? <T w="semibold" size={13} color={colors.muted} style={{ paddingHorizontal: 6 }}>{title}</T> : null}
      <View style={{ backgroundColor: colors.card, borderRadius: radius.lg, overflow: 'hidden' }}>{children}</View>
    </View>
  );
}

function ListRow({ icon, tint, title, sub, subColor, onPress, last }: { icon: any; tint: string; title: string; sub?: string; subColor?: string; onPress: () => void; last?: boolean }) {
  useTheme();
  return (
    <Press onPress={onPress} scale={0.98} haptic={false} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 }}>
      <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: tint, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={18} color="#fff" /></View>
      <View style={{ flex: 1, gap: 1 }}>
        <T w="medium" size={15} numberOfLines={1}>{title}</T>
        {sub ? <T size={13} color={subColor || colors.muted} numberOfLines={1}>{sub}</T> : null}
      </View>
      <Ionicons name={chev.next} size={18} color={colors.chevron} />
      {last ? null : <View style={{ position: 'absolute', bottom: 0, start: 60, end: 0, height: 0.5, backgroundColor: colors.line }} />}
    </Press>
  );
}

// بطاقة «يومك»: تمرين اليوم + أيام الأسبوع + زر «تمرّنت»
function TodayCard({ today, active, busy, onTrained, streak }: { today: Today | null; active: boolean; busy: boolean; onTrained: () => void; streak: number }) {
  useTheme();
  const plan = today?.plan;
  const title = !today ? '' : !today.hasPlan ? tr('جدولك بانتظار المدرب') : plan && !plan.rest ? plan.title : tr('يوم راحة');
  const sub = !today ? '' : !today.hasPlan ? tr('سيظهر تمرين كل يوم هنا أول ما يرسل المدرب جدولك.') : plan && !plan.rest
    ? (plan.exercises?.length ? tr('{0} تمارين', arNum(plan.exercises.length)) : tr('تمرين اليوم من جدولك'))
    : tr('الراحة جزء من البرنامج. اشرب ماءً كافياً ونم جيداً.');
  return (
    <Press onPress={() => router.push('/member/schedule')} scale={0.985} haptic={false} accessibilityRole="button" accessibilityLabel={tr('تمرين اليوم')}
      style={{ borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.hero }}>
      <Svg width="100%" height="100%" style={{ position: 'absolute' }} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="todayg" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#ffffff" stopOpacity="0.16" /><Stop offset="1" stopColor="#000000" stopOpacity="0.12" /></LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill="url(#todayg)" />
        <Circle cx="92%" cy="8%" r="90" fill="#ffffff" opacity="0.07" />
        <Circle cx="4%" cy="100%" r="70" fill="#ffffff" opacity="0.05" />
      </Svg>
      <View style={{ padding: 18, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T w="semibold" size={13} color={colors.heroMuted}>{tr('تمرين اليوم')}</T>
          {streak > 0 ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.heroSoft, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 3 }}>
              <Ionicons name="flame" size={14} color="#FFB340" />
              <T w="bold" size={13} color="#fff">{tr('{0} يوم', arNum(streak))}</T>
            </View>
          ) : null}
        </View>
        <View style={{ gap: 4 }}>
          <T w="bold" size={24} color="#fff" numberOfLines={2} style={{ lineHeight: 34 }}>{title}</T>
          <T size={14} color={colors.heroMuted}>{sub}</T>
        </View>
        {today?.hasPlan ? (
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            {today.week.map((d) => {
              const isToday = d.day === today.today;
              return (
                <View key={d.day} style={{ alignItems: 'center', gap: 5 }}>
                  <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center',
                    backgroundColor: d.done ? '#fff' : isToday ? colors.heroSoft : 'transparent',
                    borderWidth: d.done ? 0 : 1.5, borderColor: isToday ? '#fff' : d.planned ? colors.heroLine : 'transparent' }}>
                    {d.done ? <Ionicons name="checkmark" size={17} color={colors.hero} /> : <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: d.planned ? '#fff' : colors.heroLine }} />}
                  </View>
                  <T w={isToday ? 'bold' : 'medium'} size={11} color={isToday ? '#fff' : colors.heroMuted}>{weekdaysLetter()[d.weekday]}</T>
                </View>
              );
            })}
          </View>
        ) : null}
        {today?.hasPlan && active ? (
          today.done ? (
            <View style={{ height: 48, borderRadius: 14, backgroundColor: colors.heroSoft, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
              <Ionicons name="checkmark-circle" size={20} color="#fff" />
              <T w="semibold" size={15} color="#fff">{tr('أحسنت! سُجّل تمرين اليوم')}</T>
            </View>
          ) : (
            <Press onPress={onTrained} disabled={busy} haptic={false} accessibilityRole="button" style={{ height: 48, borderRadius: 14, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: busy ? 0.7 : 1 }}>
              <T w="bold" size={15} color={colors.hero}>{plan && !plan.rest ? tr('تمرّنت اليوم') : tr('تمرّنت رغم الراحة')}</T>
            </Press>
          )
        ) : null}
      </View>
    </Press>
  );
}

export default function MemberHome() {
  useTheme();
  const { me, refresh, config } = useSession();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const [today, setToday] = useState<Today | null>(() => cacheGet<Today>('/today') || null);
  const [busy, setBusy] = useState(false);
  const feature = useFeatures();
  // سؤال الجنس مرة وحدة (اختياري) بعد ما تفتح الرئيسية، وما نسأل والشاشة مغطاة بشاشة التحديث
  const [askGender, setAskGender] = useState(false);
  const updating = !!(config?.update && newer(config.update.version, APP_VERSION));
  const needGender = me?.role === 'member' && me.gender === null && !updating;
  useEffect(() => {
    if (!needGender) return;
    const t = setTimeout(() => setAskGender(true), 1500);
    return () => clearTimeout(t);
  }, [needGender]);
  const now = useNow();
  const loadToday = useCallback(() => api<Today>('/today').then((t) => { cacheSet('/today', t); setToday(t); }).catch(() => {}), []);
  useFocusEffect(useCallback(() => { refresh(); loadToday(); }, [refresh, loadToday]));
  if (!me) return null;
  const sub = me.subscription;
  const first = me.name.split(' ')[0];
  const last = me.lastMessage;
  const pinned = me.pinned;
  const active = sub?.state === 'active';
  const weighOld = !today?.lastCheckin || now - today.lastCheckin.at > 6 * 86400000;
  const streak = today?.streak?.current || 0;
  const best = today?.streak?.best || 0;
  const nextMilestone = MILESTONES.find((m) => m > streak) || null;
  const totalDays = sub ? Math.max(1, Math.round((sub.endsAt - sub.startsAt) / 86400000)) : 1;
  const left = sub ? Math.max(0, sub.daysLeft) : 0;
  const lib = fVisible(feature('library'));

  const trained = async () => {
    setBusy(true);
    try {
      await api('/workouts', { method: 'POST', body: {} });
      haptic.success();
      await loadToday();
    } catch (e: any) { haptic.error(); notice(tr('تعذّر الحفظ'), e.message); } finally { setBusy(false); }
  };

  const waiting: React.ReactNode[] = [];
  if (today?.survey) waiting.push(<ListRow key="s" icon="clipboard" tint="#5E5CE6" title={today.survey.title} sub={tr('المدرب يرغب في رأيك · دقيقة واحدة')} onPress={() => router.push({ pathname: '/survey/[id]', params: { id: today.survey!.id } })} />);
  if (today?.nextAppointment) waiting.push(<ListRow key="a" icon={today.nextAppointment.kind === 'video' ? 'videocam' : 'call'} tint="#34C759" title={tr('مكالمة مع المدرب')}
    sub={fmtWhen(today.nextAppointment.at) + (today.nextAppointment.status === 'requested' ? tr(' · بانتظار التأكيد') : '')} subColor={today.nextAppointment.status === 'requested' ? colors.warn : undefined} onPress={() => router.push('/member/schedule')} />);
  if (pinned && !pinned.deleted) waiting.push(<ListRow key="p" icon="pin" tint="#FF9500" title={pinned.kind === 'text' ? pinned.body : pinned.body || pinned.media?.name || tr('مرفق')}
    sub={tr('مثبّت من المدرب · {0}', fmtRelative(pinned.createdAt))} onPress={() => (pinned.kind === 'file' && pinned.mediaUrl ? WebBrowser.openBrowserAsync(pinned.mediaUrl) : router.push('/member/chat'))} />);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }}
      contentInsetAdjustmentBehavior={Platform.OS === 'ios' ? 'automatic' : undefined}
      contentContainerStyle={{ paddingTop: Platform.OS === 'ios' ? 8 : insets.top + 14, paddingHorizontal: 16, paddingBottom: 30, gap: 16 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await Promise.all([refresh(), loadToday()]); setRefreshing(false); }} />}>
      {/* الترحيب */}
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 4 }}>
        <View style={{ flex: 1 }}>
          <T w="medium" size={13} color={colors.muted}>{fmtDay(now)}</T>
          <T w="bold" size={28} numberOfLines={1} style={{ lineHeight: 40 }}>{tr('{0}، {1}', greeting(), first)}</T>
        </View>
        <Press onPress={() => router.push('/member/account')} haptic="select" accessibilityRole="button" accessibilityLabel={tr('حسابي')}><Avatar name={me.name} uri={me.avatarUrl} size={44} /></Press>
      </View>

      <AnnouncementBanner a={config?.announcement} />
      {!today ? <SkeletonCards cards={1} /> : <TodayCard today={today} active={active} busy={busy} onTrained={trained} streak={streak} />}

      {/* المدرب وآخر رسالة */}
      <Press onPress={() => router.push('/member/chat')} scale={0.985} haptic={false} accessibilityRole="button" accessibilityLabel={tr('فتح المحادثة مع المدرب')}
        style={{ backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, gap: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Avatar name={me.coach?.name} uri={me.coach?.avatarUrl} size={46} bg={colors.accent} color="#fff" online={me.coach?.online} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}><T w="semibold" size={16}>{me.coach?.name || tr('المدرب')}</T><NameBadge badges={me.coach?.badges} size={15} /></View>
            <T size={13} color={me.coach?.online ? colors.success : colors.muted}>{me.coach?.online ? tr('متصل الآن') : last ? tr('آخر رسالة ') + fmtRelative(last.at) : tr('مدربك الشخصي')}</T>
          </View>
          {me.unread ? (
            <View style={{ minWidth: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 7 }}>
              <T w="bold" size={13} color="#fff" style={{ lineHeight: 19 }}>{arNum(me.unread)}</T>
            </View>
          ) : <Ionicons name={chev.next} size={18} color={colors.chevron} />}
        </View>
        <View style={{ backgroundColor: colors.bubble, borderRadius: 16, borderTopStartRadius: 6, paddingHorizontal: 14, paddingVertical: 10 }}>
          <T size={15} color={last ? colors.text : colors.muted} numberOfLines={2}>{last ? (last.fromCoach ? '' : tr('أنت: ')) + tr(last.preview) : tr('ابدأ المحادثة مع المدرب، واسأله عن أي شيء.')}</T>
        </View>
      </Press>

      {/* الالتزام والوزن */}
      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Press onPress={() => router.push('/journey')} scale={0.97} haptic={false} accessibilityRole="button" style={{ flex: 1, backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, gap: 6 }}>
          <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: '#FF9500', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="flame" size={18} color="#fff" /></View>
          <T w="medium" size={13} color={colors.muted}>{tr('سلسلة الالتزام')}</T>
          <T w="bold" size={streak ? 26 : 20} style={{ lineHeight: 34 }}>{streak ? tr('{0} يوم', arNum(streak)) : tr('ابدأ اليوم')}</T>
          <T size={12} color={colors.muted} numberOfLines={2}>{nextMilestone ? tr('باقي {0} لشارة {1} يوم', arNum(nextMilestone - streak), arNum(nextMilestone)) : tr('أفضل سلسلة: {0} يوم', arNum(best))}</T>
        </Press>
        <Press onPress={() => router.push('/member/progress')} scale={0.97} haptic={false} accessibilityRole="button" style={{ flex: 1, backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, gap: 6 }}>
          <View style={{ width: 32, height: 32, borderRadius: 10, backgroundColor: weighOld ? colors.warn : '#30B0C7', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="scale" size={18} color="#fff" /></View>
          <T w="medium" size={13} color={colors.muted}>{tr('وزنك')}</T>
          <T w="bold" size={26} style={{ lineHeight: 34 }}>{today?.lastCheckin?.weight ? tr('{0} كغم', n1(today.lastCheckin.weight)) : '—'}</T>
          <T size={12} color={weighOld ? colors.warn : colors.muted} numberOfLines={2}>{today?.lastCheckin ? (weighOld ? tr('حان وقت الوزن الأسبوعي') : tr('آخر تسجيل {0}', fmtRelative(today.lastCheckin.at))) : tr('سجّل وزنك ليتابعك المدرب')}</T>
        </Press>
      </View>

      {/* الاشتراك */}
      {sub ? (
        <View style={{ backgroundColor: colors.card, borderRadius: radius.lg, padding: 16, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <T w="semibold" size={15}>{tr('متابعة {0}', tr(sub.planLabel))}</T>
            <T w="semibold" size={13} color={sub.state === 'expired' ? colors.danger : sub.state === 'paused' ? colors.warn : active && left <= 7 ? colors.warn : colors.success}>
              {sub.state === 'expired' ? tr('منتهي') : sub.state === 'paused' ? tr('موقوف') : sub.state === 'upcoming' ? tr('قادم') : tr('باقي {0} يوم', arNum(left))}
            </T>
          </View>
          <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.field, overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(100, Math.max(3, (left / totalDays) * 100))}%`, height: 8, borderRadius: 4, backgroundColor: sub.state === 'expired' ? colors.danger : active && left <= 7 ? colors.warn : colors.accent }} />
          </View>
          <T size={13} color={colors.muted}>{sub.state === 'expired' ? tr('انتهى {0} · للتجديد راسل المدرب', fmtDate(sub.endsAt, true)) : tr('من {0} إلى {1}', fmtDate(sub.startsAt, true), fmtDate(sub.endsAt, true))}</T>
        </View>
      ) : null}

      {waiting.length ? <Section title={tr('بانتظارك')}>{waiting.map((w, i) => (i === waiting.length - 1 ? React.cloneElement(w as any, { last: true }) : w))}</Section> : null}

      <Section title={tr('اختصارات')}>
        <ListRow icon="trophy" tint="#FF2D55" title={tr('رحلتي مع عراق فيت')} sub={tr('إنجازاتك وكل محطة من أول يوم')} onPress={() => router.push('/journey')} />
        <ListRow icon="folder-open" tint="#0E7C66" title={tr('ملفاتي')} sub={tr('البرامج والصور والفيديوهات مع المدرب')} onPress={() => router.push('/files')} last={!lib} />
        {lib ? <ListRow icon="play-circle" tint="#AF52DE" title={tr('مكتبة التمارين')} sub={tr('طريقة الأداء الصحيحة لكل تمرين')} onPress={() => { if (allow(feature('library'))) router.push('/library'); }} last /> : null}
      </Section>

      <GenderSheet visible={askGender} first onClose={() => setAskGender(false)} />
    </ScrollView>
  );
}
