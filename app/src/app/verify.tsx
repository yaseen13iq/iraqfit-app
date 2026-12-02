// التوثيق والشارات: شاراتي، وطلب شارة جديدة بشروط (رقم الهاتف، البريد، أصالة الحساب، الالتزام)
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Card, Button, inputStyle } from '@/components/ui';
import { Modal } from '@/components/Modal';
import { BadgeIcon, BADGE_INFO } from '@/components/BadgeIcon';
import { api, type Badge } from '@/lib/api';
import { colors, chev, fmtDate } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { useSession } from '@/lib/session';
import { useFeatures, allow } from '@/lib/features';
import { notice } from '@/lib/confirm';
import { tr } from '@/lib/i18n';

type TypeInfo = { type: string; label: string; color: string; desc: string; requestable: boolean; pending: boolean; retryAt: number | null };
type Req = { id: string; type: string; status: string; reason?: string; createdAt: number; decidedAt?: number };

export default function VerifyScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { refresh, me } = useSession();
  const feature = useFeatures();
  const [data, setData] = useState<{ badges: (Badge & { expired?: boolean })[]; requests: Req[]; types: TypeInfo[] } | null>(null);
  const [form, setForm] = useState<TypeInfo | null>(null);
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { api('/badges').then(setData).catch((e) => notice(tr('ما قدرنا نحمّل'), e.message)); }, []);
  useEffect(() => { load(); }, [load]);

  const open = (t: TypeInfo) => {
    if (me?.role === 'coach') return notice(tr(t.label), tr('هاي الشارة تمنحها إدارة عراق فيت بس، وما تنطلب.'));
    if (!allow(feature('badgeRequests'))) return;
    if (t.pending) return notice(tr('طلبك قيد المراجعة'), tr('راح يوصلك إشعار لما تتم مراجعته.'));
    if (t.retryAt) return notice(tr('انتظر شوية'), tr('انرفض طلبك مؤخراً، تقدر تعيد الطلب بتاريخ {0}', fmtDate(t.retryAt, true)));
    setForm(t); setAgree(false);
  };
  const submit = async () => {
    if (!form) return;
    if (!agree) return notice(tr('الشروط'), tr('لازم توافق على شروط الالتزام'));
    setBusy(true);
    try {
      await api('/badges/requests', { method: 'POST', body: { type: form.type, phone, email, note, agree } });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setForm(null); load(); refresh();
      notice(tr('انرسل طلبك ✓'), tr('فريق عراق فيت راح يراجعه ويوصلك إشعار بالنتيجة.'));
    } catch (e: any) { notice(tr('ما انرسل'), e.message); } finally { setBusy(false); }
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
        {!data ? <ActivityIndicator color={colors.accent} /> : (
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
                        <T size={12} color={colors.muted}>{b.expired ? tr('انتهت صلاحيتها') : b.status === 'suspended' ? tr('معلّقة من الإدارة') : b.expiresAt ? tr('صالحة لحد {0}', fmtDate(b.expiresAt, true)) : tr('بدون انتهاء')}</T>
                      </View>
                    </View>
                  );
                })}
              </Card>
            ) : null}

            <T w="semibold" size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('الشارات')}</T>
            <Card style={{ paddingVertical: 4 }}>
              {data.types.filter((t) => t.type !== 'founder').map((t, i) => (
                <Pressable key={t.type} onPress={() => (t.requestable ? open(t) : notice(tr(t.label), tr('هاي الشارة تمنحها إدارة عراق فيت بس، وما تنطلب.')))} accessibilityRole="button"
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
            <T size={13} color={colors.muted} style={{ paddingHorizontal: 4, lineHeight: 21 }}>{tr('شروط التوثيق: رقم هاتف وبريد إلكتروني صحيحين، حساب حقيقي، والالتزام بآداب المنصة. إذا انرفض الطلب تقدر تعيده بعد 30 يوم.')}</T>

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

      <Modal visible={!!form} transparent animationType="slide" onRequestClose={() => setForm(null)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={() => setForm(null)} />
        {form ? (
          <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 18, paddingBottom: insets.bottom + 18, gap: 12 }}>
            <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: colors.handle }} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <BadgeIcon type={form.type} size={34} />
              <View style={{ flex: 1 }}>
                <T w="bold" size={19}>{tr('طلب {0}', tr(form.label))}</T>
                <T size={13} color={colors.muted}>{tr(form.desc)}</T>
              </View>
            </View>
            <TextInput value={phone} onChangeText={setPhone} placeholder={tr('رقم الهاتف')} placeholderTextColor={colors.placeholder} keyboardType="phone-pad" style={[inputStyle, { writingDirection: 'ltr', textAlign: 'left' }]} accessibilityLabel={tr('رقم الهاتف')} />
            <TextInput value={email} onChangeText={setEmail} placeholder={tr('البريد الإلكتروني')} placeholderTextColor={colors.placeholder} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} style={[inputStyle, { writingDirection: 'ltr', textAlign: 'left' }]} accessibilityLabel={tr('البريد الإلكتروني')} />
            <TextInput value={note} onChangeText={setNote} placeholder={tr('ليش تستاهل هاي الشارة؟ (اختياري)')} placeholderTextColor={colors.placeholder} multiline style={[inputStyle, { minHeight: 80, textAlignVertical: 'top', paddingTop: 12 }]} maxLength={600} accessibilityLabel={tr('ملاحظة')} />
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <T size={14} style={{ flex: 1, lineHeight: 22 }}>{tr('أأكد إن حسابي حقيقي وألتزم بآداب المنصة')}</T>
              <Switch value={agree} onValueChange={setAgree} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={tr('الموافقة على الشروط')} />
            </View>
            <Button title={tr('إرسال الطلب')} kind="accent" loading={busy} disabled={!agree || phone.length < 8 || !email.includes('@')} onPress={submit} />
          </View>
        ) : null}
      </Modal>
    </View>
  );
}
