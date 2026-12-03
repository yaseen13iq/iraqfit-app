// صندوق رسائل المدرب: الأولوية لمن يحتاج رد
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { FlatList, Platform, Pressable, RefreshControl, ScrollView, TextInput, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@/components/Icon';
import { T, Chip, Empty, inputStyle } from '@/components/ui';
import { api, type InboxItem } from '@/lib/api';
import { realtime } from '@/lib/realtime';
import { colors, arNum } from '@/lib/theme';
import { InboxRow } from '@/components/InboxRow';
import { ChatPeek } from '@/components/ChatPeek';
import { MuteSheet } from '@/components/ConvSettingsSheet';
import { confirm, notice } from '@/lib/confirm';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { SkeletonList } from '@/components/Skeleton';
import { cacheGet, cacheSet } from '@/lib/cache';
import { AnnouncementBanner } from '@/components/Announcement';
import { useSession } from '@/lib/session';

type Filter = 'needsReply' | 'all' | 'new' | 'expiring' | 'expired';
const FILTERS = (): [Filter, string][] => ([['all', tr('الكل')], ['needsReply', tr('يحتاج رد')], ['new', tr('جدد')], ['expiring', tr('قريب ينتهي')], ['expired', tr('منتهي')]]);

export default function Inbox() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { config } = useSession();
  const [filter, setFilter] = useState<Filter>('all');
  const [openId, setOpenId] = useState<string | null>(null);
  const [peek, setPeek] = useState<InboxItem | null>(null);
  const [muting, setMuting] = useState<InboxItem | null>(null);
  const [data, setData] = useState<{ counts: Record<string, number>; items: InboxItem[] } | null>(() => cacheGet('/coach/inbox') || null);
  const [q, setQ] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const d = await api<any>('/coach/inbox');
      cacheSet('/coach/inbox', d);
      setData(d); setError(null);
    } catch (e: any) { setError(e.message); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const off = realtime.on((ev) => { if (ev.type === 'message' || ev.type === 'read') { if (t) clearTimeout(t); t = setTimeout(load, 400); } });
    return () => { off(); if (t) clearTimeout(t); };
  }, [load]);

  // تعديل محلي فوري ثم حفظ بالسيرفر
  const patchLocal = (id: string, p: Partial<InboxItem>) => setData((d) => d && { ...d, items: d.items.map((i) => (i.id === id ? { ...i, ...p } : i)) });
  const conv = async (i: InboxItem, body: any, local: Partial<InboxItem>) => {
    patchLocal(i.id, local);
    try { await api(`/coach/members/${i.id}/conversation`, { method: 'PATCH', body }); load(); }
    catch (e: any) { notice(tr('لم يتغيّر'), e.message); load(); }
  };
  const actions = {
    pin: (i: InboxItem) => conv(i, { pinned: !i.pinned }, { pinned: !i.pinned }),
    mute: (i: InboxItem) => (i.muted ? conv(i, { mutedUntil: null }, { muted: false, mutedUntil: null }) : setMuting(i)),
    remove: async (i: InboxItem) => {
      if (!(await confirm(tr('مسح المحادثة لديك؟'), tr('ستُمسح رسائل {0} لديك فقط، وتبقى لديه. لن يُحذف المشترك.', i.name), tr('مسح'), true))) return;
      patchLocal(i.id, { preview: null, lastMessageAt: null, unread: 0 });
      try { await api(`/coach/members/${i.id}/conversation`, { method: 'DELETE' }); load(); } catch (e: any) { notice(tr('تعذّر المسح'), e.message); load(); }
    },
    peek: (i: InboxItem) => setPeek(i)
  };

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
        contentInsetAdjustmentBehavior={Platform.OS === 'ios' ? 'automatic' : undefined}
        data={items}
        keyExtractor={(i) => i.id}
        renderItem={({ item }) => <InboxRow item={item} actions={actions} openId={openId} setOpenId={setOpenId} />}
        onScrollBeginDrag={() => openId && setOpenId(null)}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
        ListHeaderComponent={
          <View style={{ paddingTop: Platform.OS === 'ios' ? 6 : insets.top + 14, gap: 12, paddingBottom: 6 }}>
            <View style={{ paddingHorizontal: 18, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <View>
                <T w="semibold" size={13} color={colors.accent}>{tr('وضع المدرب')}</T>
                <T w="bold" size={32} style={{ lineHeight: 44 }}>{tr('الرسائل')}</T>
              </View>
              <View style={{ flexDirection: 'row', gap: 8, paddingBottom: 4 }}>
                <Pressable onPress={() => router.push('/c/settings')} accessibilityLabel={tr('الإعدادات')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="settings-outline" size={21} color={colors.text} />
                </Pressable>
                <Pressable onPress={() => router.push('/c/add')} accessibilityLabel={tr('إضافة مشترك')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.strong, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="person-add-outline" size={19} color={colors.onStrong} />
                </Pressable>
              </View>
            </View>
            {config?.announcement ? <View style={{ marginHorizontal: 18 }}><AnnouncementBanner a={config.announcement} /></View> : null}
            <View style={{ marginHorizontal: 18, height: 42, borderRadius: 13, backgroundColor: colors.field, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8 }}>
              <Ionicons name="search" size={18} color={colors.faint} />
              <TextInput value={q} onChangeText={setQ} placeholder={tr('ابحث بالاسم أو بالرسائل')} placeholderTextColor={colors.faint} style={[inputStyle, { flex: 1, paddingVertical: 0 }]} accessibilityLabel={tr('بحث')} />
              {q ? <Pressable onPress={() => setQ('')} hitSlop={8}><Ionicons name="close-circle" size={18} color={colors.faint} /></Pressable> : null}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 18 }}>
              {FILTERS().map(([f, label]) => <Chip key={f} label={label} count={data ? arNum(data.counts[f] ?? 0) : undefined} active={filter === f} onPress={() => setFilter(f)} />)}
            </ScrollView>
          </View>
        }
        ListEmptyComponent={!data ? (error ? <Empty title={tr('تعذّر تحميل الرسائل')} body={error} /> : <SkeletonList />) : (
          data.counts.all === 0
            ? <Empty title={tr('لا يوجد لديك مشتركون بعد')} body={tr('اضغط زر الإضافة في الأعلى، وأرسل للمشترك كود الدعوة ليتمكّن من الدخول.')} />
            : <Empty title={filter === 'needsReply' && !q ? tr('كل الرسائل مردود عليها') : tr('لا توجد نتائج')} body={filter === 'needsReply' && !q ? tr('أحسنت، لا أحد ينتظر رداً.') : undefined} />
        )}
        contentContainerStyle={{ paddingBottom: 20 }}
      />
      {peek ? <ChatPeek item={peek} onClose={() => setPeek(null)} onPin={() => actions.pin(peek)} onMute={() => actions.mute(peek)} onRemove={() => actions.remove(peek)} /> : null}
      {muting ? <MuteSheet name={muting.name} onClose={() => setMuting(null)} onPick={(until) => conv(muting, { mutedUntil: until }, { muted: true, mutedUntil: until })} /> : null}
    </View>
  );
}
