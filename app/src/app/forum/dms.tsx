// الرسائل الخاصة بالمجتمع: قائمة المحادثات
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { T } from '@/components/ui';
import { FHeader } from '@/components/forum/Header';
import { FAvatar, FName } from '@/components/forum/FAvatar';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, ago, refreshForum, type FAuthor } from '@/lib/forum';

type Th = { id: string; user: FAuthor; lastAt: number; preview: string; fromMe: boolean; unread: boolean };

export default function Dms() {
  useTheme();
  const [items, setItems] = useState<Th[] | null>(null);
  useFocusEffect(useCallback(() => {
    const load = () => fapi<{ items: Th[] }>('/dms').then((r) => setItems(r.items)).catch(() => setItems((x) => x || []));
    load(); refreshForum();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, []));
  return (
    <View style={{ flex: 1, backgroundColor: colors.card }}>
      <FHeader title={tr('الرسائل')} right={<Pressable onPress={() => router.push('/forum/search')} accessibilityRole="button" accessibilityLabel={tr('رسالة جديدة')} style={{ padding: 10 }}><Ionicons name="create-outline" size={24} color={colors.accent} /></Pressable>} />
      {!items ? <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} /> : (
        <FlatList data={items} keyExtractor={(x) => x.id}
          ListEmptyComponent={(
            <View style={{ alignItems: 'center', padding: 40, gap: 10 }}>
              <Ionicons name="paper-plane-outline" size={46} color={colors.faint} />
              <T color={colors.muted} style={{ textAlign: 'center', lineHeight: 22 }}>{tr('لا توجد رسائل بعد. افتح حساب أي شخص واضغط «رسالة».')}</T>
            </View>
          )}
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push({ pathname: '/forum/dm/[id]', params: { id: item.user.id! } })} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, paddingHorizontal: 16, backgroundColor: pressed ? colors.pressed : 'transparent' })}>
              <FAvatar a={item.user} size={54} />
              <View style={{ flex: 1, gap: 2 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <View style={{ flex: 1 }}><FName a={item.user} /></View>
                  <T size={12} color={item.unread ? colors.accent : colors.faint}>{ago(item.lastAt)}</T>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <T size={14} numberOfLines={1} color={item.unread ? colors.text : colors.muted} w={item.unread ? 'semibold' : 'regular'} style={{ flex: 1 }}>{(item.fromMe ? tr('أنت: ') : '') + tr(item.preview || '')}</T>
                  {item.unread ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} /> : null}
                </View>
              </View>
            </Pressable>
          )} />
      )}
    </View>
  );
}
