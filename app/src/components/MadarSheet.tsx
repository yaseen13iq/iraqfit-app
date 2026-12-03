// مدار داخل محادثة المدرب: مسودة رد يعدّلها المدرب قبل الإرسال، وتلخيص المحادثة. ما يرسل أي شي بنفسه
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Modal } from '@/components/Modal';
import { Ionicons } from '@/components/Icon';
import { T, Button } from './ui';
import { colors, radius } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { api } from '@/lib/api';

type Mode = 'suggest' | 'summary';

export function MadarSheet({ memberId, visible, onClose, onUse }: { memberId: string; visible: boolean; onClose: () => void; onUse: (text: string) => void }) {
  useTheme();
  const [mode, setMode] = useState<Mode | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const run = async (m: Mode) => {
    setMode(m); setText(''); setError(null); setBusy(true);
    try { setText((await api<{ text: string }>(`/coach/members/${memberId}/madar/${m}`, { method: 'POST' })).text); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  const close = () => { setMode(null); setText(''); setError(null); onClose(); };

  const option = (m: Mode, icon: any, title: string, sub: string) => (
    <Pressable onPress={() => run(m)} disabled={busy} accessibilityRole="button"
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: mode === m ? colors.accentSoft : colors.field, borderRadius: radius.lg, padding: 14 }}>
      <View style={{ width: 38, height: 38, borderRadius: 12, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}><Ionicons name={icon} size={19} color="#fff" /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <T w="semibold" size={15}>{title}</T>
        <T size={12} color={colors.muted}>{sub}</T>
      </View>
    </Pressable>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={close}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }} onPress={close} accessibilityLabel={tr('إغلاق')} />
      <View style={{ backgroundColor: colors.card, borderTopLeftRadius: 26, borderTopRightRadius: 26, padding: 18, paddingBottom: 34, gap: 12, maxHeight: '80%' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Ionicons name="sparkles" size={20} color={colors.accent} />
          <T w="bold" size={18} style={{ flex: 1 }}>{tr('مدار')}</T>
          <Pressable onPress={close} hitSlop={10} accessibilityRole="button" accessibilityLabel={tr('إغلاق')}><Ionicons name="close" size={22} color={colors.muted} /></Pressable>
        </View>
        <T size={13} color={colors.muted} style={{ lineHeight: 20 }}>{tr('يساعدك بالرد والمتابعة، وما يرسل أي شي بنفسه. القرار دائماً إلك.')}</T>
        {option('suggest', 'create-outline', tr('اقتراح رد'), tr('مسودة رد على آخر رسائله، تعدّلها قبل الإرسال'))}
        {option('summary', 'list', tr('تلخيص المحادثة'), tr('آخر أخباره، وشنو يحتاج منك'))}
        {busy ? <View style={{ alignItems: 'center', padding: 14 }}><ActivityIndicator color={colors.accent} /></View> : null}
        {error ? <T size={14} color={colors.danger} style={{ lineHeight: 22 }}>{error}</T> : null}
        {text ? (
          <View style={{ gap: 10 }}>
            <ScrollView style={{ maxHeight: 220, backgroundColor: colors.bg, borderRadius: radius.lg }} contentContainerStyle={{ padding: 14 }}>
              <T size={15} style={{ lineHeight: 24 }} selectable>{text}</T>
            </ScrollView>
            {mode === 'suggest' ? (
              <View style={{ flexDirection: 'row', gap: 10 }}>
                <Button title={tr('استخدم الرد')} kind="accent" style={{ flex: 1 }} onPress={() => { onUse(text); close(); }} />
                <Button title={tr('نسخ')} kind="light" onPress={() => { Clipboard.setStringAsync(text).catch(() => {}); }} />
              </View>
            ) : null}
          </View>
        ) : null}
      </View>
    </Modal>
  );
}
