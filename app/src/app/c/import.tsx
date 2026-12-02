// نقل المشتركين الحاليين دفعة وحدة: كل سطر = مشترك
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import { T, Card, Button, inputStyle } from '@/components/ui';
import { PlanPicker } from '@/components/SubscriptionSheet';
import { inviteMessage } from '@/components/InviteCard';
import { api } from '@/lib/api';
import { colors, arNum, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

const en = (v: string) => v.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));

// السطر: الاسم ، الأيام الباقية ، الإنستغرام (اختياري)
function parse(text: string) {
  return text.split('\n').map((l) => l.trim()).filter(Boolean).map((line) => {
    const parts = line.split(/[,،\t|]/).map((p) => p.trim()).filter(Boolean);
    const name = parts[0] || '';
    const daysPart = parts.find((p, i) => i > 0 && /^\d+$/.test(en(p)));
    const insta = parts.find((p, i) => i > 0 && /^@?[A-Za-z0-9._]+$/.test(p) && !/^\d+$/.test(p));
    return { name, days: daysPart ? Number(en(daysPart)) : null, instagram: insta ? insta.replace(/^@/, '') : '' };
  }).filter((r) => r.name);
}

export default function ImportMembers() {
  useTheme();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [plan, setPlan] = useState('3m');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<{ name: string; code?: string; error?: string }[] | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const rows = useMemo(() => parse(text), [text]);

  const run = async () => {
    setBusy(true);
    try {
      const t = Date.now();
      const members = rows.map((r) => ({ name: r.name, instagram: r.instagram, plan, ...(r.days ? { startsAt: t, endsAt: t + r.days * 86400000 } : {}) }));
      const out: any[] = [];
      for (let i = 0; i < members.length; i += 100) {
        const r = await api<any>('/coach/members/import', { method: 'POST', body: { members: members.slice(i, i + 100) } });
        out.push(...r.results);
      }
      setResults(out);
    } catch (e: any) { setResults([{ name: tr('خطأ'), error: e.message }]); } finally { setBusy(false); }
  };

  const copy = async (key: string, value: string) => { await Clipboard.setStringAsync(value); setCopied(key); setTimeout(() => setCopied(null), 1500); };
  const allCodes = (results || []).filter((r) => r.code).map((r) => `${r.name}: ${r.code}`).join('\n');

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/coach/members'))} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('المشتركون')}</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 14 }} keyboardShouldPersistTaps="handled">
        <T w="bold" size={28} style={{ lineHeight: 40 }}>{tr('نقل جماعي')}</T>
        {!results ? (
          <>
            <T size={15} color={colors.muted}>{tr('اكتب كل مشترك في سطر: الاسم، ثم فاصلة، ثم عدد الأيام المتبقية له، ثم حساب إنستغرام إن وُجد.')}</T>
            <Card style={{ backgroundColor: colors.accentSoft, gap: 2 }}>
              <T w="semibold" size={13} color={colors.accent}>{tr('مثال')}</T>
              <T size={14} color={colors.accent} style={{ fontFamily: undefined }}>{tr('علي حسين، 45، ali.h\nزينب علاء، 12\nمصطفى كريم، 80، mustafa_k')}</T>
            </Card>
            <TextInput value={text} onChangeText={setText} multiline placeholder={tr('الصق القائمة هنا')} placeholderTextColor={colors.faint}
              style={[inputStyle, { minHeight: 200, backgroundColor: colors.card, borderRadius: 18, padding: 14, textAlignVertical: 'top' }]} />
            <View style={{ gap: 8 }}>
              <T w="semibold" size={13} color={colors.label}>{tr('الباقة (لمن لم تُحدد له أيام، تبدأ من اليوم)')}</T>
              <PlanPicker value={plan} onChange={setPlan} />
            </View>
            {rows.length ? (
              <Card style={{ gap: 6 }}>
                <T w="semibold" size={15}>{tr('ستتم إضافة {0} مشترك', arNum(rows.length))}</T>
                {rows.slice(0, 6).map((r, i) => (
                  <T key={i} size={13} color={colors.muted}>{r.name}{r.days ? tr(' · {0} يوم', arNum(r.days)) : ''}{r.instagram ? ` · @${r.instagram}` : ''}</T>
                ))}
                {rows.length > 6 ? <T size={13} color={colors.faint}>{tr('و{0} آخرون…', arNum(rows.length - 6))}</T> : null}
              </Card>
            ) : null}
            <Button title={tr('إضافة {0}وإنشاء الأكواد', rows.length ? arNum(rows.length) + ' ' : '')} onPress={run} loading={busy} disabled={!rows.length || rows.length > 300} />
          </>
        ) : (
          <>
            <T size={15} color={colors.muted}>{tr('أرسل لكل مشترك الكود الخاص به. اضغط على أي مشترك لنسخ رسالة الدعوة جاهزة.')}</T>
            <Button title={copied === 'all' ? tr('تم نسخ جميع الأكواد') : tr('نسخ كل الأكواد')} kind="light" onPress={() => copy('all', allCodes)} />
            <Card style={{ paddingVertical: 4 }}>
              {results.map((r, i) => (
                <Pressable key={i} disabled={!r.code} onPress={() => r.code && copy(String(i), inviteMessage(r.name, r.code))}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 11, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
                  <T w="semibold" size={15} style={{ flex: 1 }} numberOfLines={1}>{r.name}</T>
                  {r.code ? <T w="bold" size={16} style={{ letterSpacing: 2, writingDirection: 'ltr' }}>{r.code}</T> : <T size={13} color={colors.danger}>{r.error}</T>}
                  {r.code ? <Ionicons name={copied === String(i) ? 'checkmark' : 'copy-outline'} size={18} color={colors.accent} /> : null}
                </Pressable>
              ))}
            </Card>
            <Button title={tr('تم')} onPress={() => router.replace('/coach/members')} />
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
