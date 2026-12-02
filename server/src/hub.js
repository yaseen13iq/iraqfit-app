// غرفة اتصال لكل مستخدم: تحمل اتصالات WebSocket المفتوحة من أجهزته
import { DurableObject } from 'cloudflare:workers';
import { COACH_ID } from './lib.js';

export class UserHub extends DurableObject {
  async fetch(request) {
    if (request.headers.get('Upgrade') !== 'websocket') return new Response('Expected websocket', { status: 426 });
    const userId = request.headers.get('x-user-id');
    const role = request.headers.get('x-role');
    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ userId, role });
    this.seen(userId, 1);
    server.send(JSON.stringify({ type: 'hello', at: Date.now() }));
    return new Response(null, { status: 101, webSocket: client });
  }

  // يرسل حدثاً لكل أجهزة هذا المستخدم
  async push(event) {
    const data = JSON.stringify(event);
    for (const ws of this.ctx.getWebSockets()) {
      try { ws.send(data); } catch {}
    }
    return this.ctx.getWebSockets().length;
  }

  async online() {
    return this.ctx.getWebSockets().length > 0;
  }

  async webSocketMessage(ws, message) {
    let msg;
    try { msg = JSON.parse(typeof message === 'string' ? message : new TextDecoder().decode(message)); } catch { return; }
    const me = ws.deserializeAttachment() || {};
    if (msg.type === 'ping') { ws.send(JSON.stringify({ type: 'pong', at: Date.now() })); return; }
    if (msg.type === 'call.signal' && msg.callId && msg.data) {
      // إشارات المكالمة عبر نفس الاتصال (أسرع من طلب HTTP)
      const target = me.role === 'member' ? COACH_ID : String(msg.memberId || '');
      if (!target || target === me.userId) return;
      const stub = this.env.HUB.get(this.env.HUB.idFromName(target));
      await stub.push({ type: 'call.signal', callId: String(msg.callId), from: me.role, data: msg.data });
      return;
    }
    if (msg.type === 'typing') {
      // المشترك يكتب للمدرب، والمدرب يكتب لمشترك محدد
      const target = me.role === 'member' ? COACH_ID : String(msg.memberId || '');
      if (!target || target === me.userId) return;
      const stub = this.env.HUB.get(this.env.HUB.idFromName(target));
      await stub.push({ type: 'typing', memberId: me.role === 'member' ? me.userId : target, from: me.role, at: Date.now() });
    }
  }

  // آخر ظهور، و«متصل الآن» حتى تعرضه لوحة التحكم بدون ما تسأل كل غرفة
  async seen(userId, online) {
    if (!userId || !this.env.DB) return;
    try { await this.env.DB.prepare('UPDATE users SET last_seen_at = ?, online = ? WHERE id = ?').bind(Date.now(), online ? 1 : 0, userId).run(); } catch {}
  }

  async webSocketClose(ws, code, reason) {
    const me = ws.deserializeAttachment() || {};
    try { ws.close(code, reason); } catch {}
    const left = this.ctx.getWebSockets().filter((s) => s !== ws && s.readyState === 1).length;
    await this.seen(me.userId, left > 0);
  }

  async webSocketError(ws) {
    try { ws.close(1011, 'error'); } catch {}
  }
}
