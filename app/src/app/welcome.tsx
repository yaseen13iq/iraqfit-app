// شاشة الدخول بكود الدعوة: حركة ترحيبية، لصق الكود من أي رسالة، والحقل يرتفع فوق الكيبورد
import React, { useEffect, useRef, useState } from 'react';
import { Platform, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import Animated, { FadeIn, FadeInDown, FadeInUp, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming, Easing, withSpring } from 'react-native-reanimated';
import * as WebBrowser from 'expo-web-browser';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import Svg, { Path } from 'react-native-svg';
import { Ionicons } from '@expo/vector-icons';
import { useFeatures, visible as fVisible } from '@/lib/features';
import { T, Button } from '@/components/ui';
import { Press } from '@/components/Press';
import { LogoMark } from '@/components/Logo';
import { useSession } from '@/lib/session';
import { colors, fonts, dir } from '@/lib/theme';
import { cleanCode, extractCode } from '@/lib/code';
import { useTheme } from '@/lib/appearance';
import { tr, LANGS, getLang } from '@/lib/i18n';

const BARS = [6, 10, 16, 9, 18, 13, 7, 15, 18, 11, 6, 13, 16, 9, 5, 12, 15, 8, 12, 6];

// فقاعة تطفو بهدوء فوق وتحت
function Float({ delay, children, style }: { delay: number; children: React.ReactNode; style: any }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.set(withRepeat(withSequence(withTiming(-5, { duration: 1800 + delay, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: 1800 + delay, easing: Easing.inOut(Easing.sin) })), -1, false));
  }, [y, delay]);
  const a = useAnimatedStyle(() => ({ transform: [{ translateY: y.get() }] }));
  return (
    <Animated.View entering={FadeInDown.delay(250 + delay).springify().damping(16)} style={[style, a]}>
      {children}
    </Animated.View>
  );
}

export default function Welcome() {
  const { scheme } = useTheme();
  const { redeem } = useSession();
  const insets = useSafeAreaInsets();
  const feature = useFeatures();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const input = useRef<React.ComponentRef<typeof TextInput>>(null);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.get() }] }));
  const dark = scheme === 'dark';
  const shadow = { shadowColor: '#000', shadowOpacity: dark ? 0.4 : 0.08, shadowRadius: 18, shadowOffset: { width: 0, height: 10 }, elevation: 4 };

  const submit = async (value = code) => {
    if (value.length !== 6 || busy) return;
    setBusy(true); setError(null);
    try {
      await redeem(value);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e: any) {
      setError(e.message);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      shake.set(withSequence(withTiming(-10, { duration: 50 }), withTiming(10, { duration: 50 }), withTiming(-6, { duration: 50 }), withTiming(6, { duration: 50 }), withSpring(0)));
    } finally { setBusy(false); }
  };

  // الكتابة واللصق: نقبل أي نص (حتى رسالة الدعوة كاملة) ونطلع منه الكود
  const onChange = (v: string) => {
    const pasted = v.length - code.length > 1;
    const c = pasted ? extractCode(v) : cleanCode(v);
    setCode(c); setError(null);
    if (pasted && c.length === 6) { Haptics.selectionAsync().catch(() => {}); submit(c); }
  };
  const paste = async (text?: string) => {
    const t = text ?? (await Clipboard.getStringAsync().catch(() => ''));
    const c = extractCode(t || '');
    if (c.length !== 6) { setError(tr('لا يوجد كود دعوة صالح في النص المنسوخ.')); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); return; }
    setCode(c); setError(null);
    Haptics.selectionAsync().catch(() => {});
    submit(c);
  };

  const pill = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6, backgroundColor: dark ? 'rgba(255,255,255,0.12)' : colors.card, borderWidth: 1, borderColor: dark ? 'rgba(255,255,255,0.22)' : colors.line, borderRadius: 999, paddingHorizontal: 14, height: 38, ...shadow, shadowOpacity: dark ? 0 : 0.06 };

  return (
    <View style={{ flex: 1, backgroundColor: colors.card }}>
      <KeyboardAwareScrollView bottomOffset={24} keyboardShouldPersistTaps="handled" bounces={false} contentContainerStyle={{ flexGrow: 1 }}>
        <View style={{ height: 320 + insets.top, backgroundColor: colors.bg, borderBottomLeftRadius: 40, borderBottomRightRadius: 40, overflow: 'hidden' }}>
          <Animated.View entering={FadeIn.duration(500)} style={{ position: 'absolute', top: insets.top + 18, ...dir.start(22), flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <LogoMark />
            <T w="bold" size={18}>{tr('عراق فيت')}</T>
          </Animated.View>
          <Animated.View entering={FadeIn.delay(150).duration(500)} style={{ position: 'absolute', top: insets.top + 18, ...dir.end(18), flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {fVisible(feature('support')) ? (
              <Press onPress={() => router.push('/support')} accessibilityRole="button" accessibilityLabel={tr('الدعم المباشر')} style={pill}>
                <Ionicons name="headset" size={16} color={colors.accent} />
                <T w="semibold" size={13}>{tr('الدعم')}</T>
              </Press>
            ) : null}
            <Press onPress={() => router.push('/language')} accessibilityRole="button" accessibilityLabel={tr('اللغة')} style={pill}>
              <Ionicons name="globe-outline" size={16} color={colors.accent} />
              <T w="semibold" size={13}>{LANGS.find((l) => l.code === getLang())?.native}</T>
            </Press>
          </Animated.View>

          <Float delay={0} style={[{ position: 'absolute', top: insets.top + 92, ...dir.start(24), width: 240, backgroundColor: colors.card, borderRadius: 22, ...dir.bottomEnd(8), paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }, shadow]}>
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="barbell" size={17} color="#fff" /></View>
            <T size={14} style={{ flex: 1 }}>{tr('أُرسل إليك برنامج الأسبوع الجديد')}</T>
          </Float>
          <Float delay={180} style={[{ position: 'absolute', top: insets.top + 176, ...dir.end(24), width: 204, backgroundColor: dark ? colors.inkSoft : '#111114', borderRadius: 22, ...dir.bottomStart(8), paddingVertical: 12, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }, shadow]}>
            <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
              <Svg width={12} height={12} viewBox="0 0 24 24" fill="#fff"><Path d="M7 4l13 8-13 8z" /></Svg>
            </View>
            <View style={{ flex: 1, height: 20, flexDirection: 'row', alignItems: 'center', gap: 2, direction: 'ltr' }}>
              {BARS.map((h, i) => <View key={i} style={{ flex: 1, height: h, borderRadius: 2, backgroundColor: i < 8 ? '#fff' : '#4A4A55' }} />)}
            </View>
          </Float>
          <Float delay={360} style={[{ position: 'absolute', top: insets.top + 252, ...dir.start(48), backgroundColor: colors.card, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 8 }, shadow]}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.online }} />
            <T w="semibold" size={13}>{tr('المدرب متصل الآن')}</T>
          </Float>
        </View>

        <Animated.View entering={FadeInUp.delay(350).duration(500)} style={{ paddingHorizontal: 24, paddingTop: 26, gap: 6 }}>
          <T w="bold" size={32} style={{ lineHeight: 44 }}>{tr('مدربك، في جيبك.')}</T>
          <T size={16} color={colors.label} style={{ lineHeight: 25 }}>{tr('أدخل كود الدعوة الذي وصلك من المدرب للبدء.')}</T>
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(450).duration(500)} style={{ paddingHorizontal: 24, paddingTop: 20, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <T w="semibold" size={13} color={colors.label} style={{ flex: 1 }}>{tr('كود الدعوة')}</T>
            {Platform.OS === 'ios' && Clipboard.isPasteButtonAvailable ? (
              <Clipboard.ClipboardPasteButton onPress={(d) => { if (d.type === 'text') paste(d.text); }} acceptedContentTypes={['plain-text']} displayMode="iconAndLabel" cornerStyle="capsule"
                backgroundColor={colors.accentSoft} foregroundColor={colors.accent} style={{ height: 32, width: 92 }} />
            ) : Platform.OS !== 'web' ? (
              <Press onPress={() => paste()} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accentSoft, borderRadius: 999, paddingHorizontal: 12, height: 32 }}>
                <Ionicons name="clipboard-outline" size={15} color={colors.accent} />
                <T w="semibold" size={13} color={colors.accent}>{tr('لصق')}</T>
              </Press>
            ) : null}
          </View>
          <Animated.View style={shakeStyle}>
            <Press haptic={false} scale={0.99} onPress={() => input.current?.focus()} style={{ height: 66, borderRadius: 18, backgroundColor: colors.bg, borderWidth: 2, borderColor: error ? colors.danger : focused ? colors.accent : colors.line, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, gap: 12 }}>
              <Ionicons name="key-outline" size={20} color={focused ? colors.accent : colors.faint} />
              <TextInput
                ref={input}
                value={code}
                onChangeText={onChange}
                onFocus={() => setFocused(true)}
                onBlur={() => setFocused(false)}
                onSubmitEditing={() => submit()}
                autoCapitalize="characters"
                autoCorrect={false}
                spellCheck={false}
                autoComplete="one-time-code"
                textContentType="oneTimeCode"
                returnKeyType="go"
                placeholder="7K2Q9M"
                placeholderTextColor={colors.chevron}
                accessibilityLabel={tr('كود الدعوة')}
                style={{ flex: 1, minWidth: 0, fontFamily: fonts.bold, fontSize: code ? 26 : 20, letterSpacing: code ? 8 : 2, color: colors.text, writingDirection: 'ltr', textAlign: 'left', paddingVertical: 0, ...(Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null) }}
              />
              <T size={12} color={code.length === 6 ? colors.success : colors.muted}>{`${code.length}/6`}</T>
            </Press>
          </Animated.View>
          {error ? <Animated.View entering={FadeIn}><T size={14} color={colors.danger}>{error}</T></Animated.View> : null}
        </Animated.View>

        <Animated.View entering={FadeInUp.delay(550).duration(500)} style={{ marginTop: 'auto', paddingHorizontal: 24, paddingTop: 26, paddingBottom: insets.bottom + 20, gap: 14 }}>
          <Button title={tr('متابعة')} onPress={() => submit()} loading={busy} disabled={code.length !== 6} style={{ height: 58 }} />
          <Press haptic="select" onPress={() => router.push('/coach-login')} style={{ alignItems: 'center', paddingVertical: 6 }} accessibilityRole="link">
            <T w="semibold" size={15}>{tr('لديّ حساب، الدخول بكلمة المرور')}</T>
          </Press>
          <T size={12} color={colors.muted} style={{ textAlign: 'center', lineHeight: 19 }}>
            {tr('بالمتابعة فإنك توافق على')}{' '}
            <T size={12} color={colors.muted} style={{ textDecorationLine: 'underline' }} onPress={() => WebBrowser.openBrowserAsync('https://app.iraqfit.com/terms')}>{tr('الشروط')}</T>
            {' '}{tr('و')}{' '}
            <T size={12} color={colors.muted} style={{ textDecorationLine: 'underline' }} onPress={() => WebBrowser.openBrowserAsync('https://app.iraqfit.com/privacy')}>{tr('سياسة الخصوصية')}</T>
          </T>
        </Animated.View>
      </KeyboardAwareScrollView>
    </View>
  );
}
