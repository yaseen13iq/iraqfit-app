// محادثة المشترك مع المدرب
import React, { useEffect, useState } from 'react';
import { useSession } from '@/lib/session';
import { usePresence, presenceText } from '@/lib/presence';
import { memberCall, memberCallConfirm } from '@/lib/startCall';
import { CallChoiceSheet } from '@/components/CallChoiceSheet';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ChatView, ChatHeader } from '@/components/chat';
import { RequestCallSheet } from '@/components/RequestCallSheet';
import { Avatar } from '@/components/ui';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';

export default function MemberChat() {
  useTheme();
  const { me, refresh } = useSession();
  const [request, setRequest] = useState(false);
  const [choice, setChoice] = useState(false);
  const presence = usePresence('/presence');
  const online = !!presence?.online;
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
      onCallBack={canWrite && me.permissions?.canCall !== false ? (k) => memberCallConfirm(k, me.coach?.name || 'المدرب') : undefined}
      header={({ openSearch, typing }) => (
        <ChatHeader title={me.coach?.name || 'المدرب'} subtitle={presenceText(presence, typing) || 'المدرب'} subtitleColor={typing || online ? colors.success : colors.muted}
          avatar={<Avatar name={me.coach?.name} uri={me.coach?.avatarUrl} size={40} bg={colors.accent} color="#fff" online={online} />}
          right={
            <View style={{ flexDirection: 'row' }}>
              <Pressable onPress={openSearch} accessibilityRole="button" accessibilityLabel="بحث بالمحادثة" style={{ width: 42, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="search" size={22} color={colors.accent} /></Pressable>
              {canWrite ? (
                <Pressable onPress={() => setChoice(true)} accessibilityRole="button" accessibilityLabel="اتصال بالمدرب" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="call-outline" size={23} color={colors.accent} />
                </Pressable>
              ) : null}
            </View>
          } />
      )}
    />
    <RequestCallSheet visible={request} onClose={() => setRequest(false)} />
    <CallChoiceSheet visible={choice} canCall={me.permissions?.canCall !== false} coachName={me.coach?.name || 'المدرب'} onClose={() => setChoice(false)}
      onCall={(k) => memberCall(k)} onSchedule={() => setRequest(true)} />
    </>
  );
}
