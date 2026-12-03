// المنتدى وومضات: حساب منفصل (اسم مستخدم وكلمة سر) فوق حساب التطبيق
import { releaseLocal } from './cleanup';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { secureGet, secureSet, secureDel } from './secure';
import { kv } from './kv';
import { api, API_URL, getToken, ApiError, APP_VERSION, type Badge } from './api';
import { tr } from './i18n';
const OUT_KEY = 'forum-signed-out';

const KEY = 'iqf_forum';
export type FAuthor = { id: string | null; username: string | null; name: string; avatarUrl: string | null; kind: 'user' | 'coach' | 'founder' | 'alias'; featured: boolean; badges: Badge[]; rank: number | null };
export type FMedia = { type: 'image' | 'video'; url: string; width: number | null; height: number | null; duration: number | null };
export type FPost = { id: string; body: string; media: FMedia[]; createdAt: number; author: FAuthor; mine: boolean; likes: number; comments: number; liked: boolean; commentsLocked: boolean; priority: boolean; expiresAt: number; poll?: FPoll | null };
export type FPoll = { options: { text: string; votes: number }[]; total: number; mine: number | null; endsAt: number; closed: boolean };
export type FComment = { id: string; body: string; createdAt: number; author: FAuthor; mine: boolean; canDelete: boolean; priority?: boolean };
export type FLayer = { type: 'text'; text: string; x: number; y: number; size: number; color: string; bg: string | null; rot: number; scale: number } | { type: 'draw'; d: string; color: string; width: number };
export type FStory = { id: string; kind: 'image' | 'video'; url: string; duration: number | null; width: number | null; height: number | null; layers: FLayer[]; bg: string | null; protected: boolean; createdAt: number; expiresAt: number; views?: number; likes?: number; seen?: boolean; liked?: boolean };
export type FStoryGroup = { author: FAuthor; mine: boolean; allSeen: boolean; latest: number; priority: boolean; stories: FStory[]; key: string };
export type FReel = { id: string; url: string; coverUrl: string | null; caption: string; duration: number | null; width: number | null; height: number | null; views: number; likes: number; comments: number; liked: boolean; commentsLocked: boolean; createdAt: number; author: FAuthor; mine: boolean; shareUrl: string };
export type FRelation = { self?: boolean; friend?: 'none' | 'sent' | 'received' | 'friends'; following?: boolean; followsMe?: boolean; blocked?: boolean; blockedMe?: boolean; hideStory?: boolean; hidePosts?: boolean };
export type FPrivacy = { dm: 'all' | 'friends' | 'none'; hideFollows: boolean; protectStories: boolean };
export type FMe = FAuthor & { email: string; bio: string; privacy: FPrivacy; rulesAccepted: boolean; createdAt: number; postBan: { until: number; reason: string } | null; counts: { posts: number; reels: number; followers: number; following: number; friends: number }; unread: number; dmUnread: number; friendRequests: number; usernameChanged?: { from: string; to: string; at: number } | null };
export type FConfig = { rules: string[]; supportEmail: string; reasons: string[]; keepDays: number; features: { forum: boolean; stories: boolean; reels: boolean } };

let token: string | null = null;
let loaded = false;
type State = { ready: boolean; me: FMe | null; hasAccount: string | null; config: FConfig | null };
let state: State = { ready: false, me: null, hasAccount: null, config: null };
const subs = new Set<(s: State) => void>();
const set = (p: Partial<State>) => { state = { ...state, ...p }; subs.forEach((f) => f(state)); };

async function loadToken() {
  if (loaded) return token;
  token = await secureGet(KEY);
  loaded = true;
  return token;
}
export async function setForumToken(t: string | null) {
  token = t;
  try {
    if (t) await secureSet(KEY, t); else await secureDel(KEY);
  } catch {}
}

export async function fapi<T = any>(path: string, opts: { method?: string; body?: any } = {}): Promise<T> {
  await loadToken();
  try {
    return await api<T>('/forum' + path, { ...opts, headers: token ? { 'x-forum-token': token } : {} });
  } catch (e: any) {
    // انتهت جلسة المنتدى (مثلاً المالك غيّر كلمة السر)
    if (e instanceof ApiError && e.code === 'forum_login' && state.me) { await setForumToken(null); set({ me: null }); }
    throw e;
  }
}

export async function forumUpload(purpose: 'post' | 'story' | 'reel' | 'dm' | 'avatar', uri: string, type: string): Promise<{ key: string; size: number; type: string }> {
  await loadToken();
  const blob = await (await fetch(uri)).blob();
  const headers: Record<string, string> = { 'content-type': type, 'x-app-platform': Platform.OS, 'x-app-version': APP_VERSION };
  const t = getToken();
  if (t) headers.authorization = `Bearer ${t}`;
  if (token) headers['x-forum-token'] = token;
  let res: Response;
  try { res = await fetch(`${API_URL}/forum/upload/${purpose}`, { method: 'POST', headers, body: blob }); } catch { throw new ApiError(0, 'offline', tr('فشل الرفع، تأكد من اتصالك بالإنترنت')); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data.error || 'error', data.message || tr('فشل رفع الملف'));
  releaseLocal(uri);
  return data;
}

export async function refreshForum() {
  try {
    const [m, cfg] = await Promise.all([fapi<{ me: FMe | null; hasAccount?: string | null }>('/me'), fapi<FConfig>('/config')]);
    // حساب واحد: إذا عنده حساب مجتمع مربوط وما طلع منه بنفسه، يرجع له تلقائياً (جهاز جديد أو بعد إعادة التثبيت)
    if (!m.me && m.hasAccount && !kv.get(OUT_KEY)) {
      try {
        const r = await fapi<{ token: string; me: FMe }>('/resume', { method: 'POST' });
        await setForumToken(r.token);
        set({ ready: true, me: r.me, hasAccount: r.me.username, config: cfg });
        return;
      } catch {}
    }
    set({ ready: true, me: m.me, hasAccount: m.hasAccount || null, config: cfg });
  } catch {
    set({ ready: true });
  }
}
export async function forumLogin(path: '/signup' | '/login', body: any) {
  const r = await fapi<{ token: string; me: FMe }>(path, { method: 'POST', body });
  await setForumToken(r.token);
  kv.del(OUT_KEY);
  set({ me: r.me, hasAccount: r.me.username });
  return r.me;
}
export async function forumLogout() {
  try { await fapi('/logout', { method: 'POST' }); } catch {}
  // طلع بنفسه: ما نرجّعه تلقائياً لحد ما يسجّل دخول
  kv.set(OUT_KEY, '1');
  await setForumToken(null);
  set({ me: null });
}
// حذف حساب المجتمع نهائياً (حسابه بالتطبيق وملفاته عند المدرب ما تنمس)
export async function deleteForumAccount(password: string) {
  await fapi('/me', { method: 'DELETE', body: { password } });
  await setForumToken(null);
  set({ me: null, hasAccount: null });
}
export function patchForumMe(p: Partial<FMe>) { if (state.me) set({ me: { ...state.me, ...p } }); }

export function useForum() {
  const [s, setS] = useState(state);
  useEffect(() => {
    subs.add(setS);
    if (!state.ready) refreshForum();
    return () => { subs.delete(setS); };
  }, []);
  return s;
}

// اسم المستخدم مع @ معزول باتجاه إنجليزي حتى ما تنقلب العلامة بالنص العربي
export const at = (u: string | null | undefined) => (u ? `\u2066@${u}\u2069` : '');

// الوقت بشكل مختصر: الآن، 5د، 3س، 2ي
export function ago(t: number) {
  const s = Math.max(0, Math.round((Date.now() - t) / 1000));
  if (s < 60) return tr('الآن');
  if (s < 3600) return tr('{0}د', Math.floor(s / 60));
  if (s < 86400) return tr('{0}س', Math.floor(s / 3600));
  if (s < 7 * 86400) return tr('{0}ي', Math.floor(s / 86400));
  return new Date(t).toISOString().slice(0, 10);
}
export const count = (n: number) => (n >= 1e6 ? (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? Math.round(n / 1e3) + 'K' : n >= 1e3 ? (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K' : String(n));
