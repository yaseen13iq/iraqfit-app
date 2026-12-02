// شاشة الحظر: السبب والمدة، وتقديم طعن، والتواصل مع الدعم
import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@/components/Icon';
import { T, Card, Button, inputStyle } from '@/components/ui';
import { api, type Ban } from '@/lib/api';
import { colors, fmtDate } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { useSession } from '@/lib/session';
import { notice, confirm } from '@/lib/confirm';
import { tr } from '@/lib/i18n';
import { SkeletonCards } from '@/components/Skeleton';

type Appeal = { id: string; status: 'pending' | 'accepted' | 'rejected'; text: string; reply?: string | null; createdAt: number; decidedAt?: number | null };

export default function BannedScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { logout, refresh } = useSession();
  const [data, setData] = useState<{ ban: Ban | null; appeal: Appeal | null } | null>(null);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { api('/me/ban').then(setData).catch(() => setData({ ban: null, appeal: null })); }, []);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { if (data && !data.ban) refresh(); }, [data, refresh]);

  const send = async () => {
    if (text.trim().length < 10) return notice(tr('اكتب أكثر'), tr('وضّح سبب طلبك رفع الحظر'));
    setBusy(true);
    try { await api('/appeals', { method: 'POST', body: { text: text.trim() } }); setText(''); load(); notice(tr('تم إرسال الطعن ✓'), tr('سنراجعه وسيصلك إشعار بالنتيجة.')); }
    catch (e: any) { notice(tr('تعذّر الإرسال'), e.message); } finally { setBusy(false); }
  };
  const ban = data?.ban;
  const ap = data?.appeal;
  const canAppeal = !ap || ap.status !== 'pending';

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 40, paddingHorizontal: 22, paddingBottom: insets.bottom + 30, gap: 16 }} keyboardShouldPersistTaps="handled">
      <View style={{ alignItems: 'center', gap: 12 }}>
        <View style={{ width: 84, height: 84, borderRadius: 42, backgroundColor: colors.dangerSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="lock-closed" size={38} color={colors.danger} />
        </View>
        <T w="bold" size={26} style={{ textAlign: 'center', lineHeight: 36 }}>{tr('حسابك محظور')}</T>
        <T size={15} color={colors.muted} style={{ textAlign: 'center', lineHeight: 24 }}>{tr('لا يمكنك استخدام التطبيق خلال فترة الحظر. إذا كنت ترى أنه حدث عن طريق الخطأ، قدّم طعناً وسنراجعه.')}</T>
      </View>
      {!data ? <SkeletonCards /> : (
        <>
          <Card style={{ gap: 10 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 10 }}>
              <T color={colors.muted}>{tr('السبب')}</T>
              <T w="semibold" style={{ flex: 1, textAlign: 'left' }}>{ban?.reason || '—'}</T>
            </View>
            <View style={{ height: 0.5, backgroundColor: colors.line }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <T color={colors.muted}>{tr('ينتهي')}</T>
              <T w="semibold">{ban?.until ? fmtDate(ban.until, true) : tr('بدون مدة محددة')}</T>
            </View>
          </Card>
          {ap ? (
            <Card style={{ gap: 6 }}>
              <T w="semibold" size={15}>{tr('طعنك')}</T>
              <T size={14} color={colors.text2}>{ap.text}</T>
              <T size={13} w="semibold" color={ap.status === 'pending' ? colors.warn : ap.status === 'accepted' ? colors.success : colors.danger}>
                {ap.status === 'pending' ? tr('قيد المراجعة') : ap.status === 'accepted' ? tr('تم قبول الطعن') : tr('تم رفض الطعن')}
              </T>
              {ap.reply ? <T size={13} color={colors.muted}>{tr('رد الإدارة: {0}', ap.reply)}</T> : null}
            </Card>
          ) : null}
          {canAppeal ? (
            <Card style={{ gap: 10 }}>
              <T w="semibold" size={15}>{tr('تقديم طعن')}</T>
              <TextInput value={text} onChangeText={setText} placeholder={tr('اشرح سبب طلبك رفع الحظر...')} placeholderTextColor={colors.faint} multiline maxLength={1500}
                style={[inputStyle, { minHeight: 110, textAlignVertical: 'top', paddingTop: 12 }]} accessibilityLabel={tr('تقديم طعن')} />
              <Button title={tr('إرسال الطعن')} kind="accent" loading={busy} onPress={send} />
            </Card>
          ) : null}
          <Button title={tr('تواصل مع الدعم المباشر')} kind="light" icon={<Ionicons name="headset" size={19} color={colors.accent} />} onPress={() => router.push('/support')} />
          <Button title={tr('تسجيل الخروج')} kind="light" onPress={async () => { if (await confirm(tr('تسجيل الخروج'), tr('يمكنك تسجيل الدخول مجدداً في أي وقت.'), tr('خروج'))) logout(); }} />
        </>
      )}
    </ScrollView>
  );
}
