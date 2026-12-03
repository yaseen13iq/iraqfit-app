// الأجهزة المسجّلة بالحساب: كل جهاز داخل حسابك، وآخر استخدام، وإنهاء أي جلسة
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@/components/Icon';
import { BackLink } from '@/components/BackLink';
import { T, Card, Button } from '@/components/ui';
import { SkeletonCards } from '@/components/Skeleton';
import { colors, fmtRelative } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { api } from '@/lib/api';
import { confirm, notice } from '@/lib/confirm';

type Sess = { id: string; device: string | null; platform: string | null; appVersion: string | null; country: string | null; createdAt: number; lastUsedAt: number; current: boolean };

const PLAT: Record<string, { label: string; icon: any }> = {
  ios: { label: 'آيفون', icon: 'phone-portrait' },
  android: { label: 'أندرويد', icon: 'phone-portrait' },
  web: { label: 'المتصفح', icon: 'globe' }
};

export default function Devices() {
  useTheme();
  const insets = useSafeAreaInsets();
  const [items, setItems] = useState<Sess[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try { setItems((await api<{ items: Sess[] }>('/me/sessions')).items); } catch (e: any) { notice(tr('تعذّر التحميل'), e.message); }
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const end = async (s: Sess) => {
    if (!(await confirm(tr('إنهاء الجلسة؟'), tr('هذا الجهاز راح يطلع من حسابك، ويحتاج كود دخول جديد من المدرب.'), tr('إنهاء'), true))) return;
    setBusy(s.id);
    try { setItems((await api<{ items: Sess[] }>(`/me/sessions/${s.id}`, { method: 'DELETE' })).items); } catch (e: any) { notice(tr('تعذّر الإنهاء'), e.message); } finally { setBusy(null); }
  };
  const endAll = async () => {
    if (!(await confirm(tr('إنهاء كل الأجهزة الثانية؟'), tr('كل الأجهزة غير هذا راح تطلع من حسابك.'), tr('إنهاء الكل'), true))) return;
    setBusy('all');
    try { setItems((await api<{ items: Sess[] }>('/me/sessions', { method: 'DELETE' })).items); } catch (e: any) { notice(tr('تعذّر الإنهاء'), e.message); } finally { setBusy(null); }
  };

  const others = items ? items.filter((s) => !s.current) : [];
  const row = (s: Sess, last: boolean) => {
    const p = PLAT[s.platform || ''] || { label: tr('جهاز'), icon: 'hardware-chip' };
    return (
      <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 0.5, borderBottomColor: colors.line }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: s.current ? colors.accentSoft : colors.field, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={p.icon} size={20} color={s.current ? colors.accent : colors.text2} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <T w="semibold" size={15}>{s.device || tr(p.label)}</T>
          <T size={12} color={colors.muted}>
            {[tr(p.label), s.appVersion ? 'v' + s.appVersion : null, s.current ? tr('هذا الجهاز') : tr('آخر استخدام {0}', fmtRelative(s.lastUsedAt))].filter(Boolean).join(' · ')}
          </T>
        </View>
        {s.current ? <T w="semibold" size={12} color={colors.success}>{tr('الحالي')}</T> : (
          <Pressable onPress={() => end(s)} disabled={!!busy} accessibilityRole="button" accessibilityLabel={tr('إنهاء الجلسة')} hitSlop={8}
            style={{ paddingHorizontal: 12, height: 32, borderRadius: 999, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center', opacity: busy === s.id ? 0.5 : 1 }}>
            <T w="semibold" size={13} color={colors.danger}>{tr('إنهاء')}</T>
          </Pressable>
        )}
      </View>
    );
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 4, paddingBottom: insets.bottom + 40, paddingHorizontal: 16, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} tintColor={colors.accent} />}>
      <View style={{ gap: 2 }}>
        <BackLink />
        <T w="bold" size={32} style={{ lineHeight: 44 }}>{tr('الأجهزة')}</T>
        <T size={14} color={colors.muted} style={{ lineHeight: 22 }}>{tr('الأجهزة الداخلة لحسابك هسه. إذا شفت جهاز ما تعرفه، أنهِ جلسته.')}</T>
      </View>
      {!items ? <SkeletonCards cards={2} /> : (
        <>
          <Card style={{ paddingVertical: 0 }}>{items.filter((s) => s.current).map((s) => row(s, true))}</Card>
          {others.length ? (
            <>
              <T w="semibold" size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('أجهزة ثانية')}</T>
              <Card style={{ paddingVertical: 0 }}>{others.map((s, i) => row(s, i === others.length - 1))}</Card>
              <Button title={tr('إنهاء كل الأجهزة الثانية')} kind="light" loading={busy === 'all'} onPress={endAll} />
            </>
          ) : <T size={14} color={colors.muted} style={{ textAlign: 'center', marginTop: 6 }}>{tr('ماكو أجهزة ثانية داخلة لحسابك')}</T>}
        </>
      )}
    </ScrollView>
  );
}
