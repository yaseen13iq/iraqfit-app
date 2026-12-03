// الاتصال بخادم التطبيق
import { releaseLocal } from './cleanup';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { tr } from './i18n';
import appJson from '../../app.json';

// نخبر الخادم بنوع الجهاز وإصدار التطبيق (للإحصائيات ولشاشة التحديث)
export const APP_VERSION: string = appJson.expo.version;
export const clientHeaders = (): Record<string, string> => ({ 'x-app-platform': Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web', 'x-app-version': APP_VERSION });

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8788').replace(/\/+$/, '');
const TOKEN_KEY = 'iqf_session';

let token: string | null = null;

// الرمز يُحفظ في Keychain/Keystore. إذا النظام رفض (نادر، مثل نسخة بدون توقيع) نكمل بالذاكرة حتى ما يعلق التطبيق على شاشة التحميل
const withTimeout = <T,>(p: Promise<T>, ms: number, fallback: T) => Promise.race([p, new Promise<T>((r) => setTimeout(() => r(fallback), ms))]);
const store = {
  async get(): Promise<string | null> {
    if (Platform.OS === 'web') { try { return globalThis.localStorage?.getItem(TOKEN_KEY) ?? null; } catch { return null; } }
    try { return await withTimeout(SecureStore.getItemAsync(TOKEN_KEY), 4000, null); } catch { return null; }
  },
  async set(v: string) {
    if (Platform.OS === 'web') { try { globalThis.localStorage?.setItem(TOKEN_KEY, v); } catch {} return; }
    try { await SecureStore.setItemAsync(TOKEN_KEY, v); } catch {}
  },
  async del() {
    if (Platform.OS === 'web') { try { globalThis.localStorage?.removeItem(TOKEN_KEY); } catch {} return; }
    try { await SecureStore.deleteItemAsync(TOKEN_KEY); } catch {}
  }
};

export async function loadToken() { token = await store.get(); return token; }
export async function saveToken(t: string) { token = t; await store.set(t); }
export async function clearToken() { token = null; await store.del(); }
export const getToken = () => token;

export class ApiError extends Error {
  status: number; code: string;
  // رسائل الخادم تتترجم حسب لغة المستخدم (إذا موجودة بالقاموس)
  constructor(status: number, code: string, message: string) { super(tr(message)); this.status = status; this.code = code; }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };
// لما الخادم يگول «محظور» أو «الميزة موقوفة» نحدّث حالة الحساب
let onBanned: (() => void) | null = null;
export const setBannedHandler = (fn: () => void) => { onBanned = fn; };

export async function api<T = any>(path: string, opts: { method?: string; body?: any; headers?: Record<string, string> } = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json', ...clientHeaders(), ...(opts.headers || {}) };
  if (token) headers.authorization = `Bearer ${token}`;
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  let res: Response;
  // مهلة 20 ثانية: مع النت الضعيف ما يعلق الطلب للأبد (الشاشة تبين المحفوظ وتعيد المحاولة)
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    res = await fetch(API_URL + path, { method: opts.method || 'GET', headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined, signal: ctl.signal });
  } catch {
    throw new ApiError(0, 'offline', tr('تأكد من اتصالك بالإنترنت'));
  } finally { clearTimeout(timer); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token && onUnauthorized) onUnauthorized();
    if (res.status === 403 && (data.error === 'banned' || data.error === 'feature_off') && onBanned) onBanned();
    throw new ApiError(res.status, data.error || 'error', data.message || tr('حدث خطأ، حاول مرة أخرى'));
  }
  return data as T;
}

// رفع ملف (صورة، فيديو، بصمة، PDF) من رابط محلي على الجهاز
export async function uploadFile(path: string, uri: string, contentType: string, name?: string): Promise<{ key: string; url: string; size: number }> {
  const blob = await (await fetch(uri)).blob();
  const headers: Record<string, string> = { 'content-type': contentType, ...clientHeaders() };
  if (token) headers.authorization = `Bearer ${token}`;
  if (name) headers['x-filename'] = encodeURIComponent(name);
  let res: Response;
  try {
    res = await fetch(API_URL + path, { method: 'POST', headers, body: blob });
  } catch {
    throw new ApiError(0, 'offline', tr('فشل الرفع، تأكد من اتصالك بالإنترنت'));
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || 'error', data.message || tr('فشل رفع الملف'));
  releaseLocal(uri);
  return data;
}

// رفع صورة شخصية
export async function uploadAvatar(path: string, uri: string, contentType: string): Promise<{ avatarUrl: string }> {
  const blob = await (await fetch(uri)).blob();
  const res = await fetch(API_URL + path, { method: 'POST', headers: { 'content-type': contentType, authorization: `Bearer ${token}` }, body: blob }).catch(() => null);
  if (!res) throw new ApiError(0, 'offline', tr('تأكد من اتصالك بالإنترنت'));
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || 'error', data.message || tr('فشل رفع الصورة'));
  releaseLocal(uri);
  return data;
}

// رفع فيديو كبير على أجزاء (10 ميغا لكل جزء)، 4 أجزاء بنفس الوقت، مع نسبة التقدّم والإلغاء الفوري
// بدون exerciseId: الفيديو يبقى محفوظ لحد ما ينحفظ التمرين (نرسل uploadId مع الحفظ)
export type UploadHandle = { cancelled: boolean; cancel: () => void; uploadId?: string };
export function newUploadHandle(): UploadHandle {
  const ctl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const h: UploadHandle & { ctl: AbortController | null } = {
    cancelled: false, ctl,
    cancel() {
      if (h.cancelled) return;
      h.cancelled = true;
      try { ctl?.abort(); } catch {}
      if (h.uploadId) api(`/coach/uploads/${h.uploadId}`, { method: 'DELETE' }).catch(() => {});
    }
  };
  return h;
}
const CONCURRENCY = 4;
export async function uploadLarge(uri: string, contentType: string, size: number, exerciseId: string | null, onProgress?: (p: number) => void, handle?: UploadHandle): Promise<any> {
  const cancelled = () => !!handle?.cancelled;
  const stop = () => new ApiError(0, 'cancelled', tr('أُلغي الرفع'));
  const start = await api<{ id: string; partSize: number; parts: number }>('/coach/uploads', { method: 'POST', body: { contentType, size } });
  if (handle) handle.uploadId = start.id;
  if (cancelled()) { api(`/coach/uploads/${start.id}`, { method: 'DELETE' }).catch(() => {}); throw stop(); }
  const signal = (handle as any)?.ctl?.signal;
  const reader = await openChunkReader(uri, size);
  const parts: { partNumber: number; etag: string }[] = [];
  let next = 0, done = 0, dead = false;
  const sendPart = async (i: number) => {
    const chunk = await reader.read(i * start.partSize, Math.min(start.partSize, size - i * start.partSize));
    let tries = 0;
    for (;;) {
      if (cancelled()) throw stop();
      try {
        const res = await fetch(`${API_URL}/coach/uploads/${start.id}/${i + 1}`, { method: 'PUT', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/octet-stream' }, body: chunk as any, signal });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new ApiError(res.status, data.error || 'error', data.message || tr('فشل رفع جزء من الفيديو'));
        parts.push({ partNumber: data.partNumber, etag: data.etag });
        return;
      } catch (e) {
        if (cancelled()) throw stop();
        if (++tries >= 4) throw e;
        await new Promise((r) => setTimeout(r, 1200 * tries));
      }
    }
  };
  const worker = async () => {
    while (next < start.parts && !dead) {
      if (cancelled()) throw stop();
      const i = next++;
      await sendPart(i);
      done++;
      onProgress?.(done / start.parts);
    }
  };
  try {
    await Promise.all(Array.from({ length: Math.min(CONCURRENCY, start.parts) }, worker));
    reader.close();
    if (cancelled()) throw stop();
    const done = await api<any>(`/coach/uploads/${start.id}/complete`, { method: 'POST', body: { exerciseId: exerciseId || undefined, parts } });
    releaseLocal(uri);
    return done;
  } catch (e) {
    dead = true;
    reader.close();
    api(`/coach/uploads/${start.id}`, { method: 'DELETE' }).catch(() => {});
    throw cancelled() ? stop() : e;
  }
}

// قراءة الملف جزء جزء بدون تحميله كله بالذاكرة
async function openChunkReader(uri: string, size: number): Promise<{ read: (offset: number, length: number) => Promise<Blob | Uint8Array>; close: () => void }> {
  if (Platform.OS === 'web') {
    const blob = await (await fetch(uri)).blob();
    return { read: async (o, l) => blob.slice(o, o + l), close: () => {} };
  }
  const { File } = await import('expo-file-system');
  const handle = new File(uri).open();
  return {
    read: async (o, l) => { handle.offset = o; return handle.readBytes(l); },
    close: () => { try { handle.close(); } catch {} }
  };
}

// أنواع البيانات
export type Subscription = { id: string; plan: string; planLabel: string; startsAt: number; endsAt: number; pausedAt: number | null; state: 'active' | 'paused' | 'expired' | 'upcoming' | 'none'; daysLeft: number };
export type Message = {
  id: string; memberId: string; senderId: string; fromCoach: boolean;
  kind: 'text' | 'image' | 'video' | 'audio' | 'file' | 'call' | 'system' | 'location' | 'exercise' | 'survey' | 'checkin' | 'sticker';
  body: string; replyTo: string | null; createdAt: number; editedAt?: number | null; broadcast?: boolean; mediaUrl?: string; deleted?: boolean; reactions?: { coach?: string; member?: string };
  media?: {
    type?: string; size?: number; name?: string; duration?: number; transcript?: string; round?: boolean; width?: number; height?: number; status?: string; kind?: string;
    lat?: number; lng?: number; label?: string; exerciseId?: string; caller?: 'coach' | 'member'; sticker?: string; caption?: string; color?: string; outline?: boolean; muscle?: string; sets?: string; coverUrl?: string; surveyId?: string; questions?: number;
    weight?: number | null; waist?: number | null; chest?: number | null; hips?: number | null; arm?: number | null; thigh?: number | null; bodyFat?: number | null; prevWeight?: number | null; note?: string;
  };
  pending?: boolean; failed?: boolean; deliveredAt?: number | null; readAt?: number | null; clientId?: string | null;
};
export type Checkin = { id: string; at: number; weight: number | null; waist: number | null; chest: number | null; hips: number | null; arm: number | null; thigh: number | null; bodyFat: number | null; note: string; addedBy: string };
export type DayPlan = { rest: boolean; title: string; note: string; exercises: string[] };
export type Exercise = { id: string; name: string; muscle: string; type: string; sets: string; description?: string; hasVideo: boolean; videoSize?: number; coverUrl?: string | null; videoUrl?: string };
export type Appointment = { id: string; memberId: string; memberName?: string; at: number; kind: 'audio' | 'video'; note: string; status: 'requested' | 'scheduled' | 'done' | 'cancelled'; requestedBy: string; createdAt: number };
export type Badge = { id?: string; type: string; label?: string; color?: string; status?: string; showChat?: boolean; showForum?: boolean; grantedAt?: number; expiresAt?: number | null; expired?: boolean };
export type FeatureKey = 'calls' | 'voice' | 'media' | 'files' | 'stickers' | 'appointments' | 'library' | 'progress' | 'schedule' | 'badgeRequests' | 'support' | 'forum' | 'stories' | 'reels';
export type FeatureState = { on: boolean; hidden?: boolean; blocked?: boolean; reason?: string; until?: number | null };
export type Features = Partial<Record<FeatureKey, FeatureState>>;
export type Ban = { scope: 'app' | 'forum'; reason: string; until: number | null; at: number | null };
export type AppUpdate = { version: string; title: string; notes: string; imageUrl: string | null; forced: boolean; iosUrl: string; androidUrl: string; publishedAt: number | null };
export type Announcement = { id: string; style: 'window' | 'banner'; title: string; body: string; imageUrl: string | null; button: { label: string; url: string } | null };
export type AppConfig = { update: AppUpdate | null; announcement?: Announcement | null; features: Features; ban: Ban | null };
export type Me = {
  id: string; role: 'coach' | 'member'; name: string; instagram?: string; createdAt: number;
  subscription?: Subscription | null; coach?: { name: string; online: boolean; avatarUrl?: string | null; badges?: Badge[] }; unread?: number; avatarUrl?: string | null;
  lastMessage?: { at: number; preview: string; fromCoach: boolean } | null; pinned?: Message | null; settings?: { lockMode: string };
  privacy?: Privacy; prefs?: Prefs; permissions?: { canCall: boolean; canSaveMedia: boolean };
  features?: Features; badges?: Badge[]; ban?: Ban | null; gender?: 'm' | 'f' | 'x' | null;
};
export type PhotoVis = 'everyone' | 'friends' | 'coach';
export type Privacy = { lastSeen: boolean; online: boolean; readReceipts: boolean; photo?: PhotoVis };
export type Prefs = { quickReaction?: string; reactions?: string[]; lang?: string };
export type Presence = { online: boolean; lastSeen: number | null; hidden?: boolean };
export type ConvSettings = { pinned: boolean; mutedUntil: number | null; callsBlocked: boolean; saveMedia: boolean };
export type InboxItem = {
  id: string; name: string; tags: string[]; instagram?: string; avatarUrl?: string | null; lastMessageAt: number | null; preview: string | null; lastFromCoach: boolean;
  unread: number; needsReply: boolean; isNew: boolean; pinned?: boolean; muted?: boolean; mutedUntil?: number | null; subscription: { plan: string; planLabel: string; endsAt: number; state: string; daysLeft: number } | null;
  flags: { type: 'expiring' | 'expired' | 'silent'; days?: number }[];
  badges?: Badge[];
};
export type Call = { id: string; memberId: string; kind: 'audio' | 'video'; status: string; caller?: 'coach' | 'member'; createdAt: number; answeredAt?: number; endedAt?: number; duration?: number; memberName?: string; avatarUrl?: string | null };
