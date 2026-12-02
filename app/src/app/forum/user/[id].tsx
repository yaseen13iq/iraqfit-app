// الملف الشخصي بالمجتمع: الصورة (مع التاج للأوائل)، الشارة، الأرقام، الصداقة والمتابعة والرسائل، والمنشورات وومضات
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@/components/Icon';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import { T } from '@/components/ui';
import { FHeader } from '@/components/forum/Header';
import { FAvatar, FName, CROWN } from '@/components/forum/FAvatar';
import { PostCard } from '@/components/forum/PostCard';
import { ActionSheet, ReportSheet, type SheetItem } from '@/components/forum/Sheet';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { useFeatures } from '@/lib/features';
import { fapi, count, refreshForum, type FAuthor, type FPost, type FReel, type FRelation, at } from '@/lib/forum';
import { confirm, notice } from '@/lib/confirm';
import { haptic } from '@/lib/haptics';

type Profile = FAuthor & { bio: string; createdAt: number; relation: FRelation; counts: { posts: number; reels: number; followers: number; following: number; friends: number }; followsHidden: boolean; canMessage: boolean; results: { change: number; startWeight: number; currentWeight: number; workouts30: number } | null };

function Stat({ n, label, onPress }: { n: number; label: string; onPress?: () => void }) {
  useTheme();
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={{ flex: 1, alignItems: 'center' }} accessibilityRole={onPress ? 'button' : undefined}>
      <T w="bold" size={18}>{count(n)}</T>
      <T size={12} color={colors.muted}>{label}</T>
    </Pressable>
  );
}
function Btn({ label, icon, onPress, primary }: { label: string; icon?: any; onPress: () => void; primary?: boolean }) {
  useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, height: 38, borderRadius: 12, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? colors.accent : colors.field, opacity: pressed ? 0.75 : 1 })}>
      {icon ? <Ionicons name={icon} size={17} color={primary ? '#fff' : colors.text} /> : null}
      <T w="semibold" size={14} color={primary ? '#fff' : colors.text}>{label}</T>
    </Pressable>
  );
}

export default function UserScreen() {
  useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width } = useWindowDimensions();
  const feature = useFeatures();
  const [p, setP] = useState<Profile | null>(null);
  const [posts, setPosts] = useState<FPost[]>([]);
  const [reels, setReels] = useState<FReel[]>([]);
  const [tab, setTab] = useState<'posts' | 'reels'>('posts');
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState<{ type: string; id: string } | null>(null);
  const load = useCallback(() => {
    fapi<Profile>(`/users/${id}`).then(setP).catch((e) => { notice(tr('الحساب غير موجود'), e.message); router.back(); });
    fapi<{ items: FPost[] }>(`/users/${id}/posts`).then((r) => setPosts(r.items)).catch(() => {});
    if (feature('reels').on) fapi<{ items: FReel[] }>(`/users/${id}/reels`).then((r) => setReels(r.items)).catch(() => {});
  }, [id, feature]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  if (!p) return <View style={{ flex: 1, backgroundColor: colors.bg }}><FHeader title="" /><ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} /></View>;
  const rel = p.relation;
  const self = !!rel.self;
  const act = async (path: string, method: string, body?: any) => {
    haptic.select();
    try { const r = await fapi<{ relation: FRelation }>(path, { method, body }); setP((x) => (x ? { ...x, relation: r.relation } : x)); refreshForum(); } catch (e: any) { notice(tr('تعذّر الإجراء'), e.message); }
  };
  const friendBtn = rel.friend === 'friends' ? { label: tr('أصدقاء'), icon: 'people', onPress: async () => { if (await confirm(tr('إلغاء الصداقة؟'), '', tr('إلغاء الصداقة'), true)) act(`/users/${p.id}/friend`, 'DELETE'); } }
    : rel.friend === 'sent' ? { label: tr('تم الإرسال'), icon: 'time-outline', onPress: () => act(`/users/${p.id}/friend`, 'DELETE') }
      : rel.friend === 'received' ? { label: tr('قبول الصداقة'), icon: 'person-add', primary: true, onPress: () => act(`/users/${p.id}/friend`, 'POST') }
        : { label: tr('إضافة صديق'), icon: 'person-add-outline', primary: true, onPress: () => act(`/users/${p.id}/friend`, 'POST') };
  const items: SheetItem[] = self ? [
    { label: tr('تعديل الملف والخصوصية'), icon: 'create-outline', onPress: () => router.push('/forum/edit') },
    { label: tr('الأرشيف'), icon: 'archive-outline', onPress: () => router.push('/forum/archive') },
    { label: tr('نسخ اسم المستخدم'), icon: 'copy-outline', onPress: async () => { await Clipboard.setStringAsync('@' + p.username); notice(tr('تم النسخ ✓')); } }
  ] : [
    { label: tr('نسخ اسم المستخدم'), icon: 'copy-outline', onPress: async () => { await Clipboard.setStringAsync('@' + p.username); notice(tr('تم النسخ ✓')); } },
    { label: rel.following ? tr('إلغاء المتابعة') : tr('تابع'), icon: rel.following ? 'person-remove-outline' : 'person-add-outline', onPress: () => act(`/users/${p.id}/follow`, rel.following ? 'DELETE' : 'POST') },
    { label: rel.hideStory ? tr('إظهار قصصي له') : tr('إخفاء قصصي عنه'), icon: 'eye-off-outline', onPress: () => act(`/users/${p.id}/hide`, 'PUT', { noStory: !rel.hideStory }) },
    { label: rel.hidePosts ? tr('إظهار منشوراتي له') : tr('إخفاء منشوراتي وتعليقاتي عنه'), icon: 'document-lock-outline', onPress: () => act(`/users/${p.id}/hide`, 'PUT', { noPosts: !rel.hidePosts }) },
    { label: rel.blocked ? tr('إلغاء الحظر') : tr('حظر'), icon: 'ban-outline', danger: !rel.blocked, onPress: async () => { if (rel.blocked || (await confirm(tr('حظر @{0}؟', p.username || ''), tr('لن يستطيع رؤية حسابك أو مراسلتك، وستُلغى الصداقة والمتابعة.'), tr('حظر'), true))) act(`/users/${p.id}/block`, rel.blocked ? 'DELETE' : 'POST'); } },
    { label: tr('إبلاغ عن الحساب'), icon: 'flag-outline', danger: true, onPress: () => setReport({ type: 'user', id: p.id! }) }
  ];
  const special = p.featured || p.kind === 'coach';
  const crown = p.rank && p.rank <= 3 ? CROWN[p.rank - 1] : null;
  const tile = Math.floor((Math.min(width, 640) - 4) / 3);
  const header = (
    <View>
      <View style={{ backgroundColor: special ? '#111114' : colors.card, paddingHorizontal: 18, paddingTop: 22, paddingBottom: 16, gap: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <FAvatar a={p} size={92} />
          <View style={{ flex: 1, flexDirection: 'row' }}>
            <Stat n={p.counts.posts} label={tr('منشور')} />
            <Stat n={p.counts.followers} label={tr('متابع')} onPress={p.followsHidden ? undefined : () => router.push({ pathname: '/forum/list', params: { kind: 'followers', id: p.id! } })} />
            <Stat n={p.counts.friends} label={tr('صديق')} onPress={() => router.push({ pathname: '/forum/list', params: { kind: 'friends', id: p.id! } })} />
          </View>
        </View>
        <View style={{ gap: 3 }}>
          <FName a={p} size={18} color={special ? '#fff' : undefined} />
          {p.kind === 'coach' ? <T size={13} color="#B9BFC8">{tr('مدرب عراق فيت')}</T> : null}
          {p.bio ? <T size={14} color={special ? '#E5E7EB' : colors.text} style={{ lineHeight: 22 }}>{p.bio}</T> : null}
          {crown ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
              <MaterialCommunityIcons name="crown" size={18} color={crown} />
              <T w="semibold" size={13} color={special ? '#fff' : colors.text}>{tr('المركز {0} بتصنيف عراق فيت', p.rank!)}</T>
            </View>
          ) : null}
        </View>
        {p.results ? (
          <View style={{ flexDirection: 'row', backgroundColor: special ? '#1C1F24' : colors.field, borderRadius: 14, padding: 10 }}>
            <Stat n={p.results.change} label={tr('كغم خسارة')} />
            <Stat n={p.results.startWeight} label={tr('البداية')} />
            <Stat n={p.results.currentWeight} label={tr('الآن')} />
            <Stat n={p.results.workouts30} label={tr('تمرين بالشهر')} />
          </View>
        ) : null}
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {self ? (
            <>
              <Btn label={tr('تعديل الملف')} icon="create-outline" onPress={() => router.push('/forum/edit')} />
              <Btn label={tr('الأرشيف')} icon="archive-outline" onPress={() => router.push('/forum/archive')} />
            </>
          ) : rel.blocked ? <Btn label={tr('إلغاء الحظر')} icon="ban-outline" onPress={() => act(`/users/${p.id}/block`, 'DELETE')} /> : (
            <>
              <Btn {...friendBtn} />
              <Btn label={rel.following ? tr('تتابعه') : tr('تابع')} icon={rel.following ? 'checkmark' : 'add'} onPress={() => act(`/users/${p.id}/follow`, rel.following ? 'DELETE' : 'POST')} />
              {p.canMessage ? <Btn label={tr('رسالة')} icon="paper-plane-outline" onPress={() => router.push({ pathname: '/forum/dm/[id]', params: { id: p.id! } })} /> : null}
            </>
          )}
        </View>
      </View>
      {feature('reels').on ? (
        <View style={{ flexDirection: 'row', backgroundColor: colors.card, borderBottomWidth: 0.5, borderBottomColor: colors.line }}>
          {(['posts', 'reels'] as const).map((k) => (
            <Pressable key={k} onPress={() => setTab(k)} accessibilityRole="tab" accessibilityState={{ selected: tab === k }} style={{ flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: tab === k ? colors.text : 'transparent' }}>
              <Ionicons name={k === 'posts' ? 'grid-outline' : 'film-outline'} size={22} color={tab === k ? colors.text : colors.muted} />
            </Pressable>
          ))}
        </View>
      ) : <View style={{ height: 8 }} />}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FHeader title={p.username ? at(p.username) : p.name} right={<Pressable onPress={() => setMenu(true)} accessibilityRole="button" accessibilityLabel={tr('خيارات')} style={{ padding: 10 }}><Ionicons name="ellipsis-horizontal" size={22} color={colors.text} /></Pressable>} />
      {tab === 'posts' ? (
        <FlatList data={posts} keyExtractor={(x) => x.id} ListHeaderComponent={header}
          ListEmptyComponent={<T color={colors.muted} style={{ textAlign: 'center', padding: 40 }}>{tr('لا توجد منشورات')}</T>}
          renderItem={({ item }) => <PostCard post={item} onChange={(x) => setPosts((a) => a.map((y) => (y.id === x.id ? x : y)))} onRemoved={(rid) => setPosts((a) => a.filter((y) => y.id !== rid))} />} />
      ) : (
        <FlatList data={reels} keyExtractor={(x) => x.id} numColumns={3} ListHeaderComponent={header} columnWrapperStyle={{ gap: 2 }} contentContainerStyle={{ gap: 2 }}
          ListEmptyComponent={<T color={colors.muted} style={{ textAlign: 'center', padding: 40 }}>{tr('لا توجد ومضات')}</T>}
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push({ pathname: '/forum/reels', params: { start: item.id } })} accessibilityRole="button" style={{ width: tile, height: tile * 1.6, backgroundColor: '#111', justifyContent: 'flex-end', padding: 6 }}>
              {item.coverUrl ? <Image source={{ uri: item.coverUrl }} style={{ position: 'absolute', top: 0, left: 0, width: tile, height: tile * 1.6 }} contentFit="cover" /> : <Ionicons name="play" size={30} color="rgba(255,255,255,0.8)" style={{ position: 'absolute', top: tile * 0.65, alignSelf: 'center' }} />}
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}><Ionicons name="eye-outline" size={13} color="#fff" /><T size={12} w="semibold" color="#fff">{count(item.views)}</T></View>
            </Pressable>
          )} />
      )}
      <ActionSheet visible={menu} onClose={() => setMenu(false)} items={items} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </View>
  );
}
