// رحلتي مع عراق فيت: سجل حياة رياضية من أول يوم — الأيام معنا، الأرقام، الإنجازات، وكل محطة بتاريخها.
// يبقى محفوظ حتى بعد ما يخلص الاشتراك.
import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { Ionicons } from '@/components/Icon';
import { T, LargeTitle, Empty } from '@/components/ui';
import { BackLink } from '@/components/BackLink';
import { Modal } from '@/components/Modal';
import { Press } from '@/components/Press';
import { SkeletonCards } from '@/components/Skeleton';
import { api } from '@/lib/api';
import { colors, radius, arNum, fmtDate } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr, months } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';
import { cacheGet, cacheSet } from '@/lib/cache';

type Kind = 'streak' | 'workouts' | 'loyal' | 'checkin';
type Achievement = { id: string; kind: Kind; n: number; at: number | null; progress: number };
type Item =
  | { type: 'joined'; at: number }
  | { type: 'subscription'; at: number; plan: string; renew: boolean }
  | { type: 'achievement'; at: number; kind: Kind; n: number }
  | { type: 'program'; at: number; name: string }
  | { type: 'weight'; at: number; weight: number; diff: number | null }
  | { type: 'badge'; at: number; badge: string };
type Journey = {
  joinedAt: number; withUs: number;
  stats: { workouts: number; currentStreak: number; bestStreak: number; checkins: number; startWeight: number | null; lastWeight: number | null; weightChange: number | null; programs: number; subscriptions: number };
  achievements: Achievement[]; timeline: Item[];
};

const KIND: Record<Kind, { icon: any; color: string }> = {
  streak: { icon: 'flame', color: '#FF9500' },
  workouts: { icon: 'barbell', color: '#5856D6' },
  loyal: { icon: 'ribbon', color: '#FF2D55' },
  checkin: { icon: 'scale', color: '#30B0C7' },
};
const PLAN: Record<string, string> = { '3m': '3 أشهر', '6m': '6 أشهر', '12m': 'سنة', vip: 'VIP' };
const n1 = (v: number) => arNum(String(Math.round(v * 10) / 10));

function achTitle(a: { kind: Kind; n: number }) {
  if (a.kind === 'streak') return tr('سلسلة {0} يوم', arNum(a.n));
  if (a.kind === 'workouts') return a.n === 1 ? tr('أول تمرين') : tr('{0} تمرين', arNum(a.n));
  if (a.kind === 'loyal') return tr('{0} يوم معنا', arNum(a.n));
  return a.n === 1 ? tr('أول قياس') : tr('{0} قياسات', arNum(a.n));
}
function achDesc(a: Achievement) {
  if (a.kind === 'streak') return tr('تمرّنت {0} يوم متتالي بدون انقطاع.', arNum(a.n));
  if (a.kind === 'workouts') return a.n === 1 ? tr('سجّلت أول تمرين لك.') : tr('أكملت {0} تمرين مسجّل.', arNum(a.n));
  if (a.kind === 'loyal') return tr('صار لك {0} يوم مع عراق فيت.', arNum(a.n));
  return a.n === 1 ? tr('سجّلت وزنك أول مرة.') : tr('سجّلت وزنك {0} مرات.', arNum(a.n));
}
function remaining(a: Achievement, j: Journey) {
  const have = a.kind === 'streak' ? j.stats.bestStreak : a.kind === 'workouts' ? j.stats.workouts : a.kind === 'loyal' ? j.withUs : j.stats.checkins;
  const left = Math.max(1, a.n - have);
  const unit = a.kind === 'workouts' ? tr('تمرين') : a.kind === 'checkin' ? tr('قياس') : tr('يوم');
  return tr('باقي {0} {1}', arNum(left), unit);
}
function itemText(x: Item): { icon: any; color: string; text: string } {
  switch (x.type) {
    case 'joined': return { icon: 'sparkles', color: colors.accent, text: tr('انضممت إلى عراق فيت') };
    case 'subscription': return { icon: 'card', color: '#34C759', text: x.renew ? tr('جدّدت اشتراكك ({0})', tr(PLAN[x.plan] || x.plan)) : tr('بدأ اشتراكك ({0})', tr(PLAN[x.plan] || x.plan)) };
    case 'achievement': {
      const k = KIND[x.kind];
      const text = x.kind === 'streak' ? tr('وصلت لسلسلة {0} يوم متتالي', arNum(x.n))
        : x.kind === 'workouts' ? (x.n === 1 ? tr('سجّلت أول تمرين') : tr('أكملت {0} تمرين', arNum(x.n)))
        : x.kind === 'loyal' ? tr('أكملت {0} يوم مع عراق فيت', arNum(x.n))
        : x.n === 1 ? tr('أول قياس لوزنك') : tr('سجّلت {0} قياسات', arNum(x.n));
      return { icon: k.icon, color: k.color, text };
    }
    case 'program': return { icon: 'document-text', color: '#5856D6', text: x.name ? tr('وصلك برنامج: {0}', x.name) : tr('وصلك برنامج من المدرب') };
    case 'weight': return { icon: 'scale', color: '#30B0C7', text: tr('سجّلت وزنك: {0} كغ', n1(x.weight)) + (x.diff ? ` (${x.diff > 0 ? '+' : ''}${n1(x.diff)})` : '') };
    case 'badge': return { icon: 'shield-checkmark', color: '#007AFF', text: tr('حصلت على شارة جديدة') };
  }
}

function Medal({ a, size = 62 }: { a: Achievement; size?: number }) {
  useTheme();
  const k = KIND[a.kind];
  const open = !!a.at;
  const r = size / 2 - 3, c = 2 * Math.PI * r;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        {open ? (
          <>
            <Defs><LinearGradient id={'m' + a.id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={k.color} stopOpacity="1" /><Stop offset="1" stopColor={k.color} stopOpacity="0.72" /></LinearGradient></Defs>
            <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={`url(#m${a.id})`} />
            <Circle cx={size / 2} cy={size / 2} r={size / 2 - 5} fill="none" stroke="#ffffff" strokeOpacity="0.35" strokeWidth="1.5" />
          </>
        ) : (
          <>
            <Circle cx={size / 2} cy={size / 2} r={size / 2} fill={colors.field} />
            <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={colors.line} strokeWidth="4" />
            {a.progress > 0 ? <Circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={k.color} strokeWidth="4" strokeLinecap="round"
              strokeDasharray={`${c * a.progress} ${c}`} transform={`rotate(-90 ${size / 2} ${size / 2})`} /> : null}
          </>
        )}
      </Svg>
      <Ionicons name={open ? k.icon : 'lock-closed'} size={open ? size * 0.42 : size * 0.3} color={open ? '#fff' : colors.faint} />
    </View>
  );
}

function Stat({ icon, color, label, value, sub }: { icon: any; color: string; label: string; value: string; sub?: string }) {
  useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.card, borderRadius: radius.lg, padding: 14, gap: 6 }}>
      <View style={{ width: 30, height: 30, borderRadius: 9, backgroundColor: color, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={16} color="#fff" /></View>
      <T w="medium" size={13} color={colors.muted}>{label}</T>
      <T w="bold" size={22} style={{ lineHeight: 30 }}>{value}</T>
      {sub ? <T size={12} color={colors.muted} numberOfLines={1}>{sub}</T> : null}
    </View>
  );
}

export default function JourneyScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  const [j, setJ] = useState<Journey | null>(() => cacheGet<Journey>('journey') || null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [pick, setPick] = useState<Achievement | null>(null);

  const load = useCallback(async () => {
    try { const d = await api<Journey>('/journey'); cacheSet('journey', d); setJ(d); setError(null); } catch (e: any) { setError(e.message); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const open = j ? j.achievements.filter((a) => a.at) : [];
  // نعرض أول إنجاز مقفول من كل نوع بعد المفتوحة، حتى يبين الهدف الجاي بدون زحمة
  const nextOnes = j ? (['streak', 'workouts', 'loyal', 'checkin'] as Kind[]).map((k) => j.achievements.find((a) => a.kind === k && !a.at)).filter(Boolean) as Achievement[] : [];
  const shown = [...open.sort((a, b) => (b.at || 0) - (a.at || 0)), ...nextOnes];

  // السجل مجمّع حسب الشهر
  const groups: { key: string; title: string; items: Item[] }[] = [];
  for (const x of j?.timeline || []) {
    const d = new Date(x.at + 3 * 3600000);
    const key = d.getUTCFullYear() + '-' + d.getUTCMonth();
    let g = groups[groups.length - 1];
    if (!g || g.key !== key) { g = { key, title: `${months()[d.getUTCMonth()]} ${arNum(d.getUTCFullYear())}`, items: [] }; groups.push(g); }
    g.items.push(x);
  }

  const wc = j?.stats.weightChange;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 4, paddingBottom: insets.bottom + 40, paddingHorizontal: 16, gap: 18 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.accent} />}>
        <View>
          <BackLink fallback="/member" />
          <LargeTitle title={tr('رحلتي')} kicker={tr('عراق فيت')} />
        </View>

        {!j ? (error ? <Empty title={tr('تعذّر التحميل')} body={error} action={tr('إعادة المحاولة')} onAction={load} /> : <SkeletonCards />) : (
          <>
            {/* البطاقة الرئيسية */}
            <View style={{ borderRadius: radius.xl, overflow: 'hidden', backgroundColor: colors.hero }}>
              <Svg width="100%" height="100%" style={{ position: 'absolute' }} preserveAspectRatio="none">
                <Defs><LinearGradient id="jg" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#ffffff" stopOpacity="0.16" /><Stop offset="1" stopColor="#000000" stopOpacity="0.14" /></LinearGradient></Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill="url(#jg)" />
                <Circle cx="88%" cy="12%" r="96" fill="#ffffff" opacity="0.07" />
                <Circle cx="6%" cy="96%" r="64" fill="#ffffff" opacity="0.05" />
              </Svg>
              <View style={{ padding: 20, gap: 4 }}>
                <T w="semibold" size={13} color={colors.heroMuted}>{tr('معك من {0}', fmtDate(j.joinedAt, true))}</T>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8, marginTop: 4 }}>
                  <T w="bold" size={48} color="#fff" style={{ lineHeight: 60 }}>{arNum(j.withUs)}</T>
                  <T w="semibold" size={18} color="#fff">{tr('يوم مع عراق فيت')}</T>
                </View>
                <View style={{ flexDirection: 'row', gap: 8, marginTop: 12, flexWrap: 'wrap' }}>
                  {[
                    { icon: 'barbell' as any, label: tr('{0} تمرين', arNum(j.stats.workouts)) },
                    { icon: 'flame', label: tr('أفضل سلسلة {0}', arNum(j.stats.bestStreak)) },
                    { icon: 'trophy', label: tr('{0} إنجاز', arNum(open.length)) },
                  ].map((p) => (
                    <View key={p.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: colors.heroSoft, borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 5 }}>
                      <Ionicons name={p.icon} size={13} color="#fff" />
                      <T w="semibold" size={12} color="#fff">{p.label}</T>
                    </View>
                  ))}
                </View>
              </View>
            </View>

            {/* الأرقام */}
            <View style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Stat icon="flame" color="#FF9500" label={tr('السلسلة الحالية')} value={tr('{0} يوم', arNum(j.stats.currentStreak))} sub={tr('أفضل سلسلة: {0} يوم', arNum(j.stats.bestStreak))} />
                <Stat icon="scale" color="#30B0C7" label={tr('تغيّر الوزن')} value={wc === null || wc === undefined ? '—' : `${wc > 0 ? '+' : ''}${n1(wc)} ${tr('كغ')}`}
                  sub={j.stats.startWeight !== null && j.stats.lastWeight !== null ? tr('{0} ← {1} كغ', n1(j.stats.startWeight), n1(j.stats.lastWeight)) : tr('سجّل وزنك ليبان تقدّمك')} />
              </View>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <Stat icon="barbell" color="#5856D6" label={tr('تمارين مسجّلة')} value={arNum(j.stats.workouts)} />
                <Stat icon="document-text" color="#34C759" label={tr('برامج من المدرب')} value={arNum(j.stats.programs)} />
              </View>
            </View>

            {/* الإنجازات */}
            <View style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 4 }}>
                <T w="bold" size={20}>{tr('إنجازاتي')}</T>
                <T size={13} color={colors.muted}>{tr('{0} من {1}', arNum(open.length), arNum(j.achievements.length))}</T>
              </View>
              <View style={{ backgroundColor: colors.card, borderRadius: radius.lg, paddingVertical: 14, paddingHorizontal: 6, flexDirection: 'row', flexWrap: 'wrap' }}>
                {shown.map((a) => (
                  <Press key={a.id} onPress={() => { haptic.select(); setPick(a); }} scale={0.94} haptic={false} accessibilityRole="button" accessibilityLabel={achTitle(a) + (a.at ? '' : '، ' + tr('مقفول'))}
                    style={{ width: '33.33%', alignItems: 'center', gap: 6, paddingVertical: 8 }}>
                    <Medal a={a} />
                    <T w="semibold" size={12} color={a.at ? colors.text : colors.muted} numberOfLines={1}>{achTitle(a)}</T>
                  </Press>
                ))}
              </View>
            </View>

            {/* السجل */}
            <View style={{ gap: 10 }}>
              <T w="bold" size={20} style={{ paddingHorizontal: 4 }}>{tr('محطات رحلتي')}</T>
              {groups.map((g) => (
                <View key={g.key} style={{ gap: 6 }}>
                  <T w="semibold" size={13} color={colors.muted} style={{ paddingHorizontal: 6 }}>{g.title}</T>
                  <View style={{ backgroundColor: colors.card, borderRadius: radius.lg, paddingVertical: 6 }}>
                    {g.items.map((x, i) => {
                      const t = itemText(x);
                      const last = i === g.items.length - 1;
                      return (
                        <View key={x.type + x.at + i} style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 14 }}>
                          <View style={{ alignItems: 'center', width: 30 }}>
                            <View style={{ width: 2, height: 8, backgroundColor: i === 0 ? 'transparent' : colors.line }} />
                            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: t.color, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={t.icon} size={15} color="#fff" /></View>
                            <View style={{ width: 2, flex: 1, minHeight: 8, backgroundColor: last ? 'transparent' : colors.line }} />
                          </View>
                          <View style={{ flex: 1, paddingTop: 10, paddingBottom: last ? 10 : 12, gap: 2 }}>
                            <T w="medium" size={15}>{t.text}</T>
                            <T size={12} color={colors.muted}>{fmtDate(x.at, true)}</T>
                          </View>
                        </View>
                      );
                    })}
                  </View>
                </View>
              ))}
            </View>
          </>
        )}
      </ScrollView>

      {pick && j ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => setPick(null)}>
          <Press haptic={false} scale={1} onPress={() => setPick(null)} accessibilityLabel={tr('إغلاق')} style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.45)', justifyContent: 'center', padding: 28 }}>
            <View style={{ backgroundColor: colors.card, borderRadius: radius.xl, padding: 24, alignItems: 'center', gap: 10 }}>
              <Medal a={pick} size={96} />
              <T w="bold" size={22} style={{ marginTop: 6 }}>{achTitle(pick)}</T>
              <T size={15} color={colors.muted} style={{ textAlign: 'center' }}>{achDesc(pick)}</T>
              <View style={{ marginTop: 4, backgroundColor: pick.at ? colors.accentSoft : colors.field, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 6 }}>
                <T w="semibold" size={13} color={pick.at ? colors.accent : colors.muted}>{pick.at ? tr('حصلت عليه {0}', fmtDate(pick.at, true)) : remaining(pick, j)}</T>
              </View>
            </View>
          </Press>
        </Modal>
      ) : null}
    </View>
  );
}
