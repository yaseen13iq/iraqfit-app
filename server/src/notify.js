// الإشعارات: لحظياً عبر WebSocket، وللأجهزة عبر خدمة إشعارات Expo
import { COACH_ID, coachAway, getSetting } from './lib.js';
import { langOf, tt } from './i18n.js';

export async function hubPush(env, userId, event) {
  try {
    const stub = env.HUB.get(env.HUB.idFromName(userId));
    return await stub.push(event);
  } catch {
    return 0;
  }
}

export async function isOnline(env, userId) {
  try { return await env.HUB.get(env.HUB.idFromName(userId)).online(); } catch { return false; }
}

// يرسل إشعاراً لمجموعة مستخدمين بطلب واحد أو أكثر (100 إشعار لكل طلب)
// tk: { title, body } مفاتيح للترجمة حسب لغة كل مستخدم (اختياري)
export async function sendPush(env, userIds, { title, body, tk, data = {}, sound = 'default', channelId = 'messages', priority = 'high', ttl } = {}) {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return 0;
  const placeholders = ids.map(() => '?').join(',');
  const { results } = await env.DB.prepare(`SELECT p.token, u.prefs FROM push_tokens p LEFT JOIN users u ON u.id = p.user_id WHERE p.user_id IN (${placeholders})`).bind(...ids).all();
  const rows = results.filter((r) => /^(Expo|Exponent)PushToken\[.+\]$/.test(r.token));
  if (!rows.length) return 0;
  const messages = rows.map((r) => {
    const lang = langOf(r.prefs);
    const cap = (x) => (lang === 'en' && typeof x === 'string' ? x.charAt(0).toUpperCase() + x.slice(1) : x);
    return { to: r.token, title: tk && tk.title ? cap(tt(lang, tk.title)) : title, body: tk && tk.body ? cap(tt(lang, tk.body)) : body, data, sound, channelId, priority, ...(ttl ? { ttl } : {}) };
  });
  const headers = { 'content-type': 'application/json', accept: 'application/json' };
  if (env.EXPO_ACCESS_TOKEN) headers.authorization = `Bearer ${env.EXPO_ACCESS_TOKEN}`;
  let sent = 0;
  for (let i = 0; i < messages.length; i += 100) {
    const batch = messages.slice(i, i + 100);
    try {
      const res = await fetch('https://exp.host/--/api/v2/push/send', { method: 'POST', headers, body: JSON.stringify(batch) });
      const out = await res.json().catch(() => null);
      const tickets = out && Array.isArray(out.data) ? out.data : [];
      const dead = [];
      tickets.forEach((t, j) => {
        if (t.status === 'ok') sent++;
        else if (t.details && t.details.error === 'DeviceNotRegistered') dead.push(batch[j].to);
      });
      if (dead.length) await env.DB.prepare(`DELETE FROM push_tokens WHERE token IN (${dead.map(() => '?').join(',')})`).bind(...dead).run();
    } catch {}
  }
  return sent;
}

// إشعار رسالة جديدة للطرف الثاني
// وصلت: لما يكون جهاز المستلم متصل، أو يفتح التطبيق، نعلّم رسائله الواصلة ونخبر المرسل
// toCoach = الرسائل اللي أرسلها المشترك ووصلت للمدرب
export async function markDelivered(env, memberId, toCoach, at = Date.now()) {
  const sender = toCoach ? memberId : COACH_ID;
  const r = await env.DB.prepare('UPDATE messages SET delivered_at = ? WHERE member_id = ? AND sender_id = ? AND delivered_at IS NULL AND deleted_at IS NULL')
    .bind(at, memberId, sender).run().catch(() => null);
  if (r && r.meta && r.meta.changes) await hubPush(env, toCoach ? memberId : COACH_ID, { type: 'delivered', memberId, by: toCoach ? 'coach' : 'member', at });
}

// قُرئت: نحفظ وقت القراءة لكل رسالة (أول مرة تنقرأ بس)
export async function markRead(env, memberId, byCoach, at = Date.now()) {
  const sender = byCoach ? memberId : COACH_ID;
  await env.DB.prepare('UPDATE messages SET read_at = ?, delivered_at = COALESCE(delivered_at, ?) WHERE member_id = ? AND sender_id = ? AND read_at IS NULL AND deleted_at IS NULL AND created_at <= ?')
    .bind(at, at, memberId, sender, at).run().catch(() => null);
}

export async function notifyMessage(env, msg, memberName) {
  const toMember = msg.fromCoach;
  const { _preview, ...clean } = msg;
  const event = { type: 'message', message: clean };
  const [toM, toC] = await Promise.all([hubPush(env, msg.memberId, event), hubPush(env, COACH_ID, event)]);
  // جهاز المستلم متصل هسه = وصلت
  if ((toMember ? toM : toC) > 0) await markDelivered(env, msg.memberId, !toMember);
  const body = msg.kind === 'text' ? msg.body.slice(0, 180) : msg._preview;
  const bodyK = previewKey(msg);
  if (toMember) await sendPush(env, [msg.memberId], { title: 'المدرب', body, tk: { title: ['المدرب'], body: bodyK }, data: { type: 'message', memberId: msg.memberId } });
  else {
    // المحادثة المكتومة عند المدرب ما يوصل إشعارها
    const conv = await env.DB.prepare('SELECT coach_muted_until FROM conversations WHERE member_id = ?').bind(msg.memberId).first().catch(() => null);
    const mu = conv && conv.coach_muted_until;
    if (mu && (mu === -1 || mu > Date.now())) return;
    // لا تزعجني: خارج أوقات الرد ما يرن تلفون المدرب، والرسالة توصله بالتطبيق عادي
    const app = await getSetting(env, 'app', null).catch(() => null);
    if (app && coachAway(app.workHours)) return;
    await sendPush(env, [COACH_ID], { title: memberName || 'مشترك', body, tk: memberName ? { body: bodyK } : { title: ['مشترك'], body: bodyK }, data: { type: 'message', memberId: msg.memberId } });
  }
}

// نص الإشعار لأنواع الرسائل (يتترجم حسب لغة المستلم)
export function previewKey(m) {
  const b = (m.body || '').slice(0, 60);
  switch (m.kind) {
    case 'text': return [(m.body || '').slice(0, 180)];
    case 'file': return b ? ['ملف: {0}', b] : ['ملف'];
    case 'exercise': return b ? ['تمرين: {0}', b] : ['تمرين'];
    case 'image': return ['صورة'];
    case 'video': return ['فيديو'];
    case 'audio': return ['رسالة صوتية'];
    case 'call': return ['مكالمة'];
    case 'location': return ['الموقع'];
    case 'survey': return ['استبيان'];
    case 'checkin': return ['تسجيل الوزن والقياسات'];
    default: return [m._preview || b];
  }
}
