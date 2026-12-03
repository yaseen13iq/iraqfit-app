// بطاقة منشور: صاحب المنشور، النص، الصور والفيديو، لايك وتعليقات وخيارات
import React, { useRef, useState, useEffect } from 'react';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Animated, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@/components/Icon';
import { T } from '../ui';
import { FAvatar, FName } from './FAvatar';
import { ActionSheet, ReportSheet, type SheetItem } from './Sheet';
import { MediaViewer, type ViewerItem } from '../chat/MediaViewer';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, ago, count, type FPost, type FPoll, at } from '@/lib/forum';
import { confirm, notice } from '@/lib/confirm';
import { haptic } from '@/lib/haptics';
import { useNow } from '@/lib/useNow';

export function openProfile(a: { id: string | null; kind?: string } | null | undefined) {
  if (!a) return;
  if (a.kind === 'founder') return router.push('/founder');
  if (a.id) router.push({ pathname: '/forum/user/[id]', params: { id: a.id } });
}

// فيديو المنشور الظاهر يشتغل لحاله بدون صوت ويعيد (مثل ثريدز)، والضغطة تفتحه كامل
function FeedVideo({ url, width, height }: { url: string; width: number; height: number }) {
  const player = useVideoPlayer(url, (p) => { p.loop = true; p.muted = true; p.play(); });
  // بالمتصفح وببعض الأجهزة التشغيل قبل ربط العرض ما يثبت، فنشغّله مرة ثانية بعد الظهور
  useEffect(() => { const t = setTimeout(() => { try { player.play(); } catch {} }, 60); return () => clearTimeout(t); }, [player]);
  return <VideoView player={player} style={{ width, height, backgroundColor: '#000' }} contentFit="cover" nativeControls={false} allowsPictureInPicture={false} pointerEvents="none" />;
}

function Media({ post, width, onOpen, autoplay }: { post: FPost; width: number; onOpen: (v: ViewerItem) => void; autoplay?: boolean }) {
  useTheme();
  const [page, setPage] = useState(0);
  if (!post.media.length) return null;
  const first = post.media[0];
  const ratio = first.width && first.height ? Math.min(1.25, Math.max(0.6, first.height / first.width)) : 1;
  const h = width * ratio;
  return (
    <View style={{ marginTop: 10 }}>
      <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(e) => setPage(Math.round(Math.abs(e.nativeEvent.contentOffset.x) / width))} style={{ width }}>
        {post.media.map((m, i) => (
          <Pressable key={i} onPress={() => onOpen({ type: m.type, url: m.url })} accessibilityRole="imagebutton" accessibilityLabel={m.type === 'video' ? tr('فيديو') : tr('صورة')}>
            {m.type === 'video' && autoplay && i === page ? <FeedVideo url={m.url} width={width} height={h} />
              : m.type === 'video' ? <View style={{ width, height: h, backgroundColor: '#111' }} />
              : <Image source={{ uri: m.url }} style={{ width, height: h, backgroundColor: colors.field }} contentFit="cover" transition={150} />}
            {m.type === 'video' && !(autoplay && i === page) ? <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="play-circle" size={58} color="rgba(255,255,255,0.92)" /></View> : null}
            {m.type === 'video' && autoplay && i === page ? <View style={{ position: 'absolute', bottom: 10, ...{ end: 10 }, width: 30, height: 30, borderRadius: 15, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="volume-mute" size={15} color="#fff" /></View> : null}
          </Pressable>
        ))}
      </ScrollView>
      {post.media.length > 1 ? (
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5, marginTop: 8, direction: 'ltr' }}>
          {post.media.map((_, i) => <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: i === page ? colors.accent : colors.line }} />)}
        </View>
      ) : null}
    </View>
  );
}

// الاستطلاع: قبل التصويت أزرار، وبعده نسب بأشرطة تتعبّى بنعومة
function Poll({ post, onChange }: { post: FPost; onChange: (p: FPost) => void }) {
  useTheme();
  const poll = post.poll as FPoll;
  const [busy, setBusy] = useState<number | null>(null);
  const [anim] = useState(() => new Animated.Value(poll.mine !== null || poll.closed ? 1 : 0));
  const show = poll.mine !== null || poll.closed;
  const vote = async (i: number) => {
    if (busy !== null || show) return;
    setBusy(i); haptic.select();
    try {
      const r = await fapi<FPoll>(`/posts/${post.id}/vote`, { method: 'POST', body: { option: i } });
      onChange({ ...post, poll: r });
      anim.setValue(0);
      Animated.spring(anim, { toValue: 1, useNativeDriver: false, damping: 18, stiffness: 140 }).start();
      haptic.success();
    } catch (e: any) { notice(tr('تعذّر التصويت'), e.message); } finally { setBusy(null); }
  };
  const nowMs = useNow();
  const left = Math.max(0, poll.endsAt - nowMs);
  const leftLabel = poll.closed ? tr('انتهى الاستطلاع') : left > 86400000 ? tr('باقي {0} يوم', Math.ceil(left / 86400000)) : left > 3600000 ? tr('باقي {0} ساعة', Math.ceil(left / 3600000)) : tr('باقي أقل من ساعة');
  return (
    <View style={{ paddingHorizontal: 14, marginTop: 10, gap: 8 }}>
      {poll.options.map((o, i) => {
        const pct = poll.total ? Math.round((o.votes / poll.total) * 100) : 0;
        const mine = poll.mine === i;
        return show ? (
          <View key={i} accessible accessibilityLabel={`${o.text} ${pct}%`} style={{ height: 42, borderRadius: 12, backgroundColor: colors.field, overflow: 'hidden', justifyContent: 'center' }}>
            <Animated.View style={{ position: 'absolute', top: 0, bottom: 0, start: 0, backgroundColor: mine ? colors.accent + '40' : colors.line, width: anim.interpolate({ inputRange: [0, 1], outputRange: ['0%', pct + '%'] }) }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 6 }}>
              <T w={mine ? 'bold' : 'medium'} size={15} style={{ flex: 1 }} numberOfLines={1}>{o.text}</T>
              {mine ? <Ionicons name="checkmark-circle" size={17} color={colors.accent} /> : null}
              <T w="bold" size={14} color={mine ? colors.accent : colors.muted}>{pct}%</T>
            </View>
          </View>
        ) : (
          <Pressable key={i} onPress={() => vote(i)} accessibilityRole="button" accessibilityLabel={o.text}
            style={({ pressed }) => ({ height: 42, borderRadius: 12, borderWidth: 1.5, borderColor: colors.accent, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed || busy === i ? colors.accentSoft : 'transparent' })}>
            <T w="semibold" size={15} color={colors.accent} numberOfLines={1}>{o.text}</T>
          </Pressable>
        );
      })}
      <T size={12} color={colors.muted}>{tr('{0} صوت', poll.total)} · {leftLabel}</T>
    </View>
  );
}

export function PostCard({ post, onChange, onRemoved, full, autoplay }: { post: FPost; onChange: (p: FPost) => void; onRemoved: (id: string) => void; full?: boolean; autoplay?: boolean }) {
  useTheme();
  const { width } = useWindowDimensions();
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState<{ type: string; id: string } | null>(null);
  const [viewer, setViewer] = useState<ViewerItem | null>(null);
  const [heart] = useState(() => new Animated.Value(0));
  const lastTap = useRef(0);
  const mediaW = Math.min(width, 640);

  const like = async (force?: boolean) => {
    if (force && post.liked) return;
    const liked = !post.liked;
    haptic.tap();
    onChange({ ...post, liked, likes: post.likes + (liked ? 1 : -1) });
    if (liked) { heart.setValue(0); Animated.sequence([Animated.spring(heart, { toValue: 1, useNativeDriver: true, damping: 8 }), Animated.timing(heart, { toValue: 0, duration: 250, delay: 350, useNativeDriver: true })]).start(); }
    try { const r = await fapi(`/posts/${post.id}/like`, { method: liked ? 'POST' : 'DELETE' }); onChange({ ...post, liked: r.liked, likes: r.likes }); } catch { onChange(post); }
  };
  const doubleTap = () => { const t = Date.now(); if (t - lastTap.current < 280) like(true); lastTap.current = t; };

  const items: SheetItem[] = post.mine ? [
    { label: post.commentsLocked ? tr('فتح التعليقات') : tr('قفل التعليقات'), icon: post.commentsLocked ? 'lock-open-outline' : 'lock-closed-outline', onPress: async () => { try { await fapi(`/posts/${post.id}`, { method: 'PATCH', body: { commentsLocked: !post.commentsLocked } }); onChange({ ...post, commentsLocked: !post.commentsLocked }); } catch (e: any) { notice(tr('لم يتغيّر'), e.message); } } },
    { label: tr('حذف المنشور'), icon: 'trash-outline', danger: true, onPress: async () => { if (!(await confirm(tr('حذف المنشور؟'), tr('سيُحذف نهائياً مع صوره وتعليقاته.'), tr('حذف'), true))) return; try { await fapi(`/posts/${post.id}`, { method: 'DELETE' }); onRemoved(post.id); } catch (e: any) { notice(tr('تعذّر الحذف'), e.message); } } }
  ] : [
    ...(post.author.id ? [{ label: tr('عرض الحساب'), icon: 'person-outline', onPress: () => openProfile(post.author) }] : []),
    { label: tr('إبلاغ'), icon: 'flag-outline', danger: true, onPress: () => setReport({ type: 'post', id: post.id }) }
  ];

  return (
    <View style={{ backgroundColor: colors.card, paddingTop: 12, paddingBottom: 6, marginBottom: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}>
        <Pressable onPress={() => openProfile(post.author)} accessibilityRole="button" accessibilityLabel={post.author.name}><FAvatar a={post.author} size={42} /></Pressable>
        <Pressable onPress={() => openProfile(post.author)} style={{ flex: 1 }}>
          <FName a={post.author} />
          <T size={12} color={colors.muted}>{[post.author.username ? at(post.author.username) : null, ago(post.createdAt)].filter(Boolean).join(' · ')}</T>
        </Pressable>
        {post.priority ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.accentSoft, borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 }}><Ionicons name="flash" size={11} color={colors.accent} /><T size={11} w="semibold" color={colors.accent}>{tr('مميز')}</T></View> : null}
        <Pressable onPress={() => setMenu(true)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('خيارات')} style={{ padding: 4 }}><Ionicons name="ellipsis-horizontal" size={20} color={colors.muted} /></Pressable>
      </View>
      <Pressable onPress={doubleTap} disabled={!post.media.length && !post.body}>
        {post.body ? <T size={16} style={{ paddingHorizontal: 14, marginTop: 8, lineHeight: 25 }} numberOfLines={full ? undefined : 8} selectable={full}>{post.body}</T> : null}
        <Media post={post} width={mediaW} onOpen={setViewer} autoplay={autoplay && !viewer} />
        <Animated.View pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', top: '35%', opacity: heart, transform: [{ scale: heart.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.2] }) }] }}>
          <Ionicons name="heart" size={96} color="#fff" style={{ textShadowColor: 'rgba(0,0,0,0.3)', textShadowRadius: 12 }} />
        </Animated.View>
      </Pressable>
      {post.poll ? <Poll post={post} onChange={onChange} /> : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, marginTop: 4 }}>
        <Pressable onPress={() => like()} accessibilityRole="button" accessibilityLabel={post.liked ? tr('إلغاء الإعجاب') : tr('إعجاب')} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, padding: 8 }}>
          <Ionicons name={post.liked ? 'heart' : 'heart-outline'} size={25} color={post.liked ? '#F43F5E' : colors.text} />
          {post.likes ? <Pressable onPress={() => router.push({ pathname: '/forum/list', params: { kind: 'likes', id: post.id, type: 'posts' } })}><T w="semibold" size={14}>{count(post.likes)}</T></Pressable> : null}
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: '/forum/post/[id]', params: { id: post.id } })} disabled={full} accessibilityRole="button" accessibilityLabel={tr('التعليقات')} style={{ flexDirection: 'row', alignItems: 'center', gap: 5, padding: 8 }}>
          <Ionicons name={post.commentsLocked ? 'chatbubble-ellipses-outline' : 'chatbubble-outline'} size={23} color={colors.text} />
          {post.comments ? <T w="semibold" size={14}>{count(post.comments)}</T> : null}
          {post.commentsLocked ? <Ionicons name="lock-closed" size={12} color={colors.muted} /> : null}
        </Pressable>
      </View>
      <ActionSheet visible={menu} onClose={() => setMenu(false)} items={items} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
      {viewer ? <MediaViewer item={viewer} canSave={false} onClose={() => setViewer(null)} /> : null}
    </View>
  );
}
