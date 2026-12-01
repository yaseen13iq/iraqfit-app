// الخصوصية والمحادثة (للمدرب والمشترك): آخر ظهور، متصل الآن، علامات القراءة، والتفاعل السريع
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Card } from '@/components/ui';
import { api, type Privacy, type Prefs, type PhotoVis } from '@/lib/api';
import { useSession } from '@/lib/session';
import { notice } from '@/lib/confirm';
import { colors, chev } from '@/lib/theme';
import { REACTIONS } from '@/components/chat';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

function Toggle({ label, sub, value, onChange, last }: { label: string; sub: string; value: boolean; onChange: (v: boolean) => void; last?: boolean }) {
  useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: last ? 0 : 0.5, borderBottomColor: colors.line }}>
      <View style={{ flex: 1 }}>
        <T w="medium" size={16}>{label}</T>
        <T size={13} color={colors.muted}>{sub}</T>
      </View>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={label} />
    </View>
  );
}

const PHOTO_OPTS: { k: PhotoVis; label: string; sub: string; icon: any }[] = [
  { k: 'everyone', label: 'الكل', sub: 'كل مستخدمي عراق فيت', icon: 'people' },
  { k: 'friends', label: 'الأصدقاء', sub: 'بس الأشخاص اللي تضيفهم', icon: 'person-add' },
  { k: 'coach', label: 'المدرب فقط', sub: 'ماكو أحد غير مدربك يشوفها', icon: 'barbell' }
];

export default function PrivacyScreen() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { me, refresh } = useSession();
  const [p, setP] = useState<Privacy | null>(null);
  const [prefs, setPrefs] = useState<Prefs | null>(null);
  const isCoach = me?.role === 'coach';

  useEffect(() => {
    api<Privacy>('/me/privacy').then(setP).catch((e) => notice(tr('ما قدرنا نحمّل الإعدادات'), e.message));
    api<Prefs>('/me/prefs').then(setPrefs).catch(() => setPrefs({}));
  }, []);

  const change = async <K extends keyof Privacy>(k: K, v: Privacy[K]) => {
    if (!p) return;
    Haptics.selectionAsync().catch(() => {});
    setP({ ...p, [k]: v });
    try { setP(await api<Privacy>('/me/privacy', { method: 'PATCH', body: { [k]: v } })); refresh(); }
    catch (e: any) { setP(p); notice(tr('ما تغيّر'), e.message); }
  };
  const pickQuick = async (e: string) => {
    Haptics.selectionAsync().catch(() => {});
    setPrefs({ ...(prefs || {}), quickReaction: e });
    try { setPrefs(await api<Prefs>('/me/prefs', { method: 'PATCH', body: { quickReaction: e } })); refresh(); } catch (x: any) { notice(tr('ما تغيّر'), x.message); }
  };
  const quick = prefs?.quickReaction || '❤️';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 14 }}>
        <T w="bold" size={30} style={{ lineHeight: 42 }}>{tr('الخصوصية والمحادثة')}</T>
        {!p ? <ActivityIndicator color={colors.accent} /> : (
          <Card style={{ paddingVertical: 2 }}>
            <Toggle label={tr('آخر ظهور')} sub={isCoach ? tr('يشوف المشتركين آخر وقت فتحت بيه التطبيق') : tr('يشوف المدرب آخر وقت فتحت بيه التطبيق')} value={p.lastSeen} onChange={(v) => change('lastSeen', v)} />
            <Toggle label={tr('متصل الآن')} sub={isCoach ? tr('يظهر للمشتركين إنك فاتح التطبيق هسه') : tr('يظهر للمدرب إنك فاتح التطبيق هسه')} value={p.online} onChange={(v) => change('online', v)} />
            <Toggle label={tr('علامات القراءة')} sub={tr('الصحّين الزرق. إذا طفيتها، أنت هم ما تشوف علامات القراءة عند الطرف الثاني')} value={p.readReceipts} onChange={(v) => change('readReceipts', v)} last />
          </Card>
        )}
        <T size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('مثل تيليجرام وواتساب: إذا خفيت آخر ظهورك، ما تقدر تشوف آخر ظهور الطرف الثاني.')}</T>

        {p && !isCoach ? (
          <>
            <T w="semibold" size={13} color={colors.muted} style={{ paddingHorizontal: 4, marginTop: 4 }}>{tr('منو يشوف صورة البروفايل؟')}</T>
            <Card style={{ paddingVertical: 2 }}>
              {PHOTO_OPTS.map((o, i) => {
                const on = (p.photo || 'everyone') === o.k;
                return (
                  <Pressable key={o.k} onPress={() => !on && change('photo', o.k)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={tr(o.label)}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: i < PHOTO_OPTS.length - 1 ? 0.5 : 0, borderBottomColor: colors.line }}>
                    <Ionicons name={o.icon} size={20} color={colors.accent} />
                    <View style={{ flex: 1 }}>
                      <T w="medium" size={16}>{tr(o.label)}</T>
                      <T size={13} color={colors.muted}>{tr(o.sub)}</T>
                    </View>
                    <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? colors.accent : colors.chevron} />
                  </Pressable>
                );
              })}
            </Card>
            <T size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('مدربك يشوف صورتك دايماً.')}</T>
          </>
        ) : null}

        <Card style={{ gap: 12 }}>
          <View>
            <T w="semibold" size={16}>{tr('التفاعل السريع')}</T>
            <T size={13} color={colors.muted}>{tr('اضغط مرتين على أي رسالة حتى ينحط هذا التفاعل')}</T>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, direction: 'ltr' }}>
            {REACTIONS.map((e) => (
              <Pressable key={e} onPress={() => pickQuick(e)} accessibilityRole="radio" accessibilityState={{ selected: quick === e }} accessibilityLabel={tr('التفاعل {0}', e)}
                style={{ width: 50, height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: quick === e ? colors.accentSoft : colors.bg, borderWidth: 2, borderColor: quick === e ? colors.accent : 'transparent' }}>
                <T size={26}>{e}</T>
              </Pressable>
            ))}
          </View>
        </Card>
      </ScrollView>
    </View>
  );
}
