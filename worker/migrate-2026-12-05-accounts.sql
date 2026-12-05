
CREATE TABLE IF NOT EXISTS account_auth (
  key TEXT PRIMARY KEY REFERENCES nicks(key) ON DELETE CASCADE, salt TEXT NOT NULL,
  iterations INTEGER NOT NULL, verifier TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS account_sessions (
  digest TEXT PRIMARY KEY, key TEXT NOT NULL REFERENCES account_auth(key) ON DELETE CASCADE, expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS account_sessions_key ON account_sessions(key);
CREATE INDEX IF NOT EXISTS account_sessions_expiry ON account_sessions(expires);
CREATE TABLE IF NOT EXISTS account_resets (
  key TEXT NOT NULL REFERENCES account_auth(key) ON DELETE CASCADE,
  generation INTEGER NOT NULL, request_id TEXT NOT NULL,
  PRIMARY KEY(key, generation)
);
CREATE TABLE IF NOT EXISTS account_progress (
  key TEXT PRIMARY KEY REFERENCES account_auth(key) ON DELETE CASCADE, generation INTEGER NOT NULL DEFAULT 1,
  revision INTEGER NOT NULL DEFAULT 0, profile TEXT NOT NULL,
  device TEXT, seq INTEGER, attendance TEXT, gift TEXT
);
CREATE TABLE IF NOT EXISTS account_devices (
  key TEXT NOT NULL REFERENCES account_progress(key) ON DELETE CASCADE, generation INTEGER NOT NULL, device TEXT NOT NULL, seq INTEGER NOT NULL,
  PRIMARY KEY(key,generation,device)
);
CREATE TABLE IF NOT EXISTS account_days (
  key TEXT NOT NULL REFERENCES account_progress(key) ON DELETE CASCADE, generation INTEGER NOT NULL, day TEXT NOT NULL, gift INTEGER NOT NULL,
  PRIMARY KEY(key,generation,day)
);
-- The revision check and its receipts are one SQLite statement, including under retries.
CREATE TRIGGER IF NOT EXISTS account_progress_receipt AFTER UPDATE ON account_progress
BEGIN
  INSERT INTO account_devices(key,generation,device,seq)
    SELECT NEW.key,NEW.generation,NEW.device,NEW.seq WHERE NEW.device IS NOT NULL
    ON CONFLICT(key,generation,device) DO UPDATE SET seq=excluded.seq;
  INSERT INTO account_days(key,generation,day,gift)
    SELECT NEW.key,NEW.generation,NEW.attendance,0 WHERE NEW.attendance IS NOT NULL
    ON CONFLICT DO NOTHING;
  INSERT INTO account_days(key,generation,day,gift)
    SELECT NEW.key,NEW.generation,NEW.gift,1 WHERE NEW.gift IS NOT NULL
    ON CONFLICT(key,generation,day) DO UPDATE SET gift=1;
END;
CREATE TRIGGER IF NOT EXISTS account_progress_reset AFTER UPDATE OF generation ON account_progress
WHEN OLD.generation <> NEW.generation
BEGIN
  DELETE FROM account_devices WHERE key=NEW.key AND generation<NEW.generation;
  DELETE FROM account_days WHERE key=NEW.key AND generation<NEW.generation;
END;
