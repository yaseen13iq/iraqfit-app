// حسابي
import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@/components/Icon';
import { pickAvatar } from '@/lib/avatar';
import * as WebBrowser from 'expo-web-browser';
import { T, Card, Avatar, Tag, Button } from '@/components/ui';
import { SettingsRow } from '@/components/SettingsRow';
import { OrvexCredit } from '@/components/OrvexCredit';
import { NameBadge } from '@/components/BadgeIcon';
import { GenderSheet, GENDER_LABEL } from '@/components/GenderSheet';
import { useFeatures, visible as fVisible } from '@/lib/features';
import { appVersion } from '@/lib/buildInfo';
import { useSession } from '@/lib/session';
import { api } from '@/lib/api';
import { confirm, notice } from '@/lib/confirm';
import { colors, fmtDate, arNum } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { LANGS, getLang, tr } from '@/lib/i18n';
import { TabTitle, useTabTop, scrollInsets } from '@/components/TabStack';

const SITE = 'https://app.iraqfit.com';

export default function Account() {
  useTheme();
  const { me, logout, refresh } = useSession();
  const top = useTabTop();
  const [busy, setBusy] = useState(false);
  const [gender, setGender] = useState(false);
  const feature = useFeatures();
  if (!me) return null;
  const sub = me.subscription;

  const del = async () => {
    const ok = await confirm(tr('حذف الحساب نهائياً'), tr('ستُحذف محادثتك وجميع الصور والملفات ولا يمكن استرجاعها. هل أنت متأكد؟'), tr('احذف حسابي'), true);
    if (!ok) return;
    setBusy(true);
    try {
      await api('/me', { method: 'DELETE' });
      await logout();
    } catch (e: any) {
      notice(tr('تعذّر حذف الحساب'), e.message);
    } finally { setBusy(false); }
  };

  return (
    <ScrollView {...scrollInsets} style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: top, paddingHorizontal: 18, paddingBottom: 40, gap: 14 }}>
      <TabTitle title={tr('الإعدادات')} />
      <Card style={{ alignItems: 'center', gap: 6, paddingVertical: 22 }}>
        <Pressable onPress={async () => { if (await pickAvatar('/avatar')) refresh(); }} accessibilityRole="button" accessibilityLabel={tr('تغيير الصورة الشخصية')}>
          <Avatar name={me.name} uri={me.avatarUrl} size={80} />
          <View style={{ position: 'absolute', bottom: 0, right: 0, width: 28, height: 28, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.card }}>
            <Ionicons name="camera" size={14} color="#fff" />
          </View>
        </Pressable>
        <View style={{ flexDirection: 'row', alignItems: 'center' }}><T w="bold" size={20}>{me.name}</T><NameBadge badges={me.badges} size={19} /></View>
        <T size={13} color={colors.muted}>{tr('مشترك منذ {0}', fmtDate(me.createdAt, true).split(' ').slice(1).join(' '))}</T>
        {me.instagram ? <T size={13} color={colors.faint}>@{me.instagram}</T> : null}
      </Card>

      {sub ? (
        <Card dark style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T w="semibold" size={17} color="#fff">{tr('متابعة {0}', tr(sub.planLabel))}</T>
            {sub.state === 'active' ? <Tag label={tr('فعّال')} tone="success" /> : sub.state === 'paused' ? <Tag label={tr('موقوف')} tone="warn" /> : sub.state === 'expired' ? <Tag label={tr('منتهي')} tone="danger" /> : <Tag label={tr('قادم')} tone="accent" />}
          </View>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <View style={{ flex: 1, backgroundColor: colors.heroSoft, borderRadius: 14, padding: 12 }}>
              <T size={12} color={colors.heroMuted}>{tr('من')}</T>
              <T w="semibold" size={14} color="#fff">{fmtDate(sub.startsAt, true)}</T>
            </View>
            <View style={{ flex: 1, backgroundColor: colors.heroSoft, borderRadius: 14, padding: 12 }}>
              <T size={12} color={colors.heroMuted}>{tr('إلى')}</T>
              <T w="semibold" size={14} color="#fff">{fmtDate(sub.endsAt, true)}</T>
            </View>
          </View>
          {sub.state === 'active' ? <T size={13} color={colors.heroMuted}>{tr('متبقٍّ {0} يوم', arNum(sub.daysLeft))}</T> : null}
          <T size={12} color={colors.heroMuted}>{tr('يتم التجديد والدفع مباشرة مع المدرب.')}</T>
        </Card>
      ) : null}

      <Card style={{ paddingVertical: 4 }}>
        {!feature('progress').hidden ? <SettingsRow icon="stats-chart" color="#2563EB" label={tr('تقدّمي')} onPress={() => router.push('/progress')} /> : null}
        <SettingsRow icon="trophy" color="#FF2D55" label={tr('رحلتي مع عراق فيت')} onPress={() => router.push('/journey')} />
        <SettingsRow icon="folder-open" color="#0E7C66" label={tr('ملفاتي')} onPress={() => router.push('/files')} />
        {fVisible(feature('library')) ? <SettingsRow icon="play-circle" color="#9333EA" label={tr('مكتبة التمارين')} onPress={() => router.push('/library')} /> : null}
        {fVisible(feature('badgeRequests')) ? <SettingsRow icon="shield-checkmark" color="#1D9BF0" label={tr('التوثيق والشارات')} onPress={() => router.push('/verify')} /> : null}
        <SettingsRow icon="call" color={colors.success} label={tr('سجل المكالمات')} onPress={() => router.push('/calls')} last />
      </Card>
      <Card style={{ paddingVertical: 4 }}>
        <SettingsRow icon="person" color="#EC4899" label={tr('الجنس')} value={tr(GENDER_LABEL[me.gender || 'x'])} onPress={() => setGender(true)} />
        <SettingsRow icon="language" color="#0EA5E9" label={tr('اللغة')} value={LANGS.find((l) => l.code === getLang())?.native} onPress={() => router.push('/language')} />
        <SettingsRow icon="color-palette" color="#8B5CF6" label={tr('المظهر')} onPress={() => router.push('/appearance')} />
        <SettingsRow icon="lock-closed" color="#0EA5E9" label={tr('الخصوصية والمحادثة')} onPress={() => router.push('/privacy')} />
        <SettingsRow icon="phone-portrait" color="#64748B" label={tr('الأجهزة')} onPress={() => router.push('/devices')} />
        <SettingsRow icon="pie-chart" color="#10B981" label={tr('التخزين والبيانات')} onPress={() => router.push('/storage')} />
        <SettingsRow icon="notifications" color="#FF3B30" label={tr('الإشعارات')} value={tr('إعدادات الجهاز')} onPress={() => Linking.openSettings().catch(() => {})} />
        <SettingsRow icon="shield-checkmark" color="#2563EB" label={tr('سياسة الخصوصية')} onPress={() => WebBrowser.openBrowserAsync(SITE + '/privacy')} />
        <SettingsRow icon="document-text" color="#6E6E76" label={tr('الشروط والأحكام')} onPress={() => WebBrowser.openBrowserAsync(SITE + '/terms')} />
        {fVisible(feature('support')) ? <SettingsRow icon="headset" color={colors.accent} label={tr('الدعم المباشر')} value={tr('محادثة')} onPress={() => router.push('/support')} /> : null}
        <SettingsRow icon="information-circle" color="#6E6E76" label={tr('حول التطبيق')} value={tr('الإصدار {0}', appVersion())} onPress={() => router.push('/about')} last />
      </Card>

      <Button title={tr('تسجيل الخروج')} kind="light" onPress={async () => { if (await confirm(tr('تسجيل الخروج'), tr('يمكنك الدخول مجدداً بكود جديد من المدرب.'), tr('خروج'))) logout(); }} />
      <Button title={tr('حذف الحساب نهائياً')} kind="danger" loading={busy} onPress={del} />
      <OrvexCredit />
      <GenderSheet visible={gender} onClose={() => setGender(false)} />
    </ScrollView>
  );
}
