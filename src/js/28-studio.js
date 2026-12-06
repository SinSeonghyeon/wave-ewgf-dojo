/* ---------- 스튜디오 (#fitDlg 탭 둘): 직접 그린 캐릭터 부위 — 결정 44(custom-look) · 캐릭터별 사운드 팩 — 결정 45(sound-pack) ----------
   Everything here is the player's own material: it lives in this browser's IndexedDB only, is never sent to the worker or the account
   (store / store.fit are untouched), and travels between players as a file they export and import themselves.
   Visual and audio only — judging, stats, replays' results and the boards never read it (결정 9(visual-only-motion)).
   Storage is one key per part / per clip (look:<char>:<part>, sound:<char>:<sound>) and one per setting (…:on, sound:<char>:name), and an edit
   writes only what it changed: two tabs editing different parts of one character both keep their work. Import and "clear all" rewrite everything. */
const CU_PX = 2; // sheet pixels per figure unit of drawFighter
const CU_PARTS = { // part → sheet size (px) and its cell in the shared PNG sheet. A published contract: changing it breaks every shared sheet
  head:{w:128, h:128, x:8,   y:24},  // 64×64 units around the head centre (32,40): face, hair, anything worn
  body:{w:64,  h:64,  x:152, y:24},  // shoulders to just under the belt
  arm: {w:24,  h:48,  x:232, y:24},  // shoulder (top) → wrist (bottom), both arms
  leg: {w:24,  h:56,  x:272, y:24},  // hip (top) → ankle (bottom), both legs; a raised knee bends it at the middle
  hand:{w:32,  h:32,  x:152, y:120},
  foot:{w:48,  h:24,  x:200, y:120}, // toes point right
};
const CU_IDS = Object.keys(CU_PARTS), CU_SHEET_W = 304, CU_SHEET_H = 160, CU_SHEET_SCALE_MAX = 4; // a sheet may be saved at 1×..4× (a future layout needs another size)
const CU_SEED = {head:[32,101], body:[16,51], arm:[0,44], hand:[2,32], leg:[6,26], foot:[-21,8.5]}; // figure origin inside each cell for the neutral seed pose (units)
const CU_SWATCHES = ['#141821','#F2F0EA','#F2C9A0','#D9A87C','#8D5A3C','#D1352F','#E8C14A','#2F6FD9','#3BA55D','#7A3FE0'];
const CU_IMAGE_TYPES = ['image/png','image/jpeg','image/webp','image/gif'], CU_IMAGE_MAX = 8*1024*1024, CU_IMAGE_PIXELS = 16e6; // file bytes · decoded pixels
const CU_VIEW = 384; // largest editor side, CSS px
const SP_SLOTS = { // the sounds a character can actually trigger, in menu order (labels: sp.ev.<name>[.<char>]). A new character needs a row here
  kazuya:['wave','ewgf','tongbal','hellsweep','giwon','giwonCh','wsc','hit','backdash'],
  hwoarang:['wave','ewgf','tongbal','hit','backdash'],
  reina:['wave','ewgf','tongbal','hellsweep','hit','backdash'],
  bryan:['wsc','tongbal','hit','backdash'],
};
const SP_TYPES = {mp3:'audio/mpeg', wav:'audio/wav', ogg:'audio/ogg', oga:'audio/ogg', webm:'audio/webm', m4a:'audio/mp4', aac:'audio/aac', flac:'audio/flac'};
const SP_TYPE_OK = ['audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/wave','audio/ogg','audio/webm','audio/mp4','audio/x-m4a','audio/aac','audio/flac'];
const SP_CLIP_MAX = 1024*1024, SP_CLIP_SEC = 10, SP_PACK_MAX = 16*1024*1024;
const spSlots = () => SP_SLOTS[charId()] || Object.keys(SND);

// look[char] = {on, parts:{part:canvas}, any} · sound[char] = {on, name, clips:{sound:{blob, name, url}}}
const custom = { look:{}, sound:{}, db:null, fresh:{draw:false, sound:false} }; // fresh: a studio tab this browser has not opened yet (NEW badges)
const customParts = () => { const L = custom.look[charId()]; return L && L.on && L.any ? L.parts : null; };
const customSfxUrl = name => { const P = custom.sound[charId()], c = P && P.on ? P.clips[name] : null; return c ? c.url : ''; };
const cuLook = () => custom.look[charId()] || (custom.look[charId()] = {on:true, parts:{}, any:false});
const spPack = () => custom.sound[charId()] || (custom.sound[charId()] = {on:true, name:'', clips:{}});
function customWarm(){ // build the voices of this character's clips ahead of the first hit (first gesture · character change · new clip)
  if(!snd.ok || !snd.unlocked) return;
  for(const name of Object.keys(SND)){ const url = customSfxUrl(name); if(url) sfxPool(name+'|'+url); }
}

/* storage: one key-value store; a failed write keeps the work in memory for this visit and says so */
function customOpen(){
  return custom.db || (custom.db = new Promise((resolve, reject) => {
    if(typeof indexedDB==='undefined'){ reject(new Error('indexedDB')); return; }
    const r = indexedDB.open('mishima-dojo-custom', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('kv');
    r.onsuccess = () => resolve(r.result); r.onerror = () => reject(r.error); r.onblocked = () => reject(new Error('blocked'));
  }));
}
function customRun(mode, fn){ return customOpen().then(db => new Promise((resolve, reject) => { const tx = db.transaction('kv', mode), q = fn(tx.objectStore('kv')); tx.oncomplete = () => resolve(q ? q.map(r => r.result) : null); tx.onerror = tx.onabort = () => reject(tx.error); })); }
const customGetAll = keys => customRun('readonly', s => keys.map(k => s.get(k)));
// one transaction of [key, value] pairs; undefined deletes the key. 결정 39(replay): a replay window stores nothing
const customWrite = ops => REPLAY ? Promise.resolve() : customRun('readwrite', s => { for(const [key, value] of ops){ if(value===undefined) s.delete(key); else s.put(value, key); } });
function customDownload(blob, name){ const url = URL.createObjectURL(blob), a = document.createElement('a'); a.download = name; a.href = url; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 4000); }
const customFileName = (text, fallback) => (String(text||'').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '').trim().slice(0, 40) || fallback);
function customImage(src){ return new Promise((resolve, reject) => { const img = new Image(); img.onload = () => resolve(img); img.onerror = () => reject(new Error('image')); img.src = src; }); }
function customFileImage(file){ const url = URL.createObjectURL(file); return customImage(url).finally(() => URL.revokeObjectURL(url)); }
const customAsk = key => typeof confirm!=='function' || confirm(T(key));
const customHit = (e, sel) => e.target && e.target.closest ? e.target.closest(sel) : null;
function customSay(id, m){ const el = $(id); el.textContent = msg(m); el.hidden = !m; }
function customLoad(){ // boot: read every character's saved look and pack (nothing is fetched; a browser without IndexedDB just has none)
  if(typeof indexedDB==='undefined') return;
  for(const c of CHAR_IDS){
    customGetAll(['look:'+c+':on', ...CU_IDS.map(p => 'look:'+c+':'+p)]).then(v => cuRestore(c, v[0], Object.fromEntries(CU_IDS.map((p, i) => [p, v[i+1]])))).catch(() => {});
    customGetAll(['sound:'+c+':on', 'sound:'+c+':name', ...Object.keys(SND).map(k => 'sound:'+c+':'+k)]).then(v => spRestore(c, v[0], v[1], Object.fromEntries(Object.keys(SND).map((k, i) => [k, v[i+2]])))).catch(() => {});
  }
  if(!REPLAY) customGetAll(['seen:draw', 'seen:sound']).then(v => { custom.fresh.draw = !v[0]; custom.fresh.sound = !v[1]; renderStudioNew(); }).catch(() => {});
}

/* ----- 직접 그리기 ----- */
const cuUi = { char:'', part:'head', tool:'pen', size:4, color:'#141821', undo:[], pid:null, last:null, timers:{}, dirty:{}, touched:new Set(), status:null, blank:null, zoom:1 };
const cuNewCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const cuBlank = () => cuUi.blank || (cuUi.blank = cuNewCanvas(1, 1));
function cuEmpty(c){ const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; for(let i=3;i<d.length;i+=4) if(d[i]) return false; return true; }
function cuRestore(c, on, parts){
  if(on===undefined && !CU_IDS.some(p => parts[p])) return;
  const L = custom.look[c] || (custom.look[c] = {on:true, parts:{}, any:false}), fresh = what => cuUi.touched.has(c+':'+what); // what was edited before the saved copy arrived stays as edited
  if(!fresh('on')) L.on = on!==false;
  return Promise.all(CU_IDS.map(part => { const src = parts[part]; if(typeof src!=='string' || !src.startsWith('data:image/png;base64,')) return null;
    return customImage(src).then(img => { const P = CU_PARTS[part], cv = cuNewCanvas(P.w, P.h); cv.getContext('2d').drawImage(img, 0, 0, P.w, P.h); if(!fresh(part) && !fresh('*') && !cuEmpty(cv)){ L.parts[part] = cv; L.any = true; } }).catch(() => {}); }))
    .then(() => { if(c===charId() && $('fitDlg').open) renderFit(); });
}
function cuWrite(c){ // only what changed since the last write: the touched parts (every part after an import / clear), the switch only when it was flipped
  const L = custom.look[c], d = cuUi.dirty[c]; delete cuUi.timers[c]; delete cuUi.dirty[c]; if(!L || !d) return;
  const parts = d.has('*') ? CU_IDS : CU_IDS.filter(p => d.has(p)), ops = parts.map(p => ['look:'+c+':'+p, L.parts[p] ? L.parts[p].toDataURL('image/png') : undefined]);
  if(d.has('on')) ops.push(['look:'+c+':on', L.on]);
  customWrite(ops).catch(() => cuSay(['cu.saveFail'])); }
function cuSaveSoon(...what){ // a part · '*' = every part · 'on' = the switch. Strokes arrive fast: one write half a second after the last change
  const c = charId(), d = cuUi.dirty[c] || (cuUi.dirty[c] = new Set()); for(const w of what){ d.add(w); cuUi.touched.add(c+':'+w); }
  clearTimeout(cuUi.timers[c]); cuUi.timers[c] = setTimeout(() => cuWrite(c), 500); }
function cuFlush(){ for(const c of Object.keys(cuUi.timers)){ clearTimeout(cuUi.timers[c]); cuWrite(c); } } // the dialog closes or the page goes away: write now
function cuSay(m){ cuUi.status = m; customSay('cuStatus', m); }
// the wardrobe drawing of one part alone, in the neutral pose the sheet is laid out for: every other part is a transparent sheet.
// flat = one colour (the editor's guide silhouette)
function cuSeedInto(c, part, look, flat){
  const g = canDraw(c); if(!g) return;
  const S = CU_SEED[part], others = Object.fromEntries(CU_IDS.filter(p => p!==part).map(p => [p, cuBlank()]));
  g.setTransform(1,0,0,1,0,0); g.clearRect(0, 0, c.width, c.height); g.save(); g.scale(CU_PX, CU_PX);
  drawFighter(g, S[0], S[1], {crouch:0, lean:0, jump:0, spread:part==='foot' ? 2 : -7/12, armR:0, armL:-90}, 1, 1, null, {...look, custom:others});
  g.restore();
  if(flat){ g.globalCompositeOperation = 'source-in'; g.fillStyle = flat; g.fillRect(0, 0, c.width, c.height); g.globalCompositeOperation = 'source-over'; }
}
function cuCommit(){ // the editor canvas is the truth while a part is open: copy it into the look, refresh the doll, save
  const c = $('cuCanvas'), L = cuLook();
  if(cuEmpty(c)) delete L.parts[cuUi.part];
  else { const cv = L.parts[cuUi.part] || (L.parts[cuUi.part] = cuNewCanvas(c.width, c.height)), g = cv.getContext('2d'); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(c, 0, 0); }
  L.any = Object.keys(L.parts).length>0;
  cuSaveSoon(cuUi.part); renderCuParts(); drawPreview($('cuPreview'), liveLook(), 1.7);
}
function cuPushUndo(){ const c = $('cuCanvas'); cuUi.undo.push(c.getContext('2d').getImageData(0, 0, c.width, c.height)); if(cuUi.undo.length>30) cuUi.undo.shift(); $('cuUndo').disabled = false; }
function cuPoint(e){ const c = $('cuCanvas'), r = c.getBoundingClientRect(); return [(e.clientX-r.left)*c.width/r.width, (e.clientY-r.top)*c.height/r.height]; }
function cuStamp(g, x, y){ const s = cuUi.size, x0 = Math.round(x-s/2), y0 = Math.round(y-s/2); if(cuUi.tool==='erase') g.clearRect(x0, y0, s, s); else g.fillRect(x0, y0, s, s); }
function cuStroke(from, to){
  const g = $('cuCanvas').getContext('2d'); g.fillStyle = cuUi.color;
  const n = Math.max(1, Math.ceil(Math.max(Math.abs(to[0]-from[0]), Math.abs(to[1]-from[1]))));
  for(let i=0;i<=n;i++) cuStamp(g, from[0]+(to[0]-from[0])*i/n, from[1]+(to[1]-from[1])*i/n);
}
function cuStrokeEnd(){ if(cuUi.pid==null) return; cuUi.pid = null; cuCommit(); }
const cuHex = v => [parseInt(v.slice(1,3),16), parseInt(v.slice(3,5),16), parseInt(v.slice(5,7),16), 255];
function cuFill(x, y){ // flood fill over pixels close to the clicked colour (soft edges of an imported picture fill too)
  const c = $('cuCanvas'), g = c.getContext('2d'), w = c.width, h = c.height, im = g.getImageData(0, 0, w, h), d = im.data;
  x = Math.floor(x); y = Math.floor(y); if(x<0 || y<0 || x>=w || y>=h) return;
  const at = (y*w+x)*4, from = [d[at], d[at+1], d[at+2], d[at+3]], to = cuHex(cuUi.color);
  if(from.every((v, i) => v===to[i])) return;
  const near = i => Math.abs(d[i]-from[0])<=16 && Math.abs(d[i+1]-from[1])<=16 && Math.abs(d[i+2]-from[2])<=16 && Math.abs(d[i+3]-from[3])<=16;
  const seen = new Uint8Array(w*h), stack = [y*w+x];
  while(stack.length){ const p = stack.pop(); if(seen[p]) continue; seen[p] = 1; const i = p*4; if(!near(i)) continue;
    d[i] = to[0]; d[i+1] = to[1]; d[i+2] = to[2]; d[i+3] = to[3];
    const px = p%w; if(px>0) stack.push(p-1); if(px<w-1) stack.push(p+1); if(p>=w) stack.push(p-w); if(p<w*(h-1)) stack.push(p+w); }
  g.putImageData(im, 0, 0);
}
function cuPick(x, y){ const c = $('cuCanvas'); x = Math.floor(x); y = Math.floor(y); if(x<0 || y<0 || x>=c.width || y>=c.height) return;
  const d = c.getContext('2d').getImageData(x, y, 1, 1).data; if(!d[3]) return;
  cuSetColor('#'+[d[0],d[1],d[2]].map(v => v.toString(16).padStart(2,'0')).join('')); cuSetTool('pen'); }
function renderCuBrush(){ // which colour and how big: the pressed swatch and a dot the size the pen lands on screen
  $('cuSwatches').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.color.toLowerCase()===cuUi.color.toLowerCase() ? 'true' : 'false'));
  const dot = $('cuSizeDot'), px = clamp(cuUi.size*cuUi.zoom, 2, 28)+'px'; dot.style.width = dot.style.height = px; dot.style.background = cuUi.tool==='erase' ? 'transparent' : cuUi.color;
  $('cuSizeOut').textContent = cuUi.size;
}
function cuSetColor(v){ if(!/^#[0-9a-f]{6}$/i.test(v)) return; cuUi.color = v; $('cuColor').value = v; renderCuBrush(); }
function cuSetTool(t){ cuUi.tool = t; $('cuTools').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.tool===t ? 'true' : 'false')); renderCuBrush(); }
function cuSetPart(p){ if(!CU_PARTS[p]) return; cuStrokeEnd(); cuUi.part = p; cuUi.undo = []; renderStudioDraw(); }
function renderCuParts(){
  const L = cuLook();
  $('cuParts').innerHTML = CU_IDS.map(p => { const name = escapeHTML(T('cu.part.'+p));
    return `<button type="button" class="fit-chip${L.parts[p]?' drawn':''}" data-part="${p}" aria-pressed="${cuUi.part===p?'true':'false'}"${L.parts[p]?` aria-label="${name} · ${escapeHTML(T('cu.drawn'))}"`:''}>${name}${L.parts[p]?' ●':''}</button>`; }).join('');
  $('cuOn').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.on==='1')===L.on ? 'true' : 'false'));
}
function renderStudioDraw(){
  if(cuUi.char!==charId()){ cuUi.char = charId(); cuUi.undo = []; } // undo snapshots belong to the character they were drawn for
  const L = cuLook(), P = CU_PARTS[cuUi.part], c = $('cuCanvas'), guide = $('cuGuide');
  $('cuChar').textContent = T('studio.scope', T('char.'+charId()+'.name'));
  renderCuParts(); customSay('cuStatus', cuUi.status); $('cuUndo').disabled = !cuUi.undo.length; $('cuHint').textContent = T('cu.hint.'+cuUi.part);
  if(!$('cuSwatches').innerHTML) $('cuSwatches').innerHTML = CU_SWATCHES.map(v => `<button type="button" data-color="${v}" style="background:${v}" aria-pressed="false" aria-label="${escapeHTML(T('cu.color'))} ${v}"></button>`).join('');
  const g = canDraw(c); if(!g || cuUi.pid!=null) return; // a redraw (language, reward) must not wipe the stroke under the pen
  const room = Math.min(CU_VIEW, $('cuBox').clientWidth || CU_VIEW);
  cuUi.zoom = Math.max(1, Math.floor(Math.min(room/P.w, CU_VIEW/P.h)));
  $('cuBox').style.minHeight = Math.max(1, Math.floor(room/CU_PARTS.head.w))*CU_PARTS.head.h+'px'; // the tallest part: the dialog keeps its height from part to part
  if(c.width!==P.w || c.height!==P.h){ c.width = guide.width = P.w; c.height = guide.height = P.h; }
  $('cuWrap').style.width = P.w*cuUi.zoom+'px'; $('cuWrap').style.aspectRatio = P.w+' / '+P.h;
  g.setTransform(1,0,0,1,0,0); g.clearRect(0, 0, P.w, P.h); if(L.parts[cuUi.part]) g.drawImage(L.parts[cuUi.part], 0, 0);
  cuSeedInto(guide, cuUi.part, lookOf(fitDefault()), '#141311'); // silhouette of the default doll: where this part sits and how big it is
  renderCuBrush(); drawPreview($('cuPreview'), liveLook(), 1.7);
}
function cuSheet(){ // every part in its cell, plus frames and (English, part of the file format) labels in the margins: import reads the cells only, so this doubles as the template
  const c = cuNewCanvas(CU_SHEET_W, CU_SHEET_H), g = c.getContext('2d'), L = cuLook();
  g.font = 'bold 10px monospace'; g.textBaseline = 'alphabetic';
  for(const p of CU_IDS){ const P = CU_PARTS[p];
    g.strokeStyle = '#8A93A6'; g.lineWidth = 1; g.strokeRect(P.x-0.5, P.y-0.5, P.w+1, P.h+1);
    g.fillStyle = '#8A93A6'; g.fillText(p.toUpperCase(), P.x, P.y-5);
    if(L.parts[p]) g.drawImage(L.parts[p], P.x, P.y); }
  return c;
}
function cuExport(){ cuStrokeEnd(); cuSheet().toBlob(b => { if(!b){ cuSay(['cu.exportFail']); return; } customDownload(b, 'mishima-dojo-look-'+charId()+'.png'); cuSay(['cu.exported']); }, 'image/png'); }
const cuSheetScale = (w, h) => { const k = w/CU_SHEET_W; return k>=1 && k<=CU_SHEET_SCALE_MAX && k===Math.floor(k) && h===CU_SHEET_H*k ? k : 0; };
function cuImportSheet(file){
  if(!file) return;
  if(!['image/png','image/webp'].includes(file.type) || file.size>CU_IMAGE_MAX){ cuSay(['cu.sheetBad']); return; }
  const c = charId();
  customFileImage(file).then(img => {
    const k = cuSheetScale(img.naturalWidth, img.naturalHeight);
    if(!k){ cuSay(['cu.sheetSize', CU_SHEET_W, CU_SHEET_H]); return; }
    if(c!==charId()) return;
    const parts = {};
    for(const p of CU_IDS){ const P = CU_PARTS[p], cv = cuNewCanvas(P.w, P.h); cv.getContext('2d').drawImage(img, P.x*k, P.y*k, P.w*k, P.h*k, 0, 0, P.w, P.h); if(!cuEmpty(cv)) parts[p] = cv; }
    const n = Object.keys(parts).length;
    if(!n){ cuSay(['cu.sheetEmpty']); return; }
    { const L = cuLook(); // an import replaces every part, here and in any other tab: always ask (결정 45(sound-pack) 전문)
      if(!customAsk('cu.importAsk')) return;
      cuStrokeEnd(); L.parts = parts; L.any = true; L.on = true; cuUi.undo = [];
      cuSaveSoon('*', 'on'); cuFlush(); cuSay(['cu.imported', n]); renderStudioDraw(); // a confirmed replace is written now, in one transaction
    }
  }).catch(() => cuSay(['cu.sheetBad']));
}
function cuImportImage(file){ // any picture into the open part: scaled to fit, centred
  if(!file) return;
  if(!CU_IMAGE_TYPES.includes(file.type) || file.size>CU_IMAGE_MAX){ cuSay(['cu.imageBad']); return; }
  const c = charId(), part = cuUi.part;
  customFileImage(file).then(img => {
    if(c!==charId() || part!==cuUi.part) return;
    if(!img.naturalWidth || img.naturalWidth*img.naturalHeight>CU_IMAGE_PIXELS){ cuSay(['cu.imageBad']); return; }
    const cv = $('cuCanvas'), g = cv.getContext('2d'), k = Math.min(cv.width/img.naturalWidth, cv.height/img.naturalHeight), w = img.naturalWidth*k, h = img.naturalHeight*k;
    cuPushUndo(); g.clearRect(0, 0, cv.width, cv.height); g.drawImage(img, (cv.width-w)/2, (cv.height-h)/2, w, h); cuCommit(); cuSay(null);
  }).catch(() => cuSay(['cu.imageBad']));
}
$('cuCanvas').addEventListener('pointerdown', e => {
  if(e.button || cuUi.pid!=null) return; e.preventDefault(); // one pen at a time: a second finger never joins the stroke
  const p = cuPoint(e);
  if(cuUi.tool==='pick'){ cuPick(p[0], p[1]); return; }
  cuPushUndo();
  if(cuUi.tool==='fill'){ cuFill(p[0], p[1]); cuCommit(); return; }
  cuUi.pid = e.pointerId; cuUi.last = p; try{ $('cuCanvas').setPointerCapture(e.pointerId); }catch(err){} cuStroke(p, p);
});
$('cuCanvas').addEventListener('pointermove', e => {
  if(cuUi.pid!==e.pointerId) return; e.preventDefault();
  if(e.pointerType==='mouse' && !e.buttons){ cuStrokeEnd(); return; } // released outside the canvas without capture
  const p = cuPoint(e); cuStroke(cuUi.last, p); cuUi.last = p;
});
['pointerup','pointercancel'].forEach(type => $('cuCanvas').addEventListener(type, e => { if(cuUi.pid===e.pointerId) cuStrokeEnd(); }));
$('cuTools').addEventListener('click', e => { const b = customHit(e, 'button[data-tool]'); if(b) cuSetTool(b.dataset.tool); });
$('cuParts').addEventListener('click', e => { const b = customHit(e, 'button[data-part]'); if(b) cuSetPart(b.dataset.part); });
$('cuSwatches').addEventListener('click', e => { const b = customHit(e, 'button[data-color]'); if(!b) return; if(cuUi.tool==='erase' || cuUi.tool==='pick') cuSetTool('pen'); cuSetColor(b.dataset.color); });
$('cuColor').addEventListener('input', () => cuSetColor($('cuColor').value));
$('cuSize').addEventListener('input', () => { cuUi.size = clamp(Math.round(+$('cuSize').value)||1, 1, 16); renderCuBrush(); });
$('cuOn').addEventListener('click', e => { const b = customHit(e, 'button[data-on]'); if(!b) return; cuLook().on = b.dataset.on==='1'; cuSaveSoon('on'); renderCuParts(); drawPreview($('cuPreview'), liveLook(), 1.7); });
$('cuUndo').addEventListener('click', () => { cuStrokeEnd(); const im = cuUi.undo.pop(); if(!im) return; $('cuCanvas').getContext('2d').putImageData(im, 0, 0); $('cuUndo').disabled = !cuUi.undo.length; cuCommit(); });
$('cuClear').addEventListener('click', () => { const c = $('cuCanvas'); cuStrokeEnd(); cuPushUndo(); c.getContext('2d').clearRect(0, 0, c.width, c.height); cuCommit(); });
$('cuSeed').addEventListener('click', () => { cuStrokeEnd(); cuPushUndo(); cuSeedInto($('cuCanvas'), cuUi.part, lookOf(store.fit)); cuCommit(); });
$('cuImage').addEventListener('click', () => $('cuImageFile').click());
$('cuImageFile').addEventListener('change', () => { const f = $('cuImageFile').files[0]; $('cuImageFile').value = ''; cuImportImage(f); });
$('cuExport').addEventListener('click', cuExport);
$('cuImport').addEventListener('click', () => $('cuSheetFile').click());
$('cuSheetFile').addEventListener('change', () => { const f = $('cuSheetFile').files[0]; $('cuSheetFile').value = ''; cuImportSheet(f); });
$('cuReset').addEventListener('click', () => {
  if(!cuLook().any || !customAsk('cu.resetAsk')) return;
  const L = cuLook(); cuStrokeEnd(); L.parts = {}; L.any = false; cuUi.undo = []; cuSaveSoon('*'); cuFlush(); cuSay(null); renderStudioDraw();
});
function studioClose(){ cuStrokeEnd(); cuFlush(); spTestStop(); } // #fitDlg closed (its one close listener is in 28-rewards.js): finish the stroke, write now, end the preview
addEventListener('pagehide', cuFlush);

/* ----- 사운드 팩 ----- */
const spUi = { slot:'', status:null, test:null, req:{}, done:new Set() }; // req: latest request per character:sound — a slow check never overrides a later choice
function spSay(m){ spUi.status = m; customSay('spStatus', m); }
const spType = file => SP_TYPE_OK.includes(file.type) ? file.type : SP_TYPES[String(file.name||'').split('.').pop().toLowerCase()] || ''; // browsers name aac/flac/m4a their own way: trust the extension then
function spCheck(blob){ // a clip must be a known audio type, small, short and playable here; resolves to an i18n error key or ''
  if(!SP_TYPE_OK.includes(blob.type)) return Promise.resolve('sp.errType');
  if(!blob.size || blob.size>SP_CLIP_MAX) return Promise.resolve('sp.errSize');
  if(typeof Audio==='undefined') return Promise.resolve('sp.errPlay');
  return new Promise(resolve => {
    const url = URL.createObjectURL(blob), a = new Audio(); let done = false;
    const end = code => { if(done) return; done = true; clearTimeout(timer); a.removeAttribute('src'); try{ a.load(); }catch(e){} URL.revokeObjectURL(url); resolve(code); };
    const timer = setTimeout(() => end('sp.errPlay'), 5000);
    a.preload = 'metadata';
    a.onloadedmetadata = () => {
      if(isFinite(a.duration)){ end(a.duration>SP_CLIP_SEC ? 'sp.errLong' : ''); return; }
      clearTimeout(timer); spDecodeSec(blob).then(sec => end(sec>SP_CLIP_SEC ? 'sp.errLong' : ''), () => end('sp.errPlay')); // a recording without a length header: decode it and measure
    };
    a.onerror = () => end('sp.errPlay'); a.src = url; try{ a.load(); }catch(e){}
  });
}
function spDecodeSec(blob){ // the real length of a clip, by decoding it (no playback, no audio device)
  const Ctx = typeof OfflineAudioContext!=='undefined' ? OfflineAudioContext : typeof webkitOfflineAudioContext!=='undefined' ? webkitOfflineAudioContext : null;
  if(!Ctx) return Promise.reject(new Error('decode'));
  return blob.arrayBuffer().then(buf => new Promise((resolve, reject) => { const p = new Ctx(1, 1, 44100).decodeAudioData(buf, b => resolve(b.duration), reject); if(p && p.catch) p.catch(reject); }));
}
const spClip = (blob, name) => ({blob, name:String(name||'').slice(0, 80), url:URL.createObjectURL(blob)});
function spDropClip(P, name){ const c = P.clips[name]; if(!c) return; sfxDrop(c.url); URL.revokeObjectURL(c.url); delete P.clips[name]; }
function spSave(c, names, fields){ // names: the sounds that changed ('*' = every sound: import, reset) · fields: 'on' / 'name' when that setting changed
  const P = custom.sound[c]; if(!P) return Promise.resolve();
  const list = names==='*' ? Object.keys(SND) : names||[];
  return customWrite([...list.map(k => ['sound:'+c+':'+k, P.clips[k] ? {blob:P.clips[k].blob, name:P.clips[k].name} : undefined]), ...(fields||[]).map(f => ['sound:'+c+':'+f, P[f]])]).catch(() => spSay(['sp.saveFail'])); }
const spCancel = (c, names) => { for(const k of names) spUi.req[c+':'+k] = (spUi.req[c+':'+k]||0)+1; }; // checks still running for these sounds are stale now
const spMark = (c, names) => { spCancel(c, names); for(const k of names) spUi.done.add(c+':'+k); }; // …and these were really changed here: a late restore leaves them alone
function spRestore(c, on, name, clips){
  if(on===undefined && name===undefined && !Object.keys(SND).some(k => clips[k])) return;
  const P = custom.sound[c] || (custom.sound[c] = {on:true, name:'', clips:{}}), kept = k => spUi.done.has(c+':'+k); // what was already changed here (spMark) stays as changed
  if(!kept('on')) P.on = on!==false;
  if(!kept('name')) P.name = typeof name==='string' ? name.slice(0, 40) : '';
  for(const k of Object.keys(SND)){ if(kept(k)) continue; spDropClip(P, k); const e = clips[k]; if(e && e.blob instanceof Blob && SP_TYPE_OK.includes(e.blob.type) && e.blob.size<=SP_CLIP_MAX) P.clips[k] = spClip(e.blob, e.name||k); }
  if(c===charId()){ customWarm(); if($('fitDlg').open) renderFit(); }
}
function spSetClip(name, file){
  if(!file || !SND[name]) return;
  const type = spType(file), blob = type && type!==file.type ? new Blob([file], {type}) : file, c = charId(), key = c+':'+name;
  spCancel(c, [name]); const id = spUi.req[key], sw = spUi.req[c+':on']; // sw: the pack switch as it stood when the file was picked
  spCheck(blob).then(err => {
    if(spUi.req[key]!==id) return; // another file, "default" or an import came after this one
    if(err){ spSay([err, Math.round(SP_CLIP_MAX/1048576), SP_CLIP_SEC]); return; }
    const P = custom.sound[c] || (custom.sound[c] = {on:true, name:'', clips:{}}), auto = spUi.req[c+':on']===sw; // a file turns the pack on, unless the switch was touched while it was checked
    spDropClip(P, name); P.clips[name] = spClip(blob, file.name||name); spUi.done.add(key); if(auto){ P.on = true; spUi.done.add(c+':on'); } // …recorded and saved like a press of the switch: a late restore must not turn it back off
    spSay(null); spSave(c, [name], auto ? ['on'] : []); if(c===charId()){ customWarm(); renderStudioSound(); }
  });
}
function spTestStop(){ if(spUi.test){ spUi.test.pause(); spUi.test = null; } } // leaving the tab or the dialog ends the preview
function spTest(name){ // preview: the assigned clip, or the built-in sound it would replace
  unlockAudio(); spTestStop();
  if(!snd.ok) return; if(!store.sound || store.sfxVol<=0){ spSay(['sp.muted']); return; }
  const clip = spPack().clips[name], a = spUi.test = new Audio(clip ? clip.url : ASSET_ROOT+SND[name]);
  a.volume = store.sfxVol/100*(clip ? 1 : SFX_GAIN[name]??1); const r = a.play(); if(r && r.catch) r.catch(() => {});
}
const spBase64 = blob => new Promise((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result).split(',')[1]||''); r.onerror = () => reject(r.error); r.readAsDataURL(blob); });
function spExport(){
  const P = spPack(), c = charId(), name = P.name, list = Object.keys(P.clips).map(k => [k, P.clips[k].name, P.clips[k].blob]); // the pack as it is at the click: a slot changed while it is read does not mix in
  if(!list.length){ spSay(['sp.exportEmpty']); return; }
  Promise.all(list.map(e => spBase64(e[2]))).then(data => {
    const pack = {app:'mishima-dojo', kind:'soundpack', v:1, char:c, name, sounds:Object.fromEntries(list.map((e, i) => [e[0], {name:e[1], type:e[2].type, data:data[i]}]))};
    customDownload(new Blob([JSON.stringify(pack)], {type:'application/json'}), customFileName(name, 'soundpack-'+c)+'.dojosound.json'); spSay(['sp.exported']);
  }).catch(() => spSay(['sp.exportFail']));
}
// a pack file → {name, clips:[{sound, blob, name}], skipped} for the sounds this character has (the file's own `char` is information only:
// a pack made for one character may be used on another). Anything unknown, oversized or mistyped is left out (never trusted)
function spParse(text, slots){
  let j; try{ j = JSON.parse(text); }catch(e){ return null; }
  if(!j || j.app!=='mishima-dojo' || j.kind!=='soundpack' || j.v!==1 || !j.sounds || typeof j.sounds!=='object' || Array.isArray(j.sounds)) return null;
  const clips = [];
  for(const k of slots){ const e = Object.prototype.hasOwnProperty.call(j.sounds, k) ? j.sounds[k] : null;
    if(!e || typeof e.data!=='string' || !SP_TYPE_OK.includes(e.type) || e.data.length>SP_CLIP_MAX*1.4) continue;
    let bin; try{ bin = atob(e.data); }catch(err){ continue; }
    const bytes = new Uint8Array(bin.length); for(let i=0;i<bin.length;i++) bytes[i] = bin.charCodeAt(i);
    clips.push({sound:k, blob:new Blob([bytes], {type:e.type}), name:String(e.name||k).slice(0, 80)}); }
  return {name:typeof j.name==='string' ? j.name.slice(0, 40) : '', clips, skipped:Object.keys(j.sounds).length-clips.length};
}
function spImport(file){
  if(!file) return;
  if(file.size>SP_PACK_MAX){ spSay(['sp.importBad']); return; }
  const c = charId(), slots = spSlots(); // the character this import is for, fixed now
  file.text().then(text => { const pack = spParse(text, slots); if(!pack){ spSay(['sp.importBad']); return null; }
    return Promise.all(pack.clips.map(e => spCheck(e.blob))).then(errs => { const ok = pack.clips.filter((e, i) => !errs[i]);
      if(c!==charId()) return;
      if(!ok.length){ spSay(['sp.importNone']); return; }
      { const P = custom.sound[c] || (custom.sound[c] = {on:true, name:'', clips:{}}); // an import replaces every clip, here and in any other tab: always ask
        if(!customAsk('sp.importAsk')) return;
        spMark(c, [...Object.keys(SND), 'on', 'name']);
        for(const k of Object.keys(P.clips)) spDropClip(P, k);
        for(const e of ok) P.clips[e.sound] = spClip(e.blob, e.name);
        P.name = pack.name; P.on = true; spSay(['sp.imported', ok.length, pack.skipped+pack.clips.length-ok.length]); spSave(c, '*', ['on','name']); customWarm(); renderStudioSound(); } });
  }).catch(() => spSay(['sp.importBad']));
}
function renderStudioSound(){
  const P = spPack();
  $('spChar').textContent = T('studio.scope', T('char.'+charId()+'.name')); customSay('spStatus', spUi.status);
  $('spName').placeholder = T('sp.namePh'); if($('spName').value!==P.name) $('spName').value = P.name;
  $('spOn').querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', (b.dataset.on==='1')===P.on ? 'true' : 'false'));
  $('spRows').dataset.on = P.on ? '1' : '0';
  $('spRows').innerHTML = spSlots().map(k => { const clip = P.clips[k], label = escapeHTML(T(charKey('sp.ev.'+k)));
    return `<div class="sp-row${clip?' set':''}"><b>${label}</b><span class="f">${escapeHTML(clip ? clip.name : T('sp.default'))}</span><span class="a"><button type="button" class="btn ghost" data-act="test" data-sound="${k}" aria-label="${escapeHTML(T('sp.test'))} · ${label}">▶</button><button type="button" class="btn ghost" data-act="pick" data-sound="${k}">${escapeHTML(T('sp.pick'))}</button><button type="button" class="btn ghost" data-act="clear" data-sound="${k}"${clip?'':' disabled'}>${escapeHTML(T('sp.clear'))}</button></span></div>`; }).join('');
}
$('spRows').addEventListener('click', e => {
  const b = customHit(e, 'button[data-act]'); if(!b) return;
  const name = b.dataset.sound, act = b.dataset.act;
  if(act==='test') spTest(name);
  else if(act==='pick'){ spUi.slot = name; $('spClipFile').click(); }
  else if(act==='clear'){ spMark(charId(), [name]); spDropClip(spPack(), name); spSay(null); spSave(charId(), [name]); renderStudioSound(); }
});
$('spClipFile').addEventListener('change', () => { const f = $('spClipFile').files[0]; $('spClipFile').value = ''; spSetClip(spUi.slot, f); });
$('spName').addEventListener('input', () => { spMark(charId(), ['name']); spPack().name = $('spName').value.slice(0, 40); }); // typed text survives a redraw (a check finishing); saved on change
$('spName').addEventListener('change', () => { spPack().name = $('spName').value.trim().slice(0, 40); spSave(charId(), [], ['name']); });
$('spOn').addEventListener('click', e => { const b = customHit(e, 'button[data-on]'); if(!b) return; spMark(charId(), ['on']); spPack().on = b.dataset.on==='1'; spSave(charId(), [], ['on']); customWarm(); renderStudioSound(); });
$('spExport').addEventListener('click', spExport);
$('spImport').addEventListener('click', () => $('spPackFile').click());
$('spPackFile').addEventListener('change', () => { const f = $('spPackFile').files[0]; $('spPackFile').value = ''; spImport(f); });
$('spReset').addEventListener('click', () => {
  const P = spPack(); if(!Object.keys(P.clips).length || !customAsk('sp.resetAsk')) return;
  spMark(charId(), Object.keys(SND)); for(const k of Object.keys(P.clips)) spDropClip(P, k); spSay(null); spSave(charId(), '*'); renderStudioSound();
});
function renderStudioNew(){ // NEW on the wardrobe button and a dot on the tabs, until this browser has opened each tab once
  const f = custom.fresh, any = f.draw || f.sound;
  $('fitNew').hidden = !any;
  $('fitTabs').querySelectorAll('button').forEach(b => { if(b.dataset.view in f) b.dataset.fresh = f[b.dataset.view] ? '1' : '0'; });
}
function studioSeen(view){ if(!custom.fresh[view]) return; custom.fresh[view] = false; customWrite([['seen:'+view, 1]]).catch(() => {}); renderStudioNew(); }
function renderStudio(){ // #fitDlg's two studio tabs and the wardrobe tab's pointer to them (fitView · renderFit · language change)
  $('fitCustomOn').hidden = !customParts();
  if(!$('fitDlg').open) return; // openFit draws the tab once, after the dialog is shown (canvas size, NEW badges)
  studioSeen(fit.view);
  if(fit.view==='draw') renderStudioDraw(); else if(fit.view==='sound') renderStudioSound();
}
$('fitStudioGo').addEventListener('click', () => fitView('draw'));
customLoad();
