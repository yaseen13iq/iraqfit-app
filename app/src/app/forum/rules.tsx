// شروط المجتمع: لازم يوافق عليها أول ما يدخل
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons, Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Button } from '@/components/ui';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, refreshForum, useForum, forumLogout } from '@/lib/forum';
import { notice } from '@/lib/confirm';

export default function ForumRules() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { config } = useForum();
  const [busy, setBusy] = useState(false);
  const rules = config?.rules || [];
  const accept = async () => {
    setBusy(true);
    try { await fapi('/rules', { method: 'POST' }); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); await refreshForum(); router.back(); }
    catch (e: any) { notice(tr('حدث خطأ'), e.message); } finally { setBusy(false); }
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 36, paddingHorizontal: 22, paddingBottom: 20, gap: 18 }}>
        <View style={{ alignItems: 'center', gap: 10 }}>
          <View style={{ width: 88, height: 88, borderRadius: 28, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', shadowColor: colors.accent, shadowOpacity: 0.35, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } }}>
            <MaterialCommunityIcons name="handshake-outline" size={48} color="#fff" />
          </View>
          <T w="bold" size={26} style={{ textAlign: 'center', lineHeight: 36 }}>{tr('أهلاً بك في مجتمع عراق فيت')}</T>
          <T size={15} color={colors.muted} style={{ textAlign: 'center', lineHeight: 24 }}>{tr('مساحة محترمة تجمع المشتركين. قبل أن تبدأ، وافق على قواعد الأدب:')}</T>
        </View>
        <View style={{ backgroundColor: colors.card, borderRadius: 22, padding: 6 }}>
          {rules.map((r, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 12, padding: 12, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.line }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={13} color={colors.accent}>{String(i + 1)}</T></View>
              <T size={15} style={{ flex: 1, lineHeight: 24 }}>{tr(r)}</T>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 10, backgroundColor: colors.warnSoft, borderRadius: 16, padding: 12 }}>
          <Ionicons name="shield-checkmark" size={20} color={colors.warn} />
          <T size={13} color={colors.warn} style={{ flex: 1, lineHeight: 21 }}>{tr('يُحذف أي محتوى يخالف القواعد، وقد يُوقف حسابك. يمكنك الإبلاغ عن أي محتوى مسيء من زر «⋯».')}</T>
        </View>
      </ScrollView>
      <View style={{ padding: 18, paddingBottom: insets.bottom + 14, gap: 8 }}>
        <Button title={tr('أوافق وألتزم')} kind="accent" loading={busy} onPress={accept} />
        <Button title={tr('ليس الآن')} kind="ghost" onPress={async () => { await forumLogout(); router.back(); }} />
      </View>
    </View>
  );
}
