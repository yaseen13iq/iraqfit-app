// حساب المجتمع: إنشاء حساب (اسم، اسم مستخدم يتأكد فوراً، إيميل، كلمة سر) أو تسجيل دخول، ونسيت كلمة السر
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Button, inputStyle } from '@/components/ui';
import { FHeader } from '@/components/forum/Header';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { useSession } from '@/lib/session';
import { tr } from '@/lib/i18n';
import { fapi, forumLogin, useForum } from '@/lib/forum';
import { notice } from '@/lib/confirm';

const ltr = { writingDirection: 'ltr' as const, textAlign: 'left' as const };

export default function ForumAuth() {
  useTheme();
  const params = useLocalSearchParams<{ mode?: string }>();
  const { me } = useSession();
  const { config, hasAccount } = useForum();
  const [mode, setMode] = useState<'signup' | 'login'>(params.mode === 'login' ? 'login' : 'signup');
  const [name, setName] = useState(me?.name || '');
  const [username, setUsername] = useState(mode === 'login' && hasAccount ? hasAccount : '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [check, setCheck] = useState<{ u: string; ok: boolean; msg: string } | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const u = username.trim().toLowerCase().replace(/^@/, '');

  // نتأكد من اسم المستخدم وهو يكتب (بدون ما يضغط إنشاء)
  useEffect(() => {
    if (mode !== 'signup' || !u) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setChecking(true);
      fapi<{ valid: boolean; available: boolean; message: string }>(`/username/${encodeURIComponent(u)}`)
        .then((r) => setCheck({ u, ok: r.valid && r.available, msg: tr(r.message) }))
        .catch(() => setCheck(null)).finally(() => setChecking(false));
    }, 350);
    return () => { if (timer.current) clearTimeout(timer.current); };
  }, [u, mode]);
  const status = mode === 'signup' && u && check && check.u === u ? check : null;

  const submit = async () => {
    setBusy(true);
    try {
      if (mode === 'signup') await forumLogin('/signup', { name: name.trim(), username: u, email: email.trim(), password });
      else await forumLogin('/login', { username: u, password });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.replace('/forum/rules');
    } catch (e: any) { notice(mode === 'signup' ? tr('ما انسوى الحساب') : tr('ما قدرت تدخل'), e.message); } finally { setBusy(false); }
  };
  const forgot = () => {
    const to = config?.supportEmail;
    if (!to) return router.push('/support');
    const subject = tr('استرجاع حساب المجتمع');
    const body = tr('مرحباً فريق عراق فيت،\nأريد أسترجع حساب المجتمع وأحتاج كلمة سر جديدة.\n\nاسم المستخدم: @{0}\nالاسم بالتطبيق: {1}\n\nشكراً.', u || '...', me?.name || '');
    Linking.openURL(`mailto:${to}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`).catch(() => router.push('/support'));
  };
  const valid = mode === 'login' ? u.length >= 3 && password.length >= 8 : name.trim().length >= 2 && !!status?.ok && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && password.length >= 8;

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FHeader title={mode === 'signup' ? tr('إنشاء حساب بالمجتمع') : tr('تسجيل الدخول للمجتمع')} />
      <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
        <T size={14} color={colors.muted} style={{ lineHeight: 22 }}>{mode === 'signup' ? tr('هذا حساب خاص بالمنتدى وومضات، منفصل عن حسابك مع الكابتن. اسم المستخدم هو اللي يشوفه الكل.') : tr('ادخل باسم المستخدم وكلمة السر مال حساب المجتمع.')}</T>
        {mode === 'signup' ? <TextInput value={name} onChangeText={setName} placeholder={tr('الاسم')} placeholderTextColor={colors.placeholder} style={inputStyle} maxLength={40} accessibilityLabel={tr('الاسم')} /> : null}
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', direction: 'ltr' }}>
            <T size={17} color={colors.muted} style={{ position: 'absolute', left: 14, zIndex: 1 }}>@</T>
            <TextInput value={username} onChangeText={(v) => setUsername(v.replace(/\s/g, ''))} placeholder="username" placeholderTextColor={colors.placeholder} autoCapitalize="none" autoCorrect={false} maxLength={24}
              style={[inputStyle, ltr, { flex: 1, paddingLeft: 32, borderColor: status ? (status.ok ? colors.success : colors.danger) : undefined, borderWidth: status ? 1.5 : undefined }]} accessibilityLabel={tr('اسم المستخدم')} />
            <View style={{ position: 'absolute', right: 14 }}>
              {checking ? <ActivityIndicator size="small" color={colors.muted} /> : status ? <Ionicons name={status.ok ? 'checkmark-circle' : 'close-circle'} size={22} color={status.ok ? colors.success : colors.danger} /> : null}
            </View>
          </View>
          {status ? <T size={12} color={status.ok ? colors.success : colors.danger} style={{ marginTop: 6 }}>{status.msg}</T> : mode === 'signup' ? <T size={12} color={colors.muted} style={{ marginTop: 6 }}>{tr('حروف إنجليزية صغيرة وأرقام و _ و .')}</T> : null}
        </View>
        {mode === 'signup' ? <TextInput value={email} onChangeText={setEmail} placeholder={tr('البريد الإلكتروني')} placeholderTextColor={colors.placeholder} keyboardType="email-address" autoCapitalize="none" autoCorrect={false} style={[inputStyle, ltr]} accessibilityLabel={tr('البريد الإلكتروني')} /> : null}
        <View style={{ justifyContent: 'center' }}>
          <TextInput value={password} onChangeText={setPassword} placeholder={tr('كلمة السر (8 أحرف على الأقل)')} placeholderTextColor={colors.placeholder} secureTextEntry={!show} autoCapitalize="none" style={[inputStyle, ltr, { paddingRight: 48 }]} accessibilityLabel={tr('كلمة السر')} textContentType={mode === 'signup' ? 'newPassword' : 'password'} />
          <Pressable onPress={() => setShow(!show)} accessibilityRole="button" accessibilityLabel={tr('إظهار كلمة السر')} style={{ position: 'absolute', right: 10, padding: 6 }}><Ionicons name={show ? 'eye-off-outline' : 'eye-outline'} size={21} color={colors.muted} /></Pressable>
        </View>
        <Button title={mode === 'signup' ? tr('إنشاء الحساب') : tr('دخول')} kind="accent" loading={busy} disabled={!valid} onPress={submit} />
        {mode === 'login' ? (
          <Pressable onPress={forgot} accessibilityRole="button" style={{ alignSelf: 'center', padding: 8 }}><T w="semibold" color={colors.accent}>{tr('نسيت كلمة السر؟')}</T></Pressable>
        ) : null}
        <Pressable onPress={() => { setMode(mode === 'signup' ? 'login' : 'signup'); setPassword(''); }} accessibilityRole="button" style={{ alignSelf: 'center', padding: 8 }}>
          <T color={colors.muted}>{mode === 'signup' ? tr('عندي حساب، تسجيل الدخول') : tr('ما عندي حساب، إنشاء حساب')}</T>
        </Pressable>
        {mode === 'login' ? <T size={12} color={colors.faint} style={{ textAlign: 'center', lineHeight: 19 }}>{tr('لاسترجاع الحساب لازم تطلب من الدعم، ويوصلك كلمة سر جديدة.')}</T> : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
