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

// أنواع البيانات
export type Subscription = { id: string; plan: string; planLabel: string; startsAt: number; endsAt: number; pausedAt: number | null; state: 'active' | 'paused' | 'expired' | 'upcoming' | 'none'; daysLeft: number };
export type Message = {
  id: string; memberId: string; senderId: string; fromCoach: boolean; kind: 'text' | 'image' | 'video' | 'audio' | 'file' | 'call' | 'system';
  body: string; replyTo: string | null; createdAt: number; broadcast?: boolean; mediaUrl?: string; deleted?: boolean;
  media?: { type?: string; size?: number; name?: string; duration?: number; width?: number; height?: number; status?: string };
  pending?: boolean; failed?: boolean;
};
export type Me = {
  id: string; role: 'coach' | 'member'; name: string; instagram?: string; createdAt: number;
  subscription?: Subscription | null; coach?: { name: string; online: boolean }; unread?: number;
  lastMessage?: { at: number; preview: string; fromCoach: boolean } | null; pinned?: Message | null; settings?: { lockMode: string };
};
export type InboxItem = {
  id: string; name: string; tags: string[]; instagram?: string; lastMessageAt: number | null; preview: string | null; lastFromCoach: boolean;
  unread: number; needsReply: boolean; isNew: boolean; subscription: { plan: string; planLabel: string; endsAt: number; state: string; daysLeft: number } | null;
  flags: { type: 'expiring' | 'expired' | 'silent'; days?: number }[];
};
export type Call = { id: string; memberId: string; kind: 'audio' | 'video'; status: string; createdAt: number; answeredAt?: number; endedAt?: number };
