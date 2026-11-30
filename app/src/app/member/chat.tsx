// محادثة المشترك مع المدرب
import React, { useEffect, useState } from 'react';
import { useSession } from '@/lib/session';
import { realtime } from '@/lib/realtime';
import { ChatView, ChatHeader } from '@/components/chat';
import { Avatar } from '@/components/ui';
import { colors } from '@/lib/theme';

export default function MemberChat() {
  const { me, refresh } = useSession();
  const [presence, setPresence] = useState<boolean | null>(null);
  const online = presence ?? !!me?.coach?.online;
  useEffect(() => realtime.on((ev) => { if (ev.type === 'presence' && ev.userId === 'coach') setPresence(!!ev.online); }), []);
  useEffect(() => { refresh(); }, [refresh]);
  if (!me) return null;
  const st = me.subscription?.state;
  const canWrite = st === 'active';
  return (
    <ChatView
      mode="member"
      memberId={me.id}
      pinnedLabel="مثبّت من المدرب"
      disabled={!canWrite}
      disabledText={st === 'paused' ? 'اشتراكك موقوف مؤقتاً. تقدر تقرأ الرسائل، والكتابة ترجع بعد التفعيل.' : 'انتهى اشتراكك. تقدر تقرأ المحادثة، وللتجديد تواصل مع المدرب.'}
      header={<ChatHeader title={me.coach?.name || 'المدرب'} subtitle={online ? 'متصل الآن' : 'المدرب'} subtitleColor={online ? colors.success : colors.muted} avatar={<Avatar name={me.coach?.name} size={40} bg={colors.accent} color="#fff" online={online} />} />}
    />
  );
}
