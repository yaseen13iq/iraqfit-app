// شارة التوثيق جنب الاسم: وردة ملونة بداخلها صح، وشارة المؤسس سودة بتاج
import React, { useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { SlideInDown } from 'react-native-reanimated';
import * as Haptics from 'expo-haptics';
import { Modal } from './Modal';
import { T } from './ui';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { router } from 'expo-router';
import type { Badge } from '@/lib/api';
import { tr } from '@/lib/i18n';

export const BADGE_INFO: Record<string, { label: string; color: string; desc: string }> = {
  founder: { label: 'المؤسس والمالك', color: '#0B0C0E', desc: 'المؤسس والمالك الرسمي لمنصة عراق فيت' },
  official: { label: 'الحساب الرسمي', color: '#475569', desc: 'حساب رسمي تابع لمنصة عراق فيت' },
  verified: { label: 'شارة التحقق', color: '#1D9BF0', desc: 'حساب حقيقي تم التحقق منه' },
  professional: { label: 'الاعتماد المهني', color: '#0D9488', desc: 'مدرب أو مختص معتمد مهنياً' },
  expert: { label: 'خبير لياقة', color: '#EA580C', desc: 'شخص لديه مؤهلات أو خبرة مهنية تم التحقق منها' },
  athlete: { label: 'رياضي معتمد', color: '#16A34A', desc: 'تم التحقق من مشاركاته أو إنجازاته الرياضية' },
  vip: { label: 'عضو VIP', color: '#9333EA', desc: 'عضوية مميزة تمنحها الإدارة وفق شروط VIP' }
};

function rosette(r1: number, r2: number, n: number) {
  let d = '';
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1;
    const a = (Math.PI * i) / n - Math.PI / 2;
    d += (i ? 'L' : 'M') + (12 + r * Math.cos(a)).toFixed(2) + ',' + (12 + r * Math.sin(a)).toFixed(2);
  }
  return d + 'Z';
}
const ROS = rosette(11, 9.2, 12);

// رمز داخلي مختلف لكل شارة حتى تنعرف من شكلها
const st = { fill: 'none', stroke: '#fff', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
const GLYPH: Record<string, React.ReactNode> = {
  founder: <Path d="M6.5 15.6h11M7 9.3l2.6 2.5L12 7.8l2.4 4 2.6-2.5-1 5H8z" {...st} strokeWidth={1.6} />,
  verified: <Path d="M7.8 12.3l2.7 2.7 5.7-6" {...st} strokeWidth={2.2} />,
  official: <Path d="M12 6.6l4.6 1.8v3.3c0 2.8-2 4.6-4.6 5.6-2.6-1-4.6-2.8-4.6-5.6V8.4zM10 11.9l1.5 1.5 2.7-3" {...st} strokeWidth={1.5} />,
  professional: <Path d="M7 10h10v6.2H7zM10 10V8.4h4V10M7 12.8h10" {...st} strokeWidth={1.5} />,
  expert: <Path d="M12.9 6.6L8.6 12.6h3.2l-.9 4.8 4.4-6.1h-3.2z" {...st} strokeWidth={1.5} />,
  athlete: <Path d="M12 13.4a2.8 2.8 0 1 0 0-5.6 2.8 2.8 0 0 0 0 5.6zM10.4 13l-1 4 2.6-1.3 2.6 1.3-1-4" {...st} strokeWidth={1.5} />,
  vip: <Path d="M8.4 8.4h7.2l1.8 2.4L12 16.6l-5.4-5.8zM6.6 10.8h10.8M10.6 8.4L12 16.6l1.4-8.2" {...st} strokeWidth={1.3} />
};

export function BadgeIcon({ type, size = 16, ring }: { type: string; size?: number; ring?: string }) {
  const info = BADGE_INFO[type] || BADGE_INFO.verified;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel={tr(info.label)}>
      {ring ? <Path d={rosette(12, 10.2, 12)} fill={ring} /> : null}
      <Path d={ROS} fill={info.color} />
      {GLYPH[type] || GLYPH.verified}
    </Svg>
  );
}

// أهم شارة من القائمة (الخادم يرتبها من الأهم)
export function topBadge(badges?: Badge[] | null): Badge | null {
  return badges && badges.length ? badges[0] : null;
}

// الشارات جنب الاسم (لحد 3 بنفس الوقت): الضغط يفتح قائمة بكل الشارات ومعانيها
export function NameBadge({ badges, size = 16, max = 3 }: { badges?: Badge[] | null; size?: number; max?: number }) {
  const [open, setOpen] = useState(false);
  const list = (badges || []).filter((b) => b && b.type);
  if (!list.length) return null;
  const shown = list.slice(0, max);
  const onPress = () => {
    Haptics.selectionAsync().catch(() => {});
    if (list.length === 1 && list[0].type === 'founder') return router.push('/founder');
    setOpen(true);
  };
  return (
    <>
      <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel={shown.map((b) => tr((BADGE_INFO[b.type] || BADGE_INFO.verified).label)).join('، ')} onPress={onPress}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 2, marginHorizontal: 3 }}>
        {shown.map((b, i) => <BadgeIcon key={b.type + i} type={b.type} size={size} />)}
        {list.length > max ? <T size={Math.round(size * 0.7)} w="bold" color="#8E8E96">{`+${list.length - max}`}</T> : null}
      </Pressable>
      {open ? <BadgesSheet badges={list} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

// قائمة الشارات بنافذة من الأسفل
export function BadgesSheet({ badges, onClose }: { badges: Badge[]; onClose: () => void }) {
  useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={onClose} />
      <Animated.View entering={SlideInDown.springify().damping(20)} style={{ backgroundColor: colors.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10, paddingHorizontal: 18, paddingBottom: insets.bottom + 18, gap: 4 }}>
        <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: colors.handle, marginBottom: 10 }} />
        <T w="bold" size={18} style={{ marginBottom: 6 }}>{tr('الشارات')}</T>
        {badges.map((b, i) => {
          const info = BADGE_INFO[b.type] || BADGE_INFO.verified;
          return (
            <Pressable key={b.type + i} disabled={b.type !== 'founder'} onPress={() => { onClose(); router.push('/founder'); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.line }}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: info.color + '1A', alignItems: 'center', justifyContent: 'center' }}><BadgeIcon type={b.type} size={28} /></View>
              <View style={{ flex: 1 }}>
                <T w="semibold" size={16}>{tr(info.label)}</T>
                <T size={13} color={colors.muted} style={{ lineHeight: 20 }}>{tr(info.desc)}</T>
              </View>
            </Pressable>
          );
        })}
      </Animated.View>
    </Modal>
  );
}
