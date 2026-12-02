// يجهّز بيانات الاختبار على الخادم المحلي: مشترك بكود دعوة، ورسائل وصور من المدرب
import { readFileSync } from 'node:fs';
const API = process.env.API || 'http://127.0.0.1:8788';
const COACH = process.env.COACH_PASSWORD || 'coach-test-pass';
async function call(m, p, t, b, raw) {
  const h = raw ? { 'content-type': raw.type } : { 'content-type': 'application/json' };
  if (t) h.authorization = 'Bearer ' + t;
  const r = await fetch(API + p, { method: m, headers: h, body: raw ? raw.body : b ? JSON.stringify(b) : undefined });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${m} ${p} ${r.status} ${JSON.stringify(j)}`);
  return j;
}
const coach = (await call('POST', '/auth/coach', null, { password: COACH })).token;
const m = await call('POST', '/coach/members', coach, { name: 'أحمد عبدالله', plan: '3m' });
const mid = m.member.id;
// رسائل من المدرب للمحادثة
const say = (body) => call('POST', `/coach/members/${mid}/messages`, coach, { kind: 'text', body });
for (const b of ['أهلاً أحمد، هذا برنامجك للأسبوع الأول', 'التزم بالماء 3 لتر يومياً', 'ابعث صورة الميزان كل جمعة']) { try { await say(b); } catch (e) { console.error('msg', e.message); } }
// مشترك ثاني للدخول بالكود
const m2 = await call('POST', '/coach/members', coach, { name: 'زينب علي', plan: '3m' });
console.log(`CODE=${m2.invite.code}`);
console.log(`CODE1=${m.invite.code}`);
