/* eslint-disable react-hooks/refs -- React Compiler غير مفعّل؛ قيمة Animated ثابتة عبر useRef */
// خلفية المحادثة: نقشة أو تدرج أو صورة، مع ضبابية وحركة خفيفة مع ميلان الجهاز (مثل تيليجرام)
import React, { useEffect, useRef } from 'react';
import { Animated, Platform, StyleSheet, View } from 'react-native';
import Svg, { Defs, G, LinearGradient, Path, Pattern, Rect, Stop } from 'react-native-svg';
import { Image } from 'expo-image';
import { DeviceMotion } from 'expo-sensors';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { wallPath } from '@/lib/wallPath';
import { DOODLES, PLACES, TILE, wallById, type Wall } from '@/lib/wallpapers';

const MOVE = 14;

export function WallArt({ wall, photo, blur, scheme, idSuffix = '' }: { wall: Wall; photo?: string; blur?: boolean; scheme: 'light' | 'dark'; idSuffix?: string }) {
  if (wall.kind === 'none') return <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.card }]} />;
  if (wall.kind === 'photo') {
    return photo ? <Image source={{ uri: wallPath(photo) }} style={StyleSheet.absoluteFill} contentFit="cover" blurRadius={blur ? 24 : 0} />
      : <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bubble }]} />;
  }
  // المعرّف يتغيّر ويه الوضع: react-native-svg يحتفظ بالنقشة والتدرج حسب المعرّف، فبدونه تبقى ألوان الفاتح بالداكن
  const pid = 'p' + wall.id + scheme + idSuffix;
  if (wall.kind === 'gradient') {
    const [a, b, c] = scheme === 'dark' ? wall.dark : wall.light;
    return (
      <Svg key={pid} width="100%" height="100%" style={StyleSheet.absoluteFill} preserveAspectRatio="none">
        <Defs>
          <LinearGradient id={pid} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={a} /><Stop offset="0.5" stopColor={b} /><Stop offset="1" stopColor={c} />
          </LinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${pid})`} />
      </Svg>
    );
  }
  const [bg, ink] = scheme === 'dark' ? wall.dark : wall.light;
  return (
    <Svg key={pid} width="100%" height="100%" style={StyleSheet.absoluteFill}>
      <Defs>
        <Pattern id={pid} patternUnits="userSpaceOnUse" width={TILE} height={TILE}>
          {PLACES.map(([x, y, r, s], i) => (
            <G key={i} transform={`translate(${x} ${y}) rotate(${r} 12 12) scale(${s})`}>
              <Path d={DOODLES[i % DOODLES.length]} fill="none" stroke={ink} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
            </G>
          ))}
        </Pattern>
      </Defs>
      <Rect x="0" y="0" width="100%" height="100%" fill={bg} />
      <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${pid})`} />
    </Svg>
  );
}

export function ChatWallpaper() {
  const { device, scheme } = useTheme();
  const wall = wallById(device.wallpaper);
  const motion = !!device.wallMotion && wall.kind !== 'none';
  const x = useRef(new Animated.Value(0)).current;
  const y = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (!motion || Platform.OS === 'web') return;
    let sub: { remove: () => void } | null = null;
    DeviceMotion.isAvailableAsync().then((ok) => {
      if (!ok) return;
      DeviceMotion.setUpdateInterval(60);
      sub = DeviceMotion.addListener((m) => {
        const r = m.rotation; if (!r) return;
        const gx = Math.max(-1, Math.min(1, (r.gamma || 0) / 0.6));
        const gy = Math.max(-1, Math.min(1, ((r.beta || 0) - 0.8) / 0.6));
        Animated.spring(x, { toValue: -gx * MOVE, useNativeDriver: true, speed: 6, bounciness: 0 }).start();
        Animated.spring(y, { toValue: -gy * MOVE, useNativeDriver: true, speed: 6, bounciness: 0 }).start();
      });
    }).catch(() => {});
    return () => { sub?.remove(); };
  }, [motion, x, y]);
  if (wall.kind === 'none') return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { overflow: 'hidden' }]}>
      <Animated.View style={{ position: 'absolute', top: -MOVE, bottom: -MOVE, left: -MOVE, right: -MOVE, transform: [{ translateX: x }, { translateY: y }] }}>
        <WallArt wall={wall} photo={device.wallPhoto} blur={device.wallBlur} scheme={scheme} />
      </Animated.View>
    </View>
  );
}

export const useHasWallpaper = () => wallById(useTheme().device.wallpaper).kind !== 'none';
