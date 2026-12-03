// إشعارات يدوية من لوحة التحكم: لشخص، أو للمشتركين، أو للكل، أو للي سجّلوا اليوم، فورية أو مجدولة
import { DAY, now, newId, subStatus, pickSub, clip, baghdadDay, dayStart } from './lib.js';
import { sendPush } from './notify.js';

export const AUDIENCES = {
  user: 'شخص واحد',
  active: 'المشتركين الفعّالين',
  members: 'كل المشتركين',
  all: 'الكل (المشتركين والمدرب)',
  today: 'المسجّلين اليوم (ترحيب)',
  expiring: 'اللي اشتراكهم يخلص خلال أسبوع'
};

export async function audienceUsers(env, audience, userId) {
  const t = now();
  if (audience === 'user') {
    const u = userId ? await env.DB.prepare('SELECT id FROM users WHERE id = ? AND deleted_at IS NULL').bind(userId).first() : null;
    return u ? [u.id] : [];
  }
  if (audience === 'all') return (await env.DB.prepare(`SELECT id FROM users WHERE deleted_at IS NULL AND id != 'review'`).all()).results.map((r) => r.id);
  const members = (await env.DB.prepare(`SELECT id, created_at FROM users WHERE role = 'member' AND deleted_at IS NULL AND id != 'review'`).all()).results;
  if (audience === 'members') return members.map((r) => r.id);
  if (audience === 'today') {
    // اللي فعّلوا حسابهم اليوم بتوقيت بغداد (أول دخول)
    const from = dayStart(baghdadDay(t));
    const { results } = await env.DB.prepare('SELECT DISTINCT user_id FROM invites WHERE used_at >= ?').bind(from).all();
    const set = new Set(members.map((m) => m.id));
    return results.map((r) => r.user_id).filter((id) => set.has(id));
  }
  const subs = (await env.DB.prepare('SELECT * FROM subscriptions').all()).results;
  return members.filter((m) => {
    const st = subStatus(pickSub(subs.filter((s) => s.user_id === m.id), t), t);
    if (audience === 'expiring') return st.state === 'active' && st.daysLeft <= 7;
    return st.state === 'active';
  }).map((m) => m.id);
}

export function pushInput(b) {
  const title = clip(b.title, 80), body = clip(b.body, 300);
  if (!title || !body) return { error: 'اكتب عنوان ونص الإشعار' };
  if (!AUDIENCES[b.audience]) return { error: 'اختار لمن يوصل الإشعار' };
  if (b.audience === 'user' && !b.userId) return { error: 'اختار الشخص' };
  const route = clip(b.route, 120);
  if (route && !/^\/[a-z0-9/_-]*$/i.test(route)) return { error: 'الصفحة لازم تبدي بـ / مثل /journey' };
  const sendAt = Number(b.sendAt) || 0;
  if (sendAt && sendAt > now() + 90 * DAY) return { error: 'الجدولة لحد 90 يوم' };
  return { title, body, audience: b.audience, userId: b.audience === 'user' ? clip(b.userId, 40) : null, route: route || null, sendAt: sendAt > now() + 60000 ? sendAt : 0 };
}

export async function deliver(env, row) {
  const ids = await audienceUsers(env, row.audience, row.user_id);
  const n = await sendPush(env, ids, { title: row.title, body: row.body, data: { type: 'admin', route: row.route || undefined }, channelId: 'messages' }).catch(() => 0);
  await env.DB.prepare(`UPDATE admin_pushes SET status = 'sent', sent_at = ?, sent_count = ?, recipients = ? WHERE id = ?`).bind(now(), n || 0, ids.length, row.id).run();
  return { recipients: ids.length, sent: n || 0 };
}

export async function createPush(env, f, staffId) {
  const id = newId();
  const t = now();
  await env.DB.prepare(`INSERT INTO admin_pushes (id, title, body, audience, user_id, route, send_at, status, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 'scheduled', ?, ?)`)
    .bind(id, f.title, f.body, f.audience, f.userId, f.route, f.sendAt || t, staffId, t).run();
  const row = await env.DB.prepare('SELECT * FROM admin_pushes WHERE id = ?').bind(id).first();
  if (!f.sendAt) await deliver(env, row);
  return env.DB.prepare('SELECT * FROM admin_pushes WHERE id = ?').bind(id).first();
}

// تشتغل ويه المهام المجدولة كل 15 دقيقة
export async function runDuePushes(env) {
  const { results } = await env.DB.prepare(`SELECT * FROM admin_pushes WHERE status = 'scheduled' AND send_at <= ? ORDER BY send_at LIMIT 10`).bind(now()).all();
  for (const r of results) await deliver(env, r);
  return results.length;
}

export function pushOut(r, names) {
  return { id: r.id, title: r.title, body: r.body, audience: r.audience, audienceLabel: AUDIENCES[r.audience] || r.audience, userId: r.user_id, userName: r.user_id && names ? names.get(r.user_id) || null : null, route: r.route, sendAt: r.send_at, status: r.status, sentAt: r.sent_at, recipients: r.recipients, sentCount: r.sent_count, createdAt: r.created_at };
}
