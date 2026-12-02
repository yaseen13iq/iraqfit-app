// رسم بياني بسيط للوزن والقياسات
import React, { useState } from 'react';
import { View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Line, Path, Stop, Text as SvgText } from 'react-native-svg';
import { colors, arNum, fonts } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';

export type Pt = { t: number; v: number };
const fmt = (v: number) => arNum(String(Math.round(v * 10) / 10)).replace('.', '.');

export function LineChart({ points, height = 170, dark, unit = '', goal }: { points: Pt[]; height?: number; dark?: boolean; unit?: string; goal?: number | null }) {
  useTheme();
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(e.nativeEvent.layout.width);
  const padX = 14, padTop = 22, padBottom = 20;
  const line = dark ? '#FFFFFF' : colors.accent;
  const grid = dark ? 'rgba(255,255,255,0.14)' : colors.line;
  const label = dark ? colors.heroMuted : colors.muted;
  if (points.length === 0) return <View style={{ height }} onLayout={onLayout} />;
  const vals = points.map((p) => p.v).concat(goal ? [goal] : []);
  let min = Math.min(...vals), max = Math.max(...vals);
  if (max - min < 2) { min -= 1; max += 1; }
  const pad = (max - min) * 0.15;
  min -= pad; max += pad;
  const t0 = points[0].t, t1 = points[points.length - 1].t;
  // نرسم من اليمين لليسار؟ لا: الزمن يمشي من اليسار لليمين مثل كل الرسوم البيانية
  const x = (t: number) => (t1 === t0 ? w / 2 : padX + ((t - t0) / (t1 - t0)) * (w - padX * 2));
  const y = (v: number) => padTop + (1 - (v - min) / (max - min)) * (height - padTop - padBottom);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(p.t).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ');
  const area = points.length > 1 ? `${d} L${x(t1).toFixed(1)},${height - padBottom} L${x(t0).toFixed(1)},${height - padBottom} Z` : '';
  const last = points[points.length - 1];
  const lows = [min + pad, max - pad];
  return (
    <View style={{ height, direction: 'ltr' }} onLayout={onLayout}>
      {w > 0 ? (
        <Svg width={w} height={height}>
          <Defs>
            <LinearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={line} stopOpacity={dark ? 0.35 : 0.18} />
              <Stop offset="1" stopColor={line} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          {lows.map((v, i) => (
            <React.Fragment key={i}>
              <Line x1={padX} x2={w - padX} y1={y(v)} y2={y(v)} stroke={grid} strokeWidth={1} />
              <SvgText x={w - padX} y={y(v) - 4} fontSize={10} fill={label} textAnchor="end" fontFamily={fonts.regular}>{fmt(v)}{unit}</SvgText>
            </React.Fragment>
          ))}
          {goal ? <Line x1={padX} x2={w - padX} y1={y(goal)} y2={y(goal)} stroke={colors.success} strokeWidth={1.5} strokeDasharray="5 5" /> : null}
          {area ? <Path d={area} fill="url(#fill)" /> : null}
          <Path d={d} stroke={line} strokeWidth={2.5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
          {points.length <= 30 ? points.map((p, i) => <Circle key={i} cx={x(p.t)} cy={y(p.v)} r={i === points.length - 1 ? 0 : 2.5} fill={line} />) : null}
          <Circle cx={x(last.t)} cy={y(last.v)} r={6} fill={dark ? colors.hero : '#fff'} stroke={line} strokeWidth={3} />
          <SvgText x={Math.min(w - 24, Math.max(24, x(last.t)))} y={Math.max(12, y(last.v) - 12)} fontSize={12} fontWeight="700" fill={dark ? '#fff' : colors.text} textAnchor="middle" fontFamily={fonts.bold}>{fmt(last.v)}</SvgText>
        </Svg>
      ) : null}
    </View>
  );
}
