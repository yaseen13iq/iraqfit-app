// اختبار «رحلتي مع عراق فيت»: الإنجازات والسجل
const API = process.env.API || 'http://localhost:8788';
const PASS = process.env.COACH_PASSWORD || 'coach-test-pass';
let failed = 0, passed = 0;
const ok = (cond, name, extra) => { if (cond) { passed++; console.log('  ✓', name); } else { failed++; console.log('  ✗', name, extra !== undefined ? JSON.stringify(extra).slice(0, 400) : ''); } };
async function req(method, path, { token, body, raw, ct } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (raw) headers['content-type'] = ct;
  const res = await fetch(API + path, { method, headers, body: raw || (body !== undefined ? JSON.stringify(body) : undefined) });
  const t = res.headers.get('content-type') || '';
  return { status: res.status, data: t.includes('json') ? await res.json() : null };
}
const { milestoneDates } = await import('../src/features.js');

console.log('حساب تواريخ الإنجازات');
{
  // بدون جدول: أي يوم فايت يكسر السلسلة
  const days = new Set(['2026-01-01', '2026-01-02', '2026-01-03', '2026-01-05', '2026-01-06', '2026-01-07', '2026-01-08', '2026-01-09', '2026-01-10', '2026-01-11']);
  const plan = Array(7).fill(null);
  const m = milestoneDates(days, plan, '2026-01-12', 1);
  ok(m.streak[3] === '2026-01-03', 'سلسلة 3 أيام بتاريخها', m.streak);
  ok(m.streak[7] === '2026-01-11' && !m.streak[14], 'سلسلة 7 بعد الانقطاع، وما وصل 14', m.streak);
  ok(m.total[1] === '2026-01-01' && m.total[10] === '2026-01-11', 'أول تمرين و10 تمارين', m.total);
  // جدول فيه راحة: يوم الراحة ما يكسر السلسلة
  const wd = (d) => new Date(d + 'T12:00:00Z').getUTCDay();
  const rest = Array.from({ length: 7 }, (_, i) => (i === wd('2026-01-04') ? { rest: true } : { title: 'تمرين' }));
  const m2 = milestoneDates(days, rest, '2026-01-12', wd('2026-01-12'));
  ok(m2.streak[7] === '2026-01-08' && m2.streak[3] === '2026-01-03', 'يوم الراحة ما يكسر السلسلة (وما ينحسب يوم)', m2.streak);
}

console.log('صفحة رحلتي');
let r = await req('POST', '/auth/coach', { body: { password: PASS } });
const coach = r.data.token;
r = await req('POST', '/coach/members', { token: coach, body: { name: 'رحلة تجربة', plan: '3m', startWeight: 90 } });
const mid = r.data.member.id;
r = await req('POST', '/auth/redeem', { body: { code: r.data.invite.code } });
const mem = r.data.token;
r = await req('GET', '/journey', { token: mem });
ok(r.status === 200 && r.data.withUs === 0 && r.data.timeline.some((x) => x.type === 'joined'), 'مشترك جديد: يوم الانضمام بالسجل', r.data);
ok(r.data.achievements.length >= 20 && r.data.achievements.every((a) => !a.at), 'كل الإنجازات مقفولة بالبداية');
const today = new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
const yest = new Date(Date.now() + 3 * 3600000 - 86400000).toISOString().slice(0, 10);
await req('POST', '/workouts', { token: mem, body: { day: yest } });
await req('POST', '/workouts', { token: mem, body: { day: today } });
await req('POST', '/checkins', { token: mem, body: { weight: 88.5 } });
const up = await req('POST', `/coach/members/${mid}/media`, { token: coach, raw: new TextEncoder().encode('%PDF-1.4 test'), ct: 'application/pdf' });
await req('POST', `/coach/members/${mid}/messages`, { token: coach, body: { kind: 'file', mediaKey: up.data.key, body: 'برنامج الأسبوع الأول' } });
r = await req('GET', '/journey', { token: mem });
const j = r.data;
ok(j.stats.workouts === 2 && j.stats.bestStreak === 2 && j.stats.currentStreak === 2, 'عدد التمارين والسلسلة', j.stats);
ok(j.stats.weightChange === -1.5 && j.stats.programs === 1, 'تغيّر الوزن والبرامج', j.stats);
ok(j.achievements.find((a) => a.id === 'workouts1').at > 0 && !j.achievements.find((a) => a.id === 'streak3').at, 'إنجاز أول تمرين انفتح، والسلسلة 3 بعد', j.achievements.slice(0, 3));
ok(Math.abs(j.achievements.find((a) => a.id === 'streak3').progress - 2 / 3) < 0.01, 'نسبة التقدم للإنجاز الجاي');
ok(j.timeline.some((x) => x.type === 'program' && x.name === 'برنامج الأسبوع الأول') && j.timeline.some((x) => x.type === 'weight' && x.weight === 88.5), 'البرنامج والوزن بالسجل', j.timeline);
ok(j.timeline[0].at >= j.timeline[j.timeline.length - 1].at, 'السجل من الأحدث للأقدم');
r = await req('GET', `/coach/members/${mid}/journey`, { token: coach });
ok(r.status === 200 && r.data.stats.workouts === 2, 'المدرب يشوف رحلة المشترك');
r = await req('GET', '/journey', { token: coach });
ok(r.status === 401 || r.status === 403, 'صفحة رحلتي للمشترك بس', r.status);
console.log('سجل المشترك الكامل');
r = await req('GET', `/coach/members/${mid}/events`, { token: coach });
const types = new Set(r.data.items.map((x) => x.type));
ok(['created', 'workout', 'login', 'checkin'].every((t) => types.has(t)), 'السجل فيه الإضافة والدخول والتمارين والقياسات', [...types]);
ok(r.data.items.every((x, i, a) => i === 0 || a[i - 1].createdAt >= x.createdAt), 'السجل مرتب من الأحدث');
ok(r.data.items.filter((x) => x.type === 'workout').length === 2, 'كل تمرين سطر بوقته');
console.log(`\nالنتيجة: ${passed} نجح، ${failed} فشل`);
process.exit(failed ? 1 : 0);
