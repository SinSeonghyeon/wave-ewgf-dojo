import {face,matchesCharacterName,distanceChart,rankTable,heightSummary,heightRows,profile} from './tables.mjs';
import {hitDiagram,sweepRuler,framePlot,rankLines,heightMap,scatterPlot,standingChart,distribution,sweepChart,motionChart,bodyChart} from './explore.mjs';

export function mount(root,signal,selection) {
  const model=root.querySelector('template[data-sidestep-model]');
  const {parts,data,t,headings,lang}=JSON.parse(model.content.textContent);
  const el = id=>root.getElementById(id);
  let column='total_cm', ascending=false;
  const table=el('overall-table');
  const drawRank=()=>{table.innerHTML=rankTable(data.chars,headings,t,column,ascending,lang,el('char-search').value);};
  const selectedChars=()=>[el('first-char').value,el('second-char').value].filter(Boolean).map(id=>data.chars.find(c=>c.id===id));
  const drawChart=()=>{
    const height=Number(root.querySelector('[name="profile-height"]:checked').value);
    el('score-distribution').innerHTML=distribution(data,t,selectedChars(),height);
    const chart=el('distance-chart');
    const bars=()=>chart.querySelectorAll('[data-bar]');
    const previous=new Map([...bars()].map(bar=>[bar.dataset.bar,getComputedStyle(bar).width]));
    chart.innerHTML=distanceChart(data,t,selectedChars(),height);
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches && chart.getBoundingClientRect().width){
      bars().forEach(bar=>{
        const from=previous.get(bar.dataset.bar) ?? '0px';
        if(from!==getComputedStyle(bar).width){
          bar.animate([{width:from},{width:bar.style.width}],{duration:300,easing:'ease-out'});
        }
      });
    }
  };
  const drawSweep=()=>{
    const i=Number(el('choose-height').value), field=el('sweep-dir').value, range=el('sweep-offset');
    range.max=Math.max(...data.chars.map(c=>c[field][i]));
    const n=Number(range.value);
    el('offset-label').textContent=n+' cm';
    el('sweep-ruler').innerHTML=sweepRuler(data,t,selectedChars(),i,field,n,Number(range.max));
    for(const step of root.querySelectorAll('[data-offset-step]')){
      step.disabled=Number(step.dataset.offsetStep)<0?n===0:n===Number(range.max);
    }
    el('first-hit-jumps').innerHTML=selectedChars().map(c=>`<button type="button" data-jump="${c.id}" aria-pressed="${n===c[field][i]}">${c.name} · ${c[field][i]} cm</button>`).join('');
    el('sweep-grid').innerHTML=sweepChart(data,t,selectedChars(),i,field,n);
  };
  const drawStandings=()=>{
    el('standings').innerHTML=standingChart(data,t,selectedChars(),el('char-search').value);
    el('height-standing').innerHTML=standingChart(data,t,selectedChars(),'',Number(el('choose-height').value));
  };
  const drawMotion=()=>{el('motion-bars').innerHTML=motionChart(data,t,selectedChars(),el('motion-metric').value);};
  let target=el('first-char'), plot='rank';
  const dialog=el('roster-dialog');
  const drawPlot=()=>{
    for(const tab of root.querySelectorAll('[data-plot]')) tab.setAttribute('aria-pressed',String(tab.dataset.plot===plot));
    const height=Number(root.querySelector('[name="profile-height"]:checked').value);
    el('main-plot').innerHTML=({rank:rankLines,direction:scatterPlot,height:heightMap}[plot])(data,t,selectedChars(),height);
  };
  const filterTiles=()=>{
    const query=el('tile-search').value;
    let matches=0;
    for(const button of dialog.querySelectorAll('[data-pick]')){
      const c=data.chars.find(c=>c.id===button.dataset.pick);
      button.disabled=target===el('second-char') && !target.value && c.id===el('first-char').value;
      button.hidden=!matchesCharacterName(c,query);
      if(!button.hidden) matches++;
      button.setAttribute('aria-pressed',String(c.id===target.value));
    }
    el('tile-empty').hidden=matches>0;
  };
  const openPicker=button=>{
    target=button;
    el('roster-label').textContent=button===el('first-char')?t.one:t.two;
    el('clear-partner').hidden=button===el('first-char');
    el('tile-search').value='';
    filterTiles();
    button.focus({preventScroll:true});
    dialog.showModal();
    const active=dialog.querySelector('[aria-pressed=true]') || el('close-picker');
    active.focus();
  };
  el('first-char').onclick=e=>openPicker(e.currentTarget);
  el('second-char').onclick=e=>openPicker(e.currentTarget);
  el('tile-search').oninput=filterTiles;
  el('close-picker').onclick=()=>dialog.close();
  el('clear-partner').onclick=()=>{target.value='';drawProfile();dialog.close();};
  const drawProfile=()=>{
    const ids=[el('first-char').value,el('second-char').value];

    if(ids[1]===ids[0]) el('second-char').value='';
    const chars=selectedChars();
    for(const [i,slot] of ['first','second'].entries()){
      const c=chars[i];
      el(slot+'-rank').textContent=c?'#'+c.rank:'';
      const record=el(slot+'-record');
      record.hidden=!c;
      if(c) record.querySelector('b').textContent=c.total_cm;
    }
    el('first-name').textContent=chars[0].name;
    el('second-name').textContent=chars[1]?.name || t.none;
    el('first-face').innerHTML=face(chars[0]);
    el('second-face').innerHTML=chars[1]?face(chars[1]):'+';
    el('second-face').classList.toggle('empty-face',!chars[1]);
    for(const tile of root.querySelectorAll('.tier-tile')){
      tile.setAttribute('aria-pressed',String(tile.dataset.inspect===ids[0]));
      tile.classList.toggle('slot-0',tile.dataset.inspect===ids[0]);
      tile.classList.toggle('slot-1',tile.dataset.inspect===ids[1]);
    }
    el('profiles').innerHTML=profile(data,t,chars);
    drawChart();
    drawStandings();
    drawSweep();
    drawMotion();
    drawPlot();
  };
  let stopPlayback=()=>{};
  const play=(button,range,label,delay,draw)=>{
    const running=button.getAttribute('aria-pressed')==='true';
    stopPlayback();
    if(running) return;
    if(Number(range.value)>=Number(range.max)) range.value=range.min;
    draw();
    button.setAttribute('aria-pressed','true');
    button.textContent='Ⅱ '+t.pause;
    const timer=setInterval(()=>{
      range.stepUp();
      draw();
      if(Number(range.value)>=Number(range.max)) stopPlayback();
    },delay);
    stopPlayback=()=>{
      clearInterval(timer);
      button.setAttribute('aria-pressed','false');
      button.textContent='▶ '+label;
      stopPlayback=()=>{};
    };
  };
  const switchView=()=>{
    stopPlayback();
    const links=[...root.querySelectorAll('.data-tabs a')];
    const active=links.find(a=>a.hash===location.hash) || links[0];
    el('shared-picks').hidden=['#conditions','#first-hit'].includes(active.hash);
    for(const link of links){
      el(link.hash.slice(1)).hidden=link!==active;
      if(link===active) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
  };

  root.querySelector('.height-picker').onchange=()=>{drawChart();drawPlot();};
  el('char-search').oninput=()=>{drawRank();drawStandings();};
  el('sweep-dir').onchange=drawSweep;
  el('sweep-offset').oninput=()=>{stopPlayback();drawSweep();};
  el('motion-metric').onchange=drawMotion;
  const drawFrame=()=>{
    const f=Number(el('body-frame').value);
    el('frame-label').textContent=f+'F';
    el('body-bars').innerHTML=bodyChart(parts,t,f);
    el('frame-plot').innerHTML=framePlot(parts,t,f);
  };
  el('body-frame').oninput=()=>{stopPlayback();drawFrame();};
  el('play-frame').onclick=e=>play(e.currentTarget,el('body-frame'),t.playFrame,280,drawFrame);
  el('play-sweep').onclick=e=>play(e.currentTarget,el('sweep-offset'),t.playSweep,350,drawSweep);
  root.querySelector('.sweep-panel').ontoggle=e=>{if(!e.currentTarget.open) stopPlayback();};
  document.addEventListener('visibilitychange',()=>{if(document.hidden) stopPlayback();},{signal});
  signal?.addEventListener('abort',()=>stopPlayback(),{once:true});
  const drawHit=(partId)=>{
    const height=el('hit-height').value;
    el('hit-diagram').innerHTML=hitDiagram(data,t,height,partId);
    for(const group of root.querySelectorAll('[data-hit-height]')) group.hidden=group.dataset.hitHeight!==height;
  };
  el('hit-height').onchange=()=>drawHit();
  el('choose-height').onchange=e=>{
    const height=Number(e.target.value);
    el('height-summary').innerHTML=heightSummary(data,t,height);
    el('height-rows').innerHTML=heightRows(data,t,height);
    drawSweep();
    drawStandings();
  };
  el('first-char').onchange=el('second-char').onchange=drawProfile;
  el('sidestep').onclick=e=>{
    const part=e.target.closest('[data-hit-part]');
    if(part){
      drawHit(part.dataset.hitPart);
      if(part.tagName==='BUTTON') el('hit-diagram').querySelector('button[aria-pressed=true]').focus({preventScroll:true});
      return;
    }
    const frame=e.target.closest('[data-frame]');
    if(frame){stopPlayback();el('body-frame').value=frame.dataset.frame;drawFrame();return;}
    const item=e.target.closest('[data-dot],[data-inspect],[data-character]');
    if(item){
      const id=item.dataset.dot || item.dataset.inspect || item.dataset.character;
      const height=item.closest('#by-height') ? el('choose-height').value : item.dataset.height;
      if(height!==undefined) root.querySelectorAll('[name=profile-height]')[height].checked=true;
      if(el('second-char').value===id) el('second-char').value=el('first-char').value;
      el('first-char').value=id;
      const parent=item.parentElement;
      drawProfile();
      if(item.dataset.inspect) parent.querySelector(`[data-inspect="${id}"]`)?.focus({preventScroll:true});
      return;
    }
    const button=e.target.closest('button');
    if(!button) return;
    if(button.dataset.plot){
      plot=button.dataset.plot;
      drawPlot();
      return;
    }
    if(button.dataset.offsetStep || button.dataset.jump){
      stopPlayback();
      const range=el('sweep-offset');
      if(button.dataset.jump){
        const c=data.chars.find(c=>c.id===button.dataset.jump);
        range.value=c[el('sweep-dir').value][Number(el('choose-height').value)];
      }else{
        range.value=Number(range.value)+Number(button.dataset.offsetStep);
      }
      drawSweep();
      if(button.dataset.jump) el('first-hit-jumps').querySelector(`[data-jump="${button.dataset.jump}"]`).focus();
      return;
    }
    if(button.dataset.pick){
      const other=el(target===el('first-char')?'second-char':'first-char');
      if(other.value===button.dataset.pick && target.value) other.value=target.value;
      if(target===el('second-char') && !target.value && other.value===button.dataset.pick) return;
      target.value=button.dataset.pick;
      drawProfile();
      dialog.close();
    }else if(button.dataset.sort){
      const key=button.dataset.sort;
      ascending=key===column ? !ascending : key==='name'||key==='rank';
      column=key;
      drawRank();
      table.querySelector(`[data-sort="${key}"]`).focus();
    }
  };
  root.querySelector('.data-tabs').onclick=e=>{
    const link=e.target.closest('a');
    if(!link || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if(location.hash!==link.hash) history.pushState(history.state,'',link.hash);
    switchView();
  };
  window.addEventListener('hashchange',switchView,{signal});
  if(selection){
    el('first-char').value=selection.comparison.first;
    el('second-char').value=selection.comparison.second;
    root.querySelectorAll('[name=profile-height]')[selection.comparison.height].checked=true;
    plot=selection.comparison.plot;
    column=selection.overall.column;
    ascending=selection.overall.ascending;
    el('char-search').value=selection.overall.search;
    table.closest('details').open=selection.overall.open;
    drawRank();
    el('choose-height').value=selection.byHeight.height;
    el('sweep-dir').value=selection.byHeight.direction;
    el('choose-height').dispatchEvent(new Event('change'));
    // The restored height and direction determine the slider maximum.
    el('sweep-offset').value=selection.byHeight.offset;
    root.querySelector('.sweep-panel').open=selection.byHeight.open;
    el('motion-metric').value=selection.motion.metric;
    el('body-frame').value=selection.motion.frame;
    drawFrame();
    el('hit-height').value=selection.firstHit.height;
  }
  drawHit(selection?.firstHit.partId);
  drawProfile();
  switchView();
  el('sidestep').classList.add('tabs-ready');
  el('sidestep-controls').disabled=false;
  return {
    syncLocation:switchView,
    selection:()=>({
      overall:{search:el('char-search').value,column,ascending,open:table.closest('details').open},
      comparison:{
        plot,
        first:el('first-char').value,
        second:el('second-char').value,
        height:root.querySelector('[name=profile-height]:checked').value
      },
      byHeight:{
        height:el('choose-height').value,
        direction:el('sweep-dir').value,
        offset:el('sweep-offset').value,
        open:root.querySelector('.sweep-panel').open
      },
      motion:{metric:el('motion-metric').value,frame:el('body-frame').value},
      firstHit:{
        height:el('hit-height').value,
        partId:el('hit-diagram').querySelector('button[aria-pressed="true"]').dataset.hitPart
      }
    })
  };
}
