// Backend Worker tests: node --test tests/board.test.cjs (no deps; handler called directly with tests/fake-d1.js = real SQLite + worker/schema.sql)
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {pathToFileURL} = require('node:url');
const path = require('node:path');
const fs = require('node:fs');
const fakeD1 = require('./fake-d1');
const worker = () => import(pathToFileURL(path.join(__dirname, '../worker/index.js')).href);
const NOW = Date.UTC(2026, 8, 12, 3, 0);           // Sat 2026-09-12 12:00 KST
const ORIGIN = 'https://sinseonghyeon.github.io';  // the site's origin (worker default allow-list); every test request carries it unless overridden
const req = (p, init = {}) => new Request('https://board.test' + p, {...init, headers: {origin: ORIGIN, ...(init.headers || {})}});
const post = (p, body, now = NOW, headers = {}) => async (w, env) => w.handle(req(p, {method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body)}), env, now);
const submit = (body, now) => post('/submit', body, now);
const entry = (over = {}) => ({board: 'wave10', nick: 'alpha', score: 4.2, tie: 12, win: 12, lang: 'ko', detail: {dashes: 42, chain: 12}, ...over});
// Claim a nickname and return its token; `owned(env)` gives a submit/post helper that attaches the right token for each nick.
const claim = async (w, env, nick, now = NOW) => { const r = await post('/nick', {nick}, now)(w, env); const j = await r.json(); return {status: r.status, ...j}; };
const owned = (w, env) => { const tokens = {}; return {
  async submit(over = {}, now = NOW) { const e = entry(over); tokens[e.nick] ??= (await claim(w, env, e.nick, now)).token; return submit({...e, token: tokens[e.nick]}, now)(w, env); },
  async post(body, now = NOW, headers = {}) { tokens[body.nick] ??= (await claim(w, env, body.nick, now)).token; return post('/posts', {...body, token: tokens[body.nick]}, now, headers)(w, env); },
  async reply(body, now = NOW, headers = {}) { tokens[body.nick] ??= (await claim(w, env, body.nick, now)).token; return post('/reply', {...body, token: tokens[body.nick]}, now, headers)(w, env); },
  tokens}; };
const ch = code => String.fromCharCode(code);

test('popular pages use seven KST days, exclude the lobby and only count known page IDs', async () => {
  const w = await worker(), env = {DB:fakeD1()};
  const day = 86400000;
  const midnight = Date.UTC(2026, 10, 28, 15, 0);
  const insert = env.DB.db.prepare('INSERT INTO pageviews (day,page,n) VALUES (?,?,?)');
  insert.run(w.dayKey(midnight - 7 * day), 'guide/wsc/', 500);
  insert.run(w.dayKey(midnight - 6 * day), 'guide/wsc/', 7);
  insert.run(w.dayKey(midnight), 'lobby', 1000);
  insert.run(w.dayKey(midnight + day), 'guide/wsc/', 250);
  assert.equal((await post('/pageviews', {page:'unknown'}, midnight)(w, env)).status, 400);
  assert.equal((await post('/pageviews', {page:'practice'}, midnight, {origin:'https://other.test'})(w, env)).status, 403);
  const denied = {...env,PAGE_VIEW_LIMIT:{limit:async()=>({success:false})}};
  assert.equal((await post('/pageviews', {page:'practice'}, midnight)(w, denied)).status, 429);
  const hits = await Promise.all(Array.from({length:8}, () => post('/pageviews', {page:'practice'}, midnight)(w, env)));
  assert.ok(hits.every(response => response.status===204));
  const get = now => w.handle(req('/pageviews'), env, now).then(r=>r.json());
  assert.deepEqual(await get(midnight), {
    day:'2026-11-29', pages:[
      {page:'practice', views:8, average:8/7, today:8},
      {page:'guide/wsc/', views:7, average:1, today:0},
    ],
  });
  const reads = env.DB.queries.filter(q=>q.includes('SUM(n) AS views')).length;
  await get(midnight + 1000);
  assert.equal(env.DB.queries.filter(q=>q.includes('SUM(n) AS views')).length, reads);
  assert.deepEqual((await get(midnight + day)).pages.map(p=>[p.page,p.views,p.today]), [['guide/wsc/',250,250],['practice',8,0]]);
});

test('page source reports are private, validate source labels and preserve historic popularity totals',async()=>{
  const w=await worker(), env={DB:fakeD1(),ADMIN_TOKEN:'test-admin'};
  const counts = path => w.handle(req(path,{headers:{authorization:'Bearer test-admin'}}),env,NOW);
  const page = 'guide/backdash/';
  const path = '/admin/pageviews?days=7&page='+encodeURIComponent(page);
  assert.equal((await w.handle(req(path),env,NOW)).status,403);
  assert.equal((await counts('/admin/pageviews?days=31')).status,400);
  assert.equal((await counts('/admin/pageviews?page=unknown')).status,400);
  for (const source of ['https://google.com/?q=private','internal:private/',null]) {
    assert.equal((await post('/pageviews',{page,source})(w,env)).status,400);
  }
  for (const source of ['youtube','youtube','internal:lobby','direct',undefined]) {
    assert.equal((await post('/pageviews',{page,source})(w,env)).status,204);
  }
  await post('/pageviews',{page:'practice',source:'google'})(w,env);
  const report = await (await counts(path)).json();
  assert.deepEqual(report,{from:w.dayKey(NOW-6*86400000),through:w.dayKey(NOW),rows:[
    {page,source:'youtube',views:2},
    {page,source:'direct',views:1},
    {page,source:'internal:lobby',views:1},
    {page,source:'legacy',views:1},
  ]});
  const publicRows = await (await w.handle(req('/pageviews'),env,NOW)).json();
  assert.deepEqual(publicRows.pages[0],{page,views:5,average:5/7,today:5});
  assert.equal((await (await counts('/admin/pageviews')).json()).rows.length,5);
});

test('leaderboard ban lookup uses indexed nickname searches instead of scanning every registered nickname',async()=>{
  const w=await worker(), env={DB:fakeD1()};
  await w.handle(req('/top?board=wave10'),env,NOW);
  const sql=env.DB.queries.find(q=>q.startsWith('WITH ranked'));
  const plan=env.DB.db.prepare('EXPLAIN QUERY PLAN '+sql).all('all','wave10','',10,'').map(r=>r.detail);
  assert.ok(plan.some(d=>/SEARCH n USING INDEX .*\(key=\?\)/.test(d)),plan.join('\n'));
  assert.ok(!plan.some(d=>/^SCAN n(?:\s|$)/.test(d)),plan.join('\n'));
});

test('season key is the constant "s2" (no scheduled reset; one new season with replays, 결정 19(cumulative-ranking)); the KST week and day helpers still flip at 15:00 UTC', async () => {
  const w = await worker();
  assert.equal(w.SEASON, 's2');
  for (const t of [0, NOW, Date.UTC(2026, 8, 13, 15, 0), Date.UTC(2030, 0, 1)]) assert.equal(w.seasonKey(t), 's2', String(t));
  assert.equal(w.weekKey(Date.UTC(2026, 8, 13, 14, 59)), '2026-09-07');
  assert.equal(w.weekKey(Date.UTC(2026, 8, 13, 15, 0)), '2026-09-14');
  assert.equal(w.weekKey(Date.UTC(2026, 8, 6, 15, 0)), '2026-09-07');
  assert.equal(w.weekKey(Date.UTC(1970, 0, 1)), '1969-12-29');
  assert.equal(w.dayKey(Date.UTC(2026, 8, 12, 14, 59)), '2026-09-12'); assert.equal(w.dayKey(Date.UTC(2026, 8, 12, 15, 0)), '2026-09-13');
});

test('new season s2 (2026-10-16, 결정 19(cumulative-ranking)): the old season\'s rows stay in the table but leave /top, ranks, cut10 and crowns; the same nick enters afresh', async () => {
  const w = await worker(), env = {DB: fakeD1(), ALLOWED_ORIGINS: '*'}, me = owned(w, env);
  const old = env.DB.db.prepare("INSERT INTO scores (week, board, nick, score, tie, win, lang, detail, created_at) VALUES ('all', 'wave10', ?, ?, 0, 12, 'ko', '{}', 1)");
  old.run('alpha', 9.9); old.run('oldtimer', 9.5);
  const empty = await (await w.handle(new Request('http://x/top?board=wave10'), env, NOW)).json();
  assert.deepEqual([empty.total, empty.rows.length, empty.cut10], [0, 0, null], 'the old season is not listed');
  const out = await (await me.submit(entry({nick: 'alpha', score: 4.2}), NOW)).json();
  assert.equal(out.ok, true); assert.equal(out.rank, 1); assert.equal(out.total, 1); assert.equal(out.improved, true, 'a lower score than the old season\'s best still enters the new one');
  assert.deepEqual(env.DB.rows.map(r => [r.week, r.nick, r.score]), [['all', 'alpha', 9.9], ['all', 'oldtimer', 9.5], ['s2', 'alpha', 4.2]], 'old rows are kept, not deleted');
  await me.post({nick: 'oldtimer', text: 'hello'});
  const posts = await (await w.handle(new Request('http://x/posts'), env, NOW)).json();
  assert.equal(posts.crowns.oldtimer, undefined, 'no crown from the old season');
});
test('migration 2026-09-14: weekly rows collapse to one best per nick per board under the season key "all", idempotently', async () => {
  const w = await worker(); const env = {DB: fakeD1()};
  const ins = (week, board, nick, score, tie, at) => env.DB.db.prepare('INSERT INTO scores (week,board,nick,score,tie,detail,win,lang,created_at) VALUES (?,?,?,?,?,?,?,?,?)').run(week, board, nick, score, tie, '{}', 12, 'ko', at);
  ins('2026-09-07', 'wave10', 'alpha', 4.2, 12, 1); ins('2026-09-14', 'wave10', 'alpha', 5.0, 3, 2);   // the later week is better → kept
  ins('2026-09-07', 'wave10', 'bravo', 6.0, 1, 3); ins('2026-09-14', 'wave10', 'bravo', 5.5, 9, 4);    // the earlier week is better → kept
  ins('2026-09-07', 'wave10', 'charlie', 5.0, 3, 5); ins('2026-09-14', 'wave10', 'charlie', 5.0, 3, 6); // exact tie → the older row (lower id) stays, like BY_RANK
  ins('2026-09-07', 'ewgf20', 'alpha', 90, -1, 7);                                                       // another board: its own best
  ins('all', 'wave10', 'delta', 7.0, 0, 8);                                                              // written by the new Worker before the migration ran → untouched
  const sql = fs.readFileSync(path.join(__dirname, '../worker/migrate-2026-09-14-alltime.sql'), 'utf8');
  env.DB.db.exec(sql); env.DB.db.exec(sql);
  assert.deepEqual(env.DB.rows.map(r => [r.id, r.week, r.board, r.nick, r.score]),
    [[2, 'all', 'wave10', 'alpha', 5], [3, 'all', 'wave10', 'bravo', 6], [5, 'all', 'wave10', 'charlie', 5], [7, 'all', 'ewgf20', 'alpha', 90], [8, 'all', 'wave10', 'delta', 7]]);
  // these 'all' rows were the board until 2026-10-16; since season s2 they stay in the table unlisted (the new-season test above)
  assert.equal((await (await w.handle(req('/top?board=wave10&nick=alpha'), env, NOW)).json()).total, 0);
});

test('validate normalises the nickname and rejects out-of-range or malformed entries', async () => {
  const {validate, cleanText} = await worker();
  assert.equal(validate(entry({nick: '  al   pha  '})).value.nick, 'al pha');
  assert.deepEqual(validate(entry({lang: 'xx', detail: {dashes: 42, chain: 12, extra: 1}})).value, {board: 'wave10', nick: 'alpha', score: 4.2, tie: 12, win: 12, lang: 'ko', detail: {dashes: 42, chain: 12}});
  assert.equal(validate(entry({nick: '한글닉네임열두글자까지만'})).value.nick, '한글닉네임열두글자까지만');
  const bad = {
    board: entry({board: 'free'}), nick: entry({nick: 'a'}), 'nick long': entry({nick: '1234567890123'}), 'nick ctrl': entry({nick: 'a' + ch(0) + 'b'}), 'nick zwsp': entry({nick: 'ab' + ch(0x200b) + 'cd'}),
    score: entry({score: 21}), 'score nan': entry({score: 'a'}), tie: entry({tie: -1}), win: entry({win: 10}), 'detail.chain': entry({detail: {dashes: 1}}),
    'detail.mean': entry({board: 'ewgf20', tie: -3, detail: {hits: 20, target: 20, mean: 501}}), body: null, 'detail.target': entry({board: 'combo10', tie: 5, detail: {hits: 3, target: 20, mean: 0, dps: 5}}),
  };
  for (const [k, v] of Object.entries(bad)) assert.equal(validate(v).error, k.split(' ')[0], k);
  assert.equal(validate(entry({board: 'ewgf20', score: 85, tie: -2.5, detail: {hits: 17, target: 20, mean: -2.5}})).error, undefined);
  assert.equal(validate(entry({board: 'combo10', score: 70, tie: 5.5, detail: {hits: 7, target: 10, mean: 1, dps: 5.5}})).error, undefined);
  assert.equal(validate(entry({board: 'rush30', score: 87, tie: 9, detail: {kills: 9, whiffs: 4, dashPts: 42}})).error, undefined);
  assert.equal(validate(entry({board: 'rush30', score: 87, tie: 9, detail: {kills: 9, whiffs: 4}})).error, 'detail.dashPts');
  assert.equal(validate(entry({board: 'rush30', score: 2001, tie: 9, detail: {kills: 9, whiffs: 4, dashPts: 42}})).error, 'score');
  assert.equal(validate(entry({board: 'bd10', score: 23.4, tie: 12, detail: {dashes: 26, top: 12, chain: 9}})).error, undefined);
  assert.equal(validate(entry({board: 'bd10', score: 23.4, tie: 12, detail: {dashes: 26, chain: 9}})).error, 'detail.top');
  assert.equal(validate(entry({board: 'bd10', score: 61, tie: 12, detail: {dashes: 26, top: 12, chain: 9}})).error, 'score');
  assert.equal(cleanText('  a \n b  ', 200), 'a b'); assert.equal(cleanText('', 200), undefined); assert.equal(cleanText('x'.repeat(201), 200), undefined);
  assert.equal(cleanText('한'.repeat(200), 200).length, 200, 'limit counts code points'); assert.equal(cleanText(5, 200), undefined);
});

test('nick: claim once, case/width-insensitive uniqueness, token proves ownership on submit and posts', async () => {
  const w = await worker(); const env = {DB: fakeD1()};
  assert.equal(w.nickKey(' Kazu YA '), ' kazu ya '); assert.equal(w.nickKey('ＡＢＣ'), 'abc', 'NFKC folds full-width');
  const a = await claim(w, env, '  Al   pha ');
  assert.equal(a.status, 200); assert.equal(a.ok, true); assert.equal(a.nick, 'Al pha'); assert.match(a.token, /^[0-9a-f]{48}$/);
  for (const dup of ['al pha', 'AL PHA', 'Al  pha', 'ａｌ ｐｈａ']) { const r = await claim(w, env, dup); assert.equal(r.status, 409, dup); assert.equal(r.error, 'taken'); }
  assert.notEqual((await claim(w, env, 'alpha')).status, 409, 'different spelling without the space is a different nickname');
  for (const [k, body] of Object.entries({nick: {nick: 'a'}, 'nick zw': {nick: 'ab' + ch(0x200b)}, 'nick filler': {nick: ch(0x3164) + ch(0x3164)}, 'nick wj': {nick: 'ab' + ch(0x2060)}, 'nick vs': {nick: 'ab' + ch(0xfe0f)}, 'nick pua': {nick: 'ab' + ch(0xe000)}, body: null})) { const r = await post('/nick', body)(w, env); assert.equal(r.status, 400, k); assert.equal((await r.json()).error, k.split(' ')[0]); }
  assert.equal((await claim(w, env, '三島 道場')).status, 200); assert.equal((await claim(w, env, '🔥🔥')).status, 200, 'CJK and emoji nicknames stay allowed');
  assert.equal(w.cleanText(ch(0x2060), 200), undefined, 'a blank-looking post is refused too');
  // submit: missing/wrong token → 403, right token → stored under the registered spelling
  assert.equal((await submit(entry({nick: 'al pha'}))(w, env)).status, 403);
  const bad = await submit(entry({nick: 'al pha', token: 'nope'}))(w, env); assert.equal(bad.status, 403); assert.deepEqual(await bad.json(), {error: 'auth'});
  assert.equal((await submit(entry({nick: 'unknown', token: a.token}))(w, env)).status, 403, 'unregistered nickname');
  const ok = await (await submit(entry({nick: 'AL PHA', token: a.token}))(w, env)).json(); assert.equal(ok.ok, true); assert.equal(ok.me.nick, 'Al pha');
  assert.equal(env.DB.rows.length, 1); assert.equal(env.DB.rows[0].nick, 'Al pha');
  // posts: same rule; the rate limit is consulted only after the token passes
  assert.equal((await post('/posts', {nick: 'al pha', text: 'hi'})(w, env)).status, 403);
  const keys = []; const limited = {DB: env.DB, POST_LIMIT: {async limit({key}) { keys.push(key); return {success: true}; }}};
  assert.equal((await post('/posts', {nick: 'al pha', token: 'nope', text: 'hi'}, NOW, {'cf-connecting-ip': '203.0.113.7'})(w, limited)).status, 403); assert.deepEqual(keys, []);
  const p = await (await post('/posts', {nick: 'al pha', token: a.token, text: 'hi'})(w, env)).json(); assert.equal(p.rows[0].nick, 'Al pha');
  // nick claims can be rate-limited too
  const nickLimited = {DB: env.DB, NICK_LIMIT: {async limit() { return {success: false}; }}};
  const r = await post('/nick', {nick: 'bravo'})(w, nickLimited); assert.equal(r.status, 429); assert.deepEqual(await r.json(), {error: 'rate'});
});

test('submit keeps one row per nick per board: better results replace, worse ones are ignored, ranks share on exact ties', async () => {
  const w = await worker(); const env = {DB: fakeD1()}; const me = owned(w, env);
  const r1 = await (await me.submit({nick: 'alpha', score: 4.2, tie: 12})).json();
  assert.equal(r1.ok, true); assert.equal(r1.rank, 1); assert.equal(r1.total, 1); assert.equal(r1.season, 's2'); assert.equal(r1.id, 1); assert.equal(r1.improved, true);
  assert.equal(r1.me.id, 1); assert.equal(r1.me.rank, 1); assert.deepEqual(r1.me.detail, {dashes: 42, chain: 12});
  const r2 = await (await me.submit({nick: 'bravo', score: 4.5, tie: 3})).json();
  assert.equal(r2.rank, 1); assert.equal(r2.total, 2);
  const r3 = await (await me.submit({nick: 'charlie', score: 4.2, tie: 20})).json();
  assert.equal(r3.rank, 2, 'same score, better tie beats alpha');
  const r4 = await (await me.submit({nick: 'delta', score: 4.2, tie: 12})).json();
  assert.equal(r4.rank, 3, 'exact tie shares the rank');
  assert.deepEqual(r4.rows.map(r => [r.rank, r.nick]), [[1, 'bravo'], [2, 'charlie'], [3, 'alpha'], [3, 'delta']]);
  // alpha again: worse → stored row untouched, improved=false, rank of the stored row; better → replaced in place (same id)
  const worse = await (await me.submit({nick: 'alpha', score: 3, tie: 30}, NOW + 1000)).json();
  assert.equal(worse.improved, false); assert.equal(worse.id, 1); assert.equal(worse.rank, 3); assert.equal(worse.total, 4); assert.equal(worse.me.score, 4.2);
  const better = await (await me.submit({nick: 'alpha', score: 4.2, tie: 25, detail: {dashes: 42, chain: 25}}, NOW + 2000)).json();
  assert.equal(better.improved, true); assert.equal(better.id, 1); assert.equal(better.rank, 2); assert.equal(better.total, 4);
  assert.deepEqual(better.rows.map(r => [r.rank, r.nick, r.tie]), [[1, 'bravo', 3], [2, 'alpha', 25], [3, 'charlie', 20], [4, 'delta', 12]]);
  assert.equal(better.me.created_at, NOW + 2000);
  // other boards are isolated (the same nick may hold a row in each); time never splits a board: a result weeks later updates the same row and the list never empties
  await me.submit({board: 'ewgf20', nick: 'alpha', score: 90, tie: -1, detail: {hits: 18, target: 20, mean: 1}});
  const later = await (await me.submit({nick: 'alpha', score: 9}, NOW + 7 * 86400e3)).json();
  assert.equal(later.improved, true); assert.equal(later.id, 1); assert.equal(later.rank, 1); assert.equal(later.total, 4);
  const top = await (await w.handle(req('/top?board=wave10'), env, NOW + 60 * 86400e3)).json();
  assert.equal(top.season, 's2'); assert.equal(top.total, 4); assert.equal(top.rows.length, 4); assert.equal(top.rows[0].nick, 'alpha'); assert.equal(top.me, null);
  assert.equal(top.week, undefined); assert.equal(top.start, undefined); assert.equal(top.end, undefined);
  const ewgf = await (await w.handle(req('/top?board=ewgf20&nick=alpha'), env, NOW)).json();
  assert.deepEqual(ewgf.rows.map(r => r.nick), ['alpha']); assert.equal(ewgf.me.rank, 1);
  assert.equal(env.DB.rows.length, 5); assert.ok(env.DB.rows.every(r => r.week === w.SEASON), 'every row sits under the season key');
});

test('score delete authenticates the nickname owner and can remove only that owner\'s row on the selected board', async () => {
  const w = await worker(); const env = {DB: fakeD1()}; const me = owned(w, env);
  await me.submit({nick: 'alpha', score: 4.2});
  await me.submit({nick: 'bravo', score: 5.5});
  await me.submit({board: 'ewgf20', nick: 'alpha', score: 90, tie: -1, detail: {hits: 18, target: 20, mean: 1}});
  const del = body => w.handle(req('/score', {method: 'DELETE', body: JSON.stringify(body)}), env, NOW);
  assert.equal((await del({board: 'wave10', nick: 'alpha', token: me.tokens.bravo})).status, 403, 'another player token cannot delete alpha');
  assert.equal(env.DB.rows.length, 3);
  const gone = await (await del({board: 'wave10', nick: 'ALPHA', token: me.tokens.alpha})).json();
  assert.equal(gone.ok, true); assert.equal(gone.deleted, 1); assert.equal(gone.me, null); assert.equal(gone.total, 1);
  assert.deepEqual(gone.rows.map(r => r.nick), ['bravo']);
  assert.deepEqual(env.DB.rows.map(r => [r.board, r.nick]), [['wave10', 'bravo'], ['ewgf20', 'alpha']], 'another player and another board are untouched');
  const again = await (await del({board: 'wave10', nick: 'alpha', token: me.tokens.alpha})).json();
  assert.equal(again.deleted, 0, 'repeating a delete is harmless');
  assert.equal((await del({board: 'free', nick: 'alpha', token: me.tokens.alpha})).status, 400);
  assert.equal((await del({board: 'wave10', nick: 'a', token: me.tokens.alpha})).status, 400);
});

test('top list is capped at 10 while total and my rank keep counting below the list', async () => {
  const w = await worker(); const env = {DB: fakeD1()}; const me = owned(w, env);
  for (let i = 0; i < 15; i++) await me.submit({nick: 'p' + i, score: i / 10, tie: 0});
  const last = await (await me.submit({nick: 'slow', score: 0, tie: 0})).json();
  assert.equal(last.total, 16); assert.equal(last.rank, 15, 'ties with p0'); assert.equal(last.rows.length, 10); assert.equal(last.rows[0].nick, 'p14');
  assert.equal(last.me.nick, 'slow'); assert.equal(last.me.rank, 15); assert.equal(last.rows.some(r => r.nick === 'slow'), false, 'below the top list');
  const mid = await (await w.handle(req('/top?board=wave10&nick=' + encodeURIComponent('  p3 ')), env, NOW)).json();
  assert.equal(mid.me.rank, 12, 'nick is normalised before lookup');
  assert.equal(last.cut10, 1.3, 'top-10% boundary of 16 players is 2nd place (ceil(16/10)=2)');
  assert.equal(mid.cut10, 1.3);
  const empty = await (await w.handle(req('/top?board=ewgf20'), env, NOW)).json(); assert.equal(empty.cut10, null, 'empty board has no boundary');
  const few = {DB: fakeD1()}; const m2 = owned(w, few); for (const s of [4.5, 6.2, 5.1]) await m2.submit({nick: 'n' + s, score: s, tie: 1});
  assert.equal((await (await w.handle(req('/top?board=wave10'), few, NOW)).json()).cut10, 6.2, 'under ten players the boundary is 1st place, like the app grades');
  const before = env.DB.queries.length;
  await w.handle(req('/top?board=wave10&nick=slow'), env, NOW);
  const scoreReads = env.DB.queries.slice(before).filter(sql => /FROM scores/.test(sql));
  assert.equal(scoreReads.length, 1, 'one leaderboard request performs one ranked score scan');
  assert.match(scoreReads[0], /WITH ranked AS/);
});

test('visits: POST counts one visit for the KST day, GET only reads, total sums all days', async () => {
  const w = await worker(); const env = {DB: fakeD1()};
  const v0 = await (await w.handle(req('/visits'), env, NOW)).json();
  assert.deepEqual(v0, {day: '2026-09-12', today: 0, total: 0});
  await w.handle(req('/visits', {method: 'POST'}), env, NOW);
  const v1 = await (await w.handle(req('/visits', {method: 'POST'}), env, NOW + 60e3)).json();
  assert.deepEqual(v1, {day: '2026-09-12', today: 2, total: 2});
  const v2 = await (await w.handle(req('/visits', {method: 'POST'}), env, NOW + 86400e3)).json();
  assert.deepEqual(v2, {day: '2026-09-13', today: 1, total: 3});
  assert.deepEqual((await (await w.handle(req('/visits'), env, NOW)).json()), {day: '2026-09-12', today: 2, total: 3});
  assert.deepEqual(env.DB.visits, [{day: '2026-09-12', n: 2}, {day: '2026-09-13', n: 1}]);
});

test('posts: newest first, capped at 50, validated, rate-limited per IP when the binding exists, admin delete', async () => {
  const w = await worker(); const env = {DB: fakeD1()}; const me = owned(w, env);
  assert.deepEqual(await (await w.handle(req('/posts'), env, NOW)).json(), {rows: [], crowns: {}});
  const p1 = await (await me.post({nick: 'alpha', text: ' 웨이브  판정이\n너무 빡세요 '})).json();
  assert.equal(p1.ok, true); assert.equal(p1.id, 1); assert.deepEqual(p1.rows.map(r => [r.nick, r.text, r.created_at]), [['alpha', '웨이브 판정이 너무 빡세요', NOW]]);
  const tok = me.tokens.alpha;
  for (const [k, body] of Object.entries({nick: {nick: 'a', text: 'hi', token: tok}, text: {nick: 'alpha', token: tok, text: '   '}, 'text long': {nick: 'alpha', token: tok, text: 'x'.repeat(201)}, 'text ctrl': {nick: 'alpha', token: tok, text: 'a' + ch(0x202e) + 'b'}, body: null})) {
    const r = await post('/posts', body)(w, env); assert.equal(r.status, 400, k); assert.equal((await r.json()).error, k.split(' ')[0], k);
  }
  for (let i = 2; i <= 55; i++) await me.post({nick: 'p' + i, text: 'msg ' + i}, NOW + i);
  const list = await (await w.handle(req('/posts'), env, NOW)).json();
  assert.equal(list.rows.length, 50); assert.equal(list.rows[0].text, 'msg 55'); assert.equal(list.rows[49].text, 'msg 6');
  assert.match(env.DB.queries.filter(sql => /FROM latest p/.test(sql)).at(-1), /WITH latest AS[\s\S]*LIMIT 50[\s\S]*LEFT JOIN votes/,'posts are limited before vote aggregation');
  assert.equal(env.DB.posts.length, 55, 'rows below the cap are kept, only the listing is capped');
  // rate limit binding: consulted with the client IP, 429 when it says no, skipped when absent
  const keys = []; const limited = {DB: env.DB, POST_LIMIT: {async limit({key}) { keys.push(key); return {success: keys.length <= 1}; }}};
  const ok = await post('/posts', {nick: 'alpha', token: tok, text: 'one'}, NOW, {'cf-connecting-ip': '203.0.113.7'})(w, limited); assert.equal(ok.status, 200);
  const no = await post('/posts', {nick: 'alpha', token: tok, text: 'two'}, NOW, {'cf-connecting-ip': '203.0.113.7'})(w, limited); assert.equal(no.status, 429); assert.deepEqual(await no.json(), {error: 'rate'});
  assert.deepEqual(keys, ['post:203.0.113.7', 'post:203.0.113.7']); assert.equal(env.DB.posts.length, 56);
  // admin delete: 403 without the secret or with a wrong one, never when the secret is unset
  assert.equal((await w.handle(req('/posts/1', {method: 'DELETE'}), env, NOW)).status, 403);
  assert.equal((await w.handle(req('/posts/1', {method: 'DELETE', headers: {authorization: 'Bearer s3cret'}}), env, NOW)).status, 403, 'no ADMIN_TOKEN configured');
  const admin = {DB: env.DB, ADMIN_TOKEN: 's3cret'};
  assert.equal((await w.handle(req('/posts/1', {method: 'DELETE', headers: {authorization: 'Bearer nope'}}), admin, NOW)).status, 403);
  const d = await (await w.handle(req('/posts/1', {method: 'DELETE', headers: {authorization: 'Bearer s3cret'}}), admin, NOW)).json();
  assert.deepEqual(d, {ok: true, deleted: 1}); assert.equal(env.DB.posts.length, 55); assert.equal(env.DB.posts.some(p => p.id === 1), false);
  assert.deepEqual(await (await w.handle(req('/posts/1', {method: 'DELETE', headers: {authorization: 'Bearer s3cret'}}), admin, NOW)).json(), {ok: true, deleted: 0});
  assert.equal((await w.handle(req('/posts/abc', {method: 'DELETE', headers: {authorization: 'Bearer s3cret'}}), admin, NOW)).status, 404);
});

test('replies: many one-level replies per post, oldest first, validated, share the post rate limit, and vanish with the parent', async () => {
  const w = await worker(); const env = {DB: fakeD1()}; const me = owned(w, env);
  await me.post({nick: 'alpha', text: 'parent'});
  await me.post({nick: 'alpha', text: 'other'}, NOW + 1);
  let r = await me.reply({nick: 'alpha', id: 1, text: ' first\n reply '}, NOW + 2); let j = await r.json();
  assert.equal(j.ok, true); assert.equal(j.id, 1); assert.equal(j.postId, 1);
  r = await me.reply({nick: 'Bravo', id: 1, text: 'second'}, NOW + 3); j = await r.json();
  await me.reply({nick: 'alpha', id: 1, text: 'third'}, NOW + 4);
  const rows = (await (await w.handle(req('/posts'), env, NOW)).json()).rows;
  assert.deepEqual(rows.map(p => [p.id, p.replies.length]), [[2, 0], [1, 3]]);
  assert.deepEqual(rows[1].replies.map(x => [x.id, x.post_id, x.nick, x.text, x.created_at]), [
    [1, 1, 'alpha', 'first reply', NOW + 2], [2, 1, 'Bravo', 'second', NOW + 3], [3, 1, 'alpha', 'third', NOW + 4],
  ]);
  const tok = me.tokens.alpha;
  for (const [k, body] of Object.entries({id: {nick: 'alpha', token: tok, id: '1', text: 'x'}, 'id zero': {nick: 'alpha', token: tok, id: 0, text: 'x'}, nick: {nick: 'a', token: tok, id: 1, text: 'x'}, text: {nick: 'alpha', token: tok, id: 1, text: ' '}, 'text long': {nick: 'alpha', token: tok, id: 1, text: 'x'.repeat(201)}})) {
    r = await post('/reply', body)(w, env); assert.equal(r.status, 400, k); assert.equal((await r.json()).error, k.split(' ')[0], k);
  }
  r = await post('/reply', null)(w, env); assert.equal(r.status, 400); assert.deepEqual(await r.json(), {error: 'body'});
  r = await post('/reply', {nick: 'alpha', token: 'nope', id: 1, text: 'x'})(w, env); assert.equal(r.status, 403);
  r = await post('/reply', {nick: 'alpha', token: tok, id: 999, text: 'x'})(w, env); assert.equal(r.status, 404); assert.deepEqual(await r.json(), {error: 'post'});
  const keys = []; const limited = {DB: env.DB, POST_LIMIT: {async limit({key}) { keys.push(key); return {success: keys.length <= 1}; }}};
  assert.equal((await post('/reply', {nick: 'alpha', token: tok, id: 1, text: 'limited one'}, NOW, {'cf-connecting-ip': '203.0.113.8'})(w, limited)).status, 200);
  assert.equal((await post('/posts', {nick: 'alpha', token: tok, text: 'limited two'}, NOW, {'cf-connecting-ip': '203.0.113.8'})(w, limited)).status, 429, 'posts and replies share the same limiter bucket');
  assert.deepEqual(keys, ['post:203.0.113.8', 'post:203.0.113.8']);
  const admin = {DB: env.DB, ADMIN_TOKEN: 's3cret'};
  assert.deepEqual(await (await w.handle(req('/posts/1', {method: 'DELETE', headers: {authorization: 'Bearer s3cret'}}), admin, NOW)).json(), {ok: true, deleted: 1});
  assert.equal(env.DB.replies.length, 0); assert.deepEqual((await (await w.handle(req('/posts'), env, NOW)).json()).rows.map(p => p.id), [2]);
});

test('replies: listing uses the fetched parent ids when a newer post arrives between its two reads', async () => {
  const w = await worker(), db = fakeD1(), env = {DB: db}, me = owned(w, env);
  const token = (await claim(w, env, 'alpha')).token; me.tokens.alpha = token;
  const insert = db.db.prepare('INSERT INTO posts (nick,text,created_at) VALUES (?,?,?)');
  for (let id = 1; id <= 51; id++) insert.run('alpha', 'post ' + id, NOW + id);
  assert.equal((await me.reply({nick: 'alpha', id: 2, text: 'edge reply'}, NOW + 100)).status, 200);
  let slipped = false;
  const racing = {DB: {prepare(sql) {
    if (!slipped && sql.startsWith('SELECT id,post_id,nick,text,created_at,edited_at FROM replies')) {
      slipped = true; insert.run('alpha', 'post 52', NOW + 52);
    }
    return db.prepare(sql);
  }}};
  const rows = (await (await w.handle(req('/posts'), racing, NOW)).json()).rows;
  assert.equal(slipped, true); assert.deepEqual(rows.map(p => p.id), Array.from({length: 50}, (_, i) => 51 - i));
  assert.equal(rows.at(-1).id, 2); assert.deepEqual(rows.at(-1).replies.map(r => r.text), ['edge reply']);
});

test('replies: parent deletion immediately before the atomic insert returns 404 without an orphan', async () => {
  const w = await worker(), db = fakeD1(), env = {DB: db}, me = owned(w, env);
  await me.post({nick: 'alpha', text: 'parent'}); const token = me.tokens.alpha;
  let raced = false;
  const racing = {DB: {prepare(sql) {
    const statement = db.prepare(sql);
    if (!sql.startsWith('INSERT INTO replies')) return statement;
    let args;
    return {bind(...values) { args = values; return this; }, async run() {
      raced = true; db.db.prepare('DELETE FROM posts WHERE id=?').run(args[0]);
      return statement.bind(...args).run();
    }};
  }}};
  const r = await post('/reply', {nick: 'alpha', token, id: 1, text: 'too late'})(w, racing);
  assert.equal(raced, true); assert.equal(r.status, 404); assert.deepEqual(await r.json(), {error: 'post'});
  assert.equal(db.replies.length, 0);
});

test('votes: one per nick per post, idempotent set, switch, cancel, validated, rate-limited, gone with the post', async () => {
  const w = await worker(); const env = {DB: fakeD1()}; const me = owned(w, env);
  await me.post({nick: 'alpha', text: 'first'}); await me.post({nick: 'alpha', text: 'second'}, NOW + 1);
  const tok = me.tokens.alpha, bravo = (await claim(w, env, 'Bravo')).token;
  const vote = (body, now = NOW, headers = {}) => post('/vote', {nick: 'alpha', token: tok, ...body}, now, headers)(w, env);
  const counts = rows => rows.map(r => [r.id, r.up, r.down]);
  assert.deepEqual(counts((await (await w.handle(req('/posts'), env, NOW)).json()).rows), [[2, 0, 0], [1, 0, 0]], 'unvoted posts carry zero counts');
  // set, repeat (idempotent), switch, another nick, cancel
  let j = await (await vote({id: 1, v: 1})).json(); assert.equal(j.ok, true); assert.equal(j.id, 1); assert.equal(j.mine, 1); assert.deepEqual(counts(j.rows), [[2, 0, 0], [1, 1, 0]]);
  j = await (await vote({id: 1, v: 1}, NOW + 5)).json(); assert.deepEqual(counts(j.rows), [[2, 0, 0], [1, 1, 0]], 'the same vote again does not double-count');
  assert.equal(env.DB.votes.length, 1); assert.equal(env.DB.votes[0].created_at, NOW + 5, 'the row is updated in place');
  j = await (await vote({id: 1, v: -1})).json(); assert.equal(j.mine, -1); assert.deepEqual(counts(j.rows), [[2, 0, 0], [1, 0, 1]], 'switching moves the single vote');
  j = await (await post('/vote', {nick: 'bravo', token: bravo, id: 1, v: -1})(w, env)).json(); assert.deepEqual(counts(j.rows), [[2, 0, 0], [1, 0, 2]]);
  assert.deepEqual(env.DB.votes.map(r => [r.post_id, r.key, r.v]), [[1, 'alpha', -1], [1, 'bravo', -1]], 'stored under the nick key');
  j = await (await vote({id: 1, v: 0})).json(); assert.equal(j.mine, 0); assert.deepEqual(counts(j.rows), [[2, 0, 0], [1, 0, 1]]); assert.equal(env.DB.votes.length, 1);
  j = await (await vote({id: 1, v: 0})).json(); assert.equal(j.ok, true, 'cancelling nothing is fine'); assert.equal(env.DB.votes.length, 1);
  j = await (await vote({id: 2, v: 1})).json(); assert.deepEqual(counts(j.rows), [[2, 1, 0], [1, 0, 1]]);
  // validation: 400 by field, 403 on a bad token, 404 on an unknown post, origin lock like every POST
  for (const [k, body] of Object.entries({id: {id: '1', v: 1}, 'id zero': {id: 0, v: 1}, 'id float': {id: 1.5, v: 1}, v: {id: 1, v: 2}, 'v string': {id: 1, v: '1'}, 'v missing': {id: 1}, nick: {nick: 'a', id: 1, v: 1}})) {
    const r = await vote(body); assert.equal(r.status, 400, k); assert.equal((await r.json()).error, k.split(' ')[0], k);
  }
  let r = await post('/vote', null)(w, env); assert.equal(r.status, 400); assert.deepEqual(await r.json(), {error: 'body'});
  r = await vote({id: 1, v: 1, token: 'nope'}); assert.equal(r.status, 403); assert.deepEqual(await r.json(), {error: 'auth'});
  r = await vote({id: 999, v: 1}); assert.equal(r.status, 404); assert.deepEqual(await r.json(), {error: 'post'});
  r = await post('/vote', {nick: 'alpha', token: tok, id: 1, v: 1}, NOW, {origin: 'https://evil.example'})(w, env); assert.equal(r.status, 403); assert.deepEqual(await r.json(), {error: 'origin'});
  assert.equal(env.DB.votes.length, 2, 'rejected requests change nothing');
  // rate limit binding: consulted with the client IP after the token check, 429 when it says no
  const keys = []; const limited = {DB: env.DB, VOTE_LIMIT: {async limit({key}) { keys.push(key); return {success: keys.length <= 1}; }}};
  assert.equal((await post('/vote', {nick: 'alpha', token: tok, id: 1, v: 1}, NOW, {'cf-connecting-ip': '203.0.113.7'})(w, limited)).status, 200);
  r = await post('/vote', {nick: 'alpha', token: tok, id: 1, v: 1}, NOW, {'cf-connecting-ip': '203.0.113.7'})(w, limited); assert.equal(r.status, 429); assert.deepEqual(await r.json(), {error: 'rate'});
  assert.equal((await post('/vote', {nick: 'alpha', token: 'nope', id: 1, v: 1}, NOW, {'cf-connecting-ip': '203.0.113.7'})(w, limited)).status, 403, 'a bad token never reaches the limiter');
  assert.deepEqual(keys, ['vote:203.0.113.7', 'vote:203.0.113.7']);
  // deleting a post takes its votes along; the other post's votes stay
  assert.equal(env.DB.votes.filter(v => v.post_id === 1).length, 2);
  const admin = {DB: env.DB, ADMIN_TOKEN: 's3cret'};
  assert.deepEqual(await (await w.handle(req('/posts/1', {method: 'DELETE', headers: {authorization: 'Bearer s3cret'}}), admin, NOW)).json(), {ok: true, deleted: 1});
  assert.deepEqual(env.DB.votes.map(r => [r.post_id, r.key, r.v]), [[2, 'alpha', 1]]);
  assert.deepEqual(counts((await (await w.handle(req('/posts'), env, NOW)).json()).rows), [[2, 1, 0]]);
});

test('shadow ban: banned nicks vanish from the list, total and cut10 for others but see the board unchanged themselves; admin deletes a score', async () => {
  const w = await worker(); const env = {DB: fakeD1(), ADMIN_TOKEN: 's3cret'}; const me = owned(w, env);
  const adminReq = (p, init = {}) => w.handle(new Request('https://board.test' + p, {...init, headers: {authorization: 'Bearer s3cret', ...(init.headers || {})}}), env, NOW); // no Origin, like curl
  for (const [nick, score] of [['macro', 9.5], ['alpha', 5], ['bravo', 4.5], ['charlie', 4]]) await me.submit({nick, score, tie: 1});
  // admin routes need the token: no token or a wrong one is 403 even from the site origin; without ADMIN_TOKEN configured nothing works
  assert.equal((await w.handle(req('/ban'), env, NOW)).status, 403);
  assert.equal((await w.handle(req('/ban', {method: 'POST', headers: {authorization: 'Bearer nope'}, body: '{"nick":"macro"}'}), env, NOW)).status, 403);
  assert.equal((await w.handle(req('/ban'), {DB: env.DB}, NOW)).status, 403);
  assert.equal((await adminReq('/ban', {method: 'POST', body: '{"nick":"x"}'})).status, 400, 'nick rule applies');
  // ban by a differently-cased spelling: stored under the registered spelling so the filter matches scores.nick
  let r = await (await adminReq('/ban', {method: 'POST', body: JSON.stringify({nick: 'MACRO'})})).json();
  assert.deepEqual(r, {ok: true, nick: 'macro', registered: true});
  assert.deepEqual(env.DB.bans.map(b => [b.key, b.nick]), [['macro', 'macro']]);
  r = await (await adminReq('/ban', {method: 'POST', body: JSON.stringify({nick: 'macro'})})).json(); assert.equal(r.ok, true, 'banning twice is fine');
  assert.deepEqual((await (await adminReq('/ban')).json()).rows.map(b => b.nick), ['macro']);
  // everyone else: the list, total and cut10 skip the banned row, and their ranks move up
  const top = await (await w.handle(req('/top?board=wave10&nick=alpha'), env, NOW)).json();
  assert.deepEqual(top.rows.map(x => [x.rank, x.nick]), [[1, 'alpha'], [2, 'bravo'], [3, 'charlie']]);
  assert.equal(top.total, 3); assert.equal(top.cut10, 5); assert.equal(top.me.rank, 1);
  // the banned player: the board looks exactly as it would unbanned (own row listed, counted in total and cut10), and new results are still accepted
  const own = await (await w.handle(req('/top?board=wave10&nick=macro'), env, NOW)).json();
  assert.deepEqual(own.rows.map(x => [x.rank, x.nick]), [[1, 'macro'], [2, 'alpha'], [3, 'bravo'], [4, 'charlie']]);
  assert.equal(own.me.nick, 'macro'); assert.equal(own.me.rank, 1); assert.equal(own.total, 4); assert.equal(own.cut10, 9.5);
  const sub = await (await me.submit({nick: 'macro', score: 9.9, tie: 2}, NOW + 1000)).json();
  assert.equal(sub.ok, true); assert.equal(sub.improved, true); assert.equal(sub.rank, 1); assert.equal(sub.me.score, 9.9); assert.equal(sub.rows[0].nick, 'macro'); assert.equal(sub.total, 4);
  const low = await (await me.submit({nick: 'macro', score: 4.2, tie: 0}, NOW + 2000)).json(); assert.equal(low.improved, false, 'best-only rule still applies to the hidden row');
  assert.equal((await (await w.handle(req('/top?board=wave10'), env, NOW)).json()).total, 3, 'everyone else still gets the filtered board');
  // GET /scores shows the whole board with ids, the ban mark and the public rank
  const all = await (await adminReq('/scores?board=wave10')).json();
  assert.equal(all.season, 's2'); assert.deepEqual(all.rows.map(x => [x.nick, x.banned, x.rank]), [['macro', 1, undefined], ['alpha', 0, 1], ['bravo', 0, 2], ['charlie', 0, 3]]);
  assert.equal((await adminReq('/scores?board=nope')).status, 400);
  assert.deepEqual(await (await adminReq('/scores/' + all.rows[3].id, {method: 'DELETE'})).json(), {ok: true, deleted: 1});
  assert.deepEqual(await (await adminReq('/scores/' + all.rows[3].id, {method: 'DELETE'})).json(), {ok: true, deleted: 0});
  assert.equal((await adminReq('/scores/abc', {method: 'DELETE'})).status, 404);
  // unban restores the stored rows as they are
  assert.deepEqual(await (await adminReq('/ban?nick=Macro', {method: 'DELETE'})).json(), {ok: true, deleted: 1});
  const back = await (await w.handle(req('/top?board=wave10'), env, NOW)).json();
  assert.deepEqual(back.rows.map(x => [x.rank, x.nick, x.score]), [[1, 'macro', 9.9], [2, 'alpha', 5], [3, 'bravo', 4.5]]); assert.equal(back.total, 3); assert.equal(back.cut10, 9.9);
  assert.deepEqual(await (await adminReq('/ban?nick=Macro', {method: 'DELETE'})).json(), {ok: true, deleted: 0});
  // an unregistered nick is banned under the given spelling; whoever later claims that key (any case) is hidden too, since the filter joins nicks by key
  r = await (await adminReq('/ban', {method: 'POST', body: JSON.stringify({nick: 'Ghost'})})).json(); assert.deepEqual(r, {ok: true, nick: 'Ghost', registered: false});
  const ghost = await (await me.submit({nick: 'ghost', score: 8, tie: 1}, NOW + 3000)).json();
  assert.equal(ghost.rank, 2); assert.equal(ghost.total, 4, 'ghost sees the unbanned board');
  const others = await (await w.handle(req('/top?board=wave10&nick=alpha'), env, NOW)).json();
  assert.deepEqual(others.rows.map(x => x.nick), ['macro', 'alpha', 'bravo']); assert.equal(others.total, 3); assert.equal(others.me.rank, 2);
  assert.deepEqual((await (await adminReq('/scores?board=wave10')).json()).rows.map(x => [x.nick, x.banned]), [['macro', 0], ['ghost', 1], ['alpha', 0], ['bravo', 0]]);
  // unknown admin path: 404 after the token check, and the token alone never opens player routes
  assert.equal((await adminReq('/ban', {method: 'PUT'})).status, 404);
});

test('http surface: CORS preflight, health, 400/404/413 and 500 without leaking a stack', async () => {
  const w = await worker(); const env = {DB: fakeD1()};
  const pre = await w.handle(req('/submit', {method: 'OPTIONS'}), env, NOW);
  assert.equal(pre.status, 204); assert.equal(pre.headers.get('access-control-allow-origin'), ORIGIN, 'echoes the allowed origin, never *');
  assert.match(pre.headers.get('access-control-allow-headers'), /content-type/); assert.match(pre.headers.get('access-control-allow-methods'), /DELETE/);
  const health = await w.handle(req('/'), env, NOW); assert.equal(health.status, 200); assert.equal((await health.json()).season, 's2');
  assert.equal((await w.handle(req('/top'), env, NOW)).status, 400);
  assert.equal((await w.handle(req('/top?board=free'), env, NOW)).status, 400);
  for (const b of ['constructor', '__proto__', 'toString']) {
    assert.equal((await w.handle(req('/top?board=' + b), env, NOW)).status, 400, 'inherited key ' + b);
    const r = await submit(entry({board: b}))(w, env); assert.equal(r.status, 400); assert.deepEqual(await r.json(), {error: 'board'});
  }
  assert.equal((await w.handle(req('/nope'), env, NOW)).status, 404);
  assert.equal((await w.handle(req('/top', {method: 'POST'}), env, NOW)).status, 404);
  assert.equal((await w.handle(req('/visits', {method: 'DELETE'}), env, NOW)).status, 404);
  const badJson = await submit('{oops')(w, env); assert.equal(badJson.status, 400); assert.deepEqual(await badJson.json(), {error: 'json'});
  const badNick = await submit(entry({nick: 'x'}))(w, env); assert.equal(badNick.status, 400); assert.deepEqual(await badNick.json(), {error: 'nick'});
  assert.equal((await submit('x'.repeat(w.SUBMIT_MAX + 1))(w, env)).status, 413, 'a submit may carry a replay (결정 39(replay)), so its cap is higher');
  assert.equal((await submit('x'.repeat(2001))(w, env)).status, 400);
  assert.equal((await post('/posts', 'x'.repeat(2001))(w, env)).status, 413);
  assert.equal((await submit(entry())(w, env)).status, 403, 'valid shape but no token');
  assert.equal(env.DB.rows.length, 0, 'rejected submissions are never stored'); assert.equal(env.DB.posts.length, 0);
  for (const res of [pre, health, badJson]) assert.equal(res.headers.get('access-control-allow-origin'), ORIGIN);
  const boom = await w.default.fetch(req('/top?board=wave10'), {DB: {prepare() { throw new Error('db down'); }}});
  assert.equal(boom.status, 500); const j = await boom.json(); assert.equal(j.error, 'server'); assert.equal(j.message, 'db down'); assert.equal(j.stack, undefined);
  const quota = await w.default.fetch(req('/top?board=wave10'), {DB: {prepare() { throw new Error("Exceeded D1's free tier daily row read limit"); }}});
  assert.equal(quota.status, 503); assert.deepEqual(await quota.json(), {error: 'quota'});
});

test('origin lock: only allowed origins get CORS headers and may POST; * opens it for tests; DELETE stays token-only', async () => {
  const w = await worker(); const env = {DB: fakeD1()};
  const foreign = {origin: 'https://evil.example'};
  // allowed origin: echoed back (never *), vary: origin, preflight 204
  let r = await w.handle(req('/top?board=wave10'), env, NOW);
  assert.equal(r.status, 200); assert.equal(r.headers.get('access-control-allow-origin'), ORIGIN); assert.equal(r.headers.get('vary'), 'origin');
  assert.equal((await w.handle(req('/top', {method: 'OPTIONS'}), env, NOW)).status, 204);
  // foreign origin: reads answer but without the allow header (browser blocks), writes and preflight are refused
  r = await w.handle(req('/top?board=wave10', {headers: foreign}), env, NOW);
  assert.equal(r.status, 200); assert.equal(r.headers.get('access-control-allow-origin'), null);
  assert.equal((await w.handle(req('/top', {method: 'OPTIONS', headers: foreign}), env, NOW)).status, 403);
  r = await post('/nick', {nick: 'copycat'}, NOW, foreign)(w, env); assert.equal(r.status, 403); assert.equal((await r.json()).error, 'origin');
  r = await post('/visits', {}, NOW, foreign)(w, env); assert.equal(r.status, 403);
  r = await w.handle(new Request('https://board.test/score', {method: 'DELETE', headers: foreign, body: JSON.stringify({board:'wave10',nick:'copycat',token:'x'})}), env, NOW); assert.equal(r.status, 403);
  // no Origin header at all (curl): POST refused, GET fine
  r = await w.handle(new Request('https://board.test/nick', {method: 'POST', body: JSON.stringify({nick: 'curl'})}), env, NOW); assert.equal(r.status, 403);
  assert.equal((await w.handle(new Request('https://board.test/visits'), env, NOW)).status, 200);
  // env.ALLOWED_ORIGINS: extra origin, or * for everything
  const custom = {DB: env.DB, ALLOWED_ORIGINS: ORIGIN + ', https://mishima-dojo.example'};
  r = await post('/nick', {nick: 'domain'}, NOW, {origin: 'https://mishima-dojo.example'})(w, custom); assert.equal(r.status, 200);
  assert.equal((await post('/nick', {nick: 'copycat'}, NOW, foreign)(w, custom)).status, 403);
  const open = {DB: env.DB, ALLOWED_ORIGINS: '*'};
  r = await post('/nick', {nick: 'copycat'}, NOW, foreign)(w, open); assert.equal(r.status, 200); assert.equal(r.headers.get('access-control-allow-origin'), 'https://evil.example');
  // admin DELETE needs no origin, only the token
  const admin = {DB: env.DB, ADMIN_TOKEN: 's3cret'};
  r = await w.handle(new Request('https://board.test/posts/1', {method: 'DELETE', headers: {authorization: 'Bearer s3cret'}}), admin, NOW); assert.notEqual(r.status, 403);
  // 500 path also carries CORS so the app can read the error
  const broken = {DB: {prepare() { throw new Error('boom'); }}};
  r = await w.default.fetch(req('/top?board=wave10'), broken); assert.equal(r.status, 500); assert.equal(r.headers.get('access-control-allow-origin'), ORIGIN);
});


for(const B of ['wsc','giwon'])test(B+' leaderboard validates completed counts, ranks by hits then streak and supports owner deletion',async()=>{
  const w=await worker(),env={DB:fakeD1()},api=owned(w,env);
  const score=(nick,hits,best)=>({board:B,nick,score:hits,tie:best,detail:{hits,target:10,best}});
  for(const [nick,hits,best] of [['alpha',8,3],['bravo',8,5],['charlie',9,2]]){
    const r=await api.submit(score(nick,hits,best));assert.equal(r.status,200);
  }
  const top=await (await w.handle(req('/top?board='+B+'&nick=alpha'),env,NOW)).json();
  assert.deepEqual(top.rows.map(r=>r.nick),['charlie','bravo','alpha']);assert.equal(top.me.rank,3);
  assert.equal((await (await api.submit(score('alpha',8,2),NOW+1000)).json()).improved,false);
  assert.equal((await (await api.submit(score('alpha',8,6),NOW+2000)).json()).improved,true);
  for(const over of [{score:11},{score:8.5},{tie:9},{detail:{hits:7,target:10,best:3}},{detail:{hits:8,target:9,best:3}}])assert.ok(w.validate(entry({...score('alpha',8,3),...over})).error);
  const denied=await w.handle(req('/score',{method:'DELETE',body:JSON.stringify({board:B,nick:'alpha',token:api.tokens.bravo})}),env,NOW);assert.equal(denied.status,403);
  const removed=await w.handle(req('/score',{method:'DELETE',body:JSON.stringify({board:B,nick:'alpha',token:api.tokens.alpha})}),env,NOW);assert.equal(removed.status,200);assert.equal((await removed.json()).total,2);
});

/* ---------- 결정 39(replay): replays stay only with the public top 10 ---------- */
const rp = (board = 'wave10', n = 1) => ({v: 1, board, char: 'kazuya', win: 12, init: 0, ev: [0, 33, ...Array.from({length: n}, (_, i) => [16667, i % 2 ? 0 : 1]).flat()]});
const getReplay = async (w, env, id, now = NOW) => w.handle(req('/replay?id=' + id), env, now);
test('replay: kept with a top-10 best, replaced on improvement, dropped when the best changes without one or falls out of the top 10', async () => {
  const w = await worker(), env = {DB: fakeD1()}, me = owned(w, env);
  const a = await (await me.submit({nick: 'alpha', score: 5, tie: 1, replay: rp('wave10', 3)})).json();
  assert.equal(a.improved, true); assert.equal(a.me.replay, true); assert.equal(a.rows[0].replay, true);
  const got = await (await getReplay(w, env, a.id)).json();
  assert.equal(got.nick, 'alpha'); assert.equal(got.score, 5); assert.deepEqual(got.replay.ev, rp('wave10', 3).ev); assert.equal(got.replay.board, 'wave10');
  // a worse run keeps the stored best and its replay
  const worse = await (await me.submit({nick: 'alpha', score: 4, tie: 1, replay: rp('wave10', 1)}, NOW + 1)).json(); // improved = the row's created_at is this request's time
  assert.equal(worse.improved, false); assert.deepEqual((await (await getReplay(w, env, a.id)).json()).replay.ev, rp('wave10', 3).ev);
  // a better run replaces it; a better run without one drops the old replay (it showed another run)
  await me.submit({nick: 'alpha', score: 6, tie: 1, replay: rp('wave10', 5)}, NOW + 2);
  assert.deepEqual((await (await getReplay(w, env, a.id)).json()).replay.ev, rp('wave10', 5).ev);
  const bare = await (await me.submit({nick: 'alpha', score: 7, tie: 1}, NOW + 3)).json();
  assert.equal(bare.me.replay, false); assert.equal((await getReplay(w, env, a.id)).status, 404);
  // ten better players push a replay out of the top 10 and the table forgets it
  await me.submit({nick: 'alpha', score: 7.5, tie: 1, replay: rp()}, NOW + 4);
  const flags = o => [...o.rows.map(r => [r.nick, r.replay]), ['me', o.me && o.me.replay]];
  for (let i = 0; i < 10; i++) {
    const ans = await (await me.submit({nick: 'p' + i + 'x', score: 8 + i, tie: 0, replay: i === 4 ? undefined : rp()}, NOW + 5 + i)).json();
    const fresh = await (await w.handle(req('/top?board=wave10&nick=p' + i + 'x'), env, NOW + 5 + i)).json();
    assert.deepEqual(flags(ans), flags(fresh), 'the submit answer carries the replay flags the table now holds, without a second scan: ' + i);
  }
  assert.equal((await getReplay(w, env, a.id)).status, 404, 'eleventh place keeps no replay');
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM replays WHERE board='wave10'").get().n, 9, 'p4x sent none');
  const out = await (await me.submit({nick: 'late', score: 1, tie: 0, replay: rp()}, NOW + 20)).json();
  assert.equal(out.me.replay, false, 'a run outside the top 10 is never stored');
});
test('replay: malformed replays are dropped but the score counts; boards are kept apart; deletes and bans take the replay along', async () => {
  const w = await worker(), env = {DB: fakeD1(), ADMIN_TOKEN: 's3cret'}, me = owned(w, env);
  for (const bad of [{...rp(), board: 'rush30'}, {...rp(), v: 2}, {...rp(), ev: [0]}, {...rp(), ev: [0, 99]}, {...rp(), ev: [0.5, 1]}, {...rp(), char: 'nobody'}, {...rp(), hits: '10x'}, {...rp(), moves: {ewgf: 2}}, {...rp(), init: 81}, {...rp(), init: -1}, {...rp(), init: 1.5}, 'text', [1, 2]]) {
    assert.equal(w.cleanReplay(bad, 'wave10'), undefined, JSON.stringify(bad));
  }
  assert.equal(w.cleanReplay(null, 'wave10'), null);
  assert.equal(JSON.parse(w.cleanReplay({...rp(), init: 8 * 9 + 8}, 'wave10')).init, 80, 'init = held direction*9 + previous direction, both up to 8');
  assert.equal(JSON.parse(w.cleanReplay({...rp('rush30'), seed: 1760000000000, hits: '0110', moves: {ewgf: 1, giwon: 0}, extra: 'x'}, 'rush30')).extra, undefined, 'unknown fields are not stored');
  assert.equal(w.cleanReplay({...rp(), ev: Array(w.REPLAY_EVENTS * 2 + 2).fill(1)}, 'wave10'), undefined, 'too many events');
  const bad = await (await me.submit({nick: 'alpha', replay: {...rp(), board: 'rush30'}})).json();
  assert.equal(bad.ok, true); assert.equal(bad.me.replay, false);
  const big = await me.submit({nick: 'bravo', score: 9, replay: rp('wave10', 3000)}); // ~6000 numbers: over the old 2000-char body cap, under SUBMIT_MAX
  assert.equal(big.status, 200); assert.equal((await big.json()).me.replay, true);
  const bd = await (await me.submit({nick: 'alpha', board: 'bd10', score: 12, tie: 3, detail: {dashes: 20, top: 3, chain: 5}, replay: rp('bd10')})).json();
  assert.equal(bd.me.replay, true);
  const wave = (await (await w.handle(req('/top?board=wave10'), env, NOW)).json()).rows.find(r => r.nick === 'alpha');
  assert.equal(wave.replay, false, 'the bd10 replay is not the wave10 one');
  // own delete
  const del = await (await w.handle(req('/score', {method: 'DELETE', body: JSON.stringify({board: 'bd10', nick: 'alpha', token: me.tokens.alpha})}), env, NOW)).json();
  assert.equal(del.deleted, 1); assert.equal((await getReplay(w, env, bd.id)).status, 404);
  // a ban hides the replay from everyone; an admin delete removes it
  const bravo = (await (await w.handle(req('/top?board=wave10'), env, NOW)).json()).rows.find(r => r.nick === 'bravo');
  const auth = {authorization: 'Bearer s3cret'};
  await w.handle(req('/ban', {method: 'POST', headers: auth, body: JSON.stringify({nick: 'bravo'})}), env, NOW);
  assert.equal((await getReplay(w, env, bravo.id)).status, 404);
  await w.handle(req('/ban?nick=bravo', {method: 'DELETE', headers: auth}), env, NOW);
  assert.equal((await getReplay(w, env, bravo.id)).status, 200);
  await w.handle(req('/scores/' + bravo.id, {method: 'DELETE', headers: auth}), env, NOW);
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) AS n FROM replays WHERE score_id=?').get(bravo.id).n, 0);
  assert.equal((await getReplay(w, env, 'x')).status, 400);
});
test('replay: a banned player never stores one, and its run does not push a visible replay out', async () => {
  const w = await worker(), env = {DB: fakeD1(), ADMIN_TOKEN: 's3cret'}, me = owned(w, env);
  for (let i = 0; i < 10; i++) await me.submit({nick: 'p' + i + 'x', score: 1 + i, tie: 0, replay: rp()});
  me.tokens.cheat = (await claim(w, env, 'cheat')).token;
  await w.handle(req('/ban', {method: 'POST', headers: {authorization: 'Bearer s3cret'}, body: JSON.stringify({nick: 'cheat'})}), env, NOW);
  const r = await (await me.submit({nick: 'cheat', score: 19, tie: 0, replay: rp()})).json();
  assert.equal(r.me.replay, false);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) AS n FROM replays WHERE board='wave10'").get().n, 10, 'the 10th visible player keeps theirs');
});

/* ---------- 결정 41(crown): crowns over the Challenge Mode top 10 ---------- */
test('crowns: /posts lists [board, rank] for nicknames in a crown board top 10 (shared places, bans skipped, cache cleared by this isolate)', async () => {
  const w = await worker(), env = {DB: fakeD1(), ADMIN_TOKEN: 's3cret'}, me = owned(w, env);
  await me.submit({nick: 'alpha', score: 9, tie: 1});
  await me.submit({nick: 'bravo', score: 9, tie: 1});
  await me.submit({nick: 'alpha', board: 'bd10', score: 12, tie: 3, detail: {dashes: 20, top: 3, chain: 5}});
  await me.submit({nick: 'charlie', board: 'ewgf20', score: 100, tie: 0, detail: {hits: 20, target: 20, mean: 0}}); // a switched-off board: no crown
  for (const nick of ['alpha', 'bravo', 'charlie']) await me.post({nick, text: 'hi ' + nick}, NOW + 1);
  let res = await (await w.handle(req('/posts'), env, NOW + 2)).json();
  assert.deepEqual(res.crowns, {alpha: [['wave10', 1], ['bd10', 1]], bravo: [['wave10', 1]]});
  // a new submit in this isolate refreshes the crowns at once
  await me.submit({nick: 'charlie', score: 10, tie: 0}, NOW + 3);
  res = await (await w.handle(req('/posts'), env, NOW + 4)).json();
  assert.deepEqual(res.crowns.charlie, [['wave10', 1]]); assert.deepEqual(res.crowns.alpha, [['wave10', 2], ['bd10', 1]]);
  // a ban takes the crown away
  await w.handle(req('/ban', {method: 'POST', headers: {authorization: 'Bearer s3cret'}, body: JSON.stringify({nick: 'charlie'})}), env, NOW + 5);
  res = await (await w.handle(req('/posts'), env, NOW + 6)).json();
  assert.equal(res.crowns.charlie, undefined); assert.deepEqual(res.crowns.alpha, [['wave10', 1], ['bd10', 1]]);
  // reads are cached for a few minutes: another isolate's change shows after the TTL
  env.DB.db.prepare("DELETE FROM scores WHERE nick='bravo'").run();
  assert.deepEqual((await (await w.handle(req('/posts'), env, NOW + 7)).json()).crowns.bravo, [['wave10', 1]]);
  assert.equal((await (await w.handle(req('/posts'), env, NOW + 7 + 5 * 60e3)).json()).crowns.bravo, undefined);
});

test('wave5 (결정 42(wave5)): −centiseconds rank the fastest first, a slower run never replaces a faster one, the board wears crowns', async () => {
  const w = await worker(), env = {DB: fakeD1()}, me = owned(w, env);
  const five = (nick, cs, chain = 5, now = NOW) => me.submit({board: 'wave5', nick, score: -cs, tie: chain, detail: {chain}}, now);
  assert.equal((await five('alpha', 150)).status, 200); await five('bravo', 123, 3); await five('charlie', 123, 5);
  const slower = await (await five('alpha', 200, 5, NOW + 1000)).json();
  assert.equal(slower.improved, false); assert.equal(slower.me.score, -150, 'a slower run keeps the faster row');
  const top = await (await w.handle(req('/top?board=wave5'), env, NOW)).json();
  assert.deepEqual(top.rows.map(r => [r.rank, r.nick, r.score]), [[1, 'charlie', -123], [2, 'bravo', -123], [3, 'alpha', -150]], 'same time: the longer chain first');
  const faster = await (await five('alpha', 99, 2, NOW + 2000)).json();
  assert.equal(faster.improved, true); assert.equal(faster.rank, 1); assert.equal(faster.id, slower.id);
  await me.post({nick: 'alpha', text: 'hi'}, NOW + 3);
  assert.deepEqual((await (await w.handle(req('/posts'), env, NOW + 4)).json()).crowns.alpha, [['wave5', 1]]);
  const {validate} = w, e = over => entry({board: 'wave5', score: -123, tie: 5, detail: {chain: 5}, ...over});
  assert.equal(validate(e()).error, undefined);
  for (const [k, v] of Object.entries({score: e({score: 0}), 'score slow': e({score: -2001}), tie: e({tie: 6, detail: {chain: 6}}), 'detail frac': e({score: -12.5}), 'detail tie': e({tie: 4})})) assert.equal(validate(v).error, k.split(' ')[0], k);
});

/* ---------- 결정 40(post-edit): own edits and deletes ---------- */
test('post edit/delete: only the author, text rules kept, edited_at set, placeholder while others replied, votes and replies follow', async () => {
  const w = await worker(), env = {DB: fakeD1()}, me = owned(w, env);
  const id = (await (await me.post({nick: 'alpha', text: 'first'})).json()).id;
  const lone = (await (await me.post({nick: 'alpha', text: 'lonely'})).json()).id;
  await me.reply({nick: 'bravo', id, text: 'bravo reply'});
  const call = (method, p, body, now = NOW + 10) => w.handle(req(p, {method, body: JSON.stringify(body)}), env, now);
  const edit = (nick, body, now) => call('POST', '/edit', {nick, token: me.tokens[nick], ...body}, now);
  const remove = (nick, body, now) => call('DELETE', '/post', {nick, token: me.tokens[nick], ...body}, now);
  assert.equal((await edit('bravo', {kind: 'post', id, text: 'hijack'})).status, 403);
  assert.deepEqual(await (await edit('bravo', {kind: 'post', id, text: 'hijack'})).json(), {error: 'owner'});
  assert.equal((await edit('alpha', {kind: 'post', id, text: ' '})).status, 400);
  assert.equal((await edit('alpha', {kind: 'note', id, text: 'x'})).status, 400);
  assert.equal((await edit('alpha', {kind: 'post', id: 999, text: 'x'})).status, 404);
  assert.equal((await call('POST', '/edit', {nick: 'alpha', token: 'nope', kind: 'post', id, text: 'x'})).status, 403);
  const ok = await (await edit('alpha', {kind: 'post', id, text: '  second\nversion '}, NOW + 20)).json();
  const row = ok.rows.find(p => p.id === id);
  assert.equal(row.text, 'second version'); assert.equal(row.edited_at, NOW + 20);
  const replyId = row.replies[0].id;
  assert.equal((await edit('alpha', {kind: 'reply', id: replyId, text: 'not mine'})).status, 403);
  const re = await (await edit('bravo', {kind: 'reply', id: replyId, text: 'bravo edited'}, NOW + 30)).json();
  assert.equal(re.rows.find(p => p.id === id).replies[0].edited_at, NOW + 30);
  // a vote, then the author deletes: placeholder with the reply, no nick/text/votes, no new replies or votes
  await post('/vote', {nick: 'bravo', token: me.tokens.bravo, id, v: 1})(w, env);
  const gone = await (await remove('alpha', {kind: 'post', id})).json();
  const ph = gone.rows.find(p => p.id === id);
  assert.deepEqual([ph.deleted, ph.nick, ph.text, ph.up, ph.replies.length], [1, '', '', 0, 1]);
  assert.equal(env.DB.votes.length, 0);
  assert.equal((await me.reply({nick: 'bravo', id, text: 'late'})).status, 404);
  assert.equal((await post('/vote', {nick: 'bravo', token: me.tokens.bravo, id, v: 1})(w, env)).status, 404);
  assert.equal((await edit('alpha', {kind: 'post', id, text: 'undo'})).status, 404, 'a placeholder is not editable');
  // a post nobody replied to goes for good; the last reply leaving takes the placeholder along
  const l = await (await remove('alpha', {kind: 'post', id: lone})).json();
  assert.equal(l.rows.some(p => p.id === lone), false);
  const last = await (await remove('bravo', {kind: 'reply', id: replyId})).json();
  assert.equal(last.rows.some(p => p.id === id), false); assert.equal(env.DB.posts.length, 0);
  assert.equal((await w.handle(req('/post', {method: 'DELETE', headers: {origin: 'https://evil.example'}, body: '{}'}), env, NOW)).status, 403, 'origin gate');
});
test('own post delete: a reply, a vote or the last reply leaving between its statements leaves no orphan reply, stray vote or empty placeholder', async () => {
  // Another request's single statement (the same SQL /reply, /vote and a reply delete run) lands right after the k-th statement of the delete.
  const others = {
    reply: db => db.prepare("INSERT INTO replies (post_id,nick,text,created_at) SELECT 1,'charlie','late',1 WHERE EXISTS (SELECT 1 FROM posts WHERE id=1 AND deleted=0)").run(),
    vote: db => db.prepare("INSERT INTO votes (post_id,key,v,created_at) SELECT 1,'charlie',1,1 WHERE EXISTS (SELECT 1 FROM posts WHERE id=1 AND deleted=0) ON CONFLICT(post_id,key) DO UPDATE SET v=excluded.v").run(),
    unreply: db => { db.prepare('DELETE FROM replies WHERE post_id=1').run(); db.prepare('DELETE FROM posts WHERE id=1 AND deleted=1 AND NOT EXISTS (SELECT 1 FROM replies WHERE post_id=1)').run(); },
  };
  for (const [name, other] of Object.entries(others)) for (let k = 0; k < 14; k++) {
    const w = await worker(), d1 = fakeD1(), env = {DB: d1}, me = owned(w, env);
    await me.post({nick: 'alpha', text: 'first'});
    if (name === 'unreply') await me.reply({nick: 'bravo', id: 1, text: 'hi'});
    let n = 0;
    env.DB = {prepare(sql) { const st = d1.prepare(sql), after = f => async (...a) => { const r = await f(...a); if (n++ === k) other(d1.db); return r; };
      const w2 = {bind(...a) { st.bind(...a); return w2; }, run: after(st.run), all: after(st.all), first: after(st.first)}; return w2; }};
    const res = await w.handle(req('/post', {method: 'DELETE', body: JSON.stringify({kind: 'post', id: 1, nick: 'alpha', token: me.tokens.alpha})}), env, NOW + 10);
    assert.equal(res.status, 200, name + ' at ' + k);
    const count = sql => d1.db.prepare(sql).get().n;
    assert.equal(count('SELECT COUNT(*) AS n FROM replies r WHERE NOT EXISTS (SELECT 1 FROM posts p WHERE p.id=r.post_id)'), 0, 'orphan reply: ' + name + ' at ' + k);
    assert.equal(count('SELECT COUNT(*) AS n FROM votes v WHERE NOT EXISTS (SELECT 1 FROM posts p WHERE p.id=v.post_id AND p.deleted=0)'), 0, 'stray vote: ' + name + ' at ' + k);
    assert.equal(count('SELECT COUNT(*) AS n FROM posts p WHERE p.deleted=1 AND NOT EXISTS (SELECT 1 FROM replies r WHERE r.post_id=p.id)'), 0, 'empty placeholder: ' + name + ' at ' + k);
    assert.equal(count('SELECT COUNT(*) AS n FROM posts WHERE id=1 AND deleted=0'), 0, 'the post is gone or a placeholder: ' + name + ' at ' + k);
  }
  // 결정 40(post-edit): any reply keeps the thread, the author's own reply too
  const w = await worker(), env = {DB: fakeD1()}, me = owned(w, env);
  await me.post({nick: 'alpha', text: 'first'}); await me.reply({nick: 'alpha', id: 1, text: 'my own reply'});
  await w.handle(req('/post', {method: 'DELETE', body: JSON.stringify({kind: 'post', id: 1, nick: 'alpha', token: me.tokens.alpha})}), env, NOW + 10);
  assert.deepEqual(env.DB.posts.map(p => [p.id, p.deleted]), [[1, 1]]); assert.equal(env.DB.replies.length, 1);
});
test('migration 2026-10-16: an existing posts/replies table gets edited_at and deleted', async () => {
  const {DatabaseSync} = require('node:sqlite');
  const db = new DatabaseSync(':memory:');
  db.exec('CREATE TABLE posts (id INTEGER PRIMARY KEY AUTOINCREMENT, nick TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL); CREATE TABLE replies (id INTEGER PRIMARY KEY AUTOINCREMENT, post_id INTEGER NOT NULL, nick TEXT NOT NULL, text TEXT NOT NULL, created_at INTEGER NOT NULL)');
  db.prepare('INSERT INTO posts (nick,text,created_at) VALUES (?,?,?)').run('alpha', 'old', 1);
  db.exec(fs.readFileSync(path.join(__dirname, '../worker/migrate-2026-10-16-post-edit.sql'), 'utf8'));
  assert.deepEqual({...db.prepare('SELECT * FROM posts').get()}, {id: 1, nick: 'alpha', text: 'old', created_at: 1, edited_at: null, deleted: 0});
  assert.ok(db.prepare('PRAGMA table_info(replies)').all().some(c => c.name === 'edited_at'));
  db.exec(fs.readFileSync(path.join(__dirname, '../worker/schema.sql'), 'utf8')); // schema.sql stays safe to re-run on the migrated database (creates replays)
  assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE name='replays'").get());
});
test('every built article is navigable in the app and accepted by page view tracking',async()=>{
  const {slugs}=require('../tools/build-site').contentSources();
  const html=require('../tools/assemble').assemble();
  const tree=html.slice(html.indexOf('id="navTree"'),html.indexOf('class="sidebar-tools"'));
  const pages=[...tree.matchAll(/data-page="([^"]+)"/g)].map(match=>match[1]);
  assert.deepEqual(pages.sort(),[...slugs].sort());
  const w=await worker(), env={DB:fakeD1()};
  for(const page of slugs) {
    const response=await post('/pageviews',{page,source:'internal:'+page})(w,env);
    assert.equal(response.status,204,page);
  }
});
