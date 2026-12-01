-- عراق فيت: قاعدة البيانات الأولى

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  role TEXT NOT NULL CHECK (role IN ('coach', 'member')),
  name TEXT NOT NULL,
  instagram TEXT,
  phone TEXT,
  city TEXT,
  age INTEGER,
  goal TEXT,
  tags TEXT NOT NULL DEFAULT '[]',
  note TEXT NOT NULL DEFAULT '',
  start_weight REAL,
  height REAL,
  avatar_key TEXT,
  week_plan TEXT NOT NULL DEFAULT '[]',
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role, deleted_at);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  plan TEXT NOT NULL,
  starts_at INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  paused_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_subs_user ON subscriptions(user_id, ends_at);

CREATE TABLE IF NOT EXISTS invites (
  code TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  expires_at INTEGER NOT NULL,
  used_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_invites_user ON invites(user_id);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  device TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS conversations (
  member_id TEXT PRIMARY KEY REFERENCES users(id),
  last_message_at INTEGER,
  last_preview TEXT,
  last_sender TEXT,
  coach_read_at INTEGER NOT NULL DEFAULT 0,
  member_read_at INTEGER NOT NULL DEFAULT 0,
  pinned_message_id TEXT
);
CREATE INDEX IF NOT EXISTS idx_conv_last ON conversations(last_message_at);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id),
  sender_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('text', 'image', 'video', 'audio', 'file', 'call', 'system', 'location', 'exercise', 'survey', 'checkin')),
  body TEXT NOT NULL DEFAULT '',
  media_key TEXT,
  media_meta TEXT,
  reply_to TEXT,
  broadcast_id TEXT,
  created_at INTEGER NOT NULL,
  edited_at INTEGER,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_messages_conv ON messages(member_id, created_at);
CREATE INDEX IF NOT EXISTS idx_messages_media ON messages(member_id, kind, created_at);

CREATE TABLE IF NOT EXISTS media (
  key TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  uploader_id TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  name TEXT,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_media_member ON media(member_id);

CREATE TABLE IF NOT EXISTS push_tokens (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  platform TEXT,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_push_user ON push_tokens(user_id);

CREATE TABLE IF NOT EXISTS saved_replies (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('text', 'audio')),
  label TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  media_key TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS broadcasts (
  id TEXT PRIMARY KEY,
  audience TEXT NOT NULL,
  kind TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  media_key TEXT,
  repeat_weekday INTEGER,
  repeat_minute INTEGER,
  next_at INTEGER,
  remind_after_hours INTEGER,
  active INTEGER NOT NULL DEFAULT 1,
  last_sent_at INTEGER,
  remind_sent_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_broadcasts_next ON broadcasts(active, next_at);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  amount INTEGER NOT NULL,
  currency TEXT NOT NULL DEFAULT 'IQD',
  method TEXT,
  note TEXT,
  paid_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id, paid_at);

CREATE TABLE IF NOT EXISTS calls (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id),
  caller_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('audio', 'video')),
  status TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  answered_at INTEGER,
  ended_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_calls_member ON calls(member_id, created_at);

CREATE TABLE IF NOT EXISTS attempts (
  key TEXT PRIMARY KEY,
  count INTEGER NOT NULL,
  window_start INTEGER NOT NULL
);

-- مواعيد المكالمات: طلب من المشترك أو موعد يحدده المدرب
CREATE TABLE IF NOT EXISTS appointments (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id),
  at INTEGER NOT NULL,
  kind TEXT NOT NULL DEFAULT 'video',
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('requested', 'scheduled', 'done', 'cancelled')),
  requested_by TEXT NOT NULL,
  reminded_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_appt_member ON appointments(member_id, at);
CREATE INDEX IF NOT EXISTS idx_appt_status ON appointments(status, at);

-- الوزن والقياسات
CREATE TABLE IF NOT EXISTS checkins (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id),
  at INTEGER NOT NULL,
  weight REAL,
  waist REAL,
  chest REAL,
  hips REAL,
  arm REAL,
  thigh REAL,
  body_fat REAL,
  note TEXT NOT NULL DEFAULT '',
  added_by TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_checkins_member ON checkins(member_id, at);

-- «تمرّنت اليوم»: يوم واحد لكل مشترك
CREATE TABLE IF NOT EXISTS workouts (
  member_id TEXT NOT NULL REFERENCES users(id),
  day TEXT NOT NULL,
  at INTEGER NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  feeling INTEGER,
  note TEXT NOT NULL DEFAULT '',
  PRIMARY KEY (member_id, day)
);

-- مكتبة التمارين
CREATE TABLE IF NOT EXISTS exercises (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  muscle TEXT NOT NULL,
  type TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  sets TEXT NOT NULL DEFAULT '',
  video_key TEXT,
  video_type TEXT,
  video_size INTEGER,
  cover_key TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_exercises_muscle ON exercises(muscle, position);

-- رفع الملفات الكبيرة على أجزاء
CREATE TABLE IF NOT EXISTS uploads (
  id TEXT PRIMARY KEY,
  key TEXT NOT NULL,
  upload_id TEXT NOT NULL,
  content_type TEXT NOT NULL,
  size INTEGER NOT NULL,
  created_at INTEGER NOT NULL
);

-- تقييم المدرب لالتزام المشترك ونتائجه
CREATE TABLE IF NOT EXISTS ratings (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL REFERENCES users(id),
  commitment INTEGER NOT NULL,
  results INTEGER NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_ratings_member ON ratings(member_id, created_at);

-- الاستبيانات
CREATE TABLE IF NOT EXISTS surveys (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  questions TEXT NOT NULL,
  sent_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  closed_at INTEGER
);
CREATE TABLE IF NOT EXISTS survey_responses (
  survey_id TEXT NOT NULL REFERENCES surveys(id),
  member_id TEXT NOT NULL REFERENCES users(id),
  answers TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (survey_id, member_id)
);

-- تذكيرات المدرب الخاصة
CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY,
  member_id TEXT,
  at INTEGER NOT NULL,
  text TEXT NOT NULL,
  done_at INTEGER,
  notified_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reminders_at ON reminders(done_at, at);

-- سجل التغييرات على ملف المشترك
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  type TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_events_member ON events(member_id, created_at);

-- إشعارات أُرسلت (حتى ما تتكرر)
CREATE TABLE IF NOT EXISTS notices (
  key TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
);
