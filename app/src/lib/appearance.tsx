// الوضع الفاتح/الداكن: تلقائي حسب الجهاز، أو يختاره المستخدم يدوياً
// نبدّل قيم «colors» ونعيد رسم كل شاشة تستدعي useTheme()
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Appearance, I18nManager, Platform, useColorScheme } from 'react-native';
import * as SystemUI from 'expo-system-ui';
import { applyPalette, colors, currentScheme } from './theme';
import { getDevicePrefs, setDevicePrefs } from './devicePrefs';
import { getLang, setLangValue, isRTL, type Lang } from './i18n';

export type ThemePref = 'system' | 'light' | 'dark';
type Ctx = { scheme: 'light' | 'dark'; pref: ThemePref; setPref: (p: ThemePref) => void; lang: Lang; setLang: (l: Lang) => void; rtl: boolean; version: number };
const ThemeCtx = createContext<Ctx>({ scheme: 'light', pref: 'system', setPref: () => {}, lang: 'ar', setLang: () => {}, rtl: true, version: 0 });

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
// اتجاه الواجهة على الموبايل: يتثبت للمرة الجاية، وبنفس الجلسة نقلب الاتجاه من الجذر
function nativeDirection(rtl: boolean) {
  if (Platform.OS === 'web') return;
  try { I18nManager.allowRTL(true); I18nManager.forceRTL(rtl); I18nManager.swapLeftAndRightInRTL(true); } catch {}
}
nativeDirection(isRTL());

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const system = useColorScheme();
  const [pref, setPrefState] = useState<ThemePref>(initialPref);
  const [lang, setLangState] = useState<Lang>(getLang());
  const scheme: 'light' | 'dark' = pref === 'system' ? (system === 'dark' ? 'dark' : 'light') : pref;
  // نبدّل الألوان أثناء الرسم نفسه حتى كل الأبناء يقرون القيم الجديدة
  if (currentScheme() !== scheme) applyPalette(scheme);
  const [version, setVersion] = useState(0);
  const [seen, setSeen] = useState(scheme + lang);
  if (seen !== scheme + lang) { setSeen(scheme + lang); setVersion((v) => v + 1); }

  useEffect(() => { SystemUI.setBackgroundColorAsync(colors.bg).catch(() => {}); }, [scheme]);

  const setPref = useCallback((p: ThemePref) => {
    setDevicePrefs({ theme: p });
    nativeOverride(p);
    setPrefState(p);
  }, []);
  const setLang = useCallback((l: Lang) => {
    setDevicePrefs({ lang: l });
    setLangValue(l);
    nativeDirection(l !== 'en');
    setLangState(l);
  }, []);
  const rtl = lang !== 'en';
  const value = useMemo(() => ({ scheme, pref, setPref, lang, setLang, rtl, version }), [scheme, pref, setPref, lang, setLang, rtl, version]);
  return <ThemeCtx.Provider value={value}>{children}</ThemeCtx.Provider>;
}
