-- المرحلة الثالثة: لوحة التحكم، الدعم، الشارات، الحظر، إخفاء الميزات

-- فريق الإدارة: المالك والمشرفين (منفصلين عن حسابات المدرب والمشتركين)
CREATE TABLE IF NOT EXISTS staff (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL,
  name TEXT NOT NULL,
  username TEXT NOT NULL UNIQUE,
  pass_hash TEXT,
  perms TEXT NOT NULL DEFAULT '{}',
  avatar_key TEXT,
  hidden INTEGER NOT NULL DEFAULT 0,
  alias TEXT,
  created_at INTEGER NOT NULL,
  disabled_at INTEGER,
  last_seen_at INTEGER
);
CREATE TABLE IF NOT EXISTS staff_sessions (
  token_hash TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_staff_sessions ON staff_sessions(staff_id);

-- سجل كل اللي يصير باللوحة
CREATE TABLE IF NOT EXISTS admin_log (
  id TEXT PRIMARY KEY,
  staff_id TEXT NOT NULL,
  action TEXT NOT NULL,
  target TEXT,
  detail TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_admin_log_at ON admin_log(created_at);

-- إخفاء ميزة عن مستخدم محدد (مع المدة والسبب)
CREATE TABLE IF NOT EXISTS feature_blocks (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  feature TEXT NOT NULL,
  until INTEGER,
  reason TEXT NOT NULL DEFAULT '',
  created_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_feature_blocks_user ON feature_blocks(user_id);

-- طعون الحظر
CREATE TABLE IF NOT EXISTS appeals (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  text TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  reply TEXT,
  decided_by TEXT,
  decided_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_appeals_status ON appeals(status, created_at);

-- الدعم المباشر (للزائر قبل الدخول وللمشتركين)
CREATE TABLE IF NOT EXISTS support_threads (
  id TEXT PRIMARY KEY,
  user_id TEXT,
  visitor_name TEXT,
  visitor_hash TEXT,
  visitor_push TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  agent_id TEXT,
  device TEXT,
  country TEXT,
  last_message_at INTEGER NOT NULL,
  last_preview TEXT,
  staff_read_at INTEGER NOT NULL DEFAULT 0,
  user_read_at INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  closed_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_support_user ON support_threads(user_id);
CREATE INDEX IF NOT EXISTS idx_support_visitor ON support_threads(visitor_hash);
CREATE INDEX IF NOT EXISTS idx_support_last ON support_threads(status, last_message_at);
CREATE TABLE IF NOT EXISTS support_messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  from_staff INTEGER NOT NULL DEFAULT 0,
  staff_id TEXT,
  kind TEXT NOT NULL DEFAULT 'text',
  body TEXT NOT NULL DEFAULT '',
  media_key TEXT,
  media_meta TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_msgs ON support_messages(thread_id, created_at);

-- الشارات والتوثيق
CREATE TABLE IF NOT EXISTS badges (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  show_chat INTEGER NOT NULL DEFAULT 1,
  show_forum INTEGER NOT NULL DEFAULT 1,
  note TEXT NOT NULL DEFAULT '',
  granted_by TEXT NOT NULL,
  request_id TEXT,
  granted_at INTEGER NOT NULL,
  expires_at INTEGER,
  updated_at INTEGER NOT NULL,
  expiry_notified INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_badges_user ON badges(user_id, status);
CREATE TABLE IF NOT EXISTS badge_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  type TEXT NOT NULL,
  phone TEXT,
  email TEXT,
  note TEXT NOT NULL DEFAULT '',
  checks TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'pending',
  reason TEXT,
  decided_by TEXT,
  decided_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_badge_requests ON badge_requests(status, created_at);
CREATE INDEX IF NOT EXISTS idx_badge_requests_user ON badge_requests(user_id, created_at);
