// المرحلة الثالثة (جهة التطبيق): الميزات المخفية، الحظر والطعون، الشارات، الدعم المباشر، شاشة التحديث، صفحة المؤسس
import { COACH_ID, DAY, now, newId, newToken, sha256, clip, getSetting, setSetting, rateLimit, signMedia, subStatus } from './lib.js';
import { madarConfig, classify, autoAnswer } from './madar.js';
import { sendPush, hubPush } from './notify.js';

// ---------- الميزات ----------
// scope: member = تنخفي عن المشتركين بس ، all = تنخفي عن الكل (حتى المدرب)
export const FEATURES = [
  { key: 'calls', label: 'المكالمات', scope: 'member' },
  { key: 'voice', label: 'الرسائل الصوتية', scope: 'member' },
  { key: 'media', label: 'إرسال الصور والفيديو', scope: 'member' },
  { key: 'files', label: 'إرسال الملفات', scope: 'member' },
  { key: 'stickers', label: 'الملصقات', scope: 'member' },
  { key: 'appointments', label: 'حجز موعد مكالمة', scope: 'member' },
  { key: 'library', label: 'مكتبة التمارين', scope: 'member' },
  { key: 'progress', label: 'تقدّمي', scope: 'member' },
  { key: 'schedule', label: 'جدولي', scope: 'member' },
  { key: 'badgeRequests', label: 'طلب التوثيق', scope: 'member' },
  { key: 'support', label: 'الدعم المباشر', scope: 'all' },
  { key: 'forum', label: 'المنتدى', scope: 'all', defaultHidden: true },
  { key: 'stories', label: 'القصص', scope: 'all', defaultHidden: true },
  { key: 'reels', label: 'الفيديوهات السريعة', scope: 'all', defaultHidden: true }
];
export const FEATURE_KEYS = FEATURES.map((f) => f.key);

export async function globalFeatures(env) {
  const saved = (await getSetting(env, 'features', {})) || {};
  const out = {};
  for (const f of FEATURES) {
    const s = saved[f.key] || {};
    const hidden = s.hidden === undefined ? !!f.defaultHidden : !!s.hidden;
    const expired = s.until && s.until < now();
    // early: حسابات مختارة تشوف الميزة حتى لو مخفية عن الكل (وصول مبكر للتجربة)
    out[f.key] = { hidden: hidden && !expired, until: s.until || null, reason: s.reason || '', label: f.label, scope: f.scope, early: Array.isArray(s.early) ? s.early : [] };
  }
  return out;
}

// الميزات الفعلية لمستخدم: { calls: { on: true }, forum: { on: false, reason, until, blocked } }
export async function featuresFor(env, user) {
  const g = await globalFeatures(env);
  const out = {};
  for (const f of FEATURES) {
    const gf = g[f.key];
    const applies = f.scope === 'all' || (user && user.role === 'member') || !user;
    if (gf.hidden && user && user.id && gf.early.includes(user.id)) out[f.key] = { on: true, early: true };
    else out[f.key] = gf.hidden && applies ? { on: false, hidden: true } : { on: true };
  }
  if (user && user.id) {
    const { results } = await env.DB.prepare('SELECT feature, until, reason FROM feature_blocks WHERE user_id = ? AND (until IS NULL OR until > ?)').bind(user.id, now()).all();
    for (const b of results) {
      if (out[b.feature] && out[b.feature].on) out[b.feature] = { on: false, blocked: true, reason: b.reason || '', until: b.until || null };
    }
  }
  return out;
}
export async function featureOn(env, user, key) {
  const f = await featuresFor(env, user);
  return !f[key] || f[key].on;
}

// ---------- الحظر ----------
export function activeBan(u, t = now()) {
  if (!u || !u.ban_scope) return null;
  if (u.ban_until && u.ban_until <= t) return null;
  return { scope: u.ban_scope, reason: u.ban_reason || '', until: u.ban_until || null, at: u.banned_at || null };
}
// المسارات اللي يقدر يوصلها المحظور (حتى يشوف السبب ويقدّم طعن أو يكلم الدعم)
export const BAN_ALLOWED = [/^\/me$/, /^\/me\/ban$/, /^\/appeals$/, /^\/auth\/logout$/, /^\/support(\/|$)/, /^\/app\/config$/, /^\/push-token$/, /^\/founder$/];

// ---------- الشارات ----------
export const BADGES = [
  { type: 'founder', label: 'المؤسس والمالك', en: 'ORVEX FOUNDER', color: '#0B0C0E', ownerOnly: true, rank: 0, desc: 'مؤسس منصة أورفيكس ومالكها، المنصة المالكة لعراق فيت' },
  { type: 'official', label: 'الحساب الرسمي', en: 'Official', color: '#475569', manual: true, rank: 1, desc: 'حساب رسمي تابع لمنصة عراق فيت' },
  { type: 'verified', label: 'شارة التحقق', en: 'Verified', color: '#1D9BF0', rank: 2, desc: 'حساب حقيقي تم التحقق منه' },
  { type: 'professional', label: 'الاعتماد المهني', en: 'Certified pro', color: '#0D9488', rank: 3, desc: 'مدرب أو مختص معتمد مهنياً' },
  { type: 'expert', label: 'خبير لياقة', en: 'Fitness expert', color: '#EA580C', rank: 4, desc: 'شخص لديه مؤهلات أو خبرة مهنية تم التحقق منها' },
  { type: 'athlete', label: 'رياضي معتمد', en: 'Certified athlete', color: '#16A34A', rank: 5, desc: 'تم التحقق من مشاركاته أو إنجازاته الرياضية' },
  { type: 'vip', label: 'عضو VIP', en: 'VIP', color: '#9333EA', rank: 6, desc: 'عضوية مميزة تمنحها الإدارة وفق شروط VIP' }
];
export const BADGE_MAP = Object.fromEntries(BADGES.map((b) => [b.type, b]));
export const REQUESTABLE = BADGES.filter((b) => !b.ownerOnly && !b.manual).map((b) => b.type);
export const REJECT_COOLDOWN = 30 * DAY;

export function badgeOut(b) {
  const def = BADGE_MAP[b.type] || {};
  return { id: b.id, type: b.type, label: def.label, color: def.color, status: b.status, showChat: !!b.show_chat, showForum: !!b.show_forum, grantedAt: b.granted_at, expiresAt: b.expires_at, note: b.note || '' };
}
// الشارات الفعّالة لمجموعة مستخدمين: Map(userId => [badge...]) مرتبة من الأهم
export async function badgeMap(env, ids, where = 'chat') {
  const map = new Map();
  const list = [...new Set(ids)].filter(Boolean);
  if (!list.length) return map;
  const col = where === 'forum' ? 'show_forum' : where === 'all' ? '1' : 'show_chat';
  const t = now();
  for (let i = 0; i < list.length; i += 90) {
    const part = list.slice(i, i + 90);
    const { results } = await env.DB.prepare(`SELECT * FROM badges WHERE status = 'active' AND (expires_at IS NULL OR expires_at > ?) AND ${col} = 1 AND user_id IN (${part.map(() => '?').join(',')})`).bind(t, ...part).all();
    for (const b of results) { if (!map.has(b.user_id)) map.set(b.user_id, []); map.get(b.user_id).push(badgeOut(b)); }
  }
  for (const arr of map.values()) arr.sort((a, b) => (BADGE_MAP[a.type]?.rank ?? 9) - (BADGE_MAP[b.type]?.rank ?? 9));
  return map;
}
export async function badgesOf(env, userId, where = 'chat') {
  return (await badgeMap(env, [userId], where)).get(userId) || [];
}

// ---------- الإحصاء: البلد والمنصة وإصدار التطبيق ----------
export function clientInfo(c) {
  const cf = c.req.raw.cf || {};
  // x-test-country للفحص المحلي بس (ALLOW_TEST_HEADERS ما ينضاف بالسيرفر الحقيقي)
  const test = c.env.ALLOW_TEST_HEADERS && /^[A-Z]{2}$/.test(c.req.header('x-test-country') || '') ? c.req.header('x-test-country') : null;
  const country = test || (/^[A-Z]{2}$/.test(String(cf.country || '')) ? cf.country : null);
  const platform = ['ios', 'android', 'web'].includes(c.req.header('x-app-platform')) ? c.req.header('x-app-platform') : null;
  const version = /^\d+\.\d+(\.\d+)?$/.test(c.req.header('x-app-version') || '') ? c.req.header('x-app-version') : null;
  return { country, platform, version };
}
export async function touchClient(c, u) {
  const { country, platform, version } = clientInfo(c);
  if ((country && country !== u.country) || (platform && platform !== u.platform) || (version && version !== u.app_version)) {
    const p = c.env.DB.prepare('UPDATE users SET country = COALESCE(?, country), platform = COALESCE(?, platform), app_version = COALESCE(?, app_version) WHERE id = ?').bind(country, platform, version, u.id).run().catch(() => {});
    try { c.executionCtx.waitUntil(p); } catch { await p; }
  }
}

// ---------- شاشة التحديث ----------
export const UPDATE_DEFAULT = { version: '', notes: '', title: 'تحديث جديد', imageKey: null, showTo: 'none', forceFor: 'none', iosUrl: '', androidUrl: '', publishedAt: null };
function audienceHas(aud, role) {
  if (aud === 'all') return true;
  if (aud === 'members') return role !== 'coach';
  if (aud === 'coach') return role === 'coach';
  return false;
}
export async function updateFor(env, origin, role) {
  const u = { ...UPDATE_DEFAULT, ...((await getSetting(env, 'app_update', {})) || {}) };
  if (!u.version || !audienceHas(u.showTo, role) && !audienceHas(u.forceFor, role)) return null;
  return {
    version: u.version, title: u.title || 'تحديث جديد', notes: u.notes || '',
    imageUrl: u.imageKey ? await signMedia(env, origin, u.imageKey, 30 * DAY) : null,
    forced: audienceHas(u.forceFor, role), iosUrl: u.iosUrl || '', androidUrl: u.androidUrl || '', publishedAt: u.publishedAt
  };
}

// ---------- الإعلان: شريط أعلى التطبيق أو نافذة تطلع مرة وحدة ----------
export const ANNOUNCE_DEFAULT = { id: '', active: false, style: 'window', title: '', body: '', imageKey: null, buttonLabel: '', buttonUrl: '', audience: 'all', startsAt: null, endsAt: null };
export async function announcementFor(env, origin, role) {
  if (role === 'visitor') return null;
  const a = { ...ANNOUNCE_DEFAULT, ...((await getSetting(env, 'announcement', {})) || {}) };
  const t = Date.now();
  if (!a.active || !a.id || !a.title || !audienceHas(a.audience, role)) return null;
  if ((a.startsAt && t < a.startsAt) || (a.endsAt && t > a.endsAt)) return null;
  return {
    id: a.id, style: a.style, title: a.title, body: a.body,
    imageUrl: a.imageKey ? await signMedia(env, origin, a.imageKey, 30 * DAY) : null,
    button: a.buttonLabel && a.buttonUrl ? { label: a.buttonLabel, url: a.buttonUrl } : null
  };
}

// ---------- صفحة المؤسس ----------
// ملف المؤسس: أورفيكس هي المالكة لعراق فيت، وكل نص وكل قسم قابل للتعديل والإخفاء من اللوحة
const OLD_TAGLINE = 'مؤسس منصة عراق فيت ومالكها';
export const FOUNDER_DEFAULT = {
  name: 'ياسين محمد', title: 'المؤسس والمالك', tagline: 'مؤسس منصة أورفيكس ومالكها', kicker: 'ORVEX FOUNDER', bio: '', foundedAt: '2026-12-01',
  achievements: [], avatarKey: null,
  // المنصات والمواقع والتطبيقات اللي يملكها
  ventures: [
    { name: 'أورفيكس', kind: 'company', desc: 'شركة برمجة وتطوير مواقع وتطبيقات، والمنصة المالكة لعراق فيت', url: 'https://orvexhq.cc', hidden: false },
    { name: 'عراق فيت', kind: 'app', desc: 'تطبيق المتابعة بين المدرب ومشتركيه', url: 'https://iraqfit.com', hidden: false },
    { name: 'yaseen.cc', kind: 'site', desc: 'معرض الأعمال', url: 'https://yaseen.cc', hidden: false }
  ],
  // أقسام حرة يضيفها المالك (موسوعة عن حسابه)
  sections: [],
  show: { bio: true, achievements: true, founded: true, stats: true, ventures: true, sections: true }
};
export const VENTURE_KINDS = { company: 'شركة', platform: 'منصة', site: 'موقع', app: 'تطبيق' };
export async function founderConfig(env) {
  const saved = (await getSetting(env, 'founder', {})) || {};
  const f = { ...FOUNDER_DEFAULT, ...saved };
  if (f.tagline === OLD_TAGLINE) f.tagline = FOUNDER_DEFAULT.tagline;
  if (!Array.isArray(saved.ventures)) f.ventures = FOUNDER_DEFAULT.ventures;
  f.show = { ...FOUNDER_DEFAULT.show, ...(f.show || {}) };
  return f;
}
export async function founderOut(env, origin) {
  const f = await founderConfig(env);
  const out = { name: f.name, title: f.title, tagline: f.tagline, kicker: f.kicker || '', avatarUrl: f.avatarKey ? await signMedia(env, origin, f.avatarKey, 30 * DAY) : null, badge: { type: 'founder', label: BADGE_MAP.founder.label, en: BADGE_MAP.founder.en } };
  if (f.show.ventures) out.ventures = (f.ventures || []).filter((v) => !v.hidden).map((v) => ({ name: v.name, kind: v.kind, kindLabel: VENTURE_KINDS[v.kind] || '', desc: v.desc || '', url: v.url || null }));
  if (f.show.sections) out.sections = (f.sections || []).filter((x) => !x.hidden).map((x) => ({ title: x.title, body: x.body }));
  if (f.show.bio) out.bio = f.bio;
  if (f.show.founded) out.foundedAt = f.foundedAt;
  if (f.show.achievements) out.achievements = (f.achievements || []).slice(0, 20);
  if (f.show.stats) {
    const m = await env.DB.prepare(`SELECT count(*) AS n FROM users WHERE role = 'member' AND deleted_at IS NULL`).first();
    const msgs = await env.DB.prepare('SELECT count(*) AS n FROM messages WHERE deleted_at IS NULL').first();
    out.stats = { members: m.n, messages: msgs.n };
  }
  return out;
}

// ---------- الدعم المباشر ----------
const SUPPORT_MEDIA = { 'image/jpeg': 'image', 'image/png': 'image', 'image/webp': 'image', 'image/heic': 'image', 'video/mp4': 'video', 'video/quicktime': 'video', 'audio/mp4': 'audio', 'audio/m4a': 'audio', 'audio/x-m4a': 'audio', 'audio/aac': 'audio', 'audio/mpeg': 'audio', 'audio/webm': 'audio', 'application/pdf': 'file' };
export const SUPPORT_MAX = 25 * 1024 * 1024;
export { SUPPORT_MEDIA };

// صاحب الرد: اسم المشرف وصورته، أو «فريق الدعم» إذا مخفي، والمالك يطلع بشارة المؤسس
export async function agentOut(env, origin, staff) {
  if (!staff) return null;
  if (staff.hidden) return { name: staff.alias || 'فريق الدعم', hidden: true };
  if (staff.kind === 'owner') {
    const f = await founderOut(env, origin);
    return { name: f.name, title: f.title, avatarUrl: f.avatarUrl, founder: true };
  }
  return { name: staff.name, title: 'فريق الدعم', avatarUrl: staff.avatar_key ? await signMedia(env, origin, staff.avatar_key, 30 * DAY) : null };
}
export async function supportMsgOut(env, origin, m, staffById) {
  const out = { id: m.id, fromStaff: !!m.from_staff, kind: m.kind, body: m.body, createdAt: m.created_at };
  if (m.media_key) {
    out.mediaUrl = await signMedia(env, origin, m.media_key);
    try { out.media = JSON.parse(m.media_meta || '{}'); } catch { out.media = {}; }
  }
  if (m.from_staff && staffById && m.staff_id) out.agent = await agentOut(env, origin, staffById.get(m.staff_id));
  else if (m.kind === 'madar') out.agent = { name: 'مدار', title: 'المساعد الذكي', madar: true, hidden: true };
  else if (m.from_staff) out.agent = { name: 'فريق الدعم', hidden: true };
  return out;
}
export async function staffMap(env, ids) {
  const list = [...new Set(ids)].filter(Boolean);
  const map = new Map();
  if (!list.length) return map;
  const { results } = await env.DB.prepare(`SELECT * FROM staff WHERE id IN (${list.map(() => '?').join(',')})`).bind(...list).all();
  for (const s of results) map.set(s.id, s);
  return map;
}

// يسجّل كل مسارات التطبيق للمرحلة الثالثة
export function registerPlatform(app, h) {
  const { auth, err, origin, optionalUser, publicUser } = h;

  // إعدادات عامة للتطبيق: تشتغل حتى قبل تسجيل الدخول (شاشة التحديث، الدعم، الميزات)
  app.get('/app/config', async (c) => {
    const u = await optionalUser(c);
    const role = u ? u.role : 'visitor';
    return c.json({
      update: await updateFor(c.env, origin(c), role),
      announcement: await announcementFor(c.env, origin(c), role),
      features: await featuresFor(c.env, u || null),
      ban: u ? activeBan(u) : null
    });
  });

  // ---------- الحظر والطعون ----------
  app.get('/me/ban', auth(), async (c) => {
    const u = c.get('user');
    const ban = activeBan(u);
    const last = await c.env.DB.prepare('SELECT * FROM appeals WHERE user_id = ? ORDER BY created_at DESC LIMIT 1').bind(u.id).first();
    return c.json({ ban, appeal: last ? { id: last.id, status: last.status, text: last.text, reply: last.reply, createdAt: last.created_at, decidedAt: last.decided_at } : null });
  });
  app.post('/appeals', auth(), async (c) => {
    const u = c.get('user');
    if (!activeBan(u)) return err(c, 400, 'not_banned', 'حسابك غير محظور');
    const b = await c.req.json().catch(() => ({}));
    const text = clip(b.text, 1500);
    if (text.length < 10) return err(c, 400, 'too_short', 'اكتب سبب الطعن بشكل أوضح');
    const pending = await c.env.DB.prepare(`SELECT id FROM appeals WHERE user_id = ? AND status = 'pending'`).bind(u.id).first();
    if (pending) return err(c, 409, 'pending', 'لديك طعن قيد المراجعة');
    const t = now();
    const id = newId();
    await c.env.DB.prepare('INSERT INTO appeals (id, user_id, text, created_at) VALUES (?, ?, ?, ?)').bind(id, u.id, text, t).run();
    return c.json({ id, status: 'pending', text, createdAt: t }, 201);
  });

  // ---------- الملف: الجنس (اختياري للإحصائيات) ----------
  app.patch('/me/profile', auth(), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    if (b.gender !== undefined) {
      const g = b.gender === 'm' || b.gender === 'f' ? b.gender : b.gender === 'skip' ? 'x' : null;
      await c.env.DB.prepare('UPDATE users SET gender = ? WHERE id = ?').bind(g, c.get('user').id).run();
    }
    return c.json(await publicUser(c.env, c.get('user').id));
  });

  // ---------- الشارات ----------
  app.get('/badges', auth(), async (c) => {
    const u = c.get('user');
    const { results } = await c.env.DB.prepare(`SELECT * FROM badges WHERE user_id = ? AND status != 'revoked' ORDER BY granted_at DESC`).bind(u.id).all();
    const reqs = (await c.env.DB.prepare('SELECT * FROM badge_requests WHERE user_id = ? ORDER BY created_at DESC LIMIT 20').bind(u.id).all()).results;
    const t = now();
    const types = BADGES.map((b) => {
      const lastRej = reqs.find((r) => r.type === b.type && r.status === 'rejected');
      return {
        type: b.type, label: b.label, color: b.color, desc: b.desc,
        requestable: REQUESTABLE.includes(b.type),
        pending: reqs.some((r) => r.type === b.type && r.status === 'pending'),
        retryAt: lastRej && lastRej.decided_at + REJECT_COOLDOWN > t ? lastRej.decided_at + REJECT_COOLDOWN : null
      };
    });
    return c.json({
      badges: results.map((b) => ({ ...badgeOut(b), expired: !!(b.expires_at && b.expires_at <= t) })),
      requests: reqs.map((r) => ({ id: r.id, type: r.type, status: r.status, reason: r.reason, createdAt: r.created_at, decidedAt: r.decided_at })),
      types
    });
  });
  app.post('/badges/requests', auth('member'), async (c) => {
    const u = c.get('user');
    if (!(await featureOn(c.env, u, 'badgeRequests'))) return err(c, 403, 'feature_off', 'طلب التوثيق غير متاح حالياً');
    const b = await c.req.json().catch(() => ({}));
    const type = String(b.type || '');
    if (!REQUESTABLE.includes(type)) return err(c, 400, 'bad_type', 'لا يمكن طلب هذه الشارة، إذ تمنحها الإدارة فقط');
    const phone = clip(b.phone, 30).replace(/[^\d+]/g, '');
    const email = clip(b.email, 120).toLowerCase();
    if (phone.length < 8) return err(c, 400, 'bad_phone', 'أدخل رقم هاتف صحيحاً');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err(c, 400, 'bad_email', 'أدخل بريداً إلكترونياً صحيحاً');
    if (!b.agree) return err(c, 400, 'agree', 'يجب الموافقة على شروط الالتزام');
    const t = now();
    const pending = await c.env.DB.prepare(`SELECT id FROM badge_requests WHERE user_id = ? AND type = ? AND status = 'pending'`).bind(u.id, type).first();
    if (pending) return err(c, 409, 'pending', 'طلبك قيد المراجعة');
    const rej = await c.env.DB.prepare(`SELECT decided_at FROM badge_requests WHERE user_id = ? AND type = ? AND status = 'rejected' ORDER BY decided_at DESC LIMIT 1`).bind(u.id, type).first();
    if (rej && rej.decided_at + REJECT_COOLDOWN > t) return c.json({ error: 'cooldown', message: 'رُفض طلبك مؤخراً، ويمكنك إعادة الطلب بعد انتهاء المدة', retryAt: rej.decided_at + REJECT_COOLDOWN }, 429);
    const has = await c.env.DB.prepare(`SELECT id FROM badges WHERE user_id = ? AND type = ? AND status = 'active' AND (expires_at IS NULL OR expires_at > ?)`).bind(u.id, type, t).first();
    if (has) return err(c, 409, 'has_badge', 'لديك هذه الشارة');
    // فحوصات تلقائية تساعد الإدارة بالقرار: عمر الحساب والاشتراك والتفاعل
    const sub = (await c.env.DB.prepare('SELECT * FROM subscriptions WHERE user_id = ? ORDER BY ends_at DESC LIMIT 1').bind(u.id).first());
    const msgs = await c.env.DB.prepare('SELECT count(*) AS n FROM messages WHERE sender_id = ? AND deleted_at IS NULL').bind(u.id).first();
    const chk = await c.env.DB.prepare('SELECT count(*) AS n FROM checkins WHERE member_id = ?').bind(u.id).first();
    const checks = { accountDays: Math.floor((t - u.created_at) / DAY), activeSub: !!sub && subStatus(sub, t).state === 'active', messages: msgs.n, checkins: chk.n };
    const id = newId();
    await c.env.DB.prepare('INSERT INTO badge_requests (id, user_id, type, phone, email, note, checks, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, u.id, type, phone, email, clip(b.note, 600), JSON.stringify(checks), t).run();
    return c.json({ id, type, status: 'pending', createdAt: t }, 201);
  });

  // ---------- صفحة المؤسس ----------
  app.get('/founder', async (c) => c.json(await founderOut(c.env, origin(c))));

  // ---------- الدعم المباشر ----------
  // الزائر: رمز خاص يحفظه التطبيق (x-support-token) ، والمشترك أو المدرب: جلسته العادية
  async function supportActor(c) {
    const u = await optionalUser(c);
    if (u) return { user: u };
    const tok = c.req.header('x-support-token') || '';
    if (tok.length >= 20) {
      const th = await c.env.DB.prepare('SELECT * FROM support_threads WHERE visitor_hash = ? ORDER BY created_at DESC LIMIT 1').bind(await sha256('sv:' + tok)).first();
      if (th) return { visitor: th };
    }
    return null;
  }
  async function currentThread(env, actor) {
    if (actor.visitor) return actor.visitor;
    return env.DB.prepare('SELECT * FROM support_threads WHERE user_id = ? ORDER BY created_at DESC LIMIT 1').bind(actor.user.id).first();
  }
  async function threadOut(c, th) {
    const agentRow = th.agent_id ? await c.env.DB.prepare('SELECT * FROM staff WHERE id = ?').bind(th.agent_id).first() : null;
    return { id: th.id, status: th.status, agent: await agentOut(c.env, origin(c), agentRow), lastMessageAt: th.last_message_at, staffReadAt: th.staff_read_at, createdAt: th.created_at, visitorName: th.visitor_name || null };
  }

  app.post('/support/start', async (c) => {
    if (!(await rateLimit(c.env, 'support-start:' + (await sha256('iqf:' + (c.req.header('cf-connecting-ip') || 'local'))).slice(0, 16), 10, 3600000))) return err(c, 429, 'rate_limited', 'محاولات كثيرة، انتظر قليلاً');
    const u = await optionalUser(c);
    if (!(await featureOn(c.env, u, 'support'))) return err(c, 403, 'feature_off', 'الدعم غير متاح حالياً');
    const b = await c.req.json().catch(() => ({}));
    const t = now();
    const { country } = clientInfo(c);
    const device = clip(b.device, 80) || null;
    if (u) {
      const open = await c.env.DB.prepare(`SELECT * FROM support_threads WHERE user_id = ? AND status = 'open' ORDER BY created_at DESC LIMIT 1`).bind(u.id).first();
      if (open) return c.json({ thread: await threadOut(c, open) });
      const id = newId();
      await c.env.DB.prepare('INSERT INTO support_threads (id, user_id, device, country, last_message_at, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, u.id, device, country, t, t).run();
      return c.json({ thread: await threadOut(c, await c.env.DB.prepare('SELECT * FROM support_threads WHERE id = ?').bind(id).first()) }, 201);
    }
    const name = clip(b.name, 40);
    if (name.length < 2) return err(c, 400, 'name', 'اكتب اسمك');
    const token = newToken();
    const id = newId();
    await c.env.DB.prepare('INSERT INTO support_threads (id, visitor_name, visitor_hash, device, country, last_message_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, name, await sha256('sv:' + token), device, country, t, t).run();
    return c.json({ token, thread: await threadOut(c, await c.env.DB.prepare('SELECT * FROM support_threads WHERE id = ?').bind(id).first()) }, 201);
  });

  app.get('/support/thread', async (c) => {
    const actor = await supportActor(c);
    if (!actor) return c.json({ thread: null, messages: [] });
    const th = await currentThread(c.env, actor);
    if (!th) return c.json({ thread: null, messages: [] });
    const after = Number(c.req.query('after')) || 0;
    const { results } = await c.env.DB.prepare(after
      ? 'SELECT * FROM support_messages WHERE thread_id = ? AND created_at > ? ORDER BY created_at ASC LIMIT 200'
      : 'SELECT * FROM (SELECT * FROM support_messages WHERE thread_id = ? AND created_at > ? ORDER BY created_at DESC LIMIT 200) ORDER BY created_at ASC').bind(th.id, after).all();
    const sm = await staffMap(c.env, results.map((m) => m.staff_id));
    const messages = [];
    for (const m of results) messages.push(await supportMsgOut(c.env, origin(c), m, sm));
    if (results.some((m) => m.from_staff)) await c.env.DB.prepare('UPDATE support_threads SET user_read_at = ? WHERE id = ?').bind(now(), th.id).run();
    return c.json({ thread: await threadOut(c, th), messages });
  });

  app.post('/support/messages', async (c) => {
    const actor = await supportActor(c);
    if (!actor) return err(c, 401, 'no_thread', 'ابدأ محادثة الدعم أولاً');
    const th = await currentThread(c.env, actor);
    if (!th) return err(c, 404, 'no_thread', 'ابدأ محادثة الدعم أولاً');
    if (th.status !== 'open') return err(c, 409, 'closed', 'هذه المحادثة مغلقة، افتح محادثة جديدة');
    if (!(await rateLimit(c.env, 'support-msg:' + th.id, 40, 60000))) return err(c, 429, 'rate_limited', 'رسائل كثيرة، انتظر قليلاً');
    const b = await c.req.json().catch(() => ({}));
    let kind = 'text', body = clip(b.body, 3000), mediaKey = null, meta = null;
    if (b.mediaKey) {
      const key = String(b.mediaKey);
      if (!key.startsWith(`s/${th.id}/`)) return err(c, 400, 'bad_media', 'الملف غير موجود');
      const head = await c.env.MEDIA.head(key);
      if (!head) return err(c, 400, 'bad_media', 'الملف غير موجود، ارفعه من جديد');
      const ct = head.httpMetadata?.contentType || '';
      kind = SUPPORT_MEDIA[ct] || 'file';
      mediaKey = key;
      meta = JSON.stringify({ type: ct, size: head.size, name: clip(b.name, 120) || undefined, duration: Number(b.duration) || undefined, width: Number(b.width) || undefined, height: Number(b.height) || undefined });
      body = kind === 'file' ? clip(b.name, 120) : body;
    } else if (!body) return err(c, 400, 'empty', 'الرسالة فارغة');
    const t = now();
    const id = newId();
    const pv = kind === 'text' ? clip(body, 120) : kind === 'image' ? 'صورة' : kind === 'video' ? 'فيديو' : kind === 'audio' ? 'رسالة صوتية' : 'ملف';
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO support_messages (id, thread_id, from_staff, kind, body, media_key, media_meta, created_at) VALUES (?, ?, 0, ?, ?, ?, ?, ?)').bind(id, th.id, kind, body, mediaKey, meta, t),
      c.env.DB.prepare('UPDATE support_threads SET last_message_at = ?, last_preview = ?, user_read_at = ? WHERE id = ?').bind(t, pv, t, th.id)
    ]);
    const out = await supportMsgOut(c.env, origin(c), { id, thread_id: th.id, from_staff: 0, kind, body, media_key: mediaKey, media_meta: meta, created_at: t });
    const mcfg = await madarConfig(c.env);
    // مدار يصنّف المحادثة بالخلفية (أول رسالة، أو إذا ما انصنّفت بعد)
    if (mcfg.enabled && !th.ai_category) {
      const job = (async () => {
        const msgs = (await c.env.DB.prepare('SELECT * FROM support_messages WHERE thread_id = ? ORDER BY created_at DESC LIMIT 8').bind(th.id).all()).results.reverse();
        const r = await classify(c.env, msgs);
        if (r) await c.env.DB.prepare('UPDATE support_threads SET ai_category = ?, ai_urgent = ?, ai_lang = ? WHERE id = ?').bind(r.category, r.urgent ? 1 : 0, r.lang, th.id).run();
      })().catch(() => {});
      try { c.executionCtx.waitUntil(job); } catch { await job; }
    }
    // جواب فوري من دليل التطبيق، بس قبل ما يدخل أحد من الفريق وإذا المستخدم ما طلب إنسان
    if (kind === 'text' && mcfg.enabled && mcfg.autoAnswer && !th.agent_id && !th.needs_human) {
      const msgs = (await c.env.DB.prepare('SELECT * FROM support_messages WHERE thread_id = ? ORDER BY created_at DESC LIMIT 6').bind(th.id).all()).results.reverse();
      const answer = await autoAnswer(c.env, msgs, mcfg.guide);
      if (answer) {
        const mid = newId();
        const at = t + 1;
        await c.env.DB.batch([
          c.env.DB.prepare(`INSERT INTO support_messages (id, thread_id, from_staff, staff_id, kind, body, created_at) VALUES (?, ?, 1, NULL, 'madar', ?, ?)`).bind(mid, th.id, answer, at),
          c.env.DB.prepare('UPDATE support_threads SET last_message_at = ? WHERE id = ?').bind(at, th.id)
        ]);
        const msg = await supportMsgOut(c.env, origin(c), { id: mid, thread_id: th.id, from_staff: 1, kind: 'madar', body: answer, created_at: at });
        if (th.user_id) await hubPush(c.env, th.user_id, { type: 'support', message: msg });
        out.auto = msg;
        return c.json(out, 201);
      }
    }
    // رد تلقائي أول ما يكتب (ومرة كل 6 ساعات إذا ماكو رد من الفريق) + إشعار
    const auto = await supportAutoReply(c, th, t);
    if (auto) out.auto = auto;
    return c.json(out, 201);
  });

  // المستخدم يطلب إنسان بدل مدار: نوقف الأجوبة الآلية لهالمحادثة ونرسل الرد التلقائي العادي
  app.post('/support/human', async (c) => {
    const actor = await supportActor(c);
    const th = actor ? await currentThread(c.env, actor) : null;
    if (!th || th.status !== 'open') return err(c, 404, 'no_thread', 'ابدأ محادثة الدعم أولاً');
    if (th.needs_human) return c.json({ ok: true });
    const t = now();
    await c.env.DB.prepare('UPDATE support_threads SET needs_human = 1, last_message_at = ?, last_preview = ? WHERE id = ?').bind(t, 'طلب التحدّث مع الفريق', th.id).run();
    const id = newId();
    const body = 'تمام، حوّلناك لفريق الدعم. راح يرد عليك أحد أعضاء الفريق هنا بأقرب وقت.';
    await c.env.DB.prepare(`INSERT INTO support_messages (id, thread_id, from_staff, staff_id, kind, body, created_at) VALUES (?, ?, 1, NULL, 'auto', ?, ?)`).bind(id, th.id, body, t + 1).run();
    const msg = { id, fromStaff: true, kind: 'auto', body, createdAt: t + 1, agent: { name: 'فريق الدعم', hidden: true } };
    if (th.user_id) await hubPush(c.env, th.user_id, { type: 'support', message: msg });
    return c.json({ ok: true, message: msg });
  });

  app.post('/support/media', async (c) => {
    const actor = await supportActor(c);
    const th = actor ? await currentThread(c.env, actor) : null;
    if (!th || th.status !== 'open') return err(c, 404, 'no_thread', 'ابدأ محادثة الدعم أولاً');
    const ct = (c.req.header('content-type') || '').split(';')[0].trim();
    if (!SUPPORT_MEDIA[ct]) return err(c, 415, 'bad_type', 'نوع الملف غير مدعوم');
    if (!(await rateLimit(c.env, 'support-up:' + th.id, 20, 3600000))) return err(c, 429, 'rate_limited', 'ملفات كثيرة، انتظر قليلاً');
    const key = `s/${th.id}/${newId()}`;
    const obj = await c.env.MEDIA.put(key, c.req.raw.body, { httpMetadata: { contentType: ct } });
    if (!obj || obj.size > SUPPORT_MAX) { await c.env.MEDIA.delete(key); return err(c, 413, 'too_large', 'الملف كبير (الحد الأقصى 25 ميغابايت)'); }
    return c.json({ key, size: obj.size }, 201);
  });

  // الزائر يسجّل جهازه حتى يوصله إشعار من نرد عليه
  app.post('/support/push', async (c) => {
    const actor = await supportActor(c);
    if (!actor || !actor.visitor) return c.json({ ok: true });
    const b = await c.req.json().catch(() => ({}));
    const token = clip(b.token, 200);
    if (!/^(Expo|Exponent)PushToken\[.+\]$/.test(token)) return err(c, 400, 'bad_token', 'رمز إشعارات غير صالح');
    await c.env.DB.prepare('UPDATE support_threads SET visitor_push = ? WHERE id = ?').bind(token, actor.visitor.id).run();
    return c.json({ ok: true });
  });
}


// الرد التلقائي للدعم: نص قابل للتعديل من اللوحة
export const SUPPORT_DEFAULT = { autoReply: true, autoText: 'شكراً لتواصلك مع دعم عراق فيت. استلمنا رسالتك، وسيرد عليك أحد أعضاء الفريق خلال دقائق.', joinNotice: true };
async function supportAutoReply(c, th, t) {
  const cfg = { ...SUPPORT_DEFAULT, ...((await getSetting(c.env, 'support', {})) || {}) };
  if (!cfg.autoReply) return null;
  const last = await c.env.DB.prepare(`SELECT created_at, kind FROM support_messages WHERE thread_id = ? AND from_staff = 1 ORDER BY created_at DESC LIMIT 1`).bind(th.id).first();
  if (last && (last.kind !== 'auto' || t - last.created_at < 6 * 3600000)) return null;
  const id = newId();
  const at = t + 1;
  await c.env.DB.batch([
    c.env.DB.prepare(`INSERT INTO support_messages (id, thread_id, from_staff, staff_id, kind, body, created_at) VALUES (?, ?, 1, NULL, 'auto', ?, ?)`).bind(id, th.id, cfg.autoText, at),
    c.env.DB.prepare('UPDATE support_threads SET last_message_at = ? WHERE id = ?').bind(at, th.id)
  ]);
  const msg = { id, fromStaff: true, kind: 'auto', body: cfg.autoText, createdAt: at, agent: { name: 'فريق الدعم', hidden: true } };
  if (th.user_id) await hubPush(c.env, th.user_id, { type: 'support', message: msg });
  try { c.executionCtx.waitUntil(notifySupportReply(c.env, th, cfg.autoText)); } catch { await notifySupportReply(c.env, th, cfg.autoText).catch(() => {}); }
  return msg;
}

// إشعار للمستخدم أو الزائر لما الدعم يرد
export async function notifySupportReply(env, th, preview) {
  const title = 'الدعم المباشر';
  if (th.user_id) return sendPush(env, [th.user_id], { title, body: preview, tk: { title: ['الدعم المباشر'], body: [preview] }, data: { type: 'support' }, channelId: 'messages' });
  if (!th.visitor_push) return 0;
  try {
    await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json' }, body: JSON.stringify([{ to: th.visitor_push, title, body: preview, data: { type: 'support' }, sound: 'default', channelId: 'messages' }]) });
    return 1;
  } catch { return 0; }
}

export { COACH_ID };
