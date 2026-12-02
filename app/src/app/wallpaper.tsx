// خلفية المحادثة: نقشات وتدرجات جاهزة، أو صورة من الألبوم، مع ضبابية وحركة
import React from 'react';
import { Platform, Pressable, ScrollView, Switch, useWindowDimensions, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as Haptics from 'expo-haptics';
import { T, Card } from '@/components/ui';
import { WallArt } from '@/components/chat/Wallpaper';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { notice } from '@/lib/confirm';
import { WALLS, wallById } from '@/lib/wallpapers';

// نحفظ الصورة داخل التطبيق حتى تبقى حتى لو انمسحت من الألبوم
async function keepPhoto(uri: string): Promise<string> {
  if (Platform.OS === 'web') return uri;
  try {
    const { File, Directory, Paths } = await import('expo-file-system');
    const dir = new Directory(Paths.document, 'wallpapers');
    if (!dir.exists) dir.create();
    const dest = new File(dir, `wall-${Date.now()}.jpg`);
    new File(uri).copy(dest);
    for (const f of dir.list()) if (f instanceof File && f.uri !== dest.uri) { try { f.delete(); } catch {} }
    try { new File(uri).delete(); } catch {}
    return `doc:wallpapers/${dest.name}`;
  } catch { return uri; }
}

function Bubble({ mine, text, walled }: { mine?: boolean; text: string; walled: boolean }) {
  useTheme();
  return (
    <View style={{ alignSelf: mine ? 'flex-start' : 'flex-end', maxWidth: '75%', backgroundColor: mine ? colors.accent : walled ? colors.card : colors.bubble, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7 }}>
      <T size={15} color={mine ? '#fff' : colors.text}>{text}</T>
    </View>
  );
}

export default function WallpaperScreen() {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { device, setDevice, scheme } = useTheme();
  const current = wallById(device.wallpaper);
  const cell = Math.floor((Math.min(width, 600) - 36 - 20) / 3);

  const pick = (id: string) => { Haptics.selectionAsync().catch(() => {}); setDevice({ wallpaper: id }); };
  const fromPhotos = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) { notice(tr('الصلاحية مطلوبة'), tr('فعّل الوصول للصور من الإعدادات')); return; }
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.85 });
    if (r.canceled || !r.assets?.length) return;
    const uri = await keepPhoto(r.assets[0].uri);
    setDevice({ wallpaper: 'photo', wallPhoto: uri });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 14 }}>
        <T w="bold" size={30} style={{ lineHeight: 42 }}>{tr('خلفية المحادثة')}</T>

        {/* معاينة */}
        <View style={{ height: 230, borderRadius: 22, overflow: 'hidden', borderWidth: 1, borderColor: colors.line }}>
          <WallArt wall={current} photo={device.wallPhoto} blur={device.wallBlur} scheme={scheme} idSuffix="pv" />
          <View style={{ flex: 1, justifyContent: 'flex-end', padding: 12, gap: 6 }}>
            <Bubble text={tr('صباح الخير يا كابتن 💪')} walled={current.kind !== 'none'} />
            <Bubble mine text={tr('صباح النور، كيف كان التمرين اليوم؟')} walled={current.kind !== 'none'} />
          </View>
        </View>

        <Card style={{ paddingVertical: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: colors.line, opacity: current.kind === 'photo' ? 1 : 0.45 }}>
            <View style={{ flex: 1 }}>
              <T w="medium" size={16}>{tr('ضبابية')}</T>
              <T size={13} color={colors.muted}>{tr('للصور فقط، لتكون الرسائل أوضح')}</T>
            </View>
            <Switch disabled={current.kind !== 'photo'} value={!!device.wallBlur} onValueChange={(v) => setDevice({ wallBlur: v })} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={tr('ضبابية')} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
            <View style={{ flex: 1 }}>
              <T w="medium" size={16}>{tr('متحركة')}</T>
              <T size={13} color={colors.muted}>{tr('تتحرك الخلفية قليلاً مع إمالة الهاتف')}</T>
            </View>
            <Switch value={!!device.wallMotion} onValueChange={(v) => setDevice({ wallMotion: v })} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={tr('متحركة')} />
          </View>
        </Card>

        <Pressable onPress={fromPhotos} accessibilityRole="button" style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.card, borderRadius: 16, padding: 14, opacity: pressed ? 0.7 : 1 })}>
          <Ionicons name="images" size={22} color={colors.accent} />
          <T w="semibold" size={16} color={colors.accent} style={{ flex: 1 }}>{tr('اختيار صورة من الألبوم')}</T>
          <Ionicons name={chev.next} size={18} color={colors.chevron} />
        </Pressable>

        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
          {(device.wallPhoto ? [{ id: 'photo', kind: 'photo' as const }, ...WALLS] : WALLS).map((w) => {
            const on = current.id === w.id;
            return (
              <Pressable key={w.id} onPress={() => pick(w.id)} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={w.id === 'none' ? tr('بدون خلفية') : w.id}
                style={{ width: cell, height: cell * 1.6, borderRadius: 14, overflow: 'hidden', borderWidth: on ? 3 : 1, borderColor: on ? colors.accent : colors.line }}>
                <WallArt wall={w} photo={device.wallPhoto} scheme={scheme} idSuffix="g" />
                {w.id === 'none' ? <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><T w="semibold" size={13} color={colors.muted}>{tr('بدون')}</T></View> : null}
                {on ? <View style={{ position: 'absolute', bottom: 8, alignSelf: 'center', width: 26, height: 26, borderRadius: 13, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="checkmark" size={18} color="#fff" /></View> : null}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}
