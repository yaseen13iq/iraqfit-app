// المشتركين والاشتراكات
import React, { useCallback, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, Avatar, Chip, Empty, inputStyle } from '@/components/ui';
import { TagPill } from '@/components/TagPill';
import { api, type InboxItem } from '@/lib/api';
import { colors, arNum, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { useTabBarSpace } from '@/components/TabBar';

type F = 'all' | 'active' | 'expiring' | 'expired' | 'paused';

function subLine(i: InboxItem) {
  const s = i.subscription;
  if (!s) return [tr('بدون اشتراك'), colors.muted];
  if (s.state === 'expired') { const d = Math.max(0, Math.floor((Date.now() - s.endsAt) / 86400000)); return [d ? tr('انتهى قبل {0} يوم', arNum(d)) : tr('انتهى اليوم'), colors.danger]; }
  if (s.state === 'paused') return [tr('موقوف مؤقتاً'), colors.warn];
  if (s.state === 'upcoming') return [tr('اشتراك قادم'), colors.accent];
  if (s.daysLeft <= 7) return [s.daysLeft === 0 ? tr('ينتهي اليوم') : tr('ينتهي بعد {0} يوم', arNum(s.daysLeft)), colors.warn];
  return [tr('{0} · متبقٍّ {1} يوم', tr(s.planLabel), arNum(s.daysLeft)), colors.muted];
}

export default function Members() {
  const tabSpace = useTabBarSpace();
  useTheme();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<InboxItem[] | null>(null);
  const [f, setF] = useState<F>('all');
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => { try { setItems((await api<any>('/coach/inbox')).items); setError(null); } catch (e: any) { setError(e.message); } }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const counts = useMemo(() => {
    const l = items || [];
    return {
      all: l.length,
      active: l.filter((i) => i.subscription?.state === 'active').length,
      expiring: l.filter((i) => i.subscription?.state === 'active' && i.subscription.daysLeft <= 7).length,
      expired: l.filter((i) => i.subscription?.state === 'expired').length,
      paused: l.filter((i) => i.subscription?.state === 'paused').length
    };
  }, [items]);

  const list = useMemo(() => {
    let l = [...(items || [])];
    if (f === 'active') l = l.filter((i) => i.subscription?.state === 'active');
    if (f === 'expiring') l = l.filter((i) => i.subscription?.state === 'active' && i.subscription.daysLeft <= 7);
    if (f === 'expired') l = l.filter((i) => i.subscription?.state === 'expired');
    if (f === 'paused') l = l.filter((i) => i.subscription?.state === 'paused');
    const s = q.trim().toLowerCase();
    if (s) l = l.filter((i) => i.name.toLowerCase().includes(s) || (i.instagram || '').toLowerCase().includes(s) || i.tags.some((t) => t.includes(s)));
    // الأقرب للانتهاء أولاً
    const key = (i: InboxItem) => (i.subscription ? (i.subscription.state === 'expired' ? 100000 + i.subscription.endsAt / 1e9 : i.subscription.endsAt / 1e9) : 1e9);
    return f === 'all' ? l.sort((a, b) => a.name.localeCompare(b.name, 'ar')) : l.sort((a, b) => key(a) - key(b));
  }, [items, f, q]);

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 14, paddingBottom: 30 + tabSpace, gap: 14 }} keyboardShouldPersistTaps="handled"
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <View style={{ paddingHorizontal: 18, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <View>
          <T w="semibold" size={13} color={colors.accent}>{tr('وضع المدرب')}</T>
          <T w="bold" size={32} style={{ lineHeight: 44 }}>{tr('المشتركون')}</T>
        </View>
        <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 4 }}>
          <Pressable onPress={() => router.push('/c/import')} style={{ height: 40, borderRadius: 20, backgroundColor: colors.card, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="cloud-upload-outline" size={18} color={colors.text} />
            <T w="semibold" size={14}>{tr('نقل جماعي')}</T>
          </Pressable>
          <Pressable onPress={() => router.push('/c/add')} accessibilityLabel={tr('إضافة مشترك')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.strong, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="add" size={24} color={colors.onStrong} />
          </Pressable>
        </View>
      </View>

      <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 18 }}>
        {([['active', tr('فعّال'), colors.text], ['expiring', tr('ينتهي قريباً'), colors.warn], ['expired', tr('منتهي'), colors.danger]] as const).map(([k, l, c]) => (
          <Pressable key={k} onPress={() => setF(f === k ? 'all' : k)} style={{ flex: 1 }}>
            <Card style={{ padding: 14, borderWidth: 2, borderColor: f === k ? colors.strong : 'transparent' }}>
              <T w="bold" size={28} color={c} style={{ lineHeight: 36 }}>{arNum(counts[k])}</T>
              <T size={13} color={colors.muted}>{l}</T>
            </Card>
          </Pressable>
        ))}
      </View>

      <View style={{ marginHorizontal: 18, height: 42, borderRadius: 13, backgroundColor: colors.field, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8 }}>
        <Ionicons name="search" size={18} color={colors.faint} />
        <TextInput value={q} onChangeText={setQ} placeholder={tr('ابحث بالاسم أو الإنستغرام أو التصنيف')} placeholderTextColor={colors.faint} style={[inputStyle, { flex: 1, paddingVertical: 0 }]} />
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>
        <Chip label={tr('الكل')} count={arNum(counts.all)} active={f === 'all'} onPress={() => setF('all')} />
        <Chip label={tr('فعّال')} count={arNum(counts.active)} active={f === 'active'} onPress={() => setF('active')} />
        <Chip label={tr('ينتهي قريباً')} count={arNum(counts.expiring)} active={f === 'expiring'} onPress={() => setF('expiring')} />
        <Chip label={tr('منتهي')} count={arNum(counts.expired)} active={f === 'expired'} onPress={() => setF('expired')} />
        <Chip label={tr('موقوف')} count={arNum(counts.paused)} active={f === 'paused'} onPress={() => setF('paused')} />
      </ScrollView>

      {!items ? (error ? <Empty title={tr('تعذّر تحميل المشتركين')} body={error} /> : <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} />) : !list.length ? (
        <Empty title={items.length ? tr('لا توجد نتائج') : tr('لا يوجد لديك مشتركون بعد')} body={items.length ? undefined : tr('أضف مشتركيك واحداً تلو الآخر، أو استخدم «نقل جماعي» لنقلهم جميعاً دفعة واحدة.')} />
      ) : (
        <Card style={{ marginHorizontal: 18, paddingVertical: 4, paddingHorizontal: 14 }}>
          {list.map((i, idx) => {
            const [line, color] = subLine(i);
            return (
              <Pressable key={i.id} onPress={() => router.push({ pathname: '/c/member/[id]', params: { id: i.id } })}
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: idx ? 1 : 0, borderTopColor: colors.line, opacity: pressed ? 0.6 : 1 })}>
                <Avatar name={i.name} size={44} />
                <View style={{ flex: 1 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <T w="semibold" size={15} numberOfLines={1} style={{ flexShrink: 1 }}>{i.name}</T>
                    {i.tags.slice(0, 1).map((t) => <TagPill key={t} tag={t} />)}
                  </View>
                  <T size={13} color={color}>{line}</T>
                </View>
                <Ionicons name={chev.next} size={18} color={colors.chevron} />
              </Pressable>
            );
          })}
        </Card>
      )}
    </ScrollView>
  );
}
