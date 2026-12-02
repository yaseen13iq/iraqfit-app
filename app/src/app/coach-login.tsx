// دخول المدرب بكلمة السر
import React, { useState } from 'react';
import { Platform, Pressable, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Button, inputStyle } from '@/components/ui';
import { LogoMark } from '@/components/Logo';
import { useSession } from '@/lib/session';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export default function CoachLogin() {
  useTheme();
  const { coachLogin } = useSession();
  const insets = useSafeAreaInsets();
  const [pw, setPw] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (!pw || busy) return;
    setBusy(true); setError(null);
    try { await coachLogin(pw); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.card }} behavior="padding">
      <View style={{ flex: 1, paddingTop: insets.top + 10, paddingHorizontal: 24, paddingBottom: insets.bottom + 24 }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/welcome'))} accessibilityLabel={tr('رجوع')} style={{ width: 44, height: 44, justifyContent: 'center' }}>
          <Ionicons name={chev.back} size={28} color={colors.text} />
        </Pressable>
        <View style={{ marginTop: 24, gap: 14 }}>
          <LogoMark size={52} />
          <T w="bold" size={30} style={{ lineHeight: 42 }}>{tr('دخول المدرب')}</T>
          <T size={15} color={colors.muted}>{tr('هذا الدخول خاص بحساب المدرب. يدخل المشترك بكود الدعوة.')}</T>
        </View>
        <View style={{ marginTop: 28, gap: 10 }}>
          <T w="semibold" size={13} color={colors.label}>{tr('كلمة المرور')}</T>
          <View style={{ height: 60, borderRadius: 18, backgroundColor: colors.bg, borderWidth: 2, borderColor: error ? colors.danger : 'transparent', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 8 }}>
            <TextInput value={pw} onChangeText={(v) => { setPw(v); setError(null); }} secureTextEntry={!show} autoCapitalize="none" autoCorrect={false}
              autoComplete="password" textContentType="password" onSubmitEditing={submit} returnKeyType="go" accessibilityLabel={tr('كلمة المرور')}
              style={[inputStyle, { flex: 1, fontSize: 18, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null) }]} />
            <Pressable onPress={() => setShow((v) => !v)} accessibilityLabel={show ? tr('إخفاء كلمة المرور') : tr('إظهار كلمة المرور')} hitSlop={10}>
              <Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.muted} />
            </Pressable>
          </View>
          {error ? <T size={14} color={colors.danger}>{error}</T> : null}
        </View>
        <View style={{ marginTop: 'auto' }}>
          <Button title={tr('دخول')} onPress={submit} loading={busy} disabled={!pw} style={{ height: 58 }} />
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}
