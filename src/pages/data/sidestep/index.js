const source = require('./sidestep-data.json');
const sourcePartIds = {
  '왼골반': 'leftHip',
  '오른골반': 'rightHip',
  '오른무릎': 'rightKnee',
  '왼무릎': 'leftKnee',
  '가슴': 'chest',
  '왼손': 'leftHand',
  '왼어깨': 'leftShoulder',
  '오른어깨': 'rightShoulder',
  '오른손': 'rightHand',
  '왼팔꿈치': 'leftElbow',
  '머리': 'head'
};
const japaneseNames=require('./ja.json').names;
const tiers=require('./video-tiers.json');
const parts=require('./kazuya-ssl-mm.json');
const {hitCoverage,hitDiagram,sweepRuler,framePlot,rankLines,standingChart,distribution,sweepChart,motionChart,bodyChart}=require('./browser/explore.mjs');
const portraitOrder=require('./portrait-order.json');
const {face,distanceChart,rankTable,heightSummary,heightRows,profile} = require('./browser/tables.mjs');

module.exports = function sidestep(lang) {
  const t=require(`./${lang}.json`);
  const data={...source, chars:source.chars.map(c=>({...c,ja:japaneseNames[c.id],portrait:portraitOrder.indexOf(c.id),name:lang==='ja'?t.names[c.id]:c[lang]}))};
  if(data.chars.some(c=>c.portrait<0)) throw new Error('Missing sidestep portrait');
  data.first_hit_part_frame12=Object.fromEntries(Object.entries(source.first_hit_part_frame12).map(([key,list])=>[
    key,list.map(p=>({...p,id:sourcePartIds[p.part_ko]}))
  ]));
  const headings=[['rank',t.rank],['name',t.name],['total_cm',t.total],...t.heights.map((name,i)=>['height'+i,name])];
  const tabs=[['characters',t.compareTab],['tiers',t.tierTab],['overall',t.ranking],['by-height',t.heightTab],['motion',t.motionTab],['first-hit',t.hits],['conditions',t.method]];
  const trigger=(slot,c,label)=>`<button type="button" id="${slot}-char" value="${c.id}" class="fighter-pick" aria-haspopup="dialog" aria-controls="roster-dialog"><span id="${slot}-face">${face(c)}</span><small>${label}</small><strong id="${slot}-name">${c.name}</strong><span class="pick-rank" id="${slot}-rank">#${c.rank}</span><span class="pick-record" id="${slot}-record"><small>${t.total}</small><b>${c.total_cm}</b> cm</span><span class="pick-action" aria-label="${t.change}" title="${t.change}">⌄</span></button>`;
  const fighters=new Map(data.chars.map(c=>[c.id,c]));
  const tierRows=tiers.map(({tier,minimum,members},i)=>{
    const cutoff=minimum?`≥ ${minimum}`:`&lt; ${tiers[i-1].minimum}`;
    const tiles=members.map(id=>{
      const c=fighters.get(id);
      return `<button type="button" class="tier-tile" data-inspect="${c.id}">${face(c)}<strong>${c.name}</strong><small>${c.total_cm} cm</small></button>`;
    }).join('');
    return `<div class="tier-row" data-tier="${tier}"><h3>${tier}<small>${cutoff} cm</small></h3><div class="tier-members">${tiles}</div></div>`;
  }).join('');
  const frame12=Object.entries(data.first_hit_part_frame12).map(([key,parts])=>{
    const i=data.heights.findIndex(h=>h.key===key);
    return `<div data-hit-height="${key}"><h3>${t.heights[i]} · ${data.heights[i].height_cm} cm</h3><p>${hitCoverage(data,t,key)}</p><ul class="hit-bars">${parts.map(p=>{
      const label=t.parts[p.id];
      if(!label) throw new Error(`Missing body part translation for ${p.part_ko}`);
      return `<li><span>${label}</span><span class="distance"><i style="width:${100*p.cells/(source.characters*2)}%"></i></span><b>${p.cells}</b></li>`;
    }).join('')}</ul></div>`;
  }).join('');
  const jsArg=x=>JSON.stringify(x).replace(/&/g,'\\u0026').replace(/</g,'\\u003c');
  const body=`<fieldset id="sidestep-controls" aria-label="${t.title}" disabled><div id="sidestep" style="--expand-label:&quot;${t.expand}&quot;;--collapse-label:&quot;${t.collapse}&quot;"><nav class="data-tabs">${tabs.map(([id,label])=>`<a href="#${id}">${label}</a>`).join('')}</nav>
  <div id="shared-picks">
  <div class="picks">${trigger('first',data.chars[0],t.one)}${trigger('second',data.chars[1],t.two)}</div>
  <dialog id="roster-dialog" aria-labelledby="roster-label"><div class="roster-head"><h2 id="roster-label">${t.portraits}</h2><button type="button" id="close-picker">${t.close} ×</button></div>
  <label>${t.search}<input type="search" id="tile-search"></label><button type="button" id="clear-partner">${t.none}</button>
  <div class="face-grid">${data.chars.map(c=>`<button type="button" data-pick="${c.id}">${face(c)}<span>${c.name}</span></button>`).join('')}</div><p id="tile-empty" hidden>${t.empty}</p></dialog></div>
  <section id="characters"><div class="comparison-heading"><h2>${t.chart}</h2><fieldset class="height-picker"><legend>${t.height}</legend>${t.heights.map((name,i)=>`<label><input type="radio" name="profile-height" value="${i}" ${i===2?'checked':''}><span>${name}</span></label>`).join('')}</fieldset></div>
  <div class="comparison-grid"><div class="graph-panel primary-graph"><div class="plot-controls"><button type="button" data-plot="rank" aria-pressed="true">${t.rankTab}</button><button type="button" data-plot="direction" aria-pressed="false">${t.dirTab}</button><button type="button" data-plot="height" aria-pressed="false">${t.mapTab}</button></div><div id="main-plot">${rankLines(data,t,data.chars.slice(0,2),2)}</div></div>
  <div class="comparison-readouts"><div id="distance-chart" aria-live="polite">${distanceChart(data,t,data.chars.slice(0,2),2)}</div>
  <div id="score-distribution" class="graph-panel">${distribution(data,t,data.chars.slice(0,2),2)}</div></div></div>
  <p class="note">${t.warning}</p><details class="raw-scores"><summary>${t.measurements}</summary><p>${t.group}</p><div id="profiles">${profile(data,t,data.chars.slice(0,2))}</div></details></section>
  <section id="tiers"><h2>${t.tierTitle}</h2><p>${t.tierNote}</p><div class="tier-board">${tierRows}</div></section>
  <section id="overall"><h2>${t.ranking} <small>· cm</small></h2><p>${t.scores}</p><p class="note">${t.warning}</p>
  <label>${t.search}<input id="char-search" type="search"></label><p>${t.selectHint}</p><details class="raw-scores"><summary>${t.dataTable}</summary><div class="table"><table id="overall-table">${rankTable(data.chars,headings,t,'total_cm',false,lang)}</table></div></details><div id="standings">${standingChart(data,t,data.chars.slice(0,2),'')}</div></section>
  <section id="by-height"><h2>${t.heightRanking}</h2><p class="note">${t.warning}</p><p>${t.cw} · ${t.ccw}</p>
  <label>${t.height}<select id="choose-height">${t.heights.map((s,i)=>`<option value="${i}">${s}</option>`).join('')}</select></label>
  <details class="raw-scores sweep-panel"><summary>${t.sweep}</summary><div class="graph-panel"><p>${t.sweepNote}</p>
  <label>${t.direction}<select id="sweep-dir"><option value="cw_cm">${t.cw}</option><option value="ccw_cm">${t.ccw}</option></select></label>
  <div id="sweep-ruler">${sweepRuler(data,t,data.chars.slice(0,2),0,'cw_cm',0,Math.max(...data.chars.map(c=>c.cw_cm[0])))}</div><label>${t.offset} <output id="offset-label" for="sweep-offset">0 cm</output><input id="sweep-offset" type="range" min="0" value="0" step="1" max="${Math.max(...data.chars.map(c=>c.cw_cm[0]))}"></label>
  <div class="sweep-step"><button type="button" id="play-sweep">▶ ${t.playSweep}</button><button type="button" data-offset-step="-1">−1 cm</button><button type="button" data-offset-step="1">+1 cm</button></div>
  <div class="sweep-jump"><strong>${t.jumpHit}</strong><div id="first-hit-jumps"></div></div>
  <p class="sweep-key"><span>${t.clear}</span><span class="hit">${t.hit}</span><span class="past">${t.past}</span></p>
  <div id="sweep-grid">${sweepChart(data,t,data.chars.slice(0,2),0,'cw_cm',0)}</div></div></details>
  <div id="height-results"><div id="height-summary">${heightSummary(data,t,0)}</div><details class="raw-scores"><summary>${t.dataTable}</summary><div class="table"><table><thead><tr>${[t.rank,t.name,t.score+' (cm)','SSL (cm)','SSR (cm)',t.wider].map(s=>`<th>${s}</th>`).join('')}</tr></thead><tbody id="height-rows">${heightRows(data,t,0)}</tbody></table></div></details></div><div id="height-standing">${standingChart(data,t,data.chars.slice(0,2),'',0)}</div></section>
  <section id="motion"><h2>${t.motionTab}</h2><p>${t.motionNote}</p>
  <label>${t.motionTab}<select id="motion-metric">${['side_cm_frame12','side_cm_end','angle_deg_end'].map((key,i)=>`<option value="${key}">${t.metrics[i]}</option>`).join('')}</select></label>
  <div class="motion-grid"><div class="graph-panel" id="motion-bars">${motionChart(data,t,data.chars.slice(0,2),'side_cm_frame12')}</div>
  <div class="graph-panel"><h3>${t.bodyTitle}</h3><p>${t.bodyNote}</p><div id="frame-plot">${framePlot(parts,t,12)}</div><button type="button" class="play-control" id="play-frame">▶ ${t.playFrame}</button><label><output for="body-frame" id="frame-label">12F</output><input aria-label="${t.motionTab}" type="range" id="body-frame" min="0" max="12" step="1" value="12"></label><div id="body-bars">${bodyChart(parts,t,12)}</div></div></div></section>
  <section id="first-hit"><h2>${t.hits}</h2><p>${t.hitNote}</p><label>${t.height}<select id="hit-height">${data.heights.slice(2).map((h,i)=>`<option value="${h.key}">${t.heights[i+2]}</option>`).join('')}</select></label><div id="hit-diagram" class="graph-panel">${hitDiagram(data,t,'middle')}</div><details class="raw-scores"><summary>${t.measurements}</summary>${frame12}</details></section>
  <section id="conditions"><h2>${t.method}</h2><p>${t.version} ${data.game_version}</p><p>${t.setup}</p><p>${t.warning}</p><p>${t.scores}</p></section></div></fieldset>
  <template data-sidestep-model>${jsArg({parts,data,t,headings,lang})}</template>
  <script type="module" data-sidestep>import {mount} from '../../../data-assets/sidestep/reader.mjs'; mount(document);</script>`;
  return {slug:'data/sidestep/',updated:source.made,title:t.title,lead:t.lead,description:t.description,body};
};
