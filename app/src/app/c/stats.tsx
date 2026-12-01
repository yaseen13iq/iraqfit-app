// الإحصائيات
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackLink } from '@/components/BackLink';
import { T, Card, Empty } from '@/components/ui';
import { api } from '@/lib/api';
import { colors, arNum } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';

const MONTHS = ['كانون2', 'شباط', 'آذار', 'نيسان', 'أيار', 'حزيران', 'تموز', 'آب', 'أيلول', 'تشرين1', 'تشرين2', 'كانون1'];
const num = (n: number) => arNum(n.toLocaleString('en-US')).replace(/,/g, ',');

export default function Stats() {
  useTheme();
  const insets = useSafeAreaInsets();
  const [s, setS] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(async () => { try { setS(await api('/coach/stats')); setError(null); } catch (e: any) { setError(e.message); } }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const max = s ? Math.max(1, ...s.months.map((m: any) => m.active)) : 1;
  const prev = s && s.months.length > 1 ? s.months[s.months.length - 2].active : 0;
  const diff = s ? s.active - prev : 0;
  const avg = s?.avgResponseMinutes;
  const kpis = s ? [
    { l: 'متوسط وقت ردّك', v: avg === null ? '—' : avg < 60 ? `${arNum(avg)} د` : `${arNum(Math.round(avg / 6) / 10).replace('.', '.')} س`, n: 'آخر 30 يوم' },
    { l: 'نسبة التجديد', v: s.renewal.rate === null ? '—' : `${arNum(s.renewal.rate)}%`, n: s.renewal.ended ? `${arNum(s.renewal.renewed)} من ${arNum(s.renewal.ended)} جدّدوا` : 'آخر 90 يوم' },
    { l: 'الرسائل', v: num(s.messages.total), n: `منها ${num(s.messages.audio)} بصمة` },
    { l: 'المكالمات', v: num(s.calls.count), n: s.calls.minutes >= 60 ? `${arNum(Math.round(s.calls.minutes / 60))} ساعة` : `${arNum(s.calls.minutes)} دقيقة` }
  ] : [];

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 18, paddingBottom: 30, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}>
      <View>
        <BackLink label="المزيد" fallback="/coach/more" />
        <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
          <T w="bold" size={32} style={{ lineHeight: 44 }}>الإحصائيات</T>
          <T size={13} color={colors.muted}>آخر 30 يوماً</T>
        </View>
      </View>
      {!s ? (error ? <Empty title="ما قدرنا نحمّل الإحصائيات" body={error} /> : <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />) : (
        <>
          <Card dark style={{ gap: 16, padding: 20 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start' }}>
              <View>
                <T size={14} color="#A1A1AA">المشتركون الفعّالون</T>
                <T w="bold" size={48} color="#fff" style={{ lineHeight: 62 }}>{arNum(s.active)}</T>
              </View>
              {diff !== 0 ? (
                <View style={{ backgroundColor: diff > 0 ? 'rgba(31,157,85,0.18)' : 'rgba(217,45,32,0.18)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }}>
                  <T w="semibold" size={13} color={diff > 0 ? '#4ADE80' : '#F87171'}>{diff > 0 ? '+' : '−'}{arNum(Math.abs(diff))} هذا الشهر</T>
                </View>
              ) : null}
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10, height: 110 }}>
              {s.months.map((m: any, i: number) => {
                const last = i === s.months.length - 1;
                const d = new Date(m.at + 3 * 3600000);
                return (
                  <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                    <T w="semibold" size={11} color={last ? '#fff' : '#71717A'}>{arNum(m.active)}</T>
                    <View style={{ width: '100%', height: Math.max(4, Math.round((m.active / max) * 70)), borderRadius: 8, backgroundColor: last ? colors.accent : colors.inkLine }} />
                    <T size={11} color="#A1A1AA">{last ? 'الآن' : MONTHS[d.getUTCMonth()]}</T>
                  </View>
                );
              })}
            </View>
          </Card>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {kpis.map((k) => (
              <Card key={k.l} style={{ width: '48.4%', gap: 2 }}>
                <T size={13} color={colors.muted}>{k.l}</T>
                <T w="bold" size={28} style={{ lineHeight: 38 }}>{k.v}</T>
                <T size={12} color={colors.muted}>{k.n}</T>
              </Card>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}
