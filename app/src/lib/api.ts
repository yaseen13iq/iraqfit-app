// الاتصال بخادم التطبيق
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:8788').replace(/\/+$/, '');
const TOKEN_KEY = 'iqf_session';

let token: string | null = null;

const store = {
  async get() {
    if (Platform.OS === 'web') { try { return globalThis.localStorage?.getItem(TOKEN_KEY) ?? null; } catch { return null; } }
    return SecureStore.getItemAsync(TOKEN_KEY);
  },
  async set(v: string) {
    if (Platform.OS === 'web') { try { globalThis.localStorage?.setItem(TOKEN_KEY, v); } catch {} return; }
    await SecureStore.setItemAsync(TOKEN_KEY, v);
  },
  async del() {
    if (Platform.OS === 'web') { try { globalThis.localStorage?.removeItem(TOKEN_KEY); } catch {} return; }
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
};

export async function loadToken() { token = await store.get(); return token; }
export async function saveToken(t: string) { token = t; await store.set(t); }
export async function clearToken() { token = null; await store.del(); }
export const getToken = () => token;

export class ApiError extends Error {
  status: number; code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

let onUnauthorized: (() => void) | null = null;
export const setUnauthorizedHandler = (fn: () => void) => { onUnauthorized = fn; };

export async function api<T = any>(path: string, opts: { method?: string; body?: any } = {}): Promise<T> {
  const headers: Record<string, string> = { accept: 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  let res: Response;
  try {
    res = await fetch(API_URL + path, { method: opts.method || 'GET', headers, body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined });
  } catch {
    throw new ApiError(0, 'offline', 'تأكد من اتصالك بالإنترنت');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && token && onUnauthorized) onUnauthorized();
    throw new ApiError(res.status, data.error || 'error', data.message || 'صار خطأ، جرّب مرة ثانية');
  }
  return data as T;
}

// رفع ملف (صورة، فيديو، بصمة، PDF) من رابط محلي على الجهاز
export async function uploadFile(path: string, uri: string, contentType: string, name?: string): Promise<{ key: string; url: string; size: number }> {
  const blob = await (await fetch(uri)).blob();
  const headers: Record<string, string> = { 'content-type': contentType };
  if (token) headers.authorization = `Bearer ${token}`;
  if (name) headers['x-filename'] = encodeURIComponent(name);
  let res: Response;
  try {
    res = await fetch(API_URL + path, { method: 'POST', headers, body: blob });
  } catch {
    throw new ApiError(0, 'offline', 'فشل الرفع، تأكد من الإنترنت');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || 'error', data.message || 'فشل رفع الملف');
  return data;
}

// رفع صورة شخصية
export async function uploadAvatar(path: string, uri: string, contentType: string): Promise<{ avatarUrl: string }> {
  const blob = await (await fetch(uri)).blob();
  const res = await fetch(API_URL + path, { method: 'POST', headers: { 'content-type': contentType, authorization: `Bearer ${token}` }, body: blob }).catch(() => null);
  if (!res) throw new ApiError(0, 'offline', 'تأكد من اتصالك بالإنترنت');
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || 'error', data.message || 'فشل رفع الصورة');
  return data;
}

// رفع فيديو كبير على أجزاء (١٠ ميغا لكل جزء) مع نسبة التقدّم
export async function uploadLarge(uri: string, contentType: string, size: number, exerciseId: string, onProgress?: (p: number) => void, signal?: { cancelled: boolean }) {
  const start = await api<{ id: string; partSize: number; parts: number }>('/coach/uploads', { method: 'POST', body: { contentType, size } });
  const reader = await openChunkReader(uri, size);
  const parts: { partNumber: number; etag: string }[] = [];
  try {
    for (let i = 0; i < start.parts; i++) {
      if (signal?.cancelled) throw new ApiError(0, 'cancelled', 'أُلغي الرفع');
      const chunk = await reader.read(i * start.partSize, Math.min(start.partSize, size - i * start.partSize));
      let tries = 0;
      for (;;) {
        try {
          const res = await fetch(`${API_URL}/coach/uploads/${start.id}/${i + 1}`, { method: 'PUT', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/octet-stream' }, body: chunk as any });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new ApiError(res.status, data.error || 'error', data.message || 'فشل رفع جزء من الفيديو');
          parts.push({ partNumber: data.partNumber, etag: data.etag });
          break;
        } catch (e) {
          if (++tries >= 3) throw e;
          await new Promise((r) => setTimeout(r, 1500 * tries));
        }
      }
      onProgress?.((i + 1) / start.parts);
    }
    reader.close();
    return await api<Exercise>(`/coach/uploads/${start.id}/complete`, { method: 'POST', body: { exerciseId, parts } });
  } catch (e) {
    reader.close();
    api(`/coach/uploads/${start.id}`, { method: 'DELETE' }).catch(() => {});
    throw e;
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
  kind: 'text' | 'image' | 'video' | 'audio' | 'file' | 'call' | 'system' | 'location' | 'exercise' | 'survey' | 'checkin';
  body: string; replyTo: string | null; createdAt: number; editedAt?: number | null; broadcast?: boolean; mediaUrl?: string; deleted?: boolean;
  media?: {
    type?: string; size?: number; name?: string; duration?: number; width?: number; height?: number; status?: string; kind?: string;
    lat?: number; lng?: number; label?: string; exerciseId?: string; muscle?: string; sets?: string; coverUrl?: string; surveyId?: string; questions?: number;
    weight?: number | null; waist?: number | null; chest?: number | null; hips?: number | null; arm?: number | null; thigh?: number | null; bodyFat?: number | null; prevWeight?: number | null; note?: string;
  };
  pending?: boolean; failed?: boolean;
};
export type Checkin = { id: string; at: number; weight: number | null; waist: number | null; chest: number | null; hips: number | null; arm: number | null; thigh: number | null; bodyFat: number | null; note: string; addedBy: string };
export type DayPlan = { rest: boolean; title: string; note: string; exercises: string[] };
export type Exercise = { id: string; name: string; muscle: string; type: string; sets: string; description?: string; hasVideo: boolean; videoSize?: number; coverUrl?: string | null; videoUrl?: string };
export type Appointment = { id: string; memberId: string; memberName?: string; at: number; kind: 'audio' | 'video'; note: string; status: 'requested' | 'scheduled' | 'done' | 'cancelled'; requestedBy: string; createdAt: number };
export type Me = {
  id: string; role: 'coach' | 'member'; name: string; instagram?: string; createdAt: number;
  subscription?: Subscription | null; coach?: { name: string; online: boolean; avatarUrl?: string | null }; unread?: number; avatarUrl?: string | null;
  lastMessage?: { at: number; preview: string; fromCoach: boolean } | null; pinned?: Message | null; settings?: { lockMode: string };
};
export type InboxItem = {
  id: string; name: string; tags: string[]; instagram?: string; avatarUrl?: string | null; lastMessageAt: number | null; preview: string | null; lastFromCoach: boolean;
  unread: number; needsReply: boolean; isNew: boolean; subscription: { plan: string; planLabel: string; endsAt: number; state: string; daysLeft: number } | null;
  flags: { type: 'expiring' | 'expired' | 'silent'; days?: number }[];
};
export type Call = { id: string; memberId: string; kind: 'audio' | 'video'; status: string; createdAt: number; answeredAt?: number; endedAt?: number; duration?: number; memberName?: string; avatarUrl?: string | null };
