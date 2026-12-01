// صفحة أورفيكس داخل التطبيق فقط (ما تنفتح من برا): من صمّم وطوّر عراق فيت، وطرق التواصل
import React from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { T } from '@/components/ui';
import { OrvexMark, ORVEX } from '@/components/OrvexMark';
import { chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

const C = ORVEX.colors;

function Action({ icon, title, sub, url }: { icon: any; title: string; sub: string; url: string }) {
  useTheme();
  return (
    <Pressable onPress={() => Linking.openURL(url).catch(() => {})} accessibilityRole="link" accessibilityLabel={title}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: C.graphite, borderRadius: 16, padding: 14, opacity: pressed ? 0.8 : 1, borderWidth: 1, borderColor: '#2A2E35' })}>
      <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: C.obsidian, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#2A2E35' }}>
        <Ionicons name={icon} size={20} color={C.silver} />
      </View>
      <View style={{ flex: 1 }}>
        <T w="semibold" size={16} color="#FFFFFF">{title}</T>
        <T size={13} color={C.silver} style={{ writingDirection: 'ltr', textAlign: 'auto' }}>{sub}</T>
      </View>
      <Ionicons name={chev.next} size={18} color={C.steel} />
    </Pressable>
  );
}

export default function OrvexScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: C.obsidian }}>
      <StatusBar style="light" />
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={C.silver} />
          <T size={16} color={C.silver}>{tr('رجوع')}</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 22, paddingBottom: insets.bottom + 30, gap: 14 }}>
        <View style={{ alignItems: 'center', paddingVertical: 28, gap: 14 }}>
          <View style={{ width: 104, height: 104, borderRadius: 28, backgroundColor: C.graphite, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#2A2E35' }}>
            <OrvexMark size={64} />
          </View>
          <View style={{ alignItems: 'center', gap: 2 }}>
            <T w="bold" size={30} color="#FFFFFF" style={{ letterSpacing: 6, lineHeight: 40 }}>ORVEX</T>
            <T w="semibold" size={18} color={C.mist}>أورفيكس</T>
            <T w="semibold" size={11} color={C.steel} style={{ letterSpacing: 3, marginTop: 6 }}>POWERING POSSIBILITIES</T>
          </View>
        </View>
        <View style={{ backgroundColor: C.graphite, borderRadius: 18, padding: 16, gap: 6, borderWidth: 1, borderColor: '#2A2E35' }}>
          <T w="semibold" size={13} color={C.silver}>{tr('تصميم وتطوير')}</T>
          <T size={15} color={C.mist} style={{ lineHeight: 26 }}>{tr('تطبيق عراق فيت صمّمته وطوّرته أورفيكس، شركة تقنية لتطوير البرمجيات والحلول الرقمية: مواقع، متاجر إلكترونية، تطبيقات، أنظمة وذكاء اصطناعي.')}</T>
        </View>
        <Action icon="globe-outline" title={tr('الموقع الإلكتروني')} sub={ORVEX.siteLabel} url={ORVEX.site} />
        <Action icon="logo-instagram" title={tr('إنستغرام')} sub={ORVEX.igHandle} url={ORVEX.instagram} />
        <Action icon="chatbubble-ellipses-outline" title={tr('تواصل معنا')} sub={tr('رسالة مباشرة على إنستغرام')} url={ORVEX.dm} />
      </ScrollView>
    </View>
  );
}
