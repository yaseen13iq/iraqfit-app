// المظهر: تلقائي حسب الجهاز، فاتح، أو داكن
import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Card } from '@/components/ui';
import { colors, light, dark, chev, ACCENTS } from '@/lib/theme';
import { Image } from 'expo-image';
import { SettingsRow } from '@/components/SettingsRow';
import { appIcons } from '@/lib/appIcons';
import { useTheme, type ThemePref } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

// معاينة صغيرة لشكل المحادثة بكل وضع
function Preview({ p, half }: { p: typeof light; half?: typeof light }) {
  useTheme();
  const box = (q: typeof light) => (
    <View style={{ flex: 1, backgroundColor: q.bg, padding: 8, gap: 5, justifyContent: 'flex-end' }}>
      <View style={{ alignSelf: 'flex-end', width: '62%', height: 12, borderRadius: 6, backgroundColor: q.bubble }} />
      <View style={{ alignSelf: 'flex-start', width: '55%', height: 12, borderRadius: 6, backgroundColor: q.accent }} />
      <View style={{ height: 14, borderRadius: 7, backgroundColor: q.card, marginTop: 4 }} />
    </View>
  );
  return (
    <View style={{ height: 112, borderRadius: 14, overflow: 'hidden', flexDirection: 'row', direction: 'ltr', borderWidth: 1, borderColor: colors.line }}>
      {box(p)}
      {half ? box(half) : null}
    </View>
  );
}

const OPTIONS = (): [ThemePref, string, string][] => ([['system', tr('تلقائي'), tr('حسب إعداد الجهاز')], ['light', tr('فاتح'), tr('دائماً')], ['dark', tr('داكن'), tr('دائماً')]]);

const SIZES = [14, 15, 16.5, 18, 20, 22];
const ICON_LIST: { name: string | null; file: any; label: string }[] = [
  { name: null, file: require('../../assets/icon.png'), label: 'الأساسية' },
  { name: 'Light', file: require('../../assets/icons/light.png'), label: 'فاتحة' },
  { name: 'Indigo', file: require('../../assets/icons/indigo.png'), label: 'نيلي' },
  { name: 'Ocean', file: require('../../assets/icons/ocean.png'), label: 'أزرق' },
  { name: 'Emerald', file: require('../../assets/icons/emerald.png'), label: 'أخضر' },
  { name: 'Sunset', file: require('../../assets/icons/sunset.png'), label: 'غروب' },
  { name: 'Mono', file: require('../../assets/icons/mono.png'), label: 'أسود' }
];

// حجم خط الرسائل: شريط بخطوات مثل تيليجرام
function SizeSlider({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  useTheme();
  const idx = Math.max(0, SIZES.indexOf(value) === -1 ? 2 : SIZES.indexOf(value));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, direction: 'ltr' }}>
      <T w="semibold" size={13} color={colors.muted}>A</T>
      <View style={{ flex: 1, height: 36, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View style={{ position: 'absolute', left: 8, right: 8, height: 3, borderRadius: 2, backgroundColor: colors.track }} />
        <View style={{ position: 'absolute', left: 8, width: `${(idx / (SIZES.length - 1)) * 100}%`, maxWidth: '96%', height: 3, borderRadius: 2, backgroundColor: colors.accent }} />
        {SIZES.map((v, i) => (
          <Pressable key={v} onPress={() => { Haptics.selectionAsync().catch(() => {}); onChange(v); }} accessibilityRole="adjustable" accessibilityLabel={tr('حجم الخط {0}', v)} hitSlop={8}
            style={{ width: 18, height: 36, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: i === idx ? 22 : 8, height: i === idx ? 22 : 8, borderRadius: 11, backgroundColor: i <= idx ? colors.accent : colors.track, borderWidth: i === idx ? 3 : 0, borderColor: '#fff', shadowColor: '#000', shadowOpacity: i === idx ? 0.2 : 0, shadowRadius: 3 }} />
          </Pressable>
        ))}
      </View>
      <T w="semibold" size={20} color={colors.muted}>A</T>
    </View>
  );
}

export default function AppearanceScreen() {
  const insets = useSafeAreaInsets();
  const { pref, setPref, scheme, accent, setAccent, device, setDevice } = useTheme();
  const fs = device.chatFont || 16.5;
  const icons = appIcons();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 14 }}>
        <T w="bold" size={30} style={{ lineHeight: 42 }}>{tr('المظهر')}</T>
        <Card style={{ gap: 12 }}>
          <T w="semibold" size={16}>{tr('الوضع')}</T>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            {OPTIONS().map(([k, label, sub]) => {
              const on = pref === k;
              return (
                <Pressable key={k} onPress={() => { Haptics.selectionAsync().catch(() => {}); setPref(k); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={label}
                  style={{ flex: 1, gap: 8, alignItems: 'center' }}>
                  <View style={{ width: '100%', borderRadius: 17, padding: 2, borderWidth: 2, borderColor: on ? colors.accent : 'transparent' }}>
                    <Preview p={k === 'dark' ? dark : light} half={k === 'system' ? dark : undefined} />
                  </View>
                  <View style={{ alignItems: 'center' }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                      <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={18} color={on ? colors.accent : colors.faint} />
                      <T w="semibold" size={14}>{label}</T>
                    </View>
                    <T size={11} color={colors.muted}>{sub}</T>
                  </View>
                </Pressable>
              );
            })}
          </View>
        </Card>
        <T size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>
          {pref === 'system' ? tr('هسه الجهاز على الوضع {0}، والتطبيق يتبدّل وياه تلقائياً.', scheme === 'dark' ? tr('الداكن') : tr('الفاتح')) : tr('التطبيق يبقى على هذا الوضع حتى لو تغيّر وضع الجهاز.')}
        </T>

        <Card style={{ gap: 12 }}>
          <T w="semibold" size={16}>{tr('لون التطبيق')}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, direction: 'ltr' }}>
            {Object.entries(ACCENTS).map(([k, a]) => {
              const on = accent === k;
              return (
                <Pressable key={k} onPress={() => { Haptics.selectionAsync().catch(() => {}); setAccent(k); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={tr(a.name)}
                  style={{ width: 44, height: 44, borderRadius: 22, borderWidth: on ? 3 : 0, borderColor: scheme === 'dark' ? a.dark : a.light, padding: 3 }}>
                  <View style={{ flex: 1, borderRadius: 20, backgroundColor: scheme === 'dark' ? a.dark : a.light, alignItems: 'center', justifyContent: 'center' }}>
                    {on ? <Ionicons name="checkmark" size={18} color="#fff" /> : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </Card>

        <Card style={{ gap: 6 }}>
          <T w="semibold" size={16}>{tr('حجم خط الرسائل')}</T>
          <View style={{ alignSelf: 'flex-end', backgroundColor: colors.accent, borderRadius: 18, paddingHorizontal: 12, paddingVertical: 7, marginVertical: 6 }}>
            <T size={fs} color="#fff" style={{ lineHeight: Math.round(fs * 1.45) }}>{tr('هذا شكل الرسائل بالمحادثة')}</T>
          </View>
          <SizeSlider value={fs} onChange={(v) => setDevice({ chatFont: v })} />
        </Card>

        <Card style={{ paddingVertical: 4 }}>
          <SettingsRow icon="image" color="#10B981" label={tr('خلفية المحادثة')} onPress={() => router.push('/wallpaper')} last />
        </Card>

        {icons.supported ? (
          <Card style={{ gap: 12 }}>
            <T w="semibold" size={16}>{tr('أيقونة التطبيق')}</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
              {ICON_LIST.map((ic) => {
                const on = (device.appIcon ?? null) === ic.name;
                return (
                  <Pressable key={ic.label} onPress={async () => { Haptics.selectionAsync().catch(() => {}); if (await icons.set(ic.name)) setDevice({ appIcon: ic.name }); }} accessibilityRole="radio" accessibilityState={{ selected: on }} accessibilityLabel={tr(ic.label)}
                    style={{ alignItems: 'center', gap: 6, width: 68 }}>
                    <View style={{ borderRadius: 18, padding: 2, borderWidth: 2, borderColor: on ? colors.accent : 'transparent' }}>
                      <Image source={ic.file} style={{ width: 58, height: 58, borderRadius: 14 }} />
                    </View>
                    <T size={12} color={on ? colors.accent : colors.muted}>{tr(ic.label)}</T>
                  </Pressable>
                );
              })}
            </View>
          </Card>
        ) : null}
      </ScrollView>
    </View>
  );
}
