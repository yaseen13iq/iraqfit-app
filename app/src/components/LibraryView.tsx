// مكتبة التمارين: مصنّفة حسب العضلة ونوع التمرين
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@/components/Icon';
import { T, Chip, Empty, inputStyle } from './ui';
import { api, type Exercise } from '@/lib/api';
import { colors, arNum, dir } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { SkeletonList } from '@/components/Skeleton';
import { cacheGet, cacheSet } from '@/lib/cache';
import { scrollInsets } from '@/components/TabStack';


export function ExerciseTile({ ex, width }: { ex: Exercise; width: number }) {
  useTheme();
  return (
    <Pressable onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: ex.id } })} accessibilityRole="button" accessibilityLabel={ex.name}
      style={({ pressed }) => ({ width, borderRadius: 18, overflow: 'hidden', backgroundColor: colors.card, opacity: pressed ? 0.85 : 1 })}>
      <View style={{ height: width * 0.72, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
        {ex.coverUrl ? <Image source={{ uri: ex.coverUrl }} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" transition={120} /> : <Ionicons name={ex.muscle === 'كارديو' ? 'walk' : 'barbell'} size={34} color="#818CF8" />}
        {ex.hasVideo ? (
          <View style={{ position: 'absolute', bottom: 8, ...dir.end(8), flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: 'rgba(0,0,0,0.6)', borderRadius: 999, paddingHorizontal: 8, paddingVertical: 2 }}>
            <Ionicons name="play" size={11} color="#fff" />
            <T size={11} color="#fff">{tr('فيديو')}</T>
          </View>
        ) : null}
      </View>
      <View style={{ padding: 10, gap: 1 }}>
        <T w="semibold" size={14} numberOfLines={1}>{ex.name}</T>
        <T size={12} color={colors.muted} numberOfLines={1}>{ex.sets || tr(ex.type)}</T>
      </View>
    </Pressable>
  );
}

export function LibraryView({ coach, top = 0, header, nativeInsets }: { coach?: boolean; top?: number; header?: React.ReactNode; nativeInsets?: boolean }) {
  useTheme();
  const { width } = useWindowDimensions();
  const [data, setData] = useState<{ muscles: string[]; types: string[]; items: Exercise[] } | null>(() => cacheGet<any>('/exercises') || null);
  const [error, setError] = useState<string | null>(null);
  const [muscle, setMuscle] = useState<string | null>(null);
  const [type, setType] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => { try { const d = await api<any>('/exercises'); cacheSet('/exercises', d); setData(d); setError(null); } catch (e: any) { setError(e.message); } }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const list = useMemo(() => {
    let l = data?.items || [];
    if (muscle) l = l.filter((e) => e.muscle === muscle);
    if (type) l = l.filter((e) => e.type === type);
    const s = q.trim();
    if (s) l = l.filter((e) => e.name.includes(s));
    return l;
  }, [data, muscle, type, q]);
  const groups = useMemo(() => {
    const map = new Map<string, Exercise[]>();
    for (const e of list) { if (!map.has(e.muscle)) map.set(e.muscle, []); map.get(e.muscle)!.push(e); }
    return (data?.muscles || []).filter((m) => map.has(m)).map((m) => [m, map.get(m)!] as const);
  }, [list, data]);
  const tileW = Math.floor((Math.min(width, 600) - 36 - 12) / 2);

  return (
    <ScrollView {...(nativeInsets ? scrollInsets : {})} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: top, paddingBottom: 40, gap: 12 }} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <View style={{ paddingHorizontal: 18 }}>{header}</View>
      <View style={{ marginHorizontal: 18, height: 42, borderRadius: 13, backgroundColor: colors.field, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8 }}>
        <Ionicons name="search" size={18} color={colors.faint} />
        <TextInput value={q} onChangeText={setQ} placeholder={tr('ابحث عن تمرين')} placeholderTextColor={colors.faint} style={[inputStyle, { flex: 1, paddingVertical: 0 }]} accessibilityLabel={tr('بحث بالتمارين')} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>
        <Chip label={tr('كل العضلات')} active={!muscle} onPress={() => setMuscle(null)} />
        {(data?.muscles || []).map((m) => {
          const n = data!.items.filter((e) => e.muscle === m).length;
          return n || coach ? <Chip key={m} label={tr(m)} count={n ? arNum(n) : undefined} active={muscle === m} onPress={() => setMuscle(muscle === m ? null : m)} /> : null;
        })}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>
        {(data?.types || []).map((t) => <Chip key={t} tone="accent" label={tr(t)} active={type === t} onPress={() => setType(type === t ? null : t)} />)}
      </ScrollView>
      {!data ? (error ? <Empty title={tr('تعذّر تحميل المكتبة')} body={error} /> : <SkeletonList />) : !list.length ? (
        <Empty title={data.items.length ? tr('لا توجد نتائج') : coach ? tr('المكتبة فارغة') : tr('المكتبة قريباً')} body={data.items.length ? undefined : coach ? tr('أضف أول تمرين مع فيديو الشرح، وصنّفه حسب العضلة.') : tr('سيضيف المدرب فيديوهات شرح التمارين هنا.')} />
      ) : groups.map(([m, items]) => (
        <View key={m} style={{ gap: 10, paddingHorizontal: 18 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <T w="bold" size={20}>{tr(m)}</T>
            <T size={13} color={colors.muted}>{tr('{0} تمرين', arNum(items.length))}</T>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {items.map((e) => <ExerciseTile key={e.id} ex={e} width={tileW} />)}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
