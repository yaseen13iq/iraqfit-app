// شاشة المكالمة: صوت وصورة، كتم، كاميرا، قلب الكاميرا، السماعة
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { createAudioPlayer, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { T, Avatar } from '@/components/ui';
import { Press } from '@/components/Press';
import { Glass, hasLiquidGlass } from '@/components/Glass';
import { VideoStream } from '@/components/VideoStream';
import { api, type Call } from '@/lib/api';
import { realtime } from '@/lib/realtime';
import { useSession } from '@/lib/session';
import { CallSession, type CallState } from '@/lib/rtc/session';
import { audio } from '@/lib/rtc/webrtc';
import { colors, fmtDuration, dir } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { StatusBar } from 'expo-status-bar';
import { tr } from '@/lib/i18n';

const ENDED = (): Record<string, string> => ({ ended: tr('انتهت المكالمة'), declined: tr('المكالمة مرفوضة'), missed: tr('لم يُجب أحد'), cancelled: tr('أُلغيت المكالمة') });

function Ctl({ icon, label, on = true, danger, onPress, big, hangup }: { icon: any; label: string; on?: boolean; danger?: boolean; onPress: () => void; big?: boolean; hangup?: boolean }) {
  useTheme();
  const size = big ? 72 : 58;
  return (
    <View style={{ alignItems: 'center', gap: 6, width: 76 }}>
      <Press onPress={onPress} haptic={danger ? 'medium' : 'light'} scale={0.9} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: on }}
        style={{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
          backgroundColor: danger ? '#FF3B30' : on ? 'rgba(255,255,255,0.18)' : '#fff', borderWidth: danger || !on ? 0 : 0.5, borderColor: 'rgba(255,255,255,0.25)' }}>
        <Ionicons name={icon} size={big ? 32 : 26} color={danger || on ? '#fff' : '#111114'} style={hangup ? { transform: [{ rotate: '135deg' }] } : undefined} />
      </Press>
      <T size={12} color="#D4D4D8" numberOfLines={1}>{label}</T>
    </View>
  );
}

export default function CallScreen() {
  useTheme();
  const { id, kind: kindParam, name } = useLocalSearchParams<{ id: string; kind?: string; name?: string }>();
  const { me } = useSession();
  const insets = useSafeAreaInsets();
  const isCoach = me?.role === 'coach';
  const [call, setCall] = useState<Call | null>(null);
  const [rtc, setRtc] = useState<CallState | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [error, setError] = useState<string | null>(null);
  const [swap, setSwap] = useState(false);
  const session = useRef<CallSession | null>(null);
  const [sess, setSess] = useState<CallSession | null>(null);
  const callRef = useRef<Call | null>(null);
  const closing = useRef(false);
  const video = (call?.kind || kindParam) !== 'audio';
  const status = call?.status || 'ringing';
  const peer = isCoach ? String(call?.memberName || name || tr('المشترك')) : me?.coach?.name || tr('المدرب');
  const peerAvatar = isCoach ? call?.avatarUrl || null : me?.coach?.avatarUrl;
  // مين بدأ المكالمة؟ (المدرب أو المشترك). المدرب يبقى دائماً هو اللي يرسل عرض WebRTC
  const initiator = (call?.caller || 'coach') === (isCoach ? 'coach' : 'member');
  const started = useRef(false);
  const [chrome, setChrome] = useState(true);
  const [fade] = useState(() => new Animated.Value(1));
  const hideT = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [q, setQ] = useState<{ level: 1 | 2 | 3 | 4; rtt: number | null; loss: number; height: number | null; fps: number | null } | null>(null);
  // صوت الكتم وإلغاء الكتم (مشغّل يبقي جلسة الصوت فعّالة حتى ما يقطع صوت المكالمة)
  const tones = useRef<{ on: AudioPlayer; off: AudioPlayer } | null>(null);
  const tone = useCallback((muted: boolean) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    try {
      if (!tones.current) tones.current = { on: createAudioPlayer(require('../../../assets/sounds/mute_on.wav'), { keepAudioSessionActive: true }), off: createAudioPlayer(require('../../../assets/sounds/mute_off.wav'), { keepAudioSessionActive: true }) };
      const p = muted ? tones.current.on : tones.current.off;
      p.volume = 0.8;
      p.seekTo(0).then(() => p.play()).catch(() => p.play());
    } catch {}
  }, []);
  useEffect(() => () => { setTimeout(() => { try { tones.current?.on.release(); tones.current?.off.release(); } catch {} }, 1500); }, []);

  const close = useCallback((delay = 1200) => {
    if (closing.current) return;
    closing.current = true;
    session.current?.close();
    setTimeout(() => (router.canGoBack() ? router.back() : router.replace(isCoach ? '/coach' : '/member')), delay);
  }, [isCoach]);

  const ensureSession = useCallback((c: Call) => {
    if (session.current) return session.current;
    const s = new CallSession(c.id, isCoach ? 'caller' : 'callee', c.kind !== 'audio', isCoach ? c.memberId : me?.id || '');
    session.current = s;
    setSess(s);
    s.subscribe(setRtc);
    return s;
  }, [isCoach, me?.id]);

  const begin = useCallback((c: Call) => {
    if (started.current) return;
    started.current = true;
    ensureSession(c).start().catch(() => {});
  }, [ensureSession]);

  const update = useCallback((c: Call) => {
    callRef.current = c;
    setCall(c);
    if (c.status === 'answered') {
      audio.ringback(false); audio.ringtone(false);
      // المشترك اللي اتصل: يبدأ الربط بعد ما المدرب يرد
      begin(c);
    }
    if (!['ringing', 'answered'].includes(c.status)) close(1500);
  }, [close, begin]);

  useEffect(() => {
    let alive = true;
    api<Call>(`/calls/${id}`).then(async (c) => {
      if (!alive) return;
      update(c);
      if (!['ringing', 'answered'].includes(c.status)) return;
      const s = ensureSession(c);
      const iCalled = (c.caller || 'coach') === (isCoach ? 'coach' : 'member');
      if (c.status === 'answered') begin(c);
      else if (iCalled) {
        // أنا المتصل: نغمة انتظار مثل شبكة الاتصالات
        audio.ringback(true);
        // المدرب يجهز الاتصال من البداية وينتظر رد المشترك، والمشترك يجهز الكاميرا بس
        if (isCoach) begin(c); else if (c.kind !== 'audio') s.preview().catch(() => {});
      } else {
        // مكالمة واردة: رنّة الجهاز
        audio.ringtone(true);
        if (c.kind !== 'audio') s.preview().catch(() => {});
      }
    }).catch((e) => { setError(e.message); close(2000); });
    const off = realtime.on((ev) => { if (ev.type === 'call.update' && ev.call.id === id) update(ev.call); });
    const t = setInterval(() => {
      const c = callRef.current;
      setNow(Date.now());
      if (c && c.status === 'ringing' && Date.now() - c.createdAt > 46000) {
        update({ ...c, status: 'missed' });
        if ((c.caller || 'coach') === (isCoach ? 'coach' : 'member')) api(`/calls/${id}/end`, { method: 'POST' }).catch(() => {});
      }
    }, 1000);
    return () => { alive = false; off(); clearInterval(t); session.current?.close(); };
  }, [id, isCoach, update, ensureSession, close, begin]);

  // إذا الاتصال انقطع نهائياً ننهي المكالمة
  useEffect(() => {
    if (rtc?.status === 'failed' && callRef.current?.status === 'answered') {
      api(`/calls/${id}/end`, { method: 'POST' }).catch(() => {});
      close(1800);
    }
  }, [rtc?.status, id, close]);

  const answer = async () => {
    audio.ringtone(false);
    try {
      const c = await api<Call>(`/calls/${id}/answer`, { method: 'POST' });
      update(c);
      begin(c);
    } catch (e: any) { setError(e.message); close(); }
  };
  const hangup = async (action: 'decline' | 'end') => {
    audio.ringtone(false); audio.ringback(false);
    try { update(await api<Call>(`/calls/${id}/${action}`, { method: 'POST' })); } catch { close(600); }
    close(700);
  };

  const s = sess;
  const connected = status === 'answered' && rtc?.status === 'connected';

  // بمكالمة الفيديو: ضغطة على الشاشة تخفي/تظهر الأزرار، وتختفي لوحدها بعد 4 ثواني
  const canHide = video && connected;
  const showChrome = chrome || !canHide;
  useEffect(() => { Animated.timing(fade, { toValue: showChrome ? 1 : 0, duration: 200, useNativeDriver: true }).start(); }, [showChrome, fade]);
  useEffect(() => {
    if (!canHide || !chrome) return;
    hideT.current = setTimeout(() => setChrome(false), 4000);
    return () => { if (hideT.current) clearTimeout(hideT.current); };
  }, [canHide, chrome]);
  useEffect(() => {
    if (!connected || !sess) return;
    const t = setInterval(() => { sess.quality().then((x) => { if (x) setQ(x); }); }, 2000);
    return () => clearInterval(t);
  }, [connected, sess]);
  const QL = [tr('ضعيف'), tr('متوسط'), tr('جيد'), tr('ممتاز')];
  const QC = ['#FF453A', '#FFD60A', '#30D158', '#30D158'];
  const elapsed = call?.answeredAt && status === 'answered' ? (now - call.answeredAt) / 1000 : 0;
  const statusText = error ? error
    : rtc?.status === 'failed' && rtc.error ? rtc.error
    : status === 'ringing' ? (initiator ? tr('يرن…') : video ? tr('مكالمة فيديو واردة') : tr('مكالمة صوتية واردة'))
    : status === 'answered' ? (rtc?.status === 'connected' ? fmtDuration(elapsed) : rtc?.status === 'reconnecting' ? tr('إعادة الاتصال…') : tr('جارٍ الربط…'))
    : ENDED()[status] || '';

  const showRemoteVideo = !!(video && connected && rtc?.remote && rtc.peerCam);
  const showLocalBig = !!(video && !connected && rtc?.local && rtc.cam);
  const big = swap ? rtc?.local : rtc?.remote;
  const small = swap ? rtc?.remote : rtc?.local;

  return (
    <View style={{ flex: 1, backgroundColor: colors.night }}>
      <StatusBar style="light" />
      {/* الخلفية: صورة الطرف الثاني، أو كاميرتي قبل الربط */}
      {showRemoteVideo ? <VideoStream stream={big} muted={swap} mirror={swap && rtc?.front} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} /> : null}
      {showLocalBig ? <VideoStream stream={rtc!.local} muted mirror={rtc!.front} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, opacity: 0.55 }} /> : null}
      {/* صوت الطرف الثاني بالمكالمة الصوتية أو لما كاميرته مطفأة (على الويب يحتاج عنصر للتشغيل) */}
      {connected && rtc?.remote && !showRemoteVideo ? <VideoStream stream={rtc.remote} style={{ width: 1, height: 1, opacity: 0, position: 'absolute' }} /> : null}

      {canHide ? <Pressable style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }} onPress={() => setChrome((v) => !v)} accessibilityLabel={showChrome ? tr('إخفاء الأزرار') : tr('إظهار الأزرار')} /> : null}
      <View pointerEvents="box-none" style={{ flex: 1, paddingTop: insets.top + 24, paddingBottom: insets.bottom + 28, alignItems: 'center' }}>
        <Animated.View pointerEvents={showChrome ? 'box-none' : 'none'} style={{ opacity: fade, alignItems: 'center' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.25)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
          <Ionicons name="lock-closed" size={12} color="#A1A1AA" />
          <T size={13} color="#D4D4D8">{tr('{0} · عراق فيت', video ? tr('مكالمة فيديو') : tr('مكالمة صوتية'))}</T>
        </View>
        {connected && q ? (
          <View accessibilityLabel={tr('جودة الاتصال: {0}', QL[q.level - 1])} style={{ marginTop: 8, flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: 'rgba(0,0,0,0.35)', borderRadius: 999, paddingHorizontal: 11, paddingVertical: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 12, direction: 'ltr' }}>
              {[1, 2, 3, 4].map((b) => <View key={b} style={{ width: 3, height: 3 + b * 2.2, borderRadius: 1, backgroundColor: b <= q.level ? QC[q.level - 1] : 'rgba(255,255,255,0.25)' }} />)}
            </View>
            <T size={12} w="semibold" color="#F4F4F5">{QL[q.level - 1]}</T>
            {video && q.height ? <T size={12} color="#A1A1AA" style={{ writingDirection: 'ltr' }}>{`${q.height}p${q.fps ? ' · ' + q.fps + 'fps' : ''}`}</T> : null}
            {q.rtt != null ? <T size={12} color="#A1A1AA" style={{ writingDirection: 'ltr' }}>{`${q.rtt}ms`}</T> : null}
          </View>
        ) : null}

        {!showRemoteVideo ? (
          <View style={{ marginTop: 56, alignItems: 'center', gap: 14 }}>
            <View style={{ padding: 8, borderRadius: 90, borderWidth: 2, borderColor: status === 'ringing' ? 'rgba(129,140,248,0.6)' : 'transparent' }}>
              <Avatar name={peer} uri={peerAvatar} size={128} bg={colors.accent} color="#fff" />
            </View>
            <T w="bold" size={30} color="#fff">{peer}</T>
            <T size={16} color={connected ? colors.online : '#D4D4D8'} accessibilityLiveRegion="polite">{statusText}</T>
            {connected && video && !rtc?.peerCam ? <T size={13} color="#A1A1AA">{tr('الكاميرا مطفأة لدى {0}', isCoach ? tr('المشترك') : tr('المدرب'))}</T> : null}
            {connected && rtc && !rtc.peerMic ? <T size={13} color="#A1A1AA">{tr('الميكروفون مكتوم لدى {0}', isCoach ? tr('المشترك') : tr('المدرب'))}</T> : null}
          </View>
        ) : (
          <View style={{ marginTop: 14, alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 16, paddingHorizontal: 14, paddingVertical: 6 }}>
            <T w="semibold" size={17} color="#fff">{peer}</T>
            <T size={13} color="#E4E4E7">{statusText}{rtc && !rtc.peerMic ? tr(' · الميكروفون مكتوم') : ''}</T>
          </View>
        )}
        </Animated.View>

        {/* صورتي الصغيرة */}
        {video && connected && small && (swap || rtc?.cam) ? (
          <Pressable onPress={() => setSwap((v) => !v)} accessibilityRole="button" accessibilityLabel={tr('تبديل الصورة')}
            style={{ position: 'absolute', top: insets.top + 70, ...dir.end(16), width: 108, height: 152, borderRadius: 18, overflow: 'hidden', borderWidth: 2, borderColor: 'rgba(255,255,255,0.35)' }}>
            <VideoStream stream={small} muted={!swap} mirror={!swap && rtc?.front} style={{ flex: 1 }} />
          </Pressable>
        ) : null}

        <Animated.View pointerEvents={showChrome ? 'box-none' : 'none'} style={{ marginTop: 'auto', width: '100%', paddingHorizontal: 18, gap: 22, opacity: fade }}>
          {status === 'ringing' && !initiator ? (
            <View style={{ flexDirection: 'row', justifyContent: 'space-around' }}>
              <Ctl icon="call" hangup label={tr('رفض')} danger big onPress={() => hangup('decline')} />
              <View style={{ alignItems: 'center', gap: 6, width: 76 }}>
                <Pressable onPress={answer} accessibilityRole="button" accessibilityLabel={tr('رد')}
                  style={({ pressed }) => ({ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
                  <Ionicons name={video ? 'videocam' : 'call'} size={32} color="#fff" />
                </Pressable>
                <T size={12} color="#D4D4D8">{tr('رد')}</T>
              </View>
            </View>
          ) : ['ringing', 'answered'].includes(status) && s ? (
            <>
              <Glass fallback="blur" tint="rgba(20,20,24,0.35)" style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, backgroundColor: hasLiquidGlass() ? undefined : 'rgba(0,0,0,0.35)', borderRadius: 30, paddingVertical: 14 }}>
                <Ctl icon={rtc?.mic ? 'mic' : 'mic-off'} label={rtc?.mic ? tr('الميكروفون') : tr('مكتوم')} on={!!rtc?.mic} onPress={() => { tone(!!rtc?.mic); s.toggleMic(); }} />
                {video ? <Ctl icon={rtc?.cam ? 'videocam' : 'videocam-off'} label={rtc?.cam ? tr('الكاميرا') : tr('مطفأة')} on={!!rtc?.cam} onPress={() => s.toggleCam()} /> : null}
                {video ? <Ctl icon="camera-reverse" label={tr('تبديل')} onPress={() => s.flipCamera()} /> : null}
                <Ctl icon={rtc?.speaker ? 'volume-high' : 'volume-low'} label={rtc?.speaker ? tr('سماعة خارجية') : tr('السماعة')} on={!rtc?.speaker} onPress={() => s.toggleSpeaker()} />
              </Glass>
              <View style={{ alignItems: 'center' }}>
                <Ctl icon="call" hangup label={status === 'ringing' ? tr('إلغاء') : tr('إنهاء')} danger big onPress={() => hangup('end')} />
              </View>
            </>
          ) : null}
        </Animated.View>
      </View>
    </View>
  );
}
