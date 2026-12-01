// فتح رابط الدعوة app.iraqfit.com/invite/CODE داخل التطبيق
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { T, Button } from '@/components/ui';
import { useSession } from '@/lib/session';
import { cleanCode } from '@/lib/code';
import { colors } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';

export default function InviteLink() {
  useTheme();
  const { code } = useLocalSearchParams<{ code: string }>();
  const { me, redeem } = useSession();
  const [failed, setFailed] = useState<string | null>(null);
  const clean = cleanCode(String(code || ''));
  const error = clean.length !== 6 ? tr('رابط الدعوة غير صحيح') : failed;

  useEffect(() => {
    if (me || clean.length !== 6) return;
    redeem(clean).catch((e) => setFailed(e.message));
  }, [clean, me, redeem]);

  return (
    <View style={{ flex: 1, backgroundColor: colors.card, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 16 }}>
      {error ? (
        <>
          <T w="semibold" size={18} style={{ textAlign: 'center' }}>{error}</T>
          <Button title={tr('إدخال الكود يدوياً')} onPress={() => router.replace('/welcome')} style={{ alignSelf: 'stretch' }} />
        </>
      ) : (
        <>
          <ActivityIndicator color={colors.accent} />
          <T size={15} color={colors.muted}>{tr('جاري تفعيل حسابك…')}</T>
        </>
      )}
    </View>
  );
}
