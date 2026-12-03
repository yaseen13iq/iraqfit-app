// حفظ الرموز السرية: Keychain/Keystore أولاً، وإذا النظام رفض (نسخة بدون صلاحية Keychain) نحفظ بتخزين التطبيق المحلي حتى ما يطلع المستخدم من حسابه
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { kv } from './kv';

const fb = (k: string) => k + '_fb';
const withTimeout = <T,>(p: Promise<T>, ms: number, fallback: T) => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);

export async function secureGet(k: string): Promise<string | null> {
  if (Platform.OS === 'web') { try { return globalThis.localStorage?.getItem(k) ?? null; } catch { return null; } }
  let v: string | null = null;
  try { v = await withTimeout(SecureStore.getItemAsync(k), 6000, null); } catch {}
  return v || kv.get(fb(k));
}

export async function secureSet(k: string, v: string) {
  if (Platform.OS === 'web') { try { globalThis.localStorage?.setItem(k, v); } catch {} return; }
  let ok = false;
  try { await SecureStore.setItemAsync(k, v); ok = (await SecureStore.getItemAsync(k)) === v; } catch {}
  if (ok) kv.del(fb(k)); else kv.set(fb(k), v);
}

export async function secureDel(k: string) {
  if (Platform.OS === 'web') { try { globalThis.localStorage?.removeItem(k); } catch {} return; }
  kv.del(fb(k));
  try { await SecureStore.deleteItemAsync(k); } catch {}
}
