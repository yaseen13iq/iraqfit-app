// صفحة المؤسس والمالك: تصميم خاص ما موجود عند أي عضو ثاني
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@/components/Icon';
import { Image } from 'expo-image';
import * as WebBrowser from 'expo-web-browser';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { T } from '@/components/ui';
import { BadgeIcon } from '@/components/BadgeIcon';
import { api } from '@/lib/api';
import { chev, fmtDate } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

type Venture = { name: string; kind: string; kindLabel: string; desc: string; url: string | null };
type Founder = { name: string; title: string; tagline?: string; kicker?: string; ventures?: Venture[]; sections?: { title: string; body: string }[]; bio?: string; foundedAt?: string; achievements?: { title: string; date: string }[]; avatarUrl: string | null; stats?: { members: number; messages: number } };

const BG = '#0B0C0E', SILVER = '#B9BFC8', MIST = '#EEF0F3', STEEL = '#5F6772', LINE = '#22252B';

// الإطار الملكي المتحرك حول الصورة
function RoyalFrame({ uri, name, size }: { uri: string | null; name: string; size: number }) {
  // ثابت وهادئ: بدون دوران أو ارتداد
  const inner = size - 16;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ position: 'absolute', width: size, height: size }}>
        <Svg width={size} height={size}>
          <Defs>
            <LinearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#FFFFFF" />
              <Stop offset="0.35" stopColor={STEEL} />
              <Stop offset="0.6" stopColor="#FFFFFF" />
              <Stop offset="1" stopColor="#3A3F47" />
            </LinearGradient>
          </Defs>
          <Circle cx={size / 2} cy={size / 2} r={size / 2 - 3} stroke="url(#ring)" strokeWidth={3} fill="none" />
        </Svg>
      </View>
      <View style={{ width: inner, height: inner, borderRadius: inner / 2, overflow: 'hidden', backgroundColor: '#1C1F24', alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: BG }}>
        {uri ? <Image source={{ uri }} style={{ width: inner, height: inner }} contentFit="cover" /> : <T w="bold" size={inner * 0.38} color={MIST}>{(name || '؟').trim()[0]}</T>}
      </View>
      <View style={{ position: 'absolute', bottom: 2, right: 6 }}><BadgeIcon type="founder" size={30} ring={BG} /></View>
    </View>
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
      Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }).start();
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
              <RoyalFrame uri={f.avatarUrl} name={f.name} size={ring} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 18 }}>
              <T w="bold" size={28} color="#FFFFFF" style={{ lineHeight: 40 }}>{f.name}</T>
              <BadgeIcon type="founder" size={24} ring="#FFFFFF" />
            </View>
            <T w="semibold" size={15} color={SILVER}>{tr(f.title || 'المؤسس والمالك')}</T>
            {f.kicker ? <T w="semibold" size={10} color={STEEL} style={{ letterSpacing: 3, marginTop: 4 }}>{f.kicker}</T> : null}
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
            {f.ventures && f.ventures.length ? (
              <View style={{ gap: 10 }}>
                <T w="semibold" size={13} color={SILVER} style={{ paddingHorizontal: 4 }}>{tr('منصاتي ومواقعي وتطبيقاتي')}</T>
                {f.ventures.map((v, i) => (
                  <Pressable key={i} disabled={!v.url} onPress={() => v.url && WebBrowser.openBrowserAsync(v.url).catch(() => {})} accessibilityRole={v.url ? 'link' : undefined}
                    style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: pressed ? '#1B1E23' : '#15171B', borderRadius: 18, padding: 14, borderWidth: 1, borderColor: LINE })}>
                    <View style={{ width: 42, height: 42, borderRadius: 13, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name={v.kind === 'app' ? 'phone-portrait' : v.kind === 'site' ? 'globe' : v.kind === 'company' ? 'business' : 'layers'} size={20} color={BG} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <T w="bold" size={16} color="#FFFFFF">{v.name}</T>
                        {v.kindLabel ? <T size={11} color={STEEL}>{tr(v.kindLabel)}</T> : null}
                      </View>
                      {v.desc ? <T size={13} color={SILVER} style={{ lineHeight: 20 }}>{v.desc}</T> : null}
                    </View>
                    {v.url ? <Ionicons name={chev.next} size={18} color={STEEL} /> : null}
                  </Pressable>
                ))}
              </View>
            ) : null}
            {(f.sections || []).map((x, i) => (
              <View key={'s' + i} style={{ backgroundColor: '#15171B', borderRadius: 20, padding: 16, gap: 8, borderWidth: 1, borderColor: LINE }}>
                <T w="semibold" size={13} color={SILVER}>{x.title}</T>
                <T size={15} color={MIST} style={{ lineHeight: 26 }}>{x.body}</T>
              </View>
            ))}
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
