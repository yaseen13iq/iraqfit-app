// تبويبات المشترك: شريط آيفون الأصلي (زجاج Liquid Glass حقيقي على iOS 26 وأحدث، وشريط Material على أندرويد)
import React, { useEffect, useRef, useState } from 'react';
import { usePathname } from 'expo-router';
import { NativeTabs } from 'expo-router/native-tabs';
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
  const tabHidden = (k: 'schedule' | 'progress') => !!feature(k).hidden;
  // المجتمع يبين بس إذا المالك أظهر المنتدى أو ومضات من لوحة التحكم
  const community = visible(feature('forum')) || visible(feature('reels'));
  const fm = useForum().me;
  const social = community && fm ? fm.unread + fm.dmUnread + fm.friendRequests : 0;
  useEffect(() => realtime.on((ev: any) => { if (community && (ev.type === 'forum.notif' || ev.type === 'forum.dm')) refreshForum(); }), [community]);

  // الشارة = غير المقروء من الخادم + اللي وصل لحظياً، وتختفي داخل المحادثة
  const path = usePathname();
  const onChat = path === '/member/chat';
  const [extra, setExtra] = useState(0);
  const onChatRef = useRef(onChat);
  useEffect(() => {
    if (onChatRef.current && !onChat) refresh();
    onChatRef.current = onChat;
  }, [onChat, refresh]);
  useEffect(() => realtime.on((ev) => {
    if (ev.type === 'message' && ev.message.fromCoach && !onChatRef.current) setExtra((n) => n + 1);
    if (ev.type === 'subscription' || ev.type === 'pin' || ev.type === 'plan') refresh();
  }), [refresh]);
  // أول ما يدخل المحادثة يتصفّر العداد اللحظي
  const [prevOnChat, setPrevOnChat] = useState(onChat);
  if (prevOnChat !== onChat) { setPrevOnChat(onChat); if (onChat) setExtra(0); }
  const unread = onChat ? 0 : (me?.unread || 0) + extra;

  return (
    <NativeTabs tintColor={colors.accent} minimizeBehavior="onScrollDown" badgeBackgroundColor={colors.danger} labelVisibilityMode="labeled" indicatorColor={colors.accentSoft}
      labelStyle={{ fontFamily: 'IBMPlexSansArabic_500Medium', fontSize: 10 }}>
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Label>{tr('الرئيسية')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="chat" disableAutomaticContentInsets>
        <NativeTabs.Trigger.Label>{tr('المدرب')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'bubble.left.and.bubble.right', selected: 'bubble.left.and.bubble.right.fill' }} md="forum" />
        {unread ? <NativeTabs.Trigger.Badge>{arNum(unread)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="community" hidden={!community}>
        <NativeTabs.Trigger.Label>{tr('المجتمع')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.3', selected: 'person.3.fill' }} md="groups" />
        {social ? <NativeTabs.Trigger.Badge>{arNum(social)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="schedule" hidden={tabHidden('schedule')}>
        <NativeTabs.Trigger.Label>{tr('جدولي')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'calendar', selected: 'calendar' }} md="calendar_month" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="progress" hidden={tabHidden('progress')}>
        <NativeTabs.Trigger.Label>{tr('تقدّمي')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'chart.line.uptrend.xyaxis', selected: 'chart.line.uptrend.xyaxis' }} md="monitoring" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="account">
        <NativeTabs.Trigger.Label>{tr('حسابي')}</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'person.crop.circle', selected: 'person.crop.circle.fill' }} md="account_circle" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
