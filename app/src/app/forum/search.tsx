// البحث عن مستخدمين بالمجتمع
import React, { useEffect, useState } from 'react';
import { FlatList, Platform, Pressable, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T } from '@/components/ui';
import { FAvatar, FName } from '@/components/forum/FAvatar';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, type FAuthor, at } from '@/lib/forum';

export default function ForumSearch() {
  useTheme();
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [items, setItems] = useState<FAuthor[]>([]);
  useEffect(() => {
    const t = setTimeout(() => { if (q.trim()) fapi<{ items: FAuthor[] }>(`/search?q=${encodeURIComponent(q.trim())}`).then((r) => setItems(r.items)).catch(() => {}); else setItems([]); }, 250);
    return () => clearTimeout(t);
  }, [q]);
  return (
    <View style={{ flex: 1, backgroundColor: colors.card }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 6, borderBottomWidth: 0.5, borderBottomColor: colors.line }}>
        <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ width: 40, height: 40, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={chev.back} size={26} color={colors.accent} /></Pressable>
        <View style={{ flex: 1, height: 40, borderRadius: 12, backgroundColor: colors.field, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, gap: 6 }}>
          <Ionicons name="search" size={18} color={colors.muted} />
          <TextInput value={q} onChangeText={setQ} autoFocus placeholder={tr('ابحث بالاسم أو @اسم_المستخدم')} placeholderTextColor={colors.placeholder} autoCapitalize="none" style={{ flex: 1, minWidth: 0, height: 40, fontSize: 16, color: colors.text, fontFamily: 'IBMPlexSansArabic_400Regular', textAlign: 'right', ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null) }} accessibilityLabel={tr('بحث')} />
        </View>
      </View>
      <FlatList data={items} keyExtractor={(u) => u.id!} keyboardShouldPersistTaps="handled"
        ListEmptyComponent={q.trim() ? <T color={colors.muted} style={{ textAlign: 'center', padding: 30 }}>{tr('ماكو نتائج')}</T> : undefined}
        renderItem={({ item }) => (
          <Pressable onPress={() => router.push({ pathname: '/forum/user/[id]', params: { id: item.id! } })} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 16, backgroundColor: pressed ? colors.pressed : 'transparent' })}>
            <FAvatar a={item} size={46} />
            <View style={{ flex: 1 }}><FName a={item} /><T size={13} color={colors.muted}>{at(item.username)}</T></View>
          </Pressable>
        )} />
    </View>
  );
}
