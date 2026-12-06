// 스튜디오: 직접 그리기 (결정 44(custom-look)) · 사운드 팩 (결정 45(sound-pack)).
// Harness: tests/helpers/app.cjs (boot() runs the assembled app from src/). The paint tool itself runs in tests/smoke-studio.js (real canvas).
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {BANNED, boot, AudioStub, J} = require('./helpers/app.cjs');
class Voice extends AudioStub { removeAttribute(){ this.src=''; } load(){} }
const b64 = s => Buffer.from(s).toString('base64');
const packText = over => JSON.stringify({app:'mishima-dojo', kind:'soundpack', v:1, char:'kazuya', name:'my pack', sounds:{ewgf:{name:'a.mp3', type:'audio/mpeg', data:b64('abc')}}, ...over});
// a 2D context that records every call: enough of the canvas API for drawFighter and the wardrobe hooks
function recorder(){
  const calls = [];
  const g = new Proxy({}, {get:(o, k) => k==='calls' ? calls : k==='getTransform' ? () => ({a:1,b:0,c:0,d:1,e:0,f:0}) : k in o ? o[k] : (...args) => { calls.push([k, ...args]); }, set:(o, k, v) => { o[k] = v; return true; }});
  return g;
}
const images = a => Object.fromEntries(a.CU_IDS.map(p => [p, {part:p, width:a.CU_PARTS[p].w, height:a.CU_PARTS[p].h}]));
const drawn = g => g.calls.filter(c => c[0]==='drawImage');

test('sound pack: spParse accepts a v1 pack for the character\'s sounds and leaves out everything it cannot trust', () => {
  const a = boot(undefined, undefined, {atob, Blob});
  const slots = a.SP_SLOTS.kazuya, ok = a.spParse(packText(), slots);
  assert.equal(ok.name, 'my pack'); assert.equal(ok.clips.length, 1); assert.equal(ok.skipped, 0);
  assert.equal(ok.clips[0].sound, 'ewgf'); assert.equal(ok.clips[0].name, 'a.mp3'); assert.equal(ok.clips[0].blob.type, 'audio/mpeg'); assert.equal(ok.clips[0].blob.size, 3);
  for(const bad of ['not json', '[]', 'null', packText({app:'other'}), packText({kind:'look'}), packText({v:2}), packText({sounds:null}), packText({sounds:[]})]) assert.equal(a.spParse(bad, slots), null, bad.slice(0, 40));
  const clip = {name:'x', type:'audio/mpeg', data:b64('abc')};
  const mixed = a.spParse(packText({name:'n'.repeat(99), sounds:{
    ewgf:{...clip, name:'f'.repeat(200)}, hit:{...clip, type:'text/html'}, wave:{...clip, data:'***'}, tongbal:{...clip, data:'A'.repeat(a.SP_CLIP_MAX*1.4+4)},
    giwon:{...clip, data:5}, backdash:null, bgm:clip, __proto__:clip, constructor:clip}}), slots);
  assert.deepEqual(J(mixed.clips.map(c => c.sound)), ['ewgf'], 'wrong type, bad base64, oversized, non-string data, null, unknown and prototype names are all dropped');
  assert.equal(mixed.name.length, 40); assert.equal(mixed.clips[0].name.length, 80); assert.ok(mixed.skipped>=6);
  assert.deepEqual(J(a.spParse(packText({sounds:{ewgf:clip, hit:clip, wsc:clip}}), a.SP_SLOTS.bryan).clips.map(c => c.sound)), ['wsc','hit'], 'another character takes only the sounds it has, in its own order');
  assert.equal(a.spParse(packText({sounds:{ewgf:clip, hit:clip, wsc:clip}}), a.SP_SLOTS.bryan).skipped, 1);
});

test('sound pack: every character has its sound list, every listed sound exists and is labelled in three languages, no official names', () => {
  const a = boot();
  assert.deepEqual(J(Object.keys(a.SP_SLOTS)), J(a.CHAR_IDS), 'a new character needs an SP_SLOTS row');
  const all = new Set();
  for(const c of a.CHAR_IDS) for(const k of a.SP_SLOTS[c]){ assert.ok(a.SND[k], c+': '+k+' is a sound'); all.add(k); }
  assert.deepEqual([...all].sort(), Object.keys(a.SND).sort(), 'a new sound needs a place in SP_SLOTS');
  const banned = new RegExp(BANNED.source+'|三島');
  for(const l of ['ko','en','ja']){ const D = a.I18N[l];
    for(const k of all) assert.equal(typeof D['sp.ev.'+k], 'string', l+' sp.ev.'+k);
    for(const p of a.CU_IDS){ assert.equal(typeof D['cu.part.'+p], 'string', l+' cu.part.'+p); assert.equal(typeof D['cu.hint.'+p], 'string', l+' cu.hint.'+p); }
    for(const k of Object.keys(D)){
      const m = /^sp\.ev\.([A-Za-z]+)\.([a-z]+)$/.exec(k); if(m){ assert.ok(a.CHAR_IDS.includes(m[2]), k+': character'); assert.ok(a.SP_SLOTS[m[2]].includes(m[1]), k+': that character has the sound'); }
      if(/^(cu|sp|studio)\.|^fit\.(tab|studio|custom)/.test(k)){ const v = typeof D[k]==='function' ? D[k](2, 3) : D[k]; assert.doesNotMatch(String(v), banned, l+' '+k+' must not name an official character (결정 15(wardrobe))'); }
    } }
});

test('custom look: the PNG sheet layout is a fixed contract — cells inside the sheet, apart, with room for their labels', () => {
  const a = boot();
  assert.deepEqual(J(a.CU_PARTS), {head:{w:128,h:128,x:8,y:24}, body:{w:64,h:64,x:152,y:24}, arm:{w:24,h:48,x:232,y:24}, leg:{w:24,h:56,x:272,y:24}, hand:{w:32,h:32,x:152,y:120}, foot:{w:48,h:24,x:200,y:120}},
    'changing a cell breaks every sheet players have already shared (결정 44(custom-look)): a new layout needs a new sheet size');
  assert.deepEqual([a.CU_SHEET_W, a.CU_SHEET_H, a.CU_PX], [304, 160, 2]);
  assert.deepEqual(Object.keys(a.CU_SEED).sort(), [...a.CU_IDS].sort());
  const cells = a.CU_IDS.map(p => a.CU_PARTS[p]);
  for(const P of cells){ assert.ok(P.x>=1 && P.y>=13 && P.x+P.w<=a.CU_SHEET_W-1 && P.y+P.h<=a.CU_SHEET_H-1, 'cell with its frame and label inside the sheet '+JSON.stringify(P)); assert.equal(P.w%a.CU_PX+P.h%a.CU_PX, 0); }
  for(const P of cells) for(const Q of cells) if(P!==Q) assert.ok(P.x+P.w+1<Q.x || Q.x+Q.w+1<P.x || P.y+P.h+1<Q.y-12 || Q.y+Q.h+1<P.y-12, 'cells, frames and labels do not touch');
  assert.equal(a.cuSheetScale(304, 160), 1); assert.equal(a.cuSheetScale(1216, 640), 4);
  for(const [w, h] of [[300,160],[304,161],[152,80],[456,240],[1520,800],[30400,16000],[0,0]]) assert.equal(a.cuSheetScale(w, h), 0, w+'×'+h+' is not a sheet');
});

test('sound pack: playSfx plays the assigned clip from its own pool at the plain volume, per character, and sfxDrop frees it', () => {
  const a = boot(undefined, undefined, {Audio:Voice}); a.unlockAudio();
  a.store.sfxVol = 50;
  a.custom.sound.kazuya = {on:true, name:'', clips:{tongbal:{url:'blob:x'}}};
  assert.equal(a.customSfxUrl('tongbal'), 'blob:x'); assert.equal(a.customSfxUrl('wave'), '');
  a.playSfx('tongbal');
  const voices = a.snd.pool['tongbal|blob:x'];
  assert.equal(voices.length, 3); assert.ok(voices.every(v => v.src==='blob:x')); assert.equal(voices.filter(v => !v.paused).length, 1);
  assert.equal(voices.find(v => !v.paused).volume, 0.5, 'SFX_GAIN.tongbal (0.8) is for the built-in file only');
  assert.ok(a.snd.pool.tongbal.every(v => v.paused), 'the built-in voices stay silent');
  a.playSfx('wave'); assert.equal(a.snd.pool.wave.filter(v => !v.paused).length, 1, 'unassigned sounds are built in');
  a.store.sfxVol = 20; a.sfxSync(); assert.ok(voices.every(v => v.volume===0.2), 'the volume slider reaches custom voices');
  a.store.sound = 0; a.sfxSync(); assert.ok(voices.every(v => v.paused && v.volume===0), 'so does the sound switch'); a.store.sound = 1;
  a.custom.sound.kazuya.on = false; assert.equal(a.customSfxUrl('tongbal'), '', '"default sounds" keeps the clip but stops using it');
  a.custom.sound.kazuya.on = true; a.setChar('bryan'); assert.equal(a.customSfxUrl('tongbal'), '', 'another character has its own pack');
  a.custom.sound.bryan = {on:true, name:'', clips:{hit:{url:'blob:y'}}}; a.customWarm(); assert.ok(a.snd.pool['hit|blob:y'], 'voices are built before the first hit');
  a.sfxDrop('blob:x'); assert.equal(a.snd.pool['tongbal|blob:x'], undefined); assert.ok(a.snd.pool['hit|blob:y']); assert.ok(a.snd.pool.tongbal, 'only that clip\'s pool goes');
});

test('custom look: without drawn parts the doll issues no image draw at all (the wardrobe drawing is untouched)', () => {
  const a = boot();
  const poses = [{}, {crouch:.9, lean:30, spread:.8}, {kick:.8, jump:20}, {knee:1, armR:100, armL:-100}, {sweep:1.2, sink:8, crouch:1}, {step:.8, reach:10, armR:94}];
  assert.equal(a.customParts(), null);
  for(const p of poses) for(const look of [undefined, a.liveLook(), a.currentLook(), a.lookOf(a.fitDefault())]){ const g = recorder(); a.drawFighter(g, 0, 0, p, 1, 1, null, look); assert.equal(drawn(g).length, 0); assert.ok(g.calls.length>20); }
  assert.deepEqual(J(Object.keys(a.currentLook())), ['head','top','arms','legs','shoes','skin'], 'the look keeps its six wardrobe slots');
});

test('custom look: each drawn part replaces its vector part at the sheet\'s own size; ghosts and reward previews never use it', () => {
  const a = boot(), I = images(a), base = a.lookOf(a.fitDefault());
  const count = (pose, custom, tint) => { const g = recorder(); a.drawFighter(g, 0, 0, pose, 1, 1, tint||null, {...base, custom}); const n = {}; for(const c of drawn(g)) n[c[1].part] = (n[c[1].part]||0)+1; return {n, g}; };
  assert.deepEqual(count({}, I).n, {leg:2, foot:2, arm:2, hand:2, body:1, head:1}, 'neutral: two legs, feet, arms and hands');
  assert.deepEqual(count({knee:1}, I).n, {leg:3, foot:2, arm:2, hand:2, body:1, head:1}, 'a raised knee draws the front leg as thigh and shin');
  assert.deepEqual(count({sweep:1.2}, I).n, {leg:2, foot:2, arm:2, hand:2, body:1, head:1}, 'hell sweep');
  assert.equal(drawn(count({}, I, '#fff').g).length, 0, 'a tinted ghost keeps the plain silhouette');
  const headOnly = count({}, {head:I.head});
  assert.deepEqual(headOnly.n, {head:1}); assert.ok(headOnly.g.calls.some(c => c[0]==='stroke'), 'the other parts are still drawn as vectors');
  const T = 22, hy = -T-15, head = drawn(count({}, I).g).find(c => c[1].part==='head');
  assert.deepEqual(head.slice(2), [-32, hy-40, 64, 64], 'the head sheet sits around the head centre, 64×64 units');
  const body = drawn(count({crouch:1}, I).g).find(c => c[1].part==='body');
  assert.deepEqual(body.slice(2), [-16, -18-5, 32, 18+10], 'the body sheet squashes with the crouch');
  // the knee split takes the upper and lower half of the leg sheet
  const legs = drawn(count({knee:1}, I).g).filter(c => c[1].part==='leg').map(c => [c[3], c[5]]);
  assert.deepEqual(legs, [[0,56],[0,28],[28,28]]);
  // the live outfit picks the parts up by itself; a look built for a preview does not
  a.custom.look.kazuya = {on:true, parts:{head:I.head}, any:true};
  let g = recorder(); a.drawFighter(g, 0, 0, {}, 1, 1, null); assert.equal(drawn(g).length, 1);
  g = recorder(); a.drawFighter(g, 0, 0, {}, 1, 1, null, a.liveLook()); assert.equal(drawn(g).length, 1);
  g = recorder(); a.drawFighter(g, 0, 0, {}, 1, 1, null, {...a.liveLook()}); assert.equal(drawn(g).length, 1, 'a copy of the live look still carries the drawing');
  g = recorder(); a.drawFighter(g, 0, 0, {}, 1, 1, null, a.currentLook()); assert.equal(drawn(g).length, 0, 'currentLook() alone is the wardrobe');
  g = recorder(); a.drawFighter(g, 0, 0, {}, 1, 1, null, a.lookOf(a.store.fit)); assert.equal(drawn(g).length, 0, 'jackpot preview: wardrobe only');
  a.custom.look.kazuya.on = false; assert.equal(a.customParts(), null, '"wardrobe outfit" keeps the drawing but stops using it');
  a.custom.look.kazuya.on = true; a.setChar('hwoarang'); assert.equal(a.customParts(), null, 'looks are per character');
});

test('studio: nothing of it enters the saved store, and a browser without IndexedDB or canvas still boots and opens both tabs', () => {
  const saved = [];
  const a = boot(undefined, undefined, {localStorage:{getItem:() => null, setItem:(k, v) => saved.push(v)}});
  a.custom.look.kazuya = {on:true, parts:{head:{width:128, height:128}}, any:true};
  a.custom.sound.kazuya = {on:true, name:'pack', clips:{hit:{url:'blob:z', name:'z.mp3'}}};
  assert.doesNotThrow(() => { a.customLoad(); a.get('fitOpen').click(); a.fitView('draw'); a.fitView('sound'); a.renderFit(); a.fitView('fit'); a.save(); });
  assert.equal(a.get('fitDraw').hidden, true); assert.equal(a.get('fitSound').hidden, true); assert.equal(a.get('fitCustomOn').hidden, false, 'the wardrobe tab says a drawing is covering the outfit');
  assert.ok(saved.length>0);
  for(const s of saved) assert.doesNotMatch(s, /blob:|z\.mp3|"custom"|"look"|"parts"/);
  assert.deepEqual(J(Object.keys(a.store.fit)), ['head','top','arms','legs','shoes','skin']);
  assert.match(a.get('spRows').innerHTML, /z\.mp3/); assert.equal(a.get('spRows').dataset.on, '1');
  // a file name is data: it is escaped wherever it is shown
  a.custom.sound.kazuya.clips.hit.name = '<img src=x onerror=1>.mp3'; a.fitView('sound');
  assert.doesNotMatch(a.get('spRows').innerHTML, /<img/); assert.match(a.get('spRows').innerHTML, /&lt;img/);
});
