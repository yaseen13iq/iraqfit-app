// حسابي
import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { pickAvatar } from '@/lib/avatar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import Constants from 'expo-constants';
import { T, Card, Avatar, Tag, Button, LargeTitle } from '@/components/ui';
import { SettingsRow } from '@/components/SettingsRow';
import { useSession } from '@/lib/session';
import { api } from '@/lib/api';
import { confirm, notice } from '@/lib/confirm';
import { colors, fmtDate, arNum } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';

const SITE = 'https://app.iraqfit.com';

export default function Account() {
  useTheme();
  const { me, logout, refresh } = useSession();
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  if (!me) return null;
  const sub = me.subscription;

  const del = async () => {
    const ok = await confirm('حذف الحساب نهائياً', 'راح تنحذف محادثتك وكل الصور والملفات ولا يمكن استرجاعها. متأكد؟', 'احذف حسابي', true);
    if (!ok) return;
    setBusy(true);
    try {
      await api('/me', { method: 'DELETE' });
      await logout();
    } catch (e: any) {
      notice('ما انحذف الحساب', e.message);
    } finally { setBusy(false); }
  };

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 18, paddingBottom: 40, gap: 14 }}>
      <LargeTitle title="حسابي" />
      <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 22 }}>
        <Pressable onPress={async () => { if (await pickAvatar('/avatar')) refresh(); }} accessibilityRole="button" accessibilityLabel="تغيير الصورة الشخصية">
          <Avatar name={me.name} uri={me.avatarUrl} size={80} />
          <View style={{ position: 'absolute', bottom: 0, right: 0, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.card }}>
            <Ionicons name="camera" size={14} color="#fff" />
          </View>
        </Pressable>
        <T w="bold" size={20}>{me.name}</T>
        <T size={13} color={colors.muted}>مشترك منذ {fmtDate(me.createdAt, true).split(' ').slice(1).join(' ')}</T>
        {me.instagram ? <T size={13} color={colors.faint}>@{me.instagram}</T> : null}
      </Card>

      {sub ? (
        <Card dark style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T w="semibold" size={17} color="#fff">متابعة {sub.planLabel}</T>
            {sub.state === 'active' ? <Tag label="فعّال" tone="success" /> : sub.state === 'paused' ? <Tag label="موقوف" tone="warn" /> : sub.state === 'expired' ? <Tag label="منتهي" tone="danger" /> : <Tag label="قادم" tone="accent" />}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, backgroundColor: colors.inkSoft, borderRadius: 14, padding: 12 }}>
              <T size={12} color="#A1A1AA">من</T>
              <T w="semibold" size={14} color="#fff">{fmtDate(sub.startsAt, true)}</T>
            </View>
            <View style={{ flex: 1, backgroundColor: colors.inkSoft, borderRadius: 14, padding: 12 }}>
              <T size={12} color="#A1A1AA">إلى</T>
              <T w="semibold" size={14} color="#fff">{fmtDate(sub.endsAt, true)}</T>
            </View>
          </View>
          {sub.state === 'active' ? <T size={13} color="#A1A1AA">باقي {arNum(sub.daysLeft)} يوم</T> : null}
          <T size={12} color="#71717A">التجديد والدفع يتم مباشرة مع المدرب.</T>
        </Card>
      ) : null}

      <Card style={{ paddingVertical: 4 }}>
        <SettingsRow icon="folder-open" color="#0E7C66" label="ملفاتي" onPress={() => router.push('/member/files')} />
        <SettingsRow icon="play-circle" color="#9333EA" label="مكتبة التمارين" onPress={() => router.push('/library')} />
        <SettingsRow icon="call" color={colors.success} label="سجل المكالمات" onPress={() => router.push('/calls')} last />
      </Card>
      <Card style={{ paddingVertical: 4 }}>
        <SettingsRow icon="color-palette" color="#8B5CF6" label="المظهر" onPress={() => router.push('/appearance')} />
        <SettingsRow icon="lock-closed" color="#0EA5E9" label="الخصوصية والمحادثة" onPress={() => router.push('/privacy')} />
        <SettingsRow icon="notifications" color="#FF3B30" label="الإشعارات" value="إعدادات الجهاز" onPress={() => Linking.openSettings().catch(() => {})} />
        <SettingsRow icon="shield-checkmark" color="#2563EB" label="سياسة الخصوصية" onPress={() => WebBrowser.openBrowserAsync(SITE + '/privacy')} />
        <SettingsRow icon="document-text" color="#6E6E76" label="الشروط والأحكام" onPress={() => WebBrowser.openBrowserAsync(SITE + '/terms')} />
        <SettingsRow icon="help-circle" color={colors.accent} label="المساعدة والدعم" onPress={() => WebBrowser.openBrowserAsync(SITE + '/support')} last />
      </Card>

      <Button title="تسجيل الخروج" kind="light" onPress={async () => { if (await confirm('تسجيل الخروج', 'تقدر ترجع تدخل بكود جديد من المدرب.', 'خروج')) logout(); }} />
      <Button title="حذف الحساب نهائياً" kind="danger" loading={busy} onPress={del} />
      <T size={12} color={colors.faint} style={{ textAlign: 'center' }}>عراق فيت · الإصدار {Constants.expoConfig?.version || '1.0.0'}</T>
    </ScrollView>
  );
}
