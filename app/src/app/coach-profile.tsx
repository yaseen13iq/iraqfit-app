// ملف المدرب: يفتحه المشترك من رأس المحادثة. التعريف، الشارات، الحالة، الاتصال، آخر التحديثات، والوسائط المشتركة
import React, { useCallback, useState } from 'react';
import { Linking, ScrollView, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Image } from 'expo-image';
import { Ionicons } from '@/components/Icon';
import { T, Avatar } from '@/components/ui';
import { Press } from '@/components/Press';
import { BadgeIcon, BADGE_INFO, BadgesSheet } from '@/components/BadgeIcon';
import { MediaViewer, type ViewerItem } from '@/components/chat/MediaViewer';
import { api, type Badge, type Message } from '@/lib/api';
import { usePresence, presenceText } from '@/lib/presence';
import { memberCallConfirm } from '@/lib/startCall';
import { useSession } from '@/lib/session';
import { useFeatures } from '@/lib/features';
import { colors, chev, fmtDate, fmtRelative } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { SkeletonCards } from '@/components/Skeleton';
import { useEnter } from '@/lib/motion';

type Profile = { name: string; title: string; bio: string; instagram: string | null; avatarUrl: string | null; badges: Badge[]; memberSince: number; counts: { media: number; files: number; voice: number }; updates: Message[]; media: Message[] };

function Action({ icon, label, onPress, disabled }: { icon: any; label: string; onPress: () => void; disabled?: boolean }) {
  useTheme();
  return (
    <Press onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label}
      style={{ flex: 1, alignItems: 'center', gap: 6, backgroundColor: colors.card, borderRadius: 18, paddingVertical: 12, opacity: disabled ? 0.45 : 1 }}>
      <Ionicons name={icon} size={23} color={colors.accent} />
      <T w="semibold" size={13} color={colors.accent}>{label}</T>
    </Press>
  );
}

export default function CoachProfile() {
  const en = useEnter();
  useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { me } = useSession();
  const feature = useFeatures();
  const presence = usePresence('/presence');
  const [p, setP] = useState<Profile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [viewer, setViewer] = useState<ViewerItem | null>(null);
  const [badges, setBadges] = useState(false);
  useFocusEffect(useCallback(() => { api<Profile>('/coach-profile').then(setP).catch((e) => setError(e.message)); }, []));
  const canWrite = me?.subscription?.state === 'active';
  const canCall = canWrite && me?.permissions?.canCall !== false && feature('calls').on;
  const tile = Math.floor((Math.min(width, 640) - 40 - 8) / 3);
  const status = presenceText(presence) || tr('المدرب');

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
        <View style={{ backgroundColor: colors.hero, paddingTop: insets.top + 8, paddingBottom: 26, borderBottomLeftRadius: 32, borderBottomRightRadius: 32, alignItems: 'center', gap: 8 }}>
          <View style={{ alignSelf: 'stretch', flexDirection: 'row', paddingHorizontal: 8 }}>
            <Press haptic="select" onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.heroSoft }}>
              <Ionicons name={chev.back} size={24} color="#fff" />
            </Press>
          </View>
          <Animated.View entering={en(FadeIn.duration(200))} style={{ alignItems: 'center', gap: 8 }}>
            <View style={{ padding: 4, borderRadius: 70, backgroundColor: colors.heroLine }}>
              <Avatar name={p?.name || me?.coach?.name} uri={p?.avatarUrl ?? me?.coach?.avatarUrl} size={112} bg={colors.heroSoft} color="#fff" online={!!presence?.online} />
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <T w="bold" size={26} color="#fff">{p?.name || me?.coach?.name || tr('المدرب')}</T>
            </View>
            <T size={14} color={colors.heroMuted}>{p?.title ? tr(p.title) : ''}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.heroSoft, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }}>
              <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: presence?.online ? '#34C759' : colors.heroMuted }} />
              <T size={13} color="#fff">{status}</T>
            </View>
          </Animated.View>
        </View>

        <View style={{ paddingHorizontal: 20, paddingTop: 18, gap: 16 }}>
          <Animated.View entering={en(FadeIn.duration(200))} style={{ flexDirection: 'row', gap: 10 }}>
            <Action icon="chatbubble" label={tr('رسالة')} onPress={() => router.back()} />
            <Action icon="call" label={tr('اتصال')} disabled={!canCall} onPress={() => memberCallConfirm('audio', p?.name || tr('المدرب'))} />
            <Action icon="videocam" label={tr('فيديو')} disabled={!canCall} onPress={() => memberCallConfirm('video', p?.name || tr('المدرب'))} />
          </Animated.View>

          {!p ? (error ? <T color={colors.muted} style={{ textAlign: 'center' }}>{error}</T> : <SkeletonCards />) : (
            <Animated.View entering={en(FadeIn.duration(300))} style={{ gap: 16 }}>
              {p.badges.length ? (
                <Press haptic="select" onPress={() => setBadges(true)} style={{ backgroundColor: colors.card, borderRadius: 20, padding: 14, gap: 10 }}>
                  <T w="semibold" size={13} color={colors.muted}>{tr('الشارات')}</T>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                    {p.badges.map((b, i) => {
                      const info = BADGE_INFO[b.type] || BADGE_INFO.verified;
                      return (
                        <View key={b.type + i} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: info.color + '18', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 6 }}>
                          <BadgeIcon type={b.type} size={18} />
                          <T w="semibold" size={13}>{tr(info.label)}</T>
                        </View>
                      );
                    })}
                  </View>
                </Press>
              ) : null}

              {p.bio ? (
                <View style={{ backgroundColor: colors.card, borderRadius: 20, padding: 16, gap: 6 }}>
                  <T w="semibold" size={13} color={colors.muted}>{tr('نبذة')}</T>
                  <T size={15} style={{ lineHeight: 25 }}>{p.bio}</T>
                </View>
              ) : null}

              <View style={{ backgroundColor: colors.card, borderRadius: 20, paddingVertical: 4, paddingHorizontal: 16 }}>
                <Row icon="calendar-outline" label={tr('تتدرّب معه منذ')} value={fmtDate(p.memberSince, true)} />
                <Row icon="images-outline" label={tr('الصور والفيديو')} value={String(p.counts.media)} onPress={() => router.push('/files')} />
                <Row icon="document-text-outline" label={tr('الملفات')} value={String(p.counts.files)} onPress={() => router.push('/files')} />
                {p.instagram ? <Row icon="logo-instagram" label={tr('إنستغرام')} value={'@' + p.instagram} onPress={() => Linking.openURL('https://instagram.com/' + p.instagram).catch(() => {})} last /> : <Row icon="mic-outline" label={tr('الرسائل الصوتية')} value={String(p.counts.voice)} last />}
              </View>

              {p.media.length ? (
                <View style={{ gap: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <T w="bold" size={18} style={{ flex: 1 }}>{tr('الوسائط المشتركة')}</T>
                    <Press haptic="select" onPress={() => router.push('/files')}><T w="semibold" size={14} color={colors.accent}>{tr('عرض الكل')}</T></Press>
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4 }}>
                    {p.media.slice(0, 9).map((m) => (
                      <Press key={m.id} scale={0.97} haptic={false} onPress={() => m.mediaUrl && setViewer({ url: m.mediaUrl, type: m.kind as 'image' | 'video', mime: m.media?.type, poster: m.media?.coverUrl })}
                        style={{ width: tile, height: tile, borderRadius: 12, overflow: 'hidden', backgroundColor: colors.field }}>
                        {m.kind === 'image' && m.mediaUrl ? <Image source={{ uri: m.mediaUrl }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} /> : (
                          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink }}><Ionicons name="play" size={26} color="#fff" /></View>
                        )}
                      </Press>
                    ))}
                  </View>
                </View>
              ) : null}

              <View style={{ gap: 10 }}>
                <T w="bold" size={18}>{tr('آخر التحديثات')}</T>
                {p.updates.length ? p.updates.map((u) => (
                  <View key={u.id} style={{ backgroundColor: colors.card, borderRadius: 18, padding: 14, gap: 6 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={{ width: 28, height: 28, borderRadius: 9, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="megaphone" size={15} color={colors.accent} /></View>
                      <T size={12} color={colors.muted} style={{ flex: 1 }}>{fmtRelative(u.createdAt)}</T>
                    </View>
                    {u.body ? <T size={15} style={{ lineHeight: 24 }}>{u.body}</T> : null}
                    {u.kind === 'image' && u.mediaUrl ? (
                      <Press haptic={false} scale={0.98} onPress={() => setViewer({ url: u.mediaUrl!, type: 'image', mime: u.media?.type })}>
                        <Image source={{ uri: u.mediaUrl }} style={{ width: '100%', height: 200, borderRadius: 14 }} contentFit="cover" />
                      </Press>
                    ) : null}
                  </View>
                )) : (
                  <View style={{ backgroundColor: colors.card, borderRadius: 18, padding: 18, alignItems: 'center', gap: 6 }}>
                    <Ionicons name="megaphone-outline" size={26} color={colors.faint} />
                    <T size={14} color={colors.muted} style={{ textAlign: 'center' }}>{tr('لا توجد تحديثات بعد. ستظهر هنا الإعلانات التي يرسلها المدرب لجميع المشتركين.')}</T>
                  </View>
                )}
              </View>
            </Animated.View>
          )}
        </View>
      </ScrollView>
      {viewer ? <MediaViewer item={viewer} canSave={me?.permissions?.canSaveMedia !== false} onClose={() => setViewer(null)} /> : null}
      {badges && p ? <BadgesSheet badges={p.badges} onClose={() => setBadges(false)} /> : null}
    </View>
  );
}

function Row({ icon, label, value, onPress, last }: { icon: any; label: string; value: string; onPress?: () => void; last?: boolean }) {
  useTheme();
  return (
    <Press haptic={onPress ? 'select' : false} scale={onPress ? 0.98 : 1} disabled={!onPress} onPress={onPress}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 13, borderBottomWidth: last ? 0 : 0.5, borderBottomColor: colors.line }}>
      <Ionicons name={icon} size={20} color={colors.accent} />
      <T size={15} style={{ flex: 1 }}>{label}</T>
      <T w="semibold" size={14} color={colors.muted}>{value}</T>
      {onPress ? <Ionicons name={chev.next} size={16} color={colors.chevron} /> : null}
    </Press>
  );
}
