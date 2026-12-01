// محادثة المشترك مع المدرب
import React, { useEffect, useState } from 'react';
import { useSession } from '@/lib/session';
import { realtime } from '@/lib/realtime';
import { Pressable, View } from 'react-native';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { ChatView, ChatHeader } from '@/components/chat';
import { RequestCallSheet } from '@/components/RequestCallSheet';
import { Avatar } from '@/components/ui';
import { colors } from '@/lib/theme';

export default function MemberChat() {
  const { me, refresh } = useSession();
  const [presence, setPresence] = useState<boolean | null>(null);
  const [request, setRequest] = useState(false);
  const online = presence ?? !!me?.coach?.online;
  useEffect(() => realtime.on((ev) => { if (ev.type === 'presence' && ev.userId === 'coach') setPresence(!!ev.online); }), []);
  useEffect(() => { refresh(); }, [refresh]);
  if (!me) return null;
  const st = me.subscription?.state;
  const canWrite = st === 'active';
  return (
    <>
    <ChatView
      mode="member"
      memberId={me.id}
      pinnedLabel="مثبّت من المدرب"
      disabled={!canWrite}
      disabledText={st === 'paused' ? 'اشتراكك موقوف مؤقتاً. تقدر تقرأ الرسائل، والكتابة ترجع بعد التفعيل.' : 'انتهى اشتراكك. تقدر تقرأ المحادثة، وللتجديد تواصل مع المدرب.'}
      header={({ openSearch }) => (
        <ChatHeader title={me.coach?.name || 'المدرب'} subtitle={online ? 'متصل الآن' : 'المدرب'} subtitleColor={online ? colors.success : colors.muted}
          avatar={<Avatar name={me.coach?.name} uri={me.coach?.avatarUrl} size={40} bg={colors.accent} color="#fff" online={online} />}
          right={
            <View style={{ flexDirection: 'row' }}>
              <Pressable onPress={openSearch} accessibilityRole="button" accessibilityLabel="بحث بالمحادثة" style={{ width: 42, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="search" size={22} color={colors.accent} /></Pressable>
              {canWrite ? (
                <Pressable onPress={() => setRequest(true)} accessibilityRole="button" accessibilityLabel="طلب موعد مكالمة" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <MaterialCommunityIcons name="phone-clock" size={24} color={colors.accent} />
                </Pressable>
              ) : null}
            </View>
          } />
      )}
    />
    <RequestCallSheet visible={request} onClose={() => setRequest(false)} />
    </>
  );
}
