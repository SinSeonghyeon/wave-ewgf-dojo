// Exercise the generated Pages artifact over HTTP, including URLs, shared storage and real asset paths.
const fs=require('node:fs'), path=require('node:path'), http=require('node:http'), assert=require('node:assert/strict');
const {dictionaries,contentSources}=require('../tools/build-site');
const {withTestSite}=require('./helpers/site.cjs');
const {launch,sleep}=require('../tools/cdp');
let browser, server;
async function run(output){
  const seen=[], missing=[], nickClaims=[], pageViews=[];
  let boardReads=0, postsReads=0;
  const source=fs.readFileSync(path.join(output,'index.html'),'utf8'), dict=dictionaries(source);
  let readerModuleGate;
  server=http.createServer(async (req,res)=>{
    const url=new URL(req.url,'http://localhost'), pathname=decodeURIComponent(url.pathname);
    if(pathname.startsWith('/_test_worker/')){
      res.setHeader('Content-Type','application/json');
      if(pathname.endsWith('/top')) boardReads++;
      if(pathname.endsWith('/posts') && req.method==='GET') postsReads++;
      if(pathname.endsWith('/pageviews') && req.method==='POST'){
        let body='';
        req.on('data',chunk=>{body+=chunk;});
        req.on('end',()=>{pageViews.push(JSON.parse(body)); res.end('{}');});
        return;
      }
      if(pathname.endsWith('/nick')){
        let body='';
        req.on('data',chunk=>{body+=chunk;});
        req.on('end',()=>{
          const {nick}=JSON.parse(body);
          nickClaims.push(nick);
          res.end(JSON.stringify({nick,token:'ab'.repeat(24)}));
        });
      } else res.end(JSON.stringify({rows:[],pages:[],total:0,today:0}));
      return;
    }
    const filename=path.resolve(output,'.'+pathname+(pathname.endsWith('/')?'index.html':''));
    if(!filename.startsWith(output+path.sep)||!fs.existsSync(filename)){missing.push(pathname);res.writeHead(404);res.end();return;}
    if(pathname==='/data-assets/sidestep/reader.mjs' && readerModuleGate) await readerModuleGate;
    seen.push(pathname);
    const ext=path.extname(filename), types={'.html':'text/html; charset=utf-8','.json':'application/json','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.webp':'image/webp','.png':'image/png','.mp3':'audio/mpeg'};
    let data=fs.readFileSync(filename);
    if(ext==='.html')data=Buffer.from(data.toString().replace(/const BOARD_URL = '[^']*';/,"const BOARD_URL = '/_test_worker';"));
    res.writeHead(200,{'Content-Type':types[ext]||'application/octet-stream'});res.end(data);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const base='http://127.0.0.1:'+server.address().port;
  const probe=http.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const port=probe.address().port;await new Promise(r=>probe.close(r));
  browser=await launch({port,profile:'dojo-locales-'+process.pid+'-'+Date.now()});
  const {send,evalJs,navigate}=browser;
  async function waitFor(expression){
    for(let i=0;i<40;i++){
      if(await evalJs(expression)) return;
      await sleep(100);
    }
    assert.fail('Timed out waiting for '+expression);
  }
  async function clickVisible(selector){
    const point=await evalJs(`(()=>{const el=document.querySelector(${JSON.stringify(selector)});el.scrollIntoView({block:'center'});const {x,y,width,height}=el.getBoundingClientRect();return {x:x+width/2,y:y+height/2,width,height};})()`);
    assert.ok(point.width>0 && point.height>0,selector+' is visible');
    const {x,y}=point;
    await send('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button:'left',clickCount:1});
  }
  const view=`document.querySelector('#appShell')?.dataset.view`;
  const shown=id=>`document.querySelector('#${id}').matches(':modal') && document.querySelector('#${id}').getBoundingClientRect().width>0`;
  const readerTitle=`document.querySelector('#readerArticle')?.shadowRoot?.querySelector('h1')?.textContent`;
  // External fonts/ads aren't part of URL routing; exercise local resources without third-party requests.
  await send('Network.enable');
  const externalUrls=['https://pagead2.googlesyndication.com/*','https://fonts.googleapis.com/*','https://fonts.gstatic.com/*','https://www.youtube-nocookie.com/*'];
  await send('Network.setBlockedURLs',{urls:externalUrls});
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    Object.defineProperty(navigator,'language',{value:'en-US'});
    const play=HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play=function(...args){
      if(this.src.includes('/bgm/')) window.testBgm=this;
      return play.apply(this,args);
    };
    window.stageContexts=0;
    const getContext=HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext=function(type,...options){
      if(this.id==='stageBack' && type==='webgl') stageContexts++;
      return getContext.call(this,type,...options);
    };
    Object.defineProperty(navigator,'getGamepads',{value:()=>[]});
    for(const type of ['gamepadconnected','gamepaddisconnected'])addEventListener(type,e=>e.stopImmediatePropagation(),true);
  `});
  // No-JS inspection proves the searchable content is localized in the response itself.
  await send('Emulation.setScriptExecutionDisabled',{value:true});
  for(const lang of ['ko','en','ja']){
    await navigate(base+'/'+lang+'/',200);
    assert.equal(await evalJs('document.documentElement.lang'),lang);
    assert.equal(await evalJs('document.title'),dict[lang]['app.docTitle']);
    assert.equal(await evalJs(`document.querySelector('[data-i18n="about.what.p"]').textContent`),dict[lang]['about.what.p']);
    assert.equal(await evalJs('!!document.querySelector("#stage")'),true);
  }
  const content=contentSources();
  for(const lang of ['ko','en','ja'])for(const slug of content.slugs){
    await navigate(base+'/'+lang+'/'+slug,100);
    assert.equal(await evalJs('document.querySelector("article h1").textContent'),content.pages[lang].pages.find(p=>p.slug===slug).title);
    for(const width of [320,1280]){
      await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});
      assert.equal(await evalJs('document.documentElement.scrollWidth > innerWidth + 1'),false,lang+'/'+slug+' fits '+width+'px');
    }
  }
  await send('Emulation.clearDeviceMetricsOverride');
  await send('Emulation.setScriptExecutionDisabled',{value:false});
  await navigate(base+'/',400);
  assert.equal(await evalJs('document.documentElement.lang'),'en','root detects English');
  assert.equal(await evalJs(view),'lobby');
  await waitFor(shown('nickDlg'));
  assert.equal(await evalJs('document.querySelector("#nickLater").textContent'),dict.en['nick.later']);
  await clickVisible('#nickLater');
  await waitFor('!document.querySelector("#nickDlg").open');
  assert.equal(await evalJs(view),'lobby','closing nickname setup keeps the lobby readable');
  await clickVisible('#noticeOpen');
  await waitFor(shown('noticeDlg'));
  await clickVisible('#noticeClose');
  await waitFor('!document.querySelector("#noticeDlg").open');
  await evalJs('document.querySelector("#navGuide").click()');
  await waitFor(readerTitle);
  await evalJs('document.querySelector("#navLobby").click()');
  await waitFor(shown('nickDlg'));
  await clickVisible('#nickLater');
  await waitFor('!document.querySelector("#nickDlg").open');
  assert.equal(await evalJs(view),'lobby','closing nickname setup keeps the lobby readable');
  await evalJs('document.querySelector("#postText").value="Lobby draft"');
  await clickVisible('#postSend');
  await waitFor(shown('nickDlg'));
  await evalJs('document.querySelector("#nickInput").value="lobby-user"');
  await clickVisible('#nickSubmit');
  await waitFor('!document.querySelector("#nickDlg").open');
  assert.deepEqual(nickClaims,['lobby-user'],'shoutbox registration works from the lobby');
  assert.equal(await evalJs('document.querySelector("#postNickLabel").textContent'),'lobby-user');
  assert.equal(await evalJs('document.querySelector("#postText").value'),'Lobby draft');
  assert.equal(boardReads,0,'lobby, reader and lobby nickname registration defer ranking reads');
  await clickVisible('#lobbyEnter');
  await waitFor('!document.querySelector("#boardRefresh").disabled');
  assert.equal(boardReads,1,'first practice entry loads the board once');

  // Seed distinct visits before each reload, after the old document has flushed local storage.
  const latest=source.match(/const NOTICES = \[\s*\{id:'([^']+)'/)[1];
  const seeds={
    outdated:{v:4,noticeSeen:'old',nick:'return-user',nickToken:'ab'.repeat(24)},
    lobby:null,
    direct:null,
    legacy:{v:4,noticeSeen:latest,nick:'legacy-user'},
  };
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`
    const seed=new URL(location.href).searchParams.get('testSeed');
    const seeds=${JSON.stringify(seeds)};
    if(Object.hasOwn(seeds,seed)){
      const value=seeds[seed];
      if(value) localStorage.setItem('wave-ewgf-dojo-v1',JSON.stringify(value));
      else localStorage.removeItem('wave-ewgf-dojo-v1');
    }
  `});
  await navigate(base+'/ko/?testSeed=outdated',800);
  await waitFor(shown('nickDlg'));
  assert.equal(await evalJs('nickInput.readOnly && nickInput.value'), 'return-user');
  assert.equal(await evalJs('nickSubmit.textContent'), dict.ko['acct.link']);
  await clickVisible('#nickClose');
  await waitFor(shown('noticeDlg'));
  assert.equal(await evalJs(view),'lobby','automatic notice opens above the lobby');
  await clickVisible('#noticeClose');
  for(const entry of ['lobby','direct','legacy']){
    await navigate(base+'/ko/?testSeed='+entry+(entry==='direct'?'&view=practice':''),200);
    assert.equal(await evalJs(view),entry==='direct'?'practice':'lobby');
    if(entry!=='legacy'){
      await waitFor(shown('nickDlg'));
      assert.equal(await evalJs('document.querySelector("#nickLater").textContent'),dict.ko['nick.later']);
      if(entry==='direct'){
        await clickVisible('#nickLater');
        await waitFor('!document.querySelector("#nickDlg").open');
        assert.equal(await evalJs(view),'practice','registration can be deferred before a failed request');
        await clickVisible('#nickBtn');
        await waitFor(shown('nickDlg'));
      }
      await evalJs(`document.querySelector('#nickInput').value='${entry}-test'`);
      await clickVisible('#nickSubmit');
    }
    if(entry==='legacy'){
      await waitFor("nickDlg.open && nickInput.readOnly && nickInput.value==='legacy-user'");
      await clickVisible('#nickClose');
    }
    const expected=entry==='legacy'?'legacy-user':entry+'-test';
    await waitFor(`JSON.parse(localStorage.getItem('wave-ewgf-dojo-v1')).nick===${JSON.stringify(expected)} && !!JSON.parse(localStorage.getItem('wave-ewgf-dojo-v1')).nickToken && !document.querySelector('#nickDlg').open`);
    if(entry!=='direct'){
      await clickVisible('#lobbyEnter');
      assert.equal(await evalJs(view),'practice');
      assert.equal(await evalJs('document.querySelector("#nickDlg").open'),false);
    }
  }
  assert.deepEqual(nickClaims,['lobby-user','lobby-test','direct-test','legacy-user']);
  const readsBeforeReader=postsReads;
  await navigate(base+'/ko/?page=guide%2Fwsc%2F',250);
  await waitFor(readerTitle);
  assert.equal(await evalJs('stageContexts'),0);
  await clickVisible('#navPractice');
  assert.equal(await evalJs('stageContexts'),1);
  assert.equal(postsReads,readsBeforeReader,'direct reader and practice leave the shoutbox unloaded');
  await clickVisible('#navLobby');
  await waitFor('!postsRefresh.disabled');
  assert.equal(postsReads,readsBeforeReader+1,'first lobby entry loads posts');
  await clickVisible('#navPractice');
  await clickVisible('#navLobby');
  assert.equal(postsReads,readsBeforeReader+1,'returning to loaded posts reuses them');
  assert.equal(await evalJs('stageContexts'),1,'practice reuses its WebGL context');
  await navigate(base+'/ko/guide/ewgf/',250);
  await clickVisible('.cta');
  await waitFor(view+"==='practice'");
  assert.equal(await evalJs('location.search'),'?view=practice','standalone guide CTA opens practice directly');
  await navigate(base+'/ko/?view=practice#boardCard',250);
  assert.equal(await evalJs('document.activeElement.id'),'boardCard','a shared practice fragment restores its section');
  await navigate(base+'/ko/?c=bryan',250);
  await clickVisible('#navOpen');
  assert.equal(await evalJs('navAnalysis.hash'), '#bestsCard');
  await clickVisible('#navAnalysis');
  await waitFor('document.activeElement===bestsCard');
  await clickVisible('#charOpen');
  await clickVisible('#charTiles [data-char="hwoarang"]');
  assert.equal(await evalJs('navAnalysis.hash'), '#histCard');
  await evalJs('history.back()');
  await waitFor("location.search==='?c=bryan' && document.body.classList.contains('no-wave')");
  await evalJs('history.forward()');
  await waitFor("location.search.includes('c=hwoarang') && !document.body.classList.contains('no-wave')");

  // Hold font completion across a round trip so merely checking the current screen would fail.
  await evalJs(`window.cardFonts=new Promise(resolve=>{window.finishCardFonts=resolve});
    document.fonts.load=()=>cardFonts; dShare.click(); navLobby.click(); navPractice.click(); finishCardFonts([])`);
  assert.equal(await evalJs("shareDlg.open"),false,'an abandoned share never captures focus');

  // The English request replaces an unfinished Korean request for the same article.
  const trackedPage='guide/backdash/';
  const viewsBefore=pageViews.length;
  await evalJs(`localStorage.removeItem('dojo-pageview:guide/backdash/');
    const realFetch=window.fetch;
    window.fetch=(url,options)=>String(url).endsWith('/ko/guide/backdash/')
      ? new Promise((_,reject)=>options.signal.addEventListener('abort',()=>reject(new Error('aborted'))))
      : realFetch(url,options);
    document.querySelector('#navTree [data-page="guide/backdash/"]').click();
    document.querySelector('#langSel [data-lang="en"]').click();`);
  await waitFor("readerArticle.shadowRoot?.querySelector('article')?.lang==='en'");
  for(let i=0;i<40 && pageViews.length===viewsBefore;i++) await sleep(50);
  assert.deepEqual(pageViews.slice(viewsBefore),[{page:trackedPage,source:'internal:practice'}]);
  // Seed after the outgoing root page has flushed its settings on pagehide, before the next app boots.
  await send('Page.addScriptToEvaluateOnNewDocument',{source:`if(!sessionStorage.localeSeeded){sessionStorage.localeSeeded='1';localStorage.setItem('wave-ewgf-dojo-v1',JSON.stringify({v:4,lang:'ja',nick:'locale-test',nickToken:'ab'.repeat(24),bgmVol:37,sound:0,noticeSeen:${JSON.stringify(source.match(/const NOTICES = \[\s*\{id:'([^']+)'/)[1])}}));}`});
  for(const lang of ['ko','en','ja']){
    await navigate(base+'/'+lang+'/',500);
    const state=await evalJs(`({lang:document.documentElement.lang,title:document.title,canonical:document.querySelector('link[rel="canonical"]').href,nick:JSON.parse(localStorage.getItem('wave-ewgf-dojo-v1')).nick,vol:JSON.parse(localStorage.getItem('wave-ewgf-dojo-v1')).bgmVol})`);
    assert.equal(state.lang,lang);assert.equal(state.title,dict[lang]['app.docTitle']);
    assert.equal(state.canonical,'https://mishimaryu.com/'+lang+'/');assert.equal(state.nick,'locale-test');assert.equal(state.vol,37);
    assert.equal(await evalJs('document.querySelector("#appShell").dataset.view'),'lobby');
    if(lang==='ko'){
      await waitFor(shown('nickDlg'));
      assert.equal(await evalJs('nickInput.value'),'locale-test');
      await clickVisible('#nickClose');
    }
    assert.equal(await evalJs('document.querySelector("#nickDlg").open'),false,'the link offer stays dismissed across languages');
    if(lang==='ko'){
      await send('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
      for(const expanded of [false,true]){
        if(expanded) await evalJs('document.querySelector("#navOpen").click()');
        await evalJs('document.querySelector("#navGuide").click()');
        await waitFor(readerTitle);
        assert.equal(await evalJs('document.querySelector("#navOpen").getAttribute("aria-expanded")'),String(expanded),'guide preserves the desktop sidebar state');
        await evalJs('document.querySelector("#navLobby").click()');
      }
      await evalJs('document.querySelector("#navOpen").click()');
      await send('Emulation.clearDeviceMetricsOverride');
    }
    await evalJs('document.querySelector("#sidebar #setOpen").click()');
    assert.equal(await evalJs('document.querySelector("#setDlg").matches(":modal") && document.querySelector("#setDlg").getBoundingClientRect().width > 0'),true);
    await evalJs('document.querySelector("#setClose").click()');
    assert.equal(await evalJs('document.querySelectorAll(".lobby-practice a").length'),1);
    assert.equal(await evalJs(`document.querySelector('#lobbyResources [data-page="data/sidestep/"]') !== null`),true);
    assert.equal(await evalJs('new URL(document.querySelector("#lobbyResources #rankAtlasLink").href).pathname'),'/'+lang+'/data/rank-atlas/');
    assert.equal(await evalJs('document.querySelector(".lobby-resource-status").closest("article").querySelector("a")===null'),true);
    assert.equal(await evalJs('document.querySelector(".lobby-resource-status").textContent'),dict[lang]['nav.resourcePending']);
    assert.equal(await evalJs('document.querySelector("#lobbyEnter").click(); document.querySelector("#appShell").dataset.view'),'practice');
    assert.equal(await evalJs('location.search'),'?view=practice');
    // Trigger actual input and local audio preloads; settings language switching must not reload or clear statistics.
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'d',code:'KeyD',windowsVirtualKeyCode:68});
    assert.equal(await evalJs('document.activeElement.id==="practiceView" && getComputedStyle(document.activeElement).outlineStyle==="none"'),true);
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'d',code:'KeyD',windowsVirtualKeyCode:68});
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'s',code:'KeyS',windowsVirtualKeyCode:83});
    await send('Input.dispatchKeyEvent',{type:'keyDown',key:'d',code:'KeyD',windowsVirtualKeyCode:68});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'s',code:'KeyS',windowsVirtualKeyCode:83});
    await send('Input.dispatchKeyEvent',{type:'keyUp',key:'d',code:'KeyD',windowsVirtualKeyCode:68});
    await sleep(150);
    const before=await evalJs(`document.querySelector('#stDash').textContent`);assert.ok(Number(before)>0);
    await evalJs(`window.localeSessionMarker=1;document.querySelector('#langSel button[data-lang="ko"]').click()`);
    assert.equal(await evalJs('location.pathname'),'/ko/');assert.equal(await evalJs('window.localeSessionMarker'),1);
    assert.equal(await evalJs(`document.querySelector('#stDash').textContent`),before);
    await evalJs('document.querySelector("#donateTop").click(); document.querySelector("#donateClose").click()');
    await waitFor('Number(document.querySelector("#rewardOpen").dataset.count)>0 && !document.querySelector("#rewardOpen").disabled');
    await evalJs('document.querySelector("#dGuide").click()');
    for(let i=0;i<30;i++){
      if(await evalJs('!!document.querySelector("#readerArticle").shadowRoot?.querySelector("h1")')) break;
      await sleep(100);
    }
    assert.equal(await evalJs('document.querySelector("#appShell").dataset.view'),'reader');
    assert.equal(await evalJs('document.querySelector("#readerArticle").shadowRoot.querySelector("article").lang'),'ko');
    assert.equal(await evalJs('window.localeSessionMarker'),1,'opening the guide preserves the document');
    const guideUrl=await evalJs('location.href'), title=await evalJs(readerTitle);
    assert.equal(new URL(guideUrl).searchParams.get('page'),'guide/');
    assert.equal(await evalJs('document.querySelector("#rewardOpen").disabled'),true);
    await evalJs('history.back()');
    await waitFor(view+"==='practice'");
    assert.equal(await evalJs('document.querySelector("#rewardOpen").disabled'),false,'pending rewards are claimable after browser Back');
    await evalJs('history.forward()');
    await waitFor(readerTitle);
    assert.equal(await evalJs('location.href'),guideUrl);
    assert.equal(await evalJs(readerTitle),title);
    assert.equal(await evalJs('window.localeSessionMarker'),1);
    await evalJs('document.querySelector("#readerArticle").shadowRoot.querySelector(".cards a").click()');
    await waitFor(readerTitle);
    assert.equal(await evalJs('new URL(location.href).searchParams.get("page")'),'guide/ewgf/');
    await send('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:true});
    assert.ok(await evalJs(`(()=>{
      const root=readerArticle.shadowRoot;
      const link=root.querySelectorAll('a[data-section]')[1];
      link.click();
      return root.getElementById(link.dataset.section).getBoundingClientRect().top>=sidebar.getBoundingClientRect().bottom;
    })()`),'mobile guide heading clears the sticky menu');
    await send('Emulation.clearDeviceMetricsOverride');
    await evalJs('history.back()');
    await waitFor(readerTitle+`===${JSON.stringify(title)}`);
    await evalJs('document.querySelector("#setOpen").click()');
    assert.equal(await evalJs('document.querySelector("#setDlg").matches(":modal")'),true);
    await evalJs('document.querySelector("#setClose").click()');
    await evalJs('document.querySelector("#readerBack").click()');
    assert.equal(await evalJs('document.querySelector("#appShell").dataset.view'),'practice');
    assert.equal(await evalJs('document.querySelector("#stDash").textContent'),before);
    assert.equal(await evalJs('document.querySelector("#rewardOpen").disabled'),false);
    await evalJs('history.back()');
    await waitFor(readerTitle);
    await send('Page.reload');await waitFor('!window.localeSessionMarker && '+readerTitle);
    assert.equal(await evalJs('location.href'),guideUrl);
    assert.equal(await evalJs(readerTitle),title,'refresh opens the same article');
    await evalJs('document.querySelector("#readerArticle").shadowRoot.querySelector(".cta").click()');
    await waitFor(view+"==='practice'");
    assert.equal(await evalJs('location.search'),'?view=practice','embedded guide CTA uses in-document practice navigation');
    await send('Page.reload');await sleep(500);assert.equal(await evalJs('document.documentElement.lang'),'ko');
    await evalJs(`document.querySelector('.section-links a').click()`);
    assert.equal(await evalJs('location.pathname'),'/ko/','fragment navigation stays in language app');
  }
  // Inspect the entire notice list, including retained entries: checking only the newest
  // card against an already-overwritten dictionary missed a mixed-language regression.
  await evalJs(`document.querySelector('#noticeOpen').click()`);
  for(const lang of ['ja','ko','en','ja','ko']){
    await evalJs(`document.querySelector('#langSel button[data-lang="${lang}"]').click()`);
    const notice=await evalJs(`(()=>{const list=document.querySelector('#noticeList'),first=list.querySelector('.notice-item');return {lang:document.documentElement.lang,count:list.querySelectorAll('.notice-item').length,title:first.querySelector('h3').textContent,highlight:list.querySelector('.notice-highlight h4').textContent,items:first.querySelectorAll(':scope > ul > li').length,text:list.textContent}})()`);
    assert.equal(notice.lang,lang);assert.equal(notice.count,10);assert.equal(notice.items,6);
    assert.equal(notice.title,dict[lang]['notice.20261209.title']);
    assert.equal(notice.highlight,dict[lang]['notice.wedding.title']);
    if(lang!=='ja')assert.doesNotMatch(notice.text,/[\u3040-\u30ff]/,lang+' must not show Japanese notice text');
    for(const width of [320,390,1280]){
      await send('Emulation.setDeviceMetricsOverride',{width,height:900,deviceScaleFactor:1,mobile:width<500});
      assert.equal(await evalJs(shown('noticeDlg')),true,`notice is rendered (${lang}, ${width}px)`);
      const overflow=await evalJs(`(()=>{const d=document.querySelector('#noticeDlg');if(d.scrollWidth<=d.clientWidth+1)return null;const wide=[...d.querySelectorAll('*')].filter(e=>e.getBoundingClientRect().right>d.getBoundingClientRect().right+1).slice(0,3).map(e=>e.tagName+'.'+e.className+' '+Math.round(e.getBoundingClientRect().width)+'px '+JSON.stringify(e.textContent.slice(0,30)));return {scroll:d.scrollWidth,client:d.clientWidth,wide};})()`);
      assert.equal(overflow,null,`notice dialog overflows horizontally (${lang}, ${width}px): ${JSON.stringify(overflow)}`);
      const capture=await send('Page.captureScreenshot',{format:'png'});
      const folder=path.resolve(__dirname,'../.sandbox/notices');fs.mkdirSync(folder,{recursive:true});
      fs.writeFileSync(path.join(folder,`${lang}-${width}.png`),Buffer.from(capture.result.data,'base64'));
    }
  }
  await evalJs(`document.querySelector('#noticeClose').click()`);
  // QR is generated on demand, and must resolve from every locale to the shared root asset.
  await evalJs(`document.querySelector('#donateTop').click()`);await sleep(300);
  assert.ok(seen.includes('/donate-kakao.png'));
  await evalJs(`document.querySelector('#donateClose').click()`);await sleep(500);
  if(await evalJs(`bgmPlay.textContent.includes('▶')`)) await clickVisible('#bgmPlay');
  await clickVisible('#bgmNext');await sleep(500);
  assert.ok(new Set(seen.filter(p=>p.startsWith('/bgm/')&&p.endsWith('.mp3'))).size>=2,'current and next BGM use root assets');
  assert.ok(seen.includes('/bgm/playlist.json'));assert.ok(seen.includes('/sfx/wave.mp3'));
  await waitFor('window.testBgm && !testBgm.paused && testBgm.currentTime>0');
  await evalJs("window.dataVisit={audio:testBgm,time:testBgm.currentTime}");
  await clickVisible('#navData');
  await waitFor("!!readerArticle.shadowRoot?.querySelector('.data-index a')");
  assert.equal(await evalJs("navData.getAttribute('aria-current')"),'page');
  let releaseReader;
  readerModuleGate=new Promise(resolve=>{releaseReader=resolve;});
  await evalJs("readerArticle.shadowRoot.querySelector('.data-index a').click()");
  const shadow="document.getElementById('readerArticle').shadowRoot";
  try{
    await waitFor(shadow+"?.querySelector('.data-tabs')");
    await evalJs(`${shadow}.querySelector('.data-tabs a[href$="#tiers"]').click()`);
    assert.equal(await evalJs("location.hash"),'#tiers');
  }finally{ releaseReader(); }
  await waitFor(`${shadow}.querySelector('.data-tabs [aria-current=page]')?.hash==='#tiers'`);
  assert.equal(await evalJs(`${shadow}.getElementById('tiers').hidden`),false);
  assert.deepEqual(await evalJs("[navData.dataset.active,navGuide.dataset.active,navData.hasAttribute('aria-current')]"),['true','false',false]);
  await evalJs(shadow+".querySelector('.tier-tile[data-inspect=Alisa]').click()");
  assert.equal(await evalJs("location.hash==='#tiers' && "+shadow+".querySelector('.tier-tile.slot-0').dataset.inspect==='Alisa'"),true);
  await evalJs('history.back()');
  await waitFor(shadow+"?.querySelector('#characters')?.hidden===false");
  await evalJs('history.forward()');
  await waitFor(shadow+"?.querySelector('#tiers')?.hidden===false");
  assert.equal(await evalJs(shadow+".querySelector('.tier-tile.slot-0').dataset.inspect"),'Alisa');
  await evalJs(`{
    const root=${shadow};
    root.querySelector('#second-char').click();
    root.querySelector('[data-pick=King]').click();
    root.querySelector('.data-tabs [href$="#characters"]').click();
    root.querySelector('[name=profile-height][value="4"]').click();
    root.querySelector('.data-tabs [href$="#tiers"]').click();
    root.querySelector('.tier-tile[data-inspect=Kazuya]').click();
  }`);
  for(const lang of ['en','ja','ko']){
    await evalJs(`document.querySelector('#langSel [data-lang="${lang}"]').click()`);
    await waitFor(`${shadow}?.querySelector('article[lang="${lang}"] .tabs-ready')`);
    assert.deepEqual(await evalJs(`[location.hash,${shadow}.querySelector('.tier-tile.slot-0').dataset.inspect,${shadow}.querySelector('#second-char').value,${shadow}.querySelector('[name=profile-height]:checked').value]`),['#tiers','Kazuya','King','4']);
  }
  await evalJs(`{
    const root=${shadow};
    root.querySelector('.data-tabs [href$="#by-height"]').click();
    const set=(id,value,event)=>{
      const input=root.getElementById(id);
      input.value=value;
      input.dispatchEvent(new Event(event));
    };
    set('choose-height','3','change');
    root.querySelector('.sweep-panel summary').click();
    set('sweep-dir','ccw_cm','change');
    set('sweep-offset','34','input');
  }`);
  const sweepReadout=`(()=>{
    const root=${shadow};
    return [location.hash,root.getElementById('choose-height').value,root.querySelector('.sweep-panel').open,
      root.getElementById('sweep-dir').value,root.getElementById('sweep-offset').value,
      root.getElementById('offset-label').textContent,root.querySelector('#sweep-grid [data-inspect=Kazuya]').classList.contains('hit')];
  })()`;
  for(const lang of ['en','ko']){
    await evalJs(`document.querySelector('#langSel [data-lang="${lang}"]').click()`);
    await waitFor(`${shadow}?.querySelector('article[lang="${lang}"] .tabs-ready')`);
    assert.deepEqual(await evalJs(sweepReadout),['#by-height','3',true,'ccw_cm','34','34 cm',true]);
  }
  await evalJs(`{
    const root=${shadow};
    root.querySelector('.data-tabs [href$="#first-hit"]').click();
    root.querySelector('button[data-hit-part="leftHand"]').click();
  }`);
  for(const [lang,label] of [['en','Left hand'],['ko','왼손']]){
    await evalJs(`document.querySelector('#langSel [data-lang="${lang}"]').click()`);
    await waitFor(`${shadow}?.querySelector('article[lang="${lang}"] .tabs-ready')`);
    assert.deepEqual(await evalJs(`(()=>{
      const root=${shadow};
      return [location.hash,root.getElementById('hit-height').value,
        root.querySelector('.hit-map .active').dataset.hitPart,
        root.querySelector('.part-options [aria-pressed=true]').dataset.hitPart,
        root.querySelector('.hit-read strong').textContent,root.querySelector('.hit-read b').textContent];
    })()`),['#first-hit','middle','leftHand','leftHand',label,'1 / 86']);
  }
  await evalJs(`{
    const root=${shadow};
    root.querySelector('.data-tabs [href$="#characters"]').click();
    root.querySelector('[data-plot=direction]').click();
    root.querySelector('.data-tabs [href$="#overall"]').click();
    const search=root.getElementById('char-search');
    search.value='Kazuya';
    search.dispatchEvent(new Event('input'));
    root.querySelector('#overall details summary').click();
    root.querySelector('[data-sort=height2]').click();
    root.querySelector('[data-sort=height2]').click();
  }`);
  for(const lang of ['en','ko']){
    await evalJs(`document.querySelector('#langSel [data-lang="${lang}"]').click()`);
    await waitFor(`${shadow}?.querySelector('article[lang="${lang}"] .tabs-ready')`);
    assert.deepEqual(await evalJs(`(()=>{
      const root=${shadow}, sorted=root.querySelector('#overall-table th[aria-sort]');
      return [location.hash,root.querySelector('[data-plot][aria-pressed=true]').dataset.plot,
        root.querySelectorAll('#main-plot .direction-plot [data-dot]').length, root.getElementById('char-search').value,
        sorted.querySelector('button').dataset.sort,sorted.getAttribute('aria-sort'),root.querySelector('#overall details').open,
        [...root.querySelectorAll('#overall-table tbody tr')].map(row=>row.querySelector('[data-character]').dataset.character)];
    })()`),['#overall','direction',43,'Kazuya','height2','ascending',true,['Kazuya']]);
  }
  await evalJs(`{
    const root=${shadow};
    root.querySelector('.data-tabs [href$="#motion"]').click();
    const metric=root.getElementById('motion-metric'), frame=root.getElementById('body-frame');
    metric.value='angle_deg_end';
    metric.dispatchEvent(new Event('change'));
    frame.value='4';
    frame.dispatchEvent(new Event('input'));
  }`);
  const motionReadout=`(()=>{
    const root=${shadow};
    return [location.hash,root.getElementById('motion-metric').value,root.getElementById('body-frame').value,
      root.getElementById('frame-label').textContent,root.querySelector('#motion-bars b').textContent,
      [...root.querySelectorAll('#body-bars b')].map(b=>b.textContent),
      root.querySelector('#frame-plot .active-height').getAttribute('d')];
  })()`;
  const beforeTranslation=await evalJs(motionReadout);
  assert.deepEqual(beforeTranslation.slice(0,4),['#motion','angle_deg_end','4','4F']);
  assert.match(beforeTranslation[4],/°$/);
  await evalJs(`document.querySelector('#langSel [data-lang="en"]').click()`);
  await waitFor(`${shadow}?.querySelector('article[lang="en"] .tabs-ready')`);
  assert.deepEqual(await evalJs(motionReadout),beforeTranslation);
  await evalJs(`document.querySelector('#navTree [data-page="data/sidestep/"]').click()`);
  assert.deepEqual(await evalJs(`[location.hash,${shadow}.querySelector('.data-tabs [aria-current]').hash,${shadow}.querySelector('#characters').hidden]`),['','#characters',false]);
  await evalJs("document.getElementById('readerBack').click()");
  await waitFor(view+"==='practice'");
  assert.equal(await evalJs("window.dataVisit?.audio===window.testBgm && !testBgm.paused && testBgm.currentTime>dataVisit.time"),true);
  // Reach the atlas via the data index, with the same practice session and sidebar.
  await evalJs(`window.atlasMusic = {audio:testBgm,src:testBgm.currentSrc,time:testBgm.currentTime,pauses:0};
    testBgm.addEventListener('pause',()=>atlasMusic.pauses++,{once:true});`);
  await evalJs(`document.querySelector('#navTree [data-page="data/"]').click()`);
  await waitFor(`${shadow}?.querySelector('.data-index a[href$="/data/rank-atlas/"]')`);
  await evalJs(`${shadow}.querySelector('.data-index a[href$="/data/rank-atlas/"]').click()`);
  const atlasFrame = shadow+".querySelector('.rank-atlas-frame')";
  async function assertAtlasAddress(lang) {
    const expected='https://mishimaryu.com/'+lang+'/data/rank-atlas/';
    const locale=content.pages[lang], article=locale.pages.find(page=>page.slug==='data/rank-atlas/');
    const metadata=await evalJs(`({
      path:location.pathname,oldQuery:new URL(location.href).searchParams.has('page'),title:document.title,
      canonical:document.querySelector('link[rel=canonical]').href,
      og:document.querySelector('meta[property="og:url"]').content,
      schema:JSON.parse(document.querySelector('script[type="application/ld+json"]').textContent).url,
      alternate:document.querySelector('link[hreflang=en]').href
    })`);
    assert.deepEqual(metadata,{path:'/'+lang+'/data/rank-atlas/',oldQuery:false,title:article.title+' | '+locale.ui.siteName,
      canonical:expected,og:expected,schema:expected,alternate:'https://mishimaryu.com/en/data/rank-atlas/'});
  }
  await waitFor(`${atlasFrame}?.contentDocument?.querySelector('#filters input[data-key="7-4"]')`);
  await assertAtlasAddress('en');
  assert.equal(await evalJs(`document.querySelector('#navTree [data-page="data/rank-atlas/"]').getAttribute('aria-current')`),'page');
  const s4Check = atlasFrame+".contentDocument.querySelector('#filters input[data-key=\"7-4\"]')";
  assert.equal(await evalJs(s4Check+'.checked'),true);
  await evalJs(s4Check+'.click()');
  assert.equal(await evalJs(`!!${atlasFrame}.contentDocument.querySelector('#rows [data-key="7-4"]')`),false);
  await evalJs(s4Check+'.click()');
  assert.ok(await evalJs(`!!${atlasFrame}.contentDocument.querySelector('#rows [data-key="7-4"]')`));
  const atlasSelection = `(() => {
    const doc=${atlasFrame}.contentDocument;
    return [[...doc.querySelectorAll('#filters input:checked')].map(box=>box.dataset.key),
      doc.getElementById('slider').value,doc.getElementById('trend-rank-icon').dataset.rank,
      doc.getElementById('hist-zoom').checked,
      [...doc.querySelectorAll('.hist-season')].map(panel=>[panel.dataset.season,
        panel.querySelector('.hist-bin.is-selected').dataset.rank,panel.querySelector('.hist-viewport').scrollLeft])];
  })()`;
  await evalJs(`{
    const doc=${atlasFrame}.contentDocument;
    doc.getElementById('hist-zoom').click();
    for(const [key,rank,offset] of [['8-3','Fujin',151],['8-2','Raijin',203]]) {
      const panel=doc.querySelector('.hist-season[data-season="'+key+'"]');
      panel.querySelector('.hist-bin[data-rank="'+rank+'"]').click();
      panel.querySelector('.hist-viewport').scrollLeft=offset;
    }
    doc.querySelector('#filters input[data-key="8-3"]').click();
    const slider=doc.getElementById('slider');
    slider.value='8766';
    slider.dispatchEvent(new Event('input',{bubbles:true}));
  }`);
  await waitFor(`${atlasFrame}.contentDocument.getElementById('position').textContent.includes('12.34')`);
  const beforeAtlasTranslation=await evalJs(atlasSelection);
  assert.equal(beforeAtlasTranslation[3],true);
  assert.deepEqual(beforeAtlasTranslation[4].find(s=>s[0]==='8-2'),['8-2','Raijin',203]);
  await evalJs(`document.querySelector('#langSel [data-lang="ja"]').click()`);
  await waitFor(`${atlasFrame}?.contentDocument?.documentElement.lang==='ja' && ${atlasFrame}.contentDocument.querySelector('#presets button')`);
  await assertAtlasAddress('ja');
  assert.deepEqual(await evalJs(atlasSelection),beforeAtlasTranslation,'language switch preserves filters, percentile, histogram selections, zoom and scroll');
  await evalJs(`${atlasFrame}.contentDocument.querySelectorAll('#filters input:checked').forEach(box=>box.click())`);
  await evalJs(`document.querySelector('#langSel [data-lang="ko"]').click()`);
  await waitFor(`${atlasFrame}?.contentDocument?.documentElement.lang==='ko' && ${atlasFrame}.contentDocument.querySelector('#presets button')`);
  assert.equal(await evalJs(`!${atlasFrame}.contentDocument.getElementById('empty').hidden`),true,'translating preserves an empty season selection');
  await evalJs(`{
    const doc=${atlasFrame}.contentDocument;
    doc.querySelector('#filters input[data-key="8-3"]').click();
    doc.querySelector('#filters input[data-key="8-2"]').click();
  }`);
  const restoredHistograms=await evalJs(atlasSelection);
  assert.equal(restoredHistograms[3],true);
  assert.deepEqual(restoredHistograms[4],[['8-3','Fujin',151],['8-2','Raijin',203]],
    'restoring previously hidden seasons recovers each histogram through consecutive language switches');
  await evalJs("document.getElementById('readerBack').click()");
  await waitFor(view+"==='practice'");
  await waitFor("testBgm.currentTime>atlasMusic.time");
  assert.equal(await evalJs("atlasMusic.audio===testBgm && atlasMusic.src===testBgm.currentSrc && !testBgm.paused && atlasMusic.pauses===0"),true);
  const guides={free:'guide/',wave:'guide/wave-dash/',wsc:'guide/wsc/',giwon:'guide/giwon-link/',rush:'guide/ewgf/',backdash:'guide/backdash/',wave10:'guide/wave-dash/',wave5:'guide/wave-dash/',rush30:'guide/ewgf/',bd10:'guide/backdash/'}; // ewgf20·combo10 are switched off; a name with a digit is a challenge, picked in the 도전 모드 window (결정 38(challenge-mode))
  for(const lang of ['ko','en','ja']){
    await evalJs(`document.querySelector('#langSel button[data-lang="${lang}"]').click()`);
    for(const [mode,slug] of Object.entries(guides)){
      await evalJs(!/\d/.test(mode)?`document.querySelector('[data-mode="${mode}"]').click()`:`document.querySelector('#challengeOpen').click();document.querySelector('#challengeList [data-mode="${mode}"]').click()`);
      assert.equal(await evalJs('document.querySelector("#dGuide").href'),base+'/'+lang+'/'+slug);
    }
    const links=await evalJs('[...document.querySelectorAll("[data-page]")].map(a=>({href:a.href,slug:a.dataset.page}))');
    for(const link of links)assert.equal(link.href,base+'/'+lang+'/'+link.slug);
  }
  await send('Emulation.setDeviceMetricsOverride',{width:360,height:805,deviceScaleFactor:1,mobile:true});
  const titleBounds=id=>evalJs(`(()=>{
    const title=${shadow}.getElementById(${JSON.stringify(id)}).querySelector('h2').getBoundingClientRect();
    return {top:title.top,bottom:title.bottom,menu:sidebar.getBoundingClientRect().bottom,height:innerHeight};
  })()`);
  for(const id of ['by-height','overall','tiers']){
    await navigate(base+'/ko/data/',100);
    await navigate(base+'/ko/?page=data%2Fsidestep%2F#'+id);
    await waitFor(`${shadow}?.querySelector('.tabs-ready .data-tabs [aria-current]')?.hash==='#${id}'`);
    const bounds=await titleBounds(id);
    assert.ok(bounds.top>=bounds.menu && bounds.bottom<=bounds.height,id+' '+JSON.stringify(bounds));
  }
  // A fresh document forces the browser to request the module again.
  await send('Network.setBlockedURLs',{urls:[...externalUrls,'*/data-assets/sidestep/reader.mjs']});
  await send('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:true});
  await navigate(base+'/ko/?view=practice');
  await evalJs(`window.practiceMarker=1; document.querySelector('#navTree [data-page="data/sidestep/"]').click()`);
  await waitFor(`readerStatus.textContent===${JSON.stringify(dict.ko['nav.staticReader'])}`);
  assert.ok(await evalJs(`readerFallback.hidden && ${shadow}.querySelectorAll('#overall-table tbody tr').length===43`));
  await evalJs(`${shadow}.querySelector('.data-tabs [href$="#by-height"]').click()`);
  assert.ok(await evalJs(`(()=>{
    const top=${shadow}.getElementById('by-height').getBoundingClientRect().top;
    return top>=sidebar.getBoundingClientRect().bottom && top<innerHeight;
  })()`),'static section clears the sticky mobile menu');
  await evalJs(`${shadow}.querySelector('.data-tabs [href$="#conditions"]').click()`);
  assert.ok(await evalJs(`${shadow}.getElementById('conditions').getBoundingClientRect().top<innerHeight && window.practiceMarker===1`));
  await evalJs("readerBack.click()");
  assert.equal(await evalJs(view),'practice');
  await send('Emulation.setDeviceMetricsOverride',{width:360,height:805,deviceScaleFactor:1,mobile:true});
  await navigate(base+'/ko/?page=data%2Fsidestep%2F#conditions');
  await waitFor(`readerStatus.textContent===${JSON.stringify(dict.ko['nav.staticReader'])}`);
  const bounds=await titleBounds('conditions');
  assert.ok(bounds.top>=bounds.menu && bounds.bottom<=bounds.height,JSON.stringify(bounds));
  // A shared atlas URL and the sidebar open the same live reader. Its first gesture may be inside the chart.
  await send('Emulation.setDeviceMetricsOverride',{width:1280,height:720,deviceScaleFactor:1,mobile:false});
  for (const lang of ['ko','en','ja']) {
    await navigate(base+'/'+lang+'/data/rank-atlas/',250);
    await waitFor(`${atlasFrame}?.contentDocument?.querySelector('#presets button')`);
    await assertAtlasAddress(lang);
    assert.equal(await evalJs('window.testBgm===undefined'),true,'direct reader waits for a user gesture');
    const pos=await evalJs(`(()=>{const frame=${atlasFrame},button=frame.contentDocument.querySelector('#presets button');
      button.scrollIntoView({block:'center'});const f=frame.getBoundingClientRect(),b=button.getBoundingClientRect();
      return {x:f.x+b.x+b.width/2,y:f.y+b.y+b.height/2};})()`);
    await send('Input.dispatchMouseEvent',{type:'mousePressed',...pos,button:'left',clickCount:1});
    await send('Input.dispatchMouseEvent',{type:'mouseReleased',...pos,button:'left',clickCount:1});
    await waitFor('window.testBgm && !testBgm.paused && testBgm.currentTime>0');
    await evalJs('window.directTrack={audio:testBgm,time:testBgm.currentTime};readerBack.click()');
    await waitFor(view+"==='lobby' && testBgm===directTrack.audio && !testBgm.paused && testBgm.currentTime>directTrack.time");
    assert.equal(await evalJs('location.pathname'),'/'+lang+'/');
    assert.equal(await evalJs('document.title'),dict[lang]['app.docTitle']);
    assert.equal(await evalJs("document.querySelector('link[rel=canonical]').href"),'https://mishimaryu.com/'+lang+'/');
  }
  await navigate(base+'/en/?page=data%2Frank-atlas%2F&ref=bookmark');
  await waitFor(`${atlasFrame}?.contentDocument?.querySelector('#presets button')`);
  await assertAtlasAddress('en');
  assert.equal(await evalJs('location.search'),'?ref=bookmark');
  await evalJs('readerBack.click();history.back()');
  await waitFor(`${atlasFrame}?.contentDocument?.querySelector('#presets button')`);
  await assertAtlasAddress('en');
  await navigate(base+'/en/?view=practice');
  await waitFor(view+"==='practice'");
  await evalJs(`document.querySelector('#navTree [data-page="data/rank-atlas/"]').click()`);
  await waitFor(`${atlasFrame}?.contentDocument?.querySelector('#presets button')`);
  const shareUrl=await evalJs('location.href');
  assert.equal(shareUrl,base+'/en/data/rank-atlas/');
  await evalJs('window.beforeAtlasReload=true');
  await send('Page.reload',{ignoreCache:true});
  await waitFor(`!window.beforeAtlasReload && document.getElementById('readerArticle')?.shadowRoot?.querySelector('.rank-atlas-frame')?.contentDocument?.querySelector('#presets button')`);
  await assertAtlasAddress('en');
  assert.equal(await evalJs('readerBack.hasAttribute("data-practice")'),true,'refresh keeps this entry’s practice return destination');
  await evalJs('readerBack.click()');
  await waitFor(view+"==='practice'");
  await navigate(shareUrl);
  await waitFor(`${atlasFrame}?.contentDocument?.querySelector('#presets button')`);
  await assertAtlasAddress('en');
  assert.equal(await evalJs('readerBack.hasAttribute("data-lobby")'),true,'a separate visit to the same URL returns to the lobby');
  assert.deepEqual(missing,[]);
  const errors=browser.errors.filter(e=>!e.includes('ERR_BLOCKED_BY_CLIENT'));
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({locales:['ko','en','ja'],staticHtml:true,sharedStorage:true,sessionPreserved:true,missing,errors},null,2));
}
withTestSite(output=>run(output).finally(async()=>{
  browser?.close();
  if(server?.listening){
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
  }
})).catch(e=>{console.error(e);process.exitCode=1;});
