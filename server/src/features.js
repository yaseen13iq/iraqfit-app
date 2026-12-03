// ميزات المتابعة: المواعيد، الوزن والقياسات، الجدول و«تمرّنت اليوم»، مكتبة التمارين،
// التقييمات، الاستبيانات، تذكيرات المدرب، لوحة المتابعة، سجل التغييرات، والصور الشخصية
import { COACH_ID, DAY, now, newId, clip, subStatus, pickSub, signMedia, baghdadDay, baghdadParts, dayStart, num, rateLimit } from './lib.js';
import { hubPush, sendPush } from './notify.js';
import { audienceIds } from './cron.js';

const WEEKDAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
export const MUSCLES = ['صدر', 'ظهر', 'أكتاف', 'باي', 'تراي', 'أرجل', 'مؤخرة', 'بطن', 'سواعد', 'كارديو', 'كامل الجسم'];
export const EX_TYPES = ['حديد', 'أجهزة وكيبل', 'وزن الجسم', 'كارديو', 'إطالة وإحماء'];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];
const VIDEO_TYPES = ['video/mp4', 'video/quicktime', 'video/webm'];
const PART_SIZE = 10 * 1024 * 1024;
const MAX_VIDEO = 1024 * 1024 * 1024;

export async function logEvent(env, memberId, type, detail) {
  try {
    await env.DB.prepare('INSERT INTO events (id, member_id, type, detail, created_at) VALUES (?, ?, ?, ?, ?)').bind(newId(), memberId, type, clip(detail, 300), now()).run();
  } catch {}
}

// سلسلة الالتزام: أيام التمرين المتتالية. أيام الراحة بالجدول ما تكسر السلسلة، واليوم الحالي ما يكسرها قبل ما يخلص.
// بدون جدول: أي يوم فات بدون تمرين يكسرها.
export function workoutStreak(days, plan, today, weekday) {
  const hasPlan = isTrainingPlan(plan);
  const sorted = [...days].sort();
  const dayMs = 86400000;
  const toMs = (d) => Date.parse(d + 'T12:00:00Z');
  const wdOf = (d) => (weekday + Math.round((toMs(d) - toMs(today)) / dayMs) % 7 + 7) % 7;
  const counts = (d) => !hasPlan || (plan[wdOf(d)] && !plan[wdOf(d)].rest);
  // الحالية: نرجع من اليوم للخلف
  let current = 0;
  for (let i = 0; i < 400; i++) {
    const d = new Date(toMs(today) - i * dayMs).toISOString().slice(0, 10);
    if (days.has(d)) { current++; continue; }
    if (i === 0) continue; // اليوم ما خلص بعد
    if (!counts(d)) continue; // يوم راحة
    break;
  }
  // الأفضل: نمشي على كل الأيام من أول تمرين
  let best = 0, run = 0;
  if (sorted.length) {
    for (let t = toMs(sorted[0]); t <= toMs(today); t += dayMs) {
      const d = new Date(t).toISOString().slice(0, 10);
      if (days.has(d)) { run++; best = Math.max(best, run); }
      else if (d !== today && counts(d)) run = 0;
    }
  }
  return { current, best: Math.max(best, current) };
}

// ---------- رحلتي مع عراق فيت ----------
export const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100, 200, 365];
const WORKOUT_MILESTONES = [1, 10, 50, 100, 250, 500];
const LOYAL_MILESTONES = [30, 90, 180, 365, 730];

// متى وصل المشترك لكل حد بالسلسلة وبعدد التمارين (نمشي على الأيام من أول تمرين)
export function milestoneDates(days, plan, today, weekday) {
  const hasPlan = isTrainingPlan(plan);
  const sorted = [...days].sort();
  const dayMs = 86400000;
  const toMs = (d) => Date.parse(d + 'T12:00:00Z');
  const wdOf = (d) => (weekday + Math.round((toMs(d) - toMs(today)) / dayMs) % 7 + 7) % 7;
  const counts = (d) => !hasPlan || (plan[wdOf(d)] && !plan[wdOf(d)].rest);
  const streak = {}, total = {};
  let run = 0, n = 0;
  if (sorted.length) {
    for (let t = toMs(sorted[0]); t <= toMs(today); t += dayMs) {
      const d = new Date(t).toISOString().slice(0, 10);
      if (days.has(d)) {
        run++; n++;
        for (const m of STREAK_MILESTONES) if (run >= m && !streak[m]) streak[m] = d;
        for (const m of WORKOUT_MILESTONES) if (n >= m && !total[m]) total[m] = d;
      } else if (d !== today && counts(d)) run = 0;
    }
  }
  return { streak, total };
}

export async function journeyData(env, u) {
  const today = baghdadDay();
  const { weekday } = baghdadParts();
  const plan = parsePlan(u.week_plan);
  const [wk, cks, subs, progs, bdg] = await Promise.all([
    env.DB.prepare('SELECT day, at FROM workouts WHERE member_id = ? ORDER BY day').bind(u.id).all(),
    env.DB.prepare('SELECT at, weight FROM checkins WHERE member_id = ? ORDER BY at').bind(u.id).all(),
    env.DB.prepare('SELECT plan, starts_at, ends_at, created_at FROM subscriptions WHERE user_id = ? ORDER BY starts_at').bind(u.id).all(),
    env.DB.prepare(`SELECT body, media_meta, created_at FROM messages WHERE member_id = ? AND sender_id = ? AND kind = 'file' AND deleted_at IS NULL ORDER BY created_at`).bind(u.id, COACH_ID).all(),
    env.DB.prepare(`SELECT type, granted_at FROM badges WHERE user_id = ? AND status = 'active' ORDER BY granted_at`).bind(u.id).all().catch(() => ({ results: [] }))
  ]);
  const workouts = wk.results, checks = cks.results.filter((x) => x.weight != null);
  const days = new Set(workouts.map((w) => w.day));
  const atOf = new Map(workouts.map((w) => [w.day, w.at]));
  const { current, best } = workoutStreak(days, plan, today, weekday);
  const ms = milestoneDates(days, plan, today, weekday);
  const joinedAt = u.created_at;
  const withUs = Math.max(0, Math.floor((now() - joinedAt) / DAY));
  const startWeight = u.start_weight != null ? u.start_weight : checks.length ? checks[0].weight : null;
  const lastWeight = checks.length ? checks[checks.length - 1].weight : null;

  const achievements = [
    ...STREAK_MILESTONES.map((m) => ({ id: 'streak' + m, kind: 'streak', n: m, at: ms.streak[m] ? atOf.get(ms.streak[m]) || null : null, progress: Math.min(1, best / m) })),
    ...WORKOUT_MILESTONES.map((m) => ({ id: 'workouts' + m, kind: 'workouts', n: m, at: ms.total[m] ? atOf.get(ms.total[m]) || null : null, progress: Math.min(1, workouts.length / m) })),
    ...LOYAL_MILESTONES.map((m) => ({ id: 'loyal' + m, kind: 'loyal', n: m, at: withUs >= m ? joinedAt + m * DAY : null, progress: Math.min(1, withUs / m) })),
    { id: 'checkin1', kind: 'checkin', n: 1, at: checks.length ? checks[0].at : null, progress: checks.length ? 1 : 0 },
    { id: 'checkin10', kind: 'checkin', n: 10, at: checks.length >= 10 ? checks[9].at : null, progress: Math.min(1, checks.length / 10) }
  ];

  const tl = [{ type: 'joined', at: joinedAt }];
  subs.results.forEach((s, i) => { if (i > 0 || s.starts_at > joinedAt + DAY) tl.push({ type: 'subscription', at: s.starts_at, plan: s.plan, renew: i > 0 }); });
  for (const a of achievements) if (a.at) tl.push({ type: 'achievement', at: a.at, kind: a.kind, n: a.n });
  for (const p of progs.results) { let name = p.body; try { name = name || (JSON.parse(p.media_meta || '{}').name || ''); } catch {} tl.push({ type: 'program', at: p.created_at, name: clip(name, 80) }); }
  checks.forEach((ck, i) => tl.push({ type: 'weight', at: ck.at, weight: ck.weight, diff: i > 0 ? Math.round((ck.weight - checks[i - 1].weight) * 10) / 10 : null }));
  for (const b of bdg.results) tl.push({ type: 'badge', at: b.granted_at, badge: b.type });
  tl.sort((a, b) => b.at - a.at);

  return {
    joinedAt, withUs, today,
    stats: {
      workouts: workouts.length, currentStreak: current, bestStreak: best,
      checkins: checks.length, startWeight, lastWeight,
      weightChange: startWeight != null && lastWeight != null ? Math.round((lastWeight - startWeight) * 10) / 10 : null,
      programs: progs.results.length, subscriptions: subs.results.length
    },
    achievements,
    timeline: tl.slice(0, 300)
  };
}

export function fmtWhen(t) {
  try {
    return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { timeZone: 'Asia/Baghdad', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' }).format(new Date(t));
  } catch {
    return new Date(t + 3 * 3600000).toISOString().slice(0, 16).replace('T', ' ');
  }
}

// مرة وحدة فقط لكل مفتاح (حتى الإشعار ما يتكرر)
async function once(env, key) {
  const r = await env.DB.prepare('INSERT OR IGNORE INTO notices (key, created_at) VALUES (?, ?)').bind(key, now()).run();
  return r.meta.changes > 0;
}

function parsePlan(v) {
  try { const a = JSON.parse(v || '[]'); return Array.isArray(a) ? a : []; } catch { return []; }
}
function cleanPlan(v) {
  if (!Array.isArray(v)) return [];
  return Array.from({ length: 7 }, (_, i) => {
    const d = v[i] || {};
    return {
      rest: !!d.rest || !clip(d.title, 60),
      title: clip(d.title, 60),
      note: clip(d.note, 400),
      exercises: Array.isArray(d.exercises) ? [...new Set(d.exercises.map((x) => clip(x, 40)).filter(Boolean))].slice(0, 20) : []
    };
  });
}
const isTrainingPlan = (plan) => plan.some((d) => d && !d.rest);

function checkinOut(r) {
  return { id: r.id, at: r.at, weight: r.weight, waist: r.waist, chest: r.chest, hips: r.hips, arm: r.arm, thigh: r.thigh, bodyFat: r.body_fat, note: r.note, addedBy: r.added_by };
}
function apptOut(a, name) {
  return { id: a.id, memberId: a.member_id, memberName: name, at: a.at, kind: a.kind, note: a.note, status: a.status, requestedBy: a.requested_by, createdAt: a.created_at };
}

export function registerFeatures(app, coach, h) {
  const { auth, err, origin, msgOut, createMessage, memberOr404, latestSub, subsByUser, canMemberWrite, avatarUrl, callOut, notifyMessage } = h;
  const sign = (c, key, ttl) => (key ? signMedia(c.env, origin(c), key, ttl) : null);

  async function systemMessage(c, memberId, body, kind = 'system', meta = null, push = true) {
    const r = await createMessage(c, memberId, COACH_ID, { kind, body }, { internal: true, meta: meta || {} });
    if (!r.message) return null;
    if (push) await notifyMessage(c.env, r.message);
    else {
      const { _preview, ...clean } = r.message;
      await Promise.all([hubPush(c.env, memberId, { type: 'message', message: clean }), hubPush(c.env, COACH_ID, { type: 'message', message: clean })]);
    }
    const { _preview, ...out } = r.message;
    return out;
  }

  // ---------- الصورة الشخصية ----------
  async function saveAvatar(c, userId) {
    const ct = (c.req.header('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!IMAGE_TYPES.includes(ct)) return err(c, 415, 'bad_type', 'اختر صورة');
    if (Number(c.req.header('content-length') || 0) > 10 * 1024 * 1024) return err(c, 413, 'too_large', 'حجم الصورة أكبر من 10 ميغابايت');
    const key = `m/${userId}/${newId()}`;
    const obj = await c.env.MEDIA.put(key, c.req.raw.body, { httpMetadata: { contentType: ct } });
    if (!obj || !obj.size) return err(c, 400, 'empty', 'الصورة فارغة');
    const old = await c.env.DB.prepare('SELECT avatar_key FROM users WHERE id = ?').bind(userId).first();
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE users SET avatar_key = ? WHERE id = ?').bind(key, userId),
      c.env.DB.prepare('INSERT INTO media (key, member_id, uploader_id, content_type, size, name, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(key, userId, c.get('user').id, ct, obj.size, 'avatar', now())
    ]);
    if (old && old.avatar_key) {
      await c.env.MEDIA.delete(old.avatar_key);
      await c.env.DB.prepare('DELETE FROM media WHERE key = ?').bind(old.avatar_key).run();
    }
    return c.json({ avatarUrl: await avatarUrl(c.env, key) });
  }
  app.post('/avatar', auth(), (c) => saveAvatar(c, c.get('user').id));
  coach.post('/members/:id/avatar', async (c) => {
    const m = await memberOr404(c);
    if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
    await logEvent(c.env, m.id, 'edited', 'تغيير الصورة الشخصية');
    return saveAvatar(c, m.id);
  });

  // ---------- المواعيد وطلب موعد اتصال ----------
  async function listAppointments(c, memberId, from) {
    const q = memberId
      ? c.env.DB.prepare(`SELECT a.*, u.name FROM appointments a JOIN users u ON u.id = a.member_id WHERE a.member_id = ? AND a.at >= ? ORDER BY a.at LIMIT 100`).bind(memberId, from)
      : c.env.DB.prepare(`SELECT a.*, u.name FROM appointments a JOIN users u ON u.id = a.member_id WHERE u.deleted_at IS NULL AND (a.at >= ? OR a.status = 'requested') ORDER BY a.at LIMIT 200`).bind(from);
    return (await q.all()).results.map((a) => apptOut(a, a.name));
  }
  app.get('/appointments', auth('member'), async (c) => c.json({ items: await listAppointments(c, c.get('user').id, now() - DAY) }));
  app.post('/appointments', auth('member'), async (c) => {
    const u = c.get('user');
    if (!(await canMemberWrite(c.env, u.id))) return err(c, 403, 'subscription_ended', 'انتهى اشتراكك');
    if (!(await rateLimit(c.env, `appt:${u.id}`, 5, DAY))) return err(c, 429, 'rate_limited', 'طلبت مواعيد كثيرة اليوم');
    const b = await c.req.json().catch(() => ({}));
    const at = Number(b.at);
    if (!(at > now() && at < now() + 60 * DAY)) return err(c, 400, 'bad_time', 'اختر وقتاً قادماً');
    const pending = await c.env.DB.prepare(`SELECT count(*) AS n FROM appointments WHERE member_id = ? AND status = 'requested'`).bind(u.id).first();
    if (pending.n >= 2) return err(c, 409, 'too_many', 'لديك طلب موعد بانتظار رد المدرب');
    const a = { id: newId(), member_id: u.id, at, kind: b.kind === 'audio' ? 'audio' : 'video', note: clip(b.note, 300), status: 'requested', requested_by: u.id, created_at: now() };
    await c.env.DB.prepare('INSERT INTO appointments (id, member_id, at, kind, note, status, requested_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(a.id, a.member_id, a.at, a.kind, a.note, a.status, a.requested_by, a.created_at).run();
    const out = apptOut(a, u.name);
    c.executionCtx.waitUntil(Promise.all([
      hubPush(c.env, COACH_ID, { type: 'appointment', appointment: out }),
      sendPush(c.env, [COACH_ID], { title: `${u.name} يطلب موعد اتصال`, body: `${fmtWhen(at)}${a.note ? ' · ' + a.note : ''}`, tk: { title: ['{0} يطلب موعد اتصال', u.name], body: ['{0}{1}', { when: at }, a.note ? ' · ' + a.note : ''] }, data: { type: 'appointment', memberId: u.id } }),
      logEvent(c.env, u.id, 'appointment', `طلب موعد اتصال ${fmtWhen(at)}`)
    ]));
    return c.json(out, 201);
  });
  app.delete('/appointments/:aid', auth('member'), async (c) => {
    const u = c.get('user');
    const a = await c.env.DB.prepare(`SELECT * FROM appointments WHERE id = ? AND member_id = ?`).bind(c.req.param('aid'), u.id).first();
    if (!a || !['requested', 'scheduled'].includes(a.status)) return err(c, 404, 'not_found', 'الموعد غير موجود');
    await c.env.DB.prepare(`UPDATE appointments SET status = 'cancelled' WHERE id = ?`).bind(a.id).run();
    c.executionCtx.waitUntil(Promise.all([
      hubPush(c.env, COACH_ID, { type: 'appointment', appointment: apptOut({ ...a, status: 'cancelled' }, u.name) }),
      a.status === 'scheduled' ? sendPush(c.env, [COACH_ID], { title: `${u.name} ألغى الموعد`, body: fmtWhen(a.at), tk: { title: ['{0} ألغى الموعد', u.name], body: ['{0}', { when: a.at }] }, data: { type: 'appointment', memberId: u.id } }) : null
    ]));
    return c.json({ ok: true });
  });
  coach.get('/appointments', async (c) => c.json({ items: await listAppointments(c, null, now() - 2 * 3600000) }));
  coach.get('/members/:id/appointments', async (c) => c.json({ items: await listAppointments(c, c.req.param('id'), now() - 30 * DAY) }));
  coach.post('/members/:id/appointments', async (c) => {
    const m = await memberOr404(c);
    if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
    const b = await c.req.json().catch(() => ({}));
    const at = Number(b.at);
    if (!(at > now() - 3600000 && at < now() + 120 * DAY)) return err(c, 400, 'bad_time', 'اختر وقتاً قادماً');
    const a = { id: newId(), member_id: m.id, at, kind: b.kind === 'audio' ? 'audio' : 'video', note: clip(b.note, 300), status: 'scheduled', requested_by: COACH_ID, created_at: now() };
    await c.env.DB.prepare('INSERT INTO appointments (id, member_id, at, kind, note, status, requested_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(a.id, a.member_id, a.at, a.kind, a.note, a.status, a.requested_by, a.created_at).run();
    await systemMessage(c, m.id, `📅 موعد مكالمة ${a.kind === 'video' ? 'فيديو' : 'صوتية'}: ${fmtWhen(at)}${a.note ? '\n' + a.note : ''}`);
    await logEvent(c.env, m.id, 'appointment', `موعد مكالمة ${fmtWhen(at)}`);
    return c.json(apptOut(a, m.name), 201);
  });
  coach.patch('/appointments/:aid', async (c) => {
    const a = await c.env.DB.prepare(`SELECT a.*, u.name FROM appointments a JOIN users u ON u.id = a.member_id WHERE a.id = ?`).bind(c.req.param('aid')).first();
    if (!a) return err(c, 404, 'not_found', 'الموعد غير موجود');
    const b = await c.req.json().catch(() => ({}));
    const status = ['scheduled', 'done', 'cancelled'].includes(b.status) ? b.status : a.status;
    const at = Number(b.at) > 0 ? Number(b.at) : a.at;
    await c.env.DB.prepare('UPDATE appointments SET status = ?, at = ?, reminded_at = CASE WHEN ? != at THEN NULL ELSE reminded_at END WHERE id = ?').bind(status, at, at, a.id).run();
    const kindLabel = a.kind === 'video' ? 'فيديو' : 'صوتية';
    if (status === 'scheduled' && (a.status === 'requested' || at !== a.at)) await systemMessage(c, a.member_id, `📅 ${a.status === 'requested' ? 'تم تأكيد' : 'تم تغيير'} موعد مكالمة ${kindLabel}: ${fmtWhen(at)}`);
    if (status === 'cancelled' && a.status !== 'cancelled') await systemMessage(c, a.member_id, a.status === 'requested' ? `ما يناسب الموعد المطلوب (${fmtWhen(a.at)}). اقترح وقت ثاني.` : `أُلغي موعد المكالمة (${fmtWhen(a.at)}).`);
    return c.json(apptOut({ ...a, status, at }, a.name));
  });

  // ---------- الوزن والقياسات ----------
  function checkinInput(b) {
    return {
      weight: num(b.weight, 25, 350), waist: num(b.waist, 30, 250), chest: num(b.chest, 40, 250), hips: num(b.hips, 40, 250),
      arm: num(b.arm, 10, 90), thigh: num(b.thigh, 20, 120), body_fat: num(b.bodyFat, 2, 70), note: clip(b.note, 400)
    };
  }
  async function listCheckins(c, memberId) {
    const { results } = await c.env.DB.prepare('SELECT * FROM checkins WHERE member_id = ? ORDER BY at ASC LIMIT 500').bind(memberId).all();
    const u = await c.env.DB.prepare('SELECT start_weight, height, created_at FROM users WHERE id = ?').bind(memberId).first();
    return { items: results.map(checkinOut), startWeight: u ? u.start_weight : null, height: u ? u.height : null, since: u ? u.created_at : null };
  }
  async function addCheckin(c, memberId, by, b) {
    const f = checkinInput(b);
    if (f.weight === null && f.waist === null && f.chest === null && f.hips === null && f.arm === null && f.thigh === null && f.body_fat === null) return { error: [400, 'empty', 'اكتب الوزن أو قياس واحد على الأقل'] };
    const at = Number(b.at) > 0 && Number(b.at) <= now() + 60000 ? Number(b.at) : now();
    const id = newId();
    await c.env.DB.prepare('INSERT INTO checkins (id, member_id, at, weight, waist, chest, hips, arm, thigh, body_fat, note, added_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, memberId, at, f.weight, f.waist, f.chest, f.hips, f.arm, f.thigh, f.body_fat, f.note, by, now()).run();
    const height = num(b.height, 80, 250);
    if (height) await c.env.DB.prepare('UPDATE users SET height = ? WHERE id = ?').bind(height, memberId).run();
    const prev = await c.env.DB.prepare('SELECT weight FROM checkins WHERE member_id = ? AND weight IS NOT NULL AND id != ? ORDER BY at DESC LIMIT 1').bind(memberId, id).first();
    return { checkin: checkinOut({ id, member_id: memberId, at, ...f, added_by: by }), prevWeight: prev ? prev.weight : null };
  }
  app.get('/checkins', auth('member'), async (c) => c.json(await listCheckins(c, c.get('user').id)));
  // رحلتي: سجل حياة رياضية من أول يوم، يبقى حتى بعد ما يخلص الاشتراك
  app.get('/journey', auth('member'), async (c) => c.json(await journeyData(c.env, c.get('user'))));
  coach.get('/members/:id/journey', async (c) => {
    const m = await c.env.DB.prepare("SELECT * FROM users WHERE id = ? AND role = 'member'").bind(c.req.param('id')).first();
    return m ? c.json(await journeyData(c.env, m)) : err(c, 404, 'not_found', 'المشترك غير موجود');
  });
  app.post('/checkins', auth('member'), async (c) => {
    const u = c.get('user');
    if (!(await rateLimit(c.env, `checkin:${u.id}`, 20, DAY))) return err(c, 429, 'rate_limited', 'سجّلت كثيراً اليوم');
    const r = await addCheckin(c, u.id, u.id, await c.req.json().catch(() => ({})));
    if (r.error) return err(c, ...r.error);
    // تظهر للمدرب بالمحادثة كبطاقة
    const ck = r.checkin;
    const parts = [ck.weight !== null ? `الوزن ${ck.weight} كغم` : null, ck.waist !== null ? `الخصر ${ck.waist}` : null].filter(Boolean).join(' · ');
    const m = await createMessage(c, u.id, u.id, { kind: 'checkin', body: parts || 'قياسات جديدة' }, { internal: true, meta: { ...ck, prevWeight: r.prevWeight } });
    if (m.message) c.executionCtx.waitUntil(notifyMessage(c.env, m.message, u.name));
    return c.json(r.checkin, 201);
  });
  coach.get('/members/:id/checkins', async (c) => c.json(await listCheckins(c, c.req.param('id'))));
  coach.post('/members/:id/checkins', async (c) => {
    const m = await memberOr404(c);
    if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
    const r = await addCheckin(c, m.id, COACH_ID, await c.req.json().catch(() => ({})));
    if (r.error) return err(c, ...r.error);
    await logEvent(c.env, m.id, 'checkin', `تسجيل قياسات${r.checkin.weight !== null ? ' (الوزن ' + r.checkin.weight + ')' : ''}`);
    return c.json(r.checkin, 201);
  });
  const delCheckin = async (c, memberId) => {
    const r = await c.env.DB.prepare('DELETE FROM checkins WHERE id = ? AND member_id = ?').bind(c.req.param('cid'), memberId).run();
    return r.meta.changes ? c.json({ ok: true }) : err(c, 404, 'not_found', 'غير موجود');
  };
  app.delete('/checkins/:cid', auth('member'), (c) => delCheckin(c, c.get('user').id));
  coach.delete('/members/:id/checkins/:cid', (c) => delCheckin(c, c.req.param('id')));

  // ---------- الجدول الأسبوعي و«تمرّنت اليوم» ----------
  async function schedule(c, memberId) {
    const month = /^\d{4}-\d{2}$/.test(c.req.query('month') || '') ? c.req.query('month') : baghdadDay().slice(0, 7);
    const from = dayStart(month + '-01') - 7 * DAY;
    const to = from + 50 * DAY;
    const u = await c.env.DB.prepare('SELECT week_plan FROM users WHERE id = ?').bind(memberId).first();
    const { results: wk } = await c.env.DB.prepare('SELECT * FROM workouts WHERE member_id = ? AND at >= ? AND at < ? ORDER BY day').bind(memberId, from, to).all();
    const { results: ap } = await c.env.DB.prepare(`SELECT * FROM appointments WHERE member_id = ? AND at >= ? AND at < ? AND status IN ('requested', 'scheduled', 'done') ORDER BY at`).bind(memberId, from, to).all();
    const exIds = [...new Set(parsePlan(u && u.week_plan).flatMap((d) => d.exercises || []))];
    let exercises = [];
    if (exIds.length) {
      const { results } = await c.env.DB.prepare(`SELECT id, name, muscle, type, cover_key, sets, video_key FROM exercises WHERE id IN (${exIds.map(() => '?').join(',')})`).bind(...exIds).all();
      exercises = await Promise.all(results.map(async (e) => ({ id: e.id, name: e.name, muscle: e.muscle, type: e.type, sets: e.sets, hasVideo: !!e.video_key, coverUrl: await sign(c, e.cover_key) })));
    }
    return {
      month, today: baghdadDay(), weekday: baghdadParts().weekday,
      weekPlan: parsePlan(u && u.week_plan), exercises,
      workouts: wk.map((w) => ({ day: w.day, at: w.at, title: w.title, feeling: w.feeling, note: w.note })),
      appointments: ap.map((a) => apptOut(a))
    };
  }
  app.get('/schedule', auth('member'), async (c) => c.json(await schedule(c, c.get('user').id)));
  coach.get('/members/:id/schedule', async (c) => c.json(await schedule(c, c.req.param('id'))));
  coach.put('/members/:id/plan', async (c) => {
    const m = await memberOr404(c);
    if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
    const b = await c.req.json().catch(() => ({}));
    const plan = cleanPlan(b.weekPlan);
    await c.env.DB.prepare('UPDATE users SET week_plan = ? WHERE id = ?').bind(JSON.stringify(plan), m.id).run();
    await logEvent(c.env, m.id, 'plan', `تحديث جدول التمرين (${plan.filter((d) => !d.rest).length} أيام تمرين)`);
    if (b.notify !== false) {
      c.executionCtx.waitUntil(Promise.all([
        hubPush(c.env, m.id, { type: 'plan' }),
        sendPush(c.env, [m.id], { title: 'جدولك الجديد جاهز', body: 'المدرب حدّث جدول تمرينك الأسبوعي', tk: { title: ['جدولك الجديد جاهز'], body: ['المدرب حدّث جدول تمرينك الأسبوعي'] }, data: { type: 'schedule' } })
      ]));
    }
    return c.json({ weekPlan: plan });
  });
  // نسخ الجدول من مشترك آخر أو لعدة مشتركين
  coach.post('/plan/apply', async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const plan = cleanPlan(b.weekPlan);
    const ids = Array.isArray(b.memberIds) ? b.memberIds.slice(0, 300).map(String) : [];
    for (const id of ids) {
      const r = await c.env.DB.prepare(`UPDATE users SET week_plan = ? WHERE id = ? AND role = 'member' AND deleted_at IS NULL`).bind(JSON.stringify(plan), id).run();
      if (r.meta.changes) await logEvent(c.env, id, 'plan', 'تحديث جدول التمرين (جماعي)');
    }
    c.executionCtx.waitUntil(sendPush(c.env, ids, { title: 'جدولك الجديد جاهز', body: 'المدرب حدّث جدول تمرينك الأسبوعي', tk: { title: ['جدولك الجديد جاهز'], body: ['المدرب حدّث جدول تمرينك الأسبوعي'] }, data: { type: 'schedule' } }));
    return c.json({ ok: true, count: ids.length });
  });

  app.post('/workouts', auth('member'), async (c) => {
    const u = c.get('user');
    const b = await c.req.json().catch(() => ({}));
    const today = baghdadDay();
    const yesterday = baghdadDay(now() - DAY);
    const day = [today, yesterday].includes(b.day) ? b.day : today;
    const plan = parsePlan(u.week_plan);
    const wd = new Date(dayStart(day) + 3 * 3600000).getUTCDay();
    const title = clip(b.title, 60) || (plan[wd] && plan[wd].title) || 'تمرين';
    const feeling = Number(b.feeling) >= 1 && Number(b.feeling) <= 5 ? Math.round(Number(b.feeling)) : null;
    await c.env.DB.prepare(`INSERT INTO workouts (member_id, day, at, title, feeling, note) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(member_id, day) DO UPDATE SET title = excluded.title, feeling = excluded.feeling, note = excluded.note`).bind(u.id, day, now(), title, feeling, clip(b.note, 300)).run();
    c.executionCtx.waitUntil(hubPush(c.env, COACH_ID, { type: 'workout', memberId: u.id, day }));
    return c.json({ day, title, feeling, at: now() }, 201);
  });
  app.delete('/workouts/:day', auth('member'), async (c) => {
    await c.env.DB.prepare('DELETE FROM workouts WHERE member_id = ? AND day = ?').bind(c.get('user').id, c.req.param('day')).run();
    return c.json({ ok: true });
  });

  // ملخص اليوم للشاشة الرئيسية عند المشترك
  app.get('/today', auth('member'), async (c) => {
    const u = c.get('user');
    const today = baghdadDay();
    const { weekday } = baghdadParts();
    const plan = parsePlan(u.week_plan);
    const { results: recent } = await c.env.DB.prepare('SELECT day FROM workouts WHERE member_id = ? ORDER BY day DESC LIMIT 400').bind(u.id).all();
    const days = new Set(recent.map((r) => r.day));
    const streak = workoutStreak(days, plan, today, weekday);
    // سلسلة الأسبوع: كم يوم تمرين من الأسبوع الحالي (يبدأ السبت)
    const startOffset = (weekday + 1) % 7;
    const week = Array.from({ length: 7 }, (_, i) => {
      const d = baghdadDay(now() - (startOffset - i) * DAY);
      const wd = (6 + i) % 7;
      return { day: d, weekday: wd, planned: !!(plan[wd] && !plan[wd].rest), done: days.has(d), future: d > today };
    });
    const next = await c.env.DB.prepare(`SELECT * FROM appointments WHERE member_id = ? AND status IN ('requested', 'scheduled') AND at > ? ORDER BY at LIMIT 1`).bind(u.id, now() - 3600000).first();
    const ck = await c.env.DB.prepare('SELECT * FROM checkins WHERE member_id = ? ORDER BY at DESC LIMIT 1').bind(u.id).first();
    const survey = await c.env.DB.prepare(`SELECT s.id, s.title FROM messages m JOIN surveys s ON s.id = json_extract(m.media_meta, '$.surveyId')
      WHERE m.member_id = ? AND m.kind = 'survey' AND s.closed_at IS NULL AND m.created_at > ?
      AND NOT EXISTS (SELECT 1 FROM survey_responses r WHERE r.survey_id = s.id AND r.member_id = ?) ORDER BY m.created_at DESC LIMIT 1`).bind(u.id, now() - 30 * DAY, u.id).first();
    return c.json({
      today, weekday, plan: plan[weekday] || null, hasPlan: isTrainingPlan(plan), done: days.has(today), week, streak,
      nextAppointment: next ? apptOut(next) : null,
      lastCheckin: ck ? checkinOut(ck) : null,
      survey: survey ? { id: survey.id, title: survey.title } : null
    });
  });

  // ---------- مكتبة التمارين ----------
  async function exOut(c, e, full = false) {
    const out = { id: e.id, name: e.name, muscle: e.muscle, type: e.type, sets: e.sets, description: full ? e.description : undefined, hasVideo: !!e.video_key, videoSize: e.video_size, coverUrl: await sign(c, e.cover_key), updatedAt: e.updated_at };
    if (full && e.video_key) out.videoUrl = await sign(c, e.video_key);
    return out;
  }
  app.get('/exercises', auth(), async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM exercises ORDER BY muscle, position, name').all();
    return c.json({ muscles: MUSCLES, types: EX_TYPES, items: await Promise.all(results.map((e) => exOut(c, e))) });
  });
  app.get('/exercises/:eid', auth(), async (c) => {
    const e = await c.env.DB.prepare('SELECT * FROM exercises WHERE id = ?').bind(c.req.param('eid')).first();
    return e ? c.json(await exOut(c, e, true)) : err(c, 404, 'not_found', 'التمرين غير موجود');
  });
  function exInput(b) {
    const out = {};
    if (b.name !== undefined) out.name = clip(b.name, 80);
    if (b.muscle !== undefined) out.muscle = MUSCLES.includes(b.muscle) ? b.muscle : MUSCLES[MUSCLES.length - 1];
    if (b.type !== undefined) out.type = EX_TYPES.includes(b.type) ? b.type : EX_TYPES[0];
    if (b.description !== undefined) out.description = clip(b.description, 3000);
    if (b.sets !== undefined) out.sets = clip(b.sets, 80);
    return out;
  }
  // ربط فيديو مرفوع مسبقاً (اخترته قبل ما تكتب الاسم) بالتمرين
  async function attachUpload(c, exerciseId, uploadId) {
    if (!uploadId) return;
    const up = await c.env.DB.prepare('SELECT * FROM uploads WHERE id = ? AND done_size IS NOT NULL').bind(String(uploadId)).first();
    if (!up) return;
    const e = await c.env.DB.prepare('SELECT video_key FROM exercises WHERE id = ?').bind(exerciseId).first();
    if (e && e.video_key && e.video_key !== up.key) await c.env.MEDIA.delete(e.video_key);
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE exercises SET video_key = ?, video_type = ?, video_size = ?, updated_at = ? WHERE id = ?').bind(up.key, up.content_type, up.done_size, now(), exerciseId),
      c.env.DB.prepare('DELETE FROM uploads WHERE id = ?').bind(up.id)
    ]);
  }
  coach.post('/exercises', async (c) => {
    const body = await c.req.json().catch(() => ({}));
    const f = exInput(body);
    if (!f.name) return err(c, 400, 'name_required', 'اكتب اسم التمرين');
    const e = { id: newId(), name: f.name, muscle: f.muscle || MUSCLES[0], type: f.type || EX_TYPES[0], description: f.description || '', sets: f.sets || '', created_at: now(), updated_at: now() };
    await c.env.DB.prepare('INSERT INTO exercises (id, name, muscle, type, description, sets, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(e.id, e.name, e.muscle, e.type, e.description, e.sets, e.created_at, e.updated_at).run();
    await attachUpload(c, e.id, body.uploadId);
    return c.json(await exOut(c, await c.env.DB.prepare('SELECT * FROM exercises WHERE id = ?').bind(e.id).first(), true), 201);
  });
  coach.patch('/exercises/:eid', async (c) => {
    const e = await c.env.DB.prepare('SELECT * FROM exercises WHERE id = ?').bind(c.req.param('eid')).first();
    if (!e) return err(c, 404, 'not_found', 'التمرين غير موجود');
    const body = await c.req.json().catch(() => ({}));
    const f = exInput(body);
    if (f.name === '') delete f.name;
    const keys = Object.keys(f);
    if (keys.length) await c.env.DB.prepare(`UPDATE exercises SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).bind(...keys.map((k) => f[k]), now(), e.id).run();
    await attachUpload(c, e.id, body.uploadId);
    return c.json(await exOut(c, await c.env.DB.prepare('SELECT * FROM exercises WHERE id = ?').bind(e.id).first(), true));
  });
  coach.delete('/exercises/:eid', async (c) => {
    const e = await c.env.DB.prepare('SELECT * FROM exercises WHERE id = ?').bind(c.req.param('eid')).first();
    if (!e) return err(c, 404, 'not_found', 'التمرين غير موجود');
    const keys = [e.video_key, e.cover_key].filter(Boolean);
    if (keys.length) await c.env.MEDIA.delete(keys);
    await c.env.DB.prepare('DELETE FROM exercises WHERE id = ?').bind(e.id).run();
    return c.json({ ok: true });
  });
  coach.post('/exercises/:eid/cover', async (c) => {
    const e = await c.env.DB.prepare('SELECT * FROM exercises WHERE id = ?').bind(c.req.param('eid')).first();
    if (!e) return err(c, 404, 'not_found', 'التمرين غير موجود');
    const ct = (c.req.header('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!IMAGE_TYPES.includes(ct)) return err(c, 415, 'bad_type', 'اختر صورة');
    const key = `x/${newId()}`;
    const obj = await c.env.MEDIA.put(key, c.req.raw.body, { httpMetadata: { contentType: ct } });
    if (!obj || !obj.size || obj.size > 10 * 1024 * 1024) { await c.env.MEDIA.delete(key); return err(c, 413, 'too_large', 'حجم الصورة أكبر من 10 ميغابايت'); }
    if (e.cover_key) await c.env.MEDIA.delete(e.cover_key);
    await c.env.DB.prepare('UPDATE exercises SET cover_key = ?, updated_at = ? WHERE id = ?').bind(key, now(), e.id).run();
    return c.json({ coverUrl: await sign(c, key) });
  });

  // رفع الفيديوهات الكبيرة على أجزاء (كل جزء 10 ميغا)
  coach.post('/uploads', async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const ct = String(b.contentType || '').toLowerCase();
    const size = Number(b.size);
    if (!VIDEO_TYPES.includes(ct)) return err(c, 415, 'bad_type', 'يجب أن يكون الفيديو بصيغة MP4 أو MOV');
    if (!(size > 0 && size <= MAX_VIDEO)) return err(c, 413, 'too_large', 'حجم الفيديو أكبر من 1 غيغابايت');
    const key = `x/${newId()}`;
    const mp = await c.env.MEDIA.createMultipartUpload(key, { httpMetadata: { contentType: ct } });
    const id = newId();
    await c.env.DB.prepare('INSERT INTO uploads (id, key, upload_id, content_type, size, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, key, mp.uploadId, ct, size, now()).run();
    return c.json({ id, partSize: PART_SIZE, parts: Math.ceil(size / PART_SIZE) }, 201);
  });
  coach.put('/uploads/:uid/:part', async (c) => {
    const up = await c.env.DB.prepare('SELECT * FROM uploads WHERE id = ?').bind(c.req.param('uid')).first();
    if (!up) return err(c, 404, 'not_found', 'الرفع غير موجود');
    const part = Number(c.req.param('part'));
    if (!(part >= 1 && part <= 10000)) return err(c, 400, 'bad_part', 'رقم الجزء غير صحيح');
    const mp = c.env.MEDIA.resumeMultipartUpload(up.key, up.upload_id);
    const body = await c.req.arrayBuffer();
    if (!body.byteLength || body.byteLength > PART_SIZE + 1024) return err(c, 400, 'bad_part', 'حجم الجزء غير صحيح');
    const r = await mp.uploadPart(part, body);
    return c.json({ partNumber: r.partNumber, etag: r.etag });
  });
  coach.post('/uploads/:uid/complete', async (c) => {
    const up = await c.env.DB.prepare('SELECT * FROM uploads WHERE id = ?').bind(c.req.param('uid')).first();
    if (!up) return err(c, 404, 'not_found', 'الرفع غير موجود');
    const b = await c.req.json().catch(() => ({}));
    const parts = Array.isArray(b.parts) ? b.parts.map((p) => ({ partNumber: Number(p.partNumber), etag: String(p.etag) })) : [];
    if (up.done_size != null) return c.json({ uploadId: up.id, size: up.done_size });
    const e = b.exerciseId ? await c.env.DB.prepare('SELECT * FROM exercises WHERE id = ?').bind(String(b.exerciseId)).first() : null;
    if (b.exerciseId && !e) return err(c, 404, 'not_found', 'التمرين غير موجود');
    const mp = c.env.MEDIA.resumeMultipartUpload(up.key, up.upload_id);
    const obj = await mp.complete(parts.sort((a, z) => a.partNumber - z.partNumber));
    if (!e) {
      // الفيديو انرفع قبل حفظ التمرين: نحتفظ بيه لحد ما ينحفظ التمرين
      await c.env.DB.prepare('UPDATE uploads SET done_size = ? WHERE id = ?').bind(obj.size, up.id).run();
      return c.json({ uploadId: up.id, size: obj.size });
    }
    if (e.video_key) await c.env.MEDIA.delete(e.video_key);
    await c.env.DB.batch([
      c.env.DB.prepare('UPDATE exercises SET video_key = ?, video_type = ?, video_size = ?, updated_at = ? WHERE id = ?').bind(up.key, up.content_type, obj.size, now(), e.id),
      c.env.DB.prepare('DELETE FROM uploads WHERE id = ?').bind(up.id)
    ]);
    return c.json(await exOut(c, await c.env.DB.prepare('SELECT * FROM exercises WHERE id = ?').bind(e.id).first(), true));
  });
  coach.delete('/uploads/:uid', async (c) => {
    const up = await c.env.DB.prepare('SELECT * FROM uploads WHERE id = ?').bind(c.req.param('uid')).first();
    if (up) {
      if (up.done_size != null) await c.env.MEDIA.delete(up.key);
      else { try { await c.env.MEDIA.resumeMultipartUpload(up.key, up.upload_id).abort(); } catch {} }
      await c.env.DB.prepare('DELETE FROM uploads WHERE id = ?').bind(up.id).run();
    }
    return c.json({ ok: true });
  });

  // ---------- التقييمات ----------
  coach.get('/members/:id/ratings', async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM ratings WHERE member_id = ? ORDER BY created_at DESC LIMIT 50').bind(c.req.param('id')).all();
    return c.json({ items: results.map((r) => ({ id: r.id, commitment: r.commitment, results: r.results, note: r.note, createdAt: r.created_at })) });
  });
  coach.post('/members/:id/ratings', async (c) => {
    const m = await memberOr404(c);
    if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
    const b = await c.req.json().catch(() => ({}));
    const cm = Math.round(Number(b.commitment)), rs = Math.round(Number(b.results));
    if (!(cm >= 1 && cm <= 5 && rs >= 1 && rs <= 5)) return err(c, 400, 'bad_rating', 'اختر تقييم من 1 إلى 5');
    const id = newId();
    await c.env.DB.prepare('INSERT INTO ratings (id, member_id, commitment, results, note, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(id, m.id, cm, rs, clip(b.note, 400), now()).run();
    await logEvent(c.env, m.id, 'rating', `تقييم: الالتزام ${cm}/5 · النتائج ${rs}/5`);
    return c.json({ id, commitment: cm, results: rs, note: clip(b.note, 400), createdAt: now() }, 201);
  });

  // ---------- سجل التغييرات والمكالمات ----------
  // سجل المشترك الكامل من يوم تسجيله: التغييرات، الاشتراك، التمارين، القياسات، المكالمات، والدخول — بالدقيقة
  coach.get('/members/:id/events', async (c) => {
    const id = c.req.param('id');
    const [ev, wk, calls, sess, appts, cks] = await Promise.all([
      c.env.DB.prepare('SELECT * FROM events WHERE member_id = ? ORDER BY created_at DESC LIMIT 300').bind(id).all(),
      c.env.DB.prepare('SELECT day, at, title, feeling FROM workouts WHERE member_id = ? ORDER BY at DESC LIMIT 300').bind(id).all(),
      c.env.DB.prepare('SELECT * FROM calls WHERE member_id = ? ORDER BY created_at DESC LIMIT 100').bind(id).all(),
      c.env.DB.prepare('SELECT device, created_at FROM sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT 50').bind(id).all(),
      c.env.DB.prepare('SELECT at, kind, status, requested_by, created_at FROM appointments WHERE member_id = ? ORDER BY created_at DESC LIMIT 50').bind(id).all().catch(() => ({ results: [] })),
      // قياسات سجّلها المشترك بنفسه (اللي يسجّلها المدرب موجودة بالسجل أصلاً)
      c.env.DB.prepare('SELECT id, weight, waist, created_at FROM checkins WHERE member_id = ? AND added_by = ? ORDER BY created_at DESC LIMIT 200').bind(id, id).all(),
    ]);
    const FEEL = ['', 'متعب جداً', 'متعب', 'عادي', 'زين', 'ممتاز'];
    const items = [
      ...ev.results.map((e) => ({ id: e.id, type: e.type, detail: e.detail, createdAt: e.created_at })),
      ...wk.results.map((w) => ({ id: 'w' + w.day, type: 'workout', detail: `سجّل تمرين: ${w.title || 'تمرين'}` + (w.feeling ? ` · الإحساس: ${FEEL[w.feeling] || w.feeling}` : ''), createdAt: w.at })),
      ...calls.results.map((k) => {
        const who = k.caller_id === COACH_ID ? 'من المدرب' : 'من المشترك';
        const kind = k.kind === 'video' ? 'مكالمة فيديو' : 'مكالمة صوتية';
        const dur = k.answered_at && k.ended_at ? Math.max(1, Math.round((k.ended_at - k.answered_at) / 60000)) : 0;
        return { id: 'c' + k.id, type: 'call', detail: k.answered_at ? `${kind} ${who} · ${dur} دقيقة` : `${kind} ${who} · ما انرد عليها`, createdAt: k.created_at };
      }),
      ...cks.results.map((k) => ({ id: 'k' + k.id, type: 'checkin', detail: 'سجّل قياساته' + (k.weight != null ? ` · الوزن ${k.weight} كغ` : '') + (k.waist != null ? ` · الخصر ${k.waist} سم` : ''), createdAt: k.created_at })),
      ...sess.results.map((x, i) => ({ id: 's' + x.created_at + i, type: 'login', detail: 'تسجيل دخول' + (x.device ? ` من ${String(x.device).slice(0, 60)}` : ''), createdAt: x.created_at })),
    ];
    // الطلبات اللي ما تسجّلت كحدث (القديمة) نخليها بس إذا ماكو حدث موعد بنفس الوقت
    for (const a of appts.results) if (!items.some((x) => x.type === 'appointment' && Math.abs(x.createdAt - a.created_at) < 5000)) items.push({ id: 'a' + a.created_at, type: 'appointment', detail: `موعد ${a.kind === 'audio' ? 'مكالمة صوتية' : 'مكالمة فيديو'} · ${fmtWhen(a.at)}`, createdAt: a.created_at });
    items.sort((x, y) => y.createdAt - x.createdAt);
    return c.json({ items: items.slice(0, 400) });
  });
  coach.get('/calls', async (c) => {
    const { results } = await c.env.DB.prepare(`SELECT k.*, u.name, u.avatar_key FROM calls k JOIN users u ON u.id = k.member_id WHERE u.deleted_at IS NULL ORDER BY k.created_at DESC LIMIT 150`).all();
    return c.json({ items: await Promise.all(results.map(async (k) => ({ ...callOut(k), memberName: k.name, avatarUrl: await avatarUrl(c.env, k.avatar_key) }))) });
  });
  coach.get('/members/:id/call-log', async (c) => {
    const { results } = await c.env.DB.prepare('SELECT * FROM calls WHERE member_id = ? ORDER BY created_at DESC LIMIT 100').bind(c.req.param('id')).all();
    return c.json({ items: results.map(callOut) });
  });

  // ---------- الاستبيانات ----------
  function cleanQuestions(v) {
    if (!Array.isArray(v)) return [];
    return v.slice(0, 12).map((q, i) => {
      const type = ['rating', 'text', 'choice'].includes(q && q.type) ? q.type : 'rating';
      const out = { id: 'q' + (i + 1), type, text: clip(q && q.text, 200) };
      if (type === 'choice') out.options = (Array.isArray(q.options) ? q.options : []).map((o) => clip(o, 80)).filter(Boolean).slice(0, 6);
      return out;
    }).filter((q) => q.text && (q.type !== 'choice' || q.options.length >= 2));
  }
  coach.post('/surveys', async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const title = clip(b.title, 100);
    const questions = cleanQuestions(b.questions);
    if (!title || !questions.length) return err(c, 400, 'bad_survey', 'اكتب العنوان وسؤال واحد على الأقل');
    const ids = await audienceIds(c.env, b.audience && typeof b.audience === 'object' ? b.audience : { type: 'all' });
    const id = newId();
    await c.env.DB.prepare('INSERT INTO surveys (id, title, questions, sent_count, created_at) VALUES (?, ?, ?, ?, ?)').bind(id, title, JSON.stringify(questions), ids.length, now()).run();
    for (const mid of ids) {
      const r = await createMessage(c, mid, COACH_ID, { kind: 'survey', body: title }, { internal: true, meta: { surveyId: id, questions: questions.length } });
      if (r.message) { const { _preview, ...clean } = r.message; await hubPush(c.env, mid, { type: 'message', message: clean }); }
    }
    c.executionCtx.waitUntil(sendPush(c.env, ids, { title: 'استبيان من المدرب', body: title, tk: { title: ['استبيان من المدرب'] }, data: { type: 'message' } }));
    return c.json({ id, sent: ids.length }, 201);
  });
  coach.get('/surveys', async (c) => {
    const { results } = await c.env.DB.prepare(`SELECT s.*, (SELECT count(*) FROM survey_responses r WHERE r.survey_id = s.id) AS responses FROM surveys s ORDER BY s.created_at DESC LIMIT 50`).all();
    return c.json({ items: results.map((s) => ({ id: s.id, title: s.title, sent: s.sent_count, responses: s.responses, createdAt: s.created_at, closed: !!s.closed_at })) });
  });
  coach.get('/surveys/:sid', async (c) => {
    const s = await c.env.DB.prepare('SELECT * FROM surveys WHERE id = ?').bind(c.req.param('sid')).first();
    if (!s) return err(c, 404, 'not_found', 'الاستبيان غير موجود');
    const questions = JSON.parse(s.questions);
    const { results } = await c.env.DB.prepare('SELECT r.*, u.name FROM survey_responses r JOIN users u ON u.id = r.member_id WHERE r.survey_id = ? ORDER BY r.created_at DESC').bind(s.id).all();
    const responses = results.map((r) => ({ memberId: r.member_id, name: r.name, answers: JSON.parse(r.answers), createdAt: r.created_at }));
    const summary = questions.map((q) => {
      const vals = responses.map((r) => r.answers[q.id]).filter((v) => v !== undefined && v !== null && v !== '');
      if (q.type === 'rating') {
        const nums = vals.map(Number).filter((n) => n >= 1 && n <= 5);
        return { id: q.id, count: nums.length, avg: nums.length ? Math.round((nums.reduce((a, b) => a + b, 0) / nums.length) * 10) / 10 : null, dist: [1, 2, 3, 4, 5].map((n) => nums.filter((x) => x === n).length) };
      }
      if (q.type === 'choice') return { id: q.id, count: vals.length, options: q.options.map((o) => vals.filter((v) => v === o).length) };
      return { id: q.id, count: vals.length };
    });
    return c.json({ id: s.id, title: s.title, questions, sent: s.sent_count, closed: !!s.closed_at, createdAt: s.created_at, summary, responses });
  });
  coach.delete('/surveys/:sid', async (c) => {
    await c.env.DB.prepare('UPDATE surveys SET closed_at = ? WHERE id = ?').bind(now(), c.req.param('sid')).run();
    return c.json({ ok: true });
  });
  app.get('/surveys/:sid', auth('member'), async (c) => {
    const u = c.get('user');
    const got = await c.env.DB.prepare(`SELECT id FROM messages WHERE member_id = ? AND kind = 'survey' AND json_extract(media_meta, '$.surveyId') = ?`).bind(u.id, c.req.param('sid')).first();
    const s = got && await c.env.DB.prepare('SELECT * FROM surveys WHERE id = ?').bind(c.req.param('sid')).first();
    if (!s) return err(c, 404, 'not_found', 'الاستبيان غير موجود');
    const mine = await c.env.DB.prepare('SELECT answers, created_at FROM survey_responses WHERE survey_id = ? AND member_id = ?').bind(s.id, u.id).first();
    return c.json({ id: s.id, title: s.title, questions: JSON.parse(s.questions), closed: !!s.closed_at, answers: mine ? JSON.parse(mine.answers) : null, answeredAt: mine ? mine.created_at : null });
  });
  app.post('/surveys/:sid/responses', auth('member'), async (c) => {
    const u = c.get('user');
    const got = await c.env.DB.prepare(`SELECT id FROM messages WHERE member_id = ? AND kind = 'survey' AND json_extract(media_meta, '$.surveyId') = ?`).bind(u.id, c.req.param('sid')).first();
    const s = got && await c.env.DB.prepare('SELECT * FROM surveys WHERE id = ?').bind(c.req.param('sid')).first();
    if (!s) return err(c, 404, 'not_found', 'الاستبيان غير موجود');
    if (s.closed_at) return err(c, 409, 'closed', 'الاستبيان مغلق');
    const b = await c.req.json().catch(() => ({}));
    const answers = {};
    for (const q of JSON.parse(s.questions)) {
      const v = b.answers ? b.answers[q.id] : undefined;
      if (q.type === 'rating' && Number(v) >= 1 && Number(v) <= 5) answers[q.id] = Math.round(Number(v));
      else if (q.type === 'choice' && q.options.includes(v)) answers[q.id] = v;
      else if (q.type === 'text' && clip(v, 1000)) answers[q.id] = clip(v, 1000);
    }
    if (!Object.keys(answers).length) return err(c, 400, 'empty', 'أجب عن سؤال واحد على الأقل');
    await c.env.DB.prepare(`INSERT INTO survey_responses (survey_id, member_id, answers, created_at) VALUES (?, ?, ?, ?)
      ON CONFLICT(survey_id, member_id) DO UPDATE SET answers = excluded.answers, created_at = excluded.created_at`).bind(s.id, u.id, JSON.stringify(answers), now()).run();
    c.executionCtx.waitUntil(hubPush(c.env, COACH_ID, { type: 'survey.response', surveyId: s.id, memberId: u.id }));
    return c.json({ ok: true, answers });
  });

  // ---------- تذكيرات المدرب ----------
  async function reminderOut(c, r) {
    return { id: r.id, memberId: r.member_id, memberName: r.name || null, at: r.at, text: r.text, done: !!r.done_at, createdAt: r.created_at };
  }
  coach.get('/reminders', async (c) => {
    const { results } = await c.env.DB.prepare(`SELECT r.*, u.name FROM reminders r LEFT JOIN users u ON u.id = r.member_id WHERE r.done_at IS NULL OR r.done_at > ? ORDER BY r.done_at IS NOT NULL, r.at LIMIT 200`).bind(now() - 7 * DAY).all();
    return c.json({ items: await Promise.all(results.map((r) => reminderOut(c, r))) });
  });
  coach.post('/reminders', async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const text = clip(b.text, 300);
    const at = Number(b.at);
    if (!text || !(at > 0)) return err(c, 400, 'bad_reminder', 'اكتب التذكير ووقته');
    let memberId = null, name = null;
    if (b.memberId) {
      const m = await c.env.DB.prepare(`SELECT id, name FROM users WHERE id = ? AND role = 'member' AND deleted_at IS NULL`).bind(String(b.memberId)).first();
      if (m) { memberId = m.id; name = m.name; }
    }
    const r = { id: newId(), member_id: memberId, at, text, created_at: now(), name };
    await c.env.DB.prepare('INSERT INTO reminders (id, member_id, at, text, created_at) VALUES (?, ?, ?, ?, ?)').bind(r.id, memberId, at, text, r.created_at).run();
    return c.json(await reminderOut(c, r), 201);
  });
  coach.patch('/reminders/:rid', async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const sets = [], vals = [];
    if (b.done !== undefined) { sets.push('done_at = ?'); vals.push(b.done ? now() : null); }
    if (Number(b.at) > 0) { sets.push('at = ?', 'notified_at = NULL'); vals.push(Number(b.at)); }
    if (b.text !== undefined && clip(b.text, 300)) { sets.push('text = ?'); vals.push(clip(b.text, 300)); }
    if (sets.length) await c.env.DB.prepare(`UPDATE reminders SET ${sets.join(', ')} WHERE id = ?`).bind(...vals, c.req.param('rid')).run();
    return c.json({ ok: true });
  });
  coach.delete('/reminders/:rid', async (c) => {
    await c.env.DB.prepare('DELETE FROM reminders WHERE id = ?').bind(c.req.param('rid')).run();
    return c.json({ ok: true });
  });

  // ---------- لوحة المتابعة ----------
  coach.get('/followup', async (c) => {
    const t = now();
    const { results: users } = await c.env.DB.prepare(
      `SELECT u.id, u.name, u.avatar_key, u.week_plan, u.created_at,
         c.last_message_at, c.last_sender, c.coach_read_at,
         (SELECT count(*) FROM messages m WHERE m.member_id = u.id AND m.sender_id = u.id AND m.created_at > COALESCE(c.coach_read_at, 0) AND m.deleted_at IS NULL) AS unread,
         (SELECT max(created_at) FROM messages m2 WHERE m2.member_id = u.id AND m2.sender_id = u.id) AS last_member_at,
         (SELECT max(at) FROM workouts w WHERE w.member_id = u.id) AS last_workout,
         (SELECT max(at) FROM checkins k WHERE k.member_id = u.id) AS last_checkin,
         (SELECT min(created_at) FROM sessions s WHERE s.user_id = u.id) AS joined_at,
         (SELECT max(created_at) FROM invites i WHERE i.user_id = u.id) AS invited_at
       FROM users u LEFT JOIN conversations c ON c.member_id = u.id
       WHERE u.role = 'member' AND u.deleted_at IS NULL`
    ).all();
    const subs = await subsByUser(c.env);
    const sections = { needsReply: [], requests: [], today: [], noWorkout: [], waiting: [], expiring: [], expired: [], noCheckin: [], notJoined: [], reminders: [] };
    const days = (ms) => Math.floor(ms / DAY);
    const cache = new Map();
    const card = async (u, detail, at, extra = {}) => {
      if (!cache.has(u.id)) cache.set(u.id, await avatarUrl(c.env, u.avatar_key));
      return { memberId: u.id, name: u.name, avatarUrl: cache.get(u.id), detail, at, ...extra };
    };
    const byId = new Map(users.map((u) => [u.id, u]));
    for (const u of users) {
      const sub = pickSub(subs.get(u.id), t);
      const st = subStatus(sub, t);
      const active = st.state === 'active';
      if (u.unread > 0 && u.last_sender !== COACH_ID) sections.needsReply.push(await card(u, u.unread === 1 ? 'رسالة واحدة' : `${u.unread} رسائل`, u.last_message_at, { tk: u.unread === 1 ? ['رسالة واحدة'] : ['{0} رسائل', u.unread] }));
      if (!u.joined_at) {
        if (u.invited_at && t - u.invited_at > 2 * DAY) sections.notJoined.push(await card(u, `ما دخل التطبيق من ${days(t - u.invited_at)} أيام`, u.invited_at, { tk: ['لم يدخل التطبيق منذ {0} أيام', days(t - u.invited_at)] }));
        continue;
      }
      if (active) {
        const plan = parsePlan(u.week_plan);
        const since = u.last_workout || u.joined_at;
        if (isTrainingPlan(plan) && t - since >= 3 * DAY) sections.noWorkout.push(await card(u, u.last_workout ? `آخر تمرين قبل ${days(t - u.last_workout)} أيام` : `ما سجّل أي تمرين من ${days(t - u.joined_at)} أيام`, since, { tk: u.last_workout ? ['آخر تمرين قبل {0} أيام', days(t - u.last_workout)] : ['لم يسجّل أي تمرين منذ {0} أيام', days(t - u.joined_at)] }));
        if (u.last_sender === COACH_ID && u.last_message_at && t - u.last_message_at > 2 * DAY && (!u.last_member_at || u.last_member_at < u.last_message_at)) sections.waiting.push(await card(u, `ما رد على رسالتك من ${days(t - u.last_message_at)} أيام`, u.last_message_at, { tk: ['لم يرد على رسالتك منذ {0} أيام', days(t - u.last_message_at)] }));
        if (st.daysLeft <= 7) sections.expiring.push(await card(u, st.daysLeft <= 0 ? 'ينتهي اليوم' : `ينتهي بعد ${st.daysLeft} يوم`, sub.ends_at, { daysLeft: st.daysLeft, tk: st.daysLeft <= 0 ? ['ينتهي اليوم'] : ['ينتهي بعد {0} يوم', st.daysLeft] }));
        const lastCk = u.last_checkin || u.joined_at;
        if (t - lastCk > 14 * DAY) sections.noCheckin.push(await card(u, u.last_checkin ? `آخر وزن قبل ${days(t - u.last_checkin)} يوم` : 'لم يسجّل وزنه بعد', lastCk, { tk: u.last_checkin ? ['آخر وزن قبل {0} يوم', days(t - u.last_checkin)] : ['لم يسجّل وزنه بعد'] }));
      } else if (st.state === 'expired' && sub && t - sub.ends_at < 14 * DAY) {
        sections.expired.push(await card(u, `انتهى قبل ${days(t - sub.ends_at)} يوم`, sub.ends_at, { tk: ['انتهى قبل {0} يوم', days(t - sub.ends_at)] }));
      }
    }
    const { results: appts } = await c.env.DB.prepare(`SELECT * FROM appointments WHERE status IN ('requested', 'scheduled') AND at > ? ORDER BY at LIMIT 100`).bind(t - 2 * 3600000).all();
    for (const a of appts) {
      const u = byId.get(a.member_id);
      if (!u) continue;
      if (a.status === 'requested') sections.requests.push(await card(u, `يطلب مكالمة ${a.kind === 'video' ? 'فيديو' : 'صوتية'}: ${fmtWhen(a.at)}${a.note ? ' · ' + a.note : ''}`, a.at, { appointmentId: a.id, kind: a.kind, tk: ['يطلب مكالمة {0}: {1}{2}', { t: a.kind === 'video' ? 'فيديو' : 'صوتية' }, { when: a.at }, a.note ? ' · ' + a.note : ''] }));
      else if (a.at < t + DAY) sections.today.push(await card(u, `مكالمة ${a.kind === 'video' ? 'فيديو' : 'صوتية'} ${fmtWhen(a.at)}`, a.at, { appointmentId: a.id, kind: a.kind, tk: ['مكالمة {0} {1}', { t: a.kind === 'video' ? 'فيديو' : 'صوتية' }, { when: a.at }] }));
    }
    const { results: rems } = await c.env.DB.prepare(`SELECT r.*, u.name, u.avatar_key FROM reminders r LEFT JOIN users u ON u.id = r.member_id WHERE r.done_at IS NULL AND r.at <= ? ORDER BY r.at LIMIT 100`).bind(t + DAY).all();
    for (const r of rems) sections.reminders.push({ reminderId: r.id, memberId: r.member_id, name: r.name, avatarUrl: await avatarUrl(c.env, r.avatar_key), detail: r.text, at: r.at, overdue: r.at < t });
    for (const k of ['noWorkout', 'waiting', 'noCheckin', 'notJoined']) sections[k].sort((a, b) => a.at - b.at);
    sections.expiring.sort((a, b) => a.at - b.at);
    const counts = Object.fromEntries(Object.entries(sections).map(([k, v]) => [k, v.length]));
    counts.total = Object.values(counts).reduce((a, b) => a + b, 0);
    return c.json({ counts, sections });
  });
}

// ---------- مهام مجدولة (كل 15 دقيقة) ----------
export async function runFeatureCron(env, { finishCall, callOut }) {
  const t = now();
  const out = {};
  // مكالمات بقت ترن بدون رد
  const { results: stale } = await env.DB.prepare(`SELECT * FROM calls WHERE status = 'ringing' AND created_at < ?`).bind(t - 60000).all();
  for (const k of stale) await finishCall(env, k, 'missed', k.created_at + 45000);
  const { results: hung } = await env.DB.prepare(`SELECT * FROM calls WHERE status = 'answered' AND answered_at < ?`).bind(t - 4 * 3600000).all();
  for (const k of hung) await finishCall(env, k, 'ended', k.answered_at + 4 * 3600000);
  out.calls = stale.length + hung.length;

  // تذكير بالمواعيد قبلها بربع ساعة تقريباً
  const { results: soon } = await env.DB.prepare(`SELECT a.*, u.name FROM appointments a JOIN users u ON u.id = a.member_id WHERE a.status = 'scheduled' AND a.reminded_at IS NULL AND a.at > ? AND a.at <= ?`).bind(t, t + 20 * 60000).all();
  for (const a of soon) {
    await env.DB.prepare('UPDATE appointments SET reminded_at = ? WHERE id = ?').bind(t, a.id).run();
    const mins = Math.max(1, Math.round((a.at - t) / 60000));
    await sendPush(env, [a.member_id], { title: 'موعد مكالمتك مع المدرب', body: `بعد ${mins} دقيقة تقريباً`, tk: { title: ['موعد مكالمتك مع المدرب'], body: ['بعد {0} دقيقة تقريباً', mins] }, data: { type: 'schedule' } });
    await sendPush(env, [COACH_ID], { title: `موعد مكالمة مع ${a.name}`, body: `بعد ${mins} دقيقة تقريباً`, tk: { title: ['موعد مكالمة مع {0}', a.name], body: ['بعد {0} دقيقة تقريباً', mins] }, data: { type: 'appointment', memberId: a.member_id } });
  }
  out.appointments = soon.length;

  // تذكيرات المدرب الخاصة
  const { results: rems } = await env.DB.prepare(`SELECT r.*, u.name FROM reminders r LEFT JOIN users u ON u.id = r.member_id WHERE r.done_at IS NULL AND r.notified_at IS NULL AND r.at <= ?`).bind(t).all();
  for (const r of rems) {
    await env.DB.prepare('UPDATE reminders SET notified_at = ? WHERE id = ?').bind(t, r.id).run();
    await sendPush(env, [COACH_ID], { title: r.name ? `تذكير: ${r.name}` : 'تذكير', body: r.text, tk: { title: r.name ? ['تذكير: {0}', r.name] : ['تذكير'] }, data: { type: 'followup', memberId: r.member_id } });
  }
  out.reminders = rems.length;

  const { hour, minute, weekday } = baghdadParts(t);
  const slot = (h) => hour === h && minute < 15;
  if (slot(10) || slot(18) || slot(11)) {
    const { results: users } = await env.DB.prepare(
      `SELECT u.id, u.week_plan, (SELECT max(at) FROM workouts w WHERE w.member_id = u.id) AS last_workout,
         (SELECT max(at) FROM checkins k WHERE k.member_id = u.id) AS last_checkin,
         (SELECT min(created_at) FROM sessions s WHERE s.user_id = u.id) AS joined_at
       FROM users u WHERE u.role = 'member' AND u.deleted_at IS NULL`
    ).all();
    const allSubs = (await env.DB.prepare('SELECT * FROM subscriptions').all()).results;
    const today = baghdadDay(t);
    for (const u of users) {
      if (!u.joined_at) continue;
      const sub = pickSub(allSubs.filter((s) => s.user_id === u.id), t);
      const st = subStatus(sub, t);
      // تنبيه المشترك قبل انتهاء الاشتراك بـ3 أيام ويوم الانتهاء
      if (slot(11) && st.state === 'active') {
        if (st.daysLeft === 3 && await once(env, `exp3:${sub.id}:${sub.ends_at}`)) await sendPush(env, [u.id], { title: 'اشتراكك على وشك الانتهاء', body: 'تبقّى 3 أيام على انتهاء اشتراكك. راسل المدرب للتجديد.', tk: { title: ['اشتراكك على وشك الانتهاء'], body: ['تبقّى 3 أيام على انتهاء اشتراكك. راسل المدرب للتجديد.'] }, data: { type: 'message' } });
        if (st.daysLeft === 1 && await once(env, `exp1:${sub.id}:${sub.ends_at}`)) await sendPush(env, [u.id], { title: 'ينتهي اشتراكك غداً', body: 'لتستمر المتابعة، راسل المدرب للتجديد.', tk: { title: ['ينتهي اشتراكك غداً'], body: ['لتستمر المتابعة، راسل المدرب للتجديد.'] }, data: { type: 'message' } });
      }
      if (st.state !== 'active') continue;
      const plan = parsePlan(u.week_plan);
      // تذكير بالتمرين: يوم تمرين، وما تمرّن من 3 أيام أو أكثر
      if (slot(18) && plan[weekday] && !plan[weekday].rest && isTrainingPlan(plan)) {
        const since = u.last_workout || u.joined_at;
        if (t - since >= 3 * DAY && await once(env, `neglect:${u.id}:${Math.floor(t / (3 * DAY))}`)) {
          await sendPush(env, [u.id], { title: 'أين أنت من التمرين؟ 💪', body: `اليوم ${plan[weekday].title || 'يوم تمرين'}. خلّي نرجع للالتزام، وسجّل تمرينك بعد ما تخلص.`, tk: { title: ['أين أنت من التمرين؟ 💪'], body: ['اليوم {0}. لنعد إلى الالتزام، وسجّل تمرينك بعد الانتهاء منه.', plan[weekday].title || { t: 'يوم تمرين' }] }, data: { type: 'schedule' } });
        }
      }
      // تذكير أسبوعي بتسجيل الوزن (الجمعة الصبح)
      if (slot(10) && weekday === 5 && (!u.last_checkin || t - u.last_checkin > 6 * DAY) && await once(env, `weigh:${u.id}:${today}`)) {
        await sendPush(env, [u.id], { title: 'وقت الوزن الأسبوعي ⚖️', body: 'سجّل وزنك صباحاً قبل الأكل من صفحة التقدّم ليتابعه المدرب.', tk: { title: ['وقت الوزن الأسبوعي ⚖️'], body: ['سجّل وزنك صباحاً قبل الأكل من صفحة التقدّم ليتابعه المدرب.'] }, data: { type: 'progress' } });
      }
    }
  }
  // ملخص المتابعة للمدرب الساعة 10 الصبح
  if (slot(10) && await once(env, `coach-summary:${baghdadDay(t)}`)) {
    const req = await env.DB.prepare(`SELECT count(*) AS n FROM appointments WHERE status = 'requested'`).first();
    const due = await env.DB.prepare(`SELECT count(*) AS n FROM reminders WHERE done_at IS NULL AND at <= ?`).bind(t + DAY).first();
    const parts = [req.n ? `${req.n} طلب موعد` : null, due.n ? `${due.n} تذكير اليوم` : null].filter(Boolean);
    const pk = [req.n ? { k: ['{0} طلب موعد', req.n] } : null, due.n ? { k: ['{0} تذكير اليوم', due.n] } : null].filter(Boolean);
    if (parts.length) await sendPush(env, [COACH_ID], { title: 'متابعة اليوم', body: parts.join(' · '), tk: { title: ['متابعة اليوم'], body: [pk.map((_, i) => '{' + i + '}').join(' · '), ...pk] }, data: { type: 'followup' } });
  }
  await env.DB.prepare('DELETE FROM notices WHERE created_at < ?').bind(t - 120 * DAY).run();
  await env.DB.prepare('DELETE FROM uploads WHERE created_at < ?').bind(t - 2 * DAY).run();
  return out;
}

export { WEEKDAYS };
