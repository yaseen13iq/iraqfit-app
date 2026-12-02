/* eslint-disable react-hooks/refs -- React Compiler غير مفعّل؛ الـrefs تُقرأ فقط داخل معالجات اللمس (PanResponder) وقيم Animated، وهذا هو النمط الصحيح لـ RN */
// شاشة المحادثة المشتركة بين المشترك والمدرب
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, FlatList, Platform, Pressable, TextInput, View } from 'react-native';
import Reanimated, { FadeInDown } from 'react-native-reanimated';
import { useEnter } from '@/lib/motion';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { Modal } from '@/components/Modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@/components/Icon';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { NameBadge } from '@/components/BadgeIcon';
import { Empty, T, Avatar, inputStyle } from './ui';
import { colors, dir, fmtTime, fmtDay, fmtDuration, fmtSize, chev } from '@/lib/theme';
import { useNow } from '@/lib/useNow';
import type { Message, Badge } from '@/lib/api';
import { useChat } from '@/lib/useChat';
import { useSession } from '@/lib/session';
import { CallPill, SystemCard, LocationCard, ExerciseCard, SurveyCard, CheckinCard, kindLabel } from './MessageCards';
import { notice, confirm } from '@/lib/confirm';
import { shareFile, videoThumb } from '@/lib/media';
import { Composer } from './chat/Composer';
import { VoicePlayer } from './chat/VoicePlayer';
import { MediaViewer, type ViewerItem } from './chat/MediaViewer';
import { CustomSticker, Sticker, isBigEmoji } from './chat/Stickers';
import { ChatWallpaper } from './chat/Wallpaper';
import { Glass, hasLiquidGlass } from './Glass';
import { wallById } from '@/lib/wallpapers';
import { useAutoDownload } from '@/lib/autoDownload';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';
import { SkeletonBubbles } from '@/components/Skeleton';

export const REACTIONS = ['❤️', '👍', '🔥', '😂', '😮', '🙏', '💪'];

function VideoThumb({ m, onOpen }: { m: Message; onOpen: (poster: string | null) => void }) {
  useTheme();
  const [thumb, setThumb] = useState<string | null>(null);
  const cover = m.media?.coverUrl || null;
  useEffect(() => {
    if (cover) return;
    let alive = true;
    videoThumb(m.mediaUrl, m.id).then((u) => { if (alive) setThumb(u); });
    return () => { alive = false; };
  }, [m.mediaUrl, m.id, m.pending, cover]);
  const w = 230;
  const h = m.media?.width && m.media?.height ? Math.min(300, Math.max(130, (w * m.media.height) / m.media.width)) : 160;
  return (
    <Pressable onPress={() => m.mediaUrl && onOpen(cover || thumb)} accessibilityRole="button" accessibilityLabel={tr('تشغيل الفيديو')}
      style={{ width: w, height: h, borderRadius: 18, overflow: 'hidden', backgroundColor: '#1C1C22', alignItems: 'center', justifyContent: 'center' }}>
      {cover || thumb ? <Image source={{ uri: cover || thumb! }} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" transition={150} /> : null}
      <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: 'rgba(0,0,0,0.45)', borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.7)', alignItems: 'center', justifyContent: 'center' }}>
        {m.pending ? <ActivityIndicator color="#fff" /> : <Ionicons name="play" size={26} color="#fff" style={{ marginLeft: 3 }} />}
      </View>
      {m.media?.duration ? (
        <View style={{ position: 'absolute', top: 8, left: 8, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 2 }}>
          <T w="semibold" size={12} color="#fff">{fmtDuration(m.media.duration)}</T>
        </View>
      ) : null}
    </Pressable>
  );
}

function Reactions({ r, mine, onPress }: { r?: Message['reactions']; mine: boolean; onPress: (e: string) => void }) {
  useTheme();
  const list = [r?.coach, r?.member].filter(Boolean) as string[];
  if (!list.length) return null;
  const grouped = list.reduce((a: Record<string, number>, e) => { a[e] = (a[e] || 0) + 1; return a; }, {});
  return (
    <View style={{ flexDirection: 'row', gap: 4, marginTop: -6, alignSelf: mine ? 'flex-start' : 'flex-end', ...(mine ? dir.start(6) : dir.end(6)) }}>
      {Object.entries(grouped).map(([e, n]) => (
        <Pressable key={e} onPress={() => onPress(e)} accessibilityRole="button" accessibilityLabel={tr('تفاعل {0}', e)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 2, backgroundColor: colors.card, borderRadius: 13, paddingHorizontal: 7, paddingVertical: 2, borderWidth: 1, borderColor: colors.line, shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } }}>
          <T size={14}>{e}</T>
          {n > 1 ? <T w="semibold" size={11} color={colors.muted}>{n}</T> : null}
        </Pressable>
      ))}
    </View>
  );
}

// صورة/فيديو ما تنزل تلقائياً على بيانات الهاتف: نعرض حجمها وزر تنزيل
function DownloadCard({ m, w, h, onLoad, video }: { m: Message; w: number; h: number; onLoad: () => void; video?: boolean }) {
  useTheme();
  return (
    <Pressable onPress={onLoad} accessibilityRole="button" accessibilityLabel={tr('تنزيل')}
      style={{ width: w, height: h, borderRadius: 18, backgroundColor: colors.placeholder, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name="arrow-down" size={26} color="#fff" />
      </View>
      <T w="semibold" size={13} color={colors.muted}>{video ? tr('فيديو') : tr('صورة')}{m.media?.size ? ' · ' + fmtSize(m.media.size) : ''}</T>
    </Pressable>
  );
}

function Bubble({ m, mine, quoted, read, receipts, highlight, onLong, onOpen, onRetry, onCallBack, onDouble, onReact }: {
  m: Message; mine: boolean; quoted?: Message | null; read: boolean; receipts: boolean; highlight?: boolean;
  onLong: (m: Message) => void; onOpen: (v: ViewerItem) => void; onRetry: (m: Message) => void; onCallBack?: (k: 'audio' | 'video') => void; onDouble: (m: Message) => void; onReact: (m: Message, e: string) => void;
}) {
  const { device } = useTheme();
  const walled = wallById(device.wallpaper).kind !== 'none';
  const fs = device.chatFont || 16.5;
  const dl = useAutoDownload(m.id);
  const lastTap = useRef(0);
  const single = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pop = useRef(new Animated.Value(1)).current;
  if (m.kind === 'call') return <CallPill m={m} onCallBack={onCallBack} />;
  if (m.kind === 'system') return <SystemCard m={m} />;

  const bg = mine ? colors.accent : walled ? colors.card : colors.bubble;
  const fg = mine ? colors.white : colors.text;
  const align = mine ? 'flex-start' : 'flex-end';
  const corner = mine ? dir.bottomStart(6) : dir.bottomEnd(6);
  const media = m.kind === 'image' || m.kind === 'video';
  // ملصق أو رسالة إيموجي فقط: بدون فقاعة
  const sticker = m.media?.sticker;
  const bare = !!sticker || (m.kind === 'text' && isBigEmoji(m.body));

  // ضغطتين = تفاعل سريع، وضغطة وحدة تفتح الصورة/الفيديو
  const press = (open?: () => void) => {
    const t = Date.now();
    if (t - lastTap.current < 280) {
      lastTap.current = 0;
      if (single.current) { clearTimeout(single.current); single.current = null; }
      Animated.sequence([Animated.timing(pop, { toValue: 0.94, duration: 80, useNativeDriver: true }), Animated.spring(pop, { toValue: 1, useNativeDriver: true, friction: 4 })]).start();
      onDouble(m);
      return;
    }
    lastTap.current = t;
    if (open) single.current = setTimeout(() => { single.current = null; open(); }, 260);
  };

  const meta = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3, alignSelf: mine ? 'flex-end' : 'flex-start', marginTop: 2, direction: 'ltr' }}>
      {m.editedAt ? <T size={11} color={mine ? 'rgba(255,255,255,0.75)' : colors.faint}>{tr('معدّلة')}</T> : null}
      <T size={11} color={media || bare ? '#fff' : mine ? 'rgba(255,255,255,0.8)' : colors.faint}>{fmtTime(m.createdAt)}</T>
      {mine ? (m.pending ? <Ionicons name="time-outline" size={12} color="#E0E0FF" /> : m.failed ? null
        : <Ionicons name={receipts && read ? 'checkmark-done' : 'checkmark'} size={15} color={receipts && read ? '#A5F3FC' : media || bare ? '#fff' : 'rgba(255,255,255,0.85)'} />) : null}
    </View>
  );

  let content: React.ReactNode;
  let open: (() => void) | undefined;
  if (m.kind === 'image' && sticker === 'custom') {
    content = <CustomSticker url={m.mediaUrl} caption={m.media?.caption} color={m.media?.color} outline={m.media?.outline !== false} size={150} />;
  } else if (m.kind === 'image') {
    const w = 230, h = m.media?.width && m.media?.height ? Math.min(320, Math.max(140, (w * m.media.height) / m.media.width)) : 240;
    open = () => m.mediaUrl && onOpen({ url: m.mediaUrl, type: 'image', mime: m.media?.type });
    content = !mine && !dl.show ? <DownloadCard m={m} w={w} h={h} onLoad={dl.load} /> : (
      <View>
        <Image source={{ uri: m.mediaUrl }} style={{ width: w, height: h, borderRadius: 18, backgroundColor: colors.placeholder }} contentFit="cover" transition={150} recyclingKey={m.id} />
        <View style={{ position: 'absolute', bottom: 6, ...(mine ? dir.start(8) : dir.end(8)), backgroundColor: 'rgba(0,0,0,0.42)', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 }}>{meta}</View>
      </View>
    );
  } else if (m.kind === 'video') {
    content = (
      <View>
        {!mine && !dl.show ? <DownloadCard m={m} w={230} h={160} onLoad={dl.load} video /> : <VideoThumb m={m} onOpen={(poster) => press(() => m.mediaUrl && onOpen({ url: m.mediaUrl, type: 'video', mime: m.media?.type, poster }))} />}
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 6, ...(mine ? dir.start(8) : dir.end(8)), backgroundColor: 'rgba(0,0,0,0.42)', borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1 }}>{meta}</View>
      </View>
    );
  } else if (m.kind === 'audio') content = <VoicePlayer id={m.id} url={m.mediaUrl} duration={m.media?.duration} mine={mine} />;
  else if (m.kind === 'file') {
    open = () => m.mediaUrl && shareFile(m.mediaUrl, m.media?.type, m.media?.name).catch(() => {});
    content = (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, width: 236 }}>
        <View style={{ width: 44, height: 50, borderRadius: 10, backgroundColor: mine ? 'rgba(255,255,255,0.22)' : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="document-text" size={22} color={mine ? '#fff' : colors.accent} />
          <T w="bold" size={9} color={mine ? colors.white : colors.accent}>PDF</T>
        </View>
        <View style={{ flex: 1 }}>
          <T w="semibold" size={14} color={fg} numberOfLines={2}>{m.body || m.media?.name || tr('ملف')}</T>
          <T size={12} color={mine ? 'rgba(255,255,255,0.8)' : colors.muted}>{tr('{0} · اضغط للفتح', fmtSize(m.media?.size))}</T>
        </View>
      </View>
    );
  } else if (m.kind === 'location') content = <LocationCard m={m} mine={mine} />;
  else if (m.kind === 'exercise') content = <ExerciseCard m={m} mine={mine} />;
  else if (m.kind === 'survey') content = <SurveyCard m={m} mine={mine} />;
  else if (m.kind === 'checkin') content = <CheckinCard m={m} mine={mine} />;
  else if (sticker) content = <Sticker id={sticker} size={150} />;
  else if (bare) content = <T size={m.body.trim().length <= 2 ? 64 : 48} style={{ lineHeight: m.body.trim().length <= 2 ? 80 : 62 }}>{m.body.trim()}</T>;
  else content = <T size={fs} color={fg} selectable={Platform.OS === 'web'} style={{ lineHeight: Math.round(fs * 1.45) }}>{m.body}</T>;

  return (
    <View style={{ alignSelf: align, maxWidth: '82%', marginVertical: m.reactions && (m.reactions.coach || m.reactions.member) ? 4 : 1.5 }}>
      <Animated.View style={{ transform: [{ scale: pop }], borderRadius: 22, padding: highlight ? 3 : 0, backgroundColor: highlight ? '#FDE68A' : 'transparent' }}>
        <Pressable onPress={() => press(open)} onLongPress={() => !m.pending && onLong(m)} delayLongPress={280}
          style={[{ backgroundColor: media || bare ? 'transparent' : bg, borderRadius: 20, paddingHorizontal: media || bare ? 0 : 12, paddingTop: media || bare ? 0 : 7, paddingBottom: media || bare ? 0 : 6, opacity: m.pending ? 0.75 : 1 }, media || bare ? null : corner]}>
          {quoted ? (
            <View style={{ flexDirection: 'row', gap: 8, backgroundColor: mine ? 'rgba(255,255,255,0.16)' : colors.accentSoft, borderRadius: 10, padding: 7, marginBottom: 6, marginTop: media ? 0 : 2 }}>
              <View style={{ width: 3, borderRadius: 2, backgroundColor: mine ? colors.white : colors.accent }} />
              <View style={{ flex: 1 }}>
                <T w="semibold" size={12} color={mine ? colors.white : colors.accent}>{quoted.fromCoach ? tr('المدرب') : tr('المشترك')}</T>
                <T size={12} color={mine ? 'rgba(255,255,255,0.85)' : colors.muted} numberOfLines={1}>{kindLabel(quoted)}</T>
              </View>
            </View>
          ) : null}
          {content}
          {bare ? <View style={{ alignSelf: mine ? 'flex-end' : 'flex-start', backgroundColor: 'rgba(0,0,0,0.38)', borderRadius: 10, paddingHorizontal: 7, paddingVertical: 1, marginTop: 2 }}>{meta}</View> : media ? null : meta}
        </Pressable>
      </Animated.View>
      <Reactions r={m.reactions} mine={mine} onPress={(e) => onReact(m, e)} />
      {m.failed ? (
        <Pressable onPress={() => onRetry(m)} style={{ alignSelf: mine ? 'flex-start' : 'flex-end', flexDirection: 'row', gap: 4, alignItems: 'center', paddingVertical: 4 }}>
          <Ionicons name="alert-circle" size={14} color={colors.danger} />
          <T size={12} color={colors.danger}>{tr('لم تُرسل، اضغط للمحاولة مرة ثانية')}</T>
        </Pressable>
      ) : null}
    </View>
  );
}

function TypingDots({ bg }: { bg: string }) {
  useTheme();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(a, { toValue: 3, duration: 1100, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [a]);
  return (
    <View style={{ alignSelf: 'flex-end', flexDirection: 'row', gap: 4, backgroundColor: bg, borderRadius: 18, paddingHorizontal: 14, paddingVertical: 13, marginTop: 4 }} accessibilityLabel={tr('يكتب الآن')}>
      {[0, 1, 2].map((i) => (
        <Animated.View key={i} style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: colors.faint,
          opacity: a.interpolate({ inputRange: [0, 1, 2, 3], outputRange: i === 0 ? [1, 0.35, 0.35, 1] : i === 1 ? [0.35, 1, 0.35, 0.35] : [0.35, 0.35, 1, 0.35] }) }} />
      ))}
    </View>
  );
}

type Action = { label: string; icon: any; danger?: boolean; run: () => void };

// قائمة الضغطة المطولة: شريط التفاعلات + الأوامر
function MessageMenu({ m, mine, actions, reactions, current, onReact, onClose }: { m: Message; mine: boolean; actions: Action[]; reactions: string[]; current?: string; onReact: (e: string) => void; onClose: () => void }) {
  useTheme();
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => { Animated.spring(a, { toValue: 1, useNativeDriver: true, damping: 18, stiffness: 260 }).start(); }, [a]);
  const preview = m.kind === 'text' ? m.body : kindLabel(m);
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(10,10,14,0.55)', justifyContent: 'center', padding: 18 }} onPress={onClose}>
        <Animated.View style={{ gap: 10, alignItems: mine ? 'flex-start' : 'flex-end', transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }], opacity: a }}>
          <Glass fallback="card" interactive style={{ flexDirection: 'row', gap: 2, borderRadius: 30, paddingHorizontal: 8, paddingVertical: 6, shadowColor: '#000', shadowOpacity: 0.25, shadowRadius: 16, direction: 'ltr' }}>
            {reactions.map((e) => (
              <Pressable key={e} onPress={() => { onClose(); onReact(e); }} accessibilityRole="button" accessibilityLabel={tr('تفاعل {0}', e)}
                style={({ pressed }) => ({ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: current === e ? colors.accentSoft : 'transparent', transform: [{ scale: pressed ? 1.25 : 1 }] })}>
                <T size={25}>{e}</T>
              </Pressable>
            ))}
          </Glass>
          <View style={{ maxWidth: '86%', backgroundColor: mine ? colors.accent : colors.card, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 10 }}>
            <T size={15} color={mine ? '#fff' : colors.text} numberOfLines={6}>{preview}</T>
          </View>
          <Glass fallback="card" style={{ width: 250, borderRadius: 18, overflow: 'hidden' }}>
            {actions.map((x, i) => (
              <Pressable key={x.label} onPress={() => { onClose(); setTimeout(x.run, 120); }} accessibilityRole="button"
                style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 13, backgroundColor: pressed ? colors.bg : 'transparent', borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.line })}>
                <T size={16} color={x.danger ? colors.danger : colors.text}>{x.label}</T>
                {String(x.icon).startsWith('mci:')
                  ? <MaterialCommunityIcons name={String(x.icon).slice(4) as any} size={20} color={x.danger ? colors.danger : colors.text} />
                  : <Ionicons name={x.icon} size={20} color={x.danger ? colors.danger : colors.text} />}
              </Pressable>
            ))}
          </Glass>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

export function ChatView({ mode, memberId, header, extraActions, savedReplies, disabled, disabledText, pinnedLabel, onCallBack, canSave: canSaveProp, inTabs }: {
  inTabs?: boolean;
  mode: 'member' | 'coach'; memberId: string; header: React.ReactNode | ((h: { openSearch: () => void; typing: boolean }) => React.ReactNode); onCallBack?: (k: 'audio' | 'video') => void;
  extraActions?: (m: Message, helpers: { setPinned: (id: string | null) => void; markDeleted: (id: string) => void }) => { label: string; danger?: boolean; run: () => void; icon?: any }[];
  savedReplies?: (h: { upsert: (m: Message) => void; replyTo: Message | null; clearReply: () => void }) => React.ReactNode; disabled?: boolean; disabledText?: string; pinnedLabel?: string; canSave?: boolean;
}) {
  const { device } = useTheme();
  const walled = wallById(device.wallpaper).kind !== 'none';
  const en = useEnter();
  const chat = useChat(mode, memberId);
  const { me } = useSession();
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [menu, setMenu] = useState<Message | null>(null);
  const [viewer, setViewer] = useState<ViewerItem | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [showDown, setShowDown] = useState(false);
  const scrolledUp = useRef(false);
  const downTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const inputRef = useRef<React.ComponentRef<typeof TextInput> | null>(null);
  const now = useNow();
  const listRef = useRef<FlatList>(null);
  const byId = useMemo(() => new Map(chat.messages.map((m) => [m.id, m])), [chat.messages]);
  const data = useMemo(() => [...chat.messages].reverse(), [chat.messages]);
  const pinned = chat.pinnedId ? byId.get(chat.pinnedId) : null;
  const mineOf = useCallback((m: Message) => (mode === 'member' ? !m.fromCoach : m.fromCoach), [mode]);
  const quick = me?.prefs?.quickReaction || '❤️';
  const reactions = useMemo(() => [quick, ...REACTIONS.filter((e) => e !== quick)].slice(0, 7), [quick]);
  const canSave = canSaveProp ?? (mode === 'coach' ? true : me?.permissions?.canSaveMedia !== false);
  const side = mode === 'coach' ? 'coach' : 'member';

  // سهم النزول لآخر المحادثة: يظهر مع اللمس إذا صاعد فوق، ويختفي بعد ثانيتين
  const poke = useCallback(() => {
    if (!scrolledUp.current && !chat.detached) return;
    setShowDown(true);
    if (downTimer.current) clearTimeout(downTimer.current);
    downTimer.current = setTimeout(() => setShowDown(false), 2000);
  }, [chat.detached]);
  useEffect(() => () => { if (downTimer.current) clearTimeout(downTimer.current); }, []);
  const toBottom = () => {
    setShowDown(false);
    if (chat.detached) chat.reload();
    else listRef.current?.scrollToOffset({ offset: 0, animated: true });
  };

  // بعد فتح نتيجة بحث: ننزل للرسالة نفسها ونضويها
  useEffect(() => {
    if (!chat.highlight) return;
    const i = data.findIndex((m) => m.id === chat.highlight);
    if (i < 0) return;
    const t = setTimeout(() => { try { listRef.current?.scrollToIndex({ index: i, viewPosition: 0.5, animated: true }); } catch {} }, 120);
    return () => clearTimeout(t);
  }, [chat.highlight, data]);

  const react = useCallback((m: Message, e: string) => {
    haptic.tap();
    chat.react(m, e);
  }, [chat]);

  const own = menu ? mineOf(menu) && !['call', 'system', 'survey', 'checkin'].includes(menu.kind) : false;
  const editable = !!menu && own && menu.kind === 'text' && !menu.media?.sticker && now - menu.createdAt < 48 * 3600000;
  const actions: Action[] = menu ? [
    { label: tr('ردّ'), icon: 'arrow-undo-outline', run: () => { setReplyTo(menu); setTimeout(() => inputRef.current?.focus(), 150); } },
    ...(menu.kind === 'text' ? [{ label: tr('نسخ'), icon: 'copy-outline', run: () => { Clipboard.setStringAsync(menu.body); haptic.select(); } }] : []),
    ...(editable ? [{ label: tr('تعديل'), icon: 'pencil-outline', run: () => { setReplyTo(null); setEditing(menu); setTimeout(() => inputRef.current?.focus(), 150); } }] : []),
    ...((menu.kind === 'image' || menu.kind === 'video') && canSave && menu.mediaUrl ? [{ label: tr('فتح وحفظ'), icon: 'download-outline', run: () => setViewer({ url: menu.mediaUrl!, type: menu.kind as 'image' | 'video', mime: menu.media?.type }) }] : []),
    ...(extraActions ? extraActions(menu, { setPinned: chat.setPinnedId, markDeleted: chat.markDeleted }).map((x) => ({ icon: x.icon || (x.label.includes('تثبيت') || x.label.includes('ثبّت') ? 'mci:pin-outline' : 'ellipsis-horizontal'), ...x })) : []),
    ...(own ? [{ label: tr('حذف للطرفين'), icon: 'trash-outline', danger: true, run: async () => {
      if (await confirm(tr('حذف الرسالة'), tr('ستُحذف نهائياً لديك ولدى ') + (mode === 'member' ? tr('المدرب') : tr('المشترك')) + '.', tr('حذف'), true)) chat.remove(menu.id).catch((e) => notice(tr('تعذّر الحذف'), e.message));
    } }] : [])
  ] : [];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.card }} behavior="padding">
      <ChatWallpaper />
      {typeof header === 'function' ? header({ openSearch: () => setSearchOpen(true), typing: chat.typing }) : header}
      {searchOpen ? <ChatSearch search={chat.search} onClose={() => setSearchOpen(false)} onPick={(m) => { setSearchOpen(false); chat.jumpTo(m).catch(() => {}); }} /> : null}
      {pinned ? (
        <Pressable onPress={() => chat.jumpTo(pinned).catch(() => {})}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 9, backgroundColor: colors.barBg, borderBottomWidth: 0.5, borderBottomColor: colors.line }}>
          <View style={{ width: 3, alignSelf: 'stretch', borderRadius: 2, backgroundColor: colors.accent }} />
          <View style={{ flex: 1 }}>
            <T w="semibold" size={12} color={colors.accent}>{pinnedLabel || tr('رسالة مثبّتة')}</T>
            <T size={13} color={colors.text2} numberOfLines={1}>{pinned.kind === 'text' ? pinned.body : pinned.body || pinned.media?.name || tr('مرفق')}</T>
          </View>
          <MaterialCommunityIcons name="pin-outline" size={18} color={colors.faint} />
        </Pressable>
      ) : null}
      <View style={{ flex: 1 }}>
      {chat.loading ? (
        <View style={{ flex: 1 }}><SkeletonBubbles /></View>
      ) : chat.error && !chat.messages.length ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 }}>
          <T size={15} color={colors.muted} style={{ textAlign: 'center' }}>{chat.error}</T>
          <Pressable onPress={chat.reload}><T w="semibold" color={colors.accent}>{tr('إعادة المحاولة')}</T></Pressable>
        </View>
      ) : (
        <FlatList
          ref={listRef}
          data={data}
          extraData={device}
          inverted
          keyExtractor={(m) => m.id}
          contentContainerStyle={{ paddingHorizontal: 10, paddingVertical: 10 }}
          onEndReached={chat.loadOlder}
          onEndReachedThreshold={0.3}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
          onScroll={(e) => { scrolledUp.current = e.nativeEvent.contentOffset.y > 380; if (!scrolledUp.current && !chat.detached) setShowDown(false); }}
          scrollEventThrottle={64}
          onScrollBeginDrag={poke}
          onTouchStart={poke}
          onScrollToIndexFailed={(info) => setTimeout(() => { try { listRef.current?.scrollToIndex({ index: info.index, viewPosition: 0.5 }); } catch {} }, 250)}
          ListHeaderComponent={chat.typing ? <TypingDots bg={walled ? colors.card : colors.bubble} /> : undefined}
          renderItem={({ item, index }) => {
            const older = data[index + 1];
            const newDay = !older || new Date(older.createdAt + 3 * 3600000).toDateString() !== new Date(item.createdAt + 3 * 3600000).toDateString();
            const mine = mineOf(item);
            const sameAsNext = data[index - 1] && mineOf(data[index - 1]) === mine && data[index - 1].kind !== 'call' && data[index - 1].kind !== 'system';
            // أحدث رسالة تدخل بحركة ناعمة من الأسفل مثل تيليجرام (القائمة مقلوبة، فالحركة تبدو صعوداً)
            return (
              <Reanimated.View entering={index === 0 ? en(FadeInDown.springify().damping(18).stiffness(220).mass(0.7)) : undefined} style={{ marginBottom: sameAsNext ? 0 : 5 }}>
                {newDay ? (
                  <View style={{ alignSelf: 'center', marginVertical: 10, backgroundColor: walled ? 'rgba(0,0,0,0.28)' : colors.bubble, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
                    <T w="semibold" size={12} color={walled ? '#fff' : colors.muted}>{fmtDay(item.createdAt)}</T>
                  </View>
                ) : null}
                <Bubble m={item} mine={mine} quoted={item.replyTo ? byId.get(item.replyTo) : null} read={mine && chat.peerReadAt >= item.createdAt} receipts={chat.receipts} highlight={chat.highlight === item.id}
                  onLong={(m) => { haptic.press(); setMenu(m); }} onOpen={setViewer} onRetry={chat.retry} onCallBack={onCallBack}
                  onDouble={(m) => react(m, quick)} onReact={(m, e) => { if (m.reactions?.[side] === e) react(m, e); }} />
              </Reanimated.View>
            );
          }}
        />
      )}
      {/* المحادثة الفارغة: خارج القائمة المقلوبة حتى ما ينقلب النص (كان يطلع معكوس على أندرويد) */}
      {!chat.loading && !chat.messages.length && !(chat.error) ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, justifyContent: 'center' }}>
          <Empty title={mode === 'member' ? tr('ابدأ المحادثة مع المدرب') : tr('لا توجد رسائل بعد.')} body={mode === 'member' ? tr('أرسل رسالة نصية أو صوتية أو صورة، وسيصلك الرد هنا.') : undefined} icon="chatbubble-ellipses-outline" />
        </View>
      ) : null}
      {showDown || chat.detached ? (
        <Pressable onPress={toBottom} accessibilityRole="button" accessibilityLabel={tr('آخر المحادثة')}
          style={({ pressed }) => ({ position: 'absolute', bottom: 14, ...dir.end(14), width: 44, height: 44, borderRadius: 22, backgroundColor: hasLiquidGlass() ? 'transparent' : colors.card, alignItems: 'center', justifyContent: 'center', borderWidth: hasLiquidGlass() ? 0 : 0.5, borderColor: colors.handle, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 4, opacity: pressed ? 0.8 : 1 })}>
          {hasLiquidGlass() ? <Glass interactive style={{ position: 'absolute', top: 0, left: 0, width: 44, height: 44, borderRadius: 22 }} /> : null}
          <Ionicons name="chevron-down" size={24} color={colors.text} />
        </Pressable>
      ) : null}
      </View>
      <Composer inTabs={inTabs} mode={mode} onSend={chat.send} onTyping={chat.notifyTyping} replyTo={replyTo} onCancelReply={() => setReplyTo(null)} disabled={disabled} disabledText={disabledText}
        editing={editing} onCancelEdit={() => setEditing(null)} onSaveEdit={(m, body) => chat.edit(m.id, body)} inputRef={inputRef}
        extraTop={savedReplies ? savedReplies({ upsert: chat.upsert, replyTo, clearReply: () => setReplyTo(null) }) : null} />
      {menu ? <MessageMenu m={menu} mine={mineOf(menu)} actions={actions} reactions={reactions} current={menu.reactions?.[side]} onReact={(e) => react(menu, e)} onClose={() => setMenu(null)} /> : null}
      {viewer ? <MediaViewer item={viewer} canSave={canSave} onClose={() => setViewer(null)} /> : null}
    </KeyboardAvoidingView>
  );
}

function ChatSearch({ search, onClose, onPick }: { search: (q: string) => Promise<Message[]>; onClose: () => void; onPick: (m: Message) => void }) {
  useTheme();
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
    <View style={{ backgroundColor: colors.card, borderBottomWidth: 0.5, borderBottomColor: colors.line, maxHeight: 360 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 10 }}>
        <View style={{ flex: 1, height: 40, borderRadius: 12, backgroundColor: colors.field, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 6 }}>
          <Ionicons name="search" size={17} color={colors.faint} />
          <TextInput value={q} onChangeText={onChange} autoFocus placeholder={tr('ابحث في المحادثة')} placeholderTextColor={colors.faint} style={[inputStyle, { flex: 1, paddingVertical: 0 }]} accessibilityLabel={tr('ابحث في المحادثة')} returnKeyType="search" />
          {busy ? <ActivityIndicator size="small" color={colors.accent} /> : null}
        </View>
        <Pressable onPress={onClose} accessibilityRole="button" hitSlop={8}><T w="semibold" size={15} color={colors.accent}>{tr('إلغاء')}</T></Pressable>
      </View>
      {items ? (
        <FlatList data={items} keyExtractor={(m) => m.id} keyboardShouldPersistTaps="handled"
          ListEmptyComponent={<T size={14} color={colors.muted} style={{ textAlign: 'center', padding: 14 }}>{tr('لا توجد نتائج')}</T>}
          renderItem={({ item }) => (
            <Pressable onPress={() => onPick(item)} accessibilityRole="button" style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 10, backgroundColor: pressed ? colors.bg : 'transparent', borderTopWidth: 0.5, borderTopColor: colors.line })}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                <T w="semibold" size={12} color={colors.accent}>{item.fromCoach ? tr('المدرب') : tr('المشترك')}</T>
                <T size={12} color={colors.faint}>{fmtDay(item.createdAt)}</T>
              </View>
              <T size={14} numberOfLines={2}>{kindLabel(item)}</T>
            </Pressable>
          )} />
      ) : null}
    </View>
  );
}

export function ChatHeader({ title, subtitle, subtitleColor, onBack, avatar, right, onPressTitle, badges }: {
  badges?: Badge[] | null; title: string; subtitle?: string; subtitleColor?: string; onBack?: () => void; avatar: React.ReactNode; right?: React.ReactNode; onPressTitle?: () => void;
}) {
  useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 6, paddingBottom: 8, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', gap: 4, borderBottomWidth: 0.5, borderBottomColor: colors.line, backgroundColor: colors.card }}>
      {onBack ? (
        <Pressable onPress={onBack} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
        </Pressable>
      ) : <View style={{ width: 8 }} />}
      <Pressable onPress={onPressTitle} disabled={!onPressTitle} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {avatar}
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}><T w="semibold" size={16} numberOfLines={1} style={{ flexShrink: 1 }}>{title}</T><NameBadge badges={badges} size={15} /></View>
          {subtitle ? <T size={12} color={subtitleColor || colors.muted} numberOfLines={1}>{subtitle}</T> : null}
        </View>
      </Pressable>
      {right}
    </View>
  );
}

export { Avatar };
