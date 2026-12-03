// اختبارات لوحة التحكم 2.0: إدارة المشتركين، الوصول المبكر، الإشعارات اليدوية، شاشة المراقبة
const API = process.env.API || 'http://localhost:8788';
const OWNER = process.env.OWNER_PASSWORD || 'owner-test-pass';
let passed = 0, failed = 0;
const ok = (cond, name, extra) => { if (cond) { passed++; console.log('  ✓', name); } else { failed++; console.log('  ✗', name, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : ''); } };
async function req(method, path, { token, body, cookie, headers = {} } = {}) {
  const h = { ...headers };
  if (token) h.authorization = 'Bearer ' + token;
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
r = await req('POST', '/admin/api/staff', { cookie: owner, body: { name: 'مشرف عرض', username: 'viewer.mod', password: 'viewer-pass-123', perms: { users: true } } });
r = await req('POST', '/admin/api/login', { body: { username: 'viewer.mod', password: 'viewer-pass-123' } });
const viewer = (r.headers.get('set-cookie') || '').split(';')[0];

console.log('إنشاء مشترك من اللوحة');
r = await req('POST', '/admin/api/members', { cookie: owner, body: { name: '', plan: '1m' } });
ok(r.status === 400, 'بدون اسم ينرفض');
r = await req('POST', '/admin/api/members', { cookie: viewer, body: { name: 'منع', plan: '1m' } });
ok(r.status === 403, 'مشرف بصلاحية العرض فقط ما يكدر ينشئ');
r = await req('POST', '/admin/api/members', { cookie: owner, body: { name: 'زهراء حسن', plan: 'vip', phone: '07701234567' } });
ok(r.status === 201 && r.data.invite && r.data.invite.code, 'إنشاء مشترك يرجّع كود دعوة', r.data);
const mid = r.data.id;
r = await req('POST', '/auth/redeem', { body: { code: r.data.invite.code } });
const mt = r.data.token;
ok(!!mt, 'المشترك يدخل بالكود');

console.log('التعديل بالقيمة القديمة والجديدة');
r = await req('PATCH', `/admin/api/users/${mid}`, { cookie: owner, body: { name: 'زهراء حسن علي', goal: 'شد الجسم' } });
ok(r.status === 200 && r.data.changes.name && r.data.changes.name[0] === 'زهراء حسن' && r.data.changes.name[1] === 'زهراء حسن علي', 'التعديل يرجّع القديم والجديد', r.data);
r = await req('GET', '/admin/api/log', { cookie: owner });
const editLog = (r.data.items || []).find((x) => x.action === 'member_edit');
ok(editLog && /زهراء حسن علي/.test(editLog.detail), 'التعديل منسجل بسجل العمليات', editLog);
r = await req('GET', '/me', { token: mt });
ok(r.data.name === 'زهراء حسن علي' || (r.data.user && r.data.user.name === 'زهراء حسن علي'), 'الاسم الجديد يوصل للمشترك', r.data.name);

console.log('الاشتراك');
const endOf = async () => (await req('GET', `/admin/api/users/${mid}`, { cookie: owner })).data.subscriptions[0];
const e0 = (await endOf()).endsAt;
r = await req('POST', `/admin/api/users/${mid}/subscription`, { cookie: owner, body: { action: 'extend', days: 10 } });
ok(r.status === 200 && (await endOf()).endsAt - e0 === 10 * 86400000, 'تمديد 10 أيام');
r = await req('POST', `/admin/api/users/${mid}/subscription`, { cookie: owner, body: { action: 'pause' } });
ok(r.status === 200 && (await endOf()).pausedAt, 'تجميد الاشتراك');
r = await req('POST', `/admin/api/users/${mid}/subscription`, { cookie: owner, body: { action: 'pause' } });
ok(r.status === 409, 'تجميد المجمّد ينرفض');
r = await req('POST', `/admin/api/users/${mid}/subscription`, { cookie: owner, body: { action: 'resume' } });
ok(r.status === 200 && !(await endOf()).pausedAt, 'استئناف الاشتراك');
r = await req('POST', `/admin/api/users/${mid}/subscription`, { cookie: owner, body: { action: 'end' } });
ok(r.status === 200 && (await endOf()).endsAt <= Date.now(), 'إنهاء الاشتراك');
r = await req('POST', `/admin/api/users/${mid}/subscription`, { cookie: owner, body: { plan: '3m' } });
ok(r.status === 200 && (await endOf()).endsAt > Date.now() + 80 * 86400000, 'تجديد بباقة 3 أشهر');
r = await req('GET', `/coach/members/${mid}/events`, { token: (await req('POST', '/auth/coach', { body: { password: process.env.COACH_PASSWORD || 'coach-test-pass' } })).data.token });
ok(JSON.stringify(r.data).includes('من اللوحة'), 'سجل المشترك يبين إن العملية من اللوحة');
r = await req('POST', `/admin/api/users/${mid}/invite`, { cookie: owner });
ok(r.status === 201 && r.data.code, 'كود دخول جديد من اللوحة');

console.log('الوصول المبكر');
await req('PUT', '/admin/api/features', { cookie: owner, body: { progress: { hidden: true } } });
r = await req('GET', '/app/config', { token: mt });
ok(r.data.features.progress && r.data.features.progress.on === false, 'الميزة مخفية عن الكل');
r = await req('POST', '/admin/api/features/progress/early', { cookie: owner, body: { userId: mid } });
ok(r.status === 200 && r.data.items.progress.earlyUsers.some((u) => u.id === mid), 'إضافة حساب للوصول المبكر', r.data.items && r.data.items.progress);
r = await req('GET', '/app/config', { token: mt });
ok(r.data.features.progress.on === true && r.data.features.progress.early, 'الحساب المختار يشوف الميزة');
r = await req('DELETE', `/admin/api/features/progress/early/${mid}`, { cookie: owner });
r = await req('GET', '/app/config', { token: mt });
ok(r.data.features.progress.on === false, 'شيل الوصول المبكر يرجّعها مخفية');
await req('PUT', '/admin/api/features', { cookie: owner, body: { progress: { hidden: false } } });

console.log('الإشعارات اليدوية');
r = await req('POST', '/admin/api/pushes', { cookie: owner, body: { title: '', body: 'x', audience: 'all' } });
ok(r.status === 400, 'بدون عنوان ينرفض');
r = await req('POST', '/admin/api/pushes', { cookie: owner, body: { title: 'هلا', body: 'x', audience: 'all', route: 'https://evil.example' } });
ok(r.status === 400, 'رابط خارجي ما ينقبل كصفحة');
r = await req('POST', '/admin/api/pushes/preview', { cookie: owner, body: { audience: 'active' } });
ok(r.status === 200 && r.data.recipients >= 1, 'معاينة عدد المستلمين', r.data);
r = await req('POST', '/admin/api/pushes', { cookie: owner, body: { title: 'تحدي ديسمبر', body: 'ابدأ اليوم', audience: 'active', route: '/journey' } });
ok(r.status === 201 && r.data.status === 'sent' && r.data.recipients >= 1, 'إشعار فوري للمشتركين الفعّالين', r.data);
r = await req('POST', '/admin/api/pushes', { cookie: owner, body: { title: 'تذكير', body: 'لا تنسى تمرينك', audience: 'user', userId: mid, sendAt: Date.now() + 61000 } });
ok(r.status === 201 && r.data.status === 'scheduled', 'إشعار مجدول لشخص', r.data);
const sched = r.data.id;
r = await req('POST', '/admin/api/pushes', { cookie: owner, body: { title: 'يتلغى', body: 'x', audience: 'members', sendAt: Date.now() + 3600000 } });
r = await req('DELETE', `/admin/api/pushes/${r.data.id}`, { cookie: owner });
ok(r.status === 200, 'إلغاء إشعار مجدول');
r = await req('POST', '/admin/api/pushes', { cookie: viewer, body: { title: 'x', body: 'x', audience: 'all' } });
ok(r.status === 403, 'الإرسال يحتاج صلاحية الإشعارات');
console.log('  (ننتظر دقيقة حتى يوصل وقت الإشعار المجدول)');
await sleep(62000);
await fetch(API + '/__scheduled?cron=*/15+*+*+*+*');
await sleep(1500);
r = await req('GET', '/admin/api/pushes', { cookie: owner });
const s1 = r.data.items.find((x) => x.id === sched);
ok(s1 && s1.status === 'sent' && s1.recipients === 1, 'المهام المجدولة ترسل الإشعار بوقته', s1);
ok(r.data.items.some((x) => x.status === 'cancelled'), 'الملغي يبقى بالقائمة كملغي');

console.log('شاشة المراقبة');
r = await req('GET', '/admin/api/monitor', { cookie: owner });
ok(r.status === 200 && r.data.counts && Array.isArray(r.data.risk) && Array.isArray(r.data.subAttention) && r.data.queues, 'شاشة المراقبة ترجع كل الأقسام', Object.keys(r.data));
r = await req('GET', '/admin/api/monitor', { cookie: viewer });
ok(r.status === 403, 'المراقبة تحتاج صلاحيتها');
r = await req('POST', '/admin/api/monitor/followup', { cookie: owner, body: { memberId: mid, note: 'اتصل بيها' } });
ok(r.status === 200 && r.data.followup.by, 'فتح حالة متابعة');
r = await req('GET', '/coach/reminders', { token: (await req('POST', '/auth/coach', { body: { password: process.env.COACH_PASSWORD || 'coach-test-pass' } })).data.token });
ok(JSON.stringify(r.data).includes('اتصل بيها'), 'حالة المتابعة توصل للمدرب كتذكير');

console.log('الأجهزة والجلسات');
r = await req('POST', '/admin/api/users/' + mid + '/invite', { cookie: owner });
const t2 = (await req('POST', '/auth/redeem', { body: { code: r.data.code, device: 'iPhone 16 Pro Max' }, headers: { 'x-app-platform': 'ios', 'x-app-version': '2.0.0' } })).data.token;
r = await req('GET', '/me/sessions', { token: t2 });
ok(r.status === 200 && r.data.items.length >= 2 && r.data.items.filter((x) => x.current).length === 1, 'المشترك يشوف أجهزته والحالي معلّم', r.data);
const cur = r.data.items.find((x) => x.current), other = r.data.items.find((x) => !x.current);
ok(cur.platform === 'ios' && cur.device === 'iPhone 16 Pro Max', 'الجهاز ونوعه منسجلين', cur);
r = await req('DELETE', '/me/sessions/' + cur.id, { token: t2 });
ok(r.status === 400, 'ما يكدر ينهي جلسته الحالية من هنا');
r = await req('DELETE', '/me/sessions/' + other.id, { token: t2 });
ok(r.status === 200 && !r.data.items.some((x) => x.id === other.id), 'إنهاء جهاز ثاني');
r = await req('GET', '/me', { token: mt });
ok(r.status === 401, 'الجهاز المنتهي يطلع من الحساب');
r = await req('GET', `/admin/api/users/${mid}`, { cookie: owner });
ok(r.data.sessions && r.data.sessions.length === 1, 'اللوحة تشوف أجهزة المشترك', r.data.sessions);
r = await req('DELETE', `/admin/api/users/${mid}/sessions`, { cookie: owner });
ok(r.status === 200 && r.data.items.length === 0, 'اللوحة تنهي كل أجهزته');
r = await req('GET', '/me', { token: t2 });
ok(r.status === 401, 'بعد إنهاء الكل يطلع من كل الأجهزة');

console.log('حماية المحتوى');
const t3 = (await req('POST', '/auth/redeem', { body: { code: (await req('POST', `/admin/api/users/${mid}/invite`, { cookie: owner })).data.code } })).data.token;
r = await req('GET', '/coach/members', { token: t3 });
ok(r.status === 403, 'المشترك ما يدخل مسارات المدرب');
r = await req('GET', '/media/m/abc123/def456?exp=' + (Date.now() + 3600000) + '&sig=forged');
ok(r.status === 403, 'رابط ملف مزوّر ينرفض');
r = await req('GET', '/admin/api/monitor', { cookie: owner });
ok(r.data.security && r.data.security.some((x) => x.kind === 'forbidden_route' && x.userId === mid) && r.data.security.some((x) => x.kind === 'bad_media_link'), 'المحاولات تنسجل بشاشة المراقبة', r.data.security);
const badBefore = r.data.security.filter((x) => x.kind === 'bad_media_link').length;
r = await req('GET', '/media/m/abc123/def456?exp=1000&sig=old');
ok(r.status === 403, 'الرابط المنتهي ينرفض');
r = await req('GET', '/admin/api/monitor', { cookie: owner });
ok(r.data.security.filter((x) => x.kind === 'bad_media_link').length === badBefore, 'الرابط المنتهي العادي ما ينسجل كمحاولة');

console.log('الحذف النهائي');
r = await req('DELETE', `/admin/api/users/${mid}`, { cookie: viewer });
ok(r.status === 403, 'الحذف للمالك فقط');
r = await req('DELETE', '/admin/api/users/coach', { cookie: owner });
ok(r.status === 404, 'حساب المدرب ما ينحذف من هنا');
r = await req('DELETE', `/admin/api/users/${mid}`, { cookie: owner });
ok(r.status === 200, 'المالك يحذف المشترك');
r = await req('GET', `/admin/api/users/${mid}`, { cookie: owner });
ok(r.status === 404, 'المحذوف ما يبين باللوحة');

console.log(`\nالنتيجة: ${passed} نجح، ${failed} فشل`);
process.exit(failed ? 1 : 0);
