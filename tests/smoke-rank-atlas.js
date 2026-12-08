// Exercise the built rank atlas at its public, localized URLs. Run with node tests/smoke-rank-atlas.js [built-site-directory].
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const {createServer: createProbe} = require('node:net');
const {once} = require('node:events');
const {launch, sleep} = require('../tools/cdp');
const {createServer} = require('../tools/serve');
const {withTestSite} = require('./helpers/site.cjs');

// Runs in the browser so measurements use the actual layout at the emulated viewport size.
async function checkAtlas(lang, width, samples) {
  const frame = document.querySelector('iframe.rank-atlas-frame');
  const chartDoc = frame.contentDocument;
  const byId = id => chartDoc.getElementById(id);
  const check = (ok, detail) => {
    if (!ok) throw new Error(lang + ' ' + width + 'px: ' + detail);
  };
  const nextFrame = () => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  const filters = [...byId('filters').querySelectorAll('input[type=checkbox]')];
  const rows = () => [...byId('rows').querySelectorAll('.season-row')];
  const slider = byId('slider');
  const thresholdIcon = byId('trend-rank-icon');
  function checkPooledBadges(container) {
    const images=[...container.querySelectorAll('.badge-group > .rank-badge.t7')];
    check(images.length===3,'pooled category shows three badges');
    let right=container.getBoundingClientRect().left;
    for(const [level,badge] of images.entries()){
      const style=chartDoc.defaultView.getComputedStyle(badge);
      check(style.getPropertyValue('--badge-index').trim()===String(level) && style.backgroundImage.includes('t7-badges.webp'), 'pooled rank uses sprite '+level);
      const r=badge.getBoundingClientRect();
      check(r.height>0 && r.width>0 && r.left>=right-1 && r.right<=container.getBoundingClientRect().right+1,'pooled badges visible and not overlapping');
      right=r.right;
    }
  }
  const plotted = () => [...byId('trend-svg').querySelectorAll('g[data-season]')];
  const delta = game => byId('trend-badge').querySelector('[data-game="'+game+'"]');
  async function choosePercentile(percentile, name) {
    slider.value=Math.round((100-percentile)*Number(slider.max)/100);
    slider.dispatchEvent(new Event('input',{bubbles:true}));
    await nextFrame();
    check(thresholdIcon.dataset.rank===name,'current season threshold at '+percentile+'%');
    check(byId('trend-title').textContent.includes(name),'English threshold name '+name);
    check(!/풍신|브롤러|파괴신|철권신|비기너|2단/.test(byId('trend').innerText),'no translated Korean rank aliases in trend');
  }
  function checkShare(key, expected) {
    const point = plotted().find(el => el.dataset.season === key);
    check(point, 'season plotted '+key);
    if (expected === null) {
      check(!point.hasAttribute('data-share'), key+' unavailable threshold has no numeric share');
      check(point.textContent.includes('—'), key+' unavailable threshold marked on chart');
      check(!point.querySelector('.trend-bar'), key+' unavailable season has no measured bar');
    } else {
      const tolerance=key.startsWith('8-') ? 1e-9 : 0.006;
      check(point.hasAttribute('data-share') && Math.abs(Number(point.dataset.share)-expected)<tolerance,
        key+' share expected '+expected+', got '+point.dataset.share);
      if (expected===0) check(point.querySelector('.trend-bar')?.height.baseVal.value===0,key+' exact zero has no bar height');
    }
  }
  function checkChartBounds() {
    const boundary=byId('trend-svg').getBoundingClientRect();
    check(frame.getBoundingClientRect().top+boundary.bottom<=innerHeight+1,'both charts fit for '+thresholdIcon.dataset.rank);
    const labels=[...byId('trend-svg').querySelectorAll('text')];
    for (const [i,label] of labels.entries()) {
      const box=label.getBoundingClientRect();
      check(box.left>=boundary.left-1 && box.right<=boundary.right+1 && box.top>=boundary.top-1 && box.bottom<=boundary.bottom+1,
        'complete chart label '+label.textContent);
      for (const other of labels.slice(i+1)) {
        const otherBox=other.getBoundingClientRect();
        const overlapX=Math.min(box.right,otherBox.right)-Math.max(box.left,otherBox.left);
        const overlapY=Math.min(box.bottom,otherBox.bottom)-Math.max(box.top,otherBox.top);
        check(overlapX<2 || overlapY<2,'overlapping SVG labels '+label.textContent+' / '+other.textContent);
      }
    }
  }
  check(filters.length === 7 && rows()[0].dataset.key === '8-3', 'seven seasons and current row first');
  // The methodology notes must stay in sync when the replay sample is refreshed.
  const {ranks,referenceCutoffs}=frame.contentWindow.rankAtlasData;
  const names=ranks.map(rank=>rank.name);
  const sum=values=>values.reduce((a,b)=>a+b,0);
  // Aggregate the raw counts shipped in this build independently of its chart code.
  const seasons=new Map(samples.map(({season,date,counts})=>{
    const bins=counts[0].map((_,rank)=>sum(counts.map(region=>region[rank])));
    return [season,{date,bins,total:sum(bins)}];
  }));
  function shareAt(season,rank) {
    const {bins,total}=seasons.get(season);
    const index=names.indexOf(rank);
    return index<0 || index>=bins.length ? null : 100*sum(bins.slice(index))/total;
  }
  function rankAt(season,percentile) {
    const {bins,total}=seasons.get(season);
    let above=0;
    for(let i=bins.length-1;i>=0;i--) {
      above+=bins[i];
      if(bins[i] && 100*above>=percentile*total) return names[i];
    }
    throw new Error('No observed rank at '+percentile+'%');
  }
  function chooseRank(rank) {
    const {bins,total}=seasons.get(3);
    const i=names.indexOf(rank);
    return choosePercentile(100*(sum(bins.slice(i+1))+bins[i]/2)/total,rank);
  }
  const ref=referenceCutoffs.find(value=>value.game===8);
  const {total,bins,date}=seasons.get(ref.season);
  const above=sum(bins.slice(names.indexOf(ref.rank)));
  const share=100*above/total;
  const fmt=new Intl.NumberFormat(lang,{maximumFractionDigits:2});
  const comparisonNote=[...byId('sources').querySelectorAll('p')].find(p=>p.textContent.includes(ref.source));
  check(comparisonNote && [date,ref.date,fmt.format(ref.percent)+'%',fmt.format(above)+'/'+fmt.format(total),
    fmt.format(share)+'%',fmt.format(Math.abs(share-ref.percent))].every(value=>comparisonNote.textContent.includes(value)),
    'source comparison reflects dated external cutoffs and the chart sample');
  check(rows().map(row=>row.dataset.key).join(',') === '8-3,8-2,8-1,7-4,7-3,7-2,7-1' && filters.every(box=>box.checked), 'all seven seasons selected by default');
  const histograms=()=>[...byId('histogram-rows').querySelectorAll('.hist-season')];
  const seven=frame.contentWindow.rankAtlasSeven;
  const commonScale=Number(histograms()[0].querySelector('.hist-plot').dataset.axisMax);
  for (const chart of histograms()) {
    const [game,season]=chart.dataset.season.split('-').map(Number);
    const bins=[...chart.querySelectorAll('.hist-bin')];
    const sampleLabel=chart.querySelector('h3 .hist-sample')?.textContent;
    const shares=bins.map(bin=>Number(bin.dataset.share));
    check(commonScale>0 && Number(chart.querySelector('.hist-plot').dataset.axisMax)===commonScale && shares.every(p=>p>=0 && p<=commonScale),'common histogram scale');
    check(Math.abs(shares.reduce((a,b)=>a+b,0)-100)<0.001,'exclusive bars total 100% '+chart.dataset.season);
    if(game===7){
      const sample=seven.samples.find(s=>s.season===season);
      const unit={ko:'계급 기록',en:'rank entries',ja:'段位記録'}[lang];
      check(sample.sampleSize ? sampleLabel?.includes(fmt.format(sample.sampleSize)) && sampleLabel.includes(unit) : !sampleLabel,'only known PC entry totals');
      const buckets=sample.rankCounts || sample.rankShares;
      check(bins.length===buckets.length,'reported T7 buckets only');
      for(const [i,bin] of bins.entries()){
        const j=bins.length-1-i;
        const [level,value,,last]=buckets[j];
        const exact=sample.rankCounts ? value*100/sample.sampleSize : value;
        check(Number(bin.dataset.level)===level && Math.abs(shares[i]-exact)<1e-7,'reported T7 individual rank share');
        if(last!==undefined) check(bin.querySelectorAll('.rank-badge').length===last-level+1,'pooled Dan artwork');
      }
    } else {
      const {bins:counts,total}=seasons.get(season);
      check(sampleLabel?.includes(fmt.format(total)) && sampleLabel.includes({ko:'관측 계정',en:'observed accounts',ja:'観測アカウント'}[lang]),'observed account total next to season title');
      check(bins.length===counts.length,'includes zero-observation ranks');
      for (const [i,bin] of bins.entries()) {
        const rank=frame.contentWindow.rankAtlasData.ranks[i].name;
        const count=counts[i];
        check(bin.dataset.rank===rank && Number(bin.dataset.count)===count && Math.abs(shares[i]-100*count/total)<1e-7,'T8 exact rank '+rank);
      }
    }
  }
  const fujinBin=histograms()[0].querySelector('.hist-bin[data-rank="Fujin"]');
  fujinBin.click();
  check(histograms()[0].querySelector('.hist-detail').textContent.includes(fujinBin.getAttribute('aria-label')), 'activating a bar reveals the rank and its own sample share');
  const retained=histograms()[0], viewport=retained.querySelector('.hist-viewport');
  byId('hist-zoom').click();
  fujinBin.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',bubbles:true}));
  const chosen=retained.querySelector('.is-selected');
  check(chosen.dataset.rank==='Raijin','keyboard changes the selected histogram rank');
  viewport.scrollLeft=93;
  const scrollBefore=viewport.scrollLeft;
  check(scrollBefore>0,'zoomed histogram can scroll away from its selected rank');
  for (const box of filters) if (box.dataset.key!==retained.dataset.season) box.click();
  const scaleForCurrent=Math.max(5,Math.ceil(Math.max(...Array.from(retained.querySelectorAll('.hist-bin'),bin=>Number(bin.dataset.share)))/5)*5);
  check(Number(retained.querySelector('.hist-plot').dataset.axisMax)===scaleForCurrent,'visible histograms rescale after removing other seasons');
  for (const box of filters) if (!box.checked) box.click();
  check(histograms()[0]===retained && retained.querySelector('.is-selected')===chosen && chosen.tabIndex===0 &&
    retained.querySelector('.hist-detail').textContent.includes(chosen.getAttribute('aria-label')) &&
    viewport.scrollLeft===scrollBefore,'changing other seasons preserves the histogram, selection and zoom scroll offset');
  check(Number(retained.querySelector('.hist-plot').dataset.axisMax)===commonScale,'adding seasons restores their shared axis');
  const ownFilter=filters.find(box=>box.dataset.key===retained.dataset.season);
  ownFilter.click();
  check(!retained.isConnected,'hiding a season removes its histogram from the document');
  ownFilter.click();
  check(histograms()[0]===retained && retained.querySelector('.is-selected')===chosen && viewport.scrollLeft===scrollBefore,
    'showing a season again restores its last rank and zoom viewport');
  byId('hist-zoom').click();
  check(document.documentElement.lang === lang, 'localized page');
  check(!chartDoc.querySelector('#trend select'),'one shared percentile controls both charts');
  for (const box of filters) if (!box.checked) box.click();
  await nextFrame();
  const medians = {
    '8-3':rankAt(3,50), '8-2':rankAt(2,50), '8-1':rankAt(1,50),
    '7-4':'Vanquisher', '7-3':'Juggernaut', '7-2':'Warrior', '7-1':'Brawler'
  };
  for (const row of rows()) {
    check(row.querySelector('.answer').getAttribute('aria-label').includes(medians[row.dataset.key]), 'source median ' + row.dataset.key);
    const segments = [...row.querySelectorAll('.segment')];
    const band = row.querySelector('.band').getBoundingClientRect();
    check(segments.every(e => Math.abs(e.getBoundingClientRect().top-band.top) < 1), 'unwrapped ranks');
    check(Math.abs(segments.reduce((total,e)=>total+parseFloat(e.style.width),0)-100) < 0.001, 'full distribution');
    for (const segment of segments) {
      const pooled = segment.dataset.rank === '1st–3rd Dan';
      check(/^[A-Za-z0-9 –]+$/.test(segment.dataset.rank),'canonical English segment rank');
      const badge = segment.querySelector(pooled ? '.badge-group' : '.rank-badge');
      check(badge, 'English emblem inside '+row.dataset.key+' '+segment.dataset.rank);
      const cell = segment.getBoundingClientRect();
      const icon = badge.getBoundingClientRect();
      if (cell.width<1) continue; // Subpixel cells can round to zero at actual display resolution.
      check(icon.width>0 && icon.height>0 && icon.left>=cell.left-1 && icon.right<=cell.right+1, 'badge inside own percentile interval '+segment.dataset.rank);
      check(Math.abs((icon.left+icon.right-cell.left-cell.right)/2)<1.5, 'badge centered on '+segment.dataset.rank);
      if (pooled) checkPooledBadges(segment);
      else check(chartDoc.defaultView.getComputedStyle(badge).backgroundImage.includes('badges.webp'), 'rank sprite '+segment.dataset.rank);
    }
  }
  check(thresholdIcon.dataset.rank===medians['8-3'],'median threshold anchored to current season');
  const thresholdStyle=()=>chartDoc.defaultView.getComputedStyle(thresholdIcon);
  check(thresholdIcon.getBoundingClientRect().width>0 && thresholdIcon.getBoundingClientRect().height>0,'selected rank badge visible');
  await chooseRank('Fujin');
  check(thresholdIcon.classList.contains('t8') && thresholdStyle().getPropertyValue('--badge-index').trim()==='21','shared rank uses Fujin badge');
  const sources=byId('source-strip');
  check(sources && sources.getBoundingClientRect().height>0 && !sources.closest('details:not([open])'),'sources visible without opening methods');
  const references=[...sources.querySelectorAll('a[href]')];
  check(references.every(a=>a.innerText.trim() && a.getBoundingClientRect().width>0 && new URL(a.href).protocol==='https:'),'visible labeled source links');
  check(references.some(a=>new URL(a.href).hostname.includes('wavu.wiki')),'visible Tekken 8 replay source');
  check(references.some(a=>a.innerText.includes('Bloodywala')) && references.some(a=>a.innerText.includes('Olbaze')),'visible Tekken 7 collectors');
  check(byId('source-dates-7').innerText==='2017-08–2021-03' && byId('source-dates-8').innerText==='2025-03–2026-11','visible collection periods');
  // The replay counts and PC table measure this rank OR HIGHER, not the width of its segment.
  const fujin = {'8-1':shareAt(1,'Fujin'),'8-2':shareAt(2,'Fujin'),'8-3':shareAt(3,'Fujin'),
    '7-1':null,'7-2':4.77,'7-3':7.74,'7-4':9.34};
  for (const [key, value] of Object.entries(fujin)) checkShare(key,value);
  checkChartBounds();
  for (const [game,expected] of [[7,4.57],[8,fujin['8-3']-fujin['8-1']]]) {
    const change=delta(game);
    check(change && Math.abs(Number(change.dataset.delta)-expected)<0.006,'absolute change in percentage points T'+game);
  }
  await chooseRank('Brawler');
  checkShare('7-1',100*(54269-10602-2840-2889-3731-5180)/54269);
  check(Math.abs(Number(delta(7).dataset.delta)-(84.61756111631102-77.80536544376983))<1e-10,'T7 S1 coverage excluded from S2–S4 comparison');
  const rareRank=rankAt(3,0.05);
  await choosePercentile(0.05,rareRank);
  const rareShares=[1,2,3].map(season=>shareAt(season,rareRank));
  rareShares.forEach((value,i)=>checkShare('8-'+(i+1),value));
  const peak=Math.max(...rareShares);
  const ticks=[...byId('trend-svg').querySelectorAll('.trend-axis-label')].map(text=>text.textContent);
  check(ticks.length>=2 && ticks.every(t=>t.endsWith('%')), 'rare-rank axis explicitly labels percentages');
  const axisMaximum=Math.max(...ticks.map(t=>parseFloat(t)));
  check(ticks.includes('0%') && axisMaximum>=peak && axisMaximum<=peak*2.5,'rare ranks use readable scale from zero');
  const grid=[...byId('trend-svg').querySelectorAll('line.trend-axis:not(.trend-divider)')]
    .filter(line=>line.y1.baseVal.value===line.y2.baseVal.value).map(line=>line.y1.baseVal.value);
  const baseline=Math.max(...grid), plotHeight=baseline-Math.min(...grid);
  for(const [i,expected] of rareShares.entries()){
    if(expected===null) continue;
    const key='8-'+(i+1);
    const bar=plotted().find(p=>p.dataset.season===key).querySelector('rect');
    const height=bar.height.baseVal.value;
    check(Math.abs(bar.y.baseVal.value+height-baseline)<0.05,key+' rare rank bar starts at zero');
    check(Math.abs(height/plotHeight*axisMaximum-expected)<0.006,key+' uses the same displayed scale');
  }
  checkChartBounds();
  await chooseRank('2nd Dan');
  checkShare('7-1',null);
  checkShare('7-2',null);
  await chooseRank('1st Dan');
  checkShare('7-1',100);
  checkShare('7-2',null);
  const current=filters.find(input=>input.dataset.key==='8-3');
  current.click();
  await chooseRank('Fujin');
  checkShare('7-4',9.34);
  check(byId('threshold-origin').textContent.includes('T8 S3'),'explains which season supplies the threshold even when hidden');
  current.click();
  check(document.documentElement.scrollWidth <= width && chartDoc.documentElement.scrollWidth <= frame.clientWidth, 'no horizontal page overflow');
  const trend = byId('trend-svg').getBoundingClientRect();
  const geometry={articleOffset:Math.round(frame.getBoundingClientRect().top), chartHeight:Math.round(trend.bottom)};
  check(trend.top >= byId('rows').getBoundingClientRect().bottom && trend.bottom <= innerHeight+1, 'stacked charts fit');
  check(frame.getBoundingClientRect().top + trend.bottom <= innerHeight+1, 'whole chart visible from article top');
  for (const [value, side] of [[slider.min, 0], [slider.max, 100]]) {
    slider.value = value;
    slider.dispatchEvent(new Event('input', {bubbles:true}));
    await nextFrame();
    check(parseFloat(rows()[0].querySelector('.band').style.getPropertyValue('--cut-left')) === side, 'cursor at endpoint');
  }
  // These PC cutoffs are inclusive. The lowest three Dan ranks share one source bucket.
  for (const [percentile, expected] of [[0.03,'Divine Ruler'], [0.04,'Revered Ruler'], [53.2,'Brawler'], [53.49,'Grand Master'], [80.46,'Initiate'], [80.47,'1st–3rd Dan']]) {
    slider.value = Math.round((100-percentile) * Number(slider.max) / 100);
    slider.dispatchEvent(new Event('input', {bubbles:true}));
    await nextFrame();
    const answer=byId('rows').querySelector('[data-key="7-1"] .answer');
    check(answer.getAttribute('aria-label') === expected, 'PC S1 at '+percentile);
    if (expected==='1st–3rd Dan') checkPooledBadges(answer);
  }
  for (const [percentile, expected] of [[0.09,'Tekken God Omega'], [0.10,'Tekken God Prime'], [53.16,'Vanquisher'], [53.17,'Usurper'], [100,'Initiate']]) {
    slider.value = Math.round((100-percentile) * Number(slider.max) / 100);
    slider.dispatchEvent(new Event('input', {bubbles:true}));
    await nextFrame();
    check(byId('rows').querySelector('[data-key="7-4"] .answer').getAttribute('aria-label') === expected, 'PC S4 at '+percentile);
  }
  for (const button of byId('presets').querySelectorAll('button')) {
    button.click();
    await nextFrame();
    const expected=rows().find(r=>r.dataset.key==='8-3').querySelector('.answer').getAttribute('aria-label');
    check(thresholdIcon.dataset.rank===expected,'preset follows current season '+button.textContent);
  }
  for (let mask=0; mask<128; mask++) {
    filters.forEach((el,i) => { if (el.checked !== Boolean(mask & (1<<i))) el.click(); });
    check(rows().length === filters.filter(el => el.checked).length, 'season combination '+mask);
    check(byId('empty').hidden === Boolean(mask), 'empty state '+mask);
    check(histograms().map(h=>h.dataset.season).join()===rows().map(row=>row.dataset.key).join() && byId('histograms').hidden===!mask, 'histograms follow the same seasons and order '+mask);
    if(mask) check(plotted().map(p=>p.dataset.season).sort().join()===rows().map(row=>row.dataset.key).sort().join(),'visible season labels match both charts '+mask);
  }
  await nextFrame();
  current.click();
  await nextFrame();
  const target=byId('rows').querySelector('[data-key="7-4"] .segment[data-rank="Vanquisher"]');
  const bounds=target.getBoundingClientRect(), outer=frame.getBoundingClientRect();
  geometry.clickAt = {x:outer.left+frame.clientLeft+bounds.left+bounds.width/2, y:outer.top+frame.clientTop+bounds.top+bounds.height/2};
  const band=target.closest('.band').getBoundingClientRect();
  geometry.tapRank=rankAt(3,100*(band.right-bounds.left-bounds.width/2)/band.width);
  geometry.lowestRank=rankAt(3,100);
  return geometry;
}

const standaloneFrame = "document.querySelector('iframe.rank-atlas-frame')";
const readerFrame = "document.querySelector('#readerArticle')?.shadowRoot?.querySelector('iframe.rank-atlas-frame')";

async function waitForChart(browser, url, frame, state) {
  const query = `location.href === ${JSON.stringify(url)} &&
    ${frame}?.contentDocument?.documentElement?.dataset.chartState === ${JSON.stringify(state)}`;
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    try {
      if (await browser.evalJs(query)) return;
    } catch (error) {
      // Chrome can discard the current JS context as the public article opens the reader.
      if (!/^Runtime\.evaluate: (?:Inspected target navigated or closed|Execution context was destroyed|Cannot find context with specified id)\.?$/.test(error.message)) throw error;
    }
    await sleep(25);
  }
  throw new Error(`Timed out waiting for chart state "${state}" at ${url} in ${frame}`);
}

async function checkChartRecovery(browser, origin) {
  await browser.send('Network.enable');
  await browser.send('Network.setCacheDisabled',{cacheDisabled:true});
  for(const [index,script] of ['app.js','regional.js','seven-data.js','data.js','distribution.js'].entries()){
    const lang=['ko','en','ja'][index%3];
    await browser.send('Network.setBlockedURLs',{urls:['*/rank-atlas/'+script]});
    // Exercise the common reader as well as the standalone fallback.
    const url=origin+'/'+lang+'/data/rank-atlas/'+(index ? '?standalone=1' : '');
    const frame=index ? standaloneFrame : readerFrame;
    const documents=frame+'.contentDocument';
    await browser.navigate(url,0);
    await waitForChart(browser,url,frame,'error');
    const state=await browser.evalJs(`(()=>{
      const doc=${documents};
      const controls=doc.getElementById('chart-content'), retry=doc.getElementById('chart-retry');
      window.recoveryParent=document;
      return {disabled:controls.disabled,hidden:controls.hidden,retry:!!retry.getClientRects().length,
        message:doc.getElementById('chart-status').textContent.trim(),lang:doc.documentElement.lang};
    })()`);
    assert.ok(state.disabled && state.hidden && state.retry && state.message,script+' failure offers recovery with controls disabled');
    assert.equal(state.lang,lang);
    await browser.send('Network.setBlockedURLs',{urls:[]});
    await browser.evalJs(documents+".getElementById('chart-retry').click()");
    await waitForChart(browser,url,frame,'ready');
    assert.equal(await browser.evalJs(`document===window.recoveryParent &&
      !${documents}.getElementById('chart-content').disabled && !${documents}.getElementById('chart-content').hidden &&
      ${documents}.getElementById('chart-status').hidden && ${documents}.querySelectorAll('#rows .season-row').length===7`),true,
      'retry restores all seven seasons without reloading the reader: '+script);
  }
  console.log('OK chart script failure and in-frame retry: app, regional data, ladders');
}

async function run(output) {
  const source=fs.readFileSync(path.join(output,'rank-atlas','regional.js'),'utf8');
  const samples=JSON.parse(source.split('// BEGIN GENERATED SAMPLES')[1].split('// END GENERATED SAMPLES')[0]);
  const server = createServer(output);
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let browser;
  try {
    const probe = createProbe();
    probe.listen(0, '127.0.0.1');
    await once(probe, 'listening');
    const port = probe.address().port;
    await new Promise(resolve => probe.close(resolve));
    browser = await launch({port, profile: 'dojo-atlas-' + process.pid + '-' + port, webgl: false});
    for (const [width,height] of [[1280,720], [390,844], [320,568]]) {
      await browser.send('Emulation.setDeviceMetricsOverride', {width, height, deviceScaleFactor: 1, mobile: width < 600});
      for (const lang of ['ko', 'en', 'ja']) {
        const url = 'http://127.0.0.1:' + server.address().port + '/' + lang + '/data/rank-atlas/?standalone=1';
        await browser.navigate(url,0);
        await waitForChart(browser,url,standaloneFrame,'ready');
        const geometry = await browser.evalJs('(' + checkAtlas.toString() + ')(' + JSON.stringify(lang) + ',' + width + ',' + JSON.stringify(samples) + ')');
        const documents="document.querySelector('iframe.rank-atlas-frame').contentDocument";
        if(width===320){
          await browser.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
          await browser.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[geometry.clickAt]});
          await browser.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
          await browser.send('Emulation.setTouchEmulationEnabled',{enabled:false});
        }else{
          await browser.send('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',buttons:1,clickCount:1,...geometry.clickAt});
          await browser.send('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',buttons:0,clickCount:1,...geometry.clickAt});
        }
        await browser.evalJs('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
        assert.equal(await browser.evalJs(documents+".getElementById('trend-rank-icon').dataset.rank"),geometry.tapRank,'tapping earlier season anchors the same percentile to T8 S3');
        await browser.evalJs(documents+".getElementById('slider').focus()");
        for(const type of ['keyDown','keyUp']) await browser.send('Input.dispatchKeyEvent',{type,key:'Home',code:'Home',windowsVirtualKeyCode:36});
        await browser.evalJs('new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))');
        assert.equal(await browser.evalJs(documents+".getElementById('slider').value"),'0','Home selects left edge, top 100%');
        assert.equal(await browser.evalJs(documents+".getElementById('trend-rank-icon').dataset.rank"),geometry.lowestRank,'keyboard moves the linked rank to current-season minimum');
        console.log('OK rank atlas ' + lang + ' ' + width + 'px; article offset '+geometry.articleOffset+'px, charts '+geometry.chartHeight+'px');
      }
    }
    assert.deepEqual(browser.errors, [], 'Browser console and network errors');
    await checkChartRecovery(browser, 'http://127.0.0.1:'+server.address().port);
  } finally {
    browser?.close();
    server.closeAllConnections();
    await new Promise(resolve => server.close(resolve));
  }
}

(process.argv[2] ? run(path.resolve(process.argv[2])) : withTestSite(run)).catch(error => { console.error(error); process.exitCode = 1; });
