-- Mishima Dojo backend (Cloudflare D1 / SQLite). Idempotent: safe to re-run.
-- Apply: npx wrangler d1 execute mishima-dojo-board --remote --file=schema.sql
CREATE TABLE IF NOT EXISTS scores (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  week       TEXT    NOT NULL,             -- season key the Worker reads/writes (SEASON): 's2' since the 2026-10-16 replay release, 'all' 2026-09-14 … then (kept, unlisted). Was the Monday of the KST week 'YYYY-MM-DD'; see migrate-2026-09-14-alltime.sql
  board      TEXT    NOT NULL,             -- a key of BOARDS in index.js: wave10 | wave5 | ewgf20 | combo10 | rush30 | bd10 | …
  nick       TEXT    NOT NULL,             -- 2..12 code points
  score      REAL    NOT NULL,             -- primary metric, higher wins (wave10: dash/s, wave5: −centiseconds so the fastest is highest — 1.23 s = -123, rush30: points, bd10: metres, EWGF boards: success %)
  tie        REAL    NOT NULL DEFAULT 0,   -- secondary metric, higher wins (wave10 · wave5: best chain, ewgf20: -|mean offset|, combo10: mean dash/s)
  detail     TEXT    NOT NULL DEFAULT '{}',-- JSON: wave10 {dashes,chain} · wave5 {chain} · ewgf20 {hits,target,mean} · combo10 {hits,target,mean,dps}
  win        INTEGER NOT NULL,             -- EWGF window in ms: 8 / 12 / 15
  lang       TEXT    NOT NULL DEFAULT 'ko',
  created_at INTEGER NOT NULL              -- epoch ms
);
CREATE INDEX IF NOT EXISTS scores_rank ON scores(week, board, score DESC, tie DESC, id ASC);
-- One row per nick per board per season (2026-09-12 decision; a single season 'all' since 2026-09-14): /submit upserts and keeps the better result.
CREATE UNIQUE INDEX IF NOT EXISTS scores_nick ON scores(week, board, nick);

-- Claimed nicknames: key = NFKC-lowercased nick (unique), token = secret the claiming browser keeps (localStorage).
CREATE TABLE IF NOT EXISTS nicks (
  key        TEXT PRIMARY KEY,
  nick       TEXT    NOT NULL,             -- display spelling as claimed
  token      TEXT    NOT NULL,             -- 48 hex chars; scores/posts must present it
  created_at INTEGER NOT NULL
);

-- Shadow-banned nicknames (2026-09-13): their scores stay stored and keep being accepted (the banned browser sees the board as if
-- it were not banned), but /top skips them for everyone else. The filter hides scores.nick equal to `nick` here or to the registered
-- spelling of `key` in nicks. Admin-only routes POST/DELETE/GET /ban manage this table; DELETE /ban restores the rows.
CREATE TABLE IF NOT EXISTS bans (
  key        TEXT PRIMARY KEY,              -- NFKC-lowercased nick, same key as nicks.key
  nick       TEXT    NOT NULL,              -- registered spelling when the key is claimed, else the spelling the admin gave (legacy rows match exactly)
  created_at INTEGER NOT NULL
);

-- Visit counter: one row per KST day, n = visits counted that day (the app counts each browser once per day).
CREATE TABLE IF NOT EXISTS visits (
  day TEXT PRIMARY KEY,                    -- 'YYYY-MM-DD' (KST)
  n   INTEGER NOT NULL DEFAULT 0
);

-- Message board: nickname + one line of text, newest first. Replies are one level deep and oldest first under each post.
-- edited_at / deleted (2026-10-16, 결정 40(post-edit)): an existing database gets them from migrate-2026-10-16-post-edit.sql (run once, before the Worker).
CREATE TABLE IF NOT EXISTS posts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  nick       TEXT    NOT NULL,             -- 2..12 code points
  text       TEXT    NOT NULL,             -- 1..200 code points, whitespace collapsed ('' once deleted)
  created_at INTEGER NOT NULL,             -- epoch ms
  edited_at  INTEGER,                      -- epoch ms of the author's last edit or delete, NULL if never
  deleted    INTEGER NOT NULL DEFAULT 0    -- 1 = the author deleted it while others' replies stayed: shown as a placeholder
);

-- Replies (2026-09-14): many one-level replies per post. The Worker removes these before deleting the parent post.
CREATE TABLE IF NOT EXISTS replies (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  post_id    INTEGER NOT NULL,
  nick       TEXT    NOT NULL,             -- 2..12 code points
  text       TEXT    NOT NULL,             -- 1..200 code points, whitespace collapsed
  created_at INTEGER NOT NULL,             -- epoch ms
  edited_at  INTEGER                       -- epoch ms of the author's last edit, NULL if never (2026-10-16)
);
CREATE INDEX IF NOT EXISTS replies_post_id ON replies (post_id, id);

-- Post votes (2026-09-13): one row per (post, nickname); v = 1 like / -1 dislike. /posts aggregates them into up/down,
-- POST /vote sets/clears the caller's row (PRIMARY KEY = one vote per nick per post), DELETE /posts/:id removes the post's rows.
CREATE TABLE IF NOT EXISTS votes (
  post_id    INTEGER NOT NULL,
  key        TEXT    NOT NULL,              -- nicks.key of the voter (NFKC-lowercased nick)
  v          INTEGER NOT NULL,              -- 1 | -1
  created_at INTEGER NOT NULL,              -- epoch ms of the last set/change
  PRIMARY KEY (post_id, key)
);

-- Replays (2026-10-16, 결정 39(replay)): the recorded inputs of a run, kept only while its scores row sits in the board's public top 10.
-- /submit writes or drops them when a stored best changes; DELETE /score and DELETE /scores/:id remove the row's replay with it.
CREATE TABLE IF NOT EXISTS replays (
  score_id   INTEGER PRIMARY KEY,           -- scores.id of the run
  board      TEXT    NOT NULL,
  data       TEXT    NOT NULL,              -- JSON {v:1,board,ev:[Δt µs, code …],char,moves,win,init,seed,hits} (≤ 60000 chars)
  created_at INTEGER NOT NULL               -- epoch ms
);
CREATE INDEX IF NOT EXISTS replays_board ON replays(board);

-- Daily content totals (KST). A locale is not part of the page identity.
CREATE TABLE IF NOT EXISTS pageviews (
  day TEXT NOT NULL,
  page TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, page)
) WITHOUT ROWID;

-- Source buckets contain a fixed label or a known internal page, never full referrer URLs.
CREATE TABLE IF NOT EXISTS pageview_sources (
  day TEXT NOT NULL,
  page TEXT NOT NULL,
  source TEXT NOT NULL,
  n INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, page, source)
) WITHOUT ROWID;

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
