// ملف المدرب التعريفي: اللقب، النبذة، والإنستغرام (يظهر للمشترك لما يضغط اسمك بالمحادثة)
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { T, Button, inputStyle } from '@/components/ui';
import { Press } from '@/components/Press';
import { api } from '@/lib/api';
import { notice } from '@/lib/confirm';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export default function CoachProfileEdit() {
  useTheme();
  const insets = useSafeAreaInsets();
  const [f, setF] = useState<{ title: string; bio: string; instagram: string } | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { api<{ title: string; bio: string; instagram: string }>('/coach/profile').then(setF).catch((e) => notice(tr('تعذّر التحميل'), e.message)); }, []);
  const save = async () => {
    if (!f) return;
    setBusy(true);
    try { await api('/coach/profile', { method: 'PUT', body: f }); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); router.back(); }
    catch (e: any) { notice(tr('تعذّر الحفظ'), e.message); } finally { setBusy(false); }
  };
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
        <Press haptic="select" onPress={() => router.back()} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Press>
      </View>
      {!f ? <ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} /> : (
        <KeyboardAwareScrollView bottomOffset={30} keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 30, gap: 14 }}>
          <T w="bold" size={28}>{tr('ملفي التعريفي')}</T>
          <T size={14} color={colors.muted} style={{ lineHeight: 22 }}>{tr('يظهر للمشترك عندما يضغط على اسمك أو صورتك أعلى المحادثة.')}</T>
          <T w="semibold" size={13} color={colors.label}>{tr('اللقب')}</T>
          <TextInput value={f.title} onChangeText={(v) => setF({ ...f, title: v })} placeholder={tr('مثال: مدرب لياقة بدنية معتمد')} placeholderTextColor={colors.faint} maxLength={60} style={inputStyle} accessibilityLabel={tr('اللقب')} />
          <T w="semibold" size={13} color={colors.label}>{tr('نبذة')}</T>
          <TextInput value={f.bio} onChangeText={(v) => setF({ ...f, bio: v })} placeholder={tr('خبرتك، شهاداتك، وطريقتك في المتابعة')} placeholderTextColor={colors.faint} maxLength={1500} multiline style={[inputStyle, { minHeight: 130, textAlignVertical: 'top', paddingTop: 12 }]} accessibilityLabel={tr('نبذة')} />
          <T w="semibold" size={13} color={colors.label}>{tr('إنستغرام')}</T>
          <TextInput value={f.instagram} onChangeText={(v) => setF({ ...f, instagram: v.replace(/\s/g, '') })} placeholder="iraq__fit8" placeholderTextColor={colors.faint} autoCapitalize="none" autoCorrect={false} maxLength={40} style={[inputStyle, { writingDirection: 'ltr', textAlign: 'left' }]} accessibilityLabel={tr('إنستغرام')} />
          <Button title={tr('حفظ')} kind="accent" loading={busy} onPress={save} style={{ marginTop: 8 }} />
        </KeyboardAwareScrollView>
      )}
    </View>
  );
}
