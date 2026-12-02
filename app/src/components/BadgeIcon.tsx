// شارة التوثيق جنب الاسم: وردة ملونة بداخلها صح، وشارة المؤسس سودة بتاج
import React from 'react';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { router } from 'expo-router';
import type { Badge } from '@/lib/api';
import { tr } from '@/lib/i18n';
import { notice } from '@/lib/confirm';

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

export function BadgeIcon({ type, size = 16, ring }: { type: string; size?: number; ring?: string }) {
  const info = BADGE_INFO[type] || BADGE_INFO.verified;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" accessibilityLabel={tr(info.label)}>
      {ring ? <Path d={rosette(12, 10.2, 12)} fill={ring} /> : null}
      <Path d={ROS} fill={info.color} />
      {type === 'founder'
        ? <Path d="M6.5 15.6h11M7 9.3l2.6 2.5L12 7.8l2.4 4 2.6-2.5-1 5H8z" fill="none" stroke="#fff" strokeWidth={1.6} strokeLinejoin="round" />
        : <Path d="M7.8 12.3l2.7 2.7 5.7-6" fill="none" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" />}
    </Svg>
  );
}

// أهم شارة من القائمة (الخادم يرتبها من الأهم)
export function topBadge(badges?: Badge[] | null): Badge | null {
  return badges && badges.length ? badges[0] : null;
}

// الشارة جنب الاسم: الضغط عليها يشرح معناها (والمؤسس يفتح صفحته)
export function NameBadge({ badges, size = 16 }: { badges?: Badge[] | null; size?: number }) {
  const b = topBadge(badges);
  if (!b) return null;
  const info = BADGE_INFO[b.type] || BADGE_INFO.verified;
  return (
    <Pressable hitSlop={8} accessibilityRole="button" accessibilityLabel={tr(info.label)}
      onPress={() => (b.type === 'founder' ? router.push('/founder') : notice(tr(info.label), tr(info.desc)))}>
      <View style={{ marginHorizontal: 3 }}><BadgeIcon type={b.type} size={size} /></View>
    </Pressable>
  );
}
