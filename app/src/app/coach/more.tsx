// المزيد: أدوات المدرب
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, Avatar } from '@/components/ui';
import { useSession } from '@/lib/session';
import { api } from '@/lib/api';
import { pickAvatar } from '@/lib/avatar';
import { colors, arNum } from '@/lib/theme';

function Tool({ icon, color, bg, title, sub, onPress }: { icon: any; color: string; bg: string; title: string; sub: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ width: '48.4%', opacity: pressed ? 0.8 : 1 })}>
      <Card style={{ gap: 10, minHeight: 132 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={icon} size={22} color={color} />
        </View>
        <View>
          <T w="bold" size={16}>{title}</T>
          <T size={12} color={colors.muted} numberOfLines={2}>{sub}</T>
        </View>
      </Card>
    </Pressable>
  );
}

export default function More() {
  const insets = useSafeAreaInsets();
  const { me, refresh } = useSession();
  const [stats, setStats] = useState<any>(null);
  useFocusEffect(useCallback(() => { api('/coach/stats').then(setStats).catch(() => {}); }, []));
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 18, paddingBottom: 30, gap: 14 }}>
      <View>
        <T w="semibold" size={13} color={colors.accent}>وضع المدرب</T>
        <T w="bold" size={32} style={{ lineHeight: 44 }}>المزيد</T>
      </View>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Pressable onPress={async () => { if (await pickAvatar('/avatar')) refresh(); }} accessibilityRole="button" accessibilityLabel="تغيير صورتك">
          <Avatar name={me?.name} uri={me?.avatarUrl} size={60} bg={colors.accent} color="#fff" />
          <View style={{ position: 'absolute', bottom: -2, right: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.card }}>
            <Ionicons name="camera" size={12} color="#fff" />
          </View>
        </Pressable>
        <View style={{ flex: 1 }}>
          <T w="bold" size={18}>{me?.name}</T>
          <T size={13} color={colors.muted}>{stats ? `${arNum(stats.active)} مشترك فعّال` : 'المدرب'}</T>
        </View>
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Tool icon="megaphone" color="#4F46E5" bg="#EEF0FF" title="رسالة جماعية" sub="لكل المشتركين أو حسب التصنيف، مع التكرار" onPress={() => router.push('/c/broadcast')} />
        <Tool icon="clipboard" color="#9333EA" bg="#F5EBFF" title="الاستبيانات" sub="رأي المشتركين ورضاهم عن المتابعة" onPress={() => router.push('/c/surveys')} />
        <Tool icon="alarm" color="#B54708" bg="#FEF0C7" title="تذكيراتي" sub="مهام خاصة إلك عن مشتركين معيّنين" onPress={() => router.push('/c/reminders')} />
        <Tool icon="call" color="#1F9D55" bg="#EAF7EF" title="سجل المكالمات" sub="كل المكالمات ومدتها والفائتة" onPress={() => router.push('/calls')} />
        <Tool icon="stats-chart" color="#2563EB" bg="#E8F0FF" title="الإحصائيات" sub="المشتركين، التجديد، سرعة ردك" onPress={() => router.push('/c/stats')} />
        <Tool icon="settings" color="#3F3F46" bg="#F0F0F4" title="الإعدادات" sub="ساعات العمل، بعد انتهاء الاشتراك" onPress={() => router.push('/c/settings')} />
      </View>
    </ScrollView>
  );
}
