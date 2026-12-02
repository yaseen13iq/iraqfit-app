// إشعارات المجتمع: لايكات، تعليقات، متابعة، صداقة، ومنو صوّر قصتك
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { T } from '@/components/ui';
import { FHeader } from '@/components/forum/Header';
import { FAvatar } from '@/components/forum/FAvatar';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, ago, refreshForum, useForum, type FAuthor } from '@/lib/forum';

type N = { id: string; type: string; actor: FAuthor | null; targetType: string | null; targetId: string | null; body: string | null; read: boolean; at: number };
const TEXT: Record<string, [string, any, string]> = {
  like: ['عجبه {0}', 'heart', '#F43F5E'], comment: ['علّق على {0}', 'chatbubble', '#0EA5E9'], follow: ['صار يتابعك', 'person-add', '#4F46E5'],
  friend_request: ['أرسل لك طلب صداقة', 'people', '#4F46E5'], friend_accept: ['قبل طلب الصداقة', 'people', '#16A34A'], story_like: ['عجبته قصتك', 'heart', '#F43F5E'], story_shot: ['صوّر قصتك', 'camera', '#EA580C']
};

export default function Notifs() {
  useTheme();
  const { me } = useForum();
  const [items, setItems] = useState<N[] | null>(null);
  useEffect(() => {
    fapi<{ items: N[] }>('/notifs').then((r) => { setItems(r.items); fapi('/notifs/read', { method: 'POST' }).then(refreshForum).catch(() => {}); }).catch(() => setItems([]));
  }, []);
  const open = (n: N) => {
    if (n.targetType === 'post' && n.targetId) router.push({ pathname: '/forum/post/[id]', params: { id: n.targetId } });
    else if (n.targetType === 'reel' && n.targetId) router.push({ pathname: '/forum/reels', params: { start: n.targetId } });
    else if (n.type === 'friend_request') router.push('/forum/requests');
    else if (n.actor?.id) router.push({ pathname: '/forum/user/[id]', params: { id: n.actor.id } });
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.card }}>
      <FHeader title={tr('الإشعارات')} />
      {me && me.friendRequests ? (
        <Pressable onPress={() => router.push('/forum/requests')} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderBottomWidth: 0.5, borderBottomColor: colors.line }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="person-add" size={20} color={colors.accent} /></View>
          <T w="semibold" style={{ flex: 1 }}>{tr('طلبات الصداقة')}</T>
          <View style={{ minWidth: 22, height: 22, borderRadius: 11, backgroundColor: '#F43F5E', alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={12} color="#fff">{String(me.friendRequests)}</T></View>
        </Pressable>
      ) : null}
      {!items ? <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} /> : (
        <FlatList data={items} keyExtractor={(n) => n.id} ListEmptyComponent={<T color={colors.muted} style={{ textAlign: 'center', padding: 40 }}>{tr('لا توجد إشعارات بعد')}</T>}
          renderItem={({ item }) => {
            const [txt, icon, color] = TEXT[item.type] || ['', 'notifications', colors.muted];
            const what = item.targetType === 'reel' ? tr('ومضتك') : tr('منشورك');
            return (
              <Pressable onPress={() => open(item)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 14, backgroundColor: pressed ? colors.pressed : item.read ? 'transparent' : colors.accentSoft })}>
                <View><FAvatar a={item.actor} size={46} /><View style={{ position: 'absolute', bottom: -2, right: -2, width: 20, height: 20, borderRadius: 10, backgroundColor: color, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: colors.card }}><Ionicons name={icon} size={10} color="#fff" /></View></View>
                <View style={{ flex: 1 }}>
                  <T size={15} style={{ lineHeight: 22 }}><T w="semibold" size={15}>{item.actor?.name || ''}</T> {tr(txt, what)}</T>
                  {item.body ? <T size={13} color={colors.muted} numberOfLines={1}>{item.body}</T> : null}
                  <T size={12} color={colors.faint}>{ago(item.at)}</T>
                </View>
              </Pressable>
            );
          }} />
      )}
    </View>
  );
}
