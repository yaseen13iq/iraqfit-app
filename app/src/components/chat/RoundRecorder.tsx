// رسالة فيديو دائرية مثل تيليجرام: الكاميرا الأمامية بدائرة، تضغط تسجّل (حد أقصى 60 ثانية) وتضغط مرة ثانية ترسل
import React, { useEffect, useRef, useState } from 'react';
import { Linking, Pressable, View, useWindowDimensions } from 'react-native';
import { CameraView, useCameraPermissions, useMicrophonePermissions } from 'expo-camera';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle } from 'react-native-svg';
import { Modal } from '@/components/Modal';
import { Ionicons } from '@/components/Icon';
import { T } from '../ui';
import { colors, fmtDuration } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';

export const ROUND_MAX = 60;

export function RoundRecorder({ onClose, onDone }: { onClose: () => void; onDone: (uri: string, duration: number) => void }) {
  useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const S = Math.min(width - 56, 320);
  const cam = useRef<CameraView>(null);
  const [camPerm, askCam] = useCameraPermissions();
  const [micPerm, askMic] = useMicrophonePermissions();
  const [facing, setFacing] = useState<'front' | 'back'>('front');
  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef(0);
  const cancelled = useRef(false);
  const tick = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (camPerm && !camPerm.granted && camPerm.canAskAgain) askCam();
    if (micPerm && !micPerm.granted && micPerm.canAskAgain) askMic();
  }, [camPerm, micPerm]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (tick.current) clearInterval(tick.current); }, []);

  const start = async () => {
    if (!cam.current || recording || !ready) return;
    cancelled.current = false;
    setRecording(true); setElapsed(0); haptic.press();
    startedAt.current = Date.now();
    tick.current = setInterval(() => setElapsed((Date.now() - startedAt.current) / 1000), 100);
    try {
      const r = await cam.current.recordAsync({ maxDuration: ROUND_MAX });
      const dur = Math.max(1, Math.round((Date.now() - startedAt.current) / 1000));
      if (tick.current) { clearInterval(tick.current); tick.current = null; }
      setRecording(false);
      if (cancelled.current || !r?.uri) return;
      if (dur < 1) return;
      haptic.send();
      onDone(r.uri, Math.min(ROUND_MAX, dur));
    } catch {
      if (tick.current) { clearInterval(tick.current); tick.current = null; }
      setRecording(false);
      haptic.error();
    }
  };
  const stop = () => { try { cam.current?.stopRecording(); } catch {} };
  const cancel = () => {
    if (recording) { cancelled.current = true; stop(); }
    onClose();
  };

  const denied = (camPerm && !camPerm.granted && !camPerm.canAskAgain) || (micPerm && !micPerm.granted && !micPerm.canAskAgain);
  const granted = camPerm?.granted && micPerm?.granted;
  const R = S / 2 + 7, C = 2 * Math.PI * R;
  const p = Math.min(1, elapsed / ROUND_MAX);

  return (
    <Modal visible transparent animationType="fade" onRequestClose={cancel} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.88)', alignItems: 'center', justifyContent: 'center', paddingTop: insets.top, paddingBottom: insets.bottom }}>
        <T w="semibold" size={15} color="#fff" style={{ position: 'absolute', top: insets.top + 18 }}>
          {recording ? fmtDuration(elapsed) : tr('رسالة فيديو دائرية')}
        </T>

        <View style={{ width: S + 24, height: S + 24, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={S + 24} height={S + 24} style={{ position: 'absolute' }}>
            <Circle cx={(S + 24) / 2} cy={(S + 24) / 2} r={R} stroke="rgba(255,255,255,0.18)" strokeWidth={4} fill="none" />
            {recording ? <Circle cx={(S + 24) / 2} cy={(S + 24) / 2} r={R} stroke={colors.accent} strokeWidth={4} fill="none" strokeLinecap="round"
              strokeDasharray={`${C * p} ${C}`} transform={`rotate(-90 ${(S + 24) / 2} ${(S + 24) / 2})`} /> : null}
          </Svg>
          <View style={{ width: S, height: S, borderRadius: S / 2, overflow: 'hidden', backgroundColor: '#111' }}>
            {granted ? (
              <CameraView key={facing} ref={cam} style={{ flex: 1 }} facing={facing} mode="video" mirror={facing === 'front'} videoQuality="720p" onCameraReady={() => setReady(true)} />
            ) : (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 10 }}>
                <Ionicons name="videocam-off" size={36} color="#fff" />
                <T size={14} color="#E4E4E7" style={{ textAlign: 'center' }}>{denied ? tr('اسمح للتطبيق بالكاميرا والمايكروفون من الإعدادات') : tr('نحتاج الكاميرا والمايكروفون حتى تسجّل')}</T>
                {denied ? <Pressable onPress={() => Linking.openSettings()} accessibilityRole="button"><T w="semibold" size={14} color={colors.accent}>{tr('فتح الإعدادات')}</T></Pressable> : null}
              </View>
            )}
          </View>
        </View>

        <T size={13} color="rgba(255,255,255,0.7)" style={{ marginTop: 18 }}>
          {recording ? tr('اضغط الزر لما تخلص حتى ترسل') : tr('اضغط للتسجيل · حتى {0} ثانية', ROUND_MAX)}
        </T>

        <View style={{ position: 'absolute', bottom: insets.bottom + 30, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', direction: 'ltr' }}>
          <Pressable onPress={cancel} accessibilityRole="button" accessibilityLabel={tr('إلغاء')} hitSlop={10}
            style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>
          <Pressable onPress={recording ? stop : start} disabled={!granted || !ready} accessibilityRole="button" accessibilityLabel={recording ? tr('إرسال') : tr('بدء التسجيل')}
            style={({ pressed }) => ({ width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center', opacity: !granted || !ready ? 0.4 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] })}>
            {recording ? <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="arrow-up" size={28} color="#fff" /></View>
              : <View style={{ width: 60, height: 60, borderRadius: 30, backgroundColor: '#FF3B30' }} />}
          </Pressable>
          <Pressable onPress={() => { if (!recording) { haptic.select(); setReady(false); setFacing((f) => (f === 'front' ? 'back' : 'front')); } }} disabled={recording} accessibilityRole="button" accessibilityLabel={tr('تبديل الكاميرا')} hitSlop={10}
            style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.14)', alignItems: 'center', justifyContent: 'center', opacity: recording ? 0.35 : 1 }}>
            <Ionicons name="camera-reverse" size={24} color="#fff" />
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}
