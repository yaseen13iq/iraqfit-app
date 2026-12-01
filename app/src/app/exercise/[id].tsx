// شرح التمرين بالفيديو
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, Empty, Tag } from '@/components/ui';
import { api, type Exercise } from '@/lib/api';
import { useSession } from '@/lib/session';
import { colors } from '@/lib/theme';

function Player({ url, width }: { url: string; width: number }) {
  const player = useVideoPlayer(url, (p) => { p.loop = true; });
  return <VideoView player={player} style={{ width, height: width * 0.62, backgroundColor: '#000' }} nativeControls contentFit="contain" />;
}

export default function ExerciseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { me } = useSession();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [ex, setEx] = useState<Exercise | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { api<Exercise>(`/exercises/${id}`).then(setEx).catch((e) => setError(e.message)); }, [id]);
  const w = Math.min(width, 700);

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: colors.ink }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel="رجوع" style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name="chevron-forward" size={26} color="#fff" />
          <T size={16} color="#fff">رجوع</T>
        </Pressable>
        {me?.role === 'coach' && ex ? (
          <Pressable onPress={() => router.push({ pathname: '/c/exercise/[id]', params: { id: ex.id } })} accessibilityRole="button" style={{ height: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
            <T w="semibold" size={16} color="#A5B4FC">تعديل</T>
          </Pressable>
        ) : null}
      </View>
      {!ex ? (error ? <Empty title="ما قدرنا نفتح التمرين" body={error} /> : <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} />) : (
        <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
          <View style={{ backgroundColor: colors.ink, alignItems: 'center' }}>
            {ex.videoUrl ? <Player url={ex.videoUrl} width={w} /> : (
              <View style={{ width: w, height: w * 0.62, alignItems: 'center', justifyContent: 'center' }}>
                {ex.coverUrl ? <Image source={{ uri: ex.coverUrl }} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" /> : null}
                {!ex.coverUrl ? <T size={14} color="#A1A1AA">الفيديو قريباً</T> : null}
              </View>
            )}
          </View>
          <View style={{ padding: 18, gap: 14 }}>
            <View style={{ gap: 6 }}>
              <T w="bold" size={26} style={{ lineHeight: 36 }}>{ex.name}</T>
              <View style={{ flexDirection: 'row', gap: 6 }}>
                <Tag label={ex.muscle} tone="accent" />
                <Tag label={ex.type} />
              </View>
            </View>
            {ex.sets ? (
              <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="repeat" size={20} color={colors.accent} />
                </View>
                <View>
                  <T size={12} color={colors.muted}>المجموعات والتكرار</T>
                  <T w="bold" size={18}>{ex.sets}</T>
                </View>
              </Card>
            ) : null}
            {ex.description ? (
              <Card style={{ gap: 6 }}>
                <T w="semibold" size={16}>طريقة الأداء</T>
                <T size={15} color="#3F3F46" style={{ lineHeight: 26 }}>{ex.description}</T>
              </Card>
            ) : null}
          </View>
        </ScrollView>
      )}
    </View>
  );
}
