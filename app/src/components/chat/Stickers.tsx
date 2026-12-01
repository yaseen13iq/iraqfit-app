// ملصقات عراق فيت: مرسومة داخل التطبيق (ما تحتاج تحميل)، تنرسل كرسالة «ملصق»
import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { T } from '../ui';
import { Modal } from '../Modal';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export const STICKERS: { id: string; emoji: string; text: string; c: [string, string] }[] = [
  { id: 'great_job', emoji: '💪', text: 'عاشت إيدك', c: ['#6D64F7', '#3F36C9'] },
  { id: 'beast', emoji: '🔥', text: 'وحش!', c: ['#FB7185', '#F97316'] },
  { id: 'keep_going', emoji: '🚀', text: 'استمر', c: ['#38BDF8', '#2563EB'] },
  { id: 'workout_time', emoji: '🏋️', text: 'يلا تمرين', c: ['#34D399', '#0E7C66'] },
  { id: 'champion', emoji: '🏆', text: 'بطل', c: ['#F59E0B', '#EA580C'] },
  { id: 'proud', emoji: '👏', text: 'فخور بيك', c: ['#A78BFA', '#7C3AED'] },
  { id: 'drink_water', emoji: '💧', text: 'اشرب مي', c: ['#67E8F9', '#0891B2'] },
  { id: 'sleep_well', emoji: '😴', text: 'نام زين', c: ['#818CF8', '#312E81'] },
  { id: 'done_today', emoji: '✅', text: 'تمرين اليوم تم', c: ['#4ADE80', '#15803D'] },
  { id: 'good_morning', emoji: '☀️', text: 'صباح النشاط', c: ['#FDE047', '#F97316'] },
  { id: 'no_excuses', emoji: '⛔', text: 'بلا أعذار', c: ['#F87171', '#B91C1C'] },
  { id: 'protein', emoji: '🥩', text: 'بروتين!', c: ['#FDA4AF', '#BE123C'] },
  { id: 'thanks_coach', emoji: '🙏', text: 'شكراً كابتن', c: ['#5EEAD4', '#0F766E'] },
  { id: 'tired', emoji: '🥵', text: 'تعبت بس كملت', c: ['#FDBA74', '#C2410C'] },
  { id: 'new_pr', emoji: '📈', text: 'رقم جديد!', c: ['#93C5FD', '#1D4ED8'] },
  { id: 'love_it', emoji: '❤️', text: 'حبيت', c: ['#F9A8D4', '#DB2777'] }
];
export const stickerById = (id?: string) => STICKERS.find((s) => s.id === id);

export function Sticker({ id, size = 150 }: { id: string; size?: number }) {
  useTheme();
  const s = stickerById(id);
  if (!s) return <T size={40}>🙂</T>;
  const gid = 'st-' + s.id;
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-3deg' }] }} accessibilityLabel={tr(s.text)}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Defs>
          <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={s.c[0]} /><Stop offset="1" stopColor={s.c[1]} /></LinearGradient>
        </Defs>
        <Rect x={size * 0.04} y={size * 0.04} width={size * 0.92} height={size * 0.92} rx={size * 0.26} fill="#fff" />
        <Rect x={size * 0.08} y={size * 0.08} width={size * 0.84} height={size * 0.84} rx={size * 0.22} fill={`url(#${gid})`} />
      </Svg>
      <T size={size * 0.34} style={{ lineHeight: size * 0.44 }}>{s.emoji}</T>
      <T w="bold" size={Math.round(size * 0.12)} color="#fff" numberOfLines={1} adjustsFontSizeToFit style={{ lineHeight: size * 0.18, maxWidth: size * 0.8, textAlign: 'center', textShadowColor: 'rgba(0,0,0,0.25)', textShadowRadius: 3, textShadowOffset: { width: 0, height: 1 } }}>{tr(s.text)}</T>
    </View>
  );
}

export function StickerSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (id: string) => void }) {
  useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' }} onPress={onClose} />
      <View style={{ backgroundColor: colors.sheetBg, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10, paddingBottom: insets.bottom + 8, maxHeight: '62%' }}>
        <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: colors.handle, marginBottom: 8 }} />
        <T w="bold" size={16} style={{ textAlign: 'center', marginBottom: 6 }}>{tr('ملصقات')}</T>
        <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', paddingHorizontal: 8, paddingBottom: 12 }}>
          {STICKERS.map((s) => (
            <Pressable key={s.id} onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {}); onClose(); onPick(s.id); }} accessibilityRole="button" accessibilityLabel={tr(s.text)}
              style={({ pressed }) => ({ padding: 4, transform: [{ scale: pressed ? 0.92 : 1 }] })}>
              <Sticker id={s.id} size={86} />
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

// رسالة كلها إيموجي (1 إلى 3) تنعرض كبيرة بدون فقاعة مثل تيليجرام
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*\s*){1,3}$/u;
export const isBigEmoji = (s?: string) => !!s && s.length <= 24 && EMOJI_ONLY.test(s.trim());
