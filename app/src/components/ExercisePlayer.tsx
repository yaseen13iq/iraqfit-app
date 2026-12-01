/* eslint-disable react-hooks/immutability -- React Compiler غير مفعّل؛ ضبط خصائص مشغّل expo-video (السرعة، التكرار، الوقت) يصير داخل معالجات الضغط */
// مشغّل فيديو التمرين: تشغيل/إيقاف، تقديم وترجيع 5 ثواني، شريط سحب، سرعة بطيئة لتوضيح الحركة، تكرار، وملء الشاشة
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, View } from 'react-native';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T } from './ui';
import { fmtDuration } from '@/lib/theme';
import { Scrubber, useVideoClock } from './chat/MediaViewer';
import { tr } from '@/lib/i18n';
import { useTheme } from '@/lib/appearance';

const SPEEDS = [1, 0.5, 0.25];

function Round({ icon, label, onPress, size = 44 }: { icon: any; label: string; onPress: () => void; size?: number }) {
  useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={({ pressed }) => ({ width: size, height: size, borderRadius: size / 2, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={icon} size={size * 0.5} color="#fff" />
    </Pressable>
  );
}

export function ExercisePlayer({ url, width, poster }: { url: string; width: number; poster?: string | null }) {
  useTheme();
  const player = useVideoPlayer(url, (p) => { p.loop = true; p.timeUpdateEventInterval = 0.25; });
  const clock = useVideoClock(player);
  const [chrome, setChrome] = useState(true);
  const [speed, setSpeed] = useState(1);
  const [loop, setLoop] = useState(true);
  const [full, setFull] = useState(false);
  const [fade] = useState(() => new Animated.Value(1));
  const hide = useRef<ReturnType<typeof setTimeout> | null>(null);
  const view = useRef<VideoView>(null);
  const duration = player.duration || 0;
  const height = width * 0.62;

  useEffect(() => { Animated.timing(fade, { toValue: chrome ? 1 : 0, duration: 180, useNativeDriver: true }).start(); }, [chrome, fade]);
  useEffect(() => {
    if (!chrome || !clock.playing) return;
    hide.current = setTimeout(() => setChrome(false), 2800);
    return () => { if (hide.current) clearTimeout(hide.current); };
  }, [chrome, clock.playing]);

  const kick = () => { if (hide.current) clearTimeout(hide.current); setChrome(true); };
  const toggle = () => { if (clock.playing) player.pause(); else player.play(); kick(); };
  const skip = (d: number) => { player.seekBy(d); kick(); };
  const cycleSpeed = () => {
    const n = SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length];
    setSpeed(n); player.playbackRate = n; Haptics.selectionAsync().catch(() => {}); kick();
  };
  const toggleLoop = () => { const n = !loop; setLoop(n); player.loop = n; Haptics.selectionAsync().catch(() => {}); kick(); };
  const fullscreen = () => { view.current?.enterFullscreen().catch(() => {}); };

  return (
    <View style={{ width, height, backgroundColor: '#000' }}>
      <VideoView ref={view} player={player} style={{ width, height }} nativeControls={full} contentFit="contain" allowsPictureInPicture
        onFullscreenEnter={() => setFull(true)} onFullscreenExit={() => setFull(false)} />
      <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={() => setChrome((v) => !v)} accessibilityLabel={tr('إظهار أدوات التشغيل')} />
      {clock.status === 'loading' ? <ActivityIndicator color="#fff" style={{ position: 'absolute', alignSelf: 'center', top: height / 2 - 12 }} /> : null}
      <Animated.View pointerEvents={chrome ? 'box-none' : 'none'} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: fade }}>
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.22)' }} />
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 34, direction: 'ltr' }}>
          <Round icon="play-back" label={tr('رجوع 5 ثواني')} onPress={() => skip(-5)} />
          <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={clock.playing ? tr('إيقاف') : tr('تشغيل')}
            style={({ pressed }) => ({ width: 66, height: 66, borderRadius: 33, backgroundColor: 'rgba(0,0,0,0.5)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.6)', alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.75 : 1 })}>
            <Ionicons name={clock.playing ? 'pause' : 'play'} size={32} color="#fff" style={clock.playing ? undefined : { marginLeft: 4 }} />
          </Pressable>
          <Round icon="play-forward" label={tr('تقديم 5 ثواني')} onPress={() => skip(5)} />
        </View>
        <View style={{ paddingHorizontal: 12, paddingBottom: 6, gap: 2 }}>
          <Scrubber current={clock.currentTime} duration={duration} buffered={clock.buffered} onSeek={(t) => { player.currentTime = t; kick(); }} onScrubStart={kick} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', direction: 'ltr' }}>
            <T size={12} color="#E4E4E7" style={{ fontVariant: ['tabular-nums'] }}>{fmtDuration(clock.currentTime)} / {fmtDuration(duration)}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <Pressable onPress={cycleSpeed} accessibilityRole="button" accessibilityLabel={tr('السرعة {0}', speed)} hitSlop={8}
                style={{ paddingHorizontal: 8, height: 24, borderRadius: 12, backgroundColor: speed !== 1 ? '#fff' : 'rgba(255,255,255,0.2)', justifyContent: 'center' }}>
                <T w="bold" size={12} color={speed !== 1 ? '#000' : '#fff'}>{speed}×</T>
              </Pressable>
              <Pressable onPress={toggleLoop} accessibilityRole="button" accessibilityLabel={loop ? tr('إيقاف التكرار') : tr('تكرار')} hitSlop={8}>
                <MaterialCommunityIcons name={loop ? 'repeat' : 'repeat-off'} size={21} color="#fff" />
              </Pressable>
              <Pressable onPress={fullscreen} accessibilityRole="button" accessibilityLabel={tr('ملء الشاشة')} hitSlop={8}>
                <Ionicons name="expand" size={20} color="#fff" />
              </Pressable>
            </View>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}
