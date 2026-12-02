// تبويبات المدرب: شريط آيفون الأصلي (زجاج Liquid Glass حقيقي على iOS 26 وأحدث، وشريط Material على أندرويد)
import React, { useCallback, useEffect, useState } from 'react';
import { NativeTabs } from 'expo-router/native-tabs';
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
    <NativeTabs tintColor={colors.accent} minimizeBehavior="onScrollDown" badgeBackgroundColor={colors.danger} labelVisibilityMode="labeled" indicatorColor={colors.accentSoft}
      labelStyle={{ fontFamily: 'IBMPlexSansArabic_500Medium', fontSize: 10 }}>
      <NativeTabs.Trigger name="index" disableTransparentOnScrollEdge>
        <NativeTabs.Trigger.Label>{tr('الرسائل')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'bubble.left.and.bubble.right', selected: 'bubble.left.and.bubble.right.fill' }} md="forum" />
        {needs ? <NativeTabs.Trigger.Badge>{arNum(needs)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="followup">
        <NativeTabs.Trigger.Label>{tr('المتابعة')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'checklist', selected: 'checklist' }} md="fact_check" />
        {urgent ? <NativeTabs.Trigger.Badge>{arNum(urgent)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="community" hidden={!community}>
        <NativeTabs.Trigger.Label>{tr('المجتمع')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.3', selected: 'person.3.fill' }} md="groups" />
        {social ? <NativeTabs.Trigger.Badge>{arNum(social)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="members">
        <NativeTabs.Trigger.Label>{tr('المشتركون')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.2', selected: 'person.2.fill' }} md="group" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="library" disableTransparentOnScrollEdge>
        <NativeTabs.Trigger.Label>{tr('المكتبة')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'books.vertical', selected: 'books.vertical.fill' }} md="video_library" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="more">
        <NativeTabs.Trigger.Label>{tr('المزيد')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'ellipsis.circle', selected: 'ellipsis.circle.fill' }} md="more_horiz" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
