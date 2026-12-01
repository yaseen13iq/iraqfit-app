// نسخة المعاينة: خادم عراق فيت الحقيقي يشتغل داخل المتصفح
// قاعدة البيانات SQLite (sql.js) بدل D1، والملفات بالذاكرة بدل R2، والاتصال اللحظي داخل الصفحة بدل Durable Objects.
import initSqlJs from 'sql.js/dist/sql-asm-memory-growth.js';
import worker from '../server/src/index.js';
import cChest from './covers/c-chest.jpg';
import cBack from './covers/c-back.jpg';
import cLegs from './covers/c-legs.jpg';
import cShoulder from './covers/c-shoulder.jpg';
import cCore from './covers/c-core.jpg';
import cCardio from './covers/c-cardio.jpg';

const API = 'https://api.demo.iraqfit';
const WS = 'wss://api.demo.iraqfit';
const REVIEW_CODE = 'RVW7KQ';
const COACH_PASSWORD = '123456';
const IDB_NAME = 'iqfit-demo-v1';
const realFetch = window.fetch.bind(window);
const RealWS = window.WebSocket;

// ---------- التخزين بالجهاز (IndexedDB) ----------
let idb = null;
function openIdb() {
  return new Promise((resolve) => {
    try {
      const r = indexedDB.open(IDB_NAME, 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('r2'); };
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}
function idbDo(store, mode, fn) {
  return new Promise((resolve) => {
    if (!idb) return resolve(null);
    try {
      const tx = idb.transaction(store, mode);
      const req = fn(tx.objectStore(store));
      tx.oncomplete = () => resolve(req && req.result);
      tx.onerror = () => resolve(null);
    } catch { resolve(null); }
  });
}
const kvGet = (k) => idbDo('kv', 'readonly', (s) => s.get(k));
const kvSet = (k, v) => idbDo('kv', 'readwrite', (s) => s.put(v, k));

// ---------- D1 فوق SQLite ----------
let SQL, sdb;
function conv(v) {
  if (v === undefined) return null;
  if (typeof v === 'boolean') return v ? 1 : 0;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  return v;
}
function execRows(sql, params, asArrays) {
  const st = sdb.prepare(sql);
  try {
    if (params.length) st.bind(params.map(conv));
    const rows = [];
    while (st.step()) rows.push(asArrays ? st.get() : st.getAsObject());
    return rows;
  } finally { st.free(); }
}
class Stmt {
  constructor(sql, params = []) { this.sql = sql; this.params = params; }
  bind(...a) { return new Stmt(this.sql, a); }
  _all() {
    const results = execRows(this.sql, this.params, false);
    return { results, success: true, meta: { changes: sdb.getRowsModified(), last_row_id: 0 } };
  }
  async all() { return this._all(); }
  async run() { return this._all(); }
  async first(col) {
    const r = execRows(this.sql, this.params, false)[0];
    if (!r) return null;
    return col ? (r[col] ?? null) : r;
  }
  async raw() { return execRows(this.sql, this.params, true); }
}
const D1 = {
  prepare: (sql) => new Stmt(sql),
  async batch(stmts) {
    sdb.run('BEGIN');
    try {
      const out = stmts.map((s) => s._all());
      sdb.run('COMMIT');
      return out;
    } catch (e) { try { sdb.run('ROLLBACK'); } catch {} throw e; }
  },
  async exec(sql) { sdb.exec(sql); return { count: 1 }; }
};

// ---------- R2 بالذاكرة ----------
const R2 = new Map(); // key -> { bytes, type }
const blobUrls = new Map();
async function toBytes(v) {
  if (v == null) return new Uint8Array();
  if (v instanceof Uint8Array) return v;
  if (v instanceof ArrayBuffer) return new Uint8Array(v);
  if (typeof v === 'string') return new TextEncoder().encode(v);
  return new Uint8Array(await new Response(v).arrayBuffer());
}
function r2Object(key, o, range) {
  let bytes = o.bytes;
  let r = null;
  if (range) {
    const offset = range.offset || 0;
    const length = range.length || (bytes.length - offset);
    bytes = bytes.slice(offset, offset + length);
    r = { offset, length };
  }
  return {
    key, size: o.bytes.length, httpEtag: '"' + key.length + '-' + o.bytes.length + '"', etag: key,
    httpMetadata: { contentType: o.type }, range: r,
    body: new Blob([bytes], { type: o.type }).stream(),
    writeHttpMetadata(h) { if (o.type) h.set('content-type', o.type); },
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    text: async () => new TextDecoder().decode(bytes)
  };
}
function r2Save(key, o) {
  R2.set(key, o);
  blobUrls.delete(key);
  idbDo('r2', 'readwrite', (s) => s.put({ bytes: o.bytes, type: o.type }, key));
}
function r2Remove(key) {
  R2.delete(key);
  const u = blobUrls.get(key);
  if (u) { URL.revokeObjectURL(u); blobUrls.delete(key); }
  idbDo('r2', 'readwrite', (s) => s.delete(key));
}
const uploads = new Map(); // uploadId -> { key, type, parts: Map }
const MEDIA = {
  async put(key, value, opts = {}) {
    const bytes = await toBytes(value);
    const o = { bytes, type: opts.httpMetadata?.contentType || 'application/octet-stream' };
    r2Save(key, o);
    return r2Object(key, o);
  },
  async get(key, opts = {}) {
    const o = R2.get(key);
    return o ? r2Object(key, o, opts.range) : null;
  },
  async head(key) { const o = R2.get(key); return o ? { key, size: o.bytes.length, httpMetadata: { contentType: o.type } } : null; },
  async delete(keys) { for (const k of [].concat(keys)) r2Remove(k); },
  async createMultipartUpload(key, opts = {}) {
    const uploadId = 'up' + Math.random().toString(36).slice(2);
    uploads.set(uploadId, { key, type: opts.httpMetadata?.contentType || 'application/octet-stream', parts: new Map() });
    return { key, uploadId };
  },
  resumeMultipartUpload(key, uploadId) {
    return {
      key, uploadId,
      async uploadPart(n, body) {
        const up = uploads.get(uploadId);
        if (!up) throw new Error('no upload');
        up.parts.set(n, await toBytes(body));
        return { partNumber: n, etag: 'p' + n };
      },
      async complete(parts) {
        const up = uploads.get(uploadId);
        if (!up) throw new Error('no upload');
        const chunks = parts.map((p) => up.parts.get(p.partNumber) || new Uint8Array());
        const total = chunks.reduce((a, c) => a + c.length, 0);
        const bytes = new Uint8Array(total);
        let off = 0;
        for (const c of chunks) { bytes.set(c, off); off += c.length; }
        uploads.delete(uploadId);
        const o = { bytes, type: up.type };
        r2Save(up.key, o);
        return r2Object(up.key, o);
      },
      async abort() { uploads.delete(uploadId); }
    };
  }
};
function blobUrlFor(key) {
  let u = blobUrls.get(key);
  if (u) return u;
  const o = R2.get(key);
  if (!o) return null;
  u = URL.createObjectURL(new Blob([o.bytes], { type: o.type }));
  blobUrls.set(key, u);
  return u;
}

// ---------- الاتصال اللحظي ----------
const sockets = new Map(); // userId -> Set<FakeSocket>
const pending = new Map();
function hubFor(id) {
  return {
    async push(ev) {
      const set = sockets.get(id);
      if (!set || !set.size) return 0;
      const data = JSON.stringify(ev);
      for (const s of set) s._deliver(data);
      return set.size;
    },
    async online() { return !!(sockets.get(id) && sockets.get(id).size); },
    async fetch(req) {
      const sid = req.headers.get('x-demo-sock');
      const sock = pending.get(sid);
      if (!sock) return new Response('no socket', { status: 400 });
      pending.delete(sid);
      sock._user = { id: req.headers.get('x-user-id'), role: req.headers.get('x-role') };
      if (!sockets.has(id)) sockets.set(id, new Set());
      sockets.get(id).add(sock);
      return new Response('ok');
    }
  };
}
const HUB = { idFromName: (n) => String(n), get: (id) => hubFor(id) };

class FakeSocket {
  constructor(url) {
    this.url = url; this.readyState = 0; this.protocol = ''; this.extensions = ''; this.binaryType = 'blob';
    this.onopen = this.onmessage = this.onclose = this.onerror = null;
    this._ls = { open: [], message: [], close: [], error: [] };
    this._connect();
  }
  addEventListener(t, fn) { (this._ls[t] || (this._ls[t] = [])).push(fn); }
  removeEventListener(t, fn) { this._ls[t] = (this._ls[t] || []).filter((f) => f !== fn); }
  _emit(t, ev) {
    try { this['on' + t] && this['on' + t](ev); } catch (e) { console.error(e); }
    for (const fn of this._ls[t] || []) { try { fn(ev); } catch (e) { console.error(e); } }
  }
  async _connect() {
    await ready;
    const sid = 's' + Math.random().toString(36).slice(2);
    pending.set(sid, this);
    const req = new Request(this.url.replace(/^ws/, 'http'));
    const h = new Headers({ upgrade: 'websocket', 'x-demo-sock': sid });
    Object.defineProperty(req, 'headers', { value: h });
    const res = await worker.fetch(req, env, ctx).catch(() => null);
    if (!res || !res.ok || this.readyState > 1) { pending.delete(sid); this._closed(); return; }
    this.readyState = 1;
    this._emit('open', { type: 'open' });
    this._deliver(JSON.stringify({ type: 'hello', at: Date.now() }));
  }
  _deliver(data) { if (this.readyState === 1) setTimeout(() => this._emit('message', { type: 'message', data }), 0); }
  send(raw) {
    if (this.readyState !== 1) return;
    let msg; try { msg = JSON.parse(raw); } catch { return; }
    const me = this._user || {};
    if (msg.type === 'ping') { this._deliver(JSON.stringify({ type: 'pong', at: Date.now() })); return; }
    const target = me.role === 'member' ? 'coach' : String(msg.memberId || '');
    if (!target || target === me.id) return;
    if (msg.type === 'typing') hubFor(target).push({ type: 'typing', memberId: me.role === 'member' ? me.id : target, from: me.role, at: Date.now() });
    if (msg.type === 'call.signal' && msg.callId) hubFor(target).push({ type: 'call.signal', callId: String(msg.callId), from: me.role, data: msg.data });
  }
  close() { this._closed(); }
  _closed() {
    if (this.readyState === 3) return;
    this.readyState = 3;
    for (const set of sockets.values()) set.delete(this);
    this._emit('close', { type: 'close', code: 1000, reason: '' });
  }
}
FakeSocket.CONNECTING = 0; FakeSocket.OPEN = 1; FakeSocket.CLOSING = 2; FakeSocket.CLOSED = 3;
window.WebSocket = function (url, p) { return String(url).startsWith(WS) ? new FakeSocket(String(url)) : new RealWS(url, p); };
Object.assign(window.WebSocket, { CONNECTING: 0, OPEN: 1, CLOSING: 2, CLOSED: 3 });

// ---------- البيئة ----------
const env = { DB: D1, MEDIA, HUB, COACH_PASSWORD, REVIEW_CODE, COACH_NAME: 'عراق محمد' };
const ctx = { waitUntil(p) { Promise.resolve(p).then(scheduleSave, (e) => console.warn(e)); }, passThroughOnException() {} };

let saveTimer = null;
function scheduleSave() {
  if (saveTimer) clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    saveTimer = null;
    try { const bytes = sdb.export(); sdb.run('PRAGMA foreign_keys = ON'); kvSet('db', bytes); } catch (e) { console.warn(e); }
  }, 700);
}

// ---------- اعتراض الطلبات ----------
const MEDIA_RE = /https:\/\/api\.demo\.iraqfit\/media\/([a-z0-9/]+)\?exp=\d+&(?:amp;)?sig=[A-Za-z0-9_-]+/g;
function rewriteMedia(text) { return text.replace(MEDIA_RE, (m, key) => blobUrlFor(key) || m); }

async function serve(url, init = {}) {
  await ready;
  return serveNow(url, init);
}
async function serveNow(url, init = {}) {
  const req = new Request(url, init);
  // سفاري ما يعطي body للطلبات، فنعطيه يدوياً
  if (init.body != null && typeof init.body !== 'string') {
    const blob = init.body instanceof Blob ? init.body : new Blob([init.body]);
    Object.defineProperty(req, 'body', { value: blob.stream() });
  } else if (typeof init.body === 'string') {
    Object.defineProperty(req, 'body', { value: new Blob([init.body]).stream() });
  }
  const res = await worker.fetch(req, env, ctx);
  const method = (init.method || 'GET').toUpperCase();
  if (method !== 'GET') scheduleSave();
  const type = res.headers.get('content-type') || '';
  if (type.includes('json')) {
    const text = rewriteMedia(await res.text());
    return new Response(text, { status: res.status, headers: res.headers });
  }
  return res;
}

window.fetch = async function (input, init) {
  const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  if (url.startsWith(API)) {
    if (!(typeof input === 'string' || input instanceof URL)) {
      init = { method: input.method, headers: input.headers, body: ['GET', 'HEAD'].includes(input.method) ? undefined : await input.blob(), ...init };
    }
    const res = await serve(url, init);
    afterRequest(url, init || {}, res.clone()).catch(() => {});
    return res;
  }
  if (/exp\.host|expo\.dev|rtc\.live\.cloudflare\.com/.test(url)) return new Response(JSON.stringify({ data: [] }), { headers: { 'content-type': 'application/json' } });
  return realFetch(input, init);
};

// ---------- ردود المدرب التلقائية (حتى تحس المحادثة حيّة) ----------
const REPLIES = [
  'تمام، وصلتني 👍',
  'عاشت إيدك! استمر على نفس البرنامج 💪',
  'زين، راح أراجعها وأرد عليك بالتفصيل',
  'ممتاز، لا تنسى تسجّل وزنك يوم الجمعة',
  'أكيد، خلّي الكارب قبل التمرين بساعتين',
  'هذا الشغل الصح 🔥 كمّل'
];
let replyIx = 0;
async function coachToken() {
  let t = await kvGet('coachToken');
  if (t) return t;
  const r = await serve(API + '/auth/coach', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ password: COACH_PASSWORD }) });
  t = (await r.json()).token;
  await kvSet('coachToken', t);
  return t;
}
async function afterRequest(url, init, res) {
  const path = url.slice(API.length).split('?')[0];
  if ((init.method || 'GET').toUpperCase() !== 'POST' || path !== '/messages' || !res.ok) return;
  const out = await res.json().catch(() => null);
  const m = out && (out.message || out);
  if (!m || m.fromCoach || !m.memberId) return;
  const memberId = m.memberId;
  setTimeout(() => hubFor(memberId).push({ type: 'typing', memberId, from: 'coach', at: Date.now() }), 1200);
  setTimeout(async () => {
    const tok = await coachToken();
    await serve(API + `/coach/members/${memberId}/messages`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + tok }, body: JSON.stringify({ body: REPLIES[replyIx++ % REPLIES.length] }) });
  }, 3600);
}

// ---------- البيانات التجريبية ----------
async function api(path, { token, method = 'GET', body, raw, type } = {}) {
  const headers = {};
  if (token) headers.authorization = 'Bearer ' + token;
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (raw) headers['content-type'] = type;
  const r = await serveNow(API + path, { method, headers, body: raw ? new Blob([raw], { type }) : body !== undefined ? JSON.stringify(body) : undefined });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(path + ' ' + JSON.stringify(d));
  return d;
}
const q = (sql, ...p) => execRows(sql, p, false);

async function seed() {
  const DAY = 86400000, now = Date.now();
  const coach = (await api('/auth/coach', { method: 'POST', body: { password: COACH_PASSWORD } })).token;
  await kvSet('coachToken', coach);
  const C = (p, o = {}) => api(p, { token: coach, ...o });
  // حساب المراجعة (نفس اللي يدخل بيه مراجع أبل وقوقل) مع بيانات كاملة
  const rv = await api('/auth/redeem', { method: 'POST', body: { code: REVIEW_CODE } });
  const A = rv.user?.id || 'review';
  const at = rv.token;
  q('DELETE FROM checkins WHERE member_id = ?', A);
  q('DELETE FROM messages WHERE member_id = ?', A);
  await C(`/coach/members/${A}`, { method: 'PATCH', body: { name: 'أحمد كاظم', tags: ['تنشيف'], goal: 'نزول ٨ كيلو', startWeight: 94, height: 178, instagram: 'ahmed.k', phone: '07701234567', age: 27, note: 'إصابة قديمة بالركبة اليسرى، تجنّب اللانجز. يتمرن الساعة ٦ مساءً.' } }).catch(() => {});
  const people = [
    ['مريم سعد', ['لياقة'], '3m', 41, 'maryam.s'],
    ['حسين علاء', ['تضخيم'], '12m', 230, 'hussein.a'],
    ['نور الهدى', ['تنشيف'], '3m', 5, 'noor'],
    ['كرار جبار', ['تضخيم', 'VIP'], 'vip', 18, 'karrar'],
    ['زهراء محمد', ['لياقة'], '6m', 3, 'zahraa'],
    ['علي رضا', ['تنشيف'], '3m', 77, 'ali.r'],
    ['مصطفى ناصر', ['تضخيم'], '3m', -3, 'mustafa.n'],
    ['سجاد حيدر', ['تنشيف'], '6m', 120, 'sajjad.h']
  ];
  const m = {}, tok = {};
  for (const [name, tags, plan, left, ig] of people) {
    const r = await C('/coach/members', { method: 'POST', body: { name, tags, plan, instagram: ig, city: 'بغداد', goal: 'نزول ٦ كيلو', startWeight: 90, startsAt: now - 60 * DAY, endsAt: now + left * DAY } });
    m[name] = r.member.id;
    if (name !== 'سجاد حيدر') tok[name] = (await api('/auth/redeem', { method: 'POST', body: { code: r.invite.code } })).token;
  }
  // مكتبة التمارين
  const lib = [
    ['بنش برس بالبار', 'صدر', 'حديد', '٤ × ٨-١٠', cChest, 'انزل بالبار ببطء لمنتصف الصدر والكوع بزاوية ٤٥ درجة، وادفع للأعلى بقوة مع تثبيت الظهر على البنش.'],
    ['تفتيح دمبل مائل', 'صدر', 'حديد', '٣ × ١٢', cChest, 'ثنية خفيفة بالكوع، ولا تنزل أكثر من مستوى الكتف.'],
    ['تراي حبل', 'تراي', 'أجهزة وكيبل', '٣ × ١٥', cShoulder, 'الكوع ثابت جنب الجسم، وافتح الحبل بآخر الحركة.'],
    ['سحب أمامي', 'ظهر', 'أجهزة وكيبل', '٤ × ١٠-١٢', cBack, 'اسحب لأعلى الصدر وقرّب لوحي الكتف.'],
    ['تجديف بالبار', 'ظهر', 'حديد', '٤ × ٨', cBack, 'الظهر مستقيم والسحب باتجاه السرة.'],
    ['سكوات بالبار', 'أرجل', 'حديد', '٤ × ٦-٨', cLegs, 'انزل لحد ما الفخذ يصير موازي للأرض.'],
    ['ضغط أكتاف دمبل', 'أكتاف', 'حديد', '٣ × ١٠', cShoulder, 'لا تقفل الكوع بالأعلى.'],
    ['بلانك', 'بطن', 'وزن الجسم', '٣ × ٤٥ ثانية', cCore, 'جسمك خط مستقيم من الرأس للكعب.'],
    ['مشي سريع مائل', 'كارديو', 'كارديو', '٢٠ دقيقة', cCardio, 'ميلان ٨-١٠ وسرعة ٥٫٥']
  ];
  const ex = [];
  for (const [name, muscle, type, sets, cover, description] of lib) {
    const e = await C('/coach/exercises', { method: 'POST', body: { name, muscle, type, sets, description } });
    await C(`/coach/exercises/${e.id}/cover`, { method: 'POST', raw: cover, type: 'image/jpeg' });
    ex.push(e.id);
  }
  // الجدول الأسبوعي
  const wd = new Date(now + 3 * 3600000).getUTCDay();
  const plan = Array.from({ length: 7 }, () => ({ rest: true }));
  const setDay = (d, title, exs, note = '') => { plan[d] = { title, exercises: exs, note }; };
  setDay(6, 'ظهر وباي', [ex[3], ex[4]]); setDay(0, 'أرجل', [ex[5]]); setDay(1, 'أكتاف وبطن', [ex[6], ex[7]]); setDay(3, 'كارديو', [ex[8]]); setDay(4, 'صدر وتراي', [ex[0], ex[1], ex[2]]);
  setDay(wd, 'صدر وتراي', [ex[0], ex[1], ex[2]], 'إحماء ١٠ دقائق قبل البنش، وراحة ٩٠ ثانية بين المجموعات');
  await C(`/coach/members/${A}/plan`, { method: 'PUT', body: { weekPlan: plan, notify: false } });
  // الأوزان والقياسات
  const weights = [93.1, 92.4, 91.8, 91.5, 90.6, 90.1, 89.2, 88.8, 88.1, 87.4, 86.9];
  for (let k = 0; k < weights.length; k++) {
    await C(`/coach/members/${A}/checkins`, { method: 'POST', body: { weight: weights[k], waist: Math.round((101 - k * 0.9) * 10) / 10, chest: Math.round((108 - k * 0.3) * 10) / 10, at: now - (weights.length - k) * 7 * DAY } });
  }
  // أيام التمرين السابقة
  const planDays = new Set([6, 0, 1, 3, 4, 2]);
  for (let k = 1; k < 22; k++) {
    const ts = now - k * DAY;
    const d = new Date(ts + 3 * 3600000);
    if (!planDays.has(d.getUTCDay()) || k === 9) continue;
    q(`INSERT OR IGNORE INTO workouts (member_id, day, at, title, feeling, note) VALUES (?, ?, ?, 'تمرين', 4, '')`, A, d.toISOString().slice(0, 10), ts);
  }
  // المحادثة
  const say = (from, body) => from === 'c' ? C(`/coach/members/${A}/messages`, { method: 'POST', body }) : api('/messages', { token: at, method: 'POST', body });
  await say('c', { body: 'هلا بيك بتطبيق عراق فيت 👋 هنا نتابع سوا يومياً: رسائل، بصمات، صور التقدّم، ومكالمات.' });
  await say('c', { body: 'صباح الخير أحمد 💪 شلون كان تمرين أمس؟' });
  await say('a', { body: 'صباح النور كوتش، ممتاز. زدت ٥ كيلو على البنش 🔥' });
  await say('c', { body: 'عاشت إيدك! هذا معناه البرنامج ماشي صح. اليوم صدر وتراي، شوف شرح التفتيح قبل لا تبدي:' });
  await say('c', { kind: 'exercise', exerciseId: ex[1] });
  await api('/checkins', { token: at, method: 'POST', body: { weight: 86.4, waist: 91, note: 'على الريق' } });
  await say('c', { body: 'نزلت ٧٫٦ كيلو من البداية 👏 الخصر نازل بشكل واضح. نكمل نفس السعرات هذا الأسبوع.' });
  await say('a', { body: 'تمام كوتش، أقدر أبدّل الرز بالبطاطا بالغدا؟' });
  await say('c', { body: 'أكيد، بدّلها ببطاطا مسلوقة بنفس الوزن 👍' });
  // نوزّع أوقات الرسائل على آخر يوم
  q(`UPDATE messages SET created_at = created_at - (SELECT count(*) FROM messages m2 WHERE m2.member_id = messages.member_id AND m2.created_at > messages.created_at) * 2400000 WHERE member_id = ?`, A);
  // سجل مكالمة سابقة
  const callAt = now - 26 * 3600000;
  q(`INSERT INTO calls (id, member_id, caller_id, kind, status, created_at, answered_at, ended_at) VALUES ('democall1', ?, 'coach', 'video', 'ended', ?, ?, ?)`, A, callAt, callAt + 6000, callAt + 6000 + 872000);
  q(`INSERT INTO messages (id, member_id, sender_id, kind, body, media_meta, created_at) VALUES ('democallmsg', ?, 'coach', 'call', 'مكالمة فيديو · 14:32', ?, ?)`, A, JSON.stringify({ callId: 'democall1', status: 'ended', duration: 872, kind: 'video' }), callAt + 878000);
  // مواعيد وتذكيرات وتقييم ودفعة
  await api('/appointments', { token: tok['مريم سعد'], method: 'POST', body: { at: now + DAY + 6 * 3600000, kind: 'video', note: 'أريد أراجع النظام الغذائي' } });
  await C(`/coach/members/${A}/appointments`, { method: 'POST', body: { at: now + 2 * DAY + 4 * 3600000, kind: 'video', note: '' } });
  await C('/coach/reminders', { method: 'POST', body: { memberId: m['نور الهدى'], at: now - 3600000, text: 'اتصل بنور وجدّد اشتراكها' } });
  await C(`/coach/members/${A}/ratings`, { method: 'POST', body: { commitment: 5, results: 4, note: 'ملتزم جداً' } });
  await C(`/coach/members/${A}/payments`, { method: 'POST', body: { amount: 150000, currency: 'IQD', method: 'زين كاش' } }).catch(() => {});
  // رسائل من مشتركين ثانيين (تطلع بلوحة المدرب)
  await api('/messages', { token: tok['مريم سعد'], method: 'POST', body: { body: 'كوتش خلصت تمرين اليوم 🔥' } });
  await api('/messages', { token: tok['كرار جبار'], method: 'POST', body: { body: 'شنو رأيك أزيد البروتين؟' } });
  await api('/messages', { token: tok['حسين علاء'], method: 'POST', body: { body: 'هذي قياساتي الأسبوعية' } });
  await C(`/coach/members/${m['علي رضا']}/messages`, { method: 'POST', body: { body: 'علي شلون الالتزام هالأسبوع؟' } });
  await api('/messages', { token: tok['زهراء محمد'], method: 'POST', body: { body: 'شكراً كوتش على البرنامج الجديد ❤️' } });
  // نطلع جلسات البيانات التجريبية حتى ما تبقى مفتوحة
  q(`DELETE FROM sessions WHERE user_id != 'coach'`);
}

// ---------- التشغيل ----------
const ready = (async () => {
  console.debug('demo: idb'); idb = await openIdb(); console.debug('demo: sql');
  SQL = await initSqlJs(); console.debug('demo: sql ok');
  const saved = await kvGet('db');
  if (saved) {
    sdb = new SQL.Database(saved);
    await new Promise((resolve) => {
      if (!idb) return resolve();
      try {
        const tx = idb.transaction('r2', 'readonly');
        const st = tx.objectStore('r2');
        const kr = st.getAllKeys(), vr = st.getAll();
        tx.oncomplete = () => { kr.result.forEach((k, i) => R2.set(k, vr.result[i])); resolve(); };
        tx.onerror = () => resolve();
      } catch { resolve(); }
    });
  } else {
    sdb = new SQL.Database();
  }
  sdb.run('PRAGMA foreign_keys = ON');
  if (!saved) {
    console.debug('demo: seeding'); try { await seed(); console.debug('demo: seeded'); } catch (e) { console.error('seed failed', e); }
    try { kvSet('db', sdb.export()); sdb.run('PRAGMA foreign_keys = ON'); } catch {}
  }
})();
ready.catch((e) => console.error(e));

window.__iqDemo = {
  ready,
  async reset() {
    try { idb && idb.close(); } catch {}
    await new Promise((r) => { try { const d = indexedDB.deleteDatabase(IDB_NAME); d.onsuccess = d.onerror = d.onblocked = () => r(); } catch { r(); } });
    try { localStorage.clear(); } catch {}
  }
};
