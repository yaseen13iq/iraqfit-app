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
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { useTabBarSpace } from '@/components/TabBar';

function Tool({ icon, color, bg, title, sub, onPress }: { icon: any; color: string; bg: string; title: string; sub: string; onPress: () => void }) {
  useTheme();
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
  const tabSpace = useTabBarSpace();
  useTheme();
  const insets = useSafeAreaInsets();
  const { me, refresh } = useSession();
  const [stats, setStats] = useState<any>(null);
  useFocusEffect(useCallback(() => { api('/coach/stats').then(setStats).catch(() => {}); }, []));
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 18, paddingBottom: 30 + tabSpace, gap: 14 }}>
      <View>
        <T w="semibold" size={13} color={colors.accent}>{tr('وضع المدرب')}</T>
        <T w="bold" size={32} style={{ lineHeight: 44 }}>{tr('المزيد')}</T>
      </View>
      <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Pressable onPress={async () => { if (await pickAvatar('/avatar')) refresh(); }} accessibilityRole="button" accessibilityLabel={tr('تغيير صورتك')}>
          <Avatar name={me?.name} uri={me?.avatarUrl} size={60} bg={colors.accent} color="#fff" />
          <View style={{ position: 'absolute', bottom: -2, right: -2, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.strong, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.card }}>
            <Ionicons name="camera" size={12} color={colors.onStrong} />
          </View>
        </Pressable>
        <View style={{ flex: 1 }}>
          <T w="bold" size={18}>{me?.name}</T>
          <T size={13} color={colors.muted}>{stats ? tr('{0} مشترك فعّال', arNum(stats.active)) : tr('المدرب')}</T>
        </View>
      </Card>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        <Tool icon="megaphone" color={colors.accent} bg={colors.accentSoft} title={tr('رسالة جماعية')} sub={tr('لكل المشتركين أو حسب التصنيف، مع التكرار')} onPress={() => router.push('/c/broadcast')} />
        <Tool icon="clipboard" color="#9333EA" bg="#9333EA22" title={tr('الاستبيانات')} sub={tr('رأي المشتركين ورضاهم عن المتابعة')} onPress={() => router.push('/c/surveys')} />
        <Tool icon="alarm" color="#B54708" bg={colors.warnSoft} title={tr('تذكيراتي')} sub={tr('مهام خاصة بك حول مشتركين معيّنين')} onPress={() => router.push('/c/reminders')} />
        <Tool icon="call" color="#1F9D55" bg="#1F9D5522" title={tr('سجل المكالمات')} sub={tr('كل المكالمات ومدتها والفائتة')} onPress={() => router.push('/calls')} />
        <Tool icon="stats-chart" color="#2563EB" bg="#2563EB22" title={tr('الإحصائيات')} sub={tr('المشتركون، التجديد، سرعة ردّك')} onPress={() => router.push('/c/stats')} />
        <Tool icon="person-circle" color="#0EA5E9" bg="#0EA5E922" title={tr('ملفي التعريفي')} sub={tr('اللقب والنبذة التي يراها المشترك')} onPress={() => router.push('/c/profile')} />
        <Tool icon="settings" color={colors.text2} bg={colors.bubble} title={tr('الإعدادات')} sub={tr('ساعات العمل، بعد انتهاء الاشتراك')} onPress={() => router.push('/c/settings')} />
      </View>
    </ScrollView>
  );
}
