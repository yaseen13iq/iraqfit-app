// تصنيف عراق فيت: أفضل 50 نتيجة (بس اللي وافقوا يشاركون)، والأوائل الثلاثة يطلع عندهم تاج
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Button } from '@/components/ui';
import { FHeader } from '@/components/forum/Header';
import { FAvatar, FName, CROWN } from '@/components/forum/FAvatar';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, refreshForum, type FAuthor } from '@/lib/forum';
import { confirm, notice } from '@/lib/confirm';

type Row = { rank: number; user: FAuthor; change: number; startWeight: number; currentWeight: number; workouts30: number };
type Data = { items: Row[]; mine: (Omit<Row, 'user' | 'rank'> & { rank: number | null }) | null; canShare: boolean };

// الفرق: سهم نازل للي نزّل وزن وصاعد للي زاد
function Change({ n, size = 15, color }: { n: number; size?: number; color?: string }) {
  const c = color || (n >= 0 ? colors.success : colors.warn);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <Ionicons name={n > 0 ? 'arrow-down' : n < 0 ? 'arrow-up' : 'remove'} size={size} color={c} />
      <T w="bold" size={size} color={c}>{`${Math.abs(n)} ${tr('كغ')}`}</T>
    </View>
  );
}

export default function Rankings() {
  useTheme();
  const [d, setD] = useState<Data | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { fapi<Data>('/rankings').then(setD).catch(() => setD({ items: [], mine: null, canShare: false })); }, []);
  useEffect(() => { load(); }, [load]);
  const share = async () => {
    if (!d?.mine && !(await confirm(tr('مشاركة نتائجك؟'), tr('سيظهر للجميع في المجتمع: وزن البداية، ووزنك الحالي، والفرق، وعدد تمارينك خلال آخر 30 يوماً. يمكنك إزالتها في أي وقت.'), tr('شارك')))) return;
    setBusy(true);
    try { await fapi('/rankings/share', { method: 'POST' }); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); load(); refreshForum(); } catch (e: any) { notice(tr('تعذّرت المشاركة'), e.message); } finally { setBusy(false); }
  };
  const unshare = async () => {
    if (!(await confirm(tr('إزالة نتائجك من التصنيف؟'), '', tr('إزالة'), true))) return;
    try { await fapi('/rankings/share', { method: 'DELETE' }); load(); refreshForum(); } catch {}
  };
  const top = d?.items.slice(0, 3) || [];
  const header = (
    <View style={{ gap: 14, padding: 16 }}>
      <View style={{ backgroundColor: '#111114', borderRadius: 24, padding: 18, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <MaterialCommunityIcons name="trophy" size={24} color="#E2E8F0" />
          <T w="bold" size={19} color="#fff">{tr('أبطال عراق فيت')}</T>
        </View>
        {top.length ? (
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', gap: 10 }}>
            {[1, 0, 2].map((i) => top[i] ? (
              <Pressable key={i} onPress={() => router.push({ pathname: '/forum/user/[id]', params: { id: top[i].user.id! } })} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                <MaterialCommunityIcons name="crown" size={i === 0 ? 30 : 24} color={CROWN[i]} />
                <FAvatar a={top[i].user} size={i === 0 ? 76 : 60} />
                <T w="semibold" size={13} color="#fff" numberOfLines={1}>{top[i].user.name}</T>
                <Change n={top[i].change} size={i === 0 ? 19 : 15} color={CROWN[i]} />
              </Pressable>
            ) : <View key={i} style={{ flex: 1 }} />)}
          </View>
        ) : <T color="#B9BFC8" style={{ textAlign: 'center' }}>{tr('لم يشارك أحد نتائجه بعد. كن الأول!')}</T>}
      </View>
      {d?.canShare ? (
        <View style={{ backgroundColor: colors.card, borderRadius: 18, padding: 14, gap: 10 }}>
          {d.mine ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <Ionicons name="stats-chart" size={20} color={colors.accent} />
                <T w="semibold" style={{ flex: 1 }}>{d.mine.rank ? tr('مركزك: {0}', d.mine.rank) : tr('نتائجك خارج أفضل 50')}</T>
                <Change n={d.mine.change} />
              </View>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <View style={{ flex: 1 }}><Button title={tr('تحديث نتائجي')} kind="light" loading={busy} onPress={share} /></View>
                <View style={{ flex: 1 }}><Button title={tr('إيقاف المشاركة')} kind="ghost" onPress={unshare} /></View>
              </View>
            </>
          ) : (
            <>
              <T size={14} color={colors.muted} style={{ lineHeight: 22 }}>{tr('نتائجك مخفية. إذا أردت دخول التصنيف وظهورها في ملفك، شاركها بنفسك.')}</T>
              <Button title={tr('شارك نتائجي')} kind="accent" loading={busy} onPress={share} />
            </>
          )}
        </View>
      ) : null}
    </View>
  );
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <FHeader title={tr('تصنيف الأبطال')} sub={tr('أفضل 50 نتيجة')} />
      {!d ? <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} /> : (
        <FlatList data={d.items.slice(3)} keyExtractor={(r) => r.user.id!} ListHeaderComponent={header} contentContainerStyle={{ paddingBottom: 30 }}
          renderItem={({ item }) => (
            <Pressable onPress={() => router.push({ pathname: '/forum/user/[id]', params: { id: item.user.id! } })} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, marginHorizontal: 16, marginBottom: 6, padding: 12, borderRadius: 16, backgroundColor: pressed ? colors.pressed : colors.card })}>
              <T w="bold" size={15} color={colors.muted} style={{ width: 26, textAlign: 'center' }}>{String(item.rank)}</T>
              <FAvatar a={item.user} size={42} />
              <View style={{ flex: 1 }}><FName a={item.user} /><T size={12} color={colors.muted}>{tr('{0} تمرين بالشهر', item.workouts30)}</T></View>
              <Change n={item.change} />
            </Pressable>
          )} />
      )}
    </View>
  );
}
