// التوثيق والشارات: شاراتي، وطلب شارة جديدة بشروط (رقم الهاتف، البريد، أصالة الحساب، الالتزام)
import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@/components/Icon';
import { T, Card } from '@/components/ui';
import { BadgeIcon, BADGE_INFO } from '@/components/BadgeIcon';
import { api, type Badge } from '@/lib/api';
import { colors, chev, fmtDate } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { useSession } from '@/lib/session';
import { useFeatures, allow } from '@/lib/features';
import { notice } from '@/lib/confirm';
import { tr } from '@/lib/i18n';
import { SkeletonCards } from '@/components/Skeleton';

type TypeInfo = { type: string; label: string; color: string; desc: string; requestable: boolean; pending: boolean; retryAt: number | null };
type Req = { id: string; type: string; status: string; reason?: string; createdAt: number; decidedAt?: number };

export default function VerifyScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { me } = useSession();
  const feature = useFeatures();
  const [data, setData] = useState<{ badges: (Badge & { expired?: boolean })[]; requests: Req[]; types: TypeInfo[] } | null>(null);
  const load = useCallback(() => { api('/badges').then(setData).catch((e) => notice(tr('تعذّر التحميل'), e.message)); }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const open = (t: TypeInfo) => {
    if (me?.role === 'coach') return notice(tr(t.label), tr('تمنح إدارة عراق فيت هذه الشارة فقط، ولا يمكن طلبها.'));
    if (!allow(feature('badgeRequests'))) return;
    if (t.pending) return notice(tr('طلبك قيد المراجعة'), tr('سيصلك إشعار عند مراجعته.'));
    if (t.retryAt) return notice(tr('انتظر قليلاً'), tr('رُفض طلبك مؤخراً، ويمكنك إعادة الطلب بتاريخ {0}', fmtDate(t.retryAt, true)));
    router.push({ pathname: '/verify-request', params: { type: t.type, label: t.label, desc: t.desc } });
  };

  const mine = (data?.badges || []).filter((b) => b.status !== 'revoked');
  const STATUS: Record<string, [string, string]> = { pending: [tr('قيد المراجعة'), colors.warn], approved: [tr('مقبول'), colors.success], rejected: [tr('مرفوض'), colors.danger] };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 14 }}>
        <T w="bold" size={30} style={{ lineHeight: 42 }}>{tr('التوثيق والشارات')}</T>
        {!data ? <SkeletonCards /> : (
          <>
            {mine.length ? (
              <Card style={{ paddingVertical: 4 }}>
                {mine.map((b, i) => {
                  const off = b.expired || b.status === 'suspended';
                  return (
                    <View key={b.id || i} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.line, opacity: off ? 0.55 : 1 }}>
                      <BadgeIcon type={b.type} size={30} />
                      <View style={{ flex: 1 }}>
                        <T w="semibold" size={16}>{tr(BADGE_INFO[b.type]?.label || b.label || '')}</T>
                        <T size={12} color={colors.muted}>{b.expired ? tr('انتهت صلاحيتها') : b.status === 'suspended' ? tr('معلّقة من الإدارة') : b.expiresAt ? tr('صالحة حتى {0}', fmtDate(b.expiresAt, true)) : tr('بدون انتهاء')}</T>
                      </View>
                    </View>
                  );
                })}
              </Card>
            ) : null}

            <T w="semibold" size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('الشارات')}</T>
            <Card style={{ paddingVertical: 4 }}>
              {data.types.filter((t) => t.type !== 'founder').map((t, i) => (
                <Pressable key={t.type} onPress={() => (t.requestable ? open(t) : notice(tr(t.label), tr('تمنح إدارة عراق فيت هذه الشارة فقط، ولا يمكن طلبها.')))} accessibilityRole="button"
                  style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.line, opacity: pressed ? 0.6 : 1 })}>
                  <BadgeIcon type={t.type} size={30} />
                  <View style={{ flex: 1 }}>
                    <T w="semibold" size={16}>{tr(t.label)}</T>
                    <T size={12} color={colors.muted}>{tr(t.desc)}</T>
                  </View>
                  {t.pending ? <T size={12} w="semibold" color={colors.warn}>{tr('قيد المراجعة')}</T>
                    : t.requestable ? <Ionicons name={chev.next} size={18} color={colors.chevron} /> : <Ionicons name="lock-closed" size={15} color={colors.faint} />}
                </Pressable>
              ))}
            </Card>
            <T size={13} color={colors.muted} style={{ paddingHorizontal: 4, lineHeight: 21 }}>{tr('شروط التوثيق: رقم هاتف وبريد إلكتروني صحيحان، وحساب حقيقي، والالتزام بآداب المنصة. إذا رُفض الطلب يمكنك إعادته بعد 30 يوماً.')}</T>

            {data.requests.length ? (
              <>
                <T w="semibold" size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('طلباتي')}</T>
                <Card style={{ paddingVertical: 4 }}>
                  {data.requests.map((r, i) => (
                    <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.line }}>
                      <BadgeIcon type={r.type} size={22} />
                      <View style={{ flex: 1 }}>
                        <T w="medium" size={15}>{tr(BADGE_INFO[r.type]?.label || r.type)}</T>
                        <T size={12} color={colors.muted}>{fmtDate(r.createdAt, true)}{r.reason ? ' · ' + r.reason : ''}</T>
                      </View>
                      <T w="semibold" size={12} color={(STATUS[r.status] || ['', colors.muted])[1]}>{(STATUS[r.status] || [r.status])[0]}</T>
                    </View>
                  ))}
                </Card>
              </>
            ) : null}
          </>
        )}
      </ScrollView>

    </View>
  );
}
