import {face,matchesCharacterName} from './tables.mjs';

export function standingChart(data,t,selected,query,height=null) {
  const score=c=>height===null?c.total_cm:c.height_cm[height];
  const rank=c=>height===null?c.rank:c.height_rank[height];
  const max=height===null?data.chars[0].total_cm:data.heights[height].score_max_cm;
  const list=data.chars.filter(c=>matchesCharacterName(c,query));
  list.sort((a,b)=>rank(a)-rank(b));
  return list.map(c=>{
    const slot=selected.findIndex(p=>p.id===c.id);
    return `<button type="button" class="standing slot-${slot}" style="--score:${100*score(c)/max}%" title="#${rank(c)} · ${c.name} · ${score(c)} cm" data-inspect="${c.id}" aria-pressed="${slot>=0}"><small>#${rank(c)}</small>${face(c)}<span class="standing-name">${c.name}</span><i><em data-score="${score(c)}"></em></i><b>${score(c)} cm</b></button>`;
  }).join('') || `<p>${t.empty}</p>`;
}

export function distribution(data,t,selected,i) {
  const h=data.heights[i], max=h.score_max_cm;
  const x=n=>12+284*n/max;
  const laneEnds=[];
  const dots=[...data.chars].sort((a,b)=>a.height_cm[i]-b.height_cm[i]).map(c=>{
    const pos=x(c.height_cm[i]);
    let lane=laneEnds.findIndex(last=>pos-last>=9);
    if(lane<0) lane=laneEnds.length;
    laneEnds[lane]=pos;
    return {c,pos,lane};
  });
  const baseline=16+laneEnds.length*9;
  const series=selected.map((c,slot)=>`<span class="slot-${slot}"><strong>${c.name}</strong> · #${c.height_rank[i]} · ${c.height_cm[i]} cm</span>`).join('');
  const circles=dots.map(({c,pos,lane})=>{
    const slot=selected.findIndex(p=>p.id===c.id);
    return `<circle data-dot="${c.id}" class="slot-${slot}" cx="${pos}" cy="${baseline-lane*9-6}" r="${slot>=0?4.5:3.5}"><title>${c.name} · ${c.height_cm[i]} cm</title></circle>`;
  }).join('');
  return `<h3>${t.distribution}</h3><p class="chart-key">${series}</p>
    <svg class="dot-plot" role="img" aria-label="${t.distribution} · ${t.heights[i]}" viewBox="0 0 310 ${baseline+24}">
    <line x1="12" x2="296" y1="${baseline}" y2="${baseline}"/><line class="median" x1="${x(h.score_median_cm)}" x2="${x(h.score_median_cm)}" y1="2" y2="${baseline}"/>
    ${circles}<text x="12" y="${baseline+17}">0 cm</text><text text-anchor="end" x="296" y="${baseline+17}">${max} cm</text></svg>
    <small>${t.dotKey} · ${t.median} ${h.score_median_cm} cm</small>`;
}

export function sweepChart(data,t,selected,i,field,offset) {
  return data.chars.map(c=>{
    const score=c[field][i], slot=selected.findIndex(p=>p.id===c.id);
    const state=score===offset?'hit':score<offset?'past':'clear';
    return `<button type="button" data-inspect="${c.id}" class="sweep-face ${state} slot-${slot}" aria-pressed="${slot>=0}" aria-label="${c.name} · ${score} cm · ${t[state]}">${face(c)}<span>${c.name}</span><b>${state==='hit'?'● ':state==='past'?'› ':''}${score} cm</b></button>`;
  }).join('');
}

export function metricBars(labels,values,scale,unit) {
  return values.map((value,j)=>`<div class="measure-row slot-${j}"><span>${labels[j]}</span><i><em style="width:${100*value/scale}%"></em></i><b>${value} ${unit}</b></div>`).join('');
}

export function motionChart(data,t,selected,key) {
  const keys=['side_cm_frame12','side_cm_end','angle_deg_end'];
  const unit=key===keys[2]?'°':'cm';
  const scale=Math.max(...data.chars.flatMap(c=>[c.motion.cw[key],c.motion.ccw[key]]));
  return ['cw','ccw'].map(dir=>`<h4>${t[dir]}</h4>${metricBars(selected.map(c=>c.name),selected.map(c=>c.motion[dir][key]),scale,unit)}`).join('');
}

export function bodyChart(parts,t,frame) {
  const keys=['head','shoulders','pelvis','knees','ankles'];
  return metricBars(t.bodyLabels,keys.map(key=>parts[key][frame]/10),Math.max(...keys.flatMap(k=>parts[k]))/10,'cm');
}

export function scatterPlot(data,t,selected,i) {
  const limit=Math.max(...data.chars.flatMap(c=>[c.cw_cm[i],c.ccw_cm[i]]));
  const x=v=>44+226*v/limit, y=v=>248-226*v/limit;
  const ticks=[0,Math.floor(limit/2),limit];
  const grid=ticks.map(v=>`<path d="M${x(v)} 22V248 M44 ${y(v)}H270"/><text x="${x(v)}" y="265" text-anchor="middle">${v}</text><text x="36" y="${y(v)+4}" text-anchor="end">${v}</text>`).join('');
  const points=data.chars.map(c=>{
    const a=c.cw_cm[i], b=c.ccw_cm[i];
    return `<circle data-dot="${c.id}" cx="${x(a)}" cy="${y(b)}" r="4"><title>${c.name} · SSL ${a} cm · SSR ${b} cm</title></circle>`;
  }).join('');
  const rings=selected.map((c,j)=>`<circle class="selected-point s${j}" cx="${x(c.cw_cm[i])}" cy="${y(c.ccw_cm[i])}" r="${j?10:7}"/>`).join('');
  const labels=selected.map((c,j)=>`<span class="slot-${j}"><strong>${c.name}</strong> · SSL ${c.cw_cm[i]} / SSR ${c.ccw_cm[i]} cm</span>`).join('');
  return `<h3>${t.scatter}</h3><p>${t.scatterHint}</p><svg class="direction-plot" role="img" aria-label="${t.scatter} · ${t.heights[i]}" viewBox="0 0 300 290">
  <text x="8" y="13">SSR (cm)</text><text x="270" y="284" text-anchor="end">SSL (cm)</text>
  <g class="plot-grid">${grid}</g><path class="equal-line" d="M44 248L270 22"/>${points}${rings}</svg><p class="chart-key">${labels}</p>`;
}

export function heightMap(data,t,selected,i) {
  const max=Math.max(...data.heights.map(h=>h.score_max_cm));
  const x=score=>16+276*score/max;
  let top=8;
  const rows=data.heights.map((h,j)=>{
    const lanes=[];
    const dots=[...data.chars].sort((a,b)=>a.height_cm[j]-b.height_cm[j]).map(c=>{
      const px=x(c.height_cm[j]);
      let lane=lanes.findIndex(end=>px-end>=8);
      if(lane<0) lane=lanes.length;
      lanes[lane]=px;
      return {c,px,lane};
    });
    const base=top+22+lanes.length*7;
    const result=`<text x="16" y="${top+10}">${t.heights[j]} · ${h.sidestep_frame}F</text><path d="M16 ${base}H292"/>
      ${dots.map(({c,px,lane})=>`<circle data-dot="${c.id}" data-height="${j}" class="point-${selected.findIndex(s=>s.id===c.id)}" cx="${px}" cy="${base-5-lane*7}" r="3.4"><title>${c.name} · ${c.height_cm[j]} cm</title></circle>`).join('')}`;
    top=base+13;
    return result;
  }).join('');
  return `<h3>${t.mapTitle}</h3><p>${t.warning}</p><svg class="height-map" role="img" aria-label="${t.mapTitle}" viewBox="0 0 308 ${top+18}">${rows}<text x="16" y="${top+10}">0 cm</text><text text-anchor="end" x="292" y="${top+10}">${max} cm</text></svg>
    <p class="chart-key">${selected.map((c,j)=>`<span class="slot-${j}">${c.name} · ${t.heights[i]} #${c.height_rank[i]}</span>`).join('')}</p>`;
}

export function rankLines(data,t,selected,index) {
  const x=i=>34+i*72, y=rank=>19+(rank-1)*137/(data.characters-1);
  const line=c=>c.height_rank.map((rank,i)=>`${x(i)},${y(rank)}`).join(' ');
  const background=data.chars.map(c=>`<polyline data-dot="${c.id}" points="${line(c)}"><title>${c.name}</title></polyline>`).join('');
  const foreground=selected.map((c,slot)=>`<g class="line-${slot}"><polyline points="${line(c)}"/>${c.height_rank.map((rank,i)=>`<circle data-dot="${c.id}" data-height="${i}" cx="${x(i)}" cy="${y(rank)}" r="${i===index?5:3}"><title>${c.name} · ${t.heights[i]} · #${rank}</title></circle>`).join('')}</g>`).join('');
  return `<h3>${t.rankTrend}</h3><p>${t.rankHint}</p><svg class="rank-lines" role="img" aria-label="${t.rankTrend}" viewBox="0 0 346 182">
  <rect class="rank-band" x="${x(index)-12}" y="12" width="24" height="151" rx="5"/>
  ${[1,10,20,30,40].map(n=>`<path class="rank-grid" d="M34 ${y(n)}H322"/><text x="26" y="${y(n)+3}" text-anchor="end">#${n}</text>`).join('')}
  <path class="active-height" d="M${x(index)} 15V158"/>
  ${background}${foreground}${data.heights.map((h,i)=>`<text x="${x(i)}" y="177" text-anchor="middle">${h.height_cm}</text>`).join('')}</svg>
  <small>${t.height} (cm)</small><p class="chart-key">${selected.map((c,slot)=>`<span class="slot-${slot}">${c.name} · ${t.heights[index]} #${c.height_rank[index]}</span>`).join('')}</p>`;
}

export function framePlot(parts,t,frame) {
  const keys=['head','shoulders','pelvis','knees','ankles'];
  const max=Math.max(...keys.flatMap(k=>parts[k]))/10;
  const x=f=>34+f*20, y=mm=>155-126*mm/(max*10);
  const tracks=keys.map((k,i)=>`<g class="part-${i}"><polyline points="${parts[k].map((v,f)=>`${x(f)},${y(v)}`).join(' ')}"/><circle cx="${x(frame)}" cy="${y(parts[k][frame])}" r="3.5"/></g>`).join('');
  return `<svg class="frame-plot" role="img" aria-label="${t.bodyTitle}" viewBox="0 0 305 181">
    <text x="6" y="12">cm</text>${[0,20,40,60,80].map(v=>`<path class="rank-grid" d="M34 ${y(v*10)}H274"/><text x="28" y="${y(v*10)+3}" text-anchor="end">${v}</text>`).join('')}
    ${tracks}<path class="active-height" d="M${x(frame)} 21V155"/>
    ${parts.head.map((_,f)=>`<rect data-frame="${f}" x="${x(f)-10}" y="18" width="20" height="143" fill="transparent"/>`).join('')}
    ${[0,3,6,9,12].map(f=>`<text x="${x(f)}" y="175" text-anchor="middle">${f}F</text>`).join('')}</svg>`;
}

export function hitCoverage(data,t,key) {
  const total=data.characters*2;
  const known=data.first_hit_part_frame12[key].reduce((sum,p)=>sum+p.cells,0);
  return t.hitCoverage.replace('{total}',total).replace('{known}',known).replace('{unknown}',total-known);
}

const hitPositions={
  leftHip: [108, 125],
  rightHip: [82, 125],
  rightKnee: [76, 172],
  leftKnee: [115, 172],
  chest: [95, 78],
  leftHand: [155, 138],
  leftShoulder: [123, 64],
  rightShoulder: [67, 64],
  rightHand: [35, 138],
  leftElbow: [143, 100],
  head: [95, 29]
};

export function hitDiagram(data,t,key,selectedId=data.first_hit_part_frame12[key][0].id) {
  const list=data.first_hit_part_frame12[key], selected=list.find(p=>p.id===selectedId);
  const nodes=list.map(p=>{
    const [x,y]=hitPositions[p.id];
    return `<g data-hit-part="${p.id}" class="${p.id===selectedId?'active':''}"><title>${t.parts[p.id]} · ${p.cells}</title><circle class="target-area" cx="${x}" cy="${y}" r="16"/><circle class="hit-spot" cx="${x}" cy="${y}" r="${4+9*Math.sqrt(p.cells/43)}"/></g>`;
  }).join('');
  return `<p class="hit-coverage">${hitCoverage(data,t,key)}</p><div class="hit-map-layout"><svg class="hit-map" viewBox="12 3 166 215" role="img" aria-label="${t.front}">
  <g class="body-outline"><circle cx="95" cy="29" r="17"/><path d="M84 49L66 57Q58 61 53 75L38 107L29 135Q27 145 36 147L47 133L58 108L69 88L75 121L66 163L62 201Q63 208 75 208L85 173L95 142L104 174L114 208Q126 210 128 201L121 160L114 121L121 88L132 109L146 137Q151 148 159 143L155 131L145 101L135 73Q130 60 123 57L106 49Z"/></g>${nodes}</svg>
  <div class="hit-read"><small>${t.front}</small><strong>${t.parts[selected.id]}</strong><b>${selected.cells}<small> / ${data.characters*2}</small></b></div></div>
  <div class="part-options">${list.map(p=>`<button type="button" data-hit-part="${p.id}" aria-pressed="${p.id===selectedId}">${t.parts[p.id]} · ${p.cells}</button>`).join('')}</div>`;
}

export function sweepRuler(data,t,selected,i,field,n,max) {
  const x=v=>18+254*v/max;
  return `<svg class="sweep-ruler" role="img" aria-label="${t.offset} ${n} cm" viewBox="0 0 290 ${34+selected.length*26}">
  ${selected.map((c,j)=>{const v=c[field][i],y=18+j*26;return `<path class="rank-grid" d="M18 ${y}H272"/><path class="rail-${j}" d="M18 ${y}H${x(v)}"/><circle class="mark-${j}" cx="${x(v)}" cy="${y}" r="4"/>`;}).join('')}
  <path class="offset-line" d="M${x(n)} 4V${23+26*(selected.length-1)}"/><text x="18" y="${27+26*selected.length}">0 cm</text><text x="272" text-anchor="end" y="${27+26*selected.length}">${max} cm</text></svg>`;
}
