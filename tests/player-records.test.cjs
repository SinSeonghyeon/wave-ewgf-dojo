// Record viewer data without the DOM: replay windows, the device store, profile pages and outcome tallies.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file=>fs.readFileSync(path.join(__dirname,'..','src',file),'utf8');

function records() {
  const context = vm.createContext({});
  vm.runInContext("const ASSET_ROOT='/';const T=key=>key;\n"+read('js/35-player-labels.js')+'\n'+read('js/35-player-records.js')+
    '\nthis.api={VIEWER_STORE_PLAYERS,VIEWER_ROSTER_TOP,viewerRankTargets,viewerRankKey,viewerCheckProfile,viewerNewProfile,viewerMergeMatches,viewerApplyReplays,'+
    'viewerRestoreProfile,viewerStoreEntry,viewerPruneStore,viewerOutcomeCounts,viewerLongestWinStreak,viewerGroupOutcomes,viewerActivityDays};',context);
  return context.api;
}
const api = records();
// Values built inside the vm belong to another realm. Compare them as JSON.
const plain = value=>JSON.parse(JSON.stringify(Object.prototype.toString.call(value)==='[object Map]'?[...value]:value));

const ME = 'AbCd1234EfGh', OPP = 'Zz99Yy88Xx77', OTHER = 'Qr56St78Uv90', STRANGER = 'Kl12Mn34Op56';
const DAY = 1796083200; // 2026-12-01T00:00:00Z
const ALISA = api.viewerRankKey('Alisa'), KAZUYA = api.viewerRankKey('Kazuya');
const side = (id,character)=>({id,name:'n'+id.slice(0,4),character,rating:1500,change:0});
// A profile-page match from ME's side unless `left` is false. Null rounds mean the page had no score.
function match(at,opponent,{mine='Alisa',other='Paul',won=3,lost=1,left=true}={}) {
  return left ? {at,left:side(ME,mine),right:side(opponent,other),leftRounds:won,rightRounds:lost}
    : {at,left:side(opponent,other),right:side(ME,mine),leftRounds:lost,rightRounds:won};
}
function profileWith(matches=[],ratings=[{character:'Alisa',games:10}]) {
  const data = {id:ME,name:'me',platform:'steam',ratings,matches,nextBefore:null};
  api.viewerCheckProfile(data,ME);
  const profile = api.viewerNewProfile(data);
  api.viewerMergeMatches(profile,data,0);
  return profile;
}
// A replay row with ME on side `p` (1 or 2) against `opponent`.
function replay(at,opponent,{p=1,chara=18,rank=20,version=30302,power=300000,type=2,won=3,lost=1,me=ME}={}) {
  const mine = {id:me,chara,rank,power,rounds:won}, theirs = {id:opponent,chara:0,rank:25,power:310000,rounds:lost};
  const [one,two] = p===1?[mine,theirs]:[theirs,mine];
  const row = {battle_at:at,battle_type:type,game_version:version,stage_id:1900};
  for (const [n,s] of [[1,one],[2,two]]) Object.assign(row,{['p'+n+'_polaris_id']:s.id,['p'+n+'_chara_id']:s.chara,
    ['p'+n+'_rank']:s.rank,['p'+n+'_power']:s.power,['p'+n+'_rounds']:s.rounds});
  return row;
}
const rank = (profile,key)=>plain(profile.ranks.get(key));

test('a replay window keeps the newest rank per character, the highest peak and the highest rank of the sample season',()=>{
  const profile = profileWith();
  const first = api.viewerApplyReplays(profile,[
    replay(DAY+100,OPP,{rank:20}),
    replay(DAY+300,OPP,{rank:18,p:2}),
    replay(DAY+50,OPP,{chara:8,rank:25,version:20105}),
    replay(DAY+60,OPP,{chara:25,rank:29}), // no Wavu fighter 25
    replay(DAY+70,OPP,{rank:33,version:10901}), // ranks above 29 need version 2 or later
  ],3);
  assert.equal(first.changedScore,false);
  assert.equal(first.raws.size,0,'no profile rows, no match details');
  assert.deepEqual(rank(profile,ALISA),{character:'Alisa',code:18,value:18,version:30302,at:DAY+300},'the newer rank wins even when lower');
  assert.deepEqual(rank(profile,KAZUYA),{character:'Kazuya',code:25,value:25,version:20105,at:DAY+50});
  assert.equal(profile.ranks.size,2);
  assert.equal(plain(profile.peak).value,25,'the peak spans seasons');
  assert.equal(plain(profile.seasonPeak).at,DAY+100,'the season peak only counts season 3 versions');

  api.viewerApplyReplays(profile,[replay(DAY+10,OPP,{rank:29,version:30100}),replay(DAY+400,OPP,{rank:20,version:30302})],3);
  assert.equal(rank(profile,ALISA).at,DAY+400,'an older replay never replaces a newer rank');
  assert.deepEqual(plain(profile.peak),{character:'Alisa',code:29,value:29,version:30100,at:DAY+10},'but it can raise the peak');
  assert.equal(plain(profile.seasonPeak).at,DAY+10);
  api.viewerApplyReplays(profile,[replay(DAY+20,OPP,{rank:29,version:30100})],3);
  assert.equal(plain(profile.seasonPeak).at,DAY+20,'an equal rank seen later moves the season peak');

  const noSample = profileWith();
  api.viewerApplyReplays(noSample,[replay(DAY+100,OPP,{rank:20})],null);
  assert.equal(noSample.seasonPeak,undefined,'without a bundled sample there is no season peak');
  assert.equal(plain(noSample.peak).value,20);
});

test('a power day keeps the latest ranked power of that UTC day, and only positive integer powers count',()=>{
  const profile = profileWith();
  api.viewerApplyReplays(profile,[
    replay(DAY+500,OPP,{power:1200}),
    replay(DAY+100,OPP,{power:1000}),
    replay(DAY+900,OPP,{power:5000,type:1}), // a player match is not ranked
    replay(DAY+86400+10,OPP,{power:0}),
    replay(DAY+86400+20,OPP,{power:-5}),
    replay(DAY+86400+30,OPP,{power:1.5}),
    replay(DAY+86400+40,OPP,{power:null,p:2}),
    replay(DAY+2*86400-1,OPP,{power:777,p:2}),
  ],3);
  assert.deepEqual(plain(profile.powerDays),[['2026-12-01',{at:DAY+500,power:1200}],['2026-12-02',{at:DAY+2*86400-1,power:777}]]);
  api.viewerApplyReplays(profile,[replay(DAY+400,OPP,{power:9999}),replay(DAY+600,OPP,{power:1300})],3);
  assert.deepEqual(plain(profile.powerDays.get('2026-12-01')),{at:DAY+600,power:1300},'a later window updates the day only with a newer match');
});

test('an unknown score is filled only when exactly one replay matches the time and the opponent',()=>{
  const profile = profileWith([
    match(DAY+100,OPP,{won:null,lost:null,left:false}),
    match(DAY+200,OTHER,{won:null,lost:null}),
    match(DAY+300,OPP,{won:3,lost:1}),
    match(DAY+400,OPP,{won:null,lost:null}),
  ]);
  const [row400,row300,row200,row100] = profile.matches;
  const window = [
    replay(DAY+100,OPP,{p:2,won:3,lost:0}),
    replay(DAY+200,OTHER,{won:3,lost:2}),replay(DAY+200,OTHER,{won:2,lost:3}),
    replay(DAY+300,OPP,{won:0,lost:3}),
    replay(DAY+400,OPP,{won:4,lost:1}),
  ];
  const result = api.viewerApplyReplays(profile,window,3);
  assert.equal(result.changedScore,true);
  assert.deepEqual([row100.won,row100.lost,row100.outcome],[3,0,'win'],'player two scores are read from their own side');
  assert.equal(row200.outcome,'unknown','two candidates at the same time are ambiguous');
  assert.deepEqual([row300.won,row300.lost,row300.outcome],[3,1,'win'],'a known score is never overwritten');
  assert.equal(row400.outcome,'unknown','invalid rounds leave the score unknown');
  assert.deepEqual([...result.raws.keys()].sort(),[row100.key,row300.key,row400.key].sort(),'details only for rows with one replay');
  assert.equal(plain(result.raws.get(row100.key)).battle_at,DAY+100);
  assert.equal(api.viewerApplyReplays(profile,window,3).changedScore,false,'a filled score does not count as a change again');
});

test('replays of other players, or with another opponent at a known match time, are ignored',()=>{
  const profile = profileWith([match(DAY+100,OPP,{won:null,lost:null})]);
  const result = api.viewerApplyReplays(profile,[
    replay(DAY+100,STRANGER,{rank:29,power:900}), // ME at a known time, but not against the known opponent
    replay(DAY+200,OPP,{rank:29,power:900,me:OTHER}), // neither side is ME
    replay(DAY+300,'not-an-id',{rank:29,power:900}),
    replay(DAY+400,ME,{rank:29,power:900}), // ME against ME
    replay(-1,OPP,{rank:29,power:900}),null,
  ],3);
  assert.deepEqual([result.changedScore,result.raws.size,profile.ranks.size,profile.powerDays.size,profile.peak],[false,0,0,0,null]);
  assert.equal(profile.matches[0].outcome,'unknown');
  api.viewerApplyReplays(profile,[replay(DAY+150,STRANGER,{rank:12,power:900})],3);
  assert.equal(rank(profile,ALISA).value,12,'a new opponent at a time without a loaded match still counts');
});

test('restoring a store entry ignores malformed values and a season peak from another season',()=>{
  const good = {character:'Alisa',code:20,value:20,version:30302,at:DAY+100};
  const oldSeason = {character:'Kazuya',code:22,value:22,version:20105,at:DAY+50};
  const saved = {
    ranks:[good,{...good,character:'Paul',value:19},{...good,character:'Jin',at:-1},{...good,character:'Law',version:'3'},null,'x',
      {character:'Kazuya',code:31,value:31,version:null,at:DAY}],
    peak:{...good,code:'20'},
    seasonPeak:oldSeason,
    power:[['2026-12-01',{at:DAY+5,power:100}],['2026-12-03',{at:DAY+5,power:100}],['2026-12-02',{at:DAY+86400,power:0}],
      ['x',null],'bad',['2026-12-02',{at:DAY+86400+1,power:2.5}]],
    checked:[[ALISA,DAY+100],['k',-1],[5,DAY],'bad'],
    powerChecked:[DAY+5,'x',0,DAY+6],
  };
  const profile = profileWith();
  api.viewerRestoreProfile(profile,saved,3);
  assert.deepEqual(plain(profile.ranks),[[ALISA,good]],'value must match the code, time and version must be valid');
  assert.equal(profile.peak,null);
  assert.equal(profile.seasonPeak,undefined,'a season 2 peak is not the season 3 peak');
  assert.deepEqual(plain(profile.powerDays),[['2026-12-01',{at:DAY+5,power:100}]],'the day must match the time');
  assert.deepEqual(plain(profile.rankChecked),[[ALISA,DAY+100]]);
  assert.deepEqual(plain(profile.powerRequests),[[DAY+5,'done'],[DAY+6,'done']]);

  const previous = profileWith();
  api.viewerRestoreProfile(previous,saved,2);
  assert.deepEqual(plain(previous.seasonPeak),oldSeason);
  const none = profileWith();
  api.viewerRestoreProfile(none,saved,null);
  assert.equal(none.seasonPeak,undefined);
  for (const entry of [null,undefined,'x',42,[],{ranks:'x',power:{},checked:7,powerChecked:'abc'}]) {
    const empty = profileWith();
    api.viewerRestoreProfile(empty,entry,3);
    assert.deepEqual([empty.ranks.size,empty.peak,empty.powerDays.size,empty.rankChecked.size,empty.powerRequests.size],[0,null,0,0,0]);
  }
});

test('a store entry keeps 200 newest power days and the last 400 finished power lookups, and the store keeps 30 players',()=>{
  const profile = profileWith();
  for (let i=0;i<250;i++) {
    const at = DAY+i*86400;
    profile.powerDays.set(new Date(at*1000).toISOString().slice(0,10),{at,power:1000+i});
  }
  for (let i=0;i<450;i++) profile.powerRequests.set(DAY+i,'done');
  profile.powerRequests.set(DAY-1,'error'); profile.powerRequests.set(DAY-2,'loading');
  profile.rankChecked.set(ALISA,DAY);
  const entry = plain(api.viewerStoreEntry(profile,1234));
  assert.equal(entry.saved,1234);
  assert.equal(entry.seasonPeak,null);
  assert.equal(entry.power.length,200);
  assert.equal(entry.power[0][1].power,1249,'newest day first');
  assert.equal(entry.power.at(-1)[1].power,1050);
  assert.equal(entry.powerChecked.length,400);
  assert.deepEqual([entry.powerChecked[0],entry.powerChecked.at(-1)],[DAY+50,DAY+449],'only finished lookups, the most recent 400');
  assert.deepEqual(entry.checked,[[ALISA,DAY]]);
  const restored = profileWith();
  api.viewerRestoreProfile(restored,entry,3);
  assert.equal(restored.powerDays.size,200,'the saved entry restores');

  const store = {bad:{saved:9e15},'not valid id':{saved:9e15},nosaved000ID:{}};
  for (let i=0;i<35;i++) store['Player'+String(i).padStart(6,'0')] = {saved:1000+i};
  const kept = Object.keys(api.viewerPruneStore(store));
  assert.equal(api.VIEWER_STORE_PLAYERS,30);
  assert.equal(kept.length,30);
  assert.deepEqual([kept[0],kept.at(-1)],['Player000034','Player000005'],'most recently saved first, invalid ids dropped');
  assert.deepEqual(Object.keys(api.viewerPruneStore(store,2)),['Player000034','Player000033']);
  assert.deepEqual(Object.keys(api.viewerPruneStore({nosaved000ID:{},Player000001:{saved:1}})),['Player000001','nosaved000ID']);
});

test('profile pages merge by match, keep one power anchor per UTC day and only move the history cursor backwards',()=>{
  const profile = profileWith([match(DAY+100,OPP,{won:null,lost:null}),match(DAY+200,OPP),match(DAY+86400+5,OPP)]);
  assert.deepEqual(plain(profile.matches.map(r=>r.at)),[DAY+86400+5,DAY+200,DAY+100]);
  assert.deepEqual(plain(profile.powerAnchors.map(r=>r.at)),[DAY+86400+5,DAY+200],'the newest match of each day');
  const unknown = profile.matches[2];
  api.viewerMergeMatches(profile,{matches:[match(DAY+100,OPP,{won:1,lost:3}),match(DAY+50,OPP)],nextBefore:DAY},DAY+40);
  assert.equal(profile.matches.length,4);
  assert.equal(profile.matches[2],unknown,'the same row object is upgraded in place');
  assert.equal(unknown.outcome,'loss');
  assert.equal(profile.nextBefore,DAY);
  api.viewerMergeMatches(profile,{matches:[],nextBefore:DAY+40},DAY);
  assert.equal(profile.nextBefore,null,'a cursor that does not move back ends the history');
  assert.throws(()=>api.viewerCheckProfile({id:ME,name:'me',ratings:[],matches:[match(DAY,OPP,{won:4})]},ME),/network/);
  assert.throws(()=>api.viewerCheckProfile({id:ME,name:'me',ratings:[],matches:[{...match(DAY,OPP),left:side(OTHER,'Paul')}]},ME),/network/);
});

test('tallies count outcomes, the longest win streak, groups in first-seen order and the last 90 UTC days',()=>{
  const rows = ['win','win','loss','win','win','win','draw','unknown'].map((outcome,i)=>({outcome,at:DAY-i*86400*20,other:{character:i%3?'Paul':'Jin'}}));
  assert.deepEqual(plain(api.viewerOutcomeCounts(rows)),{win:5,loss:1,draw:1,unknown:1});
  assert.deepEqual(plain(api.viewerOutcomeCounts()),{win:0,loss:0,draw:0,unknown:0});
  assert.equal(api.viewerLongestWinStreak(rows),3);
  assert.equal(api.viewerLongestWinStreak([]),0);
  assert.deepEqual(plain(api.viewerGroupOutcomes(rows,r=>r.other.character)),[
    ['Jin',{win:2,loss:0,draw:1,unknown:0,count:3}],['Paul',{win:3,loss:1,draw:0,unknown:1,count:5}]]);
  const today = DAY/86400;
  const days = api.viewerActivityDays(rows,today);
  assert.deepEqual(plain([...days.keys()]),[today,today-20,today-40,today-60,today-80],'days older than 90 are left out');
  assert.deepEqual(plain(days.get(today)),{win:1,loss:0,draw:0,unknown:0,count:1});
  assert.equal(api.viewerActivityDays(rows,today-1).has(today),false,'a future day is left out');
});

const card = (character,games,rating,deviation=60)=>({character,games,rating,deviation});

test('a new profile looks up the five most played characters and the highest rated one, and `all` adds the rest once each',()=>{
  // Games break ties by name (the roster's default order); the highest rating sits outside the top five.
  const cards = [card('Paul',90,1500),card('Law',90,1490),card('King',80,1480),card('Jin',70,1470),card('Lili',60,1460),
    card('Bryan',50,1450),card('Lidia',5,1720),card('Kuma',40,null),card('Roger',3,undefined)];
  const profile = profileWith([match(DAY,OPP,{mine:'Asuka'})],cards);
  assert.equal(api.VIEWER_ROSTER_TOP,5);
  assert.deepEqual(plain(api.viewerRankTargets(profile)),['Law','Paul','King','Jin','Lili','Lidia']);
  assert.deepEqual(plain(api.viewerRankTargets(profile,true)).sort(),
    ['Asuka','Bryan','Jin','King','Kuma','Law','Lidia','Lili','Paul','Roger'],'every card plus the newest match, ratings or not');
  // The highest rating already in the top five adds nothing; a rating tie goes to the character with more games.
  const inside = profileWith([],[card('Alisa',40,1600),card('Feng',30,1600),card('Jin',20,1500),card('King',10,1500),
    card('Lili',9,1500),card('Paul',8,1599)]);
  assert.deepEqual(plain(api.viewerRankTargets(inside)),['Alisa','Feng','Jin','King','Lili']);
  const tie = profileWith([],[...['Alisa','Feng','Jin','King','Lili'].map((c,i)=>card(c,50-i,1500)),card('Paul',4,1700),card('Law',6,1700)]);
  assert.equal(plain(api.viewerRankTargets(tie)).at(-1),'Law');
  // One name per character key: the rating card's spelling wins over a match-row spelling of the same fighter.
  const alias = profileWith([match(DAY,OPP,{mine:'Roger'})],[card('Roger Jr.',3,1500)]);
  assert.deepEqual(plain(api.viewerRankTargets(alias,true)),['Roger Jr.']);
  assert.deepEqual(plain(api.viewerRankTargets(profileWith([],[]))),[]);
  assert.equal(profileWith().allRanks,false,'a new profile has not queued every character yet');
});

test('a character with few games and a large deviation is not picked as the highest rated one',()=>{
  const five = ['Alisa','Feng','Jin','King','Lili'].map((c,i)=>card(c,200-i,1300-i,66));
  const names = five.map(r=>r.character);
  const targets = (...extra)=>plain(api.viewerRankTargets(profileWith([],[...five,...extra])));
  // Both shapes come from real profiles: 5 games at 1541 ± 254 and 4 games at 1392 ± 197 beside a settled main.
  assert.deepEqual(targets(card('Paul',5,1541,254)),names);
  assert.deepEqual(targets(card('Paul',4,1392,197)),names);
  assert.deepEqual(targets(card('Paul',5,1541,254),card('Law',40,1400,80)),[...names,'Law'],'a settled higher rating still counts');
  // A card without a numeric rating or deviation is no candidate (null would otherwise count as a deviation of 0).
  for (const odd of [null,undefined,NaN,'60']) {
    assert.deepEqual(targets({...card('Paul',5,1900),deviation:odd}),names);
    assert.deepEqual(targets({...card('Paul',5,1900),rating:odd}),names);
  }
  const unrated = profileWith([],five.map(r=>({...r,deviation:null})));
  assert.deepEqual(plain(api.viewerRankTargets(unrated)),names,'the most played ones do not need a rating');
});
