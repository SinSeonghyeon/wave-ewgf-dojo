/* ---------- Record viewer data (no DOM) ---------- */
// Plain-data helpers for 35-player-viewer.js: profile rows, replay windows, the device store and outcome tallies.
// They take and return plain objects and never touch the page, so tests/player-records.test.cjs runs them in node:vm.

// A rank or Tekken power seen in a past replay never changes. Keep them for recent players on this device so
// reopening a player only asks Wavu about newer matches.
const VIEWER_STORE_KEY = 'mishima-dojo.viewer-ranks.v1';
const VIEWER_STORE_PLAYERS = 30;
const VIEWER_STORE_POWER_DAYS = 200;
const VIEWER_STORE_POWER_CHECKED = 400;

function viewerValidId(id) { return typeof id==='string' && /^[a-z0-9]{12}$/i.test(id); }
function viewerValidTime(n) { return Number.isSafeInteger(n) && n>0 && n<8640000000000; }
function viewerValidRounds(n) { return Number.isInteger(n) && n>=0 && n<=3; }
function viewerOutcome(won,lost) {
  return !viewerValidRounds(won)||!viewerValidRounds(lost)?'unknown':won>lost?'win':won<lost?'loss':'draw';
}
function viewerUtcDay(at) { return new Date(at*1000).toISOString().slice(0,10); }
// A replay window covers the 700 seconds up to and including its `before` time.
function viewerContainsTime(before,at) { return before>=at && before-700<at; }
// Wavu can spell one character differently on rating cards and match rows. Compare by this key.
function viewerRankKey(character) { return viewerFighterKeys.get(viewerNameKey(character)) || viewerNameKey(character); }
function viewerSameCharacter(a,b) { return !!a && !!b && viewerRankKey(a)===viewerRankKey(b); }

// A profile match row seen from the player `id`. The key identifies the match across history pages.
function viewerPerspective(row,id) {
  const left=row.left.id===id;
  const mine=left?row.left:row.right, other=left?row.right:row.left;
  const won=left?row.leftRounds:row.rightRounds, lost=left?row.rightRounds:row.leftRounds;
  return {at:row.at,mine,other,won,lost,outcome:viewerOutcome(won,lost),
    key:JSON.stringify([row.at,mine.id,other.id,mine.character,other.character])};
}

// Throws Error('network') unless a /players/profile response for `id` is well formed and every match involves `id`.
function viewerCheckProfile(data,id) {
  const side=p=>p && viewerValidId(p.id) && typeof p.name==='string' && typeof p.character==='string' && p.character.trim();
  const rounds=n=>n===null || viewerValidRounds(n);
  if (!data || data.id!==id || typeof data.name!=='string' || !Array.isArray(data.ratings) || !Array.isArray(data.matches) ||
      !data.ratings.every(r=>r && typeof r.character==='string' && r.character.trim() && Number.isSafeInteger(r.games) && r.games>=0) ||
      !data.matches.every(r=>r && viewerValidTime(r.at) && side(r.left) && side(r.right) && r.left.id!==r.right.id &&
        (r.left.id===id || r.right.id===id) && rounds(r.leftRounds) && rounds(r.rightRounds)) ||
      !(data.nextBefore==null || viewerValidTime(data.nextBefore))) throw Error('network');
}

// An empty profile from a checked first profile page: one rating card per character, most games first. `allRanks` turns
// true once every character's rank was queued (see viewerRankTargets).
function viewerNewProfile(data) {
  const ratings=[...new Map(data.ratings.map(r=>[r.character,r])).values()].sort((a,b)=>b.games-a.games||a.character.localeCompare(b.character));
  return {id:data.id,name:data.name,platform:data.platform,ratings,matches:[],keys:new Map(),nextBefore:null,
    ranks:new Map(),rankState:new Map(),rankChecked:new Map(),peak:null,powerDays:new Map(),powerRequests:new Map(),powerAnchors:[],
    allRanks:false};
}

// Adds a checked profile page (`before` is its history cursor, or empty for the first page). A known score replaces an
// unknown one for the same match. Matches stay newest first.
function viewerMergeMatches(profile,data,before) {
  for (const raw of data.matches) {
    const row=viewerPerspective(raw,profile.id);
    const priorRow=profile.keys.get(row.key);
    if (!priorRow) { profile.keys.set(row.key,row); profile.matches.push(row); }
    else if (priorRow.outcome==='unknown' && row.outcome!=='unknown') Object.assign(priorRow,row);
  }
  profile.matches.sort((a,b)=>b.at-a.at);
  // Keep one request anchor per UTC play day, even across history pages.
  const days=new Set();
  profile.powerAnchors=profile.matches.filter(row=>{
    const day=viewerUtcDay(row.at);
    if (days.has(day)) return false;
    days.add(day);
    return true;
  });
  profile.nextBefore=data.nextBefore && (!before || data.nextBefore<before)?data.nextBefore:null;
}

// When a character was last seen: its newest loaded match, or the rating card's lastSeen when that is newer (row null).
function viewerRankAnchor(profile,character) {
  const row=profile.matches.find(m=>viewerSameCharacter(m.mine.character,character));
  const lastSeen=profile.ratings.find(r=>viewerSameCharacter(r.character,character))?.lastSeen;
  const at=Math.max(row?.at||0,viewerValidTime(lastSeen)?lastSeen:0);
  return {row:row?.at===at?row:null,at};
}
// Rows the roster shows before "all characters" is opened, and the most played characters whose rank loads by itself.
const VIEWER_ROSTER_TOP = 5;
// Characters whose rank a newly opened profile looks up by itself: the most played ones (the rows shown first in the
// default games order) and the one with the highest rating - 2 * deviation, so the observed peak and the distribution
// marker are not understated. The deviation keeps out a character with a few games and a high but uncertain rating.
// `all` asks for every rating card and the character of the newest match instead. One name per character key, in
// rating-card spelling when both exist. Rank order and the full roster need `all`.
function viewerRankTargets(profile,all=false) {
  const floor=r=>r.rating-2*r.deviation;
  const top=profile.ratings.filter(r=>Number.isFinite(r.rating) && Number.isFinite(r.deviation))
    .sort((a,b)=>floor(b)-floor(a)||b.games-a.games)[0];
  const names=all ? [...profile.ratings.map(r=>r.character),profile.matches[0]?.mine.character] :
    [...profile.ratings.slice().sort((a,b)=>b.games-a.games).slice(0,VIEWER_ROSTER_TOP).map(r=>r.character),top?.character];
  const targets=new Map();
  for (const name of names) if (name && !targets.has(viewerRankKey(name))) targets.set(viewerRankKey(name),name);
  return [...targets.values()];
}
function viewerNewestRankAnchor(profile) {
  const row=profile.matches[0];
  const recent=profile.ratings.filter(r=>viewerValidTime(r.lastSeen)).sort((a,b)=>b.lastSeen-a.lastSeen)[0];
  if (row && (!recent || row.at>=recent.lastSeen)) return {row,character:row.mine.character,at:row.at};
  return recent ? {row:null,character:recent.character,at:recent.lastSeen} : null;
}

// Applies one replay window to a profile: the newest rank per character, the highest rank seen (peak) and the highest
// within `season` (seasonPeak, skipped when season is null), each UTC day's last ranked Tekken power, and scores the
// profile page left unknown. A replay of another player, or with an opponent other than the one known at that time, is
// ignored. Returns whether a score changed and, by match key, the replay matched to each row (exactly one per row).
function viewerApplyReplays(profile,replays,season) {
  const mine=profile.id, byTime=new Map(), knownOpponents=new Map();
  for (const row of profile.matches) {
    if (!knownOpponents.has(row.at)) knownOpponents.set(row.at,new Set());
    knownOpponents.get(row.at).add(row.other.id);
  }
  for (const raw of replays) {
    if (!raw || !viewerValidTime(raw.battle_at)) continue;
    const p=raw.p1_polaris_id===mine?1:raw.p2_polaris_id===mine?2:0;
    const opponent=raw['p'+(3-p)+'_polaris_id'];
    if (!p || !viewerValidId(opponent) || opponent===mine) continue;
    if (knownOpponents.has(raw.battle_at) && !knownOpponents.get(raw.battle_at).has(opponent)) continue;
    const power=raw['p'+p+'_power'];
    if (raw.battle_type===2 && Number.isSafeInteger(power) && power>0) {
      const day=viewerUtcDay(raw.battle_at), previous=profile.powerDays.get(day);
      if (!previous || previous.at<raw.battle_at) profile.powerDays.set(day,{at:raw.battle_at,power});
    }
    if (!byTime.has(raw.battle_at)) byTime.set(raw.battle_at,[]);
    byTime.get(raw.battle_at).push(raw);
    const number=raw['p'+p+'_chara_id'], code=raw['p'+p+'_rank'], version=raw.game_version;
    const character=viewerWavuFighter(number), value=viewerRankIndex(code,version);
    if (!character || value===null) continue;
    const key=viewerRankKey(character), record={character,code,value,version,at:raw.battle_at};
    if (!profile.ranks.has(key) || profile.ranks.get(key).at<record.at) profile.ranks.set(key,record);
    if (!profile.peak || value>profile.peak.value || value===profile.peak.value && record.at>profile.peak.at) profile.peak=record;
    if (season!=null && Number.isInteger(version) && Math.floor(version/10000)===season &&
        (!profile.seasonPeak || value>profile.seasonPeak.value || value===profile.seasonPeak.value && record.at>profile.seasonPeak.at)) profile.seasonPeak=record;
  }
  let changedScore=false;
  const raws=new Map();
  for (const row of profile.matches) {
    const matches=byTime.get(row.at)?.filter(r=>r.p1_polaris_id===row.other.id || r.p2_polaris_id===row.other.id);
    if (matches?.length!==1) continue;
    const raw=matches[0], side=raw.p1_polaris_id===mine?1:2;
    const won=raw['p'+side+'_rounds'], lost=raw['p'+(3-side)+'_rounds'];
    if (row.outcome==='unknown' && viewerValidRounds(won) && viewerValidRounds(lost)) {
      Object.assign(row,{won,lost,outcome:viewerOutcome(won,lost)}); changedScore=true;
    }
    raws.set(row.key,raw);
  }
  return {changedScore,raws};
}

function viewerStoredRank(r) {
  return !!r && typeof r==='object' && typeof r.character==='string' && Number.isInteger(r.code) && viewerValidTime(r.at) &&
    (r.version==null || Number.isInteger(r.version)) && viewerRankIndex(r.code,r.version)===r.value;
}
// Fills a new profile with what this device already confirmed (`saved` is the player's store entry). Anything malformed
// is ignored, and so is a season peak from a season other than `season`.
function viewerRestoreProfile(profile,saved,season) {
  if (!saved || typeof saved!=='object') return;
  for (const r of Array.isArray(saved.ranks)?saved.ranks:[]) if (viewerStoredRank(r)) profile.ranks.set(viewerRankKey(r.character),r);
  if (viewerStoredRank(saved.peak)) profile.peak=saved.peak;
  // The bundled distribution may have moved to a new season since this was saved.
  if (viewerStoredRank(saved.seasonPeak) && season!=null && Math.floor(saved.seasonPeak.version/10000)===season) profile.seasonPeak=saved.seasonPeak;
  for (const entry of Array.isArray(saved.power)?saved.power:[]) {
    const [day,v]=Array.isArray(entry)?entry:[];
    if (v && viewerValidTime(v.at) && Number.isSafeInteger(v.power) && v.power>0 && viewerUtcDay(v.at)===day) profile.powerDays.set(day,{at:v.at,power:v.power});
  }
  for (const entry of Array.isArray(saved.checked)?saved.checked:[]) {
    const [key,at]=Array.isArray(entry)?entry:[];
    if (typeof key==='string' && viewerValidTime(at)) profile.rankChecked.set(key,at);
  }
  for (const at of Array.isArray(saved.powerChecked)?saved.powerChecked:[]) if (viewerValidTime(at)) profile.powerRequests.set(at,'done');
}
// The store entry for a profile: its newest power days and the most recently finished power lookups.
function viewerStoreEntry(profile,now) {
  return {saved:now,ranks:[...profile.ranks.values()],peak:profile.peak,seasonPeak:profile.seasonPeak||null,
    power:[...profile.powerDays].sort(([a],[b])=>b.localeCompare(a)).slice(0,VIEWER_STORE_POWER_DAYS),checked:[...profile.rankChecked],
    powerChecked:[...profile.powerRequests].filter(([,state])=>state==='done').map(([at])=>at).slice(-VIEWER_STORE_POWER_CHECKED)};
}
// Keeps the most recently saved players with a valid Tekken ID.
function viewerPruneStore(store,limit=VIEWER_STORE_PLAYERS) {
  const ids=Object.keys(store).filter(id=>viewerValidId(id)).sort((a,b)=>(store[b]?.saved||0)-(store[a]?.saved||0)).slice(0,limit);
  return Object.fromEntries(ids.map(id=>[id,store[id]]));
}

function viewerOutcomeCounts(rows=[]) {
  const counts={win:0,loss:0,draw:0,unknown:0};
  for (const row of rows) counts[row.outcome]++;
  return counts;
}
// The longest run of consecutive wins in row order.
function viewerLongestWinStreak(rows) {
  let streak=0,longest=0;
  for (const row of rows) {
    streak=row.outcome==='win'?streak+1:0;
    longest=Math.max(longest,streak);
  }
  return longest;
}
// Outcome counts and a row count per key, in first-seen order. Rows whose key is null are left out.
function viewerGroupOutcomes(rows,keyOf) {
  const groups=new Map();
  for (const row of rows) {
    const key=keyOf(row);
    if (key==null) continue;
    if (!groups.has(key)) groups.set(key,{...viewerOutcomeCounts(),count:0});
    const group=groups.get(key); group[row.outcome]++; group.count++;
  }
  return groups;
}
// Outcome counts per UTC day number (days since 1970-01-01) for the `span` days ending on day `today`.
function viewerActivityDays(rows,today,span=90) {
  const first=today-span+1;
  return viewerGroupOutcomes(rows,row=>{
    const day=Math.floor(row.at/86400);
    return day<first || day>today ? null : day;
  });
}
