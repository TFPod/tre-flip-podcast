PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS notification_subscribers (
 id TEXT PRIMARY KEY, email TEXT NOT NULL UNIQUE COLLATE NOCASE,
 status TEXT NOT NULL CHECK(status IN ('pending','active','unsubscribed')),
 wants_episodes INTEGER NOT NULL DEFAULT 1 CHECK(wants_episodes IN (0,1)),
 wants_articles INTEGER NOT NULL DEFAULT 1 CHECK(wants_articles IN (0,1)),
 confirm_token_hash TEXT, unsubscribe_token_hash TEXT NOT NULL,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, confirmed_at TEXT, unsubscribed_at TEXT
);
CREATE INDEX IF NOT EXISTS idx_notification_subscribers_status ON notification_subscribers(status);
CREATE TABLE IF NOT EXISTS notification_push_subscriptions (
 id TEXT PRIMARY KEY, subscriber_id TEXT REFERENCES notification_subscribers(id) ON DELETE CASCADE,
 endpoint TEXT NOT NULL UNIQUE, p256dh TEXT NOT NULL, auth_secret TEXT NOT NULL,
 wants_episodes INTEGER NOT NULL DEFAULT 1 CHECK(wants_episodes IN (0,1)),
 wants_articles INTEGER NOT NULL DEFAULT 1 CHECK(wants_articles IN (0,1)),
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_success_at TEXT
);
CREATE TABLE IF NOT EXISTS notification_events (
 event_key TEXT PRIMARY KEY, event_type TEXT NOT NULL CHECK(event_type IN ('episode','article')),
 title TEXT NOT NULL,url TEXT NOT NULL,summary TEXT NOT NULL DEFAULT '',source_guid TEXT,
 created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS notification_deliveries (
 id TEXT PRIMARY KEY,event_key TEXT NOT NULL REFERENCES notification_events(event_key) ON DELETE CASCADE,
 subscriber_id TEXT NOT NULL,channel TEXT NOT NULL CHECK(channel IN ('email','push','discord')),
 status TEXT NOT NULL CHECK(status IN ('queued','sent','failed','skipped')),
 provider_id TEXT,error_code TEXT,created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,sent_at TEXT,
 UNIQUE(event_key,subscriber_id,channel)
);
CREATE TABLE IF NOT EXISTS notification_settings (
 setting_key TEXT PRIMARY KEY,setting_value TEXT NOT NULL,updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);