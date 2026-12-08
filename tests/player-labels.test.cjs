// Record viewer labels: Wavu character-name matching is independent of translations, and lookup parsing.
const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const read = file=>fs.readFileSync(path.join(__dirname,'..','src',file),'utf8');

function labels(extra='') {
  const context = vm.createContext({});
  vm.runInContext("const ASSET_ROOT='/';const T=key=>key;\n"+read('js/35-player-labels.js')+
    '\nthis.api={VIEWER_WAVU_FIGHTERS,viewerFighterKeys,viewerNameKey,viewerWavuFighter,viewerArtUrl,parsePlayerLookup};'+extra,context);
  return context.api;
}

test('every translated fighter has a Wavu name and both portraits, and nothing else is matched',()=>{
  const {VIEWER_WAVU_FIGHTERS:names} = labels();
  const codes = Object.keys(names).map(Number);
  for (const lang of ['ko','en','ja']) {
    const keys = [...read('i18n/'+lang+'.js').matchAll(/'viewer\.fighter\.(\d+)'/g)].map(m=>Number(m[1]));
    assert.deepEqual(keys.sort((a,b)=>a-b),codes,lang+' translates exactly the matched fighters');
  }
  for (const code of codes) for (const kind of ['face','full'])
    assert.ok(fs.existsSync(path.join(__dirname,'..','src/assets/viewer-art',kind,code+'.webp')),kind+'/'+code+'.webp');
});

test('character art follows Wavu names, not display translations, including the Roger alias',()=>{
  const api = labels();
  assert.equal(api.viewerArtUrl('face','Alisa'),'/viewer-art/face/18.webp');
  assert.equal(api.viewerArtUrl('full','Roger'),'/viewer-art/full/48.webp');
  assert.equal(api.viewerArtUrl('face','Roger Jr.'),'/viewer-art/face/48.webp');
  assert.equal(api.viewerArtUrl('face','devil jin'),'/viewer-art/face/12.webp','case and spacing are normalized');
  assert.equal(api.viewerArtUrl('face',42),'/viewer-art/face/42.webp');
  for (const unknown of ['Someone',25,-1,'constructor','__proto__']) assert.equal(api.viewerArtUrl('face',unknown),'',String(unknown));
  assert.equal(api.viewerArtUrl('other','Alisa'),'');
  assert.equal(api.viewerWavuFighter(18),'Alisa');
  assert.equal(api.viewerWavuFighter(30),'');
});

test('lookup input accepts Tekken IDs with or without dashes and only https EWGF or Wavu profile URLs',()=>{
  const {parsePlayerLookup:parse} = labels();
  assert.equal(parse(' AbCd1234EfGh '),'AbCd1234EfGh');
  assert.equal(parse('AbCd-1234-EfGh'),'AbCd1234EfGh');
  assert.equal(parse('https://ewgf.gg/player/AbCd1234EfGh'),'AbCd1234EfGh');
  assert.equal(parse('https://www.ewgf.gg/player/AbCd1234EfGh/'),'AbCd1234EfGh');
  assert.equal(parse('https://wank.wavu.wiki/player/AbCd1234EfGh?before=1796535772#games'),'AbCd1234EfGh');
  for (const text of ['DojoSample','http://ewgf.gg/player/AbCd1234EfGh','https://evil.example/player/AbCd1234EfGh',
    'https://ewgf.gg/player/AbCd1234EfG','AbCd-1234-EfG',null,undefined,42]) assert.equal(parse(text),'',String(text));
});
