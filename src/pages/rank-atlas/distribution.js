// Tekken 8 replay codes run from the lowest to highest rank, including ranks with zero observations.
const TEKKEN_8_RANK_COLORS = ['#99a6ae','#99a6ae','#99a6ae','#54b4cb','#64c1d1','#71d1d5','#46956e','#52a77b','#66b887','#c6ad54','#dabc58','#e9ce65','#bf803e','#d58e49','#e59e57','#c85d62','#da6670','#ee7d80','#9063b8','#a075c8','#b78bd5','#437fa9','#4c97c1','#5aaaca','#70bcd8','#baa45c','#d4b65e','#d99b59','#eda868','#c86370','#d26c7e','#d67b90','#dd88a4','#e596b7','#e5a4cb','#dfb5d6','#ded1e4','#f2e5fa'];

function tekken8RankDistribution(counts) {
  const total=counts.reduce((sum,count)=>sum+count,0);
  let atOrAbove=total;
  const rows=counts.map((count,code)=>{
    const row={code,count,color:TEKKEN_8_RANK_COLORS[code],share:total?100*count/total:0,top:total?100*atOrAbove/total:0};
    atOrAbove-=count;
    return row;
  });
  return {total,rows};
}

function setRankSprite(element,game,spriteRoot) {
  if (spriteRoot) {
    const file=game===7?'t7-badges.webp':'badges.webp';
    const url=new URL(spriteRoot+file,document.baseURI);
    element.style.setProperty('--rank-sprite','url('+JSON.stringify(url.href)+')');
  }
}

function rankArtwork(game,rank,spriteRoot='') {
  function icon(level) {
    const element=document.createElement('span');
    element.className='rank-atlas-icon rank-badge t'+game;
    element.setAttribute('aria-hidden','true');
    element.style.setProperty('--badge-index',level);
    return element;
  }
  let art;
  if (rank.lastLevel===undefined) {
    art=icon(rank.level);
  } else {
    art=document.createElement('span');
    art.className='rank-atlas-group badge-group';
    art.setAttribute('aria-hidden','true');
    for (let level=rank.level;level<=rank.lastLevel;level++) art.append(icon(level));
  }
  setRankSprite(art,game,spriteRoot);
  return art;
}

// Ranges arrive strongest first; the visible strip runs from beginner at the left to the highest rank at the right.
function createRankBand(game,ranks,describe,spriteRoot='') {
  const band=document.createElement('div'), segments=new Map();
  band.className='rank-atlas-band band';
  setRankSprite(band,game,spriteRoot);
  for (const rank of ranks.slice().reverse()) {
    const node=document.createElement('i');
    node.className='segment';
    node.dataset.rank=rank.name;
    node.dataset.rankCode=rank.level;
    node.append(rankArtwork(game,rank));
    node.style.width=(rank.hi-rank.lo)+'%';
    node.style.backgroundColor=rank.color;
    node.title=describe(rank);
    segments.set(rank,node);
    band.append(node);
  }
  const cursor=document.createElement('i');
  cursor.className='cursor';
  cursor.hidden=true;
  band.append(cursor);
  let previous;
  function select(rank,percentile) {
    cursor.hidden=!Number.isFinite(percentile);
    if (!cursor.hidden) band.style.setProperty('--cut-left',(100-percentile)+'%');
    if (rank!==previous) {
      segments.get(previous)?.classList.remove('is-hit');
      segments.get(rank)?.classList.add('is-hit');
      previous=rank;
    }
  }
  return {band,segments,select};
}
