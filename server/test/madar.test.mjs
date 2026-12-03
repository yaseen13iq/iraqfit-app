// اختبارات مدار (المساعد الذكي للدعم). تحتاج تشغيل الخادم ويه بديل AI محلي:
// npx wrangler dev -c wrangler.mockai.jsonc -c <mock-ai>/wrangler.jsonc --port 8788
const API = process.env.API || 'http://localhost:8788';
const OWNER = process.env.OWNER_PASSWORD || 'owner-test-pass';
let passed = 0, failed = 0;
const ok = (cond, name, extra) => { if (cond) { passed++; console.log('  ✓', name); } else { failed++; console.log('  ✗', name, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : ''); } };
async function req(method, path, { body, cookie, headers = {} } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = cookie;
  if (body !== undefined) h['content-type'] = 'application/json';
  const res = await fetch(API + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let r = await req('POST', '/admin/api/login', { body: { username: 'owner', password: OWNER } });
const owner = (r.headers.get('set-cookie') || '').split(';')[0];

console.log('إعدادات مدار');
r = await req('GET', '/admin/api/madar', { cookie: owner });
ok(r.status === 200 && r.data.enabled && r.data.autoAnswer && r.data.guide.length >= 3 && r.data.available, 'مدار شغّال افتراضياً ويه دليل مبدئي', r.data);
r = await req('PUT', '/admin/api/madar', { cookie: owner, body: { guide: [{ q: 'شلون أغيّر كلمة مرور المجتمع؟', a: 'من ملفك بالمجتمع: تعديل الملف والخصوصية، بعدها كلمة المرور.' }, { q: '', a: 'ينشال' }] } });
ok(r.status === 200 && r.data.guide.length === 1, 'الدليل ينحفظ، والفارغ ينشال', r.data.guide);
r = await req('PUT', '/admin/api/madar', { body: { enabled: false } });
ok(r.status === 401, 'تعديل مدار يحتاج دخول');

console.log('الجواب الفوري من الدليل');
r = await req('POST', '/support/start', { body: { name: 'زائر مدار', device: 'iPhone' } });
const vtok = r.data.token;
const H = { 'x-support-token': vtok };
r = await req('POST', '/support/messages', { headers: H, body: { body: 'شلون أغيّر كلمة مرور المجتمع؟' } });
ok(r.status === 201 && r.data.auto && r.data.auto.kind === 'madar' && r.data.auto.agent.madar && /تعديل الملف/.test(r.data.auto.body), 'سؤال بالدليل يجاوبه مدار فوراً', r.data.auto);
r = await req('POST', '/support/messages', { headers: H, body: { body: 'الفيديو ما يشتغل عندي من الصبح' } });
ok(r.status === 201 && (!r.data.auto || r.data.auto.kind === 'auto'), 'سؤال برّا الدليل ما يخترعله جواب، ويروح للفريق', r.data.auto);

console.log('التصنيف بالخلفية');
await sleep(800);
r = await req('GET', '/admin/api/support?sort=priority', { cookie: owner });
const th = r.data.items.find((x) => x.name === 'زائر مدار');
ok(th && th.category && th.categoryLabel, 'المحادثة انصنّفت', th);

console.log('طلب إنسان');
r = await req('POST', '/support/human', { headers: H });
ok(r.status === 200 && r.data.message && r.data.message.kind === 'auto', 'زر التحدّث مع الفريق يرسل رسالة تحويل');
r = await req('POST', '/support/messages', { headers: H, body: { body: 'شلون أغيّر كلمة مرور المجتمع؟' } });
ok(r.status === 201 && (!r.data.auto || r.data.auto.kind !== 'madar'), 'بعد طلب إنسان مدار ما يجاوب آلياً');

console.log('أدوات المشرف');
r = await req('POST', `/admin/api/support/${th.id}/madar/suggest`, { cookie: owner });
ok(r.status === 200 && r.data.text && !r.data.text.includes('<think>'), 'اقتراح رد جاهز للمشرف (بدون تفكير النموذج)', r.data);
r = await req('POST', `/admin/api/support/${th.id}/madar/summary`, { cookie: owner });
ok(r.status === 200 && /^المشكلة:/.test(r.data.summary), 'تلخيص المشكلة بسطرين', r.data);
r = await req('POST', `/admin/api/support/${th.id}/madar/summary`, { cookie: owner });
ok(r.status === 200 && r.data.cached, 'الملخص ينحفظ لحد ما توصل رسالة جديدة');
r = await req('GET', '/admin/api/madar', { cookie: owner });
ok(r.data.usage && r.data.usage.today > 0 && r.data.usage.cap > 0, 'عدّاد الاستخدام اليومي يشتغل', r.data.usage);

console.log('مدار للمدرب داخل التطبيق');
const ctok = (await req('POST', '/auth/coach', { body: { password: process.env.COACH_PASSWORD || 'coach-test-pass' } })).data.token;
const CH = { authorization: 'Bearer ' + ctok };
r = await req('POST', '/coach/members', { headers: CH, body: { name: 'حسن مدار', plan: 'vip' } });
const cm = r.data.member.id;
const mtok = (await req('POST', '/auth/redeem', { body: { code: r.data.invite.code } })).data.token;
r = await req('POST', `/coach/members/${cm}/madar/suggest`, { headers: CH });
ok(r.status === 409, 'بدون رسائل من المشترك ما يقترح شي');
await req('POST', '/messages', { headers: { authorization: 'Bearer ' + mtok }, body: { kind: 'text', body: 'كابتن اليوم ما كدرت أكمل تمرين الرجل، تعبت' } });
r = await req('POST', `/coach/members/${cm}/madar/suggest`, { headers: CH });
ok(r.status === 200 && r.data.text && !r.data.text.includes('<think>'), 'المدرب ياخذ مسودة رد', r.data);
r = await req('POST', `/coach/members/${cm}/madar/summary`, { headers: CH });
ok(r.status === 200 && r.data.text, 'تلخيص محادثة المشترك للمدرب', r.data);
r = await req('POST', `/coach/members/${cm}/madar/suggest`, { headers: { authorization: 'Bearer ' + mtok } });
ok(r.status === 401 || r.status === 403, 'المشترك ما يكدر يستخدم أدوات المدرب');

console.log('الإطفاء');
await req('PUT', '/admin/api/madar', { cookie: owner, body: { enabled: false } });
r = await req('POST', '/support/start', { body: { name: 'زائر ثاني' } });
r = await req('POST', '/support/messages', { headers: { 'x-support-token': r.data.token }, body: { body: 'شلون أغيّر كلمة مرور المجتمع؟' } });
ok(r.status === 201 && (!r.data.auto || r.data.auto.kind === 'auto'), 'لما مدار مطفي الدعم يرجع للرد التلقائي العادي');
r = await req('POST', `/admin/api/support/${th.id}/madar/suggest`, { cookie: owner });
ok(r.status === 409, 'اقتراح الرد يتوقف لما مدار مطفي');
r = await req('POST', `/coach/members/${cm}/madar/summary`, { headers: CH });
ok(r.status === 409, 'ومدار المدرب يتوقف هم');
await req('PUT', '/admin/api/madar', { cookie: owner, body: { enabled: true } });

console.log(`\n${passed} نجح، ${failed} فشل`);
process.exit(failed ? 1 : 0);
