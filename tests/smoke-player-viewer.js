const assert = require('node:assert/strict');
const net = require('node:net');
const fs = require('node:fs');
const path = require('node:path');
const {withTestSite} = require('./helpers/site.cjs');
const {createServer} = require('../tools/serve');
const {launch,sleep} = require('../tools/cdp');

const at=1796322431, id='AbCd1234EfGh', opponent='Zy98Xw76Vu54';
const players=[{id,name:'DojoSample',platform:'steam'},{id:opponent,name:'RivalSample',platform:'steam'}];
const ratingCounts=[['Alisa',650],['Roger',75],['Devil Jin',484],['Feng',135],['Dragunov',372],['Lidia',16],
  ['Paul',4],['Jin',116],['Bryan',126],['Clive',39],['Heihachi',39]];
const ratings=ratingCounts.map(([character,games],i)=>({character,games,rating:1712-i,deviation:64+i,lastSeen:character==='Devil Jin'?at-3000:at-i}));
const match={at,left:{...players[0],character:'Alisa',rating:1703,change:8},right:{...players[1],character:'Paul',rating:1590,change:-8},leftRounds:3,rightRounds:1};
const matches=Array.from({length:32},(_,i)=>{
  const row={...match,at:at-i*100};
  if (i===0) return {...row,leftRounds:null,rightRounds:null};
  if (i>=21 && i<30) return {...row,leftRounds:0,rightRounds:3};
  if (i>=30) return {...row,left:{...row.left,character:'Devil Jin'},rightRounds:i===30?3:1};
  return row;
});
const profile={...players[0],ratings,matches,nextBefore:at-3101};
const replay={battle_at:at,battle_type:2,game_version:30302,stage_id:1900,winner:2,
  p1_polaris_id:opponent,p1_name:'RivalSample',p1_chara_id:0,p1_rank:32,p1_rounds:1,p1_power:373974,
  p2_polaris_id:id,p2_name:'DojoSample',p2_chara_id:18,p2_rank:31,p2_rounds:3,p2_power:377388,p2_user_id:'912345678901234567'};

async function smoke(output) {
  const regionData=fs.readFileSync(path.join(__dirname,'../src/pages/rank-atlas/regional.js'),'utf8');
  const snapshot=JSON.parse(regionData.split('// BEGIN GENERATED SAMPLES')[1].split('// END GENERATED SAMPLES')[0])
    .find(sample=>sample.season===3);
  const rankCounts=snapshot.counts[0].map((_,code)=>snapshot.counts.reduce((sum,region)=>sum+region[code],0));
  const population=rankCounts.reduce((sum,n)=>sum+n,0);
  const populationShare=n=>new Intl.NumberFormat('ko-KR',{style:'percent',maximumFractionDigits:2}).format(n/population);
  const roster=fs.readFileSync(path.join(__dirname,'../src/i18n/en.js'),'utf8');
  for (const [,code] of roster.matchAll(/'viewer\.fighter\.(\d+)'/g)) for (const type of ['face','full']) {
    const file=path.join(output,'viewer-art',type,code+'.webp');
    assert.equal(fs.readFileSync(file).toString('ascii',8,12),'WEBP',file);
  }
  for (const relative of fs.readdirSync(output,{recursive:true}).filter(p=>path.basename(p)==='index.html')) {
    const html=fs.readFileSync(path.join(output,relative),'utf8');
    if (/<meta http-equiv="refresh"/i.test(html)) continue;
    assert.equal((html.match(/<form\b[^>]*\bid="globalPlayerSearch"/g)||[]).length,1,relative+' must have one global player search');
  }
  const probe=net.createServer();
  await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const browser=await launch({port,profile:'dojo-viewer-smoke-'+process.pid,webgl:false});
  const {send,evalJs,navigate}=browser, server=createServer(output);
  const click=selector=>evalJs(`document.querySelector(${JSON.stringify(selector)}).click()`);
  const text=selector=>evalJs(`document.querySelector(${JSON.stringify(selector)}).textContent`);
  // The sprite cell (replay rank code) of the first rank badge inside `selector`, or null. run=false returns the expression for waitFor.
  const badgeExpr=selector=>`(b=>b?Number(b.style.getPropertyValue('--badge-index')):null)(document.querySelector(${JSON.stringify(selector+' .viewer-rank-art')}))`;
  const badgeAt=(selector,run=true)=>run?evalJs(badgeExpr(selector)):badgeExpr(selector);
  const heroRank='.viewer-hero-rank.viewer-verified';
  const metrics=()=>evalJs("[...document.querySelectorAll('.viewer-metrics dd')].map(e=>e.textContent)");
  const globalStat=key=>text('.viewer-global-stats [data-stat="'+key+'"]');
  const powerPoints=()=>evalJs("[...document.querySelectorAll('.viewer-power [data-power-day][data-power]')].map(el=>[el.dataset.powerDay,Number(el.dataset.power)])");
  const reportLayout=()=>evalJs(`(()=>{
    const report=document.querySelector('.viewer-report');
    const [roster,history,stats]=['.viewer-profile','.viewer-history','.viewer-dojo-stats'].map(q=>report.querySelector(q));
    const rect=el=>el.getBoundingClientRect().toJSON();
    return {roster:rect(roster),history:rect(history),stats:rect(stats),
      readingOrder:Boolean(roster.compareDocumentPosition(history)&Node.DOCUMENT_POSITION_FOLLOWING) &&
        Boolean(history.compareDocumentPosition(stats)&Node.DOCUMENT_POSITION_FOLLOWING)};
  })()`);
  async function assertPowerLine() {
    const days=(await powerPoints()).sort(([a],[b])=>a.localeCompare(b));
    const points=await evalJs("[...document.querySelectorAll('.viewer-power-chart circle')].map(p=>p.querySelector('title').textContent)");
    assert.equal(points.length,days.length);
    for (const [i,[day,value]] of days.entries()) {
      assert.ok(points[i].includes(day) && points[i].replace(/,/g,'').includes(String(value)));
    }
    assert.equal(await evalJs("!!document.querySelector('.viewer-power-chart polyline')"),days.length>1);
  }
  const reply=(data,status=200,index=-1)=>evalJs(`viewerTest.reply(${JSON.stringify(data)},${status},${index})`);
  const count=()=>evalJs('viewerTest.requests.length');
  const markedRanks=()=>evalJs("[...document.querySelectorAll('.viewer-distribution [data-rank-code][data-player=true]')].map(el=>Number(el.dataset.rankCode))");
  async function assertStackedRanks(selected=null) {
    const chart=await evalJs(`(()=>{
      const bar=document.querySelector('.viewer-distribution .band');
      const marker=document.querySelector('.viewer-distribution-marker');
      const segments=[...bar.querySelectorAll(':scope > .segment[data-rank-code]')].map(el=>{
        const badge=el.querySelector(':scope > .rank-badge.t8');
        const style=getComputedStyle(badge);
        return {code:Number(el.dataset.rankCode),rect:el.getBoundingClientRect().toJSON(),
          badge:badge.getBoundingClientRect().toJSON(),index:style.getPropertyValue('--badge-index').trim(),
          sprite:style.backgroundImage,backgroundSize:style.backgroundSize,hit:el.classList.contains('is-hit')};
      });
      const badge=document.querySelector('.viewer-distribution-badge .rank-badge.t8');
      const cursor=bar.querySelector('.cursor');
      return {display:getComputedStyle(bar).display,segments,cursor:cursor.getBoundingClientRect().toJSON(),
        badgeIndex:badge?getComputedStyle(badge).getPropertyValue('--badge-index').trim():null,
        marker:marker?.getClientRects().length?marker.getBoundingClientRect().toJSON():null};
    })()`);
    assert.equal(chart.display,'flex');
    assert.deepEqual(chart.segments.map(s=>s.code),rankCounts.map((_,code)=>code));
    const first=chart.segments[0].rect, last=chart.segments.at(-1).rect;
    const width=last.right-first.left;
    assert.ok(width>100 && first.height>0 && first.height<width);
    let cumulative=0;
    for (const {code,rect,badge,index,sprite,backgroundSize,hit} of chart.segments) {
      assert.equal(index,String(code),'sprite row for rank '+code);
      assert.match(sprite,/\/rank-atlas\/badges\.webp["']?\)/);
      assert.equal(backgroundSize,'100% 3800%');
      assert.ok(Math.abs(badge.width-Math.min(rect.width,2*rect.height))<1,'fitted sprite for rank '+code);
      assert.ok(Math.abs(badge.height*2-badge.width)<1,'sprite aspect ratio for rank '+code);
      assert.equal(hit,selected===code);
      assert.ok(Math.abs(rect.left-first.left-width*cumulative/population)<1,'start of rank '+code);
      assert.ok(Math.abs(rect.width-width*rankCounts[code]/population)<1,'proportional width of rank '+code);
      assert.equal(rect.top,first.top);
      assert.equal(rect.height,first.height);
      cumulative+=rankCounts[code];
    }
    assert.deepEqual(await markedRanks(),selected===null?[]:[selected]);
    assert.equal(chart.badgeIndex,selected===null?null:String(selected));
    if (selected===null) return assert.equal(chart.marker,null);
    const rect=chart.segments[selected].rect;
    assert.ok(Math.abs(chart.cursor.left+chart.cursor.width/2-rect.left-rect.width/2)<2,'atlas cursor at player midpoint');
    assert.ok(chart.marker && Math.abs(chart.marker.left+chart.marker.width/2-rect.left-rect.width/2)<1,
      'player arrow aligns with the selected segment, including an empty segment at the edge');
  }
  async function replayRequestIndex(before,start=0,playerId=id) {
    const selector=`viewerTest.requests.findIndex((r,i)=>i>=${start} && r.path==='/players/window' && r.params.id===${JSON.stringify(playerId)} && r.params.before===${JSON.stringify(String(before))} && r.params.feed==='replays')`;
    await waitFor(selector+'>=0');
    return evalJs(selector);
  }
  // Answers replay-window requests from index `from` on with empty windows, one at a time as the viewer sends them, until
  // none arrives for a second. Returns the requested `before` times in order.
  async function answerWindows(from) {
    const asked=[];
    for (let i=from;;i++) {
      let arrived=false;
      for (let k=0;k<20 && !arrived;k++) if (!(arrived=await evalJs(`viewerTest.requests.length>${i}`))) await sleep(50);
      if (!arrived) return asked;
      const request=await evalJs(`viewerTest.requests[${i}]`);
      assert.equal(request.path,'/players/window');
      asked.push(Number(request.params.before));
      await reply({before:Number(request.params.before),source:{replays:'ok'},replays:[]},200,i);
    }
  }
  const rosterOrder=()=>evalJs("[...document.querySelectorAll('.viewer-profile-table tr[data-char]')].map(r=>r.dataset.char)");
  async function sortRoster(value) {
    await evalJs(`(()=>{const s=document.querySelector('.viewer-roster-sort');s.value=${JSON.stringify(value)};s.dispatchEvent(new Event('change',{bubbles:true}));})()`);
  }
  async function expectRequest(path,params) {
    assert.deepEqual(await evalJs('viewerTest.requests.at(-1)'),{path:'/players/'+path,params});
  }
  async function atlasRoundTrip(lang,useBrowserBack) {
    const requests=await count(), previousMetrics=await metrics(), ranks=await markedRanks();
    const original=await evalJs("document.querySelector('.viewer-compare').href");
    await click('.viewer-atlas-link');
    const pathname='/'+lang+'/data/rank-atlas/';
    await waitFor(`location.pathname===${JSON.stringify(pathname)} && document.querySelector('#readerArticle').shadowRoot?.querySelector('article')?.lang===${JSON.stringify(lang)}`);
    await waitFor(`document.querySelector('#readerArticle').shadowRoot.querySelector('iframe')?.contentDocument?.querySelector('.band .segment .rank-badge')`);
    if (useBrowserBack) await evalJs('history.back()');
    else await click('#readerBack');
    await waitFor("location.hash==='#playerViewer' && !!document.querySelector('.viewer-profile-total')?.getClientRects().length");
    assert.deepEqual(await metrics(),previousMetrics,'returning from atlas preserves loaded match history');
    assert.deepEqual(await markedRanks(),ranks);
    assert.equal(await evalJs("document.querySelector('.viewer-compare').href"),original);
    assert.equal(await count(),requests,'returning from atlas reuses the profile without another player request');
  }
  async function checkAtlasCard(maxHeight) {
    const layout=await evalJs(`(()=>{
      const section=document.querySelector('.viewer-distribution');
      const rect=section.getBoundingClientRect(), link=section.querySelector('.viewer-atlas-link').getBoundingClientRect();
      return {height:rect.height,fits:link.width>0 && link.left>=rect.left && link.right<=rect.right,
        collapsed:!section.querySelector('details').open};
    })()`);
    assert.ok(layout.collapsed && layout.fits,'collapsed atlas card keeps its link visible');
    assert.ok(layout.height<=maxHeight,'collapsed atlas card height '+layout.height+'px, limit '+maxHeight+'px');
  }
  async function submit(value) {
    await evalJs(`(() => {const f=document.querySelector('#globalPlayer');f.value=${JSON.stringify(value)};f.dispatchEvent(new Event('input',{bubbles:true}));f.form.requestSubmit();})()`);
  }
  async function waitFor(condition) {
    for (let i=0;i<80;i++) {
      if (await evalJs(condition)) return;
      await sleep(50);
    }
    assert.fail('Timed out waiting for '+condition);
  }
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base='http://127.0.0.1:'+server.address().port;
    await send('Network.enable');
    await send('Network.setBlockedURLs',{urls:['https://*']});
    await send('Emulation.setDeviceMetricsOverride',{width:360,height:800,mobile:true,deviceScaleFactor:1});
    await send('Page.addScriptToEvaluateOnNewDocument',{source:`
      const requests=[],responses=[],original=window.fetch.bind(window);
      window.viewerTest={requests,reply(body,status,index){responses.at(index)(new Response(JSON.stringify(body),{status,headers:{'Content-Type':'application/json'}}));}};
      window.fetch=(input,init)=>{
        const u=new URL(input instanceof Request?input.url:input,location.href);
        if(!u.pathname.startsWith('/players/')) return original(input,init);
        if(u.origin!==location.origin) throw Error('Viewer left local preview');
        requests.push({path:u.pathname,params:Object.fromEntries(u.searchParams)});
        return new Promise(resolve=>responses.push(resolve));
      };
    `});
    await navigate(base+'/ko/#playerViewer');
    await waitFor("document.querySelector('#globalPlayer')?.getClientRects().length");
    assert.equal(await evalJs("document.querySelectorAll('form#globalPlayerSearch').length"),1);
    assert.equal(await evalJs("document.querySelector('#playerViewer input[type=search]')"),null);
    const headerTop=()=>evalJs("document.querySelector('#globalPlayer').closest('header').getBoundingClientRect().top");
    assert.ok(await headerTop()<40,'the header should already be at the top before the first search');
    assert.equal(await count(),0);
    assert.equal(await evalJs("document.querySelector('#playerViewer input[type=datetime-local]')"),null);
    assert.equal(await evalJs("document.querySelector('#playerViewer [data-profile=sample], #playerExternal, .player-tools')"),null,
      'no sample player button and no separate EWGF search tab');
    await submit(id);
    await expectRequest('profile',{id});
    await reply(profile);
    await waitFor("document.querySelectorAll('.viewer-match').length===20");
    assert.ok(await evalJs("!!document.querySelector('.viewer-report > .viewer-hero + .viewer-distribution')"));
    assert.deepEqual(await markedRanks(),[],'before verification, the distribution has no player marker');
    assert.match(await text('.viewer-distribution-source'),new RegExp(snapshot.date));
    assert.ok((await text('.viewer-distribution-source')).replace(/,/g,'').includes(String(population)));
    await click('.viewer-distribution-data summary');
    assert.equal(await evalJs("document.querySelectorAll('.viewer-distribution-table tbody tr').length"),rankCounts.length);
    const chartCells=code=>evalJs(`[...document.querySelector('[data-rank-row="${code}"]').querySelectorAll('td')].map(cell=>cell.textContent)`);
    for (const code of [0,31,32,37]) {
      const atOrAbove=rankCounts.slice(code).reduce((sum,n)=>sum+n,0);
      assert.deepEqual(await chartCells(code),[rankCounts[code].toLocaleString('ko-KR'),populationShare(rankCounts[code]),populationShare(atOrAbove)]);
    }
    await send('Emulation.setDeviceMetricsOverride',{width:320,height:740,mobile:true,deviceScaleFactor:1});
    await assertStackedRanks();
    const atlasSprite=await evalJs(`(async()=>{
      const sprite=document.querySelector('.viewer-distribution .rank-badge');
      const image=new Image();
      image.src=getComputedStyle(sprite).backgroundImage.slice(5,-2);
      await image.decode();
      return [image.naturalWidth,image.naturalHeight];
    })()`);
    assert.ok(atlasSprite[0]>0 && atlasSprite[1]>atlasSprite[0],'the atlas sprite sheet decodes');
    assert.ok(await evalJs(`(()=>{const box=document.querySelector('.viewer-distribution').getBoundingClientRect();
      return box.left>=0 && box.right<=320 && document.documentElement.scrollWidth<=320;})()`),'distribution and its expanded data table fit a 320px viewport');
    await send('Emulation.setDeviceMetricsOverride',{width:360,height:800,mobile:true,deviceScaleFactor:1});
    await click('.viewer-distribution-data summary');
    assert.equal((await text('.viewer-profile-total')).replace(/,/g,''),'2056');
    assert.equal(await text('.viewer-profile-count'),'11');
    assert.match(await text('.viewer-profile-most'),/알리사/);
    await waitFor("document.querySelector('.viewer-report .viewer-hero-art')?.naturalWidth > 0");
    await waitFor("[...document.querySelectorAll('.viewer-report img')].some(img=>img!==document.querySelector('.viewer-report .viewer-hero-art') && img.naturalWidth > 0)");
    await evalJs("window.scrollTo(0,500)");
    assert.ok(Math.abs(await headerTop())<40,'the header must stay in view above the match list');
    await evalJs("window.scrollTo(0,0)");
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});
    await waitFor("document.querySelector('.viewer-report').getBoundingClientRect().width>1000");
    const columns=await evalJs("getComputedStyle(document.querySelector('.viewer-report')).gridTemplateColumns");
    assert.equal(columns.split(' ').length,2,'desktop stats and match history should use both columns');
    const desktop=await reportLayout();
    assert.ok(desktop.readingOrder,'DOM reading order is roster, match history and statistics');
    assert.ok(desktop.history.left>=desktop.roster.right && Math.abs(desktop.roster.top-desktop.history.top)<2,'history begins beside the roster');
    assert.ok(Math.abs(desktop.stats.left-desktop.roster.left)<2 && Math.abs(desktop.stats.right-desktop.roster.right)<2,'desktop statistics stay in the roster column');
    assert.ok(desktop.stats.top>=desktop.roster.bottom-1 && desktop.stats.top-desktop.roster.bottom<=40,'desktop statistics sit directly below the roster');
    for (const lang of ['ko','en','ja']) {
      await click('#langSel [data-lang="'+lang+'"]');
      assert.equal(await evalJs("document.querySelector('.viewer-atlas-link').pathname"),'/'+lang+'/data/rank-atlas/');
      await checkAtlasCard(162);
      const header=await evalJs(`(()=>{
        const field=document.getElementById('globalPlayer'),form=field.form,bar=form.closest('header');
        const help=(field.getAttribute('aria-describedby')||'').split(/\\s+/).map(id=>document.getElementById(id)?.innerText||'').join(' ');
        return {width:form.getBoundingClientRect().width, sameBar:['noticeOpen','donateTop','nickBtn','bgmBtn','visits','langSel'].every(id=>bar.contains(document.getElementById(id))),
          help:[field.placeholder,field.title,help,form.innerText].join(' ')};
      })()`);
      assert.ok(header.sameBar,'account, notices, donations and music belong in the header');
      assert.ok(header.width>=200 && header.width<=330,lang+' desktop header search width '+header.width);
      const terms={ko:[/닉네임/,/ID/i,/프로필|URL/i],en:[/nickname/i,/ID/i,/profile.+(?:link|URL)/i],ja:[/ニックネーム|名前/,/ID/i,/プロフィール|URL/i]};
      for (const term of terms[lang]) assert.match(header.help,term,lang+' search guidance');
      const rankCopy=await text('.viewer-rank-guide p');
      const meanings={ko:[/높|최고/,/마지막|최근/,/게임/],en:[/highest/i,/last|latest/i,/game/i],ja:[/最高/,/最後|直近/,/ゲーム/]};
      for (const meaning of meanings[lang]) assert.match(rankCopy,meaning,lang+' rank source explanation');
      const method=await text('.viewer-distribution-data p');
      assert.match(method,{ko:/계정/,en:/account/i,ja:/アカウント/}[lang],lang+' counts accounts, independent of character');
      assert.match(await text('#viewerDistributionTitle'),{ko:/분포/,en:/distribution/i,ja:/分布/}[lang]);
      for (const section of ['.viewer-global-stats','.viewer-power','.viewer-activity']) {
        const title=await text(section+' h3');
        assert.ok(title.trim() && !title.includes('viewer.'),lang+' translates '+section);
      }
      await send('Emulation.setDeviceMetricsOverride',{width:360,height:800,mobile:true,deviceScaleFactor:1});
      await waitFor("innerWidth<=360 || document.documentElement.clientWidth===360");
      await checkAtlasCard(205);
      const overflow=await evalJs(`(()=>{const width=document.documentElement.scrollWidth;
        return width<=360?null:{width,items:[...document.querySelectorAll('#appShell, #appShell > header, #appShell > header > *')].map(e=>[e.id||e.className,Math.round(e.getBoundingClientRect().width),Math.round(e.getBoundingClientRect().x)])};})()`);
      assert.equal(overflow,null,lang+' mobile layout overflow: '+JSON.stringify(overflow));
      assert.ok(await evalJs("document.querySelector('#globalPlayer').getBoundingClientRect().width>=90"),lang+' search remains usable at 360px');
      const mobile=await reportLayout();
      assert.ok(mobile.readingOrder && mobile.history.top>=mobile.roster.bottom-1 && mobile.stats.top>=mobile.history.bottom-1,
        lang+' mobile reading and visual order place statistics below match history');
      await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});
    }
    await click('#langSel [data-lang="ko"]');
    await send('Emulation.setDeviceMetricsOverride',{width:360,height:800,mobile:true,deviceScaleFactor:1});
    assert.match(await text('.viewer-match summary'),/알리사/);
    assert.match(await text('.viewer-match summary'),/폴/);
    assert.equal(await evalJs("document.querySelector('.viewer-compare').href"),'https://ewgf.gg/player/'+id);
    assert.equal(await evalJs("document.querySelector('.viewer-full-profile').href"),'https://wank.wavu.wiki/player/'+id);
    assert.deepEqual(await metrics(),['32','21','9','1','67.7%']);
    assert.equal(await globalStat('matches'),'32');
    assert.equal(await globalStat('unknown'),'1');
    assert.equal(await globalStat('rate'),'67.7%');
    assert.equal(await globalStat('streak'),'20');
    assert.deepEqual(await powerPoints(),[],'a Glicko rating cannot supply the Tekken power');
    assert.equal(await text('.viewer-matchups tbody tr td:last-child'),'67.7%','unknown games are excluded from matchup win rate');
    const recent=()=>evalJs("({...document.querySelector('.viewer-recent30').dataset})");
    assert.deepEqual(await recent(),{sample:'30',known:'29',win:'20',loss:'9',draw:'0',unknown:'1'});
    assert.equal(await text('.viewer-recent30-rate'),'69%');
    const characterRate=character=>evalJs(`({...document.querySelector('[data-char="'+${JSON.stringify(character)}+'"] [data-char-winrate]').dataset})`);
    assert.equal((await characterRate('Alisa')).sample,'30','the loaded win-rate denominator is independent of 650 career games');
    assert.equal((await characterRate('Alisa')).known,'29');
    assert.equal((await characterRate('Devil Jin')).charWinrate,'50%','draws count as known rounds');
    assert.equal((await characterRate('Dragunov')).known,'0','no sampled matches must not imply a zero win rate');
    assert.equal((await characterRate('Dragunov')).charWinrate,'—');
    assert.equal(await evalJs("document.querySelectorAll('.viewer-profile-table thead th').length"),5);
    assert.ok(await text('.viewer-char-scope'));
    // Most played first by default: the five rows shown are the ones whose ranks load by themselves.
    assert.equal(await evalJs("document.querySelector('.viewer-roster-sort').value"),'games');
    assert.equal(await evalJs("document.querySelector('.viewer-roster-sort option').value"),'games','the default sort is listed first');
    assert.deepEqual((await rosterOrder()).slice(0,5),['Alisa','Devil Jin','Dragunov','Feng','Bryan']);
    assert.deepEqual(await evalJs("[...document.querySelectorAll('.viewer-profile-table tr[data-char]')].filter(r=>!r.hidden).map(r=>r.dataset.char)"),
      ['Alisa','Devil Jin','Dragunov','Feng','Bryan']);
    await click('.viewer-rank-guide summary');
    assert.ok(await evalJs("document.querySelector('.viewer-rank-guide').open && document.querySelector('.viewer-rank-guide p').innerText.trim().length>0"));

    await click('.viewer-match summary');
    const latestRankRequest=await replayRequestIndex(at);
    await reply({before:at,after:at-700,source:{replays:'ok',ratings:'skipped'},players,
      replays:[{...replay,p1_polaris_id:'111111111111',p2_rank:16},replay,
        {...replay,battle_at:at-1,p2_chara_id:48,p2_rank:30},{...replay,battle_at:at-4,p2_chara_id:15,p2_rank:31}],ratings:[]},200,latestRankRequest);
    await waitFor("document.querySelector('.viewer-match .viewer-facts')");
    assert.equal(await text('.viewer-match .viewer-facts > div:nth-child(3) dd'),'Phoenix Gate');
    assert.equal(await evalJs("document.querySelector('.viewer-match .viewer-api pre, .viewer-match .viewer-raw')"),null);
    assert.ok(!(await text('.viewer-match .viewer-api')).includes(replay.p2_user_id),'raw user IDs stay out of match details');
    assert.match(await text('.viewer-match .viewer-api'),/파괴신 II/);
    // Rank badges are cells of the distribution sprite that every profile already loads, not separate image files.
    await waitFor("(b=>!!b && b.offsetWidth>0 && getComputedStyle(b).backgroundImage.includes('/rank-atlas/badges.webp'))(document.querySelector('.viewer-match .viewer-api .viewer-rank-art'))");
    assert.equal(await evalJs("fetch(getComputedStyle(document.querySelector('.viewer-match .viewer-api .viewer-rank-art')).backgroundImage.slice(5,-2)).then(r=>r.ok && r.headers.get('content-type'))"),'image/webp','the badge sprite is served');
    assert.equal(await badgeAt('.viewer-match .viewer-facts > div:nth-child(2) dd'),31);
    assert.ok(await evalJs("!!document.querySelector('.viewer-hero .viewer-rank-art')"),'the latest verified match rank is also shown on the profile');
    assert.equal(await badgeAt(heroRank),31,'do not use the opponent rank of 32');
    assert.equal(await text(heroRank+' strong'),'파괴신 II','rank names carry no internal code');
    assert.deepEqual(await markedRanks(),[31]);
    await assertStackedRanks(31);
    await checkAtlasCard(205);
    assert.ok((await text('.viewer-distribution-peak')).includes(populationShare(rankCounts.slice(31).reduce((sum,n)=>sum+n,0))));
    const rosterBadge='[data-char="Alisa"] .viewer-character-rank-value';
    assert.equal(await evalJs(`document.querySelector('${rosterBadge} .viewer-rank-art').getAttribute('aria-label')`),'파괴신 II','the roster badge names the verified player rank for screen readers');
    assert.equal(await evalJs(`document.querySelector('${rosterBadge} .viewer-rank-art').getAttribute('role')`),'img');
    assert.equal(await badgeAt(rosterBadge),31);
    // A sprite badge has no intrinsic size, unlike the image it replaced: each place must still give it one.
    assert.deepEqual(await evalJs(`[...document.querySelectorAll('${rosterBadge} .viewer-rank-art, ${heroRank} .viewer-rank-art, .viewer-match .viewer-facts .viewer-rank-art')].map(b=>b.offsetWidth>=40 && Math.abs(b.offsetWidth-2*b.offsetHeight)<=1)`),[true,true,true,true],'roster, profile and match badges keep a 2:1 size');
    assert.equal(await text(rosterBadge),'','a roster badge has no duplicate visible rank caption');
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,mobile:false,deviceScaleFactor:1});
    await assertStackedRanks(31);
    assert.ok(await evalJs(`(()=>{
      const row=document.querySelector('.viewer-name-row'),name=row.querySelector('h2').getBoundingClientRect(),rank=row.querySelector('.viewer-verified').getBoundingClientRect();
      return rank.left>=name.right && Math.min(rank.bottom,name.bottom)>Math.max(rank.top,name.top);
    })()`),'the verified rank sits beside the nickname on desktop');
    await send('Emulation.setDeviceMetricsOverride',{width:360,height:800,mobile:true,deviceScaleFactor:1});
    assert.deepEqual(await metrics(),['32','22','9','1','68.8%'],'the replay recovers missing rounds from the player-two perspective');
    assert.equal(await globalStat('streak'),'21');
    assert.equal(await globalStat('unknown'),'0');
    assert.equal(await globalStat('rate'),'68.8%');
    assert.equal((await text('.viewer-power-latest')).replace(/,/g,''),'377388');
    await assertPowerLine();
    assert.equal(await evalJs("document.querySelector('.viewer-power-change')"),null,'one daily point cannot describe a change');
    assert.equal(await text('.viewer-recent30-rate'),'70%');
    assert.equal((await characterRate('Alisa')).charWinrate,'70%');
    await click('#langSel [data-lang="en"]');
    assert.match(await text('.viewer-report'),/Alisa/);
    assert.match(await text('.viewer-match .viewer-api'),/God of Destruction II/);
    await click('#langSel [data-lang="ja"]');
    assert.match(await text('.viewer-profile-most'),/アリサ/);
    assert.ok(await evalJs("document.querySelector('#playerViewer').scrollWidth<=360"));
    const secondRankRequest=await replayRequestIndex(at-3000);
    assert.equal(await count(),3,'the automatically checked characters are covered by two replay windows without clicks');
    await click('[data-history=next]');
    await waitFor("document.querySelectorAll('.viewer-match').length===12");
    assert.equal(await count(),3,'displaying existing rows must be local');
    await reply({before:at-3000,after:at-3700,source:{replays:'ok',ratings:'skipped'},players,
      replays:[{...replay,battle_at:at-3000,p2_chara_id:12,p2_rank:32}],ratings:[]},200,secondRankRequest);
    await waitFor(badgeAt('[data-char="Devil Jin"] .viewer-character-rank-value',false)+'===32');
    assert.equal(await badgeAt(heroRank),32);
    assert.deepEqual(await markedRanks(),[32],'an asynchronously verified higher Season 3 rank moves the marker');
    await assertStackedRanks(32);
    assert.equal(await evalJs("document.querySelectorAll('.viewer-distribution-selected').length"),1);
    assert.equal(await evalJs("document.querySelector('.viewer-distribution-selected').dataset.rankRow"),'32');
    assert.deepEqual((await rosterOrder()).slice(0,3),['Alisa','Devil Jin','Dragunov'],'the default order stays most played');
    // Every remaining character of this fixture falls in the replay window already loaded, so rank order needs no request.
    await sortRoster('rank');
    await waitFor(badgeAt('[data-char="Roger"] .viewer-character-rank-value',false)+'===30');
    assert.deepEqual((await rosterOrder()).slice(0,5),['Devil Jin','Alisa','Dragunov','Roger','Feng'],'rank ties are ordered by games, and unverified ranks come last');
    await sortRoster('games');
    assert.deepEqual((await rosterOrder()).slice(0,3),['Alisa','Devil Jin','Dragunov']);
    await sortRoster('rank');
    assert.deepEqual((await rosterOrder()).slice(0,2),['Devil Jin','Alisa']);
    assert.equal(await count(),3,'changing roster order does not fetch matches');
    assert.match(await text('.viewer-profile-most'),/アリサ/,'most played remains independent from rank order');

    await click('[data-profile=older]');
    await expectRequest('profile',{id,before:String(profile.nextBefore)});
    await reply({error:'upstream'},502);
    await waitFor("document.querySelector('.viewer-retry')?.getClientRects().length");
    assert.deepEqual(await metrics(),['32','22','9','1','68.8%']);
    await click('.viewer-retry');
    await expectRequest('profile',{id,before:String(profile.nextBefore)});
    const older={...match,at:profile.nextBefore-100,left:match.right,right:match.left,leftRounds:3,rightRounds:0};
    await reply({...profile,matches:[older],nextBefore:null});
    await waitFor("document.querySelector('.viewer-metrics dd')?.textContent==='33'");
    assert.deepEqual(await metrics(),['33','22','10','1','66.7%']);
    assert.equal(await globalStat('loss'),'10','global statistics include newly loaded older games');
    assert.equal(await text('.viewer-recent30-rate'),'70%','loading older games does not expand the recent-30 sample');
    assert.equal((await text('.viewer-profile-total')).replace(/,/g,''),'2056');
    assert.ok(!await evalJs("document.querySelector('[data-profile=older]')?.getClientRects().length && !document.querySelector('[data-profile=older]').disabled"));
    await atlasRoundTrip('ja',true);

    await submit(id);
    const cachedRequestCount=await count();
    await reply(profile);
    await waitFor(badgeAt(heroRank,false)+'===32');
    assert.equal(await count(),cachedRequestCount,'recently checked replay windows are reused when returning to the same profile');
    await submit('DojoSample');
    await expectRequest('search',{q:'DojoSample'});
    await reply({players:[players[0]]});
    await waitFor("viewerTest.requests.at(-1).path==='/players/profile'");
    await expectRequest('profile',{id});
    // Forget the ranks this device stored for the player, so this step sees a failed lookup with nothing saved.
    await evalJs("localStorage.removeItem('mishima-dojo.viewer-ranks.v1')");
    const emptyProfileStart=await count();
    const updatedAt=at+9000;
    await reply({...profile,ratings:ratings.map(r=>({...r,lastSeen:r.lastSeen+9000})),matches:[],nextBefore:null});
    await waitFor("document.querySelector('.viewer-profile-total') && !document.querySelector('.viewer-match')");
    await reply({error:'upstream'},502,await replayRequestIndex(updatedAt,emptyProfileStart));
    await waitFor("document.querySelector('[data-profile=rank]') && !document.querySelector('[data-profile=rank]').disabled");
    assert.equal((await text('.viewer-profile-total')).replace(/,/g,''),'2056','optional rank failure preserves career stats');
    assert.equal(await text('.viewer-recent30-rate'),'—');
    assert.equal(await evalJs("document.querySelector('.viewer-hero-rank.viewer-verified')"),null);
    const lateRank=await replayRequestIndex(updatedAt-3000,emptyProfileStart);
    await submit('mul');
    await reply({players});
    await waitFor("document.querySelectorAll('.viewer-candidates button').length===2");
    await click('.viewer-candidates button[data-id="'+opponent+'"]');
    await expectRequest('profile',{id:opponent});
    await reply({...players[1],ratings:[],matches:[],nextBefore:null});
    await waitFor("document.querySelector('.viewer-report').textContent.includes('RivalSample')");
    await reply({before:updatedAt-3000,source:{replays:'ok'},replays:[{...replay,battle_at:updatedAt-3000}]},200,lateRank);
    assert.equal(await evalJs("document.querySelector('.viewer-hero-rank.viewer-verified')"),null,'a late rank response cannot be applied to a new profile');
    assert.deepEqual(await markedRanks(),[],'an account without a rank still sees the population distribution');
    assert.ok(!(await text('.viewer-report')).includes('2,056'));
    assert.deepEqual(await powerPoints(),[],'new account cannot inherit the previous power chart');
    // Reload (and Back/Forward) must reopen the homonym the visitor picked, not repeat the nickname search.
    await evalJs('location.reload()');
    await waitFor("window.viewerTest?.requests.length===1");
    await expectRequest('profile',{id:opponent});
    await reply({...players[1],ratings:[],matches:[],nextBefore:null});
    await waitFor("document.querySelector('.viewer-report').textContent.includes('RivalSample')");
    assert.equal(await evalJs("document.querySelectorAll('.viewer-candidates button').length"),0,'the pick list does not come back');
    await submit('missing');
    await reply({players:[]});
    await waitFor("!document.querySelector('.viewer-candidates button') && document.querySelector('.viewer-status').textContent");
    await submit(id);
    await expectRequest('profile',{id});
    const stale=(await count())-1;
    await submit(opponent);
    await reply({error:'player'},404);
    await reply(profile,200,stale);
    assert.ok(!(await text('.viewer-report')).includes('2,056'),'stale profile must stay discarded');
    assert.ok(await text('.viewer-status'));
    // A character card can already reference a newer replay than the rendered history.
    await click('#langSel [data-lang="ko"]');
    await submit(id);
    await expectRequest('profile',{id});
    const newerCardStart=await count();
    await reply({...profile,ratings:ratings.map(r=>r.character==='Alisa'?{...r,lastSeen:at+60}:r)});
    // The page reload above emptied the in-memory window cache, so older windows may be requested again too.
    await reply({before:at+60,after:at-640,source:{replays:'ok'},
      replays:[replay,{...replay,battle_at:at+60,p2_rank:32}]},200,await replayRequestIndex(at+60,newerCardStart));
    await waitFor(badgeAt('[data-char=Alisa]',false)+'===32');
    await click('[data-profile=character][data-character=Alisa]');
    assert.match(await text('.viewer-profile'),/계급 확인 경기/);
    // Confirmed ranks stay on this device, even when the page reloads mid-queue: reopening asks Wavu only about newer matches.
    await evalJs('location.reload()');
    await waitFor("window.viewerTest?.requests.length===1");
    await expectRequest('profile',{id});
    await reply({...profile,ratings:ratings.map(r=>r.character==='Alisa'?{...r,lastSeen:at+60}:r)});
    await waitFor(badgeAt('[data-char=Alisa]',false)+'===32');
    await sleep(300);
    assert.ok(!(await evalJs(`viewerTest.requests.some(r=>r.path==='/players/window' && r.params.before==='${at+60}')`)),
      'a rank stored on this device is not requested again');
    assert.ok(await evalJs("viewerTest.requests.filter(r=>r.path==='/players/window').length<=1"),'one replay request at a time');
    // A higher observation in Season 2 belongs in the profile peak, never in the Season 3 distribution.
    const pastAt=1772500000, currentAt=at+15000;
    await submit(opponent);
    const mixedStart=await count();
    await reply({...players[1],ratings:[{...ratings[0],lastSeen:currentAt},{...ratings[2],lastSeen:pastAt}],matches:[],nextBefore:null});
    const raw={...replay,p1_polaris_id:id,p2_polaris_id:opponent};
    // Requests run newest first, one at a time.
    await reply({source:{replays:'ok'},replays:[{...raw,battle_at:currentAt,p2_chara_id:18,p2_rank:31,game_version:30302}]},200,
      await replayRequestIndex(currentAt,mixedStart,opponent));
    await waitFor("document.querySelector('.viewer-distribution [data-rank-code=\"31\"][data-player=true]')");
    assert.equal(await badgeAt(heroRank),31);
    await reply({source:{replays:'ok'},replays:[{...raw,battle_at:pastAt,p2_chara_id:12,p2_rank:35,game_version:20800}]},200,
      await replayRequestIndex(pastAt,mixedStart,opponent));
    await waitFor(badgeAt(heroRank,false)+'===35');
    assert.deepEqual(await markedRanks(),[31],'a higher Season 2 rank raises the profile peak but never moves the Season 3 marker');
    // Track power on distinct UTC dates without loading a window for every match.
    const activityId='3AAAAAAA3333', daySeconds=86400;
    const todayStart=Math.floor(Date.now()/1000/daySeconds)*daySeconds;
    const days=Array.from({length:9},(_,i)=>todayStart-i*daySeconds-1800);
    const dayKey=timestamp=>new Date(timestamp*1000).toISOString().slice(0,10);
    const daily=days.map(ts=>({...match,at:ts,left:{...match.left,id:activityId}}));
    const early={...daily[0],at:days[0]-240,leftRounds:0,rightRounds:3};
    await submit(activityId);
    const activityStart=await count();
    await reply({...profile,id:activityId,ratings:[{...ratings[0],lastSeen:days[0]}],matches:[daily[0],early,...daily.slice(1)],nextBefore:null});
    await waitFor("document.querySelectorAll('.viewer-activity [data-day]').length===90");
    assert.equal(await evalJs("document.querySelector('.viewer-activity-summary').dataset.matches"),'10');
    assert.equal(await evalJs("document.querySelector('.viewer-activity-summary').dataset.days"),'9');
    const latestCell='.viewer-activity [data-day="'+dayKey(days[0])+'"]';
    assert.equal(await evalJs(`document.querySelector(${JSON.stringify(latestCell)}).dataset.count`),'2');
    await click(latestCell);
    const selectedDay=()=>evalJs("({...document.querySelector('.viewer-activity-day').dataset})");
    const selectedStats=await selectedDay();
    assert.deepEqual([selectedStats.win,selectedStats.loss,selectedStats.draw,selectedStats.unknown,selectedStats.rate],['1','1','0','0','50%']);
    assert.match(await text('.viewer-activity-day'),/50%/,'one known win and one loss on the selected UTC day');
    assert.match(await text('.viewer-activity-day'),/1승/);
    assert.match(await text('.viewer-activity-day'),/1패/);
    const todayCell='.viewer-activity [data-day="'+dayKey(todayStart)+'"]';
    assert.equal(await evalJs(`document.querySelector(${JSON.stringify(todayCell)}).dataset.count`),'0');
    await click(todayCell);
    assert.equal(await evalJs(`document.querySelector(${JSON.stringify(todayCell)}).getAttribute('aria-pressed')`),'true');
    assert.ok((await text('.viewer-activity-day')).includes(dayKey(todayStart)));
    assert.equal((await selectedDay()).rate,'—');
    const dailyPower=i=>320000+10000*i;
    async function replyPowerDay(i) {
      const ts=days[i],target=await replayRequestIndex(ts,activityStart,activityId);
      const side=i%2?'p1':'p2',other=i%2?'p2':'p1';
      const raw={...replay,battle_at:ts,[side+'_polaris_id']:activityId,[other+'_polaris_id']:opponent,
        [side+'_chara_id']:18,[side+'_rank']:37,[side+'_power']:dailyPower(i),[other+'_power']:410000};
      const replays=i===0?[{...raw,battle_at:early.at,[side+'_power']:450000},raw]:[raw];
      await reply({source:{replays:'ok'},replays},200,target);
    }
    for (let i=0;i<7;i++) await replyPowerDay(i);
    await waitFor("document.querySelectorAll('.viewer-power [data-power-day][data-power]').length===7");
    await assertStackedRanks(37);
    assert.equal(await count()-activityStart,7,'the initial power scan is capped at seven active dates');
    const points=new Map(await powerPoints());
    for (let i=0;i<7;i++) assert.equal(points.get(dayKey(days[i])),dailyPower(i),'latest player-side observation for the UTC day');
    assert.equal((await text('.viewer-power-latest')).replace(/,/g,''),'320000','latest differs from peak and opponent power');
    await click('.viewer-power [data-profile=morePower]');
    await replyPowerDay(7);
    await replyPowerDay(8);
    await waitFor("document.querySelectorAll('.viewer-power [data-power-day][data-power]').length===9");
    assert.equal((await text('.viewer-power-peak')).replace(/,/g,''),'400000','peak uses the last observed value per UTC day');
    assert.equal((await text('.viewer-power-change')).replace(/,/g,'').replace('−','-'),'-80000','change runs from first daily observation to latest');
    assert.equal(await count()-activityStart,9,'additional power dates are fetched only once');
    for (const [range,length] of [['7',7],['30',9],['90',9],['all',9]]) {
      await evalJs(`(()=>{const el=document.querySelector('.viewer-power-range');el.value=${JSON.stringify(range)};el.dispatchEvent(new Event('change',{bubbles:true}));})()`);
      assert.equal((await powerPoints()).length,length,'daily power chart range '+range);
      assert.equal((await text('.viewer-power-peak')).replace(/,/g,''),String(dailyPower(length-1)));
      assert.equal((await text('.viewer-power-change')).replace(/,/g,'').replace('−','-'),String(dailyPower(0)-dailyPower(length-1)));
      await assertPowerLine();
    }
    assert.equal(await count()-activityStart,9,'switching power ranges reuses the loaded dates');
    await atlasRoundTrip('ko',false);
    // Switching language on the atlas returns to the same loaded profile in the new language, at the same scroll position.
    await evalJs("document.querySelector('.viewer-distribution').scrollIntoView({block:'start'})");
    const scrollBefore=await evalJs('Math.round(scrollY)'), requestsBefore=await count();
    assert.ok(scrollBefore>0,'the distribution card is below the top of the page');
    await click('.viewer-atlas-link');
    await waitFor("location.pathname==='/ko/data/rank-atlas/' && document.querySelector('#readerArticle').shadowRoot?.querySelector('article')?.lang==='ko'");
    await click('#langSel [data-lang="en"]');
    await waitFor("location.pathname==='/en/data/rank-atlas/' && document.querySelector('#readerArticle').shadowRoot?.querySelector('article')?.lang==='en'");
    assert.equal(await evalJs("new URL(document.querySelector('#readerBack').href).pathname"),'/en/');
    await click('#readerBack');
    await waitFor("location.pathname==='/en/' && location.hash==='#playerViewer' && !!document.querySelector('.viewer-profile-total')?.getClientRects().length");
    assert.equal(await count(),requestsBefore,'the profile is kept across the language switch');
    assert.ok(Math.abs(await evalJs('Math.round(scrollY)')-scrollBefore)<=2,'returning restores the viewer scroll position');
    await click('#langSel [data-lang="ko"]');
    // The old EWGF tab address now opens the viewer.
    await navigate(base+'/ko/#playerLookup');
    await waitFor("location.hash==='#playerViewer' && !document.querySelector('#playerLookup').hidden && !!document.querySelector('#playerViewer h1')");
    // Many characters, each last seen in its own replay window. Opening the profile checks only the five most played and
    // the highest rated one; showing every character or rank order queues the rest, once.
    const manyNames=['Alisa','Devil Jin','Dragunov','Feng','Bryan','Jin','Roger','Clive','Heihachi','Lidia','Paul','King'];
    // Lidia (9) has few games and the highest settled rating. King (11) is rated higher, but with a large deviation.
    const autoChecked=[0,1,2,3,4,9], remaining=[5,6,7,8,10,11];
    async function openMany(manyId,newest) {
      const cards=manyNames.map((character,i)=>({character,games:500-i*40,rating:i===9?1900:i===11?1950:1500-i,deviation:i===11?250:60,lastSeen:newest-i*1000}));
      await submit(manyId);
      await expectRequest('profile',{id:manyId});
      const start=await count();
      await reply({id:manyId,name:'ManyFighters',platform:'steam',ratings:cards,matches:[],nextBefore:null});
      await waitFor(`document.querySelectorAll('.viewer-profile-table tr[data-char]').length===${manyNames.length}`);
      return {start,anchors:list=>list.map(i=>newest-i*1000)};
    }
    const many=await openMany('5CCCCCCC5555',at+40000);
    assert.equal(await evalJs("document.querySelector('.viewer-roster-sort').value"),'games');
    const firstWindows=await answerWindows(many.start);
    assert.deepEqual(firstWindows,many.anchors(autoChecked),'opening a profile checks the five most played and the highest rated character');
    assert.ok(firstWindows.length<=6+7,'at most six characters and seven power dates are requested on open');
    const jinRank='[data-char="Jin"] [data-profile=characterRank]';
    assert.equal(await text(jinRank),'계급 확인','a row that was not checked keeps its own lookup button');
    assert.equal(await evalJs(`document.querySelector(${JSON.stringify(jinRank)}).disabled`),false);
    await click('[data-profile=roster]');
    const restWindows=await answerWindows(many.start+firstWindows.length);
    assert.deepEqual(restWindows,many.anchors(remaining),'showing every character checks the remaining ones');
    await click('[data-profile=roster]');
    await click('[data-profile=roster]');
    await sortRoster('rank');
    await sleep(400);
    assert.equal(await count(),many.start+firstWindows.length+restWindows.length,'the remaining characters are queued only once');
    const ranked=await openMany('6DDDDDDD6666',at+80000);
    assert.deepEqual(await answerWindows(ranked.start),ranked.anchors(autoChecked));
    await sortRoster('rank');
    assert.deepEqual(await answerWindows(ranked.start+autoChecked.length),ranked.anchors(remaining),'rank order checks the remaining characters');
    // A Worker back-off (503) pauses the rank queue: no character turns into a retry button and no new window starts.
    const limitedId='4BBBBBBB4444';
    await submit(limitedId);
    await expectRequest('profile',{id:limitedId});
    const limitStart=await count();
    await reply({...profile,id:limitedId,matches:[],nextBefore:null});
    await waitFor(`viewerTest.requests.length>=${limitStart+1}`);
    await reply({error:'busy'},503,limitStart);
    await sleep(400);
    const pausedCount=await count();
    assert.equal(await evalJs("document.querySelectorAll('tr:not([hidden]) [data-profile=characterRank]:not([disabled])').length"),0,'rank checks stay pending during the pause');
    assert.ok(await evalJs("document.querySelectorAll('[data-profile=characterRank][disabled]').length>0"));
    assert.equal(await evalJs("document.querySelector('.viewer-roster-sort').value"),'games','the rank order chosen for another profile is not kept');
    await sleep(400);
    assert.equal(await count(),pausedCount,'no new rank request starts during the pause');
    // After three pauses the queue gives up. A lookup the visitor starts later gets its own pauses again.
    await evalJs(`(()=>{
      const real=window.setTimeout; viewerTest.pauses=[];
      window.setTimeout=(fn,ms,...rest)=>{
        const pause=[20000,40000,60000].includes(ms);
        if (pause) viewerTest.pauses.push(ms);
        return real(fn,pause?0:ms,...rest);
      };
    })()`);
    const retryRows=()=>evalJs("[...document.querySelectorAll('[data-profile=characterRank]')].filter(b=>b.textContent==='계급 다시 조회').length");
    const refused=await openMany('7EEEEEEE7777',at+120000);
    for (let i=0;i<4;i++) {
      await waitFor(`viewerTest.requests.length>${refused.start+i}`);
      await reply({error:'busy'},503,refused.start+i);
    }
    await waitFor("[...document.querySelectorAll('[data-profile=characterRank]')].some(b=>b.textContent==='계급 다시 조회')");
    assert.deepEqual(await evalJs('viewerTest.pauses'),[20000,40000,60000]);
    assert.equal(await retryRows(),autoChecked.length,'the waiting characters offer a manual retry');
    await sortRoster('rank');
    await waitFor(`viewerTest.requests.length>${refused.start+4}`);
    await reply({error:'busy'},503,refused.start+4);
    const afterRefusal=await answerWindows(refused.start+5);
    assert.deepEqual(await evalJs('viewerTest.pauses'),[20000,40000,60000,20000],'one more refusal pauses instead of giving up');
    assert.deepEqual(afterRefusal,refused.anchors(remaining),'the remaining characters are still checked after the pause');
    assert.equal(await retryRows(),autoChecked.length);
    // The public article is a separate document. Its search must also land in the same-language app.
    await navigate(base+'/en/guide/');
    await waitFor("document.querySelector('#globalPlayer')?.getClientRects().length");
    await evalJs("document.querySelector('#globalPlayer').value='DojoSample';document.querySelector('#globalPlayerSearch').requestSubmit()");
    await waitFor("location.pathname==='/en/' && location.hash==='#playerViewer' && window.viewerTest?.requests.length");
    await expectRequest('search',{q:'DojoSample'});
    assert.equal(await count(),1,'a static-page search should submit only once');
    assert.deepEqual(browser.errors.filter(s=>!/(ERR_BLOCKED_BY_CLIENT|Failed to fetch|favicon)/i.test(s)),[]);
    console.log('Player viewer browser smoke passed');
  } finally {
    browser.close();server.close();
  }
}
withTestSite(smoke).catch(err=>{console.error(err);process.exitCode=1;});
