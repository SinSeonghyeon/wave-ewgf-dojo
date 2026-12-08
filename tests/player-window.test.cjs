const {test} = require('node:test');
const assert = require('node:assert/strict');
const A = 'Pq12Rs34Tu56', B = 'Mn78Lk65Ji43', C = 'AbCd1234EfGh';
const origin = 'https://mishimaryu.com';
const seconds = 1796535772;
const get = async (route,query,env = {},site = origin,now = seconds) => {
  const {handle} = await import('../worker/index.js');
  return handle(new Request('https://board.test'+route+'?'+query,{headers:{origin:site,'cf-connecting-ip':'192.0.2.1'}}),env,now*1000);
};
const call = (query,env,site,now) => get('/players/window',query,env,site,now);
const windowOf = (id,before) => 'id='+id+'&before='+before+'&feed=replays';
// 'BIG…' strings become bare numbers above Number.MAX_SAFE_INTEGER in the feed text, as Wavu sends user IDs.
const raw = rows => JSON.stringify(rows).replace(/"BIG(\d+)"/g,'$1');
const exact = rows => JSON.parse(JSON.stringify(rows).replace(/"BIG(\d+)"/g,'"$1"'));
const feed = text => new Response(text,{headers:{'content-type':'application/json'}});
const game = (before,p1 = A,p2 = B,extra = {}) => ({
  battle_at:before-1, p1_name:'무릎', p1_polaris_id:p1, p1_user_id:'BIG123456789012345678',
  p2_name:'무릎팬', p2_polaris_id:p2, p2_user_id:'BIG987654321098765432',
  p1_chara_id:8, p2_chara_id:42, stage_id:200, p2_rounds:3, winner:2, ...extra,
});
const others = (before,count = 20) => Array.from({length:count},(_,i)=>game(before,C,B,{battle_at:before-2-i}));
const mine = (rows,id = A) => exact(rows.filter(row=>row.p1_polaris_id===id || row.p2_polaris_id===id));
const parsedWhole = (spy,text) => spy.mock.calls.some(c=>typeof c.arguments[0]==='string' && c.arguments[0].length>=text.length);

test('window accepts only id, before and feed=replays, and checks origin and PLAYER_RANK_LIMIT before fetching',async t=>{
  const upstream = t.mock.method(globalThis,'fetch',async ()=>feed('[]'));
  const before = seconds-5, q = 'id='+A+'&before='+before;
  for (const query of ['','id='+A,'before='+before,'id=short&before='+before,'id='+A+'&before=699','id='+A+'&before='+(seconds+1),
    'id='+A+'&before=1e9',q+'&feed=ratings',q+'&feed=',q+'&id='+B,q+'&before='+before,q+'&feed=replays&feed=replays',
    q+'&q=x','q=x&before='+before,'recent=1&before='+before]) {
    assert.equal((await call(query)).status,400,query);
  }
  assert.equal((await call(q,{},'https://third.example')).status,403);
  const env = {NICK_LIMIT:{limit:async ()=>assert.fail('window uses PLAYER_RANK_LIMIT')},
    PLAYER_RANK_LIMIT:{limit:async ({key})=>{ assert.equal(key,'player-window:192.0.2.1'); return {success:false}; }}};
  for (const query of [q,windowOf(A,before)]) assert.equal((await call(query,env)).status,429);
  assert.equal(upstream.mock.callCount(),0);
});

test('one player\'s rows are cut out of the feed without parsing all of it, whatever the names contain',async t=>{
  const before = seconds-10;
  const rows = [
    game(before,A,B,{p1_name:'{무릎}',p2_name:'}"\\{'}),
    ...others(before,10),
    game(before,C,B,{p1_name:A}), // a name equal to the ID alone is not this player's game
    game(before,B,A,{p1_name:A,p2_name:'\\\\"}'}), // the ID twice in one row is still one row
    game(before,B,A,{p1_name:'x{"'+A,battle_at:before-699}), // an escaped quote and a brace right before the ID
    game(before,A,C,{p2_name:'\\',winner:1,meta:{seen:'}',nested:{deep:'{'}}}), // an unknown nested field
    ...others(before,10),
  ];
  const text = raw(rows);
  const upstream = t.mock.method(globalThis,'fetch',async (url,init)=>{
    assert.equal(url.origin+url.pathname,'https://wank.wavu.wiki/api/replays');
    assert.equal(url.searchParams.get('before'),String(before)); assert.equal([...url.searchParams.keys()].length,1);
    assert.equal(init.redirect,'error'); assert.match(init.headers['accept-encoding'],/gzip/);
    // Wavu can see who is calling: the site's public URL, never a personal contact.
    assert.equal(init.headers['user-agent'],'mishima-dojo-board (+https://mishimaryu.com/)');
    return feed(text);
  });
  const parse = t.mock.method(JSON,'parse');
  const response = await call(windowOf(A,before));
  assert.equal(parsedWhole(parse,text),false);
  assert.equal(response.status,200); assert.equal(response.headers.get('access-control-allow-origin'),origin);
  const result = await response.json();
  assert.deepEqual(result,{before,after:before-700,source:{replays:'ok'},replays:mine(rows)});
  assert.equal(result.replays.length,4); assert.equal(result.replays[0].p2_user_id,'987654321098765432');
  assert.equal(result.replays[0].p1_name,'{무릎}'); assert.equal(result.replays[1].p2_name,'\\\\"}');
  assert.equal(upstream.mock.callCount(),1);
});

test('rows that cannot be isolated fall back to the full parse with the same result, which later players reuse',async t=>{
  const before = seconds-20;
  const rows = [...others(before,5),game(before,A,C,{p2_name:'}'.repeat(9)}),...others(before,5),game(before,B,A)];
  const text = raw(rows);
  const upstream = t.mock.method(globalThis,'fetch',async ()=>feed(text));
  const parse = t.mock.method(JSON,'parse');
  const result = await (await call(windowOf(A,before))).json();
  assert.equal(parsedWhole(parse,text),true);
  assert.deepEqual(result.replays,mine(rows)); assert.equal(result.replays.length,2);
  assert.deepEqual((await (await call(windowOf(C,before))).json()).replays,mine(rows,C));
  assert.equal(upstream.mock.callCount(),1);
});

test('another player in the same interval is extracted from the cached text for 90 seconds; one interval is held',async t=>{
  const before = seconds-100, other = before-50;
  const rows = [game(before,A,B),...others(before),game(before,B,C)];
  const upstream = t.mock.method(globalThis,'fetch',async url=>feed(raw(url.searchParams.get('before')===String(before) ? rows : others(other))));
  assert.deepEqual((await (await call(windowOf(A,before))).json()).replays,mine(rows));
  assert.deepEqual((await (await call(windowOf(C,before),{},origin,seconds+89)).json()).replays,mine(rows,C));
  assert.equal(upstream.mock.callCount(),1);
  assert.deepEqual((await (await call(windowOf(B,before),{},origin,seconds+90)).json()).replays,mine(rows,B));
  assert.equal(upstream.mock.callCount(),2);
  await call(windowOf(A,other),{},origin,seconds+91);
  await call(windowOf(A,before),{},origin,seconds+92);
  assert.equal(upstream.mock.callCount(),4);
});

test('out-of-window rows, malformed and oversized feeds are 502 upstream and never cached; an empty interval is ok',async t=>{
  const before = seconds-60;
  let body;
  const upstream = t.mock.method(globalThis,'fetch',async ()=>body());
  const cases = {
    old:()=>feed(raw([game(before,A,B,{battle_at:before-700}),...others(before)])),
    future:()=>feed(raw([...others(before),game(before,B,A,{battle_at:before+1})])),
    newestOther:()=>feed(raw([game(before,C,B,{battle_at:before+1}),game(before),...others(before)])),
    badSide:()=>feed(raw([game(before,'short',A),...others(before)])),
    notArray:()=>feed('{"unexpected":[]}'),
    notRows:()=>feed('["x"]'),
    challenge:()=>new Response('Challenge',{status:403,headers:{'content-type':'text/html'}}),
    html:()=>new Response('[]',{headers:{'content-type':'text/html'}}),
    size:()=>new Response('[]',{headers:{'content-type':'application/json','content-length':String(16*1024*1024)}}),
  };
  for (const [name,make] of Object.entries(cases)) {
    body = make;
    const response = await call(windowOf(A,before));
    assert.equal(response.status,502,name);
    assert.deepEqual(await response.json(),{before,after:before-700,source:{replays:'upstream'},replays:[],error:'upstream'},name);
  }
  assert.equal(upstream.mock.callCount(),Object.keys(cases).length);
  body = ()=>feed(' [ ] ');
  assert.deepEqual(await (await call(windowOf(A,before))).json(),{before,after:before-700,source:{replays:'ok'},replays:[]});
});

test('a stalled feed is a 504 timeout with the same shape',async t=>{
  const before = seconds-30;
  t.mock.timers.enable({apis:['setTimeout']});
  const started = Promise.withResolvers();
  t.mock.method(globalThis,'fetch',async (url,{signal})=>new Promise((_,reject)=>{
    signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true});
    started.resolve();
  }));
  const pending = call(windowOf(A,before));
  await started.promise; t.mock.timers.tick(5000);
  const response = await pending;
  assert.equal(response.status,504);
  assert.deepEqual(await response.json(),{before,after:before-700,source:{replays:'timeout'},replays:[],error:'timeout'});
});

test('Wavu 429/503 pauses every player route as 503 busy without fetching until Retry-After passes',async t=>{
  const {resetWavuBusy} = await import('../worker/wavu-html.js');
  resetWavuBusy(); t.after(resetWavuBusy);
  let reply;
  const upstream = t.mock.method(globalThis,'fetch',async ()=>reply());
  const busy = async (response,fetches) => {
    assert.equal(response.status,503); assert.deepEqual(await response.json(),{error:'busy'});
    assert.equal(upstream.mock.callCount(),fetches);
  };
  const start = seconds, before = seconds-400;
  reply = ()=>new Response('slow down',{status:429,headers:{'retry-after':'120'}});
  await busy(await call(windowOf(A,before),{},origin,start),1);
  await busy(await call(windowOf(A,before-1),{},origin,start+119),1);
  await busy(await get('/players/search','q=abc',{},origin,start+119),1);
  await busy(await get('/players/profile','id='+A,{},origin,start+119),1);
  reply = ()=>feed(raw([game(before)]));
  assert.equal((await call(windowOf(A,before),{},origin,start+120)).status,200);
  assert.equal(upstream.mock.callCount(),2);
  // A 503 without a numeric Retry-After waits one minute; the interval read before it is still served from memory.
  reply = ()=>new Response('',{status:503,headers:{'retry-after':'Wed, 21 Oct 2026 07:28:00 GMT'}});
  await busy(await call(windowOf(A,before-2),{},origin,start+121),3);
  assert.equal((await call(windowOf(B,before),{},origin,start+122)).status,200);
  await busy(await call(windowOf(A,before-2),{},origin,start+180),3);
  // Long Retry-After values are capped at ten minutes.
  reply = ()=>new Response('',{status:429,headers:{'retry-after':'86400'}});
  await busy(await call(windowOf(A,before-2),{},origin,start+181),4);
  await busy(await call(windowOf(A,before-3),{},origin,start+780),4);
  reply = ()=>new Response('Challenge',{status:403});
  assert.equal((await call(windowOf(A,before-3),{},origin,start+781)).status,502);
  assert.equal((await call(windowOf(A,before-3),{},origin,start+782)).status,502);
  assert.equal(upstream.mock.callCount(),6);
});

test('one shared Wavu budget covers every visitor and is spent only when the interval is fetched',async t=>{
  const before = seconds-4321;
  const upstream = t.mock.method(globalThis,'fetch',async ()=>feed(raw([game(before),...others(before,3)])));
  const keys = [];
  let allow = true;
  const env = {WAVU_REPLAY_LIMIT:{limit:async ({key})=>{ keys.push(key); return {success:allow}; }}};
  allow = false;
  const blocked = await call(windowOf(A,before),env);
  assert.equal(blocked.status,503); assert.deepEqual(await blocked.json(),{error:'busy'});
  assert.equal(upstream.mock.callCount(),0,'over budget, Wavu is not called');
  allow = true;
  assert.equal((await call(windowOf(A,before),env)).status,200);
  assert.equal((await call(windowOf(B,before),env)).status,200,'another player in the cached interval');
  assert.equal(upstream.mock.callCount(),1);
  assert.deepEqual(keys,['wavu-replays','wavu-replays'],'one fixed key for all visitors, not consulted on a cache hit');
});
