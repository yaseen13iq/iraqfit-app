// التخزين والبيانات: حجم الكاش حسب النوع مع مسحه (مثل تيليجرام)، والتنزيل التلقائي
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, Switch, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Path } from 'react-native-svg';
import * as Haptics from 'expo-haptics';
import { T, Card, Button } from '@/components/ui';
import { colors, chev, fmtSize } from '@/lib/theme';
import { useTheme } from '@/lib/appearance';
import { tr } from '@/lib/i18n';
import { confirm } from '@/lib/confirm';
import { cacheUsage, clearCache, storageSupported, type Cat, type Usage } from '@/lib/storage';

const CATS: { k: Cat; label: string; color: string; icon: any }[] = [
  { k: 'images', label: 'الصور', color: '#3B82F6', icon: 'image' },
  { k: 'videos', label: 'الفيديوهات', color: '#A855F7', icon: 'videocam' },
  { k: 'voice', label: 'البصمات', color: '#F97316', icon: 'mic' },
  { k: 'files', label: 'الملفات', color: '#10B981', icon: 'document' },
  { k: 'other', label: 'أخرى', color: '#94A3B8', icon: 'ellipsis-horizontal' }
];

// دائرة الاستخدام
function Donut({ u, size = 190 }: { u: Usage; size?: number }) {
  useTheme();
  const total = CATS.reduce((a, c) => a + u[c.k], 0);
  const r = size / 2 - 14, cx = size / 2, cy = size / 2;
  let a0 = -Math.PI / 2;
  const arcs = total ? CATS.filter((c) => u[c.k] > 0).map((c) => {
    const frac = u[c.k] / total;
    const a1 = a0 + Math.max(frac * Math.PI * 2 - 0.04, 0.02);
    const large = a1 - a0 > Math.PI ? 1 : 0;
    const d = `M${cx + r * Math.cos(a0)},${cy + r * Math.sin(a0)} A${r},${r} 0 ${large} 1 ${cx + r * Math.cos(a1)},${cy + r * Math.sin(a1)}`;
    a0 += frac * Math.PI * 2;
    return <Path key={c.k} d={d} stroke={c.color} strokeWidth={18} fill="none" strokeLinecap="round" />;
  }) : null;
  return (
    <View style={{ width: size, height: size, alignSelf: 'center', alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={{ position: 'absolute' }}>
        <Circle cx={cx} cy={cy} r={r} stroke={colors.line} strokeWidth={18} fill="none" />
        {arcs}
      </Svg>
      <T w="bold" size={24}>{total ? fmtSize(total) : '0'}</T>
      <T size={12} color={colors.muted}>{tr('ملفات مؤقتة')}</T>
    </View>
  );
}

export default function StorageScreen() {
  const insets = useSafeAreaInsets();
  const { device, setDevice } = useTheme();
  const [u, setU] = useState<Usage | null>(null);
  const [sel, setSel] = useState<Set<Cat>>(new Set(CATS.map((c) => c.k)));
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { cacheUsage().then(setU).catch(() => setU({ images: 0, videos: 0, voice: 0, files: 0, other: 0 })); }, []);
  useEffect(() => { load(); }, [load]);
  const selectedSize = u ? [...sel].reduce((a, k) => a + u[k], 0) : 0;

  const clear = async () => {
    if (!(await confirm(tr('مسح الكاش؟'), tr('ستُمسح الملفات المؤقتة من هذا الجهاز فقط. تبقى الصور والفيديوهات في المحادثة، وتُنزَّل مجدداً عند فتحها.'), tr('مسح'), true))) return;
    setBusy(true);
    try { await clearCache([...sel]); Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {}); } finally { setBusy(false); load(); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ paddingTop: insets.top + 6, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
        <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} accessibilityRole="button" accessibilityLabel={tr('رجوع')} style={{ flexDirection: 'row', alignItems: 'center', height: 44, paddingHorizontal: 6 }}>
          <Ionicons name={chev.back} size={26} color={colors.accent} />
          <T size={16} color={colors.accent}>{tr('رجوع')}</T>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 18, paddingBottom: insets.bottom + 30, gap: 14 }}>
        <T w="bold" size={30} style={{ lineHeight: 42 }}>{tr('التخزين والبيانات')}</T>

        <Card style={{ gap: 14 }}>
          {!u ? <ActivityIndicator color={colors.accent} style={{ padding: 40 }} /> : (
            <>
              <Donut u={u} />
              {!storageSupported ? <T size={13} color={colors.muted} style={{ textAlign: 'center' }}>{tr('في المتصفح، يدير المتصفح نفسه الملفات المؤقتة.')}</T> : null}
              <View>
                {CATS.map((c, i) => {
                  const on = sel.has(c.k);
                  return (
                    <Pressable key={c.k} onPress={() => { const n = new Set(sel); if (on) n.delete(c.k); else n.add(c.k); setSel(n); Haptics.selectionAsync().catch(() => {}); }}
                      accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={tr(c.label)}
                      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 11, borderTopWidth: i ? 0.5 : 0, borderTopColor: colors.line }}>
                      <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? c.color : colors.chevron} />
                      <View style={{ width: 30, height: 30, borderRadius: 8, backgroundColor: c.color + '22', alignItems: 'center', justifyContent: 'center' }}>
                        <Ionicons name={c.icon} size={16} color={c.color} />
                      </View>
                      <T w="medium" size={15} style={{ flex: 1 }}>{tr(c.label)}</T>
                      <T size={14} color={colors.muted}>{u[c.k] ? fmtSize(u[c.k]) : '0'}</T>
                    </Pressable>
                  );
                })}
              </View>
              <Button title={selectedSize ? tr('مسح الكاش · {0}', fmtSize(selectedSize)) : tr('مسح الكاش')} kind="accent" loading={busy} disabled={!selectedSize || !storageSupported} onPress={clear} />
            </>
          )}
        </Card>
        <T size={13} color={colors.muted} style={{ paddingHorizontal: 4 }}>{tr('جميع الصور والفيديوهات والرسائل الصوتية محفوظة على الخادم، ويمكنك تنزيلها مجدداً متى شئت.')}</T>

        <Card style={{ paddingVertical: 2 }}>
          <T w="semibold" size={16} style={{ paddingTop: 12, paddingBottom: 4 }}>{tr('التنزيل التلقائي للصور والفيديو')}</T>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderBottomWidth: 0.5, borderBottomColor: colors.line }}>
            <Ionicons name="cellular" size={20} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <T w="medium" size={15}>{tr('عبر بيانات الهاتف')}</T>
              <T size={12} color={colors.muted}>{tr('متوقف لتوفير باقة الإنترنت')}</T>
            </View>
            <Switch value={!!device.autoCellular} onValueChange={(v) => setDevice({ autoCellular: v })} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={tr('عبر بيانات الهاتف')} />
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 }}>
            <Ionicons name="wifi" size={20} color={colors.accent} />
            <View style={{ flex: 1 }}>
              <T w="medium" size={15}>{tr('عبر الواي فاي')}</T>
            </View>
            <Switch value={device.autoWifi !== false} onValueChange={(v) => setDevice({ autoWifi: v })} trackColor={{ true: colors.accent, false: colors.track }} thumbColor="#fff" accessibilityLabel={tr('عبر الواي فاي')} />
          </View>
        </Card>
      </ScrollView>
    </View>
  );
}
