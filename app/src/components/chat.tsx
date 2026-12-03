/* eslint-disable react-hooks/refs -- React Compiler غير مفعّل؛ الـrefs تُقرأ فقط داخل معالجات اللمس (PanResponder) وقيم Animated، وهذا هو النمط الصحيح لـ RN */
// شاشة المحادثة المشتركة بين المشترك والمدرب
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, FlatList, Platform, Pressable, TextInput, View, useWindowDimensions } from 'react-native';
import Reanimated, { FadeInDown, interpolate, useAnimatedStyle, useSharedValue, withSpring, Extrapolation } from 'react-native-reanimated';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import { scheduleOnRN } from 'react-native-worklets';
import { BlurView } from 'expo-blur';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEvent } from 'expo';
import Svg, { Circle } from 'react-native-svg';
import { useEnter } from '@/lib/motion';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Modal } from '@/components/Modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@/components/Icon';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { NameBadge } from '@/components/BadgeIcon';
import { Empty, T, Avatar, inputStyle } from './ui';
import { colors, dir, fmtTime, fmtDay, fmtDuration, fmtSize, fmtMinutes, chev } from '@/lib/theme';
import { useNow } from '@/lib/useNow';
import type { Message, Badge } from '@/lib/api';
import { useChat } from '@/lib/useChat';
import { useSession } from '@/lib/session';
import { CallPill, SystemCard, LocationCard, ExerciseCard, SurveyCard, CheckinCard, kindLabel } from './MessageCards';
import { notice, confirm } from '@/lib/confirm';
import { shareFile, videoThumb } from '@/lib/media';
import { Composer } from './chat/Composer';
import { VoicePlayer } from './chat/VoicePlayer';
import { MediaViewer, type ViewerItem } from './chat/MediaViewer';
import { CustomSticker, Sticker, isBigEmoji } from './chat/Stickers';
import { ChatWallpaper } from './chat/Wallpaper';
import { Glass, hasLiquidGlass } from './Glass';
import { wallById } from '@/lib/wallpapers';
import { useAutoDownload } from '@/lib/autoDownload';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';
import { SkeletonBubbles } from '@/components/Skeleton';
import { FilesView } from '@/components/FilesView';

export const REACTIONS = ['❤️', '👍', '🔥', '😂', '😮', '🙏', '💪'];

// رسالة فيديو دائرية: تشتغل لحالها بدون صوت، وضغطة تشغّلها من البداية بالصوت (مثل تيليجرام)
const ROUND = 210;
function RoundVideo({ m, meta, onLong }: { m: Message; meta: React.ReactNode; onLong: () => void }) {
  useTheme();
  const player = useVideoPlayer(m.mediaUrl || null, (p) => { p.loop = true; p.muted = true; p.timeUpdateEventInterval = 0.2; p.play(); });
  const [sound, setSound] = useState(false);
  const time = useEvent(player, 'timeUpdate', { currentTime: 0 } as any) as any;
  const total = m.media?.duration || player.duration || 0;
  const p = sound && total ? Math.min(1, (time?.currentTime || 0) / total) : 0;
  // expo-video: التحكم بالمشغّل يكون بتغيير خصائصه مباشرة
  /* eslint-disable react-hooks/immutability */
  const toggle = () => {
    haptic.tap();
    if (!sound) { player.currentTime = 0; player.muted = false; player.loop = false; player.play(); setSound(true); }
    else { player.muted = true; player.loop = true; player.play(); setSound(false); }
  };
  // لما يخلص بالصوت يرجع يلف بدون صوت
  useEffect(() => {
    const sub = player.addListener('playToEnd', () => { player.muted = true; player.loop = true; player.play(); setSound(false); });
    return () => sub.remove();
  }, [player]);
  /* eslint-enable react-hooks/immutability */
  const R = ROUND / 2 - 2, C = 2 * Math.PI * R;
  return (
    <Pressable onPress={toggle} onLongPress={onLong} delayLongPress={280} accessibilityRole="button" accessibilityLabel={sound ? tr('كتم الصوت') : tr('تشغيل بالصوت')}
      style={{ width: ROUND, height: ROUND }}>
      <View style={{ width: ROUND, height: ROUND, borderRadius: ROUND / 2, overflow: 'hidden', backgroundColor: colors.placeholder }}>
        {m.media?.coverUrl ? <Image source={{ uri: m.media.coverUrl }} style={{ position: 'absolute', width: ROUND, height: ROUND }} contentFit="cover" /> : null}
        {m.mediaUrl ? <VideoView player={player} style={{ width: ROUND, height: ROUND }} contentFit="cover" nativeControls={false} allowsPictureInPicture={false} /> : null}
      </View>
      <Svg width={ROUND} height={ROUND} style={{ position: 'absolute' }} pointerEvents="none">
        {sound ? <Circle cx={ROUND / 2} cy={ROUND / 2} r={R} stroke="#fff" strokeWidth={3} fill="none" strokeLinecap="round" strokeDasharray={`${C * p} ${C}`} transform={`rotate(-90 ${ROUND / 2} ${ROUND / 2})`} /> : null}
      </Svg>
      {!sound ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: ROUND / 2 - 16, left: ROUND / 2 - 16, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(0,0,0,0.38)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="volume-mute" size={16} color="#fff" />
        </View>
      ) : null}
      <View pointerEvents="none" style={{ position: 'absolute', bottom: 8, alignSelf: 'center', flexDirection: 'row', gap: 6, alignItems: 'center' }}>
        <View style={{ backgroundColor: 'rgba(0,0,0,0.42)', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 1 }}>
          <T size={11} color="#fff" style={{ fontVariant: ['tabular-nums'] }}>{fmtDuration(sound ? Math.max(0, total - (time?.currentTime || 0)) : total)}</T>
        </View>
        <View style={{ backgroundColor: 'rgba(0,0,0,0.42)', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 }}>{meta}</View>
      </View>
    </Pressable>
  );
}

function VideoThumb({ m, onOpen }: { m: Message; onOpen: (poster: string | null) => void }) {
  useTheme();
  const [thumb, setThumb] = useState<string | null>(null);
  const cover = m.media?.coverUrl || null;
  useEffect(() => {
    if (cover) return;
    let alive = true;
    videoThumb(m.mediaUrl, m.id).then((u) => { if (alive) setThumb(u); });
    return () => { alive = false; };
  }, [m.mediaUrl, m.id, m.pending, cover]);
  const w = 230;
  const h = m.media?.width && m.media?.height ? Math.min(300, Math.max(130, (w * m.media.height) / m.media.width)) : 160;
  return (
    <Pressable onPress={() => m.mediaUrl && onOpen(cover || thumb)} accessibilityRole="button" accessibilityLabel={tr('تشغيل الفيديو')}
      style={{ width: w, height: h, borderRadius: 18, overflow: 'hidden', backgroundColor: '#1C1C22', alignItems: 'center', justifyContent: 'center' }}>
      {cover || thumb ? <Image source={{ uri: cover || thumb! }} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" transition={150} /> : null}
      <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' }}>
        {m.pending ? <ActivityIndicator color="#fff" /> : <Ionicons name="play" size={26} color="#fff" style={{ marginLeft: 3 }} />}
      </View>
      {m.media?.duration ? (
        <View style={{ position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 }}>
          <T w="semibold" size={12} color="#fff">{fmtDuration(m.media.duration)}</T>
        </View>
      ) : null}
    </Pressable>
  );
}

function Reactions({ r, mine, onPress }: { r?: Message['reactions']; mine: boolean; onPress: (e: string) => void }) {
  useTheme();
  const list = [r?.coach, r?.member].filter(Boolean) as string[];
  if (!list.length) return null;
  const grouped = list.reduce((a: Record<string, number>, e) => { a[e] = (a[e] || 0) + 1; return a; }, {});
  return (
    <View style={{ flexDirection: 'row', gap: 4, marginTop: -6, alignSelf: mine ? 'flex-start' : 'flex-end', ...(mine ? dir.start(6) : dir.end(6)) }}>
      {Object.entries(grouped).map(([e, n]) => (
        <Pressable key={e} onPress={() => onPress(e)} accessibilityRole="button" accessibilityLabel={tr('تفاعل {0}', e)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: colors.card, borderRadius: 13, paddingHorizontal: 7, paddingVertical: 2, borderWidth: 1, borderColor: colors.line, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } }}>
          <T size={14}>{e}</T>
          {n > 1 ? <T w="semibold" size={11} color={colors.muted}>{n}</T> : null}
        </Pressable>
      ))}
    </View>
  );
}

// صورة/فيديو ما تنزل تلقائياً على بيانات الهاتف: نعرض حجمها وزر تنزيل
function DownloadCard({ m, w, h, onLoad, video }: { m: Message; w: number; h: number; onLoad: () => void; video?: boolean }) {
  useTheme();
  return (
    <Pressable onPress={onLoad} accessibilityRole="button" accessibilityLabel={tr('تنزيل')}
      style={{ width: w, height: h, borderRadius: 18, backgroundColor: colors.placeholder, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="arrow-down" size={26} color="#fff" />
      </View>
      <T w="semibold" size={13} color={colors.muted}>{video ? tr('فيديو') : tr('صورة')}{m.media?.size ? ' · ' + fmtSize(m.media.size) : ''}</T>
    </Pressable>
  );
}

export type Rect = { x: number; y: number; w: number; h: number };
const SWIPE = 56;

function Bubble({ m, mine, quoted, read, receipts, highlight, onLong, onOpen, onRetry, onCallBack, onDouble, onReact, onReply, clone, hidden }: {
  m: Message; mine: boolean; quoted?: Message | null; read: boolean; receipts: boolean; highlight?: boolean;
  onLong: (m: Message, r: Rect | null) => void; onOpen: (v: ViewerItem) => void; onRetry: (m: Message) => void; onCallBack?: (k: 'audio' | 'video') => void; onDouble: (m: Message) => void; onReact: (m: Message, e: string) => void;
  onReply?: (m: Message) => void; clone?: boolean; hidden?: boolean;
}) {
  const { device } = useTheme();
  const walled = wallById(device.wallpaper).kind !== 'none';
  const fs = device.chatFont || 16.5;
  const dl = useAutoDownload(m.id);
  const lastTap = useRef(0);
  const single = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pop = useRef(new Animated.Value(1)).current;
  const body = useRef<React.ComponentRef<typeof View>>(null);

  // السحب لليمين = ردّ على الرسالة، مع تكّة لما يوصل الحد
  const tx = useSharedValue(0);
  const armed = useSharedValue(false);
  const reply = useCallback(() => onReply?.(m), [onReply, m]);
  const tick = useCallback(() => haptic.select(), []);
  const swipeable = !clone && !!onReply && !m.pending && m.kind !== 'call' && m.kind !== 'system';
  const pan = usePanGesture({
    enabled: swipeable,
    activeOffsetX: 14,
    failOffsetY: [-12, 12],
    onUpdate: (e) => {
      'worklet';
      const x = Math.max(0, e.translationX);
      const v = x < SWIPE ? x : SWIPE + (x - SWIPE) * 0.25;
      tx.set(v);
      if (!armed.get() && v >= SWIPE) { armed.set(true); scheduleOnRN(tick); }
      else if (armed.get() && v < SWIPE - 8) armed.set(false);
    },
    onDeactivate: () => {
      'worklet';
      if (armed.get()) scheduleOnRN(reply);
    },
    onFinalize: () => {
      'worklet';
      armed.set(false);
      tx.set(withSpring(0, { damping: 22, stiffness: 320 }));
    },
  });
  const moveStyle = useAnimatedStyle(() => ({ transform: [{ translateX: tx.get() }] }));
  const iconStyle = useAnimatedStyle(() => ({
    opacity: interpolate(tx.get(), [12, SWIPE], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(tx.get(), [12, SWIPE, SWIPE + 12], [0.5, 1, 1.12], Extrapolation.CLAMP) }],
  }));

  if (m.kind === 'call') return <CallPill m={m} onCallBack={onCallBack} />;
  if (m.kind === 'system') return <SystemCard m={m} />;

  const bg = mine ? colors.accent : walled ? colors.card : colors.bubble;
  const fg = mine ? colors.white : colors.text;
  const align = mine ? 'flex-start' : 'flex-end';
  const corner = mine ? dir.bottomStart(6) : dir.bottomEnd(6);
  const media = m.kind === 'image' || m.kind === 'video';
  // ملصق أو رسالة إيموجي فقط: بدون فقاعة
  const sticker = m.media?.sticker;
  const bare = !!sticker || (m.kind === 'text' && isBigEmoji(m.body));

  // ضغطتين = تفاعل سريع، وضغطة وحدة تفتح الصورة/الفيديو
  const press = (open?: () => void) => {
    const t = Date.now();
    if (t - lastTap.current < 280) {
      lastTap.current = 0;
      if (single.current) { clearTimeout(single.current); single.current = null; }
      Animated.sequence([Animated.timing(pop, { toValue: 0.94, duration: 80, useNativeDriver: true }), Animated.spring(pop, { toValue: 1, useNativeDriver: true, friction: 4 })]).start();
      onDouble(m);
      return;
    }
    lastTap.current = t;
    if (open) single.current = setTimeout(() => { single.current = null; open(); }, 260);
  };

  // أُرسلت ✓ · وصلت ✓✓ · قُرئت ✓✓ ملوّنة
  const seen = receipts && (read || !!m.readAt);
  const reached = seen || !!m.deliveredAt;
  const meta = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: mine ? 'flex-end' : 'flex-start', marginTop: 2, direction: 'ltr' }}>
      {m.editedAt ? <T size={11} color={mine ? 'rgba(255,255,255,0.75)' : colors.faint}>{tr('معدّلة')}</T> : null}
      <T size={11} color={media || bare ? '#fff' : mine ? 'rgba(255,255,255,0.8)' : colors.faint}>{fmtTime(m.createdAt)}</T>
      {mine ? (m.pending ? <Ionicons name="time-outline" size={12} color="#E0E0FF" /> : m.failed ? null
        : <Ionicons name={seen || reached ? 'checkmark-done' : 'checkmark'} size={15} color={seen ? '#A5F3FC' : media || bare ? '#fff' : 'rgba(255,255,255,0.85)'} />) : null}
    </View>
  );

  const longPress = () => {
    if (m.pending) return;
    const node = body.current;
    if (!node?.measureInWindow) { onLong(m, null); return; }
    node.measureInWindow((x, y, w, h) => onLong(m, w ? { x, y, w, h } : null));
  };

  let content: React.ReactNode;
  let open: (() => void) | undefined;
  if (m.kind === 'image' && sticker === 'custom') {
    content = <CustomSticker url={m.mediaUrl} caption={m.media?.caption} color={m.media?.color} outline={m.media?.outline !== false} size={150} />;
  } else if (m.kind === 'image') {
    const w = 230, h = m.media?.width && m.media?.height ? Math.min(320, Math.max(140, (w * m.media.height) / m.media.width)) : 240;
    open = () => {
      if (!m.mediaUrl) return;
      const base = { url: m.mediaUrl, type: 'image' as const, mime: m.media?.type, aspect: m.media?.width && m.media?.height ? m.media.width / m.media.height : undefined };
      const node = body.current;
      if (!node?.measureInWindow) { onOpen(base); return; }
      node.measureInWindow((x, y, w, h) => onOpen({ ...base, from: w ? { x, y, w, h } : null }));
    };
    content = !mine && !dl.show ? <DownloadCard m={m} w={w} h={h} onLoad={dl.load} /> : (
      <View>
        <Image source={{ uri: m.mediaUrl }} style={{ width: w, height: h, borderRadius: 18, backgroundColor: colors.placeholder }} contentFit="cover" transition={150} recyclingKey={m.id} />
        <View style={{ position: 'absolute', bottom: 6, ...(mine ? dir.start(8) : dir.end(8)), backgroundColor: 'rgba(0,0,0,0.42)', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 }}>{meta}</View>
      </View>
    );
  } else if (m.kind === 'video' && m.media?.round) {
    content = <RoundVideo m={m} meta={meta} onLong={longPress} />;
  } else if (m.kind === 'video') {
    content = (
      <View>
        {!mine && !dl.show ? <DownloadCard m={m} w={230} h={160} onLoad={dl.load} video /> : <VideoThumb m={m} onOpen={(poster) => press(() => m.mediaUrl && onOpen({ url: m.mediaUrl, type: 'video', mime: m.media?.type, poster }))} />}
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 6, ...(mine ? dir.start(8) : dir.end(8)), backgroundColor: 'rgba(0,0,0,0.42)', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 }}>{meta}</View>
      </View>
    );
  } else if (m.kind === 'audio') content = <VoicePlayer id={m.id} url={m.mediaUrl} duration={m.media?.duration} mine={mine} transcript={m.media?.transcript} />;
  else if (m.kind === 'file') {
    open = () => m.mediaUrl && shareFile(m.mediaUrl, m.media?.type, m.media?.name).catch(() => {});
    content = (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: 236 }}>
        <View style={{ width: 44, height: 50, borderRadius: 10, backgroundColor: mine ? 'rgba(255,255,255,0.22)' : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="document-text" size={22} color={mine ? '#fff' : colors.accent} />
          <T w="bold" size={9} color={mine ? colors.white : colors.accent}>PDF</T>
        </View>
        <View style={{ flex: 1 }}>
          <T w="semibold" size={14} color={fg} numberOfLines={2}>{m.body || m.media?.name || tr('ملف')}</T>
          <T size={12} color={mine ? 'rgba(255,255,255,0.8)' : colors.muted}>{tr('{0} · اضغط للفتح', fmtSize(m.media?.size))}</T>
        </View>
      </View>
    );
  } else if (m.kind === 'location') content = <LocationCard m={m} mine={mine} />;
  else if (m.kind === 'exercise') content = <ExerciseCard m={m} mine={mine} />;
  else if (m.kind === 'survey') content = <SurveyCard m={m} mine={mine} />;
  else if (m.kind === 'checkin') content = <CheckinCard m={m} mine={mine} />;
  else if (sticker) content = <Sticker id={sticker} size={150} />;
  else if (bare) content = <T size={m.body.trim().length <= 2 ? 64 : 48} style={{ lineHeight: m.body.trim().length <= 2 ? 80 : 62 }}>{m.body.trim()}</T>;
  else content = <T size={fs} color={fg} selectable={Platform.OS === 'web'} style={{ lineHeight: Math.round(fs * 1.45) }}>{m.body}</T>;


  const bubble = (
      <Animated.View ref={body} collapsable={false} style={{ transform: [{ scale: pop }], borderRadius: 22, padding: highlight ? 3 : 0, backgroundColor: highlight ? '#FDE68A' : 'transparent' }}>
        <Pressable disabled={clone} onPress={() => press(open)} onLongPress={longPress} delayLongPress={280}
          style={[{ backgroundColor: media || bare ? 'transparent' : bg, borderRadius: 20, paddingHorizontal: media || bare ? 0 : 12, paddingTop: media || bare ? 0 : 7, paddingBottom: media || bare ? 0 : 6, opacity: m.pending ? 0.75 : 1 }, media || bare ? null : corner]}>
          {quoted ? (
            <View style={{ flexDirection: 'row', gap: 8, backgroundColor: mine ? 'rgba(255,255,255,0.16)' : colors.accentSoft, borderRadius: 10, padding: 7, marginBottom: 6, marginTop: media ? 0 : 2 }}>
              <View style={{ width: 3, borderRadius: 2, backgroundColor: mine ? colors.white : colors.accent }} />
              <View style={{ flex: 1 }}>
                <T w="semibold" size={12} color={mine ? colors.white : colors.accent}>{quoted.fromCoach ? tr('المدرب') : tr('المشترك')}</T>
                <T size={12} color={mine ? 'rgba(255,255,255,0.85)' : colors.muted} numberOfLines={1}>{kindLabel(quoted)}</T>
              </View>
            </View>
          ) : null}
          {content}
          {bare ? <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', backgroundColor: 'rgba(0,0,0,0.38)', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 1, marginTop: 2 }}>{meta}</View> : media ? null : meta}
        </Pressable>
      </Animated.View>
  );
  if (clone) return <View pointerEvents="none">{bubble}</View>;

  return (
    <View style={{ alignSelf: align, maxWidth: '82%', marginVertical: m.reactions && (m.reactions.coach || m.reactions.member) ? 4 : 1.5, opacity: hidden ? 0 : 1 }}>
      <Reanimated.View pointerEvents="none" style={[{ position: 'absolute', left: 6, top: 0, bottom: 0, justifyContent: 'center' }, iconStyle]}>
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: walled ? 'rgba(0,0,0,0.35)' : colors.bubble, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-undo" size={16} color={walled ? '#fff' : colors.muted} />
        </View>
      </Reanimated.View>
      <GestureDetector gesture={pan}>
        <Reanimated.View style={moveStyle}>{bubble}</Reanimated.View>
      </GestureDetector>
      <Reactions r={m.reactions} mine={mine} onPress={(e) => onReact(m, e)} />
      {m.failed ? (
        <Pressable onPress={() => onRetry(m)} style={{ alignSelf: mine ? 'flex-start' : 'flex-end', flexDirection: 'row', gap: 4, alignItems: 'center', paddingVertical: 4 }}>
          <Ionicons name="alert-circle" size={14} color={colors.danger} />
          <T size={12} color={colors.danger}>{tr('لم تُرسل، اضغط للمحاولة مرة ثانية')}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

function TypingDots({ bg }: { bg: string }) {
  useTheme();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 3, duration: 1100, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return (
    <View style={{ alignSelf: 'flex-end', flexDirection: 'row', gap: 4, backgroundColor: bg, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 13, marginTop: 4 }} accessibilityLabel={tr('يكتب الآن')}>
      {[0, 1, 2].map((i) => (
        <Animated.View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.faint,
          opacity: a.interpolate({ inputRange: [0, 1, 2, 3], outputRange: i === 0 ? [1, 0.35, 0.35, 1] : i === 1 ? [0.35, 1, 0.35, 0.35] : [0.35, 0.35, 1, 0.35] }) }} />
      ))}
    </View>
  );
}

type Action = { label: string; icon: any; danger?: boolean; run: () => void };
const noop = () => {};

// قائمة الضغطة المطولة مثل آيمسج: الخلفية تتضبّب، والرسالة نفسها ترتفع من مكانها،
// فوقها شريط التفاعلات وتحتها الأوامر. إذا الرسالة قريبة من الحافة تنزاح حتى يبين كلشي.
const BAR_H = 52, GAP = 10, ROW_H = 47, INFO_ROW = 28;
function MessageMenu({ m, mine, rect, clone, actions, reactions, current, onReact, onClose, info }: { m: Message; mine: boolean; rect: Rect | null; clone: React.ReactNode; actions: Action[]; reactions: string[]; current?: string; onReact: (e: string) => void; onClose: () => void; info?: { icon: any; label: string; time?: string; color?: string }[] }) {
  const { scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const a = useRef(new Animated.Value(0)).current;
  const closing = useRef(false);
  useEffect(() => { Animated.spring(a, { toValue: 1, useNativeDriver: true, damping: 20, stiffness: 280, mass: 0.8 }).start(); }, [a]);
  const close = (after?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    Animated.timing(a, { toValue: 0, duration: 170, easing: Easing.out(Easing.quad), useNativeDriver: true }).start(() => { onClose(); if (after) setTimeout(after, 30); });
  };

  // مكان الرسالة: نفس مكانها بالمحادثة، وإذا ما يكفي فوق أو جوّا ننقلها لأقرب مكان يكفي
  const menuH = actions.length * ROW_H + (info && info.length ? info.length * INFO_ROW + 12 : 0);
  const r = rect || { x: mine ? 14 : W * 0.18, y: H * 0.35, w: W * 0.68, h: 60 };
  const minTop = insets.top + 12 + BAR_H + GAP;
  const room = H - insets.bottom - 12 - menuH - GAP - minTop;
  const h = Math.min(r.h, Math.max(80, room));
  const maxTop = H - insets.bottom - 12 - menuH - GAP - h;
  const top = Math.max(minTop, Math.min(r.y, maxTop));
  const dy = top - r.y;
  const menuW = Math.min(250, W - 28);
  // نثبّت القائمة والشريط على جهة الرسالة، وما يطلعون برا الشاشة
  const side = (w: number) => {
    const left = r.x + r.w / 2 < W / 2 ? r.x : r.x + r.w - w;
    return Math.max(14, Math.min(W - 14 - w, left));
  };
  const barW = Math.min(W - 28, reactions.length * 42 + 16);

  const lift = { transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, dy] }) }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) }] };
  const pop = (fromY: number) => ({ opacity: a, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [fromY, 0] }) }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.85, 1] }) }] });
  const preview = m.kind === 'text' ? m.body : kindLabel(m);

  return (
    <Modal visible transparent animationType="none" onRequestClose={() => close()} statusBarTranslucent>
      <Animated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: a }}>
        {Platform.OS === 'android'
          ? <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.6)' }} />
          : <BlurView intensity={scheme === 'dark' ? 50 : 40} tint={scheme === 'dark' ? 'dark' : 'light'} style={{ flex: 1 }}><View style={{ flex: 1, backgroundColor: scheme === 'dark' ? 'rgba(0,0,0,0.25)' : 'rgba(0,0,0,0.08)' }} /></BlurView>}
      </Animated.View>
      <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={() => close()} accessibilityLabel={tr('إغلاق')} />

      {/* الرسالة نفسها */}
      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: r.y, left: r.x, width: r.w, height: h, overflow: 'hidden', borderRadius: 20, direction: 'ltr' }, lift]}>
        {clone || (
          <View style={{ backgroundColor: mine ? colors.accent : colors.card, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 }}>
            <T size={15} color={mine ? '#fff' : colors.text} numberOfLines={6}>{preview}</T>
          </View>
        )}
      </Animated.View>

      {/* شريط التفاعلات */}
      <Animated.View style={[{ position: 'absolute', top: top - GAP - BAR_H, left: side(barW), width: barW }, pop(BAR_H / 2)]}>
        <Glass fallback="blur" interactive style={{ flexDirection: 'row', justifyContent: 'center', gap: 2, borderRadius: 30, height: BAR_H, paddingHorizontal: 8, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 16, direction: 'ltr' }}>
          {reactions.map((e) => (
            <Pressable key={e} onPress={() => close(() => onReact(e))} accessibilityRole="button" accessibilityLabel={tr('تفاعل {0}', e)}
              style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: current === e ? colors.accentSoft : 'transparent', transform: [{ scale: pressed ? 1.3 : 1 }] })}>
              <T size={25}>{e}</T>
            </Pressable>
          ))}
        </Glass>
      </Animated.View>

      {/* الأوامر */}
      <Animated.View style={[{ position: 'absolute', top: top + h + GAP, left: side(menuW), width: menuW }, pop(-menuH / 3)]}>
        <Glass fallback="blur" style={{ borderRadius: 16, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 18 }}>
          {info && info.length ? (
            <View accessible accessibilityLabel={info.map((x) => x.label + ' ' + (x.time || '')).join('، ')} style={{ paddingVertical: 6, paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: colors.line }}>
              {info.map((x) => (
                <View key={x.label} style={{ height: INFO_ROW, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Ionicons name={x.icon} size={15} color={x.color || colors.muted} />
                    <T size={13} color={colors.muted}>{x.label}</T>
                  </View>
                  {x.time ? <T size={13} color={colors.muted} style={{ fontVariant: ['tabular-nums'] }}>{x.time}</T> : null}
                </View>
              ))}
            </View>
          ) : null}
          {actions.map((x, i) => (
            <Pressable key={x.label} onPress={() => close(x.run)} accessibilityRole="button"
              style={({ pressed }) => ({ height: ROW_H, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, backgroundColor: pressed ? colors.line : 'transparent', borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.line })}>
              <T size={16} color={x.danger ? colors.danger : colors.text}>{x.label}</T>
              {String(x.icon).startsWith('mci:')
                ? <MaterialCommunityIcons name={String(x.icon).slice(4) as any} size={20} color={x.danger ? colors.danger : colors.text} />
                : <Ionicons name={x.icon} size={20} color={x.danger ? colors.danger : colors.text} />}
            </Pressable>
          ))}
        </Glass>
      </Animated.View>
    </Modal>
  );
}

export function ChatView({ mode, memberId, header, extraActions, savedReplies, disabled, disabledText, pinnedLabel, onCallBack, canSave: canSaveProp, inTabs, fillRef }: {
  inTabs?: boolean;
  fillRef?: React.MutableRefObject<((t: string) => void) | null>;
  mode: 'member' | 'coach'; memberId: string; header: React.ReactNode | ((h: { openSearch: () => void; typing: boolean }) => React.ReactNode); onCallBack?: (k: 'audio' | 'video') => void;
  extraActions?: (m: Message, helpers: { setPinned: (id: string | null) => void; markDeleted: (id: string) => void }) => { label: string; danger?: boolean; run: () => void; icon?: any }[];
  savedReplies?: (h: { upsert: (m: Message) => void; replyTo: Message | null; clearReply: () => void }) => React.ReactNode; disabled?: boolean; disabledText?: string; pinnedLabel?: string; canSave?: boolean;
}) {
  const { device } = useTheme();
  const walled = wallById(device.wallpaper).kind !== 'none';
  const en = useEnter();
  const chat = useChat(mode, memberId);
  const { me } = useSession();
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [menuAt, setMenuAt] = useState<{ m: Message; rect: Rect | null } | null>(null);
  const menu = menuAt?.m ?? null;
  const [viewer, setViewer] = useState<ViewerItem | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [mediaTab, setMediaTab] = useState<'image' | 'video' | 'file' | 'link' | null>(null);
  const [showDown, setShowDown] = useState(false);
  const scrolledUp = useRef(false);
  const downTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const now = useNow();
  const listRef = useRef<FlatList>(null);
  const byId = useMemo(() => new Map(chat.messages.map((m) => [m.id, m])), [chat.messages]);
  const data = useMemo(() => [...chat.messages].reverse(), [chat.messages]);
  const pinned = chat.pinnedId ? byId.get(chat.pinnedId) : null;
  const mineOf = useCallback((m: Message) => (mode === 'member' ? !m.fromCoach : m.fromCoach), [mode]);
  const quick = me?.prefs?.quickReaction || '❤️';
  const reactions = useMemo(() => [quick, ...REACTIONS.filter((e) => e !== quick)].slice(0, 7), [quick]);
  const canSave = canSaveProp ?? (mode === 'coach' ? true : me?.permissions?.canSaveMedia !== false);
  const side = mode === 'coach' ? 'coach' : 'member';

  // سهم النزول لآخر المحادثة: يظهر مع اللمس إذا صاعد فوق، ويختفي بعد ثانيتين
  const poke = useCallback(() => {
    if (!scrolledUp.current && !chat.detached) return;
    setShowDown(true);
    if (downTimer.current) clearTimeout(downTimer.current);
    downTimer.current = setTimeout(() => setShowDown(false), 2000);
  }, [chat.detached]);
  useEffect(() => () => { if (downTimer.current) clearTimeout(downTimer.current); }, []);
  const toBottom = () => {
    setShowDown(false);
    if (chat.detached) chat.reload();
    else listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  // بعد فتح نتيجة بحث: ننزل للرسالة نفسها ونضويها
  useEffect(() => {
    if (!chat.highlight) return;
    const i = data.findIndex((m) => m.id === chat.highlight);
    if (i < 0) return;
    const t = setTimeout(() => { try { listRef.current?.scrollToIndex({ index: i, viewPosition: 0.5, animated: true }); } catch {} }, 120);
    return () => clearTimeout(t);
  }, [chat.highlight, data]);

  const openMenu = useCallback((m: Message, rect: Rect | null) => { haptic.tap(); setMenuAt({ m, rect }); }, []);
  const startReply = useCallback((m: Message) => { setEditing(null); setReplyTo(m); setTimeout(() => inputRef.current?.focus(), 60); }, []);
  const listExtra = useMemo(() => ({ device, open: menuAt?.m.id }), [device, menuAt]);

  const react = useCallback((m: Message, e: string) => {
    haptic.tap();
    chat.react(m, e);
  }, [chat]);

  // حالة رسالتي بالضبط: وقت الإرسال والوصول والقراءة
  const menuInfo = menu && mineOf(menu) && !menu.pending && !['call', 'system'].includes(menu.kind) ? [
    { icon: 'checkmark', label: tr('أُرسلت'), time: fmtTime(menu.createdAt) },
    ...(menu.deliveredAt || menu.readAt ? [{ icon: 'checkmark-done', label: tr('وصلت'), time: fmtTime(menu.deliveredAt || menu.readAt!) }] : []),
    ...(chat.receipts && menu.readAt ? [{ icon: 'checkmark-done', label: tr('قُرئت'), time: fmtTime(menu.readAt), color: colors.accent }]
      : chat.receipts && chat.peerReadAt >= menu.createdAt ? [{ icon: 'checkmark-done', label: tr('قُرئت'), color: colors.accent }] : []),
  ] : undefined;
  const own = menu ? mineOf(menu) && !['call', 'system', 'survey', 'checkin'].includes(menu.kind) : false;
  const editable = !!menu && own && menu.kind === 'text' && !menu.media?.sticker && now - menu.createdAt < 48 * 3600000;
  const actions: Action[] = menu ? [
    { label: tr('ردّ'), icon: 'arrow-undo-outline', run: () => { setReplyTo(menu); setTimeout(() => inputRef.current?.focus(), 150); } },
    ...(menu.kind === 'text' ? [{ label: tr('نسخ'), icon: 'copy-outline', run: () => { Clipboard.setStringAsync(menu.body); haptic.select(); } }] : []),
    ...(editable ? [{ label: tr('تعديل'), icon: 'pencil-outline', run: () => { setReplyTo(null); setEditing(menu); setTimeout(() => inputRef.current?.focus(), 150); } }] : []),
    ...((menu.kind === 'image' || menu.kind === 'video') && canSave && menu.mediaUrl ? [{ label: tr('فتح وحفظ'), icon: 'download-outline', run: () => setViewer({ url: menu.mediaUrl!, type: menu.kind as 'image' | 'video', mime: menu.media?.type }) }] : []),
    ...(extraActions ? extraActions(menu, { setPinned: chat.setPinnedId, markDeleted: chat.markDeleted }).map((x) => ({ icon: x.icon || (x.label.includes('تثبيت') || x.label.includes('ثبّت') ? 'mci:pin-outline' : 'ellipsis-horizontal'), ...x })) : []),
    ...(own ? [{ label: tr('حذف للطرفين'), icon: 'trash-outline', danger: true, run: async () => {
      if (await confirm(tr('حذف الرسالة'), tr('ستُحذف نهائياً لديك ولدى ') + (mode === 'member' ? tr('المدرب') : tr('المشترك')) + '.', tr('حذف'), true)) chat.remove(menu.id).catch((e) => notice(tr('تعذّر الحذف'), e.message));
    } }] : [])
  ] : [];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.card }} behavior="padding">
      <ChatWallpaper />
      {typeof header === 'function' ? header({ openSearch: () => setSearchOpen(true), typing: chat.typing }) : header}
      {searchOpen ? <ChatSearch search={chat.search} onClose={() => setSearchOpen(false)} onPick={(m) => { setSearchOpen(false); chat.jumpTo(m).catch(() => {}); }} onMedia={setMediaTab} /> : null}
      {pinned ? (
        <Pressable onPress={() => chat.jumpTo(pinned).catch(() => {})}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 9, backgroundColor: colors.barBg, borderBottomWidth: 0.5, borderBottomColor: colors.line }}>
          <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: colors.accent }} />
          <View style={{ flex: 1 }}>
            <T w="semibold" size={12} color={colors.accent}>{pinnedLabel || tr('رسالة مثبّتة')}</T>
            <T size={13} color={colors.text2} numberOfLines={1}>{pinned.kind === 'text' ? pinned.body : pinned.body || pinned.media?.name || tr('مرفق')}</T>
          </View>
          <MaterialCommunityIcons name="pin-outline" size={18} color={colors.faint} />
        </Pressable>
      ) : null}
      {mode === 'member' && chat.away ? (
        <View accessibilityRole="text" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 9, backgroundColor: colors.barBg, borderBottomWidth: 0.5, borderBottomColor: colors.line }}>
          <Ionicons name="moon" size={16} color={colors.accent} />
          <T size={13} color={colors.text2} style={{ flex: 1 }}>{tr('المدرب خارج أوقات الرد الآن، ويرد عليك من الساعة {0}', fmtMinutes(chat.away.from))}</T>
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
      {chat.loading ? (
        <View style={{ flex: 1 }}><SkeletonBubbles /></View>
      ) : chat.error && !chat.messages.length ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 }}>
          <T size={15} color={colors.muted} style={{ textAlign: 'center' }}>{chat.error}</T>
          <Pressable onPress={chat.reload}><T w="semibold" color={colors.accent}>{tr('إعادة المحاولة')}</T></Pressable>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={data}
          extraData={listExtra}
          inverted
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 10 }}
          onEndReached={chat.loadOlder}
          onEndReachedThreshold={0.3}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          onScroll={(e) => { scrolledUp.current = e.nativeEvent.contentOffset.y > 380; if (!scrolledUp.current && !chat.detached) setShowDown(false); }}
          scrollEventThrottle={64}
          onScrollBeginDrag={poke}
          onTouchStart={poke}
          onScrollToIndexFailed={(info) => setTimeout(() => { try { listRef.current?.scrollToIndex({ index: info.index, viewPosition: 0.5 }); } catch {} }, 250)}
          ListHeaderComponent={chat.typing ? <TypingDots bg={walled ? colors.card : colors.bubble} /> : undefined}
          renderItem={({ item, index }) => {
            const older = data[index + 1];
            const newDay = !older || new Date(older.createdAt + 3 * 3600000).toDateString() !== new Date(item.createdAt + 3 * 3600000).toDateString();
            const mine = mineOf(item);
            const sameAsNext = data[index - 1] && mineOf(data[index - 1]) === mine && data[index - 1].kind !== 'call' && data[index - 1].kind !== 'system';
            // أحدث رسالة تدخل بحركة ناعمة من الأسفل مثل تيليجرام (القائمة مقلوبة، فالحركة تبدو صعوداً)
            return (
              <Reanimated.View entering={index === 0 ? en(FadeInDown.duration(220)) : undefined} style={{ marginBottom: sameAsNext ? 0 : 5 }}>
                {newDay ? (
                  <View style={{ alignSelf: 'center', marginVertical: 10, backgroundColor: walled ? 'rgba(0,0,0,0.28)' : colors.bubble, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
                    <T w="semibold" size={12} color={walled ? '#fff' : colors.muted}>{fmtDay(item.createdAt)}</T>
                  </View>
                ) : null}
                <Bubble m={item} mine={mine} quoted={item.replyTo ? byId.get(item.replyTo) : null} read={mine && chat.peerReadAt >= item.createdAt} receipts={chat.receipts} highlight={chat.highlight === item.id}
                  onLong={openMenu} onOpen={setViewer} onRetry={chat.retry} onCallBack={onCallBack} onReply={startReply} hidden={menu?.id === item.id}
                  onDouble={(m) => react(m, quick)} onReact={(m, e) => { if (m.reactions?.[side] === e) react(m, e); }} />
              </Reanimated.View>
            );
          }}
        />
      )}
      {/* المحادثة الفارغة: خارج القائمة المقلوبة حتى ما ينقلب النص (كان يطلع معكوس على أندرويد) */}
      {!chat.loading && !chat.messages.length && !(chat.error) ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'center' }}>
          <Empty title={mode === 'member' ? tr('ابدأ المحادثة مع المدرب') : tr('لا توجد رسائل بعد.')} body={mode === 'member' ? tr('أرسل رسالة نصية أو صوتية أو صورة، وسيصلك الرد هنا.') : undefined} icon="chatbubble-ellipses-outline" />
        </View>
      ) : null}
      {showDown || chat.detached ? (
        <Pressable onPress={toBottom} accessibilityRole="button" accessibilityLabel={tr('آخر المحادثة')}
          style={({ pressed }) => ({ position: 'absolute', bottom: 14, ...dir.end(14), width: 44, height: 44, borderRadius: 22, backgroundColor: hasLiquidGlass() ? 'transparent' : colors.card, alignItems: 'center', justifyContent: 'center', borderWidth: hasLiquidGlass() ? 0 : 0.5, borderColor: colors.handle, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4, opacity: pressed ? 0.8 : 1 })}>
          {hasLiquidGlass() ? <Glass interactive style={{ position: 'absolute', top: 0, left: 0, width: 44, height: 44, borderRadius: 22 }} /> : null}
          <Ionicons name="chevron-down" size={24} color={colors.text} />
        </Pressable>
      ) : null}
      </View>
      <Composer fillRef={fillRef} inTabs={inTabs} draftKey={'draft:' + mode + ':' + memberId} mode={mode} onSend={chat.send} onTyping={chat.notifyTyping} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} disabled={disabled} disabledText={disabledText}
        editing={editing} onCancelEdit={() => setEditing(null)} onSaveEdit={(m, body) => chat.edit(m.id, body)} inputRef={inputRef}
        extraTop={savedReplies ? savedReplies({ upsert: chat.upsert, replyTo, clearReply: () => setReplyTo(null) }) : null} />
      {menu ? <MessageMenu m={menu} mine={mineOf(menu)} rect={menuAt?.rect ?? null} info={menuInfo} actions={actions} reactions={reactions} current={menu.reactions?.[side]} onReact={(e) => react(menu, e)} onClose={() => setMenuAt(null)}
        clone={menuAt?.rect ? <Bubble clone m={menu} mine={mineOf(menu)} quoted={menu.replyTo ? byId.get(menu.replyTo) : null} read={mineOf(menu) && chat.peerReadAt >= menu.createdAt} receipts={chat.receipts}
          onLong={noop} onOpen={noop} onRetry={noop} onDouble={noop} onReact={noop} /> : null} /> : null}
      {viewer ? <MediaViewer item={viewer} canSave={canSave} onClose={() => setViewer(null)} /> : null}
      {mediaTab ? (
        <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setMediaTab(null)}>
          <View style={{ flex: 1, backgroundColor: colors.bg }}>
            <FilesView path={mode === 'member' ? '/files' : `/coach/members/${memberId}/files`} initialTab={mediaTab} top={8}
              header={(
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 }}>
                  <T w="bold" size={20}>{tr('الوسائط والملفات')}</T>
                  <Pressable onPress={() => setMediaTab(null)} accessibilityRole="button" hitSlop={8}><T w="semibold" size={16} color={colors.accent}>{tr('تم')}</T></Pressable>
                </View>
              )} />
          </View>
        </Modal>
      ) : null}
    </KeyboardAvoidingView>
  );
}

function ChatSearch({ search, onClose, onPick, onMedia }: { search: (q: string) => Promise<Message[]>; onClose: () => void; onPick: (m: Message) => void; onMedia: (t: 'image' | 'video' | 'file' | 'link') => void }) {
  useTheme();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<Message[] | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onChange = (v: string) => {
    setQ(v);
    if (timer.current) clearTimeout(timer.current);
    if (v.trim().length < 2) { setItems(null); return; }
    timer.current = setTimeout(async () => {
      setBusy(true);
      try { setItems(await search(v.trim())); } catch { setItems([]); } finally { setBusy(false); }
    }, 300);
  };
  return (
    <View style={{ backgroundColor: colors.card, borderBottomWidth: 0.5, borderBottomColor: colors.line, maxHeight: 360 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 }}>
        <View style={{ flex: 1, height: 40, borderRadius: 12, backgroundColor: colors.field, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 6 }}>
          <Ionicons name="search" size={17} color={colors.faint} />
          <TextInput value={q} onChangeText={onChange} autoFocus placeholder={tr('ابحث في المحادثة')} placeholderTextColor={colors.faint} style={[inputStyle, { flex: 1, paddingVertical: 0 }]} accessibilityLabel={tr('ابحث في المحادثة')} returnKeyType="search" />
          {busy ? <ActivityIndicator size="small" color={colors.accent} /> : null}
        </View>
        <Pressable onPress={onClose} accessibilityRole="button" hitSlop={8}><T w="semibold" size={15} color={colors.accent}>{tr('إلغاء')}</T></Pressable>
      </View>
      {!items && !busy ? (
        <View style={{ flexDirection: 'row', gap: 8, paddingHorizontal: 10, paddingBottom: 10 }}>
          {([['image', 'images-outline', tr('الصور')], ['video', 'videocam-outline', tr('الفيديو')], ['file', 'document-text-outline', tr('الملفات')], ['link', 'link-outline', tr('الروابط')]] as const).map(([k, icon, label]) => (
            <Pressable key={k} onPress={() => { haptic.select(); onMedia(k); }} accessibilityRole="button"
              style={({ pressed }) => ({ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, height: 38, borderRadius: 12, backgroundColor: pressed ? colors.line : colors.field })}>
              <Ionicons name={icon} size={17} color={colors.accent} />
              <T w="semibold" size={13}>{label}</T>
            </Pressable>
          ))}
        </View>
      ) : null}
      {items ? (
        <FlatList data={items} keyExtractor={(m) => m.id} keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<T size={14} color={colors.muted} style={{ textAlign: 'center', padding: 14 }}>{tr('لا توجد نتائج')}</T>}
          renderItem={({ item }) => (
            <Pressable onPress={() => onPick(item)} accessibilityRole="button" style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? colors.bg : 'transparent', borderTopWidth: 0.5, borderTopColor: colors.line })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T w="semibold" size={12} color={colors.accent}>{item.fromCoach ? tr('المدرب') : tr('المشترك')}</T>
                <T size={12} color={colors.faint}>{fmtDay(item.createdAt)}</T>
              </View>
              <T size={14} numberOfLines={2}>{kindLabel(item)}</T>
            </Pressable>
          )} />
      ) : null}
    </View>
  );
}

export function ChatHeader({ title, subtitle, subtitleColor, onBack, avatar, right, onPressTitle, badges }: {
  badges?: Badge[] | null; title: string; subtitle?: string; subtitleColor?: string; onBack?: () => void; avatar: React.ReactNode; right?: React.ReactNode; onPressTitle?: () => void;
}) {
  useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 6, paddingBottom: 8, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 4, borderBottomWidth: 0.5, borderBottomColor: colors.line, backgroundColor: colors.card }}>
      {onBack ? (
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
        </Pressable>
      ) : <View style={{ width: 8 }} />}
      <Pressable onPress={onPressTitle} disabled={!onPressTitle} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {avatar}
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><T w="semibold" size={16} numberOfLines={1} style={{ flexShrink: 1 }}>{title}</T><NameBadge badges={badges} size={15} /></View>
          {subtitle ? <T size={12} color={subtitleColor || colors.muted} numberOfLines={1}>{subtitle}</T> : null}
        </View>
      </Pressable>
      {right}
    </View>
  );
}

export { Avatar };
