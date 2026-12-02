// شاشة التحديث: تطلع فوق كل التطبيق إذا الإصدار الجديد أحدث من النسخة المثبتة (اختيارية أو إجبارية حسب لوحة التحكم)
import React, { useEffect, useState } from 'react';
import { Animated, Easing, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Button } from './ui';
import { APP_VERSION, type AppUpdate } from '@/lib/api';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

// 1.10.0 أحدث من 1.9.2
export function newer(a: string, b: string) {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) { const x = pa[i] || 0, y = pb[i] || 0; if (x !== y) return x > y; }
  return false;
}

let dismissed = ''; // «لاحقاً» تبقى لحد ما ينسد التطبيق

export function UpdateGate({ update }: { update: AppUpdate | null | undefined }) {
  useTheme();
  const insets = useSafeAreaInsets();
  const [hidden, setHidden] = useState(false);
  const [anim] = useState(() => new Animated.Value(0));
  const show = !!update && newer(update.version, APP_VERSION) && !(hidden || (!update.forced && dismissed === update.version));
  useEffect(() => {
    if (show) {
      Animated.timing(anim, { toValue: 1, duration: 420, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }
  }, [show, anim]);
  if (!show || !update) return null;
  const url = Platform.OS === 'ios' ? update.iosUrl : update.androidUrl || update.iosUrl;
  const later = () => { dismissed = update.version; setHidden(true); };
  return (
    <Animated.View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 1000, backgroundColor: colors.bg, opacity: anim }} accessibilityViewIsModal>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 360, backgroundColor: colors.accentSoft }} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: insets.top + 50, paddingHorizontal: 24, paddingBottom: insets.bottom + 24 }}>
        <Animated.View style={{ alignItems: 'center', transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }] }}>
          <View style={{ shadowColor: colors.accent, shadowOpacity: 0.35, shadowRadius: 24, shadowOffset: { width: 0, height: 12 }, elevation: 10, borderRadius: 30 }}>
            <Image source={update.imageUrl ? { uri: update.imageUrl } : require('../../assets/icon.png')} style={{ width: 120, height: 120, borderRadius: 30 }} contentFit="cover" />
          </View>
          <View style={{ marginTop: 22, backgroundColor: colors.accent, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 3 }}>
            <T w="semibold" size={13} color="#fff" style={{ writingDirection: 'ltr' }}>{'v' + update.version}</T>
          </View>
          <T w="bold" size={28} style={{ marginTop: 12, textAlign: 'center', lineHeight: 40 }}>{tr(update.title || 'تحديث جديد')}</T>
          <T size={15} color={colors.muted} style={{ textAlign: 'center', marginTop: 4 }}>{update.forced ? tr('لازم تحدّث التطبيق حتى تكمل') : tr('نسخة جديدة من عراق فيت صارت جاهزة')}</T>
        </Animated.View>
        {update.notes ? (
          <View style={{ marginTop: 26, backgroundColor: colors.card, borderRadius: 22, padding: 18, gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <Ionicons name="sparkles" size={18} color={colors.accent} />
              <T w="semibold" size={16}>{tr('شنو الجديد')}</T>
            </View>
            <T size={15} color={colors.text2} style={{ lineHeight: 26 }}>{update.notes}</T>
          </View>
        ) : null}
        <View style={{ flex: 1, minHeight: 24 }} />
        <Button title={tr('تحديث الآن')} kind="accent" onPress={() => { if (url) Linking.openURL(url).catch(() => {}); }} disabled={!url} />
        {!update.forced ? (
          <Pressable onPress={later} accessibilityRole="button" style={{ alignSelf: 'center', paddingVertical: 14, paddingHorizontal: 24 }}>
            <T w="medium" color={colors.muted}>{tr('لاحقاً')}</T>
          </Pressable>
        ) : <View style={{ height: 14 }} />}
      </ScrollView>
    </Animated.View>
  );
}
