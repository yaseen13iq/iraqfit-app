/* eslint-disable react-hooks/immutability, react-hooks/refs -- مشغل الفيديو وقيم Animated تتغير خارج React */
// ومضات: فيديوهات عمودية تتقلب للأعلى مثل تيك توك، مع لايك وتعليق ومشاركة ونسخ الرابط
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, FlatList, Pressable, Share, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEvent } from 'expo';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { T } from '../ui';
import { Modal } from '../Modal';
import { FAvatar, FName } from './FAvatar';
import { openProfile } from './PostCard';
import { CommentsList } from './Comments';
import { ActionSheet, ReportSheet, type SheetItem } from './Sheet';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, count, type FReel } from '@/lib/forum';
import { confirm, notice } from '@/lib/confirm';

function Action({ icon, label, n, onPress, color = '#fff' }: { icon: any; label: string; n?: string; onPress: () => void; color?: string }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ alignItems: 'center', gap: 2, paddingVertical: 6 }}>
      <Ionicons name={icon} size={32} color={color} style={{ textShadowColor: 'rgba(0,0,0,0.45)', textShadowRadius: 6 }} />
      {n !== undefined ? <T w="semibold" size={13} color="#fff" style={{ textShadowColor: 'rgba(0,0,0,0.5)', textShadowRadius: 4 }}>{n}</T> : null}
    </Pressable>
  );
}

function Reel({ reel, active, height, width, muted, onMute, onChange, onRemoved, bottomPad }: {
  reel: FReel; active: boolean; height: number; width: number; muted: boolean; onMute: () => void; onChange: (r: FReel) => void; onRemoved: (id: string) => void; bottomPad: number;
}) {
  useTheme();
  const player = useVideoPlayer(reel.url, (p) => { p.loop = true; p.muted = muted; });
  const { isPlaying } = useEvent(player, 'playingChange', { isPlaying: player.playing });
  const [paused, setPaused] = useState(false);
  const [comments, setComments] = useState(false);
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState<{ type: string; id: string } | null>(null);
  const [heart] = useState(() => new Animated.Value(0));
  const lastTap = useRef(0);
  const viewed = useRef(false);
  useEffect(() => { player.muted = muted; }, [muted, player]);
  useEffect(() => {
    if (active && !paused) { player.play(); if (!viewed.current) { viewed.current = true; fapi(`/reels/${reel.id}/view`, { method: 'POST' }).catch(() => {}); } }
    else player.pause();
  }, [active, paused, player, reel.id]);

  const like = async (force?: boolean) => {
    if (force && reel.liked) return;
    const liked = !reel.liked;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    onChange({ ...reel, liked, likes: reel.likes + (liked ? 1 : -1) });
    if (liked) { heart.setValue(0); Animated.sequence([Animated.spring(heart, { toValue: 1, useNativeDriver: true, damping: 8 }), Animated.timing(heart, { toValue: 0, duration: 250, delay: 300, useNativeDriver: true })]).start(); }
    try { const r = await fapi(`/reels/${reel.id}/like`, { method: liked ? 'POST' : 'DELETE' }); onChange({ ...reel, liked: r.liked, likes: r.likes }); } catch {}
  };
  const tap = () => {
    const t = Date.now();
    if (t - lastTap.current < 280) { like(true); lastTap.current = 0; return; }
    lastTap.current = t;
    setTimeout(() => { if (lastTap.current === t) setPaused((p) => !p); }, 290);
  };
  const share = async () => { try { await Share.share({ message: `${reel.caption ? reel.caption + '\n' : ''}${reel.shareUrl}`, url: reel.shareUrl }); } catch {} };
  const copy = async () => { await Clipboard.setStringAsync(reel.shareUrl); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); notice(tr('تم نسخ الرابط ✓')); };
  const items: SheetItem[] = [
    { label: tr('نسخ الرابط'), icon: 'link-outline', onPress: copy },
    ...(reel.mine ? [
      { label: reel.commentsLocked ? tr('فتح التعليقات') : tr('قفل التعليقات'), icon: 'lock-closed-outline', onPress: async () => { await fapi(`/reels/${reel.id}`, { method: 'PATCH', body: { commentsLocked: !reel.commentsLocked } }).catch(() => {}); onChange({ ...reel, commentsLocked: !reel.commentsLocked }); } },
      { label: tr('حذف الومضة'), icon: 'trash-outline', danger: true, onPress: async () => { if (!(await confirm(tr('حذف الومضة؟'), '', tr('حذف'), true))) return; try { await fapi(`/reels/${reel.id}`, { method: 'DELETE' }); onRemoved(reel.id); } catch (e: any) { notice(tr('تعذّر الحذف'), e.message); } } }
    ] : [{ label: tr('إبلاغ'), icon: 'flag-outline', danger: true, onPress: () => setReport({ type: 'reel', id: reel.id }) }])
  ];
  return (
    <View style={{ width, height, backgroundColor: '#000' }}>
      <Pressable onPress={tap} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={paused ? tr('تشغيل') : tr('إيقاف')}>
        <VideoView player={player} style={{ width, height }} contentFit={reel.width && reel.height && reel.width > reel.height ? 'contain' : 'cover'} nativeControls={false} />
      </Pressable>
      {paused || (!isPlaying && active) ? <View pointerEvents="none" style={{ position: 'absolute', top: height / 2 - 34, alignSelf: 'center' }}>{paused ? <Ionicons name="play" size={68} color="rgba(255,255,255,0.85)" /> : <ActivityIndicator color="#fff" />}</View> : null}
      <Animated.View pointerEvents="none" style={{ position: 'absolute', top: height / 2 - 60, alignSelf: 'center', opacity: heart, transform: [{ scale: heart.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.25] }) }] }}>
        <Ionicons name="heart" size={110} color="#F43F5E" />
      </Animated.View>
      <View pointerEvents="box-none" style={{ position: 'absolute', right: 10, bottom: bottomPad + 20, alignItems: 'center', gap: 10 }}>
        <Action icon={reel.liked ? 'heart' : 'heart-outline'} color={reel.liked ? '#F43F5E' : '#fff'} label={tr('إعجاب')} n={count(reel.likes)} onPress={() => like()} />
        <Action icon="chatbubble-ellipses-outline" label={tr('التعليقات')} n={count(reel.comments)} onPress={() => setComments(true)} />
        <Action icon="paper-plane-outline" label={tr('مشاركة')} n={tr('مشاركة')} onPress={share} />
        <Action icon={muted ? 'volume-mute' : 'volume-high'} label={muted ? tr('تشغيل الصوت') : tr('كتم الصوت')} onPress={onMute} />
        <Action icon="ellipsis-horizontal" label={tr('خيارات')} onPress={() => setMenu(true)} />
      </View>
      <View pointerEvents="box-none" style={{ position: 'absolute', left: 14, right: 74, bottom: bottomPad + 22, gap: 8 }}>
        <Pressable onPress={() => openProfile(reel.author)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start' }} accessibilityRole="button">
          <FAvatar a={reel.author} size={36} />
          <FName a={reel.author} color="#fff" size={15} />
        </Pressable>
        {reel.caption ? <T size={14} color="#fff" numberOfLines={3} style={{ textShadowColor: 'rgba(0,0,0,0.6)', textShadowRadius: 4, lineHeight: 21 }}>{reel.caption}</T> : null}
        <T size={12} color="rgba(255,255,255,0.75)">{tr('{0} مشاهدة', count(reel.views))}</T>
      </View>
      <Modal visible={comments} transparent animationType="slide" onRequestClose={() => setComments(false)}>
        <Pressable style={{ flex: 0.35 }} onPress={() => setComments(false)} />
        <View style={{ flex: 0.65, backgroundColor: '#0B0B0F', borderTopLeftRadius: 22, borderTopRightRadius: 22, overflow: 'hidden' }}>
          <View style={{ alignItems: 'center', paddingVertical: 10 }}><View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: '#333' }} /><T w="semibold" color="#fff" style={{ marginTop: 6 }}>{tr('التعليقات')}</T></View>
          <CommentsList type="reels" id={reel.id} dark onCount={(n) => onChange({ ...reel, comments: n })} />
        </View>
      </Modal>
      <ActionSheet visible={menu} onClose={() => setMenu(false)} items={items} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </View>
  );
}

export function ReelsFeed({ embedded, startId }: { embedded?: boolean; startId?: string }) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [h, setH] = useState(0);
  const [items, setItems] = useState<FReel[] | null>(null);
  const [next, setNext] = useState<number | null>(null);
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(true);
  const [muted, setMuted] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await fapi<{ items: FReel[]; next: number | null }>('/reels');
      let list = r.items;
      if (startId && !list.some((x) => x.id === startId)) { try { list = [await fapi<FReel>(`/reels/${startId}`), ...list]; } catch {} }
      setItems(list); setNext(r.next);
    } catch (e: any) { setItems([]); notice(tr('تعذّر التحميل'), e.message); }
  }, [startId]);
  useEffect(() => { const t = setTimeout(load, 0); return () => clearTimeout(t); }, [load]);
  useFocusEffect(useCallback(() => { const t = setTimeout(() => setFocused(true), 0); return () => { clearTimeout(t); setFocused(false); }; }, []));
  const onView = useRef((info: any) => { const v = (info.viewableItems as { index: number | null; isViewable: boolean }[]).find((x) => x.isViewable); if (v && v.index != null) setActive(v.index); }).current;
  const more = async () => {
    if (!next) return;
    const n = next; setNext(null);
    try { const r = await fapi<{ items: FReel[]; next: number | null }>(`/reels?before=${n}`); setItems((x) => [...(x || []), ...r.items.filter((y) => !(x || []).some((z) => z.id === y.id))]); setNext(r.next); } catch {}
  };
  const startIndex = startId && items ? Math.max(0, items.findIndex((x) => x.id === startId)) : 0;
  return (
    <View style={{ flex: 1, backgroundColor: '#000' }} onLayout={(e) => setH(Math.round(e.nativeEvent.layout.height))}>
      {!items || !h ? <ActivityIndicator color="#fff" style={{ marginTop: 60 }} /> : !items.length ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 30 }}>
          <Ionicons name="film-outline" size={54} color="#555" />
          <T w="semibold" size={17} color="#fff">{tr('لا توجد ومضات بعد')}</T>
          <T size={14} color="#999" style={{ textAlign: 'center' }}>{tr('انشر أول ومضة: فيديو قصير لتمرينك أو تقدّمك')}</T>
        </View>
      ) : (
        <FlatList
          data={items}
          keyExtractor={(r) => r.id}
          pagingEnabled
          snapToInterval={h}
          decelerationRate="fast"
          showsVerticalScrollIndicator={false}
          initialScrollIndex={startIndex}
          getItemLayout={(_, i) => ({ length: h, offset: h * i, index: i })}
          onViewableItemsChanged={onView}
          viewabilityConfig={{ itemVisiblePercentThreshold: 70 }}
          onEndReached={more}
          onEndReachedThreshold={1.5}
          windowSize={3}
          maxToRenderPerBatch={2}
          initialNumToRender={2}
          renderItem={({ item, index }) => (
            <Reel reel={item} active={focused && index === active} height={h} width={width} muted={muted} onMute={() => setMuted((m) => !m)} bottomPad={embedded ? insets.bottom + 70 : insets.bottom}
              onChange={(r) => setItems((x) => (x || []).map((y) => (y.id === r.id ? r : y)))} onRemoved={(id) => setItems((x) => (x || []).filter((y) => y.id !== id))} />
          )}
        />
      )}
      <Pressable onPress={() => router.push('/forum/reel-new')} accessibilityRole="button" accessibilityLabel={tr('نشر ومضة')}
        style={{ position: 'absolute', top: embedded ? 12 : insets.top + 8, right: 14, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="add" size={28} color="#fff" />
      </Pressable>
      {!embedded ? (
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={tr('رجوع')}
          style={{ position: 'absolute', top: insets.top + 8, left: 14, width: 42, height: 42, borderRadius: 21, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close" size={26} color="#fff" />
        </Pressable>
      ) : null}
    </View>
  );
}
