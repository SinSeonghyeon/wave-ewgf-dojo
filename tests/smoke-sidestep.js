const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const source = require('../src/pages/data/sidestep/sidestep-data.json');
const {withTestSite} = require('./helpers/site.cjs');

async function smoke(output) {
  const {launch}=require('../tools/cdp');
  const probe=require('node:net').createServer();
  await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));
  const port=probe.address().port;
  await new Promise(resolve=>probe.close(resolve));
  const browser=await launch({port,profile:'dojo-sidestep-'+process.pid+'-'+port,webgl:false});
  const {evalJs,send,navigate}=browser;
  const rows=selector=>evalJs(`Array.from(document.querySelectorAll('${selector} tbody tr'),tr=>Array.from(tr.cells,c=>c.textContent))`);
  const set=(selector,value,event='change')=>evalJs(`{const el=document.querySelector('${selector}');el.value=${JSON.stringify(value)};el.dispatchEvent(new Event('${event}'));}`);
  const tab=id=>evalJs(`document.querySelector('.data-tabs [href="#${id}"]').click()`);
  const server=require('../tools/serve').createServer(output);
  try {
    await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
    const base='http://127.0.0.1:'+server.address().port;
    await send('Network.enable');
    await send('Network.setBlockedURLs',{urls:['https://*']});
    await send('Emulation.setDeviceMetricsOverride',{width:1440,height:900,deviceScaleFactor:1,mobile:false});
    await send('Emulation.setScriptExecutionDisabled',{value:true});
    await navigate(base+'/en/data/sidestep/');
    await send('Emulation.setScriptExecutionDisabled',{value:false});
    const sections=await evalJs("[...document.querySelectorAll('#sidestep>section')].map(s=>[s.offsetTop,s.offsetHeight])");
    assert.equal(sections.length,7);
    assert.ok(sections.every(([top,height],i)=>height>0 && (!i || top>=sections[i-1][0]+sections[i-1][1])),'static sections read in order');
    await send('Network.setBlockedURLs',{urls:['https://*','*/data-assets/sidestep/reader.mjs']});
    await navigate(base+'/ko/data/sidestep/');
    assert.equal(await evalJs("document.querySelectorAll('#sidestep :is(button,input,select):enabled').length"),0);
    assert.equal(await evalJs("document.querySelector('#choose-height').value"),'0');
    assert.match(await evalJs("document.querySelector('#height-summary').textContent"),/16\.4 cm/);
    await evalJs("document.querySelector('#height-results summary').click()");
    assert.ok(await evalJs("document.querySelector('#height-results details').open"));
    await send('Network.setBlockedURLs',{urls:['https://*']});
    for(const lang of ['ko','en','ja']){
      await send('Emulation.setDeviceMetricsOverride',{width:320,height:805,deviceScaleFactor:1,mobile:true});
      await navigate(base+'/'+lang+'/?page=data%2Fsidestep%2F#characters');
      const buttonsFit=await evalJs(`(()=>{
        const controls=document.querySelector('#readerArticle').shadowRoot.querySelector('.plot-controls');
        const panel=controls.closest('.graph-panel').getBoundingClientRect();
        const buttons=[...controls.querySelectorAll('button')];
        return buttons.length===3 && buttons.every(button=>{
          const rect=button.getBoundingClientRect();
          return rect.width>0 && rect.left>=panel.left && rect.right<=panel.right;
        });
      })()`);
      assert.ok(buttonsFit,lang+' chart buttons fit the 320px reader panel');
      await send('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:true});
      await navigate(base+'/'+lang+'/data/sidestep/');
      const t=require(`../src/pages/data/sidestep/${lang}.json`);
      assert.ok(await evalJs("document.querySelector('#choose-height').matches(':enabled')"));
      const name=c=>lang==='ja'?t.names[c.id]:c[lang];
      assert.equal(await evalJs("document.querySelector('#characters').hidden"),false);
      const widths=await evalJs(`(async()=>{
        const firstBars=()=>[...document.querySelectorAll('#distance-chart .series-0 i')];
        await Promise.all(firstBars().flatMap(bar=>bar.getAnimations().map(animation=>animation.finished)));
        const measure=()=>firstBars().map(bar=>bar.getBoundingClientRect().width);
        const initial=measure();
        document.querySelector('#second-char').click();
        document.querySelector('#clear-partner').click();
        const alone=measure();
        document.querySelector('#second-char').click();
        document.querySelector('[data-pick=Alisa]').click();
        return [initial,alone,measure()];
      })()`);
      assert.equal(widths[0].length,2);
      assert.ok(widths[0][1]>0);
      for(const changed of widths.slice(1)){
        assert.equal(changed.length,2);
        assert.ok(changed.every((width,i)=>Math.abs(width-widths[0][i])<1),lang+' first SSL and SSR retain their widths when removing and adding a partner');
      }
      await evalJs("document.querySelector('#first-char').click()");
      for(const [query,expected] of [['  kAZu  ',['Kazuya']],['카즈야',['Kazuya']],['一八',['Kazuya']],['xyz-no-match',[]],['   ',source.chars.map(c=>c.id)]]){
        await set('#tile-search',query,'input');
        await set('#char-search',query,'input');
        const matches=await evalJs(`[
          [...document.querySelectorAll('#overall-table tbody [data-character]')].map(b=>b.dataset.character),
          [...document.querySelectorAll('#standings [data-inspect]')].map(b=>b.dataset.inspect),
          [...document.querySelectorAll('#roster-dialog [data-pick]:not([hidden])')].map(b=>b.dataset.pick)
        ]`);
        for(const ids of matches) assert.deepEqual(ids.sort(),[...expected].sort(),lang+' '+query);
      }
      await evalJs("document.querySelector('#close-picker').click()");
      assert.equal(await evalJs("document.querySelectorAll('.rank-lines>polyline').length"),43);
      await evalJs("document.querySelector('[data-plot=height]').click()");
      assert.equal(await evalJs("document.querySelectorAll('.height-map .point-0').length"),5);
      await evalJs("document.querySelector('[data-plot=direction]').click()");
      assert.equal(await evalJs("document.querySelectorAll('.direction-plot [data-dot]').length"),43);
      await tab('tiers');
      const tiers=require('../src/pages/data/sidestep/video-tiers.json');
      assert.deepEqual(await evalJs("[...document.querySelectorAll('.tier-row')].map(row=>[row.dataset.tier,[...row.querySelectorAll('button')].map(b=>b.dataset.inspect)])"),tiers.map(row=>[row.tier,row.members]));
      assert.deepEqual(tiers.flatMap(row=>row.members).sort(),source.chars.map(c=>c.id).sort());
      assert.equal(await evalJs("document.documentElement.scrollWidth<=360"),true);
      await evalJs(`(async()=>{
        document.querySelector('#first-char').click();
        const closed=new Promise(resolve=>document.querySelector('#roster-dialog').addEventListener('close',resolve,{once:true}));
        document.querySelector('#close-picker').click();
        document.querySelector('.tier-row [data-inspect=Alisa]').click();
        await closed;
      })()`);
      assert.equal(await evalJs("location.hash"),'#tiers');
      assert.equal(await evalJs("document.querySelector('#first-char').value"),'Alisa');
      assert.equal(await evalJs("document.activeElement.matches('.tier-tile.slot-0[aria-pressed=true]')"),true);
      await tab('characters');
      await set('#first-char','Lili');
      await set('#second-char','Alisa');
      const atlas=await evalJs(`(async()=>{
        const faces=[...document.querySelectorAll('#overall-table .fighter-face')];
        const img=new Image();
        img.src=getComputedStyle(faces[0]).backgroundImage.slice(5,-2);
        await img.decode();
        return [img.naturalWidth,img.naturalHeight,new Set(faces.map(f=>f.style.backgroundPosition)).size];
      })()`);
      assert.deepEqual(atlas,[640,480,43]);
      await evalJs("document.querySelector('#first-char').click();document.querySelector('[data-pick=King]').click()");
      assert.equal(await evalJs("document.querySelector('#first-char').value"),'King');
      assert.equal(await evalJs("document.querySelector('#roster-dialog').open"),false);
      await evalJs("document.querySelector('#second-char').click();document.querySelector('[data-pick=King]').click()");
      assert.deepEqual(await evalJs("[document.querySelector('#first-char').value,document.querySelector('#second-char').value]"),['Alisa','King']);
      await tab('overall');
      const overall=await rows('#overall-table');
      assert.deepEqual(overall,source.chars.map(c=>[c.rank,name(c),c.total_cm,...c.height_cm].map(String)));
      await set('#char-search','Lili','input');
      assert.equal((await rows('#overall-table')).length,1);
      await set('#char-search','','input');
      await evalJs(`document.querySelector('[data-sort="total_cm"]').click()`);
      assert.equal((await rows('#overall-table'))[0][2],'27.5');
      await evalJs(`document.querySelector('[data-sort="height2"]').click()`);
      assert.equal((await rows('#overall-table'))[0][5],'22.5');
      await tab('by-height');
      await set('#choose-height','4');
      await evalJs("document.querySelector('#height-standing [data-inspect=Kazuya]').click()");
      await tab('characters');
      assert.deepEqual(await evalJs("[document.querySelector('#first-char').value,document.querySelector('[name=profile-height]:checked').value]"),['Kazuya','4']);
      await evalJs("document.querySelectorAll('[name=profile-height]')[1].click()");
      await tab('by-height');
      await evalJs("document.querySelector('#height-results summary').click()");
      for(const [i,h] of source.heights.entries()){
        await set('#choose-height',String(i));
        assert.equal(await evalJs("document.querySelector('#height-results details').open"),true);
        const expected=[...source.chars].sort((a,b)=>a.height_rank[i]-b.height_rank[i]);
        assert.deepEqual(await rows('#height-results'),expected.map(c=>[c.height_rank[i],name(c),c.height_cm[i],c.cw_cm[i],c.ccw_cm[i],c.cw_cm[i]===c.ccw_cm[i]?t.same:c.cw_cm[i]>c.ccw_cm[i]?'SSL':'SSR'].map(String)));
        assert.deepEqual(await evalJs(`[...document.querySelectorAll('.direction-count b')].map(b=>Number(b.textContent))`),[h.cw_wider,h.same,h.ccw_wider]);
      }
      await evalJs(`document.querySelector('#height-results [data-character="Kazuya"]').click()`);
      assert.equal(await evalJs(`document.querySelector('#first-char').value`),'Kazuya');
      assert.equal(await evalJs('location.hash'),'#by-height');
      await tab('characters');
      assert.equal(await evalJs("document.querySelector('[name=profile-height]:checked').value"),'4');
      await set('#second-char','Jack-8');
      assert.equal(await evalJs(`document.querySelector('#characters').hidden`),false);
      for(const [i] of source.heights.entries()){
        await evalJs(`document.querySelectorAll('.height-picker input')[${i}].click()`);
        const expected=['cw_cm','ccw_cm'].flatMap(dir=>['Kazuya','Jack-8'].map(id=>source.chars.find(c=>c.id===id)[dir][i]+' cm'));
        assert.deepEqual(await evalJs("[...document.querySelectorAll('.chart-row b')].map(b=>b.textContent)"),expected);
      }
      await evalJs("document.querySelectorAll('.height-picker input')[3].click()");
      const profiles=await rows('#profiles');
      assert.ok(profiles.some(r=>r.join('|')==='SSL|22 cm|0 cm'));
      assert.ok(profiles.some(r=>r[0]==='SSR' && r[1]==='34 cm'));
      if(process.env.SIDESTEP_CAPTURE){
        const capture=await send('Page.captureScreenshot',{format:'png'});
        fs.writeFileSync(path.join(process.env.SIDESTEP_CAPTURE,lang+'.png'),Buffer.from(capture.result.data,'base64'));
      }
      for(const c of source.chars){
        await set('#first-char',c.id);
        const detail=await rows('#profiles');
        assert.deepEqual(detail.filter(r=>r[0]==='SSL').map(r=>r[1]),c.cw_cm.map(n=>n+' cm'));
        assert.deepEqual(detail.filter(r=>r[0]==='SSR').map(r=>r[1]),c.ccw_cm.map(n=>n+' cm'));
        assert.equal(detail.find(r=>r[0]===t.big)[1],c.bigger_hurtbox?t.yes:t.no);
        assert.equal(detail.find(r=>r[0]===t.unique)[1],[c.unique_sidestep.cw?'SSL':'',c.unique_sidestep.ccw?'SSR':''].filter(Boolean).join(' / ')||t.common);
      }
      await tab('overall');
      await evalJs(`document.querySelector('#standings [data-inspect="Kazuya"]').click()`);
      await tab('by-height');
      await set('#choose-height','3');
      await evalJs("document.querySelector('[data-jump=Kazuya]').click()");
      assert.equal(await evalJs("document.querySelector('#sweep-offset').value"),'22');
      await evalJs("document.querySelectorAll('[data-offset-step]')[1].click()");
      assert.equal(await evalJs("document.querySelector('#sweep-grid [data-inspect=Kazuya]').classList.contains('past')"),true);
      await set('#sweep-offset','22','input');
      assert.equal(await evalJs("document.querySelector('#sweep-grid [data-inspect=Kazuya]').classList.contains('hit')"),true);
      assert.equal(await evalJs("document.querySelector('#height-standing .slot-0').dataset.inspect"),'Kazuya');
      await set('#sweep-dir','ccw_cm');
      assert.equal(await evalJs("document.querySelector('#sweep-grid [data-inspect=Kazuya]').classList.contains('clear')"),true);
      await tab('characters');
      assert.equal(await evalJs("document.querySelectorAll('.dot-plot circle').length"),43);
      await evalJs("document.querySelector('[data-dot=Lili]').dispatchEvent(new MouseEvent('click',{bubbles:true}))");
      assert.equal(await evalJs("document.querySelector('#first-char').value"),'Lili');
      await tab('motion');
      for(const key of ['side_cm_frame12','side_cm_end','angle_deg_end']){
        await set('#motion-metric',key);
        assert.equal(await evalJs("parseFloat(document.querySelector('#motion-bars b').textContent)"),source.chars[0].motion.cw[key]);
      }
      await evalJs("document.querySelectorAll('[data-frame]')[4].dispatchEvent(new MouseEvent('click',{bubbles:true}))");
      await evalJs("document.querySelector('#play-frame').click()");
      assert.equal(await evalJs("document.querySelector('#play-frame').getAttribute('aria-pressed')"),'true');
      await evalJs("document.querySelector('#play-frame').click()");
      const parts=require('../src/pages/data/sidestep/kazuya-ssl-mm.json');
      for(let frame=0;frame<=12;frame++){
        await set('#body-frame',String(frame),'input');
        assert.deepEqual(await evalJs("[...document.querySelectorAll('#body-bars b')].map(n=>parseFloat(n.textContent))"),Object.values(parts).map(v=>v[frame]/10));
      }
      await tab('first-hit');
      for(const [key,known,unknown] of [['middle',86,0],['high',85,1],['highest',85,1]]){
        await set('#hit-height',key);
        const expected=t.hitCoverage.replace('{total}',86).replace('{known}',known).replace('{unknown}',unknown);
        assert.equal(await evalJs("document.querySelector('.hit-coverage').textContent"),expected);
        assert.equal(await evalJs(`document.querySelector('[data-hit-height="${key}"] p').textContent`),expected);
        assert.equal(await evalJs(`[...document.querySelectorAll('[data-hit-height="${key}"] .hit-bars b')].reduce((sum,b)=>sum+Number(b.textContent),0)`),known);
        await evalJs("document.querySelectorAll('.part-options button')[1].click()");
        assert.equal(await evalJs("parseInt(document.querySelector('.hit-read b').textContent)"),source.first_hit_part_frame12[key][1].cells);
      }
      assert.deepEqual(await evalJs(`[...document.querySelectorAll('.hit-bars b')].map(b=>Number(b.textContent))`),Object.values(source.first_hit_part_frame12).flat().map(p=>p.cells));
      for(const id of ['overall','by-height','characters','motion','first-hit','conditions']){
        await tab(id);
        assert.ok(await evalJs(`!document.querySelector('#${id}').hidden && document.documentElement.scrollWidth<=360`),lang+' '+id);
      }
      console.log(`${lang}: 43 overall ranks, five rankings, all direction scores, profile flags, comparison, first-hit counts and mobile layout passed`);
    }
  }finally{
    browser.close();
    server.closeAllConnections();
    await new Promise(resolve=>server.close(resolve));
  }
}

withTestSite(smoke).catch(error=>{console.error(error);process.exitCode=1;});
