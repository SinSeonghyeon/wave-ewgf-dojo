const {test} = require('node:test');
const assert = require('node:assert/strict');
const ID='AbCd1234EfGh', OTHER='Zy98Xw76Vu54', AT=1796322431, NOW=(AT+1000)*1000;
const origin='https://mishimaryu.com';
const html=body=>new Response(body,{headers:{'content-type':'text/html;charset=UTF-8'}});
const card=(char,games)=>`<div class="rating"><div class="char">${char}</div><div class="mu">μ 1712</div>
  <div class="sigma"><sup>σ² 64</sup></div><div class="games">${games} games</div>
  <div class="last-seen"><time><script>printDate(${AT})</script></time></div></div>`;
const side=(position,id,name,char,change)=>`<td class="${position}"><span class="player"><a href="/player/${id}">${name}</a></span>
  <span class="char">${char}</span><span class="rating">1703 <span class="${change>0?'win':'lose'}">${change}</span></span></td>`;
const game=(at,score)=>`<tr><td class="battle-at"><time><script>printDateTime(${at})</script></time></td>
  ${side('left',ID,'Dojo&amp;Sample','Alisa',8)}<td class="result">${score}</td>${side('right',OTHER,'Riv&#x61;lSample','Paul',-8)}</tr>`;
const page=(rows,link='',cards=card('Alisa','1,250')+card('Roger',2))=>`<main>
  <div class="player-meta"><div class="name">Dojo&amp;Sample</div><span class="pola"><a href="/player/${ID}">${ID}</a></span>
  <svg><title>steam</title></svg></div><div class="player-ratings">${cards}</div><div class="player-tabs">Games</div>
  <div class="game-list"><table>${rows.join('')}</table></div><p>${link?'Showing':'Found'} ${rows.length} games.</p>
  ${link ? '<a href="'+link+'">Next page</a>' : ''}</main>`;
const request=async (query,env={},now=NOW)=>{
  const {handle}=await import('../worker/index.js');
  return handle(new Request('https://board.test/players/profile?'+query,{headers:{origin,'cf-connecting-ip':'192.0.2.9'}}),env,now);
};

test('profile returns all character counters, typed games and validated next cursor; subsequent pages and cache respect the ID',async t=>{
  const before=AT-90, calls=[];
  const mock=t.mock.method(globalThis,'fetch',async (url,init)=>{
    calls.push(url.href);
    assert.equal(init.redirect,'error'); assert.equal(url.origin,'https://wank.wavu.wiki');
    assert.match(init.headers['user-agent'],/^mishima-dojo-board /);
    return html(url.search ? page([game(before-20,'3-3')]) :
      page([game(AT,'3-1'),game(before,'1-3')],'/player/'+ID+'?before='+before));
  });
  const res=await request('id='+ID), profile=await res.json();
  assert.equal(res.status,200); assert.equal(res.headers.get('access-control-allow-origin'),origin);
  assert.equal(profile.name,'Dojo&Sample');assert.equal(profile.platform,'steam');assert.equal(profile.nextBefore,before);
  assert.deepEqual(profile.ratings,[{character:'Alisa',games:1250,rating:1712,deviation:64,lastSeen:AT},
    {character:'Roger',games:2,rating:1712,deviation:64,lastSeen:AT}]);
  assert.deepEqual(profile.matches[0],{at:AT,left:{id:ID,name:'Dojo&Sample',character:'Alisa',rating:1703,change:8},
    right:{id:OTHER,name:'RivalSample',character:'Paul',rating:1703,change:-8},leftRounds:3,rightRounds:1});
  await request('id='+ID);
  const next=await (await request('id='+ID+'&before='+profile.nextBefore)).json();
  assert.equal(next.nextBefore,null);assert.equal(next.matches[0].leftRounds,next.matches[0].rightRounds);
  assert.deepEqual(calls,['https://wank.wavu.wiki/player/'+ID,'https://wank.wavu.wiki/player/'+ID+'?before='+before]);
  await request('id='+ID,{},NOW+301000);
  assert.equal(mock.mock.callCount(),3);
});

test('markup changes and off-site, cross-player or non-progressing cursor links are rejected',async()=>{
  const {parsePlayerProfile}=await import('../worker/player-profile.js');
  const rows=[game(AT,'3-1')];
  for (const link of ['https://example.net/next','/player/'+OTHER+'?before='+AT,'/player/'+ID+'?before='+(AT+1),
    '/player/'+ID+'?before='+AT+'&extra=1']) {
    assert.throws(()=>parsePlayerProfile(page(rows,link),ID),/upstream/);
  }
  assert.throws(()=>parsePlayerProfile(page(rows,'/player/'+ID+'?before='+AT),ID,AT),/upstream/);
  assert.throws(()=>parsePlayerProfile(page(rows),OTHER),/upstream/);
  assert.throws(()=>parsePlayerProfile(page(rows).replace('Found 1 games','Found 5 games'),ID),/upstream/);
  assert.throws(()=>parsePlayerProfile(page(rows,'',card('Alisa',50)+card('Alisa',50)),ID),/upstream/);
  assert.deepEqual(parsePlayerProfile(page([]),ID).matches,[]);
  for (const score of ['','—','new result format']) {
    const profile=parsePlayerProfile(page([game(AT,score),game(AT-1,'3-2')]),ID);
    assert.equal(profile.matches.length,2);
    assert.equal(profile.matches[0].leftRounds,null);assert.equal(profile.matches[0].rightRounds,null);
    assert.equal(profile.matches[1].leftRounds,3);
  }
});

test('missing players, provider challenges, malformed responses, invalid queries and rate limits are distinct',async t=>{
  let body=new Response('blocked',{status:403});
  const mocked=t.mock.method(globalThis,'fetch',async()=>body);
  for (const params of ['','id=a','id='+ID+'&before=-1','id='+ID+'&before=9999999999','id='+ID+'&id='+OTHER]) {
    assert.equal((await request(params)).status,400);
  }
  const limiter={NICK_LIMIT:{limit:async({key})=>{assert.equal(key,'player-profile:192.0.2.9');return {success:false};}}};
  assert.equal((await request('id='+ID,limiter)).status,429);
  assert.equal(mocked.mock.callCount(),0);
  const query='id='+OTHER;
  assert.equal((await request(query)).status,502);
  body=html('<main><p>Player with TEKKEN ID &#39;'+OTHER+'&#39; not found.</p></main>');
  assert.equal((await request(query)).status,404);
  body=html('<main>unrecognized layout</main>');assert.equal((await request(query)).status,502);
  body=html('x'.repeat(2*1024*1024+1));assert.equal((await request(query)).status,502);
  body=html(page([game(AT,'3-1')]).replaceAll(ID,OTHER).replace('class="right"><span class="player"><a href="/player/'+OTHER,
    'class="right"><span class="player"><a href="/player/'+ID));
  assert.equal((await request(query)).status,200);
});

test('profile timeout is bounded across headers and body',async t=>{
  t.mock.timers.enable({apis:['setTimeout']});
  const started=Promise.withResolvers();
  t.mock.method(globalThis,'fetch',async (url,{signal})=>new Promise((_,reject)=>{
    signal.addEventListener('abort',()=>reject(new Error('aborted')),{once:true});
    started.resolve();
  }));
  const pending=request('id='+ID+'&before='+(AT-777));
  await started.promise; t.mock.timers.tick(8000);
  const res=await pending;assert.equal(res.status,504);assert.deepEqual(await res.json(),{error:'timeout'});
});

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

test('stage labels distinguish ranked variants and give readable names for unknown codes',()=>{
  const labels=fs.readFileSync(path.join(__dirname,'../src/js/35-player-labels.js'),'utf8');
  const context=vm.createContext({T:key=>key});
  vm.runInContext(labels,context);
  for (const [code,name] of [[200,'Urban Square (Evening)'],[201,'Urban Square'],[600,'PAC-PIXELS'],
    [1700,'Seaside Resort'],[1800,'Genmaji Temple'],[1801,'Genmaji Temple (Daytime)'],
    [1900,'Phoenix Gate'],[2200,'Baobab Horizon']]) assert.equal(context.viewerStageLabel(code),name);
  for (const code of [9999,null,'constructor']) assert.equal(context.viewerStageLabel(code),'viewer.unknownStage');
});

test('replay rank names and sprite badge indices use the same zero-based season ladder',()=>{
  const read = file=>fs.readFileSync(path.join(__dirname,'..','src',file),'utf8');
  const context = vm.createContext({});
  vm.runInContext(read('i18n/en.js')+"\nconst ASSET_ROOT='../'; const T=(key,code)=>I18N_EN[key](code);\n"+read('js/35-player-labels.js'),context);
  for (const [code,name] of [[0,'Beginner'],[29,'God of Destruction'],[30,'God of Destruction I'],
    [31,'God of Destruction II'],[32,'God of Destruction III'],[36,'God of Destruction VII'],[37,'God of Destruction ∞']]) {
    assert.equal(context.viewerRankIndex(code,30302),code);
    assert.equal(context.viewerRankLabel(code,30302),name,'no internal code beside the name');
  }
  assert.equal(context.viewerRankIndex(29,10600),29);
  assert.equal(context.viewerRankIndex(100,10600),29);
  assert.equal(context.viewerRankLabel(100,10600),'God of Destruction');
  for (const [code,version] of [[30,10600],[31,null],[38,30302]]) {
    assert.equal(context.viewerRankIndex(code,version),null);
    assert.equal(context.viewerRankLabel(code,version),'#'+code,'an unknown code is shown raw');
  }
  // The viewer draws badges from the distribution sprite: one cell per ladder index.
  const sprite=fs.readFileSync(path.join(__dirname,'../src/pages/rank-atlas/band.css'),'utf8');
  assert.match(sprite,/background-size: 100% 3800%; background-position: center calc\(var\(--badge-index\) \* 100% \/ 37\)/);
});
