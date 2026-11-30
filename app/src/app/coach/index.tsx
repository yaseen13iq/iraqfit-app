// صندوق رسائل المدرب: الأولوية لمن يحتاج رد
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Avatar, Chip, Empty, inputStyle } from '@/components/ui';
import { api, type InboxItem } from '@/lib/api';
import { realtime } from '@/lib/realtime';
import { TagPill } from '@/components/TagPill';
import { colors, arNum, fmtRelative } from '@/lib/theme';

type Filter = 'needsReply' | 'all' | 'new' | 'expiring' | 'expired';
const FILTERS: [Filter, string][] = [['needsReply', 'يحتاج رد'], ['all', 'الكل'], ['new', 'جدد'], ['expiring', 'قريب ينتهي'], ['expired', 'منتهي']];

function Row({ item }: { item: InboxItem }) {
  const flag = item.flags[0];
  const flagText = flag ? (flag.type === 'expiring' ? (flag.days === 0 ? 'ينتهي اليوم' : `ينتهي بعد ${arNum(flag.days || 0)} يوم`) : flag.type === 'expired' ? 'الاشتراك منتهي' : `ساكت من ${arNum(flag.days || 0)} أيام`) : null;
  const flagColor = flag?.type === 'expired' ? colors.danger : flag?.type === 'expiring' ? colors.warn : colors.muted;
  return (
    <Pressable onPress={() => router.push({ pathname: '/c/chat/[id]', params: { id: item.id, name: item.name } })}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 11, backgroundColor: pressed ? '#ECECF1' : 'transparent' })}>
      <Avatar name={item.name} size={52} />
      <View style={{ flex: 1, gap: 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          <T w={item.unread ? 'bold' : 'semibold'} size={16} numberOfLines={1} style={{ flexShrink: 1 }}>{item.name}</T>
          {item.tags.slice(0, 1).map((t) => <TagPill key={t} tag={t} />)}
          {item.isNew ? <View style={{ backgroundColor: colors.accentSoft, borderRadius: 999, paddingHorizontal: 8 }}><T w="semibold" size={11} color={colors.accent} style={{ lineHeight: 19 }}>جديد</T></View> : null}
          <View style={{ flex: 1 }} />
          <T size={12} color={item.unread ? colors.accent : colors.faint}>{item.lastMessageAt ? fmtRelative(item.lastMessageAt) : ''}</T>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <T size={14} color={item.unread ? '#3F3F46' : colors.muted} numberOfLines={1} style={{ flex: 1 }}>
            {item.preview ? (item.lastFromCoach ? 'أنت: ' : '') + item.preview : 'لم يبدأ المحادثة بعد'}
          </T>
          {item.unread ? <View style={{ minWidth: 22, height: 22, borderRadius: 11, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}><T w="bold" size={12} color="#fff" style={{ lineHeight: 18 }}>{arNum(item.unread)}</T></View> : null}
        </View>
        {flagText ? <T w="medium" size={12} color={flagColor}>{flagText}</T> : null}
      </View>
    </Pressable>
  );
}

export default function Inbox() {
  const insets = useSafeAreaInsets();
  const [filter, setFilter] = useState<Filter>('needsReply');
  const [data, setData] = useState<{ counts: Record<string, number>; items: InboxItem[] } | null>(null);
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const first = useRef(true);
  const load = useCallback(async () => {
    try {
      const d = await api<any>('/coach/inbox');
      // أول مرة: إذا ماكو أحد يحتاج رد نعرض الكل
      if (first.current) { first.current = false; if (!d.counts.needsReply) setFilter('all'); }
      setData(d); setError(null);
    } catch (e: any) { setError(e.message); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const off = realtime.on((ev) => { if (ev.type === 'message' || ev.type === 'read') { if (t) clearTimeout(t); t = setTimeout(load, 400); } });
    return () => { off(); if (t) clearTimeout(t); };
  }, [load]);

  const items = useMemo(() => {
    if (!data) return [];
    let list = data.items;
    if (filter === 'needsReply') list = list.filter((i) => i.needsReply);
    else if (filter === 'new') list = list.filter((i) => i.isNew);
    else if (filter === 'expiring') list = list.filter((i) => i.flags.some((f) => f.type === 'expiring'));
    else if (filter === 'expired') list = list.filter((i) => i.flags.some((f) => f.type === 'expired'));
    const s = q.trim().toLowerCase();
    if (s) list = list.filter((i) => i.name.toLowerCase().includes(s) || (i.preview || '').toLowerCase().includes(s) || (i.instagram || '').toLowerCase().includes(s) || i.tags.some((t) => t.includes(s)));
    return list;
  }, [data, filter, q]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FlatList
        data={items}
        keyExtractor={(i) => i.id}
        renderItem={({ item }) => <Row item={item} />}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        ListHeaderComponent={
          <View style={{ paddingTop: insets.top + 14, gap: 12, paddingBottom: 6 }}>
            <View style={{ paddingHorizontal: 18, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <View>
                <T w="semibold" size={13} color={colors.accent}>وضع المدرب</T>
                <T w="bold" size={32} style={{ lineHeight: 44 }}>الرسائل</T>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 4 }}>
                <Pressable onPress={() => router.push('/c/settings')} accessibilityLabel="الإعدادات" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="settings-outline" size={21} color={colors.ink} />
                </Pressable>
                <Pressable onPress={() => router.push('/c/add')} accessibilityLabel="إضافة مشترك" style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="person-add-outline" size={19} color="#fff" />
                </Pressable>
              </View>
            </View>
            <View style={{ marginHorizontal: 18, height: 42, borderRadius: 13, backgroundColor: colors.field, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8 }}>
              <Ionicons name="search" size={18} color={colors.faint} />
              <TextInput value={q} onChangeText={setQ} placeholder="ابحث بالاسم أو بالرسائل" placeholderTextColor={colors.faint} style={[inputStyle, { flex: 1, paddingVertical: 0 }]} accessibilityLabel="بحث" />
              {q ? <Pressable onPress={() => setQ('')} hitSlop={8}><Ionicons name="close-circle" size={18} color={colors.faint} /></Pressable> : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>
              {FILTERS.map(([f, label]) => <Chip key={f} label={label} count={data ? arNum(data.counts[f] ?? 0) : undefined} active={filter === f} onPress={() => setFilter(f)} />)}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={!data ? (error ? <Empty title="ما قدرنا نحمّل الرسائل" body={error} /> : <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />) : (
          data.counts.all === 0
            ? <Empty title="ما عندك مشتركين بعد" body="اضغط زر الإضافة فوق، وأرسل للمشترك كود الدعوة حتى يدخل." />
            : <Empty title={filter === 'needsReply' && !q ? 'كل الرسائل مردود عليها' : 'ما في نتائج'} body={filter === 'needsReply' && !q ? 'عاشت إيدك، ماكو أحد ينتظر رد.' : undefined} />
        )}
        contentContainerStyle={{ paddingBottom: 20 }}
      />
    </View>
  );
}
