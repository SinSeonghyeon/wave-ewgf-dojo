// Only user-submitted nickname searches reach Wavu. Cache public candidate lists in this isolate.
import {busyResponse,decodeWavuText,fetchWavu,readWavuHTML} from './wavu-html.js';
const RESULTS_TTL = 5 * 60000;
const resultsCache = new Map();
const MAX_BYTES = 512 * 1024;

// `complete` is false for the first MAX_BYTES of an oversized page. Its complete rows still count once the results section began.
export function wavuCandidates(html, complete = true) {
  // Parse only the public results section. The page also contains links outside of the player list.
  const marker = /<div\s+id=["']search-results["']\s*>/i.exec(html);
  let end = marker ? html.indexOf('</main>', marker.index) : -1;
  if (marker && end < 0 && !complete) end = html.length;
  if (end < 0) throw new Error('results');
  const section = html.slice(marker.index + marker[0].length, end);
  const table = /<tbody\b[^>]*>([\s\S]*?)<\/tbody>/i.exec(section) || (!complete && /<tbody\b[^>]*>([\s\S]*)$/i.exec(section));
  if (!table) {
    if (/<div\b[^>]*>\s*No players found for\s+⟨[^<]*⟩\s*<\/div>/i.test(section)) return [];
    throw new Error('results');
  }
  const players = new Map();
  // Only complete <tr>…</tr> rows match, so a row cut off by the size limit is dropped.
  for (const row of table[1].matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
    const link = /<a\s+href=["']\/player\/([A-Za-z0-9]{12})["']\s*>([^<]+)<\/a>/i.exec(row[1]);
    if (!link) throw new Error('profile');
    const name = decodeWavuText(link[2]);
    if (!name || name.length > 256) throw new Error('name');
    const platform = /<title>\s*(steam|playstation|xbox)\s*<\/title>/i.exec(row[1]);
    players.set(link[1], {id:link[1], name, platform:platform?.[1].toLowerCase() || null});
    if (players.size >= 50) break;
  }
  if (!players.size) throw new Error('results');
  return [...players.values()];
}

export async function searchPlayers(query, now) {
  const cached = resultsCache.get(query);
  if (cached && now >= cached.at && now - cached.at < RESULTS_TTL) return Response.json({players:cached.players});
  const url = new URL('https://wank.wavu.wiki/player/search');
  url.searchParams.set('q', query);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetchWavu(url, {headers:{accept:'text/html'}, redirect:'error', signal:controller.signal}, now);
    const {text, complete} = await readWavuHTML(response, MAX_BYTES, true);
    const players = wavuCandidates(text, complete);
    // Wavu also matches platform aliases. Put exact current nicknames first; retain Wavu's order within each group.
    const nameKey = query.toLowerCase();
    players.sort((a,b) => Number(b.name.toLowerCase() === nameKey) - Number(a.name.toLowerCase() === nameKey));
    if (resultsCache.size >= 128 && !cached) resultsCache.delete(resultsCache.keys().next().value);
    resultsCache.set(query, {at:now, players});
    return Response.json({players});
  } catch (error) {
    if (error.message === 'busy') return busyResponse();
    return controller.signal.aborted
      ? Response.json({error:'timeout'}, {status:504})
      : Response.json({error:'upstream'}, {status:502});
  } finally {
    clearTimeout(timer);
    controller.abort(); // stop unread bytes on size, content-type or status failure
  }
}
