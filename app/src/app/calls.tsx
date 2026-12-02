// سجل المكالمات
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Avatar, Empty, Chip } from '@/components/ui';
import { api, type Call } from '@/lib/api';
import { useSession } from '@/lib/session';
import { startCall } from '@/lib/startCall';
import { colors, fmtDuration, fmtRelative, arNum, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

const LABEL = (): Record<string, string> => ({ ended: tr('مكتملة'), missed: tr('فائتة'), cancelled: tr('فائتة'), declined: tr('مرفوضة'), answered: tr('جارية'), ringing: tr('ترنّ') });

export default function CallLog() {
  useTheme();
  const { me } = useSession();
  const coach = me?.role === 'coach';
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Call[] | null>(null);
  const [filter, setFilter] = useState<'all' | 'missed'>('all');
  const load = useCallback(() => { api<{ items: Call[] }>(coach ? '/coach/calls' : '/calls').then((r) => setItems(r.items)).catch(() => setItems([])); }, [coach]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const list = (items || []).filter((c) => filter === 'all' || ['missed', 'cancelled', 'declined'].includes(c.status));
  const total = (items || []).reduce((a, c) => a + (c.duration || 0), 0);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6, alignSelf: 'flex-start' }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Pressable>
      </View>
      <FlatList
        data={list}
        keyExtractor={(c) => c.id}
        contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 24 }}
        ListHeaderComponent={
          <View style={{ gap: 12, paddingBottom: 10 }}>
            <T w="bold" size={30} style={{ lineHeight: 42 }}>{tr('سجل المكالمات')}</T>
            {items?.length ? <T size={14} color={colors.muted}>{tr('{0} مكالمة مكتملة · المجموع {1}', arNum(items.filter((c) => c.status === 'ended').length), fmtDuration(total))}</T> : null}
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <Chip label={tr('الكل')} active={filter === 'all'} onPress={() => setFilter('all')} />
              <Chip label={tr('الفائتة')} active={filter === 'missed'} onPress={() => setFilter('missed')} />
            </View>
          </View>
        }
        ListEmptyComponent={!items ? <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} /> : <Empty title={tr('لا توجد مكالمات')} />}
        ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.line, marginStart: 60 }} />}
        renderItem={({ item: c }) => {
          const missed = ['missed', 'cancelled', 'declined'].includes(c.status);
          const name = coach ? c.memberName || tr('مشترك') : me?.coach?.name || tr('المدرب');
          return (
            <Pressable onPress={coach ? () => startCall(c.memberId, name, c.kind) : undefined} disabled={!coach} accessibilityRole={coach ? 'button' : undefined}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, opacity: pressed ? 0.7 : 1 })}>
              <Avatar name={name} uri={coach ? c.avatarUrl : me?.coach?.avatarUrl} size={46} bg={coach ? undefined : colors.accent} color={coach ? undefined : '#fff'} />
              <View style={{ flex: 1 }}>
                <T w="semibold" size={16} color={missed ? colors.danger : colors.text}>{name}</T>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Ionicons name={c.kind === 'video' ? 'videocam' : 'call'} size={13} color={colors.muted} />
                  <T size={13} color={colors.muted}>{c.kind === 'video' ? tr('فيديو') : tr('صوتية')} · {LABEL()[c.status] || c.status}{c.duration ? ' · ' + fmtDuration(c.duration) : ''}</T>
                </View>
              </View>
              <T size={12} color={colors.faint}>{fmtRelative(c.createdAt)}</T>
              {coach ? <Ionicons name={c.kind === 'video' ? 'videocam-outline' : 'call-outline'} size={20} color={colors.accent} /> : null}
            </Pressable>
          );
        }}
      />
    </View>
  );
}
