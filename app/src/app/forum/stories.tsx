// عرض القصص: أشرطة التقدم، اللمس للتالي والسابق، الضغط المطوّل للإيقاف، الإعجاب والرد، ومنو شاف قصتي
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, Platform, Pressable, TextInput, View, useWindowDimensions } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEvent } from 'expo';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T } from '@/components/ui';
import { FAvatar, FName } from '@/components/forum/FAvatar';
import { ActionSheet, ReportSheet } from '@/components/forum/Sheet';
import { StoryLayers, ShotGuard } from '@/components/forum/StoryLayers';
import { storyGroups } from '@/components/forum/StoriesRow';
import { openProfile } from '@/components/forum/PostCard';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, ago, type FAuthor, type FStory, type FStoryGroup } from '@/lib/forum';
import { confirm, notice } from '@/lib/confirm';

const IMAGE_MS = 5500;

function StoryVideo({ url, paused, onTime, onReady }: { url: string; paused: boolean; onTime: (t: number, d: number) => void; onReady: () => void }) {
  const player = useVideoPlayer(url, (p) => { p.loop = false; p.timeUpdateEventInterval = 0.1; p.play(); });
  const { status } = useEvent(player, 'statusChange', { status: player.status });
  const tu = useEvent(player, 'timeUpdate', { currentTime: 0, currentLiveTimestamp: null, currentOffsetFromLive: null, bufferedPosition: 0 });
  useEffect(() => { if (status === 'readyToPlay') onReady(); }, [status, onReady]);
  useEffect(() => { if (paused) player.pause(); else if (status === 'readyToPlay') player.play(); }, [paused, status, player]);
  useEffect(() => { if (tu && player.duration) onTime(tu.currentTime, player.duration); }, [tu, player, onTime]);
  return <VideoView player={player} style={{ width: '100%', height: '100%' }} contentFit="contain" nativeControls={false} />;
}

type Viewer = { user: FAuthor; liked: boolean; shot: boolean; at: number };

export default function Stories() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const { key } = useLocalSearchParams<{ key: string }>();
  const [groups, setGroups] = useState<FStoryGroup[]>(() => storyGroups);
  const [gi, setGi] = useState(() => Math.max(0, storyGroups.findIndex((g) => g.key === key)));
  // نبدأ من أول قصة ما شافها، وإذا شافها كلها من الأولى
  const [si, setSi] = useState(() => {
    const first = storyGroups.find((x) => x.key === key);
    return first ? Math.max(0, first.stories.findIndex((x) => !x.seen)) : 0;
  });
  const [prog, setProg] = useState(0);
  const [hold, setHold] = useState(false);
  const [ready, setReady] = useState(false);
  const [typing, setTyping] = useState(false);
  const [reply, setReply] = useState('');
  const [liked, setLiked] = useState<Record<string, boolean>>({});
  const [menu, setMenu] = useState(false);
  const [report, setReport] = useState<{ type: string; id: string } | null>(null);
  const [viewers, setViewers] = useState<{ items: Viewer[]; views: number; likes: number } | null>(null);
  const [showViewers, setShowViewers] = useState(false);
  const viewed = useRef(new Set<string>());

  const g = groups[gi];
  const s: FStory | undefined = g?.stories[si];
  const paused = hold || typing || menu || showViewers || !!report;
  const boxW = Math.min(W, (H - insets.top - insets.bottom) * (9 / 16));
  const boxH = boxW * (16 / 9);

  const close = useCallback(() => (router.canGoBack() ? router.back() : router.replace('/')), []);
  const next = useCallback(() => {
    setProg(0); setReady(false);
    if (!g) return close();
    if (si < g.stories.length - 1) setSi(si + 1);
    else if (gi < groups.length - 1) { setGi(gi + 1); setSi(0); }
    else close();
  }, [g, si, gi, groups.length, close]);
  const prev = useCallback(() => {
    setProg(0); setReady(false);
    if (si > 0) setSi(si - 1);
    else if (gi > 0) { setGi(gi - 1); setSi(0); }
  }, [si, gi]);

  // نسجّل المشاهدة مرة وحدة لكل قصة
  useEffect(() => {
    if (!s || !g || g.mine || viewed.current.has(s.id)) return;
    viewed.current.add(s.id);
    fapi(`/stories/${s.id}/view`, { method: 'POST' }).catch(() => {});
  }, [s, g]);
  // الصور: عدّاد 5.5 ثانية
  useEffect(() => {
    if (!s || s.kind !== 'image' || paused || !ready) return;
    const t = setInterval(() => setProg((p) => Math.min(1, p + 50 / IMAGE_MS)), 50);
    return () => clearInterval(t);
  }, [s, paused, ready]);
  useEffect(() => { if (prog >= 1) { const t = setTimeout(next, 0); return () => clearTimeout(t); } }, [prog, next]);
  // قصتي: منو شافها
  useEffect(() => {
    if (!s || !g?.mine) return;
    const t = setTimeout(() => { setViewers(null); fapi(`/stories/${s.id}/viewers`).then(setViewers).catch(() => {}); }, 0);
    return () => clearTimeout(t);
  }, [s, g]);

  const onTime = useCallback((t: number, d: number) => setProg(Math.min(1, t / Math.max(0.5, d))), []);
  const onReady = useCallback(() => setReady(true), []);
  const shot = useCallback(() => { if (s && !g?.mine) fapi(`/stories/${s.id}/shot`, { method: 'POST' }).catch(() => {}); }, [s, g]);

  if (!g || !s) return <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}><Pressable onPress={close}><T color="#fff">{tr('رجوع')}</T></Pressable></View>;
  const isLiked = liked[s.id] ?? !!s.liked;
  const toggleLike = () => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setLiked((x) => ({ ...x, [s.id]: !isLiked }));
    fapi(`/stories/${s.id}/${isLiked ? 'unlike' : 'like'}`, { method: 'POST' }).catch(() => {});
  };
  const sendReply = async () => {
    const b = reply.trim(); if (!b || !g.author.id) return;
    setReply(''); setTyping(false);
    try { await fapi(`/dms/with/${g.author.id}`, { method: 'POST', body: { body: b, storyId: s.id } }); notice(tr('تم إرسال الرد ✓')); } catch (e: any) { notice(tr('تعذّر الإرسال'), e.message); }
  };
  const remove = async () => {
    if (!(await confirm(tr('حذف القصة؟'), '', tr('حذف'), true))) return;
    try {
      await fapi(`/stories/${s.id}`, { method: 'DELETE' });
      const ng = groups.map((x, i) => (i === gi ? { ...x, stories: x.stories.filter((y) => y.id !== s.id) } : x)).filter((x) => x.stories.length);
      if (!ng.length) return close();
      setGroups(ng); setSi(0); setGi(Math.min(gi, ng.length - 1)); setProg(0); setReady(false);
    } catch (e: any) { notice(tr('تعذّر الحذف'), e.message); }
  };
  // التالي يسار والسابق يمين (اتجاه القراءة العربي)
  const onTap = (x: number) => (x < W / 2 ? next() : prev());

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      {!g.mine ? <ShotGuard protect={s.protected} onShot={shot} /> : null}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <View style={{ width: boxW, height: boxH, borderRadius: Platform.OS === 'web' ? 14 : 10, overflow: 'hidden', backgroundColor: s.bg || '#111' }}>
          {s.kind === 'video' ? <StoryVideo key={s.id} url={s.url} paused={paused} onTime={onTime} onReady={onReady} />
            : <Image key={s.id} source={{ uri: s.url }} style={{ width: '100%', height: '100%' }} contentFit="contain" onLoad={onReady} />}
          <StoryLayers layers={s.layers} width={boxW} height={boxH} />
          {!ready ? <ActivityIndicator color="#fff" style={{ position: 'absolute', top: boxH / 2 - 10, alignSelf: 'center' }} /> : null}
          <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={(e) => onTap(e.nativeEvent.pageX)} onLongPress={() => setHold(true)} onPressOut={() => setHold(false)} delayLongPress={180} accessibilityLabel={tr('القصة التالية')} />
          <View style={{ position: 'absolute', top: 8, left: 8, right: 8, gap: 10, opacity: hold ? 0 : 1 }} pointerEvents="box-none">
            <View style={{ flexDirection: 'row', gap: 3, direction: 'ltr' }}>
              {g.stories.map((x, i) => (
                <View key={x.id} style={{ flex: 1, height: 2.5, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.35)', overflow: 'hidden', flexDirection: 'row-reverse' }}>
                  <View style={{ width: `${(i < si ? 1 : i === si ? prog : 0) * 100}%`, backgroundColor: '#fff' }} />
                </View>
              ))}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }} pointerEvents="box-none">
              <Pressable onPress={() => { close(); setTimeout(() => openProfile(g.author), 250); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                <FAvatar a={g.author} size={34} />
                <FName a={g.author} color="#fff" />
                <T size={13} color="rgba(255,255,255,0.75)">{ago(s.createdAt)}</T>
              </Pressable>
              {s.protected && g.mine ? <Ionicons name="shield-checkmark" size={18} color="rgba(255,255,255,0.85)" /> : null}
              <Pressable onPress={() => setMenu(true)} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('خيارات')} style={{ padding: 4 }}><Ionicons name="ellipsis-horizontal" size={24} color="#fff" /></Pressable>
              <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('إغلاق')} style={{ padding: 4 }}><Ionicons name="close" size={28} color="#fff" /></Pressable>
            </View>
          </View>
        </View>
      </View>
      {g.mine ? (
        <Pressable onPress={() => setShowViewers(true)} accessibilityRole="button" style={{ position: 'absolute', bottom: insets.bottom + 14, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.45)', borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8 }}>
          <Ionicons name="eye-outline" size={19} color="#fff" /><T w="semibold" color="#fff">{String(viewers?.views ?? s.views ?? 0)}</T>
          <Ionicons name="heart" size={17} color="#F43F5E" style={{ marginStart: 6 }} /><T w="semibold" color="#fff">{String(viewers?.likes ?? s.likes ?? 0)}</T>
        </Pressable>
      ) : g.author.id ? (
        <KeyboardAvoidingView behavior="padding" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingTop: 8, paddingBottom: insets.bottom + 10 }}>
            <TextInput value={reply} onChangeText={setReply} onFocus={() => setTyping(true)} onBlur={() => setTyping(false)} placeholder={tr('ردّ على {0}...', g.author.name)} placeholderTextColor="rgba(255,255,255,0.7)" returnKeyType="send" onSubmitEditing={sendReply}
              style={{ flex: 1, height: 46, borderRadius: 23, borderWidth: 1, borderColor: 'rgba(255,255,255,0.55)', paddingHorizontal: 16, color: '#fff', fontSize: 15, fontFamily: 'IBMPlexSansArabic_400Regular', textAlign: 'right' }} accessibilityLabel={tr('ردّ على القصة')} />
            {reply.trim() ? (
              <Pressable onPress={sendReply} accessibilityRole="button" accessibilityLabel={tr('إرسال')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="paper-plane" size={26} color="#fff" /></Pressable>
            ) : (
              <Pressable onPress={toggleLike} accessibilityRole="button" accessibilityLabel={tr('إعجاب')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={isLiked ? 'heart' : 'heart-outline'} size={30} color={isLiked ? '#F43F5E' : '#fff'} /></Pressable>
            )}
          </View>
        </KeyboardAvoidingView>
      ) : null}
      <ActionSheet visible={menu} onClose={() => setMenu(false)} items={g.mine ? [
        { label: tr('من شاهد القصة'), icon: 'eye-outline', onPress: () => setShowViewers(true) },
        { label: tr('حذف القصة'), icon: 'trash-outline', danger: true, onPress: remove }
      ] : [
        ...(g.author.id ? [{ label: tr('عرض الحساب'), icon: 'person-outline', onPress: () => { close(); setTimeout(() => openProfile(g.author), 250); } }] : []),
        { label: tr('إبلاغ عن القصة'), icon: 'flag-outline', danger: true, onPress: () => setReport({ type: 'story', id: s.id }) }
      ]} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
      <Modal visible={showViewers} transparent animationType="slide" onRequestClose={() => setShowViewers(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => setShowViewers(false)} />
        <View style={{ height: '60%', backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 10 }}>
          <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: colors.line, alignSelf: 'center' }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 }}>
            <T w="bold" size={17} style={{ flex: 1 }}>{tr('المشاهدات')}</T>
            <Ionicons name="eye-outline" size={18} color={colors.muted} /><T w="semibold">{String(viewers?.views ?? 0)}</T>
            <Ionicons name="heart" size={17} color="#F43F5E" /><T w="semibold">{String(viewers?.likes ?? 0)}</T>
          </View>
          {!viewers ? <ActivityIndicator color={colors.accent} /> : (
            <FlatList data={viewers.items} keyExtractor={(v) => v.user.id!} ListEmptyComponent={<T color={colors.muted} style={{ textAlign: 'center', padding: 30 }}>{tr('لم يشاهدها أحد بعد')}</T>}
              renderItem={({ item }) => (
                <Pressable onPress={() => { setShowViewers(false); close(); setTimeout(() => openProfile(item.user), 250); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16, paddingVertical: 9 }}>
                  <FAvatar a={item.user} size={44} />
                  <View style={{ flex: 1 }}><FName a={item.user} /><T size={12} color={colors.muted}>{ago(item.at)}</T></View>
                  {item.shot ? <Ionicons name="camera" size={18} color="#EA580C" accessibilityLabel={tr('صوّر القصة')} /> : null}
                  {item.liked ? <Ionicons name="heart" size={20} color="#F43F5E" /> : null}
                </Pressable>
              )} />
          )}
        </View>
      </Modal>
    </View>
  );
}
