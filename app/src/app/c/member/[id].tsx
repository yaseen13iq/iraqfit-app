// ملف المشترك عند المدرب
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, Avatar, Tag, Button, inputStyle } from '@/components/ui';
import { TagPill } from '@/components/TagPill';
import { InviteCard } from '@/components/InviteCard';
import { SubscriptionSheet } from '@/components/SubscriptionSheet';
import { MemberForm, fieldsToBody, type MemberFields } from '@/components/MemberForm';
import { api, type Call, type Message } from '@/lib/api';
import { confirm, notice } from '@/lib/confirm';
import { colors, arNum, fmtDate, dir } from '@/lib/theme';
import { useNow } from '@/lib/useNow';

function Action({ icon, label, onPress }: { icon: any; label: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ flex: 1, height: 64, borderRadius: 18, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', gap: 2, opacity: pressed ? 0.7 : 1 })}>
      <Ionicons name={icon} size={22} color={colors.accent} />
      <T w="semibold" size={13} color={colors.accent}>{label}</T>
    </Pressable>
  );
}

export default function MemberProfile() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [m, setM] = useState<any>(null);
  const [photos, setPhotos] = useState<Message[]>([]);
  const [payments, setPayments] = useState<any[]>([]);
  const [invite, setInvite] = useState<{ code: string; expiresAt: number } | null>(null);
  const [subOpen, setSubOpen] = useState(false);
  const [noteEdit, setNoteEdit] = useState<string | null>(null);
  const [edit, setEdit] = useState<MemberFields | null>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [pay, setPay] = useState({ amount: '', currency: 'IQD', method: '' });
  const [viewer, setViewer] = useState<string | null>(null);
  const now = useNow();

  const load = useCallback(async () => {
    try {
      const [d, f, p] = await Promise.all([api(`/coach/members/${id}`), api<any>(`/coach/members/${id}/files?kind=image`), api<any>(`/coach/members/${id}/payments`)]);
      setM(d); setPhotos(f.items); setPayments(p.items);
    } catch (e: any) { notice('ما قدرنا نحمّل الملف', e.message); }
  }, [id]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  if (!m) return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg }}><ActivityIndicator color={colors.accent} /></View>;
  const sub = m.subscription;
  const tile = Math.floor((Math.min(width, 600) - 36 - 32 - 16) / 3);

  const subAction = async (b: any) => {
    try { setM(await api(`/coach/members/${id}/subscription`, { method: 'POST', body: b })); } catch (e: any) { notice('ما تم', e.message); throw e; }
  };
  const newInvite = async () => {
    if (m.joined && !(await confirm('كود دخول جديد', 'استخدمه إذا المشترك غيّر موبايله أو طلع من التطبيق. الكود القديم يبطل.', 'إنشاء'))) return;
    try { setInvite(await api(`/coach/members/${id}/invite`, { method: 'POST' })); } catch (e: any) { notice('ما تم', e.message); }
  };
  const call = async (kind: 'audio' | 'video') => {
    try {
      const c = await api<Call>(`/coach/members/${id}/calls`, { method: 'POST', body: { kind } });
      router.push({ pathname: '/call/[id]', params: { id: c.id, kind, name: m.name } });
    } catch (e: any) { notice('ما صار الاتصال', e.message); }
  };
  const remove = async () => {
    if (!(await confirm(`حذف ${m.name}`, 'تنحذف المحادثة وكل الصور والملفات نهائياً.', 'حذف نهائي', true))) return;
    try { await api(`/coach/members/${id}`, { method: 'DELETE' }); router.replace('/coach'); } catch (e: any) { notice('ما انحذف', e.message); }
  };
  const savePay = async () => {
    const amount = Number(pay.amount.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/[,،٬\s]/g, ''));
    if (!(amount > 0)) return;
    try {
      await api(`/coach/members/${id}/payments`, { method: 'POST', body: { amount, currency: pay.currency, method: pay.method } });
      setPayOpen(false); setPay({ amount: '', currency: 'IQD', method: '' }); load();
    } catch (e: any) { notice('ما انحفظ', e.message); }
  };
  const meta = [m.age ? `${arNum(m.age)} سنة` : null, m.city, m.instagram ? '@' + m.instagram : null].filter(Boolean).join(' · ');

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/coach'))} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }} accessibilityLabel="رجوع">
          <Ionicons name="chevron-forward" size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>رجوع</T>
        </Pressable>
        <Pressable onPress={() => setEdit({ name: m.name || '', instagram: m.instagram || '', phone: m.phone || '', city: m.city || '', age: m.age ? String(m.age) : '', goal: m.goal || '', startWeight: m.startWeight ? String(m.startWeight) : '', tags: m.tags || [] })} style={{ height: 44, justifyContent: 'center', paddingHorizontal: 12 }}>
          <T w="semibold" size={16} color={colors.accent}>تعديل</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 40, gap: 14 }}>
        <View style={{ alignItems: 'center', gap: 6 }}>
          <Avatar name={m.name} size={84} online={m.online} />
          <T w="bold" size={24}>{m.name}</T>
          <View style={{ flexDirection: 'row', gap: 6, flexWrap: 'wrap', justifyContent: 'center' }}>{m.tags.map((t: string) => <TagPill key={t} tag={t} />)}</View>
          {meta ? <T size={14} color={colors.muted}>{meta}</T> : null}
          {m.goal ? <T size={14} color="#3F3F46" style={{ textAlign: 'center' }}>الهدف: {m.goal}</T> : null}
        </View>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Action icon="chatbubble" label="رسالة" onPress={() => router.push({ pathname: '/c/chat/[id]', params: { id: String(id), name: m.name } })} />
          <Action icon="call" label="اتصال" onPress={() => call('audio')} />
          <Action icon="videocam" label="فيديو" onPress={() => call('video')} />
        </View>

        {/* الاشتراك */}
        <Card dark style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
            <T w="semibold" size={17} color="#fff">{sub ? `متابعة ${sub.planLabel}` : 'بدون اشتراك'}</T>
            {sub ? (sub.state === 'active' ? <Tag label={`فعّال · ${arNum(sub.daysLeft)} يوم`} tone={sub.daysLeft <= 7 ? 'warn' : 'success'} /> : sub.state === 'paused' ? <Tag label="موقوف" tone="warn" /> : sub.state === 'expired' ? <Tag label="منتهي" tone="danger" /> : <Tag label="قادم" tone="accent" />) : null}
          </View>
          {sub ? <T size={13} color="#A1A1AA">من {fmtDate(sub.startsAt, true)} إلى {fmtDate(sub.endsAt, true)}</T> : null}
          <View style={{ flexDirection: 'row', gap: 8 }}>
            <Pressable onPress={() => setSubOpen(true)} style={{ flex: 1, height: 46, borderRadius: 14, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' }}>
              <T w="semibold" size={14} color="#fff">تجديد أو تمديد</T>
            </Pressable>
            {sub && (sub.state === 'active' || sub.state === 'paused') ? (
              <Pressable onPress={() => subAction({ action: sub.state === 'paused' ? 'resume' : 'pause' }).catch(() => {})} style={{ flex: 1, height: 46, borderRadius: 14, backgroundColor: colors.inkLine, alignItems: 'center', justifyContent: 'center' }}>
                <T w="semibold" size={14} color="#fff">{sub.state === 'paused' ? 'استئناف' : 'إيقاف مؤقت'}</T>
              </Pressable>
            ) : null}
          </View>
          {m.history?.length > 1 ? <T size={12} color="#71717A">عدد الاشتراكات: {arNum(m.history.length)}</T> : null}
        </Card>

        {/* ملاحظات خاصة */}
        <Card style={{ backgroundColor: colors.noteBg, gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Ionicons name="lock-closed" size={14} color={colors.noteText} />
              <T w="semibold" size={15} color={colors.noteText}>ملاحظاتي الخاصة</T>
            </View>
            {noteEdit === null ? <Pressable onPress={() => setNoteEdit(m.note || '')} hitSlop={8}><T w="semibold" size={14} color={colors.accent}>تعديل</T></Pressable> : null}
          </View>
          {noteEdit !== null ? (
            <>
              <TextInput value={noteEdit} onChangeText={setNoteEdit} multiline autoFocus placeholder="إصابات، أوقات تمرين، أكلات ما يحبها…" placeholderTextColor="#B8A27A"
                style={[inputStyle, { minHeight: 100, color: colors.noteText, textAlignVertical: 'top', backgroundColor: 'rgba(255,255,255,0.6)', borderRadius: 12, padding: 10 }]} />
              <View style={{ flexDirection: 'row', gap: 8 }}>
                <Button title="حفظ" kind="primary" style={{ flex: 1, height: 44 }} onPress={async () => { try { setM(await api(`/coach/members/${id}`, { method: 'PATCH', body: { note: noteEdit } })); setNoteEdit(null); } catch (e: any) { notice('ما انحفظ', e.message); } }} />
                <Button title="إلغاء" kind="ghost" style={{ flex: 1, height: 44 }} onPress={() => setNoteEdit(null)} />
              </View>
            </>
          ) : (
            <T size={15} color={colors.noteText}>{m.note || 'ما في ملاحظات. المشترك ما يشوف هذي الملاحظات.'}</T>
          )}
        </Card>

        {/* صور التقدّم */}
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
            <T w="semibold" size={16}>صور التقدّم</T>
            <T size={13} color={colors.muted}>{arNum(photos.length)} صورة</T>
          </View>
          {photos.length ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {photos.slice(0, 9).map((p) => (
                <Pressable key={p.id} onPress={() => p.mediaUrl && setViewer(p.mediaUrl)}>
                  <Image source={{ uri: p.mediaUrl }} style={{ width: tile, height: tile * 1.25, borderRadius: 12, backgroundColor: '#E4E4EA' }} contentFit="cover" />
                  <View style={{ position: 'absolute', bottom: 5, ...dir.start(5), backgroundColor: 'rgba(17,17,20,0.6)', borderRadius: 7, paddingHorizontal: 5 }}><T size={10} color="#fff">{fmtDate(p.createdAt)}</T></View>
                </Pressable>
              ))}
            </View>
          ) : <T size={14} color={colors.muted}>ما أرسل صور بعد.</T>}
          {m.startWeight ? <T size={14} color="#3F3F46">الوزن عند البداية: {arNum(m.startWeight)} كغم</T> : null}
        </Card>

        {/* الدخول للتطبيق */}
        <Card style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T w="semibold" size={16}>الدخول للتطبيق</T>
            {m.joined ? <Tag label="داخل التطبيق" tone="success" /> : <Tag label="ما دخل بعد" tone="warn" />}
          </View>
          {!invite && m.lastInvite && !m.lastInvite.used && m.lastInvite.expiresAt > now ? (
            <InviteCard name={m.name} code={m.lastInvite.code} expiresAt={m.lastInvite.expiresAt} />
          ) : null}
          {invite ? <InviteCard name={m.name} code={invite.code} expiresAt={invite.expiresAt} /> : null}
          <Button title={m.joined ? 'كود دخول جديد (غيّر موبايله)' : 'كود دعوة جديد'} kind="light" style={{ backgroundColor: colors.bg }} onPress={newInvite} />
        </Card>

        {/* الدفعات */}
        <Card style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <T w="semibold" size={16}>الدفعات</T>
            <Pressable onPress={() => setPayOpen(true)} hitSlop={8}><T w="semibold" size={14} color={colors.accent}>+ تسجيل دفعة</T></Pressable>
          </View>
          {payments.length ? payments.map((p, i) => (
            <View key={p.id} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8, borderTopWidth: i ? 1 : 0, borderTopColor: colors.line }}>
              <T size={14}>{p.currency === 'USD' ? '$' + arNum(p.amount) : arNum(p.amount.toLocaleString('en-US')).replace(/,/g, '٬') + ' د.ع'}{p.method ? ' · ' + p.method : ''}</T>
              <T size={13} color={colors.muted}>{fmtDate(p.paidAt, true)}</T>
            </View>
          )) : <T size={14} color={colors.muted}>سجل الدفعات للمتابعة فقط، المشترك ما يشوفه.</T>}
        </Card>

        <Card style={{ gap: 4 }}>
          <T size={13} color={colors.muted}>أضيف {fmtDate(m.createdAt, true)} · رسائله {arNum(m.stats?.fromMember || 0)} · مكالمات {arNum(m.stats?.calls || 0)}</T>
        </Card>
        <Button title="حذف المشترك نهائياً" kind="danger" onPress={remove} />
      </ScrollView>

      <SubscriptionSheet visible={subOpen} onClose={() => setSubOpen(false)} active={sub?.state === 'active'} onSubmit={subAction} />

      <Modal visible={!!edit} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setEdit(null)}>
        <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 18, paddingTop: Platform.OS === 'ios' ? 18 : insets.top + 10 }}>
            <T w="bold" size={22}>تعديل البيانات</T>
            <Pressable onPress={() => setEdit(null)} accessibilityLabel="إغلاق"><Ionicons name="close" size={26} color={colors.ink} /></Pressable>
          </View>
          <ScrollView contentContainerStyle={{ padding: 18, paddingTop: 0, gap: 16 }} keyboardShouldPersistTaps="handled">
            {edit ? <MemberForm value={edit} onChange={setEdit} /> : null}
            <Button title="حفظ" onPress={async () => { if (!edit) return; try { setM(await api(`/coach/members/${id}`, { method: 'PATCH', body: fieldsToBody(edit) })); setEdit(null); } catch (e: any) { notice('ما انحفظ', e.message); } }} disabled={!edit?.name.trim()} />
          </ScrollView>
        </KeyboardAvoidingView>
      </Modal>

      <Modal visible={payOpen} transparent animationType="fade" onRequestClose={() => setPayOpen(false)}>
        <Pressable style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', justifyContent: 'center', padding: 20 }} onPress={() => setPayOpen(false)}>
          <Pressable onPress={() => {}} style={{ backgroundColor: colors.card, borderRadius: 24, padding: 20, gap: 12 }}>
            <T w="bold" size={19}>تسجيل دفعة</T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput value={pay.amount} onChangeText={(v) => setPay({ ...pay, amount: v })} keyboardType="number-pad" placeholder="المبلغ" placeholderTextColor={colors.faint}
                style={[inputStyle, { flex: 1, backgroundColor: colors.bg, borderRadius: 14, paddingHorizontal: 14, height: 48 }]} />
              {['IQD', 'USD'].map((cur) => (
                <Pressable key={cur} onPress={() => setPay({ ...pay, currency: cur })} style={{ width: 64, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: pay.currency === cur ? colors.ink : colors.bg }}>
                  <T w="semibold" size={14} color={pay.currency === cur ? '#fff' : colors.text}>{cur === 'IQD' ? 'دينار' : 'دولار'}</T>
                </Pressable>
              ))}
            </View>
            <TextInput value={pay.method} onChangeText={(v) => setPay({ ...pay, method: v })} placeholder="طريقة الدفع (زين كاش، ماستر، كاش…)" placeholderTextColor={colors.faint}
              style={[inputStyle, { backgroundColor: colors.bg, borderRadius: 14, paddingHorizontal: 14, height: 48 }]} />
            <Button title="حفظ" onPress={savePay} disabled={!pay.amount} />
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={!!viewer} animationType="fade" onRequestClose={() => setViewer(null)}>
        <View style={{ flex: 1, backgroundColor: '#000' }}>
          {viewer ? <Image source={{ uri: viewer }} style={{ flex: 1 }} contentFit="contain" /> : null}
          <Pressable onPress={() => setViewer(null)} accessibilityLabel="إغلاق" style={{ position: 'absolute', top: 54, ...dir.end(16), width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={26} color="#fff" />
          </Pressable>
        </View>
      </Modal>
    </View>
  );
}
