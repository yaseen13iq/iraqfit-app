// تجهيز قاعدة البيانات تلقائياً: أول طلب بعد النشر ينشئ الجداول (ما تحتاج أوامر إضافية)
import schemaSql from '../migrations/0001_init.sql';

function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
const VERSION = hash(schemaSql);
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

async function apply(env) {
  try {
    const row = await env.DB.prepare(`SELECT value FROM settings WHERE key = 'schema_version'`).first();
    if (row && row.value === VERSION) return;
  } catch {}
  await env.DB.batch(statements(schemaSql).map((s) => env.DB.prepare(s)));
  await env.DB.prepare(`INSERT INTO settings (key, value) VALUES ('schema_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value`).bind(VERSION).run();
}

export function ensureSchema(env) {
  if (!ready) ready = apply(env).catch((e) => { ready = null; throw e; });
  return ready;
}
