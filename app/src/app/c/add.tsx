// إضافة مشترك: البيانات والباقة، بعدها كود الدعوة
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { T, Button, inputStyle } from '@/components/ui';
import { MemberForm, emptyMember, fieldsToBody, type MemberFields } from '@/components/MemberForm';
import { PlanPicker } from '@/components/SubscriptionSheet';
import { InviteCard } from '@/components/InviteCard';
import { api } from '@/lib/api';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export default function AddMember() {
  useTheme();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState<1 | 2>(1);
  const [f, setF] = useState<MemberFields>(emptyMember);
  const [plan, setPlan] = useState('6m');
  const [started, setStarted] = useState<'today' | 'existing'>('today');
  const [daysLeft, setDaysLeft] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; code: string; expiresAt: number } | null>(null);

  const close = () => (router.canGoBack() ? router.back() : router.replace('/coach'));

  const save = async () => {
    setBusy(true); setError(null);
    try {
      const body: any = { ...fieldsToBody(f), plan };
      // مشترك قديم ناقل من الإنستغرام: نحسب نهاية اشتراكه من الأيام الباقية
      const left = Number(daysLeft.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
      if (started === 'existing' && left > 0) { body.startsAt = Date.now(); body.endsAt = Date.now() + left * 86400000; }
      const r = await api<any>('/coach/members', { method: 'POST', body });
      setResult({ id: r.member.id, code: r.invite.code, expiresAt: r.invite.expiresAt });
      setStep(2);
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <View style={{ paddingTop: Platform.OS === 'ios' ? 14 : insets.top + 10, paddingHorizontal: 18, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <View>
          <T w="semibold" size={13} color={colors.accent}>{tr('الخطوة {0} من 2', step === 1 ? '1' : '2')}</T>
          <T w="bold" size={24} style={{ lineHeight: 34 }}>{step === 1 ? tr('إضافة مشترك') : tr('تمت إضافة {0}', f.name.split(' ')[0])}</T>
        </View>
        <Pressable onPress={close} accessibilityRole="button" accessibilityLabel={tr('إغلاق')} style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name="close" size={22} color={colors.text} />
        </Pressable>
      </View>
      {step === 1 ? (
        <ScrollView contentContainerStyle={{ padding: 18, gap: 18, paddingBottom: insets.bottom + 30 }} keyboardShouldPersistTaps="handled">
          <MemberForm value={f} onChange={setF} />
          <View style={{ gap: 10 }}>
            <T w="semibold" size={13} color={colors.label}>{tr('الباقة')}</T>
            <PlanPicker value={plan} onChange={setPlan} />
          </View>
          <View style={{ gap: 10 }}>
            <T w="semibold" size={13} color={colors.label}>{tr('بداية الاشتراك')}</T>
            <View style={{ flexDirection: 'row', backgroundColor: colors.field, borderRadius: 14, padding: 4 }}>
              {([['today', tr('يبدأ اليوم')], ['existing', tr('مشترك حالي (لديه أيام متبقية)')]] as const).map(([k, l]) => (
                <Pressable key={k} onPress={() => setStarted(k)} style={{ flex: 1, minHeight: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', backgroundColor: started === k ? colors.card : 'transparent', paddingHorizontal: 6 }}>
                  <T w="semibold" size={13} color={started === k ? colors.text : colors.muted} style={{ textAlign: 'center' }}>{l}</T>
                </Pressable>
              ))}
            </View>
            {started === 'existing' ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <T size={15}>{tr('المتبقي له')}</T>
                <View style={{ flex: 1 }}>
                  <MemberDays value={daysLeft} onChange={setDaysLeft} />
                </View>
                <T size={15}>{tr('يوم')}</T>
              </View>
            ) : null}
          </View>
          {error ? <T size={14} color={colors.danger}>{error}</T> : null}
          <Button title={tr('إضافة وإنشاء كود الدعوة')} onPress={save} loading={busy} disabled={!f.name.trim() || (started === 'existing' && !daysLeft)} />
        </ScrollView>
      ) : result ? (
        <ScrollView contentContainerStyle={{ padding: 18, gap: 14 }}>
          <InviteCard name={f.name} code={result.code} expiresAt={result.expiresAt} />
          <Button title={tr('فتح المحادثة')} kind="light" onPress={() => router.replace({ pathname: '/c/chat/[id]', params: { id: result.id, name: f.name } })} />
          <Button title={tr('إضافة مشترك آخر')} kind="ghost" onPress={() => { setF(emptyMember); setDaysLeft(''); setResult(null); setStep(1); }} />
        </ScrollView>
      ) : null}
    </KeyboardAvoidingView>
  );
}

function MemberDays({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  useTheme();
  return <TextInput value={value} onChangeText={onChange} keyboardType="number-pad" placeholder={tr('مثال 45')} placeholderTextColor={colors.faint}
    style={[inputStyle, { backgroundColor: colors.card, borderRadius: 14, paddingHorizontal: 14, height: 48 }]} accessibilityLabel={tr('الأيام الباقية')} />;
}
