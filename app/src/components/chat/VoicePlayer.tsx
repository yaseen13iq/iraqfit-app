/* eslint-disable react-hooks/refs -- React Compiler غير مفعّل؛ الـrefs تُقرأ فقط داخل معالجات اللمس (PanResponder) وقيم Animated، وهذا هو النمط الصحيح لـ RN */
// مشغّل البصمة: تشغيل، تقديم بالسحب على الموجة، وتسريع ×1 ×1.5 ×2
import React, { useMemo, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, Pressable, View } from 'react-native';
import { Ionicons } from '@/components/Icon';
import { useAudioPlayer, useAudioPlayerStatus, setAudioModeAsync } from 'expo-audio';
import { T } from '../ui';
import { colors, fmtDuration } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { api } from '@/lib/api';
import { notice } from '@/lib/confirm';
import { haptic } from '@/lib/haptics';

const RATES = [1, 1.5, 2];
let current: { pause: () => void } | null = null; // بصمة وحدة تشتغل بنفس الوقت

export function waveFor(seed: string, n = 34) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5;
    const r = ((h >>> 0) % 1000) / 1000;
    const env = 0.55 + 0.45 * Math.sin((i / n) * Math.PI);
    out.push(Math.max(0.12, Math.min(1, r * env + 0.1)));
  }
  return out;
}

export function Wave({ bars, progress, fg, bg, height = 26 }: { bars: number[]; progress: number; fg: string; bg: string; height?: number }) {
  useTheme();
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, height, direction: 'ltr' }}>
      {bars.map((v, i) => (
        <View key={i} style={{ flex: 1, height: Math.max(3, v * height), borderRadius: 2, backgroundColor: (i + 0.5) / bars.length <= progress ? fg : bg }} />
      ))}
    </View>
  );
}

export function VoicePlayer({ id, url, duration, mine, transcript: saved, canTranscribe = true }: { id: string; url?: string; duration?: number; mine: boolean; transcript?: string; canTranscribe?: boolean }) {
  useTheme();
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [loaded, setLoaded] = useState(false);
  const [rate, setRate] = useState(1);
  // تحويل البصمة لنص: مرة وحدة وتنحفظ
  const [text, setText] = useState<string | null>(saved ?? null);
  const [busy, setBusy] = useState(false);
  const transcribe = async () => {
    if (busy) return;
    if (text !== null) { setText(null); return; }
    setBusy(true); haptic.tap();
    try {
      const r = await api<{ text: string }>(`/messages/${id}/transcribe`, { method: 'POST' });
      setText(r.text || '');
      haptic.success();
    } catch (e: any) { haptic.error(); notice(tr('تعذّر التحويل لنص'), e?.message || tr('حاول مرة أخرى')); } finally { setBusy(false); }
  };
  const width = useRef(1);
  const bars = useMemo(() => waveFor(id), [id]);
  const total = status.duration || duration || 0;
  const progress = total ? Math.min(1, (status.currentTime || 0) / total) : 0;

  const ensure = () => {
    if (!url) return false;
    if (!loaded) { player.replace({ uri: url }); setLoaded(true); }
    return true;
  };
  const toggle = async () => {
    if (!ensure()) return;
    if (status.playing) { player.pause(); return; }
    if (current && current.pause !== player.pause) { try { current.pause(); } catch {} }
    current = { pause: () => player.pause() };
    if (status.didJustFinish || (total && status.currentTime >= total - 0.2)) player.seekTo(0);
    await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    player.setPlaybackRate(rate);
    player.play();
  };
  const cycleRate = () => {
    const next = RATES[(RATES.indexOf(rate) + 1) % RATES.length];
    setRate(next);
    try { player.setPlaybackRate(next); } catch {}
  };
  // السحب على الموجة يقدّم البصمة
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 4,
    onPanResponderTerminationRequest: () => false,
    onPanResponderRelease: (e) => {
      if (!ensure() || !total) return;
      const x = Math.max(0, Math.min(1, e.nativeEvent.locationX / width.current));
      player.seekTo(x * total);
    }
  }), [total, loaded, url]); // eslint-disable-line react-hooks/exhaustive-deps

  const fg = mine ? '#FFFFFF' : colors.accent;
  const bg = mine ? 'rgba(255,255,255,0.38)' : colors.accent + '40';
  const showTime = status.playing || (status.currentTime && status.currentTime < total) ? status.currentTime : total;
  return (
    <View style={{ width: 236, gap: 8 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, direction: 'ltr' }}>
      <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={status.playing ? tr('إيقاف الرسالة الصوتية') : tr('تشغيل الرسالة الصوتية')}
        style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, backgroundColor: mine ? '#FFFFFF' : colors.accent, alignItems: 'center', justifyContent: 'center', transform: [{ scale: pressed ? 0.94 : 1 }] })}>
        <Ionicons name={status.playing ? 'pause' : 'play'} size={20} color={mine ? colors.accent : '#fff'} style={{ marginLeft: status.playing ? 0 : 2 }} />
      </Pressable>
      <View style={{ flex: 1, gap: 4 }}>
        <View {...pan.panHandlers} onLayout={(e) => { width.current = e.nativeEvent.layout.width || 1; }}>
          <Wave bars={bars} progress={progress} fg={fg} bg={bg} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T size={11} color={mine ? 'rgba(255,255,255,0.85)' : colors.muted}>{fmtDuration(showTime || 0)}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
          {canTranscribe && !id.startsWith('tmp-') ? (
            <Pressable onPress={transcribe} hitSlop={8} accessibilityRole="button" accessibilityLabel={text !== null ? tr('إخفاء النص') : tr('تحويل لنص')}
              style={{ height: 20, minWidth: 28, paddingHorizontal: 6, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: text !== null ? (mine ? 'rgba(255,255,255,0.32)' : colors.accent + '30') : mine ? 'rgba(255,255,255,0.18)' : colors.accentSoft }}>
              {busy ? <ActivityIndicator size="small" color={mine ? '#fff' : colors.accent} style={{ transform: [{ scale: 0.7 }] }} /> : <T w="bold" size={11} color={mine ? '#fff' : colors.accent}>Aa</T>}
            </Pressable>
          ) : null}
          {status.playing || rate !== 1 ? (
            <Pressable onPress={cycleRate} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('السرعة {0}x', rate)}
              style={{ paddingHorizontal: 7, paddingVertical: 1, borderRadius: 999, backgroundColor: mine ? 'rgba(255,255,255,0.22)' : colors.accentSoft }}>
              <T w="bold" size={11} color={mine ? '#fff' : colors.accent}>{rate}x</T>
            </Pressable>
          ) : null}
          </View>
        </View>
      </View>
    </View>
    {text !== null ? (
      <T size={14} color={mine ? '#fff' : colors.text} selectable style={{ lineHeight: 21 }}>{text || tr('ما انسمع كلام واضح بالرسالة.')}</T>
    ) : null}
    </View>
  );
}
