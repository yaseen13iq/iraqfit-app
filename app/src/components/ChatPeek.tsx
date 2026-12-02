/* eslint-disable react-hooks/refs -- React Compiler غير مفعّل؛ قيمة Animated ثابتة عبر useRef */
// معاينة سريعة للمحادثة بالضغط المطوّل (بدون ما تنقرأ الرسائل)
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, View } from 'react-native';
import { Modal } from '@/components/Modal';
import { Ionicons } from '@/components/Icon';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { T, Avatar } from './ui';
import { colors, fmtTime } from '@/lib/theme';
import { api, type InboxItem, type Message } from '@/lib/api';
import { kindLabel } from './MessageCards';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

function Act({ icon, mci, label, danger, onPress }: { icon?: any; mci?: any; label: string; danger?: boolean; onPress: () => void }) {
  useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 13, backgroundColor: pressed ? colors.bg : 'transparent', borderTopWidth: 0.5, borderTopColor: colors.line })}>
      <T size={16} color={danger ? colors.danger : colors.text}>{label}</T>
      {mci ? <MaterialCommunityIcons name={mci} size={20} color={danger ? colors.danger : colors.text} /> : <Ionicons name={icon} size={20} color={danger ? colors.danger : colors.text} />}
    </Pressable>
  );
}

export function ChatPeek({ item, onClose, onPin, onMute, onRemove }: { item: InboxItem; onClose: () => void; onPin: () => void; onMute: () => void; onRemove: () => void }) {
  useTheme();
  const [msgs, setMsgs] = useState<Message[] | null>(null);
  const a = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let alive = true;
    Animated.spring(a, { toValue: 1, useNativeDriver: true, damping: 18, stiffness: 240 }).start();
    api<any>(`/coach/members/${item.id}/messages`).then((r) => { if (alive) setMsgs((r.messages as Message[]).slice(-14)); }).catch(() => { if (alive) setMsgs([]); });
    return () => { alive = false; };
  }, [item.id, a]);
  const go = (fn: () => void) => () => { onClose(); setTimeout(fn, 160); };
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(10,10,14,0.55)', justifyContent: 'center', padding: 16 }} onPress={onClose}>
        <Animated.View style={{ gap: 10, opacity: a, transform: [{ scale: a.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) }] }}>
          <Pressable onPress={go(() => router.push({ pathname: '/c/chat/[id]', params: { id: item.id, name: item.name } }))} style={{ backgroundColor: colors.card, borderRadius: 22, overflow: 'hidden', height: 380 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderBottomWidth: 0.5, borderBottomColor: colors.line }}>
              <Avatar name={item.name} uri={item.avatarUrl} size={38} />
              <T w="semibold" size={16} style={{ flex: 1 }} numberOfLines={1}>{item.name}</T>
            </View>
            {!msgs ? <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} /> : (
              <ScrollView contentContainerStyle={{ padding: 10, gap: 4, justifyContent: 'flex-end', flexGrow: 1 }} ref={(r) => { r?.scrollToEnd({ animated: false }); }} pointerEvents="none">
                {msgs.length ? msgs.map((m) => {
                  const mine = m.fromCoach;
                  return (
                    <View key={m.id} style={{ alignSelf: mine ? 'flex-start' : 'flex-end', maxWidth: '80%', backgroundColor: mine ? colors.accent : colors.bubble, borderRadius: 16, paddingHorizontal: 11, paddingVertical: 6 }}>
                      <T size={14} color={mine ? '#fff' : colors.text} numberOfLines={3}>{kindLabel(m)}</T>
                      <T size={10} color={mine ? 'rgba(255,255,255,0.75)' : colors.faint} style={{ alignSelf: 'flex-end' }}>{fmtTime(m.createdAt)}</T>
                    </View>
                  );
                }) : <T size={14} color={colors.muted} style={{ textAlign: 'center', marginTop: 30 }}>{tr('لا توجد رسائل')}</T>}
              </ScrollView>
            )}
          </Pressable>
          <View style={{ backgroundColor: colors.card, borderRadius: 16, overflow: 'hidden', marginTop: -0.5 }}>
            <Act icon="chatbubble-outline" label={tr('فتح المحادثة')} onPress={go(() => router.push({ pathname: '/c/chat/[id]', params: { id: item.id, name: item.name } }))} />
            <Act mci={item.pinned ? 'pin-off-outline' : 'pin-outline'} label={item.pinned ? tr('إلغاء التثبيت') : tr('تثبيت في الأعلى')} onPress={go(onPin)} />
            <Act icon={item.muted ? 'notifications-outline' : 'notifications-off-outline'} label={item.muted ? tr('إلغاء الكتم') : tr('كتم الإشعارات')} onPress={go(onMute)} />
            <Act icon="trash-outline" label={tr('مسح المحادثة لديّ')} danger onPress={go(onRemove)} />
          </View>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}
