CREATE TABLE IF NOT EXISTS tasks (
  id TEXT PRIMARY KEY,
  account_subject TEXT NOT NULL,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 200),
  notes TEXT NOT NULL DEFAULT '',
  due_at TEXT,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low', 'medium', 'high')),
  recurrence TEXT NOT NULL DEFAULT 'none' CHECK(recurrence IN ('none', 'daily', 'weekly', 'monthly')),
  reminder_enabled INTEGER NOT NULL DEFAULT 0 CHECK(reminder_enabled IN (0, 1)),
  reminder_lead_minutes INTEGER NOT NULL DEFAULT 0 CHECK(reminder_lead_minutes BETWEEN 0 AND 43200),
  timezone TEXT NOT NULL DEFAULT 'UTC',
  completed INTEGER NOT NULL DEFAULT 0 CHECK(completed IN (0, 1)),
  completed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
);

CREATE INDEX IF NOT EXISTS idx_tasks_account ON tasks(account_subject, completed, due_at);

CREATE TABLE IF NOT EXISTS task_reminders (
  id TEXT PRIMARY KEY DEFAULT (lower(hex(randomblob(16)))),
  task_id TEXT NOT NULL UNIQUE REFERENCES tasks(id) ON DELETE CASCADE,
  account_subject TEXT NOT NULL,
  notify_at TEXT NOT NULL,
  delivery_status TEXT NOT NULL DEFAULT 'pending'
    CHECK(delivery_status IN ('pending', 'sending', 'sent', 'failed')),
  attempt_count INTEGER NOT NULL DEFAULT 0,
  last_attempt TEXT,
  sent_at TEXT,
  last_error TEXT
);

CREATE INDEX IF NOT EXISTS idx_reminders_due ON task_reminders(delivery_status, notify_at);
CREATE INDEX IF NOT EXISTS idx_reminders_account ON task_reminders(account_subject, delivery_status, notify_at);

CREATE TABLE IF NOT EXISTS login_attempts (
  ip_hash TEXT PRIMARY KEY,
  attempts INTEGER NOT NULL,
  window_started_at INTEGER NOT NULL
);
