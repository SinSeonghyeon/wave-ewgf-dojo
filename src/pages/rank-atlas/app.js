rankAtlasStartup(() => {
  'use strict';
  const atlas = window.rankAtlasData;
  const seven = window.rankAtlasSeven;
  const lang = document.documentElement.lang;
  const get = id => document.getElementById(id);
  const words = {
    ko: {
      game:'철권',
      season:'시즌',
      now:'현재',
      top:n=>'상위 '+n+'%',
      best:'표본 최고',
      lowest:'표본 최저',
      threshold: name => name+' 이상 비율',
      noData:'자료 없음', method:'막대는 기준 계급 이상이 표본에서 차지하는 비율입니다. 0%는 관측 0건, —는 집계할 수 없는 계급입니다. 변화량은 같은 작품의 선택 시즌 중 비교 가능한 첫 표본과 마지막 표본 사이의 퍼센트포인트 차이입니다. 철권 7 시즌 1은 집계 범위가 달라 변화량에서 제외합니다.', pp:'%p',
      samples:n=>n+'개 계정',
      observed:n=>'관측 계정 '+n+'개', rankEntries:n=>'계급 기록 '+n+'건',
      entries:n=>'기록 '+n+'건',
      s7:(n,published)=>`철권 7은 PC 리더보드 표본입니다. S1은 계급 기록 ${n}건이며 1st–3rd Dan은 하나의 구간입니다. S2~S4는 Initiate부터 집계했습니다. S4는 Olbaze가 ${published}에 공개한 시즌 초반 집계입니다. 캐릭터별 리더보드에는 같은 사람이 여러 번 포함될 수 있습니다.`,
      sourceComparison:(local,external,gap)=>`${local}. ${external}. 두 표본의 차이는 ${gap}%p입니다.`,
      cut:'계급별 누적 비율',
      season7:'시즌 1 원자료',
      late7:'시즌 2·3 집계',
      fourth7:'시즌 4 원자료',
      range:(low,high)=>'상위 '+low+'–'+high+'%'
    },
    en: {
      game:'Tekken',
      season:'Season',
      now:'Current',
      top:n=>'Top '+n+'%',
      best:'Sample high',
      lowest:'Sample low',
      threshold: name => name+' or higher',
      noData:'No data', method:'Bars show the share at or above the selected rank. 0% means zero observations and — means the sample cannot resolve this rank. Changes are percentage-point differences between the first and last comparable selected seasons in each game. Tekken 7 S1 has different coverage and is excluded from changes.', pp:'pp',
      samples:n=>n+' accounts',
      observed:n=>n+' observed accounts', rankEntries:n=>n+' rank entries',
      entries:n=>n+' entries',
      s7:(n,published)=>`Tekken 7 uses PC leaderboard samples. S1 records ${n} rank entries and groups 1st–3rd Dan together. S2–S4 begin at Initiate. S4 uses the early-season survey Olbaze published on ${published}. Character leaderboard entries can count one person more than once.`,
      sourceComparison:(local,external,gap)=>`${local}. ${external}. The samples differ by ${gap} percentage points.`,
      cut:'Cumulative cutoffs',
      season7:'Season 1 data',
      late7:'Seasons 2 and 3',
      fourth7:'Season 4 source',
      range:(low,high)=>'Top '+low+'–'+high+'%'
    },
    ja: {
      game:'鉄拳',
      season:'シーズン',
      now:'現行',
      top:n=>'上位'+n+'%',
      best:'標本の最高',
      lowest:'標本の最低',
      threshold: name => name+'以上の割合',
      noData:'資料なし', method:'棒は基準段位以上の割合です。0%は観測数がゼロ、—は集計できない段位を示します。変化量は、同じ作品で比較できる選択シーズンの最初と最後の割合の差です。鉄拳7のS1は集計範囲が異なるため差分から外しています。', pp:'pt',
      samples:n=>n+'アカウント',
      observed:n=>'観測アカウント '+n+'件', rankEntries:n=>'段位記録 '+n+'件',
      entries:n=>n+'件',
      s7:(n,published)=>`鉄拳7はPC版リーダーボードの標本です。S1は${n}件で、1st–3rd Danをまとめて集計。S2～S4はInitiate以上を集計。S4はOlbazeが${published}に公開したシーズン前半の調査です。キャラクター別の集計には同一プレイヤーが複数含まれることがあります。`,
      sourceComparison:(local,external,gap)=>`${local}。${external}。標本間の差は${gap}ポイントです。`,
      cut:'段位別の累積割合',
      season7:'シーズン1の原資料',
      late7:'シーズン2・3の集計',
      fourth7:'シーズン4の原資料',
      range:(low,high)=>'上位'+low+'–'+high+'%'
    }
  }[lang] || {};
  const palette = ['#99a6ae','#99a6ae','#99a6ae','#54b4cb','#64c1d1','#71d1d5','#46956e','#52a77b','#66b887','#c6ad54','#dabc58','#e9ce65','#bf803e','#d58e49','#e59e57','#c85d62','#da6670','#ee7d80','#9063b8','#a075c8','#b78bd5','#437fa9','#4c97c1','#5aaaca','#70bcd8','#baa45c','#d4b65e','#d99b59','#eda868','#c86370','#d26c7e','#d67b90','#dd88a4','#e596b7','#e5a4cb','#dfb5d6','#ded1e4','#f2e5fa'];
  const index = new Map(atlas.ranks.map((rank, i) => [rank.name, i]));
  const counts = new Map();
  for (const region of atlas.series) {
    if (region.game !== 8 || region.scope !== 'region') continue;
    let sample = counts.get(region.season);
    if (!sample) {
      sample = {season:region.season, date:region.date, total:0, counts:new Array(region.rows.length).fill(0)};
      counts.set(region.season, sample);
    }
    sample.total += region.sampleSize;
    for (const rank of region.rows) sample.counts[index.get(rank.name)] += rank.count;
  }
  const seasons = seven.samples.map(sample => ({
    game:7, season:sample.season, date:sample.date, total:sample.sampleSize,
    // A pooled bucket identifies its threshold at the lowest rank only (e.g. 1st Dan or higher).
    thresholds:new Map(sample.rows.map(row=>[seven.ranks[row.level],row.hi])),
    rows:sample.rows
  }));
  for (const sample of counts.values()) {
    let cumulative = 0;
    const rows = [];
    const thresholds = new Map();
    for (let level=sample.counts.length-1; level>=0; level--) {
      cumulative += sample.counts[level];
      const rank = atlas.ranks[level];
      const share = 100*cumulative/sample.total;
      thresholds.set(rank.name, share);
      if (!sample.counts[level]) continue;
      rows.push({level, hi:share, color:palette[level], name:rank.name});
    }
    if (rows.length) seasons.push({game:8, season:sample.season, date:sample.date, total:sample.total, thresholds, rows});
  }
  seasons.sort((a,b)=>a.game-b.game || a.season-b.season);
  for (const sample of seasons) {
    sample.key = sample.game+'-'+sample.season;
    sample.short = 'T'+sample.game+' S'+sample.season;
    sample.rows.forEach((row, i)=>{row.lo = i ? sample.rows[i-1].hi : 0;});
  }
  const current = seasons.at(-1);
  const frame = window.frameElement;
  const restored = frame?.rankAtlasSelection;
  const selected = new Set(restored?.seasons ?? seasons.map(s=>s.key));
  const byGame = new Map();
  const built = new Map();
  const svg = get('trend-svg');
  const slider = get('slider');
  const fmt = new Intl.NumberFormat(lang,{maximumFractionDigits:2});
  const fmtThreshold = n => n>0 && n<0.01 ? '<0.01' : fmt.format(n);
  const picked = (s,p)=>s.rows.find(r=>r.hi>=p) || s.rows.at(-1);
  const humanPosition = p=>p===0 ? words.best : p===100 ? words.lowest : words.top(fmt.format(p));
  const create = (tag, cls, text)=>{
    const el = document.createElement(tag);
    if (cls) el.className=cls;
    if (text !== undefined) el.textContent=text;
    return el;
  };
  for (const game of [8,7]) {
    const group = create('fieldset');
    group.append(create('legend','',words.game+' '+game));
    for (const s of seasons.filter(s=>s.game===game)) {
      const label=create('label');
      const box=create('input');
      box.type='checkbox';
      box.checked=selected.has(s.key);
      box.dataset.key=s.key;
      box.setAttribute('aria-label',words.game+' '+game+' '+words.season+' '+s.season);
      box.addEventListener('change',()=>{
        if (box.checked) selected.add(s.key); else selected.delete(s.key);
        rebuild();
      });
      label.append(box,create('span','','S'+s.season));
      group.append(label);
    }
    get('filters').append(group);
  }
  let percentile=restored?.percentile ?? 50;
  get('hist-zoom').checked=restored?.histogramZoom ?? false;
  let active=[];
  let pending=false;
  const presets=[];
  for (const value of [50,25,10,5,1]) {
    const btn=create('button','',value+'%');
    btn.type='button';
    btn.addEventListener('click',()=>setPosition(value));
    get('presets').append(btn);
    presets.push([value,btn]);
  }
  const scriptURL=document.currentScript.src;
  for (const [game,file] of [[7,'t7-badges.webp'],[8,'badges.webp']]) {
    const image=new Image();
    image.src=new URL(file,scriptURL).href;
    image.decode().then(()=>{
      byGame.set(game,true);
      for (const view of built.values()) if(view.s.game===game) view.answer.classList.add('has-sprite');
    }).catch(()=>{});
  }
  function rankIcon(game,level) {
    const icon=create('span','rank-badge t'+game);
    icon.setAttribute('aria-hidden','true');
    icon.style.setProperty('--badge-index',level);
    return icon;
  }
  function rankArtwork(game,rank) {
    if (rank.lastLevel===undefined) return rankIcon(game,rank.level);
    const group=create('span','badge-group');
    group.setAttribute('aria-hidden','true');
    for (let level=rank.level;level<=rank.lastLevel;level++) group.append(rankIcon(game,level));
    return group;
  }
  function sampleLabel(s) {
    if (s.total == null) return '';
    const n=fmt.format(s.total);
    return s.game===8 ? words.observed(n) : words.rankEntries(n);
  }
  function renderRow(s) {
    const container=create('div','season-row');
    container.dataset.key=s.key;
    if (s===current) container.classList.add('is-current');
    const label=create('div','season-label');
    const date=create('small','',s.date);
    label.append(create('strong','',s.short),date);
    label.title=[s===current?words.now:'',s.date,sampleLabel(s)].filter(Boolean).join(' · ');
    const band=create('div','band');
    const segments=new Map();
    for (const r of s.rows.slice().reverse()) {
      const segment=create('i','segment');
      segment.dataset.rank=r.name;
      segment.append(rankArtwork(s.game,r));
      segment.style.width=(r.hi-r.lo)+'%';
      segment.style.backgroundColor=r.color;
      segment.title=r.name+' · '+words.range(fmtThreshold(r.lo),fmtThreshold(r.hi));
      segments.set(r,segment);
      band.append(segment);
    }
    band.append(create('i','cursor'));
    const answer=create('div','answer');
    if (byGame.get(s.game)) answer.classList.add('has-sprite');
    answer.setAttribute('role','img');
    const fallback=create('span','rank-emblem wordmark');
    fallback.setAttribute('aria-hidden','true');
    answer.append(fallback);
    container.append(label,band,answer);
    built.set(s.key,{s,band,segments,answer,fallback});
    return container;
  }
  function updateRows() {
    for (const view of built.values()) {
      const rank=picked(view.s,percentile);
      view.band.style.setProperty('--cut-left',(100-percentile)+'%');
      if (rank===view.rank) continue;
      if (view.rank) view.segments.get(view.rank).classList.remove('is-hit');
      view.segments.get(rank).classList.add('is-hit');
      view.rank=rank;
      view.answer.classList.toggle('has-sprite',!!byGame.get(view.s.game));
      view.answer.style.setProperty('--rank-color',rank.color);
      view.answer.setAttribute('aria-label',rank.name);
      view.answer.title=rank.name+' · '+words.range(fmtThreshold(rank.lo),fmtThreshold(rank.hi));
      view.answer.replaceChildren(rankArtwork(view.s.game,rank),view.fallback);
      view.fallback.textContent=rank.name;
    }
  }
  function svgEl(tag, attributes, text) {
    const el=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for (const [key,value] of Object.entries(attributes)) el.setAttribute(key,value);
    if (text!==undefined) el.textContent=text;
    return el;
  }
  get('threshold-origin').textContent=current.short;
  const finePercent = new Intl.NumberFormat(lang,{maximumSignificantDigits:2});
  const shareText = value => value>0 && value<0.01 ? finePercent.format(value) : fmt.format(value);
  const axisText = new Intl.NumberFormat(lang,{maximumSignificantDigits:3});

  function renderDeltas(points) {
    const badge=get('trend-badge');
    badge.replaceChildren();
    for (const game of [7,8]) {
      // Tekken 7 S1 used a different survey and included the Dan ranks below Initiate.
      const comparable=points.filter(({season,share})=>
        share!==undefined && season.game===game && (game!==7 || season.season>=2));
      if (comparable.length<2) continue;
      const first=comparable[0], last=comparable.at(-1);
      const delta=last.share-first.share;
      const sign=delta<0 ? '−' : delta>0 ? '+' : '';
      const item=create('span','', 'T'+game+' S'+first.season.season+'→S'+last.season.season+' '+sign+shareText(Math.abs(delta))+words.pp);
      item.dataset.game=game;
      item.dataset.delta=delta;
      badge.append(item);
    }
    badge.hidden=!badge.childElementCount;
  }

  let previousTrend='';
  function drawTrend() {
    if (!active.length) return;
    const width=svg.clientWidth, height=svg.clientHeight;
    if (!width || !height) return;
    // A percentile always resolves against the current game's latest snapshot, including when its row is hidden.
    const anchor=picked(current,percentile);
    const rank=anchor.name;
    const signature=[rank,width,height,...active.map(s=>s.key)].join('/');
    if (signature===previousTrend) return;
    previousTrend=signature;
    const icon=get('trend-rank-icon');
    icon.dataset.rank=rank;
    icon.style.setProperty('--badge-index',anchor.level);
    icon.title=rank;
    const points=active.map(season=>({season,share:season.thresholds.get(rank)}));
    renderDeltas(points);
    get('trend-title').textContent=words.threshold(rank);
    svg.setAttribute('viewBox','0 0 '+width+' '+height);
    const plotTop=18, baseline=height-21;
    const peak=Math.max(0,...points.map(point=>point.share || 0));
    const magnitude=peak>0 ? 10**Math.floor(Math.log10(peak)) : 1;
    const step=[1,2,5,10].find(n=>n*magnitude>=peak);
    const ceiling=peak>0 ? Math.min(100,step*magnitude) : 100;
    const ticks=[ceiling,ceiling/2,0];
    svg.dataset.axisMax=ceiling;
    const labelLength=Math.max(...ticks.map(tick=>axisText.format(tick).length));
    const gutter=Math.max(width<420 ? 27 : 38,labelLength*6+10);
    const cell=(width-gutter)/points.length;
    const font=cell<55 ? 9 : cell<75 ? 11 : 13;
    const group=document.createDocumentFragment();
    for (const tick of ticks) {
      const y=baseline-(baseline-plotTop)*tick/ceiling;
      group.append(svgEl('line',{class:'trend-axis',x1:gutter,x2:width,y1:y,y2:y}),
        svgEl('text',{class:'trend-axis-label','text-anchor':'end',x:gutter-3,y:y+3,'font-size':9},axisText.format(tick)+'%'));
    }
    let previousGame;
    const summary=[];
    for (const [i,{season,share}] of points.entries()) {
      const x=gutter+(i+.5)*cell;
      const barWidth=Math.min(48,cell*.57);
      const item=svgEl('g',{'data-season':season.key});
      const label=share===undefined ? '—' : shareText(share)+'%';
      const detail=season.short+' · '+(share===undefined ? words.noData : label);
      summary.push(detail);
      item.append(svgEl('title',{},detail));
      if (previousGame && previousGame!==season.game) {
        const edge=gutter+i*cell;
        group.append(svgEl('line',{class:'trend-axis trend-divider',x1:edge,x2:edge,y1:3,y2:baseline+3}));
      }
      previousGame=season.game;
      let labelY=baseline-5;
      if (share!==undefined) {
        item.setAttribute('data-share',share);
        const h=(baseline-plotTop)*share/ceiling;
        const y=baseline-h;
        // A zero-length bar accurately represents 0%; the direct value distinguishes it from a missing observation.
        item.append(svgEl('rect',{class:'trend-bar t'+season.game,x:x-barWidth/2,y,width:barWidth,height:h}));
        labelY=y-5;
      }
      item.append(svgEl('text',{class:share===undefined?'trend-na':'trend-label',x,y:labelY,'font-size':font,'text-anchor':'middle'},label),
        svgEl('text',{class:'trend-season',x,y:height-3,'text-anchor':'middle'},season.short));
      group.append(item);
    }
    svg.setAttribute('aria-label',words.threshold(rank)+'. '+summary.join(', '));
    svg.replaceChildren(group);
  }
  function render() {
    pending=false;
    slider.value=String(Math.round((100-percentile)*100));
    slider.setAttribute('aria-valuetext', [humanPosition(percentile), ...active.map(s => s.short + ' ' + picked(s, percentile).name)].join(', '));
    get('position').textContent=humanPosition(percentile);
    for (const [value,button] of presets) button.setAttribute('aria-pressed',String(value===percentile));
    updateRows();
    drawTrend();
  }
  function setPosition(value) {
    percentile=Math.min(100,Math.max(0,Math.round(value*100)/100));
    if(!pending) {pending=true;requestAnimationFrame(render);}
  }
  function histogramBins(s) {
    if (s.game===7) return s.rows.slice().reverse();
    return counts.get(s.season).counts.map((count,level)=>({
      level, name:atlas.ranks[level].name, color:palette[level], count, share:100*count/s.total
    }));
  }
  function histogramSeason(s,bins) {
    const panel=create('article','hist-season');
    panel.dataset.season=s.key;
    const header=create('header','hist-head');
    const seasonTitle=create('h3','',s.short);
    const sample=sampleLabel(s);
    if (sample) seasonTitle.append(create('small','hist-sample',' · '+sample));
    const detail=create('output','hist-detail');
    detail.setAttribute('aria-live','polite');
    header.append(seasonTitle,detail);
    const axis=create('div','hist-axis');
    axis.setAttribute('aria-hidden','true');
    const upperTick=create('span'), middleTick=create('span');
    axis.append(upperTick,middleTick,create('span','','0%'));
    const viewport=create('div','hist-viewport');
    const plot=create('div','hist-plot');
    plot.style.setProperty('--bins',bins.length);
    const buttons=[];
    const bars=[];
    for (const [i,rank] of bins.entries()) {
      const bin=create('button','hist-bin');
      bin.type='button';
      bin.tabIndex=-1;
      bin.dataset.level=rank.level;
      bin.dataset.rank=rank.name;
      bin.dataset.share=rank.share;
      if (rank.count!==undefined) bin.dataset.count=rank.count;
      const value=shareText(rank.share)+'%';
      const parts=[rank.name,value];
      if (rank.count!==undefined) parts.push((s.game===8 ? words.samples : words.entries)(fmt.format(rank.count)));
      bin.setAttribute('aria-label',parts.join(' · '));
      bin.title=parts.join(' · ');
      const track=create('span','hist-track');
      const bar=create('span','hist-bar');
      bar.style.backgroundColor=rank.color;
      bars.push(bar);
      track.append(bar,create('span','hist-value',value));
      bin.append(track,rankArtwork(s.game,rank));
      plot.append(bin);
      buttons.push(bin);
    }
    let chosen=-1;
    function choose(i) {
      if (chosen===i) return;
      if (chosen>=0) {
        buttons[chosen].classList.remove('is-selected');
        buttons[chosen].tabIndex=-1;
      }
      chosen=i;
      const bin=buttons[i];
      bin.classList.add('is-selected');
      bin.tabIndex=0;
      detail.replaceChildren(rankArtwork(s.game,bins[i]),create('span','',bin.getAttribute('aria-label')));
    }
    function reveal(i) {
      const bounds=viewport.getBoundingClientRect();
      const box=buttons[i].getBoundingClientRect();
      if (box.left<bounds.left) viewport.scrollLeft-=bounds.left-box.left;
      else if (box.right>bounds.right) viewport.scrollLeft+=box.right-bounds.right;
    }
    function chooseButton(event) {
      const bin=event.target.closest('button.hist-bin');
      if (bin) choose(buttons.indexOf(bin));
    }
    plot.addEventListener('click',chooseButton);
    plot.addEventListener('focusin',chooseButton);
    plot.addEventListener('pointerover',event=>{
      if(event.pointerType==='mouse') chooseButton(event);
    });
    plot.addEventListener('keydown',event=>{
      const focused=buttons.indexOf(event.target.closest('button.hist-bin'));
      const i=({ArrowLeft:Math.max(0,focused-1),ArrowRight:Math.min(bins.length-1,focused+1),Home:0,End:bins.length-1})[event.key];
      if(i===undefined) return;
      event.preventDefault();
      choose(i);
      buttons[i].focus({preventScroll:true});
      reveal(i);
    });
    const saved=restored?.histograms?.[s.key];
    const previous=bins.findIndex(rank=>rank.level===saved?.level);
    choose(previous>=0 ? previous : bins.reduce((best,r,i)=>r.share>bins[best].share?i:best,0));
    viewport.append(plot);
    const body=create('div','hist-body');
    body.append(axis,viewport);
    panel.append(header,body);
    return {
      panel, viewport, peak:Math.max(...bins.map(rank=>rank.share)),
      savedScroll:saved?.scroll, savedZoom:saved?.zoom,
      get level() { return bins[chosen].level; },
      setScale(max) {
        if (Number(plot.dataset.axisMax)===max) return;
        plot.dataset.axisMax=max;
        upperTick.textContent=max+'%';
        middleTick.textContent=max/2+'%';
        bars.forEach((bar,i)=>{bar.style.height=100*bins[i].share/max+'%';});
      }
    };
  }
  const histogramViews=new Map();
  // The reader takes this snapshot just before replacing the iframe, including any final native scroll.
  if (frame) frame.readRankAtlasSelection=()=>{
    const histogramZoom=get('hist-zoom').checked;
    const histograms={...restored?.histograms};
    for (const [key,view] of histogramViews) {
      const visible=!!view.panel.parentNode;
      histograms[key]={level:view.level,scroll:visible ? view.viewport.scrollLeft : view.savedScroll,
        zoom:visible ? histogramZoom : view.savedZoom};
    }
    return {seasons:[...selected],percentile,histogramZoom,histograms};
  };
  function renderHistograms() {
    get('histogram-coverage').hidden=!active.some(s=>s.game===7);
    const host=get('histogram-rows');
    const zoomed=get('hist-zoom').checked;
    for (const [key,view] of histogramViews) {
      if (selected.has(key) || !view.panel.parentNode) continue;
      view.savedScroll=view.viewport.scrollLeft;
      view.savedZoom=zoomed;
      view.panel.remove();
    }
    get('histograms').hidden=!active.length;
    const visible=[];
    let previous=null;
    for (const s of active.slice().reverse()) {
      let view=histogramViews.get(s.key);
      if (!view) {
        view=histogramSeason(s,histogramBins(s));
        histogramViews.set(s.key,view);
      }
      if (!view.panel.parentNode) {
        host.insertBefore(view.panel,previous ? previous.nextElementSibling : host.firstElementChild);
        if (view.savedZoom===zoomed) view.viewport.scrollLeft=view.savedScroll;
        else alignHistogramViewport(view.viewport);
      }
      previous=view.panel;
      visible.push(view);
    }
    const peak=Math.max(0,...visible.map(view=>view.peak));
    const axisMax=Math.max(5,Math.ceil(peak/5)*5);
    for (const view of visible) view.setScale(axisMax);
  }
  function alignHistogramViewport(viewport) {
    if (!get('hist-zoom').checked) {viewport.scrollLeft=0;return;}
    const cell=viewport.querySelector('.is-selected').getBoundingClientRect();
    const frame=viewport.getBoundingClientRect();
    viewport.scrollLeft+=cell.left-frame.left+(cell.width-frame.width)/2;
  }
  function rebuild() {
    active=seasons.filter(s=>selected.has(s.key));
    get('empty').hidden=!!active.length;
    get('chart').hidden=get('trend').hidden=!active.length;
    built.clear();
    get('rows').replaceChildren(...active.slice().reverse().map(renderRow));
    renderHistograms();
    render();
  }
  slider.addEventListener('input',()=>setPosition(100-Number(slider.value)/100));
  get('hist-zoom').addEventListener('change',()=>{
    for (const view of histogramViews.values()) if (view.panel.parentNode) alignHistogramViewport(view.viewport);
  });
  const rows=get('rows');
  let pointerBand=null;
  function pickAt(event) {
    const box=pointerBand.getBoundingClientRect();
    setPosition(100*(box.right-event.clientX)/box.width);
  }
  rows.addEventListener('pointerdown',event=>{
    const band=event.target.closest('.band');
    if(!band || !event.isPrimary || event.button!==0) return;
    pointerBand=band;
    rows.setPointerCapture(event.pointerId);
    slider.focus({preventScroll:true});
    pickAt(event);
  });
  rows.addEventListener('pointermove',event=>{
    if (!pointerBand || !rows.hasPointerCapture(event.pointerId)) return;
    pickAt(event);
  });
  rows.addEventListener('lostpointercapture',()=>{pointerBand=null;});
  if ('ResizeObserver' in window) new ResizeObserver(drawTrend).observe(svg);
  else window.addEventListener('resize',drawTrend);
  function sourceParagraph(content,links) {
    const p=create('p','',content+' ');
    for (const [i,[title,href]] of links.entries()) {
      if(i) p.append(' · ');
      const a=create('a','',title);
      a.href=href;a.rel='external';
      p.append(a);
    }
    get('sources').append(p);
  }
  for (const [id,game] of [['source-dates-8',8],['source-dates-7',7]]) {
    const gameSeasons=seasons.filter(s=>s.game===game);
    get(id).textContent=gameSeasons[0].date.slice(0,7)+'–'+gameSeasons.at(-1).date.slice(0,7);
  }
  sourceParagraph(words.method,[]);
  const replaySource=atlas.series.find(s=>s.game===8 && s.scope==='region');
  const sampleNote=lang==='ko' ? replaySource.sampleNote : atlas.translations[replaySource.sampleNote][lang==='en' ? 0 : 1];
  sourceParagraph(sampleNote,[[replaySource.source,replaySource.url]]);
  const firstSeven=seven.samples.find(s=>s.season===1);
  const lastSeven=seven.samples.find(s=>s.season===4);
  sourceParagraph(words.s7(fmt.format(firstSeven.sampleSize),lastSeven.published),[[words.season7,'https://i.redd.it/scffdne40yjz.png'],[words.late7,'https://www.esportstales.com/tekken/rank-distribution-percentage-of-players-and-point-system'],[words.fourth7,'https://www.reddit.com/r/Tekken/comments/mld22g/'],[words.cut,'https://tekkenhistory.com/'+lang+'/tekken-tier']]);
  for (const ref of atlas.referenceCutoffs) {
    const sample=seasons.find(s=>s.game===ref.game && s.season===ref.season);
    const share=sample?.thresholds.get(ref.rank);
    if (!Number.isFinite(share)) continue;
    const detail=[sample.short, words.threshold(ref.rank), sample.date, fmtThreshold(share)+'%'];
    if (sample.game===8) {
      const count=counts.get(sample.season).counts.slice(index.get(ref.rank)).reduce((sum,n)=>sum+n,0);
      detail.push(words.samples(fmt.format(count)+'/'+fmt.format(sample.total)));
    }
    const external=[ref.source,ref.date,fmtThreshold(ref.percent)+'%'].join(' · ');
    const gap=fmt.format(Math.abs(share-ref.percent));
    sourceParagraph(words.sourceComparison(detail.join(' · '),external,gap),[['TekkenHistory','https://tekkenhistory.com/'+lang+'/tekken-tier']]);
  }
  const samples=seasons.filter(s=>s.game===8).map(s=>s.short+' · '+s.date+' · '+words.samples(fmt.format(s.total)));
  get('sources').append(create('p','sample-dates',samples.join(' / ')));
  rebuild();
});
