/* eslint-disable react-hooks/refs, react-hooks/immutability -- React Compiler غير مفعّل؛ الـrefs تُقرأ فقط داخل معالجات اللمس (PanResponder) وقيم Animated، وهذا هو النمط الصحيح لـ RN */
// عارض الصور والفيديو بملء الشاشة: مشغّل فيديو خاص (تشغيل، تقديم، وقت، كتم)، حفظ بالجهاز ومشاركة
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, PanResponder, Platform, Pressable, ScrollView, StatusBar, View, useWindowDimensions } from 'react-native';
import { Modal } from '@/components/Modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useVideoPlayer, VideoView } from 'expo-video';
import { useEvent } from 'expo';
import * as Haptics from 'expo-haptics';
import { Press } from '../Press';
import { T } from '../ui';
import { fmtDuration } from '@/lib/theme';
import { saveToDevice, shareFile } from '@/lib/media';
import { notice } from '@/lib/confirm';
import { tr } from '@/lib/i18n';
import { useTheme } from '@/lib/appearance';

export type ViewerItem = { url: string; type: 'image' | 'video'; mime?: string; title?: string; poster?: string | null };

function TopButton({ icon, label, onPress, busy }: { icon: any; label: string; onPress: () => void; busy?: boolean }) {
  useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => ({ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(40,40,46,0.72)', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}>
      {busy ? <ActivityIndicator color="#fff" /> : <Ionicons name={icon} size={22} color="#fff" />}
    </Pressable>
  );
}

export function MediaViewer({ item, canSave, onClose }: { item: ViewerItem; canSave: boolean; onClose: () => void }) {
  useTheme();
  const insets = useSafeAreaInsets();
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
    <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent>
      <StatusBar hidden={!chrome} barStyle="light-content" />
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {item.type === 'image'
          ? <ZoomImage url={item.url} onTap={() => setChrome((v) => !v)} />
          : <VideoPlayerView url={item.url} chrome={chrome} setChrome={setChrome} fade={fade} bottomInset={insets.bottom} poster={item.poster} onClose={onClose} />}
        <Animated.View pointerEvents={chrome ? 'box-none' : 'none'} style={{ position: 'absolute', top: insets.top + 8, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between', opacity: fade, direction: 'ltr' }}>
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

export function Scrubber({ current, duration, buffered, onSeek, onScrubStart }: { current: number; duration: number; buffered?: number; onSeek: (t: number) => void; onScrubStart?: () => void }) {
  useTheme();
  const w = useRef(1);
  const [drag, setDrag] = useState<number | null>(null);
  const pos = drag !== null ? drag : duration ? current / duration : 0;
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: (e) => { onScrubStart && onScrubStart(); setDrag(Math.max(0, Math.min(1, e.nativeEvent.locationX / w.current))); },
    onPanResponderMove: (e) => setDrag(Math.max(0, Math.min(1, e.nativeEvent.locationX / w.current))),
    onPanResponderRelease: (e) => { const x = Math.max(0, Math.min(1, e.nativeEvent.locationX / w.current)); setDrag(null); onSeek(x * duration); }
  }), [duration, onSeek, onScrubStart]);
  return (
    <View {...pan.panHandlers} onLayout={(e) => { w.current = e.nativeEvent.layout.width || 1; }} style={{ height: 28, justifyContent: 'center', direction: 'ltr' }}>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.25)', overflow: 'hidden' }}>
        {buffered && duration ? <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${Math.min(100, (buffered / duration) * 100)}%`, backgroundColor: 'rgba(255,255,255,0.35)' }} /> : null}
        <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pos * 100}%`, backgroundColor: '#fff' }} />
      </View>
      <View style={{ position: 'absolute', left: `${pos * 100}%`, marginLeft: drag !== null ? -9 : -6, width: drag !== null ? 18 : 12, height: drag !== null ? 18 : 12, borderRadius: 9, backgroundColor: '#fff' }} />
    </View>
  );
}

const SPEEDS = [1, 1.25, 1.5, 2];

function VideoPlayerView({ url, chrome, setChrome, fade, bottomInset, poster, onClose }: { url: string; chrome: boolean; setChrome: (f: (v: boolean) => boolean) => void; fade: Animated.Value; bottomInset: number; poster?: string | null; onClose: () => void }) {
  useTheme();
  const { width, height } = useWindowDimensions();
  const player = useVideoPlayer(url, (p) => { p.timeUpdateEventInterval = 0.25; p.loop = false; p.play(); });
  const clock = useVideoClock(player);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [flash, setFlash] = useState<{ side: 'l' | 'r'; n: number } | null>(null);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef<{ t: number; x: number } | null>(null);
  const single = useRef<ReturnType<typeof setTimeout> | null>(null);
  const flashT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragY = useRef(new Animated.Value(0)).current;
  const duration = player.duration || 0;
  const ended = duration > 0 && clock.currentTime >= duration - 0.3 && !clock.playing;
  const started = clock.currentTime > 0.05 || clock.playing;

  const kick = () => {
    if (hide.current) clearTimeout(hide.current);
    hide.current = setTimeout(() => { if (player.playing) setChrome(() => false); }, 3000);
  };
  useEffect(() => { kick(); return () => { [hide, single, flashT].forEach((r) => r.current && clearTimeout(r.current)); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => {
    Haptics.selectionAsync().catch(() => {});
    if (clock.playing) player.pause();
    else { if (ended) player.currentTime = 0; player.play(); }
    kick();
  };
  const seek = (t: number) => { player.currentTime = t; kick(); };
  const skip = (d: number) => { player.currentTime = Math.max(0, Math.min(duration || 1e9, clock.currentTime + d)); kick(); };
  const cycleSpeed = () => {
    const n = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(n); player.playbackRate = n; Haptics.selectionAsync().catch(() => {}); kick();
  };

  // ضغطة: إظهار/إخفاء الأزرار. ضغطتين على اليمين/اليسار: تقديم/رجوع 10 ثوانٍ مثل يوتيوب
  const onTap = (x: number) => {
    const t = Date.now();
    const prev = lastTap.current;
    if (prev && t - prev.t < 280) {
      if (single.current) { clearTimeout(single.current); single.current = null; }
      const side: 'l' | 'r' = x < width / 2 ? 'l' : 'r';
      skip(side === 'l' ? -10 : 10);
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      setFlash((f) => ({ side, n: f && f.side === side ? f.n + 10 : 10 }));
      if (flashT.current) clearTimeout(flashT.current);
      flashT.current = setTimeout(() => setFlash(null), 650);
      lastTap.current = { t, x };
      return;
    }
    lastTap.current = { t, x };
    single.current = setTimeout(() => { single.current = null; setChrome((v) => !v); kick(); }, 260);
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
  return (
    <View style={{ flex: 1 }}>
      <Animated.View {...pan.panHandlers} style={{ flex: 1, transform: [{ translateY: dragY }, { scale }] }}>
        <Pressable style={{ flex: 1 }} onPress={(e) => onTap(e.nativeEvent.pageX)} accessibilityLabel={tr('الفيديو')}>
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
          {flash ? (
            <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, width: '42%', ...(flash.side === 'l' ? { left: 0 } : { right: 0 }), alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 400 }}>
              <Ionicons name={flash.side === 'l' ? 'play-back' : 'play-forward'} size={28} color="#fff" />
              <T w="bold" size={14} color="#fff" style={{ direction: 'ltr' }}>{(flash.side === 'l' ? '-' : '+') + flash.n}</T>
            </View>
          ) : null}
        </Pressable>
      </Animated.View>
      <Animated.View pointerEvents={chrome ? 'box-none' : 'none'} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', opacity: fade }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 34, direction: 'ltr' }}>
          <Press onPress={() => skip(-10)} haptic="light" scale={0.85} accessibilityRole="button" accessibilityLabel={tr('رجوع 10 ثوانٍ')} hitSlop={10}><Ionicons name="play-back" size={30} color="#fff" /></Press>
          <Press onPress={toggle} haptic={false} scale={0.9} accessibilityRole="button" accessibilityLabel={clock.playing ? tr('إيقاف') : tr('تشغيل')}
            style={{ width: 76, height: 76, borderRadius: 38, backgroundColor: 'rgba(20,20,24,0.45)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={ended ? 'refresh' : clock.playing ? 'pause' : 'play'} size={36} color="#fff" style={{ marginLeft: !clock.playing && !ended ? 4 : 0 }} />
          </Press>
          <Press onPress={() => skip(10)} haptic="light" scale={0.85} accessibilityRole="button" accessibilityLabel={tr('تقديم 10 ثوانٍ')} hitSlop={10}><Ionicons name="play-forward" size={30} color="#fff" /></Press>
        </View>
      </Animated.View>
      <Animated.View pointerEvents={chrome ? 'box-none' : 'none'} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: bottomInset + 14, paddingHorizontal: 18, paddingTop: 34, opacity: fade, backgroundColor: 'rgba(0,0,0,0.38)' }}>
        <Scrubber current={clock.currentTime} duration={duration} buffered={clock.buffered} onSeek={seek} onScrubStart={kick} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', direction: 'ltr' }}>
          <T size={13} color="#E4E4E7" style={{ fontVariant: ['tabular-nums'] }}>{fmtDuration(clock.currentTime)} / {fmtDuration(duration)}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <Press onPress={cycleSpeed} haptic={false} accessibilityRole="button" accessibilityLabel={tr('سرعة التشغيل')} hitSlop={8}
              style={{ minWidth: 44, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 9, borderWidth: 1, borderColor: speed !== 1 ? '#fff' : 'rgba(255,255,255,0.4)', backgroundColor: speed !== 1 ? 'rgba(255,255,255,0.18)' : 'transparent', alignItems: 'center' }}>
              <T w="bold" size={12} color="#fff">{speed}×</T>
            </Press>
            <Press onPress={() => { const m = !muted; setMuted(m); player.muted = m; kick(); }} haptic="select" accessibilityRole="button" accessibilityLabel={muted ? tr('تشغيل الصوت') : tr('كتم الصوت')} hitSlop={8}>
              <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={22} color="#fff" />
            </Press>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}
