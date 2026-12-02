// تبويبات المشترك
import React, { useEffect, useRef, useState } from 'react';
import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { useSession } from '@/lib/session';
import { realtime } from '@/lib/realtime';
import { arNum, colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { useFeatures, visible } from '@/lib/features';
import { useForum, refreshForum } from '@/lib/forum';

export default function MemberTabs() {
  useTheme();
  const { me, refresh } = useSession();
  const feature = useFeatures();
  // المخفية عن الكل تختفي من الشريط، والموقوفة عن الحساب تبين وتشرح السبب
  const tabHidden = (k: 'schedule' | 'progress') => !!feature(k).hidden;
  // المجتمع يبين بس إذا المالك أظهر المنتدى أو ومضات من لوحة التحكم
  const community = visible(feature('forum')) || visible(feature('reels'));
  const fm = useForum().me;
  const social = community && fm ? fm.unread + fm.dmUnread + fm.friendRequests : 0;
  useEffect(() => realtime.on((ev: any) => { if (community && (ev.type === 'forum.notif' || ev.type === 'forum.dm')) refreshForum(); }), [community]);
  // الشارة = غير المقروء من الخادم + اللي وصل لحظياً، وتختفي داخل المحادثة
  const [extra, setExtra] = useState(0);
  const [onChat, setOnChat] = useState(false);
  const current = useRef('index');
  const unread = onChat ? 0 : (me?.unread || 0) + extra;
  useEffect(() => realtime.on((ev) => {
    if (ev.type === 'message' && ev.message.fromCoach && current.current !== 'chat') setExtra((n) => n + 1);
    if (ev.type === 'subscription' || ev.type === 'pin' || ev.type === 'plan') refresh();
  }), [refresh]);
  return (
    <Tabs
      screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
      screenListeners={({ route }) => ({ focus: () => {
        const wasChat = current.current === 'chat';
        current.current = route.name;
        setOnChat(route.name === 'chat');
        setExtra(0);
        if (wasChat && route.name !== 'chat') refresh();
      } })}
      tabBar={(p) => <TabBar {...p} badges={{ chat: unread ? arNum(unread) : null, community: social ? arNum(social) : null }} />}>
      <Tabs.Screen name="index" options={{ title: tr('الرئيسية'), tabBarIconName: 'home' } as any} />
      <Tabs.Screen name="chat" options={{ title: tr('المدرب'), tabBarIconName: 'chat' } as any} />
      <Tabs.Screen name="community" options={{ title: tr('المجتمع'), tabBarIconName: 'community', ...(community ? {} : { href: null }) } as any} />
      <Tabs.Screen name="schedule" options={{ title: tr('جدولي'), tabBarIconName: 'calendar', ...(tabHidden('schedule') ? { href: null } : {}) } as any} />
      <Tabs.Screen name="progress" options={{ title: tr('تقدّمي'), tabBarIconName: 'progress', ...(tabHidden('progress') ? { href: null } : {}) } as any} />
      <Tabs.Screen name="account" options={{ title: tr('حسابي'), tabBarIconName: 'account' } as any} />
      <Tabs.Screen name="files" options={{ title: tr('ملفاتي'), href: null } as any} />
    </Tabs>
  );
}
