// One player's games in one 700-second interval of Wavu's documented replay feed (GET /api/replays?before=…).
// A busy interval is ~2.3 MB / ~4,000 rows, and parsing all of it exceeds the free-plan CPU limit. So the feed is only
// scanned for the quoted Tekken ID and the rows around each hit are parsed; any surprise falls back to the full parse.
import {busyResponse,fetchWavu} from './wavu-html.js';
const WINDOW_SECONDS = 700, MAX_BYTES = 8 * 1024 * 1024, ROW_CHARS = 4096;
const ID = /^[A-Za-z0-9]{12}$/;
// Raw text of the last interval read in this isolate. Another player in the same interval is extracted without a refetch.
// No timers refresh it, and holding one interval bounds isolate memory.
let last = null;

function selection(params, now) {
  const id = params.get('id'), raw = params.get('before'), before = Number(raw);
  for (const key of new Set(params.keys())) {
    if (!['id','before','feed'].includes(key) || params.getAll(key).length!==1) return null;
  }
  if (!ID.test(id || '') || !/^\d{1,10}$/.test(raw || '') || before < WINDOW_SECONDS || before > Math.floor(now/1000)) return null;
  if (params.has('feed') && params.get('feed')!=='replays') return null;
  return {id, before};
}

// These decimal identifiers exceed Number.MAX_SAFE_INTEGER. Preserve their source digits.
const quoteIds = text => text.replace(/("(?:p[12]_)?user_id"\s*:\s*)(\d+)(?=\s*[,}])/g, '$1"$2"');
const isPlayer = (id, name) => typeof id==='string' && ID.test(id) && typeof name==='string';
const valid = (row, before) => !!row && typeof row==='object' && Number.isInteger(row.battle_at) &&
  row.battle_at > before-WINDOW_SECONDS && row.battle_at <= before &&
  isPlayer(row.p1_polaris_id,row.p1_name) && isPlayer(row.p2_polaris_id,row.p2_name);

// The row object around text[from, to). A name may contain '{' or '}', so try the nearest braces outward until a slice parses.
function rowAround(text, from, to) {
  for (let start = text.lastIndexOf('{',from), s = 0; start >= 0 && s < 4 && from-start < ROW_CHARS; start = text.lastIndexOf('{',start-1), s++) {
    for (let end = text.indexOf('}',to), e = 0; end >= 0 && e < 8 && end-start < ROW_CHARS; end = text.indexOf('}',end+1), e++) {
      try {
        const row = JSON.parse(quoteIds(text.slice(start,end+1)));
        if (row && typeof row==='object' && !Array.isArray(row)) return {row, end:end+1};
      } catch {}
    }
  }
  return null;
}

// Rows of `id` found by their quoted ID, or null when any row cannot be isolated or validated (the caller then parses everything).
// The first and last rows are validated as well, so an empty result still shows the feed is the requested interval.
function extract(text, id, before) {
  const first = text.indexOf('{'), close = text.lastIndexOf('}');
  if (first < 0) return /^\[\s*\]$/.test(text) ? [] : null;
  for (const [from,to] of [[first,first+1],[close,close]]) {
    if (!valid(rowAround(text,from,to)?.row, before)) return null;
  }
  const rows = [], needle = '"'+id+'"';
  for (let at = text.indexOf(needle); at >= 0;) {
    const found = rowAround(text, at, at+needle.length);
    if (!valid(found?.row, before)) return null;
    if (found.row.p1_polaris_id===id || found.row.p2_polaris_id===id) rows.push(found.row);
    at = text.indexOf(needle, found.end); // later hits inside the same row are the same row
  }
  return rows;
}

function playerRows(entry, id) {
  if (!entry.rows) {
    const rows = extract(entry.text, id, entry.before);
    if (rows) return rows;
    const all = JSON.parse(quoteIds(entry.text));
    if (!Array.isArray(all) || !all.every(row=>valid(row,entry.before))) throw new Error('format');
    entry.rows = all; // validated in full: later players of this interval filter it directly
  }
  return entry.rows.filter(row=>row.p1_polaris_id===id || row.p2_polaris_id===id);
}

async function readFeed(before, now) {
  const controller = new AbortController();
  const timer = setTimeout(()=>controller.abort(),5000);
  try {
    const url = new URL('https://wank.wavu.wiki/api/replays');
    url.searchParams.set('before',String(before));
    const response = await fetchWavu(url,{redirect:'error',signal:controller.signal,
      headers:{accept:'application/json','accept-encoding':'gzip'}},now);
    if (!response.ok || !/^application\/json\b/i.test(response.headers.get('content-type') || '') ||
        Number(response.headers.get('content-length')) > MAX_BYTES || !response.body) throw new Error('upstream');
    const reader = response.body.getReader(), decoder = new TextDecoder();
    let bytes = 0, text = '';
    try {
      for (;;) {
        const {value,done} = await reader.read();
        if (done) break;
        bytes += value.byteLength;
        if (bytes > MAX_BYTES) throw new Error('size');
        text += decoder.decode(value, {stream:true});
      }
    } finally { reader.releaseLock(); }
    text = (text + decoder.decode()).trim();
    if (text[0]!=='[' || text.at(-1)!==']') throw new Error('format');
    return {before, at:now, text, rows:null};
  } catch (error) {
    throw new Error(error.message==='busy' ? 'busy' : controller.signal.aborted ? 'timeout' : 'upstream');
  } finally {
    clearTimeout(timer);
    controller.abort();
  }
}

export async function playerWindow(params, request, env, now, {limited,ip}) {
  const input = selection(params,now);
  if (!input) return Response.json({error:'query'},{status:400});
  if (await limited(env,'PLAYER_RANK_LIMIT','player-window:'+ip(request))) return Response.json({error:'rate'},{status:429});
  const {id,before} = input, after = before-WINDOW_SECONDS;
  let entry = last && last.before===before && now>=last.at && now-last.at<90000 ? last : null;
  try {
    if (!entry) {
      // One budget shared by every visitor at this Cloudflare location keeps the replay feed near Wavu's suggested pace
      // (about one request a second). Over budget, the viewer pauses its rank queue and resumes later.
      if (await limited(env,'WAVU_REPLAY_LIMIT','wavu-replays')) return busyResponse();
      entry = await readFeed(before,now);
    }
    const replays = playerRows(entry,id);
    last = entry;
    return Response.json({before, after, source:{replays:'ok'}, replays});
  } catch (error) {
    if (last===entry) last = null;
    if (error.message==='busy') return busyResponse();
    const status = error.message==='timeout' ? 'timeout' : 'upstream';
    return Response.json({before, after, source:{replays:status}, replays:[], error:status},{status:status==='timeout' ? 504 : 502});
  }
}
