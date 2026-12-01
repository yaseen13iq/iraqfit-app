// بطاقة كود الدعوة مع النسخ والمشاركة
import React, { useState } from 'react';
import { Platform, Pressable, Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { T, Card } from './ui';
import { colors, fmtDate } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';

export const inviteLink = (code: string) => `https://app.iraqfit.com/invite/${code}`;

export function inviteMessage(name: string, code: string) {
  return `هلا ${name.split(' ')[0]} 👋\nحمّل تطبيق عراق فيت وادخل بهذا الكود حتى نكمل المتابعة داخل التطبيق:\n\nالكود: ${code}\n${inviteLink(code)}\n\nالكود صالح 7 أيام ولمرة وحدة.`;
}

export function InviteCard({ name, code, expiresAt }: { name: string; code: string; expiresAt?: number }) {
  useTheme();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    await Clipboard.setStringAsync(inviteMessage(name, code));
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };
  const share = async () => {
    if (Platform.OS === 'web') return copy();
    Share.share({ message: inviteMessage(name, code) }).catch(() => {});
  };
  return (
    <Card dark style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <T w="semibold" size={14} color="#A1A1AA">كود الدعوة{expiresAt ? ` · صالح لغاية ${fmtDate(expiresAt)}` : ' · صالح 7 أيام'}</T>
      </View>
      <T w="bold" size={38} color="#fff" style={{ letterSpacing: 8, writingDirection: 'ltr', textAlign: 'center', lineHeight: 52 }} selectable>{code}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={share} style={{ flex: 1, height: 48, borderRadius: 14, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Ionicons name="share-outline" size={18} color="#fff" />
          <T w="semibold" size={15} color="#fff">مشاركة الرابط</T>
        </Pressable>
        <Pressable onPress={copy} style={{ flex: 1, height: 48, borderRadius: 14, backgroundColor: colors.inkLine, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={18} color="#fff" />
          <T w="semibold" size={15} color="#fff">{copied ? 'انتسخ' : 'نسخ الرسالة'}</T>
        </Pressable>
      </View>
      <T size={12} color="#71717A">أرسله للمشترك بالإنستغرام أو الواتساب. يفتح التطبيق ويدخل مباشرة.</T>
    </Card>
  );
}
