export function face(c) {
  const x=c.portrait%8, y=Math.floor(c.portrait/8);
  return `<span aria-hidden="true" class="fighter-face" style="background-position:${100*x/7}% ${100*y/5}%"></span>`;
}

export function distanceChart(data,t,chars,index) {
  const h=data.heights[index];
  const scale=Math.max(...data.chars.flatMap(c=>[...c.cw_cm,...c.ccw_cm]));
  const group=(label,field)=>`<div class="chart-group"><strong>${label}</strong>${chars.map((c,i)=>{
    const value=c[field][index];
    return `<div class="chart-row series-${i}"><span>${c.name}</span><span class="chart-track"><i data-bar="${field}-${i}" style="width:${100*value/scale}%"></i></span><b>${value} cm</b></div>`;
  }).join('')}</div>`;
  return `<p class="chart-caption"><strong>${t.heights[index]} · ${h.height_cm} cm</strong><span>${t.frame} · ${h.sidestep_frame}F</span></p>
    ${group(t.cw,'cw_cm')}${group(t.ccw,'ccw_cm')}`;
}

export function matchesCharacterName(character, query) {
  const search = query.trim().toLowerCase();
  return [character.ko, character.en, character.ja].some(name => name.toLowerCase().includes(search));
}

export function rankTable(chars, headings, labels, column, ascending, lang, search = '') {
  const value = (c, key) => {
    if (key === 'name') return c.name;
    if (key.startsWith('height')) return c.height_cm[Number(key.slice(6))];
    return c[key];
  };
  const rows = chars.filter(c => matchesCharacterName(c, search));
  rows.sort((a,b) => {
    const x = value(a,column), y = value(b,column);
    const order = typeof x === 'string' ? x.localeCompare(y,lang) : x-y;
    return ascending ? order : -order;
  });
  const head = headings.map(([key,label]) => {
    const active = key === column;
    return `<th scope="col"${active ? ` aria-sort="${ascending?'ascending':'descending'}"` : ''}><button data-sort="${key}">${label} ${active ? (ascending?'↑':'↓') : '↕'}</button></th>`;
  });
  return `<thead><tr>${head.join('')}</tr></thead><tbody>${rows.map(c => `<tr>${headings.map(([key]) => key === 'name' ? `<th scope="row"><button data-character="${c.id}">${face(c)}${c.name}</button></th>` : `<td>${value(c,key)}</td>`).join('')}</tr>`).join('') || `<tr><td colspan="${headings.length}">${labels.empty}</td></tr>`}</tbody>`;
}

export function heightSummary(data, t, i) {
  const h = data.heights[i];
  return `<p>${h.height_cm} cm · ${t.frame} ${h.sidestep_frame}</p>
    <div class="direction-share" aria-hidden="true">${[h.cw_wider,h.same,h.ccw_wider].map((n,j)=>`<i class="share-${j}" style="width:${100*n/data.characters}%"></i>`).join('')}</div>
    <p class="direction-count">${t.counts} · SSL <b>${h.cw_wider}</b> / ${t.same} <b>${h.same}</b> / SSR <b>${h.ccw_wider}</b></p>`;
}

export function heightRows(data,t,i) {
  const rows = [...data.chars].sort((a,b) => a.height_rank[i]-b.height_rank[i]);
  const direction = (c) => c.cw_cm[i] === c.ccw_cm[i] ? t.same : c.cw_cm[i] > c.ccw_cm[i] ? 'SSL' : 'SSR';
  return rows.map(c=>`<tr><td>${c.height_rank[i]}</td><th scope="row"><button data-character="${c.id}">${face(c)}${c.name}</button></th><td>${c.height_cm[i]}</td><td>${c.cw_cm[i]}</td><td>${c.ccw_cm[i]}</td><td>${direction(c)}</td></tr>`).join('');
}

export function profile(data, t, chars) {
  const rows = (label, read) => `<tr><th scope="row">${label}</th>${chars.map(c=>`<td>${read(c)}</td>`).join('')}</tr>`;
  const head = `<thead><tr><th>${t.name}</th>${chars.map(c=>`<th scope="col">${c.name}</th>`).join('')}</tr></thead>`;
  const bar = (n,max) => `<span class="distance"><i style="width:${100*n/max}%"></i></span>${n} cm`;
  const scale = Math.max(...data.chars.flatMap(c=>[...c.cw_cm,...c.ccw_cm]));
  return `<div class="table"><table>${head}<tbody>
    ${rows(t.rank,c=>c.rank)}${rows(t.total,c=>c.total_cm+' cm')}
    ${rows(t.cw,c=>c.cw_sum_cm+' cm')}${rows(t.ccw,c=>c.ccw_sum_cm+' cm')}
    ${rows(t.wider,c=>c.cw_sum_cm===c.ccw_sum_cm?t.same:c.cw_sum_cm>c.ccw_sum_cm?'SSL':'SSR')}
    ${rows(t.unique,c=>[c.unique_sidestep.cw?'SSL':'',c.unique_sidestep.ccw?'SSR':''].filter(Boolean).join(' / ') || t.common)}
    ${rows(t.big,c=>c.bigger_hurtbox?t.yes:t.no)}</tbody></table></div>
    <p class="note">${t.warning}</p><div class="table"><table>${head}
    ${data.heights.map((h,i)=>`<tbody><tr><th class="band" colspan="${chars.length+1}">${t.heights[i]} · ${h.height_cm} cm · ${h.sidestep_frame}F</th></tr>
    ${rows(t.score,c=>c.height_cm[i]+' cm')}${rows('SSL',c=>bar(c.cw_cm[i],scale))}${rows('SSR',c=>bar(c.ccw_cm[i],scale))}</tbody>`).join('')}</table></div>`;
}
