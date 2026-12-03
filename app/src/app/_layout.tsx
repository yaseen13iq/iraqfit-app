// الهيكل الرئيسي: الخطوط، حالة الدخول، فتح الإشعارات والمكالمات
import React, { useEffect } from 'react';
import { AppState, Platform, View, ActivityIndicator } from 'react-native';
import { Stack, router, useSegments, DarkTheme, DefaultTheme, ThemeProvider as NavThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import * as Notifications from 'expo-notifications';
import { useFonts, IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic';
import { SessionProvider, useSession } from '@/lib/session';
import { realtime } from '@/lib/realtime';
import { autoCleanup } from '@/lib/cleanup';
import { api, APP_VERSION } from '@/lib/api';
import { colors } from '@/lib/theme';
import { ThemeProvider, useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { AnnouncementWindow } from '@/components/Announcement';
import { UpdateGate, newer } from '@/components/UpdateGate';

function Gate() {
  const { rtl, lang, scheme } = useTheme();
  const { ready, me, refresh, config, refreshConfig } = useSession();
  // ثيم طبقة التنقّل نفسه: بدونه حاوية التبويبات تبقى بخلفية التنقّل الافتراضية الفاتحة (تبين بيضة ورا الشريط بالوضع الداكن)
  const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const navTheme = { ...base, dark: scheme === 'dark', colors: { ...base.colors, background: colors.bg, card: colors.card, text: colors.text, border: colors.line, primary: colors.accent } };
  const segments = useSegments();

  // نوجّه المستخدم حسب حالته: غير مسجّل، مشترك، أو مدرب
  useEffect(() => {
    if (!ready) return;
    const first = segments[0] as string | undefined;
    // الدعم وصفحة المؤسس مفتوحين للكل، حتى قبل الدخول وللمحظور
    if (first === 'support' || first === 'founder') return;
    const publicRoute = first === 'welcome' || first === 'coach-login' || first === 'invite' || (!me && first === 'language');
    const banned = !!(me && me.ban && me.ban.scope === 'app');
    if (banned) { if (first !== 'banned') router.replace('/banned'); return; }
    if (me && first === 'banned') { router.replace(me.role === 'coach' ? '/coach' : '/member'); return; }
    if (!me) {
      if (!publicRoute) router.replace('/welcome');
    } else if (me.role === 'coach') {
      if (publicRoute || first === 'member' || !first) router.replace('/coach');
    } else if (publicRoute || first === 'coach' || first === 'c' || !first) {
      router.replace('/member');
    }
  }, [ready, me, segments]);

  // تنظيف الملفات المؤقتة وكاش الوسائط (فوق 150 ميغا) عند الفتح وعند الخروج من التطبيق
  useEffect(() => {
    const t = setTimeout(() => { autoCleanup(); }, 4000);
    const sub = AppState.addEventListener('change', (st) => { if (st === 'background') autoCleanup(); });
    return () => { clearTimeout(t); sub.remove(); };
  }, []);

  // نبلّغ الخادم بلغة المستخدم حتى توصله الإشعارات بلغته
  const meLang = (me?.prefs as any)?.lang;
  useEffect(() => {
    if (me && meLang !== lang) api('/me/prefs', { method: 'PATCH', body: { lang } }).catch(() => {});
  }, [me, meLang, lang]);

  // مكالمة واردة أثناء فتح التطبيق (للمشترك وللمدرب) + تحديث الصلاحيات
  const role = me?.role;
  useEffect(() => realtime.on((ev) => {
    if (ev.type === 'call.incoming' && role) {
      router.push({ pathname: '/call/[id]', params: { id: ev.call.id, kind: ev.call.kind, ...(role === 'coach' ? { name: ev.call.memberName || tr('مشترك') } : {}) } });
    } else if (ev.type === 'permissions') refresh();
    // تغييرات من لوحة التحكم: حظر، ميزات، شارات
    else if (ev.type === 'banned' || ev.type === 'unbanned' || ev.type === 'features' || ev.type === 'badges') { refresh(); refreshConfig(); }
  }), [role, refresh, refreshConfig]);

  // الضغط على إشعار
  useEffect(() => {
    if (Platform.OS === 'web' || !me) return;
    const open = (data: any) => {
      if (!data) return;
      if (data.type === 'call' && data.callId) router.push({ pathname: '/call/[id]', params: { id: data.callId, kind: data.kind || 'video', ...(data.name ? { name: data.name } : {}) } });
      else if (data.type === 'message') {
        if (me.role === 'coach' && data.memberId) router.push({ pathname: '/c/chat/[id]', params: { id: data.memberId } });
        else router.push('/member/chat');
      } else if (data.type === 'support') router.push('/support');
      else if (data.type === 'badges') router.push('/verify');
      else if (data.type === 'forum') {
        if (data.screen === 'dm' && data.user) router.push({ pathname: '/forum/dm/[id]', params: { id: data.user } });
        else if (data.screen === 'requests') router.push('/forum/requests');
        else router.push('/forum/notifs');
      }
      else if (data.type === 'appeal') refresh();
      // إشعار من لوحة التحكم: يفتح الصفحة اللي اختارها المالك (مسار داخلي فقط)
      else if (data.type === 'admin' && typeof data.route === 'string' && /^\/[a-z0-9/_-]*$/i.test(data.route)) router.push(data.route as any);
      else if (me.role === 'member' && data.type === 'schedule') router.push('/member/schedule');
      else if (me.role === 'member' && data.type === 'progress') router.push('/progress');
      else if (me.role === 'coach' && (data.type === 'appointment' || data.type === 'followup' || data.type === 'expiring')) router.push('/coach/followup');
    };
    Notifications.getLastNotificationResponseAsync().then((r) => r && open(r.notification.request.content.data)).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data));
    return () => sub.remove();
  }, [me, refresh]);

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: colors.night, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#fff" /></View>;
  }
  return (
    <NavThemeProvider value={navTheme}>
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: Platform.OS === 'ios' ? 'default' : rtl ? 'slide_from_left' : 'slide_from_right', gestureEnabled: true }}>
      <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
      <Stack.Screen name="member" options={{ animation: 'fade' }} />
      <Stack.Screen name="coach" options={{ animation: 'fade' }} />
      <Stack.Screen name="call/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="c/add" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="banned" options={{ animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="founder" options={{ animation: 'fade' }} />
      <Stack.Screen name="forum/stories" options={{ presentation: 'fullScreenModal', animation: 'fade', contentStyle: { backgroundColor: '#000' } }} />
      <Stack.Screen name="forum/story-new" options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom', gestureEnabled: false, contentStyle: { backgroundColor: '#000' } }} />
      <Stack.Screen name="forum/reels" options={{ animation: 'fade', contentStyle: { backgroundColor: '#000' } }} />
      <Stack.Screen name="forum/compose" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="forum/reel-new" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
      <Stack.Screen name="forum/rules" options={{ animation: 'fade', gestureEnabled: false }} />
    </Stack>
    <UpdateGate update={config?.update} />
    {/* النافذة تنتظر شاشة التحديث وسؤال الجنس الأول حتى ما تطلع نافذتين فوق بعض */}
    {me && !(config?.update && newer(config.update.version, APP_VERSION)) && !(me.role === 'member' && me.gender === null) ? <AnnouncementWindow a={config?.announcement} /> : null}
    </NavThemeProvider>
  );
}

export default function Root() {
  useTheme();
  return <ThemeProvider><App /></ThemeProvider>;
}

function App() {
  const { scheme, rtl } = useTheme();
  const [loaded] = useFonts({ IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.night }} />;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider statusBarTranslucent navigationBarTranslucent>
        <SafeAreaProvider>
          <View style={{ flex: 1, direction: rtl ? 'rtl' : 'ltr', backgroundColor: colors.bg }}>
            <SessionProvider>
              <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
              <Gate />
            </SessionProvider>
          </View>
        </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
