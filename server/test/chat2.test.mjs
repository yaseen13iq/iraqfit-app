// اختبار إضافات المحادثة: الحذف النهائي، التفاعل، الخصوصية، اتصال المشترك، وإعدادات المحادثة عند المدرب
const API = process.env.API || 'http://localhost:8788';
const PASS = process.env.COACH_PASSWORD || 'coach-test-pass';
let failed = 0, passed = 0;
const ok = (cond, name, extra) => { if (cond) { passed++; console.log('  ✓', name); } else { failed++; console.log('  ✗', name, extra !== undefined ? JSON.stringify(extra).slice(0, 300) : ''); } };
async function req(method, path, { token, body, raw } = {}) {
  const headers = {};
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (raw) headers['content-type'] = 'application/octet-stream';
  const res = await fetch(API + path, { method, headers, body: raw || (body !== undefined ? JSON.stringify(body) : undefined) });
  const ct = res.headers.get('content-type') || '';
  return { status: res.status, data: ct.includes('json') ? await res.json() : null };
}
function wsConnect(token) {
  const ws = new WebSocket(API.replace('http', 'ws') + '/ws?token=' + encodeURIComponent(token));
  const events = [];
  ws.onmessage = (e) => events.push(JSON.parse(e.data));
  return new Promise((resolve, reject) => { ws.onopen = () => resolve({ ws, events }); ws.onerror = reject; setTimeout(() => reject(new Error('ws timeout')), 5000); });
}
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const waitFor = async (fn, ms = 3000) => { const t = Date.now(); while (Date.now() - t < ms) { if (fn()) return true; await wait(50); } return false; };

let r = await req('POST', '/auth/coach', { body: { password: PASS } });
const coach = r.data.token;
r = await req('POST', '/coach/members', { token: coach, body: { name: 'سارة تجربة', plan: '3m' } });
const sid = r.data.member.id;
r = await req('POST', '/auth/redeem', { body: { code: r.data.invite.code } });
const sara = r.data.token;
const cws = await wsConnect(coach);
const mws = await wsConnect(sara);

console.log('الحذف من الطرفين');
r = await req('POST', '/messages', { token: sara, body: { body: 'أول رسالة' } });
const m1 = r.data.id;
r = await req('POST', '/messages', { token: sara, body: { body: 'رسالة غلط' } });
const m2 = r.data.id;
r = await req('DELETE', `/messages/${m2}`, { token: sara });
ok(r.status === 200, 'حذف الرسالة');
r = await req('GET', `/coach/members/${sid}/messages`, { token: coach });
ok(!r.data.messages.some((m) => m.id === m2) && r.data.messages.some((m) => m.id === m1), 'المحذوفة ما تطلع عند المدرب نهائياً', r.data.messages.map((m) => m.id));
r = await req('GET', '/messages', { token: sara });
ok(!r.data.messages.some((m) => m.id === m2), 'ولا عند المشترك');
r = await req('GET', '/coach/inbox', { token: coach });
const row = r.data.items.find((i) => i.id === sid);
ok(row && row.preview === 'أول رسالة', 'آخر رسالة بالصندوق ترجع للي قبلها', row);
ok(await waitFor(() => cws.events.some((e) => e.type === 'message.deleted' && e.id === m2)), 'الحذف يوصل لحظياً');

console.log('التفاعل');
r = await req('POST', `/coach/messages/${m1}/react`, { token: coach, body: { emoji: '❤️' } });
ok(r.status === 200 && r.data.reactions && r.data.reactions.coach === '❤️', 'المدرب يتفاعل', r.data);
ok(await waitFor(() => mws.events.some((e) => e.type === 'message.updated' && e.message.id === m1 && e.message.reactions?.coach === '❤️')), 'التفاعل يوصل للمشترك');
r = await req('POST', `/messages/${m1}/react`, { token: sara, body: { emoji: '👍' } });
ok(r.data.reactions.member === '👍' && r.data.reactions.coach === '❤️', 'المشترك يتفاعل وتبقى تفاعلات الاثنين', r.data.reactions);
r = await req('POST', `/coach/messages/${m1}/react`, { token: coach, body: { emoji: null } });
ok(!r.data.reactions.coach && r.data.reactions.member === '👍', 'إلغاء التفاعل');

console.log('الخصوصية');
r = await req('GET', '/me', { token: sara });
ok(r.data.privacy && r.data.privacy.readReceipts === true && r.data.permissions && r.data.permissions.canCall === true, 'الخصوصية والصلاحيات بالملف', r.data.privacy);
r = await req('POST', '/coach/members/' + sid + '/read', { token: coach });
r = await req('GET', '/messages', { token: sara });
ok(r.data.coachReadAt > 0 && r.data.receipts === true, 'إشعار القراءة يظهر وهو مفعّل');
r = await req('PATCH', '/me/privacy', { token: sara, body: { readReceipts: false, lastSeen: false } });
ok(r.data.readReceipts === false && r.data.online === true, 'المشترك يطفي إشعار القراءة وآخر ظهور');
r = await req('GET', '/messages', { token: sara });
ok(r.data.coachReadAt === 0 && r.data.receipts === false, 'إشعار القراءة ما يظهر لما أحد يطفيه', r.data.coachReadAt);
r = await req('GET', `/coach/members/${sid}/messages`, { token: coach });
ok(r.data.memberReadAt === 0, 'وعند المدرب هم ما يظهر');
r = await req('GET', `/coach/members/${sid}/presence`, { token: coach });
ok(r.data.online === true && r.data.lastSeen === null, 'متصل يظهر، وآخر ظهور مخفي', r.data);
r = await req('GET', '/presence', { token: sara });
ok(r.data.online === true && r.data.lastSeen === null, 'لما المشترك يخفي آخر ظهوره ما يشوف آخر ظهور غيره', r.data);
await req('PATCH', '/me/privacy', { token: sara, body: { readReceipts: true, lastSeen: true } });
r = await req('PATCH', '/me/prefs', { token: sara, body: { quickReaction: '🔥' } });
ok(r.data.quickReaction === '🔥', 'تفاعل الضغطتين يتغير');

console.log('اتصال المشترك');
r = await req('POST', '/calls', { token: sara, body: { kind: 'video' } });
ok(r.status === 201 && r.data.caller === 'member' && r.data.status === 'ringing', 'المشترك يتصل مباشرة', r.data);
const call = r.data.id;
ok(await waitFor(() => cws.events.some((e) => e.type === 'call.incoming' && e.call.id === call && e.call.memberName === 'سارة تجربة')), 'المدرب يوصله الاتصال');
r = await req('POST', `/calls/${call}/answer`, { token: sara });
ok(r.status === 409, 'المتصل ما يقدر يرد على نفسه');
r = await req('POST', `/calls/${call}/answer`, { token: coach });
ok(r.status === 200 && r.data.status === 'answered', 'المدرب يرد', r.data);
await wait(200);
r = await req('POST', `/calls/${call}/end`, { token: sara });
ok(r.data.status === 'ended', 'إنهاء المكالمة');
r = await req('GET', '/messages', { token: sara });
const cm = r.data.messages.filter((m) => m.kind === 'call').pop();
ok(cm && cm.fromCoach === false && cm.media.caller === 'member', 'سجل المكالمة باسم المشترك', cm);
r = await req('POST', '/calls', { token: sara, body: { kind: 'audio' } });
const call2 = r.data.id;
r = await req('POST', `/calls/${call2}/decline`, { token: sara });
ok(r.data.status === 'cancelled', 'المشترك يلغي قبل الرد');

console.log('منع الاتصال');
r = await req('PATCH', `/coach/members/${sid}/conversation`, { token: coach, body: { callsBlocked: true } });
ok(r.data.callsBlocked === true, 'المدرب يمنع مشترك من الاتصال');
ok(await waitFor(() => mws.events.some((e) => e.type === 'permissions')), 'المشترك يوصله تحديث الصلاحيات');
r = await req('POST', '/calls', { token: sara, body: { kind: 'audio' } });
ok(r.status === 403 && r.data.error === 'calls_off', 'الاتصال ممنوع عليه', r.data);
await req('PATCH', `/coach/members/${sid}/conversation`, { token: coach, body: { callsBlocked: false } });
r = await req('GET', '/coach/settings', { token: coach });
ok(r.data.memberCalls === 'on' && r.data.saveMedia === true, 'الإعدادات الافتراضية: الاتصال والحفظ مفعّلة');
r = await req('PUT', '/coach/settings', { token: coach, body: { memberCalls: 'off', saveMedia: false } });
ok(r.data.memberCalls === 'off' && r.data.saveMedia === false, 'المدرب يقفل الاتصال والحفظ للكل');
r = await req('GET', '/me', { token: sara });
ok(r.data.permissions.canCall === false && r.data.permissions.canSaveMedia === false, 'صلاحيات المشترك تتغير');
r = await req('POST', '/calls', { token: sara, body: { kind: 'audio' } });
ok(r.status === 403, 'ما يقدر يتصل والاتصال مقفول للكل');
await req('PUT', '/coach/settings', { token: coach, body: { memberCalls: 'on', saveMedia: true } });
r = await req('PATCH', `/coach/members/${sid}/conversation`, { token: coach, body: { saveMedia: false } });
r = await req('GET', '/me', { token: sara });
ok(r.data.permissions.canSaveMedia === false && r.data.permissions.canCall === true, 'قفل الحفظ لمحادثة وحدة');

console.log('التثبيت والكتم والمسح');
r = await req('PATCH', `/coach/members/${sid}/conversation`, { token: coach, body: { pinned: true, mutedUntil: -1 } });
ok(r.data.pinned && r.data.mutedUntil === -1, 'تثبيت وكتم للأبد');
r = await req('GET', '/coach/inbox', { token: coach });
ok(r.data.items[0].id === sid && r.data.items[0].pinned && r.data.items[0].muted, 'المثبتة أول وحدة بالصندوق', r.data.items[0]);
r = await req('PATCH', `/coach/members/${sid}/conversation`, { token: coach, body: { mutedUntil: Date.now() + 3600000 } });
ok(r.data.mutedUntil > Date.now(), 'كتم لساعة');
r = await req('PATCH', `/coach/members/${sid}/conversation`, { token: coach, body: { mutedUntil: null, pinned: false } });
ok(r.data.mutedUntil === null && !r.data.pinned, 'إلغاء الكتم والتثبيت');
r = await req('DELETE', `/coach/members/${sid}/conversation`, { token: coach });
ok(r.status === 200, 'المدرب يمسح المحادثة من عنده');
r = await req('GET', `/coach/members/${sid}/messages`, { token: coach });
ok(r.data.messages.length === 0, 'المحادثة فارغة عند المدرب', r.data.messages.length);
r = await req('GET', '/messages', { token: sara });
ok(r.data.messages.length > 0, 'وتبقى عند المشترك');
r = await req('GET', '/coach/inbox', { token: coach });
ok(r.data.items.find((i) => i.id === sid).preview === null, 'الصندوق بدون آخر رسالة');
await req('POST', '/messages', { token: sara, body: { body: 'رسالة جديدة بعد المسح' } });
r = await req('GET', `/coach/members/${sid}/messages`, { token: coach });
ok(r.data.messages.length === 1 && r.data.messages[0].body === 'رسالة جديدة بعد المسح', 'الرسائل الجديدة تظهر عادي');

console.log('خصوصية متصل الآن');
r = await req('GET', '/me', { token: sara });
ok(r.data.coach.online === true, 'المشترك يشوف المدرب متصل', r.data.coach);
await req('PATCH', '/me/privacy', { token: coach, body: { online: false } });
r = await req('GET', '/me', { token: sara });
ok(r.data.coach.online === false, 'المدرب خفى «متصل الآن» فما يبين', r.data.coach);
r = await req('GET', `/coach/members/${sid}`, { token: coach });
ok(r.data.online === false, 'واللي خفاها ما يشوف الطرف الثاني متصل', r.data.online);
await req('PATCH', '/me/privacy', { token: coach, body: { online: true } });

console.log('رفع الفيديو قبل حفظ التمرين');
const vid = new Uint8Array(12 * 1024 * 1024).fill(7);
r = await req('POST', '/coach/uploads', { token: coach, body: { contentType: 'video/mp4', size: vid.length } });
ok(r.status === 201 && r.data.parts === 2, 'بدء الرفع', r.data);
let up = r.data.id;
// الأجزاء بنفس الوقت (مثل التطبيق)
let parts = await Promise.all([
  req('PUT', `/coach/uploads/${up}/2`, { token: coach, raw: vid.slice(10 * 1024 * 1024) }),
  req('PUT', `/coach/uploads/${up}/1`, { token: coach, raw: vid.slice(0, 10 * 1024 * 1024) })
]);
ok(parts.every((p) => p.status === 200), 'رفع جزئين بالتوازي');
r = await req('POST', `/coach/uploads/${up}/complete`, { token: coach, body: { parts: parts.map((p) => p.data) } });
ok(r.status === 200 && r.data.uploadId === up && r.data.size === vid.length, 'إكمال الرفع بدون تمرين', r.data);
r = await req('POST', '/coach/exercises', { token: coach, body: { name: 'سكوات تجربة', muscle: 'أرجل', uploadId: up } });
ok(r.status === 201 && r.data.hasVideo && r.data.videoSize === vid.length && r.data.videoUrl, 'حفظ التمرين يربط الفيديو المرفوع', r.data);
const exId = r.data.id;
r = await req('GET', r.data.videoUrl.replace(/^https?:\/\/[^/]+/, ''));
ok(r.status === 200, 'الفيديو يشتغل من الرابط');

r = await req('POST', '/coach/uploads', { token: coach, body: { contentType: 'video/mp4', size: 1000 } });
up = r.data.id;
parts = [await req('PUT', `/coach/uploads/${up}/1`, { token: coach, raw: new Uint8Array(1000) })];
await req('POST', `/coach/uploads/${up}/complete`, { token: coach, body: { parts: parts.map((p) => p.data) } });
r = await req('DELETE', `/coach/uploads/${up}`, { token: coach });
ok(r.status === 200, 'إزالة فيديو مرفوع ما انحفظ');
r = await req('PATCH', `/coach/exercises/${exId}`, { token: coach, body: { uploadId: up } });
ok(r.data.videoSize === vid.length, 'الفيديو المحذوف ما ينربط', r.data.videoSize);

r = await req('POST', '/coach/uploads', { token: coach, body: { contentType: 'video/mp4', size: 1000 } });
up = r.data.id;
r = await req('DELETE', `/coach/uploads/${up}`, { token: coach });
ok(r.status === 200, 'إلغاء رفع بالنص');

console.log('اللغة والمتابعة');
r = await req('PATCH', '/me/prefs', { token: sara, body: { lang: 'ckb' } });
ok(r.data.lang === 'ckb', 'حفظ لغة المشترك للإشعارات', r.data);
r = await req('PATCH', '/me/prefs', { token: sara, body: { lang: 'xx' } });
ok(r.data.lang === 'ckb', 'لغة غير مدعومة ما تنحفظ', r.data);
await req('POST', '/messages', { token: sara, body: { body: 'سؤال للمتابعة' } });
r = await req('GET', '/coach/followup', { token: coach });
const fu = (r.data.sections.needsReply || []).find((x) => x.memberId === sid);
ok(fu && Array.isArray(fu.tk) && fu.tk[0].includes('رس'), 'المتابعة ترجع مفتاح الترجمة', fu);
console.log('الملصقات وصورة البروفايل');
r = await req('POST', '/messages', { token: sara, body: { kind: 'sticker', body: 'champion' } });
ok(r.status === 201 && r.data.kind === 'text' && r.data.media && r.data.media.sticker === 'champion', 'إرسال ملصق', r.data);
const stk = r.data.id;
r = await req('POST', '/messages', { token: sara, body: { kind: 'sticker', body: 'nope-xx' } });
ok(r.status === 400, 'ملصق غير موجود ينرفض', r.status);
r = await req('PATCH', `/messages/${stk}`, { token: sara, body: { body: 'تعديل' } });
ok(r.status >= 400, 'الملصق ما ينعدّل', r.status);
r = await req('GET', '/me/privacy', { token: sara });
ok(r.data.photo === 'everyone', 'صورة البروفايل للكل افتراضياً', r.data);
r = await req('PATCH', '/me/privacy', { token: sara, body: { photo: 'friends' } });
ok(r.data.photo === 'friends' && r.data.online === true, 'تغيير ظهور الصورة للأصدقاء', r.data);
r = await req('PATCH', '/me/privacy', { token: sara, body: { photo: 'strangers' } });
ok(r.status === 400, 'خيار ظهور غير صالح ينرفض', r.status);
const { photoVisible } = await import('../src/privacy.js');
ok(photoVisible({ photo: 'coach' }, { viewerIsCoach: true }) && !photoVisible({ photo: 'coach' }, {}) && photoVisible({ photo: 'friends' }, { isFriend: true }) && !photoVisible({ photo: 'friends' }, {}) && photoVisible({}, {}), 'قواعد ظهور الصورة');
await req('PATCH', '/me/privacy', { token: sara, body: { photo: 'everyone' } });

const { tt } = await import('../src/i18n.js');
ok(tt('en', ['{0} يتصل بك', 'سارة']) === 'سارة is calling you' && tt('ar', ['المدرب']) === 'المدرب' && tt('kmr', ['بعد {0} دقيقة تقريباً', 5]).includes('5'), 'ترجمة الإشعارات');

console.log('وصلت وقُرئت مع الوقت');
// المدرب متصل: رسالة المشترك تصير «وصلت» فوراً ويوصل الخبر للمشترك
mws.events.length = 0;
r = await req('POST', '/messages', { token: sara, body: { body: 'وصلتك؟' } });
const dm = r.data.id;
ok(await waitFor(() => mws.events.some((e) => e.type === 'delivered' && e.by === 'coach')), 'المشترك يعرف إن رسالته وصلت للمدرب');
r = await req('GET', `/messages`, { token: sara });
let mine = r.data.messages.find((x) => x.id === dm);
ok(mine && mine.deliveredAt > 0 && !mine.readAt, 'وقت الوصول محفوظ والرسالة مو مقروءة بعد', mine);
await req('POST', '/coach/members/' + sid + '/read', { token: coach });
r = await req('GET', `/messages`, { token: sara });
mine = r.data.messages.find((x) => x.id === dm);
ok(mine && mine.readAt >= mine.deliveredAt, 'وقت القراءة محفوظ لكل رسالة', mine);
// المشترك مو متصل: رسالة المدرب تبقى «أُرسلت» لحد ما يفتح
mws.ws.close(); await wait(300);
r = await req('POST', `/coach/members/${sid}/messages`, { token: coach, body: { body: 'هلا سارة' } });
const cmid = r.data.id;
r = await req('GET', `/coach/members/${sid}/messages`, { token: coach });
let cmsg = r.data.messages.find((x) => x.id === cmid);
ok(cmsg && !cmsg.deliveredAt, 'المشترك غير متصل: ما وصلت بعد', cmsg);
const mws2 = await wsConnect(sara);
ok(await waitFor(() => cws.events.some((e) => e.type === 'delivered' && e.by === 'member' && e.memberId === sid)), 'أول ما يتصل المشترك يوصل للمدرب إنها وصلت');
r = await req('GET', `/coach/members/${sid}/messages`, { token: coach });
cmsg = r.data.messages.find((x) => x.id === cmid);
ok(cmsg && cmsg.deliveredAt > 0, 'وقت الوصول بعد الاتصال', cmsg);
mws2.ws.close();

console.log('خارج أوقات الرد');
{
  const bh = (Math.floor(Date.now() / 60000) + 180) % 1440; // الدقيقة الحالية بتوقيت بغداد
  // أوقات رد ما تشمل الوقت الحالي: تبدأ بعد ساعتين وتخلص بعد 3 ساعات
  await req('PUT', '/coach/settings', { token: coach, body: { workHours: { enabled: true, from: (bh + 120) % 1440, to: (bh + 180) % 1440, message: 'نرد عليك بعدين' } } });
  r = await req('GET', '/messages', { token: sara });
  ok(r.data.away && r.data.away.from === (bh + 120) % 1440, 'المشترك يعرف إن المدرب خارج أوقات الرد ومتى يرجع', r.data.away);
  await req('PUT', '/coach/settings', { token: coach, body: { workHours: { enabled: true, from: (bh + 1440 - 60) % 1440, to: (bh + 60) % 1440, message: 'نرد عليك بعدين' } } });
  r = await req('GET', '/messages', { token: sara });
  ok(r.data.away === null, 'داخل أوقات الرد ما يطلع شي', r.data.away);
  await req('PUT', '/coach/settings', { token: coach, body: { workHours: { enabled: false } } });
}

console.log('الصوت إلى نص');
{
  const up = await req('POST', '/media', { token: sara, raw: new Uint8Array(2000) });
  const res = await fetch(API + '/media', { method: 'POST', headers: { authorization: 'Bearer ' + sara, 'content-type': 'audio/mp4' }, body: new Uint8Array(3000) });
  const key = (await res.json()).key;
  r = await req('POST', '/messages', { token: sara, body: { kind: 'audio', mediaKey: key, duration: 3 } });
  const aid = r.data.id;
  r = await req('POST', `/messages/${aid}/transcribe`, { token: sara });
  ok(r.status === 503 || r.status === 200, 'بدون ذكاء محلياً: رد واضح بدل خطأ', r.status);
  r = await req('POST', '/messages', { token: sara, body: { body: 'نص عادي' } });
  r = await req('POST', `/messages/${r.data.id}/transcribe`, { token: sara });
  ok(r.status === 400, 'الرسالة النصية ما تتحول', r.status);
}

cws.ws.close(); mws.ws.close();
await wait(300);
r = await req('GET', `/coach/members/${sid}/presence`, { token: coach });
ok(r.data.online === false && r.data.lastSeen > 0, 'آخر ظهور يتسجل بعد الخروج', r.data);
console.log(`\nالنتيجة: ${passed} نجح، ${failed} فشل`);
process.exit(failed ? 1 : 0);
