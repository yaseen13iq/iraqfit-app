// شاشات التحميل: شكل الصفحة باهت ويلمع بهدوء لحد ما يوصل المحتوى، مثل إنستغرام (الرقم 9 بالخطة)
import React, { useEffect } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { colors, radius } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';

function usePulse() {
  const v = useSharedValue(0.55);
  useEffect(() => { v.set(withRepeat(withTiming(1, { duration: 900, easing: Easing.inOut(Easing.quad) }), -1, true)); }, [v]);
  return useAnimatedStyle(() => ({ opacity: v.get() }));
}

export function Bone({ w = '100%', h = 14, r = 7, style }: { w?: number | `${number}%`; h?: number; r?: number; style?: StyleProp<ViewStyle> }) {
  useTheme();
  return <View style={[{ width: w, height: h, borderRadius: r, backgroundColor: colors.field }, style]} />;
}

// قائمة: صورة دائرية وسطرين (المحادثات، المشتركين، الإشعارات)
export function SkeletonList({ rows = 7, avatar = 48, style }: { rows?: number; avatar?: number; style?: StyleProp<ViewStyle> }) {
  const a = usePulse();
  return (
    <Animated.View style={[{ paddingHorizontal: 16, paddingTop: 8 }, a, style]} accessibilityLabel="loading">
      {Array.from({ length: rows }).map((_, i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11 }}>
          <Bone w={avatar} h={avatar} r={avatar / 2} />
          <View style={{ flex: 1, gap: 8 }}>
            <Bone w={`${55 + ((i * 17) % 30)}%` as `${number}%`} h={13} />
            <Bone w={`${35 + ((i * 23) % 40)}%` as `${number}%`} h={11} />
          </View>
        </View>
      ))}
    </Animated.View>
  );
}

// بطاقات (الرئيسية، الجدول، التقدّم، الإعدادات)
export function SkeletonCards({ cards = 3, style }: { cards?: number; style?: StyleProp<ViewStyle> }) {
  const a = usePulse();
  useTheme();
  return (
    <Animated.View style={[{ gap: 14 }, a, style]} accessibilityLabel="loading">
      {Array.from({ length: cards }).map((_, i) => (
        <View key={i} style={{ backgroundColor: colors.card, borderRadius: radius.lg, padding: 18, gap: 12 }}>
          <Bone w="40%" h={14} />
          <Bone w="85%" h={12} />
          <Bone w={i % 2 ? '60%' : '72%'} h={12} />
        </View>
      ))}
    </Animated.View>
  );
}

// منشورات المجتمع
export function SkeletonPosts({ posts = 3 }: { posts?: number }) {
  const a = usePulse();
  return (
    <Animated.View style={[{ paddingHorizontal: 16, gap: 22, paddingTop: 10 }, a]} accessibilityLabel="loading">
      {Array.from({ length: posts }).map((_, i) => (
        <View key={i} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Bone w={40} h={40} r={20} />
            <View style={{ gap: 6, flex: 1 }}><Bone w="35%" h={12} /><Bone w="20%" h={10} /></View>
          </View>
          <Bone w="92%" h={12} /><Bone w="70%" h={12} />
          {i % 2 === 0 ? <Bone w="100%" h={200} r={16} /> : null}
        </View>
      ))}
    </Animated.View>
  );
}

// فقاعات محادثة
export function SkeletonBubbles() {
  const a = usePulse();
  const rows = [['60%', 0], ['42%', 1], ['70%', 0], ['35%', 1], ['55%', 1], ['48%', 0]] as const;
  return (
    <Animated.View style={[{ padding: 14, gap: 10, flex: 1, width: '100%', justifyContent: 'flex-end' }, a]} accessibilityLabel="loading">
      {rows.map(([w, mine], i) => <Bone key={i} w={w} h={38} r={18} style={{ alignSelf: mine ? 'flex-end' : 'flex-start' }} />)}
    </Animated.View>
  );
}
