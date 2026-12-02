// التقدّم: الوزن والقياسات، الرسم البياني، السجل الأسبوعي والشهري، وصور قبل وبعد
import React, { useCallback, useMemo, useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Modal } from '@/components/Modal';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@/components/Icon';
import { T, Card, Button, Empty, inputStyle } from './ui';
import { LineChart } from './LineChart';
import { api, type Checkin, type Message } from '@/lib/api';
import { confirm, notice } from '@/lib/confirm';
import { colors, arNum, fmtDate, chev } from '@/lib/theme';
import { useNow } from '@/lib/useNow';
import { useTheme } from '@/lib/appearance';
import { tr, months } from '@/lib/i18n';
import { SkeletonCards } from '@/components/Skeleton';
import { cacheGet, cacheSet } from '@/lib/cache';
import { scrollInsets } from '@/components/TabStack';

const DAY = 86400000;
const n1 = (v?: number | null) => (v === null || v === undefined ? '—' : arNum(String(Math.round(v * 10) / 10)).replace('.', '.'));
const toNum = (v: string) => { const s = v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[.,]/g, '.').trim(); return s ? Number(s) : undefined; };
const MEASURES = (): [keyof Checkin, string, string][] => ([['waist', tr('الخصر'), tr('سم')], ['chest', tr('الصدر'), tr('سم')], ['hips', tr('الورك'), tr('سم')], ['arm', tr('الذراع'), tr('سم')], ['thigh', tr('الفخذ'), tr('سم')], ['bodyFat', tr('نسبة الدهون'), '%']]);

type Data = { items: Checkin[]; startWeight: number | null; height: number | null; since: number | null };

function Field({ label, unit, placeholder, value, onChange }: { label: string; unit: string; placeholder?: string; value: string; onChange: (v: string) => void }) {
  useTheme();
  return (
    <View style={{ width: '48%', gap: 4 }}>
      <T w="semibold" size={13} color={colors.label}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bg, borderRadius: 14, paddingHorizontal: 12, height: 50 }}>
        <TextInput value={value} onChangeText={onChange} keyboardType="decimal-pad" placeholder={placeholder} placeholderTextColor={colors.faint} accessibilityLabel={label}
          style={[inputStyle, { flex: 1, fontSize: 18, paddingVertical: 0 }]} />
        <T size={13} color={colors.muted}>{unit}</T>
      </View>
    </View>
  );
}

export function CheckinSheet({ visible, onClose, onSaved, path, height, last }: { visible: boolean; onClose: () => void; onSaved: () => void; path: string; height: number | null; last?: Checkin | null }) {
  useTheme();
  const insets = useSafeAreaInsets();
  const [f, setF] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const save = async () => {
    const body: any = { note: f.note || '' };
    for (const k of ['weight', 'waist', 'chest', 'hips', 'arm', 'thigh', 'bodyFat', 'height']) { const v = toNum(f[k] || ''); if (v !== undefined && !Number.isNaN(v)) body[k] = v; }
    setBusy(true);
    try { await api(path, { method: 'POST', body }); setF({}); onSaved(); onClose(); } catch (e: any) { notice(tr('تعذّر الحفظ'), e.message); } finally { setBusy(false); }
  };
  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.card }} behavior="padding">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 18, paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 12 }}>
          <T w="bold" size={22}>{tr('تسجيل الوزن والقياسات')}</T>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={tr('إغلاق')} hitSlop={8}><Ionicons name="close" size={26} color={colors.text} /></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 24, gap: 14 }} keyboardShouldPersistTaps="handled">
          <T size={14} color={colors.muted}>{tr('يُفضّل أن تزن نفسك صباحاً قبل الأكل وبنفس الميزان في كل مرة. اكتب فقط ما لديك.')}</T>
          <View style={{ backgroundColor: colors.bg, borderRadius: 18, padding: 16, alignItems: 'center', gap: 4 }}>
            <T w="semibold" size={13} color={colors.label}>{tr('الوزن')}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <TextInput value={f.weight || ''} onChangeText={set('weight')} keyboardType="decimal-pad" placeholder={last?.weight ? n1(last.weight) : '00.0'} placeholderTextColor={colors.chevron} accessibilityLabel={tr('الوزن')} autoFocus
                style={[inputStyle, { fontSize: 44, fontFamily: undefined, fontWeight: '700', width: 170, textAlign: 'center', writingDirection: 'ltr', paddingVertical: 0 }]} />
              <T w="semibold" size={18} color={colors.muted}>{tr('كغم')}</T>
            </View>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 }}>
            {MEASURES().map(([k, l, u]) => <Field key={k} value={f[k] || ''} onChange={set(k)} label={l} unit={u} placeholder={last && last[k] !== null && last[k] !== undefined ? n1(last[k] as number) : undefined} />)}
            {!height ? <Field value={f.height || ''} onChange={set('height')} label={tr('الطول')} unit={tr('سم')} /> : null}
          </View>
          <TextInput value={f.note || ''} onChangeText={set('note')} placeholder={tr('ملاحظة (اختياري): النوم، الدورة الشهرية، أكل خارج البرنامج…')} placeholderTextColor={colors.faint} multiline maxLength={400}
            style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 14, padding: 12, minHeight: 64, textAlignVertical: 'top' }]} />
          <Button title={tr('حفظ')} kind="accent" onPress={save} loading={busy} disabled={!Object.entries(f).some(([k, v]) => k !== 'note' && v.trim())} />
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function periodKey(t: number, mode: 'week' | 'month') {
  const d = new Date(t + 3 * 3600000);
  if (mode === 'month') return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  // الأسبوع يبدأ السبت
  const wd = (d.getUTCDay() + 1) % 7;
  const start = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - wd * DAY;
  return String(start);
}


export function ProgressView({ memberId, top = 0, header, coach, nativeInsets }: { memberId?: string; top?: number; header?: React.ReactNode; coach?: boolean; nativeInsets?: boolean }) {
  useTheme();
  const { width } = useWindowDimensions();
  const base = coach ? `/coach/members/${memberId}` : '';
  const [data, setData] = useState<Data | null>(() => cacheGet<Data>('checkins:' + base) || null);
  const [photos, setPhotos] = useState<Message[]>(() => cacheGet<Message[]>('photos:' + base) || []);
  const [error, setError] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [range, setRange] = useState<'1m' | '3m' | 'all'>('3m');
  const [period, setPeriod] = useState<'week' | 'month'>('week');
  const [metric, setMetric] = useState<keyof Checkin>('weight');
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow();

  const load = useCallback(async () => {
    try {
      const [d, f] = await Promise.all([api<Data>(`${base}/checkins`), api<any>(coach ? `${base}/files?kind=image` : '/files?kind=image')]);
      cacheSet('checkins:' + base, d); cacheSet('photos:' + base, f.items);
      setData(d); setPhotos(f.items); setError(null);
    } catch (e: any) { setError(e.message); }
  }, [base, coach]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const items = useMemo(() => data?.items || [], [data]);
  const weights = useMemo(() => items.filter((c) => c.weight !== null), [items]);
  const latest = weights[weights.length - 1];
  const startW = data?.startWeight ?? weights[0]?.weight ?? null;
  const change = latest && startW ? Math.round((latest.weight! - startW) * 10) / 10 : null;
  const bmi = latest && data?.height ? latest.weight! / ((data.height / 100) ** 2) : null;
  const cutoff = range === '1m' ? now - 31 * DAY : range === '3m' ? now - 92 * DAY : 0;
  const series = items.filter((c) => c[metric] !== null && c.at >= cutoff).map((c) => ({ t: c.at, v: c[metric] as number }));

  const periods = useMemo(() => {
    const map = new Map<string, { key: string; vals: number[]; at: number }>();
    for (const c of weights) {
      const k = periodKey(c.at, period);
      if (!map.has(k)) map.set(k, { key: k, vals: [], at: c.at });
      map.get(k)!.vals.push(c.weight!);
    }
    const arr = [...map.values()].map((p) => ({ ...p, avg: p.vals.reduce((a, b) => a + b, 0) / p.vals.length }));
    return arr.map((p, i) => ({ ...p, diff: i ? Math.round((p.avg - arr[i - 1].avg) * 10) / 10 : null })).reverse().slice(0, 12);
  }, [weights, period]);

  const firstOf = (k: keyof Checkin) => items.find((c) => c[k] !== null);
  const lastOf = (k: keyof Checkin) => [...items].reverse().find((c) => c[k] !== null);
  const tile = Math.floor((Math.min(width, 600) - 36 - 32 - 16) / 3);

  const del = async (c: Checkin) => {
    if (!(await confirm(tr('حذف التسجيل'), tr('{0}{1}', fmtDate(c.at, true), c.weight ? ' · ' + n1(c.weight) + tr(' كغم') : ''), tr('حذف'), true))) return;
    await api(`${base}/checkins/${c.id}`, { method: 'DELETE' }).catch((e) => notice(tr('تعذّر الحذف'), e.message));
    load();
  };

  return (
    <ScrollView {...(nativeInsets ? scrollInsets : {})} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: top, paddingHorizontal: 18, paddingBottom: 40, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      {header}
      {!data ? (error ? <Empty title={tr('تعذّر تحميل التقدّم')} body={error} /> : <SkeletonCards />) : (
        <>
          <Card dark style={{ gap: 14, padding: 18 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View>
                <T size={13} color={colors.heroMuted}>{metric === 'weight' ? tr('الوزن الحالي') : MEASURES().find((m) => m[0] === metric)?.[1]}</T>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
                  <T w="bold" size={42} color="#fff" style={{ lineHeight: 54 }}>{metric === 'weight' ? n1(latest?.weight) : n1(lastOf(metric)?.[metric] as number)}</T>
                  <T size={15} color={colors.heroMuted}>{metric === 'weight' ? tr('كغم') : MEASURES().find((m) => m[0] === metric)?.[2]}</T>
                </View>
              </View>
              {metric === 'weight' && change !== null && change !== 0 ? (
                <View style={{ alignItems: 'flex-end', gap: 2 }}>
                  <View style={{ backgroundColor: change < 0 ? 'rgba(74,222,128,0.18)' : 'rgba(251,191,36,0.18)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 }}>
                    <T w="semibold" size={13} color={change < 0 ? '#4ADE80' : '#FBBF24'}>{tr('{0} {1} كغم', change < 0 ? '↓' : '↑', n1(Math.abs(change)))}</T>
                  </View>
                  <T size={11} color={colors.heroMuted}>{tr('من البداية')}</T>
                </View>
              ) : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
              {([['weight', tr('الوزن')], ...MEASURES().map(([k, l]) => [k, l])] as [keyof Checkin, string][]).filter(([k]) => k === 'weight' || items.some((c) => c[k] !== null)).map(([k, l]) => (
                <Pressable key={k} onPress={() => setMetric(k)} accessibilityRole="button" accessibilityState={{ selected: metric === k }}
                  style={{ height: 30, paddingHorizontal: 12, borderRadius: 999, justifyContent: 'center', backgroundColor: metric === k ? '#fff' : colors.heroLine }}>
                  <T w="semibold" size={12} color={metric === k ? colors.ink : colors.heroMuted}>{l}</T>
                </Pressable>
              ))}
            </ScrollView>
            {series.length ? <LineChart points={series} dark unit="" /> : (
              <View style={{ height: 120, alignItems: 'center', justifyContent: 'center' }}><T size={14} color={colors.heroMuted}>{tr('لا توجد تسجيلات في هذه الفترة')}</T></View>
            )}
            <View style={{ flexDirection: 'row', backgroundColor: colors.heroSoft, borderRadius: 12, padding: 3 }}>
              {([['1m', tr('شهر')], ['3m', tr('3 أشهر')], ['all', tr('الكل')]] as const).map(([k, l]) => (
                <Pressable key={k} onPress={() => setRange(k)} accessibilityRole="button" accessibilityState={{ selected: range === k }} style={{ flex: 1, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: range === k ? colors.heroLine : 'transparent' }}>
                  <T w="semibold" size={13} color={range === k ? '#fff' : colors.heroMuted}>{l}</T>
                </Pressable>
              ))}
            </View>
          </Card>

          {!coach ? <Button title={tr('سجّل وزنك وقياساتك')} kind="accent" icon={<Ionicons name="add-circle" size={20} color="#fff" />} onPress={() => setSheet(true)} /> : (
            <Button title={tr('تسجيل قياس للمشترك')} kind="light" icon={<Ionicons name="add" size={20} color={colors.text} />} onPress={() => setSheet(true)} />
          )}

          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Card style={{ flex: 1, gap: 2 }}>
              <T size={12} color={colors.muted}>{tr('وزن البداية')}</T>
              <T w="bold" size={22}>{n1(startW)}</T>
            </Card>
            <Card style={{ flex: 1, gap: 2 }}>
              <T size={12} color={colors.muted}>{tr('الطول')}</T>
              <T w="bold" size={22}>{data.height ? n1(data.height) : '—'}</T>
            </Card>
            <Card style={{ flex: 1, gap: 2 }}>
              <T size={12} color={colors.muted}>{tr('مؤشر الكتلة')}</T>
              <T w="bold" size={22}>{bmi ? n1(bmi) : '—'}</T>
            </Card>
          </View>

          {MEASURES().some(([k]) => firstOf(k)) ? (
            <Card style={{ gap: 4 }}>
              <T w="semibold" size={16} style={{ marginBottom: 4 }}>{tr('القياسات')}</T>
              {MEASURES().filter(([k]) => firstOf(k)).map(([k, l, u], i) => {
                const a = firstOf(k)![k] as number, b = lastOf(k)![k] as number;
                const d = Math.round((b - a) * 10) / 10;
                return (
                  <View key={k} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                    <T size={15} style={{ flex: 1 }}>{l}</T>
                    <T size={13} color={colors.faint} style={{ width: 64, textAlign: 'center' }}>{n1(a)}</T>
                    <Ionicons name={chev.next === 'chevron-back' ? 'arrow-back' : 'arrow-forward'} size={14} color={colors.faint} />
                    <T w="semibold" size={15} style={{ width: 64, textAlign: 'center' }}>{n1(b)} {u}</T>
                    <T w="semibold" size={13} color={d < 0 ? colors.success : d > 0 ? colors.warn : colors.muted} style={{ width: 54, textAlign: 'left' }}>{d === 0 ? '—' : (d < 0 ? '−' : '+') + n1(Math.abs(d))}</T>
                  </View>
                );
              })}
            </Card>
          ) : null}

          {weights.length ? (
            <Card style={{ gap: 6 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <T w="semibold" size={16}>{tr('سجل التقدّم')}</T>
                <View style={{ flexDirection: 'row', backgroundColor: colors.bg, borderRadius: 10, padding: 3 }}>
                  {([['week', tr('أسبوعي')], ['month', tr('شهري')]] as const).map(([k, l]) => (
                    <Pressable key={k} onPress={() => setPeriod(k)} accessibilityRole="button" accessibilityState={{ selected: period === k }} style={{ paddingHorizontal: 12, height: 28, borderRadius: 8, justifyContent: 'center', backgroundColor: period === k ? colors.card : 'transparent' }}>
                      <T w="semibold" size={12} color={period === k ? colors.text : colors.muted}>{l}</T>
                    </Pressable>
                  ))}
                </View>
              </View>
              {periods.map((p, i) => {
                const label = period === 'month' ? (() => { const [y, m] = p.key.split('-'); return `${months()[Number(m) - 1]} ${arNum(y)}`; })() : tr('أسبوع {0}', fmtDate(Number(p.key) - 3 * 3600000));
                return (
                  <View key={p.key} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                    <T size={14} style={{ flex: 1 }}>{label}</T>
                    <T w="semibold" size={15}>{tr('{0} كغم', n1(p.avg))}</T>
                    <T w="semibold" size={13} color={p.diff === null || p.diff === 0 ? colors.muted : p.diff < 0 ? colors.success : colors.warn} style={{ width: 60, textAlign: 'left' }}>
                      {p.diff === null ? '' : p.diff === 0 ? '—' : (p.diff < 0 ? '−' : '+') + n1(Math.abs(p.diff))}
                    </T>
                  </View>
                );
              })}
            </Card>
          ) : null}

          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <T w="semibold" size={16}>{tr('صور التقدّم')}</T>
              {photos.length >= 2 ? (
                <Pressable onPress={() => router.push({ pathname: '/compare', params: coach ? { memberId } : {} })} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name="git-compare-outline" size={16} color={colors.accent} />
                  <T w="semibold" size={14} color={colors.accent}>{tr('قارن قبل وبعد')}</T>
                </Pressable>
              ) : null}
            </View>
            {photos.length ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {photos.slice(0, 6).map((p) => (
                  <Pressable key={p.id} onPress={() => router.push({ pathname: '/compare', params: coach ? { memberId, after: p.id } : { after: p.id } })}>
                    <Image source={{ uri: p.mediaUrl }} style={{ width: tile, height: tile * 1.25, borderRadius: 12, backgroundColor: colors.avatarBg }} contentFit="cover" />
                    <View style={{ position: 'absolute', bottom: 5, right: 5, backgroundColor: 'rgba(17,17,20,0.6)', borderRadius: 7, paddingHorizontal: 5 }}><T size={10} color="#fff">{fmtDate(p.createdAt)}</T></View>
                  </Pressable>
                ))}
              </View>
            ) : <T size={14} color={colors.muted}>{coach ? tr('لم يرسل صوراً بعد.') : tr('أرسل صورك للمدرب من المحادثة (أمام، جانب، خلف) وستُجمع هنا للمقارنة.')}</T>}
          </Card>

          {items.length ? (
            <Card style={{ gap: 2 }}>
              <T w="semibold" size={16} style={{ marginBottom: 4 }}>{tr('كل التسجيلات')}</T>
              {[...items].reverse().slice(0, 30).map((c, i) => (
                <Pressable key={c.id} onLongPress={() => del(c)} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line, gap: 8 }}>
                  <T size={13} color={colors.muted} style={{ width: 92 }}>{fmtDate(c.at, true)}</T>
                  <T w="semibold" size={14} style={{ flex: 1 }} numberOfLines={1}>{[c.weight !== null ? n1(c.weight) + tr(' كغم') : null, c.waist !== null ? tr('خصر ') + n1(c.waist) : null, c.note || null].filter(Boolean).join(' · ')}</T>
                  {c.addedBy === 'coach' ? <T size={11} color={colors.accent}>{tr('المدرب')}</T> : null}
                </Pressable>
              ))}
              <T size={11} color={colors.faint} style={{ marginTop: 4 }}>{tr('للحذف: اضغط مطوّلاً على التسجيل')}</T>
            </Card>
          ) : (
            <Empty title={tr('ابدأ تسجيل تقدّمك')} body={tr('سجّل وزنك مرة في الأسبوع على الأقل لترى الرسم البياني ويتابعك المدرب.')} />
          )}
        </>
      )}
      <CheckinSheet visible={sheet} onClose={() => setSheet(false)} onSaved={load} path={`${base}/checkins`} height={data?.height ?? null} last={latest} />
    </ScrollView>
  );
}
