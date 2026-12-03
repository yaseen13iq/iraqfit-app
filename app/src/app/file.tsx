// عارض الملفات داخل التطبيق: اسم الملف وحجمه وزر مشاركة، والملف نفسه يبين بالصفحة (PDF بالآيفون)
import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@/components/Icon';
import { T, Button } from '@/components/ui';
import { colors, chev, fmtSize, fmtDate } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { shareFile } from '@/lib/media';
import { notice } from '@/lib/confirm';

export default function FileViewer() {
  useTheme();
  const insets = useSafeAreaInsets();
  const { url, name, size, type, at } = useLocalSearchParams<{ url: string; name?: string; size?: string; type?: string; at?: string }>();
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const title = name || tr('ملف');
  const meta = [size ? fmtSize(Number(size)) : null, at ? fmtDate(Number(at), true) : null].filter(Boolean).join(' · ');
  const share = async () => {
    setSharing(true);
    try { await shareFile(String(url), type, name); } catch (e: any) { notice(tr('تعذّرت المشاركة'), e.message); } finally { setSharing(false); }
  };
  // أندرويد ما يعرض PDF داخل التطبيق، فنطلع بطاقة الملف ويه فتح ومشاركة
  const inline = Platform.OS !== 'android';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 4, paddingHorizontal: 8, paddingBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.card, borderBottomWidth: 0.5, borderBottomColor: colors.line }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} hitSlop={8} style={{ width: 40, height: 44, alignItems: 'center', justifyContent: 'center' }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
        </Pressable>
        <View style={{ flex: 1, minWidth: 0 }}>
          <T w="semibold" size={16} numberOfLines={1}>{title}</T>
          {meta ? <T size={12} color={colors.muted}>{meta}</T> : null}
        </View>
        <Pressable onPress={share} disabled={sharing} accessibilityRole="button" accessibilityLabel={tr('مشاركة')} hitSlop={8} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: sharing ? 0.5 : 1 }}>
          {sharing ? <ActivityIndicator color={colors.accent} /> : <Ionicons name="share-outline" size={23} color={colors.accent} />}
        </Pressable>
      </View>
      {!url ? null : Platform.OS === 'web' ? (
        React.createElement('iframe', { src: url, title, style: { flex: 1, border: 0, width: '100%', height: '100%', background: colors.bg } })
      ) : inline ? (
        <View style={{ flex: 1 }}>
          <WebView source={{ uri: String(url) }} style={{ flex: 1, backgroundColor: colors.bg }} onLoadEnd={() => setLoading(false)} originWhitelist={['https://*', 'http://*']}
            allowsInlineMediaPlayback setSupportMultipleWindows={false} onShouldStartLoadWithRequest={(r) => r.url === url || r.navigationType !== 'click'} />
          {loading ? <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={colors.accent} /></View> : null}
        </View>
      ) : (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 30, gap: 14 }}>
          <View style={{ width: 86, height: 104, borderRadius: 18, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <Ionicons name="document-text" size={36} color={colors.accent} />
            <T w="bold" size={12} color={colors.accent}>PDF</T>
          </View>
          <T w="semibold" size={17} style={{ textAlign: 'center' }}>{title}</T>
          {meta ? <T size={13} color={colors.muted}>{meta}</T> : null}
          <Button title={tr('فتح الملف')} kind="accent" style={{ alignSelf: 'stretch' }} onPress={() => WebBrowser.openBrowserAsync(String(url)).catch(() => {})} />
          <Button title={tr('مشاركة أو حفظ')} kind="light" style={{ alignSelf: 'stretch' }} loading={sharing} onPress={share} />
        </View>
      )}
    </View>
  );
}
