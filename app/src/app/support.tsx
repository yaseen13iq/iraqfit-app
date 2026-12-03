// الدعم المباشر: محادثة مع فريق عراق فيت (للزائر قبل الدخول، وللمشترك والمدرب من الإعدادات)
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { FlatList, Linking, Platform, Pressable, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@/components/Icon';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { T, Avatar, Button, inputStyle } from '@/components/ui';
import { BadgeIcon } from '@/components/BadgeIcon';
import { FeatureLocked } from '@/components/FeatureLocked';
import { useFeatures } from '@/lib/features';
import { MediaViewer, type ViewerItem } from '@/components/chat/MediaViewer';
import { colors, chev, dir, fmtTime, fmtDay } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { useSession } from '@/lib/session';
import { realtime } from '@/lib/realtime';
import { notice } from '@/lib/confirm';
import { tr } from '@/lib/i18n';
import { visitorPushToken } from '@/lib/push';
import { supportThread, supportStart, supportSend, supportUpload, supportPush, supportHuman, type SupportMsg, type SupportThread } from '@/lib/support';
import { haptic } from '@/lib/haptics';
import { SkeletonBubbles } from '@/components/Skeleton';

const MAX_MB = 25;

function AgentAvatar({ agent, size = 40 }: { agent: SupportThread['agent']; size?: number }) {
  useTheme();
  if (agent && agent.avatarUrl && !agent.hidden) return <Avatar name={agent.name} uri={agent.avatarUrl} size={size} />;
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: agent?.founder ? '#0B0C0E' : colors.accent, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="headset" size={size * 0.5} color="#fff" />
    </View>
  );
}

function Bubble({ m, onOpen, onHuman }: { m: SupportMsg; onOpen: (v: ViewerItem) => void; onHuman?: () => void }) {
  useTheme();
  // جواب مدار (المساعد الذكي) من دليل التطبيق، وتحته زر ثابت للتحدّث ويه الفريق
  if (m.kind === 'madar') {
    return (
      <View style={{ alignSelf: 'flex-start', maxWidth: '86%', flexDirection: 'row', gap: 10, backgroundColor: colors.card, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: colors.line }}>
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="sparkles" size={15} color="#fff" /></View>
        <View style={{ flex: 1, gap: 4 }}>
          <T w="semibold" size={13} color={colors.accent}>{tr('مدار · المساعد الذكي')}</T>
          <T size={15} style={{ lineHeight: 23 }}>{m.body}</T>
          <T size={11} color={colors.faint}>{fmtTime(m.createdAt)}</T>
          {onHuman ? (
            <Pressable onPress={onHuman} accessibilityRole="button" style={{ marginTop: 6, alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accentSoft, borderRadius: 999, paddingHorizontal: 14, height: 36 }}>
              <Ionicons name="headset" size={15} color={colors.accent} />
              <T w="semibold" size={14} color={colors.accent}>{tr('التحدّث مع فريق الدعم')}</T>
            </Pressable>
          ) : null}
        </View>
      </View>
    );
  }
  // «انضم فلان إلى المحادثة»: سطر بالنص
  if (m.kind === 'join') {
    return (
      <View style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accentSoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5, marginVertical: 6 }}>
        <Ionicons name="person-add" size={13} color={colors.accent} />
        <T w="semibold" size={12} color={colors.accent}>{tr(m.body)}</T>
      </View>
    );
  }
  // الرد التلقائي: بطاقة هادئة من فريق الدعم
  if (m.kind === 'auto') {
    return (
      <View style={{ alignSelf: 'flex-start', maxWidth: '86%', flexDirection: 'row', gap: 10, backgroundColor: colors.card, borderRadius: 18, padding: 12, borderWidth: 1, borderColor: colors.line }}>
        <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="sparkles" size={15} color={colors.accent} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <T w="semibold" size={13} color={colors.accent}>{tr('رد تلقائي')}</T>
          <T size={15} style={{ lineHeight: 23 }}>{tr(m.body)}</T>
          <T size={11} color={colors.faint}>{fmtTime(m.createdAt)}</T>
        </View>
      </View>
    );
  }
  const mine = !m.fromStaff;
  const bg = mine ? colors.accent : colors.card;
  const fg = mine ? colors.white : colors.text;
  const time = <T size={11} color={mine ? 'rgba(255,255,255,0.8)' : colors.faint} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', marginTop: 2 }}>{m.pending ? tr('جارٍ الإرسال...') : m.failed ? tr('تعذّر الإرسال') : fmtTime(m.createdAt)}</T>;
  let content: React.ReactNode = null;
  if (m.kind === 'image' && m.mediaUrl) {
    const w = 220, ratio = m.media?.width && m.media?.height ? m.media.height / m.media.width : 1;
    content = (
      <Pressable onPress={() => onOpen({ type: 'image', url: m.mediaUrl!, mime: m.media?.type })} accessibilityRole="imagebutton" accessibilityLabel={tr('صورة')}>
        <Image source={{ uri: m.mediaUrl }} style={{ width: w, height: Math.min(300, Math.max(120, w * ratio)), borderRadius: 14 }} contentFit="cover" />
      </Pressable>
    );
  } else if (m.kind === 'video' && m.mediaUrl) {
    content = (
      <Pressable onPress={() => onOpen({ type: 'video', url: m.mediaUrl!, mime: m.media?.type })} accessibilityRole="button" accessibilityLabel={tr('فيديو')}
        style={{ width: 220, height: 140, borderRadius: 14, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="play-circle" size={52} color="#fff" />
      </Pressable>
    );
  } else if ((m.kind === 'file' || m.kind === 'audio') && m.mediaUrl) {
    content = (
      <Pressable onPress={() => Linking.openURL(m.mediaUrl!)} accessibilityRole="link" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minWidth: 180 }}>
        <View style={{ width: 40, height: 46, borderRadius: 10, backgroundColor: mine ? 'rgba(255,255,255,0.22)' : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={m.kind === 'audio' ? 'musical-notes' : 'document-text'} size={22} color={mine ? '#fff' : colors.accent} />
        </View>
        <T w="medium" size={14} color={fg} numberOfLines={2} style={{ flex: 1 }}>{m.body || tr('ملف')}</T>
      </Pressable>
    );
  }
  return (
    <View style={{ alignSelf: mine ? 'flex-start' : 'flex-end', maxWidth: '82%', marginVertical: 2 }}>
      <View style={{ backgroundColor: content && m.kind !== 'file' ? 'transparent' : bg, borderRadius: 18, ...(mine ? dir.bottomStart(6) : dir.bottomEnd(6)), paddingHorizontal: content && m.kind !== 'file' ? 0 : 12, paddingVertical: content && m.kind !== 'file' ? 0 : 8, opacity: m.pending ? 0.7 : 1 }}>
        {content}
        {m.kind === 'text' ? <T size={16} color={fg} style={{ lineHeight: 24 }} selectable>{m.body}</T> : null}
        {content && m.kind !== 'file' ? null : time}
      </View>
      {content && m.kind !== 'file' ? <View style={{ paddingHorizontal: 4 }}>{time}</View> : null}
    </View>
  );
}

export default function SupportScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const [thread, setThread] = useState<SupportThread | null>(null);
  const [msgs, setMsgs] = useState<SupportMsg[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [viewer, setViewer] = useState<ViewerItem | null>(null);
  const lastAt = useRef(0);
  const listRef = useRef<FlatList<SupportMsg>>(null);
  const isVisitor = !me || !me.id;
  const supportF = useFeatures()('support');

  // زر «التحدّث مع فريق الدعم» يبين تحت آخر جواب لمدار، لحد ما يرد إنسان أو ينطلب التحويل
  const humanOn = (() => {
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      if (m.kind === 'madar') return m.id;
      if (m.fromStaff && m.kind !== 'join') return null;
    }
    return null;
  })();
  const toHuman = useCallback(async () => {
    try {
      const r = await supportHuman();
      if (r.message) { const msg = r.message; setMsgs((c) => (c.some((x) => x.id === msg.id) ? c : [...c, msg])); }
    } catch (e: any) { notice(tr('تعذّر الإرسال'), e.message); }
  }, []);

  const merge = useCallback((incoming: SupportMsg[]) => {
    if (!incoming.length) return;
    for (const m of incoming) lastAt.current = Math.max(lastAt.current, m.createdAt);
    setMsgs((cur) => {
      const ids = new Set(cur.map((m) => m.id));
      const add = incoming.filter((m) => !ids.has(m.id));
      if (add.some((m) => m.fromStaff)) haptic.success();
      return add.length ? [...cur, ...add] : cur;
    });
  }, []);

  const load = useCallback(async (full = false) => {
    try {
      const r = await supportThread(full ? 0 : lastAt.current);
      setThread(r.thread);
      if (full) { setMsgs(r.messages); lastAt.current = r.messages.length ? r.messages[r.messages.length - 1].createdAt : 0; } else merge(r.messages);
    } catch {} finally { setLoading(false); }
  }, [merge]);

  useEffect(() => { load(true); }, [load]);
  // تحديث كل 3 ثواني والشاشة مفتوحة، ولحظياً للمسجّلين
  useFocusEffect(useCallback(() => {
    const t = setInterval(() => load(false), 3000);
    return () => clearInterval(t);
  }, [load]));
  useEffect(() => realtime.on((ev: any) => {
    if (ev.type === 'support' && ev.message) merge([ev.message]);
    if (ev.type === 'support.status') load(true);
  }), [merge, load]);

  const start = async () => {
    if (isVisitor && name.trim().length < 2) return notice(tr('اكتب اسمك'), tr('لنعرف كيف نناديك'));
    setBusy(true);
    try {
      const th = await supportStart(isVisitor ? name.trim() : undefined);
      setThread(th); setMsgs([]); lastAt.current = 0;
      if (isVisitor) visitorPushToken().then((t) => t && supportPush(t));
    } catch (e: any) { notice(tr('تعذّر فتح المحادثة'), e.message); } finally { setBusy(false); }
  };

  const send = async () => {
    const body = text.trim();
    if (!body || !thread) return;
    setText('');
    const temp: SupportMsg = { id: 'tmp' + Date.now(), fromStaff: false, kind: 'text', body, createdAt: Date.now(), pending: true };
    setMsgs((c) => [...c, temp]);
    haptic.select();
    try {
      const m = await supportSend({ body });
      const auto = m.auto;
      delete m.auto;
      lastAt.current = Math.max(lastAt.current, m.createdAt, auto ? auto.createdAt : 0);
      setMsgs((c) => {
        const next = c.map((x) => (x.id === temp.id ? m : x));
        return auto && !next.some((x) => x.id === auto.id) ? [...next, auto] : next;
      });
      if (auto) setTimeout(() => haptic.success(), 500);
    } catch (e: any) {
      setMsgs((c) => c.map((x) => (x.id === temp.id ? { ...x, pending: false, failed: true } : x)));
      notice(tr('تعذّر الإرسال'), e.message);
    }
  };

  const sendMedia = async (uri: string, type: string, fileName?: string, size?: number, extra?: any) => {
    if (size && size > MAX_MB * 1024 * 1024) return notice(tr('الملف كبير'), tr('الحد الأقصى {0} ميغابايت', MAX_MB));
    const kind: SupportMsg['kind'] = type.startsWith('image/') ? 'image' : type.startsWith('video/') ? 'video' : 'file';
    const temp: SupportMsg = { id: 'tmp' + Date.now(), fromStaff: false, kind, body: fileName || '', createdAt: Date.now(), pending: true, mediaUrl: kind === 'file' ? undefined : uri };
    setMsgs((c) => [...c, temp]);
    try {
      const up = await supportUpload(uri, type, fileName);
      const m = await supportSend({ mediaKey: up.key, name: fileName, ...extra });
      lastAt.current = Math.max(lastAt.current, m.createdAt);
      setMsgs((c) => c.map((x) => (x.id === temp.id ? m : x)));
    } catch (e: any) {
      setMsgs((c) => c.filter((x) => x.id !== temp.id));
      notice(tr('فشل الرفع'), e.message);
    }
  };
  const attachMedia = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.8, videoMaxDuration: 120 });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    sendMedia(a.uri, a.mimeType || (a.type === 'video' ? 'video/mp4' : 'image/jpeg'), a.fileName || undefined, a.fileSize, { width: a.width, height: a.height });
  };
  const attachFile = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    sendMedia(a.uri, a.mimeType || 'application/pdf', a.name, a.size);
  };

  const agent = thread?.agent || null;
  const closed = thread?.status === 'closed';
  const title = agent ? agent.name : tr('الدعم المباشر');
  const subtitle = agent ? (agent.founder ? tr(agent.title || 'المؤسس والمالك') : tr(agent.title || 'فريق الدعم')) : tr('يرد عليك فريق عراق فيت بأسرع وقت');

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <View style={{ paddingTop: insets.top + 6, paddingBottom: 8, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderBottomWidth: 0.5, borderBottomColor: colors.line }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
        </Pressable>
        <Pressable disabled={!agent?.founder} onPress={() => router.push('/founder')} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }} accessibilityRole={agent?.founder ? 'button' : undefined}>
          <AgentAvatar agent={agent} />
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <T w="semibold" size={16} numberOfLines={1}>{title}</T>
              {agent?.founder ? <BadgeIcon type="founder" size={16} /> : null}
            </View>
            <T size={12} color={agent?.founder ? colors.text2 : colors.muted} numberOfLines={1}>{subtitle}</T>
          </View>
        </Pressable>
      </View>

      {!supportF.on ? <FeatureLocked f={supportF} title={tr('الدعم المباشر')} /> : loading ? <SkeletonBubbles /> : !thread ? (
        <View style={{ flex: 1, padding: 22, justifyContent: 'center', gap: 16 }}>
          <View style={{ alignItems: 'center', gap: 12 }}>
            <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="headset" size={40} color={colors.accent} />
            </View>
            <T w="bold" size={24} style={{ textAlign: 'center', lineHeight: 34 }}>{tr('الدعم المباشر')}</T>
            <T size={15} color={colors.muted} style={{ textAlign: 'center', lineHeight: 24 }}>{tr('اكتب مشكلتك وسيرد عليك فريق عراق فيت مباشرة. يمكنك إرسال الصور والفيديو والملفات.')}</T>
          </View>
          {isVisitor ? (
            <TextInput value={name} onChangeText={setName} placeholder={tr('اسمك')} placeholderTextColor={colors.faint} style={inputStyle} returnKeyType="go" onSubmitEditing={start} accessibilityLabel={tr('اسمك')} maxLength={40} />
          ) : null}
          <Button title={tr('ابدأ المحادثة')} kind="accent" loading={busy} onPress={start} />
        </View>
      ) : (
        <>
          <FlatList
            ref={listRef}
            data={msgs}
            keyExtractor={(m) => m.id}
            contentContainerStyle={{ padding: 12, paddingBottom: 16, gap: 4 }}
            onContentSizeChange={() => listRef.current?.scrollToEnd({ animated: false })}
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            ListHeaderComponent={
              <View style={{ alignItems: 'center', marginBottom: 10, gap: 6 }}>
                <View style={{ backgroundColor: colors.card, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 6 }}>
                  <T size={12} color={colors.muted}>{fmtDay(thread.createdAt)}</T>
                </View>
                <T size={13} color={colors.muted} style={{ textAlign: 'center', paddingHorizontal: 20 }}>{tr('أهلاً بك في الدعم المباشر 👋 اكتب سؤالك وسنرد عليك هنا، وسيصلك إشعار.')}</T>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'center', backgroundColor: colors.accentSoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6, marginTop: 6 }}>
                  <Ionicons name="sparkles" size={14} color={colors.accent} />
                  <T w="semibold" size={12} color={colors.accent}>{tr('مدار، المساعد الذكي، يجاوبك فوراً على الأسئلة البسيطة')}</T>
                </View>
              </View>
            }
            renderItem={({ item }) => <Bubble m={item} onOpen={setViewer} onHuman={item.id === humanOn ? toHuman : undefined} />}
          />
          {closed ? (
            <View style={{ padding: 14, paddingBottom: insets.bottom + 14, backgroundColor: colors.card, gap: 10, borderTopWidth: 0.5, borderTopColor: colors.line }}>
              <T size={14} color={colors.muted} style={{ textAlign: 'center' }}>{tr('أُغلقت هذه المحادثة. إذا كان لديك سؤال آخر، افتح محادثة جديدة.')}</T>
              <Button title={tr('محادثة جديدة')} kind="accent" loading={busy} onPress={start} />
            </View>
          ) : (
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, paddingHorizontal: 8, paddingTop: 8, paddingBottom: insets.bottom + 8, backgroundColor: colors.card, borderTopWidth: 0.5, borderTopColor: colors.line }}>
              <Pressable onPress={attachMedia} onLongPress={attachFile} accessibilityRole="button" accessibilityLabel={tr('إرفاق صورة أو فيديو')} accessibilityHint={tr('اضغط مطولاً لإرفاق ملف PDF')} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="attach" size={27} color={colors.muted} />
              </Pressable>
              <TextInput value={text} onChangeText={setText} placeholder={tr('اكتب رسالتك...')} placeholderTextColor={colors.faint} multiline
                style={{ flex: 1, minHeight: 42, maxHeight: 130, backgroundColor: colors.field, borderRadius: 21, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 10, fontSize: 16, color: colors.text, fontFamily: 'IBMPlexSansArabic_400Regular', textAlign: 'right', writingDirection: 'rtl' }}
                accessibilityLabel={tr('اكتب رسالتك...')} />
              <Pressable onPress={send} disabled={!text.trim()} accessibilityRole="button" accessibilityLabel={tr('إرسال')} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: text.trim() ? colors.accent : colors.track, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="arrow-up" size={22} color="#fff" />
              </Pressable>
            </View>
          )}
        </>
      )}
      {viewer ? <MediaViewer item={viewer} canSave onClose={() => setViewer(null)} /> : null}
    </KeyboardAvoidingView>
  );
}
