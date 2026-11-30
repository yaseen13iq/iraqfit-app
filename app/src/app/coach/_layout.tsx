// تبويبات المدرب
import React, { useCallback, useEffect, useState } from 'react';
import { Tabs } from 'expo-router';
import { TabBar } from '@/components/TabBar';
import { realtime } from '@/lib/realtime';
import { api } from '@/lib/api';
import { arNum } from '@/lib/theme';

export default function CoachTabs() {
  const [needs, setNeeds] = useState(0);
  const load = useCallback(() => { api<any>('/coach/inbox?filter=needsReply').then((r) => setNeeds(r.counts.needsReply)).catch(() => {}); }, []);
  useEffect(() => {
    load();
    let t: ReturnType<typeof setTimeout> | null = null;
    const off = realtime.on((ev) => {
      if (ev.type === 'message' || ev.type === 'read') { if (t) clearTimeout(t); t = setTimeout(load, 600); }
    });
    return () => { off(); if (t) clearTimeout(t); };
  }, [load]);
  return (
    <Tabs screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: '#F5F5F7' } }}
      tabBar={(p) => <TabBar {...p} badges={{ index: needs ? arNum(needs) : null }} />}>
      <Tabs.Screen name="index" options={{ title: 'الرسائل', tabBarIconName: 'chat' } as any} />
      <Tabs.Screen name="members" options={{ title: 'المشتركين', tabBarIconName: 'members' } as any} />
      <Tabs.Screen name="broadcast" options={{ title: 'جماعية', tabBarIconName: 'broadcast' } as any} />
      <Tabs.Screen name="stats" options={{ title: 'الإحصائيات', tabBarIconName: 'stats' } as any} />
    </Tabs>
  );
}
