// رسم طبقات القصة (النصوص والرسم) فوق الصورة أو الفيديو، بنفس المقاس بالمحرر والعرض
import React from 'react';
import { Platform, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import * as ScreenCapture from 'expo-screen-capture';
import type { FLayer } from '@/lib/forum';

export const VB_W = 1000;
export const VB_H = 1778;
export const BASE_W = 360;
export const STORY_COLORS = ['#FFFFFF', '#111111', '#F43F5E', '#F97316', '#FACC15', '#22C55E', '#06B6D4', '#3B82F6', '#8B5CF6', '#EC4899'];

export function TextLayerView({ l, scale }: { l: Extract<FLayer, { type: 'text' }>; scale: number }) {
  const fs = l.size * scale * (l.scale || 1);
  return (
    <View style={{ backgroundColor: l.bg || 'transparent', paddingHorizontal: l.bg ? fs * 0.45 : 0, paddingVertical: l.bg ? fs * 0.18 : 0, borderRadius: fs * 0.35, transform: [{ rotate: `${l.rot || 0}deg` }] }}>
      <Text style={{ color: l.color, fontSize: fs, lineHeight: fs * 1.45, fontFamily: 'IBMPlexSansArabic_700Bold', textAlign: 'center', textShadowColor: l.bg ? 'transparent' : 'rgba(0,0,0,0.45)', textShadowRadius: l.bg ? 0 : 6, textShadowOffset: { width: 0, height: 1 } }}>{l.text}</Text>
    </View>
  );
}

export function StoryLayers({ layers, width, height, skip }: { layers: FLayer[]; width: number; height: number; skip?: number }) {
  const scale = width / BASE_W;
  const draws = layers.filter((l) => l.type === 'draw') as Extract<FLayer, { type: 'draw' }>[];
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, width, height }}>
      {draws.length ? (
        <Svg width={width} height={height} viewBox={`0 0 ${VB_W} ${VB_H}`} style={{ position: 'absolute' }}>
          {draws.map((d, i) => <Path key={i} d={d.d} stroke={d.color} strokeWidth={d.width * (VB_W / BASE_W)} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
        </Svg>
      ) : null}
      {layers.map((l, i) => (l.type === 'text' && i !== skip ? (
        <View key={i} style={{ position: 'absolute', left: 0, top: 0, width, height, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: (l.x - 0.5) * width }, { translateY: (l.y - 0.5) * height }] }}>
          <View style={{ maxWidth: width * 0.9 }}><TextLayerView l={l} scale={scale} /></View>
        </View>
      ) : null))}
    </View>
  );
}

// حماية القصة من التصوير: الأندرويد يمنع، والآيفون يمنع التسجيل وينبّه إذا انصورت
function PreventOnly() { ScreenCapture.usePreventScreenCapture('story'); return null; }
function IosGuard({ onShot }: { onShot: () => void }) { ScreenCapture.usePreventScreenCapture('story'); ScreenCapture.useScreenshotListener(onShot); return null; }
export function ShotGuard({ protect, onShot }: { protect: boolean; onShot: () => void }) {
  if (Platform.OS === 'web') return null;
  if (Platform.OS === 'android') return protect ? <PreventOnly /> : null;
  return protect ? <IosGuard onShot={onShot} /> : null;
}
