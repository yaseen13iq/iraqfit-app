// خادم تطبيق «عراق فيت» — Cloudflare Worker
// الربط: D1 باسم DB ، و R2 باسم MEDIA ، و Durable Object باسم HUB
// الأسرار: COACH_PASSWORD (دخول المدرب)، OWNER_PASSWORD (دخول المالك للوحة التحكم /admin)، واختيارياً EXPO_ACCESS_TOKEN و TURN_KEY_ID و TURN_KEY_API_TOKEN (لمكالمات أوضح على كل الشبكات)
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import {
  COACH_ID, DAY, now, newId, newCode, newToken, sha256, safeEqual, getSetting, setSetting,
  signMedia, verifyMedia, rateLimit, coachAway, subStatus, pickSub, PLANS, clip, parseTags, cleanTags, preview, nextWeekly, baghdadParts, securityEvent } from './lib.js';
import { registerFeatures, logEvent, runFeatureCron } from './features.js';
import { ensureSchema } from './schema.js';
import { registerChatPlus } from './chatplus.js';
import { hubPush, isOnline, sendPush, notifyMessage, markDelivered, markRead } from './notify.js';
import { runCron, audienceIds, sendBroadcast } from './cron.js';
import { madarConfig, coachSuggest, coachSummary } from './madar.js';
import { onActivated } from './events.js';
import { registerPlatform, featuresFor, activeBan, BAN_ALLOWED, touchClient, badgeMap, badgesOf, clientInfo } from './platform.js';
import { registerAdmin, runBadgeExpiry } from './admin.js';
import { registerForum, runForumCleanup } from './forum.js';
export { UserHub } from './hub.js';

const app = new Hono();
const VERSION = '1.0.0';
const SESSION_DAYS = 365;
const INVITE_DAYS = 7;
const MAX_UPLOAD = 50 * 1024 * 1024;
const MEDIA_TYPES = {
  'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image', 'image/heic': 'image',
  'video/mp4': 'video', 'video/quicktime': 'video',
  'audio/mp4': 'audio', 'audio/m4a': 'audio', 'audio/x-m4a': 'audio', 'audio/aac': 'audio', 'audio/mpeg': 'audio', 'audio/webm': 'audio', 'audio/ogg': 'audio', 'audio/wav': 'audio',
  'application/pdf': 'file'
};
const DEFAULT_SETTINGS = {
  memberCalls: 'on', // on = المشترك يقدر يتصل مباشرة ، off = بس يطلب موعد
  saveMedia: true, // المشترك يقدر يحفظ الصور والفيديو بجهازه
  lockMode: 'readonly', // بعد انتهاء الاشتراك: readonly = يقرأ فقط ، lock = تُقفل المحادثة
  workHours: { enabled: false, from: 16 * 60, to: 22 * 60, message: 'أهلاً بك، المدرب يرد من الساعة 4 إلى 10 مساءً، وسيرد على رسالتك بأقرب وقت.' }
};

app.use('*', async (c, next) => { ORIGIN = origin(c); await ensureSchema(c.env); await next(); });
const corsMw = cors({ origin: '*', allowHeaders: ['authorization', 'content-type', 'x-filename', 'x-support-token', 'x-app-platform', 'x-app-version', 'x-forum-token'], allowMethods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'], maxAge: 86400 });
// لوحة التحكم من نفس الموقع فقط، فما تحتاج CORS
app.use('*', (c, next) => (c.req.path.startsWith('/admin') ? next() : corsMw(c, next)));

const err = (c, status, code, message) => c.json({ error: code, message }, status);
const origin = (c) => new URL(c.req.url).origin;

app.get('/', (c) => c.json({ name: 'iraqfit-app-api', version: VERSION, ok: true }));
app.get('/health', async (c) => {
  const r = await c.env.DB.prepare('SELECT count(*) AS n FROM users').first().catch(() => null);
  return c.json({ ok: !!r, users: r ? r.n : null, version: VERSION });
});

// ---------- الجلسات ----------
async function createSession(env, userId, device, c) {
  const token = newToken();
  const t = now();
  const ci = c ? clientInfo(c) : {};
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, device, created_at, expires_at, last_used_at, platform, app_version, country) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(await sha256(token), userId, clip(device, 80) || null, t, t + SESSION_DAYS * DAY, t, ci.platform || null, ci.version || null, ci.country || null).run();
  return token;
}
async function userFromToken(env, token) {
  if (!token || token.length < 20) return null;
  const row = await env.DB.prepare(
    `SELECT u.*, s.expires_at AS session_expires, s.token_hash AS session_hash, s.last_used_at AS session_used FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > ? AND u.deleted_at IS NULL`
  ).bind(await sha256(token), now()).first();
  return row || null;
}
// الميزات اللي تنخفي عن مشترك: المسار ← الميزة
const FEATURE_ROUTES = [
  ['POST', /^\/calls$/, 'calls'], ['POST', /^\/appointments$/, 'appointments'], ['POST', /^\/checkins$/, 'progress'],
  ['GET', /^\/schedule$/, 'schedule'], ['POST', /^\/workouts/, 'schedule'], ['GET', /^\/exercises$/, 'library'], ['POST', /^\/badges\/requests$/, 'badgeRequests']
];
const KIND_FEATURE = { audio: 'voice', image: 'media', video: 'media', file: 'files', sticker: 'stickers' };
const auth = (role) => async (c, next) => {
  const h = c.req.header('authorization') || '';
  const user = await userFromToken(c.env, h.startsWith('Bearer ') ? h.slice(7) : '');
  if (!user) return err(c, 401, 'unauthorized', 'سجّل الدخول من جديد');
  if (role && user.role !== role) {
    c.set('user', user);
    await securityEvent(c, 'forbidden_route', `${c.req.method} ${c.req.path.replace(/\/[a-z0-9]{12,}/g, '/:id')}`);
    return err(c, 403, 'forbidden', 'ليس لديك صلاحية');
  }
  // الحظر: المحظور يشوف سبب الحظر ويقدّم طعن أو يكلم الدعم بس
  const ban = activeBan(user);
  if (ban && ban.scope === 'app' && !BAN_ALLOWED.some((r) => r.test(c.req.path))) return c.json({ error: 'banned', message: 'حسابك محظور', ban }, 403);
  await touchClient(c, user);
  // آخر استخدام لكل جهاز (مرة كل 10 دقايق بالكثير حتى ما نكثّر الكتابة)
  if (!user.session_used || now() - user.session_used > 600000) {
    const ci = clientInfo(c);
    const p = c.env.DB.prepare('UPDATE sessions SET last_used_at = ?, platform = COALESCE(?, platform), app_version = COALESCE(?, app_version), country = COALESCE(?, country) WHERE token_hash = ?')
      .bind(now(), ci.platform, ci.version, ci.country, user.session_hash).run().catch(() => {});
    try { c.executionCtx.waitUntil(p); } catch { await p; }
  }
  c.set('sessionHash', user.session_hash);
  if (user.role === 'member') {
    const m = c.req.method;
    let feature = (FEATURE_ROUTES.find(([mm, re]) => mm === m && re.test(c.req.path)) || [])[2];
    if (!feature && m === 'POST' && c.req.path === '/messages') feature = KIND_FEATURE[((await c.req.json().catch(() => ({}))) || {}).kind];
    if (feature) {
      const f = (await featuresFor(c.env, user))[feature];
      if (f && !f.on) return c.json({ error: 'feature_off', message: f.reason ? `هذه الميزة موقوفة: ${f.reason}` : 'هذه الميزة غير متاحة حالياً', feature, until: f.until || null }, 403);
    }
  }
  c.set('user', user);
  await next();
};
// يقرأ المستخدم إذا موجود توكن صالح (للمسارات اللي تشتغل حتى قبل الدخول)
async function optionalUser(c) {
  const h = c.req.header('authorization') || '';
  if (!h.startsWith('Bearer ')) return null;
  return userFromToken(c.env, h.slice(7));
}

async function ipKey(c, prefix) {
  return `${prefix}:${(await sha256('iqf:' + (c.req.header('cf-connecting-ip') || 'local'))).slice(0, 16)}`;
}

// دخول المدرب بكلمة السر المحفوظة كسر بالخادم
app.post('/auth/coach', async (c) => {
  if (!c.env.COACH_PASSWORD) return err(c, 500, 'not_configured', 'كلمة مرور المدرب غير مضافة إلى الخادم');
  if (!(await rateLimit(c.env, await ipKey(c, 'coach-login'), 10, 3600000))) return err(c, 429, 'rate_limited', 'محاولات كثيرة، انتظر ساعة');
  const b = await c.req.json().catch(() => ({}));
  if (!safeEqual(b.password || '', c.env.COACH_PASSWORD)) return err(c, 401, 'wrong_password', 'كلمة المرور غير صحيحة');
  await c.env.DB.prepare(`INSERT OR IGNORE INTO users (id, role, name, created_at) VALUES (?, 'coach', ?, ?)`).bind(COACH_ID, clip(c.env.COACH_NAME, 60) || 'عراق محمد', now()).run();
  const token = await createSession(c.env, COACH_ID, b.device, c);
  return c.json({ token, user: await publicUser(c.env, COACH_ID) });
});

// دخول المشترك بكود الدعوة أو كود الدخول الجديد
app.post('/auth/redeem', async (c) => {
  if (!(await rateLimit(c.env, await ipKey(c, 'redeem'), 20, 3600000))) return err(c, 429, 'rate_limited', 'محاولات كثيرة، انتظر ساعة');
  const b = await c.req.json().catch(() => ({}));
  const code = String(b.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (code.length < 4) return err(c, 400, 'bad_code', 'اكتب الكود كاملاً');
  // حساب مراجعة متاجر أبل وقوقل: كود ثابت من السر REVIEW_CODE
  if (c.env.REVIEW_CODE && safeEqual(code, String(c.env.REVIEW_CODE).toUpperCase())) {
    await ensureReviewAccount(c.env);
    const token = await createSession(c.env, REVIEW_ID, b.device, c);
    return c.json({ token, user: await publicUser(c.env, REVIEW_ID) });
  }
  const inv = await c.env.DB.prepare(
    `SELECT i.*, u.deleted_at FROM invites i JOIN users u ON u.id = i.user_id WHERE i.code = ?`
  ).bind(code).first();
  if (!inv || inv.deleted_at) return err(c, 404, 'invalid_code', 'الكود غير صحيح، تأكد منه أو اطلب كوداً جديداً من المدرب');
  if (inv.used_at) return err(c, 410, 'used_code', 'هذا الكود مستخدم من قبل، اطلب كوداً جديداً من المدرب');
  if (inv.expires_at < now()) return err(c, 410, 'expired_code', 'انتهت صلاحية الكود، اطلب كوداً جديداً من المدرب');
  const r = await c.env.DB.prepare('UPDATE invites SET used_at = ? WHERE code = ? AND used_at IS NULL').bind(now(), code).run();
  if (!r.meta.changes) return err(c, 410, 'used_code', 'هذا الكود مستخدم من قبل');
  const token = await createSession(c.env, inv.user_id, b.device, c);
  // إشعار الترحيب (مركز الإشعارات): بعد ثواني حتى يلحك الجهاز يسجّل رمز الإشعارات
  try { c.executionCtx.waitUntil(new Promise((r) => setTimeout(r, 20000)).then(() => onActivated(c.env, inv.user_id))); } catch {}
  return c.json({ token, user: await publicUser(c.env, inv.user_id) });
});

app.post('/auth/logout', auth(), async (c) => {
  const h = c.req.header('authorization') || '';
  await c.env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(h.slice(7))).run();
  const b = await c.req.json().catch(() => ({}));
  if (b.pushToken) await c.env.DB.prepare('DELETE FROM push_tokens WHERE token = ?').bind(String(b.pushToken)).run();
  return c.json({ ok: true });
});

// ---------- حساب المراجعة ----------
const REVIEW_ID = 'review';
async function ensureReviewAccount(env) {
  const t = now();
  const u = await env.DB.prepare('SELECT id, deleted_at FROM users WHERE id = ?').bind(REVIEW_ID).first();
  if (!u) {
    const plan = [{ rest: true }, { title: 'ظهر وباي' }, { title: 'أرجل' }, { rest: true }, { title: 'أكتاف وبطن' }, { title: 'كارديو' }, { title: 'صدر وتراي' }]
      .map((d) => ({ rest: !!d.rest, title: d.title || '', note: '', exercises: [] }));
    await env.DB.prepare(`INSERT INTO users (id, role, name, city, goal, tags, start_weight, height, week_plan, created_at) VALUES (?, 'member', ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(REVIEW_ID, 'حساب المراجعة', 'بغداد', 'نزول 6 كيلو', JSON.stringify(['مراجعة']), 88, 176, JSON.stringify(plan), t - 30 * DAY).run();
  } else if (u.deleted_at) {
    // المراجع جرّب حذف الحساب: نرجعه من جديد
    const plan = [{ rest: true }, { title: 'ظهر وباي' }, { title: 'أرجل' }, { rest: true }, { title: 'أكتاف وبطن' }, { title: 'كارديو' }, { title: 'صدر وتراي' }]
      .map((d) => ({ rest: !!d.rest, title: d.title || '', note: '', exercises: [] }));
    await env.DB.prepare(`UPDATE users SET deleted_at = NULL, name = 'حساب المراجعة', city = 'بغداد', goal = 'نزول 6 كيلو', tags = ?, start_weight = 88, height = 176, week_plan = ? WHERE id = ?`)
      .bind(JSON.stringify(['مراجعة']), JSON.stringify(plan), REVIEW_ID).run();
  }
  const has = await env.DB.prepare('SELECT count(*) AS n FROM messages WHERE member_id = ?').bind(REVIEW_ID).first();
  if (!has.n) {
    const msgs = [
      [COACH_ID, 'أهلاً بك في تطبيق عراق فيت 👋 هنا نتابع معاً يومياً: رسائل نصية وصوتية، وصور التقدّم، ومكالمات.', t - 3 * DAY],
      [REVIEW_ID, 'هلا كوتش، هذا وزني اليوم على الريق.', t - 2 * DAY],
      [COACH_ID, 'ممتاز! نازل كيلو ونص من البداية. كمّل على نفس البرنامج وسجّل وزنك كل جمعة من صفحة «تقدّمي».', t - 2 * DAY + 3600000],
      [COACH_ID, 'أصبح جدولك الأسبوعي جاهزاً في صفحة «جدولي». بعد كل تمرين اضغط «تمرّنت اليوم».', t - DAY]
    ];
    for (const [sender, body, at] of msgs) {
      await env.DB.prepare(`INSERT INTO messages (id, member_id, sender_id, kind, body, created_at) VALUES (?, ?, ?, 'text', ?, ?)`).bind(newId(), REVIEW_ID, sender, body, at).run();
    }
    await env.DB.prepare(`INSERT INTO conversations (member_id, last_message_at, last_preview, last_sender, coach_read_at, member_read_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(member_id) DO UPDATE SET last_message_at = excluded.last_message_at, last_preview = excluded.last_preview, last_sender = excluded.last_sender`)
      .bind(REVIEW_ID, t - DAY, msgs[3][1].slice(0, 120), COACH_ID, t - DAY, t - 2 * DAY).run();
    for (const [w, days] of [[88, 28], [87.2, 21], [86.9, 14], [86.1, 7]]) {
      await env.DB.prepare(`INSERT INTO checkins (id, member_id, at, weight, note, added_by, created_at) VALUES (?, ?, ?, ?, '', ?, ?)`).bind(newId(), REVIEW_ID, t - days * DAY, w, REVIEW_ID, t).run();
    }
  }
  // الاشتراك يبقى فعّال دائماً لهذا الحساب
  const sub = await latestSub(env, REVIEW_ID);
  if (!sub || subStatus(sub, t).state !== 'active') {
    await env.DB.prepare('INSERT INTO subscriptions (id, user_id, plan, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(newId(), REVIEW_ID, 'vip', t, t + 30 * DAY, t).run();
  }
}

// ---------- بيانات المستخدم ----------
async function latestSub(env, userId) {
  const { results } = await env.DB.prepare('SELECT * FROM subscriptions WHERE user_id = ?').bind(userId).all();
  return pickSub(results);
}
async function subsByUser(env) {
  const { results } = await env.DB.prepare('SELECT * FROM subscriptions').all();
  const map = new Map();
  for (const s of results) { if (!map.has(s.user_id)) map.set(s.user_id, []); map.get(s.user_id).push(s); }
  return map;
}
function subOut(sub) {
  if (!sub) return null;
  const st = subStatus(sub);
  return { id: sub.id, plan: sub.plan, planLabel: (PLANS[sub.plan] || {}).label || sub.plan, startsAt: sub.starts_at, endsAt: sub.ends_at, pausedAt: sub.paused_at, state: st.state, daysLeft: st.daysLeft };
}
// روابط الصور الشخصية: بدون أصل الطلب نستخدم مسار نسبي يكمله التطبيق
let ORIGIN = '';
async function avatarUrl(env, key) {
  return key ? signMedia(env, ORIGIN, key, 30 * DAY) : null;
}
async function publicUser(env, id) {
  const u = await env.DB.prepare('SELECT id, role, name, instagram, avatar_key, created_at FROM users WHERE id = ?').bind(id).first();
  if (!u) return null;
  const out = { id: u.id, role: u.role, name: u.name, instagram: u.instagram, createdAt: u.created_at, avatarUrl: await avatarUrl(env, u.avatar_key) };
  if (u.role === 'member') out.subscription = subOut(await latestSub(env, id));
  return out;
}

app.get('/me', auth(), async (c) => {
  const u = c.get('user');
  const me = await publicUser(c.env, u.id);
  if (u.role === 'member') {
    const conv = await c.env.DB.prepare('SELECT * FROM conversations WHERE member_id = ?').bind(u.id).first();
    const unread = await c.env.DB.prepare('SELECT count(*) AS n FROM messages WHERE member_id = ? AND sender_id != ? AND created_at > ? AND deleted_at IS NULL')
      .bind(u.id, u.id, conv ? conv.member_read_at : 0).first();
    const coach = await c.env.DB.prepare('SELECT name, avatar_key FROM users WHERE id = ?').bind(COACH_ID).first();
    me.coach = { name: coach ? coach.name : 'المدرب', online: await visibleOnline(c.env, me.id, COACH_ID), avatarUrl: await avatarUrl(c.env, coach && coach.avatar_key) };
    me.unread = unread.n;
    me.lastMessage = conv && conv.last_message_at ? { at: conv.last_message_at, preview: conv.last_preview, fromCoach: conv.last_sender === COACH_ID } : null;
    me.pinned = conv && conv.pinned_message_id ? await messageById(c, conv.pinned_message_id) : null;
    me.settings = { lockMode: (await getSetting(c.env, 'app', DEFAULT_SETTINGS)).lockMode };
    me.permissions = await plus.memberPermissions(c.env, u.id);
  }
  const row = await c.env.DB.prepare('SELECT privacy, prefs, gender FROM users WHERE id = ?').bind(u.id).first();
  me.privacy = readPrivacy(row && row.privacy);
  me.gender = row ? row.gender || null : null;
  me.features = await featuresFor(c.env, u);
  me.badges = await badgesOf(c.env, u.id, 'chat');
  me.ban = activeBan(u);
  if (me.coach) me.coach.badges = await badgesOf(c.env, COACH_ID, 'chat');
  try { me.prefs = JSON.parse((row && row.prefs) || '{}'); } catch { me.prefs = {}; }
  return c.json(me);
});

app.post('/push-token', auth(), async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const token = clip(b.token, 200);
  if (!/^(Expo|Exponent)PushToken\[.+\]$/.test(token)) return err(c, 400, 'bad_token', 'رمز إشعارات غير صالح');
  await c.env.DB.prepare('INSERT INTO push_tokens (token, user_id, platform, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(token) DO UPDATE SET user_id = excluded.user_id, platform = excluded.platform, updated_at = excluded.updated_at')
    .bind(token, c.get('user').id, clip(b.platform, 20), now()).run();
  return c.json({ ok: true });
});

// حذف الحساب نهائياً (المشترك)
// ---------- الأجهزة والجلسات ----------
// المعرّف أول 16 حرف من بصمة الجلسة (البصمة نفسها مو الرمز السري)
async function sessionsOf(env, userId, currentHash) {
  const { results } = await env.DB.prepare('SELECT * FROM sessions WHERE user_id = ? AND expires_at > ? ORDER BY COALESCE(last_used_at, created_at) DESC LIMIT 30').bind(userId, now()).all();
  return results.map((s) => ({ id: s.token_hash.slice(0, 16), device: s.device || null, platform: s.platform || null, appVersion: s.app_version || null, country: s.country || null, createdAt: s.created_at, lastUsedAt: s.last_used_at || s.created_at, current: s.token_hash === currentHash }));
}
app.get('/me/sessions', auth(), async (c) => c.json({ items: await sessionsOf(c.env, c.get('user').id, c.get('sessionHash')) }));
app.delete('/me/sessions/:sid', auth(), async (c) => {
  const sid = c.req.param('sid');
  if (c.get('sessionHash').slice(0, 16) === sid) return err(c, 400, 'current', 'هذا جهازك الحالي، استخدم تسجيل الخروج');
  await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND substr(token_hash, 1, 16) = ?').bind(c.get('user').id, sid).run();
  return c.json({ items: await sessionsOf(c.env, c.get('user').id, c.get('sessionHash')) });
});
app.delete('/me/sessions', auth(), async (c) => {
  await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND token_hash != ?').bind(c.get('user').id, c.get('sessionHash')).run();
  return c.json({ items: await sessionsOf(c.env, c.get('user').id, c.get('sessionHash')) });
});

app.delete('/me', auth('member'), async (c) => {
  const id = c.get('user').id;
  await deleteMember(c.env, id);
  return c.json({ ok: true });
});
async function deleteMember(env, id) {
  const { results } = await env.DB.prepare('SELECT key FROM media WHERE member_id = ?').bind(id).all();
  for (let i = 0; i < results.length; i += 500) await env.MEDIA.delete(results.slice(i, i + 500).map((r) => r.key));
  await env.DB.batch([
    env.DB.prepare('DELETE FROM messages WHERE member_id = ?').bind(id),
    env.DB.prepare('DELETE FROM media WHERE member_id = ?').bind(id),
    env.DB.prepare('DELETE FROM conversations WHERE member_id = ?').bind(id),
    env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(id),
    env.DB.prepare('DELETE FROM push_tokens WHERE user_id = ?').bind(id),
    env.DB.prepare('DELETE FROM invites WHERE user_id = ?').bind(id),
    env.DB.prepare('DELETE FROM calls WHERE member_id = ?').bind(id),
    env.DB.prepare('DELETE FROM appointments WHERE member_id = ?').bind(id),
    env.DB.prepare('DELETE FROM checkins WHERE member_id = ?').bind(id),
    env.DB.prepare('DELETE FROM workouts WHERE member_id = ?').bind(id),
    env.DB.prepare('DELETE FROM ratings WHERE member_id = ?').bind(id),
    env.DB.prepare('DELETE FROM survey_responses WHERE member_id = ?').bind(id),
    env.DB.prepare('DELETE FROM reminders WHERE member_id = ?').bind(id),
    env.DB.prepare('DELETE FROM events WHERE member_id = ?').bind(id),
    env.DB.prepare(`UPDATE users SET name = 'حساب محذوف', instagram = NULL, phone = NULL, city = NULL, age = NULL, goal = NULL, note = '', tags = '[]', start_weight = NULL, height = NULL, avatar_key = NULL, week_plan = '[]', deleted_at = ? WHERE id = ?`).bind(now(), id)
  ]);
}

// ---------- الرسائل ----------
async function msgOut(c, m) {
  if (!m) return null;
  const out = { id: m.id, memberId: m.member_id, senderId: m.sender_id, fromCoach: m.sender_id === COACH_ID, kind: m.kind, body: m.body, replyTo: m.reply_to, createdAt: m.created_at, editedAt: m.edited_at || null, broadcast: !!m.broadcast_id };
  if (m.media_meta) { try { out.media = JSON.parse(m.media_meta); } catch { out.media = {}; } }
  if (m.media_key) {
    out.mediaUrl = await signMedia(c.env, origin(c), m.media_key);
    if (!out.media) out.media = {};
  }
  if (out.media && out.media.coverKey) out.media.coverUrl = await signMedia(c.env, origin(c), out.media.coverKey);
  if (m.reactions && m.reactions !== '{}') { try { out.reactions = JSON.parse(m.reactions); } catch {} }
  if (m.client_id) out.clientId = m.client_id;
  if (m.delivered_at) out.deliveredAt = m.delivered_at;
  if (m.read_at) out.readAt = m.read_at;
  if (m.deleted_at) { out.body = ''; out.deleted = true; delete out.mediaUrl; delete out.media; delete out.reactions; }
  return out;
}
// إذا إشعار القراءة مطفي عند أحد الطرفين ما نرجع وقت القراءة
function hideReads(list, receipts) {
  if (!receipts) for (const m of list) if (m) delete m.readAt;
  return list;
}
async function messageById(c, id) {
  const m = await c.env.DB.prepare('SELECT * FROM messages WHERE id = ?').bind(id).first();
  return msgOut(c, m);
}

// إشعار القراءة: يظهر فقط إذا الطرفين مفعّلينه
async function receiptsOn(env, memberId) {
  const rows = (await env.DB.prepare('SELECT id, privacy FROM users WHERE id IN (?, ?)').bind(memberId, COACH_ID).all()).results;
  return rows.every((r) => readPrivacy(r.privacy).readReceipts !== false);
}
// "متصل الآن" يظهر بس إذا الطرفين مفعّلينه
export async function visibleOnline(env, viewerId, targetId) {
  const rows = (await env.DB.prepare('SELECT id, privacy FROM users WHERE id IN (?, ?)').bind(viewerId, targetId).all()).results;
  if (!rows.every((r) => readPrivacy(r.privacy).online !== false)) return false;
  return isOnline(env, targetId);
}
export { readPrivacy, photoVisible, PHOTO_VIS } from './privacy.js';
import { readPrivacy } from './privacy.js';
async function listMessages(c, memberId) {
  const isCoachReq = c.get('user').role === 'coach';
  const cleared = isCoachReq ? ((await c.env.DB.prepare('SELECT coach_cleared_at FROM conversations WHERE member_id = ?').bind(memberId).first()) || {}).coach_cleared_at || 0 : 0;
  const receipts = await receiptsOn(c.env, memberId);
  // فتح المحادثة = كل الرسائل الواصلة للطرف هذا صارت «وصلت»
  c.executionCtx.waitUntil(markDelivered(c.env, memberId, isCoachReq));
  const before = Number(c.req.query('before')) || now() + 1;
  const after = Number(c.req.query('after')) || 0;
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit')) || 50));
  const around = Number(c.req.query('around')) || 0;
  if (around) {
    // نافذة حول رسالة معينة (من البحث)
    const older = (await c.env.DB.prepare('SELECT * FROM messages WHERE member_id = ? AND deleted_at IS NULL AND created_at > ? AND created_at < ? ORDER BY created_at DESC LIMIT 25').bind(memberId, cleared, around).all()).results.reverse();
    const newer = (await c.env.DB.prepare('SELECT * FROM messages WHERE member_id = ? AND deleted_at IS NULL AND created_at > ? AND created_at >= ? ORDER BY created_at ASC LIMIT 25').bind(memberId, cleared, around).all()).results;
    const conv = await c.env.DB.prepare('SELECT coach_read_at, member_read_at, pinned_message_id FROM conversations WHERE member_id = ?').bind(memberId).first();
    return {
      messages: hideReads(await Promise.all([...older, ...newer].map((m) => msgOut(c, m))), receipts),
      coachReadAt: conv && receipts ? conv.coach_read_at : 0, memberReadAt: conv && receipts ? conv.member_read_at : 0, pinnedId: conv ? conv.pinned_message_id : null, receipts,
      hasMore: older.length === 25, hasNewer: newer.length === 25
    };
  }
  const { results } = after
    ? await c.env.DB.prepare('SELECT * FROM messages WHERE member_id = ? AND deleted_at IS NULL AND created_at > ? ORDER BY created_at ASC LIMIT ?').bind(memberId, Math.max(after, cleared), limit).all()
    : await c.env.DB.prepare('SELECT * FROM messages WHERE member_id = ? AND deleted_at IS NULL AND created_at > ? AND created_at < ? ORDER BY created_at DESC LIMIT ?').bind(memberId, cleared, before, limit).all();
  const rows = after ? results : results.reverse();
  const conv = await c.env.DB.prepare('SELECT coach_read_at, member_read_at, pinned_message_id FROM conversations WHERE member_id = ?').bind(memberId).first();
  return {
    messages: hideReads(await Promise.all(rows.map((m) => msgOut(c, m))), receipts),
    coachReadAt: conv && receipts ? conv.coach_read_at : 0,
    memberReadAt: conv && receipts ? conv.member_read_at : 0,
    pinnedId: conv ? conv.pinned_message_id : null,
    receipts,
    hasMore: !after && results.length === limit
  };
}

async function searchMessages(c, memberId) {
  const q = clip(c.req.query('q'), 60);
  if (q.length < 2) return { items: [] };
  const like = '%' + q.replace(/[%_\\]/g, (x) => '\\' + x) + '%';
  const { results } = await c.env.DB.prepare(`SELECT * FROM messages WHERE member_id = ? AND deleted_at IS NULL AND kind IN ('text', 'file', 'exercise') AND body LIKE ? ESCAPE '\\' ORDER BY created_at DESC LIMIT 50`).bind(memberId, like).all();
  return { items: await Promise.all(results.map((m) => msgOut(c, m))) };
}

// تعديل وحذف الرسالة من صاحبها
const EDIT_WINDOW = 48 * 3600000;
async function editMessage(c, msg, b) {
  if (msg.kind !== 'text' || msg.deleted_at || (msg.media_meta || '').includes('"sticker"')) return err(c, 400, 'not_editable', 'يمكنك تعديل الرسائل النصية فقط');
  if (now() - msg.created_at > EDIT_WINDOW) return err(c, 400, 'too_old', 'مرّ وقت طويل على الرسالة، ولا يمكن تعديلها');
  const body = clip(b.body, 4000);
  if (!body) return err(c, 400, 'empty', 'الرسالة فارغة');
  await c.env.DB.prepare('UPDATE messages SET body = ?, edited_at = ? WHERE id = ?').bind(body, now(), msg.id).run();
  const out = await messageById(c, msg.id);
  const conv = await c.env.DB.prepare('SELECT last_message_at FROM conversations WHERE member_id = ?').bind(msg.member_id).first();
  if (conv && conv.last_message_at === msg.created_at) await c.env.DB.prepare('UPDATE conversations SET last_preview = ? WHERE member_id = ?').bind(preview('text', body), msg.member_id).run();
  c.executionCtx.waitUntil(Promise.all([hubPush(c.env, msg.member_id, { type: 'message.updated', message: out }), hubPush(c.env, COACH_ID, { type: 'message.updated', message: out })]));
  return c.json(out);
}
export async function refreshLastMessage(env, memberId) {
  const last = await env.DB.prepare('SELECT * FROM messages WHERE member_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 1').bind(memberId).first();
  await env.DB.prepare('UPDATE conversations SET last_message_at = ?, last_preview = ?, last_sender = ? WHERE member_id = ?')
    .bind(last ? last.created_at : null, last ? preview(last.kind, last.body) : null, last ? last.sender_id : null, memberId).run();
}
async function removeMessage(c, msg) {
  await c.env.DB.prepare(`UPDATE messages SET deleted_at = ?, body = '', media_meta = NULL, reactions = '{}' WHERE id = ?`).bind(now(), msg.id).run();
  if (msg.media_key) {
    c.executionCtx.waitUntil((async () => {
      const other = await c.env.DB.prepare('SELECT id FROM messages WHERE media_key = ? AND deleted_at IS NULL LIMIT 1').bind(msg.media_key).first();
      if (!other) { await c.env.MEDIA.delete(msg.media_key).catch(() => {}); await c.env.DB.prepare('DELETE FROM media WHERE key = ?').bind(msg.media_key).run().catch(() => {}); }
    })());
  }
  await refreshLastMessage(c.env, msg.member_id);
  const ev = { type: 'message.deleted', id: msg.id, memberId: msg.member_id };
  c.executionCtx.waitUntil(Promise.all([hubPush(c.env, msg.member_id, ev), hubPush(c.env, COACH_ID, ev)]));
  return c.json({ ok: true });
}

async function canMemberWrite(env, memberId) {
  const st = subStatus(await latestSub(env, memberId)).state;
  return st === 'active';
}

// ملصقات التطبيق المدمجة (المعرّف ← النص)
const STICKERS = { great_job: 'أحسنت', beast: 'وحش!', keep_going: 'استمر', workout_time: 'يلا تمرين', champion: 'بطل', proud: 'فخور بيك', drink_water: 'اشرب مي', sleep_well: 'نام زين', done_today: 'تمرين اليوم تم', good_morning: 'صباح النشاط', no_excuses: 'بلا أعذار', protein: 'بروتين!', thanks_coach: 'شكراً كابتن', tired: 'تعبت بس كملت', new_pr: 'رقم جديد!', love_it: 'حبيت' };

async function createMessage(c, memberId, sender, b, extra = {}) {
  // إرسال آمن من التكرار: التطبيق يعيد إرسال الرسالة بعد رجوع الإنترنت بنفس clientId، فإذا وصلت قبل نرجّع نفسها
  const clientId = typeof b.clientId === 'string' && /^[\w-]{6,64}$/.test(b.clientId) ? b.clientId : null;
  if (clientId) {
    const dup = await c.env.DB.prepare('SELECT * FROM messages WHERE member_id = ? AND client_id = ?').bind(memberId, clientId).first();
    if (dup) { const out = await msgOut(c, dup); out._preview = preview(dup.kind, dup.body); return { message: out, duplicate: true }; }
  }
  const allowed = ['text', 'image', 'video', 'audio', 'file', 'location', ...(sender === COACH_ID ? ['exercise'] : []), ...(extra.internal ? ['checkin', 'survey', 'system'] : [])];
  // الملصق ينحفظ كرسالة نصية (نص الملصق) + معرّفه، حتى النسخ القديمة تعرضه كنص
  // ملصق من «ملصقاتي»: صورة يملكها المرسل (k/...) تنحفظ كرسالة صورة بعلامة ملصق
  if (b.kind === 'sticker' && String(b.body || '').startsWith('custom:')) {
    const sid = String(b.body).slice(7);
    let prefs = {};
    try { prefs = JSON.parse(((await c.env.DB.prepare('SELECT prefs FROM users WHERE id = ?').bind(sender).first()) || {}).prefs || '{}') || {}; } catch {}
    const x = (prefs.stickers || []).find((s) => s.id === sid);
    if (!x) return { error: [400, 'bad_sticker', 'الملصق غير موجود'] };
    b = { kind: 'image', replyTo: b.replyTo };
    extra = { ...extra, stickerMedia: { key: x.key, meta: JSON.stringify({ sticker: 'custom', caption: x.caption || undefined, color: x.color || undefined, outline: x.outline !== false, width: 512, height: 512 }) } };
  }
  const sticker = b.kind === 'sticker' ? STICKERS[String(b.body || '')] : null;
  if (b.kind === 'sticker' && !sticker) return { error: [400, 'bad_sticker', 'الملصق غير صحيح'] };
  const kind = sticker ? 'text' : allowed.includes(b.kind) ? b.kind : 'text';
  let body = sticker ? sticker : clip(b.body, 4000);
  let mediaKey = null, meta = sticker ? JSON.stringify({ sticker: String(b.body) }) : null;
  if (extra.internal && extra.meta) {
    meta = JSON.stringify(extra.meta);
  } else if (kind === 'location') {
    const lat = Number(b.lat), lng = Number(b.lng);
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return { error: [400, 'bad_location', 'الموقع غير صحيح'] };
    meta = JSON.stringify({ lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6, label: clip(b.label, 120) || undefined });
    body = clip(b.label, 120);
  } else if (kind === 'exercise') {
    const ex = await c.env.DB.prepare('SELECT id, name, muscle, type, cover_key, sets FROM exercises WHERE id = ?').bind(String(b.exerciseId || '')).first();
    if (!ex) return { error: [400, 'bad_exercise', 'التمرين غير موجود'] };
    meta = JSON.stringify({ exerciseId: ex.id, muscle: ex.muscle, type: ex.type, sets: ex.sets, coverKey: ex.cover_key || undefined });
    body = ex.name;
  } else if (extra.stickerMedia) {
    mediaKey = extra.stickerMedia.key;
    meta = extra.stickerMedia.meta;
    body = '';
  } else if (kind !== 'text') {
    mediaKey = String(b.mediaKey || '');
    const media = await c.env.DB.prepare('SELECT * FROM media WHERE key = ?').bind(mediaKey).first();
    if (!media || media.member_id !== memberId) return { error: [400, 'bad_media', 'الملف غير موجود، ارفعه من جديد'] };
    // غلاف الفيديو: صورة صغيرة يرفعها المرسل مع الفيديو
    let coverKey;
    if (kind === 'video' && b.coverKey) {
      const cv = await c.env.DB.prepare('SELECT key, member_id, content_type FROM media WHERE key = ?').bind(String(b.coverKey)).first();
      if (cv && cv.member_id === memberId && String(cv.content_type).startsWith('image/')) coverKey = cv.key;
    }
    meta = JSON.stringify({ type: media.content_type, size: media.size, name: media.name, duration: Number(b.duration) || undefined, width: Number(b.width) || undefined, height: Number(b.height) || undefined, coverKey, round: kind === 'video' && b.round === true ? true : undefined });
  } else if (!body) return { error: [400, 'empty', 'الرسالة فارغة'] };
  let replyTo = null;
  if (b.replyTo) {
    const r = await c.env.DB.prepare('SELECT id FROM messages WHERE id = ? AND member_id = ?').bind(String(b.replyTo), memberId).first();
    replyTo = r ? r.id : null;
  }
  const t = extra.at || now();
  const m = { id: newId(), member_id: memberId, sender_id: sender, kind, body, media_key: mediaKey, media_meta: meta, reply_to: replyTo, broadcast_id: extra.broadcastId || null, created_at: t, deleted_at: null, client_id: clientId };
  const pv = extra.stickerMedia ? 'ملصق' : preview(kind, body);
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO messages (id, member_id, sender_id, kind, body, media_key, media_meta, reply_to, broadcast_id, created_at, client_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(m.id, memberId, sender, kind, body, mediaKey, meta, replyTo, m.broadcast_id, t, clientId),
    c.env.DB.prepare(`INSERT INTO conversations (member_id, last_message_at, last_preview, last_sender) VALUES (?, ?, ?, ?)
      ON CONFLICT(member_id) DO UPDATE SET last_message_at = excluded.last_message_at, last_preview = excluded.last_preview, last_sender = excluded.last_sender`).bind(memberId, t, pv, sender),
    sender === COACH_ID
      ? c.env.DB.prepare('UPDATE conversations SET coach_read_at = ? WHERE member_id = ?').bind(t, memberId)
      : c.env.DB.prepare('UPDATE conversations SET member_read_at = ? WHERE member_id = ?').bind(t, memberId)
  ]);
  const out = await msgOut(c, m);
  out._preview = pv;
  return { message: out };
}

async function afterMemberMessage(c, member) {
  // رد تلقائي خارج ساعات العمل، مرة كل 6 ساعات كحد أقصى
  const s = await getSetting(c.env, 'app', DEFAULT_SETTINGS);
  const wh = s.workHours || DEFAULT_SETTINGS.workHours;
  if (!wh.enabled) return;
  if (!coachAway(wh)) return;
  const recent = await c.env.DB.prepare(`SELECT id FROM messages WHERE member_id = ? AND sender_id = ? AND body = ? AND created_at > ?`).bind(member.id, COACH_ID, wh.message, now() - 6 * 3600000).first();
  if (recent) return;
  const r = await createMessage(c, member.id, COACH_ID, { kind: 'text', body: wh.message }, { at: now() + 1 });
  if (r.message) await hubPush(c.env, member.id, { type: 'message', message: r.message });
}

app.get('/messages', auth('member'), async (c) => {
  const u = c.get('user');
  const s = await getSetting(c.env, 'app', DEFAULT_SETTINGS);
  if (s.lockMode === 'lock' && (await subStatus(await latestSub(c.env, u.id))).state !== 'active') return err(c, 403, 'subscription_ended', 'انتهى اشتراكك');
  // المشترك يشوف إن المدرب خارج أوقات الرد، والرد يكون بعدين
  return c.json({ ...(await listMessages(c, u.id)), away: coachAway(s.workHours || DEFAULT_SETTINGS.workHours) });
});

app.post('/messages', auth('member'), async (c) => {
  const u = c.get('user');
  if (!(await canMemberWrite(c.env, u.id))) return err(c, 403, 'subscription_ended', 'انتهى اشتراكك');
  if (!(await rateLimit(c.env, `msg:${u.id}`, 120, 3600000))) return err(c, 429, 'rate_limited', 'أرسلت رسائل كثيرة، انتظر قليلاً');
  const r = await createMessage(c, u.id, u.id, await c.req.json().catch(() => ({})));
  if (r.error) return err(c, ...r.error);
  if (!r.duplicate) c.executionCtx.waitUntil(notifyMessage(c.env, r.message, u.name).then(() => afterMemberMessage(c, u)));
  delete r.message._preview;
  return c.json(r.message, 201);
});

app.get('/messages/search', auth('member'), async (c) => c.json(await searchMessages(c, c.get('user').id)));
app.patch('/messages/:mid', auth('member'), async (c) => {
  const u = c.get('user');
  const msg = await c.env.DB.prepare('SELECT * FROM messages WHERE id = ? AND member_id = ? AND sender_id = ?').bind(c.req.param('mid'), u.id, u.id).first();
  if (!msg) return err(c, 404, 'not_found', 'الرسالة غير موجودة');
  return editMessage(c, msg, await c.req.json().catch(() => ({})));
});
app.delete('/messages/:mid', auth('member'), async (c) => {
  const u = c.get('user');
  const msg = await c.env.DB.prepare('SELECT * FROM messages WHERE id = ? AND member_id = ? AND sender_id = ?').bind(c.req.param('mid'), u.id, u.id).first();
  if (!msg || msg.deleted_at) return err(c, 404, 'not_found', 'الرسالة غير موجودة');
  return removeMessage(c, msg);
});

// الرسالة الصوتية تصير نص (ذكاء Cloudflare، ضمن الحصة المجانية اليومية). النتيجة تنحفظ بالرسالة حتى ما تنعاد
const TRANSCRIBE_MODEL = '@cf/openai/whisper-large-v3-turbo';
function toBase64(buf) {
  const bytes = new Uint8Array(buf);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
app.post('/messages/:id/transcribe', auth(), async (c) => {
  const u = c.get('user');
  const m = await c.env.DB.prepare('SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL').bind(c.req.param('id')).first();
  if (!m || (u.role === 'member' && m.member_id !== u.id)) return err(c, 404, 'not_found', 'الرسالة غير موجودة');
  if (m.kind !== 'audio' || !m.media_key) return err(c, 400, 'not_audio', 'هذي مو رسالة صوتية');
  let meta = {};
  try { meta = JSON.parse(m.media_meta || '{}') || {}; } catch {}
  if (typeof meta.transcript === 'string') return c.json({ text: meta.transcript, cached: true });
  if (!c.env.AI) return err(c, 503, 'unavailable', 'تحويل الصوت لنص غير متوفر حالياً');
  if (!(await rateLimit(c.env, `stt:${u.id}`, 80, DAY))) return err(c, 429, 'rate_limited', 'وصلت للحد اليومي لتحويل الصوت لنص');
  const obj = await c.env.MEDIA.get(m.media_key);
  if (!obj) return err(c, 404, 'not_found', 'الملف الصوتي غير موجود');
  if (obj.size > 8 * 1024 * 1024) return err(c, 413, 'too_large', 'الرسالة الصوتية طويلة جداً للتحويل');
  let text = '';
  try {
    const r = await c.env.AI.run(TRANSCRIBE_MODEL, { audio: toBase64(await obj.arrayBuffer()), vad_filter: true });
    text = clip((r && r.text) || '', 4000);
  } catch (e) {
    console.log('transcribe failed', String(e && e.message || e));
    return err(c, 502, 'failed', 'تعذّر تحويل الصوت لنص، حاول بعدين');
  }
  meta.transcript = text;
  await c.env.DB.prepare('UPDATE messages SET media_meta = ? WHERE id = ?').bind(JSON.stringify(meta), m.id).run();
  return c.json({ text });
});

app.post('/messages/read', auth('member'), async (c) => {
  const u = c.get('user');
  const t = now();
  await c.env.DB.prepare('INSERT INTO conversations (member_id, member_read_at) VALUES (?, ?) ON CONFLICT(member_id) DO UPDATE SET member_read_at = excluded.member_read_at').bind(u.id, t).run();
  await markRead(c.env, u.id, false, t);
  if (await receiptsOn(c.env, u.id)) c.executionCtx.waitUntil(hubPush(c.env, COACH_ID, { type: 'read', memberId: u.id, by: 'member', at: t }));
  return c.json({ ok: true, at: t });
});

// ملفاتي: كل الملفات والصور في المحادثة
app.get('/files', auth('member'), async (c) => c.json(await listFiles(c, c.get('user').id)));
// ملف المدرب للمشترك: التعريف، الشارات، آخر التحديثات (الرسائل الجماعية)، والوسائط المشتركة
app.get('/coach-profile', auth('member'), async (c) => {
  const u = c.get('user');
  const row = await c.env.DB.prepare('SELECT name, avatar_key, created_at FROM users WHERE id = ?').bind(COACH_ID).first();
  const prof = { ...PROFILE_DEFAULT, ...((await getSetting(c.env, 'coachProfile', {})) || {}) };
  const [updates, media, counts] = await Promise.all([
    c.env.DB.prepare(`SELECT * FROM messages WHERE member_id = ? AND broadcast_id IS NOT NULL AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 15`).bind(u.id).all(),
    c.env.DB.prepare(`SELECT * FROM messages WHERE member_id = ? AND kind IN ('image', 'video') AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 12`).bind(u.id).all(),
    c.env.DB.prepare(`SELECT sum(CASE WHEN kind IN ('image', 'video') THEN 1 ELSE 0 END) AS media, sum(CASE WHEN kind = 'file' THEN 1 ELSE 0 END) AS files, sum(CASE WHEN kind = 'audio' THEN 1 ELSE 0 END) AS voice FROM messages WHERE member_id = ? AND deleted_at IS NULL`).bind(u.id).first()
  ]);
  return c.json({
    name: row ? row.name : 'المدرب', title: prof.title, bio: prof.bio, instagram: prof.instagram || null,
    avatarUrl: await avatarUrl(c.env, row && row.avatar_key), badges: await badgesOf(c.env, COACH_ID, 'chat'),
    memberSince: u.created_at,
    counts: { media: (counts && counts.media) || 0, files: (counts && counts.files) || 0, voice: (counts && counts.voice) || 0 },
    updates: await Promise.all(updates.results.map((m) => msgOut(c, m))),
    media: await Promise.all(media.results.map((m) => msgOut(c, m)))
  });
});

async function listFiles(c, memberId) {
  const kind = c.req.query('kind');
  const kinds = kind === 'image' ? ['image'] : kind === 'file' ? ['file'] : kind === 'video' ? ['video'] : ['image', 'file', 'video'];
  const { results } = await c.env.DB.prepare(`SELECT * FROM messages WHERE member_id = ? AND kind IN (${kinds.map(() => '?').join(',')}) AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 300`)
    .bind(memberId, ...kinds).all();
  const conv = await c.env.DB.prepare('SELECT pinned_message_id FROM conversations WHERE member_id = ?').bind(memberId).first();
  // الروابط المرسلة بالمحادثة (من الرسائل النصية)
  const { results: lr } = await c.env.DB.prepare(`SELECT id, sender_id, body, created_at FROM messages WHERE member_id = ? AND kind = 'text' AND deleted_at IS NULL AND (body LIKE '%http://%' OR body LIKE '%https://%') ORDER BY created_at DESC LIMIT 200`).bind(memberId).all();
  const links = [];
  for (const m of lr) for (const u of (m.body.match(/https?:\/\/[^\s<>"'«»]+/g) || []).slice(0, 5)) links.push({ url: u.replace(/[.,،)]+$/, ''), messageId: m.id, fromCoach: m.sender_id === COACH_ID, createdAt: m.created_at });
  return { pinnedId: conv ? conv.pinned_message_id : null, items: await Promise.all(results.map((m) => msgOut(c, m))), links: links.slice(0, 200) };
}

// ---------- الملفات ----------
async function handleUpload(c, memberId, uploaderId) {
  const ct = (c.req.header('content-type') || '').split(';')[0].trim().toLowerCase();
  if (!MEDIA_TYPES[ct]) return err(c, 415, 'bad_type', 'نوع الملف غير مدعوم');
  const len = Number(c.req.header('content-length') || 0);
  if (len > MAX_UPLOAD) return err(c, 413, 'too_large', 'حجم الملف أكبر من 50 ميغابايت');
  if (!(await rateLimit(c.env, `up:${uploaderId}`, 200, 3600000))) return err(c, 429, 'rate_limited', 'رفعت ملفات كثيرة، انتظر قليلاً');
  const key = `m/${memberId}/${newId()}`;
  const name = clip(decodeURIComponent(c.req.header('x-filename') || ''), 120) || null;
  const obj = await c.env.MEDIA.put(key, c.req.raw.body, { httpMetadata: { contentType: ct } });
  if (!obj || obj.size > MAX_UPLOAD || obj.size === 0) {
    await c.env.MEDIA.delete(key);
    return err(c, 413, 'too_large', 'الملف فارغ أو أكبر من 50 ميغابايت');
  }
  await c.env.DB.prepare('INSERT INTO media (key, member_id, uploader_id, content_type, size, name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(key, memberId, uploaderId, ct, obj.size, name, now()).run();
  return c.json({ key, kind: MEDIA_TYPES[ct], size: obj.size, url: await signMedia(c.env, origin(c), key) }, 201);
}
app.post('/media', auth('member'), async (c) => {
  const u = c.get('user');
  if (!(await canMemberWrite(c.env, u.id))) return err(c, 403, 'subscription_ended', 'انتهى اشتراكك');
  return handleUpload(c, u.id, u.id);
});

app.get('/media/*', async (c) => {
  const key = c.req.path.slice('/media/'.length);
  if (!/^m\/[a-z0-9]+\/[a-z0-9]+$/.test(key) && !/^[rxuf]\/[a-z0-9]+$/.test(key) && !/^(s|p|st|v|dm|fa|k)\/[a-z0-9]+\/[a-z0-9]+$/.test(key)) return err(c, 404, 'not_found', 'غير موجود');
  if (!(await verifyMedia(c.env, key, c.req.query('exp'), c.req.query('sig')))) {
    // الرابط المنتهي طبيعي (رابط قديم محفوظ). التوقيع الغلط وهو بعده ما منتهي = محاولة تزوير
    const exp = Number(c.req.query('exp'));
    if (!exp || exp > Date.now()) await securityEvent(c, 'bad_media_link', key.split('/')[0] + '/…');
    return err(c, 403, 'expired_link', 'الرابط منتهي');
  }
  const range = c.req.header('range');
  let opts = {};
  if (range) {
    const m = range.match(/bytes=(\d+)-(\d*)/);
    if (m) opts.range = m[2] ? { offset: Number(m[1]), length: Number(m[2]) - Number(m[1]) + 1 } : { offset: Number(m[1]) };
  }
  const obj = await c.env.MEDIA.get(key, opts);
  if (!obj) return err(c, 404, 'not_found', 'الملف محذوف');
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('etag', obj.httpEtag);
  headers.set('accept-ranges', 'bytes');
  headers.set('cache-control', 'private, max-age=604800');
  headers.set('x-content-type-options', 'nosniff');
  if (range && obj.range) {
    const start = obj.range.offset || 0;
    const end = start + (obj.range.length || obj.size - start) - 1;
    headers.set('content-range', `bytes ${start}-${end}/${obj.size}`);
    headers.set('content-length', String(end - start + 1));
    return new Response(obj.body, { status: 206, headers });
  }
  headers.set('content-length', String(obj.size));
  return new Response(obj.body, { headers });
});

// ---------- الاتصال اللحظي ----------
app.get('/ws', async (c) => {
  if (c.req.header('upgrade') !== 'websocket') return err(c, 426, 'upgrade_required', 'WebSocket فقط');
  const user = await userFromToken(c.env, c.req.query('token'));
  if (!user) return err(c, 401, 'unauthorized', 'سجّل الدخول من جديد');
  const stub = c.env.HUB.get(c.env.HUB.idFromName(user.id));
  const headers = new Headers(c.req.raw.headers);
  headers.set('x-user-id', user.id);
  headers.set('x-role', user.role);
  return stub.fetch(new Request(c.req.url, { headers }));
});

// ---------- المكالمات ----------
// المدرب يتصل، المشترك يستقبل. الصوت والصورة مباشرة بين الجهازين (WebRTC) والخادم ينقل إشارات الربط فقط.
const RING_MS = 45000;
function callOut(call) {
  const status = call.status === 'ringing' && now() - call.created_at > RING_MS ? 'missed' : call.status;
  const duration = call.answered_at && call.ended_at ? Math.round((call.ended_at - call.answered_at) / 1000) : 0;
  return { id: call.id, memberId: call.member_id, kind: call.kind, status, caller: call.caller_role || 'coach', createdAt: call.created_at, answeredAt: call.answered_at, endedAt: call.ended_at, duration };
}
async function getCall(c, id) {
  const call = await c.env.DB.prepare('SELECT * FROM calls WHERE id = ?').bind(id).first();
  const u = c.get('user');
  if (!call || (u.role === 'member' && call.member_id !== u.id)) return null;
  return call;
}
// إنهاء المكالمة وتسجيلها بالمحادثة (مع إشعار المكالمة الفائتة)
export async function finishCall(env, call, status, t = now()) {
  const r = await env.DB.prepare(`UPDATE calls SET status = ?, ended_at = ? WHERE id = ? AND status IN ('ringing', 'answered')`).bind(status, t, call.id).run();
  if (!r.meta.changes) return false;
  const kindLabel = call.kind === 'video' ? 'فيديو' : 'صوتية';
  const byMember = call.caller_role === 'member';
  const dur = call.answered_at ? Math.round((t - call.answered_at) / 1000) : 0;
  const missed = status === 'missed' || status === 'cancelled';
  const body = status === 'ended' ? `مكالمة ${kindLabel} · ${Math.floor(dur / 60)}:${String(dur % 60).padStart(2, '0')}`
    : status === 'declined' ? `مكالمة ${kindLabel} مرفوضة` : `مكالمة ${kindLabel} فائتة`;
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO messages (id, member_id, sender_id, kind, body, media_meta, created_at) VALUES (?, ?, ?, 'call', ?, ?, ?)`).bind(newId(), call.member_id, byMember ? call.member_id : COACH_ID, body, JSON.stringify({ callId: call.id, status: missed ? 'missed' : status, duration: dur, kind: call.kind, caller: byMember ? 'member' : 'coach' }), t),
    byMember
      ? env.DB.prepare(`INSERT INTO conversations (member_id, last_message_at, last_preview, last_sender, member_read_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(member_id) DO UPDATE SET last_message_at = excluded.last_message_at, last_preview = excluded.last_preview, last_sender = excluded.last_sender, member_read_at = excluded.member_read_at`).bind(call.member_id, t, body, call.member_id, t)
      : env.DB.prepare(`INSERT INTO conversations (member_id, last_message_at, last_preview, last_sender, coach_read_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT(member_id) DO UPDATE SET last_message_at = excluded.last_message_at, last_preview = excluded.last_preview, last_sender = excluded.last_sender, coach_read_at = excluded.coach_read_at`).bind(call.member_id, t, body, COACH_ID, t)
  ]);
  const updated = callOut(await env.DB.prepare('SELECT * FROM calls WHERE id = ?').bind(call.id).first());
  const ev = { type: 'call.update', call: updated };
  await Promise.all([hubPush(env, call.member_id, ev), hubPush(env, COACH_ID, ev)]);
  if (missed && !byMember) await sendPush(env, [call.member_id], { title: 'مكالمة فائتة', body: `فاتتك مكالمة ${kindLabel} من المدرب`, tk: { title: ['مكالمة فائتة'], body: ['فاتتك مكالمة {0} من المدرب', { t: kindLabel }] }, data: { type: 'message' }, channelId: 'messages' });
  if (missed && byMember) {
    const mem = await env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(call.member_id).first();
    await sendPush(env, [COACH_ID], { title: 'مكالمة فائتة', body: `فاتتك مكالمة ${kindLabel} من ${mem ? mem.name : 'مشترك'}`, tk: { title: ['مكالمة فائتة'], body: ['فاتتك مكالمة {0} من {1}', { t: kindLabel }, mem ? mem.name : { t: 'مشترك' }] }, data: { type: 'message', memberId: call.member_id }, channelId: 'messages' });
  }
  return true;
}

app.get('/calls', auth('member'), async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM calls WHERE member_id = ? ORDER BY created_at DESC LIMIT 50').bind(c.get('user').id).all();
  return c.json({ items: results.map(callOut) });
});
app.get('/calls/:id', auth(), async (c) => {
  const call = await getCall(c, c.req.param('id'));
  return call ? c.json(callOut(call)) : err(c, 404, 'not_found', 'المكالمة غير موجودة');
});
app.post('/calls/:id/:action{answer|decline|end}', auth(), async (c) => {
  const call = await getCall(c, c.req.param('id'));
  if (!call) return err(c, 404, 'not_found', 'المكالمة غير موجودة');
  const action = c.req.param('action');
  const t = now();
  const cur = callOut(call).status;
  if (action === 'answer') {
    // يرد الطرف اللي ما اتصل
    if (c.get('user').role === (call.caller_role || 'coach') || cur !== 'ringing') return err(c, 409, 'bad_state', 'المكالمة لم تعد متاحة');
    await c.env.DB.prepare(`UPDATE calls SET status = 'answered', answered_at = ? WHERE id = ?`).bind(t, call.id).run();
    const updated = callOut(await c.env.DB.prepare('SELECT * FROM calls WHERE id = ?').bind(call.id).first());
    const ev = { type: 'call.update', call: updated };
    c.executionCtx.waitUntil(Promise.all([hubPush(c.env, call.member_id, ev), hubPush(c.env, COACH_ID, ev)]));
    return c.json(updated);
  }
  if (action === 'decline') {
    if (cur !== 'ringing') return err(c, 409, 'bad_state', 'المكالمة لم تعد متاحة');
    if (c.get('user').role === (call.caller_role || 'coach')) await finishCall(c.env, call, 'cancelled', t);
    else await finishCall(c.env, call, 'declined', t);
  } else if (['ringing', 'answered', 'missed'].includes(cur)) {
    // المدرب ألغى قبل الرد = فائتة عند المشترك
    await finishCall(c.env, call, cur === 'answered' ? 'ended' : cur === 'missed' ? 'missed' : 'cancelled', t);
  }
  return c.json(callOut(await c.env.DB.prepare('SELECT * FROM calls WHERE id = ?').bind(call.id).first()));
});

// خوادم الربط: STUN دائماً، و TURN من Cloudflare إذا أضفت مفاتيحه (حتى تشتغل المكالمة على كل شبكات الموبايل)
app.get('/calls/:id/ice', auth(), async (c) => {
  const call = await getCall(c, c.req.param('id'));
  if (!call) return err(c, 404, 'not_found', 'المكالمة غير موجودة');
  const fallback = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
  if (!c.env.TURN_KEY_ID || !c.env.TURN_KEY_API_TOKEN) return c.json({ iceServers: fallback, turn: false });
  try {
    const res = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${c.env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: 'POST',
      headers: { authorization: `Bearer ${c.env.TURN_KEY_API_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ ttl: 4 * 3600 })
    });
    const data = await res.json();
    if (!res.ok || !Array.isArray(data.iceServers)) throw new Error('turn');
    // منفذ 53 تمنعه المتصفحات، نشيله
    const iceServers = data.iceServers.map((s) => ({ ...s, urls: (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u) => !/:53\b/.test(u)) }));
    return c.json({ iceServers, turn: true });
  } catch {
    return c.json({ iceServers: fallback, turn: false });
  }
});

// إشارات الربط بين الطرفين (offer / answer / candidate / ready / state)
app.post('/calls/:id/signal', auth(), async (c) => {
  const call = await getCall(c, c.req.param('id'));
  if (!call) return err(c, 404, 'not_found', 'المكالمة غير موجودة');
  const b = await c.req.json().catch(() => ({}));
  const u = c.get('user');
  const target = u.role === 'member' ? COACH_ID : call.member_id;
  await hubPush(c.env, target, { type: 'call.signal', callId: call.id, from: u.role, data: b });
  return c.json({ ok: true });
});

// ---------- المدرب ----------
const coach = new Hono();
coach.use('*', auth('coach'));

async function memberOr404(c) {
  const m = await c.env.DB.prepare(`SELECT * FROM users WHERE id = ? AND role = 'member' AND deleted_at IS NULL`).bind(c.req.param('id')).first();
  return m;
}

coach.get('/inbox', async (c) => {
  const t = now();
  const { results } = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.tags, u.instagram, u.created_at, u.avatar_key,
       c.last_message_at, c.last_preview, c.last_sender, c.coach_read_at, c.coach_cleared_at, c.coach_pinned_at, c.coach_muted_until,
       (SELECT count(*) FROM messages m WHERE m.member_id = u.id AND m.sender_id = u.id AND m.created_at > max(COALESCE(c.coach_read_at, 0), COALESCE(c.coach_cleared_at, 0)) AND m.deleted_at IS NULL) AS unread,
       (SELECT max(created_at) FROM messages m2 WHERE m2.member_id = u.id AND m2.sender_id = u.id) AS last_member_at
     FROM users u
     LEFT JOIN conversations c ON c.member_id = u.id
     WHERE u.role = 'member' AND u.deleted_at IS NULL`
  ).all();
  const subs = await subsByUser(c.env);
  const items = await Promise.all(results.map(async (r) => {
    const sub = pickSub(subs.get(r.id), t);
    const st = subStatus(sub, t);
    const flags = [];
    if (st.state === 'active' && st.daysLeft <= 7) flags.push({ type: 'expiring', days: st.daysLeft });
    if (st.state === 'expired') flags.push({ type: 'expired' });
    const silent = r.last_member_at ? Math.floor((t - r.last_member_at) / DAY) : null;
    if (st.state === 'active' && silent !== null && silent >= 3) flags.push({ type: 'silent', days: silent });
    const cleared = r.coach_cleared_at && r.last_message_at && r.last_message_at <= r.coach_cleared_at;
    return {
      id: r.id, name: r.name, tags: parseTags(r.tags), instagram: r.instagram, avatarUrl: await avatarUrl(c.env, r.avatar_key),
      lastMessageAt: cleared ? null : r.last_message_at, preview: cleared ? null : r.last_preview, lastFromCoach: r.last_sender === COACH_ID,
      pinned: !!r.coach_pinned_at, pinnedAt: r.coach_pinned_at || 0,
      muted: !!(r.coach_muted_until && (r.coach_muted_until === -1 || r.coach_muted_until > t)), mutedUntil: r.coach_muted_until || null,
      unread: r.unread, needsReply: r.unread > 0 && r.last_sender !== COACH_ID,
      isNew: t - r.created_at < 7 * DAY,
      subscription: sub ? { plan: sub.plan, planLabel: (PLANS[sub.plan] || {}).label || sub.plan, endsAt: sub.ends_at, state: st.state, daysLeft: st.daysLeft } : null,
      flags
    };
  }));
  const bm = await badgeMap(c.env, items.map((i) => i.id), 'chat');
  for (const i of items) i.badges = bm.get(i.id) || [];
  // المثبتة أولاً، بعدها الأحدث
  items.sort((a, b) => (b.pinnedAt - a.pinnedAt) || ((b.lastMessageAt || 0) - (a.lastMessageAt || 0)));
  const counts = {
    all: items.length,
    needsReply: items.filter((i) => i.needsReply).length,
    new: items.filter((i) => i.isNew).length,
    expiring: items.filter((i) => i.flags.some((f) => f.type === 'expiring')).length,
    expired: items.filter((i) => i.flags.some((f) => f.type === 'expired')).length
  };
  const f = c.req.query('filter');
  const filtered = f === 'needsReply' ? items.filter((i) => i.needsReply)
    : f === 'new' ? items.filter((i) => i.isNew)
    : f === 'expiring' ? items.filter((i) => i.flags.some((x) => x.type === 'expiring'))
    : f === 'expired' ? items.filter((i) => i.flags.some((x) => x.type === 'expired'))
    : items;
  return c.json({ counts, items: filtered });
});

function memberInput(b) {
  const out = {};
  if (b.name !== undefined) out.name = clip(b.name, 60);
  if (b.instagram !== undefined) out.instagram = clip(String(b.instagram).replace(/^@/, ''), 30) || null;
  if (b.phone !== undefined) out.phone = clip(b.phone, 20) || null;
  if (b.city !== undefined) out.city = clip(b.city, 40) || null;
  if (b.age !== undefined) out.age = Number(b.age) > 0 && Number(b.age) < 100 ? Math.round(Number(b.age)) : null;
  if (b.goal !== undefined) out.goal = clip(b.goal, 120) || null;
  if (b.note !== undefined) out.note = clip(b.note, 3000);
  if (b.height !== undefined) out.height = Number(b.height) > 80 && Number(b.height) < 250 ? Number(b.height) : null;
  if (b.startWeight !== undefined) out.start_weight = Number(b.startWeight) > 20 && Number(b.startWeight) < 400 ? Number(b.startWeight) : null;
  if (b.tags !== undefined) out.tags = JSON.stringify(cleanTags(b.tags));
  return out;
}
function subRange(b, fromTs) {
  const plan = PLANS[b.plan] ? b.plan : null;
  if (!plan) return null;
  const starts = Number(b.startsAt) || fromTs || now();
  const ends = Number(b.endsAt) || starts + PLANS[plan].days * DAY;
  if (ends <= starts) return null;
  return { plan, starts, ends };
}
async function newInvite(env, userId) {
  for (let i = 0; i < 5; i++) {
    const code = newCode(6);
    const r = await env.DB.prepare('INSERT OR IGNORE INTO invites (code, user_id, expires_at, created_at) VALUES (?, ?, ?, ?)').bind(code, userId, now() + INVITE_DAYS * DAY, now()).run();
    if (r.meta.changes) return { code, expiresAt: now() + INVITE_DAYS * DAY };
  }
  throw new Error('invite');
}
async function addMember(env, b) {
  const fields = memberInput(b);
  if (!fields.name) return { error: [400, 'name_required', 'اكتب اسم المشترك'] };
  const range = subRange(b);
  if (!range) return { error: [400, 'plan_required', 'اختر الباقة'] };
  const id = newId();
  const t = now();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO users (id, role, name, instagram, phone, city, age, goal, note, start_weight, tags, created_at) VALUES (?, 'member', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, fields.name, fields.instagram ?? null, fields.phone ?? null, fields.city ?? null, fields.age ?? null, fields.goal ?? null, fields.note ?? '', fields.start_weight ?? null, fields.tags ?? '[]', t),
    env.DB.prepare('INSERT INTO subscriptions (id, user_id, plan, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(newId(), id, range.plan, range.starts, range.ends, t),
    env.DB.prepare('INSERT INTO conversations (member_id) VALUES (?)').bind(id)
  ]);
  const invite = await newInvite(env, id);
  await logEvent(env, id, 'created', `أُضيف بباقة ${PLANS[range.plan].label}`);
  return { id, invite };
}

coach.post('/members', async (c) => {
  const r = await addMember(c.env, await c.req.json().catch(() => ({})));
  if (r.error) return err(c, ...r.error);
  return c.json({ member: await memberDetail(c, r.id), invite: r.invite }, 201);
});

// إضافة دفعة وحدة من المشتركين الحاليين (للنقل من مواقع التواصل)
coach.post('/members/import', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const list = Array.isArray(b.members) ? b.members.slice(0, 300) : [];
  const out = [];
  for (const m of list) {
    const r = await addMember(c.env, m);
    out.push(r.error ? { name: m && m.name, error: r.error[2] } : { id: r.id, name: clip(m.name, 60), code: r.invite.code });
  }
  return c.json({ results: out });
});

async function memberDetail(c, id) {
  const m = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  if (!m) return null;
  const subs = (await c.env.DB.prepare('SELECT * FROM subscriptions WHERE user_id = ? ORDER BY ends_at DESC LIMIT 10').bind(id).all()).results;
  const counts = await c.env.DB.prepare(`SELECT
      (SELECT count(*) FROM messages WHERE member_id = ? AND sender_id = ?) AS fromMember,
      (SELECT count(*) FROM messages WHERE member_id = ? AND kind = 'image') AS photos,
      (SELECT count(*) FROM calls WHERE member_id = ? AND status = 'ended') AS calls,
      (SELECT max(created_at) FROM sessions WHERE user_id = ?) AS lastLogin`).bind(id, id, id, id, id).first();
  const invite = await c.env.DB.prepare('SELECT code, expires_at, used_at FROM invites WHERE user_id = ? ORDER BY created_at DESC LIMIT 1').bind(id).first();
  const last = await c.env.DB.prepare(`SELECT
      (SELECT max(at) FROM workouts WHERE member_id = ?) AS lastWorkout,
      (SELECT count(*) FROM workouts WHERE member_id = ? AND at > ?) AS workouts30,
      (SELECT weight FROM checkins WHERE member_id = ? AND weight IS NOT NULL ORDER BY at DESC LIMIT 1) AS weight,
      (SELECT max(at) FROM checkins WHERE member_id = ?) AS lastCheckin`).bind(id, id, now() - 30 * DAY, id, id).first();
  const rating = await c.env.DB.prepare('SELECT * FROM ratings WHERE member_id = ? ORDER BY created_at DESC LIMIT 1').bind(id).first();
  let weekPlan = [];
  try { weekPlan = JSON.parse(m.week_plan || '[]'); } catch {}
  return {
    id: m.id, name: m.name, instagram: m.instagram, phone: m.phone, city: m.city, age: m.age, goal: m.goal,
    note: m.note, tags: parseTags(m.tags), startWeight: m.start_weight, height: m.height, createdAt: m.created_at,
    avatarUrl: await avatarUrl(c.env, m.avatar_key), weekPlan,
    progress: { lastWorkoutAt: last.lastWorkout, workouts30: last.workouts30, weight: last.weight, lastCheckinAt: last.lastCheckin },
    rating: rating ? { commitment: rating.commitment, results: rating.results, note: rating.note, createdAt: rating.created_at } : null,
    subscription: subOut(await latestSub(c.env, id)), history: subs.map(subOut),
    stats: counts,
    joined: !!(counts && counts.lastLogin),
    online: await visibleOnline(c.env, COACH_ID, id),
    badges: await badgesOf(c.env, id, 'chat'), country: m.country || null, gender: m.gender || null,
    lastInvite: invite ? { code: invite.code, expiresAt: invite.expires_at, used: !!invite.used_at } : null
  };
}

coach.get('/members/:id', async (c) => {
  const m = await memberOr404(c);
  return m ? c.json(await memberDetail(c, m.id)) : err(c, 404, 'not_found', 'المشترك غير موجود');
});

// تعديل بيانات المشترك (المدرب واللوحة). يرجّع التغييرات بالقيمة القديمة والجديدة للسجل
const MEMBER_LABELS = { name: 'الاسم', instagram: 'الإنستغرام', phone: 'رقم الهاتف', city: 'المدينة', age: 'العمر', goal: 'الهدف', note: 'الملاحظات', start_weight: 'وزن البداية', height: 'الطول', tags: 'التصنيف' };
async function editMember(env, m, b, by = '') {
  const f = memberInput(b);
  if (f.name === '') delete f.name;
  const keys = Object.keys(f).filter((k) => String(m[k] ?? '') !== String(f[k] ?? ''));
  const changes = {};
  for (const k of keys) changes[k] = [m[k] ?? null, f[k] ?? null];
  if (keys.length) {
    await env.DB.prepare(`UPDATE users SET ${keys.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`).bind(...keys.map((k) => f[k]), m.id).run();
    await logEvent(env, m.id, 'edited', `${by}تعديل: ${keys.map((k) => MEMBER_LABELS[k] || k).join('، ')}`);
  }
  return changes;
}
coach.patch('/members/:id', async (c) => {
  const m = await memberOr404(c);
  if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
  await editMember(c.env, m, await c.req.json().catch(() => ({})));
  return c.json(await memberDetail(c, m.id));
});

coach.delete('/members/:id', async (c) => {
  const m = await memberOr404(c);
  if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
  await deleteMember(c.env, m.id);
  return c.json({ ok: true });
});

// كود دخول جديد (للمشترك الجديد، أو اللي غيّر موبايله)
async function reInvite(env, id, by = '') {
  await env.DB.prepare('UPDATE invites SET expires_at = ? WHERE user_id = ? AND used_at IS NULL').bind(now(), id).run();
  await logEvent(env, id, 'invite', `${by}كود دخول جديد`);
  return newInvite(env, id);
}
coach.post('/members/:id/invite', async (c) => {
  const m = await memberOr404(c);
  if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
  return c.json(await reInvite(c.env, m.id), 201);
});

// تجديد أو تمديد الاشتراك (المدرب واللوحة). يرجّع خطأ [status, code, message] أو null
async function subscriptionAction(env, memberId, b, by = '') {
  const cur = await latestSub(env, memberId);
  const st = subStatus(cur).state;
  if (b.action === 'pause') {
    if (st !== 'active') return [409, 'bad_state', 'الاشتراك غير فعّال'];
    await env.DB.prepare('UPDATE subscriptions SET paused_at = ? WHERE id = ?').bind(now(), cur.id).run();
    await logEvent(env, memberId, 'subscription', `${by}إيقاف مؤقت للاشتراك`);
  } else if (b.action === 'resume') {
    if (st !== 'paused') return [409, 'bad_state', 'الاشتراك غير موقوف'];
    const extra = now() - cur.paused_at;
    await env.DB.prepare('UPDATE subscriptions SET paused_at = NULL, ends_at = ends_at + ? WHERE id = ?').bind(extra, cur.id).run();
    await logEvent(env, memberId, 'subscription', `${by}استئناف الاشتراك (+${Math.round(extra / DAY)} يوم)`);
  } else if (b.action === 'extend') {
    const days = Math.round(Number(b.days));
    if (!(days >= 1 && days <= 400) || !cur) return [400, 'bad_days', 'عدد الأيام غير صحيح'];
    await env.DB.prepare('UPDATE subscriptions SET ends_at = ends_at + ? WHERE id = ?').bind(days * DAY, cur.id).run();
    await logEvent(env, memberId, 'subscription', `${by}تمديد ${days} يوم`);
  } else if (b.action === 'end') {
    // إنهاء الاشتراك الحالي الآن (يبقى بالسجل والأرشيف)
    if (!cur || (st !== 'active' && st !== 'paused')) return [409, 'bad_state', 'ماكو اشتراك فعّال'];
    await env.DB.prepare('UPDATE subscriptions SET ends_at = ?, paused_at = NULL WHERE id = ?').bind(now(), cur.id).run();
    await logEvent(env, memberId, 'subscription', `${by}إنهاء الاشتراك`);
  } else {
    // تجديد: يبدأ بعد نهاية الاشتراك الحالي إذا بعده فعّال
    const from = cur && st === 'active' ? cur.ends_at : now();
    const range = subRange(b, from);
    if (!range) return [400, 'plan_required', 'اختر الباقة'];
    await env.DB.prepare('INSERT INTO subscriptions (id, user_id, plan, starts_at, ends_at, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(newId(), memberId, range.plan, range.starts, range.ends, now()).run();
    await logEvent(env, memberId, 'subscription', `${by}تجديد بباقة ${PLANS[range.plan].label}`);
  }
  return null;
}
coach.post('/members/:id/subscription', async (c) => {
  const m = await memberOr404(c);
  if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
  const e = await subscriptionAction(c.env, m.id, await c.req.json().catch(() => ({})));
  if (e) return err(c, ...e);
  const detail = await memberDetail(c, m.id);
  c.executionCtx.waitUntil(hubPush(c.env, m.id, { type: 'subscription', subscription: detail.subscription }));
  return c.json(detail);
});

coach.get('/members/:id/payments', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM payments WHERE user_id = ? ORDER BY paid_at DESC').bind(c.req.param('id')).all();
  return c.json({ items: results.map((p) => ({ id: p.id, amount: p.amount, currency: p.currency, method: p.method, note: p.note, paidAt: p.paid_at })) });
});
coach.post('/members/:id/payments', async (c) => {
  const m = await memberOr404(c);
  if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
  const b = await c.req.json().catch(() => ({}));
  const amount = Math.round(Number(b.amount));
  if (!(amount > 0)) return err(c, 400, 'bad_amount', 'المبلغ غير صحيح');
  const id = newId();
  await c.env.DB.prepare('INSERT INTO payments (id, user_id, amount, currency, method, note, paid_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, m.id, amount, ['IQD', 'USD'].includes(b.currency) ? b.currency : 'IQD', clip(b.method, 40) || null, clip(b.note, 200) || null, Number(b.paidAt) || now(), now()).run();
  await logEvent(c.env, m.id, 'payment', `دفعة ${amount.toLocaleString('en-US')} ${b.currency === 'USD' ? 'دولار' : 'دينار'}`);
  return c.json({ id }, 201);
});

// مدار للمدرب: مسودة رد وتلخيص المحادثة (ما يرسل شي بنفسه)
async function madarChatRows(env, memberId) {
  return (await env.DB.prepare('SELECT * FROM (SELECT sender_id, kind, body, media_meta, created_at FROM messages WHERE member_id = ? AND deleted_at IS NULL ORDER BY created_at DESC LIMIT 80) ORDER BY created_at ASC').bind(memberId).all()).results;
}
coach.post('/members/:id/madar/:what{suggest|summary}', async (c) => {
  const m = await memberOr404(c);
  if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
  const cfg = await madarConfig(c.env);
  if (!cfg.enabled) return err(c, 409, 'off', 'مدار متوقف من لوحة التحكم');
  const rows = await madarChatRows(c.env, m.id);
  if (!rows.some((r) => r.sender_id !== COACH_ID)) return err(c, 409, 'empty', 'المشترك ما كتب شي بعد حتى مدار يساعدك');
  const fn = c.req.param('what') === 'suggest' ? coachSuggest : coachSummary;
  const text = await fn(c.env, rows, m.name);
  if (!text) return err(c, 503, 'unavailable', 'مدار ما يكدر هسه (خلصت حصة اليوم المجانية أو ما توصل). حاول بعدين.');
  return c.json({ text });
});

coach.get('/members/:id/messages', async (c) => {
  const m = await memberOr404(c);
  return m ? c.json(await listMessages(c, m.id)) : err(c, 404, 'not_found', 'المشترك غير موجود');
});
coach.post('/members/:id/messages', async (c) => {
  const m = await memberOr404(c);
  if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
  const r = await createMessage(c, m.id, COACH_ID, await c.req.json().catch(() => ({})));
  if (r.error) return err(c, ...r.error);
  if (!r.duplicate) c.executionCtx.waitUntil(notifyMessage(c.env, r.message, m.name));
  delete r.message._preview;
  return c.json(r.message, 201);
});
coach.post('/members/:id/read', async (c) => {
  const t = now();
  await c.env.DB.prepare('INSERT INTO conversations (member_id, coach_read_at) VALUES (?, ?) ON CONFLICT(member_id) DO UPDATE SET coach_read_at = excluded.coach_read_at').bind(c.req.param('id'), t).run();
  await markRead(c.env, c.req.param('id'), true, t);
  if (await receiptsOn(c.env, c.req.param('id'))) c.executionCtx.waitUntil(hubPush(c.env, c.req.param('id'), { type: 'read', by: 'coach', at: t }));
  return c.json({ ok: true, at: t });
});
coach.post('/members/:id/media', async (c) => {
  const m = await memberOr404(c);
  return m ? handleUpload(c, m.id, COACH_ID) : err(c, 404, 'not_found', 'المشترك غير موجود');
});
coach.get('/members/:id/files', async (c) => {
  const m = await memberOr404(c);
  return m ? c.json(await listFiles(c, m.id)) : err(c, 404, 'not_found', 'المشترك غير موجود');
});
coach.post('/members/:id/pin', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  let id = null;
  if (b.messageId) {
    const msg = await c.env.DB.prepare('SELECT id FROM messages WHERE id = ? AND member_id = ?').bind(String(b.messageId), c.req.param('id')).first();
    if (!msg) return err(c, 404, 'not_found', 'الرسالة غير موجودة');
    id = msg.id;
  }
  await c.env.DB.prepare('UPDATE conversations SET pinned_message_id = ? WHERE member_id = ?').bind(id, c.req.param('id')).run();
  const pinned = id ? await messageById(c, id) : null;
  c.executionCtx.waitUntil(hubPush(c.env, c.req.param('id'), { type: 'pin', message: pinned }));
  return c.json({ ok: true, pinned });
});
coach.delete('/messages/:mid', async (c) => {
  const msg = await c.env.DB.prepare('SELECT * FROM messages WHERE id = ?').bind(c.req.param('mid')).first();
  if (!msg || msg.sender_id !== COACH_ID) return err(c, 404, 'not_found', 'الرسالة غير موجودة');
  return removeMessage(c, msg);
});
coach.patch('/messages/:mid', async (c) => {
  const msg = await c.env.DB.prepare('SELECT * FROM messages WHERE id = ?').bind(c.req.param('mid')).first();
  if (!msg || msg.sender_id !== COACH_ID) return err(c, 404, 'not_found', 'الرسالة غير موجودة');
  return editMessage(c, msg, await c.req.json().catch(() => ({})));
});
coach.get('/members/:id/search', async (c) => c.json(await searchMessages(c, c.req.param('id'))));

coach.post('/members/:id/calls', async (c) => {
  const m = await memberOr404(c);
  if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
  const b = await c.req.json().catch(() => ({}));
  const kind = b.kind === 'audio' ? 'audio' : 'video';
  // مكالمة سابقة معلّقة: ننهيها أولاً
  const { results: open } = await c.env.DB.prepare(`SELECT * FROM calls WHERE status IN ('ringing', 'answered') AND created_at > ?`).bind(now() - 6 * 3600000).all();
  for (const o of open) {
    const st = callOut(o).status;
    if (o.member_id !== m.id && st === 'answered') return err(c, 409, 'busy', 'لديك مكالمة جارية');
    await finishCall(c.env, o, st === 'answered' ? 'ended' : 'missed');
  }
  const call = { id: newId(), member_id: m.id, caller_id: COACH_ID, caller_role: 'coach', kind, status: 'ringing', created_at: now(), answered_at: null, ended_at: null };
  await c.env.DB.prepare(`INSERT INTO calls (id, member_id, caller_id, caller_role, kind, status, created_at) VALUES (?, ?, ?, 'coach', ?, ?, ?)`).bind(call.id, m.id, COACH_ID, kind, 'ringing', call.created_at).run();
  const out = callOut(call);
  c.executionCtx.waitUntil(Promise.all([
    hubPush(c.env, m.id, { type: 'call.incoming', call: out }),
    sendPush(c.env, [m.id], { title: 'المدرب يتصل بك', body: kind === 'video' ? 'مكالمة فيديو · اضغط للرد' : 'مكالمة صوتية · اضغط للرد', tk: { title: ['المدرب يتصل بك'], body: [kind === 'video' ? 'مكالمة فيديو · اضغط للرد' : 'مكالمة صوتية · اضغط للرد'] }, data: { type: 'call', callId: call.id, kind }, channelId: 'calls', sound: 'default', ttl: 45 })
  ]));
  return c.json(out, 201);
});

// الردود الجاهزة
coach.get('/replies', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM saved_replies ORDER BY position, created_at').all();
  return c.json({ items: await Promise.all(results.map(async (r) => ({ id: r.id, kind: r.kind, label: r.label, body: r.body, mediaUrl: r.media_key ? await signMedia(c.env, origin(c), r.media_key) : null, mediaKey: r.media_key }))) });
});
coach.post('/replies', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const kind = b.kind === 'audio' ? 'audio' : 'text';
  const label = clip(b.label || b.body, 40);
  if (!label || (kind === 'text' && !clip(b.body, 2000))) return err(c, 400, 'empty', 'اكتب الرد');
  let key = null;
  if (kind === 'audio') {
    key = String(b.mediaKey || '');
    if (!/^r\/[a-z0-9]+$/.test(key)) return err(c, 400, 'bad_media', 'ارفع الرسالة الصوتية أولاً');
  }
  const id = newId();
  await c.env.DB.prepare('INSERT INTO saved_replies (id, kind, label, body, media_key, position, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, kind, label, clip(b.body, 2000), key, Number(b.position) || 0, now()).run();
  return c.json({ id }, 201);
});
coach.delete('/replies/:rid', async (c) => {
  const r = await c.env.DB.prepare('SELECT media_key FROM saved_replies WHERE id = ?').bind(c.req.param('rid')).first();
  if (r && r.media_key) await c.env.MEDIA.delete(r.media_key);
  await c.env.DB.prepare('DELETE FROM saved_replies WHERE id = ?').bind(c.req.param('rid')).run();
  return c.json({ ok: true });
});
// بصمة محفوظة: ترفع مرة، وعند الإرسال تنسخ لمحادثة المشترك
coach.post('/replies/media', async (c) => {
  const ct = (c.req.header('content-type') || '').split(';')[0].trim();
  if (MEDIA_TYPES[ct] !== 'audio') return err(c, 415, 'bad_type', 'يجب أن تكون الرسالة الصوتية ملفاً صوتياً');
  const key = `r/${newId()}`;
  const obj = await c.env.MEDIA.put(key, c.req.raw.body, { httpMetadata: { contentType: ct } });
  if (!obj || obj.size > MAX_UPLOAD) { await c.env.MEDIA.delete(key); return err(c, 413, 'too_large', 'الملف كبير'); }
  return c.json({ key }, 201);
});
coach.post('/members/:id/replies/:rid', async (c) => {
  const m = await memberOr404(c);
  const r = await c.env.DB.prepare('SELECT * FROM saved_replies WHERE id = ?').bind(c.req.param('rid')).first();
  if (!m || !r) return err(c, 404, 'not_found', 'غير موجود');
  let body = { kind: 'text', body: r.body };
  if (r.kind === 'audio') {
    const src = await c.env.MEDIA.get(r.media_key);
    if (!src) return err(c, 404, 'not_found', 'الرسالة الصوتية محذوفة');
    const key = `m/${m.id}/${newId()}`;
    const ct = (src.httpMetadata && src.httpMetadata.contentType) || 'audio/mp4';
    const obj = await c.env.MEDIA.put(key, src.body, { httpMetadata: { contentType: ct } });
    await c.env.DB.prepare('INSERT INTO media (key, member_id, uploader_id, content_type, size, name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(key, m.id, COACH_ID, ct, obj.size, r.label, now()).run();
    body = { kind: 'audio', mediaKey: key, body: '' };
  }
  const res = await createMessage(c, m.id, COACH_ID, body);
  if (res.error) return err(c, ...res.error);
  c.executionCtx.waitUntil(notifyMessage(c.env, res.message, m.name));
  delete res.message._preview;
  return c.json(res.message, 201);
});

// الرسائل الجماعية والمجدولة
function broadcastOut(b) {
  let audience = {};
  try { audience = JSON.parse(b.audience); } catch {}
  return { id: b.id, audience, kind: b.kind, body: b.body, repeat: b.repeat_weekday !== null ? { weekday: b.repeat_weekday, minute: b.repeat_minute } : null, nextAt: b.next_at, remindAfterHours: b.remind_after_hours, active: !!b.active, lastSentAt: b.last_sent_at, createdAt: b.created_at };
}
coach.get('/broadcasts', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM broadcasts ORDER BY created_at DESC LIMIT 100').all();
  return c.json({ items: results.map(broadcastOut) });
});
coach.post('/broadcasts/preview', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const ids = await audienceIds(c.env, normAudience(b.audience));
  return c.json({ count: ids.length });
});
function normAudience(a) {
  a = a || {};
  const type = ['all', 'tags', 'expiring', 'members'].includes(a.type) ? a.type : 'all';
  return { type, tags: cleanTags(a.tags), members: Array.isArray(a.members) ? a.members.map(String).slice(0, 500) : [] };
}
coach.post('/broadcasts', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const audience = normAudience(b.audience);
  const kind = ['text', 'image', 'audio', 'file', 'video'].includes(b.kind) ? b.kind : 'text';
  const body = clip(b.body, 4000);
  if (kind === 'text' && !body) return err(c, 400, 'empty', 'اكتب الرسالة');
  let mediaKey = null;
  if (kind !== 'text') {
    mediaKey = String(b.mediaKey || '');
    if (!/^r\/[a-z0-9]+$/.test(mediaKey)) return err(c, 400, 'bad_media', 'ارفع الملف أولاً');
  }
  let repeatWeekday = null, repeatMinute = null, nextAt = Number(b.sendAt) || now();
  if (b.repeat && Number.isInteger(b.repeat.weekday) && b.repeat.weekday >= 0 && b.repeat.weekday <= 6 && Number.isInteger(b.repeat.minute) && b.repeat.minute >= 0 && b.repeat.minute < 1440) {
    repeatWeekday = b.repeat.weekday; repeatMinute = b.repeat.minute;
    nextAt = nextWeekly(repeatWeekday, repeatMinute);
  }
  const remind = Number(b.remindAfterHours) > 0 ? Math.min(168, Math.round(Number(b.remindAfterHours))) : null;
  const id = newId();
  await c.env.DB.prepare(`INSERT INTO broadcasts (id, audience, kind, body, media_key, repeat_weekday, repeat_minute, next_at, remind_after_hours, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`)
    .bind(id, JSON.stringify(audience), kind, body, mediaKey, repeatWeekday, repeatMinute, nextAt, remind, now()).run();
  let sent = null;
  if (nextAt <= now() + 5000) {
    sent = await sendBroadcast(c.env, origin(c), await c.env.DB.prepare('SELECT * FROM broadcasts WHERE id = ?').bind(id).first());
  }
  return c.json({ broadcast: broadcastOut(await c.env.DB.prepare('SELECT * FROM broadcasts WHERE id = ?').bind(id).first()), sent }, 201);
});
coach.post('/broadcasts/media', async (c) => {
  const ct = (c.req.header('content-type') || '').split(';')[0].trim();
  if (!MEDIA_TYPES[ct]) return err(c, 415, 'bad_type', 'نوع الملف غير مدعوم');
  const key = `r/${newId()}`;
  const obj = await c.env.MEDIA.put(key, c.req.raw.body, { httpMetadata: { contentType: ct } });
  if (!obj || obj.size > MAX_UPLOAD) { await c.env.MEDIA.delete(key); return err(c, 413, 'too_large', 'الملف كبير'); }
  return c.json({ key }, 201);
});
coach.delete('/broadcasts/:bid', async (c) => {
  await c.env.DB.prepare('UPDATE broadcasts SET active = 0 WHERE id = ?').bind(c.req.param('bid')).run();
  return c.json({ ok: true });
});

// الإعدادات: ساعات العمل والرد التلقائي، وطريقة القفل بعد انتهاء الاشتراك
// ملف المدرب التعريفي (يكتبه المدرب، ويشوفه المشترك من رأس المحادثة)
const PROFILE_DEFAULT = { title: 'مدرب لياقة بدنية', bio: '', instagram: '' };
coach.get('/profile', async (c) => c.json({ ...PROFILE_DEFAULT, ...((await getSetting(c.env, 'coachProfile', {})) || {}) }));
coach.put('/profile', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const next = { title: clip(b.title, 60) || PROFILE_DEFAULT.title, bio: clip(b.bio, 1500), instagram: clip(String(b.instagram || '').replace(/^@/, ''), 40) };
  await setSetting(c.env, 'coachProfile', next);
  return c.json(next);
});
coach.get('/settings', async (c) => c.json(await getSetting(c.env, 'app', DEFAULT_SETTINGS)));
coach.put('/settings', async (c) => {
  const b = await c.req.json().catch(() => ({}));
  const cur = await getSetting(c.env, 'app', DEFAULT_SETTINGS);
  const next = { ...DEFAULT_SETTINGS, ...cur };
  if (['readonly', 'lock'].includes(b.lockMode)) next.lockMode = b.lockMode;
  if (['on', 'off'].includes(b.memberCalls)) next.memberCalls = b.memberCalls;
  if (typeof b.saveMedia === 'boolean') next.saveMedia = b.saveMedia;
  if (b.workHours && typeof b.workHours === 'object') {
    const w = b.workHours;
    next.workHours = {
      enabled: !!w.enabled,
      from: Number.isInteger(w.from) && w.from >= 0 && w.from < 1440 ? w.from : next.workHours.from,
      to: Number.isInteger(w.to) && w.to >= 0 && w.to < 1440 ? w.to : next.workHours.to,
      message: clip(w.message, 500) || next.workHours.message
    };
  }
  await setSetting(c.env, 'app', next);
  if (b.memberCalls !== undefined || b.saveMedia !== undefined) {
    c.executionCtx.waitUntil((async () => {
      const { results } = await c.env.DB.prepare(`SELECT id FROM users WHERE role = 'member' AND deleted_at IS NULL`).all();
      await Promise.all(results.map((r) => hubPush(c.env, r.id, { type: 'permissions' })));
    })());
  }
  return c.json(next);
});

// الإحصائيات
coach.get('/stats', async (c) => {
  const t = now();
  const since = t - 30 * DAY;
  const { results: subs } = await c.env.DB.prepare(
    `SELECT s.* FROM subscriptions s JOIN users u ON u.id = s.user_id WHERE u.deleted_at IS NULL`
  ).all();
  const activeAt = (ts) => new Set(subs.filter((s) => s.starts_at <= ts && s.ends_at > ts && !(s.paused_at && s.paused_at <= ts)).map((s) => s.user_id)).size;
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(t);
    const point = i === 0 ? t : Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i + 1, 1) - 1;
    months.push({ at: point, active: activeAt(point) });
  }
  // نسبة التجديد: من انتهى اشتراكه آخر 90 يوم، كم واحد عنده اشتراك بعده
  const ended = subs.filter((s) => s.ends_at <= t && s.ends_at > t - 90 * DAY);
  const renewed = ended.filter((s) => subs.some((x) => x.user_id === s.user_id && x.starts_at >= s.ends_at - DAY && x.id !== s.id));
  const msg = await c.env.DB.prepare(`SELECT count(*) AS total, sum(kind = 'audio') AS audio FROM messages WHERE created_at > ? AND kind != 'system'`).bind(since).first();
  const calls = await c.env.DB.prepare(`SELECT count(*) AS n, sum(ended_at - answered_at) AS ms FROM calls WHERE status = 'ended' AND created_at > ?`).bind(since).first();
  // متوسط وقت الرد: أول رد من المدرب بعد رسالة المشترك
  const resp = await c.env.DB.prepare(
    `WITH ordered AS (
       SELECT member_id, sender_id, created_at, LAG(sender_id) OVER (PARTITION BY member_id ORDER BY created_at) AS prev_sender,
              LAG(created_at) OVER (PARTITION BY member_id ORDER BY created_at) AS prev_at
       FROM messages WHERE created_at > ? AND kind != 'system')
     SELECT avg(created_at - prev_at) AS avg_ms, count(*) AS n FROM ordered
     WHERE sender_id = ? AND prev_sender IS NOT NULL AND prev_sender != ?`
  ).bind(since, COACH_ID, COACH_ID).first();
  return c.json({
    active: activeAt(t),
    months,
    renewal: { ended: ended.length, renewed: renewed.length, rate: ended.length ? Math.round((renewed.length / ended.length) * 100) : null },
    messages: { total: msg.total || 0, audio: msg.audio || 0 },
    calls: { count: calls.n || 0, minutes: Math.round((calls.ms || 0) / 60000) },
    avgResponseMinutes: resp && resp.n ? Math.round(resp.avg_ms / 60000) : null
  });
});

const plus = { auth, err, msgOut, callOut, finishCall, canMemberWrite, avatarUrl, readPrivacy, memberOr404, DEFAULT_SETTINGS };
registerChatPlus(app, coach, plus);
registerFeatures(app, coach, { auth, err, origin, msgOut, createMessage, memberOr404, latestSub, subsByUser, canMemberWrite, avatarUrl, callOut, notifyMessage, DEFAULT_SETTINGS });

app.route('/coach', coach);
registerPlatform(app, { auth, err, origin, optionalUser, publicUser });
registerAdmin(app, { publicUser, origin, sessionsOf, members: { addMember, editMember, subscriptionAction, reInvite, deleteMember, latestSub } });
registerForum(app, { auth, err, origin });

app.notFound((c) => err(c, 404, 'not_found', 'غير موجود'));
app.onError((e, c) => {
  console.error(e);
  return err(c, 500, 'server_error', 'حدث خطأ في الخادم، حاول مرة أخرى');
});

export default {
  fetch: app.fetch,
  async scheduled(event, env, ctx) {
    ctx.waitUntil(ensureSchema(env).then(() => Promise.all([runCron(env), runFeatureCron(env, { finishCall, callOut }), runBadgeExpiry(env), runForumCleanup(env)])));
  }
};
