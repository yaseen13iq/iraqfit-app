// تبويبات المدرب
import React, { useCallback, useEffect, useState } from 'react';
import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { realtime } from '@/lib/realtime';
import { api } from '@/lib/api';
import { arNum, colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { useFeatures, visible } from '@/lib/features';
import { useForum, refreshForum } from '@/lib/forum';

export default function CoachTabs() {
  useTheme();
  const feature = useFeatures();
  const community = visible(feature('forum')) || visible(feature('reels'));
  const fm = useForum().me;
  const social = community && fm ? fm.unread + fm.dmUnread + fm.friendRequests : 0;
  useEffect(() => realtime.on((ev: any) => { if (community && (ev.type === 'forum.notif' || ev.type === 'forum.dm')) refreshForum(); }), [community]);
  const [needs, setNeeds] = useState(0);
  const [urgent, setUrgent] = useState(0);
  const load = useCallback(() => {
    api<any>('/coach/inbox?filter=needsReply').then((r) => setNeeds(r.counts.needsReply)).catch(() => {});
    api<any>('/coach/followup').then((r) => setUrgent(r.counts.requests + r.counts.reminders + r.counts.today)).catch(() => {});
  }, []);
  useEffect(() => {
    load();
    let t: ReturnType<typeof setTimeout> | null = null;
    const off = realtime.on((ev) => {
      if (ev.type === 'message' || ev.type === 'read' || ev.type === 'appointment') { if (t) clearTimeout(t); t = setTimeout(load, 600); }
    });
    return () => { off(); if (t) clearTimeout(t); };
  }, [load]);
  return (
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: colors.bg } }}
      tabBar={(p) => <TabBar {...p} badges={{ index: needs ? arNum(needs) : null, followup: urgent ? arNum(urgent) : null, community: social ? arNum(social) : null }} />}>
      <Tabs.Screen name="index" options={{ title: tr('الرسائل'), tabBarIconName: 'chat' } as any} />
      <Tabs.Screen name="followup" options={{ title: tr('المتابعة'), tabBarIconName: 'followup' } as any} />
      <Tabs.Screen name="community" options={{ title: tr('المجتمع'), tabBarIconName: 'community', ...(community ? {} : { href: null }) } as any} />
      <Tabs.Screen name="members" options={{ title: tr('المشتركين'), tabBarIconName: 'members' } as any} />
      <Tabs.Screen name="library" options={{ title: tr('المكتبة'), tabBarIconName: 'library' } as any} />
      <Tabs.Screen name="more" options={{ title: tr('المزيد'), tabBarIconName: 'more' } as any} />
    </Tabs>
  );
}
