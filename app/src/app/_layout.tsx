// الهيكل الرئيسي: الخطوط، حالة الدخول، فتح الإشعارات والمكالمات
import React, { useEffect } from 'react';
import { I18nManager, Platform, View, ActivityIndicator } from 'react-native';
import { Stack, router, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as Notifications from 'expo-notifications';
import { useFonts, IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold } from '@expo-google-fonts/ibm-plex-sans-arabic';
import { SessionProvider, useSession } from '@/lib/session';
import { realtime } from '@/lib/realtime';
import { colors } from '@/lib/theme';
import { ThemeProvider, useTheme } from '@/lib/appearance';

if (Platform.OS === 'web' && typeof document !== 'undefined') {
  document.documentElement.dir = 'rtl';
  document.documentElement.lang = 'ar';
} else {
  I18nManager.allowRTL(true);
  I18nManager.forceRTL(true);
}

function Gate() {
  useTheme();
  const { ready, me, refresh } = useSession();
  const segments = useSegments();

  // نوجّه المستخدم حسب حالته: غير مسجّل، مشترك، أو مدرب
  useEffect(() => {
    if (!ready) return;
    const first = segments[0] as string | undefined;
    const publicRoute = first === 'welcome' || first === 'coach-login' || first === 'invite';
    if (!me) {
      if (!publicRoute) router.replace('/welcome');
    } else if (me.role === 'coach') {
      if (publicRoute || first === 'member' || !first) router.replace('/coach');
    } else if (publicRoute || first === 'coach' || first === 'c' || !first) {
      router.replace('/member');
    }
  }, [ready, me, segments]);

  // مكالمة واردة أثناء فتح التطبيق (للمشترك وللمدرب) + تحديث الصلاحيات
  const role = me?.role;
  useEffect(() => realtime.on((ev) => {
    if (ev.type === 'call.incoming' && role) {
      router.push({ pathname: '/call/[id]', params: { id: ev.call.id, kind: ev.call.kind, ...(role === 'coach' ? { name: ev.call.memberName || 'مشترك' } : {}) } });
    } else if (ev.type === 'permissions') refresh();
  }), [role, refresh]);

  // الضغط على إشعار
  useEffect(() => {
    if (Platform.OS === 'web' || !me) return;
    const open = (data: any) => {
      if (!data) return;
      if (data.type === 'call' && data.callId) router.push({ pathname: '/call/[id]', params: { id: data.callId, kind: data.kind || 'video', ...(data.name ? { name: data.name } : {}) } });
      else if (data.type === 'message') {
        if (me.role === 'coach' && data.memberId) router.push({ pathname: '/c/chat/[id]', params: { id: data.memberId } });
        else router.push('/member/chat');
      } else if (me.role === 'member' && data.type === 'schedule') router.push('/member/schedule');
      else if (me.role === 'member' && data.type === 'progress') router.push('/member/progress');
      else if (me.role === 'coach' && (data.type === 'appointment' || data.type === 'followup' || data.type === 'expiring')) router.push('/coach/followup');
    };
    Notifications.getLastNotificationResponseAsync().then((r) => r && open(r.notification.request.content.data)).catch(() => {});
    const sub = Notifications.addNotificationResponseReceivedListener((r) => open(r.notification.request.content.data));
    return () => sub.remove();
  }, [me]);

  if (!ready) {
    return <View style={{ flex: 1, backgroundColor: colors.night, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color="#fff" /></View>;
  }
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg }, animation: 'slide_from_left' }}>
      <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
      <Stack.Screen name="member" options={{ animation: 'fade' }} />
      <Stack.Screen name="coach" options={{ animation: 'fade' }} />
      <Stack.Screen name="call/[id]" options={{ presentation: 'fullScreenModal', animation: 'fade', gestureEnabled: false }} />
      <Stack.Screen name="c/add" options={{ presentation: 'modal', animation: 'slide_from_bottom' }} />
    </Stack>
  );
}

export default function Root() {
  return <ThemeProvider><App /></ThemeProvider>;
}

function App() {
  const { scheme } = useTheme();
  const [loaded] = useFonts({ IBMPlexSansArabic_400Regular, IBMPlexSansArabic_500Medium, IBMPlexSansArabic_600SemiBold, IBMPlexSansArabic_700Bold });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: colors.night }} />;
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
        <Gate />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
