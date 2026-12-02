// التعليقات: قائمة وكتابة، وصاحب المنشور يحذف أي تعليق
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Platform, Pressable, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T } from '../ui';
import { FAvatar, FName } from './FAvatar';
import { openProfile } from './PostCard';
import { ActionSheet, ReportSheet, type SheetItem } from './Sheet';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, ago, useForum, type FComment } from '@/lib/forum';
import { confirm, notice } from '@/lib/confirm';

export function CommentsList({ type, id, onCount, header, dark }: { type: 'posts' | 'reels'; id: string; onCount?: (n: number) => void; header?: React.ReactElement; dark?: boolean }) {
  useTheme();
  const insets = useSafeAreaInsets();
  const { me } = useForum();
  const [items, setItems] = useState<FComment[] | null>(null);
  const [locked, setLocked] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState<FComment | null>(null);
  const [report, setReport] = useState<{ type: string; id: string } | null>(null);
  const load = useCallback(() => { fapi<{ items: FComment[]; locked: boolean }>(`/${type}/${id}/comments`).then((r) => { setItems(r.items); setLocked(r.locked); }).catch((e) => { setItems([]); notice(tr('تعذّر التحميل'), e.message); }); }, [type, id]);
  useEffect(() => { load(); }, [load]);
  const send = async () => {
    const body = text.trim(); if (!body) return;
    setBusy(true);
    try {
      const c = await fapi<FComment>(`/${type}/${id}/comments`, { method: 'POST', body: { body } });
      setText(''); Haptics.selectionAsync().catch(() => {});
      setItems((x) => { const n = [...(x || []), c]; onCount?.(n.length); return n; });
    } catch (e: any) { notice(tr('تعذّر الإرسال'), e.message); } finally { setBusy(false); }
  };
  const del = async (c: FComment) => {
    if (!(await confirm(tr('حذف التعليق؟'), '', tr('حذف'), true))) return;
    try { await fapi(`/comments/${c.id}`, { method: 'DELETE' }); setItems((x) => { const n = (x || []).filter((y) => y.id !== c.id); onCount?.(n.length); return n; }); } catch (e: any) { notice(tr('تعذّر الحذف'), e.message); }
  };
  const fg = dark ? '#fff' : colors.text;
  const sheet: SheetItem[] = menu ? [
    ...(menu.author.id ? [{ label: tr('عرض الحساب'), icon: 'person-outline', onPress: () => openProfile(menu.author) }] : []),
    ...(menu.canDelete ? [{ label: tr('حذف التعليق'), icon: 'trash-outline', danger: true, onPress: () => del(menu) }] : []),
    ...(!menu.mine ? [{ label: tr('إبلاغ'), icon: 'flag-outline', danger: true, onPress: () => setReport({ type: 'comment', id: menu.id }) }] : [])
  ] : [];
  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
      <FlatList
        data={items || []}
        keyExtractor={(c) => c.id}
        ListHeaderComponent={header}
        contentContainerStyle={{ paddingBottom: 16 }}
        keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
        ListEmptyComponent={!items ? <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} /> : <T color={dark ? '#aaa' : colors.muted} style={{ textAlign: 'center', padding: 30 }}>{locked ? tr('التعليقات مغلقة') : tr('لا توجد تعليقات بعد، كن أول من يعلّق')}</T>}
        renderItem={({ item }) => (
          <Pressable onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); setMenu(item); }} delayLongPress={300}
            style={{ flexDirection: 'row', gap: 10, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: item.priority ? (dark ? 'rgba(122,114,255,0.12)' : colors.accentSoft) : 'transparent' }}>
            <Pressable onPress={() => openProfile(item.author)}><FAvatar a={item.author} size={34} /></Pressable>
            <View style={{ flex: 1, gap: 2 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}><FName a={item.author} size={14} color={fg} /><T size={12} color={dark ? '#999' : colors.muted}>{ago(item.createdAt)}</T></View>
              <T size={15} color={fg} style={{ lineHeight: 22 }}>{item.body}</T>
            </View>
            <Pressable onPress={() => setMenu(item)} hitSlop={8} accessibilityRole="button" accessibilityLabel={tr('خيارات')}><Ionicons name="ellipsis-horizontal" size={16} color={dark ? '#888' : colors.faint} /></Pressable>
          </Pressable>
        )}
      />
      {locked && !(items || []).length ? null : locked ? (
        <View style={{ padding: 14, paddingBottom: insets.bottom + 10, alignItems: 'center' }}><T size={13} color={dark ? '#aaa' : colors.muted}>{tr('أغلق صاحب المنشور التعليقات')}</T></View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 10, paddingTop: 8, paddingBottom: insets.bottom + 8, borderTopWidth: 0.5, borderTopColor: dark ? '#222' : colors.line, backgroundColor: dark ? '#0B0B0F' : colors.card }}>
          <FAvatar a={me} size={34} />
          <TextInput value={text} onChangeText={setText} placeholder={tr('أضف تعليقاً...')} placeholderTextColor={dark ? '#777' : colors.placeholder} multiline maxLength={1000}
            style={{ flex: 1, minHeight: 38, maxHeight: 110, borderRadius: 19, backgroundColor: dark ? '#1A1A22' : colors.field, color: fg, paddingHorizontal: 14, paddingTop: 9, paddingBottom: 9, fontSize: 15, fontFamily: 'IBMPlexSansArabic_400Regular', textAlign: 'right' }}
            accessibilityLabel={tr('أضف تعليقاً...')} />
          <Pressable onPress={send} disabled={!text.trim() || busy} accessibilityRole="button" accessibilityLabel={tr('نشر')} style={{ height: 38, paddingHorizontal: 6, justifyContent: 'center' }}>
            <T w="bold" size={15} color={text.trim() ? colors.accent : dark ? '#555' : colors.faint}>{tr('نشر')}</T>
          </Pressable>
        </View>
      )}
      <ActionSheet visible={!!menu} onClose={() => setMenu(null)} items={sheet} />
      <ReportSheet target={report} onClose={() => setReport(null)} />
    </KeyboardAvoidingView>
  );
}
