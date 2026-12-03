/* eslint-disable react-hooks/refs -- React Compiler غير مفعّل؛ الـrefs تُقرأ فقط داخل معالجات اللمس (PanResponder) وقيم Animated، وهذا هو النمط الصحيح لـ RN */
// قائمة الإرفاق مثل تيليجرام: آخر الصور والفيديوهات مع اختيار متعدد، والملف، والموقع، والتمرين
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Animated, FlatList, Linking, Platform, Pressable, View, useWindowDimensions } from 'react-native';
import { Modal } from '@/components/Modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@/components/Icon';
import * as ImagePicker from 'expo-image-picker';
import * as MediaLibrary from 'expo-media-library/legacy';
import { T } from '../ui';
import { colors, fmtDuration } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { haptic } from '@/lib/haptics';

export type PickedMedia = { uri: string; type: 'image' | 'video'; mimeType?: string; width?: number; height?: number; duration?: number; size?: number; name?: string };
type Tab = 'gallery' | 'file' | 'location' | 'exercise' | 'round';

const MAX_MB = 50;

export function AttachSheet({ visible, onClose, onMedia, onFile, onLocation, onExercise, onRound }: {
  visible: boolean; onClose: () => void; onMedia: (items: PickedMedia[]) => void; onFile: () => void; onLocation: () => void; onExercise?: () => void; onRound?: () => void;
}) {
  useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const [perm, setPerm] = useState<'unknown' | 'granted' | 'limited' | 'denied'>('unknown');
  const [assets, setAssets] = useState<MediaLibrary.Asset[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const slide = useRef(new Animated.Value(0)).current;
  const native = Platform.OS !== 'web';
  const cell = Math.floor((Math.min(width, 520) - 4) / 3);

  const load = useCallback(async () => {
    if (!native) { setPerm('denied'); return; }
    setLoading(true);
    try {
      const p = await MediaLibrary.requestPermissionsAsync(false, ['photo', 'video']);
      const state = p.granted ? ((p as any).accessPrivileges === 'limited' ? 'limited' : 'granted') : 'denied';
      setPerm(state);
      if (p.granted) {
        const r = await MediaLibrary.getAssetsAsync({ first: 90, mediaType: ['photo', 'video'], sortBy: [[MediaLibrary.SortBy.creationTime, false]] });
        setAssets(r.assets);
      }
    } catch { setPerm('denied'); } finally { setLoading(false); }
  }, [native]);

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    Promise.resolve().then(() => { if (alive) { setSelected([]); load(); } });
    Animated.spring(slide, { toValue: 1, useNativeDriver: true, damping: 22, stiffness: 220 }).start();
    return () => { alive = false; slide.setValue(0); };
  }, [visible, load, slide]);

  const toggle = (a: MediaLibrary.Asset) => {
    haptic.select();
    setSelected((s) => (s.includes(a.id) ? s.filter((x) => x !== a.id) : s.length >= 10 ? s : [...s, a.id]));
  };

  const sendSelected = async (ids = selected) => {
    if (!ids.length) return;
    setSending(true);
    try {
      const out: PickedMedia[] = [];
      for (const id of ids) {
        const a = assets.find((x) => x.id === id);
        if (!a) continue;
        const info = await MediaLibrary.getAssetInfoAsync(a, { shouldDownloadFromNetwork: true });
        const uri = info.localUri || info.uri;
        const isVideo = a.mediaType === 'video';
        out.push({ uri, type: isVideo ? 'video' : 'image', mimeType: isVideo ? (/\.mov$/i.test(a.filename) ? 'video/quicktime' : 'video/mp4') : /\.png$/i.test(a.filename) ? 'image/png' : /\.heic$/i.test(a.filename) ? 'image/heic' : 'image/jpeg', width: a.width, height: a.height, duration: isVideo ? a.duration : undefined, name: a.filename });
      }
      onClose();
      onMedia(out);
    } finally { setSending(false); }
  };

  const fromSystem = async (camera: boolean) => {
    const p = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) return;
    const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images', 'videos'], quality: 0.8, videoMaxDuration: 180, allowsMultipleSelection: !camera, selectionLimit: 10, videoQuality: ImagePicker.UIImagePickerControllerQualityType.Medium };
    const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
    if (r.canceled || !r.assets?.length) return;
    onClose();
    onMedia(r.assets.map((a) => ({ uri: a.uri, type: a.type === 'video' ? 'video' : 'image', mimeType: a.mimeType || (a.type === 'video' ? 'video/mp4' : 'image/jpeg'), width: a.width, height: a.height, duration: a.duration ? a.duration / 1000 : undefined, size: a.fileSize, name: a.fileName || undefined })));
  };

  const tabs: { key: Tab; icon: any; label: string; run: () => void }[] = useMemo(() => [
    { key: 'gallery', icon: 'images', label: tr('الصور'), run: () => {} },
    { key: 'file', icon: 'document', label: tr('ملف'), run: () => { onClose(); setTimeout(onFile, 250); } },
    ...(onRound ? [{ key: 'round' as Tab, icon: 'videocam', label: tr('فيديو دائري'), run: () => { onClose(); setTimeout(onRound, 250); } }] : []),
    { key: 'location', icon: 'location', label: tr('الموقع'), run: () => { onClose(); setTimeout(onLocation, 250); } },
    ...(onExercise ? [{ key: 'exercise' as Tab, icon: 'barbell', label: tr('تمرين'), run: () => { onClose(); setTimeout(onExercise, 250); } }] : [])
  ], [onClose, onFile, onLocation, onExercise, onRound]);

  const sheetH = Math.min(height * 0.72, 620);
  const translateY = slide.interpolate({ inputRange: [0, 1], outputRange: [sheetH, 0] });
  const data: (MediaLibrary.Asset | 'camera')[] = ['camera', ...assets];

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.38)' }} onPress={onClose} accessibilityLabel={tr('إغلاق')} />
      <Animated.View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: sheetH + insets.bottom, backgroundColor: colors.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, overflow: 'hidden', transform: [{ translateY }] }}>
        <View style={{ alignItems: 'center', paddingTop: 8 }}>
          <View style={{ width: 38, height: 5, borderRadius: 3, backgroundColor: colors.handle }} />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, paddingVertical: 8 }}>
          <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={tr('إغلاق')} hitSlop={8}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.field, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={20} color={colors.text} />
          </Pressable>
          <T w="bold" size={17}>{selected.length ? tr('تم اختيار {0}', selected.length) : tr('الأخيرة')}</T>
          <View style={{ width: 36 }} />
        </View>

        <View style={{ flex: 1 }}>
          {perm === 'granted' || perm === 'limited' ? (
            <FlatList
              data={data}
              numColumns={3}
              keyExtractor={(a) => (a === 'camera' ? 'camera' : a.id)}
              contentContainerStyle={{ paddingBottom: 90, paddingHorizontal: 1 }}
              ListHeaderComponent={perm === 'limited' ? (
                <Pressable onPress={() => MediaLibrary.presentPermissionsPickerAsync().then(load).catch(() => Linking.openSettings())} style={{ padding: 10, marginHorizontal: 8, marginBottom: 6, borderRadius: 12, backgroundColor: colors.accentSoft }}>
                  <T size={13} color={colors.accent}>{tr('سمحت بالوصول إلى صور محددة فقط. اضغط هنا لاختيار المزيد')}</T>
                </Pressable>
              ) : undefined}
              renderItem={({ item }) => {
                if (item === 'camera') {
                  return (
                    <Pressable onPress={() => fromSystem(true)} accessibilityRole="button" accessibilityLabel={tr('الكاميرا')}
                      style={{ width: cell, height: cell, margin: 0.66, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
                      <Ionicons name="camera" size={30} color="#fff" />
                      <T size={12} color="#E4E4E7">{tr('الكاميرا')}</T>
                    </Pressable>
                  );
                }
                const i = selected.indexOf(item.id);
                return (
                  <Pressable onPress={() => toggle(item)} onLongPress={() => sendSelected([item.id])} accessibilityRole="checkbox" accessibilityState={{ checked: i >= 0 }} accessibilityLabel={item.mediaType === 'video' ? tr('فيديو') : tr('صورة')}
                    style={{ width: cell, height: cell, margin: 0.66, backgroundColor: colors.field }}>
                    <Image source={{ uri: item.uri }} style={{ width: '100%', height: '100%', opacity: i >= 0 ? 0.75 : 1 }} contentFit="cover" recyclingKey={item.id} transition={120} />
                    {item.mediaType === 'video' ? (
                      <View style={{ position: 'absolute', bottom: 5, left: 5, flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 8, paddingHorizontal: 5, paddingVertical: 1 }}>
                        <Ionicons name="videocam" size={11} color="#fff" />
                        <T size={11} color="#fff">{fmtDuration(item.duration)}</T>
                      </View>
                    ) : null}
                    <View style={{ position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#fff', backgroundColor: i >= 0 ? colors.accent : 'rgba(0,0,0,0.2)', alignItems: 'center', justifyContent: 'center' }}>
                      {i >= 0 ? <T w="bold" size={12} color="#fff">{i + 1}</T> : null}
                    </View>
                  </Pressable>
                );
              }}
            />
          ) : loading || perm === 'unknown' ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={colors.accent} /></View>
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 14 }}>
              <View style={{ flexDirection: 'row', gap: 12 }}>
                <BigAction icon="images" label={tr('الألبوم')} onPress={() => fromSystem(false)} />
                <BigAction icon="camera" label={tr('الكاميرا')} onPress={() => fromSystem(true)} />
              </View>
              {native ? <Pressable onPress={() => Linking.openSettings()}><T size={13} color={colors.accent}>{tr('اسمح بالوصول إلى الصور من الإعدادات لتظهر هنا')}</T></Pressable> : null}
            </View>
          )}
        </View>

        {selected.length ? (
          <View style={{ position: 'absolute', left: 16, right: 16, bottom: 16 + insets.bottom }}>
            <Pressable onPress={() => sendSelected()} disabled={sending} accessibilityRole="button"
              style={({ pressed }) => ({ height: 54, borderRadius: 27, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, opacity: pressed || sending ? 0.85 : 1, shadowColor: '#000', shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } })}>
              {sending ? <ActivityIndicator color="#fff" /> : <Ionicons name="send" size={18} color="#fff" />}
              <T w="bold" size={16} color="#fff">{tr('إرسال {0}', selected.length)}</T>
            </Pressable>
          </View>
        ) : (
          <View style={{ position: 'absolute', left: 12, right: 12, bottom: 10 + insets.bottom, flexDirection: 'row', justifyContent: 'space-around', backgroundColor: 'rgba(242,242,247,0.97)', borderRadius: 30, paddingVertical: 8, borderWidth: 1, borderColor: colors.line }}>
            {tabs.map((t) => {
              const active = t.key === 'gallery';
              return (
                <Pressable key={t.key} onPress={t.run} accessibilityRole="button" accessibilityLabel={t.label}
                  style={({ pressed }) => ({ alignItems: 'center', gap: 2, paddingHorizontal: 14, paddingVertical: 4, borderRadius: 22, backgroundColor: active ? colors.accentSoft : 'transparent', opacity: pressed ? 0.6 : 1 })}>
                  <Ionicons name={t.icon} size={24} color={active ? colors.accent : colors.text} />
                  <T w="semibold" size={12} color={active ? colors.accent : colors.text}>{t.label}</T>
                </Pressable>
              );
            })}
          </View>
        )}
      </Animated.View>
    </Modal>
  );
}

function BigAction({ icon, label, onPress }: { icon: any; label: string; onPress: () => void }) {
  useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ width: 120, height: 110, borderRadius: 22, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', gap: 8, opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={icon} size={32} color={colors.accent} />
      <T w="semibold" size={14} color={colors.accent}>{label}</T>
    </Pressable>
  );
}

export const MAX_MEDIA_MB = MAX_MB;
