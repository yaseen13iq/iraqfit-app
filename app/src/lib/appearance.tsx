// الوضع الفاتح/الداكن: تلقائي حسب الجهاز، أو يختاره المستخدم يدوياً
// نبدّل قيم «colors» ونعيد رسم كل شاشة تستدعي useTheme()
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { applyPalette, colors, currentScheme } from './theme';
import { getDevicePrefs, setDevicePrefs } from './devicePrefs';

export type ThemePref = 'system' | 'light' | 'dark';
type Ctx = { scheme: 'light' | 'dark'; pref: ThemePref; setPref: (p: ThemePref) => void; version: number };
const ThemeCtx = createContext<Ctx>({ scheme: 'light', pref: 'system', setPref: () => {}, version: 0 });

// كل مكوّن يستخدم الألوان يستدعي هذا حتى ينرسم من جديد لما يتغيّر الوضع
export const useTheme = () => useContext(ThemeCtx);

function nativeOverride(p: ThemePref) {
  if (Platform.OS === 'web') return;
  // حتى الكيبورد والتنبيهات وأدوات النظام تتبع اختيار المستخدم
  try { Appearance.setColorScheme(p === 'system' ? ('auto' as any) : p); } catch {}
}

// نطبّق الاختيار المحفوظ قبل أول رسم (بدون وميض)
const initialPref: ThemePref = getDevicePrefs().theme || 'system';
nativeOverride(initialPref);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>(initialPref);
  const scheme: 'light' | 'dark' = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  // نبدّل الألوان أثناء الرسم نفسه حتى كل الأبناء يقرون القيم الجديدة
  if (currentScheme() !== scheme) applyPalette(scheme);
  const [version, setVersion] = useState(0);
  const [seen, setSeen] = useState(scheme);
  if (seen !== scheme) { setSeen(scheme); setVersion((v) => v + 1); }

  useEffect(() => { SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {}); }, [scheme]);

  const setPref = useCallback((p: ThemePref) => {
    setDevicePrefs({ theme: p });
    nativeOverride(p);
    setPrefState(p);
  }, []);
  const value = useMemo(() => ({ scheme, pref, setPref, version }), [scheme, pref, setPref, version]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}
