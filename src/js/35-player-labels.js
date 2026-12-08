// Character labels are scoped to the record viewer. DLC codes 42–48 were matched by
// battle timestamp and Polaris ID against the character shown on the Wavu Games page.
// Ranked stage_code + stage_name_key from PolarisTKDatabaseWEB 3.03.01
// (fbsdata/stage_list.json and localize/loc_en.json). The game uses these names in all three locales.
const VIEWER_STAGE_NAMES = {
  100:'Arena',101:'Arena (Underground)',200:'Urban Square (Evening)',201:'Urban Square',
  300:'Yakushima',400:'Coliseum of Fate',500:'Rebel Hangar',600:'PAC-PIXELS',700:'Fallen Destiny',
  900:'Descent into Subconscious',1000:'Sanctum',1100:'Into the Stratosphere',
  1200:'Ortiz Farm',1300:'Celebration on the Seine',1400:'Secluded Training Ground',
  1500:'Elegant Palace',1600:'Midnight Siege',1700:'Seaside Resort',1800:'Genmaji Temple',
  1801:'Genmaji Temple (Daytime)',1900:'Phoenix Gate',2200:'Baobab Horizon',
};

// Wavu's English character names by replay chara_id. Matching uses this table, never the
// translated labels, so editing a display name cannot break artwork or rank lookups.
const VIEWER_WAVU_FIGHTERS = {
  0:'Paul',1:'Law',2:'King',3:'Yoshimitsu',4:'Hwoarang',5:'Xiaoyu',6:'Jin',7:'Bryan',8:'Kazuya',9:'Steve',
  10:'Jack-8',11:'Asuka',12:'Devil Jin',13:'Feng',14:'Lili',15:'Dragunov',16:'Leo',17:'Lars',18:'Alisa',
  19:'Claudio',20:'Shaheen',21:'Nina',22:'Lee',23:'Kuma',24:'Panda',28:'Zafina',29:'Leroy',32:'Jun',
  33:'Reina',34:'Azucena',35:'Victor',36:'Raven',38:'Eddy',39:'Lidia',40:'Heihachi',41:'Clive',42:'Anna',
  43:'Fahkumram',44:'Armor King',45:'Miary Zo',46:'Kunimitsu',47:'Bob',48:'Roger Jr.',
};
const viewerNameKey = value=>value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const viewerFighterKeys = new Map(Object.entries(VIEWER_WAVU_FIGHTERS).map(([code,name])=>[viewerNameKey(name),'viewer.fighter.'+code]));
viewerFighterKeys.set('roger','viewer.fighter.48'); // Wavu abbreviates Roger Jr. in profiles.
function viewerWavuFighter(code) {
  return Number.isSafeInteger(code) && Object.hasOwn(VIEWER_WAVU_FIGHTERS,code) ? VIEWER_WAVU_FIGHTERS[code] : '';
}

// A Tekken ID (with or without dashes) or an EWGF/Wavu profile URL. Anything else is a nickname.
function parsePlayerLookup(text) {
  const value = typeof text==='string' ? text.trim() : '';
  if (/^[a-z0-9]{12}$/i.test(value)) return value;
  if (/^[a-z0-9]{4}(?:-[a-z0-9]{4}){2}$/i.test(value)) return value.replace(/-/g,'');
  const profile = /^https:\/\/(?:(?:www\.)?ewgf\.gg|wank\.wavu\.wiki)\/player\/([a-z0-9]{12})\/?(?:[?#][^\s]*)?$/i.exec(value);
  return profile ? profile[1] : '';
}

function viewerCodeLabel(code) {
  return Number.isSafeInteger(code) && code>=0 ? '#'+code : '—';
}

function viewerVersionLabel(code) {
  if (!Number.isSafeInteger(code) || code<10000 || code>999999) return viewerCodeLabel(code);
  const digits = String(code);
  return [digits.slice(0,-4),digits.slice(-4,-2),digits.slice(-2)].join('.');
}

function viewerArtUrl(kind, character) {
  if (kind!=='full' && kind!=='face') return '';
  if (typeof character!=='string' && !Number.isSafeInteger(character)) return '';
  const key=typeof character==='string' ? viewerFighterKeys.get(viewerNameKey(character)) : viewerWavuFighter(character) && 'viewer.fighter.'+character;
  if (!key) return '';
  return ASSET_ROOT+'viewer-art/'+kind+'/'+key.slice('viewer.fighter.'.length)+'.webp';
}

function viewerRankIndex(code, version) {
  // Wavu replay indices begin at zero. God of Destruction is index 29 (100th dan in-game).
  if (!Number.isInteger(code) || code<0) return null;
  if (code===100) return 29; // Legacy God of Destruction alias.
  if (code<=29) return code;
  if (code<=37 && Number.isInteger(version) && version>=20000) return code;
  return null;
}

// The rank name alone; only a code outside the known ladder shows the raw code.
function viewerRankLabel(code, version) {
  const index=viewerRankIndex(code,version);
  return index===null ? viewerCodeLabel(code) : T('viewer.rankName',index);
}

function viewerStageLabel(code) {
  return (Number.isSafeInteger(code) && VIEWER_STAGE_NAMES[code]) || T('viewer.unknownStage');
}

// Only the current season's aggregate counts are inserted by assemble(), including zero-count ranks.
function viewerRankDistribution() {
  const sample=/*@@CURRENT_RANK_SAMPLE@@*/null;
  if (!sample) return null;
  return {season:sample.season,date:sample.date,...tekken8RankDistribution(sample.counts)};
}
