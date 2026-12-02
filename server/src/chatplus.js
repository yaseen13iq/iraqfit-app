// إضافات المحادثة: التفاعلات، الخصوصية والظهور، اتصال المشترك، وإعدادات المحادثات عند المدرب
import { COACH_ID, now, newId, clip, getSetting, rateLimit, signMedia } from './lib.js';
import { hubPush, isOnline, sendPush } from './notify.js';

const EMOJI_MAX = 16;

export function registerChatPlus(app, coach, d) {
  const { auth, err, msgOut, callOut, finishCall, canMemberWrite, avatarUrl, readPrivacy, memberOr404, DEFAULT_SETTINGS } = d;

  // ---------- التفاعل على الرسائل (لكل طرف تفاعل واحد) ----------
  async function react(c, msg, side) {
    const b = await c.req.json().catch(() => ({}));
    const emoji = b.emoji ? clip(String(b.emoji), EMOJI_MAX) : null;
    let r = {};
    try { r = JSON.parse(msg.reactions || '{}'); } catch {}
    if (emoji) r[side] = emoji; else delete r[side];
    await c.env.DB.prepare('UPDATE messages SET reactions = ? WHERE id = ?').bind(JSON.stringify(r), msg.id).run();
    const out = await msgOut(c, { ...msg, reactions: JSON.stringify(r) });
    const ev = { type: 'message.updated', message: out };
    c.executionCtx.waitUntil(Promise.all([hubPush(c.env, msg.member_id, ev), hubPush(c.env, COACH_ID, ev)]));
    return c.json(out);
  }
  app.post('/messages/:mid/react', auth('member'), async (c) => {
    const u = c.get('user');
    const msg = await c.env.DB.prepare('SELECT * FROM messages WHERE id = ? AND member_id = ? AND deleted_at IS NULL').bind(c.req.param('mid'), u.id).first();
    if (!msg) return err(c, 404, 'not_found', 'الرسالة غير موجودة');
    return react(c, msg, 'member');
  });
  coach.post('/messages/:mid/react', async (c) => {
    const msg = await c.env.DB.prepare('SELECT * FROM messages WHERE id = ? AND deleted_at IS NULL').bind(c.req.param('mid')).first();
    if (!msg) return err(c, 404, 'not_found', 'الرسالة غير موجودة');
    return react(c, msg, 'coach');
  });

  // ---------- الخصوصية والتفضيلات (للمدرب والمشترك) ----------
  async function myRow(c) {
    return c.env.DB.prepare('SELECT id, privacy, prefs FROM users WHERE id = ?').bind(c.get('user').id).first();
  }
  app.get('/me/privacy', auth(), async (c) => {
    const r = await myRow(c);
    return c.json(readPrivacy(r && r.privacy));
  });
  app.patch('/me/privacy', auth(), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const cur = readPrivacy((await myRow(c) || {}).privacy);
    for (const k of ['lastSeen', 'online', 'readReceipts']) if (typeof b[k] === 'boolean') cur[k] = b[k];
    if (b.photo !== undefined) {
      if (!['everyone', 'friends', 'coach'].includes(b.photo)) return c.json({ error: 'bad_photo', message: 'خيار غير صالح' }, 400);
      cur.photo = b.photo;
    }
    await c.env.DB.prepare('UPDATE users SET privacy = ? WHERE id = ?').bind(JSON.stringify(cur), c.get('user').id).run();
    return c.json(cur);
  });
  app.get('/me/prefs', auth(), async (c) => {
    const r = await myRow(c);
    let p = {};
    try { p = JSON.parse((r && r.prefs) || '{}'); } catch {}
    return c.json(p);
  });
  app.patch('/me/prefs', auth(), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    let p = {};
    try { p = JSON.parse(((await myRow(c)) || {}).prefs || '{}'); } catch {}
    if (b.quickReaction !== undefined) p.quickReaction = clip(String(b.quickReaction || '❤️'), EMOJI_MAX) || '❤️';
    if (['ar', 'ckb', 'kmr', 'en'].includes(b.lang)) p.lang = b.lang;
    if (Array.isArray(b.reactions)) p.reactions = b.reactions.slice(0, 8).map((e) => clip(String(e), EMOJI_MAX)).filter(Boolean);
    await c.env.DB.prepare('UPDATE users SET prefs = ? WHERE id = ?').bind(JSON.stringify(p), c.get('user').id).run();
    return c.json(p);
  });

  // ---------- ملصقاتي: صور يضيفها المستخدم من الألبوم أو الملفات، مع نص اختياري ----------
  const STK_TYPES = { 'image/png': 1, 'image/webp': 1, 'image/jpeg': 1, 'image/gif': 1 };
  const STK_MAX = 60;
  const originOf = (c) => new URL(c.req.url).origin;
  const readPrefs = async (c) => { try { return JSON.parse(((await myRow(c)) || {}).prefs || '{}') || {}; } catch { return {}; } };
  const savePrefs = (c, p) => c.env.DB.prepare('UPDATE users SET prefs = ? WHERE id = ?').bind(JSON.stringify(p), c.get('user').id).run();
  const stkOut = async (c, x) => ({ id: x.id, url: await signMedia(c.env, originOf(c), x.key, 30 * 86400000), caption: x.caption || '', color: x.color || '#FFFFFF', outline: x.outline !== false, at: x.at });
  app.get('/stickers', auth(), async (c) => {
    const p = await readPrefs(c);
    return c.json({ items: await Promise.all((p.stickers || []).map((x) => stkOut(c, x))) });
  });
  app.post('/stickers', auth(), async (c) => {
    const u = c.get('user');
    const ct = (c.req.header('content-type') || '').split(';')[0].trim().toLowerCase();
    if (!STK_TYPES[ct]) return err(c, 415, 'bad_type', 'الملصق يجب أن يكون صورة PNG أو WEBP أو JPG');
    if (!(await rateLimit(c.env, `stk:${u.id}`, 40, 3600000))) return err(c, 429, 'rate_limited', 'أضفت ملصقات كثيرة، انتظر قليلاً');
    const p = await readPrefs(c);
    const list = p.stickers || [];
    if (list.length >= STK_MAX) return err(c, 409, 'full', `وصلت للحد الأقصى (${STK_MAX} ملصقاً). احذف بعضها أولاً`);
    const id = newId();
    const key = `k/${u.id}/${id}`;
    const obj = await c.env.MEDIA.put(key, c.req.raw.body, { httpMetadata: { contentType: ct } });
    if (!obj || obj.size === 0 || obj.size > 3 * 1024 * 1024) { await c.env.MEDIA.delete(key); return err(c, 413, 'too_large', 'الملصق كبير (الحد الأقصى 3 ميغابايت)'); }
    const x = { id, key, caption: clip(decodeURIComponent(c.req.header('x-caption') || ''), 40), color: /^#[0-9a-fA-F]{6}$/.test(c.req.header('x-color') || '') ? c.req.header('x-color') : '#FFFFFF', outline: c.req.header('x-outline') !== '0', at: now() };
    p.stickers = [x, ...list];
    await savePrefs(c, p);
    return c.json(await stkOut(c, x), 201);
  });
  app.patch('/stickers/:id', auth(), async (c) => {
    const b = await c.req.json().catch(() => ({}));
    const p = await readPrefs(c);
    const x = (p.stickers || []).find((s) => s.id === c.req.param('id'));
    if (!x) return err(c, 404, 'not_found', 'الملصق غير موجود');
    if (b.caption !== undefined) x.caption = clip(b.caption, 40);
    if (/^#[0-9a-fA-F]{6}$/.test(b.color || '')) x.color = b.color;
    if (typeof b.outline === 'boolean') x.outline = b.outline;
    await savePrefs(c, p);
    return c.json(await stkOut(c, x));
  });
  app.delete('/stickers/:id', auth(), async (c) => {
    const p = await readPrefs(c);
    p.stickers = (p.stickers || []).filter((s) => s.id !== c.req.param('id'));
    await savePrefs(c, p);
    return c.json({ ok: true });
  });

  // الظهور: متصل الآن وآخر ظهور، مع احترام خصوصية الطرفين
  async function presenceOf(c, targetId) {
    const rows = (await c.env.DB.prepare('SELECT id, privacy, last_seen_at FROM users WHERE id IN (?, ?)').bind(targetId, c.get('user').id).all()).results;
    const target = rows.find((r) => r.id === targetId);
    const me = rows.find((r) => r.id === c.get('user').id);
    if (!target) return { online: false, lastSeen: null };
    const tp = readPrivacy(target.privacy), mp = readPrivacy(me && me.privacy);
    const online = tp.online && mp.online ? await isOnline(c.env, targetId) : false;
    const lastSeen = tp.lastSeen && mp.lastSeen ? target.last_seen_at || null : null;
    return { online, lastSeen, hidden: !tp.online || !tp.lastSeen };
  }
  app.get('/presence', auth('member'), async (c) => c.json(await presenceOf(c, COACH_ID)));
  coach.get('/members/:id/presence', async (c) => c.json(await presenceOf(c, c.req.param('id'))));

  // ---------- اتصال المشترك بالمدرب ----------
  async function callAllowed(env, memberId) {
    const s = await getSetting(env, 'app', DEFAULT_SETTINGS);
    if (s.memberCalls === 'off') return false;
    const conv = await env.DB.prepare('SELECT calls_blocked FROM conversations WHERE member_id = ?').bind(memberId).first();
    return !(conv && conv.calls_blocked);
  }
  d.callAllowed = callAllowed;
  app.post('/calls', auth('member'), async (c) => {
    const u = c.get('user');
    if (!(await callAllowed(c.env, u.id))) return err(c, 403, 'calls_off', 'الاتصال المباشر متوقف حالياً، ويمكنك طلب موعد مكالمة من المدرب');
    if (!(await canMemberWrite(c.env, u.id))) return err(c, 403, 'subscription_ended', 'انتهى اشتراكك');
    if (!(await rateLimit(c.env, `call:${u.id}`, 20, 3600000))) return err(c, 429, 'rate_limited', 'حاولت الاتصال كثيراً، انتظر قليلاً');
    const b = await c.req.json().catch(() => ({}));
    const kind = b.kind === 'video' ? 'video' : 'audio';
    const { results: open } = await c.env.DB.prepare(`SELECT * FROM calls WHERE status IN ('ringing', 'answered') AND created_at > ?`).bind(now() - 6 * 3600000).all();
    for (const o of open) {
      const st = callOut(o).status;
      if (o.member_id !== u.id && st === 'answered') return err(c, 409, 'busy', 'المدرب في مكالمة أخرى حالياً، حاول بعد قليل');
      if (o.member_id !== u.id && st === 'ringing') return err(c, 409, 'busy', 'المدرب مشغول حالياً، حاول بعد قليل');
      await finishCall(c.env, o, st === 'answered' ? 'ended' : 'missed');
    }
    const t = now();
    const call = { id: newId(), member_id: u.id, caller_id: u.id, caller_role: 'member', kind, status: 'ringing', created_at: t, answered_at: null, ended_at: null };
    await c.env.DB.prepare(`INSERT INTO calls (id, member_id, caller_id, caller_role, kind, status, created_at) VALUES (?, ?, ?, 'member', ?, 'ringing', ?)`).bind(call.id, u.id, u.id, kind, t).run();
    const out = callOut(call);
    const row = await c.env.DB.prepare('SELECT name, avatar_key FROM users WHERE id = ?').bind(u.id).first();
    const incoming = { ...out, memberName: row ? row.name : 'مشترك', avatarUrl: await avatarUrl(c.env, row && row.avatar_key) };
    c.executionCtx.waitUntil(Promise.all([
      hubPush(c.env, COACH_ID, { type: 'call.incoming', call: incoming }),
      sendPush(c.env, [COACH_ID], { title: `${incoming.memberName} يتصل بك`, body: kind === 'video' ? 'مكالمة فيديو · اضغط للرد' : 'مكالمة صوتية · اضغط للرد', tk: { title: ['{0} يتصل بك', incoming.memberName], body: [kind === 'video' ? 'مكالمة فيديو · اضغط للرد' : 'مكالمة صوتية · اضغط للرد'] }, data: { type: 'call', callId: call.id, kind, name: incoming.memberName }, channelId: 'calls', sound: 'default', ttl: 45 })
    ]));
    return c.json(out, 201);
  });

  // ---------- إعدادات المحادثة عند المدرب: تثبيت، كتم، منع الاتصال، حفظ الوسائط، مسح من عنده ----------
  async function convOut(env, memberId) {
    const conv = await env.DB.prepare('SELECT * FROM conversations WHERE member_id = ?').bind(memberId).first();
    const t = now();
    return {
      pinned: !!(conv && conv.coach_pinned_at),
      mutedUntil: conv && conv.coach_muted_until && (conv.coach_muted_until === -1 || conv.coach_muted_until > t) ? conv.coach_muted_until : null,
      callsBlocked: !!(conv && conv.calls_blocked),
      saveMedia: !conv || conv.save_media !== 0
    };
  }
  d.convOut = convOut;
  coach.get('/members/:id/conversation', async (c) => {
    const m = await memberOr404(c);
    return m ? c.json(await convOut(c.env, m.id)) : err(c, 404, 'not_found', 'المشترك غير موجود');
  });
  coach.patch('/members/:id/conversation', async (c) => {
    const m = await memberOr404(c);
    if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
    const b = await c.req.json().catch(() => ({}));
    await c.env.DB.prepare('INSERT OR IGNORE INTO conversations (member_id) VALUES (?)').bind(m.id).run();
    const sets = [], vals = [];
    if (typeof b.pinned === 'boolean') { sets.push('coach_pinned_at = ?'); vals.push(b.pinned ? now() : null); }
    if (b.mutedUntil !== undefined) {
      const v = b.mutedUntil === -1 ? -1 : Number(b.mutedUntil) > now() ? Math.round(Number(b.mutedUntil)) : null;
      sets.push('coach_muted_until = ?'); vals.push(v);
    }
    if (typeof b.callsBlocked === 'boolean') { sets.push('calls_blocked = ?'); vals.push(b.callsBlocked ? 1 : 0); }
    if (typeof b.saveMedia === 'boolean') { sets.push('save_media = ?'); vals.push(b.saveMedia ? 1 : 0); }
    if (sets.length) await c.env.DB.prepare(`UPDATE conversations SET ${sets.join(', ')} WHERE member_id = ?`).bind(...vals, m.id).run();
    const out = await convOut(c.env, m.id);
    if (typeof b.callsBlocked === 'boolean' || typeof b.saveMedia === 'boolean') {
      c.executionCtx.waitUntil(hubPush(c.env, m.id, { type: 'permissions' }));
    }
    return c.json(out);
  });
  // مسح المحادثة من عند المدرب فقط (المشترك تبقى عنده)
  coach.delete('/members/:id/conversation', async (c) => {
    const m = await memberOr404(c);
    if (!m) return err(c, 404, 'not_found', 'المشترك غير موجود');
    const t = now();
    await c.env.DB.prepare('INSERT INTO conversations (member_id, coach_cleared_at, coach_read_at) VALUES (?, ?, ?) ON CONFLICT(member_id) DO UPDATE SET coach_cleared_at = excluded.coach_cleared_at, coach_read_at = excluded.coach_read_at, coach_pinned_at = NULL').bind(m.id, t, t).run();
    return c.json({ ok: true, clearedAt: t });
  });

  // صلاحيات المشترك (الاتصال وحفظ الوسائط)
  d.memberPermissions = async (env, memberId) => {
    const s = await getSetting(env, 'app', DEFAULT_SETTINGS);
    const conv = await env.DB.prepare('SELECT calls_blocked, save_media FROM conversations WHERE member_id = ?').bind(memberId).first();
    return {
      canCall: s.memberCalls !== 'off' && !(conv && conv.calls_blocked),
      canSaveMedia: s.saveMedia !== false && !(conv && conv.save_media === 0)
    };
  };
}
