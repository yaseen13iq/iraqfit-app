// ملف المشترك عند المدرب
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Linking, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Modal } from '@/components/Modal';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@/components/Icon';
import { Press } from '@/components/Press';
import { NameBadge } from '@/components/BadgeIcon';
import { T, Card, Avatar, Tag, Button, inputStyle } from '@/components/ui';
import { TagPill } from '@/components/TagPill';
import { InviteCard } from '@/components/InviteCard';
import { SubscriptionSheet } from '@/components/SubscriptionSheet';
import { MemberForm, fieldsToBody, type MemberFields } from '@/components/MemberForm';
import { api } from '@/lib/api';
import { startCall } from '@/lib/startCall';
import { pickAvatar } from '@/lib/avatar';
import { ProgressView } from '@/components/ProgressView';
import { ScheduleView } from '@/components/ScheduleView';
import { ReminderSheet } from '@/components/ReminderSheet';
import { RequestCallSheet } from '@/components/RequestCallSheet';
import { confirm, notice } from '@/lib/confirm';
import { colors, arNum, fmtDate, fmtTime, fmtDuration, fmtRelative, chev } from '@/lib/theme';
import { useNow } from '@/lib/useNow';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { SkeletonCards } from '@/components/Skeleton';

function Action({ icon, label, onPress }: { icon: any; label: string; onPress: () => void }) {
  useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, height: 64, borderRadius: 18, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', gap: 2, opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={icon} size={22} color={colors.accent} />
      <T w="semibold" size={13} color={colors.accent}>{label}</T>
    </Pressable>
  );
}

// سجل المشترك: تصنيف ولون وأيقونة لكل نوع
type LogGroup = 'all' | 'sub' | 'workout' | 'checkin' | 'call' | 'edits';
const LOG_FILTERS: [LogGroup, string][] = [['all', 'الكل'], ['sub', 'الاشتراك'], ['workout', 'التمارين'], ['checkin', 'القياسات'], ['call', 'المكالمات'], ['edits', 'التعديلات']];
const LOG_GROUP: Record<string, LogGroup> = { subscription: 'sub', payment: 'sub', created: 'sub', invite: 'sub', workout: 'workout', plan: 'workout', checkin: 'checkin', call: 'call', appointment: 'call', edited: 'edits', rating: 'edits', login: 'edits' };
const LOG_STYLE: Record<string, { icon: any; color: string }> = {
  created: { icon: 'person-add', color: '#34C759' }, subscription: { icon: 'card', color: '#34C759' }, payment: { icon: 'cash', color: '#34C759' }, invite: { icon: 'key', color: '#8E8E93' },
  workout: { icon: 'barbell', color: '#5856D6' }, plan: { icon: 'calendar', color: '#5856D6' }, checkin: { icon: 'scale', color: '#30B0C7' },
  call: { icon: 'call', color: '#FF9500' }, appointment: { icon: 'time', color: '#FF9500' }, rating: { icon: 'star', color: '#F5A524' },
  login: { icon: 'phone-portrait', color: '#8E8E93' }, edited: { icon: 'create', color: '#007AFF' },
};

export default function MemberProfile() {
  useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const [m, setM] = useState<any>(null);
  const [payments, setPayments] = useState<any[]>([]);
  const [invite, setInvite] = useState<{ code: string; expiresAt: number } | null>(null);
  const [subOpen, setSubOpen] = useState(false);
  const [noteEdit, setNoteEdit] = useState<string | null>(null);
  const [edit, setEdit] = useState<MemberFields | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [pay, setPay] = useState({ amount: '', currency: 'IQD', method: '' });
  const now = useNow();
  const [tab, setTab] = useState<'overview' | 'progress' | 'schedule' | 'log'>('overview');
  const [rateOpen, setRateOpen] = useState(false);
  const [rate, setRate] = useState({ commitment: 0, results: 0, note: '' });
  const [events, setEvents] = useState<any[] | null>(null);
  const [logFilter, setLogFilter] = useState<LogGroup>('all');
  const [callLog, setCallLog] = useState<any[] | null>(null);
  const [remOpen, setRemOpen] = useState(false);
  const [apptOpen, setApptOpen] = useState(false);

  const load = useCallback(async () => {
    try {
      const [d, p] = await Promise.all([api(`/coach/members/${id}`), api<any>(`/coach/members/${id}/payments`)]);
      setM(d); setPayments(p.items);
    } catch (e: any) { notice(tr('تعذّر تحميل الملف'), e.message); }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  useEffect(() => {
    if (tab !== 'log') return;
    api<any>(`/coach/members/${id}/events`).then((r) => setEvents(r.items)).catch(() => setEvents([]));
    api<any>(`/coach/members/${id}/call-log`).then((r) => setCallLog(r.items)).catch(() => setCallLog([]));
  }, [tab, id]);

  if (!m) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}><SkeletonCards /></View>;
  const sub = m.subscription;

  const subAction = async (b: any) => {
    try { setM(await api(`/coach/members/${id}/subscription`, { method: 'POST', body: b })); } catch (e: any) { notice(tr('لم يتم'), e.message); throw e; }
  };
  const newInvite = async () => {
    if (m.joined && !(await confirm(tr('كود دخول جديد'), tr('استخدمه إذا غيّر المشترك هاتفه أو سجّل خروجه من التطبيق. سيُلغى الكود القديم.'), tr('إنشاء')))) return;
    try { setInvite(await api(`/coach/members/${id}/invite`, { method: 'POST' })); } catch (e: any) { notice(tr('لم يتم'), e.message); }
  };
  const call = (kind: 'audio' | 'video') => startCall(String(id), m.name, kind);
  const remove = async () => {
    if (!(await confirm(tr('حذف {0}', m.name), tr('ستُحذف المحادثة وجميع الصور والملفات نهائياً.'), tr('حذف نهائي'), true))) return;
    try { await api(`/coach/members/${id}`, { method: 'DELETE' }); router.replace('/coach'); } catch (e: any) { notice(tr('تعذّر الحذف'), e.message); }
  };
  const savePay = async () => {
    const amount = Number(pay.amount.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,،,\s]/g, ''));
    if (!(amount > 0)) return;
    try {
      await api(`/coach/members/${id}/payments`, { method: 'POST', body: { amount, currency: pay.currency, method: pay.method } });
      setPayOpen(false); setPay({ amount: '', currency: 'IQD', method: '' }); load();
    } catch (e: any) { notice(tr('تعذّر الحفظ'), e.message); }
  };
  const meta = [m.age ? tr('{0} سنة', arNum(m.age)) : null, m.city, m.instagram ? '@' + m.instagram : null].filter(Boolean).join(' · ');
  const headerBlock = (
    <View style={{ gap: 14 }}>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Pressable onPress={async () => { if (await pickAvatar(`/coach/members/${id}/avatar`)) load(); }} accessibilityRole="button" accessibilityLabel={tr('تغيير صورة المشترك')}>
            <Avatar name={m.name} uri={m.avatarUrl} size={88} online={m.online} />
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><T w="bold" size={24}>{m.name}</T><NameBadge badges={m.badges} size={21} /></View>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>{m.tags.map((t: string) => <TagPill key={t} tag={t} />)}</View>
          {meta ? <T size={14} color={colors.muted}>{meta}</T> : null}
          {m.goal ? <T size={14} color={colors.text2} style={{ textAlign: 'center' }}>{tr('الهدف: {0}', m.goal)}</T> : null}
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Action icon="chatbubble" label={tr('رسالة')} onPress={() => router.push({ pathname: '/c/chat/[id]', params: { id: String(id), name: m.name } })} />
          <Action icon="call" label={tr('اتصال')} onPress={() => call('audio')} />
          <Action icon="videocam" label={tr('فيديو')} onPress={() => call('video')} />
        </View>

        <View style={{ flexDirection: 'row', backgroundColor: colors.field, borderRadius: 14, padding: 4 }}>
          {([['overview', tr('الملف')], ['progress', tr('التقدّم')], ['schedule', tr('الجدول')], ['log', tr('السجل')]] as const).map(([k, l]) => (
            <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}
              style={{ flex: 1, height: 36, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === k ? colors.card : 'transparent' }}>
              <T w="semibold" size={14} color={tab === k ? colors.text : colors.muted}>{l}</T>
            </Pressable>
          ))}
        </View>
    </View>
  );
  const logBody = (
    <>
      <Card style={{ gap: 2 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
          <T w="semibold" size={16}>{tr('المكالمات')}</T>
          <T size={13} color={colors.muted}>{tr('{0} مكتملة', arNum(m.stats?.calls || 0))}</T>
        </View>
        {!callLog ? <ActivityIndicator color={colors.accent} /> : callLog.length ? callLog.slice(0, 20).map((k: any, i: number) => {
          const missed = ['missed', 'cancelled', 'declined'].includes(k.status);
          return (
            <View key={k.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
              <Ionicons name={k.kind === 'video' ? 'videocam' : 'call'} size={18} color={missed ? colors.danger : colors.success} />
              <T size={14} style={{ flex: 1 }} color={missed ? colors.danger : colors.text}>{k.kind === 'video' ? tr('فيديو') : tr('صوتية')} · {missed ? (k.status === 'declined' ? tr('مرفوضة') : tr('فائتة')) : fmtDuration(k.duration)}</T>
              <T size={12} color={colors.faint}>{fmtRelative(k.createdAt)}</T>
            </View>
          );
        }) : <T size={14} color={colors.muted}>{tr('لا توجد مكالمات بعد.')}</T>}
      </Card>
      <Card style={{ gap: 2 }}>
        <T w="semibold" size={16} style={{ marginBottom: 8 }}>{tr('سجل المشترك')}</T>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingBottom: 8 }}>
          {LOG_FILTERS.map(([k, l]) => (
            <Press key={k} onPress={() => setLogFilter(k)} haptic="select" scale={0.95} accessibilityRole="button"
              style={{ paddingHorizontal: 12, height: 32, borderRadius: 16, justifyContent: 'center', backgroundColor: logFilter === k ? colors.accent : colors.field }}>
              <T w="semibold" size={13} color={logFilter === k ? '#fff' : colors.text}>{tr(l)}</T>
            </Press>
          ))}
        </ScrollView>
        {!events ? <ActivityIndicator color={colors.accent} /> : (() => {
          const list = events.filter((e: any) => logFilter === 'all' || (LOG_GROUP[e.type] || 'edits') === logFilter);
          return list.length ? list.map((e: any, i: number) => {
            const st = LOG_STYLE[e.type] || LOG_STYLE.edited;
            return (
              <View key={e.id} style={{ flexDirection: 'row', gap: 10, paddingVertical: 9, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.line }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, marginTop: 2, backgroundColor: st.color, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={st.icon} size={14} color="#fff" /></View>
                <View style={{ flex: 1 }}>
                  <T size={14}>{e.detail}</T>
                  <T size={12} color={colors.faint}>{fmtDate(e.createdAt, true)} · {fmtTime(e.createdAt)}</T>
                </View>
              </View>
            );
          }) : <T size={14} color={colors.muted}>{tr('لا يوجد شي بالسجل.')}</T>;
        })()}
      </Card>
    </>
  );

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/coach'))} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }} accessibilityLabel={tr('رجوع')}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Pressable>
        <Pressable onPress={() => setEdit({ name: m.name || '', instagram: m.instagram || '', phone: m.phone || '', city: m.city || '', age: m.age ? String(m.age) : '', goal: m.goal || '', startWeight: m.startWeight ? String(m.startWeight) : '', tags: m.tags || [] })} style={{ height: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
          <T w="semibold" size={16} color={colors.accent}>{tr('تعديل')}</T>
        </Pressable>
      </View>
      {tab === 'progress' ? <ProgressView coach memberId={String(id)} header={headerBlock} /> : tab === 'schedule' ? <ScheduleView coach memberId={String(id)} header={headerBlock} /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 40, gap: 14 }}>
          {headerBlock}
          {tab === 'overview' ? (
            <>
        {/* التواصل */}
        {m.phone || m.instagram ? (
          <Card style={{ gap: 2, paddingVertical: 6 }}>
            {m.phone ? (
              <Pressable onPress={() => Linking.openURL(`https://wa.me/${String(m.phone).replace(/^0/, '964').replace(/\D/g, '')}`).catch(() => {})} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
                <Ionicons name="logo-whatsapp" size={22} color="#25D366" />
                <T size={15} style={{ flex: 1, writingDirection: 'ltr', textAlign: 'right' }}>{m.phone}</T>
                <T size={13} color={colors.accent}>{tr('واتساب')}</T>
              </Pressable>
            ) : null}
            {m.instagram ? (
              <Pressable onPress={() => Linking.openURL(`https://instagram.com/${m.instagram}`).catch(() => {})} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: m.phone ? 1 : 0, borderTopColor: colors.line }}>
                <Ionicons name="logo-instagram" size={22} color="#C13584" />
                <T size={15} style={{ flex: 1 }}>@{m.instagram}</T>
                <T size={13} color={colors.accent}>{tr('فتح')}</T>
              </Pressable>
            ) : null}
          </Card>
        ) : null}

        {/* التزامه هذا الشهر */}
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Card style={{ flex: 1, gap: 2 }}>
            <T size={12} color={colors.muted}>{tr('تمارين آخر 30 يوم')}</T>
            <T w="bold" size={24}>{arNum(m.progress?.workouts30 || 0)}</T>
            <T size={11} color={colors.faint}>{m.progress?.lastWorkoutAt ? tr('آخر تمرين ') + fmtRelative(m.progress.lastWorkoutAt) : tr('لم يسجّل أي تمرين')}</T>
          </Card>
          <Card style={{ flex: 1, gap: 2 }}>
            <T size={12} color={colors.muted}>{tr('الوزن الحالي')}</T>
            <T w="bold" size={24}>{m.progress?.weight ? arNum(String(m.progress.weight)).replace('.', '.') : '—'}</T>
            <T size={11} color={colors.faint}>{m.progress?.lastCheckinAt ? fmtRelative(m.progress.lastCheckinAt) : m.startWeight ? tr('البداية ') + arNum(m.startWeight) : tr('لم يسجّل')}</T>
          </Card>
        </View>

        {/* التقييم */}
        <Card style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T w="semibold" size={16}>{tr('تقييمك للمشترك')}</T>
            <Pressable onPress={() => { setRate({ commitment: m.rating?.commitment || 0, results: m.rating?.results || 0, note: '' }); setRateOpen(true); }} hitSlop={8} accessibilityRole="button"><T w="semibold" size={14} color={colors.accent}>{m.rating ? tr('تقييم جديد') : tr('قيّم')}</T></Pressable>
          </View>
          {m.rating ? (
            <>
              {([[tr('الالتزام'), m.rating.commitment], [tr('النتائج'), m.rating.results]] as const).map(([l, v]) => (
                <View key={l} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <T size={14} style={{ width: 64 }}>{l}</T>
                  <View style={{ flexDirection: 'row', gap: 3 }}>{[1, 2, 3, 4, 5].map((n) => <Ionicons key={n} name="star" size={18} color={n <= v ? '#F5A524' : colors.avatarBg} />)}</View>
                </View>
              ))}
              <T size={12} color={colors.muted}>{fmtRelative(m.rating.createdAt)}{m.rating.note ? ' · ' + m.rating.note : ''}</T>
            </>
          ) : <T size={14} color={colors.muted}>{tr('قيّم التزامه ونتائجه بشكل دوري لمتابعة تطوّره. لا يراه المشترك.')}</T>}
        </Card>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Button title={tr('موعد مكالمة')} kind="light" style={{ flex: 1 }} icon={<Ionicons name="calendar" size={18} color={colors.text} />} onPress={() => setApptOpen(true)} />
          <Button title={tr('تذكير')} kind="light" style={{ flex: 1 }} icon={<Ionicons name="alarm" size={18} color={colors.text} />} onPress={() => setRemOpen(true)} />
        </View>

        {/* الاشتراك */}
        <Card dark style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <T w="semibold" size={17} color="#fff">{sub ? tr('متابعة {0}', tr(sub.planLabel)) : tr('بدون اشتراك')}</T>
            {sub ? (sub.state === 'active' ? <Tag label={tr('فعّال · {0} يوم', arNum(sub.daysLeft))} tone={sub.daysLeft <= 7 ? 'warn' : 'success'} /> : sub.state === 'paused' ? <Tag label={tr('موقوف')} tone="warn" /> : sub.state === 'expired' ? <Tag label={tr('منتهي')} tone="danger" /> : <Tag label={tr('قادم')} tone="accent" />) : null}
          </View>
          {sub ? <T size={13} color={colors.heroMuted}>{tr('من {0} إلى {1}', fmtDate(sub.startsAt, true), fmtDate(sub.endsAt, true))}</T> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => setSubOpen(true)} style={{ flex: 1, height: 46, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
              <T w="semibold" size={14} color="#fff">{tr('تجديد أو تمديد')}</T>
            </Pressable>
            {sub && (sub.state === 'active' || sub.state === 'paused') ? (
              <Pressable onPress={() => subAction({ action: sub.state === 'paused' ? 'resume' : 'pause' }).catch(() => {})} style={{ flex: 1, height: 46, borderRadius: 14, backgroundColor: colors.heroLine, alignItems: 'center', justifyContent: 'center' }}>
                <T w="semibold" size={14} color="#fff">{sub.state === 'paused' ? tr('استئناف') : tr('إيقاف مؤقت')}</T>
              </Pressable>
            ) : null}
          </View>
          {m.history?.length > 1 ? (
            <View style={{ gap: 4, borderTopWidth: 1, borderTopColor: colors.heroLine, paddingTop: 10 }}>
              <T size={12} color={colors.heroMuted}>{tr('الاشتراكات السابقة')}</T>
              {m.history.slice(0, 6).map((h: any) => (
                <View key={h.id} style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                  <T size={13} color={colors.heroMuted}>{tr(h.planLabel)}</T>
                  <T size={12} color={colors.heroMuted}>{fmtDate(h.startsAt)} ← {fmtDate(h.endsAt, true)}</T>
                </View>
              ))}
            </View>
          ) : null}
        </Card>

        {/* ملاحظات خاصة */}
        <Card style={{ backgroundColor: colors.noteBg, gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="lock-closed" size={14} color={colors.noteText} />
              <T w="semibold" size={15} color={colors.noteText}>{tr('ملاحظاتي الخاصة')}</T>
            </View>
            {noteEdit === null ? <Pressable onPress={() => setNoteEdit(m.note || '')} hitSlop={8}><T w="semibold" size={14} color={colors.accent}>{tr('تعديل')}</T></Pressable> : null}
          </View>
          {noteEdit !== null ? (
            <>
              <TextInput value={noteEdit} onChangeText={setNoteEdit} multiline autoFocus placeholder={tr('إصابات، أوقات التمرين، أطعمة لا يفضّلها…')} placeholderTextColor="#B8A27A"
                style={[inputStyle, { minHeight: 100, color: colors.noteText, textAlignVertical: 'top', backgroundColor: 'rgba(255,255,255,0.6)', borderRadius: 12, padding: 10 }]} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title={tr('حفظ')} kind="primary" style={{ flex: 1, height: 44 }} onPress={async () => { try { setM(await api(`/coach/members/${id}`, { method: 'PATCH', body: { note: noteEdit } })); setNoteEdit(null); } catch (e: any) { notice(tr('تعذّر الحفظ'), e.message); } }} />
                <Button title={tr('إلغاء')} kind="ghost" style={{ flex: 1, height: 44 }} onPress={() => setNoteEdit(null)} />
              </View>
            </>
          ) : (
            <T size={15} color={colors.noteText}>{m.note || tr('لا توجد ملاحظات. لا يرى المشترك هذه الملاحظات.')}</T>
          )}
        </Card>

        {/* الدخول للتطبيق */}
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T w="semibold" size={16}>{tr('الدخول للتطبيق')}</T>
            {m.joined ? <Tag label={tr('داخل التطبيق')} tone="success" /> : <Tag label={tr('لم يسجّل الدخول بعد')} tone="warn" />}
          </View>
          {!invite && m.lastInvite && !m.lastInvite.used && m.lastInvite.expiresAt > now ? (
            <InviteCard name={m.name} code={m.lastInvite.code} expiresAt={m.lastInvite.expiresAt} />
          ) : null}
          {invite ? <InviteCard name={m.name} code={invite.code} expiresAt={invite.expiresAt} /> : null}
          <Button title={m.joined ? tr('كود دخول جديد (غيّر هاتفه)') : tr('كود دعوة جديد')} kind="light" style={{ backgroundColor: colors.bg }} onPress={newInvite} />
        </Card>

        {/* الدفعات */}
        <Card style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T w="semibold" size={16}>{tr('الدفعات')}</T>
            <Pressable onPress={() => setPayOpen(true)} hitSlop={8}><T w="semibold" size={14} color={colors.accent}>{tr('+ تسجيل دفعة')}</T></Pressable>
          </View>
          {payments.length ? payments.map((p, i) => (
            <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
              <T size={14}>{p.currency === 'USD' ? '$' + arNum(p.amount) : arNum(p.amount.toLocaleString('en-US')).replace(/,/g, ',') + tr(' د.ع')}{p.method ? ' · ' + p.method : ''}</T>
              <T size={13} color={colors.muted}>{fmtDate(p.paidAt, true)}</T>
            </View>
          )) : <T size={14} color={colors.muted}>{tr('سجل الدفعات للمتابعة فقط، ولا يراه المشترك.')}</T>}
        </Card>

        <Card style={{ gap: 4 }}>
          <T size={13} color={colors.muted}>{tr('أضيف {0} · رسائله {1} · مكالمات {2}', fmtDate(m.createdAt, true), arNum(m.stats?.fromMember || 0), arNum(m.stats?.calls || 0))}</T>
        </Card>
        <Button title={tr('حذف المشترك نهائياً')} kind="danger" onPress={remove} />
            </>
          ) : logBody}
        </ScrollView>
      )}

      <SubscriptionSheet visible={subOpen} onClose={() => setSubOpen(false)} active={sub?.state === 'active'} onSubmit={subAction} />

      <Modal visible={!!edit} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setEdit(null)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 18, paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 10 }}>
            <T w="bold" size={22}>{tr('تعديل البيانات')}</T>
            <Pressable onPress={() => setEdit(null)} accessibilityLabel={tr('إغلاق')}><Ionicons name="close" size={26} color={colors.text} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 0, gap: 16 }} keyboardShouldPersistTaps="handled">
            {edit ? <MemberForm value={edit} onChange={setEdit} /> : null}
            <Button title={tr('حفظ')} onPress={async () => { if (!edit) return; try { setM(await api(`/coach/members/${id}`, { method: 'PATCH', body: fieldsToBody(edit) })); setEdit(null); } catch (e: any) { notice(tr('تعذّر الحفظ'), e.message); } }} disabled={!edit?.name.trim()} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={payOpen} transparent animationType="fade" onRequestClose={() => setPayOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: 20 }} onPress={() => setPayOpen(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: colors.card, borderRadius: 24, padding: 20, gap: 12 }}>
            <T w="bold" size={19}>{tr('تسجيل دفعة')}</T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={pay.amount} onChangeText={(v) => setPay({ ...pay, amount: v })} keyboardType="number-pad" placeholder={tr('المبلغ')} placeholderTextColor={colors.faint}
                style={[inputStyle, { flex: 1, backgroundColor: colors.bg, borderRadius: 14, paddingHorizontal: 14, height: 48 }]} />
              {['IQD', 'USD'].map((cur) => (
                <Pressable key={cur} onPress={() => setPay({ ...pay, currency: cur })} style={{ width: 64, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: pay.currency === cur ? colors.strong : colors.bg }}>
                  <T w="semibold" size={14} color={pay.currency === cur ? colors.onStrong : colors.text}>{cur === 'IQD' ? tr('دينار') : tr('دولار')}</T>
                </Pressable>
              ))}
            </View>
            <TextInput value={pay.method} onChangeText={(v) => setPay({ ...pay, method: v })} placeholder={tr('طريقة الدفع (زين كاش، ماستركارد، نقداً…)')} placeholderTextColor={colors.faint}
              style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 14, paddingHorizontal: 14, height: 48 }]} />
            <Button title={tr('حفظ')} onPress={savePay} disabled={!pay.amount} />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={rateOpen} transparent animationType="fade" onRequestClose={() => setRateOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: 20 }} onPress={() => setRateOpen(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: colors.card, borderRadius: 24, padding: 20, gap: 14 }}>
            <T w="bold" size={19}>{tr('تقييم {0}', m.name.split(' ')[0])}</T>
            {([['commitment', tr('الالتزام (تمرين، أكل، تواصل)')], ['results', tr('النتائج')]] as const).map(([k, l]) => (
              <View key={k} style={{ gap: 6 }}>
                <T size={14} color={colors.muted}>{l}</T>
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Pressable key={n} onPress={() => setRate((r) => ({ ...r, [k]: n }))} accessibilityRole="radio" accessibilityState={{ selected: rate[k] === n }} accessibilityLabel={tr('{0} من 5', n)} hitSlop={4}>
                      <Ionicons name="star" size={32} color={n <= rate[k] ? '#F5A524' : colors.avatarBg} />
                    </Pressable>
                  ))}
                </View>
              </View>
            ))}
            <TextInput value={rate.note} onChangeText={(v) => setRate((r) => ({ ...r, note: v }))} placeholder={tr('ملاحظة (اختياري)')} placeholderTextColor={colors.faint} maxLength={400}
              style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 14, paddingHorizontal: 14, height: 48 }]} />
            <Button title={tr('حفظ التقييم')} disabled={!rate.commitment || !rate.results} onPress={async () => {
              try { await api(`/coach/members/${id}/ratings`, { method: 'POST', body: rate }); setRateOpen(false); load(); } catch (e: any) { notice(tr('تعذّر الحفظ'), e.message); }
            }} />
          </Pressable>
        </Pressable>
      </Modal>
      <ReminderSheet visible={remOpen} onClose={() => setRemOpen(false)} onSaved={() => notice(tr('تم حفظ التذكير'))} memberId={String(id)} memberName={m.name} />
      <RequestCallSheet visible={apptOpen} onClose={() => setApptOpen(false)} coachMemberId={String(id)} />
    </View>
  );
}
