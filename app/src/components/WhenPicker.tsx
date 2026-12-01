// اختيار يوم ووقت (بتوقيت بغداد) — للمواعيد والتذكيرات
import React, { useMemo } from 'react';
import { useNow } from '@/lib/useNow';
import { Pressable, ScrollView, View } from 'react-native';
import { T } from './ui';
import { colors, arNum } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';

const DAY = 86400000;
const OFF = 3 * 3600000;
const WD = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
const MONTHS = ['كانون الثاني', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين الأول', 'تشرين الثاني', 'كانون الأول'];

// منتصف الليل بتوقيت بغداد لليوم اللي فيه الوقت t
export const baghdadMidnight = (t: number) => Math.floor((t + OFF) / DAY) * DAY - OFF;
export const minuteLabel = (m: number) => {
  const h = Math.floor(m / 60), mm = m % 60;
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${arNum(h12)}:${arNum(String(mm).padStart(2, '0'))} ${h < 12 ? 'ص' : 'م'}`;
};

export function WhenPicker({ value, onChange, days = 14, from = 8 * 60, to = 23 * 60, step = 30 }: {
  value: number | null; onChange: (t: number) => void; days?: number; from?: number; to?: number; step?: number;
}) {
  useTheme();
  const now = useNow(60000);
  const today = baghdadMidnight(now);
  const dayStarts = useMemo(() => Array.from({ length: days }, (_, i) => today + i * DAY), [today, days]);
  const selDay = value ? baghdadMidnight(value) : today;
  const selMin = value ? Math.round((value - selDay) / 60000) : null;
  const minutes = useMemo(() => {
    const out: number[] = [];
    for (let m = from; m <= to; m += step) out.push(m);
    return out;
  }, [from, to, step]);
  const firstFree = (d: number) => minutes.find((m) => d + m * 60000 > now + 15 * 60000);

  return (
    <View style={{ gap: 12 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {dayStarts.map((d, i) => {
          const dt = new Date(d + OFF);
          const on = d === selDay;
          const free = firstFree(d);
          return (
            <Pressable key={d} disabled={free === undefined} onPress={() => onChange(d + ((selMin !== null && d + selMin * 60000 > now + 15 * 60000 ? selMin : free) as number) * 60000)}
              accessibilityRole="button" accessibilityState={{ selected: on }}
              style={{ width: 62, paddingVertical: 8, borderRadius: 14, alignItems: 'center', backgroundColor: on ? colors.strong : colors.bg, opacity: free === undefined ? 0.35 : 1 }}>
              <T size={11} color={on ? '#A1A1AA' : colors.muted}>{i === 0 ? 'اليوم' : i === 1 ? 'باچر' : WD[dt.getUTCDay()]}</T>
              <T w="bold" size={20} color={on ? colors.onStrong : colors.text} style={{ lineHeight: 28 }}>{arNum(dt.getUTCDate())}</T>
              <T size={10} color={on ? '#A1A1AA' : colors.faint}>{MONTHS[dt.getUTCMonth()]}</T>
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {minutes.map((m) => {
          const t = selDay + m * 60000;
          const past = t < now + 15 * 60000;
          const on = selMin === m && !!value;
          return (
            <Pressable key={m} disabled={past} onPress={() => onChange(t)} accessibilityRole="button" accessibilityState={{ selected: on }}
              style={{ width: '23.5%', height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.accent : colors.bg, opacity: past ? 0.3 : 1 }}>
              <T w="medium" size={13} color={on ? colors.onStrong : colors.text}>{minuteLabel(m)}</T>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function fmtWhen(t: number) {
  const d = new Date(t + OFF);
  const mid = baghdadMidnight(t);
  const today = baghdadMidnight(Date.now());
  const dayLabel = mid === today ? 'اليوم' : mid === today + DAY ? 'باچر' : `${WD[d.getUTCDay()]} ${arNum(d.getUTCDate())} ${MONTHS[d.getUTCMonth()]}`;
  return `${dayLabel} · ${minuteLabel(Math.round((t - mid) / 60000))}`;
}
