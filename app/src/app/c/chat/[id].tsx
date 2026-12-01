// محادثة المدرب مع مشترك
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ChatView, ChatHeader } from '@/components/chat';
import { SavedReplies } from '@/components/SavedReplies';
import { Avatar } from '@/components/ui';
import { api } from '@/lib/api';
import { startCall } from '@/lib/startCall';
import { notice } from '@/lib/confirm';
import { colors, arNum } from '@/lib/theme';

export default function CoachChat() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const [member, setMember] = useState<any>(null);
  const load = useCallback(() => { api(`/coach/members/${id}`).then(setMember).catch(() => {}); }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const title = member?.name || String(name || '');
  const sub = member?.subscription;
  const subtitle = member?.online ? 'متصل الآن'
    : !sub ? '' : sub.state === 'active' ? `باقي ${arNum(sub.daysLeft)} يوم · ${sub.planLabel}` : sub.state === 'expired' ? 'الاشتراك منتهي' : sub.state === 'paused' ? 'الاشتراك موقوف' : 'اشتراك قادم';
  const subColor = member?.online ? colors.success : sub?.state === 'expired' ? colors.danger : sub?.state === 'active' && sub.daysLeft <= 7 ? colors.warn : colors.muted;

  const call = (kind: 'audio' | 'video') => startCall(String(id), title, kind);

  return (
    <ChatView
      mode="coach"
      memberId={String(id)}
      onCallBack={call}
      header={({ openSearch }) => (
        <ChatHeader title={title} subtitle={subtitle} subtitleColor={subColor} onBack={() => (router.canGoBack() ? router.back() : router.replace('/coach'))}
          onPressTitle={() => router.push({ pathname: '/c/member/[id]', params: { id: String(id) } })}
          avatar={<Avatar name={title} uri={member?.avatarUrl} size={40} online={member?.online} />}
          right={
            <View style={{ flexDirection: 'row' }}>
              <Pressable onPress={openSearch} accessibilityRole="button" accessibilityLabel="بحث بالمحادثة" style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="search" size={22} color={colors.accent} /></Pressable>
              <Pressable onPress={() => call('audio')} accessibilityRole="button" accessibilityLabel="مكالمة صوتية" style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="call-outline" size={23} color={colors.accent} /></Pressable>
              <Pressable onPress={() => call('video')} accessibilityRole="button" accessibilityLabel="مكالمة فيديو" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="videocam-outline" size={25} color={colors.accent} /></Pressable>
            </View>
          } />
      )}
      pinnedLabel="مثبّت للمشترك"
      extraActions={(m, { setPinned }) => [
        { label: 'تثبيت للمشترك', run: async () => { try { await api(`/coach/members/${id}/pin`, { method: 'POST', body: { messageId: m.id } }); setPinned(m.id); } catch (e: any) { notice('ما انثبتت', e.message); } } },
        { label: 'إلغاء التثبيت', run: async () => { await api(`/coach/members/${id}/pin`, { method: 'POST', body: { messageId: null } }).catch(() => {}); setPinned(null); } }

      ]}
      savedReplies={({ upsert }) => <SavedReplies memberId={String(id)} upsert={upsert} />}
    />
  );
}
