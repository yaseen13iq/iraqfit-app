// الدخول بكود الدعوة
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import Svg, { Path } from 'react-native-svg';
import { useFeatures, visible as fVisible } from '@/lib/features';
import { T, Button } from '@/components/ui';
import { LogoMark } from '@/components/Logo';
import { useSession } from '@/lib/session';
import { colors, fonts, arNum, dir } from '@/lib/theme';
import { cleanCode } from '@/lib/code';
import { useTheme } from '@/lib/appearance';
import { tr, LANGS, getLang } from '@/lib/i18n';
import { Ionicons } from '@expo/vector-icons';

const BARS = [6, 10, 16, 9, 18, 13, 7, 15, 18, 11, 6, 13, 16, 9, 5, 12, 15, 8, 12, 6];
const shadow = { shadowColor: '#111114', shadowOpacity: 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 4 };

export default function Welcome() {
  useTheme();
  const { redeem } = useSession();
  const insets = useSafeAreaInsets();
  const feature = useFeatures();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);

  const submit = async () => {
    if (code.length !== 6 || busy) return;
    setBusy(true); setError(null);
    try { await redeem(code); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.card }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" bounces={false}>
        <View style={{ height: 330 + insets.top, backgroundColor: colors.bg, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, overflow: 'hidden' }}>
          <View style={{ position: 'absolute', top: insets.top + 20, ...dir.start(24), flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <LogoMark />
            <T w="bold" size={18}>{tr('عراق فيت')}</T>
          </View>
          <View style={{ position: 'absolute', top: insets.top + 22, ...dir.end(20), flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {fVisible(feature('support')) ? (
              <Pressable onPress={() => router.push('/support')} accessibilityRole="button" accessibilityLabel={tr('الدعم المباشر')}
                style={({ pressed }) => ({ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
                <Ionicons name="headset" size={17} color={colors.accent} />
              </Pressable>
            ) : null}
            <Pressable onPress={() => router.push('/language')} accessibilityRole="button" accessibilityLabel={tr('اللغة')}
              style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.card, borderRadius: 999, paddingHorizontal: 12, height: 34, opacity: pressed ? 0.7 : 1 })}>
              <Ionicons name="language" size={16} color={colors.accent} />
              <T w="semibold" size={13}>{LANGS.find((l) => l.code === getLang())?.native}</T>
            </Pressable>
          </View>
          <View style={[{ position: 'absolute', top: insets.top + 90, ...dir.start(24), width: 236, backgroundColor: colors.card, borderRadius: 22, ...dir.bottomEnd(8), paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }, shadow]}>
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={14} color="#fff" style={{ lineHeight: 20 }}>{tr('ع')}</T></View>
            <T size={14} style={{ flex: 1 }}>{tr('أرسلت لك برنامج الأسبوع الجديد')}</T>
          </View>
          <View style={[{ position: 'absolute', top: insets.top + 178, ...dir.end(24), width: 200, backgroundColor: colors.ink, borderRadius: 22, ...dir.bottomStart(8), paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }, shadow]}>
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={12} height={12} viewBox="0 0 24 24" fill="#fff"><Path d="M7 4l13 8-13 8z" /></Svg>
            </View>
            <View style={{ flex: 1, height: 20, flexDirection: 'row', alignItems: 'center', gap: 2, direction: 'ltr' }}>
              {BARS.map((h, i) => <View key={i} style={{ flex: 1, height: h, borderRadius: 2, backgroundColor: i < 8 ? '#fff' : '#4A4A55' }} />)}
            </View>
          </View>
          <View style={[{ position: 'absolute', top: insets.top + 252, ...dir.start(52), backgroundColor: colors.card, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }, shadow]}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.success }} />
            <T w="semibold" size={13}>{tr('المدرب متصل الآن')}</T>
          </View>
        </View>

        <View style={{ paddingHorizontal: 24, paddingTop: 28, gap: 6 }}>
          <T w="bold" size={34} style={{ lineHeight: 46 }}>{tr('مدربك، في جيبك.')}</T>
          <T size={16} color={colors.label}>{tr('أدخل كود الدعوة الذي وصلك من المدرب لتبدأ.')}</T>
        </View>

        <View style={{ paddingHorizontal: 24, paddingTop: 22, gap: 10 }}>
          <T w="semibold" size={13} color={colors.label}>{tr('كود الدعوة')}</T>
          <Pressable onPress={() => input.current?.focus()} style={{ height: 64, borderRadius: 18, backgroundColor: colors.bg, borderWidth: 2, borderColor: error ? colors.danger : focused ? colors.accent : 'transparent', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, gap: 12 }}>
            <TextInput
              ref={input}
              value={code}
              onChangeText={(v) => { setCode(cleanCode(v)); setError(null); }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              onSubmitEditing={submit}
              autoCapitalize="characters"
              autoCorrect={false}
              autoComplete="one-time-code"
              textContentType="oneTimeCode"
              returnKeyType="go"
              maxLength={8}
              placeholder="7K2Q9M"
              placeholderTextColor="#B4B4BC"
              accessibilityLabel={tr('كود الدعوة')}
              style={{ flex: 1, minWidth: 0, fontFamily: fonts.bold, fontSize: code ? 26 : 18, letterSpacing: code ? 8 : 0, color: colors.text, writingDirection: 'ltr', textAlign: 'left', paddingVertical: 0, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null) }}
            />
            <T size={12} color={colors.muted}>{tr('{0} من 6', arNum(code.length))}</T>
          </Pressable>
          {error ? <T size={14} color={colors.danger}>{error}</T> : null}
        </View>

        <View style={{ marginTop: 'auto', paddingHorizontal: 24, paddingTop: 28, paddingBottom: insets.bottom + 24, gap: 14 }}>
          <Button title={tr('متابعة')} onPress={submit} loading={busy} disabled={code.length !== 6} style={{ height: 58 }} />
          <Pressable onPress={() => router.push('/coach-login')} style={{ alignItems: 'center', paddingVertical: 4 }} accessibilityRole="link">
            <T w="semibold" size={15}>{tr('عندي حساب، الدخول بكلمة السر')}</T>
          </Pressable>
          <T size={12} color={colors.muted} style={{ textAlign: 'center' }}>
            {tr('بالمتابعة توافق على')}{' '}
            <T size={12} color={colors.muted} style={{ textDecorationLine: 'underline' }} onPress={() => WebBrowser.openBrowserAsync('https://app.iraqfit.com/terms')}>{tr('الشروط')}</T>
            {' '}{tr('و')}{' '}
            <T size={12} color={colors.muted} style={{ textDecorationLine: 'underline' }} onPress={() => WebBrowser.openBrowserAsync('https://app.iraqfit.com/privacy')}>{tr('سياسة الخصوصية')}</T>
          </T>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
