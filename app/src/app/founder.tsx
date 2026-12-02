// صفحة المؤسس والمالك: تصميم خاص ما موجود عند أي عضو ثاني
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { T } from '@/components/ui';
import { BadgeIcon } from '@/components/BadgeIcon';
import { api } from '@/lib/api';
import { chev, fmtDate } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

type Founder = { name: string; title: string; tagline?: string; bio?: string; foundedAt?: string; achievements?: { title: string; date: string }[]; avatarUrl: string | null; stats?: { members: number; messages: number } };

const BG = '#0B0C0E', SILVER = '#B9BFC8', MIST = '#EEF0F3', STEEL = '#5F6772', LINE = '#22252B';

// شرارات تطلع لحظة فتح الصفحة
function Sparks({ size }: { size: number }) {
  const [anims] = useState(() => Array.from({ length: 14 }, () => new Animated.Value(0)));
  useEffect(() => {
    Animated.stagger(45, anims.map((a) => Animated.timing(a, { toValue: 1, duration: 1300, easing: Easing.out(Easing.cubic), useNativeDriver: true }))).start();
  }, [anims]);
  return (
    <View pointerEvents="none" style={{ position: 'absolute', width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {anims.map((a, i) => {
        const ang = (i / anims.length) * Math.PI * 2;
        const dist = size * (0.55 + (i % 3) * 0.12);
        return (
          <Animated.View key={i} style={{
            position: 'absolute', width: i % 2 ? 4 : 6, height: i % 2 ? 4 : 6, borderRadius: 3, backgroundColor: i % 3 ? '#FFFFFF' : SILVER,
            opacity: a.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0, 1, 0] }),
            transform: [{ translateX: a.interpolate({ inputRange: [0, 1], outputRange: [0, Math.cos(ang) * dist] }) }, { translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, Math.sin(ang) * dist] }) }, { scale: a.interpolate({ inputRange: [0, 1], outputRange: [1.4, 0.4] }) }]
          }} />
        );
      })}
    </View>
  );
}

// الإطار الملكي المتحرك حول الصورة
function RoyalFrame({ uri, name, size }: { uri: string | null; name: string; size: number }) {
  const [spin] = useState(() => new Animated.Value(0));
  const [enter] = useState(() => new Animated.Value(0));
  useEffect(() => {
    Animated.spring(enter, { toValue: 1, damping: 12, stiffness: 120, useNativeDriver: true }).start();
    const loop = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 7000, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [spin, enter]);
  const rot = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const inner = size - 16;
  return (
    <Animated.View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', opacity: enter, transform: [{ scale: enter.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }] }}>
      <Animated.View style={{ position: 'absolute', width: size, height: size, transform: [{ rotate: rot }] }}>
        <Svg width={size} height={size}>
          <Defs>
            <LinearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" />
              <Stop offset="0.35" stopColor={STEEL} />
              <Stop offset="0.6" stopColor="#FFFFFF" />
              <Stop offset="1" stopColor="#3A3F47" />
            </LinearGradient>
          </Defs>
          <Circle cx={size / 2} cy={size / 2} r={size / 2 - 3} stroke="url(#ring)" strokeWidth={4} fill="none" strokeDasharray={`${size * 0.9} ${size * 0.12}`} strokeLinecap="round" />
        </Svg>
      </Animated.View>
      <View style={{ width: inner, height: inner, borderRadius: inner / 2, overflow: 'hidden', backgroundColor: '#1C1F24', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: BG }}>
        {uri ? <Image source={{ uri }} style={{ width: inner, height: inner }} contentFit="cover" /> : <T w="bold" size={inner * 0.38} color={MIST}>{(name || '؟').trim()[0]}</T>}
      </View>
      <View style={{ position: 'absolute', bottom: 2, right: 6 }}><BadgeIcon type="founder" size={30} ring={BG} /></View>
    </Animated.View>
  );
}

export default function FounderScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [f, setF] = useState<Founder | null>(null);
  const [err, setErr] = useState('');
  const [fade] = useState(() => new Animated.Value(0));
  const [days, setDays] = useState(0);
  useEffect(() => {
    api<Founder>('/founder').then((x) => {
      setF(x);
      if (x.foundedAt) setDays(Math.max(1, Math.floor((Date.now() - Date.parse(x.foundedAt + 'T12:00:00Z')) / 86400000)));
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Animated.timing(fade, { toValue: 1, duration: 600, delay: 250, useNativeDriver: true }).start();
    }).catch((e) => setErr(e.message));
  }, [fade]);
  const ring = Math.min(150, width * 0.4);
  const founded = f?.foundedAt ? Date.parse(f.foundedAt + 'T12:00:00Z') : null;

  return (
    <View style={{ flex: 1, backgroundColor: BG, overflow: 'hidden' }}>
      <StatusBar style="light" />
      <View style={{ position: 'absolute', top: -width * 0.6, left: -width * 0.25, width: width * 1.5, height: width * 1.2, borderRadius: width, backgroundColor: '#1A1C22', opacity: 0.8 }} />
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={SILVER} />
          <T size={16} color={SILVER}>{tr('رجوع')}</T>
        </Pressable>
      </View>
      {!f ? (err ? <T color={SILVER} style={{ textAlign: 'center', marginTop: 60 }}>{err}</T> : <ActivityIndicator color="#fff" style={{ marginTop: 60 }} />) : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 40, alignItems: 'stretch' }}>
          <View style={{ alignItems: 'center', paddingTop: 12 }}>
            <View style={{ alignItems: 'center', justifyContent: 'center' }}>
              <Sparks size={ring} />
              <RoyalFrame uri={f.avatarUrl} name={f.name} size={ring} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 18 }}>
              <T w="bold" size={28} color="#FFFFFF" style={{ lineHeight: 40 }}>{f.name}</T>
              <BadgeIcon type="founder" size={24} ring="#FFFFFF" />
            </View>
            <T w="semibold" size={15} color={SILVER}>{tr(f.title || 'المؤسس والمالك')}</T>
            <T w="semibold" size={10} color={STEEL} style={{ letterSpacing: 3, marginTop: 4 }}>IRAQFIT FOUNDER</T>
            {f.tagline ? <T size={15} color={MIST} style={{ textAlign: 'center', marginTop: 14, lineHeight: 24 }}>{f.tagline}</T> : null}
          </View>

          <Animated.View style={{ opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }], gap: 14, marginTop: 24 }}>
            {f.stats ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {[[f.stats.members, tr('المشتركون')], [f.stats.messages, tr('الرسائل')], [days, tr('يوم من التأسيس')]].map(([n, l], i) => (
                  <View key={i} style={{ flex: 1, backgroundColor: '#15171B', borderRadius: 18, paddingVertical: 14, alignItems: 'center', borderWidth: 1, borderColor: LINE }}>
                    <T w="bold" size={22} color="#FFFFFF">{String(n)}</T>
                    <T size={12} color={SILVER}>{l as string}</T>
                  </View>
                ))}
              </View>
            ) : null}
            {f.bio ? (
              <View style={{ backgroundColor: '#15171B', borderRadius: 20, padding: 16, gap: 8, borderWidth: 1, borderColor: LINE }}>
                <T w="semibold" size={13} color={SILVER}>{tr('عن المؤسس')}</T>
                <T size={15} color={MIST} style={{ lineHeight: 26 }}>{f.bio}</T>
              </View>
            ) : null}
            {founded || (f.achievements && f.achievements.length) ? (
              <View style={{ backgroundColor: '#15171B', borderRadius: 20, padding: 16, borderWidth: 1, borderColor: LINE }}>
                <T w="semibold" size={13} color={SILVER} style={{ marginBottom: 10 }}>{tr('سجل التأسيس')}</T>
                {founded ? (
                  <View style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 8 }}>
                    <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="flag" size={16} color={BG} /></View>
                    <View style={{ flex: 1 }}>
                      <T w="semibold" size={15} color="#FFFFFF">{tr('إطلاق منصة عراق فيت')}</T>
                      <T size={12} color={SILVER}>{fmtDate(founded, true)}</T>
                    </View>
                  </View>
                ) : null}
                {(f.achievements || []).map((a, i) => (
                  <View key={i} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 8, borderTopWidth: 1, borderTopColor: LINE }}>
                    <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: STEEL, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="trophy-outline" size={16} color={SILVER} /></View>
                    <View style={{ flex: 1 }}>
                      <T w="medium" size={15} color={MIST}>{a.title}</T>
                      {a.date ? <T size={12} color={SILVER} style={{ writingDirection: 'ltr', textAlign: 'auto' }}>{a.date}</T> : null}
                    </View>
                  </View>
                ))}
              </View>
            ) : null}
          </Animated.View>
        </ScrollView>
      )}
    </View>
  );
}
