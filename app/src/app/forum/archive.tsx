// الأرشيف: قصصي حتى بعد ما تنتهي (تبقى 60 يوم وبعدها تنحذف)
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { T } from '@/components/ui';
import { FHeader } from '@/components/forum/Header';
import { StoryLayers } from '@/components/forum/StoryLayers';
import { setStoryGroups } from '@/components/forum/StoriesRow';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, useForum, type FStory } from '@/lib/forum';

type A = FStory & { live: boolean; deleteAt: number };
const day = (t: number) => new Date(t).toLocaleDateString('ar-EG-u-nu-latn', { day: 'numeric', month: 'short' });

export default function Archive() {
  useTheme();
  const { width } = useWindowDimensions();
  const { me } = useForum();
  const [items, setItems] = useState<A[] | null>(null);
  useEffect(() => { fapi<{ stories: A[] }>('/me/archive').then((r) => setItems(r.stories)).catch(() => setItems([])); }, []);
  const tw = Math.floor((Math.min(width, 640) - 4) / 3);
  const open = (i: number) => {
    if (!me || !items) return;
    setStoryGroups([{ author: me, mine: true, allSeen: true, latest: items[i].createdAt, priority: false, stories: [items[i]], key: 'archive' }]);
    router.push({ pathname: '/forum/stories', params: { key: 'archive' } });
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FHeader title={tr('الأرشيف')} sub={tr('تبقى القصص هنا 60 يوماً')} />
      {!items ? <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} /> : (
        <FlatList data={items} keyExtractor={(s) => s.id} numColumns={3} columnWrapperStyle={{ gap: 2 }} contentContainerStyle={{ gap: 2 }}
          ListEmptyComponent={<View style={{ alignItems: 'center', padding: 40, gap: 10 }}><Ionicons name="archive-outline" size={44} color={colors.faint} /><T color={colors.muted}>{tr('لا توجد قصص في الأرشيف')}</T></View>}
          renderItem={({ item, index }) => (
            <Pressable onPress={() => open(index)} accessibilityRole="button" style={{ width: tw, height: tw * (16 / 9), backgroundColor: '#111', overflow: 'hidden' }}>
              {item.kind === 'image' ? <Image source={{ uri: item.url }} style={{ width: '100%', height: '100%' }} contentFit="cover" /> : <Ionicons name="play" size={28} color="#fff" style={{ position: 'absolute', top: tw * 0.8, alignSelf: 'center' }} />}
              <StoryLayers layers={item.layers} width={tw} height={tw * (16 / 9)} />
              <View style={{ position: 'absolute', top: 6, right: 6, backgroundColor: 'rgba(255,255,255,0.92)', borderRadius: 8, paddingHorizontal: 6, paddingVertical: 1 }}><T w="bold" size={11} color="#111">{day(item.createdAt)}</T></View>
              {item.live ? <View style={{ position: 'absolute', bottom: 6, right: 6, width: 8, height: 8, borderRadius: 4, backgroundColor: '#22C55E' }} /> : null}
              <View style={{ position: 'absolute', bottom: 4, left: 6, flexDirection: 'row', alignItems: 'center', gap: 3 }}><Ionicons name="eye-outline" size={12} color="#fff" /><T size={11} w="semibold" color="#fff">{String(item.views ?? 0)}</T></View>
            </Pressable>
          )} />
      )}
    </View>
  );
}
