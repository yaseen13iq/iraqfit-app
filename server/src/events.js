// مركز الإشعارات حسب الحدث: كل إشعار تلقائي يتشغّل ويتطفّى من اللوحة، ونصه ووقته قابلين للتعديل
import { DAY, now, newId, clip, getSetting, setSetting, subStatus, pickSub, baghdadParts } from './lib.js';
import { sendPush } from './notify.js';

export const EVENTS_DEFAULT = {
  welcome: { on: true, title: 'أهلاً بيك بعراق فيت 👋', body: 'حسابك تفعّل. اكتب للمدرب إذا عندك أي سؤال، وجدولك يوصلك هنا.' },
  expiring: { on: true, days: 3, title: 'اشتراكك قرب يخلص', body: 'باقي {days} أيام على اشتراكك. جدده من المدرب حتى ما تنقطع متابعتك.' },
  noCheckin: { on: false, days: 10, title: 'وين وصلت؟', body: 'صار {days} يوم ما سجّلت وزنك. سجّله هسه حتى يبين تقدّمك للمدرب.' },
  hour: 18
};

export async function eventsConfig(env) {
  const s = (await getSetting(env, 'events', null)) || {};
  const out = { hour: Number.isInteger(s.hour) ? s.hour : EVENTS_DEFAULT.hour };
  for (const k of ['welcome', 'expiring', 'noCheckin']) out[k] = { ...EVENTS_DEFAULT[k], ...(s[k] || {}) };
  return out;
}
export async function saveEventsConfig(env, b) {
  const cur = await eventsConfig(env);
  const next = { hour: Number.isInteger(Number(b.hour)) && Number(b.hour) >= 0 && Number(b.hour) <= 23 ? Number(b.hour) : cur.hour };
  for (const k of ['welcome', 'expiring', 'noCheckin']) {
    const x = b[k] || {};
    next[k] = {
      on: typeof x.on === 'boolean' ? x.on : cur[k].on,
      title: clip(x.title, 80) || cur[k].title,
      body: clip(x.body, 240) || cur[k].body
    };
    if ('days' in EVENTS_DEFAULT[k]) { const d = Math.round(Number(x.days)); next[k].days = d >= 1 && d <= 60 ? d : cur[k].days; }
  }
  await setSetting(env, 'events', next);
  return next;
}

const fill = (t, vars) => String(t).replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));

// كل إشعار ينرسل مرة وحدة لنفس الحدث (ref = الاشتراك أو اليوم)
async function once(env, userId, kind, ref) {
  const r = await env.DB.prepare('INSERT OR IGNORE INTO event_log (user_id, kind, ref, created_at) VALUES (?, ?, ?, ?)').bind(userId, kind, ref, now()).run();
  return !!r.meta.changes;
}

// الترحيب: أول ما يفعّل حسابه بالكود
export async function onActivated(env, userId) {
  const cfg = await eventsConfig(env);
  if (!cfg.welcome.on || !(await once(env, userId, 'welcome', 'first'))) return;
  // نأخّره شوية حتى يكون الجهاز سجّل رمز الإشعارات
  await sendPush(env, [userId], { title: cfg.welcome.title, body: fill(cfg.welcome.body, {}), data: { type: 'admin', route: '/member/chat' } }).catch(() => {});
}

// يشتغل ويه المهام المجدولة: مرة باليوم بالساعة المختارة (بتوقيت بغداد)
export async function runDailyEvents(env, force = false) {
  const cfg = await eventsConfig(env);
  const t = now();
  const { hour, minute } = baghdadParts(t);
  if (!force && !(hour === cfg.hour && minute < 15)) return { skipped: true };
  const members = (await env.DB.prepare(`SELECT id FROM users WHERE role = 'member' AND deleted_at IS NULL AND id != 'review'`).all()).results;
  const subs = (await env.DB.prepare('SELECT * FROM subscriptions').all()).results;
  const lastCk = new Map((await env.DB.prepare('SELECT member_id, max(at) AS at FROM checkins GROUP BY member_id').all()).results.map((r) => [r.member_id, r.at]));
  const joined = new Set((await env.DB.prepare('SELECT DISTINCT user_id FROM invites WHERE used_at IS NOT NULL').all()).results.map((r) => r.user_id));
  let sent = 0;
  for (const m of members) {
    if (!joined.has(m.id)) continue;
    const cur = pickSub(subs.filter((s) => s.user_id === m.id), t);
    const st = subStatus(cur, t);
    if (st.state !== 'active') continue;
    if (cfg.expiring.on && st.daysLeft <= cfg.expiring.days && st.daysLeft >= 0 && (await once(env, m.id, 'expiring', cur.id + ':' + cur.ends_at))) {
      await sendPush(env, [m.id], { title: cfg.expiring.title, body: fill(cfg.expiring.body, { days: st.daysLeft }), data: { type: 'admin', route: '/member/chat' } }).catch(() => {});
      sent++;
    }
    const last = lastCk.get(m.id) || cur.starts_at;
    const gap = Math.floor((t - last) / DAY);
    if (cfg.noCheckin.on && gap >= cfg.noCheckin.days && (await once(env, m.id, 'noCheckin', String(Math.floor(t / (cfg.noCheckin.days * DAY)))))) {
      await sendPush(env, [m.id], { title: cfg.noCheckin.title, body: fill(cfg.noCheckin.body, { days: gap }), data: { type: 'admin', route: '/progress' } }).catch(() => {});
      sent++;
    }
  }
  return { sent };
}

export async function eventStats(env) {
  const { results } = await env.DB.prepare('SELECT kind, count(*) AS n FROM event_log WHERE created_at > ? GROUP BY kind').bind(now() - 30 * DAY).all();
  return Object.fromEntries(results.map((r) => [r.kind, r.n]));
}
export { newId };
