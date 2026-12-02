// الدعم المباشر: الزائر يحفظ رمز محادثته بالجهاز، والمسجّل يستخدم حسابه
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { api, getToken, uploadFile, API_URL, APP_VERSION } from './api';

const KEY = 'iqf_support';
export type SupportAgent = { name: string; title?: string; avatarUrl?: string | null; founder?: boolean; hidden?: boolean } | null;
export type SupportMsg = { id: string; fromStaff: boolean; kind: 'text' | 'image' | 'video' | 'audio' | 'file' | 'auto' | 'join'; auto?: SupportMsg; body: string; createdAt: number; mediaUrl?: string; media?: any; agent?: SupportAgent; pending?: boolean; failed?: boolean };
export type SupportThread = { id: string; status: 'open' | 'closed'; agent: SupportAgent; lastMessageAt: number; staffReadAt: number; createdAt: number; visitorName: string | null };

let visitorToken: string | null = null;
async function loadVisitor() {
  if (visitorToken) return visitorToken;
  try { visitorToken = Platform.OS === 'web' ? globalThis.localStorage?.getItem(KEY) ?? null : await SecureStore.getItemAsync(KEY); } catch {}
  return visitorToken;
}
async function saveVisitor(t: string) {
  visitorToken = t;
  try { if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, t); else await SecureStore.setItemAsync(KEY, t); } catch {}
}
async function headers(): Promise<Record<string, string>> {
  if (getToken()) return {};
  const v = await loadVisitor();
  return v ? { 'x-support-token': v } : {};
}

export async function supportThread(after = 0) {
  return api<{ thread: SupportThread | null; messages: SupportMsg[] }>(`/support/thread${after ? '?after=' + after : ''}`, { headers: await headers() });
}
export async function supportStart(name?: string) {
  const r = await api<{ token?: string; thread: SupportThread }>('/support/start', { method: 'POST', body: { name, device: `${Platform.OS} · v${APP_VERSION}` }, headers: await headers() });
  if (r.token) await saveVisitor(r.token);
  return r.thread;
}
export async function supportSend(body: { body?: string; mediaKey?: string; name?: string; duration?: number; width?: number; height?: number }) {
  return api<SupportMsg>('/support/messages', { method: 'POST', body, headers: await headers() });
}
export async function supportUpload(uri: string, type: string, name?: string) {
  if (getToken()) return uploadFile('/support/media', uri, type, name);
  // الزائر: نفس الرفع بس برمز المحادثة
  const blob = await (await fetch(uri)).blob();
  const res = await fetch(API_URL + '/support/media', { method: 'POST', headers: { 'content-type': type, ...(await headers()) }, body: blob });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'فشل الرفع');
  return data as { key: string };
}
export async function supportPush(token: string) {
  return api('/support/push', { method: 'POST', body: { token }, headers: await headers() }).catch(() => {});
}
export async function hasVisitorThread() {
  return !!(await loadVisitor());
}
