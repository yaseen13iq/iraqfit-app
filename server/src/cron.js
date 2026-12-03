// المهام المجدولة: الرسائل الجماعية، والتذكيرات، وملخص الاشتراكات المنتهية للمدرب
import { COACH_ID, DAY, now, newId, subStatus, pickSub, parseTags, preview, nextWeekly, baghdadParts } from './lib.js';
import { hubPush, sendPush, previewKey } from './notify.js';
import { runDuePushes } from './pushes.js';
import { runDailyEvents } from './events.js';

export async function audienceIds(env, a) {
  const t = now();
  const { results } = await env.DB.prepare(`SELECT id, tags FROM users WHERE role = 'member' AND deleted_at IS NULL AND id != 'review'`).all();
  const all = (await env.DB.prepare('SELECT * FROM subscriptions').all()).results;
  return results.filter((r) => {
    const st = subStatus(pickSub(all.filter((s) => s.user_id === r.id), t), t);
    if (st.state !== 'active') return false;
    if (a.type === 'tags') return parseTags(r.tags).some((tg) => (a.tags || []).includes(tg));
    if (a.type === 'expiring') return st.daysLeft <= 7;
    if (a.type === 'members') return (a.members || []).includes(r.id);
    return true;
  }).map((r) => r.id);
}

async function insertForMembers(env, ids, { kind, body, mediaKey, mediaMeta, broadcastId }) {
  const t = now();
  const pv = preview(kind, body);
  const stmts = [];
  for (const id of ids) {
    stmts.push(env.DB.prepare('INSERT INTO messages (id, member_id, sender_id, kind, body, media_key, media_meta, broadcast_id, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(newId(), id, COACH_ID, kind, body, mediaKey, mediaMeta, broadcastId, t));
    stmts.push(env.DB.prepare(`INSERT INTO conversations (member_id, last_message_at, last_preview, last_sender, coach_read_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(member_id) DO UPDATE SET last_message_at = excluded.last_message_at, last_preview = excluded.last_preview, last_sender = excluded.last_sender, coach_read_at = excluded.coach_read_at`).bind(id, t, pv, COACH_ID, t));
  }
  for (let i = 0; i < stmts.length; i += 100) await env.DB.batch(stmts.slice(i, i + 100));
  return t;
}

export async function sendBroadcast(env, origin, b) {
  let audience = {};
  try { audience = JSON.parse(b.audience); } catch {}
  const ids = await audienceIds(env, audience);
  let meta = null;
  if (b.media_key) {
    const head = await env.MEDIA.head(b.media_key);
    meta = JSON.stringify({ type: head && head.httpMetadata ? head.httpMetadata.contentType : null, size: head ? head.size : null });
  }
  const t = await insertForMembers(env, ids, { kind: b.kind, body: b.body, mediaKey: b.media_key, mediaMeta: meta, broadcastId: b.id });
  const next = b.repeat_weekday !== null && b.repeat_weekday !== undefined ? nextWeekly(b.repeat_weekday, b.repeat_minute, t + 60000) : null;
  await env.DB.prepare('UPDATE broadcasts SET last_sent_at = ?, remind_sent_at = NULL, next_at = ?, active = ? WHERE id = ?').bind(t, next, next ? 1 : (b.remind_after_hours ? 1 : 0), b.id).run();
  if (ids.length) {
    await sendPush(env, ids, { title: 'المدرب', body: b.kind === 'text' ? b.body.slice(0, 180) : preview(b.kind, b.body), tk: { title: ['المدرب'], body: previewKey(b) }, data: { type: 'message' } });
    await hubPush(env, COACH_ID, { type: 'broadcast.sent', id: b.id, count: ids.length });
  }
  return ids.length;
}

// تذكير من لم يرد خلال المدة المحددة بعد الرسالة الجماعية
async function sendReminders(env, b) {
  const { results } = await env.DB.prepare(
    `SELECT m.member_id FROM messages m WHERE m.broadcast_id = ? AND m.created_at = ?
     AND NOT EXISTS (SELECT 1 FROM messages r WHERE r.member_id = m.member_id AND r.sender_id = m.member_id AND r.created_at > m.created_at)`
  ).bind(b.id, b.last_sent_at).all();
  const ids = results.map((r) => r.member_id);
  if (ids.length) {
    await insertForMembers(env, ids, { kind: 'text', body: 'تذكير بالرسالة السابقة من المدرب.', mediaKey: null, mediaMeta: null, broadcastId: b.id });
    await sendPush(env, ids, { title: 'تذكير من المدرب', body: 'المدرب ينتظر ردك على رسالته', tk: { title: ['تذكير من المدرب'], body: ['المدرب ينتظر ردك على رسالته'] }, data: { type: 'message' } });
  }
  await env.DB.prepare('UPDATE broadcasts SET remind_sent_at = ?, active = ? WHERE id = ?').bind(now(), b.next_at ? 1 : 0, b.id).run();
  return ids.length;
}

export async function runCron(env, origin = '') {
  const t = now();
  await runDuePushes(env).catch(() => {});
  await runDailyEvents(env).catch(() => {});
  const due = (await env.DB.prepare('SELECT * FROM broadcasts WHERE active = 1 AND next_at IS NOT NULL AND next_at <= ? LIMIT 10').bind(t).all()).results;
  for (const b of due) await sendBroadcast(env, origin, b);
  const remind = (await env.DB.prepare(
    `SELECT * FROM broadcasts WHERE remind_after_hours IS NOT NULL AND last_sent_at IS NOT NULL AND remind_sent_at IS NULL AND last_sent_at + remind_after_hours * 3600000 <= ? LIMIT 10`
  ).bind(t).all()).results;
  for (const b of remind) await sendReminders(env, b);

  // ملخص صباحي للمدرب الساعة 9 بتوقيت بغداد: الاشتراكات اللي تنتهي خلال 3 أيام
  const { hour, minute } = baghdadParts(t);
  if (hour === 9 && minute < 15) {
    const rows = (await env.DB.prepare(
      `SELECT count(DISTINCT s.user_id) AS n FROM subscriptions s JOIN users u ON u.id = s.user_id
       WHERE u.deleted_at IS NULL AND s.paused_at IS NULL AND s.ends_at > ? AND s.ends_at <= ?
       AND s.id = (SELECT id FROM subscriptions WHERE user_id = s.user_id ORDER BY ends_at DESC LIMIT 1)`
    ).bind(t, t + 3 * DAY).first());
    if (rows && rows.n) await sendPush(env, [COACH_ID], { title: 'اشتراكات قريبة من الانتهاء', body: `${rows.n} مشترك تنتهي اشتراكاتهم خلال 3 أيام`, tk: { title: ['اشتراكات قريبة من الانتهاء'], body: ['{0} مشترك تنتهي اشتراكاتهم خلال 3 أيام', rows.n] }, data: { type: 'expiring' } });
  }
  // تنظيف رفعات الفيديو المتروكة (أقدم من يومين)
  const stale = (await env.DB.prepare('SELECT * FROM uploads WHERE created_at < ? LIMIT 20').bind(t - 2 * DAY).all()).results;
  for (const up of stale) {
    try {
      if (up.done_size != null) await env.MEDIA.delete(up.key);
      else await env.MEDIA.resumeMultipartUpload(up.key, up.upload_id).abort();
    } catch {}
    await env.DB.prepare('DELETE FROM uploads WHERE id = ?').bind(up.id).run();
  }
  // تنظيف سجل المحاولات القديم
  await env.DB.prepare('DELETE FROM attempts WHERE window_start < ?').bind(t - DAY).run();
  return { due: due.length, remind: remind.length };
}
