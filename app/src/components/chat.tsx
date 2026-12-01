// شاشة المحادثة المشتركة بين المشترك والمدرب
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, KeyboardAvoidingView, Modal, Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as WebBrowser from 'expo-web-browser';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useAudioPlayer, useAudioPlayerStatus, useAudioRecorder, useAudioRecorderState, RecordingPresets, AudioModule, setAudioModeAsync } from 'expo-audio';
import { useVideoPlayer, VideoView } from 'expo-video';
import { T, Avatar, inputStyle } from './ui';
import { colors, dir, fmtTime, fmtDay, fmtDuration, fmtSize } from '@/lib/theme';
import { useNow } from '@/lib/useNow';
import type { Message } from '@/lib/api';
import { useChat, type Outgoing } from '@/lib/useChat';
import * as Location from 'expo-location';
import { CallPill, SystemCard, LocationCard, ExerciseCard, SurveyCard, CheckinCard, kindLabel } from './MessageCards';
import { ExercisePicker } from './ExercisePicker';
import { notice, confirm } from '@/lib/confirm';

const WAVE = [6, 11, 17, 9, 19, 14, 7, 16, 20, 12, 6, 14, 18, 10, 5, 13, 17, 9, 14, 7, 12, 18, 13, 8];

function VoicePlayer({ url, duration, mine }: { url?: string; duration?: number; mine: boolean }) {
  const player = useAudioPlayer(null);
  const status = useAudioPlayerStatus(player);
  const [loaded, setLoaded] = useState(false);
  const total = status.duration || duration || 0;
  const progress = total ? Math.min(1, (status.currentTime || 0) / total) : 0;
  const toggle = async () => {
    if (!url) return;
    if (!loaded) { player.replace({ uri: url }); setLoaded(true); }
    if (status.playing) player.pause();
    else {
      if (status.didJustFinish || (total && status.currentTime >= total - 0.2)) player.seekTo(0);
      await setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
      player.play();
    }
  };
  const fg = mine ? colors.white : colors.accent;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: 220 }}>
      <Pressable onPress={toggle} accessibilityRole="button" accessibilityLabel={status.playing ? 'إيقاف البصمة' : 'تشغيل البصمة'}
        style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: mine ? 'rgba(255,255,255,0.2)' : colors.accent, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={status.playing ? 'pause' : 'play'} size={18} color={colors.white} />
      </Pressable>
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 2, height: 26, direction: 'ltr' }}>
        {WAVE.map((h, i) => (
          <View key={i} style={{ flex: 1, height: h, borderRadius: 2, backgroundColor: i / WAVE.length <= progress ? fg : mine ? 'rgba(255,255,255,0.35)' : '#C4C4CE' }} />
        ))}
      </View>
      <T size={12} color={mine ? '#E0E0FF' : colors.muted}>{fmtDuration(status.playing || status.currentTime ? status.currentTime : total)}</T>
    </View>
  );
}

function VideoModal({ url, onClose }: { url: string; onClose: () => void }) {
  const player = useVideoPlayer(url, (p) => { p.play(); });
  return (
    <Modal visible animationType="fade" onRequestClose={onClose} supportedOrientations={['portrait']}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <VideoView player={player} style={{ flex: 1 }} nativeControls contentFit="contain" />
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="إغلاق" style={{ position: 'absolute', top: 54, ...dir.end(16), width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close" size={26} color="#fff" />
        </Pressable>
      </View>
    </Modal>
  );
}

function ImageModal({ url, onClose }: { url: string; onClose: () => void }) {
  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: '#000' }}>
        <Image source={{ uri: url }} style={{ flex: 1 }} contentFit="contain" />
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="إغلاق" style={{ position: 'absolute', top: 54, ...dir.end(16), width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close" size={26} color="#fff" />
        </Pressable>
      </View>
    </Modal>
  );
}

function Bubble({ m, mine, quoted, read, highlight, onLong, onOpenImage, onOpenVideo, onRetry, onCallBack }: {
  m: Message; mine: boolean; quoted?: Message | null; read: boolean; highlight?: boolean;
  onLong: (m: Message) => void; onOpenImage: (u: string) => void; onOpenVideo: (u: string) => void; onRetry: (m: Message) => void; onCallBack?: (k: 'audio' | 'video') => void;
}) {
  const bg = mine ? colors.accent : colors.bubble;
  const fg = mine ? colors.white : colors.text;
  const align = mine ? 'flex-start' : 'flex-end';
  const corner = mine ? dir.bottomStart(6) : dir.bottomEnd(6);
  if (m.kind === 'call') return <CallPill m={m} onCallBack={onCallBack} />;
  if (m.kind === 'system') return <SystemCard m={m} />;
  const meta = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, alignSelf: mine ? 'flex-end' : 'flex-start', marginTop: 2 }}>
      {m.editedAt && !m.deleted ? <T size={11} color={mine ? '#E0E0FF' : colors.faint}>معدّلة ·</T> : null}
      <T size={11} color={mine ? '#E0E0FF' : colors.faint}>{fmtTime(m.createdAt)}</T>
      {mine ? (m.pending ? <Ionicons name="time-outline" size={12} color="#E0E0FF" /> : m.failed ? null : <Ionicons name={read ? 'checkmark-done' : 'checkmark'} size={14} color={read ? '#A5F3FC' : '#E0E0FF'} />) : null}
    </View>
  );
  let content: React.ReactNode;
  if (m.deleted) content = <T size={15} color={mine ? '#E0E0FF' : colors.faint} style={{ fontStyle: 'italic' }}>رسالة محذوفة</T>;
  else if (m.kind === 'image') {
    const w = 210, h = m.media?.width && m.media?.height ? Math.min(280, Math.max(140, (w * m.media.height) / m.media.width)) : 240;
    content = (
      <Pressable onPress={() => m.mediaUrl && onOpenImage(m.mediaUrl)} accessibilityLabel="فتح الصورة">
        <Image source={{ uri: m.mediaUrl }} style={{ width: w, height: h, borderRadius: 16, backgroundColor: '#E8E8EE' }} contentFit="cover" transition={150} />
      </Pressable>
    );
  } else if (m.kind === 'video') {
    content = (
      <Pressable onPress={() => m.mediaUrl && onOpenVideo(m.mediaUrl)} accessibilityLabel="تشغيل الفيديو"
        style={{ width: 210, height: 150, borderRadius: 16, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.9)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="play" size={24} color={colors.ink} />
        </View>
        {m.media?.duration ? <T size={12} color="#fff" style={{ position: 'absolute', bottom: 8, ...dir.end(10) }}>{fmtDuration(m.media.duration)}</T> : null}
      </Pressable>
    );
  } else if (m.kind === 'audio') content = <VoicePlayer url={m.mediaUrl} duration={m.media?.duration} mine={mine} />;
  else if (m.kind === 'file') {
    content = (
      <Pressable onPress={() => m.mediaUrl && WebBrowser.openBrowserAsync(m.mediaUrl)} accessibilityLabel="فتح الملف"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: mine ? 'rgba(255,255,255,0.15)' : colors.card, borderRadius: 14, padding: 10, width: 230 }}>
        <View style={{ width: 38, height: 44, borderRadius: 9, backgroundColor: mine ? 'rgba(255,255,255,0.2)' : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <T w="bold" size={10} color={mine ? colors.white : colors.accent}>PDF</T>
        </View>
        <View style={{ flex: 1 }}>
          <T w="semibold" size={14} color={fg} numberOfLines={2}>{m.body || m.media?.name || 'ملف'}</T>
          <T size={12} color={mine ? '#E0E0FF' : colors.muted}>{fmtSize(m.media?.size)}</T>
        </View>
      </Pressable>
    );
  } else if (m.kind === 'location') content = <LocationCard m={m} mine={mine} />;
  else if (m.kind === 'exercise') content = <ExerciseCard m={m} mine={mine} />;
  else if (m.kind === 'survey') content = <SurveyCard m={m} mine={mine} />;
  else if (m.kind === 'checkin') content = <CheckinCard m={m} mine={mine} />;
  else content = <T size={16} color={fg} selectable>{m.body}</T>;

  return (
    <View style={{ alignSelf: align, maxWidth: '80%', marginVertical: 2, borderRadius: 24, padding: highlight ? 3 : 0, backgroundColor: highlight ? '#FDE68A' : 'transparent' }}>
      <Pressable onLongPress={() => !m.pending && onLong(m)} delayLongPress={300}
        style={[{ backgroundColor: m.kind === 'image' && !m.deleted ? 'transparent' : bg, borderRadius: 22, paddingHorizontal: m.kind === 'image' ? 0 : 12, paddingVertical: m.kind === 'image' ? 0 : 8, opacity: m.pending ? 0.7 : 1 }, m.kind === 'image' ? null : corner]}>
        {quoted ? (
          <View style={{ flexDirection: 'row', gap: 8, backgroundColor: mine ? 'rgba(255,255,255,0.15)' : colors.card, borderRadius: 12, padding: 7, marginBottom: 6 }}>
            <View style={{ width: 3, borderRadius: 2, backgroundColor: mine ? colors.white : colors.accent }} />
            <View style={{ flex: 1 }}>
              <T w="semibold" size={12} color={mine ? colors.white : colors.accent}>{quoted.fromCoach ? 'المدرب' : 'المشترك'}</T>
              <T size={12} color={mine ? '#E0E0FF' : colors.muted} numberOfLines={1}>{kindLabel(quoted)}</T>
            </View>
          </View>
        ) : null}
        {content}
        {m.kind !== 'image' ? meta : null}
      </Pressable>
      {m.kind === 'image' ? meta : null}
      {m.failed ? (
        <Pressable onPress={() => onRetry(m)} style={{ alignSelf: mine ? 'flex-start' : 'flex-end', flexDirection: 'row', gap: 4, alignItems: 'center', paddingVertical: 4 }}>
          <Ionicons name="alert-circle" size={14} color={colors.danger} />
          <T size={12} color={colors.danger}>لم تُرسل، اضغط للمحاولة مرة ثانية</T>
        </Pressable>
      ) : null}
    </View>
  );
}

function Composer({ mode, onSend, onTyping, replyTo, onCancelReply, disabled, disabledText, extraTop, editing, onCancelEdit, onSaveEdit }: {
  mode: 'member' | 'coach'; onSend: (o: Outgoing) => Promise<any>; onTyping: () => void; replyTo: Message | null; onCancelReply: () => void; disabled?: boolean; disabledText?: string; extraTop?: React.ReactNode;
  editing: Message | null; onCancelEdit: () => void; onSaveEdit: (m: Message, body: string) => Promise<any>;
}) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [menu, setMenu] = useState(false);
  const [picker, setPicker] = useState(false);
  const [locating, setLocating] = useState(false);
  const [editText, setEditText] = useState<{ id: string; text: string } | null>(null);
  // عند بدء التعديل نعبي النص الحالي
  const editValue = editing ? (editText && editText.id === editing.id ? editText.text : editing.body) : '';
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 });
  const rec = useAudioRecorderState(recorder, 250);
  const [recording, setRecording] = useState(false);

  if (disabled) {
    return (
      <View style={{ padding: 16, paddingBottom: 16 + insets.bottom, backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.line, alignItems: 'center' }}>
        <T size={14} color={colors.muted} style={{ textAlign: 'center' }}>{disabledText}</T>
      </View>
    );
  }

  const sendLocation = async () => {
    setMenu(false);
    const perm = await Location.requestForegroundPermissionsAsync().catch(() => null);
    if (!perm || !perm.granted) { notice('الصلاحية مطلوبة', 'فعّل الموقع للتطبيق من الإعدادات حتى ترسل موقعك'); return; }
    setLocating(true);
    try {
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      let label = '';
      if (Platform.OS !== 'web') {
        const g = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }).catch(() => []);
        const a = g && g[0];
        if (a) label = [a.district || a.street || a.name, a.city || a.subregion].filter(Boolean).join('، ');
      }
      if (!(await confirm('إرسال موقعك الحالي؟', label || 'راح يوصل موقعك للمدرب بالمحادثة.', 'إرسال'))) return;
      await onSend({ kind: 'location', lat: pos.coords.latitude, lng: pos.coords.longitude, label: label || 'موقعي الحالي', replyTo: replyTo?.id });
      onCancelReply();
    } catch (e: any) {
      notice('ما قدرنا نحدد موقعك', e?.message || 'جرّب مرة ثانية');
    } finally { setLocating(false); }
  };

  const saveEdit = async () => {
    if (!editing) return;
    const body = editValue.trim();
    if (!body || body === editing.body) { onCancelEdit(); setEditText(null); return; }
    try { await onSaveEdit(editing, body); onCancelEdit(); setEditText(null); } catch (e: any) { notice('ما تعدّلت', e.message); }
  };

  if (editing) {
    return (
      <View style={{ backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.line, paddingBottom: Math.max(10, insets.bottom) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 10 }}>
          <Ionicons name="pencil" size={16} color={colors.accent} />
          <View style={{ flex: 1 }}>
            <T w="semibold" size={12} color={colors.accent}>تعديل الرسالة</T>
            <T size={13} color={colors.muted} numberOfLines={1}>{editing.body}</T>
          </View>
          <Pressable onPress={() => { onCancelEdit(); setEditText(null); }} accessibilityRole="button" accessibilityLabel="إلغاء التعديل" hitSlop={10}><Ionicons name="close" size={20} color={colors.muted} /></Pressable>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, paddingHorizontal: 8, paddingTop: 8 }}>
          <TextInput value={editValue} onChangeText={(v) => setEditText({ id: editing.id, text: v })} autoFocus multiline {...(Platform.OS === 'web' ? { numberOfLines: 1 } : null)}
            style={[inputStyle, { flex: 1, minHeight: 40, maxHeight: 120, borderRadius: 20, borderWidth: 1, borderColor: colors.accent, paddingHorizontal: 14, paddingTop: 9, paddingBottom: 9 }]} accessibilityLabel="نص الرسالة المعدّل" />
          <Pressable onPress={saveEdit} accessibilityRole="button" accessibilityLabel="حفظ التعديل" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="checkmark" size={22} color="#fff" /></View>
          </Pressable>
        </View>
      </View>
    );
  }

  const sendText = async () => {
    const body = text.trim();
    if (!body) return;
    setText('');
    onCancelReply();
    onSend({ kind: 'text', body, replyTo: replyTo?.id }).catch(() => {});
  };

  const pickMedia = async (camera: boolean) => {
    setMenu(false);
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { Alert.alert('الصلاحية مطلوبة', camera ? 'فعّل الكاميرا للتطبيق من الإعدادات' : 'فعّل الوصول للصور من الإعدادات'); return; }
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images', 'videos'], quality: 0.7, videoMaxDuration: 120, allowsEditing: false };
    const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    const isVideo = a.type === 'video';
    if (a.fileSize && a.fileSize > 50 * 1024 * 1024) { Alert.alert('الملف كبير', 'أقصى حجم ٥٠ ميغا'); return; }
    onSend({ kind: isVideo ? 'video' : 'image', uri: a.uri, contentType: a.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg'), width: a.width, height: a.height, duration: a.duration ? a.duration / 1000 : undefined, replyTo: replyTo?.id, name: a.fileName || undefined }).catch((e) => Alert.alert('ما انرسلت', e.message));
    onCancelReply();
  };

  const pickFile = async () => {
    setMenu(false);
    const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    onSend({ kind: 'file', uri: a.uri, contentType: 'application/pdf', name: a.name, body: a.name.replace(/\.pdf$/i, ''), replyTo: replyTo?.id }).catch((e) => Alert.alert('ما انرسل', e.message));
    onCancelReply();
  };

  const startRec = async () => {
    const p = await AudioModule.requestRecordingPermissionsAsync();
    if (!p.granted) { Alert.alert('الصلاحية مطلوبة', 'فعّل المايكروفون للتطبيق من الإعدادات'); return; }
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setRecording(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
  };
  const stopRec = async (send: boolean) => {
    const dur = (rec.durationMillis || 0) / 1000;
    await recorder.stop();
    setRecording(false);
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    if (!send || !recorder.uri || dur < 0.6) return;
    const isWeb = Platform.OS === 'web';
    onSend({ kind: 'audio', uri: recorder.uri, contentType: isWeb ? 'audio/webm' : 'audio/mp4', duration: dur, replyTo: replyTo?.id }).catch((e) => Alert.alert('ما انرسلت', e.message));
    onCancelReply();
  };

  return (
    <View style={{ backgroundColor: colors.card, borderTopWidth: 1, borderTopColor: colors.line, paddingBottom: Math.max(10, insets.bottom) }}>
      {extraTop}
      {replyTo ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingTop: 10 }}>
          <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: colors.accent }} />
          <View style={{ flex: 1 }}>
            <T w="semibold" size={12} color={colors.accent}>رد على {replyTo.fromCoach ? 'المدرب' : 'المشترك'}</T>
            <T size={13} color={colors.muted} numberOfLines={1}>{kindLabel(replyTo)}</T>
          </View>
          <Pressable onPress={onCancelReply} accessibilityRole="button" accessibilityLabel="إلغاء الرد" hitSlop={10}><Ionicons name="close" size={20} color={colors.muted} /></Pressable>
        </View>
      ) : null}
      {recording ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 12, paddingTop: 8 }}>
          <Pressable onPress={() => stopRec(false)} accessibilityLabel="إلغاء التسجيل" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="trash-outline" size={24} color={colors.danger} />
          </Pressable>
          <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger }} />
            <T w="semibold" size={16}>{fmtDuration((rec.durationMillis || 0) / 1000)}</T>
            <T size={14} color={colors.muted}>جاري التسجيل…</T>
          </View>
          <Pressable onPress={() => stopRec(true)} accessibilityLabel="إرسال البصمة" style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="arrow-up" size={24} color="#fff" />
          </Pressable>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 4, paddingHorizontal: 8, paddingTop: 8 }}>
          <Pressable onPress={() => setMenu(true)} accessibilityLabel="إرفاق" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="add" size={28} color={colors.accent} />
          </Pressable>
          <TextInput value={text} onChangeText={(v) => { setText(v); onTyping(); }} placeholder="رسالة" placeholderTextColor={colors.faint} multiline {...(Platform.OS === 'web' ? { numberOfLines: 1 } : null)}
            style={[inputStyle, { flex: 1, minHeight: 40, maxHeight: 120, borderRadius: 20, borderWidth: 1, borderColor: '#DCDCE3', paddingHorizontal: 14, paddingTop: 9, paddingBottom: 9 }]} accessibilityLabel="اكتب رسالة" />
          {text.trim() ? (
            <Pressable onPress={sendText} accessibilityRole="button" accessibilityLabel="إرسال" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="arrow-up" size={22} color="#fff" /></View>
            </Pressable>
          ) : (
            <>
              <Pressable onPress={() => pickMedia(true)} accessibilityLabel="الكاميرا" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="camera-outline" size={25} color={colors.accent} />
              </Pressable>
              <Pressable onPress={startRec} accessibilityRole="button" accessibilityLabel="تسجيل بصمة" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="mic-outline" size={25} color={colors.accent} />
              </Pressable>
            </>
          )}
        </View>
      )}
      <Modal visible={menu} transparent animationType="fade" onRequestClose={() => setMenu(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' }} onPress={() => setMenu(false)}>
          <View style={{ backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 12, paddingBottom: 12 + insets.bottom, gap: 4 }}>
            {[
              ['images-outline', 'صورة أو فيديو من الألبوم', () => pickMedia(false)],
              ['camera-outline', 'الكاميرا', () => pickMedia(true)],
              ['document-text-outline', 'ملف PDF', pickFile],
              ['location-outline', 'موقعي الحالي', sendLocation],
              ...(mode === 'coach' ? [['barbell-outline', 'تمرين من المكتبة', () => { setMenu(false); setPicker(true); }]] : [])
            ].map(([icon, label, fn]: any) => (
              <Pressable key={label} onPress={fn} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: 14, backgroundColor: pressed ? colors.bg : 'transparent' })}>
                <Ionicons name={icon} size={24} color={colors.accent} />
                <T size={16}>{label}</T>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
      {locating ? (
        <View style={{ position: 'absolute', top: -44, alignSelf: 'center', flexDirection: 'row', gap: 8, alignItems: 'center', backgroundColor: colors.ink, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
          <ActivityIndicator color="#fff" size="small" />
          <T size={13} color="#fff">جاري تحديد موقعك…</T>
        </View>
      ) : null}
      {mode === 'coach' ? (
        <ExercisePicker visible={picker} onClose={() => setPicker(false)} title="إرسال تمرين"
          onPick={(ex) => { setPicker(false); onSend({ kind: 'exercise', exerciseId: ex.id, replyTo: replyTo?.id }).catch((e) => notice('ما انرسل', e.message)); onCancelReply(); }} />
      ) : null}
    </View>
  );
}

export function ChatView({ mode, memberId, header, extraActions, savedReplies, disabled, disabledText, pinnedLabel, onCallBack }: {
  mode: 'member' | 'coach'; memberId: string; header: React.ReactNode | ((h: { openSearch: () => void }) => React.ReactNode); onCallBack?: (k: 'audio' | 'video') => void;
  extraActions?: (m: Message, helpers: { setPinned: (id: string | null) => void; markDeleted: (id: string) => void }) => { label: string; danger?: boolean; run: () => void }[];
  savedReplies?: (h: { upsert: (m: Message) => void; replyTo: Message | null; clearReply: () => void }) => React.ReactNode; disabled?: boolean; disabledText?: string; pinnedLabel?: string;
}) {
  const chat = useChat(mode, memberId);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [sheet, setSheet] = useState<Message | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const [video, setVideo] = useState<string | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const now = useNow();
  const listRef = useRef<FlatList>(null);
  const byId = useMemo(() => new Map(chat.messages.map((m) => [m.id, m])), [chat.messages]);
  const data = useMemo(() => [...chat.messages].reverse(), [chat.messages]);
  const pinned = chat.pinnedId ? byId.get(chat.pinnedId) : null;
  const mineOf = useCallback((m: Message) => (mode === 'member' ? !m.fromCoach : m.fromCoach), [mode]);

  const own = sheet ? mineOf(sheet) && !sheet.deleted && !['call', 'system', 'survey', 'checkin'].includes(sheet.kind) : false;
  const editable = !!sheet && own && sheet.kind === 'text' && now - sheet.createdAt < 48 * 3600000;
  const actions = sheet && !sheet.deleted ? [
    { label: 'رد', run: () => setReplyTo(sheet) },
    ...(sheet.kind === 'text' ? [{ label: 'نسخ النص', run: () => Clipboard.setStringAsync(sheet.body) }] : []),
    ...(editable ? [{ label: 'تعديل', run: () => { setReplyTo(null); setEditing(sheet); } }] : []),
    ...(extraActions ? extraActions(sheet, { setPinned: chat.setPinnedId, markDeleted: chat.markDeleted }) : []),
    ...(own ? [{ label: 'حذف للطرفين', danger: true, run: async () => {
      if (await confirm('حذف الرسالة', 'راح تنحذف عندك وعند ' + (mode === 'member' ? 'المدرب' : 'المشترك') + '.', 'حذف', true)) chat.remove(sheet.id).catch((e) => notice('ما انحذفت', e.message));
    } }] : [])
  ] : [];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.card }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {typeof header === 'function' ? header({ openSearch: () => setSearchOpen(true) }) : header}
      {searchOpen ? <ChatSearch search={chat.search} onClose={() => setSearchOpen(false)} onPick={(m) => { setSearchOpen(false); chat.jumpTo(m).catch(() => {}); }} /> : null}
      {pinned && !pinned.deleted ? (
        <Pressable onPress={() => pinned.mediaUrl && pinned.kind === 'file' ? WebBrowser.openBrowserAsync(pinned.mediaUrl) : null}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 9, backgroundColor: '#F7F7FA', borderBottomWidth: 1, borderBottomColor: colors.line }}>
          <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: colors.accent }} />
          <View style={{ flex: 1 }}>
            <T w="semibold" size={12} color={colors.accent}>{pinnedLabel || 'رسالة مثبّتة'}</T>
            <T size={13} color="#3F3F46" numberOfLines={1}>{pinned.kind === 'text' ? pinned.body : pinned.body || pinned.media?.name || 'مرفق'}</T>
          </View>
          <MaterialCommunityIcons name="pin-outline" size={18} color={colors.faint} />
        </Pressable>
      ) : null}
      {chat.loading ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={colors.accent} /></View>
      ) : chat.error && !chat.messages.length ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 }}>
          <T size={15} color={colors.muted} style={{ textAlign: 'center' }}>{chat.error}</T>
          <Pressable onPress={chat.reload}><T w="semibold" color={colors.accent}>إعادة المحاولة</T></Pressable>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={data}
          inverted
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 10 }}
          onEndReached={chat.loadOlder}
          onEndReachedThreshold={0.3}
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={chat.typing ? (
            <View style={{ alignSelf: 'flex-end', backgroundColor: colors.bubble, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 10, marginTop: 4 }}>
              <T size={13} color={colors.muted}>يكتب…</T>
            </View>
          ) : undefined}
          ListEmptyComponent={<View style={{ transform: [{ scaleY: -1 }], padding: 30, alignItems: 'center' }}><T size={15} color={colors.muted} style={{ textAlign: 'center' }}>{mode === 'member' ? 'ابدأ المحادثة مع المدرب. أرسل رسالة أو بصمة أو صورة.' : 'لا توجد رسائل بعد.'}</T></View>}
          renderItem={({ item, index }) => {
            const older = data[index + 1];
            const newDay = !older || new Date(older.createdAt + 3 * 3600000).toDateString() !== new Date(item.createdAt + 3 * 3600000).toDateString();
            const mine = mineOf(item);
            return (
              <View>
                {newDay ? <T w="semibold" size={12} color={colors.faint} style={{ alignSelf: 'center', marginVertical: 10 }}>{fmtDay(item.createdAt)}</T> : null}
                <Bubble m={item} mine={mine} quoted={item.replyTo ? byId.get(item.replyTo) : null} read={mine && chat.peerReadAt >= item.createdAt} highlight={chat.highlight === item.id}
                  onLong={(m) => { Haptics.selectionAsync().catch(() => {}); setSheet(m); }} onOpenImage={setImage} onOpenVideo={setVideo} onRetry={chat.retry} onCallBack={onCallBack} />
              </View>
            );
          }}
        />
      )}
      {chat.detached ? (
        <Pressable onPress={() => chat.reload()} accessibilityRole="button" style={{ position: 'absolute', bottom: 92, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.ink, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}>
          <Ionicons name="arrow-down" size={16} color="#fff" />
          <T w="semibold" size={13} color="#fff">أحدث الرسائل</T>
        </Pressable>
      ) : null}
      <Composer mode={mode} onSend={chat.send} onTyping={chat.notifyTyping} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} disabled={disabled} disabledText={disabledText}
        editing={editing} onCancelEdit={() => setEditing(null)} onSaveEdit={(m, body) => chat.edit(m.id, body)}
        extraTop={savedReplies ? savedReplies({ upsert: chat.upsert, replyTo, clearReply: () => setReplyTo(null) }) : null} />
      <Modal visible={!!sheet} transparent animationType="fade" onRequestClose={() => setSheet(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' }} onPress={() => setSheet(null)}>
          <View style={{ backgroundColor: colors.card, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 12, paddingBottom: 34, gap: 2 }}>
            {actions.map((a: any) => (
              <Pressable key={a.label} onPress={() => { setSheet(null); a.run(); }} style={({ pressed }) => ({ padding: 15, borderRadius: 14, backgroundColor: pressed ? colors.bg : 'transparent' })}>
                <T size={16} color={a.danger ? colors.danger : colors.text}>{a.label}</T>
              </Pressable>
            ))}
          </View>
        </Pressable>
      </Modal>
      {image ? <ImageModal url={image} onClose={() => setImage(null)} /> : null}
      {video ? <VideoModal url={video} onClose={() => setVideo(null)} /> : null}
    </KeyboardAvoidingView>
  );
}

function ChatSearch({ search, onClose, onPick }: { search: (q: string) => Promise<Message[]>; onClose: () => void; onPick: (m: Message) => void }) {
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
    <View style={{ backgroundColor: colors.card, borderBottomWidth: 1, borderBottomColor: colors.line, maxHeight: 360 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 }}>
        <View style={{ flex: 1, height: 40, borderRadius: 12, backgroundColor: colors.field, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 6 }}>
          <Ionicons name="search" size={17} color={colors.faint} />
          <TextInput value={q} onChangeText={onChange} autoFocus placeholder="ابحث بالمحادثة" placeholderTextColor={colors.faint} style={[inputStyle, { flex: 1, paddingVertical: 0 }]} accessibilityLabel="ابحث بالمحادثة" returnKeyType="search" />
          {busy ? <ActivityIndicator size="small" color={colors.accent} /> : null}
        </View>
        <Pressable onPress={onClose} accessibilityRole="button" hitSlop={8}><T w="semibold" size={15} color={colors.accent}>إلغاء</T></Pressable>
      </View>
      {items ? (
        <FlatList data={items} keyExtractor={(m) => m.id} keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<T size={14} color={colors.muted} style={{ textAlign: 'center', padding: 14 }}>ما في نتائج</T>}
          renderItem={({ item }) => (
            <Pressable onPress={() => onPick(item)} style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? colors.bg : 'transparent', borderTopWidth: 1, borderTopColor: colors.line })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T w="semibold" size={12} color={colors.accent}>{item.fromCoach ? 'المدرب' : 'المشترك'}</T>
                <T size={12} color={colors.faint}>{fmtDay(item.createdAt)}</T>
              </View>
              <T size={14} numberOfLines={2}>{kindLabel(item)}</T>
            </Pressable>
          )} />
      ) : null}
    </View>
  );
}

export function ChatHeader({ title, subtitle, subtitleColor, onBack, avatar, right, onPressTitle }: {
  title: string; subtitle?: string; subtitleColor?: string; onBack?: () => void; avatar: React.ReactNode; right?: React.ReactNode; onPressTitle?: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 6, paddingBottom: 10, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 4, borderBottomWidth: 1, borderBottomColor: colors.line, backgroundColor: colors.card }}>
      {onBack ? (
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel="رجوع" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="chevron-forward" size={26} color={colors.accent} />
        </Pressable>
      ) : <View style={{ width: 8 }} />}
      <Pressable onPress={onPressTitle} disabled={!onPressTitle} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {avatar}
        <View style={{ flex: 1 }}>
          <T w="semibold" size={16} numberOfLines={1}>{title}</T>
          {subtitle ? <T size={12} color={subtitleColor || colors.muted} numberOfLines={1}>{subtitle}</T> : null}
        </View>
      </Pressable>
      {right}
    </View>
  );
}

export { Avatar };
