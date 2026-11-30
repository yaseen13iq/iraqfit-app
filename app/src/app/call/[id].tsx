// شاشة المكالمة: واردة للمشترك، صادرة للمدرب
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Avatar } from '@/components/ui';
import { api, type Call } from '@/lib/api';
import { realtime } from '@/lib/realtime';
import { useSession } from '@/lib/session';
import { colors, fmtDuration } from '@/lib/theme';

const LABEL: Record<string, string> = {
  ringing: 'يرن…', answered: 'متصل', ended: 'انتهت المكالمة', declined: 'تم الرفض', missed: 'لم يتم الرد', cancelled: 'أُلغيت المكالمة'
};

function RoundBtn({ icon, bg, label, onPress }: { icon: any; bg: string; label: string; onPress: () => void }) {
  return (
    <View style={{ alignItems: 'center', gap: 8 }}>
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label}
        style={({ pressed }) => ({ width: 72, height: 72, borderRadius: 36, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.8 : 1 })}>
        <Ionicons name={icon} size={32} color="#fff" />
      </Pressable>
      <T size={13} color="#A1A1AA">{label}</T>
    </View>
  );
}

export default function CallScreen() {
  const { id, kind: kindParam, name } = useLocalSearchParams<{ id: string; kind?: string; name?: string }>();
  const { me } = useSession();
  const insets = useSafeAreaInsets();
  const [call, setCall] = useState<Call | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const callRef = useRef<Call | null>(null);
  const closing = useRef(false);
  const isCoach = me?.role === 'coach';
  const kind = call?.kind || (kindParam === 'audio' ? 'audio' : 'video');
  const status = call?.status || 'ringing';
  const peer = isCoach ? String(name || 'المشترك') : me?.coach?.name || 'المدرب';

  const close = useCallback((delay = 1200) => {
    if (closing.current) return;
    closing.current = true;
    setTimeout(() => (router.canGoBack() ? router.back() : router.replace(isCoach ? '/coach' : '/member')), delay);
  }, [isCoach]);

  const update = useCallback((c: Call) => { callRef.current = c; setCall(c); }, []);

  useEffect(() => {
    api<Call>(`/calls/${id}`).then((c) => { update(c); if (!['ringing', 'answered'].includes(c.status)) close(1500); }).catch((e) => { setError(e.message); close(2000); });
    const off = realtime.on((ev) => {
      if (ev.type === 'call.update' && ev.call.id === id) {
        update(ev.call);
        if (!['ringing', 'answered'].includes(ev.call.status)) close();
      }
    });
    // كل ثانية: العدّاد، اهتزاز الرنين عند المشترك، وإنهاء الرنين بعد ٤٥ ثانية
    const t = setInterval(() => {
      const c = callRef.current;
      setNow(Date.now());
      if (!c || c.status !== 'ringing') return;
      if (Date.now() - c.createdAt > 46000) {
        update({ ...c, status: 'missed' });
        if (isCoach) api(`/calls/${id}/end`, { method: 'POST' }).catch(() => {});
        close();
      } else if (!isCoach) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      }
    }, 1000);
    return () => { off(); clearInterval(t); };
  }, [id, isCoach, close, update]);

  const act = async (action: 'answer' | 'decline' | 'end') => {
    try {
      const c = await api<Call>(`/calls/${id}/${action}`, { method: 'POST' });
      update(c);
      if (action !== 'answer') close(800);
    } catch (e: any) {
      setError(e.message);
      if (action !== 'answer') close();
    }
  };

  const elapsed = call?.answeredAt && status === 'answered' ? (now - call.answeredAt) / 1000 : 0;

  return (
    <View style={{ flex: 1, backgroundColor: colors.ink, paddingTop: insets.top + 40, paddingBottom: insets.bottom + 40, alignItems: 'center' }}>
      <T w="medium" size={14} color="#A1A1AA">{kind === 'video' ? 'مكالمة فيديو' : 'مكالمة صوتية'} · عراق فيت</T>
      <View style={{ marginTop: 50, alignItems: 'center', gap: 16 }}>
        <View style={{ padding: 10, borderRadius: 80, borderWidth: 2, borderColor: status === 'ringing' ? 'rgba(79,70,229,0.5)' : 'transparent' }}>
          <Avatar name={peer} size={120} bg={colors.accent} color="#fff" />
        </View>
        <T w="bold" size={28} color="#fff">{peer}</T>
        <T size={16} color={status === 'answered' ? colors.online : '#A1A1AA'}>
          {error ? error : status === 'answered' ? fmtDuration(elapsed) : status === 'ringing' ? (isCoach ? 'يرن عند المشترك…' : 'يتصل بك…') : LABEL[status] || status}
        </T>
      </View>

      {status === 'answered' ? (
        <View style={{ marginTop: 40, marginHorizontal: 30, backgroundColor: colors.inkSoft, borderRadius: 18, padding: 16 }}>
          <T size={14} color="#D4D4D8" style={{ textAlign: 'center' }}>
            تم الرد على المكالمة. الصوت والصورة يشتغلون بالنسخة المثبّتة من المتجر بعد تفعيل خدمة المكالمات.
          </T>
        </View>
      ) : null}

      <View style={{ marginTop: 'auto', flexDirection: 'row', gap: 70 }}>
        {!isCoach && status === 'ringing' ? (
          <>
            <RoundBtn icon="close" bg={colors.danger} label="رفض" onPress={() => act('decline')} />
            <RoundBtn icon={kind === 'video' ? 'videocam' : 'call'} bg={colors.success} label="رد" onPress={() => act('answer')} />
          </>
        ) : ['ringing', 'answered'].includes(status) ? (
          <RoundBtn icon="call" bg={colors.danger} label={status === 'ringing' ? 'إلغاء' : 'إنهاء'} onPress={() => act('end')} />
        ) : null}
      </View>
    </View>
  );
}
