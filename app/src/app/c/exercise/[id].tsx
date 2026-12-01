// إضافة أو تعديل تمرين بالمكتبة، مع رفع فيديو الشرح (حتى ١ قيقا)
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { T, Card, Button, inputStyle } from '@/components/ui';
import { api, uploadAvatar, uploadLarge, type Exercise } from '@/lib/api';
import { confirm, notice } from '@/lib/confirm';
import { colors, fmtSize, arNum } from '@/lib/theme';

function Pills({ items, value, onChange }: { items: string[]; value: string; onChange: (v: string) => void }) {
return (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
    {items.map((m) => (
      <Pressable key={m} onPress={() => onChange(m)} accessibilityRole="radio" accessibilityState={{ selected: value === m }}
        style={{ height: 36, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: value === m ? colors.ink : colors.card }}>
        <T w="semibold" size={14} color={value === m ? '#fff' : colors.text}>{m}</T>
      </Pressable>
    ))}
  </View>
);
}

export default function ExerciseEditor() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const insets = useSafeAreaInsets();
  const [meta, setMeta] = useState<{ muscles: string[]; types: string[] } | null>(null);
  const [ex, setEx] = useState<Exercise | null>(null);
  const [f, setF] = useState({ name: '', muscle: 'صدر', type: 'حديد', sets: '', description: '' });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const cancel = useRef({ cancelled: false });

  useEffect(() => {
    api<any>('/exercises').then((r) => setMeta({ muscles: r.muscles, types: r.types })).catch(() => {});
    if (!isNew) api<Exercise>(`/exercises/${id}`).then((e) => { setEx(e); setF({ name: e.name, muscle: e.muscle, type: e.type, sets: e.sets, description: e.description || '' }); }).catch((e) => notice('ما انفتح', e.message));
  }, [id, isNew]);

  // نحفظ البيانات أولاً (حتى يصير عندنا رقم للتمرين قبل رفع الفيديو)
  const ensureSaved = async (): Promise<Exercise | null> => {
    if (!f.name.trim()) { notice('اكتب اسم التمرين أولاً'); return null; }
    const e = ex
      ? await api<Exercise>(`/coach/exercises/${ex.id}`, { method: 'PATCH', body: f })
      : await api<Exercise>('/coach/exercises', { method: 'POST', body: f });
    setEx(e);
    return e;
  };

  const save = async () => {
    setBusy(true);
    try { const e = await ensureSaved(); if (e) { if (router.canGoBack()) router.back(); else router.replace('/coach/library'); } } catch (e: any) { notice('ما انحفظ', e.message); } finally { setBusy(false); }
  };

  const pickVideo = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { notice('الصلاحية مطلوبة', 'فعّل الوصول للصور والفيديو من الإعدادات'); return; }
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], quality: 1, videoMaxDuration: 600 });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    let size = a.fileSize || 0;
    if (!size) { try { size = (await (await fetch(a.uri)).blob()).size; } catch {} }
    if (!size) { notice('ما قدرنا نقرأ حجم الفيديو'); return; }
    if (size > 1024 * 1024 * 1024) { notice('الفيديو كبير', 'أقصى حجم ١ قيقا'); return; }
    try {
      const e = await ensureSaved();
      if (!e) return;
      cancel.current = { cancelled: false };
      setProgress(0);
      const type = a.mimeType && a.mimeType.startsWith('video/') ? a.mimeType : 'video/mp4';
      const out = await uploadLarge(a.uri, type, size, e.id, setProgress, cancel.current);
      setEx(out);
      notice('انرفع الفيديو', fmtSize(size));
    } catch (e: any) {
      if (e.code !== 'cancelled') notice('ما انرفع الفيديو', e.message);
    } finally { setProgress(null); }
  };

  const pickCover = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return;
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7, allowsEditing: true, aspect: [16, 10] });
    if (r.canceled || !r.assets?.length) return;
    try {
      const e = await ensureSaved();
      if (!e) return;
      const out = await uploadAvatar(`/coach/exercises/${e.id}/cover`, r.assets[0].uri, r.assets[0].mimeType || 'image/jpeg');
      setEx({ ...e, coverUrl: (out as any).coverUrl });
    } catch (e: any) { notice('ما انرفعت الصورة', e.message); }
  };

  const remove = async () => {
    if (!ex || !(await confirm('حذف التمرين', 'ينحذف الفيديو ويختفي من جداول المشتركين.', 'حذف', true))) return;
    await api(`/coach/exercises/${ex.id}`, { method: 'DELETE' }).catch((e) => notice('ما انحذف', e.message));
    router.replace('/coach/library');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/coach/library'))} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name="chevron-forward" size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>المكتبة</T>
        </Pressable>
      </View>
      {!meta || (!isNew && !ex) ? <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 16 }} keyboardShouldPersistTaps="handled">
          <T w="bold" size={28} style={{ lineHeight: 40 }}>{isNew && !ex ? 'تمرين جديد' : 'تعديل التمرين'}</T>

          <Card style={{ gap: 12 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: ex?.hasVideo ? colors.successSoft : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name={ex?.hasVideo ? 'checkmark-circle' : 'videocam'} size={26} color={ex?.hasVideo ? colors.success : colors.accent} />
              </View>
              <View style={{ flex: 1 }}>
                <T w="semibold" size={16}>فيديو الشرح</T>
                <T size={13} color={colors.muted}>{progress !== null ? `جاري الرفع… ${arNum(Math.round(progress * 100))}٪` : ex?.hasVideo ? `مرفوع · ${fmtSize(ex.videoSize)}` : 'MP4 أو MOV، لحد ١ قيقا'}</T>
              </View>
            </View>
            {progress !== null ? (
              <>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.bg, overflow: 'hidden' }}>
                  <View style={{ width: `${Math.max(3, progress * 100)}%`, height: 8, borderRadius: 4, backgroundColor: colors.accent }} />
                </View>
                <Pressable onPress={() => { cancel.current.cancelled = true; }} accessibilityRole="button" style={{ alignSelf: 'center' }}><T w="semibold" size={14} color={colors.danger}>إلغاء الرفع</T></Pressable>
              </>
            ) : (
              <Button title={ex?.hasVideo ? 'تبديل الفيديو' : 'اختيار فيديو'} kind="light" style={{ backgroundColor: colors.bg }} onPress={pickVideo} />
            )}
          </Card>

          <Pressable onPress={pickCover} accessibilityRole="button" style={{ height: 150, borderRadius: 18, backgroundColor: colors.ink, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            {ex?.coverUrl ? <Image source={{ uri: ex.coverUrl }} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Ionicons name="image" size={16} color="#fff" />
              <T w="semibold" size={13} color="#fff">{ex?.coverUrl ? 'تغيير صورة الغلاف' : 'صورة غلاف (اختياري)'}</T>
            </View>
          </Pressable>

          <View style={{ gap: 6 }}>
            <T w="semibold" size={13} color="#5F6068">اسم التمرين *</T>
            <TextInput value={f.name} onChangeText={(v) => setF({ ...f, name: v })} placeholder="مثال: بنش برس بالبار" placeholderTextColor={colors.faint} maxLength={80}
              style={[inputStyle, { backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 14, height: 50 }]} />
          </View>
          <View style={{ gap: 8 }}>
            <T w="semibold" size={13} color="#5F6068">العضلة</T>
            <Pills items={meta.muscles} value={f.muscle} onChange={(v) => setF({ ...f, muscle: v })} />
          </View>
          <View style={{ gap: 8 }}>
            <T w="semibold" size={13} color="#5F6068">نوع التمرين</T>
            <Pills items={meta.types} value={f.type} onChange={(v) => setF({ ...f, type: v })} />
          </View>
          <View style={{ gap: 6 }}>
            <T w="semibold" size={13} color="#5F6068">المجموعات والتكرار</T>
            <TextInput value={f.sets} onChangeText={(v) => setF({ ...f, sets: v })} placeholder="مثال: ٤ × ٨-١٢" placeholderTextColor={colors.faint} maxLength={80}
              style={[inputStyle, { backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 14, height: 50 }]} />
          </View>
          <View style={{ gap: 6 }}>
            <T w="semibold" size={13} color="#5F6068">طريقة الأداء والملاحظات</T>
            <TextInput value={f.description} onChangeText={(v) => setF({ ...f, description: v })} multiline placeholder="الوضعية، التنفس، الأخطاء الشائعة…" placeholderTextColor={colors.faint} maxLength={3000}
              style={[inputStyle, { backgroundColor: colors.card, borderRadius: 14, padding: 14, minHeight: 130, textAlignVertical: 'top' }]} />
          </View>
          <Button title="حفظ" onPress={save} loading={busy} disabled={!f.name.trim() || progress !== null} />
          {ex ? <Button title="حذف التمرين" kind="danger" onPress={remove} /> : null}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
