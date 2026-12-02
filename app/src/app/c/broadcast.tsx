// رسالة جماعية ومجدولة: تصل لكل مشترك داخل محادثته الخاصة
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { useAudioRecorder, useAudioRecorderState, RecordingPresets, AudioModule, setAudioModeAsync } from 'expo-audio';
import { BackLink } from '@/components/BackLink';
import { T, Card, Button, inputStyle } from '@/components/ui';
import { api, uploadFile, type InboxItem } from '@/lib/api';
import { confirm, notice } from '@/lib/confirm';
import { colors, arNum, fmtDate, fmtTime, fmtDuration } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr, weekdays } from '@/lib/i18n';


type Audience = { type: 'all' | 'tags' | 'expiring'; tags: string[] };
type Attach = { kind: 'image' | 'video' | 'audio' | 'file'; uri: string; type: string; name?: string; duration?: number };
const fmtMinute = (m: number) => fmtTime(Date.UTC(2026, 0, 1, Math.floor(m / 60), m % 60) - 3 * 3600000);

export default function Broadcast() {
  useTheme();
  const insets = useSafeAreaInsets();
  const [members, setMembers] = useState<InboxItem[]>([]);
  const [list, setList] = useState<any[]>([]);
  const [aud, setAud] = useState<Audience>({ type: 'all', tags: [] });
  const [count, setCount] = useState<number | null>(null);
  const [body, setBody] = useState('');
  const [attach, setAttach] = useState<Attach | null>(null);
  const [repeat, setRepeat] = useState(false);
  const [weekday, setWeekday] = useState(5);
  const [minute, setMinute] = useState(8 * 60);
  const [remind, setRemind] = useState(false);
  const [busy, setBusy] = useState(false);
  const recorder = useAudioRecorder({ ...RecordingPresets.HIGH_QUALITY, numberOfChannels: 1, bitRate: 64000 });
  const rec = useAudioRecorderState(recorder, 250);
  const [recording, setRecording] = useState(false);

  const load = useCallback(() => {
    api<any>('/coach/inbox').then((r) => setMembers(r.items)).catch(() => {});
    api<any>('/coach/broadcasts').then((r) => setList(r.items.filter((b: any) => b.active))).catch(() => {});
  }, []);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  const active = useMemo(() => members.filter((m) => m.subscription?.state === 'active'), [members]);
  const tagCounts = useMemo(() => {
    const map = new Map<string, number>();
    active.forEach((m) => m.tags.forEach((t) => map.set(t, (map.get(t) || 0) + 1)));
    return [...map.entries()].sort((a, b) => b[1] - a[1]);
  }, [active]);
  const expiring = active.filter((m) => (m.subscription?.daysLeft ?? 99) <= 7).length;

  useEffect(() => {
    const t = setTimeout(() => api<{ count: number }>('/coach/broadcasts/preview', { method: 'POST', body: { audience: aud } }).then((r) => setCount(r.count)).catch(() => {}), 250);
    return () => clearTimeout(t);
  }, [aud]);

  const pickImage = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], quality: 0.7 });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    setAttach({ kind: a.type === 'video' ? 'video' : 'image', uri: a.uri, type: a.mimeType || (a.type === 'video' ? 'video/mp4' : 'image/jpeg') });
  };
  const pickFile = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: 'application/pdf', copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.length) return;
    setAttach({ kind: 'file', uri: r.assets[0].uri, type: 'application/pdf', name: r.assets[0].name });
    if (!body) setBody(r.assets[0].name.replace(/\.pdf$/i, ''));
  };
  const toggleRec = async () => {
    if (recording) {
      const dur = (rec.durationMillis || 0) / 1000;
      await recorder.stop();
      setRecording(false);
      if (recorder.uri && dur > 0.6) setAttach({ kind: 'audio', uri: recorder.uri, type: Platform.OS === 'web' ? 'audio/webm' : 'audio/mp4', duration: dur });
      return;
    }
    const p = await AudioModule.requestRecordingPermissionsAsync();
    if (!p.granted) { notice(tr('الصلاحية مطلوبة'), tr('فعّل المايكروفون من الإعدادات')); return; }
    await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
    await recorder.prepareToRecordAsync();
    recorder.record();
    setRecording(true);
  };

  const send = async () => {
    if (!body.trim() && !attach) return;
    const target = count ?? 0;
    if (!repeat && !(await confirm(tr('إرسال الرسالة الجماعية'), tr('ستصل إلى {0} مشترك، كلٌّ في محادثته الخاصة.', arNum(target)), tr('إرسال')))) return;
    setBusy(true);
    try {
      let mediaKey: string | undefined;
      if (attach) mediaKey = (await uploadFile('/coach/broadcasts/media', attach.uri, attach.type, attach.name)).key;
      const r = await api<any>('/coach/broadcasts', {
        method: 'POST',
        body: { audience: aud, kind: attach ? attach.kind : 'text', body: body.trim(), mediaKey, repeat: repeat ? { weekday, minute } : null, remindAfterHours: remind ? 24 : null }
      });
      setBody(''); setAttach(null);
      notice(r.sent !== null ? tr('تم الإرسال إلى {0} مشترك', arNum(r.sent)) : tr('تمت الجدولة'), r.broadcast.nextAt ? tr('الإرسال القادم: {0} {1}', weekdays()[weekday], fmtMinute(minute)) : undefined);
      load();
    } catch (e: any) { notice(tr('تعذّر الإرسال'), e.message); } finally { setBusy(false); }
  };

  const groups: [string, string, number, Audience][] = [
    ['all', tr('الكل'), active.length, { type: 'all', tags: [] }],
    ...tagCounts.map(([t, n]) => ['tag:' + t, t, n, { type: 'tags', tags: [t] }] as [string, string, number, Audience]),
    ['expiring', tr('ينتهي قريباً'), expiring, { type: 'expiring', tags: [] }]
  ];
  const isOn = (a: Audience) => a.type === aud.type && (a.type !== 'tags' || aud.tags.includes(a.tags[0]));
  const toggleGroup = (a: Audience) => {
    if (a.type !== 'tags') return setAud(a);
    const tags = aud.type === 'tags' ? (aud.tags.includes(a.tags[0]) ? aud.tags.filter((t) => t !== a.tags[0]) : [...aud.tags, a.tags[0]]) : a.tags;
    setAud(tags.length ? { type: 'tags', tags } : { type: 'all', tags: [] });
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 14, paddingHorizontal: 18, paddingBottom: 30, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View>
          <BackLink label={tr('المزيد')} fallback="/coach/more" />
          <T w="bold" size={32} style={{ lineHeight: 44 }}>{tr('رسالة جماعية')}</T>
        </View>

        <Card style={{ gap: 10 }}>
          <T w="semibold" size={14} color={colors.muted}>{tr('إلى')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {groups.map(([k, l, n, a]) => {
              const on = isOn(a);
              return (
                <Pressable key={k} onPress={() => toggleGroup(a)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}
                  style={{ height: 36, paddingHorizontal: 14, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: on ? colors.accent : colors.bg }}>
                  <T w="semibold" size={14} color={on ? '#fff' : colors.text2}>{l}</T>
                  <T w="medium" size={13} color={on ? '#E0E0FF' : colors.faint}>{arNum(n)}</T>
                </Pressable>
              );
            })}
          </View>
          <T size={12} color={colors.faint}>{tr('تصل إلى كل مشترك فعّال داخل محادثته الخاصة معك، ولا يرى بقية المشتركين.')}</T>
        </Card>

        <Card style={{ gap: 10 }}>
          <T w="semibold" size={14} color={colors.muted}>{tr('الرسالة')}</T>
          <TextInput value={body} onChangeText={setBody} multiline placeholder={tr('مثال: صباح الخير يا أبطال، اليوم موعد التقرير. أرسلوا الوزن صباحاً قبل الأكل وثلاث صور.')} placeholderTextColor={colors.faint}
            style={[inputStyle, { minHeight: 110, textAlignVertical: 'top', backgroundColor: colors.bg, borderRadius: 14, padding: 12 }]} />
          {attach ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.accentSoft, borderRadius: 14, padding: 10 }}>
              <Ionicons name={attach.kind === 'audio' ? 'mic' : attach.kind === 'file' ? 'document-text' : attach.kind === 'video' ? 'videocam' : 'image'} size={20} color={colors.accent} />
              <T w="medium" size={14} color={colors.accent} style={{ flex: 1 }} numberOfLines={1}>
                {attach.kind === 'audio' ? tr('رسالة صوتية {0}', fmtDuration(attach.duration || 0)) : attach.kind === 'file' ? attach.name : attach.kind === 'video' ? tr('فيديو') : tr('صورة')}
              </T>
              <Pressable onPress={() => setAttach(null)} hitSlop={8} accessibilityLabel={tr('إزالة المرفق')}><Ionicons name="close-circle" size={20} color={colors.accent} /></Pressable>
            </View>
          ) : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[
              [recording ? 'stop-circle' : 'mic-outline', recording ? fmtDuration((rec.durationMillis || 0) / 1000) : tr('رسالة صوتية'), toggleRec, recording],
              ['image-outline', tr('صورة'), pickImage, false],
              ['document-outline', tr('ملف'), pickFile, false]
            ].map(([icon, label, fn, hot]: any) => (
              <Pressable key={icon} onPress={fn} style={{ flex: 1, height: 42, borderRadius: 12, backgroundColor: hot ? colors.dangerSoft : colors.bg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                <Ionicons name={icon} size={18} color={hot ? colors.danger : colors.text} />
                <T w="semibold" size={13} color={hot ? colors.danger : colors.text}>{label}</T>
              </Pressable>
            ))}
          </View>
        </Card>

        <Card style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <T w="semibold" size={15}>{tr('تكرار تلقائي')}</T>
              <T size={13} color={colors.muted}>{repeat ? tr('كل {0} · {1}', weekdays()[weekday], fmtMinute(minute)) : tr('تُرسل مرة واحدة الآن')}</T>
            </View>
            <Switch value={repeat} onValueChange={setRepeat} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" />
          </View>
          {repeat ? (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
                {weekdays().map((d, i) => (
                  <Pressable key={d} onPress={() => setWeekday(i)} style={{ height: 36, paddingHorizontal: 12, borderRadius: 10, justifyContent: 'center', backgroundColor: weekday === i ? colors.strong : colors.bg }}>
                    <T w="semibold" size={13} color={weekday === i ? colors.onStrong : colors.text}>{d}</T>
                  </Pressable>
                ))}
              </ScrollView>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Pressable onPress={() => setMinute((m) => (m + 1440 - 30) % 1440)} style={{ width: 44, height: 40, borderRadius: 12, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={tr('أبكر بنصف ساعة')}><Ionicons name="remove" size={20} color={colors.text} /></Pressable>
                <T w="bold" size={20} style={{ flex: 1, textAlign: 'center' }}>{fmtMinute(minute)}</T>
                <Pressable onPress={() => setMinute((m) => (m + 30) % 1440)} style={{ width: 44, height: 40, borderRadius: 12, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel={tr('أخّر بنصف ساعة')}><Ionicons name="add" size={20} color={colors.text} /></Pressable>
              </View>
            </>
          ) : null}
          <View style={{ height: 1, backgroundColor: colors.line }} />
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <View style={{ flex: 1 }}>
              <T w="semibold" size={15}>{tr('تذكير من لم يرد')}</T>
              <T size={13} color={colors.muted}>{tr('بعد 24 ساعة، فقط لمن لم يرد')}</T>
            </View>
            <Switch value={remind} onValueChange={setRemind} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" />
          </View>
        </Card>

        <Button title={recording ? tr('أوقف التسجيل أولاً') : tr('{0} لـ {1} مشترك', repeat ? tr('جدولة') : tr('إرسال'), count === null ? '…' : arNum(count))} onPress={send} loading={busy}
          disabled={recording || (!body.trim() && !attach) || count === 0} style={{ height: 58 }} />

        {list.length ? (
          <View style={{ gap: 10, marginTop: 6 }}>
            <T w="semibold" size={18}>{tr('المجدولة')}</T>
            {list.map((b) => (
              <Card key={b.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={b.repeat ? 'repeat' : 'alarm-outline'} size={20} color={colors.accent} />
                </View>
                <View style={{ flex: 1 }}>
                  <T w="semibold" size={15} numberOfLines={1}>{b.body || (b.kind === 'audio' ? tr('رسالة صوتية') : b.kind === 'image' ? tr('صورة') : tr('ملف'))}</T>
                  <T size={12} color={colors.muted}>
                    {b.repeat ? tr('كل {0} · {1}', weekdays()[b.repeat.weekday], fmtMinute(b.repeat.minute)) : b.nextAt ? `${fmtDate(b.nextAt)} ${fmtTime(b.nextAt)}` : tr('بانتظار التذكير')}
                    {b.lastSentAt ? tr(' · آخر إرسال {0}', fmtDate(b.lastSentAt)) : ''}
                  </T>
                </View>
                <Pressable onPress={async () => { if (await confirm(tr('إيقاف الرسالة المجدولة'), tr('لن تُرسل مرة أخرى.'), tr('إيقاف'), true)) { await api(`/coach/broadcasts/${b.id}`, { method: 'DELETE' }).catch(() => {}); load(); } }} hitSlop={8} accessibilityLabel={tr('إيقاف')}>
                  <Ionicons name="trash-outline" size={20} color={colors.danger} />
                </Pressable>
              </Card>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
