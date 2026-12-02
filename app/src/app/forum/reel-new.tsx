// ومضة جديدة: فيديو لحد 90 ثانية، وصف، صورة غلاف تلقائية، وقفل التعليقات
import React, { useEffect, useState } from 'react';
import { Platform, Pressable, ScrollView, Switch, TextInput, View, useWindowDimensions } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { useVideoPlayer, VideoView } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Button } from '@/components/ui';
import { FHeader } from '@/components/forum/Header';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, forumUpload } from '@/lib/forum';
import { notice } from '@/lib/confirm';

const MAX = 90;
type V = { uri: string; mime: string; width?: number; height?: number; duration?: number };

function Preview({ uri, w }: { uri: string; w: number }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; p.muted = true; p.play(); });
  return <VideoView player={player} style={{ width: w, height: w * (16 / 9), borderRadius: 18, backgroundColor: '#000' }} contentFit="cover" nativeControls={false} />;
}

export default function ReelNew() {
  useTheme();
  const { width } = useWindowDimensions();
  const [v, setV] = useState<V | null>(null);
  const [caption, setCaption] = useState('');
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState('');
  const pick = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], quality: 1, videoMaxDuration: MAX });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    const d = a.duration ? a.duration / 1000 : undefined;
    if (d && d > MAX + 0.5) return notice(tr('فيديو طويل'), tr('المدة القصوى للومضة {0} ثانية.', MAX));
    if (a.fileSize && a.fileSize > 60 * 1024 * 1024) return notice(tr('الملف كبير'), tr('الحد الأقصى {0} ميغابايت', 60));
    setV({ uri: a.uri, mime: a.mimeType || 'video/mp4', width: a.width, height: a.height, duration: d });
  };
  useEffect(() => { if (Platform.OS === 'web') return; const t = setTimeout(pick, 300); return () => clearTimeout(t); }, []);
  const post = async () => {
    if (!v) return;
    try {
      let coverKey: string | undefined;
      if (Platform.OS !== 'web') {
        setBusy(tr('جارٍ تجهيز الغلاف...'));
        try { const th = await VideoThumbnails.getThumbnailAsync(v.uri, { time: 800, quality: 0.7 }); coverKey = (await forumUpload('reel', th.uri, 'image/jpeg')).key; } catch {}
      }
      setBusy(tr('جارٍ رفع الفيديو...'));
      const up = await forumUpload('reel', v.uri, v.mime);
      setBusy(tr('جارٍ النشر...'));
      await fapi('/reels', { method: 'POST', body: { videoKey: up.key, coverKey, caption: caption.trim(), width: v.width, height: v.height, duration: v.duration, commentsLocked: locked } });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.back();
    } catch (e: any) { notice(tr('تعذّر النشر'), e.message); } finally { setBusy(''); }
  };
  const pw = Math.min(width * 0.42, 190);
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <FHeader title={tr('ومضة جديدة')} sub={busy || undefined} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel={tr('اختيار فيديو')}>
            {v ? <Preview key={v.uri} uri={v.uri} w={pw} /> : (
              <View style={{ width: pw, height: pw * (16 / 9), borderRadius: 18, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center', gap: 8 }}>
                <Ionicons name="videocam-outline" size={34} color={colors.muted} /><T color={colors.muted}>{tr('اختر فيديو')}</T>
              </View>
            )}
            {v ? <View style={{ position: 'absolute', bottom: 8, right: 8, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 10, paddingHorizontal: 8, paddingVertical: 2 }}><T size={12} color="#fff">{tr('تغيير')}</T></View> : null}
          </Pressable>
          <TextInput value={caption} onChangeText={setCaption} placeholder={tr('اكتب وصفاً للومضة...')} placeholderTextColor={colors.faint} multiline maxLength={500}
            style={{ flex: 1, fontSize: 16, color: colors.text, fontFamily: 'IBMPlexSansArabic_400Regular', textAlignVertical: 'top', textAlign: 'right', lineHeight: 24 }} accessibilityLabel={tr('الوصف')} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.card, borderRadius: 16, padding: 14 }}>
          <Ionicons name="lock-closed" size={20} color={colors.warn} />
          <T w="medium" style={{ flex: 1 }}>{tr('قفل التعليقات')}</T>
          <Switch value={locked} onValueChange={setLocked} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={tr('قفل التعليقات')} />
        </View>
        <T size={12} color={colors.faint}>{tr('المدة القصوى {0} ثانية. يستطيع أي شخص نسخ رابط الومضة ومشاركتها.', MAX)}</T>
        <Button title={tr('نشر الومضة')} kind="accent" loading={!!busy} disabled={!v} onPress={post} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
