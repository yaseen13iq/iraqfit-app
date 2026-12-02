// منشور جديد: نص وصور (لحد 10) أو فيديو، وقفل التعليقات
import React, { useState } from 'react';
import { Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T } from '@/components/ui';
import { FHeader } from '@/components/forum/Header';
import { FAvatar, FName } from '@/components/forum/FAvatar';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, forumUpload, useForum } from '@/lib/forum';
import { notice } from '@/lib/confirm';

type Pick = { uri: string; type: 'image' | 'video'; mime: string; width?: number; height?: number; duration?: number };

export default function Compose() {
  useTheme();
  const { me } = useForum();
  const [body, setBody] = useState('');
  const [media, setMedia] = useState<Pick[]>([]);
  const [locked, setLocked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const add = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: 10 - media.length, quality: 0.8, videoMaxDuration: 90 });
    if (r.canceled) return;
    const big = r.assets.find((a) => a.fileSize && a.fileSize > 12 * 1024 * 1024);
    if (big) notice(tr('الملف كبير'), tr('الحد الأقصى {0} ميغابايت', 12));
    setMedia((m) => [...m, ...r.assets.filter((a) => !a.fileSize || a.fileSize <= 12 * 1024 * 1024).map((a) => ({ uri: a.uri, type: (a.type === 'video' ? 'video' : 'image') as Pick['type'], mime: a.mimeType || (a.type === 'video' ? 'video/mp4' : 'image/jpeg'), width: a.width, height: a.height, duration: a.duration ? a.duration / 1000 : undefined }))].slice(0, 10));
  };
  const post = async () => {
    setBusy(true);
    try {
      const up = [];
      for (let i = 0; i < media.length; i++) {
        setProgress(tr('جارٍ رفع {0} من {1}', i + 1, media.length));
        const m = media[i];
        const r = await forumUpload('post', m.uri, m.mime);
        up.push({ key: r.key, width: m.width, height: m.height, duration: m.duration });
      }
      setProgress(tr('جارٍ النشر...'));
      await fapi('/posts', { method: 'POST', body: { body: body.trim(), media: up, commentsLocked: locked } });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.back();
    } catch (e: any) { notice(tr('تعذّر النشر'), e.message); } finally { setBusy(false); setProgress(''); }
  };
  const can = (body.trim() || media.length) && !busy;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.card }} behavior="padding">
      <FHeader title={tr('منشور جديد')} sub={progress || undefined} right={
        <Pressable onPress={post} disabled={!can} accessibilityRole="button" style={{ backgroundColor: can ? colors.accent : colors.track, borderRadius: 18, paddingHorizontal: 18, height: 36, justifyContent: 'center', marginEnd: 8 }}>
          <T w="semibold" color="#fff">{tr('نشر')}</T>
        </Pressable>
      } />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}><FAvatar a={me} size={44} /><FName a={me} size={16} /></View>
        <TextInput value={body} onChangeText={setBody} placeholder={tr('بماذا تفكّر؟ شارك تقدّمك أو سؤالك...')} placeholderTextColor={colors.faint} multiline autoFocus maxLength={3000}
          style={{ minHeight: 120, fontSize: 18, color: colors.text, fontFamily: 'IBMPlexSansArabic_400Regular', textAlignVertical: 'top', textAlign: 'right', lineHeight: 28 }} accessibilityLabel={tr('نص المنشور')} />
        {media.length ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {media.map((m, i) => (
              <View key={m.uri}>
                <Image source={{ uri: m.uri }} style={{ width: 120, height: 150, borderRadius: 14, backgroundColor: colors.field }} contentFit="cover" />
                {m.type === 'video' ? <Ionicons name="videocam" size={18} color="#fff" style={{ position: 'absolute', bottom: 8, left: 8 }} /> : null}
                <Pressable onPress={() => setMedia((x) => x.filter((_, j) => j !== i))} accessibilityRole="button" accessibilityLabel={tr('إزالة')} style={{ position: 'absolute', top: 6, right: 6, width: 26, height: 26, borderRadius: 13, backgroundColor: 'rgba(0,0,0,0.6)', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="close" size={16} color="#fff" />
                </Pressable>
              </View>
            ))}
          </ScrollView>
        ) : null}
        <View style={{ borderTopWidth: 0.5, borderTopColor: colors.line, paddingTop: 6 }}>
          <Pressable onPress={add} disabled={media.length >= 10} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12 }}>
            <Ionicons name="images" size={24} color={colors.success} />
            <T w="medium" size={16}>{tr('صور أو فيديو')}</T>
            <T size={13} color={colors.muted}>{`${media.length}/10`}</T>
          </Pressable>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 }}>
            <Ionicons name="lock-closed" size={22} color={colors.warn} />
            <T w="medium" size={16} style={{ flex: 1 }}>{tr('قفل التعليقات')}</T>
            <Switch value={locked} onValueChange={setLocked} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={tr('قفل التعليقات')} />
          </View>
          <T size={12} color={colors.faint}>{tr('تُحذف المنشورات تلقائياً بعد 60 يوماً.')}</T>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
