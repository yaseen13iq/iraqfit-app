// المرحلة الرابعة: المنتدى (منشورات، تعليقات، لايكات)، القصص، ومضات، الصداقة والمتابعة، الرسائل الخاصة، البلاغات، التصنيف
// كل شي هنا يشتغل بس إذا المالك أظهر الميزة من لوحة التحكم
import { Hono } from 'hono';
import { COACH_ID, DAY, now, newId, newToken, sha256, safeEqual, clip, getSetting, rateLimit, signMedia, b64url } from './lib.js';
import { featuresFor, activeBan, badgeMap, FOUNDER_DEFAULT } from './platform.js';
import { photoVisible } from './privacy.js';
import { hubPush, sendPush } from './notify.js';

const SESSION_DAYS = 365;
const STORY_MS = DAY;
export const KEEP_DAYS = 60; // المنشورات والقصص تنحذف بعد 60 يوم (مؤقتاً لحد ما تكبر المساحة)
const UP = {
  post: { prefix: 'p', max: 12, types: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime'] },
  story: { prefix: 'st', max: 40, types: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime'] },
  reel: { prefix: 'v', max: 60, types: ['video/mp4', 'video/quicktime', 'image/jpeg', 'image/png', 'image/webp'] },
  dm: { prefix: 'dm', max: 25, types: ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'video/mp4', 'video/quicktime'] },
  avatar: { prefix: 'fa', max: 6, types: ['image/jpeg', 'image/png', 'image/webp'] }
};
export const DEFAULT_RULES = [
  'احترم الجميع: لا سبّ ولا تنمّر ولا تحريض.',
  'لا محتوى خادش أو عنصري أو طائفي.',
  'لا إعلانات ولا بيع دون موافقة الإدارة.',
  'لا تنشر معلومات خاصة لأي شخص بدون إذنه.',
  'البلاغ الكاذب يعرّض حسابك للحظر.',
  'يحق للإدارة حذف أي محتوى أو إيقاف أي حساب يخالف القواعد.'
];
const REPORT_REASONS = ['إساءة أو تنمّر', 'محتوى غير لائق', 'إزعاج أو سبام', 'معلومات كاذبة', 'انتحال شخصية', 'غير ذلك'];
export const USERNAME_RE = /^[a-z0-9_.]{3,24}$/;
export const RESERVED = ['admin', 'owner', 'founder', 'iraqfit', 'support', 'coach', 'help', 'official', 'moderator', 'mod'];

// ---------- كلمات السر ----------
async function pbkdf2(password, salt, iter = 20000) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: iter }, key, 256);
  return b64url(new Uint8Array(bits));
}
export async function hashPassword(pw) { const salt = newToken().slice(0, 22); return `pbkdf2$20000$${salt}$${await pbkdf2(pw, salt)}`; }
async function checkPassword(pw, stored) {
  const [alg, iter, salt, hash] = String(stored || '').split('$');
  if (alg !== 'pbkdf2' || !salt || !hash) return false;
  return safeEqual(await pbkdf2(pw, salt, Number(iter) || 20000), hash);
}
const j = (v, d) => { try { return JSON.parse(v || ''); } catch { return d; } };
const PRIV_DEFAULT = { dm: 'all', hideFollows: false, protectStories: true };
export const privOf = (f) => ({ ...PRIV_DEFAULT, ...j(f && f.privacy, {}) });
const pair = (x, y) => (x < y ? [x, y] : [y, x]);
const prio = (f, scope, t = now()) => !!(f && f.priority_until && f.priority_until > t && (f.priority_scope === 'all' || f.priority_scope === scope));

// حساب المؤسس بالمجتمع: اسمه يجي من إعدادات المؤسس باللوحة (منفصل تماماً عن حساب الكابتن)
export async function ensureFounder(env) {
  const f = { ...FOUNDER_DEFAULT, ...((await getSetting(env, 'founder', {})) || {}) };
  await env.DB.prepare(`INSERT OR IGNORE INTO forum_users (id, kind, username, name, featured, rules_at, created_at, priority_until, priority_scope) VALUES ('founder', 'founder', 'founder', ?, 1, ?, ?, 9000000000000000, 'all')`).bind(f.name, now(), now()).run();
  await env.DB.prepare(`UPDATE forum_users SET name = ? WHERE id = 'founder' AND name != ?`).bind(f.name, f.name).run();
}

export function registerForum(app, h) {
  const { auth, err, origin } = h;
  const f = new Hono();
  const R = (c, status, code, message, extra) => c.json({ error: code, message, ...(extra || {}) }, status);

  // ---------- الدخول: جلسة التطبيق + جلسة المنتدى ----------
  f.use('*', auth());
  f.use('*', async (c, next) => {
    const u = c.get('user');
    const feats = await featuresFor(c.env, u);
    c.set('feats', feats);
    // المنتدى وومضات يشتركون بنفس الحساب: الحساب يشتغل إذا وحدة منهن ظاهرة، وأقسام المنتدى تحتاج المنتدى نفسه
    const p = c.req.path;
    if (!p.startsWith('/forum/config')) {
      if (!feats.forum.on && !feats.reels.on) return R(c, 403, 'feature_off', 'المنتدى غير متاح حالياً', { feature: 'forum' });
      if (!feats.forum.on && /^\/forum\/(feed|posts|stories|dms|rankings|friend-requests)/.test(p)) return R(c, 403, 'feature_off', 'المنتدى غير متاح حالياً', { feature: 'forum' });
    }
    const ban = activeBan(u);
    if (ban && (ban.scope === 'forum' || ban.scope === 'app')) return R(c, 403, 'forum_banned', 'حسابك موقوف من المنتدى', { ban });
    const tok = c.req.header('x-forum-token') || '';
    if (tok.length >= 20) {
      const me = await c.env.DB.prepare('SELECT f.* FROM forum_sessions s JOIN forum_users f ON f.id = s.forum_id WHERE s.token_hash = ? AND s.expires_at > ?').bind(await sha256('fs:' + tok), now()).first();
      if (me) {
        c.set('fme', me);
        if (!me.last_seen_at || now() - me.last_seen_at > 60000) await c.env.DB.prepare('UPDATE forum_users SET last_seen_at = ? WHERE id = ?').bind(now(), me.id).run();
      }
    }
    await next();
  });
  const need = (c) => {
    const me = c.get('fme');
    if (!me) return R(c, 401, 'forum_login', 'سجّل الدخول بحساب المنتدى');
    if (!me.rules_at) return R(c, 403, 'rules', 'وافق على شروط المنتدى أولاً');
    return null;
  };
  const canPost = (c) => {
    const me = c.get('fme');
    if (me.post_ban_until && me.post_ban_until > now()) return R(c, 403, 'post_banned', me.post_ban_reason ? `النشر موقوف عن حسابك: ${me.post_ban_reason}` : 'النشر موقوف عن حسابك', { until: me.post_ban_until });
    return null;
  };
  const sub = (c, k) => (c.get('feats')[k] || { on: true }).on;

  // ---------- أدوات العرض ----------
  async function relCache(env, meId) {
    if (!meId) return { blocked: new Set(), blockedMe: new Set(), hideFromMe: new Set(), noStoryFromMe: new Set(), friends: new Set(), following: new Set() };
    const [b1, b2, hd, fr, fo] = await Promise.all([
      env.DB.prepare('SELECT blocked FROM blocks WHERE blocker = ?').bind(meId).all(),
      env.DB.prepare('SELECT blocker FROM blocks WHERE blocked = ?').bind(meId).all(),
      env.DB.prepare('SELECT owner, no_story, no_posts FROM hides WHERE target = ?').bind(meId).all(),
      env.DB.prepare(`SELECT a, b FROM friends WHERE (a = ? OR b = ?) AND status = 'accepted'`).bind(meId, meId).all(),
      env.DB.prepare('SELECT followee FROM follows WHERE follower = ?').bind(meId).all()
    ]);
    return {
      blocked: new Set(b1.results.map((r) => r.blocked)), blockedMe: new Set(b2.results.map((r) => r.blocker)),
      hideFromMe: new Set(hd.results.filter((r) => r.no_posts).map((r) => r.owner)), noStoryFromMe: new Set(hd.results.filter((r) => r.no_story).map((r) => r.owner)),
      friends: new Set(fr.results.map((r) => (r.a === meId ? r.b : r.a))), following: new Set(fo.results.map((r) => r.followee))
    };
  }
  const hiddenAuthor = (rel, id) => rel.blocked.has(id) || rel.blockedMe.has(id) || rel.hideFromMe.has(id);

  async function rankMap(env) {
    const { results } = await env.DB.prepare('SELECT forum_id FROM rankings ORDER BY change DESC, workouts30 DESC, shared_at ASC LIMIT 50').all();
    return new Map(results.map((r, i) => [r.forum_id, i + 1]));
  }
  // ملف مختصر لصاحب منشور أو تعليق
  async function authors(c, ids, opts = {}) {
    const list = [...new Set(ids)].filter(Boolean);
    const map = new Map();
    if (!list.length) return map;
    const { results } = await c.env.DB.prepare(`SELECT f.*, u.privacy AS app_privacy, u.role AS app_role FROM forum_users f LEFT JOIN users u ON u.id = f.user_id WHERE f.id IN (${list.map(() => '?').join(',')})`).bind(...list).all();
    const badges = await badgeMap(c.env, results.map((r) => r.user_id).filter(Boolean), 'forum');
    const ranks = opts.ranks || (await rankMap(c.env));
    const me = c.get('fme');
    const rel = opts.rel || (await relCache(c.env, me && me.id));
    const viewerIsCoach = c.get('user').role === 'coach';
    for (const r of results) {
      let avatarUrl = null;
      if (r.avatar_key) {
        const own = me && me.id === r.id;
        const ok = own || r.kind !== 'user' ? true : photoVisible(r.app_privacy || '{}', { viewerIsCoach, isFriend: rel.friends.has(r.id) });
        if (ok) avatarUrl = await signMedia(c.env, origin(c), r.avatar_key, 30 * DAY);
      }
      const b = r.kind === 'founder' ? [{ type: 'founder', label: 'المؤسس والمالك' }] : badges.get(r.user_id) || [];
      map.set(r.id, {
        id: r.id, username: r.username, name: r.name, avatarUrl, kind: r.kind === 'user' && r.user_id === COACH_ID ? 'coach' : r.kind,
        featured: !!r.featured, badges: b, rank: ranks.get(r.id) || null
      });
    }
    return map;
  }
  const aliasAuthor = (alias) => ({ id: null, username: null, name: alias || 'فريق عراق فيت', avatarUrl: null, kind: 'alias', featured: false, badges: [], rank: null });
  async function mediaOut(env, o, list) {
    const out = [];
    for (const m of list || []) out.push({ type: m.type, url: await signMedia(env, o, m.key, 7 * DAY), width: m.width || null, height: m.height || null, duration: m.duration || null });
    return out;
  }
  async function likedSet(env, type, ids, meId) {
    if (!meId || !ids.length) return new Set();
    const { results } = await env.DB.prepare(`SELECT target_id FROM likes WHERE target_type = ? AND user_id = ? AND target_id IN (${ids.map(() => '?').join(',')})`).bind(type, meId, ...ids).all();
    return new Set(results.map((r) => r.target_id));
  }
  // الاستطلاع: الخيارات وعدد الأصوات وصوتي
  async function pollsOut(env, rows, meId) {
    const ids = rows.filter((p) => p.poll).map((p) => p.id);
    const out = new Map();
    if (!ids.length) return out;
    const ph = ids.map(() => '?').join(',');
    const counts = (await env.DB.prepare(`SELECT post_id, option, count(*) AS n FROM poll_votes WHERE post_id IN (${ph}) GROUP BY post_id, option`).bind(...ids).all()).results;
    const mine = meId ? (await env.DB.prepare(`SELECT post_id, option FROM poll_votes WHERE user_id = ? AND post_id IN (${ph})`).bind(meId, ...ids).all()).results : [];
    for (const p of rows) {
      if (!p.poll) continue;
      const poll = j(p.poll, null);
      if (!poll || !Array.isArray(poll.options)) continue;
      const votes = poll.options.map((_, i) => (counts.find((x) => x.post_id === p.id && x.option === i) || { n: 0 }).n);
      const my = mine.find((x) => x.post_id === p.id);
      out.set(p.id, { options: poll.options.map((t, i) => ({ text: t, votes: votes[i] })), total: votes.reduce((a, b) => a + b, 0), mine: my ? my.option : null, endsAt: poll.endsAt, closed: now() > poll.endsAt });
    }
    return out;
  }
  async function postsOut(c, rows, rel) {
    const me = c.get('fme');
    const au = await authors(c, rows.map((p) => p.author_id), { rel });
    const liked = await likedSet(c.env, 'post', rows.map((p) => p.id), me && me.id);
    const polls = await pollsOut(c.env, rows, me && me.id);
    const out = [];
    for (const p of rows) {
      out.push({
        id: p.id, body: p.body, media: await mediaOut(c.env, origin(c), j(p.media, [])), createdAt: p.created_at,
        author: p.as_alias ? aliasAuthor(p.as_alias) : au.get(p.author_id), mine: !!(me && p.author_id === me.id),
        likes: p.like_count, comments: p.comment_count, liked: liked.has(p.id), commentsLocked: !!p.comments_locked,
        priority: !!p._prio, expiresAt: p.created_at + KEEP_DAYS * DAY, poll: polls.get(p.id) || null
      });
    }
    return out;
  }
  async function notify(env, forumId, actorId, type, targetType, targetId, body) {
    if (!forumId || forumId === actorId) return;
    await env.DB.prepare('INSERT INTO forum_notifs (id, forum_id, actor_id, type, target_type, target_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(newId(), forumId, actorId, type, targetType || null, targetId || null, clip(body, 140) || null, now()).run();
    const fu = await env.DB.prepare('SELECT user_id FROM forum_users WHERE id = ?').bind(forumId).first();
    if (fu && fu.user_id) await hubPush(env, fu.user_id, { type: 'forum.notif' });
  }
  async function pushTo(env, forumId, title, body, data) {
    const fu = await env.DB.prepare('SELECT user_id FROM forum_users WHERE id = ?').bind(forumId).first();
    if (fu && fu.user_id) await sendPush(env, [fu.user_id], { title, body, data, tk: { title: [title], body: [body] } });
  }

  // ---------- الإعدادات العامة ----------
  f.get('/config', async (c) => {
    const s = (await getSetting(c.env, 'forum_settings', {})) || {};
    return c.json({ rules: Array.isArray(s.rules) && s.rules.length ? s.rules : DEFAULT_RULES, supportEmail: s.supportEmail || '', reasons: REPORT_REASONS, keepDays: KEEP_DAYS, features: { forum: sub(c, 'forum'), stories: sub(c, 'stories'), reels: sub(c, 'reels') } });
  });

  // ---------- الحساب ----------
  f.get('/username/:u', async (c) => {
    const u = String(c.req.param('u') || '').toLowerCase();
    if (!USERNAME_RE.test(u)) return c.json({ valid: false, available: false, message: 'اسم المستخدم: أحرف إنجليزية صغيرة وأرقام والرمزان _ و . (من 3 إلى 24)' });
    if (RESERVED.includes(u)) return c.json({ valid: true, available: false, message: 'هذا الاسم محجوز' });
    const row = await c.env.DB.prepare('SELECT id FROM forum_users WHERE username = ?').bind(u).first();
    return c.json({ valid: true, available: !row, message: row ? 'هذا الاسم مستخدم' : 'الاسم متاح' });
  });
  async function newSession(env, forumId) {
    const token = newToken();
    await env.DB.prepare('INSERT INTO forum_sessions (token_hash, forum_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256('fs:' + token), forumId, now(), now() + SESSION_DAYS * DAY).run();
    return token;
  }
  f.post('/signup', async (c) => {
    const u = c.get('user');
    if (!(await rateLimit(c.env, 'fsignup:' + u.id, 5, 3600000))) return R(c, 429, 'rate_limited', 'محاولات كثيرة، انتظر قليلاً');
    const has = await c.env.DB.prepare('SELECT username FROM forum_users WHERE user_id = ?').bind(u.id).first();
    if (has) return R(c, 409, 'has_account', `عندك حساب منتدى من قبل (@${has.username})، سجّل دخول بيه`);
    const b = await c.req.json().catch(() => ({}));
    const username = clip(b.username, 24).toLowerCase();
    const name = clip(b.name, 40);
    const email = clip(b.email, 120).toLowerCase();
    if (name.length < 2) return R(c, 400, 'name', 'اكتب اسمك');
    if (!USERNAME_RE.test(username) || RESERVED.includes(username)) return R(c, 400, 'username', 'اسم المستخدم غير صالح');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return R(c, 400, 'email', 'أدخل بريداً إلكترونياً صحيحاً');
    if (String(b.password || '').length < 8) return R(c, 400, 'password', 'كلمة المرور 8 أحرف على الأقل');
    if (await c.env.DB.prepare('SELECT id FROM forum_users WHERE username = ?').bind(username).first()) return R(c, 409, 'taken', 'هذا الاسم مستخدم');
    const id = newId();
    const coach = u.role === 'coach';
    await c.env.DB.prepare('INSERT INTO forum_users (id, user_id, username, name, email, pass_hash, featured, priority_until, priority_scope, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, u.id, username, name, email, await hashPassword(String(b.password)), coach ? 1 : 0, coach ? 9000000000000000 : null, coach ? 'all' : null, now()).run();
    return c.json({ token: await newSession(c.env, id), me: await meOut(c, await c.env.DB.prepare('SELECT * FROM forum_users WHERE id = ?').bind(id).first()) }, 201);
  });
  // حساب واحد: حساب المجتمع مربوط بحساب التطبيق، فإذا دخل من جهاز جديد يرجع لحسابه بدون ما يكتب كلمة المرور
  f.post('/resume', async (c) => {
    const u = c.get('user');
    const row = await c.env.DB.prepare(`SELECT * FROM forum_users WHERE user_id = ? AND kind = 'user'`).bind(u.id).first();
    if (!row) return R(c, 404, 'no_account', 'ماكو حساب مجتمع مربوط بحسابك');
    return c.json({ token: await newSession(c.env, row.id), me: await meOut(c, row) });
  });
  f.post('/login', async (c) => {
    const u = c.get('user');
    if (!(await rateLimit(c.env, 'flogin:' + u.id, 10, 3600000))) return R(c, 429, 'rate_limited', 'محاولات كثيرة، انتظر ساعة');
    const b = await c.req.json().catch(() => ({}));
    const row = await c.env.DB.prepare(`SELECT * FROM forum_users WHERE username = ? AND kind = 'user'`).bind(clip(b.username, 24).toLowerCase().replace(/^@/, '')).first();
    if (!row || !(await checkPassword(String(b.password || ''), row.pass_hash))) return R(c, 401, 'wrong', 'اسم المستخدم أو كلمة المرور غير صحيحة');
    return c.json({ token: await newSession(c.env, row.id), me: await meOut(c, row) });
  });
  // شاف تنبيه تغيير اسم المستخدم
  f.post('/me/username-seen', async (c) => {
    const me = c.get('fme');
    if (!me) return R(c, 401, 'forum_auth', 'سجّل دخولك للمجتمع');
    await c.env.DB.prepare('UPDATE forum_users SET username_notice = NULL WHERE id = ?').bind(me.id).run();
    return c.json({ ok: true });
  });
  // المشترك يحذف حسابه بالمجتمع بنفسه (بعد تأكيد كلمة المرور)
  f.delete('/me', async (c) => {
    const me = c.get('fme');
    if (!me) return R(c, 401, 'forum_auth', 'سجّل دخولك للمجتمع');
    if (me.kind !== 'user') return R(c, 403, 'forbidden', 'هذا الحساب ما ينحذف من هنا');
    if (!(await rateLimit(c.env, 'fdel:' + me.id, 5, 3600000))) return R(c, 429, 'rate_limited', 'محاولات كثيرة، انتظر قليلاً');
    const b = await c.req.json().catch(() => ({}));
    if (!(await checkPassword(String(b.password || ''), me.pass_hash))) return R(c, 401, 'wrong', 'كلمة المرور غير صحيحة');
    await purgeForumAccount(c.env, me);
    return c.json({ ok: true });
  });
  f.post('/logout', async (c) => {
    const tok = c.req.header('x-forum-token') || '';
    await c.env.DB.prepare('DELETE FROM forum_sessions WHERE token_hash = ?').bind(await sha256('fs:' + tok)).run();
    return c.json({ ok: true });
  });
  async function counts(env, id) {
    return env.DB.prepare(`SELECT
      (SELECT count(*) FROM posts WHERE author_id = ?1 AND deleted_at IS NULL) AS posts,
      (SELECT count(*) FROM reels WHERE author_id = ?1 AND deleted_at IS NULL) AS reels,
      (SELECT count(*) FROM follows WHERE followee = ?1) AS followers,
      (SELECT count(*) FROM follows WHERE follower = ?1) AS following,
      (SELECT count(*) FROM friends WHERE (a = ?1 OR b = ?1) AND status = 'accepted') AS friends`).bind(id).first();
  }
  async function meOut(c, row) {
    c.set('fme', row);
    const a = (await authors(c, [row.id])).get(row.id);
    const unread = await c.env.DB.prepare('SELECT count(*) AS n FROM forum_notifs WHERE forum_id = ? AND read = 0').bind(row.id).first();
    const dm = await c.env.DB.prepare('SELECT count(*) AS n FROM dm_threads WHERE (a = ?1 AND last_at > a_read AND last_sender != ?1) OR (b = ?1 AND last_at > b_read AND last_sender != ?1)').bind(row.id).first();
    const reqs = await c.env.DB.prepare(`SELECT count(*) AS n FROM friends WHERE (a = ?1 OR b = ?1) AND status = 'pending' AND requested_by != ?1`).bind(row.id).first();
    return {
      ...a, email: row.email, bio: row.bio, privacy: privOf(row), rulesAccepted: !!row.rules_at, createdAt: row.created_at,
      postBan: row.post_ban_until && row.post_ban_until > now() ? { until: row.post_ban_until, reason: row.post_ban_reason || '' } : null,
      counts: await counts(c.env, row.id), unread: unread.n, dmUnread: dm.n, friendRequests: reqs.n,
      usernameChanged: row.username_notice ? j(row.username_notice, null) : null
    };
  }
  f.get('/me', async (c) => {
    const me = c.get('fme');
    if (!me) {
      const own = await c.env.DB.prepare('SELECT username FROM forum_users WHERE user_id = ?').bind(c.get('user').id).first();
      return c.json({ me: null, hasAccount: own ? own.username : null });
    }
    return c.json({ me: await meOut(c, me) });
  });
  f.post('/rules', async (c) => {
    const me = c.get('fme');
    if (!me) return R(c, 401, 'forum_login', 'سجّل الدخول بحساب المنتدى');
    await c.env.DB.prepare('UPDATE forum_users SET rules_at = ? WHERE id = ?').bind(now(), me.id).run();
    return c.json({ ok: true });
  });
  f.patch('/me', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const b = await c.req.json().catch(() => ({}));
    const p = privOf(me);
    if (b.privacy) {
      if (['all', 'friends', 'none'].includes(b.privacy.dm)) p.dm = b.privacy.dm;
      if (typeof b.privacy.hideFollows === 'boolean') p.hideFollows = b.privacy.hideFollows;
      if (typeof b.privacy.protectStories === 'boolean') p.protectStories = b.privacy.protectStories;
    }
    const name = b.name !== undefined ? clip(b.name, 40) : me.name;
    if (name.length < 2) return R(c, 400, 'name', 'اكتب اسمك');
    await c.env.DB.prepare('UPDATE forum_users SET name = ?, bio = ?, privacy = ? WHERE id = ?').bind(name, b.bio !== undefined ? clip(b.bio, 300) : me.bio, JSON.stringify(p), me.id).run();
    return c.json({ me: await meOut(c, await c.env.DB.prepare('SELECT * FROM forum_users WHERE id = ?').bind(me.id).first()) });
  });
  f.post('/me/password', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const b = await c.req.json().catch(() => ({}));
    if (!(await checkPassword(String(b.old || ''), me.pass_hash))) return R(c, 401, 'wrong', 'كلمة المرور الحالية غير صحيحة');
    if (String(b.password || '').length < 8) return R(c, 400, 'password', 'كلمة المرور 8 أحرف على الأقل');
    await c.env.DB.prepare('UPDATE forum_users SET pass_hash = ? WHERE id = ?').bind(await hashPassword(String(b.password)), me.id).run();
    return c.json({ ok: true });
  });

  // ---------- رفع الملفات ----------
  f.post('/upload/:purpose', async (c) => {
    const me = c.get('fme');
    if (!me) return R(c, 401, 'forum_login', 'سجّل الدخول بحساب المنتدى');
    const cfg = UP[c.req.param('purpose')];
    if (!cfg) return R(c, 400, 'bad_purpose', 'نوع غير معروف');
    if (c.req.param('purpose') !== 'avatar' && c.req.param('purpose') !== 'dm') { const pb = canPost(c); if (pb) return pb; }
    const ct = (c.req.header('content-type') || '').split(';')[0].trim();
    if (!cfg.types.includes(ct)) return R(c, 415, 'bad_type', 'نوع الملف غير مدعوم');
    if (!(await rateLimit(c.env, 'fup:' + me.id, 60, 3600000))) return R(c, 429, 'rate_limited', 'رفعت ملفات كثيرة، انتظر قليلاً');
    const key = `${cfg.prefix}/${me.id}/${newId()}`;
    const obj = await c.env.MEDIA.put(key, c.req.raw.body, { httpMetadata: { contentType: ct } });
    if (!obj || obj.size > cfg.max * 1024 * 1024) { await c.env.MEDIA.delete(key); return R(c, 413, 'too_large', `الملف كبير (الحد ${cfg.max} ميغا)`); }
    if (c.req.param('purpose') === 'avatar') {
      if (me.avatar_key && me.avatar_key.startsWith('fa/')) await c.env.MEDIA.delete(me.avatar_key);
      await c.env.DB.prepare('UPDATE forum_users SET avatar_key = ? WHERE id = ?').bind(key, me.id).run();
    }
    return c.json({ key, size: obj.size, type: ct }, 201);
  });
  async function ownMedia(env, me, list, prefix, max) {
    const out = [];
    for (const m of (Array.isArray(list) ? list : []).slice(0, max)) {
      const key = String(m.key || '');
      if (!key.startsWith(`${prefix}/${me.id}/`)) return null;
      const head = await env.MEDIA.head(key);
      if (!head) return null;
      const ct = head.httpMetadata?.contentType || '';
      out.push({ key, type: ct.startsWith('video/') ? 'video' : 'image', width: Number(m.width) || null, height: Number(m.height) || null, duration: Number(m.duration) || null, size: head.size });
    }
    return out;
  }

  // ---------- المنشورات ----------
  f.get('/feed', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const before = Number(c.req.query('before')) || 0;
    const rel = await relCache(c.env, me.id);
    const t = now();
    let top = [];
    if (!before) {
      // منشورات أصحاب الأولوية بالأعلى (آخر 3 أيام)
      const { results } = await c.env.DB.prepare(`SELECT p.* FROM posts p JOIN forum_users f ON f.id = p.author_id WHERE p.deleted_at IS NULL AND f.priority_until > ? AND f.priority_scope IN ('posts', 'all') AND p.created_at > ? ORDER BY p.created_at DESC LIMIT 5`).bind(t, t - 3 * DAY).all();
      top = results.filter((p) => !hiddenAuthor(rel, p.author_id)).map((p) => ({ ...p, _prio: true }));
    }
    const { results } = await c.env.DB.prepare(`SELECT * FROM posts WHERE deleted_at IS NULL AND created_at < ? ORDER BY created_at DESC LIMIT 25`).bind(before || t + 1).all();
    const seen = new Set(top.map((p) => p.id));
    const rows = [...top, ...results.filter((p) => !seen.has(p.id) && !hiddenAuthor(rel, p.author_id))];
    return c.json({ items: await postsOut(c, rows, rel), next: results.length === 25 ? results[results.length - 1].created_at : null });
  });
  f.post('/posts', async (c) => {
    const no = need(c) || canPost(c); if (no) return no;
    const me = c.get('fme');
    if (!(await rateLimit(c.env, 'fpost:' + me.id, 20, DAY))) return R(c, 429, 'rate_limited', 'نشرت كثيراً اليوم');
    const b = await c.req.json().catch(() => ({}));
    const body = clip(b.body, 3000);
    const media = await ownMedia(c.env, me, b.media, 'p', 10);
    if (media === null) return R(c, 400, 'bad_media', 'ملف غير صالح، ارفعه من جديد');
    // استطلاع: من خيارين لأربعة، ومدته يوم أو 3 أيام أو أسبوع
    let poll = null;
    if (b.poll) {
      const opts = (Array.isArray(b.poll.options) ? b.poll.options : []).map((o) => clip(o, 60)).filter(Boolean);
      if (opts.length < 2 || opts.length > 4 || new Set(opts).size !== opts.length) return R(c, 400, 'bad_poll', 'الاستطلاع يحتاج من خيارين لأربعة خيارات مختلفة');
      if (!body) return R(c, 400, 'empty', 'اكتب سؤال الاستطلاع');
      const days = [1, 3, 7].includes(Number(b.poll.days)) ? Number(b.poll.days) : 1;
      poll = JSON.stringify({ options: opts, endsAt: now() + days * DAY });
    }
    if (!body && !media.length) return R(c, 400, 'empty', 'المنشور فارغ');
    const id = newId();
    await c.env.DB.prepare('INSERT INTO posts (id, author_id, body, media, comments_locked, poll, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, me.id, body, JSON.stringify(media), b.commentsLocked ? 1 : 0, poll, now()).run();
    return c.json((await postsOut(c, [await c.env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first()]))[0], 201);
  });
  f.post('/posts/:id/vote', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const p = await c.env.DB.prepare('SELECT * FROM posts WHERE id = ? AND deleted_at IS NULL').bind(c.req.param('id')).first();
    const poll = p && j(p.poll, null);
    if (!poll) return R(c, 404, 'not_found', 'الاستطلاع غير موجود');
    if (now() > poll.endsAt) return R(c, 409, 'closed', 'انتهى الاستطلاع');
    const b = await c.req.json().catch(() => ({}));
    const opt = Number(b.option);
    if (!Number.isInteger(opt) || opt < 0 || opt >= poll.options.length) return R(c, 400, 'bad_option', 'اختر خياراً');
    await c.env.DB.prepare('INSERT OR IGNORE INTO poll_votes (post_id, user_id, option, created_at) VALUES (?, ?, ?, ?)').bind(p.id, me.id, opt, now()).run();
    return c.json((await pollsOut(c.env, [p], me.id)).get(p.id));
  });
  async function postOr404(c) {
    const p = await c.env.DB.prepare('SELECT * FROM posts WHERE id = ? AND deleted_at IS NULL').bind(c.req.param('id')).first();
    return p;
  }
  f.get('/posts/:id', async (c) => {
    const no = need(c); if (no) return no;
    const p = await postOr404(c);
    const rel = await relCache(c.env, c.get('fme').id);
    if (!p || hiddenAuthor(rel, p.author_id)) return R(c, 404, 'not_found', 'المنشور غير موجود');
    return c.json((await postsOut(c, [p], rel))[0]);
  });
  f.patch('/posts/:id', async (c) => {
    const no = need(c); if (no) return no;
    const p = await postOr404(c);
    if (!p || p.author_id !== c.get('fme').id) return R(c, 404, 'not_found', 'المنشور غير موجود');
    const b = await c.req.json().catch(() => ({}));
    await c.env.DB.prepare('UPDATE posts SET comments_locked = ?, body = ? WHERE id = ?').bind(b.commentsLocked === undefined ? p.comments_locked : b.commentsLocked ? 1 : 0, b.body !== undefined ? clip(b.body, 3000) : p.body, p.id).run();
    return c.json((await postsOut(c, [await postOr404(c)]))[0]);
  });
  f.delete('/posts/:id', async (c) => {
    const no = need(c); if (no) return no;
    const p = await postOr404(c);
    if (!p || p.author_id !== c.get('fme').id) return R(c, 404, 'not_found', 'المنشور غير موجود');
    await deletePost(c.env, p);
    return c.json({ ok: true });
  });

  // ---------- اللايكات (منشورات وومضات) ----------
  const TABLE = { posts: ['posts', 'post'], reels: ['reels', 'reel'] };
  for (const [seg, [table, type]] of Object.entries(TABLE)) {
    f.post(`/${seg}/:id/like`, async (c) => {
      const no = need(c); if (no) return no;
      const me = c.get('fme');
      const row = await c.env.DB.prepare(`SELECT * FROM ${table} WHERE id = ? AND deleted_at IS NULL`).bind(c.req.param('id')).first();
      if (!row) return R(c, 404, 'not_found', 'غير موجود');
      const r = await c.env.DB.prepare('INSERT OR IGNORE INTO likes (target_type, target_id, user_id, created_at) VALUES (?, ?, ?, ?)').bind(type, row.id, me.id, now()).run();
      if (r.meta.changes) {
        await c.env.DB.prepare(`UPDATE ${table} SET like_count = like_count + 1 WHERE id = ?`).bind(row.id).run();
        await notify(c.env, row.author_id, me.id, 'like', type, row.id);
      }
      return c.json({ liked: true, likes: (await c.env.DB.prepare(`SELECT like_count FROM ${table} WHERE id = ?`).bind(row.id).first()).like_count });
    });
    f.delete(`/${seg}/:id/like`, async (c) => {
      const no = need(c); if (no) return no;
      const me = c.get('fme');
      const r = await c.env.DB.prepare('DELETE FROM likes WHERE target_type = ? AND target_id = ? AND user_id = ?').bind(type, c.req.param('id'), me.id).run();
      if (r.meta.changes) await c.env.DB.prepare(`UPDATE ${table} SET like_count = max(0, like_count - 1) WHERE id = ?`).bind(c.req.param('id')).run();
      const row = await c.env.DB.prepare(`SELECT like_count FROM ${table} WHERE id = ?`).bind(c.req.param('id')).first();
      return c.json({ liked: false, likes: row ? row.like_count : 0 });
    });
    f.get(`/${seg}/:id/likes`, async (c) => {
      const no = need(c); if (no) return no;
      const { results } = await c.env.DB.prepare('SELECT user_id FROM likes WHERE target_type = ? AND target_id = ? ORDER BY created_at DESC LIMIT 200').bind(type, c.req.param('id')).all();
      const au = await authors(c, results.map((r) => r.user_id));
      return c.json({ items: results.map((r) => au.get(r.user_id)).filter(Boolean) });
    });
    // التعليقات: الأولوية أولاً، وصاحب المنشور يقدر يحذف أي تعليق
    f.get(`/${seg}/:id/comments`, async (c) => {
      const no = need(c); if (no) return no;
      const me = c.get('fme');
      const row = await c.env.DB.prepare(`SELECT * FROM ${table} WHERE id = ? AND deleted_at IS NULL`).bind(c.req.param('id')).first();
      if (!row) return R(c, 404, 'not_found', 'غير موجود');
      const rel = await relCache(c.env, me.id);
      const { results } = await c.env.DB.prepare('SELECT * FROM comments WHERE target_type = ? AND target_id = ? AND deleted_at IS NULL ORDER BY created_at ASC LIMIT 500').bind(type, row.id).all();
      const rows = results.filter((x) => !hiddenAuthor(rel, x.author_id));
      const fu = new Map((await c.env.DB.prepare(`SELECT id, priority_until, priority_scope FROM forum_users WHERE id IN (${[...new Set(rows.map((x) => x.author_id))].map(() => '?').join(',') || "''"})`).bind(...new Set(rows.map((x) => x.author_id))).all()).results.map((x) => [x.id, x]));
      rows.sort((a, b) => (prio(fu.get(b.author_id), 'comments') - prio(fu.get(a.author_id), 'comments')) || a.created_at - b.created_at);
      const au = await authors(c, rows.map((x) => x.author_id), { rel });
      return c.json({
        locked: !!row.comments_locked,
        items: rows.map((x) => ({ id: x.id, body: x.body, createdAt: x.created_at, author: x.as_alias ? aliasAuthor(x.as_alias) : au.get(x.author_id), mine: x.author_id === me.id, canDelete: x.author_id === me.id || row.author_id === me.id, priority: prio(fu.get(x.author_id), 'comments') }))
      });
    });
    f.post(`/${seg}/:id/comments`, async (c) => {
      const no = need(c) || canPost(c); if (no) return no;
      const me = c.get('fme');
      const row = await c.env.DB.prepare(`SELECT * FROM ${table} WHERE id = ? AND deleted_at IS NULL`).bind(c.req.param('id')).first();
      if (!row) return R(c, 404, 'not_found', 'غير موجود');
      if (row.comments_locked && row.author_id !== me.id) return R(c, 403, 'locked', 'أغلق صاحب المنشور التعليقات');
      const rel = await relCache(c.env, me.id);
      if (hiddenAuthor(rel, row.author_id)) return R(c, 403, 'blocked', 'لا يمكنك التعليق هنا');
      if (!(await rateLimit(c.env, 'fcomment:' + me.id, 60, 3600000))) return R(c, 429, 'rate_limited', 'علّقت كثيراً، انتظر قليلاً');
      const b = await c.req.json().catch(() => ({}));
      const body = clip(b.body, 1000);
      if (!body) return R(c, 400, 'empty', 'التعليق فارغ');
      const id = newId();
      await c.env.DB.batch([
        c.env.DB.prepare('INSERT INTO comments (id, target_type, target_id, author_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, type, row.id, me.id, body, now()),
        c.env.DB.prepare(`UPDATE ${table} SET comment_count = comment_count + 1 WHERE id = ?`).bind(row.id)
      ]);
      await notify(c.env, row.author_id, me.id, 'comment', type, row.id, body);
      const au = await authors(c, [me.id], { rel });
      return c.json({ id, body, createdAt: now(), author: au.get(me.id), mine: true, canDelete: true }, 201);
    });
  }
  f.delete('/comments/:cid', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const cm = await c.env.DB.prepare('SELECT * FROM comments WHERE id = ? AND deleted_at IS NULL').bind(c.req.param('cid')).first();
    if (!cm) return R(c, 404, 'not_found', 'التعليق غير موجود');
    const table = cm.target_type === 'reel' ? 'reels' : 'posts';
    const target = await c.env.DB.prepare(`SELECT author_id FROM ${table} WHERE id = ?`).bind(cm.target_id).first();
    if (cm.author_id !== me.id && (!target || target.author_id !== me.id)) return R(c, 403, 'forbidden', 'لا يمكنك حذف هذا التعليق');
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE comments SET deleted_at = ? WHERE id = ?').bind(now(), cm.id),
      c.env.DB.prepare(`UPDATE ${table} SET comment_count = max(0, comment_count - 1) WHERE id = ?`).bind(cm.target_id)
    ]);
    return c.json({ ok: true });
  });

  // ---------- الملفات الشخصية ----------
  async function relation(env, me, other) {
    if (!me || me.id === other) return { self: me && me.id === other };
    const [a, b] = pair(me.id, other);
    const [fr, fo, fb, bl, bm, hd] = await Promise.all([
      env.DB.prepare('SELECT status, requested_by FROM friends WHERE a = ? AND b = ?').bind(a, b).first(),
      env.DB.prepare('SELECT 1 AS x FROM follows WHERE follower = ? AND followee = ?').bind(me.id, other).first(),
      env.DB.prepare('SELECT 1 AS x FROM follows WHERE follower = ? AND followee = ?').bind(other, me.id).first(),
      env.DB.prepare('SELECT 1 AS x FROM blocks WHERE blocker = ? AND blocked = ?').bind(me.id, other).first(),
      env.DB.prepare('SELECT 1 AS x FROM blocks WHERE blocker = ? AND blocked = ?').bind(other, me.id).first(),
      env.DB.prepare('SELECT no_story, no_posts FROM hides WHERE owner = ? AND target = ?').bind(me.id, other).first()
    ]);
    return {
      friend: fr ? (fr.status === 'accepted' ? 'friends' : fr.requested_by === me.id ? 'sent' : 'received') : 'none',
      following: !!fo, followsMe: !!fb, blocked: !!bl, blockedMe: !!bm, hideStory: !!(hd && hd.no_story), hidePosts: !!(hd && hd.no_posts)
    };
  }
  async function findUser(env, idOrName) {
    const s = String(idOrName || '');
    return env.DB.prepare('SELECT * FROM forum_users WHERE id = ? OR username = ?').bind(s, s.replace(/^@/, '').toLowerCase()).first();
  }
  f.get('/users/:id', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const u = await findUser(c.env, c.req.param('id'));
    if (!u) return R(c, 404, 'not_found', 'الحساب غير موجود');
    const rel = await relation(c.env, me, u.id);
    if (rel.blockedMe) return R(c, 404, 'not_found', 'الحساب غير موجود');
    const a = (await authors(c, [u.id])).get(u.id);
    const p = privOf(u);
    const rank = await c.env.DB.prepare('SELECT * FROM rankings WHERE forum_id = ?').bind(u.id).first();
    const extra = u.kind === 'founder' ? await getSetting(c.env, 'founder', {}) : null;
    return c.json({
      ...a, bio: u.kind === 'founder' ? (extra && extra.tagline) || '' : u.bio, createdAt: u.created_at, relation: rel,
      counts: await counts(c.env, u.id), followsHidden: !!p.hideFollows && u.id !== me.id,
      canMessage: u.id !== me.id && !rel.blocked && u.kind !== 'founder' && (p.dm === 'all' || (p.dm === 'friends' && rel.friend === 'friends')),
      results: rank ? { change: rank.change, startWeight: rank.start_weight, currentWeight: rank.current_weight, workouts30: rank.workouts30 } : null
    });
  });
  f.get('/users/:id/posts', async (c) => {
    const no = need(c); if (no) return no;
    const u = await findUser(c.env, c.req.param('id'));
    if (!u) return R(c, 404, 'not_found', 'الحساب غير موجود');
    const rel = await relCache(c.env, c.get('fme').id);
    if (hiddenAuthor(rel, u.id)) return c.json({ items: [], next: null });
    const before = Number(c.req.query('before')) || now() + 1;
    const { results } = await c.env.DB.prepare('SELECT * FROM posts WHERE author_id = ? AND deleted_at IS NULL AND as_alias IS NULL AND created_at < ? ORDER BY created_at DESC LIMIT 20').bind(u.id, before).all();
    return c.json({ items: await postsOut(c, results, rel), next: results.length === 20 ? results[results.length - 1].created_at : null });
  });
  f.get('/users/:id/:list{followers|following|friends}', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const u = await findUser(c.env, c.req.param('id'));
    if (!u) return R(c, 404, 'not_found', 'الحساب غير موجود');
    const list = c.req.param('list');
    if (privOf(u).hideFollows && u.id !== me.id && list !== 'friends') return c.json({ items: [], hidden: true });
    const sql = list === 'followers' ? 'SELECT follower AS id FROM follows WHERE followee = ? ORDER BY created_at DESC LIMIT 300'
      : list === 'following' ? 'SELECT followee AS id FROM follows WHERE follower = ? ORDER BY created_at DESC LIMIT 300'
        : `SELECT CASE WHEN a = ?1 THEN b ELSE a END AS id FROM friends WHERE (a = ?1 OR b = ?1) AND status = 'accepted' ORDER BY created_at DESC LIMIT 300`;
    const { results } = await c.env.DB.prepare(sql).bind(u.id).all();
    const rel = await relCache(c.env, me.id);
    const au = await authors(c, results.map((r) => r.id), { rel });
    return c.json({ items: results.map((r) => au.get(r.id)).filter((x) => x && !hiddenAuthor(rel, x.id)) });
  });
  f.get('/search', async (c) => {
    const no = need(c); if (no) return no;
    const q = clip(c.req.query('q'), 40).replace(/^@/, '');
    if (!q) return c.json({ items: [] });
    const { results } = await c.env.DB.prepare(`SELECT id FROM forum_users WHERE kind != 'founder' AND (username LIKE ? OR name LIKE ?) ORDER BY featured DESC, CASE WHEN username = ? THEN 0 ELSE 1 END LIMIT 30`).bind(`${q.toLowerCase()}%`, `%${q}%`, q.toLowerCase()).all();
    const rel = await relCache(c.env, c.get('fme').id);
    const au = await authors(c, results.map((r) => r.id), { rel });
    return c.json({ items: results.map((r) => au.get(r.id)).filter((x) => x && !rel.blockedMe.has(x.id)) });
  });

  // ---------- المتابعة والصداقة والحظر والإخفاء ----------
  async function target(c) {
    const me = c.get('fme');
    const u = await findUser(c.env, c.req.param('id'));
    if (!u || u.id === me.id || u.kind === 'founder') return null;
    return u;
  }
  f.post('/users/:id/follow', async (c) => {
    const no = need(c); if (no) return no;
    const u = await target(c); if (!u) return R(c, 404, 'not_found', 'الحساب غير موجود');
    const me = c.get('fme');
    const rel = await relation(c.env, me, u.id);
    if (rel.blocked || rel.blockedMe) return R(c, 403, 'blocked', 'لا يمكنك متابعة هذا الحساب');
    const r = await c.env.DB.prepare('INSERT OR IGNORE INTO follows (follower, followee, created_at) VALUES (?, ?, ?)').bind(me.id, u.id, now()).run();
    if (r.meta.changes) await notify(c.env, u.id, me.id, 'follow');
    return c.json({ relation: await relation(c.env, me, u.id) });
  });
  f.delete('/users/:id/follow', async (c) => {
    const no = need(c); if (no) return no;
    const u = await target(c); if (!u) return R(c, 404, 'not_found', 'الحساب غير موجود');
    await c.env.DB.prepare('DELETE FROM follows WHERE follower = ? AND followee = ?').bind(c.get('fme').id, u.id).run();
    return c.json({ relation: await relation(c.env, c.get('fme'), u.id) });
  });
  f.post('/users/:id/friend', async (c) => {
    const no = need(c); if (no) return no;
    const u = await target(c); if (!u) return R(c, 404, 'not_found', 'الحساب غير موجود');
    const me = c.get('fme');
    const rel = await relation(c.env, me, u.id);
    if (rel.blocked || rel.blockedMe) return R(c, 403, 'blocked', 'لا يمكنك إرسال طلب لهذا الحساب');
    const [a, b] = pair(me.id, u.id);
    if (rel.friend === 'received') {
      await c.env.DB.prepare(`UPDATE friends SET status = 'accepted' WHERE a = ? AND b = ?`).bind(a, b).run();
      await notify(c.env, u.id, me.id, 'friend_accept');
    } else if (rel.friend === 'none') {
      if (!(await rateLimit(c.env, 'ffriend:' + me.id, 60, DAY))) return R(c, 429, 'rate_limited', 'أرسلت طلبات كثيرة اليوم');
      await c.env.DB.prepare(`INSERT INTO friends (a, b, status, requested_by, created_at) VALUES (?, ?, 'pending', ?, ?)`).bind(a, b, me.id, now()).run();
      await notify(c.env, u.id, me.id, 'friend_request');
      await pushTo(c.env, u.id, 'المنتدى', 'وصلك طلب صداقة جديد', { type: 'forum', screen: 'requests' });
    }
    return c.json({ relation: await relation(c.env, me, u.id) });
  });
  f.delete('/users/:id/friend', async (c) => {
    const no = need(c); if (no) return no;
    const u = await target(c); if (!u) return R(c, 404, 'not_found', 'الحساب غير موجود');
    const [a, b] = pair(c.get('fme').id, u.id);
    await c.env.DB.prepare('DELETE FROM friends WHERE a = ? AND b = ?').bind(a, b).run();
    return c.json({ relation: await relation(c.env, c.get('fme'), u.id) });
  });
  f.get('/friend-requests', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const { results } = await c.env.DB.prepare(`SELECT * FROM friends WHERE (a = ?1 OR b = ?1) AND status = 'pending' ORDER BY created_at DESC`).bind(me.id).all();
    const ids = results.map((r) => (r.a === me.id ? r.b : r.a));
    const au = await authors(c, ids);
    return c.json({
      received: results.filter((r) => r.requested_by !== me.id).map((r) => ({ user: au.get(r.a === me.id ? r.b : r.a), at: r.created_at })).filter((x) => x.user),
      sent: results.filter((r) => r.requested_by === me.id).map((r) => ({ user: au.get(r.a === me.id ? r.b : r.a), at: r.created_at })).filter((x) => x.user)
    });
  });
  f.post('/users/:id/block', async (c) => {
    const no = need(c); if (no) return no;
    const u = await target(c); if (!u) return R(c, 404, 'not_found', 'الحساب غير موجود');
    const me = c.get('fme');
    const [a, b] = pair(me.id, u.id);
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT OR IGNORE INTO blocks (blocker, blocked, created_at) VALUES (?, ?, ?)').bind(me.id, u.id, now()),
      c.env.DB.prepare('DELETE FROM friends WHERE a = ? AND b = ?').bind(a, b),
      c.env.DB.prepare('DELETE FROM follows WHERE (follower = ?1 AND followee = ?2) OR (follower = ?2 AND followee = ?1)').bind(me.id, u.id)
    ]);
    return c.json({ relation: await relation(c.env, me, u.id) });
  });
  f.delete('/users/:id/block', async (c) => {
    const no = need(c); if (no) return no;
    const u = await target(c); if (!u) return R(c, 404, 'not_found', 'الحساب غير موجود');
    await c.env.DB.prepare('DELETE FROM blocks WHERE blocker = ? AND blocked = ?').bind(c.get('fme').id, u.id).run();
    return c.json({ relation: await relation(c.env, c.get('fme'), u.id) });
  });
  f.put('/users/:id/hide', async (c) => {
    const no = need(c); if (no) return no;
    const u = await target(c); if (!u) return R(c, 404, 'not_found', 'الحساب غير موجود');
    const b = await c.req.json().catch(() => ({}));
    const me = c.get('fme');
    const cur = await c.env.DB.prepare('SELECT * FROM hides WHERE owner = ? AND target = ?').bind(me.id, u.id).first();
    const ns = b.noStory === undefined ? (cur ? cur.no_story : 0) : b.noStory ? 1 : 0;
    const np = b.noPosts === undefined ? (cur ? cur.no_posts : 0) : b.noPosts ? 1 : 0;
    if (!ns && !np) await c.env.DB.prepare('DELETE FROM hides WHERE owner = ? AND target = ?').bind(me.id, u.id).run();
    else await c.env.DB.prepare('INSERT INTO hides (owner, target, no_story, no_posts) VALUES (?, ?, ?, ?) ON CONFLICT(owner, target) DO UPDATE SET no_story = excluded.no_story, no_posts = excluded.no_posts').bind(me.id, u.id, ns, np).run();
    return c.json({ relation: await relation(c.env, me, u.id) });
  });
  f.get('/me/blocked', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const { results } = await c.env.DB.prepare('SELECT blocked AS id FROM blocks WHERE blocker = ? ORDER BY created_at DESC').bind(me.id).all();
    const { results: hid } = await c.env.DB.prepare('SELECT target AS id, no_story, no_posts FROM hides WHERE owner = ?').bind(me.id).all();
    const au = await authors(c, [...results.map((r) => r.id), ...hid.map((r) => r.id)]);
    return c.json({ blocked: results.map((r) => au.get(r.id)).filter(Boolean), hidden: hid.map((r) => ({ user: au.get(r.id), noStory: !!r.no_story, noPosts: !!r.no_posts })).filter((x) => x.user) });
  });

  // ---------- القصص ----------
  async function storyOut(c, s, mine) {
    return {
      id: s.id, kind: s.kind, url: await signMedia(c.env, origin(c), s.media_key, 2 * DAY), duration: s.duration, width: s.width, height: s.height,
      layers: j(s.layers, []), bg: s.bg, protected: !!s.protected, createdAt: s.created_at, expiresAt: s.expires_at,
      ...(mine ? { views: s.view_count, likes: s.like_count } : {})
    };
  }
  f.get('/stories', async (c) => {
    const no = need(c); if (no) return no;
    if (!sub(c, 'stories')) return c.json({ items: [] });
    const me = c.get('fme');
    const t = now();
    const rel = await relCache(c.env, me.id);
    const { results } = await c.env.DB.prepare('SELECT * FROM stories WHERE deleted_at IS NULL AND expires_at > ? ORDER BY created_at ASC LIMIT 500').bind(t).all();
    // تبين قصص: نفسي، اللي أتابعهم، الأصدقاء، وأصحاب الحسابات المميزة (الكابتن والمؤسس)
    const fus = new Map((await c.env.DB.prepare(`SELECT id, featured, priority_until, priority_scope FROM forum_users WHERE id IN (${[...new Set(results.map((s) => s.author_id))].map(() => '?').join(',') || "''"})`).bind(...new Set(results.map((s) => s.author_id))).all()).results.map((x) => [x.id, x]));
    const visible = results.filter((s) => {
      if (s.author_id === me.id) return true;
      if (hiddenAuthor(rel, s.author_id) || rel.noStoryFromMe.has(s.author_id)) return false;
      const fu = fus.get(s.author_id);
      return rel.following.has(s.author_id) || rel.friends.has(s.author_id) || (fu && (fu.featured || prio(fu, 'stories', t)));
    });
    const seen = new Set();
    const likedS = new Set();
    if (visible.length) {
      const { results: v } = await c.env.DB.prepare(`SELECT story_id, liked FROM story_views WHERE viewer_id = ? AND story_id IN (${visible.map(() => '?').join(',')})`).bind(me.id, ...visible.map((s) => s.id)).all();
      for (const x of v) { seen.add(x.story_id); if (x.liked) likedS.add(x.story_id); }
    }
    const groups = new Map();
    for (const s of visible) { const k = s.as_alias ? 'alias:' + s.as_alias : s.author_id; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(s); }
    const au = await authors(c, [...groups.values()].map((g) => g[0].author_id), { rel });
    const items = [];
    for (const [k, g] of groups) {
      const mine = g[0].author_id === me.id && !g[0].as_alias;
      items.push({ author: g[0].as_alias ? aliasAuthor(g[0].as_alias) : au.get(g[0].author_id), mine, allSeen: g.every((s) => seen.has(s.id)), latest: g[g.length - 1].created_at, priority: prio(fus.get(g[0].author_id), 'stories', t), stories: await Promise.all(g.map(async (s) => ({ ...(await storyOut(c, s, mine)), seen: mine || seen.has(s.id), liked: likedS.has(s.id) }))), key: k });
    }
    items.sort((a, b) => (b.mine - a.mine) || (b.priority - a.priority) || (a.allSeen - b.allSeen) || (b.latest - a.latest));
    return c.json({ items });
  });
  f.post('/stories', async (c) => {
    const no = need(c) || canPost(c); if (no) return no;
    if (!sub(c, 'stories')) return R(c, 403, 'feature_off', 'القصص غير متاحة حالياً');
    const me = c.get('fme');
    if (!(await rateLimit(c.env, 'fstory:' + me.id, 40, DAY))) return R(c, 429, 'rate_limited', 'نشرت قصص كثيرة اليوم');
    const b = await c.req.json().catch(() => ({}));
    const media = await ownMedia(c.env, me, [{ key: b.mediaKey, width: b.width, height: b.height, duration: b.duration }], 'st', 1);
    if (!media || !media.length) return R(c, 400, 'bad_media', 'ملف غير صالح، ارفعه من جديد');
    const m = media[0];
    if (m.type === 'video' && m.duration && m.duration > 35.5) return R(c, 400, 'too_long', 'أقصى مدة للفيديو 35 ثانية');
    // طبقات التعديل: نصوص ورسم (تنحفظ كبيانات وتنرسم فوق الصورة أو الفيديو)
    const layers = (Array.isArray(b.layers) ? b.layers : []).slice(0, 40).map((l) => l.type === 'text'
      ? { type: 'text', text: clip(l.text, 200), x: +l.x || 0.5, y: +l.y || 0.5, size: Math.min(80, Math.max(12, +l.size || 28)), color: /^#[0-9a-f]{6}$/i.test(l.color) ? l.color : '#FFFFFF', bg: /^#[0-9a-f]{6}$/i.test(l.bg || '') ? l.bg : null, rot: +l.rot || 0, scale: Math.min(4, Math.max(0.3, +l.scale || 1)) }
      : l.type === 'draw' ? { type: 'draw', d: clip(l.d, 20000).replace(/[^MLQCZ0-9.,\s-]/gi, ''), color: /^#[0-9a-f]{6}$/i.test(l.color) ? l.color : '#FFFFFF', width: Math.min(30, Math.max(1, +l.width || 6)) } : null).filter(Boolean);
    const id = newId();
    const t = now();
    const protect = b.protected === undefined ? privOf(me).protectStories : !!b.protected;
    await c.env.DB.prepare('INSERT INTO stories (id, author_id, media_key, kind, duration, width, height, layers, bg, protected, created_at, expires_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, me.id, m.key, m.type, m.duration, m.width, m.height, JSON.stringify(layers), /^#[0-9a-f]{6}$/i.test(b.bg || '') ? b.bg : null, protect ? 1 : 0, t, t + STORY_MS).run();
    return c.json(await storyOut(c, await c.env.DB.prepare('SELECT * FROM stories WHERE id = ?').bind(id).first(), true), 201);
  });
  async function storyOr404(c) {
    return c.env.DB.prepare('SELECT * FROM stories WHERE id = ? AND deleted_at IS NULL').bind(c.req.param('id')).first();
  }
  f.post('/stories/:id/:action{view|like|unlike|shot}', async (c) => {
    const no = need(c); if (no) return no;
    const s = await storyOr404(c);
    if (!s) return R(c, 404, 'not_found', 'القصة غير موجودة');
    const me = c.get('fme');
    if (s.author_id === me.id) return c.json({ ok: true });
    const action = c.req.param('action');
    const ins = await c.env.DB.prepare('INSERT OR IGNORE INTO story_views (story_id, viewer_id, at) VALUES (?, ?, ?)').bind(s.id, me.id, now()).run();
    if (ins.meta.changes) await c.env.DB.prepare('UPDATE stories SET view_count = view_count + 1 WHERE id = ?').bind(s.id).run();
    if (action === 'like' || action === 'unlike') {
      const r = await c.env.DB.prepare('UPDATE story_views SET liked = ? WHERE story_id = ? AND viewer_id = ? AND liked = ?').bind(action === 'like' ? 1 : 0, s.id, me.id, action === 'like' ? 0 : 1).run();
      if (r.meta.changes) {
        await c.env.DB.prepare(`UPDATE stories SET like_count = max(0, like_count ${action === 'like' ? '+' : '-'} 1) WHERE id = ?`).bind(s.id).run();
        if (action === 'like') await notify(c.env, s.author_id, me.id, 'story_like', 'story', s.id);
      }
    }
    // تصوير الشاشة: نسجّله ونبلّغ صاحب القصة
    if (action === 'shot') {
      const r = await c.env.DB.prepare('UPDATE story_views SET shot = 1 WHERE story_id = ? AND viewer_id = ? AND shot = 0').bind(s.id, me.id).run();
      if (r.meta.changes) {
        await notify(c.env, s.author_id, me.id, 'story_shot', 'story', s.id);
        await pushTo(c.env, s.author_id, 'المنتدى', `@${me.username} صوّر قصتك`, { type: 'forum', screen: 'notifs' });
      }
    }
    return c.json({ ok: true });
  });
  f.get('/stories/:id/viewers', async (c) => {
    const no = need(c); if (no) return no;
    const s = await storyOr404(c);
    if (!s || s.author_id !== c.get('fme').id) return R(c, 404, 'not_found', 'القصة غير موجودة');
    const { results } = await c.env.DB.prepare('SELECT * FROM story_views WHERE story_id = ? ORDER BY liked DESC, at DESC LIMIT 500').bind(s.id).all();
    const au = await authors(c, results.map((r) => r.viewer_id));
    return c.json({ items: results.map((r) => ({ user: au.get(r.viewer_id), liked: !!r.liked, shot: !!r.shot, at: r.at })).filter((x) => x.user), views: s.view_count, likes: s.like_count });
  });
  f.delete('/stories/:id', async (c) => {
    const no = need(c); if (no) return no;
    const s = await storyOr404(c);
    if (!s || s.author_id !== c.get('fme').id) return R(c, 404, 'not_found', 'القصة غير موجودة');
    await deleteStory(c.env, s);
    return c.json({ ok: true });
  });
  // الأرشيف: قصصي (حتى المنتهية لحد 60 يوم) ومنشوراتي
  f.get('/me/archive', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const { results: st } = await c.env.DB.prepare('SELECT * FROM stories WHERE author_id = ? AND deleted_at IS NULL AND as_alias IS NULL ORDER BY created_at DESC LIMIT 200').bind(me.id).all();
    const stories = [];
    for (const s of st) stories.push({ ...(await storyOut(c, s, true)), live: s.expires_at > now(), deleteAt: s.expires_at + KEEP_DAYS * DAY });
    return c.json({ stories });
  });

  // ---------- ومضات (الفيديوهات السريعة) ----------
  async function reelsOut(c, rows, rel) {
    const me = c.get('fme');
    const au = await authors(c, rows.map((r) => r.author_id), { rel });
    const liked = await likedSet(c.env, 'reel', rows.map((r) => r.id), me && me.id);
    const out = [];
    for (const r of rows) {
      out.push({
        id: r.id, url: await signMedia(c.env, origin(c), r.video_key, 2 * DAY), coverUrl: r.cover_key ? await signMedia(c.env, origin(c), r.cover_key, 2 * DAY) : null,
        caption: r.caption, duration: r.duration, width: r.width, height: r.height, views: r.views, likes: r.like_count, comments: r.comment_count,
        liked: liked.has(r.id), commentsLocked: !!r.comments_locked, createdAt: r.created_at, author: r.as_alias ? aliasAuthor(r.as_alias) : au.get(r.author_id),
        mine: !!(me && r.author_id === me.id), shareUrl: `${origin(c)}/v/${r.id}`
      });
    }
    return out;
  }
  const reelsGate = (c) => (!sub(c, 'reels') ? R(c, 403, 'feature_off', 'ومضات غير متاحة حالياً', { feature: 'reels' }) : null);
  f.get('/reels', async (c) => {
    const no = reelsGate(c) || need(c); if (no) return no;
    const me = c.get('fme');
    const rel = await relCache(c.env, me.id);
    const before = Number(c.req.query('before')) || 0;
    const t = now();
    let top = [];
    if (!before) {
      const { results } = await c.env.DB.prepare(`SELECT r.* FROM reels r JOIN forum_users f ON f.id = r.author_id WHERE r.deleted_at IS NULL AND f.priority_until > ? AND f.priority_scope IN ('reels', 'all') AND r.created_at > ? ORDER BY r.created_at DESC LIMIT 3`).bind(t, t - 3 * DAY).all();
      top = results.filter((r) => !hiddenAuthor(rel, r.author_id));
    }
    const { results } = await c.env.DB.prepare('SELECT * FROM reels WHERE deleted_at IS NULL AND created_at < ? ORDER BY created_at DESC LIMIT 15').bind(before || t + 1).all();
    const seen = new Set(top.map((r) => r.id));
    return c.json({ items: await reelsOut(c, [...top, ...results.filter((r) => !seen.has(r.id) && !hiddenAuthor(rel, r.author_id))], rel), next: results.length === 15 ? results[results.length - 1].created_at : null });
  });
  f.get('/reels/:id', async (c) => {
    const no = reelsGate(c) || need(c); if (no) return no;
    const r = await c.env.DB.prepare('SELECT * FROM reels WHERE id = ? AND deleted_at IS NULL').bind(c.req.param('id')).first();
    if (!r) return R(c, 404, 'not_found', 'الومضة غير موجودة');
    return c.json((await reelsOut(c, [r]))[0]);
  });
  f.get('/users/:id/reels', async (c) => {
    const no = reelsGate(c) || need(c); if (no) return no;
    const u = await findUser(c.env, c.req.param('id'));
    if (!u) return R(c, 404, 'not_found', 'الحساب غير موجود');
    const { results } = await c.env.DB.prepare('SELECT * FROM reels WHERE author_id = ? AND deleted_at IS NULL AND as_alias IS NULL ORDER BY created_at DESC LIMIT 60').bind(u.id).all();
    return c.json({ items: await reelsOut(c, results) });
  });
  f.post('/reels', async (c) => {
    const no = reelsGate(c) || need(c) || canPost(c); if (no) return no;
    const me = c.get('fme');
    if (!(await rateLimit(c.env, 'freel:' + me.id, 10, DAY))) return R(c, 429, 'rate_limited', 'نشرت ومضات كثيرة اليوم');
    const b = await c.req.json().catch(() => ({}));
    const media = await ownMedia(c.env, me, [{ key: b.videoKey, width: b.width, height: b.height, duration: b.duration }], 'v', 1);
    if (!media || !media.length || media[0].type !== 'video') return R(c, 400, 'bad_media', 'ارفع فيديو');
    if (media[0].duration && media[0].duration > 90.5) return R(c, 400, 'too_long', 'أقصى مدة للومضة 90 ثانية');
    let cover = null;
    if (b.coverKey) { const cv = await ownMedia(c.env, me, [{ key: b.coverKey }], 'v', 1); if (cv && cv.length && cv[0].type === 'image') cover = cv[0].key; }
    const id = newId();
    await c.env.DB.prepare('INSERT INTO reels (id, author_id, video_key, cover_key, caption, duration, width, height, size, comments_locked, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, me.id, media[0].key, cover, clip(b.caption, 500), media[0].duration, media[0].width, media[0].height, media[0].size, b.commentsLocked ? 1 : 0, now()).run();
    return c.json((await reelsOut(c, [await c.env.DB.prepare('SELECT * FROM reels WHERE id = ?').bind(id).first()]))[0], 201);
  });
  f.post('/reels/:id/view', async (c) => {
    const me = c.get('fme');
    if (!me) return c.json({ ok: true });
    if (await rateLimit(c.env, `rv:${me.id}:${c.req.param('id')}`, 1, 6 * 3600000)) await c.env.DB.prepare('UPDATE reels SET views = views + 1 WHERE id = ?').bind(c.req.param('id')).run();
    return c.json({ ok: true });
  });
  f.patch('/reels/:id', async (c) => {
    const no = need(c); if (no) return no;
    const r = await c.env.DB.prepare('SELECT * FROM reels WHERE id = ? AND deleted_at IS NULL').bind(c.req.param('id')).first();
    if (!r || r.author_id !== c.get('fme').id) return R(c, 404, 'not_found', 'الومضة غير موجودة');
    const b = await c.req.json().catch(() => ({}));
    await c.env.DB.prepare('UPDATE reels SET comments_locked = ?, caption = ? WHERE id = ?').bind(b.commentsLocked === undefined ? r.comments_locked : b.commentsLocked ? 1 : 0, b.caption !== undefined ? clip(b.caption, 500) : r.caption, r.id).run();
    return c.json({ ok: true });
  });
  f.delete('/reels/:id', async (c) => {
    const no = need(c); if (no) return no;
    const r = await c.env.DB.prepare('SELECT * FROM reels WHERE id = ? AND deleted_at IS NULL').bind(c.req.param('id')).first();
    if (!r || r.author_id !== c.get('fme').id) return R(c, 404, 'not_found', 'الومضة غير موجودة');
    await deleteReel(c.env, r);
    return c.json({ ok: true });
  });

  // ---------- الرسائل الخاصة ----------
  async function dmAllowed(env, me, other) {
    if (!other || other.kind === 'founder' || other.id === me.id) return 'الحساب غير متاح';
    const rel = await relation(env, me, other.id);
    if (rel.blocked) return 'لقد حظرت هذا الحساب';
    if (rel.blockedMe) return 'لا يمكنك مراسلة هذا الحساب';
    const p = privOf(other);
    const existing = await env.DB.prepare('SELECT id FROM dm_threads WHERE a = ? AND b = ?').bind(...pair(me.id, other.id)).first();
    if (existing) return null;
    if (p.dm === 'none') return 'أغلق هذا الحساب الرسائل الخاصة';
    if (p.dm === 'friends' && rel.friend !== 'friends') return 'يستقبل هذا الحساب الرسائل من الأصدقاء فقط';
    return null;
  }
  async function dmMsgOut(env, o, m) {
    const out = { id: m.id, sender: m.sender, body: m.body, createdAt: m.created_at, deleted: !!m.deleted_at };
    if (m.media_key && !m.deleted_at) { out.mediaUrl = await signMedia(env, o, m.media_key); out.media = j(m.media_meta, {}); }
    if (m.story_id) out.storyId = m.story_id;
    return out;
  }
  f.get('/dms', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const { results } = await c.env.DB.prepare('SELECT * FROM dm_threads WHERE a = ?1 OR b = ?1 ORDER BY last_at DESC LIMIT 200').bind(me.id).all();
    const rel = await relCache(c.env, me.id);
    const au = await authors(c, results.map((t) => (t.a === me.id ? t.b : t.a)), { rel });
    return c.json({ items: results.map((t) => {
      const other = t.a === me.id ? t.b : t.a;
      const read = t.a === me.id ? t.a_read : t.b_read;
      return { id: t.id, user: au.get(other), lastAt: t.last_at, preview: t.last_preview, fromMe: t.last_sender === me.id, unread: t.last_sender !== me.id && t.last_at > read };
    }).filter((x) => x.user && !rel.blockedMe.has(x.user.id)) });
  });
  f.get('/dms/with/:id', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const other = await findUser(c.env, c.req.param('id'));
    if (!other) return R(c, 404, 'not_found', 'الحساب غير موجود');
    const [a, b] = pair(me.id, other.id);
    const th = await c.env.DB.prepare('SELECT * FROM dm_threads WHERE a = ? AND b = ?').bind(a, b).first();
    const after = Number(c.req.query('after')) || 0;
    const msgs = th ? (await c.env.DB.prepare(`SELECT * FROM dm_messages WHERE thread_id = ? AND created_at > ? ORDER BY created_at ${after ? 'ASC' : 'DESC'} LIMIT 200`).bind(th.id, after).all()).results : [];
    if (!after) msgs.reverse();
    if (th) await c.env.DB.prepare(`UPDATE dm_threads SET ${th.a === me.id ? 'a_read' : 'b_read'} = ? WHERE id = ?`).bind(now(), th.id).run();
    const items = [];
    for (const m of msgs) items.push(await dmMsgOut(c.env, origin(c), m));
    const au = await authors(c, [other.id]);
    return c.json({ user: au.get(other.id), threadId: th ? th.id : null, items, otherReadAt: th ? (th.a === me.id ? th.b_read : th.a_read) : 0, blockedReason: await dmAllowed(c.env, me, other) });
  });
  f.post('/dms/with/:id', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const other = await findUser(c.env, c.req.param('id'));
    const why = await dmAllowed(c.env, me, other);
    if (why) return R(c, 403, 'dm_off', why);
    if (!(await rateLimit(c.env, 'fdm:' + me.id, 120, 3600000))) return R(c, 429, 'rate_limited', 'رسائل كثيرة، انتظر قليلاً');
    const b = await c.req.json().catch(() => ({}));
    let body = clip(b.body, 2000), mediaKey = null, meta = null, storyId = null;
    if (b.mediaKey) {
      const m = await ownMedia(c.env, me, [{ key: b.mediaKey, width: b.width, height: b.height, duration: b.duration }], 'dm', 1);
      if (!m || !m.length) return R(c, 400, 'bad_media', 'ملف غير صالح');
      mediaKey = m[0].key; meta = JSON.stringify({ type: m[0].type, width: m[0].width, height: m[0].height, duration: m[0].duration });
    }
    if (b.storyId) { const s = await c.env.DB.prepare('SELECT id FROM stories WHERE id = ? AND author_id = ?').bind(String(b.storyId), other.id).first(); storyId = s ? s.id : null; }
    if (!body && !mediaKey) return R(c, 400, 'empty', 'الرسالة فارغة');
    const [a, bb] = pair(me.id, other.id);
    const t = now();
    let th = await c.env.DB.prepare('SELECT * FROM dm_threads WHERE a = ? AND b = ?').bind(a, bb).first();
    if (!th) { await c.env.DB.prepare('INSERT OR IGNORE INTO dm_threads (id, a, b, last_at, created_at) VALUES (?, ?, ?, ?, ?)').bind(newId(), a, bb, t, t).run(); th = await c.env.DB.prepare('SELECT * FROM dm_threads WHERE a = ? AND b = ?').bind(a, bb).first(); }
    const id = newId();
    const pv = body ? clip(body, 120) : 'صورة';
    await c.env.DB.batch([
      c.env.DB.prepare('INSERT INTO dm_messages (id, thread_id, sender, body, media_key, media_meta, story_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(id, th.id, me.id, body, mediaKey, meta, storyId, t),
      c.env.DB.prepare(`UPDATE dm_threads SET last_at = ?, last_preview = ?, last_sender = ?, ${th.a === me.id ? 'a_read' : 'b_read'} = ? WHERE id = ?`).bind(t, storyId ? 'ردّ على قصتك' : pv, me.id, t, th.id)
    ]);
    if (other.user_id) {
      await hubPush(c.env, other.user_id, { type: 'forum.dm', from: me.id });
      await sendPush(c.env, [other.user_id], { title: `@${me.username}`, body: storyId ? 'ردّ على قصتك' : pv, data: { type: 'forum', screen: 'dm', user: me.id } });
    }
    return c.json(await dmMsgOut(c.env, origin(c), { id, sender: me.id, body, media_key: mediaKey, media_meta: meta, story_id: storyId, created_at: t }), 201);
  });
  f.delete('/dms/messages/:mid', async (c) => {
    const no = need(c); if (no) return no;
    const m = await c.env.DB.prepare('SELECT * FROM dm_messages WHERE id = ?').bind(c.req.param('mid')).first();
    if (!m || m.sender !== c.get('fme').id) return R(c, 404, 'not_found', 'الرسالة غير موجودة');
    await c.env.DB.prepare(`UPDATE dm_messages SET deleted_at = ?, body = '' WHERE id = ?`).bind(now(), m.id).run();
    if (m.media_key) await c.env.MEDIA.delete(m.media_key);
    return c.json({ ok: true });
  });

  // ---------- البلاغات ----------
  f.post('/reports', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    if (!(await rateLimit(c.env, 'freport:' + me.id, 20, DAY))) return R(c, 429, 'rate_limited', 'أرسلت بلاغات كثيرة اليوم');
    const b = await c.req.json().catch(() => ({}));
    const types = { post: 'posts', comment: 'comments', story: 'stories', reel: 'reels', user: 'forum_users', dm: 'dm_messages' };
    if (!types[b.targetType]) return R(c, 400, 'bad_type', 'نوع غير معروف');
    const row = await c.env.DB.prepare(`SELECT * FROM ${types[b.targetType]} WHERE id = ?`).bind(String(b.targetId || '')).first();
    if (!row) return R(c, 404, 'not_found', 'غير موجود');
    const author = row.author_id || row.sender || (b.targetType === 'user' ? row.id : null);
    const dup = await c.env.DB.prepare(`SELECT id FROM reports WHERE reporter = ? AND target_type = ? AND target_id = ? AND status = 'open'`).bind(me.id, b.targetType, row.id).first();
    if (dup) return c.json({ ok: true, duplicate: true });
    await c.env.DB.prepare('INSERT INTO reports (id, reporter, target_type, target_id, target_author, reason, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(newId(), me.id, b.targetType, row.id, author, REPORT_REASONS.includes(b.reason) ? b.reason : 'غير ذلك', clip(b.note, 500), now()).run();
    return c.json({ ok: true }, 201);
  });

  // ---------- التصنيف ----------
  f.get('/rankings', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const { results } = await c.env.DB.prepare('SELECT * FROM rankings ORDER BY change DESC, workouts30 DESC, shared_at ASC LIMIT 50').all();
    const ranks = new Map(results.map((r, i) => [r.forum_id, i + 1]));
    const rel = await relCache(c.env, me.id);
    const au = await authors(c, results.map((r) => r.forum_id), { ranks, rel });
    const mine = await c.env.DB.prepare('SELECT * FROM rankings WHERE forum_id = ?').bind(me.id).first();
    return c.json({
      items: results.map((r, i) => ({ rank: i + 1, user: au.get(r.forum_id), change: r.change, startWeight: r.start_weight, currentWeight: r.current_weight, workouts30: r.workouts30, sharedAt: r.shared_at })).filter((x) => x.user && !rel.blockedMe.has(x.user.id)),
      mine: mine ? { rank: ranks.get(me.id) || null, change: mine.change, startWeight: mine.start_weight, currentWeight: mine.current_weight, workouts30: mine.workouts30 } : null,
      canShare: !!me.user_id && c.get('user').role === 'member'
    });
  });
  // المشترك يشارك نتائجه بإيده: الوزن من البداية لآخر قياس، وعدد تمارين آخر 30 يوم
  f.post('/rankings/share', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    if (!me.user_id || c.get('user').role !== 'member' || me.user_id !== c.get('user').id) return R(c, 403, 'forbidden', 'المشاركة متاحة للمشتركين فقط');
    const u = await c.env.DB.prepare('SELECT start_weight FROM users WHERE id = ?').bind(me.user_id).first();
    const first = await c.env.DB.prepare('SELECT weight FROM checkins WHERE member_id = ? AND weight IS NOT NULL ORDER BY at ASC LIMIT 1').bind(me.user_id).first();
    const last = await c.env.DB.prepare('SELECT weight FROM checkins WHERE member_id = ? AND weight IS NOT NULL ORDER BY at DESC LIMIT 1').bind(me.user_id).first();
    const start = (u && u.start_weight) || (first && first.weight);
    if (!start || !last) return R(c, 400, 'no_data', 'سجّل وزنك من «تقدّمي» لتتمكن من مشاركة نتائجك');
    const w = await c.env.DB.prepare('SELECT count(*) AS n FROM workouts WHERE member_id = ? AND at > ?').bind(me.user_id, now() - 30 * DAY).first();
    const change = Math.round((start - last.weight) * 10) / 10;
    await c.env.DB.prepare('INSERT INTO rankings (forum_id, start_weight, current_weight, change, workouts30, shared_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(forum_id) DO UPDATE SET start_weight = excluded.start_weight, current_weight = excluded.current_weight, change = excluded.change, workouts30 = excluded.workouts30, shared_at = excluded.shared_at')
      .bind(me.id, start, last.weight, change, w.n, now()).run();
    return c.json({ ok: true, change });
  });
  f.delete('/rankings/share', async (c) => {
    const no = need(c); if (no) return no;
    await c.env.DB.prepare('DELETE FROM rankings WHERE forum_id = ?').bind(c.get('fme').id).run();
    return c.json({ ok: true });
  });

  // ---------- الإشعارات ----------
  f.get('/notifs', async (c) => {
    const no = need(c); if (no) return no;
    const me = c.get('fme');
    const { results } = await c.env.DB.prepare('SELECT * FROM forum_notifs WHERE forum_id = ? ORDER BY created_at DESC LIMIT 100').bind(me.id).all();
    const rel = await relCache(c.env, me.id);
    const au = await authors(c, results.map((n) => n.actor_id), { rel });
    return c.json({ items: results.map((n) => ({ id: n.id, type: n.type, actor: au.get(n.actor_id) || null, targetType: n.target_type, targetId: n.target_id, body: n.body, read: !!n.read, at: n.created_at })).filter((n) => !n.actor || !hiddenAuthor(rel, n.actor.id)) });
  });
  f.post('/notifs/read', async (c) => {
    const no = need(c); if (no) return no;
    await c.env.DB.prepare('UPDATE forum_notifs SET read = 1 WHERE forum_id = ? AND read = 0').bind(c.get('fme').id).run();
    return c.json({ ok: true });
  });

  app.route('/forum', f);

  // صفحة مشاركة ومضة (رابط عام يفتح بالمتصفح)
  app.get('/v/:id', async (c) => {
    const feats = await featuresFor(c.env, null);
    const r = await c.env.DB.prepare('SELECT r.*, f.name, f.username FROM reels r JOIN forum_users f ON f.id = r.author_id WHERE r.id = ? AND r.deleted_at IS NULL').bind(c.req.param('id')).first();
    if (!r || !feats.reels.on) return c.html('<!doctype html><meta charset="utf-8"><title>عراق فيت</title><body style="font-family:system-ui;text-align:center;padding:60px">الومضة غير متاحة</body>', 404);
    const url = await signMedia(c.env, origin(c), r.video_key, DAY);
    const esc = (s) => String(s || '').replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
    const who = r.as_alias ? esc(r.as_alias) : `${esc(r.name)} · @${esc(r.username)}`;
    c.header('content-security-policy', "default-src 'none'; media-src 'self'; style-src 'unsafe-inline'; img-src 'self'");
    return c.html(`<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>ومضة من عراق فيت</title><meta property="og:title" content="ومضة من عراق فيت"><meta property="og:description" content="${esc(r.caption).slice(0, 150)}"></head>
<body style="margin:0;background:#000;color:#fff;font-family:system-ui,-apple-system,'Segoe UI',Tahoma,sans-serif;min-height:100vh;display:flex;flex-direction:column;align-items:center">
<video src="${url}" controls playsinline autoplay muted loop style="width:100%;max-width:480px;max-height:80vh;background:#000"></video>
<div style="max-width:480px;width:100%;padding:14px 16px;box-sizing:border-box"><b>${who}</b><p style="opacity:.85;white-space:pre-wrap;margin:6px 0 16px">${esc(r.caption)}</p>
<p style="opacity:.6;font-size:14px">شوف ومضات أكثر بتطبيق عراق فيت</p></div></body></html>`);
  });
}

// ---------- حذف حساب المجتمع نهائياً ----------
// ينحذف اليوزر والإيميل وكلمة المرور وكل منشوراته وقصصه وومضاته وتعليقاته وإعجاباته ومحادثاته الخاصة (والملفات من التخزين)،
// بدون أي استرجاع. حسابه بالتطبيق وملفاته عند المدرب خط أحمر: ما تنمس.
export async function purgeForumAccount(env, me) {
  const id = me.id;
  const all = async (sql, ...b) => (await env.DB.prepare(sql).bind(...b).all()).results;
  for (const p of await all('SELECT * FROM posts WHERE author_id = ? AND deleted_at IS NULL', id)) await deletePost(env, p);
  for (const s of await all('SELECT * FROM stories WHERE author_id = ?', id)) await deleteStory(env, s);
  for (const r of await all('SELECT * FROM reels WHERE author_id = ? AND deleted_at IS NULL', id)) await deleteReel(env, r);
  // المحادثات الخاصة معه: تنمسح كلها مع ملفاتها
  const threads = await all('SELECT id FROM dm_threads WHERE a = ? OR b = ?', id, id);
  for (const t of threads) {
    for (const m of await all('SELECT media_key FROM dm_messages WHERE thread_id = ? AND media_key IS NOT NULL', t.id)) await env.MEDIA.delete(m.media_key).catch(() => {});
    await env.DB.batch([env.DB.prepare('DELETE FROM dm_messages WHERE thread_id = ?').bind(t.id), env.DB.prepare('DELETE FROM dm_threads WHERE id = ?').bind(t.id)]);
  }
  // تعليقاته وإعجاباته على منشورات غيره: نمسحها ونرجع نحسب العدادات
  const touched = await all(`SELECT DISTINCT target_type, target_id FROM comments WHERE author_id = ? UNION SELECT DISTINCT target_type, target_id FROM likes WHERE user_id = ?`, id, id);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM comments WHERE author_id = ?').bind(id),
    env.DB.prepare('DELETE FROM likes WHERE user_id = ?').bind(id),
    env.DB.prepare('DELETE FROM poll_votes WHERE user_id = ?').bind(id),
    env.DB.prepare('DELETE FROM story_views WHERE viewer_id = ?').bind(id),
    env.DB.prepare('DELETE FROM follows WHERE follower = ? OR followee = ?').bind(id, id),
    env.DB.prepare('DELETE FROM friends WHERE a = ? OR b = ?').bind(id, id),
    env.DB.prepare('DELETE FROM blocks WHERE blocker = ? OR blocked = ?').bind(id, id),
    env.DB.prepare('DELETE FROM hides WHERE owner = ? OR target = ?').bind(id, id),
    env.DB.prepare('DELETE FROM forum_notifs WHERE forum_id = ? OR actor_id = ?').bind(id, id),
    env.DB.prepare('DELETE FROM rankings WHERE forum_id = ?').bind(id),
    env.DB.prepare('DELETE FROM forum_sessions WHERE forum_id = ?').bind(id),
  ]);
  for (const t of touched) {
    const table = t.target_type === 'post' ? 'posts' : t.target_type === 'reel' ? 'reels' : null;
    if (!table) continue;
    await env.DB.prepare(`UPDATE ${table} SET like_count = (SELECT count(*) FROM likes WHERE target_type = ? AND target_id = ?), comment_count = (SELECT count(*) FROM comments WHERE target_type = ? AND target_id = ? AND deleted_at IS NULL) WHERE id = ?`)
      .bind(t.target_type, t.target_id, t.target_type, t.target_id, t.target_id).run().catch(() => {});
  }
  if (me.avatar_key && me.avatar_key.startsWith('fa/')) await env.MEDIA.delete(me.avatar_key).catch(() => {});
  await env.DB.prepare('DELETE FROM forum_users WHERE id = ?').bind(id).run();
}

// ---------- الحذف (يمسح الملفات من التخزين) ----------
export async function deletePost(env, p) {
  for (const m of j(p.media, [])) if (m.key) await env.MEDIA.delete(m.key);
  await env.DB.prepare(`UPDATE posts SET deleted_at = ?, media = '[]' WHERE id = ?`).bind(now(), p.id).run();
  await env.DB.prepare(`DELETE FROM likes WHERE target_type = 'post' AND target_id = ?`).bind(p.id).run();
}
export async function deleteStory(env, s) {
  await env.MEDIA.delete(s.media_key);
  await env.DB.batch([env.DB.prepare('DELETE FROM stories WHERE id = ?').bind(s.id), env.DB.prepare('DELETE FROM story_views WHERE story_id = ?').bind(s.id)]);
}
export async function deleteReel(env, r) {
  await env.MEDIA.delete(r.video_key);
  if (r.cover_key) await env.MEDIA.delete(r.cover_key);
  await env.DB.prepare('UPDATE reels SET deleted_at = ? WHERE id = ?').bind(now(), r.id).run();
  await env.DB.prepare(`DELETE FROM likes WHERE target_type = 'reel' AND target_id = ?`).bind(r.id).run();
}

// الحذف التلقائي: المنشورات بعد 60 يوم من نشرها، والقصص بعد 60 يوم من انتهاء الـ24 ساعة
export async function runForumCleanup(env) {
  const t = now();
  const { results: posts } = await env.DB.prepare('SELECT * FROM posts WHERE deleted_at IS NULL AND created_at < ? LIMIT 50').bind(t - KEEP_DAYS * DAY).all();
  for (const p of posts) await deletePost(env, p);
  const { results: stories } = await env.DB.prepare('SELECT * FROM stories WHERE expires_at < ? LIMIT 50').bind(t - KEEP_DAYS * DAY).all();
  for (const s of stories) await deleteStory(env, s);
  await env.DB.prepare('DELETE FROM forum_sessions WHERE expires_at < ?').bind(t).run();
  await env.DB.prepare('DELETE FROM forum_notifs WHERE created_at < ?').bind(t - 90 * DAY).run();
  return posts.length + stories.length;
}
