// لوحة التحكم (الداش بورد): دخول المالك والمشرفين، والإحصائيات، والتحكم بكل التطبيق
// المالك يدخل بالسر OWNER_PASSWORD (يضيفه صاحب الحساب بإعدادات Cloudflare)، والمشرفين ينشأون من اللوحة
import { Hono } from 'hono';
import {
  COACH_ID, DAY, BAGHDAD_OFFSET, now, newId, newToken, sha256, safeEqual, clip, getSetting, setSetting, rateLimit,
  signMedia, subStatus, pickSub, b64url, baghdadDay, dayStart
} from './lib.js';
import { hubPush, sendPush } from './notify.js';
import { computeMonitor } from './monitor.js';
import { eventsConfig, saveEventsConfig, eventStats, runDailyEvents } from './events.js';
import { AUDIENCES, audienceUsers, pushInput, createPush, pushOut } from './pushes.js';
import { madarConfig, saveMadarConfig, madarUsage, suggestReply, summarize, CATEGORIES } from './madar.js';
import { ensureFounder, deletePost, deleteStory, deleteReel, purgeForumAccount, USERNAME_RE, hashPassword as forumHash, DEFAULT_RULES, KEEP_DAYS } from './forum.js';
import {
  FEATURES, FEATURE_KEYS, globalFeatures, activeBan, BADGES, BADGE_MAP, badgeOut, badgeMap,
  UPDATE_DEFAULT, ANNOUNCE_DEFAULT, FOUNDER_DEFAULT, founderConfig, VENTURE_KINDS, founderOut, supportMsgOut, staffMap, agentOut, notifySupportReply, SUPPORT_MEDIA, SUPPORT_MAX, SUPPORT_DEFAULT
} from './platform.js';

export const OWNER_ID = 'owner';
const SESSION_DAYS = 14;
const QUOTA = 10 * 1024 * 1024 * 1024; // الخطة المجانية لـ R2
const COOKIE = 'iqf_admin';

// الصلاحيات اللي تنعطى للمشرفين (المالك عنده كلشي)
export const PERMS = [
  ['overview', 'الرئيسية والإحصائيات'],
  ['users', 'عرض المستخدمين'],
  ['users_edit', 'تعديل المشتركين واشتراكاتهم والحظر وإخفاء الميزات عن شخص'],
  ['features', 'إخفاء الميزات عن الكل'],
  ['support', 'الدعم المباشر'],
  ['badges', 'الشارات والتوثيق'],
  ['appeals', 'الطعون'],
  ['update', 'شاشة التحديث والإعلانات'],
  ['notify', 'إرسال الإشعارات'],
  ['monitor', 'شاشة المراقبة والإنذارات'],
  ['forum', 'إدارة المنتدى وومضات والبلاغات'],
  ['storage', 'عرض التخزين'],
  ['storage_delete', 'حذف الملفات'],
  ['log', 'سجل العمليات']
];
const PERM_KEYS = PERMS.map((p) => p[0]);

// ---------- كلمات السر ----------
async function pbkdf2(password, salt, iter = 20000) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: iter }, key, 256);
  return b64url(new Uint8Array(bits));
}
async function hashPassword(pw) {
  const salt = newToken().slice(0, 22);
  return `pbkdf2$20000$${salt}$${await pbkdf2(pw, salt)}`;
}
async function checkPassword(pw, stored) {
  const [alg, iter, salt, hash] = String(stored || '').split('$');
  if (alg !== 'pbkdf2' || !salt || !hash) return false;
  return safeEqual(await pbkdf2(pw, salt, Number(iter) || 20000), hash);
}

function cookieOf(c) {
  const raw = c.req.header('cookie') || '';
  const m = raw.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? decodeURIComponent(m[1]) : '';
}
function setCookie(c, value, maxAge) {
  const secure = new URL(c.req.url).protocol === 'https:' || new URL(c.req.url).hostname === 'localhost';
  c.header('set-cookie', `${COOKIE}=${value}; Path=/admin; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`);
}

function staffOut(s) {
  const perms = s.kind === 'owner' ? Object.fromEntries(PERM_KEYS.map((k) => [k, true])) : safeJson(s.perms, {});
  return { id: s.id, kind: s.kind, name: s.name, username: s.username, perms, badgeTypes: s.kind === 'owner' ? BADGES.map((b) => b.type) : (safeJson(s.perms, {}).badgeTypes || []).filter((t) => t !== 'founder'), hidden: !!s.hidden, alias: s.alias || '', createdAt: s.created_at, disabled: !!s.disabled_at, lastSeenAt: s.last_seen_at };
}
function safeJson(v, d) { try { return JSON.parse(v || ''); } catch { return d; } }

export function registerAdmin(app, h) {
  const { publicUser, origin, members: M, sessionsOf } = h;
  const admin = new Hono();
  const err = (c, status, code, message) => c.json({ error: code, message }, status);

  // كل طلبات اللوحة من نفس الموقع: نرفض أي طلب من أصل ثاني (حماية إضافية فوق الكوكي)
  admin.use('*', async (c, next) => {
    const o = c.req.header('origin');
    if (o && o !== new URL(c.req.url).origin) return err(c, 403, 'bad_origin', 'طلب غير مسموح');
    c.header('cache-control', 'no-store');
    await next();
  });

  async function log(c, action, target, detail) {
    const s = c.get('staff');
    await c.env.DB.prepare('INSERT INTO admin_log (id, staff_id, action, target, detail, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(newId(), s ? s.id : 'system', action, target || null, clip(typeof detail === 'string' ? detail : JSON.stringify(detail || ''), 500), now()).run();
  }

  async function ensureOwner(env) {
    const t = now();
    await env.DB.prepare(`INSERT OR IGNORE INTO staff (id, kind, name, username, created_at) VALUES (?, 'owner', ?, 'owner', ?)`).bind(OWNER_ID, 'المالك', t).run();
  }

  // ---------- الدخول ----------
  admin.post('/login', async (c) => {
    const ip = (await sha256('iqf:' + (c.req.header('cf-connecting-ip') || 'local'))).slice(0, 16);
    if (!(await rateLimit(c.env, 'admin-login:' + ip, 8, 3600000))) return err(c, 429, 'rate_limited', 'محاولات كثيرة، انتظر ساعة');
    const b = await c.req.json().catch(() => ({}));
    const username = clip(b.username, 40).toLowerCase();
    const password = String(b.password || '');
    let staff = null;
    if (username === 'owner') {
      if (!c.env.OWNER_PASSWORD) return err(c, 500, 'not_configured', 'كلمة مرور المالك (OWNER_PASSWORD) غير مضافة في إعدادات Cloudflare');
      if (!safeEqual(password, c.env.OWNER_PASSWORD)) return err(c, 401, 'wrong', 'اسم المستخدم أو كلمة المرور غير صحيحة');
      await ensureOwner(c.env);
      staff = await c.env.DB.prepare('SELECT * FROM staff WHERE id = ?').bind(OWNER_ID).first();
    } else {
      const s = await c.env.DB.prepare(`SELECT * FROM staff WHERE username = ? AND kind = 'mod'`).bind(username).first();
      if (!s || s.disabled_at || !(await checkPassword(password, s.pass_hash))) return err(c, 401, 'wrong', 'اسم المستخدم أو كلمة المرور غير صحيحة');
      staff = s;
    }
    const token = newToken();
    const t = now();
    await c.env.DB.prepare('INSERT INTO staff_sessions (token_hash, staff_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256('st:' + token), staff.id, t, t + SESSION_DAYS * DAY).run();
    setCookie(c, token, SESSION_DAYS * 86400);
    c.set('staff', staff);
    await log(c, 'login', null, '');
    return c.json({ staff: staffOut(staff) });
  });

  // كل اللي بعد هذا يحتاج دخول
  admin.use('*', async (c, next) => {
    if (c.req.path.endsWith('/login')) return next();
    const token = cookieOf(c);
    if (!token) return err(c, 401, 'unauthorized', 'سجّل الدخول');
    const row = await c.env.DB.prepare('SELECT s.* FROM staff_sessions ss JOIN staff s ON s.id = ss.staff_id WHERE ss.token_hash = ? AND ss.expires_at > ? AND s.disabled_at IS NULL')
      .bind(await sha256('st:' + token), now()).first();
    if (!row) return err(c, 401, 'unauthorized', 'سجّل الدخول من جديد');
    c.set('staff', row);
    c.set('perms', staffOut(row).perms);
    if (!row.last_seen_at || now() - row.last_seen_at > 60000) await c.env.DB.prepare('UPDATE staff SET last_seen_at = ? WHERE id = ?').bind(now(), row.id).run();
    await next();
  });
  const need = (perm) => async (c, next) => {
    const s = c.get('staff');
    if (perm === 'owner' ? s.kind !== 'owner' : !(s.kind === 'owner' || c.get('perms')[perm])) return err(c, 403, 'forbidden', 'ليست لديك صلاحية لهذا القسم');
    await next();
  };

  admin.post('/logout', async (c) => {
    await c.env.DB.prepare('DELETE FROM staff_sessions WHERE token_hash = ?').bind(await sha256('st:' + cookieOf(c))).run();
    setCookie(c, '', 0);
    return c.json({ ok: true });
  });
  admin.get('/me', (c) => c.json({ staff: staffOut(c.get('staff')), perms: PERMS, features: FEATURES, badges: BADGES }));

  // ---------- الرئيسية: أرقام لحظية خفيفة (تتحدث كل ثواني) ----------
  admin.get('/live', need('overview'), async (c) => {
    const t = now();
    const today = dayStart(baghdadDay(t));
    const [online, msgs, calls, support, reqs, appeals, coach, reports] = await Promise.all([
      c.env.DB.prepare(`SELECT count(*) AS n FROM users WHERE online = 1 AND role = 'member' AND deleted_at IS NULL`).first(),
      c.env.DB.prepare('SELECT count(*) AS n FROM messages WHERE created_at >= ?').bind(today).first(),
      c.env.DB.prepare('SELECT count(*) AS n FROM calls WHERE created_at >= ?').bind(today).first(),
      c.env.DB.prepare(`SELECT count(*) AS n, sum(CASE WHEN last_message_at > staff_read_at THEN 1 ELSE 0 END) AS unread FROM support_threads WHERE status = 'open'`).first(),
      c.env.DB.prepare(`SELECT count(*) AS n FROM badge_requests WHERE status = 'pending'`).first(),
      c.env.DB.prepare(`SELECT count(*) AS n FROM appeals WHERE status = 'pending'`).first(),
      c.env.DB.prepare('SELECT online, last_seen_at FROM users WHERE id = ?').bind(COACH_ID).first(),
      c.env.DB.prepare(`SELECT count(*) AS n FROM reports WHERE status = 'open'`).first()
    ]);
    const { results: onlineList } = await c.env.DB.prepare(`SELECT id, name, country FROM users WHERE online = 1 AND role = 'member' AND deleted_at IS NULL ORDER BY last_seen_at DESC LIMIT 12`).all();
    return c.json({
      at: t, onlineNow: online.n, onlineList, messagesToday: msgs.n, callsToday: calls.n,
      supportOpen: support.n || 0, supportUnread: support.unread || 0, badgeRequests: reqs.n, appeals: appeals.n, reports: reports.n,
      coach: { online: !!(coach && coach.online), lastSeenAt: coach ? coach.last_seen_at : null }
    });
  });

  // ---------- الإحصائيات الكاملة (ثقيلة شوية، تنحفظ 5 دقايق) ----------
  admin.get('/stats', need('overview'), async (c) => {
    const force = c.req.query('fresh') === '1';
    const cached = await getSetting(c.env, 'admin_stats_cache', null);
    if (!force && cached && now() - cached.at < 5 * 60000) return c.json(cached);
    const t = now();
    const { results: members } = await c.env.DB.prepare(`SELECT id, country, gender, platform, prefs, created_at, app_version FROM users WHERE role = 'member' AND deleted_at IS NULL AND id != 'review'`).all();
    const { results: subs } = await c.env.DB.prepare('SELECT * FROM subscriptions').all();
    const byUser = new Map();
    for (const s of subs) { if (!byUser.has(s.user_id)) byUser.set(s.user_id, []); byUser.get(s.user_id).push(s); }
    const states = { active: 0, expired: 0, paused: 0, none: 0, upcoming: 0, expiring: 0 };
    const count = (arr, f) => { const m = {}; for (const x of arr) { const k = f(x) || 'unknown'; m[k] = (m[k] || 0) + 1; } return Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k, n]) => ({ k, n })); };
    for (const m of members) {
      const st = subStatus(pickSub(byUser.get(m.id) || [], t), t);
      states[st.state] = (states[st.state] || 0) + 1;
      if (st.state === 'active' && st.daysLeft <= 7) states.expiring++;
    }
    const since = dayStart(baghdadDay(t - 29 * DAY));
    const series = async (sql) => {
      const { results } = await c.env.DB.prepare(sql).bind(BAGHDAD_OFFSET, since).all();
      const map = Object.fromEntries(results.map((r) => [r.d, r.n]));
      const out = [];
      for (let i = 29; i >= 0; i--) { const d = baghdadDay(t - i * DAY); out.push({ d, n: map[d] || 0 }); }
      return out;
    };
    const dayExpr = `strftime('%Y-%m-%d', (created_at + ?) / 1000, 'unixepoch')`;
    const out = {
      at: t,
      members: members.length,
      subscriptions: states,
      countries: count(members, (m) => m.country),
      gender: count(members, (m) => (m.gender === 'm' ? 'm' : m.gender === 'f' ? 'f' : 'unknown')),
      platforms: count(members, (m) => m.platform),
      languages: count(members, (m) => { const p = safeJson(m.prefs, {}); return p.lang || 'ar'; }),
      versions: count(members, (m) => m.app_version),
      messages30: await series(`SELECT ${dayExpr} AS d, count(*) AS n FROM messages WHERE created_at >= ? GROUP BY d`),
      joins30: await series(`SELECT ${dayExpr} AS d, count(*) AS n FROM users WHERE role = 'member' AND created_at >= ? GROUP BY d`),
      calls30: await series(`SELECT ${dayExpr} AS d, count(*) AS n FROM calls WHERE created_at >= ? GROUP BY d`),
      totals: {
        messages: (await c.env.DB.prepare('SELECT count(*) AS n FROM messages WHERE deleted_at IS NULL').first()).n,
        calls: (await c.env.DB.prepare('SELECT count(*) AS n FROM calls').first()).n,
        exercises: (await c.env.DB.prepare('SELECT count(*) AS n FROM exercises').first()).n,
        badges: (await c.env.DB.prepare(`SELECT count(*) AS n FROM badges WHERE status = 'active'`).first()).n
      }
    };
    await setSetting(c.env, 'admin_stats_cache', out);
    return c.json(out);
  });

  // ---------- المستخدمين ----------
  async function userRow(env, id) {
    return env.DB.prepare('SELECT * FROM users WHERE id = ? AND deleted_at IS NULL').bind(id).first();
  }
  async function userCard(c, u, subsMap, badges) {
    const sub = subsMap ? pickSub(subsMap.get(u.id) || []) : null;
    const st = sub ? subStatus(sub) : { state: u.role === 'coach' ? 'coach' : 'none', daysLeft: 0 };
    return {
      id: u.id, role: u.role, name: u.name, instagram: u.instagram, phone: u.phone, city: u.city,
      avatarUrl: u.avatar_key ? await signMedia(c.env, origin(c), u.avatar_key, 30 * DAY) : null,
      country: u.country, gender: u.gender, platform: u.platform, appVersion: u.app_version,
      online: !!u.online, lastSeenAt: u.last_seen_at, createdAt: u.created_at,
      sub: { state: st.state, daysLeft: st.daysLeft, endsAt: sub ? sub.ends_at : null, plan: sub ? sub.plan : null },
      ban: activeBan(u), badges: badges ? badges.get(u.id) || [] : []
    };
  }
  admin.get('/users', need('users'), async (c) => {
    const q = clip(c.req.query('q'), 60);
    const filter = c.req.query('filter') || 'all';
    let sql = `SELECT * FROM users WHERE deleted_at IS NULL`;
    const args = [];
    if (q) { sql += ` AND (name LIKE ? OR instagram LIKE ? OR phone LIKE ? OR id = ?)`; args.push(`%${q}%`, `%${q}%`, `%${q}%`, q); }
    if (filter === 'online') sql += ' AND online = 1';
    if (filter === 'banned') sql += ` AND ban_scope IS NOT NULL AND (ban_until IS NULL OR ban_until > ${now()})`;
    sql += ` ORDER BY CASE WHEN role = 'coach' THEN 0 ELSE 1 END, online DESC, last_seen_at DESC LIMIT 300`;
    const { results } = await c.env.DB.prepare(sql).bind(...args).all();
    const { results: subs } = await c.env.DB.prepare('SELECT * FROM subscriptions').all();
    const subsMap = new Map();
    for (const s of subs) { if (!subsMap.has(s.user_id)) subsMap.set(s.user_id, []); subsMap.get(s.user_id).push(s); }
    const badges = await badgeMap(c.env, results.map((u) => u.id), 'all');
    let items = [];
    for (const u of results) items.push(await userCard(c, u, subsMap, badges));
    if (filter === 'active' || filter === 'expired') items = items.filter((u) => u.sub.state === filter);
    if (filter === 'expiring') items = items.filter((u) => u.sub.state === 'active' && u.sub.daysLeft <= 7);
    return c.json({ items });
  });
  admin.get('/users/:id', need('users'), async (c) => {
    const u = await userRow(c.env, c.req.param('id'));
    if (!u) return err(c, 404, 'not_found', 'المستخدم غير موجود');
    const { results: subs } = await c.env.DB.prepare('SELECT * FROM subscriptions WHERE user_id = ? ORDER BY starts_at DESC').bind(u.id).all();
    const subsMap = new Map([[u.id, subs]]);
    const card = await userCard(c, u, u.role === 'member' ? subsMap : null, null);
    const [badges, blocks, appeals, threads, counts] = await Promise.all([
      c.env.DB.prepare('SELECT * FROM badges WHERE user_id = ? ORDER BY granted_at DESC').bind(u.id).all(),
      c.env.DB.prepare('SELECT * FROM feature_blocks WHERE user_id = ? AND (until IS NULL OR until > ?) ORDER BY created_at DESC').bind(u.id, now()).all(),
      c.env.DB.prepare('SELECT * FROM appeals WHERE user_id = ? ORDER BY created_at DESC LIMIT 20').bind(u.id).all(),
      c.env.DB.prepare('SELECT id, status, last_message_at, last_preview FROM support_threads WHERE user_id = ? ORDER BY created_at DESC LIMIT 10').bind(u.id).all(),
      c.env.DB.prepare(`SELECT (SELECT count(*) FROM messages WHERE member_id = ?1 AND deleted_at IS NULL) AS messages, (SELECT count(*) FROM checkins WHERE member_id = ?1) AS checkins, (SELECT count(*) FROM calls WHERE member_id = ?1) AS calls`).bind(u.id).first()
    ]);
    return c.json({
      ...card, age: u.age, goal: u.goal, note: u.note,
      subscriptions: subs.map((s) => ({ id: s.id, plan: s.plan, startsAt: s.starts_at, endsAt: s.ends_at, pausedAt: s.paused_at })),
      badgesAll: badges.results.map((b) => ({ ...badgeOut(b), grantedBy: b.granted_by, expired: !!(b.expires_at && b.expires_at <= now()) })),
      blocks: blocks.results.map((b) => ({ id: b.id, feature: b.feature, until: b.until, reason: b.reason, createdAt: b.created_at })),
      appeals: appeals.results, support: threads.results, counts,
      sessions: await sessionsOf(c.env, u.id, null)
    });
  });
  // إنهاء جلسة جهاز معيّن أو كل الأجهزة (يطلع من حسابه ويحتاج كود جديد)
  admin.delete('/users/:id/sessions/:sid?', need('users_edit'), async (c) => {
    const u = await userRow(c.env, c.req.param('id'));
    if (!u) return err(c, 404, 'not_found', 'المستخدم غير موجود');
    if (u.role === 'coach' && c.get('staff').kind !== 'owner') return err(c, 403, 'forbidden', 'المالك فقط');
    const sid = c.req.param('sid');
    if (sid) await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ? AND substr(token_hash, 1, 16) = ?').bind(u.id, sid).run();
    else await c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(u.id).run();
    await log(c, 'end_sessions', u.id, sid ? { session: sid } : 'كل الأجهزة');
    return c.json({ items: await sessionsOf(c.env, u.id, null) });
  });

  // ---------- شاشة المراقبة والإنذارات المبكرة ----------
  admin.get('/monitor', need('monitor'), async (c) => c.json(await computeMonitor(c.env)));
  // فتح حالة متابعة لمشترك بخطر الترك: تذكير للمدرب + علامة «تحت المتابعة» أسبوعين
  admin.post('/monitor/followup', need('monitor'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const u = await userRow(c.env, clip(b.memberId, 40));
    if (!u || u.role !== 'member') return err(c, 404, 'not_found', 'المشترك غير موجود');
    const note = clip(b.note, 300) || 'متابعة: مؤشرات إنه راح يترك (من شاشة المراقبة)';
    const t = now();
    await c.env.DB.prepare('INSERT INTO reminders (id, member_id, at, text, created_at) VALUES (?, ?, ?, ?, ?)').bind(newId(), u.id, t, note, t).run();
    const fu = (await getSetting(c.env, 'followups', {})) || {};
    fu[u.id] = { at: t, by: c.get('staff').name, note };
    for (const k of Object.keys(fu)) if (fu[k].at < t - 60 * DAY) delete fu[k];
    await setSetting(c.env, 'followups', fu);
    await log(c, 'followup', u.id, note);
    return c.json({ ok: true, followup: fu[u.id] });
  });

  // ---------- مركز الإشعارات حسب الحدث ----------
  admin.get('/events', need('notify'), async (c) => c.json({ ...(await eventsConfig(c.env)), stats: await eventStats(c.env) }));
  admin.put('/events', need('notify'), async (c) => {
    const next = await saveEventsConfig(c.env, await c.req.json().catch(() => ({})));
    await log(c, 'events', null, Object.keys(next).filter((k) => next[k] && next[k].on).join(','));
    return c.json({ ...next, stats: await eventStats(c.env) });
  });
  // تشغيل يدوي للإشعارات اليومية (للتجربة من اللوحة)
  admin.post('/events/run', need('owner'), async (c) => c.json(await runDailyEvents(c.env, true)));

  // ---------- الإشعارات اليدوية ----------
  admin.get('/pushes', need('notify'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM admin_pushes ORDER BY created_at DESC LIMIT 100').all();
    const ids = [...new Set(results.map((r) => r.user_id).filter(Boolean))];
    const names = new Map();
    if (ids.length) for (const u of (await c.env.DB.prepare(`SELECT id, name FROM users WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all()).results) names.set(u.id, u.name);
    return c.json({ items: results.map((r) => pushOut(r, names)), audiences: AUDIENCES });
  });
  admin.post('/pushes/preview', need('notify'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    if (!AUDIENCES[b.audience]) return err(c, 400, 'bad_audience', 'اختار لمن يوصل الإشعار');
    return c.json({ recipients: (await audienceUsers(c.env, b.audience, clip(b.userId, 40))).length });
  });
  admin.post('/pushes', need('notify'), async (c) => {
    const f = pushInput(await c.req.json().catch(() => ({})));
    if (f.error) return err(c, 400, 'bad_input', f.error);
    if (!(await rateLimit(c.env, 'admin-push:' + c.get('staff').id, 30, 3600000))) return err(c, 429, 'rate_limited', 'إشعارات كثيرة، انتظر شوية');
    const row = await createPush(c.env, f, c.get('staff').id);
    await log(c, f.sendAt ? 'push_schedule' : 'push_send', f.userId, { title: f.title, audience: f.audience, sendAt: f.sendAt || null, recipients: row.recipients });
    return c.json(pushOut(row), 201);
  });
  admin.delete('/pushes/:id', need('notify'), async (c) => {
    const r = await c.env.DB.prepare(`UPDATE admin_pushes SET status = 'cancelled' WHERE id = ? AND status = 'scheduled'`).bind(c.req.param('id')).run();
    if (!r.meta.changes) return err(c, 409, 'not_scheduled', 'الإشعار انرسل أو انلغى');
    await log(c, 'push_cancel', null, c.req.param('id'));
    return c.json({ ok: true });
  });

  // ---------- إدارة المشتركين من اللوحة (نفس منطق المدرب، وكل عملية تنسجل بالقيمة القديمة والجديدة) ----------
  const BY = (c) => `من اللوحة (${c.get('staff').name}): `;
  async function memberOr404(c) {
    const u = await userRow(c.env, c.req.param('id'));
    return u && u.role === 'member' && !u.deleted_at ? u : null;
  }
  admin.post('/members', need('users_edit'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const r = await M.addMember(c.env, b);
    if (r.error) return err(c, ...r.error);
    await log(c, 'member_create', r.id, { name: clip(b.name, 60), plan: b.plan });
    return c.json({ id: r.id, invite: r.invite }, 201);
  });
  admin.patch('/users/:id', need('users_edit'), async (c) => {
    const u = await memberOr404(c);
    if (!u) return err(c, 404, 'not_found', 'المشترك غير موجود');
    const b = await c.req.json().catch(() => ({}));
    const changes = await M.editMember(c.env, u, b, BY(c));
    if (b.removeAvatar && u.avatar_key) {
      await c.env.DB.prepare('UPDATE users SET avatar_key = NULL WHERE id = ?').bind(u.id).run();
      changes.avatar = ['صورة', null];
    }
    if (Object.keys(changes).length) {
      await log(c, 'member_edit', u.id, changes);
      await hubPush(c.env, u.id, { type: 'profile' });
    }
    return c.json({ ok: true, changes });
  });
  admin.post('/users/:id/subscription', need('users_edit'), async (c) => {
    const u = await memberOr404(c);
    if (!u) return err(c, 404, 'not_found', 'المشترك غير موجود');
    const b = await c.req.json().catch(() => ({}));
    const before = await M.latestSub(c.env, u.id);
    const e = await M.subscriptionAction(c.env, u.id, b, BY(c));
    if (e) return err(c, ...e);
    const after = await M.latestSub(c.env, u.id);
    await log(c, 'subscription', u.id, { action: b.action || 'renew', days: b.days, plan: b.plan, endsAt: [before ? before.ends_at : null, after ? after.ends_at : null] });
    await hubPush(c.env, u.id, { type: 'subscription' });
    return c.json({ ok: true });
  });
  admin.post('/users/:id/invite', need('users_edit'), async (c) => {
    const u = await memberOr404(c);
    if (!u) return err(c, 404, 'not_found', 'المشترك غير موجود');
    const inv = await M.reInvite(c.env, u.id, BY(c));
    await log(c, 'invite', u.id, '');
    return c.json(inv, 201);
  });
  // حذف حساب المشترك نهائياً من التطبيق كله (المالك فقط)
  admin.delete('/users/:id', need('owner'), async (c) => {
    const u = await memberOr404(c);
    if (!u) return err(c, 404, 'not_found', 'المشترك غير موجود (حساب المدرب ما ينحذف من هنا)');
    await M.deleteMember(c.env, u.id);
    await log(c, 'member_delete', u.id, { name: u.name });
    return c.json({ ok: true });
  });

  admin.post('/users/:id/ban', need('users_edit'), async (c) => {
    const u = await userRow(c.env, c.req.param('id'));
    if (!u) return err(c, 404, 'not_found', 'المستخدم غير موجود');
    if (u.role === 'coach' && c.get('staff').kind !== 'owner') return err(c, 403, 'forbidden', 'المالك فقط يستطيع حظر المدرب');
    const b = await c.req.json().catch(() => ({}));
    const scope = b.scope === 'forum' ? 'forum' : 'app';
    const days = Number(b.days) > 0 ? Math.min(Number(b.days), 3650) : null;
    const reason = clip(b.reason, 300);
    const t = now();
    await c.env.DB.prepare('UPDATE users SET ban_scope = ?, ban_reason = ?, ban_until = ?, banned_at = ?, banned_by = ? WHERE id = ?')
      .bind(scope, reason, days ? t + days * DAY : null, t, c.get('staff').id, u.id).run();
    await hubPush(c.env, u.id, { type: 'banned', scope });
    await log(c, 'ban', u.id, { scope, days, reason });
    return c.json({ ok: true, ban: activeBan({ ban_scope: scope, ban_reason: reason, ban_until: days ? t + days * DAY : null, banned_at: t }) });
  });
  admin.delete('/users/:id/ban', need('users_edit'), async (c) => {
    const id = c.req.param('id');
    await c.env.DB.prepare('UPDATE users SET ban_scope = NULL, ban_reason = NULL, ban_until = NULL WHERE id = ?').bind(id).run();
    await hubPush(c.env, id, { type: 'unbanned' });
    await log(c, 'unban', id, '');
    return c.json({ ok: true });
  });

  admin.post('/users/:id/blocks', need('users_edit'), async (c) => {
    const u = await userRow(c.env, c.req.param('id'));
    if (!u) return err(c, 404, 'not_found', 'المستخدم غير موجود');
    const b = await c.req.json().catch(() => ({}));
    if (!FEATURE_KEYS.includes(b.feature)) return err(c, 400, 'bad_feature', 'الميزة غير معروفة');
    const days = Number(b.days) > 0 ? Math.min(Number(b.days), 3650) : null;
    const t = now();
    const id = newId();
    await c.env.DB.prepare('DELETE FROM feature_blocks WHERE user_id = ? AND feature = ?').bind(u.id, b.feature).run();
    await c.env.DB.prepare('INSERT INTO feature_blocks (id, user_id, feature, until, reason, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
      .bind(id, u.id, b.feature, days ? t + days * DAY : null, clip(b.reason, 300), c.get('staff').id, t).run();
    await hubPush(c.env, u.id, { type: 'features' });
    await log(c, 'block_feature', u.id, { feature: b.feature, days });
    return c.json({ id }, 201);
  });
  admin.delete('/blocks/:bid', need('users_edit'), async (c) => {
    const row = await c.env.DB.prepare('SELECT * FROM feature_blocks WHERE id = ?').bind(c.req.param('bid')).first();
    if (!row) return err(c, 404, 'not_found', 'غير موجود');
    await c.env.DB.prepare('DELETE FROM feature_blocks WHERE id = ?').bind(row.id).run();
    await hubPush(c.env, row.user_id, { type: 'features' });
    await log(c, 'unblock_feature', row.user_id, { feature: row.feature });
    return c.json({ ok: true });
  });

  // ---------- الميزات للكل ----------
  // أسماء حسابات الوصول المبكر حتى تبين باللوحة
  async function featuresWithNames(env) {
    const items = await globalFeatures(env);
    const ids = [...new Set(Object.values(items).flatMap((f) => f.early || []))];
    const names = new Map();
    if (ids.length) {
      const { results } = await env.DB.prepare(`SELECT id, name, role FROM users WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
      for (const u of results) names.set(u.id, u);
    }
    for (const f of Object.values(items)) f.earlyUsers = (f.early || []).map((id) => ({ id, name: names.get(id) ? names.get(id).name : 'حساب محذوف', role: names.get(id) ? names.get(id).role : null }));
    return items;
  }
  admin.get('/features', need('features'), async (c) => c.json({ items: await featuresWithNames(c.env) }));
  // وصول مبكر: حساب يشوف الميزة وهي مخفية عن الكل
  admin.post('/features/:key/early', need('features'), async (c) => {
    const key = c.req.param('key');
    if (!FEATURE_KEYS.includes(key)) return err(c, 400, 'bad_feature', 'الميزة غير معروفة');
    const b = await c.req.json().catch(() => ({}));
    const u = await userRow(c.env, clip(b.userId, 40));
    if (!u) return err(c, 404, 'not_found', 'المستخدم غير موجود');
    const saved = (await getSetting(c.env, 'features', {})) || {};
    const cur = saved[key] || {};
    const early = Array.isArray(cur.early) ? cur.early : [];
    if (!early.includes(u.id)) early.push(u.id);
    if (early.length > 50) return err(c, 400, 'too_many', 'الحد 50 حساب للوصول المبكر');
    saved[key] = { ...cur, early };
    await setSetting(c.env, 'features', saved);
    await hubPush(c.env, u.id, { type: 'features' });
    await log(c, 'early_access', u.id, { feature: key, on: true });
    return c.json({ items: await featuresWithNames(c.env) });
  });
  admin.delete('/features/:key/early/:uid', need('features'), async (c) => {
    const key = c.req.param('key'), uid = c.req.param('uid');
    const saved = (await getSetting(c.env, 'features', {})) || {};
    if (saved[key] && Array.isArray(saved[key].early)) saved[key].early = saved[key].early.filter((x) => x !== uid);
    await setSetting(c.env, 'features', saved);
    await hubPush(c.env, uid, { type: 'features' });
    await log(c, 'early_access', uid, { feature: key, on: false });
    return c.json({ items: await featuresWithNames(c.env) });
  });
  admin.put('/features', need('features'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const saved = (await getSetting(c.env, 'features', {})) || {};
    for (const k of FEATURE_KEYS) {
      if (!b[k]) continue;
      const days = Number(b[k].days) > 0 ? Math.min(Number(b[k].days), 3650) : null;
      saved[k] = { ...(saved[k] || {}), hidden: !!b[k].hidden, reason: clip(b[k].reason, 300), until: b[k].hidden && days ? now() + days * DAY : null };
    }
    await setSetting(c.env, 'features', saved);
    await log(c, 'features', null, Object.keys(b).join(','));
    return c.json({ items: await featuresWithNames(c.env) });
  });

  // ---------- الطعون ----------
  admin.get('/appeals', need('appeals'), async (c) => {
    const status = c.req.query('status') || 'pending';
    const { results } = await c.env.DB.prepare(`SELECT a.*, u.name, u.ban_reason, u.ban_until, u.ban_scope, u.banned_at FROM appeals a JOIN users u ON u.id = a.user_id WHERE ${status === 'all' ? '1=1' : 'a.status = ?'} ORDER BY a.created_at DESC LIMIT 200`).bind(...(status === 'all' ? [] : [status])).all();
    return c.json({ items: results.map((a) => ({ id: a.id, userId: a.user_id, name: a.name, text: a.text, status: a.status, reply: a.reply, createdAt: a.created_at, decidedAt: a.decided_at, ban: activeBan(a) })) });
  });
  admin.post('/appeals/:aid', need('appeals'), async (c) => {
    const a = await c.env.DB.prepare('SELECT * FROM appeals WHERE id = ?').bind(c.req.param('aid')).first();
    if (!a) return err(c, 404, 'not_found', 'غير موجود');
    if (a.status !== 'pending') return err(c, 409, 'decided', 'هذا الطعن تمت مراجعته');
    const b = await c.req.json().catch(() => ({}));
    const accept = b.decision === 'accept';
    await c.env.DB.prepare('UPDATE appeals SET status = ?, reply = ?, decided_by = ?, decided_at = ? WHERE id = ?').bind(accept ? 'accepted' : 'rejected', clip(b.reply, 500), c.get('staff').id, now(), a.id).run();
    if (accept) {
      await c.env.DB.prepare('UPDATE users SET ban_scope = NULL, ban_reason = NULL, ban_until = NULL WHERE id = ?').bind(a.user_id).run();
      await hubPush(c.env, a.user_id, { type: 'unbanned' });
    }
    await sendPush(c.env, [a.user_id], { title: 'عراق فيت', body: accept ? 'تم قبول الطعن ورفع الحظر عن حسابك' : 'تمت مراجعة الطعن', tk: { title: ['عراق فيت'], body: [accept ? 'تم قبول الطعن ورفع الحظر عن حسابك' : 'تمت مراجعة الطعن'] }, data: { type: 'appeal' } });
    await log(c, accept ? 'appeal_accept' : 'appeal_reject', a.user_id, '');
    return c.json({ ok: true });
  });

  // ---------- شاشة التحديث ----------
  admin.get('/update', need('update'), async (c) => {
    const u = { ...UPDATE_DEFAULT, ...((await getSetting(c.env, 'app_update', {})) || {}) };
    return c.json({ ...u, imageUrl: u.imageKey ? await signMedia(c.env, origin(c), u.imageKey, 30 * DAY) : null });
  });
  admin.put('/update', need('update'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const aud = (v) => (['none', 'all', 'members', 'coach'].includes(v) ? v : 'none');
    const version = clip(b.version, 20);
    if (version && !/^\d+\.\d+(\.\d+)?$/.test(version)) return err(c, 400, 'bad_version', 'يجب أن يكون رقم الإصدار بصيغة مثل 1.3.0');
    const url = (v) => { const s = clip(v, 400); return !s || /^https:\/\//.test(s) ? s : null; };
    if (url(b.iosUrl) === null || url(b.androidUrl) === null) return err(c, 400, 'bad_url', 'يجب أن يبدأ الرابط بـ https://');
    const cur = (await getSetting(c.env, 'app_update', {})) || {};
    const imageKey = b.imageKey === null ? null : typeof b.imageKey === 'string' && /^u\/[a-z0-9]+$/.test(b.imageKey) ? b.imageKey : cur.imageKey || null;
    const next = { version, title: clip(b.title, 80) || 'تحديث جديد', notes: clip(b.notes, 2000), imageKey, showTo: aud(b.showTo), forceFor: aud(b.forceFor), iosUrl: url(b.iosUrl), androidUrl: url(b.androidUrl), publishedAt: now() };
    await setSetting(c.env, 'app_update', next);
    await log(c, 'update_screen', null, { version, showTo: next.showTo, forceFor: next.forceFor });
    return c.json({ ...next, imageUrl: next.imageKey ? await signMedia(c.env, origin(c), next.imageKey, 30 * DAY) : null });
  });
  admin.post('/update/image', need('update'), (c) => uploadImage(c, 'u'));

  // ---------- الإعلانات ----------
  async function announceOut(c, a) { return { ...a, imageUrl: a.imageKey ? await signMedia(c.env, origin(c), a.imageKey, 30 * DAY) : null }; }
  admin.get('/announcement', need('update'), async (c) => c.json(await announceOut(c, { ...ANNOUNCE_DEFAULT, ...((await getSetting(c.env, 'announcement', {})) || {}) })));
  admin.put('/announcement', need('update'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const cur = { ...ANNOUNCE_DEFAULT, ...((await getSetting(c.env, 'announcement', {})) || {}) };
    const title = clip(b.title, 80), body = clip(b.body, 1200);
    if (b.active && !title) return err(c, 400, 'title', 'اكتب عنوان الإعلان');
    const buttonUrl = clip(b.buttonUrl, 400);
    if (buttonUrl && !/^https:\/\//.test(buttonUrl) && !/^\/[a-z0-9/_-]*$/i.test(buttonUrl)) return err(c, 400, 'bad_url', 'الرابط لازم يبدأ بـ https:// أو يكون صفحة بالتطبيق مثل /journey');
    const ts = (v) => (v === null || v === '' || v === undefined ? null : Number.isFinite(Number(v)) ? Number(v) : null);
    const imageKey = b.imageKey === null ? null : typeof b.imageKey === 'string' && /^a\/[a-z0-9]+$/.test(b.imageKey) ? b.imageKey : cur.imageKey || null;
    const content = { style: b.style === 'banner' ? 'banner' : 'window', title, body, imageKey, buttonLabel: clip(b.buttonLabel, 30), buttonUrl, audience: ['all', 'members', 'coach'].includes(b.audience) ? b.audience : 'all' };
    // أي تغيير بالمحتوى = إعلان جديد يطلع حتى للي سكّر السابق
    const changed = JSON.stringify(content) !== JSON.stringify({ style: cur.style, title: cur.title, body: cur.body, imageKey: cur.imageKey, buttonLabel: cur.buttonLabel, buttonUrl: cur.buttonUrl, audience: cur.audience });
    const next = { ...content, active: !!b.active, startsAt: ts(b.startsAt), endsAt: ts(b.endsAt), id: changed || !cur.id ? newId() : cur.id, publishedAt: now() };
    await setSetting(c.env, 'announcement', next);
    await log(c, 'announcement', null, { active: next.active, style: next.style, title: next.title });
    return c.json(await announceOut(c, next));
  });
  admin.post('/announcement/image', need('update'), (c) => uploadImage(c, 'a'));

  async function uploadImage(c, prefix) {
    const ct = (c.req.header('content-type') || '').split(';')[0].trim();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(ct)) return err(c, 415, 'bad_type', 'يجب أن تكون الصورة بصيغة JPG أو PNG أو WEBP');
    const key = `${prefix}/${newId()}`;
    const obj = await c.env.MEDIA.put(key, c.req.raw.body, { httpMetadata: { contentType: ct } });
    if (!obj || obj.size > 8 * 1024 * 1024) { await c.env.MEDIA.delete(key); return err(c, 413, 'too_large', 'الصورة كبيرة (الحد الأقصى 8 ميغابايت)'); }
    return c.json({ key, url: await signMedia(c.env, origin(c), key, 30 * DAY) }, 201);
  }

  // ---------- الدعم المباشر ----------
  async function threadCard(c, th, users) {
    const u = th.user_id ? users.get(th.user_id) : null;
    return {
      id: th.id, status: th.status, createdAt: th.created_at, lastMessageAt: th.last_message_at, preview: th.last_preview || '',
      unread: th.last_message_at > th.staff_read_at, country: th.country, device: th.device, agentId: th.agent_id,
      visitor: !th.user_id, name: u ? u.name : th.visitor_name || 'زائر', userId: th.user_id,
      category: th.ai_category || null, categoryLabel: th.ai_category && CATEGORIES[th.ai_category] ? CATEGORIES[th.ai_category].label : null,
      urgent: !!th.ai_urgent, lang: th.ai_lang || null, needsHuman: !!th.needs_human, summary: th.ai_summary || null, summaryAt: th.ai_summary_at || null,
      role: u ? u.role : 'visitor', avatarUrl: u && u.avatar_key ? await signMedia(c.env, origin(c), u.avatar_key, 30 * DAY) : null
    };
  }
  admin.get('/support-settings', need('support'), async (c) => {
    const s = c.get('staff');
    return c.json({ ...SUPPORT_DEFAULT, ...((await getSetting(c.env, 'support', {})) || {}), myJoinNotice: s.join_notice !== 0 });
  });
  admin.put('/support-settings', need('support'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const s = c.get('staff');
    if (typeof b.myJoinNotice === 'boolean') await c.env.DB.prepare('UPDATE staff SET join_notice = ? WHERE id = ?').bind(b.myJoinNotice ? 1 : 0, s.id).run();
    if (s.kind === 'owner') {
      const cur = { ...SUPPORT_DEFAULT, ...((await getSetting(c.env, 'support', {})) || {}) };
      const next = { autoReply: typeof b.autoReply === 'boolean' ? b.autoReply : cur.autoReply, autoText: clip(b.autoText, 500) || cur.autoText, joinNotice: typeof b.joinNotice === 'boolean' ? b.joinNotice : cur.joinNotice };
      await setSetting(c.env, 'support', next);
    }
    const fresh = await c.env.DB.prepare('SELECT join_notice FROM staff WHERE id = ?').bind(s.id).first();
    return c.json({ ...SUPPORT_DEFAULT, ...((await getSetting(c.env, 'support', {})) || {}), myJoinNotice: !fresh || fresh.join_notice !== 0 });
  });
  admin.get('/support', need('support'), async (c) => {
    const status = c.req.query('status') || 'open';
    const { results } = await c.env.DB.prepare(`SELECT * FROM support_threads ${status === 'all' ? '' : 'WHERE status = ?'} ORDER BY last_message_at DESC LIMIT 200`).bind(...(status === 'all' ? [] : [status])).all();
    const ids = results.map((t) => t.user_id).filter(Boolean);
    const users = new Map();
    if (ids.length) {
      const { results: us } = await c.env.DB.prepare(`SELECT id, name, role, avatar_key FROM users WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all();
      for (const u of us) users.set(u.id, u);
    }
    // الترتيب حسب الأولوية (مدار): غير المقروء أولاً، بعدها التقنية فالاشتراكات فالشكاوى فالعامة، والعاجل قبل غيره
    if (c.req.query('sort') === 'priority') {
      const rank = (th) => [th.last_message_at > th.staff_read_at ? 0 : 1, th.ai_urgent ? 0 : 1, CATEGORIES[th.ai_category] ? CATEGORIES[th.ai_category].rank : 4];
      results.sort((a, b) => { const ra = rank(a), rb = rank(b); for (let i = 0; i < 3; i++) if (ra[i] !== rb[i]) return ra[i] - rb[i]; return b.last_message_at - a.last_message_at; });
    }
    const items = [];
    for (const th of results) items.push(await threadCard(c, th, users));
    return c.json({ items });
  });

  // ---------- مدار: المساعد الذكي للدعم ----------
  admin.get('/madar', need('support'), async (c) => c.json({ ...(await madarConfig(c.env)), usage: await madarUsage(c.env), available: !!c.env.AI }));
  admin.put('/madar', need('owner'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    return c.json({ ...(await saveMadarConfig(c.env, b)), usage: await madarUsage(c.env), available: !!c.env.AI });
  });
  async function threadMsgs(env, tid) {
    return (await env.DB.prepare('SELECT * FROM (SELECT * FROM support_messages WHERE thread_id = ? ORDER BY created_at DESC LIMIT 60) ORDER BY created_at ASC').bind(tid).all()).results;
  }
  admin.post('/support/:tid/madar/suggest', need('support'), async (c) => {
    const th = await c.env.DB.prepare('SELECT * FROM support_threads WHERE id = ?').bind(c.req.param('tid')).first();
    if (!th) return err(c, 404, 'not_found', 'المحادثة غير موجودة');
    const cfg = await madarConfig(c.env);
    if (!cfg.enabled) return err(c, 409, 'off', 'مدار متوقف من الإعدادات');
    const text = await suggestReply(c.env, await threadMsgs(c.env, th.id), cfg.guide);
    if (!text) return err(c, 503, 'unavailable', 'مدار ما يكدر يقترح هسه (خلصت حصة اليوم المجانية أو ما توصل). اكتب الرد بنفسك.');
    return c.json({ text });
  });
  admin.post('/support/:tid/madar/summary', need('support'), async (c) => {
    const th = await c.env.DB.prepare('SELECT * FROM support_threads WHERE id = ?').bind(c.req.param('tid')).first();
    if (!th) return err(c, 404, 'not_found', 'المحادثة غير موجودة');
    // الملخص محفوظ لحد ما توصل رسالة جديدة
    if (th.ai_summary && th.ai_summary_at && th.ai_summary_at >= th.last_message_at) return c.json({ summary: th.ai_summary, at: th.ai_summary_at, cached: true });
    const cfg = await madarConfig(c.env);
    if (!cfg.enabled) return err(c, 409, 'off', 'مدار متوقف من الإعدادات');
    const text = await summarize(c.env, await threadMsgs(c.env, th.id));
    if (!text) return err(c, 503, 'unavailable', 'مدار ما يكدر يلخّص هسه (خلصت حصة اليوم المجانية أو ما توصل).');
    const t = now();
    await c.env.DB.prepare('UPDATE support_threads SET ai_summary = ?, ai_summary_at = ? WHERE id = ?').bind(text, t, th.id).run();
    return c.json({ summary: text, at: t });
  });
  admin.get('/support/:tid', need('support'), async (c) => {
    const th = await c.env.DB.prepare('SELECT * FROM support_threads WHERE id = ?').bind(c.req.param('tid')).first();
    if (!th) return err(c, 404, 'not_found', 'المحادثة غير موجودة');
    const after = Number(c.req.query('after')) || 0;
    const { results } = await c.env.DB.prepare('SELECT * FROM support_messages WHERE thread_id = ? AND created_at > ? ORDER BY created_at ASC LIMIT 500').bind(th.id, after).all();
    const sm = await staffMap(c.env, results.map((m) => m.staff_id));
    const messages = [];
    for (const m of results) {
      const o = await supportMsgOut(c.env, origin(c), m, sm);
      if (m.from_staff) { const s = sm.get(m.staff_id); o.staffName = s ? s.name : ''; }
      messages.push(o);
    }
    await c.env.DB.prepare('UPDATE support_threads SET staff_read_at = ? WHERE id = ?').bind(now(), th.id).run();
    const users = new Map();
    let profile = null;
    if (th.user_id) {
      const u = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(th.user_id).first();
      if (u) {
        users.set(u.id, u);
        const subs = (await c.env.DB.prepare('SELECT * FROM subscriptions WHERE user_id = ?').bind(u.id).all()).results;
        profile = await userCard(c, u, u.role === 'member' ? new Map([[u.id, subs]]) : null, await badgeMap(c.env, [u.id], 'all'));
      }
    }
    return c.json({ thread: await threadCard(c, th, users), messages, profile, userReadAt: th.user_read_at });
  });
  admin.post('/support/:tid/messages', need('support'), async (c) => {
    const th = await c.env.DB.prepare('SELECT * FROM support_threads WHERE id = ?').bind(c.req.param('tid')).first();
    if (!th) return err(c, 404, 'not_found', 'المحادثة غير موجودة');
    const b = await c.req.json().catch(() => ({}));
    let kind = 'text', body = clip(b.body, 3000), mediaKey = null, meta = null;
    if (b.mediaKey) {
      const key = String(b.mediaKey);
      if (!key.startsWith(`s/${th.id}/`)) return err(c, 400, 'bad_media', 'الملف غير موجود');
      const head = await c.env.MEDIA.head(key);
      if (!head) return err(c, 400, 'bad_media', 'الملف غير موجود');
      const ct = head.httpMetadata?.contentType || '';
      kind = SUPPORT_MEDIA[ct] || 'file';
      mediaKey = key;
      meta = JSON.stringify({ type: ct, size: head.size, name: clip(b.name, 120) || undefined });
      if (kind === 'file') body = clip(b.name, 120);
    } else if (!body) return err(c, 400, 'empty', 'الرسالة فارغة');
    const s = c.get('staff');
    let t = now();
    const id = newId();
    const pv = kind === 'text' ? clip(body, 120) : kind === 'image' ? 'صورة' : kind === 'video' ? 'فيديو' : kind === 'audio' ? 'رسالة صوتية' : 'ملف';
    // «انضم فلان إلى المحادثة» أول ما يرد مشرف جديد (المشرف يقدر يطفيها لنفسه، والمالك يطفيها للكل)
    const scfg = { ...SUPPORT_DEFAULT, ...((await getSetting(c.env, 'support', {})) || {}) };
    if (th.agent_id !== s.id && scfg.joinNotice && s.join_notice !== 0) {
      const ag = await agentOut(c.env, origin(c), s);
      const jid = newId();
      await c.env.DB.prepare(`INSERT INTO support_messages (id, thread_id, from_staff, staff_id, kind, body, created_at) VALUES (?, ?, 1, ?, 'join', ?, ?)`).bind(jid, th.id, s.id, `انضم ${ag && ag.name ? ag.name : 'فريق الدعم'} إلى المحادثة`, t).run();
      if (th.user_id) await hubPush(c.env, th.user_id, { type: 'support', message: await supportMsgOut(c.env, origin(c), { id: jid, thread_id: th.id, from_staff: 1, staff_id: s.id, kind: 'join', body: `انضم ${ag && ag.name ? ag.name : 'فريق الدعم'} إلى المحادثة`, created_at: t }, new Map([[s.id, s]])) });
      t += 1;
    }
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO support_messages (id, thread_id, from_staff, staff_id, kind, body, media_key, media_meta, created_at) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?)').bind(id, th.id, s.id, kind, body, mediaKey, meta, t),
      c.env.DB.prepare(`UPDATE support_threads SET last_message_at = ?, last_preview = ?, staff_read_at = ?, agent_id = ?, status = 'open', closed_at = NULL WHERE id = ?`).bind(t, pv, t, s.id, th.id)
    ]);
    const msg = await supportMsgOut(c.env, origin(c), { id, thread_id: th.id, from_staff: 1, staff_id: s.id, kind, body, media_key: mediaKey, media_meta: meta, created_at: t }, new Map([[s.id, s]]));
    if (th.user_id) await hubPush(c.env, th.user_id, { type: 'support', message: msg });
    try { c.executionCtx.waitUntil(notifySupportReply(c.env, th, pv)); } catch { await notifySupportReply(c.env, th, pv); }
    msg.staffName = s.name;
    return c.json(msg, 201);
  });
  admin.post('/support/:tid/media', need('support'), async (c) => {
    const th = await c.env.DB.prepare('SELECT id FROM support_threads WHERE id = ?').bind(c.req.param('tid')).first();
    if (!th) return err(c, 404, 'not_found', 'المحادثة غير موجودة');
    const ct = (c.req.header('content-type') || '').split(';')[0].trim();
    if (!SUPPORT_MEDIA[ct]) return err(c, 415, 'bad_type', 'نوع الملف غير مدعوم');
    const key = `s/${th.id}/${newId()}`;
    const obj = await c.env.MEDIA.put(key, c.req.raw.body, { httpMetadata: { contentType: ct } });
    if (!obj || obj.size > SUPPORT_MAX) { await c.env.MEDIA.delete(key); return err(c, 413, 'too_large', 'الملف كبير (الحد الأقصى 25 ميغابايت)'); }
    return c.json({ key }, 201);
  });
  admin.post('/support/:tid/status', need('support'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const status = b.status === 'closed' ? 'closed' : 'open';
    const th = await c.env.DB.prepare('SELECT * FROM support_threads WHERE id = ?').bind(c.req.param('tid')).first();
    if (!th) return err(c, 404, 'not_found', 'المحادثة غير موجودة');
    await c.env.DB.prepare('UPDATE support_threads SET status = ?, closed_at = ? WHERE id = ?').bind(status, status === 'closed' ? now() : null, th.id).run();
    if (th.user_id) await hubPush(c.env, th.user_id, { type: 'support.status', status });
    await log(c, 'support_' + status, th.id, '');
    return c.json({ ok: true, status });
  });

  // ---------- الشارات والتوثيق ----------
  function canGrant(c, type) {
    const s = c.get('staff');
    if (type === 'founder') return s.kind === 'owner';
    return s.kind === 'owner' || staffOut(s).badgeTypes.includes(type);
  }
  admin.get('/badges', need('badges'), async (c) => {
    const { results } = await c.env.DB.prepare(`SELECT b.*, u.name FROM badges b JOIN users u ON u.id = b.user_id WHERE b.status != 'revoked' ORDER BY b.granted_at DESC LIMIT 500`).all();
    return c.json({ items: results.map((b) => ({ ...badgeOut(b), userId: b.user_id, name: b.name, grantedBy: b.granted_by, expired: !!(b.expires_at && b.expires_at <= now()) })), types: BADGES });
  });
  admin.post('/users/:id/badges', need('badges'), async (c) => {
    const u = await userRow(c.env, c.req.param('id'));
    if (!u) return err(c, 404, 'not_found', 'المستخدم غير موجود');
    const b = await c.req.json().catch(() => ({}));
    if (!BADGE_MAP[b.type]) return err(c, 400, 'bad_type', 'نوع الشارة غير معروف');
    if (!canGrant(c, b.type)) return err(c, 403, 'forbidden', 'ليست لديك صلاحية منح هذه الشارة');
    const days = b.type === 'founder' ? null : Number(b.days) > 0 ? Math.min(Number(b.days), 3650) : null;
    const t = now();
    await c.env.DB.prepare(`UPDATE badges SET status = 'revoked', updated_at = ? WHERE user_id = ? AND type = ? AND status != 'revoked'`).bind(t, u.id, b.type).run();
    const id = newId();
    await c.env.DB.prepare('INSERT INTO badges (id, user_id, type, show_chat, show_forum, note, granted_by, granted_at, expires_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, u.id, b.type, b.showChat === false ? 0 : 1, b.showForum === false ? 0 : 1, clip(b.note, 300), c.get('staff').id, t, days ? t + days * DAY : null, t).run();
    await notifyBadge(c.env, u.id, `حصلت على ${BADGE_MAP[b.type].label} 🎉`, ['حصلت على {0} 🎉', { t: BADGE_MAP[b.type].label }]);
    await log(c, 'badge_grant', u.id, { type: b.type, days });
    return c.json({ id }, 201);
  });
  admin.patch('/badges/:bid', need('badges'), async (c) => {
    const row = await c.env.DB.prepare('SELECT * FROM badges WHERE id = ?').bind(c.req.param('bid')).first();
    if (!row) return err(c, 404, 'not_found', 'غير موجود');
    if (!canGrant(c, row.type)) return err(c, 403, 'forbidden', 'ليست لديك صلاحية على هذه الشارة');
    const b = await c.req.json().catch(() => ({}));
    const t = now();
    const status = ['active', 'suspended', 'revoked'].includes(b.status) ? b.status : row.status;
    let expires = row.expires_at;
    if (b.days !== undefined) expires = Number(b.days) > 0 ? t + Math.min(Number(b.days), 3650) * DAY : null;
    if (row.type === 'founder') expires = null;
    await c.env.DB.prepare('UPDATE badges SET status = ?, show_chat = ?, show_forum = ?, expires_at = ?, updated_at = ?, expiry_notified = 0 WHERE id = ?')
      .bind(status, b.showChat === undefined ? row.show_chat : b.showChat ? 1 : 0, b.showForum === undefined ? row.show_forum : b.showForum ? 1 : 0, expires, t, row.id).run();
    if (status !== row.status) await hubPush(c.env, row.user_id, { type: 'badges' });
    await log(c, 'badge_' + status, row.user_id, { type: row.type });
    return c.json({ ok: true });
  });
  admin.get('/badge-requests', need('badges'), async (c) => {
    const status = c.req.query('status') || 'pending';
    const { results } = await c.env.DB.prepare(`SELECT r.*, u.name, u.created_at AS joined, u.avatar_key FROM badge_requests r JOIN users u ON u.id = r.user_id WHERE ${status === 'all' ? '1=1' : 'r.status = ?'} ORDER BY r.created_at DESC LIMIT 300`).bind(...(status === 'all' ? [] : [status])).all();
    const sm = await staffMap(c.env, results.map((r) => r.decided_by));
    const items = [];
    for (const r of results) {
      items.push({
        id: r.id, userId: r.user_id, name: r.name, type: r.type, label: BADGE_MAP[r.type]?.label, phone: r.phone, email: r.email, note: r.note,
        checks: safeJson(r.checks, {}), status: r.status, reason: r.reason, createdAt: r.created_at, decidedAt: r.decided_at,
        decidedBy: r.decided_by ? (sm.get(r.decided_by) || {}).name || r.decided_by : null,
        avatarUrl: r.avatar_key ? await signMedia(c.env, origin(c), r.avatar_key, 30 * DAY) : null
      });
    }
    return c.json({ items });
  });
  admin.post('/badge-requests/:rid', need('badges'), async (c) => {
    const r = await c.env.DB.prepare('SELECT * FROM badge_requests WHERE id = ?').bind(c.req.param('rid')).first();
    if (!r) return err(c, 404, 'not_found', 'الطلب غير موجود');
    if (r.status !== 'pending') return err(c, 409, 'decided', 'هذا الطلب تمت مراجعته');
    if (!canGrant(c, r.type)) return err(c, 403, 'forbidden', 'ليست لديك صلاحية على هذه الشارة');
    const b = await c.req.json().catch(() => ({}));
    const approve = b.decision === 'approve';
    const t = now();
    await c.env.DB.prepare('UPDATE badge_requests SET status = ?, reason = ?, decided_by = ?, decided_at = ? WHERE id = ?').bind(approve ? 'approved' : 'rejected', clip(b.reason, 300), c.get('staff').id, t, r.id).run();
    if (approve) {
      const days = Number(b.days) > 0 ? Math.min(Number(b.days), 3650) : null;
      await c.env.DB.prepare(`UPDATE badges SET status = 'revoked', updated_at = ? WHERE user_id = ? AND type = ? AND status != 'revoked'`).bind(t, r.user_id, r.type).run();
      await c.env.DB.prepare('INSERT INTO badges (id, user_id, type, granted_by, request_id, granted_at, expires_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(newId(), r.user_id, r.type, c.get('staff').id, r.id, t, days ? t + days * DAY : null, t).run();
    }
    await notifyBadge(c.env, r.user_id, approve ? `تم قبول طلبك وحصلت على ${BADGE_MAP[r.type].label} 🎉` : 'تمت مراجعة طلب التوثيق', approve ? ['تم قبول طلبك وحصلت على {0} 🎉', { t: BADGE_MAP[r.type].label }] : ['تمت مراجعة طلب التوثيق']);
    await log(c, approve ? 'badge_approve' : 'badge_reject', r.user_id, { type: r.type });
    return c.json({ ok: true });
  });
  async function notifyBadge(env, userId, body, bodyKey) {
    await hubPush(env, userId, { type: 'badges' });
    await sendPush(env, [userId], { title: 'عراق فيت', body, tk: { title: ['عراق فيت'], body: bodyKey }, data: { type: 'badges' } });
  }

  // ---------- صفحة المؤسس وحساب المالك ----------
  admin.get('/founder', need('owner'), async (c) => {
    const f = await founderConfig(c.env);
    const owner = await c.env.DB.prepare('SELECT * FROM staff WHERE id = ?').bind(OWNER_ID).first();
    return c.json({ ...f, kinds: VENTURE_KINDS, avatarUrl: f.avatarKey ? await signMedia(c.env, origin(c), f.avatarKey, 30 * DAY) : null, preview: await founderOut(c.env, origin(c)), hidden: !!(owner && owner.hidden), alias: owner ? owner.alias || '' : '' });
  });
  admin.put('/founder', need('owner'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const cur = await founderConfig(c.env);
    const url = (u) => { const v = clip(u, 300); return /^https:\/\/[^\s]+$/.test(v) ? v : null; };
    const next = {
      name: clip(b.name, 60) || cur.name, title: clip(b.title, 60) || 'المؤسس والمالك', tagline: clip(b.tagline, 120), kicker: clip(b.kicker, 40), bio: clip(b.bio, 3000),
      ventures: Array.isArray(b.ventures) ? b.ventures.slice(0, 30).map((v) => ({ name: clip(v && v.name, 60), kind: VENTURE_KINDS[v && v.kind] ? v.kind : 'platform', desc: clip(v && v.desc, 200), url: url(v && v.url), hidden: !!(v && v.hidden) })).filter((v) => v.name) : cur.ventures,
      sections: Array.isArray(b.sections) ? b.sections.slice(0, 20).map((x) => ({ title: clip(x && x.title, 80), body: clip(x && x.body, 4000), hidden: !!(x && x.hidden) })).filter((x) => x.title && x.body) : cur.sections || [],
      foundedAt: /^\d{4}-\d{2}-\d{2}$/.test(b.foundedAt || '') ? b.foundedAt : cur.foundedAt,
      achievements: (Array.isArray(b.achievements) ? b.achievements : []).slice(0, 20).map((a) => ({ title: clip(a.title, 120), date: clip(a.date, 20) })).filter((a) => a.title),
      avatarKey: b.avatarKey === null ? null : typeof b.avatarKey === 'string' && /^f\/[a-z0-9]+$/.test(b.avatarKey) ? b.avatarKey : cur.avatarKey,
      show: { bio: b.show?.bio !== false, achievements: b.show?.achievements !== false, founded: b.show?.founded !== false, stats: b.show?.stats !== false, ventures: b.show?.ventures !== false, sections: b.show?.sections !== false }
    };
    await setSetting(c.env, 'founder', next);
    await ensureOwner(c.env);
    await ensureFounder(c.env).catch(() => {});
    await c.env.DB.prepare('UPDATE staff SET name = ?, hidden = ?, alias = ?, avatar_key = ? WHERE id = ?').bind(next.name, b.hidden ? 1 : 0, clip(b.alias, 40) || null, next.avatarKey, OWNER_ID).run();
    await log(c, 'founder', null, '');
    return c.json({ ok: true, preview: await founderOut(c.env, origin(c)) });
  });
  admin.post('/founder/avatar', need('owner'), (c) => uploadImage(c, 'f'));

  // ---------- فريق الإشراف ----------
  admin.get('/staff', need('owner'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM staff ORDER BY created_at').all();
    return c.json({ items: results.map(staffOut), perms: PERMS });
  });
  function cleanPerms(p) {
    const out = {};
    for (const k of PERM_KEYS) if (p && p[k]) out[k] = true;
    out.badgeTypes = (Array.isArray(p && p.badgeTypes) ? p.badgeTypes : []).filter((t) => BADGE_MAP[t] && t !== 'founder');
    return out;
  }
  admin.post('/staff', need('owner'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const username = clip(b.username, 30).toLowerCase();
    if (!/^[a-z0-9_.]{3,30}$/.test(username) || username === 'owner') return err(c, 400, 'bad_username', 'اسم المستخدم: أحرف إنجليزية وأرقام فقط (3 أحرف على الأقل)');
    if (String(b.password || '').length < 8) return err(c, 400, 'weak', 'كلمة المرور 8 أحرف على الأقل');
    const name = clip(b.name, 40);
    if (!name) return err(c, 400, 'name', 'اكتب الاسم');
    const exists = await c.env.DB.prepare('SELECT id FROM staff WHERE username = ?').bind(username).first();
    if (exists) return err(c, 409, 'taken', 'اسم المستخدم مستخدم');
    const id = newId();
    await c.env.DB.prepare(`INSERT INTO staff (id, kind, name, username, pass_hash, perms, hidden, alias, created_at) VALUES (?, 'mod', ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, name, username, await hashPassword(String(b.password)), JSON.stringify(cleanPerms(b.perms)), b.hidden ? 1 : 0, clip(b.alias, 40) || null, now()).run();
    await log(c, 'staff_add', id, username);
    return c.json(staffOut(await c.env.DB.prepare('SELECT * FROM staff WHERE id = ?').bind(id).first()), 201);
  });
  admin.patch('/staff/:sid', need('owner'), async (c) => {
    const s = await c.env.DB.prepare(`SELECT * FROM staff WHERE id = ? AND kind = 'mod'`).bind(c.req.param('sid')).first();
    if (!s) return err(c, 404, 'not_found', 'غير موجود');
    const b = await c.req.json().catch(() => ({}));
    const pass = b.password ? (String(b.password).length >= 8 ? await hashPassword(String(b.password)) : null) : s.pass_hash;
    if (!pass) return err(c, 400, 'weak', 'كلمة المرور 8 أحرف على الأقل');
    const disabled = b.disabled === undefined ? s.disabled_at : b.disabled ? s.disabled_at || now() : null;
    await c.env.DB.prepare('UPDATE staff SET name = ?, perms = ?, pass_hash = ?, hidden = ?, alias = ?, disabled_at = ? WHERE id = ?')
      .bind(clip(b.name, 40) || s.name, b.perms ? JSON.stringify(cleanPerms(b.perms)) : s.perms, pass, b.hidden === undefined ? s.hidden : b.hidden ? 1 : 0, b.alias === undefined ? s.alias : clip(b.alias, 40) || null, disabled, s.id).run();
    if (disabled) await c.env.DB.prepare('DELETE FROM staff_sessions WHERE staff_id = ?').bind(s.id).run();
    await log(c, 'staff_edit', s.id, '');
    return c.json(staffOut(await c.env.DB.prepare('SELECT * FROM staff WHERE id = ?').bind(s.id).first()));
  });

  // ---------- التخزين (10 GB) ----------
  async function classify(env) {
    const users = new Map();
    for (const u of (await env.DB.prepare('SELECT id, name, avatar_key FROM users').all()).results) users.set(u.id, u);
    const avatars = new Set([...users.values()].map((u) => u.avatar_key).filter(Boolean));
    const ex = new Map();
    for (const e of (await env.DB.prepare('SELECT id, name, video_key, cover_key FROM exercises').all()).results) {
      if (e.video_key) ex.set(e.video_key, { id: e.id, name: e.name, part: 'video' });
      if (e.cover_key) ex.set(e.cover_key, { id: e.id, name: e.name, part: 'cover' });
    }
    const forum = new Map((await env.DB.prepare('SELECT id, username FROM forum_users').all()).results.map((f) => [f.id, '@' + f.username]));
    return { users, avatars, ex, forum };
  }
  function catOf(key, ct, ctx) {
    if (key.startsWith('x/')) return 'library';
    if (key.startsWith('s/')) return 'support';
    if (key.startsWith('u/') || key.startsWith('f/')) return 'app';
    if (key.startsWith('r/')) return 'replies';
    if (key.startsWith('p/')) return 'posts';
    if (key.startsWith('st/')) return 'stories';
    if (key.startsWith('v/')) return 'reels';
    if (key.startsWith('dm/')) return 'dms';
    if (key.startsWith('fa/')) return 'avatars';
    if (key.startsWith('m/')) {
      if (ctx.avatars.has(key)) return 'avatars';
      if (ct.startsWith('video/')) return 'videos';
      if (ct.startsWith('image/')) return 'images';
      if (ct.startsWith('audio/')) return 'voice';
      return 'files';
    }
    return 'other';
  }
  async function listAll(env) {
    const out = [];
    let cursor;
    for (let i = 0; i < 50; i++) {
      const r = await env.MEDIA.list({ cursor, limit: 1000, include: ['httpMetadata'] });
      for (const o of r.objects) out.push(o);
      if (!r.truncated) break;
      cursor = r.cursor;
    }
    return out;
  }
  admin.get('/storage', need('storage'), async (c) => {
    const objs = await listAll(c.env);
    const ctx = await classify(c.env);
    const cats = {};
    let used = 0;
    for (const o of objs) {
      const cat = catOf(o.key, o.httpMetadata?.contentType || '', ctx);
      cats[cat] = cats[cat] || { size: 0, count: 0 };
      cats[cat].size += o.size; cats[cat].count++;
      used += o.size;
    }
    return c.json({ quota: QUOTA, used, count: objs.length, cats });
  });
  admin.get('/storage/files', need('storage'), async (c) => {
    const want = c.req.query('cat') || 'all';
    const sort = c.req.query('sort') === 'date' ? 'date' : 'size';
    const objs = await listAll(c.env);
    const ctx = await classify(c.env);
    let rows = objs.map((o) => ({ o, cat: catOf(o.key, o.httpMetadata?.contentType || '', ctx) })).filter((r) => want === 'all' || r.cat === want);
    rows.sort((a, b) => (sort === 'date' ? b.o.uploaded - a.o.uploaded : b.o.size - a.o.size));
    rows = rows.slice(0, 300);
    const items = [];
    for (const { o, cat } of rows) {
      const ct = o.httpMetadata?.contentType || '';
      let owner = null, label = null;
      if (o.key.startsWith('m/')) { const u = ctx.users.get(o.key.split('/')[1]); owner = u ? u.name : o.key.split('/')[1]; }
      if (o.key.startsWith('x/')) { const e = ctx.ex.get(o.key); label = e ? `${e.name}${e.part === 'cover' ? ' (الغلاف)' : ''}` : 'غير مرتبط بتمرين'; owner = 'الكابتن'; }
      if (o.key.startsWith('s/')) owner = 'الدعم';
      if (/^(p|st|v|dm|fa)\//.test(o.key)) { const fid = o.key.split('/')[1]; owner = fid === 'founder' ? 'المؤسس' : (ctx.forum.get(fid) || fid); }
      items.push({ key: o.key, size: o.size, uploadedAt: new Date(o.uploaded).getTime(), type: ct, cat, owner, label, url: await signMedia(c.env, origin(c), o.key, DAY) });
    }
    return c.json({ items });
  });
  admin.post('/storage/delete', need('storage_delete'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const key = String(b.key || '');
    if (!/^[a-z]{1,2}\/[a-z0-9/]+$/.test(key)) return err(c, 400, 'bad_key', 'ملف غير صحيح');
    if (/^(p|st|v)\//.test(key)) {
      // ملفات المنتدى: نحذف المحتوى نفسه حتى ما يبقى منشور بدون ملف
      const p = await c.env.DB.prepare(`SELECT * FROM posts WHERE media LIKE ? AND deleted_at IS NULL`).bind(`%${key}%`).first(); if (p) await deletePost(c.env, p);
      const st = await c.env.DB.prepare('SELECT * FROM stories WHERE media_key = ?').bind(key).first(); if (st) await deleteStory(c.env, st);
      const r = await c.env.DB.prepare('SELECT * FROM reels WHERE (video_key = ? OR cover_key = ?) AND deleted_at IS NULL').bind(key, key).first(); if (r) await deleteReel(c.env, r);
    }
    // المكتبة مهمة: ما تنحذف إلا بكتابة «مسح»
    if (key.startsWith('x/') && String(b.confirm || '').trim() !== 'مسح') return err(c, 400, 'confirm', 'اكتب كلمة «مسح» لتأكيد حذف ملف من المكتبة');
    const head = await c.env.MEDIA.head(key);
    if (!head) return err(c, 404, 'not_found', 'الملف غير موجود');
    await c.env.MEDIA.delete(key);
    if (key.startsWith('x/')) {
      await c.env.DB.prepare('UPDATE exercises SET video_key = NULL WHERE video_key = ?').bind(key).run();
      await c.env.DB.prepare('UPDATE exercises SET cover_key = NULL WHERE cover_key = ?').bind(key).run();
    }
    if (key.startsWith('m/')) {
      await c.env.DB.prepare(`UPDATE messages SET media_meta = json_set(COALESCE(media_meta, '{}'), '$.removed', 1) WHERE media_key = ?`).bind(key).run();
      await c.env.DB.prepare('DELETE FROM media WHERE key = ?').bind(key).run();
      await c.env.DB.prepare('UPDATE users SET avatar_key = NULL WHERE avatar_key = ?').bind(key).run();
    }
    await log(c, 'file_delete', key, String(head.size));
    return c.json({ ok: true });
  });


  // ---------- المنتدى وومضات ----------
  const jj = (v, d) => { try { return JSON.parse(v || ''); } catch { return d; } };
  async function forumAuthors(env, ids) {
    const list = [...new Set(ids)].filter(Boolean);
    const map = new Map();
    if (!list.length) return map;
    const { results } = await env.DB.prepare(`SELECT id, user_id, username, name, kind, avatar_key FROM forum_users WHERE id IN (${list.map(() => '?').join(',')})`).bind(...list).all();
    for (const r of results) map.set(r.id, r);
    return map;
  }
  async function contentPreview(c, type, id) {
    if (type === 'post') { const p = await c.env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first(); if (!p) return null; const m = jj(p.media, []); return { text: p.body, deleted: !!p.deleted_at, media: await Promise.all(m.map(async (x) => ({ type: x.type, url: await signMedia(c.env, origin(c), x.key, DAY) }))), author: p.author_id, at: p.created_at }; }
    if (type === 'reel') { const r = await c.env.DB.prepare('SELECT * FROM reels WHERE id = ?').bind(id).first(); if (!r) return null; return { text: r.caption, deleted: !!r.deleted_at, media: r.deleted_at ? [] : [{ type: 'video', url: await signMedia(c.env, origin(c), r.video_key, DAY) }], author: r.author_id, at: r.created_at }; }
    if (type === 'story') { const s = await c.env.DB.prepare('SELECT * FROM stories WHERE id = ?').bind(id).first(); if (!s) return { text: '', deleted: true, media: [] }; return { text: jj(s.layers, []).filter((l) => l.type === 'text').map((l) => l.text).join(' · '), media: [{ type: s.kind, url: await signMedia(c.env, origin(c), s.media_key, DAY) }], author: s.author_id, at: s.created_at }; }
    if (type === 'comment') { const x = await c.env.DB.prepare('SELECT * FROM comments WHERE id = ?').bind(id).first(); if (!x) return null; return { text: x.body, deleted: !!x.deleted_at, media: [], author: x.author_id, at: x.created_at, parent: { type: x.target_type, id: x.target_id } }; }
    if (type === 'dm') { const x = await c.env.DB.prepare('SELECT * FROM dm_messages WHERE id = ?').bind(id).first(); if (!x) return null; return { text: x.body, deleted: !!x.deleted_at, media: x.media_key && !x.deleted_at ? [{ type: (jj(x.media_meta, {}).type) || 'image', url: await signMedia(c.env, origin(c), x.media_key, DAY) }] : [], author: x.sender, at: x.created_at }; }
    if (type === 'user') { const u = await c.env.DB.prepare('SELECT * FROM forum_users WHERE id = ?').bind(id).first(); if (!u) return null; return { text: `${u.name} @${u.username}\n${u.bio || ''}`, media: u.avatar_key ? [{ type: 'image', url: await signMedia(c.env, origin(c), u.avatar_key, DAY) }] : [], author: u.id, at: u.created_at }; }
    return null;
  }
  async function deleteContent(env, type, id) {
    if (type === 'post') { const p = await env.DB.prepare('SELECT * FROM posts WHERE id = ? AND deleted_at IS NULL').bind(id).first(); if (p) await deletePost(env, p); return !!p; }
    if (type === 'reel') { const r = await env.DB.prepare('SELECT * FROM reels WHERE id = ? AND deleted_at IS NULL').bind(id).first(); if (r) await deleteReel(env, r); return !!r; }
    if (type === 'story') { const st = await env.DB.prepare('SELECT * FROM stories WHERE id = ?').bind(id).first(); if (st) await deleteStory(env, st); return !!st; }
    if (type === 'comment') {
      const x = await env.DB.prepare('SELECT * FROM comments WHERE id = ? AND deleted_at IS NULL').bind(id).first();
      if (!x) return false;
      await env.DB.batch([env.DB.prepare('UPDATE comments SET deleted_at = ? WHERE id = ?').bind(now(), id), env.DB.prepare(`UPDATE ${x.target_type === 'reel' ? 'reels' : 'posts'} SET comment_count = max(0, comment_count - 1) WHERE id = ?`).bind(x.target_id)]);
      return true;
    }
    if (type === 'dm') { const x = await env.DB.prepare('SELECT * FROM dm_messages WHERE id = ?').bind(id).first(); if (!x) return false; if (x.media_key) await env.MEDIA.delete(x.media_key); await env.DB.prepare(`UPDATE dm_messages SET deleted_at = ?, body = '' WHERE id = ?`).bind(now(), id).run(); return true; }
    return false;
  }
  admin.get('/forum/reports', need('forum'), async (c) => {
    const status = c.req.query('status') || 'open';
    const { results } = await c.env.DB.prepare(`SELECT * FROM reports ${status === 'all' ? '' : 'WHERE status = ?'} ORDER BY created_at DESC LIMIT 200`).bind(...(status === 'all' ? [] : [status])).all();
    const au = await forumAuthors(c.env, results.flatMap((r) => [r.reporter, r.target_author]));
    const items = [];
    for (const r of results) {
      const a = au.get(r.target_author), rp = au.get(r.reporter);
      items.push({ id: r.id, type: r.target_type, targetId: r.target_id, reason: r.reason, note: r.note, status: r.status, at: r.created_at, handledAt: r.handled_at,
        reporter: rp ? { id: rp.id, name: rp.name, username: rp.username } : null, author: a ? { id: a.id, name: a.name, username: a.username, userId: a.user_id } : null,
        content: await contentPreview(c, r.target_type, r.target_id) });
    }
    return c.json({ items });
  });
  admin.post('/forum/reports/:rid', need('forum'), async (c) => {
    const r = await c.env.DB.prepare('SELECT * FROM reports WHERE id = ?').bind(c.req.param('rid')).first();
    if (!r) return err(c, 404, 'not_found', 'البلاغ غير موجود');
    const b = await c.req.json().catch(() => ({}));
    if (b.action === 'delete' || b.action === 'delete_ban') await deleteContent(c.env, r.target_type, r.target_id);
    if (b.action === 'delete_ban' && r.target_author) {
      const days = Number(b.days) > 0 ? Math.min(Number(b.days), 3650) : 3650;
      await c.env.DB.prepare('UPDATE forum_users SET post_ban_until = ?, post_ban_reason = ? WHERE id = ?').bind(now() + days * DAY, clip(b.reason, 200) || r.reason, r.target_author).run();
    }
    // كل البلاغات على نفس المحتوى تنقفل سوية
    await c.env.DB.prepare(`UPDATE reports SET status = 'done', handled_by = ?, handled_at = ? WHERE target_type = ? AND target_id = ? AND status = 'open'`).bind(c.get('staff').id, now(), r.target_type, r.target_id).run();
    await log(c, 'report_' + (b.action || 'dismiss'), r.target_id, r.target_type);
    return c.json({ ok: true });
  });
  admin.get('/forum/content', need('forum'), async (c) => {
    const type = ['posts', 'reels', 'stories', 'comments'].includes(c.req.query('type')) ? c.req.query('type') : 'posts';
    const q = clip(c.req.query('q'), 60);
    const where = type === 'stories' ? '1=1' : 'deleted_at IS NULL';
    const textCol = { posts: 'body', reels: 'caption', comments: 'body', stories: 'layers' }[type];
    const { results } = await c.env.DB.prepare(`SELECT * FROM ${type} WHERE ${where} ${q ? `AND ${textCol} LIKE ?` : ''} ORDER BY created_at DESC LIMIT 150`).bind(...(q ? [`%${q}%`] : [])).all();
    const au = await forumAuthors(c.env, results.map((r) => r.author_id));
    const single = { posts: 'post', reels: 'reel', stories: 'story', comments: 'comment' }[type];
    const items = [];
    for (const r of results) {
      const a = au.get(r.author_id);
      const pv = await contentPreview(c, single, r.id);
      items.push({ id: r.id, type: single, text: pv ? pv.text : '', media: pv ? pv.media : [], at: r.created_at, alias: r.as_alias || null, likes: r.like_count || 0, comments: r.comment_count || 0, views: r.views || r.view_count || 0,
        author: a ? { id: a.id, name: a.name, username: a.username, userId: a.user_id } : null, expiresAt: type === 'stories' ? r.expires_at : null, deleteAt: type === 'posts' ? r.created_at + KEEP_DAYS * DAY : type === 'stories' ? r.expires_at + KEEP_DAYS * DAY : null });
    }
    return c.json({ items });
  });
  admin.post('/forum/content/delete', need('forum'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    if (!(await deleteContent(c.env, String(b.type), String(b.id)))) return err(c, 404, 'not_found', 'غير موجود');
    await log(c, 'forum_delete', b.id, b.type);
    return c.json({ ok: true });
  });
  admin.get('/forum/users', need('forum'), async (c) => {
    const q = clip(c.req.query('q'), 60).replace(/^@/, '');
    const { results } = await c.env.DB.prepare(`SELECT f.*, (SELECT count(*) FROM posts WHERE author_id = f.id AND deleted_at IS NULL) AS posts, (SELECT count(*) FROM reels WHERE author_id = f.id AND deleted_at IS NULL) AS reels, (SELECT count(*) FROM reports WHERE target_author = f.id) AS reported FROM forum_users f ${q ? 'WHERE f.username LIKE ? OR f.name LIKE ?' : ''} ORDER BY f.created_at DESC LIMIT 300`).bind(...(q ? [`%${q.toLowerCase()}%`, `%${q}%`] : [])).all();
    const t = now();
    const items = [];
    for (const f of results) items.push({ id: f.id, userId: f.user_id, kind: f.user_id === COACH_ID ? 'coach' : f.kind, username: f.username, name: f.name, email: f.email, avatarUrl: f.avatar_key ? await signMedia(c.env, origin(c), f.avatar_key, DAY) : null,
      createdAt: f.created_at, lastSeenAt: f.last_seen_at, posts: f.posts, reels: f.reels, reported: f.reported, featured: !!f.featured,
      postBan: f.post_ban_until && f.post_ban_until > t ? { until: f.post_ban_until, reason: f.post_ban_reason || '' } : null,
      priority: f.priority_until && f.priority_until > t ? { until: f.priority_until > 8e15 ? null : f.priority_until, scope: f.priority_scope } : null });
    return c.json({ items });
  });
  admin.patch('/forum/users/:fid', need('forum'), async (c) => {
    const f = await c.env.DB.prepare('SELECT * FROM forum_users WHERE id = ?').bind(c.req.param('fid')).first();
    if (!f) return err(c, 404, 'not_found', 'الحساب غير موجود');
    const b = await c.req.json().catch(() => ({}));
    const t = now();
    let banUntil = f.post_ban_until, banReason = f.post_ban_reason, pUntil = f.priority_until, pScope = f.priority_scope, featured = f.featured, pass = f.pass_hash;
    if (b.postBanDays !== undefined) { const d = Number(b.postBanDays); banUntil = d > 0 ? t + Math.min(d, 3650) * DAY : d < 0 ? t + 3650 * DAY : null; banReason = banUntil ? clip(b.postBanReason, 200) : null; }
    if (b.priorityDays !== undefined) { const d = Number(b.priorityDays); pUntil = d > 0 ? t + Math.min(d, 3650) * DAY : d < 0 ? 9000000000000000 : null; pScope = pUntil ? (['posts', 'comments', 'stories', 'reels', 'all'].includes(b.priorityScope) ? b.priorityScope : 'all') : null; }
    if (b.featured !== undefined) featured = b.featured ? 1 : 0;
    // تغيير اسم المستخدم: يوصله تنبيه أول ما يفتح المجتمع
    let username = f.username, notice = f.username_notice;
    if (b.username !== undefined && String(b.username).toLowerCase().replace(/^@/, '') !== f.username) {
      const u = clip(b.username, 24).toLowerCase().replace(/^@/, '');
      if (!USERNAME_RE.test(u)) return err(c, 400, 'bad_username', 'اسم المستخدم: أحرف إنجليزية صغيرة وأرقام والرمزان _ و . (من 3 إلى 24)');
      if (await c.env.DB.prepare('SELECT id FROM forum_users WHERE username = ? AND id != ?').bind(u, f.id).first()) return err(c, 409, 'taken', 'هذا الاسم مستخدم');
      notice = JSON.stringify({ from: f.username, to: u, at: t });
      username = u;
    }
    if (b.password) {
      if (String(b.password).length < 8) return err(c, 400, 'weak', 'كلمة المرور 8 أحرف على الأقل');
      pass = await forumHash(String(b.password));
      await c.env.DB.prepare('DELETE FROM forum_sessions WHERE forum_id = ?').bind(f.id).run();
    }
    await c.env.DB.prepare('UPDATE forum_users SET post_ban_until = ?, post_ban_reason = ?, priority_until = ?, priority_scope = ?, featured = ?, pass_hash = ?, username = ?, username_notice = ? WHERE id = ?').bind(banUntil, banReason, pUntil, pScope, featured, pass, username, notice, f.id).run();
    await log(c, 'forum_user', f.id, Object.keys(b).filter((k) => k !== 'password').concat(b.password ? ['password_reset'] : []).join(','));
    return c.json({ ok: true });
  });
  // حذف حساب المجتمع نهائياً (حسابه بالتطبيق وملفاته عند المدرب ما تنمس)
  admin.delete('/forum/users/:fid', need('forum'), async (c) => {
    const f = await c.env.DB.prepare('SELECT * FROM forum_users WHERE id = ?').bind(c.req.param('fid')).first();
    if (!f) return err(c, 404, 'not_found', 'الحساب غير موجود');
    if (f.kind !== 'user') return err(c, 403, 'forbidden', 'هذا الحساب ما ينحذف');
    await purgeForumAccount(c.env, f);
    await log(c, 'forum_user_delete', f.id, '@' + f.username);
    return c.json({ ok: true });
  });
  admin.get('/forum/settings', need('forum'), async (c) => {
    const s = (await getSetting(c.env, 'forum_settings', {})) || {};
    return c.json({ rules: Array.isArray(s.rules) && s.rules.length ? s.rules : DEFAULT_RULES, supportEmail: s.supportEmail || '' });
  });
  admin.put('/forum/settings', need('forum'), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const rules = (Array.isArray(b.rules) ? b.rules : []).map((r) => clip(r, 300)).filter(Boolean).slice(0, 20);
    const email = clip(b.supportEmail, 120);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err(c, 400, 'email', 'البريد غير صحيح');
    await setSetting(c.env, 'forum_settings', { rules, supportEmail: email });
    await log(c, 'forum_settings', null, '');
    return c.json({ ok: true });
  });
  // المؤسس ينشر من اللوحة: باسمه وشارته، أو بهوية مخفية باسم يختاره
  admin.post('/forum/founder/upload/:kind{post|story}', need('owner'), async (c) => {
    const ct = (c.req.header('content-type') || '').split(';')[0].trim();
    if (!['image/jpeg', 'image/png', 'image/webp', 'video/mp4', 'video/quicktime'].includes(ct)) return err(c, 415, 'bad_type', 'نوع الملف غير مدعوم');
    const key = `${c.req.param('kind') === 'story' ? 'st' : 'p'}/founder/${newId()}`;
    const obj = await c.env.MEDIA.put(key, c.req.raw.body, { httpMetadata: { contentType: ct } });
    if (!obj || obj.size > 40 * 1024 * 1024) { await c.env.MEDIA.delete(key); return err(c, 413, 'too_large', 'الملف كبير (الحد الأقصى 40 ميغابايت)'); }
    return c.json({ key, type: ct.startsWith('video/') ? 'video' : 'image' }, 201);
  });
  admin.post('/forum/founder/:what{post|story|comment}', need('owner'), async (c) => {
    await ensureFounder(c.env);
    const b = await c.req.json().catch(() => ({}));
    const alias = b.hidden ? clip(b.alias, 40) || 'فريق عراق فيت' : null;
    const t = now();
    const what = c.req.param('what');
    if (what === 'post') {
      const media = [];
      for (const m of (Array.isArray(b.media) ? b.media : []).slice(0, 10)) { if (String(m.key || '').startsWith('p/founder/')) media.push({ key: m.key, type: m.type === 'video' ? 'video' : 'image' }); }
      const body = clip(b.body, 3000);
      if (!body && !media.length) return err(c, 400, 'empty', 'المنشور فارغ');
      const id = newId();
      await c.env.DB.prepare('INSERT INTO posts (id, author_id, body, media, comments_locked, as_alias, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, 'founder', body, JSON.stringify(media), b.commentsLocked ? 1 : 0, alias, t).run();
      await log(c, 'founder_post', id, alias || '');
      return c.json({ id }, 201);
    }
    if (what === 'story') {
      if (!String(b.key || '').startsWith('st/founder/')) return err(c, 400, 'bad_media', 'ارفع صورة أو فيديو');
      const layers = b.text ? [{ type: 'text', text: clip(b.text, 200), x: 0.5, y: 0.8, size: 28, color: '#FFFFFF', bg: '#000000', rot: 0, scale: 1 }] : [];
      const id = newId();
      await c.env.DB.prepare('INSERT INTO stories (id, author_id, media_key, kind, layers, protected, as_alias, created_at, expires_at) VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)').bind(id, 'founder', b.key, b.type === 'video' ? 'video' : 'image', JSON.stringify(layers), alias, t, t + DAY).run();
      await log(c, 'founder_story', id, alias || '');
      return c.json({ id }, 201);
    }
    const table = b.type === 'reel' ? 'reels' : 'posts';
    const row = await c.env.DB.prepare(`SELECT id, author_id FROM ${table} WHERE id = ? AND deleted_at IS NULL`).bind(String(b.id || '')).first();
    if (!row) return err(c, 404, 'not_found', 'المنشور غير موجود');
    const body = clip(b.body, 1000);
    if (!body) return err(c, 400, 'empty', 'التعليق فارغ');
    const id = newId();
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO comments (id, target_type, target_id, author_id, body, as_alias, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, b.type === 'reel' ? 'reel' : 'post', row.id, 'founder', body, alias, t),
      c.env.DB.prepare(`UPDATE ${table} SET comment_count = comment_count + 1 WHERE id = ?`).bind(row.id)
    ]);
    await log(c, 'founder_comment', row.id, alias || '');
    return c.json({ id }, 201);
  });

  // ---------- السجل ----------
  admin.get('/log', need('log'), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT l.*, s.name AS staff_name FROM admin_log l LEFT JOIN staff s ON s.id = l.staff_id ORDER BY l.created_at DESC LIMIT 300').all();
    return c.json({ items: results.map((l) => ({ id: l.id, staff: l.staff_name || l.staff_id, action: l.action, target: l.target, detail: l.detail, at: l.created_at })) });
  });

  app.route('/admin/api', admin);
}

// شارات انتهت صلاحيتها: إشعار مرة وحدة (يشتغل مع المهام الدورية)
export async function runBadgeExpiry(env) {
  const t = now();
  const { results } = await env.DB.prepare(`SELECT * FROM badges WHERE status = 'active' AND expires_at IS NOT NULL AND expires_at <= ? AND expiry_notified = 0 LIMIT 100`).bind(t).all();
  for (const b of results) {
    await env.DB.prepare('UPDATE badges SET expiry_notified = 1 WHERE id = ?').bind(b.id).run();
    const label = (BADGE_MAP[b.type] || {}).label || 'الشارة';
    await hubPush(env, b.user_id, { type: 'badges' });
    await sendPush(env, [b.user_id], { title: 'عراق فيت', body: `انتهت صلاحية ${label}، تقدر تقدّم طلب تجديد`, tk: { title: ['عراق فيت'], body: ['انتهت صلاحية {0}، ويمكنك تقديم طلب تجديد', { t: label }] }, data: { type: 'badges' } });
  }
  // تنظيف الجلسات المنتهية للوحة
  await env.DB.prepare('DELETE FROM staff_sessions WHERE expires_at < ?').bind(t).run();
  return results.length;
}
