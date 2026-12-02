// اختيار الباقة: للإضافة والتجديد، مع التمديد بالأيام
import React, { useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { Modal } from '@/components/Modal';
import { T, Button, inputStyle } from './ui';
import { colors, arNum } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export const PLAN_OPTIONS = (): [string, string][] => ([['3m', tr('3 أشهر')], ['6m', tr('6 أشهر')], ['12m', tr('سنة')], ['vip', tr('VIP شهر')]]);

export function PlanPicker({ value, onChange, dark }: { value: string; onChange: (v: string) => void; dark?: boolean }) {
  useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {PLAN_OPTIONS().map(([k, l]) => (
        <Pressable key={k} onPress={() => onChange(k)} accessibilityRole="radio" accessibilityState={{ selected: value === k }}
          style={{ flex: 1, height: 46, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: value === k ? colors.accent : dark ? colors.inkLine : colors.bg }}>
          <T w="semibold" size={14} color={value === k || dark ? '#fff' : colors.text}>{l}</T>
        </Pressable>
      ))}
    </View>
  );
}

export function SubscriptionSheet({ visible, onClose, onSubmit, active }: {
  visible: boolean; onClose: () => void; active: boolean;
  onSubmit: (b: { action?: string; plan?: string; days?: number }) => Promise<void>;
}) {
  useTheme();
  const [mode, setMode] = useState<'renew' | 'extend'>('renew');
  const [plan, setPlan] = useState('6m');
  const [days, setDays] = useState('7');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try { await onSubmit(mode === 'renew' ? { plan } : { action: 'extend', days: Number(days.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))) }); onClose(); } finally { setBusy(false); }
  };
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'flex-end' }} onPress={onClose}>
        <Pressable onPress={() => {}} style={{ backgroundColor: colors.card, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 20, paddingBottom: 36, gap: 14 }}>
          <View style={{ alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.track }} />
          <T w="bold" size={20}>{tr('تجديد أو تمديد')}</T>
          <View style={{ flexDirection: 'row', backgroundColor: colors.bg, borderRadius: 14, padding: 4 }}>
            {([['renew', tr('تجديد بباقة')], ['extend', tr('تمديد أيام')]] as const).map(([k, l]) => (
              <Pressable key={k} onPress={() => setMode(k)} style={{ flex: 1, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === k ? colors.card : 'transparent' }}>
                <T w="semibold" size={14} color={mode === k ? colors.text : colors.muted}>{l}</T>
              </Pressable>
            ))}
          </View>
          {mode === 'renew' ? (
            <>
              <PlanPicker value={plan} onChange={setPlan} />
              <T size={13} color={colors.muted}>{active ? tr('الباقة الجديدة تبدأ بعد نهاية الاشتراك الحالي.') : tr('الباقة تبدأ من اليوم.')}</T>
            </>
          ) : (
            <>
              <ScrollView horizontal contentContainerStyle={{ gap: 8 }} showsHorizontalScrollIndicator={false}>
                {['3', '7', '14', '30'].map((d) => (
                  <Pressable key={d} onPress={() => setDays(d)} style={{ paddingHorizontal: 16, height: 40, borderRadius: 12, justifyContent: 'center', backgroundColor: days === d ? colors.accent : colors.bg }}>
                    <T w="semibold" size={14} color={days === d ? '#fff' : colors.text}>{tr('{0} أيام', arNum(d))}</T>
                  </Pressable>
                ))}
              </ScrollView>
              <TextInput value={days} onChangeText={setDays} keyboardType="number-pad" placeholder={tr('عدد الأيام')} placeholderTextColor={colors.faint}
                style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 14, paddingHorizontal: 14, height: 48 }]} />
              <T size={13} color={colors.muted}>{tr('تُضاف الأيام إلى تاريخ الانتهاء الحالي (مثلاً تعويضاً عن سفر أو إصابة).')}</T>
            </>
          )}
          <Button title={tr('تأكيد')} kind="accent" loading={busy} onPress={submit} />
        </Pressable>
      </Pressable>
    </Modal>
  );
}
