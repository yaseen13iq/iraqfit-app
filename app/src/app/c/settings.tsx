// إعدادات المدرب: ساعات العمل والرد التلقائي، وماذا يصير بعد انتهاء الاشتراك
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@/components/Icon';
import * as WebBrowser from 'expo-web-browser';
import { T, Card, Button, inputStyle } from '@/components/ui';
import { SettingsRow } from '@/components/SettingsRow';
import { OrvexCredit } from '@/components/OrvexCredit';
import { appVersion } from '@/lib/buildInfo';
import { api } from '@/lib/api';
import { useSession } from '@/lib/session';
import { confirm, notice } from '@/lib/confirm';
import { colors, fmtTime, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { LANGS, getLang, tr } from '@/lib/i18n';
import { SkeletonCards } from '@/components/Skeleton';

const fmtMinute = (m: number) => fmtTime(Date.UTC(2026, 0, 1, Math.floor(m / 60), m % 60) - 3 * 3600000);

function TimeStepper({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  useTheme();
  return (
    <View style={{ flex: 1, gap: 6 }}>
      <T size={13} color={colors.muted}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bg, borderRadius: 14, height: 46 }}>
        <Pressable onPress={() => onChange((value + 1440 - 30) % 1440)} style={{ width: 40, height: 46, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={tr('أبكر')}><Ionicons name="remove" size={18} color={colors.text} /></Pressable>
        <T w="semibold" size={15} style={{ flex: 1, textAlign: 'center' }}>{fmtMinute(value)}</T>
        <Pressable onPress={() => onChange((value + 30) % 1440)} style={{ width: 40, height: 46, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={tr('أخّر')}><Ionicons name="add" size={18} color={colors.text} /></Pressable>
      </View>
    </View>
  );
}

export default function CoachSettings() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { logout } = useSession();
  const [s, setS] = useState<any>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  useEffect(() => { api('/coach/settings').then(setS).catch((e) => notice(tr('تعذّر تحميل الإعدادات'), e.message)); }, []);

  const save = async () => {
    setBusy(true);
    try { setS(await api('/coach/settings', { method: 'PUT', body: s })); setSaved(true); setTimeout(() => setSaved(false), 1800); } catch (e: any) { notice(tr('تعذّر الحفظ'), e.message); } finally { setBusy(false); }
  };
  const wh = s?.workHours;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/coach'))} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('الرسائل')}</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 14 }} keyboardShouldPersistTaps="handled">
        <T w="bold" size={30} style={{ lineHeight: 42 }}>{tr('الإعدادات')}</T>
        {!s ? <SkeletonCards /> : (
          <>
            <Card style={{ gap: 12 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <View style={{ flex: 1 }}>
                  <T w="semibold" size={16}>{tr('ساعات العمل والرد التلقائي')}</T>
                  <T size={13} color={colors.muted}>{tr('إذا راسلك مشترك خارج أوقات العمل، يصله رد تلقائي (مرة كل 6 ساعات).')}</T>
                </View>
                <Switch value={wh.enabled} onValueChange={(v) => setS({ ...s, workHours: { ...wh, enabled: v } })} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" />
              </View>
              {wh.enabled ? (
                <>
                  <View style={{ flexDirection: 'row', gap: 10 }}>
                    <TimeStepper label={tr('من')} value={wh.from} onChange={(v) => setS({ ...s, workHours: { ...wh, from: v } })} />
                    <TimeStepper label={tr('إلى')} value={wh.to} onChange={(v) => setS({ ...s, workHours: { ...wh, to: v } })} />
                  </View>
                  <TextInput value={wh.message} onChangeText={(v) => setS({ ...s, workHours: { ...wh, message: v } })} multiline maxLength={500}
                    style={[inputStyle, { minHeight: 90, backgroundColor: colors.bg, borderRadius: 14, padding: 12, textAlignVertical: 'top' }]} accessibilityLabel={tr('نص الرد التلقائي')} />
                </>
              ) : null}
            </Card>

            <Card style={{ gap: 4 }}>
              <T w="semibold" size={16} style={{ marginBottom: 4 }}>{tr('المحادثة والمكالمات')}</T>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
                <View style={{ flex: 1 }}>
                  <T w="medium" size={15}>{tr('السماح للمشتركين بالاتصال بي مباشرة')}</T>
                  <T size={13} color={colors.muted}>{tr('عند إيقافها، يستطيع المشترك طلب موعد مكالمة فقط. ويمكنك منع مشترك معيّن من داخل محادثته.')}</T>
                </View>
                <Switch value={s.memberCalls !== 'off'} onValueChange={(v) => setS({ ...s, memberCalls: v ? 'on' : 'off' })} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={tr('السماح للمشتركين بالاتصال بي مباشرة')} />
              </View>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderTopWidth: 0.5, borderTopColor: colors.line }}>
                <View style={{ flex: 1 }}>
                  <T w="medium" size={15}>{tr('حفظ الصور والفيديو بجهاز المشترك')}</T>
                  <T size={13} color={colors.muted}>{tr('للجميع. ويمكنك منعه عن مشترك معيّن من داخل محادثته.')}</T>
                </View>
                <Switch value={s.saveMedia !== false} onValueChange={(v) => setS({ ...s, saveMedia: v })} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={tr('حفظ الصور والفيديو')} />
              </View>
            </Card>

            <Card style={{ gap: 10 }}>
              <T w="semibold" size={16}>{tr('بعد انتهاء الاشتراك')}</T>
              {([['readonly', tr('يقرأ فقط'), tr('يرى المحادثة والملفات، ولا يستطيع الكتابة حتى التجديد.')], ['lock', tr('قفل المحادثة'), tr('لا يرى المحادثة إطلاقاً حتى التجديد.')]] as const).map(([k, l, d]) => (
                <Pressable key={k} onPress={() => setS({ ...s, lockMode: k })} accessibilityRole="radio" accessibilityState={{ selected: s.lockMode === k }}
                  style={{ flexDirection: 'row', gap: 12, alignItems: 'center', padding: 12, borderRadius: 14, backgroundColor: s.lockMode === k ? colors.accentSoft : colors.bg }}>
                  <Ionicons name={s.lockMode === k ? 'radio-button-on' : 'radio-button-off'} size={22} color={s.lockMode === k ? colors.accent : colors.faint} />
                  <View style={{ flex: 1 }}>
                    <T w="semibold" size={15}>{l}</T>
                    <T size={13} color={colors.muted}>{d}</T>
                  </View>
                </Pressable>
              ))}
            </Card>

            <Button title={saved ? tr('تم الحفظ ✓') : tr('حفظ الإعدادات')} onPress={save} loading={busy} kind="accent" />

            <Card style={{ paddingVertical: 4 }}>
              <SettingsRow icon="language" color="#0EA5E9" label={tr('اللغة')} value={LANGS.find((l) => l.code === getLang())?.native} onPress={() => router.push('/language')} />
              <SettingsRow icon="color-palette" color="#8B5CF6" label={tr('المظهر')} onPress={() => router.push('/appearance')} />
              <SettingsRow icon="lock-closed" color="#0EA5E9" label={tr('الخصوصية والمحادثة')} onPress={() => router.push('/privacy')} />
              <SettingsRow icon="pie-chart" color="#10B981" label={tr('التخزين والبيانات')} onPress={() => router.push('/storage')} />
              <SettingsRow icon="shield-checkmark" color="#1D9BF0" label={tr('شاراتي')} onPress={() => router.push('/verify')} />
              <SettingsRow icon="headset" color="#4F46E5" label={tr('الدعم المباشر')} value={tr('محادثة')} onPress={() => router.push('/support')} />
              <SettingsRow icon="globe-outline" color="#2563EB" label={tr('صفحة التطبيق')} value="app.iraqfit.com" onPress={() => WebBrowser.openBrowserAsync('https://app.iraqfit.com')} />
              <SettingsRow icon="shield-checkmark" color="#6E6E76" label={tr('سياسة الخصوصية')} onPress={() => WebBrowser.openBrowserAsync('https://app.iraqfit.com/privacy')} />
              <SettingsRow icon="information-circle" color="#6E6E76" label={tr('حول التطبيق')} value={tr('الإصدار {0}', appVersion())} onPress={() => router.push('/about')} last />
            </Card>
            <Button title={tr('تسجيل الخروج')} kind="danger" onPress={async () => { if (await confirm(tr('تسجيل الخروج'), tr('سيتم تسجيل خروجك من حساب المدرب على هذا الجهاز.'), tr('خروج'), true)) logout(); }} />
            <OrvexCredit />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
