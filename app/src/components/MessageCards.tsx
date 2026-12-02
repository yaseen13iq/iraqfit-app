// بطاقات الرسائل الخاصة: المكالمات، المواعيد، الموقع، التمرين، الاستبيان، الوزن
import React from 'react';
import { ActionSheetIOS, Linking, Platform, Pressable, View } from 'react-native';
import { mapApps } from '@/lib/maps';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { T } from './ui';
import type { Message } from '@/lib/api';
import { colors, radius, fmtTime, fmtDuration, arNum } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export function kindLabel(m: Message) {
  if (m.deleted) return tr('رسالة محذوفة');
  switch (m.kind) {
    case 'text': return m.media?.sticker ? tr('ملصق') + ' ' + tr(m.body) : m.body;
    case 'image': return tr('صورة');
    case 'audio': return tr('رسالة صوتية');
    case 'video': return tr('فيديو');
    case 'file': return tr('ملف: ') + (m.body || m.media?.name || '');
    case 'location': return tr('الموقع') + (m.body ? ': ' + m.body : '');
    case 'exercise': return tr('تمرين: ') + m.body;
    case 'survey': return tr('استبيان: ') + m.body;
    case 'checkin': return tr('تسجيل قياسات: ') + m.body;
    case 'sticker': return tr('ملصق');
    default: return m.body;
  }
}

const n1 = (v?: number | null) => (v === null || v === undefined ? '' : arNum(String(v)).replace('.', '.'));

export function CallPill({ m, onCallBack }: { m: Message; onCallBack?: (kind: 'audio' | 'video') => void }) {
  useTheme();
  const st = m.media?.status;
  const missed = st === 'missed' || st === 'declined';
  const video = (m.media?.kind || (m.body.includes('فيديو') ? 'video' : 'audio')) === 'video';
  return (
    <Pressable onPress={onCallBack ? () => onCallBack(video ? 'video' : 'audio') : undefined} disabled={!onCallBack} accessibilityRole={onCallBack ? 'button' : undefined}
      style={{ alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.card, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 6, marginVertical: 6, borderWidth: 1, borderColor: colors.line }}>
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: missed ? colors.dangerSoft : colors.successSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={video ? (missed ? 'videocam-off' : 'videocam') : missed ? 'call' : 'call'} size={14} color={missed ? colors.danger : colors.success} />
      </View>
      <T w="medium" size={13} color={missed ? colors.danger : colors.text}>{m.body}</T>
      <T size={12} color={colors.faint}>{fmtTime(m.createdAt)}</T>
      {onCallBack ? <T w="semibold" size={12} color={colors.accent}>{tr('اتصال')}</T> : null}
    </Pressable>
  );
}

export function SystemCard({ m }: { m: Message }) {
  useTheme();
  const isAppt = m.body.startsWith('📅');
  return (
    <View style={{ alignSelf: 'center', maxWidth: '88%', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: isAppt ? colors.accentSoft : colors.card, borderRadius: 16, paddingHorizontal: 14, paddingVertical: 10, marginVertical: 6 }}>
      {isAppt ? <Ionicons name="calendar" size={18} color={colors.accent} /> : <Ionicons name="information-circle-outline" size={18} color={colors.muted} />}
      <View style={{ flexShrink: 1 }}>
        <T w={isAppt ? 'semibold' : 'regular'} size={14} color={isAppt ? colors.accent : colors.muted}>{m.body.replace(/^📅\s*/, '')}</T>
        <T size={11} color={colors.faint}>{fmtTime(m.createdAt)}</T>
      </View>
    </View>
  );
}

// فتح الموقع: الآيفون يخيّرك بين خرائط آبل و Google Maps و Waze، والأندرويد يعرض كل تطبيقات الخرائط
export async function openMaps(lat: number, lng: number, label?: string) {
  const apps = await mapApps(lat, lng, label);
  const web = `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
  if (Platform.OS === 'ios' && apps.length > 1) {
    ActionSheetIOS.showActionSheetWithOptions(
      { title: label || tr('فتح الموقع'), message: tr('اختر تطبيق الخرائط'), options: [...apps.map((a) => a.label), tr('إلغاء')], cancelButtonIndex: apps.length },
      (i) => { if (i < apps.length) Linking.openURL(apps[i].url).catch(() => Linking.openURL(web)); }
    );
    return;
  }
  Linking.openURL(apps[0] ? apps[0].url : web).catch(() => Linking.openURL(web).catch(() => {}));
}

export function LocationCard({ m, mine }: { m: Message; mine: boolean }) {
  useTheme();
  const lat = m.media?.lat || 0, lng = m.media?.lng || 0;
  return (
    <Pressable onPress={() => openMaps(lat, lng, m.media?.label)} accessibilityRole="button" accessibilityLabel={tr('فتح الموقع بالخرائط')} style={{ width: 230, gap: 8 }}>
      <View style={{ height: 120, borderRadius: 14, overflow: 'hidden', backgroundColor: mine ? 'rgba(255,255,255,0.18)' : colors.placeholder }}>
        {/* شكل خريطة مبسّط */}
        {[0.2, 0.45, 0.72].map((y, i) => <View key={'h' + i} style={{ position: 'absolute', left: 0, right: 0, top: `${y * 100}%`, height: i === 1 ? 7 : 3, backgroundColor: mine ? 'rgba(255,255,255,0.35)' : colors.card }} />)}
        {[0.3, 0.62].map((x, i) => <View key={'v' + i} style={{ position: 'absolute', top: 0, bottom: 0, left: `${x * 100}%`, width: i === 0 ? 6 : 3, backgroundColor: mine ? 'rgba(255,255,255,0.35)' : colors.card }} />)}
        <View style={{ position: 'absolute', left: '50%', top: '50%', marginLeft: -16, marginTop: -30 }}>
          <Ionicons name="location" size={34} color={mine ? '#fff' : colors.danger} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Ionicons name="navigate" size={14} color={mine ? '#fff' : colors.accent} />
        <T w="semibold" size={14} color={mine ? '#fff' : colors.text} numberOfLines={1} style={{ flex: 1 }}>{m.media?.label || tr('موقعي')}</T>
        <T size={12} color={mine ? '#E0E0FF' : colors.accent}>{tr('فتح بالخرائط')}</T>
      </View>
    </Pressable>
  );
}

export function ExerciseCard({ m, mine }: { m: Message; mine: boolean }) {
  useTheme();
  const id = m.media?.exerciseId;
  return (
    <Pressable onPress={() => id && router.push({ pathname: '/exercise/[id]', params: { id } })} accessibilityRole="button" accessibilityLabel={tr('فتح تمرين {0}', m.body)}
      style={{ width: 240, borderRadius: 16, overflow: 'hidden', backgroundColor: mine ? 'rgba(255,255,255,0.14)' : colors.card }}>
      <View style={{ height: 110, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
        {m.media?.coverUrl ? <Image source={{ uri: m.media.coverUrl }} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" /> : null}
        <View style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: 'rgba(255,255,255,0.92)', alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="play" size={22} color={colors.ink} />
        </View>
      </View>
      <View style={{ padding: 10, gap: 2 }}>
        <T w="bold" size={15} color={mine ? '#fff' : colors.text} numberOfLines={1}>{m.body}</T>
        <T size={12} color={mine ? '#E0E0FF' : colors.muted}>{[m.media?.muscle && tr(m.media.muscle), m.media?.sets].filter(Boolean).join(' · ')}</T>
      </View>
    </Pressable>
  );
}

export function SurveyCard({ m, mine }: { m: Message; mine: boolean }) {
  useTheme();
  const id = m.media?.surveyId;
  return (
    <Pressable onPress={() => id && router.push({ pathname: '/survey/[id]', params: { id } })} accessibilityRole="button"
      style={{ width: 240, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: mine ? 'rgba(255,255,255,0.2)' : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="clipboard" size={20} color={mine ? '#fff' : colors.accent} />
        </View>
        <View style={{ flex: 1 }}>
          <T size={12} color={mine ? '#E0E0FF' : colors.muted}>{tr('استبيان · {0} أسئلة', arNum(m.media?.questions || 0))}</T>
          <T w="bold" size={15} color={mine ? '#fff' : colors.text} numberOfLines={2}>{m.body}</T>
        </View>
      </View>
      <View style={{ height: 38, borderRadius: 12, backgroundColor: mine ? 'rgba(255,255,255,0.2)' : colors.ink, alignItems: 'center', justifyContent: 'center' }}>
        <T w="semibold" size={14} color="#fff">{mine ? tr('عرض النتائج') : tr('جاوب الاستبيان')}</T>
      </View>
    </Pressable>
  );
}

export function CheckinCard({ m, mine }: { m: Message; mine: boolean }) {
  useTheme();
  const d = m.media || {};
  const diff = d.weight !== null && d.weight !== undefined && d.prevWeight !== null && d.prevWeight !== undefined ? Math.round((d.weight - d.prevWeight) * 10) / 10 : null;
  const rows: [string, number | null | undefined][] = [[tr('الخصر'), d.waist], [tr('الصدر'), d.chest], [tr('الورك'), d.hips], [tr('الذراع'), d.arm], [tr('الفخذ'), d.thigh], [tr('الدهون%'), d.bodyFat]];
  const fg = mine ? '#fff' : colors.text;
  const sub = mine ? '#E0E0FF' : colors.muted;
  return (
    <View style={{ width: 230, gap: 8 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <Ionicons name="scale-outline" size={18} color={mine ? '#fff' : colors.accent} />
        <T w="semibold" size={13} color={sub}>{tr('تسجيل الوزن والقياسات')}</T>
      </View>
      {d.weight !== null && d.weight !== undefined ? (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <T w="bold" size={30} color={fg} style={{ lineHeight: 40 }}>{n1(d.weight)}</T>
          <T size={14} color={sub}>{tr('كغم')}</T>
          {diff !== null && diff !== 0 ? (
            <View style={{ backgroundColor: diff < 0 ? (mine ? 'rgba(74,222,128,0.25)' : colors.successSoft) : (mine ? 'rgba(251,191,36,0.25)' : colors.warnSoft), borderRadius: 999, paddingHorizontal: 8 }}>
              <T w="semibold" size={12} color={mine ? '#fff' : diff < 0 ? colors.success : colors.warn}>{diff < 0 ? '↓' : '↑'} {n1(Math.abs(diff))}</T>
            </View>
          ) : null}
        </View>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {rows.filter(([, v]) => v !== null && v !== undefined).map(([l, v]) => (
          <View key={l} style={{ backgroundColor: mine ? 'rgba(255,255,255,0.15)' : colors.card, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 }}>
            <T size={12} color={fg}>{l} {n1(v)}</T>
          </View>
        ))}
      </View>
      {d.note ? <T size={13} color={sub}>{d.note}</T> : null}
    </View>
  );
}

export { fmtDuration };
