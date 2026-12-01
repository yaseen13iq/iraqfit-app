// إعدادات الجهاز المحلية (المظهر، اللغة، حجم الخط، الخلفية…): تُقرأ بشكل فوري عند فتح التطبيق
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

const KEY = 'iqf_device_prefs';
export type DevicePrefs = {
  theme?: 'system' | 'light' | 'dark';
  lang?: 'ar' | 'ckb' | 'kmr' | 'en';
  chatFont?: number; // حجم خط الرسائل
  appIcon?: string | null;
  wallpaper?: string; // معرّف الخلفية أو photo
  wallPhoto?: string;
  wallBlur?: boolean;
  wallMotion?: boolean;
  accent?: string;
  autoCellular?: boolean;
  autoWifi?: boolean;
};

function readRaw(): string | null {
  try {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(KEY) ?? null;
    return SecureStore.getItem(KEY);
  } catch { return null; }
}
let cache: DevicePrefs | null = null;
export function getDevicePrefs(): DevicePrefs {
  if (cache) return cache;
  try { cache = JSON.parse(readRaw() || '{}') || {}; } catch { cache = {}; }
  return cache!;
}
export function setDevicePrefs(p: Partial<DevicePrefs>): DevicePrefs {
  cache = { ...getDevicePrefs(), ...p };
  const raw = JSON.stringify(cache);
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, raw);
    else SecureStore.setItem(KEY, raw);
  } catch {}
  return cache;
}
