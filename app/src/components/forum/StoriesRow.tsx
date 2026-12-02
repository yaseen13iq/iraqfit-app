// شريط القصص أعلى المنتدى: قصتي (أو زر إضافة) وبعدها قصص الأصدقاء والمتابَعين
import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { T } from '../ui';
import { FAvatar } from './FAvatar';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import type { FMe, FStoryGroup } from '@/lib/forum';

// القصص المفتوحة تنحفظ هنا حتى شاشة العرض تقراها بدون طلب جديد
export let storyGroups: FStoryGroup[] = [];
export function setStoryGroups(g: FStoryGroup[]) { storyGroups = g; }

export function StoriesRow({ groups, me, onReload }: { groups: FStoryGroup[]; me: FMe; onReload: () => void }) {
  useTheme();
  const mine = groups.find((g) => g.mine);
  const others = groups.filter((g) => !g.mine);
  const open = (key: string) => { storyGroups = groups; router.push({ pathname: '/forum/stories', params: { key } }); };
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 12, paddingVertical: 12, gap: 14 }} style={{ backgroundColor: colors.card, marginBottom: 8 }}>
      <View style={{ alignItems: 'center', width: 70, gap: 5 }}>
        <Pressable onPress={() => (mine ? open(mine.key) : router.push('/forum/story-new'))} accessibilityRole="button" accessibilityLabel={mine ? tr('قصتي') : tr('إضافة قصة')}>
          <FAvatar a={me} size={66} story={mine ? (mine.allSeen ? 'seen' : 'new') : null} />
          <Pressable onPress={() => { router.push('/forum/story-new'); onReload(); }} accessibilityRole="button" accessibilityLabel={tr('إضافة قصة')} hitSlop={6}
            style={{ position: 'absolute', bottom: -2, right: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.accent, borderWidth: 2, borderColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="add" size={16} color="#fff" />
          </Pressable>
        </Pressable>
        <T size={12} numberOfLines={1}>{tr('قصتي')}</T>
      </View>
      {others.map((g) => (
        <Pressable key={g.key} onPress={() => open(g.key)} accessibilityRole="button" accessibilityLabel={tr('قصة {0}', g.author.name)} style={{ alignItems: 'center', width: 70, gap: 5 }}>
          <FAvatar a={g.author} size={66} story={g.allSeen ? 'seen' : 'new'} />
          <T size={12} numberOfLines={1} color={g.allSeen ? colors.muted : colors.text}>{g.author.username || g.author.name}</T>
        </Pressable>
      ))}
    </ScrollView>
  );
}
