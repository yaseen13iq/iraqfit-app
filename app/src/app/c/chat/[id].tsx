// محادثة المدرب مع مشترك
import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { ChatView, ChatHeader } from '@/components/chat';
import { SavedReplies } from '@/components/SavedReplies';
import { Avatar } from '@/components/ui';
import { api, type Call } from '@/lib/api';
import { confirm, notice } from '@/lib/confirm';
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

  const call = async (kind: 'audio' | 'video') => {
    try {
      const c = await api<Call>(`/coach/members/${id}/calls`, { method: 'POST', body: { kind } });
      router.push({ pathname: '/call/[id]', params: { id: c.id, kind, name: title } });
    } catch (e: any) { notice('ما صار الاتصال', e.message); }
  };

  return (
    <ChatView
      mode="coach"
      memberId={String(id)}
      header={
        <ChatHeader title={title} subtitle={subtitle} subtitleColor={subColor} onBack={() => (router.canGoBack() ? router.back() : router.replace('/coach'))}
          onPressTitle={() => router.push({ pathname: '/c/member/[id]', params: { id: String(id) } })}
          avatar={<Avatar name={title} size={40} online={member?.online} />}
          right={
            <View style={{ flexDirection: 'row' }}>
              <Pressable onPress={() => call('audio')} accessibilityLabel="مكالمة صوتية" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="call-outline" size={23} color={colors.accent} /></Pressable>
              <Pressable onPress={() => call('video')} accessibilityLabel="مكالمة فيديو" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="videocam-outline" size={25} color={colors.accent} /></Pressable>
            </View>
          } />
      }
      pinnedLabel="مثبّت للمشترك"
      extraActions={(m, { setPinned, markDeleted }) => [
        { label: 'تثبيت للمشترك', run: async () => { try { await api(`/coach/members/${id}/pin`, { method: 'POST', body: { messageId: m.id } }); setPinned(m.id); } catch (e: any) { notice('ما انثبتت', e.message); } } },
        { label: 'إلغاء التثبيت', run: async () => { await api(`/coach/members/${id}/pin`, { method: 'POST', body: { messageId: null } }).catch(() => {}); setPinned(null); } },
        ...(m.fromCoach && !m.deleted ? [{ label: 'حذف الرسالة', danger: true, run: async () => {
          if (await confirm('حذف الرسالة', 'تنحذف عند المشترك أيضاً.', 'حذف', true)) api(`/coach/messages/${m.id}`, { method: 'DELETE' }).then(() => markDeleted(m.id)).catch((e) => notice('ما انحذفت', e.message));
        } }] : [])
      ]}
      savedReplies={({ upsert }) => <SavedReplies memberId={String(id)} upsert={upsert} />}
    />
  );
}
