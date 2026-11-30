// الرئيسية للمشترك
import React, { useCallback, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as WebBrowser from 'expo-web-browser';
import { T, Card, Avatar, Tag } from '@/components/ui';
import { useSession } from '@/lib/session';
import { colors, radius, arNum, fmtDate, fmtDay, fmtRelative } from '@/lib/theme';
import { useNow } from '@/lib/useNow';

export default function MemberHome() {
  const { me, refresh } = useSession();
  const insets = useSafeAreaInsets();
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow();
  useFocusEffect(useCallback(() => { refresh(); }, [refresh]));
  if (!me) return null;
  const sub = me.subscription;
  const first = me.name.split(' ')[0];
  const last = me.lastMessage;
  const pinned = me.pinned;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 18, paddingBottom: 30, gap: 14 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh(); setRefreshing(false); }} />}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View>
          <T w="medium" size={13} color={colors.muted}>{fmtDay(now)}</T>
          <T w="bold" size={30} style={{ lineHeight: 42 }}>أهلاً {first}</T>
        </View>
        <Pressable onPress={() => router.push('/member/account')} accessibilityLabel="حسابي"><Avatar name={me.name} size={46} /></Pressable>
      </View>

      {/* بطاقة المدرب */}
      <Pressable onPress={() => router.push('/member/chat')} accessibilityRole="button" accessibilityLabel="فتح المحادثة مع المدرب">
        <Card dark style={{ padding: 18, gap: 14, borderRadius: radius.xl }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Avatar name={me.coach?.name} size={48} bg={colors.accent} color="#fff" online={me.coach?.online} />
            <View style={{ flex: 1 }}>
              <T w="semibold" size={17} color="#fff">{me.coach?.name || 'المدرب'}</T>
              <T size={13} color="#A1A1AA">
                {me.unread ? `${me.unread === 1 ? 'رسالة جديدة' : me.unread === 2 ? 'رسالتين جديدة' : arNum(me.unread) + ' رسائل جديدة'}${last ? ' · ' + fmtRelative(last.at) : ''}` : me.coach?.online ? 'متصل الآن' : last ? 'آخر رسالة ' + fmtRelative(last.at) : 'ابدأ المحادثة'}
              </T>
            </View>
            {me.unread ? <View style={{ minWidth: 26, height: 26, borderRadius: 13, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}><T w="bold" size={13} color="#fff" style={{ lineHeight: 20 }}>{arNum(me.unread)}</T></View> : null}
          </View>
          {last ? (
            <View style={{ backgroundColor: colors.inkSoft, borderRadius: 18, padding: 14 }}>
              <T size={15} color="#E4E4E7" numberOfLines={3}>{last.fromCoach ? '' : 'أنت: '}{last.preview}</T>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[['chatbubble-outline', 'رسالة'], ['mic-outline', 'بصمة'], ['camera-outline', 'صورة تقدّم']].map(([icon, label]) => (
              <View key={label} style={{ flex: 1, height: 44, borderRadius: 14, backgroundColor: colors.inkLine, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <Ionicons name={icon as any} size={17} color="#fff" />
                <T w="medium" size={13} color="#fff">{label}</T>
              </View>
            ))}
          </View>
        </Card>
      </Pressable>

      {/* الاشتراك */}
      {sub ? (
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 16 }}>
          <View style={{ alignItems: 'center', minWidth: 64 }}>
            <T w="bold" size={34} color={sub.state === 'active' && sub.daysLeft <= 7 ? colors.warn : sub.state === 'expired' ? colors.danger : colors.text} style={{ lineHeight: 42 }}>{arNum(Math.max(0, sub.daysLeft))}</T>
            <T size={12} color={colors.muted}>يوم</T>
          </View>
          <View style={{ width: 1, alignSelf: 'stretch', backgroundColor: colors.line }} />
          <View style={{ flex: 1, gap: 3 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T w="semibold" size={16}>متابعة {sub.planLabel}</T>
              {sub.state === 'active' ? <Tag label="فعّال" tone="success" /> : sub.state === 'paused' ? <Tag label="موقوف" tone="warn" /> : sub.state === 'expired' ? <Tag label="منتهي" tone="danger" /> : <Tag label="قادم" tone="accent" />}
            </View>
            <T size={13} color={colors.muted}>{sub.state === 'expired' ? `انتهى ${fmtDate(sub.endsAt, true)}` : `ينتهي ${fmtDate(sub.endsAt, true)}`}</T>
            {sub.state === 'expired' ? <T size={13} color={colors.danger}>للتجديد راسل المدرب</T> : null}
          </View>
        </Card>
      ) : null}

      {/* المثبّت من المدرب */}
      {pinned && !pinned.deleted ? (
        <Pressable onPress={() => (pinned.kind === 'file' && pinned.mediaUrl ? WebBrowser.openBrowserAsync(pinned.mediaUrl) : router.push('/member/chat'))}>
          <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
            <View style={{ width: 46, height: 54, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
              {pinned.kind === 'file' ? <T w="bold" size={12} color={colors.accent}>PDF</T> : <Ionicons name="pin" size={20} color={colors.accent} />}
            </View>
            <View style={{ flex: 1 }}>
              <T w="semibold" size={16} numberOfLines={1}>{pinned.kind === 'text' ? pinned.body : pinned.body || pinned.media?.name || 'مرفق'}</T>
              <T size={13} color={colors.muted}>مثبّت من المدرب · {fmtRelative(pinned.createdAt)}</T>
            </View>
            <Ionicons name="chevron-back" size={20} color={colors.faint} />
          </Card>
        </Pressable>
      ) : null}

      <Pressable onPress={() => router.push('/member/files')}>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 46, height: 46, borderRadius: 14, backgroundColor: '#F0F0F4', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="folder-open-outline" size={22} color={colors.ink} />
          </View>
          <View style={{ flex: 1 }}>
            <T w="semibold" size={16}>ملفاتي وصور التقدّم</T>
            <T size={13} color={colors.muted}>كل البرامج والصور اللي تبادلتها مع المدرب</T>
          </View>
          <Ionicons name="chevron-back" size={20} color={colors.faint} />
        </Card>
      </Pressable>
    </ScrollView>
  );
}
