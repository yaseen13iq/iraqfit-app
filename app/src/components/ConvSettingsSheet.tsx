// إعدادات محادثة مشترك عند المدرب: تثبيت، كتم بمدة، منع الاتصال، منع حفظ الوسائط، مسح من عندي
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Switch, View } from 'react-native';
import { Modal } from '@/components/Modal';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T } from './ui';
import { colors, fmtDay, fmtTime } from '@/lib/theme';
import { api, type ConvSettings } from '@/lib/api';
import { confirm, notice } from '@/lib/confirm';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export const MUTES = (): [string, number][] => ([[tr('ساعة'), 3600000], [tr('8 ساعات'), 8 * 3600000], [tr('يوم'), 86400000], [tr('أسبوع'), 7 * 86400000], [tr('للأبد'), -1]]);

export function muteLabel(until: number | null | undefined) {
  if (!until) return '';
  if (until === -1) return tr('مكتومة للأبد');
  return tr('مكتومة لغاية {0} {1}', fmtDay(until), fmtTime(until));
}

function Row({ icon, label, sub, right, onPress, danger }: { icon: any; label: string; sub?: string; right?: React.ReactNode; onPress?: () => void; danger?: boolean }) {
  useTheme();
  const inner = (
    <>
      <View style={{ width: 34, height: 34, borderRadius: 10, backgroundColor: danger ? colors.dangerSoft : colors.accentSoft, alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={icon} size={19} color={danger ? colors.danger : colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <T w="medium" size={15} color={danger ? colors.danger : colors.text}>{label}</T>
        {sub ? <T size={12} color={colors.muted}>{sub}</T> : null}
      </View>
      {right}
    </>
  );
  const base = { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12 } as const;
  // صف فيه مفتاح: مو زر، حتى المفتاح نفسه يشتغل ويقراه قارئ الشاشة
  if (!onPress) return <View style={base}>{inner}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => ({ ...base, backgroundColor: pressed ? colors.bg : 'transparent' })}>
      {inner}
    </Pressable>
  );
}

export function ConvSettingsSheet({ memberId, name, visible, onClose, onChanged, onCleared }: {
  memberId: string; name: string; visible: boolean; onClose: () => void; onChanged?: (s: ConvSettings) => void; onCleared?: () => void;
}) {
  useTheme();
  const insets = useSafeAreaInsets();
  const [s, setS] = useState<ConvSettings | null>(null);
  const [muteOpen, setMuteOpen] = useState(false);
  useEffect(() => {
    if (!visible) return;
    let alive = true;
    api<ConvSettings>(`/coach/members/${memberId}/conversation`).then((r) => { if (alive) setS(r); }).catch(() => {});
    return () => { alive = false; setMuteOpen(false); };
  }, [visible, memberId]);
  const patch = async (b: Partial<ConvSettings> & { mutedUntil?: number | null }) => {
    Haptics.selectionAsync().catch(() => {});
    try { const r = await api<ConvSettings>(`/coach/members/${memberId}/conversation`, { method: 'PATCH', body: b }); setS(r); onChanged && onChanged(r); }
    catch (e: any) { notice(tr('لم يتغيّر'), e.message); }
  };
  const clear = async () => {
    if (!(await confirm(tr('مسح المحادثة لديك؟'), tr('ستُمسح رسائل {0} لديك فقط، وتبقى لديه. ستظهر الرسائل الجديدة بشكل طبيعي.', name), tr('مسح'), true))) return;
    try { await api(`/coach/members/${memberId}/conversation`, { method: 'DELETE' }); onClose(); onCleared && onCleared(); }
    catch (e: any) { notice(tr('تعذّر المسح'), e.message); }
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={onClose} />
      <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 12, paddingBottom: 16 + insets.bottom, gap: 10 }}>
        <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: colors.handle }} />
        <T w="bold" size={17} style={{ textAlign: 'center' }}>{name}</T>
        {!s ? <ActivityIndicator color={colors.accent} style={{ padding: 30 }} /> : (
          <>
            <View style={{ backgroundColor: colors.card, borderRadius: 18, overflow: 'hidden' }}>
              <Row icon={s.pinned ? 'pin' : 'pin-outline'} label={s.pinned ? tr('إلغاء تثبيت المحادثة') : tr('تثبيت المحادثة في الأعلى')} onPress={() => patch({ pinned: !s.pinned })} />
              <Row icon={s.mutedUntil ? 'notifications-off' : 'notifications-outline'} label={s.mutedUntil ? tr('إلغاء الكتم') : tr('كتم الإشعارات')} sub={muteLabel(s.mutedUntil)}
                onPress={() => (s.mutedUntil ? patch({ mutedUntil: null }) : setMuteOpen((v) => !v))} right={!s.mutedUntil ? <Ionicons name={muteOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.faint} /> : undefined} />
              {muteOpen && !s.mutedUntil ? (
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 14, paddingBottom: 12 }}>
                  {MUTES().map(([l, ms]) => (
                    <Pressable key={l} onPress={() => { setMuteOpen(false); patch({ mutedUntil: ms === -1 ? -1 : Date.now() + ms }); }} accessibilityRole="button"
                      style={({ pressed }) => ({ paddingHorizontal: 14, paddingVertical: 8, borderRadius: 999, backgroundColor: pressed ? colors.accent : colors.accentSoft })}>
                      <T w="semibold" size={13} color={colors.accent}>{l}</T>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
            <View style={{ backgroundColor: colors.card, borderRadius: 18, overflow: 'hidden' }}>
              <Row icon="call-outline" label={tr('يستطيع الاتصال بي مباشرة')} sub={s.callsBlocked ? tr('ممنوع، يستطيع طلب موعد فقط') : tr('مسموح')}
                right={<Switch value={!s.callsBlocked} onValueChange={(v) => patch({ callsBlocked: !v })} trackColor={{ true: colors.accent }} accessibilityLabel={tr('يستطيع الاتصال بي مباشرة')} />} />
              <Row icon="download-outline" label={tr('يستطيع حفظ الصور والفيديو')} sub={s.saveMedia ? tr('مسموح') : tr('ممنوع في هذه المحادثة')}
                right={<Switch value={s.saveMedia} onValueChange={(v) => patch({ saveMedia: v })} trackColor={{ true: colors.accent }} accessibilityLabel={tr('يستطيع حفظ الصور والفيديو')} />} />
            </View>
            <View style={{ backgroundColor: colors.card, borderRadius: 18, overflow: 'hidden' }}>
              <Row icon="trash-outline" label={tr('مسح المحادثة لديّ')} sub={tr('تبقى لدى المشترك')} danger onPress={clear} />
            </View>
          </>
        )}
      </View>
    </Modal>
  );
}

// اختيار مدة الكتم (من السحب أو المعاينة)
export function MuteSheet({ name, onPick, onClose }: { name: string; onPick: (until: number) => void; onClose: () => void }) {
  useTheme();
  const insets = useSafeAreaInsets();
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={onClose} />
      <View style={{ backgroundColor: colors.bg, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 12, paddingBottom: 16 + insets.bottom, gap: 10 }}>
        <View style={{ alignSelf: 'center', width: 38, height: 5, borderRadius: 3, backgroundColor: colors.handle }} />
        <T w="bold" size={17} style={{ textAlign: 'center' }}>{tr('كتم إشعارات {0}', name)}</T>
        <View style={{ backgroundColor: colors.card, borderRadius: 18, overflow: 'hidden' }}>
          {MUTES().map(([l, ms], i) => (
            <Pressable key={l} onPress={() => { onClose(); onPick(ms === -1 ? -1 : Date.now() + ms); }} accessibilityRole="button"
              style={({ pressed }) => ({ paddingHorizontal: 16, paddingVertical: 14, backgroundColor: pressed ? colors.bg : 'transparent', borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.line, flexDirection: 'row', alignItems: 'center', gap: 10 })}>
              <Ionicons name={ms === -1 ? 'infinite' : 'time-outline'} size={20} color={colors.accent} />
              <T size={16}>{ms === -1 ? tr('للأبد') : tr('لمدة {0}', l)}</T>
            </Pressable>
          ))}
        </View>
      </View>
    </Modal>
  );
}
