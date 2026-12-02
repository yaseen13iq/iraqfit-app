// طلب شارة توثيق: صفحة كاملة واضحة، الحقول ترتفع فوق الكيبورد، والتحقق من البيانات قبل الإرسال
import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView, KeyboardStickyView } from 'react-native-keyboard-controller';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Button } from '@/components/ui';
import { Press } from '@/components/Press';
import { BadgeIcon, BADGE_INFO } from '@/components/BadgeIcon';
import { api } from '@/lib/api';
import { colors, chev, fonts } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { useSession } from '@/lib/session';
import { notice } from '@/lib/confirm';
import { tr } from '@/lib/i18n';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function Field({ icon, label, children, error, ok }: { icon: any; label: string; children: React.ReactNode; error?: string | null; ok?: boolean }) {
  useTheme();
  return (
    <View style={{ gap: 6 }}>
      <T w="semibold" size={13} color={colors.label}>{label}</T>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 16, borderWidth: 1.5, borderColor: error ? colors.danger : ok ? colors.success : colors.line, paddingHorizontal: 14, minHeight: 54 }}>
        <Ionicons name={icon} size={19} color={ok ? colors.success : colors.faint} />
        {children}
        {ok ? <Ionicons name="checkmark-circle" size={19} color={colors.success} /> : null}
      </View>
      {error ? <T size={12} color={colors.danger}>{error}</T> : null}
    </View>
  );
}

export default function VerifyRequest() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { refresh } = useSession();
  const { type, label, desc } = useLocalSearchParams<{ type: string; label?: string; desc?: string }>();
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [note, setNote] = useState('');
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(false);
  const digits = phone.replace(/[^\d]/g, '');
  const phoneOk = digits.length >= 10;
  const emailOk = EMAIL.test(email.trim());
  const valid = phoneOk && emailOk && agree;
  const name = tr(BADGE_INFO[type]?.label || label || '');
  const inputText = { flex: 1, minWidth: 0, fontSize: 16, color: colors.text, fontFamily: fonts.regular, paddingVertical: 14 };

  const submit = async () => {
    setTouched(true);
    if (!valid) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); return; }
    setBusy(true);
    try {
      const full = digits.startsWith('964') ? '+' + digits : digits.startsWith('0') ? '+964' + digits.slice(1) : '+964' + digits;
      await api('/badges/requests', { method: 'POST', body: { type, phone: full, email: email.trim(), note: note.trim(), agree } });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      refresh();
      router.back();
      setTimeout(() => notice(tr('تم إرسال طلبك ✓'), tr('سيراجع فريق عراق فيت طلبك، وسيصلك إشعار بالنتيجة.')), 350);
    } catch (e: any) { notice(tr('تعذّر إرسال الطلب'), e.message); } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
        <Press haptic="select" onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Press>
      </View>
      <KeyboardAwareScrollView bottomOffset={90} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 140, gap: 18 }}>
        <Animated.View entering={FadeInDown.springify().damping(18)} style={{ alignItems: 'center', gap: 10, paddingTop: 6 }}>
          <View style={{ width: 84, height: 84, borderRadius: 28, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } }}>
            <BadgeIcon type={type} size={52} />
          </View>
          <T w="bold" size={24} style={{ textAlign: 'center' }}>{tr('طلب {0}', name)}</T>
          {desc ? <T size={14} color={colors.muted} style={{ textAlign: 'center', lineHeight: 22 }}>{tr(desc)}</T> : null}
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(80).springify().damping(18)} style={{ backgroundColor: colors.card, borderRadius: 20, padding: 16, gap: 10 }}>
          <T w="semibold" size={15}>{tr('شروط التوثيق')}</T>
          {[
            ['call-outline', tr('رقم هاتف صحيح')],
            ['mail-outline', tr('بريد إلكتروني صحيح')],
            ['person-circle-outline', tr('حساب حقيقي يعود لك')],
            ['shield-checkmark-outline', tr('الالتزام بآداب المنصة')]
          ].map(([icon, text]) => (
            <View key={text} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons name={icon as any} size={18} color={colors.accent} />
              <T size={14} color={colors.text2}>{text}</T>
            </View>
          ))}
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(140).springify().damping(18)} style={{ gap: 14 }}>
          <Field icon="call-outline" label={tr('رقم الهاتف')} ok={phoneOk} error={touched && !phoneOk ? tr('أدخل رقم هاتف صحيح، مثل 07701234567') : null}>
            <T w="semibold" size={15} color={colors.muted} style={{ writingDirection: 'ltr' }}>+964</T>
            <TextInput value={phone} onChangeText={setPhone} placeholder="770 123 4567" placeholderTextColor={colors.faint} keyboardType="phone-pad" textContentType="telephoneNumber" autoComplete="tel"
              style={[inputText, { writingDirection: 'ltr', textAlign: 'left' }]} accessibilityLabel={tr('رقم الهاتف')} />
          </Field>
          <Field icon="mail-outline" label={tr('البريد الإلكتروني')} ok={emailOk} error={touched && !emailOk ? tr('أدخل بريداً إلكترونياً صحيحاً') : null}>
            <TextInput value={email} onChangeText={setEmail} placeholder="name@example.com" placeholderTextColor={colors.faint} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} textContentType="emailAddress" autoComplete="email"
              style={[inputText, { writingDirection: 'ltr', textAlign: 'left' }]} accessibilityLabel={tr('البريد الإلكتروني')} />
          </Field>
          <Field icon="chatbox-ellipses-outline" label={tr('سبب الطلب (اختياري)')}>
            <TextInput value={note} onChangeText={setNote} placeholder={tr('مثال: مشترك منذ سنة وملتزم بالبرنامج')} placeholderTextColor={colors.faint} multiline maxLength={600}
              style={[inputText, { minHeight: 90, textAlignVertical: 'top' }]} accessibilityLabel={tr('سبب الطلب')} />
          </Field>
          <Press haptic="select" onPress={() => setAgree(!agree)} accessibilityRole="checkbox" accessibilityState={{ checked: agree }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 16, padding: 14, borderWidth: 1.5, borderColor: touched && !agree ? colors.danger : agree ? colors.accent : colors.line }}>
            <View style={{ width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: agree ? colors.accent : colors.chevron, backgroundColor: agree ? colors.accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {agree ? <Ionicons name="checkmark" size={17} color="#fff" /> : null}
            </View>
            <T size={14} style={{ flex: 1, lineHeight: 22 }}>{tr('أؤكد أن حسابي حقيقي، وألتزم بآداب المنصة')}</T>
          </Press>
        </Animated.View>
      </KeyboardAwareScrollView>
      <KeyboardStickyView offset={{ opened: insets.bottom - 8 }} style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
        <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: insets.bottom + 12, backgroundColor: colors.bg, borderTopWidth: 0.5, borderTopColor: colors.line }}>
          <Button title={tr('إرسال الطلب')} kind="accent" loading={busy} onPress={submit} style={{ opacity: valid ? 1 : 0.6 }} />
        </View>
      </KeyboardStickyView>
    </View>
  );
}
