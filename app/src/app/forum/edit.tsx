// تعديل حساب المجتمع: الصورة، الاسم، النبذة، الخصوصية، كلمة السر، المحظورين، والخروج
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, Switch, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { T, Card, Button, inputStyle } from '@/components/ui';
import { FHeader } from '@/components/forum/Header';
import { FAvatar } from '@/components/forum/FAvatar';
import { colors, chev } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { fapi, forumUpload, forumLogout, refreshForum, patchForumMe, useForum, type FAuthor, type FMe, type FPrivacy } from '@/lib/forum';
import { confirm, notice } from '@/lib/confirm';

export default function ForumEdit() {
  useTheme();
  const { me } = useForum();
  // ننتظر بيانات الحساب قبل ما نعبّي الحقول (عند الفتح المباشر)
  if (!me) return <View style={{ flex: 1, backgroundColor: colors.bg }}><FHeader title={tr('تعديل الملف')} /><ActivityIndicator color={colors.accent} style={{ marginTop: 30 }} /></View>;
  return <EditForm me={me} />;
}

function EditForm({ me }: { me: FMe }) {
  const [name, setName] = useState(me.name);
  const [bio, setBio] = useState(me.bio || '');
  const [priv, setPriv] = useState<FPrivacy>(me.privacy);
  const [busy, setBusy] = useState(false);
  const [pw, setPw] = useState({ old: '', next: '' });
  const [blocked, setBlocked] = useState<{ blocked: FAuthor[]; hidden: { user: FAuthor; noStory: boolean; noPosts: boolean }[] } | null>(null);
  useEffect(() => { fapi('/me/blocked').then(setBlocked).catch(() => {}); }, []);
  const save = async () => {
    setBusy(true);
    try { const r = await fapi('/me', { method: 'PATCH', body: { name, bio, privacy: priv } }); patchForumMe(r.me); router.back(); } catch (e: any) { notice(tr('ما انحفظ'), e.message); } finally { setBusy(false); }
  };
  const avatar = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.8 });
    if (r.canceled || !r.assets?.length) return;
    try { await forumUpload('avatar', r.assets[0].uri, r.assets[0].mimeType || 'image/jpeg'); await refreshForum(); } catch (e: any) { notice(tr('فشل الرفع'), e.message); }
  };
  const changePw = async () => {
    try { await fapi('/me/password', { method: 'POST', body: { old: pw.old, password: pw.next } }); setPw({ old: '', next: '' }); notice(tr('تغيّرت كلمة السر ✓')); } catch (e: any) { notice(tr('ما تغيّرت'), e.message); }
  };
  const DM: [FPrivacy['dm'], string][] = [['all', 'الكل'], ['friends', 'الأصدقاء بس'], ['none', 'ماكو أحد']];
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <FHeader title={tr('تعديل الملف')} right={<Pressable onPress={save} disabled={busy} accessibilityRole="button" style={{ padding: 10 }}><T w="bold" color={colors.accent}>{tr('حفظ')}</T></Pressable>} />
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Pressable onPress={avatar} accessibilityRole="button" accessibilityLabel={tr('تغيير الصورة')} style={{ alignSelf: 'center', alignItems: 'center', gap: 8 }}>
          <FAvatar a={me} size={96} />
          <T w="semibold" color={colors.accent}>{tr('تغيير الصورة')}</T>
        </Pressable>
        <T size={12} color={colors.muted} style={{ textAlign: 'center' }}>{tr('منو يشوف صورتك يتحدد من «الخصوصية والمحادثة» بإعدادات التطبيق.')}</T>
        <TextInput value={name} onChangeText={setName} placeholder={tr('الاسم')} placeholderTextColor={colors.placeholder} style={inputStyle} maxLength={40} accessibilityLabel={tr('الاسم')} />
        <TextInput value={bio} onChangeText={setBio} placeholder={tr('نبذة عنك')} placeholderTextColor={colors.placeholder} style={[inputStyle, { minHeight: 80, textAlignVertical: 'top', paddingTop: 12 }]} multiline maxLength={300} accessibilityLabel={tr('نبذة عنك')} />

        <T w="semibold" size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('الخصوصية')}</T>
        <Card style={{ gap: 12 }}>
          <T w="medium" size={15}>{tr('منو يقدر يراسلني؟')}</T>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {DM.map(([k, l]) => (
              <Pressable key={k} onPress={() => setPriv({ ...priv, dm: k })} accessibilityRole="radio" accessibilityState={{ selected: priv.dm === k }} style={{ flex: 1, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: priv.dm === k ? colors.accent : colors.field }}>
                <T w="semibold" size={13} color={priv.dm === k ? '#fff' : colors.text}>{tr(l)}</T>
              </Pressable>
            ))}
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}><T w="medium" size={15}>{tr('إخفاء المتابعين واللي أتابعهم')}</T><T size={12} color={colors.muted}>{tr('محد يشوف القائمة غيرك')}</T></View>
            <Switch value={priv.hideFollows} onValueChange={(v) => setPriv({ ...priv, hideFollows: v })} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={tr('إخفاء المتابعين واللي أتابعهم')} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <View style={{ flex: 1 }}><T w="medium" size={15}>{tr('حماية قصصي من التصوير')}</T><T size={12} color={colors.muted}>{tr('بالأندرويد ينمنع التصوير، وبالآيفون يوصلك تنبيه إذا أحد صوّر')}</T></View>
            <Switch value={priv.protectStories} onValueChange={(v) => setPriv({ ...priv, protectStories: v })} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={tr('حماية قصصي من التصوير')} />
          </View>
        </Card>

        <T w="semibold" size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('المحظورين والمخفيين')}</T>
        <Card style={{ paddingVertical: 4 }}>
          {!blocked || (!blocked.blocked.length && !blocked.hidden.length) ? <T color={colors.muted} style={{ padding: 12 }}>{tr('ماكو أحد')}</T> : null}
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

        <T w="semibold" size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('كلمة السر')}</T>
        <Card style={{ gap: 10 }}>
          <TextInput value={pw.old} onChangeText={(v) => setPw({ ...pw, old: v })} placeholder={tr('كلمة السر الحالية')} placeholderTextColor={colors.placeholder} secureTextEntry style={[inputStyle, { writingDirection: 'ltr', textAlign: 'left' }]} accessibilityLabel={tr('كلمة السر الحالية')} />
          <TextInput value={pw.next} onChangeText={(v) => setPw({ ...pw, next: v })} placeholder={tr('كلمة السر الجديدة')} placeholderTextColor={colors.placeholder} secureTextEntry style={[inputStyle, { writingDirection: 'ltr', textAlign: 'left' }]} accessibilityLabel={tr('كلمة السر الجديدة')} />
          <Button title={tr('تغيير كلمة السر')} kind="light" disabled={!pw.old || pw.next.length < 8} onPress={changePw} />
        </Card>
        <Button title={tr('تسجيل الخروج من المجتمع')} kind="danger" onPress={async () => { if (await confirm(tr('تسجيل الخروج من المجتمع؟'), tr('تقدر ترجع تدخل باسم المستخدم وكلمة السر.'), tr('خروج'))) { await forumLogout(); router.back(); router.back(); } }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
