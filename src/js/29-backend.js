/* ---------- backend: local N-try challenges, rankings, nickname, visit counter, shoutbox (BOARD_URL lives in 26-backend-config.js) ---------- */
// CHALLENGES / BOARDS / challengeTarget live next to MODES in 20-trials.js.
function completeChallenge(c, target){ // a finished run is kept (until the next start) as the result the board submits
  c.status='done'; c.result={completed:true, window:store.window, char:charId(), rec:{hits:c.stats.hits, target, best:c.stats.best}};
  boardSubmit();
}
const board = { tab:'wave10', data:{}, msg:'', seq:0, rev:{}, loads:new Map(), deleting:false, submitting:false, loadAfterDelete:false, submitQueue:[] }; // queued writes own their result/payload/identity; changing the visible mode cannot replace them
const live = { visits:null, posts:null, crowns:{}, postsMsg:'', postsLoading:false, posting:false, voting:false, replying:false, editing:false, postsSeq:0, replyTo:0, replyText:'', edit:null, visitsBusy:false, nickBusy:false, nickMsg:'', nickLost:false }; // post mutations share one busy gate; postsSeq keeps an older list load from replacing a newer response
// crowns: nick → [[board, rank]…] from /posts (결정 41(crown)) · edit: the post or reply being edited {kind, id, text} (결정 40(post-edit))
// nickLost: a 403 arrived while the result card was up
const TIERS = [1, 10, 20, 50, 70]; // upper bounds of "top N%" for grades SS S A B C (tier 0..4); anything above is D (tier 5). Titles: tier.N.title, comments: tier.N.<mode>
// Grade for the result banner. Tiny boards count as ten players so 1st of 1 lands on S (top 10%), not SS — and 1st of 1 is never "D" at top 100%.
function tierOf(rank, total){ const p = pctTop(rank, Math.max(total, 10)); const i = TIERS.findIndex(t => p<=t); return i<0 ? 5 : i; }
const pctTop = (rank, total) => Math.max(1, Math.ceil(rank / Math.max(1,total) * 100)); // "top N%" — 1st of 1 is top 100%
// Wave chart top band: the wave10 top-10% score (cut10 from /top or /submit), null until the board answers → WAVE_TOP_DEFAULT.
// The board never resets (2026-09-14). Keep the last cut until an initial/manual board load or a score mutation returns a newer one; no background D1 polling.
const WAVE_TOP_DEFAULT = 5;
const boardSet = (t, d) => { board.data[t] = d; };
const waveTop = () => { const d = board.data.wave10; return !!d && Number.isFinite(d.cut10) && d.cut10>0 ? d.cut10 : null; };
const waveTopText = cut => cut==null ? T('wave.topFixed') : T('wave.top', cut.toFixed(1));
const waveYMax = top => Math.max(8, Math.ceil(top)+1); // keep the band on the chart when the cut climbs past 8 dashes/s
const waveGrid = yMax => { const g = []; for(let v=2; v<=yMax; v+=2) g.push(v); return g; };
const KST_DAY = () => new Date(Date.now() + 9*3600e3).toISOString().slice(0,10); // same key as the worker's dayKey
function boardEntry(r, m){ // pure: finished trial result → submission payload (null in free practice / no result). Unit-tested.
  const n = challengeTarget(m);
  if(!r || !r.rec || !MODES[m] || (!MODES[m].start && !n)) return null;
  if(n && (!r.completed || r.rec.target!==n))return null;
  const rec = r.rec, e = {board:m, win:r.window, lang:store.lang};
  if(n){e.score=rec.hits;e.tie=rec.best;e.detail={hits:rec.hits,target:rec.target,best:rec.best};}
  else if(m==='wave10'){ e.score = +rec.score; e.tie = rec.chain||0; e.detail = {dashes:rec.dashes, chain:rec.chain||0}; }
  else if(m==='wave5'){ e.score = rec.score; e.tie = rec.chain||0; e.detail = {chain:rec.chain||0}; } // score = −centiseconds (결정 42(wave5))
  else if(m==='combo10'){ e.score = rec.score; e.tie = rec.dps||0; e.detail = {hits:rec.hits, target:rec.target, mean:rec.mean, dps:rec.dps||0}; }
  else if(m==='rush30'){ e.score = rec.score; e.tie = rec.kills||0; e.detail = {kills:rec.kills||0, whiffs:rec.whiffs||0, dashPts:rec.dashPts||0}; }
  else if(m==='bd10'){ e.score = +rec.score; e.tie = rec.top||0; e.detail = {dashes:rec.dashes||0, top:rec.top||0, chain:rec.chain||0}; }
  else { e.score = rec.score; e.tie = -Math.abs(rec.mean) || 0; e.detail = {hits:rec.hits, target:rec.target, mean:rec.mean}; }
  e.detail.char = r.char || CHAR_DEFAULT; // whose record it is (결정 34(char-select)); one board per mode, characters mixed
  if(r.replay) e.replay = r.replay; // the server keeps it only while the row is in the top 10 (결정 39(replay))
  return e;
}
function boardRowText(m, row){ const x = recText(m, {score:row.score, ...(row.detail||{})}); return {label: x.label ?? String(row.score), sub: x.sub ?? ''}; }
const cleanNick = v => String(v||'').replace(/\s+/g,' ').trim();
const nickKey = n => n.normalize('NFKC').toLowerCase(); // same identity rule as the worker: a case/width change of my own nickname is not a new claim
const hasNick = () => !!(store.nick && store.nickToken);
const closeDlg = id => { const d = $(id); if(d.open && typeof d.close==='function') d.close(); };
// Nickname gate: claimed once via POST /nick, unique server-side; the token comes back and every submit/post carries it.
function renderNick(){
  renderAccount();
  const has = hasNick();
  $('nickInput').placeholder = T('board.nickPh'); $('nickMsg').textContent = msg(live.nickMsg); $('nickSubmit').disabled = live.nickBusy || accountSync.busy;
  $('nickClose').hidden = !has;
  $('nickLater').hidden = has;
  const b = $('nickBtn'); b.hidden = !BOARD_URL; b.textContent = has ? T('nick.change', store.nick) : T('nick.set');
  $('postNickLabel').textContent = has ? store.nick : '';
}
function openNick(msgKey, linkOffer=false){
  if(!BOARD_URL) return;
  donateNudgeDefer();
  if(trial.running || trial.cdTimer) endTrial(true); // a modal pauses input but not the clock: cancel rather than let the trial end blind
  if(CHALLENGES[mode]) resetInput(); // cancels a running local challenge like any other modal
  $('accountPass').value=$('currentPass').value=$('newPass').value='';
  $('nickInput').readOnly=linkOffer;
  live.nickMsg = msgKey ? [msgKey] : ''; $('nickInput').value = store.nick || ''; renderNick();
  const d = $('nickDlg'); if(!d.open && typeof d.showModal==='function') d.showModal(); jackpotPause();
  if(linkOffer) $('accountPass').focus?.();
}
async function claimNick(n,autoClaim=false){
  if(account)return;
  if(live.nickBusy) return;
  live.nickBusy = true; live.nickMsg = ['nick.checking']; renderNick();
  try{
    const res = await boardFetch('/nick', {method:'POST', body:JSON.stringify({nick:n})});
    if(!store.nick || nickKey(res.nick)!==nickKey(store.nick)) store.votes = {}; // votes belong to the nickname: a new identity starts with none
    store.nick = res.nick; store.nickToken = res.token; save(); live.nickMsg = ''; live.nickLost = false;
    if(autoClaim && $('nickDlg').open){openNick(undefined,true); rememberLinkOffer();}
    else if(!autoClaim){rememberLinkOffer(); closeDlg('nickDlg');}
    boardLoad(); renderPosts(); boardSubmit(); // a trial result that ended without a (valid) token is submitted now
  }catch(err){
    live.nickMsg = [err.message==='taken' ? 'nick.taken' : err.message==='rate' ? 'nick.tooFast' : err.message==='nick' ? 'board.nickBad' : 'nick.fail'];
  }
  live.nickBusy = false; renderNick();
}
function lostNick(){
  if(account){ accountExpired(); return; } // server no longer recognises our token
  store.nick = ''; store.nickToken = ''; store.votes = {}; save(); renderNick(); renderPosts();
  ++board.seq; // pending reads belong to the expired identity; release their UI immediately
  if(board.msg && board.msg[0]==='board.loading') setBoardMsg('');
  renderBoard();
  if($('shareDlg').open || trial.openTimer) live.nickLost = true; else openNick('nick.expired'); // the result card is up or about to open: ask after it closes instead of stacking modals
}
$('nickForm').addEventListener('submit', ev => {
  ev.preventDefault(); const n = cleanNick($('nickInput').value);
  if(!nickOk(n)){ live.nickMsg = ['board.nickBad']; renderNick(); return; }
  if(account || live.nickBusy || accountSync.busy)return;
  const own=hasNick() && nickKey(n)===nickKey(store.nick);
  if($('accountPass').value || own){ switchAccount(own?'link':'register'); return; }
  claimNick(n);
});
$('nickClose').addEventListener('click', () => closeDlg('nickDlg'));
$('nickLater').addEventListener('click', () => closeDlg('nickDlg'));
$('nickDlg').addEventListener('close', () => { $('accountPass').value=$('currentPass').value=$('newPass').value=''; renderNick(); renderTrialRank(); setTimeout(renderRewards, 0); });
$('nickBtn').addEventListener('click', () => openNick());
function setBoardMsg(m){ board.msg = m; $('boardMsg').textContent = msg(m); }
async function boardFetch(path, init){
  if(!BOARD_URL) throw Error('disabled');
  if(REPLAY) throw new Error('replay'); // the replay window never talks to the server (결정 39(replay))
  if(PREVIEW_STATS && path==='/visits') return PREVIEW_STATS.visits;
  if(PREVIEW_STATS && path==='/pageviews') return {pages:PREVIEW_STATS.pages};
  const headers = {...(init && init.body ? {'content-type':'application/json'} : {}), ...(init && init.headers || {})}; // GETs and bodiless POSTs stay preflight-free
  const signal = typeof AbortSignal!=='undefined' && AbortSignal.timeout ? AbortSignal.timeout(10000) : undefined; // a hung request must not pin busy flags (gate, submit, post) forever
  const res = await fetch(BOARD_URL + path, {signal, ...init, headers});
  const j = await res.json().catch(() => null);
  // The pre-2026-09-15 Worker reports D1 quota exhaustion as {error:'server',message:'Exceeded D1...'}.
  // Recognise it until every deployment is on the explicit 503 {error:'quota'} contract.
  const quota = j && /exceeded D1's free tier daily row (?:read|write) limit/i.test(String(j.message||''));
  if(path==='/account/sync' && res.status===409 && j?.error==='gap')return j;
  if(path==='/account/reset' && res.status===409 && j?.error==='generation')return j;
  if(!res.ok || !j) throw new Error(quota ? 'quota' : (j && j.error) || ('http '+res.status));
  return j;
}
const boardLoadKey = () => JSON.stringify([board.tab,hasNick()?store.nick:'',hasNick()?store.nickToken:'',board.rev[board.tab]||0]);
function renderBoard(){
  if(!BOARD_URL) return;
  const t = board.tab, d = board.data[t], me = hasNick() && d && d.me && nickKey(d.me.nick)===nickKey(store.nick) ? d.me : null;
  document.querySelectorAll('#boardTabs button').forEach(b => { b.setAttribute('aria-pressed', b.dataset.board===t?'true':'false'); b.disabled=board.deleting; });
  $('boardRefresh').disabled = board.deleting || board.loads.has(boardLoadKey());
  $('boardInfo').textContent = d && d.total ? T('board.total', d.total) : '';
  $('boardMe').textContent = !d ? '' : me ? T('board.me', me.rank, d.total, pctTop(me.rank, d.total)) : T('board.meNone');
  $('boardMsg').textContent = msg(board.msg);
  const rows = d ? d.rows : [];
  // a board two characters can reach tags every row; rows from before the selector have no char and were all the default character
  const tag = r => boardMixed(t) ? `<small class="char-tag">${escapeHTML(T('char.'+(CHAR_IDS.includes(r.detail&&r.detail.char) ? r.detail.char : CHAR_DEFAULT)+'.name'))}</small>` : '';
  const play = r => r.replay && boardOn(t) ? `<button class="board-replay" data-replay-id="${r.id}" aria-label="${escapeHTML(T('replay.openAria', r.nick))}" title="${escapeHTML(T('replay.openAria', r.nick))}">${escapeHTML(T('replay.open'))}</button>` : ''; // 결정 39(replay): top-10 rows that kept one
  const tr = r => { const mine = me && r.id===me.id, x = boardRowText(t, r), del = mine ? `<button class="board-delete" data-delete-score aria-label="${escapeHTML(T('board.deleteAria'))}"${board.deleting||board.submitting?' disabled':''}>${escapeHTML(T('board.delete'))}</button>` : ''; return `<tr${mine?' class="me"':''}><td class="n">${r.rank}</td><td>${escapeHTML(r.nick)}${tag(r)}</td><td class="s">${escapeHTML(x.label)}<small>${escapeHTML(x.sub)}</small></td><td class="act">${play(r)}${del}</td></tr>`; };
  const below = me && !rows.some(r => r.id===me.id) ? `<tr class="sep"><td colspan="4">⋯</td></tr>` + tr(me) : ''; // my row when it sits under the top list
  $('boardList').innerHTML = !d ? '' : !rows.length ? `<div class="empty">${escapeHTML(T('board.empty'))}</div>` :
    `<table><thead><tr><th>${escapeHTML(T('board.hRank'))}</th><th>${escapeHTML(T('board.hNick'))}</th><th>${escapeHTML(T('board.hScore'))}</th><th></th></tr></thead><tbody>` +
    rows.map(tr).join('') + below + '</tbody></table>';
}
let boardLoadPending = true; // first practice entry, or a refresh requested while the board is hidden
async function boardLoad(){
  if(!BOARD_URL) return;
  boardLoadPending = siteView!=='practice';
  if(boardLoadPending) return;
  if(board.deleting){ board.loadAfterDelete = true; renderBoard(); return; }
  const t = board.tab, seq = ++board.seq, key = boardLoadKey();
  // Share only in-flight reads. Completed reads are never cached; identity/revision changes get a fresh request.
  let pending = board.loads.get(key);
  if(!pending){
    pending = boardFetch('/top?board='+t+(hasNick() ? '&nick='+encodeURIComponent(store.nick) : ''))
      .catch(()=>null).finally(()=>{ board.loads.delete(key); });
    board.loads.set(key,pending);
  }
  setBoardMsg(['board.loading']); renderBoard();
  const d = await pending;
  if(seq!==board.seq || key!==boardLoadKey()) return; // key includes identity/revision; only the latest consumer renders the shared response
  if(d){ boardSet(t, d); setBoardMsg(''); if(t==='wave10') renderWave(); } else setBoardMsg(['board.loadFail']); // wave10 carries cut10: the chart's top band follows it
  renderBoard();
}
async function boardDelete(){
  const t = board.tab, d = board.data[t];
  if(!BOARD_URL || board.deleting || board.submitting || !hasNick() || !d || !d.me || nickKey(d.me.nick)!==nickKey(store.nick)) return;
  if(typeof confirm==='function' && !confirm(T('board.deleteConfirm'))) return;
  const nick = store.nick, token = store.nickToken; board.deleting = true; ++board.seq; board.rev[t]=(board.rev[t]||0)+1; setBoardMsg(['board.deleting']); renderBoard();
  try{
    const res = await boardFetch('/score', {method:'DELETE', body:JSON.stringify({board:t, nick, token})});
    if(nick===store.nick && token===store.nickToken){ boardSet(t, res); if(t==='wave10') renderWave(); if(board.tab===t) setBoardMsg(['board.deleted']); }
  }catch(err){
    if(nick===store.nick && token===store.nickToken){ if(err.message==='auth') lostNick(); if(board.tab===t) setBoardMsg([err.message==='auth'?'nick.expired':'board.deleteFail']); }
  }finally{
    board.deleting = false; renderBoard();
    const load = board.loadAfterDelete; board.loadAfterDelete = false;
    if(load) boardLoad();
    boardDrain();
  }
}
// Post-trial status in the trial bar (and the banner in the result card): auto-submitted, retry on failure.
const submitText = s => s.state==='busy' ? T('board.submitting') : s.state==='fail' ? T(s.error==='auth' ? 'nick.expired' : 'board.submitFail') : T(s.improved ? 'board.done' : 'board.kept', s.rank, s.total, pctTop(s.rank, s.total));
const rankingResult = () => CHALLENGES[mode] ? CHALLENGES[mode].state().result : trial.result;
function renderTrialRank(){
  const r = rankingResult(), e = BOARD_URL ? boardEntry(r, mode) : null, s = e && r.submit;
  $('dRankRetry').hidden = !(s && s.state==='fail');
  $('dRank').textContent = !e ? '' : s ? submitText(s) : hasNick() ? '' : T('nick.needed'); // a result that ended without a nickname says so instead of going blank
  renderShareRank();
}
function renderShareRank(){
  const el = $('shareRank'), r = trial.result, s = shareSrc && shareSrc.kind==='trial' && r && r.submit;
  el.hidden = !s; if(!s) return;
  const done = s.state==='done', t = done ? tierOf(s.rank, s.total) : null;
  el.className = 'share-rank' + (done ? ' t'+t : '');
  $('shareTier').textContent = done ? T('tier.'+t+'.title') : '';
  $('shareRankLine').textContent = submitText(s);
  $('shareTierMsg').textContent = done ? T('tier.'+t+'.'+mode) : ''; // trial.result belongs to the current mode (setMode clears it)
}
async function boardSubmit(){
  if(REPLAY) return; // a replayed run is never anyone's score
  const r = rankingResult(), e = boardEntry(r, mode); if(!BOARD_URL || !e || !hasNick() || (r.submit && r.submit.state!=='fail')) return renderTrialRank();
  r.submit = {state:'busy'};
  board.submitQueue.push({r,e,nick:store.nick,token:store.nickToken,tab0:board.tab});
  renderTrialRank();
  return boardDrain();
}
async function submitBoardEntry(e,nick,token){
  const send=body=>boardFetch('/submit',{method:'POST',body:JSON.stringify({...body,nick,token})});
  try{return await send(e);}
  catch(err){
    if(err.message!=='too_large' || !e.replay) throw err;
    const {replay,...plain}=e;
    return send(plain);
  }
}
async function boardDrain(){
  if(board.deleting || board.submitting) return;
  while(board.submitQueue.length){
    const {r,e,nick,token,tab0}=board.submitQueue.shift();
    const sameIdentity=()=>nick===store.nick && token===store.nickToken;
    if(!sameIdentity()){ r.submit={state:'fail',error:'auth'}; renderTrialRank(); continue; }
    board.submitting=true; renderBoard();
    try{
      const res=await submitBoardEntry(e,nick,token);
      r.submit={state:'done',rank:res.rank,total:res.total,improved:res.improved};
      if(sameIdentity()){
        boardSet(e.board,res); if(e.board==='wave10') renderWave();
        // Invalidate only loads for this board. A request for another visible
        // tab may still complete and should not be discarded.
        board.rev[e.board]=(board.rev[e.board]||0)+1;
        if(board.tab===tab0){ board.tab=e.board; setBoardMsg(''); }
      }
    }catch(err){ r.submit={state:'fail',error:err.message}; if(err.message==='auth'&&sameIdentity()) lostNick(); }
    finally{ board.submitting=false; }
    renderBoard(); renderTrialRank();
    if(r===trial.result && shareSrc && shareSrc.kind==='trial' && shareSrc.rec===r.rec){ shareSrc=shareSource(); renderShare(); }
  }
}
$('dRankRetry').addEventListener('click', boardSubmit);
$('boardRefresh').addEventListener('click', boardLoad);
$('boardList').addEventListener('click', ev => {
  const b = ev.target && ev.target.closest ? ev.target.closest('button[data-delete-score],button[data-replay-id]') : null; if(!b) return;
  if(b.dataset.replayId==null) return boardDelete();
  const d = board.data[board.tab], id = +b.dataset.replayId, row = d && [...d.rows, ...(d.me ? [d.me] : [])].find(r => r.id===id);
  if(row) replayOpen(row, board.tab);
});
$('boardTabs').addEventListener('click', ev => {
  const b = ev.target && ev.target.closest ? ev.target.closest('button[data-board]') : null;
  if(!b || board.deleting || b.dataset.board===board.tab) return;
  board.tab = b.dataset.board; setBoardMsg(''); renderBoard(); boardLoad();
});
// visit counter: each browser counts once per KST day (store.visitDay); otherwise just read the numbers
async function visitsLoad(){
  if(!BOARD_URL || live.visitsBusy) return;
  const hit = live.visitPending; live.visitPending = false; // bumpVisitDay() marked store.visitDay before the request: a reload or second tab mid-flight must not count twice (a failed POST is simply lost — approximate counter)
  live.visitsBusy = true;
  try{ live.visits = await boardFetch('/visits', hit ? {method:'POST'} : undefined); }catch(e){}
  live.visitsBusy = false; renderVisits();
}
function renderVisits(){
  const v = live.visits;
  const locale = LOCALE[store.lang];
  $('visits').textContent = v ? T('visits', v.today?.toLocaleString(locale), v.total?.toLocaleString(locale)) + (PREVIEW_STATS ? ' · '+T('nav.previewData') : '') : '';
}
// shoutbox: nickname + one line, newest first; the nickname field doubles as the ranking nickname editor
function setPostsMsg(m){ live.postsMsg = m; $('postMsg').textContent = msg(m); }
const postTime = t => new Date(t).toLocaleString(LOCALE[store.lang], {month:'numeric', day:'numeric', hour:'2-digit', minute:'2-digit'});
const postsMutating = () => live.posting || live.voting || live.replying || live.editing;
async function postsLoad(){
  if(!BOARD_URL || postsMutating() || live.postsLoading) return;
  live.postsLoading = true; const seq = ++live.postsSeq; renderPosts();
  try{ const res = await boardFetch('/posts'); if(seq===live.postsSeq){ setPosts(res.rows, res.crowns); if(live.postsMsg && ['posts.loadFail','posts.quota'].includes(live.postsMsg[0])) setPostsMsg(''); } }
  catch(e){ if(seq===live.postsSeq && !live.posts) setPostsMsg([e.message==='quota' ? 'posts.quota' : 'posts.loadFail']); }
  finally{ live.postsLoading = false; renderPosts(); }
}
function setPosts(rows, crowns){ // every post/reply/vote/edit answer lands here: posts that fell off the 50-row list are never shown again, so my votes on them are forgotten too
  live.posts = rows; live.crowns = crowns && typeof crowns==='object' ? crowns : {}; // an older Worker sends no crowns
  const keep = new Set((rows||[]).map(p => String(p.id)));
  if(live.replyTo && (!keep.has(String(live.replyTo)) || (rows||[]).some(p => p.id===live.replyTo && p.deleted))){ live.replyTo = 0; live.replyText = ''; }
  if(live.edit && !(rows||[]).some(p => live.edit.kind==='post' ? p.id===live.edit.id && !p.deleted : (p.replies||[]).some(r => r.id===live.edit.id))) live.edit = null;
  let n = 0; for(const id of Object.keys(store.votes)) if(!keep.has(id)){ delete store.votes[id]; n++; }
  if(n) save();
}
function voteBtn(p, v){ // 👍/👎 pill with the count; aria-pressed marks my own vote (store.votes), disabled while any post mutation is in flight
  const label = T(v===1 ? 'posts.like' : 'posts.dislike'), mine = (store.votes[p.id]||0)===v;
  return `<button type="button" class="vote" data-id="${p.id}" data-v="${v}" aria-pressed="${mine}" aria-label="${escapeHTML(label)}" title="${escapeHTML(label)}"${postsMutating() ? ' disabled' : ''}>${v===1 ? '👍' : '👎'} ${(v===1 ? p.up : p.down)|0}</button>`;
}
// 결정 41(crown): one crown beside a nickname in the 도전 모드 top 10 — bigger with a count on two boards, glowing on three or more, a gem for a 1st place
const CROWN_SVG = '<svg viewBox="0 0 24 18" aria-hidden="true"><path d="M2 16h20l1.6-11.5-6.2 4.6L12 1.5 6.6 9.1.4 4.5z"/><circle class="gem" cx="12" cy="11.2" r="2"/></svg>';
function crownHTML(nick){
  const list = live.crowns && Array.isArray(live.crowns[nick]) ? live.crowns[nick].filter(c => Array.isArray(c) && MODES[c[0]] && Number.isInteger(c[1])) : [];
  if(!list.length) return '';
  const n = list.length, tip = T('crown.title', list.map(([b, r]) => T('crown.rank', T('mode.'+b+'.name'), r)).join(' · '));
  return `<span class="crown c${Math.min(n,3)}${list.some(c => c[1]===1) ? ' first' : ''}" role="img" title="${escapeHTML(tip)}" aria-label="${escapeHTML(tip)}">${CROWN_SVG}${n>1 ? `<b>${n}</b>` : ''}</span>`;
}
const mineNick = n => hasNick() && !!n && nickKey(n)===nickKey(store.nick);
// 결정 40(post-edit): my own post or reply shows 수정·삭제; editing swaps its text for a one-line form
function ownTools(kind, item, busy){
  if(!mineNick(item.nick)) return '';
  const dis = busy ? ' disabled' : '';
  return `<span class="own-tools"><button type="button" class="own-edit" data-kind="${kind}" data-id="${item.id}" aria-label="${escapeHTML(T('posts.editAria'))}"${dis}>${escapeHTML(T('posts.edit'))}</button><button type="button" class="own-delete" data-kind="${kind}" data-id="${item.id}" aria-label="${escapeHTML(T('posts.deleteAria'))}"${dis}>${escapeHTML(T('posts.delete'))}</button></span>`;
}
function postBody(kind, item, busy){
  const e = live.edit;
  if(e && e.kind===kind && e.id===item.id) return `<form class="edit-form" data-kind="${kind}" data-id="${item.id}"><input maxlength="200" autocomplete="off" aria-label="${escapeHTML(T('posts.editAria'))}" value="${escapeHTML(e.text)}"${busy?' disabled':''}><button class="btn" type="submit"${busy?' disabled':''}>${escapeHTML(T('posts.editSave'))}</button><button class="btn ghost edit-cancel" type="button"${busy?' disabled':''}>${escapeHTML(T('posts.replyCancel'))}</button></form>`;
  return `<p>${escapeHTML(item.text)}</p>`;
}
const postHead = (item, kind, busy) => `<b>${escapeHTML(item.nick)}</b>${crownHTML(item.nick)}<time>${escapeHTML(postTime(item.created_at))}${item.edited_at ? ' · '+escapeHTML(T('posts.edited')) : ''}</time>${ownTools(kind, item, busy)}`;
function renderPosts(){
  if(!BOARD_URL) return;
  const rows = live.posts, text = $('postText'), busy = postsMutating();
  text.placeholder = T('posts.ph'); $('postSend').disabled = postsMutating(); $('postMsg').textContent = msg(live.postsMsg);
  $('postsRefresh').disabled = busy || live.postsLoading;
  $('postsRefresh').textContent = T(live.postsLoading ? 'posts.refreshing' : 'posts.refresh');
  $('postList').innerHTML = !rows ? '' : !rows.length ? `<div class="empty">${escapeHTML(T('posts.empty'))}</div>` :
    rows.map(p => { const replies = Array.isArray(p.replies) ? p.replies : [];
      const list = replies.length ? `<div class="reply-list">${replies.map(r => `<div class="reply">${postHead(r, 'reply', busy)}${postBody('reply', r, busy)}</div>`).join('')}</div>` : '';
      if(p.deleted) return `<div class="post deleted"><p class="post-gone">${escapeHTML(T('posts.deleted'))}</p>${list}</div>`; // 결정 40(post-edit): only its place in the thread is left
      const form = live.replyTo===p.id ? `<form class="reply-form" data-id="${p.id}"><input maxlength="200" autocomplete="off" aria-label="${escapeHTML(T('posts.replyPh'))}" placeholder="${escapeHTML(T('posts.replyPh'))}" value="${escapeHTML(live.replyText)}"${busy?' disabled':''}><button class="btn" type="submit"${busy?' disabled':''}>${escapeHTML(T('posts.replySend'))}</button><button class="btn ghost reply-cancel" type="button"${busy?' disabled':''}>${escapeHTML(T('posts.replyCancel'))}</button></form>` : '';
      return `<div class="post">${postHead(p, 'post', busy)}${postBody('post', p, busy)}<div class="post-actions"><div class="post-votes">${voteBtn(p,1)}${voteBtn(p,-1)}</div><button type="button" class="reply-open" data-id="${p.id}"${busy?' disabled':''}>↳ ${escapeHTML(T('posts.reply', replies.length))}</button></div>${list}${form}</div>`;
    }).join('');
}
// 결정 40(post-edit): POST /edit and DELETE /post answer with the fresh list, like posting
async function ownChange(kind, id, text){
  if(!BOARD_URL || postsMutating() || !Number.isInteger(id) || !['post','reply'].includes(kind)) return;
  if(!hasNick()) return openNick();
  const nick = store.nick, token = store.nickToken, sameIdentity = () => nick===store.nick && token===store.nickToken, del = text==null;
  if(!del){ text = String(text).replace(/\s+/g,' ').trim(); if(!text || [...text].length>200) return setPostsMsg(['posts.textBad']); }
  live.editing = true; const seq = ++live.postsSeq; setPostsMsg([del ? 'posts.deleting' : 'posts.editing']); renderPosts();
  try{
    const res = await boardFetch(del ? '/post' : '/edit', {method:del ? 'DELETE' : 'POST', body:JSON.stringify(del ? {nick, token, kind, id} : {nick, token, kind, id, text})});
    if(seq===live.postsSeq) setPosts(res.rows, res.crowns);
    if(!del || (live.edit && live.edit.kind===kind && live.edit.id===id)) live.edit = null; // post #5 and reply #5 are different rows
    setPostsMsg('');
  }catch(err){
    setPostsMsg([err.message==='rate' ? 'posts.tooFast' : err.message==='text' ? 'posts.textBad' : del ? 'posts.deleteFail' : 'posts.editFail']);
    if(err.message==='auth' && sameIdentity()) lostNick();
    if(err.message==='post'){ live.edit = null; live.editing = false; return postsLoad(); } // gone meanwhile: refresh the list
  }
  live.editing = false; renderPosts();
}
function ownFind(kind, id){ for(const p of live.posts||[]){ if(kind==='post' && p.id===id) return p; const r = (p.replies||[]).find(x => x.id===id); if(kind==='reply' && r) return r; } return null; }
// like/dislike (2026-09-13): the server keeps one vote per (post, nickname) and takes an idempotent "set to v" (1 / -1 / 0 = none), so pressing my
// current vote sends 0 (cancel) and the other button switches. store.votes mirrors the server's `mine` answer; a stale cache is corrected, never double-counted.
async function postVote(id, v){
  if(!BOARD_URL || postsMutating() || !Number.isInteger(id) || ![1,-1].includes(v)) return;
  if(!hasNick()) return openNick();
  const want = (store.votes[id]||0)===v ? 0 : v, nick = store.nick, token = store.nickToken;
  const sameIdentity = () => nick===store.nick && token===store.nickToken;
  live.voting = true; const seq = ++live.postsSeq; renderPosts();
  try{
    const r = await boardFetch('/vote', {method:'POST', body:JSON.stringify({nick, token, id, v:want})});
    if(seq===live.postsSeq) setPosts(r.rows, r.crowns);
    if(sameIdentity()){ if(r.mine) store.votes[id] = r.mine; else delete store.votes[id]; save(); }
    if(live.postsMsg && /^posts\.vote/.test(live.postsMsg[0])) setPostsMsg('');
  }catch(err){
    setPostsMsg([err.message==='rate' ? 'posts.voteFast' : 'posts.voteFail']);
    if(err.message==='auth' && sameIdentity()) lostNick();
    if(err.message==='post'){ delete store.votes[id]; save(); live.voting = false; return postsLoad(); } // the post was deleted meanwhile: refresh the list (renders)
  }
  live.voting = false; renderPosts();
}
$('postList').addEventListener('click', ev => {
  const vote = ev.target.closest && ev.target.closest('button.vote'); if(vote) return postVote(+vote.dataset.id, +vote.dataset.v);
  const own = ev.target.closest && ev.target.closest('button.own-edit,button.own-delete');
  if(own){
    const kind = own.dataset.kind, id = +own.dataset.id, item = ownFind(kind, id); if(!item || postsMutating()) return;
    if(own.classList.contains('own-edit')){ live.edit = live.edit && live.edit.kind===kind && live.edit.id===id ? null : {kind, id, text:item.text}; return renderPosts(); }
    if(typeof confirm==='function' && !confirm(T('posts.deleteConfirm'))) return;
    return ownChange(kind, id, null);
  }
  if(ev.target.closest && ev.target.closest('button.edit-cancel')){ live.edit = null; return renderPosts(); }
  const open = ev.target.closest && ev.target.closest('button.reply-open');
  if(open){ if(!hasNick()) return openNick(); live.replyTo = live.replyTo===+open.dataset.id ? 0 : +open.dataset.id; live.replyText = ''; return renderPosts(); }
  if(ev.target.closest && ev.target.closest('button.reply-cancel')){ live.replyTo = 0; live.replyText = ''; renderPosts(); }
});
$('postList').addEventListener('input', ev => { if(!ev.target.closest) return; if(ev.target.closest('.reply-form')) live.replyText = ev.target.value; else if(ev.target.closest('.edit-form') && live.edit) live.edit.text = ev.target.value; });
async function replySend(id, raw){
  if(!BOARD_URL || postsMutating() || !Number.isInteger(id)) return;
  if(!hasNick()) return openNick();
  const nick = store.nick, token = store.nickToken, sameIdentity = () => nick===store.nick && token===store.nickToken;
  const text = String(raw||'').replace(/\s+/g,' ').trim();
  if(!text || [...text].length>200) return setPostsMsg(['posts.textBad']);
  live.replying = true; const seq = ++live.postsSeq; live.replyText = text; setPostsMsg(['posts.replying']); renderPosts();
  try{
    const res = await boardFetch('/reply', {method:'POST', body:JSON.stringify({nick, token, id, text})});
    if(seq===live.postsSeq) setPosts(res.rows, res.crowns);
    live.replyTo = 0; live.replyText = ''; setPostsMsg('');
  }catch(err){
    setPostsMsg([err.message==='rate' ? 'posts.tooFast' : err.message==='text' ? 'posts.textBad' : 'posts.replyFail']);
    if(err.message==='auth' && sameIdentity()) lostNick();
    if(err.message==='post'){ live.replyTo = 0; live.replyText = ''; live.replying = false; return postsLoad(); }
  }
  live.replying = false; renderPosts();
}
$('postList').addEventListener('submit', ev => {
  const e = ev.target.closest && ev.target.closest('form.edit-form'); if(e){ ev.preventDefault(); return ownChange(e.dataset.kind, +e.dataset.id, e.querySelector('input').value); }
  const f = ev.target.closest && ev.target.closest('form.reply-form'); if(!f) return; ev.preventDefault(); replySend(+f.dataset.id, f.querySelector('input').value);
});
async function postSend(){
  if(!BOARD_URL || postsMutating()) return;
  if(!hasNick()) return openNick();
  const nick = store.nick, token = store.nickToken, sameIdentity = () => nick===store.nick && token===store.nickToken;
  const text = $('postText').value.replace(/\s+/g,' ').trim();
  if(!text || [...text].length>200) return setPostsMsg(['posts.textBad']);
  live.posting = true; const seq = ++live.postsSeq; setPostsMsg(['posts.sending']); renderPosts();
  try{ const res = await boardFetch('/posts', {method:'POST', body:JSON.stringify({nick, token, text})}); if(seq===live.postsSeq) setPosts(res.rows, res.crowns); $('postText').value = ''; setPostsMsg(''); }
  catch(err){ setPostsMsg([err.message==='rate' ? 'posts.tooFast' : err.message==='text' ? 'posts.textBad' : 'posts.sendFail']); if(err.message==='auth' && sameIdentity()) lostNick(); }
  live.posting = false; renderPosts();
}
$('postForm').addEventListener('submit', ev => { ev.preventDefault(); postSend(); });
$('postsRefresh').addEventListener('click', postsLoad);
const linkOfferKey = () => STORE+'-link-offered-'+nickKey(store.nick);
function rememberLinkOffer(){try{localStorage.setItem(linkOfferKey(),'1');}catch(e){}}
const nickCheckedViews = new Set();
function checkSiteNick(){
  if(siteView!=='lobby') nickCheckedViews.delete('lobby');
  if(REPLAY || !BOARD_URL || !['lobby','practice'].includes(siteView) || nickCheckedViews.has(siteView) || modalOpen()) return;
  nickCheckedViews.add(siteView);
  if(account)return;
  if(hasNick()){
    try{if(localStorage.getItem(linkOfferKey())==='1')return;}catch(e){}
    openNick(undefined,true); rememberLinkOffer(); return;
  }
  openNick();
  if(store.nick) claimNick(store.nick,true);
}
// History can reveal a screen while a shared dialog is still open.
addEventListener('close', checkSiteNick, true);
function backendInit(){
  if(REPLAY){ $('boardCard').hidden = $('postsCard').hidden = true; return; } // 결정 39(replay): the replay window has no community side
  document.querySelectorAll('.section-links a[href="#boardCard"],.section-links a[href="#postsCard"],[data-community]').forEach(a=>a.hidden=!BOARD_URL);
  $('boardCard').hidden = $('postsCard').hidden = !BOARD_URL;
  // Player records come through the Worker too: no Worker, no search box or record links.
  $('globalPlayerSearch').hidden = !BOARD_URL;
  document.querySelectorAll('[data-lookup]').forEach(a=>{ (a.closest('.lobby-resource')||a).hidden=!BOARD_URL; });
  if(!BOARD_URL) return;
  if(!boardTabs().includes(board.tab)) board.tab = boardTabs()[0] || board.tab; // a character without a wave opens on a board it can reach
  visitsLoad(); renderNick();
  setInterval(() => { if(document.hidden) return; bumpVisitDay(); if(live.visitPending) visitsLoad(); }, 60000); // no recurring D1 reads; only count a KST day crossed by an already-open tab
}

