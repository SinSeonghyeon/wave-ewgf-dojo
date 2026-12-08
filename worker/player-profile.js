// Wavu's public Games profile contains the character counters and a page of matches.
// Read its text fields only. Never serve imported markup or follow a supplied URL.
import {busyResponse,decodeWavuText,fetchWavu,readWavuHTML} from './wavu-html.js';
const PROFILE_LIMIT = 2 * 1024 * 1024;
const cache = new Map();
const idPattern = /^[a-zA-Z0-9]{12}$/;
const invalid = () => { throw new Error('upstream'); };

function realText(value) {
  if (typeof value!=='string' || value.length>1024) invalid();
  const text = decodeWavuText(value);
  if (!text || text.length>256) invalid();
  return text;
}

function timestamp(source, func) {
  const value = source.match(func)?.[1];
  if (!value) invalid();
  return Number(value);
}

function ratingsOf(section) {
  const parts = section.split(/<div\s+class="rating"\s*>/i).slice(1);
  if (!parts.length || parts.length>128 || (section.match(/class="games"/g)||[]).length!==parts.length) invalid();
  const seen = new Set();
  return parts.map(card=>{
    const character = realText(card.match(/<div class="char">\s*([^<]+)<\/div>/i)?.[1]);
    const count = card.match(/<div class="games">\s*([0-9,]+)\s+games?\s*<\/div>/i);
    const mu = card.match(/<div class="mu">\s*μ\s*(-?\d+(?:\.\d+)?)\s*<\/div>/i);
    const sigma = card.match(/<div class="sigma">\s*<sup>\s*σ(?:²|2)\s*(\d+(?:\.\d+)?)\s*<\/sup>/i);
    const lastSeen = timestamp(card, /\bprintDate\((\d{10})\)/);
    if (!count || !mu || !sigma || seen.has(character)) invalid();
    const games = Number(count[1].replace(/,/g,''));
    if (!Number.isSafeInteger(games)) invalid();
    seen.add(character);
    return {character,games,rating:Number(mu[1]),deviation:Number(sigma[1]),lastSeen};
  });
}

function matchSide(cell) {
  if (!cell) invalid();
  const player = /<span class="player">\s*<a href="\/player\/([a-z0-9]{12})">([^<]+)<\/a>/i.exec(cell);
  if (!player) invalid();
  const character = realText(cell.match(/<span class="char">([^<]+)<\/span>/i)?.[1]);
  const rating = cell.match(/<span class="rating">\s*(-?\d+)\??\s*</i);
  const change = cell.match(/<span class="(?:win|lose|draw)">\s*([+-]?\d+)\s*<\/span>/i);
  return {id:player[1],name:realText(player[2]),character,rating:rating ? Number(rating[1]) : null,change:change ? Number(change[1]) : null};
}

export function parsePlayerProfile(html,id,before=null) {
  const main = /<main\b[^>]*>([\s\S]*?)<\/main>/i.exec(html)?.[1];
  if (!main) invalid();
  const missing = /<p>\s*Player with TEKKEN ID (.*?) not found\.\s*<\/p>/i.exec(main);
  if (missing && decodeWavuText(missing[1]) === "'"+id+"'") throw new Error('player');
  const header = /<div class="player-meta">([\s\S]*?)<div class="player-ratings">/i.exec(main);
  const section = /<div class="player-ratings">([\s\S]*?)<div class="player-tabs">/i.exec(main);
  const body = /<div class="game-list">\s*<table\b[^>]*>([\s\S]*?)<\/table>/i.exec(main);
  if (!header || !section || !body) invalid();
  const pola = /<span class="pola">\s*<a href="\/player\/([a-z0-9]{12})">/i.exec(header[1]);
  if (pola?.[1]!==id) invalid();
  const name = realText(header[1].match(/<div class="name">([^<]+)<\/div>/i)?.[1]);
  const platform = header[1].match(/<title>\s*(steam|playstation|xbox)\s*<\/title>/i)?.[1].toLowerCase() || null;
  const ratings = ratingsOf(section[1]);
  const matches = [];
  let previous = before ?? Infinity;
  for (const row of body[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const cells = row[1];
    const at = timestamp(cells, /\bprintDateTime\((\d{10})\)/);
    const left = matchSide(cells.match(/<td class="left">([\s\S]*?)<\/td>/i)?.[1]);
    const right = matchSide(cells.match(/<td class="right">([\s\S]*?)<\/td>/i)?.[1]);
    const rounds = cells.match(/<td class="result">\s*([0-3])\s*[-–]\s*([0-3])\s*<\/td>/i);
    if (at>previous || left.id===right.id || (left.id!==id && right.id!==id) || matches.length>=500) invalid();
    matches.push({at,left,right,leftRounds:rounds ? Number(rounds[1]) : null,rightRounds:rounds ? Number(rounds[2]) : null});
    previous = at;
  }
  const tail = main.slice(body.index+body[0].length);
  const showing = tail.match(/\b(?:Showing|Found) (\d+) games?\./i);
  if (!showing || Number(showing[1])!==matches.length) invalid();
  const next = /<a\b[^>]*\bhref="([^"]+)"[^>]*>\s*Next page\s*<\/a>/i.exec(tail);
  let nextBefore = null;
  if (next) {
    const cursor = /^\/player\/([a-z0-9]{12})\?before=(\d{10})$/i.exec(next[1]);
    if (cursor?.[1]!==id || !matches.length) invalid();
    nextBefore = Number(cursor[2]);
    if (nextBefore>previous || (before!==null && nextBefore>=before)) invalid();
  }
  return {id,name,platform,ratings,matches,nextBefore};
}

export async function playerProfile(params,request,env,now,{limited,ip}) {
  const id=params.get('id') || '', cursor=params.get('before');
  const before=cursor===null ? null : Number(cursor);
  if (!idPattern.test(id) || params.getAll('id').length!==1 || params.getAll('before').length>1 ||
      (cursor!==null && (!/^\d{10}$/.test(cursor) || before>Math.floor(now/1000)))) return Response.json({error:'query'},{status:400});
  if (await limited(env,'NICK_LIMIT','player-profile:'+ip(request))) return Response.json({error:'rate'},{status:429});
  const key=id+':'+(before ?? ''), cached=cache.get(key);
  if (cached && now>=cached.at && now-cached.at<300000) return Response.json(cached.profile);
  const url=new URL('https://wank.wavu.wiki/player/'+id);
  if (before!==null) url.searchParams.set('before',String(before));
  const controller=new AbortController();
  const timeout=setTimeout(()=>controller.abort(),8000);
  try {
    const response=await fetchWavu(url,{redirect:'error',signal:controller.signal,headers:{accept:'text/html'}},now);
    if (response.status===404) throw new Error('player');
    const profile=parsePlayerProfile((await readWavuHTML(response,PROFILE_LIMIT)).text,id,before);
    if (!cached && cache.size>=16) cache.delete(cache.keys().next().value);
    cache.set(key,{at:now,profile});
    return Response.json(profile);
  } catch (error) {
    if (error.message==='busy') return busyResponse();
    if (controller.signal.aborted) return Response.json({error:'timeout'},{status:504});
    if (error.message==='player') return Response.json({error:'player'},{status:404});
    return Response.json({error:'upstream'},{status:502});
  } finally { clearTimeout(timeout);controller.abort(); }
}
