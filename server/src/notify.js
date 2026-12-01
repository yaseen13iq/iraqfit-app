// الإشعارات: لحظياً عبر WebSocket، وللأجهزة عبر خدمة إشعارات Expo
import { COACH_ID } from './lib.js';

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
export async function sendPush(env, userIds, { title, body, data = {}, sound = 'default', channelId = 'messages', priority = 'high', ttl } = {}) {
  const ids = [...new Set(userIds)].filter(Boolean);
  if (!ids.length) return 0;
  const placeholders = ids.map(() => '?').join(',');
  const { results } = await env.DB.prepare(`SELECT token FROM push_tokens WHERE user_id IN (${placeholders})`).bind(...ids).all();
  const tokens = results.map((r) => r.token).filter((t) => /^(Expo|Exponent)PushToken\[.+\]$/.test(t));
  if (!tokens.length) return 0;
  const messages = tokens.map((to) => ({ to, title, body, data, sound, channelId, priority, ...(ttl ? { ttl } : {}) }));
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
export async function notifyMessage(env, msg, memberName) {
  const toMember = msg.fromCoach;
  const { _preview, ...clean } = msg;
  const event = { type: 'message', message: clean };
  await Promise.all([hubPush(env, msg.memberId, event), hubPush(env, COACH_ID, event)]);
  const body = msg.kind === 'text' ? msg.body.slice(0, 180) : msg._preview;
  if (toMember) await sendPush(env, [msg.memberId], { title: 'المدرب', body, data: { type: 'message', memberId: msg.memberId } });
  else {
    // المحادثة المكتومة عند المدرب ما يوصل إشعارها
    const conv = await env.DB.prepare('SELECT coach_muted_until FROM conversations WHERE member_id = ?').bind(msg.memberId).first().catch(() => null);
    const mu = conv && conv.coach_muted_until;
    if (mu && (mu === -1 || mu > Date.now())) return;
    await sendPush(env, [COACH_ID], { title: memberName || 'مشترك', body, data: { type: 'message', memberId: msg.memberId } });
  }
}
