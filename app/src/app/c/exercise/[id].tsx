// إضافة أو تعديل تمرين بالمكتبة: تختار الفيديو أول شي ويبدأ يرفع فوراً، وتكمل الكتابة وهو يرفع
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { T, Card, Button, inputStyle } from '@/components/ui';
import { api, uploadAvatar, uploadLarge, newUploadHandle, type Exercise, type UploadHandle } from '@/lib/api';
import { videoThumb } from '@/lib/media';
import { confirm, notice } from '@/lib/confirm';
import { colors, fmtSize, arNum, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

function Pills({ items, value, onChange }: { items: string[]; value: string; onChange: (v: string) => void }) {
  useTheme();
return (
  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
    {items.map((m) => (
      <Pressable key={m} onPress={() => onChange(m)} accessibilityRole="radio" accessibilityState={{ selected: value === m }}
        style={{ height: 36, paddingHorizontal: 14, borderRadius: 999, justifyContent: 'center', backgroundColor: value === m ? colors.strong : colors.card }}>
        <T w="semibold" size={14} color={value === m ? colors.onStrong : colors.text}>{tr(m)}</T>
      </Pressable>
    ))}
  </View>
);
}

export default function ExerciseEditor() {
  useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = id === 'new';
  const insets = useSafeAreaInsets();
  const [meta, setMeta] = useState<{ muscles: string[]; types: string[] } | null>(null);
  const [ex, setEx] = useState<Exercise | null>(null);
  const [f, setF] = useState({ name: '', muscle: 'صدر', type: 'حديد', sets: '', description: '' });
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [local, setLocal] = useState<{ uri: string; size: number; thumb: string | null } | null>(null);
  const [pendingUpload, setPendingUpload] = useState<string | null>(null);
  const handle = useRef<UploadHandle | null>(null);
  const pendingRef = useRef<string | null>(null);
  const savedRef = useRef(false);
  // إذا طلعت بدون حفظ: نلغي الرفع ونمسح الفيديو اللي ما انربط بتمرين
  useEffect(() => () => {
    handle.current?.cancel();
    if (pendingRef.current && !savedRef.current) api(`/coach/uploads/${pendingRef.current}`, { method: 'DELETE' }).catch(() => {});
  }, []);

  useEffect(() => {
    api<any>('/exercises').then((r) => setMeta({ muscles: r.muscles, types: r.types })).catch(() => {});
    if (!isNew) api<Exercise>(`/exercises/${id}`).then((e) => { setEx(e); setF({ name: e.name, muscle: e.muscle, type: e.type, sets: e.sets, description: e.description || '' }); }).catch((e) => notice(tr('تعذّر الفتح'), e.message));
  }, [id, isNew]);

  // نحفظ البيانات أولاً (حتى يصير عندنا رقم للتمرين قبل رفع الفيديو)
  const ensureSaved = async (): Promise<Exercise | null> => {
    if (!f.name.trim()) { notice(tr('اكتب اسم التمرين أولاً')); return null; }
    const body = { ...f, uploadId: pendingRef.current || undefined };
    const e = ex
      ? await api<Exercise>(`/coach/exercises/${ex.id}`, { method: 'PATCH', body })
      : await api<Exercise>('/coach/exercises', { method: 'POST', body });
    if (pendingRef.current) { pendingRef.current = null; setPendingUpload(null); }
    setEx(e);
    return e;
  };

  const save = async () => {
    setBusy(true);
    try { const e = await ensureSaved(); if (e) { savedRef.current = true; if (router.canGoBack()) router.back(); else router.replace('/coach/library'); } } catch (e: any) { notice(tr('تعذّر الحفظ'), e.message); } finally { setBusy(false); }
  };

  const pickVideo = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { notice(tr('الصلاحية مطلوبة'), tr('فعّل الوصول للصور والفيديو من الإعدادات')); return; }
    // بالآيفون نحوّل الفيديو لـ 1080p حتى يصغر حجمه ويرفع أسرع (فيديو 4K يصير أصغر بكثير)
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['videos'], quality: 1, videoMaxDuration: 600, videoExportPreset: ImagePicker.VideoExportPreset.H264_1920x1080 });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    let size = a.fileSize || 0;
    if (!size) { try { size = (await (await fetch(a.uri)).blob()).size; } catch {} }
    if (!size) { notice(tr('تعذّرت قراءة حجم الفيديو')); return; }
    if (size > 1024 * 1024 * 1024) { notice(tr('الفيديو كبير'), tr('الحد الأقصى 1 غيغابايت')); return; }
    // إذا كان في رفع قديم ما انحفظ نمسحه
    handle.current?.cancel();
    if (pendingRef.current) { api(`/coach/uploads/${pendingRef.current}`, { method: 'DELETE' }).catch(() => {}); pendingRef.current = null; setPendingUpload(null); }
    setLocal({ uri: a.uri, size, thumb: null });
    videoThumb(a.uri, `local-${a.uri}`).then((t) => setLocal((l) => (l && l.uri === a.uri ? { ...l, thumb: t } : l))).catch(() => {});
    const h = newUploadHandle();
    handle.current = h;
    setProgress(0);
    try {
      const type = a.mimeType && a.mimeType.startsWith('video/') ? a.mimeType : 'video/mp4';
      const out = await uploadLarge(a.uri, type, size, ex?.id || null, (p) => { if (!h.cancelled) setProgress(p); }, h);
      if (h.cancelled) return;
      if (out && out.uploadId) { pendingRef.current = out.uploadId; setPendingUpload(out.uploadId); }
      else { setEx(out); setLocal(null); }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch (e: any) {
      if (e.code !== 'cancelled' && !h.cancelled) { notice(tr('تعذّر رفع الفيديو'), e.message); setLocal(null); }
    } finally { if (handle.current === h) { handle.current = null; setProgress(null); } }
  };
  const cancelUpload = () => {
    // إلغاء فوري: نوقف كل الأجزاء ونرجع الشاشة مثل ما كانت
    handle.current?.cancel();
    handle.current = null;
    setProgress(null);
    setLocal(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
  };
  const removePending = () => {
    if (pendingRef.current) api(`/coach/uploads/${pendingRef.current}`, { method: 'DELETE' }).catch(() => {});
    pendingRef.current = null; setPendingUpload(null); setLocal(null);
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
    } catch (e: any) { notice(tr('تعذّر رفع الصورة'), e.message); }
  };

  const remove = async () => {
    if (!ex || !(await confirm(tr('حذف التمرين'), tr('سيُحذف الفيديو ويختفي من جداول المشتركين.'), tr('حذف'), true))) return;
    await api(`/coach/exercises/${ex.id}`, { method: 'DELETE' }).catch((e) => notice(tr('تعذّر الحذف'), e.message));
    router.replace('/coach/library');
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/coach/library'))} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('المكتبة')}</T>
        </Pressable>
      </View>
      {!meta || (!isNew && !ex) ? <ActivityIndicator color={colors.accent} style={{ marginTop: 40 }} /> : (
        <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 16 }} keyboardShouldPersistTaps="handled">
          <T w="bold" size={28} style={{ lineHeight: 40 }}>{isNew && !ex ? tr('تمرين جديد') : tr('تعديل التمرين')}</T>

          <Card style={{ gap: 12 }}>
            {local ? (
              <View style={{ height: 180, borderRadius: 14, backgroundColor: colors.ink, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
                {local.thumb ? <Image source={{ uri: local.thumb }} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" /> : null}
                {progress !== null ? (
                  <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center' }}>
                    <T w="bold" size={16} color="#fff">{arNum(Math.round(progress * 100))}%</T>
                  </View>
                ) : <Ionicons name="checkmark-circle" size={54} color="#fff" />}
              </View>
            ) : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              {!local ? (
                <View style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: ex?.hasVideo ? colors.successSoft : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name={ex?.hasVideo ? 'checkmark-circle' : 'videocam'} size={26} color={ex?.hasVideo ? colors.success : colors.accent} />
                </View>
              ) : null}
              <View style={{ flex: 1 }}>
                <T w="semibold" size={16}>{tr('فيديو الشرح')}</T>
                <T size={13} color={colors.muted}>
                  {progress !== null ? tr('جارٍ الرفع… {0} · يمكنك متابعة الكتابة', fmtSize(local?.size)) : pendingUpload ? tr('تم الرفع ✓ · {0} · اكتب الاسم واحفظ', fmtSize(local?.size)) : ex?.hasVideo ? tr('مرفوع · {0}', fmtSize(ex.videoSize)) : tr('ابدأ بالفيديو، وسيُرفع أثناء كتابتك للتفاصيل')}
                </T>
              </View>
            </View>
            {progress !== null ? (
              <>
                <View style={{ height: 8, borderRadius: 4, backgroundColor: colors.bg, overflow: 'hidden' }}>
                  <View style={{ width: `${Math.max(3, progress * 100)}%`, height: 8, borderRadius: 4, backgroundColor: colors.accent }} />
                </View>
                <Button title={tr('إلغاء الرفع')} kind="danger" onPress={cancelUpload} />
              </>
            ) : pendingUpload ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button title={tr('تبديل الفيديو')} kind="light" style={{ flex: 1, backgroundColor: colors.bg }} onPress={pickVideo} />
                <Button title={tr('إزالة')} kind="danger" style={{ flex: 1 }} onPress={removePending} />
              </View>
            ) : (
              <Button title={ex?.hasVideo ? tr('تبديل الفيديو') : tr('اختيار فيديو')} kind={ex?.hasVideo ? 'light' : 'accent'} style={ex?.hasVideo ? { backgroundColor: colors.bg } : undefined} onPress={pickVideo} />
            )}
          </Card>

          <Pressable onPress={pickCover} accessibilityRole="button" style={{ height: 150, borderRadius: 18, backgroundColor: colors.ink, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
            {ex?.coverUrl ? <Image source={{ uri: ex.coverUrl }} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" /> : null}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(0,0,0,0.5)', borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
              <Ionicons name="image" size={16} color="#fff" />
              <T w="semibold" size={13} color="#fff">{ex?.coverUrl ? tr('تغيير صورة الغلاف') : tr('صورة غلاف (اختياري)')}</T>
            </View>
          </Pressable>

          <View style={{ gap: 6 }}>
            <T w="semibold" size={13} color={colors.label}>{tr('اسم التمرين *')}</T>
            <TextInput value={f.name} onChangeText={(v) => setF({ ...f, name: v })} placeholder={tr('مثال: بنش برس بالبار')} placeholderTextColor={colors.faint} maxLength={80}
              style={[inputStyle, { backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 14, height: 50 }]} />
          </View>
          <View style={{ gap: 8 }}>
            <T w="semibold" size={13} color={colors.label}>{tr('العضلة')}</T>
            <Pills items={meta.muscles} value={f.muscle} onChange={(v) => setF({ ...f, muscle: v })} />
          </View>
          <View style={{ gap: 8 }}>
            <T w="semibold" size={13} color={colors.label}>{tr('نوع التمرين')}</T>
            <Pills items={meta.types} value={f.type} onChange={(v) => setF({ ...f, type: v })} />
          </View>
          <View style={{ gap: 6 }}>
            <T w="semibold" size={13} color={colors.label}>{tr('المجموعات والتكرار')}</T>
            <TextInput value={f.sets} onChangeText={(v) => setF({ ...f, sets: v })} placeholder={tr('مثال: 4 × 8-12')} placeholderTextColor={colors.faint} maxLength={80}
              style={[inputStyle, { backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 14, height: 50 }]} />
          </View>
          <View style={{ gap: 6 }}>
            <T w="semibold" size={13} color={colors.label}>{tr('طريقة الأداء والملاحظات')}</T>
            <TextInput value={f.description} onChangeText={(v) => setF({ ...f, description: v })} multiline placeholder={tr('الوضعية، التنفس، الأخطاء الشائعة…')} placeholderTextColor={colors.faint} maxLength={3000}
              style={[inputStyle, { backgroundColor: colors.card, borderRadius: 14, padding: 14, minHeight: 130, textAlignVertical: 'top' }]} />
          </View>
          <Button title={progress !== null ? tr('انتظر اكتمال رفع الفيديو… {0}%', arNum(Math.round(progress * 100))) : tr('حفظ')} onPress={save} loading={busy} disabled={!f.name.trim() || progress !== null} />
          {ex ? <Button title={tr('حذف التمرين')} kind="danger" onPress={remove} /> : null}
        </ScrollView>
      )}
    </KeyboardAvoidingView>
  );
}
