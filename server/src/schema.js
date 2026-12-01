// تجهيز قاعدة البيانات تلقائياً: أول طلب بعد النشر ينشئ الجداول (ما تحتاج أوامر إضافية)
// والأعمدة الجديدة تنضاف للجداول الموجودة بدون ما تنمسح البيانات
import schemaSql from '../migrations/0001_init.sql';

// [الجدول، العمود، التعريف]
export const COLUMNS = [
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
  ['uploads', 'done_size', 'INTEGER']
];

function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
const VERSION = hash(schemaSql + JSON.stringify(COLUMNS));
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
  await env.DB.prepare(`INSERT INTO settings (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(VERSION).run();
}

export function ensureSchema(env) {
  if (!ready) ready = apply(env).catch((e) => { ready = null; throw e; });
  return ready;
}
