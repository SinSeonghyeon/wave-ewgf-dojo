// Browser smoke: 직접 그리기 (결정 44(custom-look)) and 사운드 팩 (결정 45(sound-pack)) in a real Chrome —
// drawing, seeding, sheet export → import, pack export → import, and both surviving a reload (IndexedDB).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const {launch, sleep, sfxFiles} = require('../tools/cdp');
const {assemble} = require('../tools/assemble');
(async()=>{
  const root=path.join(__dirname,'..');
  const html=assemble()
    .replace(/const BOARD_URL = '[^']*';/, "const BOARD_URL = '';")
    .replace(/\}\)\(\);\s*<\/script>/, 'globalThis.studioTest={custom,customParts,customSfxUrl,CU_PARTS,CU_IDS,cuStroke,cuCommit,cuSetPart,cuSeedInto,cuSheet,cuImportSheet,cuEmpty,cuLook,cuUi,cuFlush,customWarm,liveLook,spUi,spTest,spDecodeSec,lookOf,fitDefault,drawFighter,currentLook,poseAt,setChar,charId,fitView,spSetClip,spPack,spSlots,spImport,spParse,playSfx,unlockAudio,snd,store,SND,T};})();</script>');
  const server=http.createServer((req,res)=>{
    const file=decodeURIComponent(req.url.split('?')[0].slice(1));
    if(file===''){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end(html);}
    if(sfxFiles(html).includes(file)){res.setHeader('Content-Type','audio/mpeg');return res.end(fs.readFileSync(path.join(root,file)));}
    res.writeHead(204);res.end();
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  let b;
  try{
    const probe=http.createServer();await new Promise(r=>probe.listen(0,'127.0.0.1',r));const debugPort=probe.address().port;await new Promise(r=>probe.close(r));
    b=await launch({port:debugPort,profile:'dojo-studio-smoke-'+Date.now()});
    const url=`http://127.0.0.1:${server.address().port}/?view=practice`;
    await b.navigate(url);
    const run=async expression=>{
      const r=await b.send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
      assert.ok(!r.result.exceptionDetails,JSON.stringify(r.result.exceptionDetails));return r.result.result.value;
    };
    // captured downloads: the export buttons click an <a download>; keep the blob instead of saving a file
    await run(`(()=>{window.saved=[];HTMLAnchorElement.prototype.click=function(){if(this.download)window.saved.push({name:this.download,blob:fetch(this.href).then(r=>r.blob())});};window.confirm=()=>true;window.savedNext=async()=>{for(let i=0;i<100&&!window.saved.length;i++)await new Promise(r=>setTimeout(r,50));if(!window.saved.length)throw new Error('no download within 5s');return window.saved.pop();};})()`);

    // ----- NEW 배지: 옷장 버튼과 탭의 점 -----
    await sleep(300);
    assert.deepEqual(await run(`[document.getElementById('fitNew').hidden,document.querySelector('#fitTabs button[data-view="draw"]').dataset.fresh,document.querySelector('#fitTabs button[data-view="sound"]').dataset.fresh]`),[false,'1','1'],'a browser that never opened the studio sees NEW');
    assert.equal(await run(`document.getElementById('studioOpen')`),null,'no studio entry outside the practice screen: #fitDlg lives inside it and would open invisibly');
    // ----- 직접 그리기 -----
    await run(`document.getElementById('fitOpen').click();document.querySelector('#fitTabs button[data-view="draw"]').click()`);
    assert.equal(await run(`document.getElementById('fitDraw').hidden`),false,'draw tab shown');
    assert.equal(await run(`studioTest.customParts()`),null,'nothing drawn: the wardrobe outfit is used');
    assert.deepEqual(await run(`[document.getElementById('cuCanvas').width,document.getElementById('cuCanvas').height]`),[128,128]);
    // every part's wardrobe seed lands inside its cell: something is drawn and it does not run off the sheet edge on all four sides
    const seeds=await run(`(()=>{const s=studioTest,out={};for(const p of s.CU_IDS){s.cuSetPart(p);const c=document.getElementById('cuGuide'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0,x0=1e9,x1=-1,y0=1e9,y1=-1;
      for(let y=0;y<c.height;y++)for(let x=0;x<c.width;x++)if(d[(y*c.width+x)*4+3]>32){n++;x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);}out[p]={n,x0,x1,y0,y1,w:c.width,h:c.height};}return out;})()`);
    for(const [p,s] of Object.entries(seeds)){
      assert.ok(s.n>s.w*s.h*0.12,p+': the default part fills a fair share of its cell '+JSON.stringify(s));
      assert.ok(s.x0>0||s.x1<s.w-1||s.y0>0||s.y1<s.h-1,p+': not a full-cell blob');
      assert.ok((s.x0+s.x1)/2>s.w*0.25&&(s.x0+s.x1)/2<s.w*0.75,p+': roughly centred across '+JSON.stringify(s));
    }
    // draw a stroke on the head with real pointer events, then seed the body from the outfit
    await run(`studioTest.cuSetPart('head')`);
    const box=await run(`(()=>{const r=document.getElementById('cuCanvas').getBoundingClientRect();return {x:r.left,y:r.top,w:r.width,h:r.height};})()`);
    assert.ok(box.w>=380&&Math.abs(box.w-box.h)<2,'the head canvas is a large square (3× on desktop) '+JSON.stringify(box));
    const mouse=(type,x,y)=>b.send('Input.dispatchMouseEvent',{type,x:box.x+x,y:box.y+y,button:'left',buttons:type==='mouseReleased'?0:1,clickCount:1});
    await mouse('mousePressed',box.w*0.3,box.h*0.5);await mouse('mouseMoved',box.w*0.7,box.h*0.5);await mouse('mouseReleased',box.w*0.7,box.h*0.5);
    const head=await run(`(()=>{const p=studioTest.customParts();if(!p||!p.head)return null;const d=p.head.getContext('2d').getImageData(64,64,1,1).data;return [...d];})()`);
    assert.deepEqual(head,[20,24,33,255],'the stroke painted the default ink through the middle of the head sheet');
    assert.equal(await run(`document.getElementById('cuUndo').disabled`),false);
    await run(`studioTest.cuSetPart('body');document.getElementById('cuSeed').click()`);
    assert.deepEqual(await run(`Object.keys(studioTest.customParts()).sort()`),['body','head']);
    // the live doll draws with the sheets in every animation pose without throwing, and differs from the wardrobe doll
    const differs=await run(`(()=>{const s=studioTest,mk=()=>{const c=document.createElement('canvas');c.width=240;c.height=240;return c;},a=mk(),z=mk();
      const poses=[{},{crouch:.9,lean:30,spread:.8},{kick:.8,jump:20},{knee:1,armR:100,armL:-100},{sweep:1.2,sink:8,crouch:1},{step:.8,reach:10,armR:94}];
      for(const p of poses){for(const [c,look] of [[a,s.liveLook()],[z,s.currentLook()]]){const g=c.getContext('2d');g.clearRect(0,0,240,240);s.drawFighter(g,120,220,p,1,1,null,look);s.drawFighter(g,120,220,p,-1,.5,'#fff',look);}}
      const A=a.getContext('2d').getImageData(0,0,240,240).data,Z=z.getContext('2d').getImageData(0,0,240,240).data;let n=0;for(let i=0;i<A.length;i+=4)if(A[i]!==Z[i]||A[i+3]!==Z[i+3])n++;return n;})()`);
    assert.ok(differs>50,'custom sheets change the drawn doll');
    // back on the wardrobe tab the doll shows what was just drawn (not the picture from when the dialog opened)
    const dollInk=()=>run(`(()=>{const c=document.getElementById('fitPreview'),d=c.getContext('2d').getImageData(0,0,c.width,c.height).data;let n=0;for(let i=3;i<d.length;i+=4)if(d[i])n++;return n;})()`);
    await run(`document.querySelector('#fitTabs button[data-view="fit"]').click()`);const inkDrawn=await dollInk();
    await run(`document.querySelector('#fitTabs button[data-view="draw"]').click();document.querySelector('#cuOn button[data-on="0"]').click();document.querySelector('#fitTabs button[data-view="fit"]').click()`);
    assert.notEqual(await dollInk(),inkDrawn,'the wardrobe doll follows the drawing switch at once');
    await run(`document.querySelector('#fitTabs button[data-view="draw"]').click();document.querySelector('#cuOn button[data-on="1"]').click()`);
    // sheet export → wipe → import gives the same parts back
    await run(`document.getElementById('cuExport').click()`);await sleep(300);
    const sheet=await run(`(async()=>{const f=await window.savedNext(),blob=await f.blob;window.sheet=new File([blob],f.name,{type:blob.type});const img=await createImageBitmap(blob);return {name:f.name,type:blob.type,w:img.width,h:img.height};})()`);
    assert.deepEqual(sheet,{name:'mishima-dojo-look-kazuya.png',type:'image/png',w:304,h:160});
    const before=await run(`Object.fromEntries(Object.entries(studioTest.customParts()).map(([k,c])=>[k,c.toDataURL()]))`);
    await run(`document.getElementById('cuReset').click()`);
    assert.equal(await run(`studioTest.customParts()`),null,'cleared');
    await run(`studioTest.cuImportSheet(window.sheet)`);await sleep(500);
    assert.deepEqual(await run(`Object.fromEntries(Object.entries(studioTest.customParts()).map(([k,c])=>[k,c.toDataURL()]))`),before,'the imported sheet restores exactly the exported parts (frames and labels stay outside the cells)');
    assert.match(await run(`document.getElementById('cuStatus').textContent`),/2/);assert.equal(await run(`document.getElementById('cuStatus').hidden`),false);
    // a picture of the wrong size is refused and changes nothing
    await run(`(async()=>{const c=document.createElement('canvas');c.width=300;c.height=160;const blob=await new Promise(r=>c.toBlob(r,'image/png'));studioTest.cuImportSheet(new File([blob],'x.png',{type:'image/png'}));})()`);await sleep(300);
    assert.deepEqual(await run(`Object.keys(studioTest.customParts()).sort()`),['body','head']);
    // undo snapshots never cross characters; a stroke is one pointer
    assert.equal(await run(`studioTest.cuUi.undo.length`),0,'import clears undo');
    // looks are per character, and "wardrobe outfit" switches the drawing off without deleting it
    await run(`document.getElementById('fitDlg').close();studioTest.setChar('hwoarang')`);
    assert.equal(await run(`studioTest.customParts()`),null,'another character has its own (empty) look');
    await run(`studioTest.setChar('kazuya');document.getElementById('fitOpen').click();document.querySelector('#cuOn button[data-on="0"]').click()`);
    assert.equal(await run(`studioTest.customParts()`),null);
    await run(`document.querySelector('#cuOn button[data-on="1"]').click()`);
    assert.equal(await run(`Object.keys(studioTest.customParts()).length`),2);

    // ----- 사운드 팩 -----
    await run(`document.querySelector('#fitTabs button[data-view="sound"]').click()`);
    assert.equal(await run(`document.querySelectorAll('#spRows .sp-row').length`),9,'the default character lists its nine sounds');
    assert.equal(await run(`document.getElementById('fitNew').hidden`),true,'both tabs opened: NEW is gone');
    // a short generated WAV stands in for the player's file
    await run(`window.wav=(sec)=>{const rate=8000,n=Math.round(rate*sec),b=new ArrayBuffer(44+n*2),v=new DataView(b),w=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
      w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
      for(let i=0;i<n;i++)v.setInt16(44+i*2,Math.sin(i/6)*8000,true);return new File([b],'my-sound.wav',{type:'audio/wav'});}`);
    await run(`studioTest.unlockAudio();studioTest.spSetClip('ewgf',window.wav(0.3));studioTest.spSetClip('hit',window.wav(0.2))`);await sleep(600);
    // a slow check never overrides a later choice: "default" pressed while a new file is still being checked, and two files in a row
    await run(`studioTest.spSetClip('wsc',window.wav(0.2))`);await sleep(400);assert.match(await run(`studioTest.customSfxUrl('wsc')`),/^blob:/);
    await run(`studioTest.spSetClip('wsc',window.wav(0.3));studioTest.spSetClip('giwon',window.wav(0.3));studioTest.spSetClip('giwon',window.wav(0.2));document.querySelector('#spRows button[data-act="clear"][data-sound="wsc"]').click()`);await sleep(600);
    assert.deepEqual(await run(`[studioTest.customSfxUrl('wsc'),studioTest.spPack().clips.giwon.blob.size]`),['',44+Math.round(8000*0.2)*2],'"default" pressed during the check wins; of two files the later one stays');
    await run(`document.querySelector('#spRows button[data-act="clear"][data-sound="giwon"]').click()`);
    assert.deepEqual(await run(`Object.keys(studioTest.spPack().clips).sort()`),['ewgf','hit']);
    await run(`studioTest.spSetClip('giwon',window.wav(0.2));document.querySelector('#spOn button[data-on="0"]').click()`);await sleep(600);
    assert.deepEqual(await run(`[studioTest.spPack().on,!!studioTest.spPack().clips.giwon]`),[false,true],'the switch turned off during a check stays off; the file is still assigned');
    await run(`document.querySelector('#spOn button[data-on="1"]').click();document.querySelector('#spRows button[data-act="clear"][data-sound="giwon"]').click()`);
    assert.match(await run(`studioTest.customSfxUrl('ewgf')`),/^blob:/);
    assert.equal(await run(`studioTest.customSfxUrl('wave')`),'','unassigned sounds stay built in');
    assert.equal(await run(`document.querySelector('#spRows .sp-row.set .f').textContent`),'my-sound.wav');
    const played=await run(`(async()=>{const s=studioTest;s.playSfx('ewgf');s.playSfx('wave');await new Promise(r=>setTimeout(r,150));const key=Object.keys(s.snd.pool).find(k=>k.startsWith('ewgf|blob:'));
      return {custom:!!key&&s.snd.pool[key].some(a=>a.currentTime>0||!a.paused),builtin:!!s.snd.pool.wave,volume:key?s.snd.pool[key][1].volume:-1};})()`);
    assert.deepEqual(played,{custom:true,builtin:true,volume:1},'the assigned clip plays at the plain effects volume, the rest from sfx/');
    // a recording without a length header (MediaRecorder) is measured by decoding it, then accepted when short
    const rec=await run(`(async()=>{const ac=new AudioContext(),dest=ac.createMediaStreamDestination(),o=ac.createOscillator();o.connect(dest);o.start();const r=new MediaRecorder(dest.stream),chunks=[];r.ondataavailable=e=>chunks.push(e.data);
      const done=new Promise(res=>r.onstop=res);r.start(100);await new Promise(res=>setTimeout(res,500));r.stop();await done;o.stop();await ac.close();const blob=new Blob(chunks,{type:r.mimeType});
      const a=new Audio(URL.createObjectURL(blob));await new Promise(res=>a.onloadedmetadata=res);studioTest.spSetClip('backdash',new File([blob],'rec.webm',{type:blob.type}));return {type:blob.type,duration:String(a.duration),decoded:await studioTest.spDecodeSec(blob)};})()`);
    await sleep(900);
    assert.ok(rec.decoded>0.2&&rec.decoded<2,'decoding measures the real length whatever the header says: '+JSON.stringify(rec));console.log('recording header duration:',rec.duration);
    assert.match(await run(`studioTest.customSfxUrl('backdash')`),/^blob:/,'measured by decoding and accepted');
    assert.equal(await run(`studioTest.spPack().clips.backdash.blob.type`),'audio/webm','a codec suffix on the type is normalised');
    await run(`document.querySelector('#spRows button[data-act="clear"][data-sound="backdash"]').click()`);
    // the preview stops when the tab or the dialog is left
    await run(`studioTest.spTest('ewgf')`);assert.equal(await run(`!!studioTest.spUi.test`),true);
    await run(`document.querySelector('#fitTabs button[data-view="fit"]').click()`);assert.equal(await run(`studioTest.spUi.test`),null);
    await run(`document.querySelector('#fitTabs button[data-view="sound"]').click()`);
    // too long and wrong type are refused with a message
    await run(`studioTest.spSetClip('wave',window.wav(11))`);await sleep(500);
    assert.equal(await run(`studioTest.customSfxUrl('wave')`),'');assert.ok((await run(`document.getElementById('spStatus').textContent`)).length>5);
    await run(`studioTest.spSetClip('wave',new File(['<html>'],'x.html',{type:'text/html'}))`);await sleep(100);
    assert.equal(await run(`studioTest.customSfxUrl('wave')`),'');
    // export → the pack file → import on another character keeps only the sounds that character has
    await run(`document.getElementById('spName').value='내 팩';document.getElementById('spName').dispatchEvent(new Event('change'));document.getElementById('spExport').click()`);await sleep(400);
    const pack=await run(`(async()=>{const f=await window.savedNext(),blob=await f.blob,text=await blob.text();window.pack=new File([text],f.name,{type:'application/json'});const j=JSON.parse(text);return {name:f.name,app:j.app,kind:j.kind,v:j.v,char:j.char,title:j.name,sounds:Object.keys(j.sounds).sort(),type:j.sounds.ewgf.type};})()`);
    assert.deepEqual(pack,{name:'내 팩.dojosound.json',app:'mishima-dojo',kind:'soundpack',v:1,char:'kazuya',title:'내 팩',sounds:['ewgf','hit'],type:'audio/wav'});
    await run(`document.getElementById('fitDlg').close();studioTest.setChar('bryan');document.getElementById('fitOpen').click()`);
    assert.equal(await run(`document.querySelectorAll('#spRows .sp-row').length`),4,'a character lists only the sounds it makes');
    await run(`studioTest.spImport(window.pack)`);await sleep(700);
    assert.deepEqual(await run(`Object.keys(studioTest.spPack().clips)`),['hit'],'the other character has no 초풍 sound, so only the hit clip arrives');
    assert.equal(await run(`document.getElementById('spName').value`),'내 팩');
    await run(`studioTest.spImport(new File(['{"app":"other"}'],'bad.json',{type:'application/json'}))`);await sleep(200);
    assert.deepEqual(await run(`Object.keys(studioTest.spPack().clips)`),['hit'],'a foreign file changes nothing');
    await run(`document.querySelector('#spOn button[data-on="0"]').click()`);
    assert.equal(await run(`studioTest.customSfxUrl('hit')`),'','"default sounds" mutes the pack without deleting it');
    await run(`document.querySelector('#spOn button[data-on="1"]').click();document.getElementById('fitDlg').close();studioTest.setChar('kazuya')`);
    // closing the dialog writes the pending look at once (no half-second window to lose a stroke)

    // another tab of this browser saved a hand and a wave clip meanwhile; an edit here writes only what it changed, so both survive
    await run(`(async()=>{const db=await new Promise((res,rej)=>{const r=indexedDB.open('mishima-dojo-custom',1);r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error);});
      const c=document.createElement('canvas');c.width=32;c.height=32;const g=c.getContext('2d');g.fillStyle='#ff0000';g.fillRect(4,4,20,20);
      await new Promise((res,rej)=>{const tx=db.transaction('kv','readwrite'),s=tx.objectStore('kv');s.put(c.toDataURL('image/png'),'look:kazuya:hand');s.put({blob:window.wav(0.2),name:'other-tab.wav'},'sound:kazuya:wave');tx.oncomplete=res;tx.onerror=()=>rej(tx.error);});db.close();})()`);
    await run(`document.getElementById('fitOpen').click();document.querySelector('#fitTabs button[data-view="draw"]').click();studioTest.cuSetPart('foot');document.getElementById('cuSeed').click();
      document.querySelector('#fitTabs button[data-view="sound"]').click();document.getElementById('spName').value='내 팩 2';document.getElementById('spName').dispatchEvent(new Event('change'));document.getElementById('fitDlg').close()`);
    await sleep(300);
    // ----- reload: both come back from IndexedDB, nothing went to localStorage -----
    assert.doesNotMatch(await run(`JSON.stringify(localStorage)`),/blob:|data:image|soundpack/);
    await b.navigate(url);await sleep(600);
    assert.deepEqual(await run(`Object.keys(studioTest.customParts()||{}).sort()`),['body','foot','hand','head'],'the drawing survives a reload, with the part the other tab saved');
    assert.deepEqual(await run(`[Object.keys(studioTest.custom.sound.kazuya.clips).sort(),studioTest.custom.sound.kazuya.name]`),[['ewgf','hit','wave'],'내 팩 2'],'renaming the pack did not drop the other tab\'s clip');
    assert.deepEqual(await run(`[Object.keys(studioTest.custom.sound.bryan.clips),studioTest.custom.sound.bryan.name]`),[['hit'],'내 팩']);
    assert.match(await run(`studioTest.customSfxUrl('ewgf')`),/^blob:/);
    assert.equal(await run(`document.getElementById('fitNew').hidden`),true,'seen tabs stay seen after a reload');
    assert.deepEqual(b.errors||[],[],'no console errors');
    if(process.env.STUDIO_SHOT){ // manual look: STUDIO_SHOT=<folder> saves both tabs
      for(const view of ['draw','sound']){ await run(`document.getElementById('fitDlg').open||document.getElementById('fitOpen').click();document.querySelector('#fitTabs button[data-view="${view}"]').click()`);await sleep(300);
        const shot=await b.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(process.env.STUDIO_SHOT,'studio-'+view+'.png'),Buffer.from(shot.result.data,'base64')); }
      await run(`document.getElementById('fitDlg').close()`);await sleep(300);
      const shot=await b.send('Page.captureScreenshot',{format:'png'});fs.writeFileSync(path.join(process.env.STUDIO_SHOT,'studio-stage.png'),Buffer.from(shot.result.data,'base64'));
    }
    console.log('smoke-studio: ok');
  } finally { if(b) b.close(); server.close(); }
})().catch(e=>{console.error(e);process.exit(1);});
