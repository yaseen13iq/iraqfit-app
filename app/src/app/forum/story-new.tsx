/* eslint-disable react-hooks/refs -- السحب والرسم يحدّثون مراجع خارج الرندر */
// محرر القصة: صور متعددة أو فيديو (35 ثانية)، نصوص بألوان وخلفية تنسحب وتنحذف، رسم بالإصبع مع تراجع، ونشر كل وحدة كقصة
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, PanResponder, Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useVideoPlayer, VideoView } from 'expo-video';
import Svg, { Path } from 'react-native-svg';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T } from '@/components/ui';
import { StoryLayers, TextLayerView, STORY_COLORS, VB_W, VB_H, BASE_W } from '@/components/forum/StoryLayers';
import { tr } from '@/lib/i18n';
import { fapi, forumUpload, useForum, type FLayer } from '@/lib/forum';
import { confirm, notice } from '@/lib/confirm';

type TextL = Extract<FLayer, { type: 'text' }>;
type Item = { uri: string; type: 'image' | 'video'; mime: string; width?: number; height?: number; duration?: number; layers: FLayer[] };
const MAX_VIDEO = 35;

function EditorVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (p) => { p.loop = true; p.muted = true; p.play(); });
  return <VideoView player={player} style={{ width: '100%', height: '100%' }} contentFit="contain" nativeControls={false} />;
}

function Round({ icon, onPress, label, active, mci }: { icon: any; onPress: () => void; label: string; active?: boolean; mci?: boolean }) {
  const I: any = mci ? MaterialCommunityIcons : Ionicons;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={6} style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: active ? '#fff' : 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' }}>
      <I name={icon} size={22} color={active ? '#000' : '#fff'} />
    </Pressable>
  );
}

// نص يتحرك بالسحب: ضغطة قصيرة تفتح التعديل، والسحب لسلة المهملات يحذفه
function DraggableText({ l, w, h, onMove, onEdit, onDragState }: { l: TextL; w: number; h: number; onMove: (x: number, y: number, del: boolean) => void; onEdit: () => void; onDragState: (on: boolean, overTrash: boolean) => void }) {
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const start = useRef({ x: l.x, y: l.y });
  const cur = useRef({ x: l.x, y: l.y });
  const moved = useRef(false);
  const cb = useRef({ onMove, onEdit, onDragState, l, w, h });
  cb.current = { onMove, onEdit, onDragState, l, w, h };
  const pr = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { start.current = { x: cb.current.l.x, y: cb.current.l.y }; cur.current = start.current; moved.current = false; },
    onPanResponderMove: (_, g) => {
      if (Math.abs(g.dx) + Math.abs(g.dy) > 6) moved.current = true;
      if (!moved.current) return;
      const x = Math.min(0.98, Math.max(0.02, start.current.x + g.dx / cb.current.w));
      const y = Math.min(0.98, Math.max(0.02, start.current.y + g.dy / cb.current.h));
      cur.current = { x, y };
      setPos({ x, y });
      cb.current.onDragState(true, y > 0.86);
    },
    onPanResponderRelease: () => {
      cb.current.onDragState(false, false);
      if (!moved.current) { cb.current.onEdit(); return; }
      setPos(null);
      cb.current.onMove(cur.current.x, cur.current.y, cur.current.y > 0.86);
    },
    onPanResponderTerminate: () => { cb.current.onDragState(false, false); setPos(null); }
  }), []);
  const p = pos || { x: l.x, y: l.y };
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, top: 0, width: w, height: h, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: (p.x - 0.5) * w }, { translateY: (p.y - 0.5) * h }] }}>
      <View {...pr.panHandlers} style={{ maxWidth: w * 0.9, opacity: pos && pos.y > 0.86 ? 0.4 : 1 }}>
        <TextLayerView l={l} scale={w / BASE_W} />
      </View>
    </View>
  );
}

export default function StoryNew() {
  const insets = useSafeAreaInsets();
  const { width: W, height: H } = useWindowDimensions();
  const { me } = useForum();
  const [items, setItems] = useState<Item[]>([]);
  const [cur, setCur] = useState(0);
  const [mode, setMode] = useState<'idle' | 'text' | 'draw'>('idle');
  const [edit, setEdit] = useState<{ i: number | null; text: string; color: string; bg: boolean; size: number }>({ i: null, text: '', color: '#FFFFFF', bg: false, size: 30 });
  const [pen, setPen] = useState({ color: '#FFFFFF', width: 6 });
  const [live, setLive] = useState('');
  const [drag, setDrag] = useState({ on: false, trash: false });
  const [busy, setBusy] = useState('');
  const [protect, setProtect] = useState(me?.privacy.protectStories ?? true);
  const pts = useRef<number[][]>([]);
  const origin = useRef({ x: 0, y: 0 });

  const boxW = Math.min(W - 16, (H - insets.top - insets.bottom - 150) * (9 / 16));
  const boxH = boxW * (16 / 9);
  const item = items[cur];

  const pick = useCallback(async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images', 'videos'], allowsMultipleSelection: true, selectionLimit: 10, quality: 0.85, videoMaxDuration: MAX_VIDEO });
    if (r.canceled) return;
    const long = r.assets.filter((a) => a.type === 'video' && a.duration && a.duration / 1000 > MAX_VIDEO + 0.5);
    if (long.length) notice(tr('فيديو طويل'), tr('المدة القصوى لفيديو القصة {0} ثانية. قصّه ثم اختره مجدداً.', MAX_VIDEO));
    const add: Item[] = r.assets.filter((a) => !long.includes(a)).map((a) => ({ uri: a.uri, type: a.type === 'video' ? 'video' : 'image', mime: a.mimeType || (a.type === 'video' ? 'video/mp4' : 'image/jpeg'), width: a.width, height: a.height, duration: a.duration ? a.duration / 1000 : undefined, layers: [] }));
        setItems((x) => [...x, ...add].slice(0, 10));
  }, []);
  useEffect(() => { if (Platform.OS === 'web') return; const t = setTimeout(pick, 300); return () => clearTimeout(t); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setLayers = (fn: (l: FLayer[]) => FLayer[]) => setItems((x) => x.map((it, i) => (i === cur ? { ...it, layers: fn(it.layers) } : it)));
  const openText = (i: number | null) => {
    if (i === null) setEdit({ i: null, text: '', color: '#FFFFFF', bg: false, size: 30 });
    else { const l = item.layers[i] as TextL; setEdit({ i, text: l.text, color: colorOfLayer(l), bg: !!l.bg, size: l.size }); }
    setMode('text');
  };
  const bgFor = (c: string) => (c === '#FFFFFF' ? '#111111' : c);
  const fgFor = (c: string, bg: boolean) => (bg ? (c === '#FFFFFF' || c === '#FACC15' ? '#111111' : '#FFFFFF') : c);
  const doneText = () => {
    const t = edit.text.trim();
    setLayers((ls) => {
      if (edit.i !== null) {
        if (!t) return ls.filter((_, j) => j !== edit.i);
        return ls.map((l, j) => (j === edit.i ? { ...(l as TextL), text: t, color: fgFor(edit.color, edit.bg), bg: edit.bg ? bgFor(edit.color) : null, size: edit.size } : l));
      }
      return t ? [...ls, { type: 'text', text: t, x: 0.5, y: 0.42, size: edit.size, color: fgFor(edit.color, edit.bg), bg: edit.bg ? bgFor(edit.color) : null, rot: 0, scale: 1 }] : ls;
    });
    setMode('idle');
  };
  // اللون المختار بالتعديل يرجع للّون الأصلي إذا النص عليه خلفية
  const colorOfLayer = (l: TextL) => (l.bg ? (l.bg === '#111111' ? '#FFFFFF' : l.bg) : l.color);

  const drawPr = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => { origin.current = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY }; pts.current = [[origin.current.x, origin.current.y]]; },
    onPanResponderMove: (_, g) => {
      pts.current.push([origin.current.x + g.dx, origin.current.y + g.dy]);
      setLive(toD(pts.current));
    },
    onPanResponderRelease: () => {
      const d = toD(pts.current.length === 1 ? [pts.current[0], [pts.current[0][0] + 0.5, pts.current[0][1] + 0.5]] : pts.current);
      pts.current = [];
      setLive('');
      if (d) setLayers((ls) => [...ls, { type: 'draw', d, color: penRef.current.color, width: penRef.current.width }]);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [boxW, boxH, cur]);
  const penRef = useRef(pen);
  penRef.current = pen;
  const sizeRef = useRef({ boxW, boxH });
  sizeRef.current = { boxW, boxH };
  function toD(p: number[][]) {
    const { boxW: bw, boxH: bh } = sizeRef.current;
    if (!p.length) return '';
    return p.map((q, i) => `${i ? 'L' : 'M'}${Math.round((q[0] * VB_W) / bw)} ${Math.round((q[1] * VB_H) / bh)}`).join(' ');
  }
  const undo = () => setLayers((ls) => { const i = ls.map((l) => l.type).lastIndexOf('draw'); return i < 0 ? ls : ls.filter((_, j) => j !== i); });

  const publish = async () => {
    try {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        setBusy(items.length > 1 ? tr('جارٍ نشر {0} من {1}', i + 1, items.length) : tr('جارٍ النشر...'));
        const up = await forumUpload('story', it.uri, it.mime);
        await fapi('/stories', { method: 'POST', body: { mediaKey: up.key, width: it.width, height: it.height, duration: it.duration, layers: it.layers, protected: protect } });
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      router.back();
    } catch (e: any) { notice(tr('تعذّر النشر'), e.message); } finally { setBusy(''); }
  };
  const discard = async () => { if (!items.some((x) => x.layers.length) || (await confirm(tr('تجاهل القصة؟'), tr('ستضيع التعديلات.'), tr('تجاهل'), true))) router.back(); };

  if (!item) return (
    <View style={{ flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center', gap: 18 }}>
      <Pressable onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={tr('إلغاء')} style={{ position: 'absolute', top: insets.top + 12, left: 14 }}><Ionicons name="close" size={30} color="#fff" /></Pressable>
      <Ionicons name="images-outline" size={54} color="rgba(255,255,255,0.7)" />
      <Pressable onPress={pick} accessibilityRole="button" style={{ backgroundColor: '#fff', borderRadius: 24, paddingHorizontal: 22, height: 46, justifyContent: 'center' }}><T w="bold" color="#000">{tr('اختر صور أو فيديو')}</T></Pressable>
      <T size={13} color="rgba(255,255,255,0.6)">{tr('المدة القصوى لفيديو القصة {0} ثانية. قصّه ثم اختره مجدداً.', MAX_VIDEO)}</T>
    </View>
  );
  const drawLayers = item.layers.filter((l) => l.type === 'draw');
  return (
    <View style={{ flex: 1, backgroundColor: '#000', paddingTop: insets.top + 6, paddingBottom: insets.bottom + 6 }}>
      <View style={{ alignSelf: 'center', width: boxW, height: boxH, borderRadius: 14, overflow: 'hidden', backgroundColor: '#111' }}>
        {item.type === 'video' ? <EditorVideo key={item.uri} uri={item.uri} /> : <Image source={{ uri: item.uri }} style={{ width: '100%', height: '100%' }} contentFit="contain" />}
        <StoryLayers layers={drawLayers} width={boxW} height={boxH} />
        {live ? <Svg width={boxW} height={boxH} viewBox={`0 0 ${VB_W} ${VB_H}`} style={{ position: 'absolute' }} pointerEvents="none"><Path d={live} stroke={pen.color} strokeWidth={pen.width * (VB_W / BASE_W)} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg> : null}
        {mode !== 'text' ? item.layers.map((l, i) => (l.type === 'text' ? (
          <DraggableText key={i} l={l} w={boxW} h={boxH} onEdit={() => mode === 'idle' && openText(i)} onDragState={(on, trash) => setDrag({ on, trash })}
            onMove={(x, y, del) => { if (del) { Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {}); setLayers((ls) => ls.filter((_, j) => j !== i)); } else setLayers((ls) => ls.map((q, j) => (j === i ? { ...(q as TextL), x, y } : q))); }} />
        ) : null)) : null}
        {mode === 'draw' ? <View {...drawPr.panHandlers} style={{ position: 'absolute', top: 0, left: 0, width: boxW, height: boxH }} /> : null}
        {drag.on ? (
          <View pointerEvents="none" style={{ position: 'absolute', bottom: 18, alignSelf: 'center', width: drag.trash ? 62 : 50, height: drag.trash ? 62 : 50, borderRadius: 31, backgroundColor: drag.trash ? '#EF4444' : 'rgba(0,0,0,0.5)', borderWidth: 1.5, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="trash" size={24} color="#fff" />
          </View>
        ) : null}
        {/* أدوات أعلى المحرر */}
        {mode === 'idle' && !drag.on ? (
          <View style={{ position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Round icon="close" label={tr('إلغاء')} onPress={discard} />
            <View style={{ flex: 1 }} />
            <Round icon="text" label={tr('نص')} onPress={() => openText(null)} />
            <Round icon="draw" mci label={tr('رسم')} onPress={() => setMode('draw')} />
            <Round icon={protect ? 'shield-checkmark' : 'shield-outline'} label={tr('حماية من التصوير')} active={protect} onPress={() => { setProtect(!protect); notice(!protect ? tr('القصة محمية من التصوير') : tr('الحماية من التصوير متوقفة')); }} />
          </View>
        ) : null}
        {mode === 'draw' ? (
          <>
            <View style={{ position: 'absolute', top: 10, left: 10, right: 10, flexDirection: 'row', alignItems: 'center', gap: 8 }} pointerEvents="box-none">
              <Pressable onPress={() => setMode('idle')} accessibilityRole="button" style={{ backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 16, height: 36, justifyContent: 'center' }}><T w="bold" color="#000">{tr('تم')}</T></Pressable>
              <View style={{ flex: 1 }} />
              <Round icon="arrow-undo" label={tr('تراجع')} onPress={undo} />
              {[4, 8, 14].map((w) => (
                <Pressable key={w} onPress={() => setPen({ ...pen, width: w })} accessibilityRole="button" accessibilityLabel={tr('سمك {0}', w)} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: pen.width === w ? '#fff' : 'rgba(0,0,0,0.45)', alignItems: 'center', justifyContent: 'center' }}>
                  <View style={{ width: w + 2, height: w + 2, borderRadius: 10, backgroundColor: pen.width === w ? '#000' : '#fff' }} />
                </Pressable>
              ))}
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ position: 'absolute', bottom: 14, left: 0, right: 0 }} contentContainerStyle={{ paddingHorizontal: 12, gap: 10 }}>
              {STORY_COLORS.map((c) => <Pressable key={c} onPress={() => setPen({ ...pen, color: c })} accessibilityRole="button" accessibilityLabel={c} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c, borderWidth: pen.color === c ? 3 : 2, borderColor: '#fff', transform: [{ scale: pen.color === c ? 1.15 : 1 }] }} />)}
            </ScrollView>
          </>
        ) : null}
      </View>

      {/* شريط أسفل: باقي العناصر المختارة وزر النشر */}
      <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, alignItems: 'center' }} style={{ flex: 1 }}>
          {items.map((it, i) => (
            <Pressable key={it.uri} onPress={() => { setCur(i); setMode('idle'); }} onLongPress={async () => { if (items.length > 1 && (await confirm(tr('إزالة هذا العنصر؟'), '', tr('إزالة'), true))) { setItems((x) => x.filter((_, j) => j !== i)); setCur(0); } }} accessibilityRole="button" style={{ width: 40, height: 56, borderRadius: 8, overflow: 'hidden', borderWidth: i === cur ? 2 : 0, borderColor: '#fff', opacity: i === cur ? 1 : 0.6 }}>
              <Image source={{ uri: it.uri }} style={{ width: '100%', height: '100%' }} contentFit="cover" />
              {it.type === 'video' ? <Ionicons name="videocam" size={12} color="#fff" style={{ position: 'absolute', bottom: 3, left: 3 }} /> : null}
            </Pressable>
          ))}
          {items.length < 10 ? <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel={tr('إضافة')} style={{ width: 40, height: 56, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.5)', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="add" size={22} color="#fff" /></Pressable> : null}
        </ScrollView>
        <Pressable onPress={publish} disabled={!!busy || mode !== 'idle'} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 24, paddingHorizontal: 18, height: 46, opacity: mode !== 'idle' ? 0.5 : 1 }}>
          {busy ? <ActivityIndicator color="#000" /> : <Ionicons name="paper-plane" size={18} color="#000" />}
          <T w="bold" color="#000">{busy || (items.length > 1 ? tr('نشر {0} قصص', items.length) : tr('نشر القصة'))}</T>
        </Pressable>
      </View>

      {/* تعديل النص */}
      {mode === 'text' ? (
        <KeyboardAvoidingView behavior="padding" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.6)', paddingTop: insets.top + 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14 }}>
            <Pressable onPress={() => setEdit({ ...edit, bg: !edit.bg })} accessibilityRole="button" accessibilityLabel={tr('خلفية النص')} style={{ width: 42, height: 42, borderRadius: 12, borderWidth: 2, borderColor: '#fff', backgroundColor: edit.bg ? '#fff' : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              <T w="bold" size={18} color={edit.bg ? '#000' : '#fff'}>A</T>
            </Pressable>
            <Pressable onPress={() => setEdit({ ...edit, size: Math.max(16, edit.size - 4) })} accessibilityRole="button" accessibilityLabel={tr('تصغير')} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={15} color="#fff">A-</T></Pressable>
            <Pressable onPress={() => setEdit({ ...edit, size: Math.min(72, edit.size + 4) })} accessibilityRole="button" accessibilityLabel={tr('تكبير')} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}><T w="bold" size={22} color="#fff">A+</T></Pressable>
            <View style={{ flex: 1 }} />
            {edit.i !== null ? <Pressable onPress={() => { setLayers((ls) => ls.filter((_, j) => j !== edit.i)); setMode('idle'); }} accessibilityRole="button" accessibilityLabel={tr('حذف النص')} style={{ width: 42, height: 42, alignItems: 'center', justifyContent: 'center' }}><Ionicons name="trash-outline" size={24} color="#fff" /></Pressable> : null}
            <Pressable onPress={doneText} accessibilityRole="button" style={{ backgroundColor: '#fff', borderRadius: 18, paddingHorizontal: 18, height: 38, justifyContent: 'center' }}><T w="bold" color="#000">{tr('تم')}</T></Pressable>
          </View>
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 }}>
            <View style={{ backgroundColor: edit.bg ? bgFor(edit.color) : 'transparent', borderRadius: 14, paddingHorizontal: edit.bg ? 14 : 0, paddingVertical: edit.bg ? 4 : 0, maxWidth: '100%' }}>
              <TextInput value={edit.text} onChangeText={(v) => setEdit({ ...edit, text: v })} autoFocus multiline maxLength={200} placeholder={tr('اكتب...')} placeholderTextColor="rgba(255,255,255,0.6)"
                style={{ color: fgFor(edit.color, edit.bg), fontSize: edit.size * (boxW / BASE_W), fontFamily: 'IBMPlexSansArabic_700Bold', textAlign: 'center', minWidth: 60 }} accessibilityLabel={tr('نص القصة')} />
            </View>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" contentContainerStyle={{ paddingHorizontal: 14, paddingVertical: 12, gap: 10 }} style={{ flexGrow: 0 }}>
            {STORY_COLORS.map((c) => <Pressable key={c} onPress={() => setEdit({ ...edit, color: c })} accessibilityRole="button" accessibilityLabel={c} style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: c, borderWidth: edit.color === c ? 3 : 2, borderColor: '#fff', transform: [{ scale: edit.color === c ? 1.15 : 1 }] }} />)}
          </ScrollView>
        </KeyboardAvoidingView>
      ) : null}
    </View>
  );
}
