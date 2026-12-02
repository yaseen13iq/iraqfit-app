// تذكيرات المدرب الخاصة (توصلك كإشعار بوقتها)
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@/components/Icon';
import { T, Card, Empty } from '@/components/ui';
import { BackLink } from '@/components/BackLink';
import { fmtWhen } from '@/components/WhenPicker';
import { ReminderSheet } from '@/components/ReminderSheet';
import { api } from '@/lib/api';
import { confirm } from '@/lib/confirm';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { SkeletonList } from '@/components/Skeleton';

type R = { id: string; memberId: string | null; memberName: string | null; at: number; text: string; done: boolean };

export default function Reminders() {
  useTheme();
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ memberId?: string; name?: string }>();
  const [items, setItems] = useState<R[] | null>(null);
  const [sheet, setSheet] = useState(!!params.memberId);
  const load = useCallback(() => { api<{ items: R[] }>('/coach/reminders').then((r) => setItems(r.items)).catch(() => setItems([])); }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  const toggle = async (r: R) => { await api(`/coach/reminders/${r.id}`, { method: 'PATCH', body: { done: !r.done } }).catch(() => {}); load(); };
  const del = async (r: R) => { if (await confirm(tr('حذف التذكير'), r.text, tr('حذف'), true)) { await api(`/coach/reminders/${r.id}`, { method: 'DELETE' }).catch(() => {}); load(); } };
  const open = (items || []).filter((r) => !r.done);
  const done = (items || []).filter((r) => r.done);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 6, paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 12 }}>
        <BackLink fallback="/coach/followup" />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <T w="bold" size={30} style={{ lineHeight: 42 }}>{tr('تذكيراتي')}</T>
          <Pressable onPress={() => setSheet(true)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.strong, borderRadius: 999, height: 40, paddingHorizontal: 14 }}>
            <Ionicons name="add" size={18} color={colors.onStrong} />
            <T w="semibold" size={14} color={colors.onStrong}>{tr('جديد')}</T>
          </Pressable>
        </View>
        <T size={14} color={colors.muted}>{tr('يصلك إشعار في موعدها، وتظهر في لوحة المتابعة.')}</T>
        {!items ? <SkeletonList /> : !items.length ? <Empty title={tr('لا توجد لديك تذكيرات')} body={tr('مثلاً: «اسأل زينب عن الدورة يوم الخميس» أو «جهّز برنامج مصطفى الجديد».')} /> : (
          [open, done].map((list, gi) => list.length ? (
            <Card key={gi} style={{ paddingVertical: 4 }}>
              {gi === 1 ? <T w="semibold" size={13} color={colors.muted} style={{ paddingTop: 8 }}>{tr('تمت')}</T> : null}
              {list.map((r, i) => (
                <Pressable key={r.id} onLongPress={() => del(r)} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                  <Pressable onPress={() => toggle(r)} accessibilityRole="checkbox" accessibilityState={{ checked: r.done }} hitSlop={8}>
                    <Ionicons name={r.done ? 'checkmark-circle' : 'ellipse-outline'} size={26} color={r.done ? colors.success : r.at < Date.now() ? colors.danger : colors.faint} />
                  </Pressable>
                  <View style={{ flex: 1 }}>
                    <T size={15} color={r.done ? colors.faint : colors.text} style={r.done ? { textDecorationLine: 'line-through' } : undefined}>{r.text}</T>
                    <T size={12} color={!r.done && r.at < Date.now() ? colors.danger : colors.muted}>{fmtWhen(r.at)}{r.memberName ? ' · ' + r.memberName : ''}</T>
                  </View>
                </Pressable>
              ))}
            </Card>
          ) : null)
        )}
        {items?.length ? <T size={11} color={colors.faint} style={{ textAlign: 'center' }}>{tr('للحذف: اضغط مطوّلاً على التذكير')}</T> : null}
      </ScrollView>
      <ReminderSheet visible={sheet} onClose={() => setSheet(false)} onSaved={load} memberId={params.memberId} memberName={params.name} />
    </View>
  );
}
