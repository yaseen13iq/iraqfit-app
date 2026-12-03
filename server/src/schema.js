// تجهيز قاعدة البيانات تلقائياً: أول طلب بعد النشر ينشئ الجداول (ما تحتاج أوامر إضافية)
// والأعمدة الجديدة تنضاف للجداول الموجودة بدون ما تنمسح البيانات
import sql1 from '../migrations/0001_init.sql';
import sql2 from '../migrations/0002_platform.sql';
import sql3 from '../migrations/0003_forum.sql';
const schemaSql = sql1 + '\n' + sql2 + '\n' + sql3;

// [الجدول، العمود، التعريف]
export const COLUMNS = [
  ['sessions', 'last_used_at', 'INTEGER'],
  ['sessions', 'platform', 'TEXT'],
  ['sessions', 'app_version', 'TEXT'],
  ['sessions', 'country', 'TEXT'],
  ['support_threads', 'ai_category', 'TEXT'],
  ['support_threads', 'ai_urgent', 'INTEGER NOT NULL DEFAULT 0'],
  ['support_threads', 'ai_lang', 'TEXT'],
  ['support_threads', 'ai_summary', 'TEXT'],
  ['support_threads', 'ai_summary_at', 'INTEGER'],
  ['support_threads', 'needs_human', 'INTEGER NOT NULL DEFAULT 0'],
  ['messages', 'client_id', 'TEXT'],
  ['messages', 'delivered_at', 'INTEGER'],
  ['forum_users', 'username_notice', 'TEXT'],
  ['posts', 'poll', 'TEXT'],
  ['messages', 'read_at', 'INTEGER'],
  ['users', 'privacy', `TEXT NOT NULL DEFAULT '{}'`],
  ['users', 'prefs', `TEXT NOT NULL DEFAULT '{}'`],
  ['users', 'last_seen_at', 'INTEGER'],
  ['messages', 'reactions', `TEXT NOT NULL DEFAULT '{}'`],
  ['conversations', 'coach_cleared_at', 'INTEGER NOT NULL DEFAULT 0'],
  ['conversations', 'coach_pinned_at', 'INTEGER'],
  ['conversations', 'coach_muted_until', 'INTEGER'],
  ['conversations', 'calls_blocked', 'INTEGER NOT NULL DEFAULT 0'],
  ['conversations', 'save_media', 'INTEGER NOT NULL DEFAULT 1'],
  ['calls', 'caller_role', `TEXT NOT NULL DEFAULT 'coach'`],
  ['users', 'country', 'TEXT'],
  ['users', 'gender', 'TEXT'],
  ['users', 'online', 'INTEGER NOT NULL DEFAULT 0'],
  ['users', 'platform', 'TEXT'],
  ['users', 'app_version', 'TEXT'],
  ['users', 'ban_scope', 'TEXT'],
  ['users', 'ban_reason', 'TEXT'],
  ['users', 'ban_until', 'INTEGER'],
  ['users', 'banned_at', 'INTEGER'],
  ['users', 'banned_by', 'TEXT'],
  ['uploads', 'done_size', 'INTEGER'],
  ['staff', 'join_notice', 'INTEGER NOT NULL DEFAULT 1']
];

function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
const AFTER_COLUMNS = [
  'CREATE INDEX IF NOT EXISTS idx_messages_client ON messages(member_id, client_id)',
  // تصويت الاستطلاعات بالمجتمع: صوت واحد لكل شخص
  'CREATE TABLE IF NOT EXISTS poll_votes (post_id TEXT NOT NULL, user_id TEXT NOT NULL, option INTEGER NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (post_id, user_id))',
  // إشعارات يدوية من اللوحة (فورية أو مجدولة)
  "CREATE TABLE IF NOT EXISTS admin_pushes (id TEXT PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL, audience TEXT NOT NULL, user_id TEXT, route TEXT, send_at INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'scheduled', sent_at INTEGER, sent_count INTEGER, recipients INTEGER, created_by TEXT, created_at INTEGER NOT NULL)",
  'CREATE INDEX IF NOT EXISTS idx_admin_pushes_due ON admin_pushes(status, send_at)',
  // محاولات الوصول المرفوضة (روابط مزوّرة، مسارات بدون صلاحية)
  'CREATE TABLE IF NOT EXISTS security_events (id TEXT PRIMARY KEY, kind TEXT NOT NULL, detail TEXT, user_id TEXT, ip_hash TEXT, created_at INTEGER NOT NULL)',
  'CREATE INDEX IF NOT EXISTS idx_security_events_at ON security_events(created_at)',
  // الإشعارات التلقائية حسب الحدث: كل حدث ينرسل مرة وحدة
  'CREATE TABLE IF NOT EXISTS event_log (user_id TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, created_at INTEGER NOT NULL, PRIMARY KEY (user_id, kind, ref))'
];
const VERSION = hash(schemaSql + JSON.stringify(COLUMNS) + JSON.stringify(AFTER_COLUMNS));
let ready = null;

function statements(sql) {
  return sql
    .split('\n')
    .map((l) => l.replace(/--.*$/, ''))
    .join('\n')
    .split(';')
    .map((s) => s.trim())
    .filter(Boolean);
}

async function addColumns(env) {
  const tables = [...new Set(COLUMNS.map((c) => c[0]))];
  for (const t of tables) {
    const { results } = await env.DB.prepare(`PRAGMA table_info(${t})`).all();
    const have = new Set(results.map((r) => r.name));
    for (const [table, col, def] of COLUMNS) {
      if (table !== t || have.has(col)) continue;
      try { await env.DB.prepare(`ALTER TABLE ${table} ADD COLUMN ${col} ${def}`).run(); }
      catch (e) { if (!/duplicate column/i.test(String(e && e.message))) throw e; }
    }
  }
}

async function apply(env) {
  try {
    const row = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'schema_version'`).first();
    if (row && row.value === VERSION) return;
  } catch {}
  await env.DB.batch(statements(schemaSql).map((s) => env.DB.prepare(s)));
  await addColumns(env);
  // فهارس على أعمدة انضافت لاحقاً (لازم بعد إضافة العمود)
  for (const q of AFTER_COLUMNS) await env.DB.prepare(q).run();
  await env.DB.prepare(`INSERT INTO settings (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(VERSION).run();
}

export function ensureSchema(env) {
  if (!ready) ready = apply(env).catch((e) => { ready = null; throw e; });
  return ready;
}
