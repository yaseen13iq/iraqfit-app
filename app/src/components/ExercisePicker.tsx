// اختيار تمرين من المكتبة (للإرسال بالمحادثة أو للجدول)
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, Pressable, ScrollView, TextInput, View } from 'react-native';
import { Modal } from '@/components/Modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { T, Chip, Empty, inputStyle } from './ui';
import { api, type Exercise } from '@/lib/api';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export function useExercises(enabled = true) {
  const [data, setData] = useState<{ muscles: string[]; types: string[]; items: Exercise[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reload = React.useCallback(() => api<any>('/exercises').then((d) => { setData(d); setError(null); }).catch((e) => setError(e.message)), []);
  useEffect(() => { if (enabled) reload(); }, [enabled, reload]);
  return { data, error, reload };
}

export function ExerciseRow({ ex, onPress, selected, right }: { ex: Exercise; onPress?: () => void; selected?: boolean; right?: React.ReactNode }) {
  useTheme();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityState={{ selected: !!selected }}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, paddingHorizontal: 4, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ width: 64, height: 64, borderRadius: 14, backgroundColor: colors.ink, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
        {ex.coverUrl ? <Image source={{ uri: ex.coverUrl }} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" /> : null}
        {ex.hasVideo ? <Ionicons name="play-circle" size={26} color="rgba(255,255,255,0.92)" /> : <Ionicons name="barbell" size={24} color="#6366F1" />}
      </View>
      <View style={{ flex: 1, gap: 1 }}>
        <T w="semibold" size={15} numberOfLines={1}>{ex.name}</T>
        <T size={12} color={colors.muted} numberOfLines={1}>{[tr(ex.muscle), tr(ex.type), ex.sets].filter(Boolean).join(' · ')}</T>
      </View>
      {right ?? (selected ? <Ionicons name="checkmark-circle" size={24} color={colors.accent} /> : <Ionicons name={chev.next} size={18} color={colors.chevron} />)}
    </Pressable>
  );
}

export function ExercisePicker({ visible, onClose, onPick, title = tr('اختر تمرين'), multi, selected = [], onDone }: {
  visible: boolean; onClose: () => void; onPick?: (ex: Exercise) => void; title?: string; multi?: boolean; selected?: string[]; onDone?: (ids: string[]) => void;
}) {
  useTheme();
  const insets = useSafeAreaInsets();
  const { data, error } = useExercises(visible);
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>(selected);

  const list = useMemo(() => {
    let l = data?.items || [];
    if (muscle) l = l.filter((e) => e.muscle === muscle);
    const s = q.trim();
    if (s) l = l.filter((e) => e.name.includes(s) || e.muscle.includes(s));
    return l;
  }, [data, muscle, q]);

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose} onShow={() => setPicked(selected)}>
      <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: 14 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingBottom: 10, paddingTop: insets.top > 30 ? 0 : 6 }}>
          <T w="bold" size={22}>{title}</T>
          {multi ? (
            <Pressable onPress={() => onDone?.(picked)} accessibilityRole="button" hitSlop={8}><T w="semibold" size={16} color={colors.accent}>{tr('تم ({0})', picked.length)}</T></Pressable>
          ) : (
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel={tr('إغلاق')} hitSlop={8}><Ionicons name="close" size={26} color={colors.text} /></Pressable>
          )}
        </View>
        <View style={{ marginHorizontal: 18, height: 42, borderRadius: 13, backgroundColor: colors.field, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 8 }}>
          <Ionicons name="search" size={18} color={colors.faint} />
          <TextInput value={q} onChangeText={setQ} placeholder={tr('ابحث عن تمرين')} placeholderTextColor={colors.faint} style={[inputStyle, { flex: 1, paddingVertical: 0 }]} />
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 18, paddingVertical: 12 }}>
          <Chip label={tr('الكل')} active={!muscle} onPress={() => setMuscle(null)} />
          {(data?.muscles || []).filter((m) => data?.items.some((e) => e.muscle === m)).map((m) => <Chip key={m} label={tr(m)} active={muscle === m} onPress={() => setMuscle(m)} />)}
        </ScrollView>
        {!data ? (error ? <Empty title={tr('ما قدرنا نحمّل المكتبة')} body={error} /> : <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} />) : (
          <FlatList data={list} keyExtractor={(e) => e.id} contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 20 }}
            ItemSeparatorComponent={() => <View style={{ height: 1, backgroundColor: colors.line }} />}
            ListEmptyComponent={<Empty title={data.items.length ? tr('ما في نتائج') : tr('المكتبة فاضية')} body={data.items.length ? undefined : tr('أضف تمارين من تبويب المكتبة أولاً.')} />}
            renderItem={({ item }) => (
              <ExerciseRow ex={item} selected={multi ? picked.includes(item.id) : undefined}
                onPress={() => (multi ? setPicked((p) => (p.includes(item.id) ? p.filter((x) => x !== item.id) : [...p, item.id])) : onPick?.(item))} />
            )} />
        )}
      </View>
    </Modal>
  );
}
