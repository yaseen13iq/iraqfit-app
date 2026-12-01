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
      if (r === 'saved') notice(tr('انحفظ ✓'), item.type === 'video' ? tr('الفيديو انحفظ بالصور') : tr('الصورة انحفظت بالصور'));
      else if (r === 'denied') notice(tr('الصلاحية مطلوبة'), tr('اسمح للتطبيق يضيف للصور من الإعدادات'));
    } catch (e: any) { notice(tr('ما انحفظ'), e?.message || tr('جرّب مرة ثانية')); } finally { setSaving(false); }
  };
  const share = () => shareFile(item.url, item.mime).catch(() => {});

  return (
    <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait', 'landscape']} statusBarTranslucent>
      <StatusBar hidden={!chrome} barStyle="light-content" />
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        {item.type === 'image'
          ? <ZoomImage url={item.url} onTap={() => setChrome((v) => !v)} />
          : <VideoPlayerView url={item.url} chrome={chrome} setChrome={setChrome} fade={fade} bottomInset={insets.bottom} poster={item.poster} />}
        <Animated.View pointerEvents={chrome ? 'box-none' : 'none'} style={{ position: 'absolute', top: insets.top + 8, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between', opacity: fade, direction: 'ltr' }}>
          <TopButton icon="close" label={tr('إغلاق')} onPress={onClose} />
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {canSave && Platform.OS !== 'web' ? <TopButton icon="share-outline" label={tr('مشاركة')} onPress={share} /> : null}
            {canSave ? <TopButton icon="download-outline" label={tr('حفظ بالجهاز')} onPress={save} busy={saving} /> : null}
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

function VideoPlayerView({ url, chrome, setChrome, fade, bottomInset, poster }: { url: string; chrome: boolean; setChrome: (f: (v: boolean) => boolean) => void; fade: Animated.Value; bottomInset: number; poster?: string | null }) {
  useTheme();
  const player = useVideoPlayer(url, (p) => { p.timeUpdateEventInterval = 0.25; p.loop = false; p.play(); });
  const clock = useVideoClock(player);
  const [muted, setMuted] = useState(false);
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const duration = player.duration || 0;
  const ended = duration > 0 && clock.currentTime >= duration - 0.3 && !clock.playing;

  const kick = () => {
    if (hide.current) clearTimeout(hide.current);
    hide.current = setTimeout(() => { if (player.playing) setChrome(() => false); }, 3000);
  };
  useEffect(() => { kick(); return () => { if (hide.current) clearTimeout(hide.current); }; }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const toggle = () => {
    if (clock.playing) player.pause();
    else { if (ended) player.currentTime = 0; player.play(); }
    kick();
  };
  const seek = (t: number) => { player.currentTime = t; kick(); };
  const skip = (d: number) => { player.currentTime = Math.max(0, Math.min(duration, clock.currentTime + d)); kick(); };

  return (
    <View style={{ flex: 1 }}>
      <Pressable style={{ flex: 1 }} onPress={() => { setChrome((v) => !v); kick(); }}>
        <VideoView player={player} style={{ flex: 1 }} contentFit="contain" nativeControls={false} allowsPictureInPicture={false} />
        {clock.status === 'loading' ? (
          <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
            {poster ? <Image source={{ uri: poster }} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} contentFit="contain" /> : null}
            <ActivityIndicator color="#fff" size="large" />
          </View>
        ) : null}
      </Pressable>
      <Animated.View pointerEvents={chrome ? 'box-none' : 'none'} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', opacity: fade }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 34, direction: 'ltr' }}>
          <Pressable onPress={() => skip(-10)} accessibilityRole="button" accessibilityLabel={tr('رجوع 10 ثواني')} hitSlop={10}><Ionicons name="play-back" size={30} color="#fff" /></Pressable>
          <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={clock.playing ? tr('إيقاف') : tr('تشغيل')}
            style={({ pressed }) => ({ width: 74, height: 74, borderRadius: 37, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.92 : 1 }] })}>
            <Ionicons name={ended ? 'refresh' : clock.playing ? 'pause' : 'play'} size={36} color="#fff" style={{ marginLeft: !clock.playing && !ended ? 4 : 0 }} />
          </Pressable>
          <Pressable onPress={() => skip(10)} accessibilityRole="button" accessibilityLabel={tr('تقديم 10 ثواني')} hitSlop={10}><Ionicons name="play-forward" size={30} color="#fff" /></Pressable>
        </View>
      </Animated.View>
      <Animated.View pointerEvents={chrome ? 'box-none' : 'none'} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingBottom: bottomInset + 14, paddingHorizontal: 18, paddingTop: 30, opacity: fade, backgroundColor: 'rgba(0,0,0,0.35)' }}>
        <Scrubber current={clock.currentTime} duration={duration} buffered={clock.buffered} onSeek={seek} onScrubStart={kick} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', direction: 'ltr' }}>
          <T size={13} color="#E4E4E7" style={{ fontVariant: ['tabular-nums'] }}>{fmtDuration(clock.currentTime)}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
            <Pressable onPress={() => { const m = !muted; setMuted(m); player.muted = m; kick(); }} accessibilityRole="button" accessibilityLabel={muted ? tr('تشغيل الصوت') : tr('كتم الصوت')} hitSlop={8}>
              <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={22} color="#fff" />
            </Pressable>
            <T size={13} color="#E4E4E7" style={{ fontVariant: ['tabular-nums'] }}>-{fmtDuration(Math.max(0, duration - clock.currentTime))}</T>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}
