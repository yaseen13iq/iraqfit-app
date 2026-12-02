// محادثة المشترك مع المدرب
import React, { useEffect, useState } from 'react';
import { useSession } from '@/lib/session';
import { usePresence, presenceText } from '@/lib/presence';
import { memberCall, memberCallConfirm } from '@/lib/startCall';
import { CallChoiceSheet } from '@/components/CallChoiceSheet';
import { Pressable, View } from 'react-native';
import { SafeAreaView } from 'react-native-screens/experimental';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ChatView, ChatHeader } from '@/components/chat';
import { RequestCallSheet } from '@/components/RequestCallSheet';
import { Avatar } from '@/components/ui';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { useFeatures, visible as fVisible, allow } from '@/lib/features';

export default function MemberChat() {
  useTheme();
  const { me, refresh } = useSession();
  const [request, setRequest] = useState(false);
  const [choice, setChoice] = useState(false);
  const presence = usePresence('/presence');
  const feature = useFeatures();
  const calls = feature('calls'), appts = feature('appointments');
  const showCallBtn = fVisible(calls) || fVisible(appts);
  const online = !!presence?.online;
  useEffect(() => { refresh(); }, [refresh]);
  if (!me) return null;
  const st = me.subscription?.state;
  const canWrite = st === 'active';
  return (
    <SafeAreaView edges={{ bottom: true }} style={{ flex: 1, backgroundColor: colors.bg }}>
    <ChatView
      inTabs
      mode="member"
      memberId={me.id}
      pinnedLabel={tr('مثبّت من المدرب')}
      disabled={!canWrite}
      disabledText={st === 'paused' ? tr('اشتراكك موقوف مؤقتاً. يمكنك قراءة الرسائل، وستعود الكتابة بعد التفعيل.') : tr('انتهى اشتراكك. يمكنك قراءة المحادثة، وللتجديد تواصل مع المدرب.')}
      onCallBack={canWrite && me.permissions?.canCall !== false && calls.on ? (k) => memberCallConfirm(k, me.coach?.name || tr('المدرب')) : undefined}
      header={({ openSearch, typing }) => (
        <ChatHeader onPressTitle={() => router.push('/coach-profile')} badges={me.coach?.badges} title={me.coach?.name || tr('المدرب')} subtitle={presenceText(presence, typing) || tr('المدرب')} subtitleColor={typing || online ? colors.success : colors.muted}
          avatar={<Avatar name={me.coach?.name} uri={me.coach?.avatarUrl} size={40} bg={colors.accent} color="#fff" online={online} />}
          right={
            <View style={{ flexDirection: 'row' }}>
              <Pressable onPress={openSearch} accessibilityRole="button" accessibilityLabel={tr('بحث في المحادثة')} style={{ width: 42, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="search" size={22} color={colors.accent} /></Pressable>
              {canWrite && showCallBtn ? (
                <Pressable onPress={() => (calls.on || appts.on ? setChoice(true) : allow(calls))} accessibilityRole="button" accessibilityLabel={tr('اتصال بالمدرب')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="call-outline" size={23} color={colors.accent} />
                </Pressable>
              ) : null}
            </View>
          } />
      )}
    />
    <RequestCallSheet visible={request} onClose={() => setRequest(false)} />
    <CallChoiceSheet visible={choice} canCall={me.permissions?.canCall !== false && calls.on} canSchedule={appts.on} coachName={me.coach?.name || tr('المدرب')} onClose={() => setChoice(false)}
      onCall={(k) => memberCall(k)} onSchedule={() => allow(appts) && setRequest(true)} />
    </SafeAreaView>
  );
}
