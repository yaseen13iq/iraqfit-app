// تبويب المجتمع: المنتدى (القصص والمنشورات) وومضات
import React, { useCallback, useEffect, useState } from 'react';
import { FlatList, Pressable, RefreshControl, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@/components/Icon';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { T, Button } from '../ui';
import { FAvatar } from './FAvatar';
import { PostCard } from './PostCard';
import { StoriesRow } from './StoriesRow';
import { ReelsFeed } from './ReelsFeed';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { realtime } from '@/lib/realtime';
import { useFeatures } from '@/lib/features';
import { fapi, refreshForum, useForum, patchForumMe, type FPost, type FStoryGroup } from '@/lib/forum';
import { notice } from '@/lib/confirm';
import { haptic } from '@/lib/haptics';
import { SkeletonPosts } from '@/components/Skeleton';

function IconBtn({ icon, label, n, onPress }: { icon: any; label: string; n?: number; onPress: () => void }) {
  useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={24} color={colors.text} />
      {n ? <View style={{ position: 'absolute', top: 4, right: 2, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: '#F43F5E', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 }}><T w="bold" size={10} color="#fff">{n > 99 ? '99+' : String(n)}</T></View> : null}
    </Pressable>
  );
}

// أول دخول: إنشاء حساب المنتدى أو تسجيل الدخول
function Welcome({ has }: { has: string | null }) {
  useTheme();
  return (
    <View style={{ flex: 1, padding: 24, justifyContent: 'center', gap: 16 }}>
      <View style={{ alignItems: 'center', gap: 12 }}>
        <View style={{ width: 96, height: 96, borderRadius: 30, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <MaterialCommunityIcons name="account-group" size={52} color={colors.accent} />
        </View>
        <T w="bold" size={26} style={{ textAlign: 'center', lineHeight: 36 }}>{tr('مجتمع عراق فيت')}</T>
        <T size={15} color={colors.muted} style={{ textAlign: 'center', lineHeight: 24 }}>{tr('شارك تقدّمك، وانشر القصص والومضات، وتعرّف على مشتركين مثلك. حساب المجتمع منفصل عن حسابك مع المدرب.')}</T>
      </View>
      <Button title={has ? tr('تسجيل الدخول') : tr('إنشاء حساب')} kind="accent" onPress={() => router.push({ pathname: '/forum/auth', params: { mode: has ? 'login' : 'signup' } })} />
      {!has ? <Button title={tr('لديّ حساب، تسجيل الدخول')} kind="light" onPress={() => router.push({ pathname: '/forum/auth', params: { mode: 'login' } })} /> : null}
    </View>
  );
}

const VIEW_CFG = { itemVisiblePercentThreshold: 60 };

export function Community() {
  useTheme();
  const insets = useSafeAreaInsets();
  const feature = useFeatures();
  const { ready, me, hasAccount } = useForum();
  const forumOn = feature('forum').on, reelsOn = feature('reels').on, storiesOn = feature('stories').on;
  const [seg, setSeg] = useState<'forum' | 'reels'>(forumOn ? 'forum' : 'reels');
  const [posts, setPosts] = useState<FPost[]>([]);
  // أول منشور فيه فيديو وظاهر أغلبه بالشاشة يشتغل لحاله
  const [playing, setPlaying] = useState<string | null>(null);
  const onViewable = useCallback(({ viewableItems }: { viewableItems: { item: FPost; isViewable: boolean }[] }) => {
    const v = viewableItems.find((x) => x.isViewable && x.item.media.some((m) => m.type === 'video'));
    setPlaying(v ? v.item.id : null);
  }, []);
  const [next, setNext] = useState<number | null>(null);
  const [stories, setStories] = useState<FStoryGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const active = forumOn && reelsOn ? seg : forumOn ? 'forum' : 'reels';

  const load = useCallback(async () => {
    if (!me || !me.rulesAccepted || !forumOn) { setLoading(false); return; }
    try {
      const [f, s] = await Promise.all([fapi<{ items: FPost[]; next: number | null }>('/feed'), storiesOn ? fapi<{ items: FStoryGroup[] }>('/stories') : Promise.resolve({ items: [] })]);
      setPosts(f.items); setNext(f.next); setStories(s.items);
    } catch {} finally { setLoading(false); setRefreshing(false); }
  }, [me, forumOn, storiesOn]);
  useFocusEffect(useCallback(() => { refreshForum(); load(); }, [load]));
  useEffect(() => realtime.on((ev: any) => { if (ev.type === 'forum.notif' || ev.type === 'forum.dm') refreshForum(); }), []);
  useEffect(() => { if (me && !me.rulesAccepted) router.push('/forum/rules'); }, [me]);
  // المشرف غيّر اسم المستخدم: نخبره مرة وحدة أول ما يفتح المجتمع
  const renamed = me?.usernameChanged;
  useEffect(() => {
    if (!renamed) return;
    notice(tr('تغيّر اسم المستخدم'), tr('قام المشرف بتغيير اسم المستخدم الخاص بك من @{0} إلى @{1}.', renamed.from, renamed.to));
    fapi('/me/username-seen', { method: 'POST' }).catch(() => {});
    patchForumMe({ usernameChanged: null });
  }, [renamed]);

  const more = async () => {
    if (!next) return;
    const n = next; setNext(null);
    try { const f = await fapi<{ items: FPost[]; next: number | null }>(`/feed?before=${n}`); setPosts((p) => [...p, ...f.items.filter((x) => !p.some((y) => y.id === x.id))]); setNext(f.next); } catch {}
  };

  const header = (
    <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 14, paddingBottom: 8, backgroundColor: colors.card, borderBottomWidth: 0.5, borderBottomColor: colors.line, gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        <T w="bold" size={26} style={{ flex: 1, lineHeight: 36 }}>{tr('المجتمع')}</T>
        {me ? (
          <>
            <IconBtn icon="search" label={tr('بحث')} onPress={() => router.push('/forum/search')} />
            <IconBtn icon="heart-outline" label={tr('الإشعارات')} n={me.unread + me.friendRequests} onPress={() => router.push('/forum/notifs')} />
            <IconBtn icon="paper-plane-outline" label={tr('الرسائل')} n={me.dmUnread} onPress={() => router.push('/forum/dms')} />
            <Pressable onPress={() => router.push({ pathname: '/forum/user/[id]', params: { id: me.id! } })} accessibilityRole="button" accessibilityLabel={tr('حسابي')} style={{ marginStart: 4 }}><FAvatar a={me} size={32} /></Pressable>
          </>
        ) : null}
      </View>
      {forumOn && reelsOn && me ? (
        <View style={{ flexDirection: 'row', backgroundColor: colors.field, borderRadius: 12, padding: 3 }}>
          {(['forum', 'reels'] as const).map((k) => (
            <Pressable key={k} onPress={() => { setSeg(k); haptic.select(); }} accessibilityRole="tab" accessibilityState={{ selected: active === k }}
              style={{ flex: 1, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: active === k ? colors.card : 'transparent' }}>
              <T w="semibold" size={14} color={active === k ? colors.text : colors.muted}>{k === 'forum' ? tr('المنتدى') : tr('ومضات')}</T>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );

  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.bg }}>{header}<SkeletonPosts /></View>;
  if (!me) return <View style={{ flex: 1, backgroundColor: colors.bg }}>{header}<Welcome has={hasAccount} /></View>;
  if (active === 'reels') return <View style={{ flex: 1, backgroundColor: '#000' }}>{header}<ReelsFeed embedded /></View>;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {header}
      <FlatList
        data={posts}
        keyExtractor={(p) => p.id}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); refreshForum(); load(); }} tintColor={colors.accent} />}
        onEndReached={more}
        onEndReachedThreshold={0.6}
        contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}
        ListHeaderComponent={
          <View>
            {storiesOn ? <StoriesRow groups={stories} me={me} onReload={load} /> : null}
            <Pressable onPress={() => router.push('/forum/compose')} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, padding: 12, marginBottom: 8 }}>
              <FAvatar a={me} size={38} />
              <View style={{ flex: 1, height: 40, borderRadius: 20, backgroundColor: colors.field, justifyContent: 'center', paddingHorizontal: 14 }}><T color={colors.muted}>{tr('بماذا تفكّر؟ شارك تقدّمك...')}</T></View>
              <Ionicons name="images-outline" size={24} color={colors.accent} />
            </Pressable>
            <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 12, marginBottom: 8 }}>
              <Pressable onPress={() => router.push('/forum/rankings')} accessibilityRole="button" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: 14, padding: 12 }}>
                <MaterialCommunityIcons name="crown" size={20} color="#94A3B8" /><T w="semibold" size={14}>{tr('تصنيف الأبطال')}</T>
              </Pressable>
              <Pressable onPress={() => router.push('/forum/requests')} accessibilityRole="button" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: 14, padding: 12 }}>
                <Ionicons name="person-add-outline" size={19} color={colors.accent} /><T w="semibold" size={14} style={{ flex: 1 }}>{tr('طلبات الصداقة')}</T>
                {me.friendRequests ? <View style={{ minWidth: 20, height: 20, borderRadius: 10, backgroundColor: '#F43F5E', alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={11} color="#fff">{String(me.friendRequests)}</T></View> : null}
              </Pressable>
            </View>
            {me.postBan ? <View style={{ backgroundColor: colors.dangerSoft, margin: 12, marginTop: 0, borderRadius: 14, padding: 12 }}><T size={13} color={colors.danger}>{tr('النشر موقوف عن حسابك حتى {0}', new Date(me.postBan.until).toISOString().slice(0, 10))}{me.postBan.reason ? ' · ' + me.postBan.reason : ''}</T></View> : null}
          </View>
        }
        ListEmptyComponent={loading ? <SkeletonPosts /> : (
          <View style={{ alignItems: 'center', padding: 40, gap: 8 }}>
            <Ionicons name="newspaper-outline" size={44} color={colors.faint} />
            <T w="semibold" size={17}>{tr('لا توجد منشورات بعد')}</T>
            <T size={14} color={colors.muted} style={{ textAlign: 'center' }}>{tr('كن أول من ينشر في المجتمع!')}</T>
          </View>
        )}
        viewabilityConfig={VIEW_CFG}
        onViewableItemsChanged={onViewable}
        renderItem={({ item }) => <PostCard post={item} autoplay={item.id === playing} onChange={(p) => setPosts((all) => all.map((x) => (x.id === p.id ? p : x)))} onRemoved={(id) => setPosts((all) => all.filter((x) => x.id !== id))} />}
      />
    </View>
  );
}
