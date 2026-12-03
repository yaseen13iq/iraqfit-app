// أدوات مشتركة

export const COACH_ID = 'coach';
export const DAY = 86400000;
export const BAGHDAD_OFFSET = 3 * 3600000; // العراق UTC+3 بدون توقيت صيفي

export const now = () => Date.now();

export function newId() {
  const a = new Uint8Array(8);
  crypto.getRandomValues(a);
  return Date.now().toString(36).padStart(9, '0') + Array.from(a, (b) => (b % 36).toString(36)).join('');
}

const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export function newCode(len = 6) {
  const a = new Uint8Array(len);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => CODE_ALPHABET[b % CODE_ALPHABET.length]).join('');
}

export function newToken() {
  const a = new Uint8Array(32);
  crypto.getRandomValues(a);
  return b64url(a);
}

export function b64url(bytes) {
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(d), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function safeEqual(a, b) {
  const x = new TextEncoder().encode(String(a));
  const y = new TextEncoder().encode(String(b));
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] || 0) ^ (y[i] || 0);
  return diff === 0;
}

export async function getSetting(env, key, fallback = null) {
  const row = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  if (!row) return fallback;
  try { return JSON.parse(row.value); } catch { return fallback; }
}
export async function setSetting(env, key, value) {
  await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value')
    .bind(key, JSON.stringify(value)).run();
}

// سر توقيع روابط الملفات: يتولد تلقائياً أول مرة ويبقى بقاعدة البيانات
export async function mediaSecret(env) {
  let s = await getSetting(env, 'media_secret');
  if (!s) {
    s = newToken();
    await env.DB.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)').bind('media_secret', JSON.stringify(s)).run();
    s = await getSetting(env, 'media_secret');
  }
  return s;
}
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(msg));
  return b64url(new Uint8Array(sig));
}
export async function signMedia(env, origin, key, ttlMs = 7 * DAY) {
  // الانتهاء مقرّب لليوم حتى يبقى الرابط نفسه ويشتغل الكاش بالتطبيق
  const exp = Math.ceil((now() + ttlMs) / DAY) * DAY;
  const sig = await hmac(await mediaSecret(env), `${key}:${exp}`);
  return `${origin}/media/${key}?exp=${exp}&sig=${sig}`;
}
// تسجيل محاولات الوصول بدون صلاحية (رابط مزوّر أو مسار مو إله). محدود حتى ما يتعبّى الجدول من نفس الشخص
export async function securityEvent(c, kind, detail) {
  try {
    const ip = c.req.header('cf-connecting-ip') || 'local';
    const ipHash = (await sha256('sec:' + ip)).slice(0, 16);
    if (!(await rateLimit(c.env, 'seclog:' + ipHash, 30, 3600000))) return;
    await c.env.DB.prepare('INSERT INTO security_events (id, kind, detail, user_id, ip_hash, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(newId(), kind, clip(typeof detail === 'string' ? detail : JSON.stringify(detail || ''), 300), (c.get && c.get('user') ? c.get('user').id : null) || null, ipHash, now()).run();
  } catch {}
}
export async function verifyMedia(env, key, exp, sig) {
  if (!exp || !sig || Number(exp) < now()) return false;
  return safeEqual(sig, await hmac(await mediaSecret(env), `${key}:${exp}`));
}

export async function rateLimit(env, key, max, windowMs) {
  const t = now();
  const row = await env.DB.prepare('SELECT count, window_start FROM attempts WHERE key = ?').bind(key).first();
  if (!row || t - row.window_start > windowMs) {
    await env.DB.prepare('INSERT INTO attempts (key, count, window_start) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = 1, window_start = excluded.window_start').bind(key, t).run();
    return true;
  }
  if (row.count >= max) return false;
  await env.DB.prepare('UPDATE attempts SET count = count + 1 WHERE key = ?').bind(key).run();
  return true;
}

export function subStatus(sub, t = now()) {
  if (!sub) return { state: 'none', daysLeft: 0 };
  if (sub.paused_at) return { state: 'paused', daysLeft: Math.max(0, Math.ceil((sub.ends_at - sub.paused_at) / DAY)) };
  if (sub.starts_at > t) return { state: 'upcoming', daysLeft: Math.ceil((sub.ends_at - sub.starts_at) / DAY) };
  if (sub.ends_at <= t) return { state: 'expired', daysLeft: 0 };
  return { state: 'active', daysLeft: Math.ceil((sub.ends_at - t) / DAY) };
}

// يختار الاشتراك الفعلي من كل اشتراكات المشترك: الحالي (مع التجديدات اللي بعده)، أو الموقوف، أو القادم، أو آخر منتهي
export function pickSub(subs, t = now()) {
  if (!subs || !subs.length) return null;
  const sorted = [...subs].sort((a, b) => a.starts_at - b.starts_at);
  const paused = sorted.find((s) => s.paused_at && s.ends_at > s.paused_at && s.paused_at <= t);
  if (paused) return paused;
  const cur = sorted.find((s) => !s.paused_at && s.starts_at <= t && s.ends_at > t);
  if (cur) {
    let end = cur.ends_at;
    let moved = true;
    while (moved) {
      moved = false;
      for (const s of sorted) if (s !== cur && !s.paused_at && s.starts_at <= end + DAY && s.ends_at > end) { end = s.ends_at; moved = true; }
    }
    return { ...cur, ends_at: end };
  }
  const upcoming = sorted.find((s) => s.starts_at > t);
  if (upcoming) return upcoming;
  return sorted[sorted.length - 1];
}

export const PLANS = {
  '3m': { label: '3 أشهر', days: 90 },
  '6m': { label: '6 أشهر', days: 180 },
  '12m': { label: 'سنة', days: 365 },
  vip: { label: 'VIP', days: 30 }
};

export const clip = (v, n) => String(v ?? '').trim().slice(0, n);
export const parseTags = (v) => { try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch { return []; } };
export function cleanTags(v) {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.map((x) => clip(x, 30)).filter(Boolean))].slice(0, 10);
}

export function preview(kind, body) {
  switch (kind) {
    case 'image': return 'صورة';
    case 'video': return 'فيديو';
    case 'audio': return 'رسالة صوتية';
    case 'file': return body ? `ملف: ${clip(body, 60)}` : 'ملف';
    case 'call': return 'مكالمة';
    case 'location': return 'الموقع';
    case 'exercise': return body ? `تمرين: ${clip(body, 60)}` : 'تمرين';
    case 'survey': return 'استبيان';
    case 'checkin': return 'تسجيل الوزن والقياسات';
    default: return clip(body, 120);
  }
}

// الموعد القادم لرسالة أسبوعية: يوم الأسبوع (0 = الأحد) والدقيقة من بداية اليوم بتوقيت بغداد
export function nextWeekly(weekday, minuteOfDay, from = now()) {
  const local = new Date(from + BAGHDAD_OFFSET);
  const base = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), local.getUTCDate()) + minuteOfDay * 60000;
  let addDays = (weekday - local.getUTCDay() + 7) % 7;
  let candidate = base + addDays * DAY - BAGHDAD_OFFSET;
  if (candidate <= from) candidate += 7 * DAY;
  return candidate;
}

// اليوم بتوقيت بغداد بصيغة 2026-12-01
export function baghdadDay(t = now()) {
  return new Date(t + BAGHDAD_OFFSET).toISOString().slice(0, 10);
}
export function dayStart(day) {
  return Date.parse(day + 'T00:00:00Z') - BAGHDAD_OFFSET;
}
const num = (v, min, max) => { const n = Number(v); return Number.isFinite(n) && n >= min && n <= max ? Math.round(n * 10) / 10 : null; };
export { num };

// خارج أوقات رد المدرب؟ يرجع null داخل الأوقات، أو { from, to } بالدقائق من منتصف الليل (بتوقيت بغداد)
export function coachAway(wh, t = now()) {
  if (!wh || !wh.enabled) return null;
  const { hour, minute } = baghdadParts(t);
  const m = hour * 60 + minute;
  const inside = wh.from <= wh.to ? m >= wh.from && m < wh.to : m >= wh.from || m < wh.to;
  return inside ? null : { from: wh.from, to: wh.to };
}
export function baghdadParts(t = now()) {
  const d = new Date(t + BAGHDAD_OFFSET);
  return { hour: d.getUTCHours(), minute: d.getUTCMinutes(), weekday: d.getUTCDay() };
}
