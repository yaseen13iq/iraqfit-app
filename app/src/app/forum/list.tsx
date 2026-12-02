// قوائم الأشخاص: المتابعين، اللي يتابعهم، الأصدقاء، واللي سوّوا لايك
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { T } from '@/components/ui';
import { FHeader } from '@/components/forum/Header';
import { FAvatar, FName } from '@/components/forum/FAvatar';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, type FAuthor, at } from '@/lib/forum';

const TITLE: Record<string, string> = { followers: 'المتابعين', following: 'يتابع', friends: 'الأصدقاء', likes: 'الإعجابات' };

export default function PeopleList() {
  useTheme();
  const { kind, id, type } = useLocalSearchParams<{ kind: string; id: string; type?: string }>();
  const [items, setItems] = useState<FAuthor[] | null>(null);
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    const path = kind === 'likes' ? `/${type || 'posts'}/${id}/likes` : `/users/${id}/${kind}`;
    fapi<{ items: FAuthor[]; hidden?: boolean }>(path).then((r) => { setItems(r.items); setHidden(!!r.hidden); }).catch(() => setItems([]));
  }, [kind, id, type]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.card }}>
      <FHeader title={tr(TITLE[kind] || '')} />
      {!items ? <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} /> : (
        <FlatList data={items} keyExtractor={(u) => u.id!} ListEmptyComponent={<T color={colors.muted} style={{ textAlign: 'center', padding: 30 }}>{hidden ? tr('صاحب الحساب مخفي هاي القائمة') : tr('ماكو أحد')}</T>}
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push({ pathname: '/forum/user/[id]', params: { id: item.id! } })} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 16, backgroundColor: pressed ? colors.pressed : 'transparent' })}>
              <FAvatar a={item} size={46} />
              <View style={{ flex: 1 }}><FName a={item} /><T size={13} color={colors.muted}>{at(item.username)}</T></View>
            </Pressable>
          )} />
      )}
    </View>
  );
}
