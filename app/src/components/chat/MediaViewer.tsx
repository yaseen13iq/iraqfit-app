/* eslint-disable react-hooks/refs, react-hooks/immutability -- React Compiler غير مفعّل؛ الـrefs تُقرأ فقط داخل معالجات اللمس (PanResponder) وقيم Animated، وهذا هو النمط الصحيح لـ RN */
// عارض الصور والفيديو بملء الشاشة: مشغّل فيديو خاص (تشغيل، تقديم، وقت، كتم)، حفظ بالجهاز ومشاركة
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, PanResponder, Platform, Pressable, ScrollView, StatusBar, View, useWindowDimensions } from 'react-native';
import { Modal } from '@/components/Modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@/components/Icon';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEvent } from 'expo';
import { Press } from '../Press';
import { T } from '../ui';
import { fmtDuration } from '@/lib/theme';
import { saveToDevice, shareFile } from '@/lib/media';
import { notice } from '@/lib/confirm';
import { tr } from '@/lib/i18n';
import { Glass, hasLiquidGlass } from '../Glass';
import { useTheme } from '@/lib/appearance';
import { haptic } from '@/lib/haptics';

export type ViewerItem = { url: string; type: 'image' | 'video'; mime?: string; title?: string; poster?: string | null; from?: { x: number; y: number; w: number; h: number } | null; aspect?: number };

function TopButton({ icon, label, onPress, busy }: { icon: any; label: string; onPress: () => void; busy?: boolean }) {
  useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(40,40,46,0.72)', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      {busy ? <ActivityIndicator color="#fff" /> : <Ionicons name={icon} size={22} color="#fff" />}
    </Pressable>
  );
}

export function MediaViewer({ item, canSave, onClose: done }: { item: ViewerItem; canSave: boolean; onClose: () => void }) {
  useTheme();
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  // الصورة تكبر من مكانها بالمحادثة، وترجع لمكانها لما تسكّر
  const grow = item.type === 'image' && !!item.from;
  const p = useRef(new Animated.Value(grow ? 0 : 1)).current;
  useEffect(() => { if (grow) Animated.spring(p, { toValue: 1, useNativeDriver: true, damping: 24, stiffness: 260, mass: 0.9 }).start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const closing = useRef(false);
  const onClose = () => {
    if (closing.current) return;
    closing.current = true;
    if (grow) Animated.timing(p, { toValue: 0, duration: 230, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => done());
    else done();
  };
  const from = item.from || { x: 0, y: 0, w: W, h: H };
  const aspect = item.aspect || from.w / Math.max(1, from.h);
  const cw = Math.min(W, H * aspect);
  const s0 = from.w / Math.max(1, cw);
  const flyStyle = grow ? { transform: [
    { translateX: p.interpolate({ inputRange: [0, 1], outputRange: [from.x + from.w / 2 - W / 2, 0] }) },
    { translateY: p.interpolate({ inputRange: [0, 1], outputRange: [from.y + from.h / 2 - H / 2, 0] }) },
    { scale: p.interpolate({ inputRange: [0, 1], outputRange: [s0, 1] }) },
  ] } : null;
  const [chrome, setChrome] = useState(true);
  const [saving, setSaving] = useState(false);
  const fade = useRef(new Animated.Value(1)).current;

  useEffect(() => { Animated.timing(fade, { toValue: chrome ? 1 : 0, duration: 180, useNativeDriver: true }).start(); }, [chrome, fade]);

  const save = async () => {
    setSaving(true);
    try {
      const r = await saveToDevice(item.url, item.mime);
      if (r === 'saved') notice(tr('تم الحفظ ✓'), item.type === 'video' ? tr('تم حفظ الفيديو في الصور') : tr('تم حفظ الصورة في الصور'));
      else if (r === 'denied') notice(tr('الصلاحية مطلوبة'), tr('اسمح للتطبيق بالإضافة إلى الصور من الإعدادات'));
    } catch (e: any) { notice(tr('تعذّر الحفظ'), e?.message || tr('حاول مرة أخرى')); } finally { setSaving(false); }
  };
  const share = () => shareFile(item.url, item.mime).catch(() => {});

  return (
    <Modal visible transparent={grow} animationType={grow ? 'none' : 'fade'} onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent>
      <StatusBar hidden={!chrome} barStyle="light-content" />
      <View style={{ flex: 1 }}>
        <Animated.View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#000', opacity: p }} />
        {item.type === 'image'
          ? <Animated.View style={[{ flex: 1 }, flyStyle]}><ZoomImage url={item.url} onTap={() => setChrome((v) => !v)} /></Animated.View>
          : <VideoPlayerView url={item.url} chrome={chrome} setChrome={setChrome} fade={fade} bottomInset={insets.bottom} poster={item.poster} onClose={onClose} />}
        <Animated.View pointerEvents={chrome ? 'box-none' : 'none'} style={{ position: 'absolute', top: insets.top + 8, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between', opacity: Animated.multiply(fade, p), direction: 'ltr' }}>
          <TopButton icon="close" label={tr('إغلاق')} onPress={onClose} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {canSave && Platform.OS !== 'web' ? <TopButton icon="share-outline" label={tr('مشاركة')} onPress={share} /> : null}
            {canSave ? <TopButton icon="download-outline" label={tr('حفظ في الجهاز')} onPress={save} busy={saving} /> : null}
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

function ZoomImage({ url, onTap }: { url: string; onTap: () => void }) {
  useTheme();
  const { width, height } = useWindowDimensions();
  // تكبير بإصبعين (آيفون) وضغطة تخفي الأزرار
  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ width, height, alignItems: 'center', justifyContent: 'center' }} maximumZoomScale={4} minimumZoomScale={1} centerContent
      showsHorizontalScrollIndicator={false} showsVerticalScrollIndicator={false} bouncesZoom>
      <Pressable onPress={onTap} style={{ width, height }}>
        <Image source={{ uri: url }} style={{ width, height }} contentFit="contain" transition={150} />
      </Pressable>
    </ScrollView>
  );
}

export function useVideoClock(player: any) {
  const time = useEvent(player, 'timeUpdate', { currentTime: 0, currentLiveTimestamp: null, currentOffsetFromLive: null, bufferedPosition: 0 } as any) as any;
  const playing = useEvent(player, 'playingChange', { isPlaying: false } as any) as any;
  const status = useEvent(player, 'statusChange', { status: 'loading' } as any) as any;
  return { currentTime: time?.currentTime || 0, buffered: time?.bufferedPosition || 0, playing: !!playing?.isPlaying, status: status?.status || 'loading' };
}

export function Scrubber({ current, duration, buffered, onSeek, onScrubStart, onDrag }: { current: number; duration: number; buffered?: number; onSeek: (t: number) => void; onScrubStart?: () => void; onDrag?: (t: number | null) => void }) {
  useTheme();
  const w = useRef(1);
  const [drag, setDrag] = useState<number | null>(null);
  const pos = drag !== null ? drag : duration ? current / duration : 0;
  const at = (x: number) => Math.max(0, Math.min(1, x / w.current));
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => { onScrubStart && onScrubStart(); haptic.select(); const p = at(e.nativeEvent.locationX); setDrag(p); onDrag?.(p * duration); },
    onPanResponderMove: (e) => { const p = at(e.nativeEvent.locationX); setDrag(p); onDrag?.(p * duration); },
    onPanResponderRelease: (e) => { const p = at(e.nativeEvent.locationX); setDrag(null); onDrag?.(null); onSeek(p * duration); },
    onPanResponderTerminate: () => { setDrag(null); onDrag?.(null); },
  }), [duration, onSeek, onScrubStart, onDrag]);
  const active = drag !== null;
  return (
    <View {...pan.panHandlers} onLayout={(e) => { w.current = e.nativeEvent.layout.width || 1; }} style={{ height: 30, justifyContent: 'center', direction: 'ltr' }}
      accessibilityRole="adjustable" accessibilityLabel={tr('موضع الفيديو')} accessibilityValue={{ text: fmtDuration(pos * duration) }}>
      <View style={{ height: active ? 9 : 5, borderRadius: 5, backgroundColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' }}>
        {buffered && duration ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, (buffered / duration) * 100)}%`, backgroundColor: 'rgba(255,255,255,0.3)' }} /> : null}
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pos * 100}%`, backgroundColor: '#fff' }} />
      </View>
    </View>
  );
}

const SPEEDS = [1, 1.25, 1.5, 2];

// مشغّل الفيديو: ضغطة وحدة تُظهر/تخفي الأزرار (بدون تقديم بالضغطتين)، زر تشغيل بالوسط
// يظهر بس لما الفيديو واقف، وشريط زجاجي تحت فيه الوقت والتقديم بالسحب والسرعة والصوت.
function VideoPlayerView({ url, chrome, setChrome, fade, bottomInset, poster, onClose }: { url: string; chrome: boolean; setChrome: (f: (v: boolean) => boolean) => void; fade: Animated.Value; bottomInset: number; poster?: string | null; onClose: () => void }) {
  useTheme();
  const { height } = useWindowDimensions();
  const player = useVideoPlayer(url, (p) => { p.timeUpdateEventInterval = 0.25; p.loop = false; p.play(); });
  const clock = useVideoClock(player);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [scrubAt, setScrubAt] = useState<number | null>(null);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragY = useRef(new Animated.Value(0)).current;
  const duration = player.duration || 0;
  const ended = duration > 0 && clock.currentTime >= duration - 0.3 && !clock.playing;
  const started = clock.currentTime > 0.05 || clock.playing;
  const shown = scrubAt !== null ? scrubAt : clock.currentTime;

  const kick = () => {
    if (hide.current) clearTimeout(hide.current);
    hide.current = setTimeout(() => { if (player.playing) setChrome(() => false); }, 3000);
  };
  useEffect(() => { kick(); return () => { if (hide.current) clearTimeout(hide.current); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // لما يوقف الفيديو أو يخلص، الأزرار تبقى ظاهرة
  useEffect(() => { if (!clock.playing) { if (hide.current) clearTimeout(hide.current); setChrome(() => true); } else kick(); }, [clock.playing]); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => {
    haptic.select();
    if (clock.playing) player.pause();
    else { if (ended) player.currentTime = 0; player.play(); }
  };
  const seek = (t: number) => { player.currentTime = t; kick(); };
  const cycleSpeed = () => {
    const n = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(n); player.playbackRate = n; haptic.select(); kick();
  };

  // سحب الفيديو للأسفل يغلقه
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => g.dy > 12 && Math.abs(g.dy) > Math.abs(g.dx) * 1.6,
    onPanResponderMove: (_, g) => dragY.setValue(Math.max(0, g.dy)),
    onPanResponderRelease: (_, g) => {
      if (g.dy > 140 || g.vy > 1.1) { Animated.timing(dragY, { toValue: height, duration: 180, useNativeDriver: true }).start(onClose); }
      else Animated.spring(dragY, { toValue: 0, useNativeDriver: true, friction: 7 }).start();
    },
    onPanResponderTerminate: () => Animated.spring(dragY, { toValue: 0, useNativeDriver: true }).start()
  }), [dragY, height, onClose]);
  const scale = dragY.interpolate({ inputRange: [0, height], outputRange: [1, 0.7], extrapolate: 'clamp' });

  const loading = clock.status === 'loading';
  const paused = !clock.playing && !loading && clock.status !== 'error';
  return (
    <View style={{ flex: 1 }}>
      <Animated.View {...pan.panHandlers} style={{ flex: 1, transform: [{ translateY: dragY }, { scale }] }}>
        <Pressable style={{ flex: 1 }} onPress={() => { setChrome((v) => !v); kick(); }} accessibilityLabel={tr('الفيديو')}>
          <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls={false} allowsPictureInPicture={false} />
          {!started && poster ? <Image source={{ uri: poster }} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} contentFit="contain" /> : null}
          {loading ? (
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(0,0,0,0.4)', alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#fff" size="large" /></View>
            </View>
          ) : null}
          {clock.status === 'error' ? (
            <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', gap: 10 }}>
              <Ionicons name="alert-circle-outline" size={42} color="#fff" />
              <T w="semibold" size={15} color="#fff">{tr('تعذّر تشغيل الفيديو')}</T>
              <Press onPress={() => { player.replace(url); player.play(); }} style={{ paddingHorizontal: 18, paddingVertical: 9, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.18)' }}>
                <T w="semibold" size={14} color="#fff">{tr('إعادة المحاولة')}</T>
              </Press>
            </View>
          ) : null}
        </Pressable>
      </Animated.View>

      {/* زر التشغيل بالوسط: بس لما الفيديو واقف */}
      {paused ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Press onPress={toggle} haptic={false} scale={0.9} accessibilityRole="button" accessibilityLabel={ended ? tr('إعادة التشغيل') : tr('تشغيل')}>
            <Glass fallback="blur" interactive style={{ width: 78, height: 78, borderRadius: 39, alignItems: 'center', justifyContent: 'center', backgroundColor: hasLiquidGlass() ? undefined : 'rgba(20,20,24,0.5)' }}>
              <Ionicons name={ended ? 'refresh' : 'play'} size={36} color="#fff" style={{ marginLeft: ended ? 0 : 4 }} />
            </Glass>
          </Press>
        </View>
      ) : null}

      {/* الشريط الزجاجي تحت */}
      <Animated.View pointerEvents={chrome ? 'box-none' : 'none'} style={{ position: 'absolute', left: 12, right: 12, bottom: bottomInset + 12, opacity: fade }}>
        {scrubAt !== null ? (
          <View pointerEvents="none" style={{ alignSelf: 'center', marginBottom: 8, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12, backgroundColor: 'rgba(0,0,0,0.55)' }}>
            <T w="bold" size={15} color="#fff" style={{ fontVariant: ['tabular-nums'], direction: 'ltr' }}>{fmtDuration(scrubAt)}</T>
          </View>
        ) : null}
        <Glass fallback="blur" style={{ borderRadius: 26, paddingHorizontal: 14, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 10, direction: 'ltr', backgroundColor: hasLiquidGlass() ? undefined : 'rgba(28,28,30,0.72)' }}>
          <Press onPress={toggle} haptic={false} scale={0.85} accessibilityRole="button" accessibilityLabel={clock.playing ? tr('إيقاف') : tr('تشغيل')} hitSlop={8}>
            <Ionicons name={clock.playing ? 'pause' : 'play'} size={22} color="#fff" />
          </Press>
          <T size={12} color="#fff" style={{ fontVariant: ['tabular-nums'], minWidth: 38 }}>{fmtDuration(shown)}</T>
          <View style={{ flex: 1 }}>
            <Scrubber current={clock.currentTime} duration={duration} buffered={clock.buffered} onSeek={seek} onScrubStart={kick} onDrag={setScrubAt} />
          </View>
          <T size={12} color="rgba(255,255,255,0.75)" style={{ fontVariant: ['tabular-nums'], minWidth: 42, textAlign: 'right' }}>-{fmtDuration(Math.max(0, duration - shown))}</T>
          <Press onPress={cycleSpeed} haptic={false} accessibilityRole="button" accessibilityLabel={tr('سرعة التشغيل')} hitSlop={8}
            style={{ minWidth: 38, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 8, backgroundColor: speed !== 1 ? 'rgba(255,255,255,0.22)' : 'transparent', alignItems: 'center' }}>
            <T w="bold" size={12} color="#fff">{speed}×</T>
          </Press>
          <Press onPress={() => { const m = !muted; setMuted(m); player.muted = m; kick(); }} haptic="select" accessibilityRole="button" accessibilityLabel={muted ? tr('تشغيل الصوت') : tr('كتم الصوت')} hitSlop={8}>
            <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={20} color="#fff" />
          </Press>
        </Glass>
      </Animated.View>
    </View>
  );
}
