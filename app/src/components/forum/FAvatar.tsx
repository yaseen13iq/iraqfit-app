// صورة حساب المنتدى: حلقة القصة (إذا عنده قصة جديدة)، وتاج للمراكز الثلاثة الأولى بالتصنيف
import React, { useId } from 'react';
import { View } from 'react-native';
import { Image } from 'expo-image';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import Svg, { Defs, LinearGradient, Stop, Circle } from 'react-native-svg';
import { T } from '../ui';
import { BadgeIcon, topBadge } from '../BadgeIcon';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import type { FAuthor } from '@/lib/forum';

// بلاتيني، فضي، برونزي
export const CROWN = ['#E2E8F0', '#94A3B8', '#C0773A'];

export function FAvatar({ a, size = 42, story }: { a: FAuthor | null | undefined; size?: number; story?: 'new' | 'seen' | null }) {
  useTheme();
  const gid = 'sr' + useId().replace(/[^a-zA-Z0-9]/g, '');
  const crown = a && a.rank && a.rank <= 3 ? CROWN[a.rank - 1] : null;
  const ring = story || crown ? 3 : 0;
  const inner = size - (ring ? ring * 2 + 3 : 0);
  const founder = a?.kind === 'founder';
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      {ring ? (
        <Svg width={size} height={size} style={{ position: 'absolute' }}>
          <Defs>
            <LinearGradient id={gid} x1="0" y1="1" x2="1" y2="0">
              <Stop offset="0" stopColor={story === 'new' ? colors.accent : crown || colors.line} />
              <Stop offset="1" stopColor={story === 'new' ? '#EC4899' : crown || colors.line} />
            </LinearGradient>
          </Defs>
          <Circle cx={size / 2} cy={size / 2} r={size / 2 - 1.5} stroke={story === 'seen' && !crown ? colors.line : `url(#${gid})`} strokeWidth={ring} fill="none" />
        </Svg>
      ) : null}
      <View style={{ width: inner, height: inner, borderRadius: inner / 2, overflow: 'hidden', backgroundColor: founder ? '#0B0C0E' : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        {a?.avatarUrl ? <Image source={{ uri: a.avatarUrl }} style={{ width: inner, height: inner }} contentFit="cover" transition={150} />
          : a?.kind === 'alias' ? <MaterialCommunityIcons name="shield-account" size={inner * 0.55} color={colors.accent} />
            : <T w="bold" size={inner * 0.42} color={founder ? '#fff' : colors.accent}>{(a?.name || '؟').trim()[0]}</T>}
      </View>
      {crown ? (
        <View style={{ position: 'absolute', top: -size * 0.2, alignSelf: 'center', transform: [{ rotate: '-12deg' }] }} accessibilityLabel={tr('المركز {0}', a!.rank!)}>
          <MaterialCommunityIcons name="crown" size={Math.max(14, size * 0.4)} color={crown} style={{ textShadowColor: 'rgba(0,0,0,0.35)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } }} />
        </View>
      ) : null}
    </View>
  );
}

// الاسم مع الشارة وعلامة الكابتن
export function FName({ a, size = 15, color }: { a: FAuthor | null | undefined; size?: number; color?: string }) {
  useTheme();
  if (!a) return null;
  const b = topBadge(a.badges);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, flexShrink: 1 }}>
      <T w="semibold" size={size} color={color || colors.text} numberOfLines={1} style={{ flexShrink: 1 }}>{a.name}</T>
      {b ? <BadgeIcon type={b.type} size={size} /> : null}
      {a.kind === 'coach' ? <View style={{ backgroundColor: colors.accent, borderRadius: 6, paddingHorizontal: 5 }}><T w="semibold" size={10} color="#fff">{tr('الكابتن')}</T></View> : null}
      {a.rank && a.rank <= 50 && a.rank > 3 ? <T size={11} w="semibold" color={colors.muted}>#{a.rank}</T> : null}
    </View>
  );
}
