// محادثة المدرب مع مشترك
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@/components/Icon';
import { ChatView, ChatHeader } from '@/components/chat';
import { SavedReplies } from '@/components/SavedReplies';
import { Avatar } from '@/components/ui';
import { api } from '@/lib/api';
import { startCall } from '@/lib/startCall';
import { notice } from '@/lib/confirm';
import { colors, arNum } from '@/lib/theme';
import { usePresence, presenceText } from '@/lib/presence';
import { ConvSettingsSheet } from '@/components/ConvSettingsSheet';
import { MadarSheet } from '@/components/MadarSheet';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export default function CoachChat() {
  useTheme();
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const [member, setMember] = useState<any>(null);
  const [settings, setSettings] = useState(false);
  const [chatKey, setChatKey] = useState(0);
  const [madar, setMadar] = useState(false);
  const fillRef = useRef<((t: string) => void) | null>(null);
  const presence = usePresence(`/coach/members/${id}/presence`);
  const load = useCallback(() => { api(`/coach/members/${id}`).then(setMember).catch(() => {}); }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));
  useEffect(() => { const t = setInterval(load, 60000); return () => clearInterval(t); }, [load]);

  const title = member?.name || String(name || '');
  const sub = member?.subscription;
  const pres = presenceText(presence);
  const subtitle = presence?.online ? tr('متصل الآن')
    : pres ? pres
    : !sub ? '' : sub.state === 'active' ? tr('باقي {0} يوم · {1}', arNum(sub.daysLeft), tr(sub.planLabel)) : sub.state === 'expired' ? tr('الاشتراك منتهي') : sub.state === 'paused' ? tr('الاشتراك موقوف') : tr('اشتراك قادم');
  const subColor = presence?.online ? colors.success : sub?.state === 'expired' ? colors.danger : sub?.state === 'active' && sub.daysLeft <= 7 ? colors.warn : colors.muted;

  const call = (kind: 'audio' | 'video') => startCall(String(id), title, kind);

  return (
    <>
    <ChatView
      key={chatKey}
      mode="coach"
      memberId={String(id)}
      fillRef={fillRef}
      onCallBack={call}
      header={({ openSearch, typing }) => (
        <ChatHeader badges={member?.badges} title={title} subtitle={typing ? tr('يكتب الآن…') : subtitle} subtitleColor={typing ? colors.success : subColor} onBack={() => (router.canGoBack() ? router.back() : router.replace('/coach'))}
          onPressTitle={() => router.push({ pathname: '/c/member/[id]', params: { id: String(id) } })}
          avatar={<Avatar name={title} uri={member?.avatarUrl} size={40} online={!!presence?.online} />}
          right={
            <View style={{ flexDirection: 'row' }}>
              <Pressable onPress={() => setMadar(true)} accessibilityRole="button" accessibilityLabel={tr('مدار')} style={{ width: 38, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="sparkles" size={21} color={colors.accent} /></Pressable>
              <Pressable onPress={openSearch} accessibilityRole="button" accessibilityLabel={tr('بحث في المحادثة')} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="search" size={22} color={colors.accent} /></Pressable>
              <Pressable onPress={() => call('audio')} accessibilityRole="button" accessibilityLabel={tr('مكالمة صوتية')} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="call-outline" size={23} color={colors.accent} /></Pressable>
              <Pressable onPress={() => call('video')} accessibilityRole="button" accessibilityLabel={tr('مكالمة فيديو')} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="videocam-outline" size={25} color={colors.accent} /></Pressable>
              <Pressable onPress={() => setSettings(true)} accessibilityRole="button" accessibilityLabel={tr('إعدادات المحادثة')} style={{ width: 36, height: 44, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="ellipsis-vertical" size={20} color={colors.accent} /></Pressable>
            </View>
          } />
      )}
      pinnedLabel={tr('مثبّت للمشترك')}
      extraActions={(m, { setPinned }) => [
        { label: tr('تثبيت للمشترك'), icon: 'mci:pin-outline', run: async () => { try { await api(`/coach/members/${id}/pin`, { method: 'POST', body: { messageId: m.id } }); setPinned(m.id); } catch (e: any) { notice(tr('تعذّر التثبيت'), e.message); } } },
        { label: tr('إلغاء التثبيت'), icon: 'mci:pin-off-outline', run: async () => { await api(`/coach/members/${id}/pin`, { method: 'POST', body: { messageId: null } }).catch(() => {}); setPinned(null); } }

      ]}
      savedReplies={({ upsert }) => <SavedReplies memberId={String(id)} upsert={upsert} />}
    />
    <MadarSheet memberId={String(id)} visible={madar} onClose={() => setMadar(false)} onUse={(t) => fillRef.current?.(t)} />
    <ConvSettingsSheet memberId={String(id)} name={title} visible={settings} onClose={() => setSettings(false)} onCleared={() => setChatKey((k) => k + 1)} />
    </>
  );
}
