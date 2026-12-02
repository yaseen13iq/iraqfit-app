// ملصقاتي: صور يضيفها المستخدم (من الصور أو الملفات) ويرسلها كملصق
import { useSyncExternalStore } from 'react';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { api, API_URL, ApiError, clientHeaders, getToken } from './api';
import { releaseLocal } from './cleanup';
import { tr } from './i18n';

export type MySticker = { id: string; url: string; caption: string; color: string; outline: boolean; at: number };

let items: MySticker[] = [];
// نحفظ لأي حساب انحمّلت القائمة، حتى ما تظهر ملصقات حساب قديم بعد تبديل الحساب
let loadedFor: string | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const set = (v: MySticker[]) => { items = v; emit(); };

export function useMyStickers() {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => items, () => items);
}
export const stickersLoaded = () => !!loadedFor && loadedFor === getToken();

export async function loadStickers() {
  if (loadedFor !== getToken()) set([]);
  const r = await api<{ items: MySticker[] }>('/stickers');
  loadedFor = getToken();
  set(r.items || []);
}

// تجهيز الصورة: مربع 512×512، PNG يحافظ على الشفافية، وJPG للصور العادية
export async function prepareSticker(uri: string, mime: string, w?: number, h?: number): Promise<{ uri: string; type: string }> {
  if (mime === 'image/gif') return { uri, type: mime };
  const keepAlpha = mime === 'image/png' || mime === 'image/webp';
  const ctx = ImageManipulator.manipulate(uri);
  if (w && h && w !== h) {
    const s = Math.min(w, h);
    ctx.crop({ originX: Math.round((w - s) / 2), originY: Math.round((h - s) / 2), width: s, height: s });
  }
  ctx.resize({ width: 512, height: 512 });
  const img = await ctx.renderAsync();
  const out = await img.saveAsync(keepAlpha ? { format: SaveFormat.PNG } : { format: SaveFormat.JPEG, compress: 0.9 });
  return { uri: out.uri, type: keepAlpha ? 'image/png' : 'image/jpeg' };
}

export async function addSticker(uri: string, type: string, caption: string, color: string, outline: boolean) {
  const blob = await (await fetch(uri)).blob();
  const headers: Record<string, string> = { 'content-type': type, 'x-caption': encodeURIComponent(caption), 'x-color': color, 'x-outline': outline ? '1' : '0', ...clientHeaders() };
  const t = getToken();
  if (t) headers.authorization = `Bearer ${t}`;
  const res = await fetch(API_URL + '/stickers', { method: 'POST', headers, body: blob }).catch(() => null);
  if (!res) throw new ApiError(0, 'offline', tr('تأكد من اتصالك بالإنترنت'));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || 'error', data.message || tr('تعذّر حفظ الملصق'));
  releaseLocal(uri);
  set([data, ...items]);
  return data as MySticker;
}

export async function editSticker(id: string, patch: Partial<Pick<MySticker, 'caption' | 'color' | 'outline'>>) {
  const x = await api<MySticker>(`/stickers/${id}`, { method: 'PATCH', body: patch });
  set(items.map((s) => (s.id === id ? x : s)));
  return x;
}

export async function removeSticker(id: string) {
  set(items.filter((s) => s.id !== id));
  await api(`/stickers/${id}`, { method: 'DELETE' }).catch(() => loadStickers().catch(() => {}));
}

export const clearStickers = () => { loadedFor = null; set([]); };
export const myStickerById = (id: string) => items.find((s) => s.id === id);
