/* eslint-disable react-hooks/refs -- React Compiler غير مفعّل؛ الـrefs تُقرأ فقط داخل معالجات السحب */
// صف بصندوق رسائل المدرب: سحب لإظهار (تثبيت، كتم، حذف) + ضغط مطوّل للمعاينة
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, PanResponder, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@/components/Icon';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { NameBadge } from '@/components/BadgeIcon';
import { T, Avatar } from './ui';
import { TagPill } from './TagPill';
import { colors, arNum, fmtRelative } from '@/lib/theme';
import type { InboxItem } from '@/lib/api';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';
import { cacheGet } from '@/lib/cache';

const ACTION_W = 74;
const OPEN = ACTION_W * 3;

export type RowActions = { pin: (i: InboxItem) => void; mute: (i: InboxItem) => void; remove: (i: InboxItem) => void; peek: (i: InboxItem) => void };

function Btn({ bg, icon, mci, label, onPress }: { bg: string; icon?: any; mci?: any; label: string; onPress: () => void }) {
  useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={{ width: ACTION_W, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
      {mci ? <MaterialCommunityIcons name={mci} size={24} color="#fff" /> : <Ionicons name={icon} size={23} color="#fff" />}
      <T w="semibold" size={12} color="#fff">{label}</T>
    </Pressable>
  );
}

export function InboxRow({ item, actions, openId, setOpenId }: { item: InboxItem; actions: RowActions; openId: string | null; setOpenId: React.Dispatch<React.SetStateAction<string | null>> }) {
  useTheme();
  const x = useRef(new Animated.Value(0)).current;
  const base = useRef(0);
  // إذا انفتح صف ثاني نسكّر هذا
  useEffect(() => {
    if (openId !== item.id && base.current !== 0) {
      base.current = 0;
      Animated.spring(x, { toValue: 0, useNativeDriver: true, damping: 20, stiffness: 220 }).start();
    }
  }, [openId, item.id, x]);
  const settle = (to: number) => {
    base.current = to;
    Animated.spring(x, { toValue: to, useNativeDriver: true, damping: 20, stiffness: 220 }).start();
    if (to !== 0) { setOpenId(item.id); haptic.select(); } else setOpenId((cur) => (cur === item.id ? null : cur));
  };
  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 12 && Math.abs(g.dx) > Math.abs(g.dy) * 1.6,
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => { x.setValue(Math.max(0, Math.min(OPEN + 30, base.current + g.dx))); },
    onPanResponderRelease: (_, g) => { const v = base.current + g.dx; settle(v > OPEN / 2 || g.vx > 0.6 ? OPEN : 0); },
    onPanResponderTerminate: () => settle(base.current)
  }), []); // eslint-disable-line react-hooks/exhaustive-deps

  const flag = item.flags[0];
  const flagText = flag ? (flag.type === 'expiring' ? (flag.days === 0 ? tr('ينتهي اليوم') : tr('ينتهي بعد {0} يوم', arNum(flag.days || 0))) : flag.type === 'expired' ? tr('الاشتراك منتهي') : tr('لا تواصل منذ {0} أيام', arNum(flag.days || 0))) : null;
  const draft = (cacheGet<string>('draft:coach:' + item.id) || '').trim();
  const flagColor = flag?.type === 'expired' ? colors.danger : flag?.type === 'expiring' ? colors.warn : colors.muted;
  const act = (fn: (i: InboxItem) => void) => () => { settle(0); setTimeout(() => fn(item), 150); };

  return (
    <View style={{ overflow: 'hidden' }}>
      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, flexDirection: 'row', direction: 'ltr' }}>
        <Btn bg={colors.danger} icon="trash" label={tr('حذف')} onPress={act(actions.remove)} />
        <Btn bg="#F59E0B" icon={item.muted ? 'notifications' : 'notifications-off'} label={item.muted ? tr('إلغاء الكتم') : tr('كتم')} onPress={act(actions.mute)} />
        <Btn bg={colors.accent} mci={item.pinned ? 'pin-off' : 'pin'} label={item.pinned ? tr('إلغاء') : tr('تثبيت')} onPress={act(actions.pin)} />
      </View>
      <Animated.View {...pan.panHandlers} style={{ transform: [{ translateX: x }], backgroundColor: item.pinned ? colors.pinnedBg : colors.bg }}>
        <Pressable onPress={() => (base.current !== 0 ? settle(0) : router.push({ pathname: '/c/chat/[id]', params: { id: item.id, name: item.name } }))}
          onLongPress={() => { haptic.press(); actions.peek(item); }} delayLongPress={320}
          style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingVertical: 11, backgroundColor: pressed ? colors.pressed : 'transparent' })}>
          <Avatar name={item.name} uri={item.avatarUrl} size={52} />
          <View style={{ flex: 1, gap: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <T w={item.unread ? 'bold' : 'semibold'} size={16} numberOfLines={1} style={{ flexShrink: 1 }}>{item.name}</T>
              <NameBadge badges={item.badges} size={15} />
              {item.muted ? <Ionicons name="volume-mute" size={14} color={colors.faint} /> : null}
              {item.tags.slice(0, 1).map((t) => <TagPill key={t} tag={t} />)}
              {item.isNew ? <View style={{ backgroundColor: colors.accentSoft, borderRadius: 999, paddingHorizontal: 8 }}><T w="semibold" size={11} color={colors.accent} style={{ lineHeight: 19 }}>{tr('جديد')}</T></View> : null}
              <View style={{ flex: 1 }} />
              <T size={12} color={item.unread && !item.muted ? colors.accent : colors.faint}>{item.lastMessageAt ? fmtRelative(item.lastMessageAt) : ''}</T>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <T size={14} color={item.unread ? colors.text2 : colors.muted} numberOfLines={1} style={{ flex: 1 }}>
                {draft && !item.unread ? <T size={14} color={colors.danger}>{tr('مسودة: ')}</T> : null}
                {draft && !item.unread ? draft : item.preview ? (item.lastFromCoach ? tr('أنت: ') : '') + tr(item.preview) : tr('لا توجد رسائل')}
              </T>
              {item.pinned && !item.unread ? <MaterialCommunityIcons name="pin" size={16} color={colors.faint} style={{ transform: [{ rotate: '45deg' }] }} /> : null}
              {item.unread ? <View style={{ minWidth: 22, height: 22, borderRadius: 11, backgroundColor: item.muted ? '#A1A1AA' : colors.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}><T w="bold" size={12} color="#fff" style={{ lineHeight: 18 }}>{arNum(item.unread)}</T></View> : null}
            </View>
            {flagText ? <T w="medium" size={12} color={flagColor}>{flagText}</T> : null}
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}
