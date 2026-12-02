// طلبات الصداقة: الواصلة (قبول أو رفض) والمرسلة
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { T } from '@/components/ui';
import { FHeader } from '@/components/forum/Header';
import { FAvatar, FName } from '@/components/forum/FAvatar';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, ago, refreshForum, type FAuthor, at } from '@/lib/forum';

type Req = { user: FAuthor; at: number };

export default function Requests() {
  useTheme();
  const [data, setData] = useState<{ received: Req[]; sent: Req[] } | null>(null);
  const load = useCallback(() => { fapi('/friend-requests').then(setData).catch(() => setData({ received: [], sent: [] })); }, []);
  useEffect(() => { load(); }, [load]);
  const act = async (id: string, accept: boolean) => {
    Haptics.selectionAsync().catch(() => {});
    try { await fapi(`/users/${id}/friend`, { method: accept ? 'POST' : 'DELETE' }); load(); refreshForum(); } catch {}
  };
  const Row = ({ r, sent }: { r: Req; sent?: boolean }) => (
    <Pressable onPress={() => router.push({ pathname: '/forum/user/[id]', params: { id: r.user.id! } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12 }}>
      <FAvatar a={r.user} size={48} />
      <View style={{ flex: 1 }}><FName a={r.user} /><T size={12} color={colors.muted}>{at(r.user.username)} · {ago(r.at)}</T></View>
      {sent ? (
        <Pressable onPress={() => act(r.user.id!, false)} accessibilityRole="button" style={{ backgroundColor: colors.field, borderRadius: 10, paddingHorizontal: 12, height: 34, justifyContent: 'center' }}><T w="semibold" size={13}>{tr('إلغاء')}</T></Pressable>
      ) : (
        <View style={{ flexDirection: 'row', gap: 6 }}>
          <Pressable onPress={() => act(r.user.id!, true)} accessibilityRole="button" style={{ backgroundColor: colors.accent, borderRadius: 10, paddingHorizontal: 14, height: 34, justifyContent: 'center' }}><T w="semibold" size={13} color="#fff">{tr('قبول')}</T></Pressable>
          <Pressable onPress={() => act(r.user.id!, false)} accessibilityRole="button" style={{ backgroundColor: colors.field, borderRadius: 10, paddingHorizontal: 12, height: 34, justifyContent: 'center' }}><T w="semibold" size={13}>{tr('رفض')}</T></Pressable>
        </View>
      )}
    </Pressable>
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.card }}>
      <FHeader title={tr('طلبات الصداقة')} />
      {!data ? <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} /> : (
        <ScrollView>
          <T w="semibold" size={13} color={colors.muted} style={{ padding: 14, paddingBottom: 0 }}>{tr('الطلبات الواصلة')}</T>
          {data.received.length ? data.received.map((r) => <Row key={r.user.id!} r={r} />) : <T color={colors.muted} style={{ padding: 14 }}>{tr('لا توجد طلبات')}</T>}
          {data.sent.length ? <T w="semibold" size={13} color={colors.muted} style={{ padding: 14, paddingBottom: 0 }}>{tr('الطلبات المرسلة')}</T> : null}
          {data.sent.map((r) => <Row key={r.user.id!} r={r} sent />)}
        </ScrollView>
      )}
    </View>
  );
}
