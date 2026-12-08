const {test} = require('node:test');
const assert = require('node:assert/strict');
const origin = 'https://mishimaryu.com';
const request = (query, headers = {}) => new Request('https://board.test/players/search?q='+encodeURIComponent(query), {
  headers:{origin, 'cf-connecting-ip':'192.0.2.1', ...headers},
});
const page = content => '<main><div id="search-results"><div class="container">'+content+'</div></div></main>';
const table = rows => page('<table><tbody>'+rows.join('')+'</tbody></table>');
const row = (id,name,platform) => '<tr><td><a href="/player/'+id+'">'+name+'</a><svg><title>'+platform+'</title></svg></td></tr>';
const html = body => new Response(body,{headers:{'content-type':'text/html;charset=UTF-8'}});

test('public search returns distinct Tekken IDs and platforms, caches only successful searches for five minutes',async t=>{
  const {handle} = await import('../worker/index.js');
  const upstream = t.mock.method(globalThis,'fetch',async (url, options)=>{
    assert.equal(url.origin+url.pathname,'https://wank.wavu.wiki/player/search');
    assert.equal(url.searchParams.get('q'),'R & D');
    assert.equal(options.redirect,'error'); assert.match(options.headers['user-agent'],/^mishima-dojo-board /);
    return html(table([
      row('AbCd1234EfGh','Rock &amp; &#x30ED;','steam'),
      row('Zy98Xw76Vu54','Rock &amp; &#x30ED;','playstation'),
      row('AbCd1234EfGh','Rock &amp; &#x30ED;','steam'),
    ]));
  });
  const {default:worker} = await import('../worker/entry.js');
  const req = request(' R & D ');
  const first = await worker.fetch(req,{});
  assert.equal(first.headers.get('access-control-allow-origin'),origin);
  assert.deepEqual(await first.json(),{players:[
    {id:'AbCd1234EfGh',name:'Rock & ロ',platform:'steam'},
    {id:'Zy98Xw76Vu54',name:'Rock & ロ',platform:'playstation'},
  ]});
  await handle(req,{},Date.now()+1);
  assert.equal(upstream.mock.callCount(),1);
  await handle(req,{},Date.now()+301000);
  assert.equal(upstream.mock.callCount(),2);
});

test('empty results, invalid queries, upstream format failures and rate limits remain distinct',async t=>{
  const {handle} = await import('../worker/index.js');
  let body = '<html>unrecognized page</html>';
  const upstream = t.mock.method(globalThis,'fetch',async ()=>html(body));
  const search = (query,env = {},headers = {})=>handle(request(query,headers),env);
  for (const query of ['','무릎','x'.repeat(65),'a\u0000bc']) assert.equal((await search(query)).status,400);
  assert.equal((await search('accepted',{}, {origin:'https://other.test'})).status,403);
  const env = {NICK_LIMIT:{limit:async ({key})=>{
    assert.equal(key,'player-search:192.0.2.1'); return {success:false};
  }}};
  assert.equal((await search('accepted',env)).status,429);
  assert.equal(upstream.mock.callCount(),0);
  assert.equal((await search('absent name')).status,502);
  body = page('<div style="margin-bottom: 1em">No players found for ⟨absent name⟩</div>');
  assert.deepEqual(await (await search('absent name')).json(),{players:[]});
  assert.equal(upstream.mock.callCount(),2);
  body = table(['<tr><td>unknown candidate markup</td></tr>']);
  assert.equal((await search('markup changed')).status,502);
});

test('oversized and stalled responses terminate without caching an error',async t=>{
  const {handle} = await import('../worker/index.js');
  t.mock.method(globalThis,'fetch',async ()=>html('x'.repeat(512*1024+1)));
  assert.equal((await handle(request('bounded'),{})).status,502);
  t.mock.timers.enable({apis:['setTimeout']});
  const started = Promise.withResolvers();
  globalThis.fetch.mock.mockImplementation((url,{signal})=>new Promise((_,reject)=>{
    signal.addEventListener('abort',()=>reject(new Error('aborted')), {once:true});
    started.resolve();
  }));
  const response = handle(request('bounded'),{});
  await started.promise;
  t.mock.timers.tick(8000);
  assert.equal((await response).status,504);
});

test('format characters neither satisfy nor fill the visible 3..64 length, and Wavu receives the query as typed',async t=>{
  const {handle} = await import('../worker/index.js');
  const seen = [];
  const upstream = t.mock.method(globalThis,'fetch',async url=>{
    seen.push(url.searchParams.get('q'));
    return html(table([row('AbCd1234EfGh','visible','steam')]));
  });
  for (const query of ['​‌‍','⁠'.repeat(5),'ab​','​ ab‍ ','a⁠⁠b','x'.repeat(65)+'​','​'.repeat(300)+'abc']) {
    assert.equal((await handle(request(query),{})).status,400,JSON.stringify(query));
  }
  assert.equal(upstream.mock.callCount(),0);
  const accepted = ['a​bc','ab‍c ','x'.repeat(64)+'​'.repeat(10)];
  for (const query of accepted) assert.equal((await handle(request(query),{})).status,200,JSON.stringify(query));
  assert.deepEqual(seen,accepted.map(query=>query.trim()));
});

test('an oversized page keeps the complete rows read after the results marker and fails when none was read',async t=>{
  const {handle} = await import('../worker/index.js');
  const limit = 512*1024, id = i => ('p'+String(i).padStart(3,'0')).padEnd(12,'Q');
  const oversized = body => new Response(body,{headers:{'content-type':'text/html','content-length':String(body.length)}});
  const filler = '<td>'+'y'.repeat(20000)+'</td>';
  const pages = {
    'many rows': table(Array.from({length:60},(_,i)=>row(id(i),'n'+i,'xbox')))+'<!--'+'x'.repeat(limit)+'-->',
    'cut row': table(Array.from({length:40},(_,i)=>row(id(i),'n'+i,'steam').replace('</tr>',filler+'</tr>'))),
  };
  let body;
  t.mock.method(globalThis,'fetch',async ()=>oversized(body));
  for (const [query,page] of Object.entries(pages)) {
    body = page;
    const response = await handle(request(query),{});
    assert.equal(response.status,200,query);
    const {players} = await response.json();
    const complete = Math.min(50,(page.slice(0,limit).match(/<\/tr>/g) || []).length);
    assert.ok(complete>0 && complete<(query==='cut row' ? 40 : 60));
    assert.equal(players.length,complete,query); assert.deepEqual(players[0],{id:id(0),name:'n0',platform:query==='cut row' ? 'steam' : 'xbox'});
  }
  for (body of [page('<table><tbody><tr><td>'+'z'.repeat(limit)), '<main>'+'z'.repeat(limit)+page('')]) {
    assert.equal((await handle(request('nothing read'),{})).status,502);
  }
});
