// بطاقة كود الدعوة مع النسخ والمشاركة
import React, { useState } from 'react';
import { Platform, Pressable, Share, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { T, Card } from './ui';
import { colors, fmtDate } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export const inviteLink = (code: string) => `https://app.iraqfit.com/invite/${code}`;

export function inviteMessage(name: string, code: string) {
  return tr('مرحباً {0} 👋\nحمّل تطبيق عراق فيت وادخل بهذا الكود لنكمل المتابعة داخل التطبيق:\n\nالكود: {1}\n{2}\n\nالكود صالح لمدة 7 أيام ولمرة واحدة.', name.split(' ')[0], code, inviteLink(code));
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
        <T w="semibold" size={14} color={colors.heroMuted}>{tr('كود الدعوة{0}', expiresAt ? tr(' · صالح حتى {0}', fmtDate(expiresAt)) : tr(' · صالح 7 أيام'))}</T>
      </View>
      <T w="bold" size={38} color="#fff" style={{ letterSpacing: 8, writingDirection: 'ltr', textAlign: 'center', lineHeight: 52 }} selectable>{code}</T>
      <View style={{ flexDirection: 'row', gap: 8 }}>
        <Pressable onPress={share} style={{ flex: 1, height: 48, borderRadius: 14, backgroundColor: '#fff', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Ionicons name="share-outline" size={18} color={colors.hero} />
          <T w="semibold" size={15} color={colors.hero}>{tr('مشاركة الرابط')}</T>
        </Pressable>
        <Pressable onPress={copy} style={{ flex: 1, height: 48, borderRadius: 14, backgroundColor: colors.heroLine, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
          <Ionicons name={copied ? 'checkmark' : 'copy-outline'} size={18} color="#fff" />
          <T w="semibold" size={15} color="#fff">{copied ? tr('تم النسخ') : tr('نسخ الرسالة')}</T>
        </Pressable>
      </View>
      <T size={12} color={colors.heroMuted}>{tr('أرسله إلى المشترك عبر إنستغرام أو واتساب، ليفتح التطبيق ويدخل مباشرة.')}</T>
    </Card>
  );
}
