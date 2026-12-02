// ملصقات عراق فيت المرسومة داخل التطبيق + «ملصقاتي» (صور المستخدم من الألبوم أو الملفات مع نص ولون وإطار)
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Stop } from 'react-native-svg';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import { T } from '../ui';
import { Modal } from '../Modal';
import { Press } from '../Press';
import { colors, fonts } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { isRTL, tr } from '@/lib/i18n';
import { confirm, notice } from '@/lib/confirm';
import { releaseLocal } from '@/lib/cleanup';
import { addSticker, editSticker, loadStickers, prepareSticker, removeSticker, stickersLoaded, useMyStickers } from '@/lib/stickers';

export const STICKERS: { id: string; emoji: string; text: string; c: [string, string] }[] = [
  { id: 'great_job', emoji: '💪', text: 'أحسنت', c: ['#7C74FF', '#4338CA'] },
  { id: 'beast', emoji: '🔥', text: 'رائع!', c: ['#FB7185', '#EA580C'] },
  { id: 'keep_going', emoji: '🚀', text: 'استمر', c: ['#38BDF8', '#1D4ED8'] },
  { id: 'workout_time', emoji: '🏋️', text: 'وقت التمرين', c: ['#34D399', '#047857'] },
  { id: 'champion', emoji: '🏆', text: 'بطل', c: ['#FBBF24', '#D97706'] },
  { id: 'proud', emoji: '👏', text: 'فخور بك', c: ['#C4B5FD', '#7C3AED'] },
  { id: 'drink_water', emoji: '💧', text: 'اشرب الماء', c: ['#67E8F9', '#0E7490'] },
  { id: 'sleep_well', emoji: '😴', text: 'نم جيداً', c: ['#A5B4FC', '#3730A3'] },
  { id: 'done_today', emoji: '✅', text: 'أنجزت تمرين اليوم', c: ['#86EFAC', '#15803D'] },
  { id: 'good_morning', emoji: '☀️', text: 'صباح النشاط', c: ['#FDE047', '#F97316'] },
  { id: 'no_excuses', emoji: '⛔', text: 'بلا أعذار', c: ['#FCA5A5', '#B91C1C'] },
  { id: 'protein', emoji: '🥩', text: 'بروتين!', c: ['#FDA4AF', '#BE123C'] },
  { id: 'thanks_coach', emoji: '🙏', text: 'شكراً يا مدرب', c: ['#5EEAD4', '#0F766E'] },
  { id: 'tired', emoji: '🥵', text: 'تعبت لكني أكملت', c: ['#FDBA74', '#C2410C'] },
  { id: 'new_pr', emoji: '📈', text: 'رقم قياسي جديد', c: ['#93C5FD', '#1E40AF'] },
  { id: 'love_it', emoji: '❤️', text: 'أعجبني', c: ['#F9A8D4', '#DB2777'] }
];
export const stickerById = (id?: string) => STICKERS.find((s) => s.id === id);

// ملصق مقصوص مثل ملصقات تيليجرام: دائرة ملوّنة بحافة بيضاء، إيموجي كبير، وشريط نص مائل
export function Sticker({ id, size = 150 }: { id: string; size?: number }) {
  useTheme();
  const s = stickerById(id);
  if (!s) return <T size={40}>🙂</T>;
  const gid = 'st-' + s.id + '-' + size;
  const d = size * 0.8;
  return (
    <View style={{ width: size, height: size, alignItems: 'center' }} accessibilityLabel={tr(s.text)}>
      <View style={{ width: d, height: d, marginTop: size * 0.01, shadowColor: s.c[1], shadowOpacity: 0.35, shadowRadius: size * 0.06, shadowOffset: { width: 0, height: size * 0.03 }, elevation: 4, borderRadius: d / 2 }}>
        <Svg width={d} height={d}>
          <Defs>
            <LinearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={s.c[0]} /><Stop offset="1" stopColor={s.c[1]} /></LinearGradient>
          </Defs>
          <Circle cx={d / 2} cy={d / 2} r={d / 2} fill="#fff" />
          <Circle cx={d / 2} cy={d / 2} r={d / 2 - size * 0.04} fill={`url(#${gid})`} />
          <Circle cx={d * 0.36} cy={d * 0.3} r={d * 0.16} fill="#fff" opacity={0.16} />
        </Svg>
        <View style={{ position: 'absolute', top: 0, bottom: d * 0.08, left: 0, right: 0, alignItems: 'center', justifyContent: 'center' }}>
          <T size={size * 0.38} style={{ lineHeight: size * 0.48 }}>{s.emoji}</T>
        </View>
      </View>
      <View style={{ position: 'absolute', bottom: size * 0.03, maxWidth: size * 0.98, backgroundColor: '#fff', borderRadius: size * 0.1, paddingHorizontal: size * 0.07, paddingVertical: size * 0.012, transform: [{ rotate: '-4deg' }], borderWidth: Math.max(1.5, size * 0.016), borderColor: s.c[1], shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 2 }}>
        <T w="bold" size={Math.round(size * 0.115)} color={s.c[1]} numberOfLines={1} adjustsFontSizeToFit style={{ lineHeight: size * 0.17, textAlign: 'center' }}>{tr(s.text)}</T>
      </View>
    </View>
  );
}

// ملصق من صور المستخدم
export function CustomSticker({ url, caption, color = '#FFFFFF', outline = true, size = 150 }: { url?: string; caption?: string; color?: string; outline?: boolean; size?: number }) {
  const light = isLight(color);
  return (
    <View style={{ width: size, height: size, shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: size * 0.05, shadowOffset: { width: 0, height: size * 0.02 }, elevation: 3 }}>
      <Image source={url ? { uri: url } : undefined} style={{ width: size, height: size, borderRadius: size * 0.16, borderWidth: outline ? Math.max(2, size * 0.035) : 0, borderColor: '#fff' }} contentFit="cover" transition={120} />
      {caption ? (
        <T w="bold" size={Math.max(11, Math.round(size * 0.125))} color={color} numberOfLines={2} adjustsFontSizeToFit
          style={{ position: 'absolute', bottom: size * 0.07, left: size * 0.07, right: size * 0.07, textAlign: 'center', lineHeight: size * 0.17, textShadowColor: light ? 'rgba(0,0,0,0.9)' : 'rgba(255,255,255,0.95)', textShadowRadius: 5, textShadowOffset: { width: 0, height: 1 } }}>
          {caption}
        </T>
      ) : null}
    </View>
  );
}
const isLight = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114 > 150;
};

const CAPTION_COLORS = ['#FFFFFF', '#111111', '#FFD60A', '#FF453A', '#30D158', '#0A84FF', '#BF5AF2', '#FF9F0A'];
type Draft = { id?: string; uri: string; type?: string; w?: number; h?: number; caption: string; color: string; outline: boolean };

export function StickerSheet({ visible, onClose, onPick }: { visible: boolean; onClose: () => void; onPick: (body: string) => void }) {
  useTheme();
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const mine = useMyStickers();
  const [tab, setTab] = useState<'app' | 'mine'>('app');
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(false);

  const openMine = () => {
    setTab('mine');
    if (!stickersLoaded()) { setLoading(true); loadStickers().catch(() => {}).finally(() => setLoading(false)); }
  };
  const pick = (body: string) => { onClose(); onPick(body); };

  const fromPhotos = async () => {
    const p = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!p.granted) { notice(tr('الصلاحية مطلوبة'), tr('فعّل الوصول إلى الصور من الإعدادات')); return; }
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 1 });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    setDraft({ uri: a.uri, type: a.mimeType || 'image/jpeg', w: a.width, h: a.height, caption: '', color: '#FFFFFF', outline: true });
  };
  const fromFiles = async () => {
    const r = await DocumentPicker.getDocumentAsync({ type: ['image/png', 'image/webp', 'image/jpeg', 'image/gif'], copyToCacheDirectory: true });
    if (r.canceled || !r.assets?.length) return;
    const a = r.assets[0];
    const type = a.mimeType || (/\.png$/i.test(a.name) ? 'image/png' : /\.webp$/i.test(a.name) ? 'image/webp' : /\.gif$/i.test(a.name) ? 'image/gif' : 'image/jpeg');
    if (type === 'image/gif' && (a.size || 0) > 3 * 1024 * 1024) { notice(tr('الملف كبير'), tr('الحد الأقصى للملصق المتحرك 3 ميغابايت')); return; }
    setDraft({ uri: a.uri, type, caption: '', color: '#FFFFFF', outline: type === 'image/jpeg' });
  };

  const save = async () => {
    if (!draft) return;
    setBusy(true);
    try {
      if (draft.id) await editSticker(draft.id, { caption: draft.caption.trim(), color: draft.color, outline: draft.outline });
      else {
        const img = await prepareSticker(draft.uri, draft.type || 'image/jpeg', draft.w, draft.h);
        await addSticker(img.uri, img.type, draft.caption.trim(), draft.color, draft.outline);
        if (img.uri !== draft.uri) releaseLocal(draft.uri);
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      setDraft(null);
    } catch (e: any) { notice(tr('تعذّر حفظ الملصق'), e.message); } finally { setBusy(false); }
  };
  const del = async () => {
    if (!draft?.id) return;
    if (!(await confirm(tr('حذف الملصق'), tr('سيُحذف من ملصقاتك، وتبقى الرسائل المرسلة كما هي.'), tr('حذف'), true))) return;
    removeSticker(draft.id);
    setDraft(null);
  };

  const tile = 82;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => (draft ? setDraft(null) : onClose())}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.3)' }} onPress={onClose} />
      <View style={{ backgroundColor: colors.sheetBg, borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingTop: 10, paddingBottom: insets.bottom + 8, height: Math.min(height * 0.62, 560) }}>
        <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: colors.handle, marginBottom: 10 }} />
        <View style={{ flexDirection: 'row', alignSelf: 'center', backgroundColor: colors.field, borderRadius: 12, padding: 3, marginBottom: 8 }}>
          {([['app', tr('ملصقات عراق فيت')], ['mine', tr('ملصقاتي')]] as const).map(([k, label]) => (
            <Press key={k} haptic="select" onPress={() => (k === 'mine' ? openMine() : setTab('app'))} accessibilityRole="tab" accessibilityState={{ selected: tab === k }}
              style={{ paddingHorizontal: 16, paddingVertical: 7, borderRadius: 10, backgroundColor: tab === k ? colors.card : 'transparent' }}>
              <T w={tab === k ? 'bold' : 'medium'} size={14} color={tab === k ? colors.text : colors.muted}>{label}</T>
            </Press>
          ))}
        </View>
        {tab === 'app' ? (
          <ScrollView contentContainerStyle={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', paddingHorizontal: 8, paddingBottom: 12 }}>
            {STICKERS.map((s) => (
              <Press key={s.id} scale={0.9} onPress={() => pick(s.id)} accessibilityRole="button" accessibilityLabel={tr(s.text)} style={{ padding: 5 }}>
                <Sticker id={s.id} size={tile} />
              </Press>
            ))}
          </ScrollView>
        ) : (
          <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 12 }}>
            <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
              <Press onPress={fromPhotos} accessibilityRole="button" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.accentSoft }}>
                <Ionicons name="images" size={18} color={colors.accent} /><T w="semibold" size={14} color={colors.accent}>{tr('من الصور')}</T>
              </Press>
              <Press onPress={fromFiles} accessibilityRole="button" style={{ flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 14, backgroundColor: colors.accentSoft }}>
                <Ionicons name="folder-open" size={18} color={colors.accent} /><T w="semibold" size={14} color={colors.accent}>{tr('من الملفات')}</T>
              </Press>
            </View>
            {loading ? <ActivityIndicator color={colors.accent} style={{ marginTop: 24 }} /> : !mine.length ? (
              <View style={{ alignItems: 'center', paddingVertical: 28, gap: 6 }}>
                <Ionicons name="happy-outline" size={40} color={colors.faint} />
                <T w="semibold" size={15}>{tr('لا توجد ملصقات بعد')}</T>
                <T size={13} color={colors.muted} style={{ textAlign: 'center', maxWidth: 280 }}>{tr('أضف صورة من الألبوم أو ملف PNG أو WEBP، واكتب عليها نصاً إن شئت. اضغط مطولاً على أي ملصق لتعديله.')}</T>
              </View>
            ) : (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' }}>
                {mine.map((s) => (
                  <Press key={s.id} scale={0.9} onPress={() => pick('custom:' + s.id)} onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); setDraft({ id: s.id, uri: s.url, caption: s.caption, color: s.color, outline: s.outline }); }}
                    accessibilityRole="button" accessibilityLabel={s.caption || tr('ملصق')} accessibilityHint={tr('اضغط مطولاً للتعديل')} style={{ padding: 6 }}>
                    <CustomSticker url={s.url} caption={s.caption} color={s.color} outline={s.outline} size={tile} />
                  </Press>
                ))}
              </View>
            )}
          </ScrollView>
        )}
      </View>

      {draft ? (
        <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(0,0,0,0.55)', paddingTop: insets.top + 24, paddingHorizontal: 18 }}>
          <View style={{ backgroundColor: colors.sheetBg, borderRadius: 26, padding: 18, gap: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Press onPress={() => setDraft(null)} haptic={false} accessibilityRole="button" hitSlop={10}><T w="medium" size={15} color={colors.muted}>{tr('إلغاء')}</T></Press>
              <T w="bold" size={16}>{draft.id ? tr('تعديل الملصق') : tr('ملصق جديد')}</T>
              <Press onPress={save} disabled={busy} accessibilityRole="button" hitSlop={10}>{busy ? <ActivityIndicator color={colors.accent} /> : <T w="bold" size={15} color={colors.accent}>{tr('حفظ')}</T>}</Press>
            </View>
            <View style={{ alignSelf: 'center' }}>
              <CustomSticker url={draft.uri} caption={draft.caption.trim()} color={draft.color} outline={draft.outline} size={168} />
            </View>
            <TextInput value={draft.caption} onChangeText={(t) => setDraft((d) => d && { ...d, caption: t.slice(0, 40) })} placeholder={tr('نص على الملصق (اختياري)')} placeholderTextColor={colors.faint}
              style={{ backgroundColor: colors.field, borderRadius: 14, paddingHorizontal: 14, paddingVertical: 12, fontSize: 16, color: colors.text, textAlign: isRTL() ? 'right' : 'left', fontFamily: fonts.regular }} maxLength={40} returnKeyType="done" />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {CAPTION_COLORS.map((c) => (
                <Press key={c} haptic="select" scale={0.85} onPress={() => setDraft((d) => d && { ...d, color: c })} accessibilityRole="button" accessibilityLabel={tr('لون النص')} accessibilityState={{ selected: draft.color === c }}
                  style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: c, borderWidth: draft.color === c ? 3 : 1, borderColor: draft.color === c ? colors.accent : colors.line }} />
              ))}
            </View>
            <Press haptic="select" onPress={() => setDraft((d) => d && { ...d, outline: !d.outline })} accessibilityRole="switch" accessibilityState={{ checked: draft.outline }}
              style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 4 }}>
              <T w="medium" size={15}>{tr('إطار أبيض')}</T>
              <View style={{ width: 48, height: 28, borderRadius: 14, padding: 3, backgroundColor: draft.outline ? colors.accent : colors.field, alignItems: draft.outline ? 'flex-end' : 'flex-start' }}>
                <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff' }} />
              </View>
            </Press>
            {draft.id ? (
              <Press onPress={del} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, paddingVertical: 10 }}>
                <Ionicons name="trash-outline" size={17} color={colors.danger} /><T w="semibold" size={14} color={colors.danger}>{tr('حذف الملصق')}</T>
              </Press>
            ) : null}
          </View>
        </View>
      ) : null}
    </Modal>
  );
}

// رسالة كلها إيموجي (1 إلى 3) تنعرض كبيرة بدون فقاعة مثل تيليجرام
const EMOJI_ONLY = /^(?:\p{Extended_Pictographic}(?:️|‍\p{Extended_Pictographic}|[\u{1F3FB}-\u{1F3FF}])*\s*){1,3}$/u;
export const isBigEmoji = (s?: string) => !!s && s.length <= 24 && EMOJI_ONLY.test(s.trim());
