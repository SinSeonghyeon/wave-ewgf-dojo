/* ---------- Wavu public player profiles ---------- */
const playerViewerViews = new WeakMap();
const VIEWER_PAGE_SIZE = 20;
// After this many consecutive rate-limit pauses, rank checks fail and offer a manual retry.
const VIEWER_LIMIT_PAUSES = 3;
// One replay-feed request at a time, as Wavu asks of API clients. Each request is ~470 KB gzip on Wavu's side.
const VIEWER_WINDOW_CONCURRENCY = 1;
function viewerProfileCharacter(name) {
  const key=viewerFighterKeys.get(viewerNameKey(name));
  return key ? T(key) : name;
}

function mountPlayerViewer(host) {
  if (playerViewerViews.has(host)) { playerViewerViews.get(host).resume(); return; }
  const t=(key,...args)=>T('viewer.'+key,...args), safe=escapeHTML;
  const el=selector=>host.querySelector(selector);
  const validId=viewerValidId, validTime=viewerValidTime, utcDay=viewerUtcDay, containsTime=viewerContainsTime;
  const rankKey=viewerRankKey, sameCharacter=viewerSameCharacter;
  const platformLabel=platform=>['steam','xbox','playstation'].includes(platform)?T('lookup.'+platform):'';
  const format=n=>Number.isFinite(n)?n.toLocaleString(LOCALE[store.lang],{maximumFractionDigits:2}):'—';
  const date=sec=>validTime(sec)?new Date(sec*1000).toLocaleString(LOCALE[store.lang]):'—';
  const signed=n=>Number.isFinite(n)?(n>0?'+':'')+format(n):'—';
  const rate=(wins,count)=>count?new Intl.NumberFormat(LOCALE[store.lang],{style:'percent',maximumFractionDigits:1}).format(wins/count):'—';
  const art=(kind,name,cls)=>{
    const src=name && viewerArtUrl(kind,name);
    return src?`<img class="${cls}" alt="" src="${safe(src)}" decoding="async" ${kind==='face'?'loading="lazy" width="44" height="44"':'fetchpriority="high"'}>`:'';
  };
  // Rank badges are cells of the distribution band's sprite (--rank-sprite, set on the host below), which every profile
  // already loads. An empty label marks a badge shown next to its written name.
  const rankArt=(code,version,label='')=>{
    const index=viewerRankIndex(code,version);
    return index===null?'':`<span class="rank-atlas-icon rank-badge t8 viewer-rank-art" ${label?`role="img" aria-label="${safe(label)}"`:'aria-hidden="true"'} style="--badge-index:${index}"></span>`;
  };
  host.innerHTML=`<div class="viewer-wrap">
    <header class="viewer-hero viewer-start"><div class="viewer-hero-copy"><h1 tabindex="-1"></h1><p></p></div><div class="viewer-art-stage">${art('full','Alisa','viewer-hero-art')}</div></header>
    <p class="viewer-status" id="viewerStatus" role="status"></p><button type="button" class="viewer-retry" hidden></button>
    <ul class="viewer-candidates"></ul><section class="viewer-report" hidden></section></div>`;
  setRankSprite(host,8,ASSET_ROOT+'rank-atlas/');
  const status=el('.viewer-status'), retry=el('.viewer-retry'), candidates=el('.viewer-candidates'), report=el('.viewer-report');
  let profile=null, players=[], phase='', pending=null, lastTask=null;
  const rankQueue=[], activeWindows=new Set(), windowCache=[];
  let resumeRanks=false, limitTimer=null, limitPauses=0;
  let filter='', page=0, lastFailed=false, allCharacters=false;
  // The roster opens most played first on every profile. The choice is not kept on the device.
  let rosterSort='games';
  const distribution=viewerRankDistribution();
  // The season peak only counts replays from the bundled sample's season.
  const sampleSeason=distribution?.season??null;
  const details=new Map();
  const opened=new Set();
  function addMatches(data,before) {
    const prior=profile.matches.length;
    viewerMergeMatches(profile,data,before);
    if (before && profile.matches.length>prior) { filter=''; page=Math.floor(prior/VIEWER_PAGE_SIZE); }
  }
  function rankAnchor(character) { return viewerRankAnchor(profile,character); }
  function newestRankAnchor() { return viewerNewestRankAnchor(profile); }
  function loadNewestRank() {
    const anchor=newestRankAnchor();
    if (anchor) loadDetail(anchor.row,anchor.character,anchor.at);
  }
  function rankLabel(record) {
    const label=viewerRankLabel(record.code,record.version);
    return rankArt(record.code,record.version,label) || safe(label);
  }
  function characterRankHTML(character) {
    const key=rankKey(character), record=profile.ranks.get(key), {at}=rankAnchor(character);
    const state=profile.rankState.get(key);
    const label=record?'<span class="viewer-character-rank-value" title="'+safe(t('rankAsOf',date(record.at)))+'">'+rankLabel(record)+'</span>':'';
    if (!at || record && record.at>=at) return label||'—';
    return label+'<button type="button" data-profile="characterRank" data-character="'+safe(character)+'" '+(state==='loading'?'disabled':'')+'>'+
      safe(t(state==='loading'?'rankLoading':state==='noDetail'?'rankMissing':state?'rankRetry':'rankLookup'))+'</button>';
  }
  function heroRankHTML() {
    const record=profile.peak;
    if (record) return '<span class="viewer-hero-rank viewer-verified" title="'+safe(t('rankAsOf',date(record.at)))+'">'+
      rankArt(record.code,record.version)+'<span><small>'+safe(t('observedPeak'))+' · '+safe(viewerProfileCharacter(record.character))+'</small>'+
      '<strong>'+safe(viewerRankLabel(record.code,record.version))+'</strong></span></span>';
    const anchor=newestRankAnchor();
    if (!anchor) return '';
    const state=profile.rankState.get(rankKey(anchor.character));
    return '<span class="viewer-hero-rank"><button type="button" data-profile="rank" '+(state==='loading'?'disabled':'')+'>'+
      safe(t(state==='loading'?'rankLoading':state==='noDetail'?'rankMissing':state?'rankRetry':'latestRank'))+'</button></span>';
  }
  function refreshRosterOrder() {
    const body=el('.viewer-profile-table tbody');
    if (!profile || !body) return;
    const value=r=>rosterSort==='rank'?(profile.ranks.get(rankKey(r.character))?.value??-1):0;
    const ordered=profile.ratings.slice().sort((a,b)=>value(b)-value(a) || b.games-a.games);
    const nodes=new Map([...body.rows].map(row=>[row.dataset.char,row]));
    const focused=document.activeElement;
    const focusedRow=body.contains(focused) && focused.closest('tr');
    if (!allCharacters && focusedRow && ordered.slice(VIEWER_ROSTER_TOP).some(r=>r.character===focusedRow.dataset.char)) {
      allCharacters=true;
      const toggle=el('[data-profile="roster"]');
      toggle.setAttribute('aria-expanded','true');
      toggle.textContent=t('topFive');
    }
    let place=0;
    ordered.forEach((rating,i)=>{
      const row=nodes.get(rating.character);
      if (!row) return;
      if (!i || value(rating)!==value(ordered[i-1]) || rating.games!==ordered[i-1].games) place=i+1;
      if (body.rows[i]!==row) {
        if (body.moveBefore) body.moveBefore(row,body.rows[i]);
        else body.insertBefore(row,body.rows[i]);
      }
      row.hidden=i>=VIEWER_ROSTER_TOP && !allCharacters;
      row.querySelector('.viewer-roster-place').textContent=place;
    });
    if (focusedRow && document.activeElement!==focused) focused.focus({preventScroll:true});
  }
  function recent30HTML(rows) {
    const sample=rows.slice(0,30), counts=viewerOutcomeCounts(sample);
    const known=sample.length-counts.unknown;
    return `<div class="viewer-recent30" data-sample="${sample.length}" data-known="${known}" data-win="${counts.win}" data-loss="${counts.loss}" data-draw="${counts.draw}" data-unknown="${counts.unknown}">
      <div><span>${safe(t('recentRate',format(sample.length)))}</span><strong class="viewer-recent30-rate">${safe(rate(counts.win,known))}</strong></div>
      <small>${safe(t('recordBreakdown',counts.win,counts.loss,counts.draw,counts.unknown))}</small></div>`;
  }
  function distributionHTML() {
    if (!distribution) return ''; // only pages built by assemble() carry the season sample
    const {season,date:sampleDate,total,rows}=distribution;
    const percentFormat=new Intl.NumberFormat(LOCALE[store.lang],{style:'percent',maximumFractionDigits:2});
    const percent=n=>percentFormat.format(n/100);
    const entries=rows.map(r=>`<tr data-rank-row="${r.code}"><th scope="row">${safe(t('rankName',r.code))}</th><td>${format(r.count)}</td><td>${percent(r.share)}</td><td>${percent(r.top)}</td></tr>`).join('');
    return `<section class="viewer-distribution" aria-labelledby="viewerDistributionTitle">
      <header><div class="viewer-distribution-heading"><h3 id="viewerDistributionTitle">${safe(t('distributionTitle',season))}</h3>
        <a class="viewer-atlas-link" data-page="data/rank-atlas/" href="${safe(ASSET_ROOT+store.lang+'/data/rank-atlas/')}">${safe(t('openRankAtlas'))} <span aria-hidden="true">→</span></a>
        <p class="viewer-distribution-source">${safe(t('distributionSource',sampleDate,format(total)))}</p></div>
        <div class="viewer-distribution-result"><span class="viewer-distribution-badge" aria-hidden="true"></span><p class="viewer-distribution-peak" role="status"></p></div></header>
      <div class="viewer-distribution-chart" aria-hidden="true"><div class="viewer-distribution-marker" hidden><span></span></div></div>
      <div class="viewer-distribution-labels" aria-hidden="true">${[rows[0],rows.at(-1)].map(r=>'<span>'+safe(t('rankName',r.code))+'</span>').join('')}</div>
      <details class="viewer-distribution-data" ${opened.has('distribution')?'open':''}><summary>${safe(t('distributionValues'))}</summary>
        <p>${safe(t('distributionMethod'))}</p><div class="viewer-scroll" tabindex="0" role="region" aria-label="${safe(t('distributionValues'))}"><table class="viewer-distribution-table"><thead><tr>${['gameRank','distributionAccounts','distributionShare','distributionAbove'].map(k=>'<th scope="col">'+safe(t(k))+'</th>').join('')}</tr></thead><tbody>${entries}</tbody></table></div></details></section>`;
  }
  let atlasBand;
  function paintDistribution() {
    const section=el('.viewer-distribution');
    if (!section || !distribution) return;
    const chart=section.querySelector('.viewer-distribution-chart');
    const spriteRoot=ASSET_ROOT+'rank-atlas/';
    if (atlasBand?.band.parentElement!==chart) {
      const ranks=distribution.rows.map(r=>({level:r.code,name:t('rankName',r.code),color:r.color,
        lo:r.top-r.share,hi:r.top,share:r.share})).reverse();
      atlasBand=createRankBand(8,ranks,r=>r.name+' · '+format(r.share)+'%',spriteRoot);
      chart.prepend(atlasBand.band);
    }
    const peak=profile.seasonPeak;
    const bucket=peak && distribution.rows.find(r=>r.code===peak.value);
    const code=bucket?String(bucket.code):'';
    if (section.dataset.marked===code) return;
    section.dataset.marked=code;
    for (const previous of section.querySelectorAll('[data-player]')) previous.removeAttribute('data-player');
    const marker=section.querySelector('.viewer-distribution-marker');
    marker.hidden=!bucket;
    const badge=section.querySelector('.viewer-distribution-badge');
    if (bucket) {
      const rank=[...atlasBand.segments.keys()].find(r=>r.level===bucket.code);
      const percentile=bucket.top-bucket.share/2, midpoint=100-percentile;
      atlasBand.select(rank,percentile);
      badge.replaceChildren(rankArtwork(8,rank,spriteRoot));
      marker.style.left=midpoint+'%';
      marker.style.setProperty('--label-shift',-midpoint+'%');
      marker.firstElementChild.textContent=t('rankName',bucket.code);
      section.querySelector(`[data-rank-code="${code}"]`).dataset.player='true';
      section.querySelector(`[data-rank-row="${code}"]`).classList.add('viewer-distribution-selected');
    } else { atlasBand.select(null,null); badge.replaceChildren(); }
    for (const row of section.querySelectorAll('.viewer-distribution-selected')) {
      if (row.dataset.rankRow!==code) row.classList.remove('viewer-distribution-selected');
    }
    const label=bucket && t('rankName',bucket.code);
    // Name the sample's season: the bundled sample can lag behind a newly started season.
    const season=distribution.season;
    section.querySelector('.viewer-distribution-peak').textContent=!bucket?t('distributionNoPeak',season):
      bucket.top===0?t('distributionZero',season,label):t('distributionPeak',season,label,format(bucket.top)+'%');
  }
  function globalStatsHTML() {
    const rows=profile.matches, counts=viewerOutcomeCounts(rows), longest=viewerLongestWinStreak(rows);
    const metrics=[['matches','matches',format(rows.length)],['rate','rate',rate(counts.win,rows.length-counts.unknown)],
      ['win','win',format(counts.win)],['loss','loss',format(counts.loss)],['draw','draw',format(counts.draw)],
      ['unknown','unknown',format(counts.unknown)],['streak','longestStreak',rows.length?format(longest):'—']];
    return `<section class="viewer-global-stats"><h3>${safe(t('globalStats'))}</h3>
      <dl class="viewer-global-values">${metrics.map(([key,label,value])=>`<div><dt>${safe(t(label))}</dt><dd data-stat="${key}">${safe(value)}</dd></div>`).join('')}</dl><p>${safe(t('globalScope'))}</p></section>`;
  }
  function powerBodyHTML() {
    const all=[...(profile.powerDays||[])].sort(([a],[b])=>a.localeCompare(b));
    if (!all.length) {
      const loading=[...(profile.powerRequests?.values()||[])].includes('loading');
      return '<p class="viewer-power-empty" role="status">'+safe(t(loading?'powerLoading':'powerEmpty'))+'</p>';
    }
    const last=all.at(-1)[0], period=Number(profile.powerRange)||0;
    const cutoff=Date.parse(last)-(period-1)*86400000;
    const entries=period?all.filter(([day])=>Date.parse(day)>=cutoff):all;
    const first=entries[0][0], values=entries.map(([,v])=>v.power), max=Math.max(...values);
    const min=Math.min(...values), span=Date.parse(last)-Date.parse(first);
    const coords=entries.map(([day,v])=>({
      day,power:v.power,x:span?4+192*(Date.parse(day)-Date.parse(first))/span:100,
      y:max===min?31:56-51*(v.power-min)/(max-min)
    }));
    const latest=values.at(-1);
    return `<strong class="viewer-power-latest">${format(latest)}</strong><small>${safe(t('powerAsOf',last))}</small>
      <dl class="viewer-power-summary"><div><dt>${safe(t('powerPeak'))}</dt><dd class="viewer-power-peak">${format(max)}</dd></div>${entries.length>1?`<div><dt>${safe(t('powerChange'))}</dt><dd class="viewer-power-change">${signed(latest-values[0])}</dd></div>`:''}</dl>
      <svg class="viewer-power-chart" viewBox="0 0 200 62" aria-hidden="true">
        <path d="M3 56H197"/>${coords.length>1?`<polyline points="${coords.map(p=>p.x+','+p.y).join(' ')}"/>`:''}
        ${coords.map(p=>`<circle cx="${p.x}" cy="${p.y}" r="2.4"><title>${p.day} UTC · ${format(p.power)}</title></circle>`).join('')}</svg>
      <div class="viewer-power-dates"><span>${first}</span>${first!==last?'<span>'+last+'</span>':''}</div>
      <details class="viewer-power-values" ${opened.has('power')?'open':''}><summary>${safe(t('powerDays',format(entries.length)))}</summary><dl>
        ${entries.slice().reverse().map(([day,v])=>`<div data-power-day="${day}" data-power="${v.power}"><dt>${day}</dt><dd>${format(v.power)}</dd></div>`).join('')}</dl></details>`;
  }
  function paintPower() {
    const target=el('.viewer-power-body');
    if (!target || !profile) return;
    const next=powerBodyHTML();
    if (target._content!==next) {
      const focus=target.contains(document.activeElement);
      target.innerHTML=next; target._content=next;
      const values=target.querySelector('.viewer-power-values');
      if (values) values.ontoggle=()=>{ if (values.isConnected) { if (values.open) opened.add('power'); else opened.delete('power'); } };
      if (focus) values?.querySelector('summary')?.focus({preventScroll:true});
    }
    const more=el('[data-profile="morePower"]');
    const available=canLoadPowerDays();
    if (!available && document.activeElement===more) el('.viewer-power h3').focus({preventScroll:true});
    more.hidden=!available;
  }
  function activityHTML() {
    const dayMs=86400000, today=Math.floor(Date.now()/dayMs), first=today-89;
    const days=viewerActivityDays(profile.matches,today,90);
    const cells=[],startDate=utcDay(first*86400),endDate=utcDay(today*86400);
    const selected=profile.activityDay && profile.activityDay>=startDate && profile.activityDay<=endDate?profile.activityDay:utcDay((days.size?Math.max(...days.keys()):today)*86400);
    const offset=(new Date(first*dayMs).getUTCDay()+6)%7;
    let selectedText='',selectedData='';
    const matches=[...days.values()].reduce((sum,d)=>sum+d.count,0);
    for (let day=first; day<=today; day++) {
      const key=utcDay(day*86400), counts=days.get(day) || {...viewerOutcomeCounts(),count:0}, n=counts.count;
      const wr=rate(counts.win,n-counts.unknown);
      const label=n?[t('activityCount',key,format(n)),t('recordBreakdown',counts.win,counts.loss,counts.draw,counts.unknown),t('rate')+' '+wr].join(' · '):t('activityMissing',key);
      const data=`data-win="${counts.win}" data-loss="${counts.loss}" data-draw="${counts.draw}" data-unknown="${counts.unknown}" data-rate="${safe(wr)}"`;
      if (selected===key) { selectedText=label; selectedData=data; }
      cells.push(`<button type="button" data-day="${key}" data-count="${n}" ${data} data-intensity="${n>=15?3:n>=5?2:n?1:0}" tabindex="${selected===key?0:-1}" aria-pressed="${selected===key}" aria-label="${safe(label)}" title="${safe(label)}"></button>`);
    }
    return `<section class="viewer-activity"><h3>${safe(t('recentActivity'))}</h3><p>${safe(t('activityScope'))}</p>
      <strong class="viewer-activity-summary" data-days="${days.size}" data-matches="${matches}">${safe(t('activitySummary',format(days.size),format(matches)))}</strong>
      <div class="viewer-activity-scroll"><div class="viewer-activity-grid" role="group" aria-label="${safe(t('recentActivity'))}">${'<i aria-hidden="true"></i>'.repeat(offset)}${cells.join('')}</div></div>
      <div class="viewer-activity-dates"><span>${startDate}</span><span>${endDate}</span></div>
      <output class="viewer-activity-day" ${selectedData}>${safe(selectedText)}</output></section>`;
  }
  function selectActivityDay(button) {
    const grid=button.parentElement, previous=grid.querySelector('[aria-pressed="true"]');
    if (previous) { previous.tabIndex=-1; previous.setAttribute('aria-pressed','false'); }
    profile.activityDay=button.dataset.day;
    button.tabIndex=0; button.setAttribute('aria-pressed','true');
    const output=el('.viewer-activity-day');
    for (const key of ['win','loss','draw','unknown','rate']) output.dataset[key]=button.dataset[key];
    output.textContent=button.getAttribute('aria-label');
    button.focus({preventScroll:true});
  }
  function statsHTML() {
    return `<div class="viewer-dojo-stats">${globalStatsHTML()}<section class="viewer-power"><header><h3 tabindex="-1">${safe(t('powerTitle'))}</h3><label class="viewer-sort-label">${safe(t('powerRange'))}<select class="viewer-power-range">${['all','7','30','90'].map(n=>`<option value="${n}" ${(profile.powerRange||'all')===n?'selected':''}>${safe(n==='all'?t('all'):t('rangeDays',n))}</option>`).join('')}</select></label></header><p>${safe(t('powerScope'))}</p><div class="viewer-power-body"></div><button type="button" data-profile="morePower" hidden>${safe(t('powerMore'))}</button></section>${activityHTML()}</div>`;
  }
  function profileHTML() {
    const rows=profile.ratings;
    const total=rows.reduce((sum,r)=>sum+r.games,0);
    const best=rows.filter(r=>r.games>0 && r.games===rows[0].games).map(r=>viewerProfileCharacter(r.character)).join(', ')||'—';
    const metrics=[['profileTotal','total',rows.length?format(total):'—'],['profileCount','count',format(rows.length)],['profileMost','most',best]];
    const featured=filter || rows[0]?.character || profile.matches[0]?.mine.character || '';
    const selectedRating=filter && rows.find(r=>sameCharacter(r.character,filter));
    const selectedRank=filter && profile.ranks.get(rankKey(filter));
    const fullArt=art('full',featured,'viewer-hero-art');
    const byCharacter=viewerGroupOutcomes(profile.matches,row=>rankKey(row.mine.character));
    const body=rows.map(r=>{
      const c=byCharacter.get(rankKey(r.character)) || viewerOutcomeCounts();
      const known=c.win+c.loss+c.draw, sample=known+c.unknown, wr=rate(c.win,known);
      return `<tr data-char="${safe(r.character)}"><th scope="row"><button type="button" data-profile="character" data-character="${safe(r.character)}" aria-pressed="${sameCharacter(filter,r.character)}"><span class="viewer-roster-place"></span>${art('face',r.character,'viewer-face')}<span>${safe(viewerProfileCharacter(r.character))}</span></button></th>
        <td class="viewer-character-rank">${characterRankHTML(r.character)}</td><td data-games="${r.games}">${safe(format(r.games))}</td>
        <td data-char-winrate="${safe(wr)}" data-known="${known}" data-sample="${sample}" title="${safe(t('recordBreakdown',c.win,c.loss,c.draw,c.unknown))}">${safe(wr)}<small>${safe(t('rateSample',format(known)))}</small></td>
        <td data-rating="${safe(r.rating??'')}">${safe(format(r.rating))}</td></tr>`;
    }).join('');
    return `<header class="viewer-identity viewer-hero"><div class="viewer-hero-copy">
      <div class="viewer-name-row"><h2>${safe(profile.name)}</h2>${heroRankHTML()}</div><small class="viewer-identifiers">${safe([profile.id,platformLabel(profile.platform)].filter(Boolean).join(' · '))}</small>
      ${recent30HTML(profile.matches)}
      <dl class="viewer-profile-metrics">${metrics.map(([key,k,v])=>`<div><dt>${safe(t(key))}</dt><dd class="viewer-profile-${k}">${safe(v)}</dd></div>`).join('')}</dl>
      <nav class="viewer-sources" aria-label="${safe(t('profileSources'))}"><a class="viewer-compare" href="https://ewgf.gg/player/${profile.id}" target="_blank" rel="noopener noreferrer">${safe(t('compare'))}</a>
      <a class="viewer-full-profile" href="https://wank.wavu.wiki/player/${profile.id}" target="_blank" rel="noopener noreferrer">${safe(t('fullProfile'))}</a></nav></div>
      ${featured?`<div class="viewer-art-stage">${fullArt}<span class="viewer-featured-name">${safe(viewerProfileCharacter(featured))}</span></div>`:''}</header>
      ${distributionHTML()}
      <section class="viewer-profile"><header><h3>${safe(t('profileTitle'))}</h3>${rows.length?`<label class="viewer-sort-label">${safe(t('sortBy'))} <select class="viewer-roster-sort"><option value="games" ${rosterSort==='games'?'selected':''}>${safe(t('gamesFirst'))}</option><option value="rank" ${rosterSort==='rank'?'selected':''}>${safe(t('rankFirst'))}</option></select></label>`:''}</header>
      <details class="viewer-rank-guide" ${opened.has('rankGuide')?'open':''}><summary>${safe(t('whyRanks'))}</summary><p>${safe(t('rankGuide'))}</p></details>
      ${rows.length ? `<div class="viewer-scroll viewer-profile-scroll" tabindex="0" role="region" aria-label="${safe(t('profileTable'))}"><table class="viewer-profile-table"><caption>${safe(t('profileTable'))}</caption><thead><tr>${['character','gameRank','games','rate','rating'].map(k=>'<th scope="col">'+safe(t(k))+'</th>').join('')}</tr></thead><tbody>${body}</tbody></table></div><p class="viewer-char-scope viewer-note">${safe(t('replayRankScope'))} ${safe(t('charRateScope',format(profile.matches.length)))}</p>` : '<p>'+safe(t('profileEmpty'))+'</p>'}
      ${selectedRating?`<p class="viewer-note">${safe(viewerProfileCharacter(selectedRating.character))} · ${safe(t('lastSeen'))} ${safe(date(selectedRating.lastSeen))} · ${safe(t('deviation'))} ${safe(format(selectedRating.deviation))}. ${safe(t('deviationHelp'))}<span class="viewer-selected-rank-time">${selectedRank?' '+safe(t('rankAsOf',date(selectedRank.at))):''}</span></p>`:''}
      ${rows.length>VIEWER_ROSTER_TOP?`<button data-profile="roster" type="button" aria-expanded="${allCharacters}">${safe(t(allCharacters?'topFive':'allCharacters',rows.length))}</button>`:''}</section>`;
  }
  function apiHTML(row) {
    const info=details.get(row.key);
    if (info?.raw) {
      const d=info.raw;
      return `<div class="viewer-api"><dl class="viewer-facts">${[1,2].map(n=>`<div><dt>${safe(t('side',n,d['p'+n+'_name']))}</dt><dd>${rankArt(d['p'+n+'_rank'],d.game_version)}${safe(viewerRankLabel(d['p'+n+'_rank'],d.game_version))}</dd></div>`).join('')}
        <div><dt>${safe(t('stage'))}</dt><dd>${safe(viewerStageLabel(d.stage_id))}</dd></div><div><dt>${safe(t('version'))}</dt><dd>${safe(viewerVersionLabel(d.game_version))}</dd></div></dl></div>`;
    }
    return `<div class="viewer-api"><button type="button" data-history="details" ${info?.state==='loading'?'disabled':''}>${safe(t(info?'detailRetry':'detailLoad'))}</button>
      <span role="status">${info?safe(t(info.state)):''}</span></div>`;
  }
  function matchHTML(row,index) {
    const member=(p,role)=>`<section>${art('face',p.character,'viewer-face')}<h4>${safe(t(role))}</h4><strong>${safe(p.name)}</strong><small>${safe(p.id)}</small>
      <p>${safe(viewerProfileCharacter(p.character))}</p><p>${safe(t('rating'))} ${safe(format(p.rating))} · ${safe(t('change'))} ${safe(signed(p.change))}</p></section>`;
    return `<details class="viewer-match" data-index="${index}" ${opened.has(row.key)?'open':''}><summary>
      <span class="viewer-outcome" data-outcome="${row.outcome}">${safe(t(row.outcome))}</span>
      <span class="viewer-match-fighters"><span class="viewer-match-faces">${art('face',row.mine.character,'viewer-face')}${art('face',row.other.character,'viewer-face')}</span>
        <span><strong>${safe(row.other.name)}</strong><small>${safe(viewerProfileCharacter(row.mine.character))} · ${safe(viewerProfileCharacter(row.other.character))}</small></span></span>
      <span class="viewer-score">${row.won??'—'} – ${row.lost??'—'}</span><time>${safe(date(row.at))}</time></summary>
      <div class="viewer-detail"><div class="viewer-sides">${member(row.mine,'me')}${member(row.other,'opponent')}</div>${apiHTML(row)}</div></details>`;
  }
  let visibleRows=[];
  function resultsHTML() {
    const all=profile.matches;
    const rows=filter?all.filter(row=>sameCharacter(row.mine.character,filter)):all;
    // One option per character. Prefer the rating card's spelling, which the roster buttons use.
    const names=new Map();
    for (const c of [...profile.ratings.map(r=>r.character),...all.map(row=>row.mine.character)])
      if (!names.has(rankKey(c))) names.set(rankKey(c),c);
    const chars=[...names.values()].sort();
    const counts=viewerOutcomeCounts(rows), groups=viewerGroupOutcomes(rows,row=>row.other.character);
    const metrics=[['matches',format(rows.length)],['win',format(counts.win)],['loss',format(counts.loss)],['draw',format(counts.draw)],['rate',rate(counts.win,rows.length-counts.unknown)]];
    const pageCount=Math.ceil(rows.length/VIEWER_PAGE_SIZE);
    page=Math.max(0,Math.min(page,pageCount-1));
    visibleRows=rows.slice(page*VIEWER_PAGE_SIZE,(page+1)*VIEWER_PAGE_SIZE);
    return `<section class="viewer-history"><h3>${safe(t('history'))}</h3><p class="viewer-note">${safe(t('historyScope',all.length))}</p>
      ${chars.length?`<label>${safe(t('myCharacter'))} <select class="viewer-character-filter"><option value="">${safe(t('all'))}</option>${chars.map(c=>`<option value="${safe(c)}" ${sameCharacter(filter,c)?'selected':''}>${safe(viewerProfileCharacter(c))}</option>`).join('')}</select></label>`:''}
      <dl class="viewer-metrics">${metrics.map(([key,v])=>`<div><dt>${safe(t(key))}</dt><dd>${safe(v)}</dd></div>`).join('')}</dl>
      ${rows.length?`<div class="viewer-result-bar" aria-hidden="true">${['win','loss','draw','unknown'].filter(k=>counts[k]).map(k=>`<i data-outcome="${k}" style="flex-grow:${counts[k]}"></i>`).join('')}</div>`:''}
      ${counts.unknown?'<p class="viewer-note">'+safe(t('unknownCount',counts.unknown))+'</p>':''}
      ${groups.size?`<details class="viewer-matchups" ${opened.has('matchups')?'open':''}><summary>${safe(t('matchups'))}</summary><div class="viewer-scroll"><table><thead><tr>${['character','matches','win','loss','draw','rate'].map(k=>'<th scope="col">'+safe(t(k))+'</th>').join('')}</tr></thead><tbody>${[...groups.entries()].sort((a,b)=>b[1].count-a[1].count).map(([k,g])=>`<tr><th scope="row"><span class="viewer-matchup-character">${art('face',k,'viewer-face')}${safe(viewerProfileCharacter(k))}</span></th><td>${g.count}</td><td>${g.win}</td><td>${g.loss}</td><td>${g.draw}</td><td>${safe(rate(g.win,g.count-g.unknown))}</td></tr>`).join('')}</tbody></table></div></details>`:''}
      ${visibleRows.length?visibleRows.map(matchHTML).join(''):'<p>'+safe(t('noGames'))+'</p>'}
      <div class="viewer-pager">${pageCount>1?`<button type="button" data-history="prev" ${page?'':'disabled'}>${safe(t('previousPage'))}</button><span>${page+1} / ${pageCount}</span><button type="button" data-history="next" ${page+1<pageCount?'':'disabled'}>${safe(t('nextPage'))}</button>`:''}
      ${profile.nextBefore?`<button type="button" data-profile="older" ${pending?'disabled':''}>${safe(t('older'))}</button>`:''}
      ${lastFailed && lastTask?.before?`<a class="viewer-older-source" href="https://wank.wavu.wiki/player/${profile.id}?before=${lastTask.before}" target="_blank" rel="noopener noreferrer">${safe(t('olderSource'))}</a>`:''}</div></section>`;
  }
  function renderReport() {
    report.hidden=!profile;
    if (!profile) { report.replaceChildren(); return; }
    report.innerHTML=profileHTML()+resultsHTML()+statsHTML();
    paintPower();
    paintDistribution();
    const dist=el('.viewer-distribution-data');
    if (dist) dist.ontoggle=()=>{ if (dist.isConnected) { if (dist.open) opened.add('distribution'); else opened.delete('distribution'); } };
    refreshRosterOrder();
    const guide=el('.viewer-rank-guide');
    guide.ontoggle=()=>{ if (guide.isConnected) { if (guide.open) opened.add('rankGuide'); else opened.delete('rankGuide'); } };
    for (const d of report.querySelectorAll('.viewer-match, .viewer-matchups')) {
      const key=d.classList.contains('viewer-matchups')?'matchups':visibleRows[Number(d.dataset.index)].key;
      d.ontoggle=()=>{ if (d.isConnected) { if (d.open) opened.add(key); else opened.delete(key); } };
    }
  }
  function render() {
    el('.viewer-start').hidden=!!profile || !!players.length || !!phase;
    el('h1').textContent=t('title'); el('.viewer-start p').textContent=t('intro');
    retry.textContent=t('retry'); retry.hidden=!lastFailed;
    status.textContent=phase?t(phase):'';
    candidates.replaceChildren();
    for (const p of players) {
      const li=document.createElement('li'), button=document.createElement('button');
      button.type='button'; button.dataset.id=p.id;
      const name=document.createElement('strong'), id=document.createElement('small');
      name.textContent=p.name; id.textContent=[p.id,platformLabel(p.platform)].filter(Boolean).join(' · ');
      button.append(name,id); li.append(button); candidates.append(li);
    }
    renderReport();
  }
  function stopWindows() {
    for (const job of [...activeWindows,...rankQueue]) {
      job.ctrl?.abort();
      for (const target of job.targets) {
        if (profile?.powerRequests.get(target.at)==='loading') profile.powerRequests.delete(target.at);
        if (target.row && details.get(target.row.key)?.state==='loading') details.delete(target.row.key);
        if (profile?.rankState.get(target.key)==='loading') profile.rankState.delete(target.key);
      }
    }
    activeWindows.clear(); rankQueue.length=0;
    clearTimeout(limitTimer); limitTimer=null; limitPauses=0;
  }
  function cancelPending() {
    pending?.abort(); pending=null;
    flushStore();
    if (activeWindows.size || rankQueue.length) resumeRanks=true;
    stopWindows();
    if (phase==='loading') phase='';
    render();
  }
  function resume() {
    if (profile && resumeRanks) scheduleRanks(profile.allRanks);
    resumeRanks=false;
    render();
  }
  async function json(path,ctrl) {
    const base=PREVIEW_STATS?'':BOARD_URL;
    if (!base && !PREVIEW_STATS) throw Error('network');
    const timer=setTimeout(()=>ctrl.abort(),15000);
    try {
      const r=await fetch(base+path,{signal:ctrl.signal,credentials:'omit',referrerPolicy:'no-referrer'});
      // 503 means the Worker is backing off after Wavu asked it to slow down.
      if (!r.ok) throw Error(({400:'badPlayer',404:'absent',429:'limit',503:'limit',504:'timeout'})[r.status]||'network');
      return await r.json();
    } finally { clearTimeout(timer); }
  }
  async function load(task) {
    if (pending && lastTask?.id===task.id && lastTask?.q===task.q && lastTask?.before===task.before) return;
    pending?.abort();
    if (!task.before) { flushStore(); stopWindows(); resumeRanks=false; }
    const ctrl=pending=new AbortController();
    // Rendering replaces the "older matches" button. Bring keyboard focus back to the new rows.
    const keepFocus=!!task.before && report.contains(document.activeElement);
    let firstNew=-1;
    lastTask=task; lastFailed=false; phase='loading';
    if (!task.before) { profile=null; players=[]; filter=''; page=0; allCharacters=false; rosterSort='games'; opened.clear(); details.clear(); }
    render();
    try {
      if (task.q) {
        const data=await json('/players/search?'+new URLSearchParams({q:task.q}),ctrl);
        if (pending!==ctrl) return;
        if (!Array.isArray(data.players) || !data.players.every(p=>validId(p?.id)&&typeof p.name==='string')) throw Error('network');
        players=[...new Map(data.players.map(p=>[p.id,p])).values()];
        if (players.length===1) return load({id:players[0].id});
        phase=players.length?'choose':'noPlayers';
      } else {
        const params=new URLSearchParams({id:task.id});
        if (task.before) params.set('before',String(task.before));
        const data=await json('/players/profile?'+params,ctrl);
        if (pending!==ctrl) return;
        viewerCheckProfile(data,task.id);
        if (!task.before) {
          profile=viewerNewProfile(data);
          // Fill the new profile with what this device already confirmed.
          viewerRestoreProfile(profile,readStore()[profile.id],sampleSeason);
        }
        const prior=profile.matches.length;
        addMatches(data,task.before);
        if (task.before && profile.matches.length>prior) firstNew=prior%VIEWER_PAGE_SIZE;
        phase='';
        if (!task.before) { scheduleRanks(); rememberViewerProfile(profile.id); }
      }
    } catch (err) {
      if (pending!==ctrl) return;
      phase=ctrl.signal.aborted?'timeout':['absent','limit','timeout','badPlayer'].includes(err.message)?err.message:'network';
      lastFailed=phase!=='absent' && phase!=='badPlayer';
    } finally {
      if (pending===ctrl) {
        pending=null; render();
        if (keepFocus) (report.querySelector(`.viewer-match[data-index="${firstNew}"] summary`) ||
          report.querySelector('[data-profile="older"]') || report.querySelector('.viewer-pager button:not([disabled])'))?.focus({preventScroll:true});
      }
    }
  }
  function applyWindow(replays) {
    const {changedScore,raws}=viewerApplyReplays(profile,replays,sampleSeason);
    for (const [key,raw] of raws) details.set(key,{raw});
    return changedScore;
  }
  function needsPower(row) {
    return !(profile.powerDays.get(utcDay(row.at))?.at>=row.at);
  }
  function readStore() {
    try {
      const data=JSON.parse(localStorage.getItem(VIEWER_STORE_KEY));
      return data && typeof data==='object' && !Array.isArray(data) ? data : {};
    } catch { return {}; }
  }
  let unsaved=false;
  // Write once the rank queue drains or the view changes, keeping the most recently opened players.
  function flushStore() {
    if (!unsaved || !profile) return;
    unsaved=false;
    const saved=readStore();
    saved[profile.id]=viewerStoreEntry(profile,Date.now());
    try { localStorage.setItem(VIEWER_STORE_KEY,JSON.stringify(viewerPruneStore(saved))); } catch {}
  }
  function canLoadPowerDays() {
    return profile.powerAnchors.some(row=>needsPower(row) &&
      (!profile.powerRequests.has(row.at) || profile.powerRequests.get(row.at)==='error'));
  }
  function queuePowerDays(more) {
    const anchors=more?profile.powerAnchors:profile.powerAnchors.slice(0,7);
    const fresh=anchors.filter(row=>needsPower(row) && !profile.powerRequests.has(row.at));
    const retries=more?anchors.filter(row=>needsPower(row) && profile.powerRequests.get(row.at)==='error'):[];
    for (const row of [...fresh,...retries].slice(0,7)) {
      profile.powerRequests.set(row.at,'loading');
      queueWindow(row,row.mine.character,row.at,false);
    }
  }

  function queueWindow(row,character,at,manual) {
    if (!validTime(at)) return;
    const key=rankKey(character), tracksRank=at===rankAnchor(character).at;
    const target={row,character,key,at,tracksRank};
    let job=[...activeWindows,...rankQueue].find(j=>containsTime(j.before,at));
    if (!job) {
      job={owner:profile,before:at,targets:[],retry:false};
      if (manual) rankQueue.unshift(job); else rankQueue.push(job);
    } else if (manual && rankQueue.includes(job)) {
      rankQueue.splice(rankQueue.indexOf(job),1); rankQueue.unshift(job);
    }
    if (job.targets.some(t=>t.at===at && t.key===key && t.row===row)) return;
    if (manual && (profile.rankState.get(key)==='noDetail' || details.get(row?.key)?.state==='noDetail')) job.retry=true;
    job.targets.push(target);
    if (tracksRank) profile.rankState.set(key,'loading');
    if (row && !details.get(row.key)?.raw) details.set(row.key,{state:'loading'});
  }

  // A new profile checks only some characters (viewerRankTargets) and its first seven power dates. `all` queues the rest.
  function scheduleRanks(all=false) {
    const targets=viewerRankTargets(profile,all).map(character=>({character,...rankAnchor(character)})).sort((a,b)=>b.at-a.at);
    for (const target of targets) {
      const key=rankKey(target.character);
      if (profile.rankState.has(key) || profile.ranks.get(key)?.at>=target.at) continue;
      // Already looked up on this device without a rank: offer a manual retry instead of asking Wavu again.
      if (profile.rankChecked.get(key)>=target.at) profile.rankState.set(key,'noDetail');
      else queueWindow(target.row,target.character,target.at,false);
    }
    queuePowerDays(false);
    pumpWindows();
  }
  // Rank order and the full roster need every character's rank: queue the remaining ones, once per profile. Ranks stored
  // on this device or already checked are skipped as usual; rows keep their own "look up rank" button for retries.
  function queueAllRanks() {
    if (!profile || profile.allRanks) return;
    profile.allRanks=true;
    scheduleRanks(true);
    paintRanks();
  }

  function markWindow(job,state) {
    // 'noDetail' is a completed lookup: remember that this anchor was checked even if it held no rank.
    if (state==='noDetail') unsaved=true;
    for (const {row,key,at,tracksRank} of job.targets) {
      if (profile.powerRequests.get(at)==='loading')
        profile.powerRequests.set(at,state==='noDetail'?'done':'error');
      if (tracksRank && state==='noDetail' && !(profile.rankChecked.get(key)>=at)) profile.rankChecked.set(key,at);
      if (tracksRank) profile.rankState.set(key,profile.ranks.get(key)?.at>=at?'ok':state);
      if (row && !details.get(row.key)?.raw) details.set(row.key,{state});
    }
  }

  function paintRanks() {
    paintDistribution();
    paintPower();
    const badge=report.querySelector('.viewer-hero-rank');
    if (badge) {
      const focused=badge.contains(document.activeElement);
      badge.outerHTML=heroRankHTML();
      if (focused) {
        const name=report.querySelector('.viewer-name-row h2');
        if (name) { name.tabIndex=-1; name.focus({preventScroll:true}); }
      }
    }
    for (const row of report.querySelectorAll('tr[data-char]')) {
      const cell=row.querySelector('.viewer-character-rank');
      const content=characterRankHTML(row.dataset.char);
      if (cell && cell._rankHTML!==content) {
        const focused=cell.contains(document.activeElement);
        cell.innerHTML=content; cell._rankHTML=content;
        if (focused) row.querySelector('[data-profile="character"]')?.focus({preventScroll:true});
      }
    }
    refreshRosterOrder();
    const selected=report.querySelector('.viewer-selected-rank-time');
    const rank=filter && profile.ranks.get(rankKey(filter));
    if (selected) selected.textContent=rank?' '+t('rankAsOf',date(rank.at)):'';
    for (const match of report.querySelectorAll('.viewer-match')) {
      const row=visibleRows[Number(match.dataset.index)], box=match.querySelector('.viewer-api');
      if (row && box && !box.querySelector('.viewer-facts') && details.has(row.key)) {
        const focused=box.contains(document.activeElement);
        box.outerHTML=apiHTML(row);
        if (focused) match.querySelector('summary')?.focus({preventScroll:true});
      }
    }
  }

  // What a held score repaint waits for: a focused <select> in the report, or 'press'.
  let repaintHold=null;
  function repaintScores() {
    const focused=document.activeElement, shown=profile;
    // Rebuilding the report would close an open dropdown. Paint ranks in place now and the scores once the <select> loses
    // focus. A detached <select> means the report was rebuilt meanwhile, scores included.
    if (focused?.localName==='select' && report.contains(focused)) {
      paintRanks();
      if (repaintHold===focused) return;
      repaintHold=focused;
      focused.addEventListener('focusout',()=>setTimeout(()=>{
        if (repaintHold!==focused) return;
        repaintHold=null;
        if (profile===shown && focused.isConnected) repaintScores();
      }),{once:true});
      return;
    }
    // A press in the report (often the one that moved focus off a <select>) would lose its click to a rebuilt element.
    if (report.querySelector(':active')) {
      if (repaintHold==='press') return;
      repaintHold='press';
      const later=()=>{
        if (repaintHold!=='press') return;
        if (report.querySelector(':active')) { setTimeout(later,100); return; }
        repaintHold=null;
        if (profile===shown) repaintScores();
      };
      setTimeout(later,100);
      return;
    }
    repaintHold=null;
    const match=focused?.closest('.viewer-match'), roster=focused?.closest('tr[data-char]');
    let selector='';
    if (report.contains(focused)) {
      const panel=focused.closest('.viewer-power-values,.viewer-distribution-data,.viewer-rank-guide,.viewer-matchups');
      const scope=match ? '.viewer-match[data-index="'+match.dataset.index+'"] ' :
        roster ? 'tr[data-char="'+CSS.escape(roster.dataset.char)+'"] ' : panel ? '.'+panel.classList[0]+' ' : '';
      const tag=focused.localName;
      const attr=['data-day','data-profile','data-history','class'].find(a=>focused.getAttribute(a));
      selector=scope+tag+(attr?'['+attr+'="'+CSS.escape(focused.getAttribute(attr))+'"]':'');
    }
    // Keep each table's scroll position, matching containers by class and order.
    const scrollers=()=>{
      const seen=new Map();
      return [...report.querySelectorAll('.viewer-scroll,.viewer-activity-scroll')].map(box=>{
        const n=seen.get(box.className)||0;
        seen.set(box.className,n+1);
        return [box.className+'#'+n,box];
      });
    };
    const scrolled=new Map(scrollers().filter(([,box])=>box.scrollLeft||box.scrollTop).map(([key,box])=>[key,[box.scrollLeft,box.scrollTop]]));
    renderReport();
    if (scrolled.size) for (const [key,box] of scrollers()) if (scrolled.has(key)) [box.scrollLeft,box.scrollTop]=scrolled.get(key);
    if (!selector) return;
    const fallback=match ? '.viewer-match[data-index="'+match.dataset.index+'"] summary' :
      roster ? 'tr[data-char="'+CSS.escape(roster.dataset.char)+'"] button' : '';
    (report.querySelector(selector) || (fallback && report.querySelector(fallback)))?.focus?.({preventScroll:true});
  }

  function pumpWindows() {
    while (!limitTimer && activeWindows.size<VIEWER_WINDOW_CONCURRENCY && rankQueue.length) {
      const job=rankQueue.shift();
      activeWindows.add(job);
      // Let a burst of cache hits drain without nesting one job's completion inside the previous job.
      queueMicrotask(()=>{ if (activeWindows.has(job)) runWindow(job); });
    }
  }

  async function runWindow(job) {
    let changedScore=false;
    job.ctrl=new AbortController();
    try {
      let window=!job.retry && windowCache.find(w=>w.id===job.owner.id && Date.now()-w.saved<300000 &&
        job.targets.every(t=>containsTime(w.before,t.at)) && containsTime(w.before,job.before));
      if (!window) {
        const params=new URLSearchParams({id:job.owner.id,before:String(job.before),feed:'replays'});
        const data=await json('/players/window?'+params,job.ctrl);
        if (!activeWindows.has(job) || job.owner!==profile) return;
        if (data.source?.replays!=='ok' || !Array.isArray(data.replays)) throw Error('network');
        window={id:profile.id,before:job.before,saved:Date.now(),replays:data.replays.filter(r=>r && validTime(r.battle_at) && containsTime(job.before,r.battle_at))};
        windowCache.unshift(window);
        if (windowCache.length>64) windowCache.pop();
      }
      changedScore=applyWindow(window.replays);
      markWindow(job,'noDetail');
      limitPauses=0;
    } catch(err) {
      if (!activeWindows.has(job) || job.owner!==profile) return;
      const state=job.ctrl.signal.aborted?'timeout':['timeout','limit'].includes(err.message)?err.message:'network';
      if (state==='limit' && limitPauses<VIEWER_LIMIT_PAUSES) {
        // Keep the targets loading, put the job back in front and resume after a growing pause.
        const pause=20000*++limitPauses;
        rankQueue.unshift(job);
        clearTimeout(limitTimer);
        limitTimer=setTimeout(()=>{ limitTimer=null; pumpWindows(); },pause);
        return;
      }
      markWindow(job,state);
      if (state==='limit') {
        // Give up on this queue. The next lookup the visitor starts gets its own pauses.
        for (const waiting of rankQueue.splice(0)) markWindow(waiting,state);
        limitPauses=0;
      }
    } finally {
      if (activeWindows.delete(job) && job.owner===profile) {
        if (changedScore) repaintScores(); else paintRanks();
        pumpWindows();
        if (!activeWindows.size && !rankQueue.length) flushStore();
      }
    }
  }

  function loadDetail(row,character=row.mine.character,at=row.at) {
    if (row && details.get(row.key)?.raw && profile.ranks.get(rankKey(character))?.at>=at) return;
    queueWindow(row,character,at,true);
    paintRanks();
    pumpWindows();
  }
  function search(text,forceName=false) {
    const value=text.trim(), id=!forceName && parsePlayerLookup(value);
    if (id) return load({id});
    // Same rule as the Worker: invisible format characters do not count toward the 3–64 length.
    const visible=[...value.replace(/\p{Cf}/gu,'')].length;
    if (!value.replace(/\p{Cf}/gu,'').trim() || visible<3 || visible>64 ||
      /[\p{Cc}\p{Zl}\p{Zp}]/u.test(value) || /^(?:[a-z][a-z\d+.-]*:\/\/|\/\/|www\.|(?:ewgf\.gg|wank\.wavu\.wiki)\/)/i.test(value)) {
      cancelPending(); players=[]; profile=null; lastFailed=false; phase='badPlayer'; render(); return;
    }
    load({q:value});
  }
  retry.onclick=()=>{ if (lastTask) load(lastTask); };
  candidates.onclick=e=>{ const b=e.target.closest('button[data-id]'); if (b) load({id:b.dataset.id}); };
  report.onchange=e=>{
    if (e.target.matches('.viewer-power-range')) { profile.powerRange=e.target.value; paintPower(); }
    if (e.target.matches('.viewer-roster-sort')) { rosterSort=e.target.value; refreshRosterOrder(); if (rosterSort==='rank') queueAllRanks(); }
    if (e.target.matches('.viewer-character-filter')) { filter=e.target.value; page=0; renderReport(); el('.viewer-character-filter')?.focus(); }
  };
  report.onkeydown=e=>{
    const day=e.target.closest('button[data-day]'); if (!day) return;
    const buttons=[...day.parentElement.querySelectorAll('button')],i=buttons.indexOf(day);
    const next={ArrowLeft:i-7,ArrowRight:i+7,ArrowUp:i-1,ArrowDown:i+1,Home:0,End:buttons.length-1}[e.key];
    if (next===undefined) return;
    e.preventDefault(); selectActivityDay(buttons[Math.min(buttons.length-1,Math.max(next,0))]);
  };
  report.onclick=e=>{
    const b=e.target.closest('button'); if (!b || !profile) return;
    if (b.dataset.day) { selectActivityDay(b); return; }
    if (b.dataset.profile==='morePower') { queuePowerDays(true); pumpWindows(); paintPower(); return; }
    if (b.dataset.profile==='rank') { loadNewestRank(); return; }
    if (b.dataset.profile==='characterRank') {
      const character=b.dataset.character, {row,at}=rankAnchor(character);
      loadDetail(row,character,at); return;
    }
    if (b.dataset.profile==='character') {
      filter=sameCharacter(filter,b.dataset.character)?'':b.dataset.character; page=0; renderReport();
      [...report.querySelectorAll('[data-profile=character]')].find(button=>button.dataset.character===b.dataset.character)?.focus({preventScroll:true}); return;
    }
    if (b.dataset.profile==='roster') { allCharacters=!allCharacters; renderReport(); if (allCharacters) queueAllRanks(); el('[data-profile=roster]')?.focus(); return; }
    if (b.dataset.profile==='older') { if (profile.nextBefore) load({id:profile.id,before:profile.nextBefore}); return; }
    if (b.dataset.history==='details') {
      const container=b.closest('.viewer-match'), row=visibleRows[Number(container.dataset.index)];
      if (row) { opened.add(row.key); loadDetail(row); }
    } else if (['prev','next'].includes(b.dataset.history)) {
      page+=b.dataset.history==='next'?1:-1; renderReport();
      report.querySelector('.viewer-match summary')?.focus();
    }
  };
  // Keep what was confirmed when the tab is hidden, closed or reloaded while the rank queue is still running.
  addEventListener('pagehide',flushStore);
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) flushStore(); });
  playerViewerViews.set(host,{render,resume,cancelPending,search,profileId:()=>profile?.id});
  render();
}
