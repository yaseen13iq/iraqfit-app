-- المرحلة الرابعة: المنتدى، القصص، ومضات (الفيديوهات السريعة)

-- حساب المنتدى: منفصل عن حساب الدعوة، يسويه المشترك بإيده
CREATE TABLE IF NOT EXISTS forum_users (
  id TEXT PRIMARY KEY,
  user_id TEXT UNIQUE,
  kind TEXT NOT NULL DEFAULT 'user',
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  name TEXT NOT NULL,
  email TEXT,
  pass_hash TEXT,
  avatar_key TEXT,
  bio TEXT NOT NULL DEFAULT '',
  privacy TEXT NOT NULL DEFAULT '{}',
  rules_at INTEGER,
  post_ban_until INTEGER,
  post_ban_reason TEXT,
  priority_until INTEGER,
  priority_scope TEXT,
  featured INTEGER NOT NULL DEFAULT 0,
  hidden INTEGER NOT NULL DEFAULT 0,
  alias TEXT,
  created_at INTEGER NOT NULL,
  last_seen_at INTEGER
);
CREATE TABLE IF NOT EXISTS forum_sessions (
  token_hash TEXT PRIMARY KEY,
  forum_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_forum_sessions ON forum_sessions(forum_id);

CREATE TABLE IF NOT EXISTS posts (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  media TEXT NOT NULL DEFAULT '[]',
  comments_locked INTEGER NOT NULL DEFAULT 0,
  like_count INTEGER NOT NULL DEFAULT 0,
  comment_count INTEGER NOT NULL DEFAULT 0,
  as_alias TEXT,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_posts_time ON posts(deleted_at, created_at);
CREATE INDEX IF NOT EXISTS idx_posts_author ON posts(author_id, created_at);

-- تعليقات المنشورات وومضات
CREATE TABLE IF NOT EXISTS comments (
  id TEXT PRIMARY KEY,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  author_id TEXT NOT NULL,
  body TEXT NOT NULL,
  as_alias TEXT,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_comments_target ON comments(target_type, target_id, created_at);

CREATE TABLE IF NOT EXISTS likes (
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (target_type, target_id, user_id)
);

CREATE TABLE IF NOT EXISTS stories (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  media_key TEXT NOT NULL,
  kind TEXT NOT NULL,
  duration REAL,
  width INTEGER,
  height INTEGER,
  layers TEXT NOT NULL DEFAULT '[]',
  bg TEXT,
  protected INTEGER NOT NULL DEFAULT 1,
  view_count INTEGER NOT NULL DEFAULT 0,
  like_count INTEGER NOT NULL DEFAULT 0,
  as_alias TEXT,
  created_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_stories_live ON stories(deleted_at, expires_at);
CREATE INDEX IF NOT EXISTS idx_stories_author ON stories(author_id, created_at);
CREATE TABLE IF NOT EXISTS story_views (
  story_id TEXT NOT NULL,
  viewer_id TEXT NOT NULL,
  liked INTEGER NOT NULL DEFAULT 0,
  shot INTEGER NOT NULL DEFAULT 0,
  at INTEGER NOT NULL,
  PRIMARY KEY (story_id, viewer_id)
);

CREATE TABLE IF NOT EXISTS reels (
  id TEXT PRIMARY KEY,
  author_id TEXT NOT NULL,
  video_key TEXT NOT NULL,
  cover_key TEXT,
  caption TEXT NOT NULL DEFAULT '',
  duration REAL,
  width INTEGER,
  height INTEGER,
  size INTEGER,
  views INTEGER NOT NULL DEFAULT 0,
  like_count INTEGER NOT NULL DEFAULT 0,
  comment_count INTEGER NOT NULL DEFAULT 0,
  comments_locked INTEGER NOT NULL DEFAULT 0,
  as_alias TEXT,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_reels_time ON reels(deleted_at, created_at);
CREATE INDEX IF NOT EXISTS idx_reels_author ON reels(author_id, created_at);

-- العلاقات: صداقة (طلب وقبول)، متابعة، حظر، إخفاء
CREATE TABLE IF NOT EXISTS friends (
  a TEXT NOT NULL,
  b TEXT NOT NULL,
  status TEXT NOT NULL,
  requested_by TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (a, b)
);
CREATE INDEX IF NOT EXISTS idx_friends_b ON friends(b, status);
CREATE TABLE IF NOT EXISTS follows (
  follower TEXT NOT NULL,
  followee TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (follower, followee)
);
CREATE INDEX IF NOT EXISTS idx_follows_followee ON follows(followee);
CREATE TABLE IF NOT EXISTS blocks (
  blocker TEXT NOT NULL,
  blocked TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (blocker, blocked)
);
CREATE INDEX IF NOT EXISTS idx_blocks_blocked ON blocks(blocked);
-- owner يخفي عن target: قصصه (no_story) أو منشوراته وتعليقاته (no_posts)
CREATE TABLE IF NOT EXISTS hides (
  owner TEXT NOT NULL,
  target TEXT NOT NULL,
  no_story INTEGER NOT NULL DEFAULT 0,
  no_posts INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (owner, target)
);

-- الرسائل الخاصة
CREATE TABLE IF NOT EXISTS dm_threads (
  id TEXT PRIMARY KEY,
  a TEXT NOT NULL,
  b TEXT NOT NULL,
  last_at INTEGER NOT NULL,
  last_preview TEXT,
  last_sender TEXT,
  a_read INTEGER NOT NULL DEFAULT 0,
  b_read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  UNIQUE (a, b)
);
CREATE INDEX IF NOT EXISTS idx_dm_a ON dm_threads(a, last_at);
CREATE INDEX IF NOT EXISTS idx_dm_b ON dm_threads(b, last_at);
CREATE TABLE IF NOT EXISTS dm_messages (
  id TEXT PRIMARY KEY,
  thread_id TEXT NOT NULL,
  sender TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  media_key TEXT,
  media_meta TEXT,
  story_id TEXT,
  created_at INTEGER NOT NULL,
  deleted_at INTEGER
);
CREATE INDEX IF NOT EXISTS idx_dm_msgs ON dm_messages(thread_id, created_at);

CREATE TABLE IF NOT EXISTS reports (
  id TEXT PRIMARY KEY,
  reporter TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT NOT NULL,
  target_author TEXT,
  reason TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  handled_by TEXT,
  handled_at INTEGER,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_reports_status ON reports(status, created_at);

-- التصنيف: المشترك يشارك نتائجه بإيده
CREATE TABLE IF NOT EXISTS rankings (
  forum_id TEXT PRIMARY KEY,
  start_weight REAL,
  current_weight REAL,
  change REAL NOT NULL,
  workouts30 INTEGER NOT NULL DEFAULT 0,
  shared_at INTEGER NOT NULL
);

-- إشعارات المنتدى داخل التطبيق (لايك، تعليق، طلب صداقة...)
CREATE TABLE IF NOT EXISTS forum_notifs (
  id TEXT PRIMARY KEY,
  forum_id TEXT NOT NULL,
  actor_id TEXT,
  type TEXT NOT NULL,
  target_type TEXT,
  target_id TEXT,
  body TEXT,
  read INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_forum_notifs ON forum_notifs(forum_id, created_at);
