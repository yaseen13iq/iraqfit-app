/* eslint-disable react-hooks/refs, react-hooks/purity -- React Compiler غير مفعّل؛ الـrefs تُقرأ فقط داخل معالجات اللمس (PanResponder) وقيم Animated، وهذا هو النمط الصحيح لـ RN */
// شريط الكتابة مثل تيليجرام: الإرفاق يسار، الكتابة بالنص، والمايك/الإرسال يمين
// البصمة: ضغطة مطولة تسجّل، تترك ترسل، تسحب لليسار تلغي، تسحب لفوق تقفل (إيقاف واستئناف وسماع قبل الإرسال)
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, PanResponder, Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@/components/Icon';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as Location from 'expo-location';
import { useAudioRecorder, RecordingPresets, AudioModule, setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { T, inputStyle } from '../ui';
import { colors, fmtDuration, chev } from '@/lib/theme';
import type { Message, FeatureKey, FeatureState } from '@/lib/api';
import type { Outgoing } from '@/lib/useChat';
import { kindLabel } from '../MessageCards';
import { ExercisePicker } from '../ExercisePicker';
import { notice, confirm } from '@/lib/confirm';
import { useFeatures, visible as fVisible, allow } from '@/lib/features';
import { StickerSheet } from './Stickers';
import { Press } from '../Press';
import { AttachSheet, MAX_MEDIA_MB, type PickedMedia } from './AttachSheet';
import { Wave } from './VoicePlayer';
import { Glass, hasLiquidGlass } from '../Glass';
import { useTheme } from '@/lib/appearance';
import { tr, isRTL } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';
import { cacheGet, cacheSet } from '@/lib/cache';
import { RoundRecorder } from './RoundRecorder';

const CANCEL_X = -110;
const LOCK_Y = -80;
type RecState = 'idle' | 'holding' | 'locked' | 'paused' | 'preview';
const tap = (strong?: boolean) => (strong ? haptic.press() : haptic.tap());

function IconBtn({ icon, label, onPress, color = colors.muted, size = 26 }: { icon: any; label: string; onPress: () => void; color?: string; size?: number }) {
  useTheme();
  return (
    <Press onPress={onPress} scale={0.86} haptic="light" accessibilityRole="button" accessibilityLabel={label} hitSlop={6}
      style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name={icon} size={size} color={color} />
    </Press>
  );
}

export function Composer({ draftKey, mode, onSend, onTyping, replyTo, onCancelReply, disabled, disabledText, extraTop, editing, onCancelEdit, onSaveEdit, inputRef, inTabs, fillRef }: {
  inTabs?: boolean;
  // يسمح لشاشة المحادثة تحط نص بالحقل (مثلاً مسودة رد من مدار) والمدرب يعدّله قبل الإرسال
  fillRef?: React.MutableRefObject<((t: string) => void) | null>;
  draftKey?: string; mode: 'member' | 'coach'; onSend: (o: Outgoing) => Promise<any>; onTyping: () => void; replyTo: Message | null; onCancelReply: () => void; disabled?: boolean; disabledText?: string; extraTop?: React.ReactNode;
  editing: Message | null; onCancelEdit: () => void; onSaveEdit: (m: Message, body: string) => Promise<any>; inputRef?: React.RefObject<React.ComponentRef<typeof TextInput> | null>;
}) {
  useTheme();
  // داخل تبويب أصلي: الشاشة نفسها تحسب مسافة الشريط السفلي، فما نضيف مسافة ثانية
  const rawInsets = useSafeAreaInsets();
  const insets = inTabs ? { ...rawInsets, bottom: 0 } : rawInsets;
  // المسودة: اللي تكتبه يبقى محفوظ إذا طلعت من المحادثة ورجعت
  const [text, setTextState] = useState(() => (draftKey && cacheGet<string>(draftKey)) || '');
  const setText = (v: string) => { setTextState(v); if (draftKey) cacheSet(draftKey, v); };
  useEffect(() => {
    if (!fillRef) return;
    fillRef.current = (t: string) => { setTextState(t); if (draftKey) cacheSet(draftKey, t); setTimeout(() => inputRef?.current?.focus(), 250); };
    return () => { fillRef.current = null; };
  }, [fillRef, draftKey, inputRef]);
  const [attach, setAttach] = useState(false);
  const [stickers, setStickers] = useState(false);
  const [picker, setPicker] = useState(false);
  const [locating, setLocating] = useState(false);
  const [editText, setEditText] = useState<{ id: string; text: string } | null>(null);
  const editValue = editing ? (editText && editText.id === editing.id ? editText.text : editing.body) : '';
  const hasText = !!text.trim();
  // ميزات تتحكم بيها لوحة التحكم (للمشترك بس)
  const feature = useFeatures();
  const fm = (k: FeatureKey): FeatureState => (mode === 'member' ? feature(k) : { on: true });
  const micHidden = !!fm('voice').hidden;

  // ---------- البصمة ----------
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000, isMeteringEnabled: true });
  const [rs, setRs] = useState<RecState>('idle');
  const rsRef = useRef<RecState>('idle');
  const setRec = (s: RecState) => { rsRef.current = s; setRs(s); };
  // مدة التسجيل ومستوى الصوت (للموجة)
  const [meter, setMeter] = useState<{ dur: number; levels: number[] }>({ dur: 0, levels: [] });
  const durRef = useRef(0);
  const [previewUri, setPreviewUri] = useState<string | null>(null);
  const [previewDur, setPreviewDur] = useState(0);
  const [hint, setHint] = useState(false);
  const drag = useRef(new Animated.ValueXY({ x: 0, y: 0 })).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const swap = useRef(new Animated.Value(0)).current;
  const pressedAt = useRef(0);
  const started = useRef(false);
  const cancelled = useRef(false);
  const locked = useRef(false);

  // الإرسال يظهر مكان المايك بحركة ناعمة
  useEffect(() => { Animated.spring(swap, { toValue: hasText || editing || micHidden ? 1 : 0, useNativeDriver: true, damping: 16, stiffness: 260 }).start(); }, [hasText, editing, micHidden, swap]);

  useEffect(() => {
    if (rs !== 'holding' && rs !== 'locked') return;
    const t = setInterval(() => {
      let st: any = null;
      try { st = recorder.getStatus(); } catch {}
      if (!st || !st.isRecording) return;
      const dur = (st.durationMillis || 0) / 1000;
      durRef.current = dur;
      const v = st.metering === undefined || st.metering === null ? 0.15 + Math.random() * 0.2 : Math.max(0.08, Math.min(1, (st.metering + 55) / 50));
      setMeter((m) => ({ dur, levels: m.levels.length > 600 ? [...m.levels.slice(-500), v] : [...m.levels, v] }));
    }, 100);
    return () => clearInterval(t);
  }, [rs, recorder]);

  useEffect(() => {
    if (rs === 'idle' || rs === 'preview') { pulse.stopAnimation(); pulse.setValue(0); return; }
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(pulse, { toValue: 1, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(pulse, { toValue: 0, duration: 650, easing: Easing.inOut(Easing.quad), useNativeDriver: true })
    ]));
    loop.start();
    return () => loop.stop();
  }, [rs, pulse]);

  const startRecording = async () => {
    if (!fm('voice').on) { setRec('idle'); allow(fm('voice')); return false; }
    const p = await AudioModule.getRecordingPermissionsAsync().catch(() => null);
    if (!p || !p.granted) {
      const r = await AudioModule.requestRecordingPermissionsAsync().catch(() => null);
      if (!r || !r.granted) notice(tr('الصلاحية مطلوبة'), tr('فعّل الميكروفون للتطبيق من الإعدادات لتسجيل رسالة صوتية'));
      setRec('idle');
      return false;
    }
    if (cancelled.current || rsRef.current === 'idle') return false;
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true }).catch(() => {});
    durRef.current = 0;
    setMeter({ dur: 0, levels: [] });
    await recorder.prepareToRecordAsync();
    recorder.record();
    started.current = true;
    tap(true);
    return true;
  };

  const finish = async (action: 'send' | 'cancel' | 'preview') => {
    let dur = durRef.current;
    try { const st: any = recorder.getStatus(); if (st && st.durationMillis) dur = st.durationMillis / 1000; } catch {}
    const wasStarted = started.current;
    started.current = false;
    drag.setValue({ x: 0, y: 0 });
    if (wasStarted) { try { await recorder.stop(); } catch {} }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    if (action === 'cancel' || !wasStarted || !recorder.uri) {
      if (action === 'cancel' && wasStarted) haptic.error();
      setRec('idle'); setPreviewUri(null);
      return;
    }
    if (action === 'preview') { setPreviewUri(recorder.uri); setPreviewDur(dur); setRec('preview'); return; }
    if (dur < 0.7) { setRec('idle'); setHint(true); setTimeout(() => setHint(false), 2200); return; }
    sendVoice(recorder.uri, dur);
    setRec('idle');
  };

  const sendVoice = (uri: string, dur: number) => {
    haptic.select();
    onSend({ kind: 'audio', uri, contentType: Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4', duration: dur, replyTo: replyTo?.id }).catch((e) => notice(tr('تعذّر الإرسال'), e.message));
    onCancelReply();
  };

  const fns = useRef({ finish, startRecording });
  useEffect(() => { fns.current = { finish, startRecording }; });
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: () => {
      pressedAt.current = Date.now();
      cancelled.current = false; locked.current = false;
      drag.setValue({ x: 0, y: 0 });
      setRec('holding');
      fns.current.startRecording();
    },
    onPanResponderMove: (_, g) => {
      if (rsRef.current !== 'holding' || cancelled.current || locked.current) return;
      const x = Math.min(0, g.dx), y = Math.min(0, g.dy);
      // نتحرك باتجاه واحد بنفس الوقت مثل تيليجرام
      if (Math.abs(x) > Math.abs(y)) drag.setValue({ x, y: 0 }); else drag.setValue({ x: 0, y });
      if (x < CANCEL_X) { cancelled.current = true; fns.current.finish('cancel'); }
      else if (y < LOCK_Y) { locked.current = true; drag.setValue({ x: 0, y: 0 }); tap(); setRec('locked'); }
    },
    onPanResponderRelease: () => {
      if (locked.current || cancelled.current) return;
      if (Date.now() - pressedAt.current < 280 && !started.current) {
        cancelled.current = true; setRec('idle');
        setHint(true); setTimeout(() => setHint(false), 2200);
        return;
      }
      fns.current.finish('send');
    },
    onPanResponderTerminate: () => { if (!locked.current) fns.current.finish('cancel'); }
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const pauseResume = () => {
    if (rs === 'locked') { try { recorder.pause(); } catch {} tap(); setRec('paused'); }
    else if (rs === 'paused') { try { recorder.record(); } catch {} tap(); setRec('locked'); }
  };

  // ---------- رسالة فيديو دائرية ----------
  const [round, setRound] = useState(false);
  const sendRound = (uri: string, duration: number) => {
    setRound(false);
    onSend({ kind: 'video', uri, contentType: /\.mov$/i.test(uri) ? 'video/quicktime' : 'video/mp4', duration, width: 1, height: 1, round: true, replyTo: replyTo?.id }).catch((e) => notice(tr('تعذّر الإرسال'), e.message));
    onCancelReply();
  };

  // ---------- المرفقات ----------
  const sendMedia = (items: PickedMedia[]) => {
    if (!allow(fm('media'))) return;
    for (const a of items) {
      if (a.size && a.size > MAX_MEDIA_MB * 1024 * 1024) { notice(tr('الملف كبير'), tr('الحد الأقصى {0} ميغابايت للملف الواحد', MAX_MEDIA_MB)); continue; }
      onSend({ kind: a.type, uri: a.uri, contentType: a.mimeType || (a.type === 'video' ? 'video/mp4' : 'image/jpeg'), width: a.width, height: a.height, duration: a.duration, replyTo: replyTo?.id, name: a.name }).catch((e) => notice(tr('تعذّر الإرسال'), e.message));
    }
    onCancelReply();
  };
  const pickFile = async () => {
    if (!allow(fm('files'))) return;
    const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    onSend({ kind: 'file', uri: a.uri, contentType: 'application/pdf', name: a.name, body: a.name.replace(/\.pdf$/i, ''), replyTo: replyTo?.id }).catch((e) => notice(tr('تعذّر الإرسال'), e.message));
    onCancelReply();
  };
  const sendLocation = async () => {
    const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
    if (!perm || !perm.granted) { notice(tr('الصلاحية مطلوبة'), tr('فعّل خدمة الموقع للتطبيق من الإعدادات لإرسال موقعك')); return; }
    setLocating(true);
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      let label = '';
      if (Platform.OS !== 'web') {
        const g = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }).catch(() => []);
        const a = g && g[0];
        if (a) label = [a.district || a.street || a.name, a.city || a.subregion].filter(Boolean).join(tr('، '));
      }
      setLocating(false);
      if (!(await confirm(tr('إرسال موقعك الحالي؟'), label || tr('سيُرسل موقعك في المحادثة.'), tr('إرسال')))) return;
      await onSend({ kind: 'location', lat: pos.coords.latitude, lng: pos.coords.longitude, label: label || tr('موقعي الحالي'), replyTo: replyTo?.id });
      onCancelReply();
    } catch (e: any) {
      notice(tr('تعذّر تحديد موقعك'), e?.message || tr('حاول مرة أخرى'));
    } finally { setLocating(false); }
  };

  const sendText = () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    onCancelReply();
    haptic.send();
    onSend({ kind: 'text', body, replyTo: replyTo?.id }).catch(() => {});
  };
  const saveEdit = async () => {
    if (!editing) return;
    const body = editValue.trim();
    if (!body || body === editing.body) { onCancelEdit(); setEditText(null); return; }
    try { await onSaveEdit(editing, body); onCancelEdit(); setEditText(null); } catch (e: any) { notice(tr('تعذّر التعديل'), e.message); }
  };

  if (disabled) {
    return (
      <View style={{ padding: 16, paddingBottom: 16 + insets.bottom, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.line, alignItems: 'center' }}>
        <T size={14} color={colors.muted} style={{ textAlign: 'center' }}>{disabledText}</T>
      </View>
    );
  }

  const elapsed = meter.dur;
  const lv = meter.levels;
  const liveBars = Array.from({ length: 30 }, (_, i) => lv[lv.length - 30 + i] ?? 0.1);
  const topBar = editing ? (
    <Bar icon="pencil" title={tr('تعديل الرسالة')} body={editing.body} onClose={() => { onCancelEdit(); setEditText(null); }} />
  ) : replyTo ? (
    <Bar icon="arrow-undo" title={replyTo.fromCoach === (mode === 'coach') ? tr('رد على رسالتك') : tr('رد على {0}', replyTo.fromCoach ? tr('المدرب') : tr('المشترك'))} body={kindLabel(replyTo)} onClose={onCancelReply} />
  ) : null;

  const glass = hasLiquidGlass();
  const micScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] });
  const holding = rs === 'holding';

  return (
    <View style={{ backgroundColor: glass ? 'transparent' : colors.card, borderTopWidth: glass ? 0 : 0.5, borderTopColor: colors.line, paddingBottom: Math.max(8, insets.bottom), paddingHorizontal: glass ? 8 : 0 }}>
      {extraTop}
      <GlassWrap on={glass}>
      {topBar}
      {rs === 'locked' || rs === 'paused' || rs === 'preview' ? (
        <LockedRecorder state={rs} elapsed={elapsed} liveBars={liveBars} levels={lv} previewUri={previewUri} previewDur={previewDur}
          onTrash={() => finish('cancel').then(() => { setPreviewUri(null); setRec('idle'); })}
          onPause={pauseResume}
          onListen={() => finish('preview')}
          onSend={() => {
            if (rs === 'preview' && previewUri) { sendVoice(previewUri, previewDur); setPreviewUri(null); setRec('idle'); }
            else finish('send');
          }} />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 6, paddingTop: 7, direction: 'ltr' }}>
          {holding ? (
            <View style={{ flex: 1, height: 42, flexDirection: 'row', alignItems: 'center', paddingLeft: 10, gap: 8, overflow: 'hidden' }}>
              <Animated.View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger, opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 0.25] }) }} />
              <T w="semibold" size={16} style={{ minWidth: 52, fontVariant: ['tabular-nums'] }}>{fmtDuration(elapsed)}</T>
              <Animated.View style={{ flex: 1, alignItems: 'center', transform: [{ translateX: drag.x }], opacity: drag.x.interpolate({ inputRange: [CANCEL_X, 0], outputRange: [0.2, 1], extrapolate: 'clamp' }) }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name={chev.next} size={16} color={colors.muted} />
                  <T size={14} color={colors.muted}>{tr('اسحب للإلغاء')}</T>
                </View>
              </Animated.View>
              <View style={{ width: 52 }} />
            </View>
          ) : (
            <>
              {editing ? <View style={{ width: 8 }} /> : <IconBtn icon="attach" label={tr('إرفاق')} onPress={() => setAttach(true)} size={28} />}
              <View style={{ flex: 1, minHeight: 40, maxHeight: 140, borderRadius: 21, borderWidth: glass ? 0 : 1, borderColor: colors.line, backgroundColor: glass ? 'transparent' : colors.barBg, flexDirection: 'row', alignItems: 'flex-end', paddingHorizontal: 4, marginHorizontal: 2 }}>
                <TextInput ref={inputRef} value={editing ? editValue : text}
                  onChangeText={(v) => { if (editing) setEditText({ id: editing.id, text: v }); else { setText(v); onTyping(); } }}
                  placeholder={tr('رسالة')} placeholderTextColor={colors.faint} multiline {...(Platform.OS === 'web' ? { numberOfLines: 1 } : null)}
                  style={[inputStyle, { flex: 1, fontSize: 17, textAlign: isRTL() ? 'right' : 'left', paddingHorizontal: 10, paddingTop: Platform.OS === 'ios' ? 9 : 7, paddingBottom: Platform.OS === 'ios' ? 9 : 7, maxHeight: 136 }]}
                  accessibilityLabel={tr('اكتب رسالة')} />
                {!editing && fVisible(fm('stickers')) ? (
                  <Press onPress={() => allow(fm('stickers')) && setStickers(true)} scale={0.84} haptic="light" accessibilityRole="button" accessibilityLabel={tr('ملصقات')} hitSlop={6} style={{ width: 36, height: 38, alignItems: 'center', justifyContent: 'center' }}>
                    <MaterialCommunityIcons name="sticker-emoji" size={24} color={colors.faint} />
                  </Press>
                ) : null}
              </View>
            </>
          )}
          {/* المايك / الإرسال */}
          <View style={{ width: 48, height: 42, alignItems: 'center', justifyContent: 'center' }}>
            <Animated.View pointerEvents={hasText || editing || micHidden ? 'auto' : 'none'} style={{ position: 'absolute', opacity: swap, transform: [{ scale: swap.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
              <Press onPress={editing ? saveEdit : sendText} scale={0.86} haptic={false} accessibilityRole="button" accessibilityLabel={editing ? tr('حفظ التعديل') : tr('إرسال')}
                style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={editing ? 'checkmark' : 'arrow-up'} size={22} color="#fff" />
              </Press>
            </Animated.View>
            {micHidden ? null : <Animated.View pointerEvents={hasText || editing ? 'none' : 'auto'} style={{ position: 'absolute', opacity: swap.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }), transform: [{ scale: swap.interpolate({ inputRange: [0, 1], outputRange: [1, 0.4] }) }] }}>
              <View {...pan.panHandlers} accessible accessibilityRole="button" accessibilityLabel={tr('اضغط مطولاً لتسجيل رسالة صوتية')} style={{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }}>
                {holding ? (
                  <Animated.View style={{ position: 'absolute', width: 86, height: 86, borderRadius: 43, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: drag.x }, { translateY: drag.y }, { scale: micScale }], shadowColor: colors.accent, shadowOpacity: 0.45, shadowRadius: 18, shadowOffset: { width: 0, height: 6 } }}>
                    <Ionicons name="mic" size={34} color="#fff" />
                  </Animated.View>
                ) : <Ionicons name="mic-outline" size={27} color={colors.muted} />}
              </View>
            </Animated.View>}
          </View>
        </View>
      )}
      </GlassWrap>

      {/* قفل التسجيل فوق المايك */}
      {holding ? (
        <Animated.View pointerEvents="none" style={{ position: 'absolute', right: 10, bottom: Math.max(8, insets.bottom) + 70, width: 40, paddingVertical: 10, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: colors.line, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 10,
          transform: [{ translateY: drag.y.interpolate({ inputRange: [LOCK_Y, 0], outputRange: [-14, 0], extrapolate: 'clamp' }) }] }}>
          <Ionicons name="lock-open-outline" size={19} color={colors.muted} />
          <Ionicons name="chevron-up" size={16} color={colors.faint} />
        </Animated.View>
      ) : null}

      {hint ? (
        <View pointerEvents="none" style={{ position: 'absolute', right: 8, bottom: Math.max(8, insets.bottom) + 52, backgroundColor: colors.ink, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 8 }}>
          <T size={13} color="#fff">{tr('اضغط مطولاً للتسجيل، واترك للإرسال')}</T>
        </View>
      ) : null}
      {locating ? (
        <View style={{ position: 'absolute', top: -44, alignSelf: 'center', flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.ink, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
          <ActivityIndicator color="#fff" size="small" />
          <T size={13} color="#fff">{tr('جاري تحديد موقعك…')}</T>
        </View>
      ) : null}

      <AttachSheet visible={attach} onClose={() => setAttach(false)} onMedia={sendMedia} onFile={pickFile} onLocation={sendLocation} onExercise={mode === 'coach' ? () => setPicker(true) : undefined} onRound={Platform.OS === 'web' ? undefined : () => { if (allow(fm('media'))) setRound(true); }} />
      {round ? <RoundRecorder onClose={() => setRound(false)} onDone={sendRound} /> : null}
      {mode === 'coach' ? (
        <ExercisePicker visible={picker} onClose={() => setPicker(false)} title={tr('إرسال تمرين')}
          onPick={(ex) => { setPicker(false); onSend({ kind: 'exercise', exerciseId: ex.id, replyTo: replyTo?.id }).catch((e) => notice(tr('تعذّر الإرسال'), e.message)); onCancelReply(); }} />
      ) : null}
      <StickerSheet visible={stickers} onClose={() => setStickers(false)} onPick={(id) => { onSend({ kind: 'sticker', body: id, replyTo: replyTo?.id }).catch((e) => notice(tr('تعذّر الإرسال'), e.message)); onCancelReply(); }} />
    </View>
  );
}

// iOS 26: شريط الكتابة كبسولة زجاجية عائمة فوق خلفية المحادثة
function GlassWrap({ on, children }: { on: boolean; children: React.ReactNode }) {
  if (!on) return <>{children}</>;
  return <Glass interactive style={{ borderRadius: 26, paddingBottom: 6, marginTop: 6 }}>{children}</Glass>;
}

function Bar({ icon, title, body, onClose }: { icon: any; title: string; body: string; onClose: () => void }) {
  useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 9 }}>
      <Ionicons name={icon} size={18} color={colors.accent} />
      <View style={{ width: 2.5, alignSelf: 'stretch', borderRadius: 2, backgroundColor: colors.accent }} />
      <View style={{ flex: 1 }}>
        <T w="semibold" size={13} color={colors.accent}>{title}</T>
        <T size={13} color={colors.muted} numberOfLines={1}>{body}</T>
      </View>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={tr('إلغاء')} hitSlop={10}><Ionicons name="close-circle" size={22} color={colors.faint} /></Pressable>
    </View>
  );
}

// بعد قفل التسجيل: إيقاف واستئناف، سماع قبل الإرسال، حذف، إرسال
function LockedRecorder({ state, elapsed, liveBars, levels, previewUri, previewDur, onTrash, onPause, onListen, onSend }: {
  state: 'locked' | 'paused' | 'preview'; elapsed: number; liveBars: number[]; levels: number[]; previewUri: string | null; previewDur: number;
  onTrash: () => void; onPause: () => void; onListen: () => void; onSend: () => void;
}) {
  useTheme();
  const player = useAudioPlayer(previewUri ? { uri: previewUri } : null);
  const st = useAudioPlayerStatus(player);
  const bars = useMemo(() => {
    const n = 34;
    if (!levels.length) return Array(n).fill(0.2);
    return Array.from({ length: n }, (_, i) => {
      const a = Math.floor((i / n) * levels.length), b = Math.max(a + 1, Math.floor(((i + 1) / n) * levels.length));
      const slice = levels.slice(a, b);
      return slice.reduce((x, y) => Math.max(x, y), 0.1);
    });
  }, [levels, state]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = st.duration || previewDur || 0;
  const progress = total ? Math.min(1, (st.currentTime || 0) / total) : 0;
  const playPreview = async () => {
    if (st.playing) { player.pause(); return; }
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
    if (st.didJustFinish || (total && st.currentTime >= total - 0.15)) player.seekTo(0);
    player.play();
  };
  return (
    <View style={{ paddingHorizontal: 10, paddingTop: 8, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, height: 44, borderRadius: 22, backgroundColor: colors.accentSoft, paddingHorizontal: 12, direction: 'ltr' }}>
        {state === 'preview' ? (
          <Pressable onPress={playPreview} accessibilityRole="button" accessibilityLabel={st.playing ? tr('إيقاف') : tr('سماع الرسالة الصوتية')} style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={st.playing ? 'pause' : 'play'} size={17} color="#fff" style={{ marginLeft: st.playing ? 0 : 2 }} />
          </Pressable>
        ) : (
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: state === 'paused' ? colors.faint : colors.danger }} />
        )}
        <Wave bars={state === 'preview' ? bars : liveBars} progress={state === 'preview' ? progress : 1} fg={colors.accent} bg={colors.accent + '40'} height={24} />
        <T w="semibold" size={14} color={colors.accent} style={{ minWidth: 44, textAlign: 'right', fontVariant: ['tabular-nums'] }}>
          {fmtDuration(state === 'preview' ? (st.playing ? st.currentTime : total) : elapsed)}
        </T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', direction: 'ltr', paddingBottom: 2 }}>
        <IconBtn icon="trash-outline" label={tr('حذف الرسالة الصوتية')} onPress={onTrash} color={colors.danger} size={24} />
        {state !== 'preview' ? (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Pressable onPress={onPause} accessibilityRole="button" accessibilityLabel={state === 'paused' ? tr('استئناف التسجيل') : tr('إيقاف مؤقت')}
              style={({ pressed }) => ({ height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1.5, borderColor: state === 'paused' ? colors.danger : colors.accent, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}>
              <Ionicons name={state === 'paused' ? 'mic' : 'pause'} size={18} color={state === 'paused' ? colors.danger : colors.accent} />
              <T w="semibold" size={13} color={state === 'paused' ? colors.danger : colors.accent}>{state === 'paused' ? tr('استئناف') : tr('إيقاف')}</T>
            </Pressable>
            {state === 'paused' ? (
              <Pressable onPress={onListen} accessibilityRole="button" accessibilityLabel={tr('سماع قبل الإرسال')}
                style={({ pressed }) => ({ height: 38, paddingHorizontal: 14, borderRadius: 19, borderWidth: 1.5, borderColor: colors.accent, flexDirection: 'row', alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}>
                <Ionicons name="headset" size={17} color={colors.accent} />
                <T w="semibold" size={13} color={colors.accent}>{tr('سماع')}</T>
              </Pressable>
            ) : null}
          </View>
        ) : <T size={12} color={colors.muted}>{tr('استمع إليها، ثم أرسلها إن أعجبتك')}</T>}
        <Press onPress={onSend} scale={0.86} haptic="light" accessibilityRole="button" accessibilityLabel={tr('إرسال الرسالة الصوتية')}
          style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="arrow-up" size={23} color="#fff" />
        </Press>
      </View>
    </View>
  );
}
