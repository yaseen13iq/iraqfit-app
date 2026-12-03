// شاشة المراقبة والإنذارات المبكرة للإدارة: شنو يحتاج تدخل هسه، ومنو من المشتركين على وشك يترك
import { COACH_ID, DAY, now, subStatus, pickSub, getSetting } from './lib.js';

const H = 3600000;

export async function computeMonitor(env) {
  const t = now();
  const [members, subs, convs, lastWorkout, lastCheckin, coachFiles, openSupport, appeals, badgeReqs, reports, followups, security] = await Promise.all([
    env.DB.prepare(`SELECT id, name, avatar_key, last_seen_at, week_plan, created_at FROM users WHERE role = 'member' AND deleted_at IS NULL AND id != 'review'`).all(),
    env.DB.prepare('SELECT * FROM subscriptions').all(),
    env.DB.prepare('SELECT member_id, last_message_at, last_sender, coach_read_at FROM conversations').all(),
    env.DB.prepare('SELECT member_id, max(at) AS at FROM workouts GROUP BY member_id').all(),
    env.DB.prepare('SELECT member_id, max(at) AS at FROM checkins GROUP BY member_id').all(),
    env.DB.prepare(`SELECT member_id, count(*) AS n FROM messages WHERE sender_id = ? AND kind = 'file' AND deleted_at IS NULL GROUP BY member_id`).bind(COACH_ID).all(),
    env.DB.prepare(`SELECT id, visitor_name, user_id, last_message_at, staff_read_at, ai_category FROM support_threads WHERE status = 'open' AND last_message_at > staff_read_at ORDER BY last_message_at`).all().catch(() => ({ results: [] })),
    env.DB.prepare(`SELECT count(*) AS n, min(created_at) AS oldest FROM appeals WHERE status = 'pending'`).first(),
    env.DB.prepare(`SELECT count(*) AS n, min(created_at) AS oldest FROM badge_requests WHERE status = 'pending'`).first(),
    env.DB.prepare(`SELECT count(*) AS n, min(created_at) AS oldest FROM reports WHERE status = 'open'`).first().catch(() => ({ n: 0 })),
    getSetting(env, 'followups', {}),
    env.DB.prepare('SELECT kind, detail, user_id, ip_hash, created_at FROM security_events WHERE created_at > ? ORDER BY created_at DESC LIMIT 30').bind(t - 7 * DAY).all().catch(() => ({ results: [] }))
  ]);
  const byMember = (rows) => new Map(rows.results.map((r) => [r.member_id, r]));
  const conv = byMember(convs), wk = byMember(lastWorkout), ck = byMember(lastCheckin), files = byMember(coachFiles);
  const subsBy = new Map();
  for (const s of subs.results) { if (!subsBy.has(s.user_id)) subsBy.set(s.user_id, []); subsBy.get(s.user_id).push(s); }
  const fu = followups || {};

  const subAttention = [], noProgram = [], coachLate = [], risk = [];
  for (const m of members.results) {
    const list = subsBy.get(m.id) || [];
    const cur = pickSub(list, t);
    const st = subStatus(cur, t);
    const base = { id: m.id, name: m.name };
    // الاشتراكات اللي تحتاج تدخل
    if (st.state === 'active' && st.daysLeft <= 3) subAttention.push({ ...base, kind: 'expiring', label: st.daysLeft <= 0 ? 'يخلص اليوم' : `يخلص خلال ${st.daysLeft} يوم`, at: cur.ends_at });
    else if (st.state === 'paused' && cur.paused_at && t - cur.paused_at > 14 * DAY) subAttention.push({ ...base, kind: 'paused', label: `موقوف من ${Math.floor((t - cur.paused_at) / DAY)} يوم`, at: cur.paused_at });
    else if (st.state === 'expired' && cur && t - cur.ends_at < 7 * DAY) subAttention.push({ ...base, kind: 'expired', label: 'انتهى وما تجدد', at: cur.ends_at });
    if (st.state !== 'active') continue;

    // ما استلم برنامجه: مشترك فعّال من أكثر من 3 أيام بدون جدول وبدون ملف من المدرب
    let plan = [];
    try { plan = JSON.parse(m.week_plan || '[]'); } catch {}
    const hasPlan = Array.isArray(plan) && plan.some((d) => d && !d.rest && (d.title || (d.exercises && d.exercises.length)));
    if (!hasPlan && !files.get(m.id) && cur.starts_at < t - 3 * DAY) noProgram.push({ ...base, label: `من ${Math.floor((t - cur.starts_at) / DAY)} يوم بدون برنامج`, at: cur.starts_at });

    // المدرب متأخر بالرد: آخر رسالة من المشترك وما انقرت من أكثر من 12 ساعة
    const cv = conv.get(m.id);
    if (cv && cv.last_sender === m.id && cv.last_message_at > cv.coach_read_at && t - cv.last_message_at > 12 * H) coachLate.push({ ...base, label: `ينتظر رد من ${Math.floor((t - cv.last_message_at) / H)} ساعة`, at: cv.last_message_at });

    // الإنذار المبكر: إشارات إنه راح يترك
    if (cur.starts_at > t - 7 * DAY) continue; // الجديد ناخذ عليه أسبوع
    const signals = [];
    const seen = m.last_seen_at || 0;
    if (t - seen > 5 * DAY) signals.push(seen ? `ما فتح التطبيق من ${Math.floor((t - seen) / DAY)} يوم` : 'ما فتح التطبيق أبداً');
    const w = wk.get(m.id);
    if (!w || t - w.at > 10 * DAY) signals.push(w ? `ما سجّل تمرين من ${Math.floor((t - w.at) / DAY)} يوم` : 'ما سجّل أي تمرين');
    const c = ck.get(m.id);
    if (!c || t - c.at > 21 * DAY) signals.push(c ? `ما سجّل قياس من ${Math.floor((t - c.at) / DAY)} يوم` : 'ما سجّل أي قياس');
    const lastMine = cv && cv.last_sender === m.id ? cv.last_message_at : null;
    if (cv && cv.last_sender !== m.id && t - (cv.last_message_at || 0) > 10 * DAY) signals.push('ما كتب للمدرب من فترة');
    else if (!cv || (!lastMine && !cv.last_message_at)) signals.push('ما كتب للمدرب أبداً');
    if (st.daysLeft <= 14) signals.push(`باقي ${st.daysLeft} يوم على الاشتراك`);
    if (signals.length >= 2) {
      const f = fu[m.id];
      risk.push({ ...base, level: signals.length >= 4 ? 'high' : signals.length === 3 ? 'medium' : 'low', signals, followup: f && f.at > t - 14 * DAY ? f : null });
    }
  }
  const order = { high: 0, medium: 1, low: 2 };
  risk.sort((a, b) => order[a.level] - order[b.level] || b.signals.length - a.signals.length);
  subAttention.sort((a, b) => a.at - b.at);
  noProgram.sort((a, b) => a.at - b.at);
  coachLate.sort((a, b) => a.at - b.at);

  const supportLate = openSupport.results.filter((s) => t - s.last_message_at > 2 * H).map((s) => ({ id: s.id, userId: s.user_id, name: s.visitor_name || 'مشترك', label: `بدون رد من ${Math.floor((t - s.last_message_at) / H)} ساعة`, at: s.last_message_at, category: s.ai_category }));
  return {
    at: t,
    counts: {
      subAttention: subAttention.length, noProgram: noProgram.length, coachLate: coachLate.length, supportLate: supportLate.length,
      risk: risk.length, riskHigh: risk.filter((r) => r.level === 'high').length,
      appeals: appeals.n || 0, badgeRequests: badgeReqs.n || 0, reports: (reports && reports.n) || 0, security: security.results.length
    },
    security: security.results.map((e) => ({ kind: e.kind, label: e.kind === 'bad_media_link' ? 'رابط ملف مزوّر أو معدّل' : 'محاولة دخول لمكان بدون صلاحية', detail: e.detail, userId: e.user_id, source: e.ip_hash, at: e.created_at })),
    subAttention: subAttention.slice(0, 50), noProgram: noProgram.slice(0, 50), coachLate: coachLate.slice(0, 50), supportLate: supportLate.slice(0, 50), risk: risk.slice(0, 80),
    queues: { appeals: { n: appeals.n || 0, oldest: appeals.oldest || null }, badgeRequests: { n: badgeReqs.n || 0, oldest: badgeReqs.oldest || null }, reports: { n: (reports && reports.n) || 0, oldest: (reports && reports.oldest) || null } }
  };
}
