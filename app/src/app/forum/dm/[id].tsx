// محادثة خاصة بالمجتمع: نص وصور، والرد على القصص، وتحديث كل 3 ثواني
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T } from '@/components/ui';
import { FAvatar, FName } from '@/components/forum/FAvatar';
import { ActionSheet, ReportSheet } from '@/components/forum/Sheet';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, forumUpload, refreshForum, useForum, type FAuthor, at } from '@/lib/forum';
import { confirm, notice } from '@/lib/confirm';

type Msg = { id: string; sender: string; body: string; createdAt: number; deleted: boolean; mediaUrl?: string; media?: { type: string; width?: number; height?: number }; storyId?: string; pending?: boolean };

const time = (t: number) => new Date(t).toLocaleTimeString('ar-IQ-u-nu-latn', { hour: 'numeric', minute: '2-digit' });

export default function DmThread() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { id, story } = useLocalSearchParams<{ id: string; story?: string }>();
  const { me } = useForum();
  const [user, setUser] = useState<FAuthor | null>(null);
  const [items, setItems] = useState<Msg[] | null>(null);
  const [blocked, setBlocked] = useState<string | null>(null);
  const [readAt, setReadAt] = useState(0);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [sel, setSel] = useState<Msg | null>(null);
  const [report, setReport] = useState<{ type: string; id: string } | null>(null);
  const last = useRef(0);
  const list = useRef<FlatList<Msg>>(null);

  const load = useCallback(async (full = false) => {
    try {
      const r = await fapi<{ user: FAuthor; items: Msg[]; otherReadAt: number; blockedReason: string | null }>(`/dms/with/${id}${!full && last.current ? `?after=${last.current}` : ''}`);
      setUser(r.user); setBlocked(r.blockedReason); setReadAt(r.otherReadAt);
      if (full || !last.current) setItems(r.items);
      else if (r.items.length) setItems((x) => [...(x || []).filter((m) => !m.pending && !r.items.some((n) => n.id === m.id)), ...r.items]);
      const mx = r.items.length ? r.items[r.items.length - 1].createdAt : 0;
      if (mx > last.current) last.current = mx;
    } catch (e: any) { if (!items) { notice(tr('تعذّر فتح المحادثة'), e.message); router.back(); } }
  }, [id, items]);
  const loadRef = useRef(load);
  useEffect(() => { loadRef.current = load; }, [load]);
  useFocusEffect(useCallback(() => {
    const t0 = setTimeout(() => loadRef.current(true), 0);
    const t = setInterval(() => loadRef.current(), 3000);
    return () => { clearTimeout(t0); clearInterval(t); refreshForum(); };
  }, []));

  const send = async (body: string, media?: { key: string; width?: number; height?: number }, localUri?: string) => {
    const tmp: Msg = { id: 'tmp' + Math.random(), sender: me?.id || '', body, createdAt: Date.now(), deleted: false, pending: true, mediaUrl: localUri, media: localUri ? { type: 'image' } : undefined, storyId: story };
    setItems((x) => [...(x || []), tmp]);
    try {
      const m = await fapi<Msg>(`/dms/with/${id}`, { method: 'POST', body: { body, mediaKey: media?.key, width: media?.width, height: media?.height, storyId: story } });
      if (story) router.setParams({ story: undefined });
      setItems((x) => (x || []).map((y) => (y.id === tmp.id ? m : y)));
      if (m.createdAt > last.current) last.current = m.createdAt;
      Haptics.selectionAsync().catch(() => {});
    } catch (e: any) { setItems((x) => (x || []).filter((y) => y.id !== tmp.id)); notice(tr('تعذّر الإرسال'), e.message); }
  };
  const sendText = () => { const b = text.trim(); if (!b) return; setText(''); send(b); };
  const sendImage = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.8 });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    setSending(true);
    try { const up = await forumUpload('dm', a.uri, a.mimeType || 'image/jpeg'); await send('', { key: up.key, width: a.width, height: a.height }, a.uri); } catch (e: any) { notice(tr('فشل الرفع'), e.message); } finally { setSending(false); }
  };
  const remove = async (m: Msg) => {
    if (!(await confirm(tr('حذف الرسالة؟'), tr('ستُحذف لدى الطرفين.'), tr('حذف'), true))) return;
    try { await fapi(`/dms/messages/${m.id}`, { method: 'DELETE' }); setItems((x) => (x || []).map((y) => (y.id === m.id ? { ...y, deleted: true, body: '', mediaUrl: undefined } : y))); } catch (e: any) { notice(tr('تعذّر الحذف'), e.message); }
  };
  const data = [...(items || [])].reverse();
  const lastMine = (items || []).filter((m) => m.sender === me?.id && !m.pending).slice(-1)[0];

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <View style={{ paddingTop: insets.top + 4, paddingBottom: 6, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderBottomWidth: 0.5, borderBottomColor: colors.line }}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={chev.back} size={26} color={colors.accent} /></Pressable>
        {user ? (
          <Pressable onPress={() => router.push({ pathname: '/forum/user/[id]', params: { id: user.id! } })} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <FAvatar a={user} size={38} />
            <View style={{ flex: 1 }}><FName a={user} /><T size={12} color={colors.muted}>{at(user.username)}</T></View>
          </Pressable>
        ) : <View style={{ flex: 1 }} />}
      </View>
      {!items ? <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} /> : (
        <FlatList ref={list} data={data} inverted keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 12, gap: 4 }} keyboardShouldPersistTaps="handled"
          ListFooterComponent={user ? (
            <View style={{ alignItems: 'center', paddingVertical: 24, gap: 6 }}>
              <FAvatar a={user} size={80} />
              <FName a={user} size={17} />
              <T size={13} color={colors.muted}>{tr('رسائل المجتمع مستقلة عن محادثتك مع المدرب')}</T>
            </View>
          ) : undefined}
          renderItem={({ item, index }) => {
            const mine = item.sender === me?.id;
            const next = data[index - 1];
            const tail = !next || next.sender !== item.sender;
            return (
              <View style={{ alignItems: mine ? 'flex-start' : 'flex-end', marginBottom: tail ? 6 : 0 }}>
                {item.storyId ? <T size={11} color={colors.muted} style={{ marginHorizontal: 8, marginBottom: 2 }}>{mine ? tr('رددت على قصته') : tr('ردّ على قصتك')}</T> : null}
                <Pressable onLongPress={() => !item.deleted && !item.pending && setSel(item)} delayLongPress={300}
                  style={{ maxWidth: '80%', backgroundColor: item.deleted ? 'transparent' : mine ? colors.accent : colors.card, borderWidth: item.deleted ? 1 : 0, borderColor: colors.line, borderRadius: 20, borderBottomLeftRadius: mine && tail ? 6 : 20, borderBottomRightRadius: !mine && tail ? 6 : 20, padding: item.mediaUrl ? 4 : 0, opacity: item.pending ? 0.6 : 1, overflow: 'hidden' }}>
                  {item.deleted ? <T size={14} color={colors.muted} style={{ padding: 10, fontStyle: 'italic' }}>{tr('حُذفت الرسالة')}</T> : (
                    <>
                      {item.mediaUrl ? <Image source={{ uri: item.mediaUrl }} style={{ width: 220, height: item.media?.width && item.media.height ? Math.min(320, 220 * (item.media.height / item.media.width)) : 220, borderRadius: 16 }} contentFit="cover" /> : null}
                      {item.body ? <T size={16} color={mine ? '#fff' : colors.text} style={{ paddingHorizontal: 13, paddingVertical: 8, lineHeight: 23 }}>{item.body}</T> : null}
                    </>
                  )}
                </Pressable>
                {tail ? <T size={11} color={colors.faint} style={{ marginHorizontal: 8, marginTop: 2 }}>{time(item.createdAt)}{mine && lastMine?.id === item.id && readAt >= item.createdAt ? ' · ' + tr('شوهدت') : ''}</T> : null}
              </View>
            );
          }} />
      )}
      {blocked ? (
        <View style={{ padding: 16, paddingBottom: insets.bottom + 14, backgroundColor: colors.card, alignItems: 'center' }}><T color={colors.muted} style={{ textAlign: 'center' }}>{tr(blocked)}</T></View>
      ) : (
        <View style={{ backgroundColor: colors.card, borderTopWidth: 0.5, borderTopColor: colors.line, paddingBottom: insets.bottom + 6 }}>
          {story ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, paddingTop: 8 }}>
              <Ionicons name="return-down-back" size={16} color={colors.accent} />
              <T size={13} color={colors.accent} style={{ flex: 1 }}>{tr('ردّ على القصة')}</T>
              <Pressable onPress={() => router.setParams({ story: undefined })} hitSlop={8}><Ionicons name="close" size={18} color={colors.muted} /></Pressable>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, padding: 8 }}>
            <Pressable onPress={sendImage} disabled={sending} accessibilityRole="button" accessibilityLabel={tr('إرسال صورة')} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}>
              {sending ? <ActivityIndicator color={colors.accent} /> : <Ionicons name="image-outline" size={25} color={colors.accent} />}
            </Pressable>
            <TextInput value={text} onChangeText={setText} placeholder={tr('رسالة...')} placeholderTextColor={colors.faint} multiline maxLength={2000}
              style={{ flex: 1, minHeight: 40, maxHeight: 120, borderRadius: 20, backgroundColor: colors.field, paddingHorizontal: 14, paddingTop: 9, paddingBottom: 9, fontSize: 16, color: colors.text, fontFamily: 'IBMPlexSansArabic_400Regular', textAlign: 'right' }} accessibilityLabel={tr('رسالة')} />
            <Pressable onPress={sendText} disabled={!text.trim()} accessibilityRole="button" accessibilityLabel={tr('إرسال')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: text.trim() ? colors.accent : colors.track, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="arrow-up" size={22} color="#fff" />
            </Pressable>
          </View>
        </View>
      )}
      <ActionSheet visible={!!sel} onClose={() => setSel(null)} items={sel ? (sel.sender === me?.id ? [{ label: tr('حذف الرسالة'), icon: 'trash-outline', danger: true, onPress: () => remove(sel) }] : [{ label: tr('إبلاغ عن الرسالة'), icon: 'flag-outline', danger: true, onPress: () => setReport({ type: 'dm', id: sel.id }) }]) : []} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </KeyboardAvoidingView>
  );
}
