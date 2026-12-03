// حساب واحد: حساب المجتمع مربوط بحساب التطبيق ويرجع تلقائياً من جهاز جديد
const API = process.env.API || 'http://localhost:8788';
let passed = 0, failed = 0;
const ok = (cond, name, extra) => { if (cond) { passed++; console.log('  ✓', name); } else { failed++; console.log('  ✗', name, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : ''); } };
async function req(method, path, { token, body, ftoken } = {}) {
  const h = {};
  if (token) h.authorization = 'Bearer ' + token;
  if (ftoken) h['x-forum-token'] = ftoken;
  if (body !== undefined) h['content-type'] = 'application/json';
  const res = await fetch(API + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data };
}
const coach = (await req('POST', '/auth/coach', { body: { password: process.env.COACH_PASSWORD || 'coach-test-pass' } })).data.token;
let r = await req('POST', '/coach/members', { token: coach, body: { name: 'نور حساب', plan: 'vip' } });
const code = r.data.invite.code, mid = r.data.member.id;
const t1 = (await req('POST', '/auth/redeem', { body: { code } })).data.token;
{
  const lr = await fetch(API + '/admin/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ username: 'owner', password: process.env.OWNER_PASSWORD || 'owner-test-pass' }) });
  const ck = (lr.headers.get('set-cookie') || '').split(';')[0];
  await fetch(API + '/admin/api/features', { method: 'PUT', headers: { 'content-type': 'application/json', cookie: ck }, body: JSON.stringify({ forum: { hidden: false } }) });
}
console.log('حساب واحد للتطبيق والمجتمع');
r = await req('POST', '/forum/resume', { token: t1 });
ok(r.status === 404 || r.status === 403, 'بدون حساب مجتمع ما يرجع شي', r.status);
r = await req('POST', '/forum/signup', { token: t1, body: { name: 'نور', username: 'noor.acc' + Date.now() % 100000, email: 'noor@example.com', password: 'noor-pass-123' } });
ok(r.status === 201 && r.data.token, 'إنشاء حساب المجتمع أول مرة بس', r.data);
// جهاز جديد: كود دخول جديد للتطبيق، وبدون رمز المجتمع
r = await req('POST', `/coach/members/${mid}/invite`, { token: coach });
const t2 = (await req('POST', '/auth/redeem', { body: { code: r.data.code } })).data.token;
r = await req('GET', '/forum/me', { token: t2 });
ok(!r.data.me && r.data.hasAccount, 'الجهاز الجديد يعرف إن عنده حساب مربوط', r.data);
r = await req('POST', '/forum/resume', { token: t2 });
ok(r.status === 200 && r.data.token && r.data.me && r.data.me.username, 'يرجع لحساب المجتمع بدون كلمة مرور', r.data);
r = await req('GET', '/forum/me', { token: t2, ftoken: r.data.token });
ok(r.data.me && r.data.me.username, 'الجلسة الجديدة تشتغل بالمجتمع');
r = await req('POST', '/forum/resume', {});
ok(r.status === 401, 'بدون جلسة التطبيق ما يرجع شي');
console.log(`\nالنتيجة: ${passed} نجح، ${failed} فشل`);
process.exit(failed ? 1 : 0);
