const { test } = require('node:test');
const assert = require('node:assert/strict');
const fakeD1 = require('./fake-d1');
const { randomUUID } = require('node:crypto');
const { boot } = require('./helpers/app.cjs');
const delta = (counts = {}, extra = {}) => ({
  counts,
  day: '',
  gift: false,
  claim: [],
  earned: [],
  fit: {},
  ...extra
});
async function fixture() {
  const { handle } = await import('../worker/index.js'),
    { blank } = await import('../worker/progress.js');
  const env = { DB: fakeD1(), ALLOWED_ORIGINS: '*' },
    nick = 'Ａlpha',
    password = 'legacy-owner';
  let now = Date.parse('2026-12-05T14:59:59Z');
  async function post(path, body, method = 'POST') {
    const res = await handle(
      new Request('https://local.test' + path, { method, body: JSON.stringify(body) }),
      env,
      now
    );
    return { status: res.status, ...(await res.json()) };
  }
  const anon = (path, body) => post('/account/' + path, { v: 1, nick, ...body });
  const { token } = await post('/nick', { nick });
  const profile = blank();
  Object.assign(profile.life, { ewgf: 980, days: 6, giftDay: '2026-12-04' });
  profile.attendance = '2026-12-05';
  profile.ach.daily_head_gold = now;
  profile.fit.head = 'daily_head_gold';
  return {
    env,
    nick,
    password,
    token,
    profile,
    anon,
    post,
    advance: (ms) => (now += ms),
    link: () => anon('link', { token, profile, password })
  };
}
test('link and login enforce the 4–20 character password range', async () => {
  for (const length of [3, 4, 20, 21]) {
    const f = await fixture();
    const password = 'a'.repeat(length);
    const status = length >= 4 && length <= 20 ? 200 : 400;
    assert.equal((await f.anon('link', { token: f.token, profile: f.profile, password })).status, status);
    assert.equal((await f.anon('login', { password })).status, status);
  }
});
test('legacy link, canonical identity, remote ownership, bounded sessions and atomic import', async () => {
  const f = await fixture(),
    { nick, token, profile, password, post, anon } = f;
  await post('/posts', { nick, token, text: 'before' });
  await post('/submit', {
    nick,
    token,
    board: 'wave10',
    score: 4,
    tie: 4,
    win: 12,
    lang: 'ko',
    detail: { dashes: 40, chain: 4 }
  });
  assert.equal((await anon('link', { token: 'wrong', password, profile })).status, 403);
  const linked = await f.link();
  assert.equal(linked.status, 200);
  assert.equal((await f.link()).status, 409);
  assert.equal((await anon('login', { password: 'different-password' })).status, 403);
  const login = await anon('login', { nick: 'alpha', password });
  assert.equal(login.nick, nick);
  assert.deepEqual(login.profile, linked.profile);
  assert.equal(login.profile.life.days, 6);
  assert.equal(login.profile.fit.head, 'daily_head_gold');
  assert.notEqual(login.token, token);
  assert.equal(
    (await post('/edit', { nick, token: login.token, kind: 'post', id: 1, text: 'after' })).status,
    200
  );
  assert.equal((await post('/score', { nick, token: login.token, board: 'wave10' }, 'DELETE')).deleted, 1);
  assert.equal((await anon('logout', { token: login.token })).status, 200);
  assert.equal((await anon('profile', { token: login.token })).status, 403);
  f.advance(61000);
  assert.equal((await post('/posts', { nick, token, text: 'old app' })).status, 200);
  f.advance(31 * 86400000);
  assert.equal((await anon('profile', { token: linked.token })).status, 403);
});
test('one-step registration preserves guest progress and password change revokes other sessions', async () => {
  const f = await fixture(),
    password = 'first-pass',
    nick = 'BrandNew';
  const register = (name) => f.anon('register', { nick: name, password, profile: f.profile });
  assert.equal((await register(f.nick)).error, 'taken');
  const [r, s] = await Promise.all([register(nick), register(nick)]);
  assert.deepEqual([r.status, s.status].sort(), [200, 409]);
  const self = r.status === 200 ? r : s;
  assert.equal(self.profile.life.ewgf, 980);
  const other = await f.anon('login', { nick, password });
  const change = (token, old) => f.anon('password', { nick, token, password: old, newPassword: 'next-pass' });
  assert.equal((await change(self.token, 'wrong-pass')).status, 403);
  assert.equal((await change(f.token, password)).status, 403);
  assert.equal((await change(self.token, password)).status, 200);
  assert.equal((await f.anon('profile', { nick, token: other.token })).status, 403);
  assert.equal((await f.anon('login', { nick, password })).status, 403);
  assert.deepEqual((await f.anon('login', { nick, password: 'next-pass' })).profile, self.profile);
  assert.equal((await f.anon('profile', { nick, token: self.token })).status, 200);
});
test('two devices, lost acknowledgement, combined thresholds, KST day/gift, claim and generation barrier', async () => {
  const f = await fixture(),
    { token } = await f.link(),
    a = randomUUID(),
    b = randomUUID();
  const send = (device, seq, d) => f.anon('sync', { token, device, seq, generation: 1, delta: d });
  const day = '2026-12-05',
    changes = delta({ ewgf: 10, maxChain: 9 }, { day, gift: true });
  const [r, s] = await Promise.all([send(a, 1, changes), send(b, 1, changes)]);
  assert.equal(r.status, 200);
  assert.equal(s.status, 200);
  let p = (await send(a, 1, changes)).profile;
  assert.equal(p.life.ewgf, 1000);
  assert.equal(p.life.maxChain, 9);
  assert.equal(p.life.days, 6);
  assert.equal(p.pendingRewards.filter((j) => j.id === 'devil_top').length, 1);
  assert.equal(p.pendingRewards.filter((j) => j.kind === 'daily').length, 1);
  assert.equal((await send(a, 3, delta())).error, 'gap');
  f.advance(2000);
  const tomorrow = delta({}, { day: '2026-12-06', gift: true, claim: ['devil_top'], fit: { top: 'devil_top' } });
  await Promise.all([send(a, 2, tomorrow), send(b, 2, tomorrow)]);
  p = (await send(a, 2, tomorrow)).profile;
  assert.equal(p.life.days, 7);
  assert.equal(p.pendingRewards.filter((j) => j.kind === 'daily').length, 2);
  assert.equal(p.fit.top, 'devil_top');
  assert.ok(p.ach.devil_top);
  assert.equal((await send(a, 3, delta({ ewgf: -1 }))).status, 400);
  assert.equal((await send(a, 3, delta({ nickToken: 3 }))).status, 400);
  const reset = await f.anon('reset', { token, generation: 1, confirm: true });
  assert.equal(reset.generation, 2);
  p = (await send(a, 3, changes)).profile;
  assert.equal(p.life.ewgf, 0);
  assert.deepEqual(p.pendingRewards, []);
});
test('only the request that reserves a daily gift owns its arrival notice, including after retry', async () => {
  const f = await fixture(),
    { token } = await f.link();
  const gift = {
    token,
    device: randomUUID(),
    seq: 1,
    generation: 1,
    giftRequest: randomUUID(),
    delta: delta({}, { day: '2026-12-05', gift: true })
  };
  for (const request of [gift, gift, { ...gift, device: randomUUID(), giftRequest: randomUUID() }]) {
    const res = await f.anon('sync', request);
    assert.equal(res.status, 200);
    assert.deepEqual(
      res.profile.pendingRewards.filter((j) => j.kind === 'daily').map((j) => j.giftRequest),
      [gift.giftRequest]
    );
  }
});
test('two tab changes coalesce until frozen, later writes survive a lost response', () => {
  const a = boot(),
    row = { seq: 0, queue: [] };
  a.appendDelta(row, delta({ ewgf: 3, maxChain: 8 }));
  a.appendDelta(row, delta({ ewgf: 4, maxChain: 5 }));
  assert.deepEqual({ ...row.queue[0].delta.counts }, { ewgf: 7, maxChain: 8 });
  row.queue[0].frozen = true;
  a.appendDelta(row, delta({ ewgf: 2 }));
  assert.equal(row.queue[0].delta.counts.ewgf, 7);
  assert.equal(row.queue[1].seq, 2);
});

test('additive D1 migration can be reapplied without touching registered nicknames or posts', () => {
  const fs = require('node:fs'),
    path = require('node:path'),
    { DatabaseSync } = require('node:sqlite');
  const read = (f) => fs.readFileSync(path.join(__dirname, '../worker', f), 'utf8');
  const schema = read('schema.sql'),
    migration = read('migrate-2026-12-05-accounts.sql').trim();
  assert.ok(schema.trimEnd().endsWith(migration));
  const db = new DatabaseSync(':memory:');
  db.exec(schema.slice(0, schema.indexOf(migration)));
  db.prepare('INSERT INTO nicks(key,nick,token,created_at) VALUES (?,?,?,?)').run('legacy', 'Legacy', 'old', 1);
  db.prepare('INSERT INTO posts(nick,text,created_at) VALUES (?,?,?)').run('Legacy', 'hello', 1);
  db.exec(migration);
  db.exec(migration);
  const plan = db
    .prepare(
      'EXPLAIN QUERY PLAN DELETE FROM account_sessions WHERE key=? AND digest<>? AND EXISTS (SELECT 1 FROM account_auth WHERE key=? AND verifier=?)'
    )
    .all('legacy', 'keep', 'legacy', 'verified');
  assert.ok(plan.some((row) => /SEARCH account_sessions USING INDEX account_sessions_key/.test(row.detail)));
  assert.ok(!plan.some((row) => /SCAN account_sessions/.test(row.detail)));
  assert.equal(db.prepare('SELECT token FROM nicks WHERE key=?').get('legacy').token, 'old');
  assert.equal(db.prepare('SELECT text FROM posts').get().text, 'hello');
  assert.equal(db.prepare('SELECT count(*) AS n FROM account_auth').get().n, 0);
  db.close();
});
test('account routes reject oversized UTF-8 and unknown fields, throttle login, never expose secret material', async () => {
  const f = await fixture(),
    { token } = await f.link();
  assert.equal((await f.anon('login', { password: '가'.repeat(9000) })).status, 413);
  assert.equal((await f.anon('profile', { token, extra: true })).status, 400);
  assert.equal((await f.anon('reset', { token, generation: 1, confirm: false })).status, 400);
  f.env.NICK_LIMIT = { limit: async () => ({ success: false }) };
  assert.equal((await f.anon('login', { password: f.password })).status, 429);
  const profile = await f.anon('profile', { token });
  assert.deepEqual(Object.keys(profile).sort(), ['generation', 'profile', 'revision', 'status']);
  const s = f.env.DB.db.prepare('SELECT digest FROM account_sessions').get();
  assert.notEqual(s.digest, token);
});

test('stale reset preserves newer counts and future dates cannot block a device stream', async () => {
  const f = await fixture(),
    { token } = await f.link(),
    device = randomUUID();
  const requestId = randomUUID();
  const reset = (id = requestId) => f.anon('reset', { token, requestId: id, generation: 1, confirm: true });
  assert.equal((await reset()).applied, true);
  const sync = (seq, d) => f.anon('sync', { token, generation: 2, device, seq, delta: d });
  const future = delta({ ewgf: 7 }, { day: '2027-01-15', gift: true });
  const first = await sync(1, future);
  assert.equal(first.profile.life.giftDay, '2026-12-05');
  assert.equal(first.profile.life.days, 1);
  const replay = await reset();
  assert.equal(replay.applied, true);
  assert.equal(replay.resetGeneration, 2);
  assert.equal(replay.profile.life.ewgf, 7);
  const stale = await reset(randomUUID());
  assert.equal(stale.status, 409);
  assert.equal(stale.error, 'generation');
  assert.equal(stale.profile.life.ewgf, 7);
  assert.equal(stale.generation, 2);
  assert.equal((await sync(1, future)).profile.life.ewgf, 7);
  const next = await sync(2, delta({ ewgf: 1 }, { day: '2026-12-05', gift: true }));
  assert.equal(next.profile.life.ewgf, 8);
  assert.equal(next.profile.pendingRewards.filter((j) => j.kind === 'daily').length, 1);
  assert.equal((await sync(3, delta({}, { day: '2027-02-30' }))).status, 400);
});

test('app and Worker agree on every progress field, item slot and achievement boundary', async () => {
  const a = boot(),
    w = await import('../worker/progress.js'),
    today = '2026-12-05';
  const plain = (x) => JSON.parse(JSON.stringify(x));
  assert.deepEqual(w.blank().life, plain(a.lifeDefault()));
  assert.deepEqual(
    Object.keys(w.blank().life)
      .filter((k) => !['giftDay', 'trials'].includes(k))
      .sort(),
    [...a.LIFE_KEYS].sort()
  );
  assert.deepEqual(Object.keys(w.blank().life.trials).sort(), [...a.TRIAL_MODES].sort());
  for (const k of [...a.LIFE_KEYS.filter((k) => k !== 'days'), ...a.TRIAL_MODES])
    w.validateDelta(delta({ [k]: 1 }), today);
  assert.deepEqual(w.blank().fit, plain(a.fitDefault()));
  assert.deepEqual(Object.fromEntries(w.items.map((id) => [id, w.slotOf(id)])), plain(a.ITEM_SLOT));
  const seed = w.blank();
  seed.pendingRewards = w.items.map((id) => ({
    id,
    kind: a.DAILY_IDS.includes(id) ? 'daily' : 'ach',
    at: 1,
    day: 0
  }));
  const imported = w.importProfile(seed, today, 1);
  assert.deepEqual(imported.pendingRewards, seed.pendingRewards);
  const recordStats = {
    thunder_legs: ['wave10', 'dashes'],
    thunder_shoes: ['rush30', 'score'],
    devil_shoes: ['rush30', 'score']
  };
  for (const [id, definition] of Object.entries(a.ACH)) {
    for (const n of [definition.target - 1, definition.target]) {
      const record = recordStats[id];
      if (record) {
        a.store.records[record[0]] = [{ [record[1]]: n }];
        const earned = Object.keys(recordStats).filter((k) => a.ACH[k].stat(a.store.life) >= a.ACH[k].target);
        const d = delta({}, { earned });
        w.validateDelta(d, today);
        assert.equal(
          w.merge(w.blank(), d, false, false, 1).pendingRewards.some((j) => j.id === id),
          n === definition.target,
          id
        );
        a.store.records[record[0]] = [];
        continue;
      }
      // Vary each field independently, including the two-strike minimum and per-mode trial counts.
      for (const stat of [...a.LIFE_KEYS, ...a.TRIAL_MODES, 'both']) {
        const p = w.blank();
        if (stat === 'both') p.life.tongbal = p.life.hellsweep = n;
        else if (a.TRIAL_MODES.includes(stat)) p.life.trials[stat] = n;
        else p.life[stat] = n;
        const expected = definition.stat(p.life) >= definition.target;
        assert.equal(
          w.merge(p, delta(), false, false, 1).pendingRewards.some((j) => j.id === id),
          expected,
          id + ' ' + stat + ' ' + n
        );
      }
    }
  }
  assert.notEqual(a.accountRevisionKey('ab'), 'wave-ewgf-dojo-v1-account-ab-revision');
});
