// تعديل حساب المجتمع: الصورة، الاسم، النبذة، الخصوصية، كلمة السر، المحظورين، والخروج
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { KeyboardAvoidingView } from 'react-native-keyboard-controller';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@/components/Icon';
import { T, Card, Button, inputStyle } from '@/components/ui';
import { FHeader } from '@/components/forum/Header';
import { FAvatar } from '@/components/forum/FAvatar';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, forumUpload, forumLogout, refreshForum, patchForumMe, useForum, deleteForumAccount, type FAuthor, type FMe, type FPrivacy } from '@/lib/forum';
import { haptic } from '@/lib/haptics';
import { confirm, notice } from '@/lib/confirm';
import { SkeletonCards } from '@/components/Skeleton';

export default function ForumEdit() {
  useTheme();
  const { me } = useForum();
  // ننتظر بيانات الحساب قبل ما نعبّي الحقول (عند الفتح المباشر)
  if (!me) return <View style={{ flex: 1, backgroundColor: colors.bg }}><FHeader title={tr('تعديل الملف')} /><SkeletonCards /></View>;
  return <EditForm me={me} />;
}

function EditForm({ me }: { me: FMe }) {
  const [name, setName] = useState(me.name);
  const [bio, setBio] = useState(me.bio || '');
  const [priv, setPriv] = useState<FPrivacy>(me.privacy);
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ old: '', next: '' });
  const [del, setDel] = useState<{ open: boolean; pass: string; busy: boolean }>({ open: false, pass: '', busy: false });
  const [blocked, setBlocked] = useState<{ blocked: FAuthor[]; hidden: { user: FAuthor; noStory: boolean; noPosts: boolean }[] } | null>(null);
  useEffect(() => { fapi('/me/blocked').then(setBlocked).catch(() => {}); }, []);
  const save = async () => {
    setBusy(true);
    try { const r = await fapi('/me', { method: 'PATCH', body: { name, bio, privacy: priv } }); patchForumMe(r.me); router.back(); } catch (e: any) { notice(tr('تعذّر الحفظ'), e.message); } finally { setBusy(false); }
  };
  const avatar = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (r.canceled || !r.assets?.length) return;
    try { await forumUpload('avatar', r.assets[0].uri, r.assets[0].mimeType || 'image/jpeg'); await refreshForum(); } catch (e: any) { notice(tr('فشل الرفع'), e.message); }
  };
  const changePw = async () => {
    try { await fapi('/me/password', { method: 'POST', body: { old: pw.old, password: pw.next } }); setPw({ old: '', next: '' }); notice(tr('تم تغيير كلمة المرور ✓')); } catch (e: any) { notice(tr('تعذّر التغيير'), e.message); }
  };
  const DM: [FPrivacy['dm'], string][] = [['all', 'الكل'], ['friends', 'الأصدقاء بس'], ['none', 'لا أحد']];
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior="padding">
      <FHeader title={tr('تعديل الملف')} right={<Pressable onPress={save} disabled={busy} accessibilityRole="button" style={{ padding: 10 }}><T w="bold" color={colors.accent}>{tr('حفظ')}</T></Pressable>} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={avatar} accessibilityRole="button" accessibilityLabel={tr('تغيير الصورة')} style={{ alignSelf: 'center', alignItems: 'center', gap: 8 }}>
          <FAvatar a={me} size={96} />
          <T w="semibold" color={colors.accent}>{tr('تغيير الصورة')}</T>
        </Pressable>
        <T size={12} color={colors.muted} style={{ textAlign: 'center' }}>{tr('يُحدَّد من يرى صورتك من «الخصوصية والمحادثة» في إعدادات التطبيق.')}</T>
        <TextInput value={name} onChangeText={setName} placeholder={tr('الاسم')} placeholderTextColor={colors.faint} style={inputStyle} maxLength={40} accessibilityLabel={tr('الاسم')} />
        <TextInput value={bio} onChangeText={setBio} placeholder={tr('نبذة عنك')} placeholderTextColor={colors.faint} style={[inputStyle, { minHeight: 80, textAlignVertical: 'top', paddingTop: 12 }]} multiline maxLength={300} accessibilityLabel={tr('نبذة عنك')} />

        <T w="semibold" size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('الخصوصية')}</T>
        <Card style={{ gap: 12 }}>
          <T w="medium" size={15}>{tr('من يستطيع مراسلتي؟')}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {DM.map(([k, l]) => (
              <Pressable key={k} onPress={() => setPriv({ ...priv, dm: k })} accessibilityRole="radio" accessibilityState={{ selected: priv.dm === k }} style={{ flex: 1, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: priv.dm === k ? colors.accent : colors.field }}>
                <T w="semibold" size={13} color={priv.dm === k ? '#fff' : colors.text}>{tr(l)}</T>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}><T w="medium" size={15}>{tr('إخفاء المتابِعين ومن أتابعهم')}</T><T size={12} color={colors.muted}>{tr('لا يرى القائمة أحد غيرك')}</T></View>
            <Switch value={priv.hideFollows} onValueChange={(v) => setPriv({ ...priv, hideFollows: v })} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={tr('إخفاء المتابِعين ومن أتابعهم')} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}><T w="medium" size={15}>{tr('حماية قصصي من التصوير')}</T><T size={12} color={colors.muted}>{tr('على أندرويد يُمنع التصوير، وعلى آيفون يصلك تنبيه إذا صوّرها أحد')}</T></View>
            <Switch value={priv.protectStories} onValueChange={(v) => setPriv({ ...priv, protectStories: v })} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={tr('حماية قصصي من التصوير')} />
          </View>
        </Card>

        <T w="semibold" size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('المحظورون والمخفيّون')}</T>
        <Card style={{ paddingVertical: 4 }}>
          {!blocked || (!blocked.blocked.length && !blocked.hidden.length) ? <T color={colors.muted} style={{ padding: 12 }}>{tr('لا أحد')}</T> : null}
          {blocked?.blocked.map((u) => (
            <Pressable key={u.id!} onPress={() => router.push({ pathname: '/forum/user/[id]', params: { id: u.id! } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
              <FAvatar a={u} size={36} /><T style={{ flex: 1 }}>{u.name}</T><T size={12} color={colors.danger}>{tr('محظور')}</T><Ionicons name={chev.next} size={16} color={colors.chevron} />
            </Pressable>
          ))}
          {blocked?.hidden.map((h) => (
            <Pressable key={h.user.id!} onPress={() => router.push({ pathname: '/forum/user/[id]', params: { id: h.user.id! } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10 }}>
              <FAvatar a={h.user} size={36} /><T style={{ flex: 1 }}>{h.user.name}</T><T size={12} color={colors.muted}>{[h.noStory ? tr('القصص') : null, h.noPosts ? tr('المنشورات') : null].filter(Boolean).join(' · ')}</T><Ionicons name={chev.next} size={16} color={colors.chevron} />
            </Pressable>
          ))}
        </Card>

        <T w="semibold" size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('كلمة المرور')}</T>
        <Card style={{ gap: 10 }}>
          <TextInput value={pw.old} onChangeText={(v) => setPw({ ...pw, old: v })} placeholder={tr('كلمة المرور الحالية')} placeholderTextColor={colors.faint} secureTextEntry style={[inputStyle, { writingDirection: 'ltr', textAlign: 'left' }]} accessibilityLabel={tr('كلمة المرور الحالية')} />
          <TextInput value={pw.next} onChangeText={(v) => setPw({ ...pw, next: v })} placeholder={tr('كلمة المرور الجديدة')} placeholderTextColor={colors.faint} secureTextEntry style={[inputStyle, { writingDirection: 'ltr', textAlign: 'left' }]} accessibilityLabel={tr('كلمة المرور الجديدة')} />
          <Button title={tr('تغيير كلمة المرور')} kind="light" disabled={!pw.old || pw.next.length < 8} onPress={changePw} />
        </Card>
        <Button title={tr('تسجيل الخروج من المجتمع')} kind="danger" onPress={async () => { if (await confirm(tr('تسجيل الخروج من المجتمع؟'), tr('يمكنك تسجيل الدخول مجدداً باسم المستخدم وكلمة المرور.'), tr('خروج'))) { await forumLogout(); router.back(); router.back(); } }} />

        {/* حذف حساب المجتمع نهائياً */}
        <T w="semibold" size={13} color={colors.danger} style={{ paddingHorizontal: 4, marginTop: 10 }}>{tr('حذف حساب المجتمع')}</T>
        <Card style={{ gap: 10 }}>
          <T size={14} color={colors.text2} style={{ lineHeight: 22 }}>{tr('ينحذف اسم المستخدم والإيميل وكل منشوراتك وقصصك وومضاتك وتعليقاتك ورسائلك الخاصة نهائياً، وما تنسترجع.')}</T>
          <T size={14} color={colors.text2} style={{ lineHeight: 22 }}>{tr('حسابك بالتطبيق ومحادثتك وملفاتك مع المدرب تبقى كما هي، وتقدر تسوي حساب مجتمع جديد بأي وقت.')}</T>
          {del.open ? (
            <>
              <TextInput value={del.pass} onChangeText={(v) => setDel({ ...del, pass: v })} placeholder={tr('اكتب كلمة مرور المجتمع للتأكيد')} placeholderTextColor={colors.faint} secureTextEntry autoFocus
                style={[inputStyle, { writingDirection: 'ltr', textAlign: 'left' }]} accessibilityLabel={tr('كلمة المرور')} />
              <Button title={tr('حذف نهائياً')} kind="danger" loading={del.busy} disabled={del.pass.length < 8} onPress={async () => {
                if (!(await confirm(tr('حذف حساب المجتمع نهائياً؟'), tr('كل محتواك بالمجتمع ينحذف وما ينسترجع.'), tr('حذف'), true))) return;
                setDel({ ...del, busy: true });
                try { await deleteForumAccount(del.pass); haptic.success(); notice(tr('انحذف حساب المجتمع')); router.back(); router.back(); }
                catch (e: any) { haptic.error(); setDel({ ...del, busy: false }); notice(tr('تعذّر الحذف'), e.message); }
              }} />
            </>
          ) : <Button title={tr('حذف حساب المجتمع')} kind="light" onPress={() => setDel({ ...del, open: true })} />}
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
