// مقارنة صور التقدّم: قبل وبعد (جنب بعض أو بالسحب)
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, PanResponder, Pressable, ScrollView, View, useWindowDimensions } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { T, Empty } from '@/components/ui';
import { api, type Message } from '@/lib/api';
import { colors, fmtDate, arNum, ltr } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { StatusBar } from 'expo-status-bar';
import { tr } from '@/lib/i18n';

const DAY = 86400000;

function Label({ text, side }: { text: string; side: 'left' | 'right' }) {
  useTheme();
return (
  <View style={{ position: 'absolute', top: 10, ...(side === 'left' ? ltr.left(10) : ltr.right(10)), backgroundColor: 'rgba(17,17,20,0.7)', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 2 }}>
    <T w="semibold" size={12} color="#fff">{text}</T>
  </View>
);
}

export default function Compare() {
  useTheme();
  const { memberId, after: afterParam } = useLocalSearchParams<{ memberId?: string; after?: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [photos, setPhotos] = useState<Message[] | null>(null);
  const [before, setBefore] = useState<string | null>(null);
  const [after, setAfter] = useState<string | null>(null);
  const [pick, setPick] = useState<'before' | 'after'>('before');
  const [mode, setMode] = useState<'side' | 'slide'>('side');
  const [pos, setPos] = useState(0.5);
  const boxW = Math.min(width, 600) - 32;
  const boxH = Math.round(boxW * 1.25);

  useEffect(() => {
    api<any>(memberId ? `/coach/members/${memberId}/files?kind=image` : '/files?kind=image').then((r) => {
      const list: Message[] = [...r.items].sort((a, b) => a.createdAt - b.createdAt);
      setPhotos(list);
      if (list.length) {
        setBefore(list[0].id);
        setAfter(afterParam && list.some((p) => p.id === afterParam) && afterParam !== list[0].id ? afterParam : list[list.length - 1].id);
      }
    }).catch(() => setPhotos([]));
  }, [memberId, afterParam]);

  const b = photos?.find((p) => p.id === before);
  const a = photos?.find((p) => p.id === after);
  const days = b && a ? Math.round(Math.abs(a.createdAt - b.createdAt) / DAY) : 0;

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderGrant: (e) => setPos(Math.min(1, Math.max(0, e.nativeEvent.locationX / boxW))),
    onPanResponderMove: (e) => setPos(Math.min(1, Math.max(0, e.nativeEvent.locationX / boxW)))
  }), [boxW]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.night }}>
      <StatusBar style="light" />
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name="chevron-forward" size={26} color="#fff" />
          <T size={16} color="#fff">{tr('رجوع')}</T>
        </Pressable>
        <View style={{ flexDirection: 'row', backgroundColor: colors.inkSoft, borderRadius: 12, padding: 3, marginEnd: 8 }}>
          {([['side', tr('جنباً إلى جنب')], ['slide', tr('بالسحب')]] as const).map(([k, l]) => (
            <Pressable key={k} onPress={() => setMode(k)} accessibilityRole="button" accessibilityState={{ selected: mode === k }} style={{ paddingHorizontal: 12, height: 32, borderRadius: 10, justifyContent: 'center', backgroundColor: mode === k ? colors.inkLine : 'transparent' }}>
              <T w="semibold" size={13} color={mode === k ? '#fff' : '#A1A1AA'}>{l}</T>
            </Pressable>
          ))}
        </View>
      </View>
      {!photos ? <ActivityIndicator color="#fff" style={{ marginTop: 60 }} /> : photos.length < 2 ? (
        <Empty title={tr('تحتاج صورتين على الأقل')} body={tr('أرسل صور التقدّم في المحادثة، ويمكنك مقارنتها هنا.')} />
      ) : (
        <ScrollView contentContainerStyle={{ padding: 16, gap: 14, paddingBottom: insets.bottom + 24 }}>
          <View style={{ alignItems: 'center', gap: 2 }}>
            <T w="bold" size={22} color="#fff">{tr('قبل وبعد')}</T>
            {b && a ? <T size={14} color="#A1A1AA">{tr('{0} ← {1} · {2} يوم', fmtDate(b.createdAt, true), fmtDate(a.createdAt, true), arNum(days))}</T> : null}
          </View>
          {mode === 'side' ? (
            <View style={{ flexDirection: 'row', gap: 8, direction: 'ltr' }}>
              {[b, a].map((p, i) => (
                <View key={i} style={{ flex: 1, height: boxH * 0.7, borderRadius: 18, overflow: 'hidden', backgroundColor: '#222' }}>
                  {p ? <Image source={{ uri: p.mediaUrl }} style={{ flex: 1 }} contentFit="cover" /> : null}
                  <Label text={i === 0 ? tr('قبل') : tr('بعد')} side="left" />
                </View>
              ))}
            </View>
          ) : (
            <View style={{ width: boxW, height: boxH, borderRadius: 20, overflow: 'hidden', backgroundColor: '#222', direction: 'ltr' }} {...pan.panHandlers}>
              {a ? <Image source={{ uri: a.mediaUrl }} style={{ position: 'absolute', top: 0, ...ltr.left(0), width: boxW, height: boxH }} contentFit="cover" /> : null}
              <View style={{ position: 'absolute', top: 0, bottom: 0, ...ltr.left(0), width: boxW * pos, overflow: 'hidden' }}>
                {b ? <Image source={{ uri: b.mediaUrl }} style={{ width: boxW, height: boxH }} contentFit="cover" /> : null}
              </View>
              <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, ...ltr.left(boxW * pos - 1.5), width: 3, backgroundColor: '#fff' }} />
              <View pointerEvents="none" style={{ position: 'absolute', top: boxH / 2 - 20, ...ltr.left(boxW * pos - 20), width: 40, height: 40, borderRadius: 20, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', flexDirection: 'row' }}>
                <Ionicons name="chevron-back" size={14} color={colors.ink} />
                <Ionicons name="chevron-forward" size={14} color={colors.ink} />
              </View>
              <Label text={tr('قبل')} side="left" />
              <Label text={tr('بعد')} side="right" />
            </View>
          )}

          <View style={{ flexDirection: 'row', backgroundColor: colors.inkSoft, borderRadius: 12, padding: 3 }}>
            {([['before', tr('اختر صورة «قبل»')], ['after', tr('اختر صورة «بعد»')]] as const).map(([k, l]) => (
              <Pressable key={k} onPress={() => setPick(k)} accessibilityRole="button" accessibilityState={{ selected: pick === k }} style={{ flex: 1, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: pick === k ? colors.accent : 'transparent' }}>
                <T w="semibold" size={13} color="#fff">{l}</T>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {photos.map((p) => {
              const sel = (pick === 'before' ? before : after) === p.id;
              const other = (pick === 'before' ? after : before) === p.id;
              return (
                <Pressable key={p.id} onPress={() => (pick === 'before' ? setBefore(p.id) : setAfter(p.id))} accessibilityRole="button" accessibilityState={{ selected: sel }}
                  style={{ width: (boxW - 24) / 4, borderRadius: 12, overflow: 'hidden', borderWidth: 3, borderColor: sel ? colors.accent : 'transparent', opacity: other ? 0.45 : 1 }}>
                  <Image source={{ uri: p.mediaUrl }} style={{ width: '100%', aspectRatio: 0.8 }} contentFit="cover" />
                  <T size={10} color="#D4D4D8" style={{ textAlign: 'center', paddingVertical: 2 }}>{fmtDate(p.createdAt)}</T>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>
      )}
    </View>
  );
}
