// Two isolated origins and a same-origin second window use the real app, IndexedDB and Worker.
const assert = require('node:assert/strict');
const http = require('node:http');
const { assemble } = require('../tools/assemble');
const { launch, sleep } = require('../tools/cdp');
const fakeD1 = require('./fake-d1');
async function listen(server) {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return 'http://127.0.0.1:' + server.address().port;
}
(async () => {
  const db = fakeD1(),
    { handle } = await import('../worker/index.js'),
    servers = [];
  let b,
    html,
    offline = false,
    profileReads = 0,
    blockProfile = false,
    profileGate = null,
    syncReply = null,
    resetReply = null,
    loseAck = false,
    loseResetAck = false,
    disabledRequests = 0,
    submissions = 0,
    uploads = 0,
    accountRequests = 0;
  const serve = async (req, res) => {
    if (
      req.url.startsWith('/account/') ||
      (req.url.startsWith('/api/account/') && req.headers.referer?.includes('/no-backend'))
    )
      disabledRequests++;
    if (!req.url.startsWith('/api/') && req.headers.accept?.includes('text/html')) {
      res.setHeader('content-type', 'text/html; charset=utf-8');
      return res.end(
        req.url === '/no-backend' ? html.replace("const BOARD_URL = '/api';", "const BOARD_URL = '';") : html
      );
    }
    if (!req.url.startsWith('/api/')) {
      res.writeHead(204);
      return res.end();
    }
    const path = req.url.slice(4),
      chunks = [];
    for await (const c of req) chunks.push(c);
    if (path === '/account/profile') {
      profileReads++;
      if (profileGate) await profileGate;
    }
    if (
      (path === '/account/profile' && blockProfile) ||
      (['/account/sync', '/account/reset'].includes(path) && offline)
    ) {
      res.writeHead(503);
      return res.end('{}');
    }
    if (path.startsWith('/account/')) accountRequests++;
    if (path === '/submit') submissions++;
    const request = new Request('https://local.test' + path, {
      method: req.method,
      headers: req.headers,
      body: chunks.length ? Buffer.concat(chunks) : undefined
    });
    const out = await handle(request, { DB: db, ALLOWED_ORIGINS: '*' });
    if (path === '/account/reset' && resetReply && out.ok) {
      const gate = resetReply;
      resetReply = null;
      await gate;
    }
    if (path === '/account/reset' && loseResetAck && out.ok) {
      loseResetAck = false;
      res.writeHead(503);
      return res.end('{}');
    }
    if (path === '/account/sync') {
      uploads++;
      if (syncReply) await syncReply;
      if (loseAck) {
        loseAck = false;
        res.writeHead(503);
        return res.end('{}');
      }
    }
    res.writeHead(out.status, Object.fromEntries(out.headers));
    res.end(await out.text());
  };
  try {
    for (let i = 0; i < 2; i++)
      servers.push(
        http.createServer((q, r) =>
          serve(q, r).catch((e) => {
            console.error(e);
            r.writeHead(500);
            r.end();
          })
        )
      );
    const first = await listen(servers[0]),
      second = await listen(servers[1]);
    // Advance only the five-minute sync timer. Browser navigation and IndexedDB keep their real scheduling.
    const clockScript = `<script>
      if(sessionStorage.getItem('denyJournal'))indexedDB.open=()=>{throw Error('storage unavailable')};
      let virtualTime=0,nextTimer=-1;const syncTimers=new Map(),nativeSet=window.setTimeout,nativeClear=window.clearTimeout;
      window.setTimeout=(fn,ms,...args)=>{if(ms!==300000)return nativeSet(fn,ms,...args);const id=nextTimer--;syncTimers.set(id,{fn,at:virtualTime+ms});return id};
      window.clearTimeout=id=>{syncTimers.delete(id);nativeClear(id)};
      window.advanceSync=ms=>{virtualTime+=ms;for(const [id,t] of syncTimers)if(t.at<=virtualTime){syncTimers.delete(id);t.fn()}}
    </script>`;
    // Test hooks run through the same save and achievement functions as the input handlers.
    html = assemble()
      .replace('<head>', '<head>' + clockScript)
      .replace(/<link[^>]+href="https:[^>]+>|<script async src="https:[^>]+><\/script>/g, '')
      .replace(/const BOARD_URL = '[^']*';/, "const BOARD_URL = '/api';")
      .replace(
        'function bootDojo(){',
        `window.probe={inc(n){store.life.ewgf+=n;saveSoon();checkAch();},flush:accountDepart,settled:()=>accountSync.sending,
      persist:()=>{captureAccount();return persistLocal().then(()=>undefined)},
      view:()=>({n:store.life.ewgf,ready:accountSync.ready,records:store.records.rush30.length,gen:accountSync.generation,rewards:store.pendingRewards.map(j=>j.id),status:accountSync.status}),
      record(date=Date.now()){addTrialRecord('rush30',{date,score:200,label:'200',sub:''});save();},history:syncLocalRecords,dates:()=>store.records.rush30.map(r=>r.date),
      recordGen:date=>store.records.rush30.find(r=>r.date===date)?.accountGeneration,
      legacyQueue:()=>journal(account.nick,row=>{for(const b of row.queue)b.reconnectId='previous-page';return row}).then(row=>row.queue.length),
      setupResult(){setMode('wave10');trial.result={window:12,rec:{score:3,dashes:30,chain:4},replay:{v:1,board:'wave10',char:'kazuya',win:12,init:0,ev:[0,33,16667,1]}};},
      streak(){attempt('ewgf',0,performance.now());},dash(){const t=performance.now();cancelCD(t-10);completeCD(t);},
      clearNotice:rewardNoticeClear,notice:()=>({count:rewardNoticeCount,kind:rewardNoticeKind,hidden:rewardToast.hidden}),check:checkAch,eraseJournal:async()=>{const db=await dbOpen();await new Promise((ok,fail)=>{const tx=db.transaction('accounts','readwrite');tx.objectStore('accounts').delete(nickKey(account.nick));tx.oncomplete=ok;tx.onabort=fail;});},
      tries(){store.life.tries++;saveSoon();},achieve(){store.life.dashes+=10;saveSoon();checkAch();},reset:accountReset,gift:dailyGift,claim:claimRewards};function bootDojo(){`
      );
    const portServer = http.createServer();
    await listen(portServer);
    const port = portServer.address().port;
    await new Promise((r) => portServer.close(r));
    b = await launch({ port, profile: 'dojo-account-' + process.pid, webgl: false });
    const js = b.evalJs,
      wait = async (expr) => {
        for (let i = 0; i < 120; i++) {
          try {
            if (await js(expr)) return;
          } catch {}
          await sleep(70);
        }
        throw Error('timeout ' + expr + ' ' + (await js("document.querySelector('#nickMsg')?.textContent")));
      };
    await b.navigate(first, 200);
    await wait('window.probe && nickDlg.open');
    assert.deepEqual(await js('[accountPass.minLength, accountPass.maxLength]'), [4, 20]);
    const hint = await js('accountPass.placeholder');
    assert.match(hint, /4.*20/);
    assert.equal(await js("accountPass.getAttribute('aria-label')"), hint);
    await js("nickInput.value='Legacy';nickForm.requestSubmit()");
    await wait('!nickDlg.open');
    // Simulate a nickname saved by the old client, which never displayed the password offer.
    await js("localStorage.removeItem('wave-ewgf-dojo-v1-link-offered-legacy')");
    await b.navigate(first, 200);
    await wait("nickDlg.open && nickInput.value==='Legacy'");
    await js('nickClose.click()');
    await b.navigate(first, 200);
    await wait('window.probe && !nickDlg.open');
    await js("probe.record(123);probe.inc(980);nickBtn.click();accountPass.value='dojo';nickForm.requestSubmit()");
    await wait('window.probe?.view().ready && probe.view().n===980');
    assert.deepEqual(await js('probe.dates()'), [123]);
    const profile = () => JSON.parse(db.db.prepare('SELECT profile FROM account_progress').get().profile);
    assert.equal(await js("JSON.parse(localStorage.getItem('wave-ewgf-dojo-v1')).nickToken.length"), 48);
    const initialUploads = uploads;
    for (let minute = 0; minute < 5; minute++) await js('probe.tries();advanceSync(60000);probe.settled()');
    await wait("probe.view().status==='saved'");
    assert.equal(profile().life.tries, 5);
    assert.equal(uploads, initialUploads + 1);
    await js('advanceSync(600000);probe.settled()');
    assert.equal(uploads, initialUploads + 1);
    await js('probe.achieve()');
    await wait("probe.view().status==='saved'");
    assert.equal(profile().life.dashes, 10);
    assert.ok(profile().pendingRewards.some((j) => j.id === 'red_head'));
    assert.equal(uploads, initialUploads + 2);
    await b.send('Runtime.evaluate', {
      expression: "window.sibling=window.open(location.href,'sibling');void 0",
      userGesture: true
    });
    await wait('sibling?.probe?.view().ready');
    await js(
      'probe.inc(8);sibling.probe.inc(12);Promise.all([probe.flush(),sibling.probe.flush()]).then(()=>true)'
    );
    assert.equal(profile().life.ewgf, 1000);
    assert.equal(profile().pendingRewards.filter((j) => j.id === 'devil_top').length, 1);
    await js('sibling.close();probe.gift();probe.flush().then(()=>true)');
    const gifts = profile().pendingRewards.filter((j) => j.kind === 'daily').length;
    assert.ok(gifts > 0);
    const beforeReplay = accountRequests;
    await js(
      "window.replayTab=document.createElement('iframe');replayTab.src='/?replay=1';document.body.append(replayTab);void 0"
    );
    await wait('!!replayTab.contentWindow.probe');
    await js('replayTab.contentWindow.probe.inc(100);replayTab.contentWindow.probe.flush();replayTab.remove()');
    assert.equal(accountRequests, beforeReplay);
    assert.equal(profile().life.ewgf, 1000);
    loseAck = true;
    await js(
      "probe.inc(4);Object.defineProperty(document,'hidden',{configurable:true,value:true});document.dispatchEvent(new Event('visibilitychange'));window.dispatchEvent(new Event('pagehide'));delete document.hidden;probe.flush().then(()=>true)"
    );
    assert.equal(profile().life.ewgf, 1004);
    offline = true;
    await b.navigate(first, 350);
    await wait('window.probe?.view().ready');
    await js('probe.inc(3);probe.flush().then(()=>true)');
    offline = false;
    await b.navigate(first, 350);
    await wait("window.probe?.view().ready && probe.view().status==='saved' && probe.view().n===1007");
    assert.equal(profile().life.ewgf, 1007);
    await b.navigate(second, 350);
    await wait('window.probe && nickDlg.open');
    await js(
      "probe.inc(400);probe.setupResult();nickInput.value='Legacy';accountPass.value='dojo';accountLogin.click()"
    );
    await wait('window.probe?.view().ready && probe.view().n===1007');
    await js('probe.gift();probe.flush().then(()=>true)');
    assert.equal(profile().pendingRewards.filter((j) => j.kind === 'daily').length, gifts);
    await js(
      "lobbyEnter.click();document.querySelectorAll('dialog[open]').forEach(d=>d.close());probe.claim();probe.flush().then(()=>true)"
    );
    assert.ok(profile().ach.devil_top);
    await js('nickBtn.click();accountLogout.click()');
    await wait("!localStorage.getItem('wave-ewgf-dojo-v1-session') && window.probe && !probe.view().ready");
    assert.equal(await js('probe.view().n'), 400);
    await js(
      "probe.setupResult();nickInput.value='Second';accountPass.value='second-password';nickForm.requestSubmit()"
    );
    await wait('window.probe?.view().ready && probe.view().n===400');
    assert.equal(submissions, 2);
    assert.equal(db.rows.filter((r) => r.nick === 'Legacy' && r.board === 'wave10' && r.score === 3).length, 1);
    assert.equal(db.rows.filter((r) => r.nick === 'Second' && r.board === 'wave10' && r.score === 3).length, 1);
    assert.equal(db.db.prepare("SELECT count(*) AS n FROM replays WHERE board='wave10'").get().n, 2);
    await js(
      "accountOpen.click();currentPass.value='second-password';newPass.value='new-pass';passwordForm.requestSubmit()"
    );
    await wait('!newPass.value && nickMsg.textContent');
    await js('nickBtn.click();accountLogout.click()');
    await wait('window.probe && !probe.view().ready && nickDlg.open');
    await js("nickInput.value='Legacy';accountPass.value='dojo';accountLogin.click()");
    await wait('window.probe?.view().ready && probe.view().n===1007');
    offline = true;
    await js('window.confirm=()=>true;probe.reset()');
    assert.equal(await js('probe.view().n'), 1007);
    offline = false;
    await js('probe.reset()');
    assert.equal(await js('probe.view().n'), 0);
    await wait('probe.view().gen===2');
    await js(
      "probe.record();localStorage.setItem('wave-ewgf-dojo-v1-account-legacy-revision',JSON.stringify({bgmVol:37,records:[200]}))"
    );
    const session = await js("JSON.parse(localStorage.getItem('wave-ewgf-dojo-v1-session'))");
    async function remote(path, extra) {
      const request = new Request('https://local.test/account/' + path, {
        method: 'POST',
        body: JSON.stringify({ v: 1, ...session, ...extra })
      });
      const out = await handle(request, { DB: db, ALLOWED_ORIGINS: '*' });
      assert.equal(out.status, 200);
      return out.json();
    }
    await remote('reset', { generation: 2, confirm: true });
    await remote('sync', {
      generation: 3,
      seq: 1,
      device: crypto.randomUUID(),
      delta: { counts: { ewgf: 7 }, earned: [], claim: [], fit: {}, day: '', gift: false }
    });
    await js('probe.reset()');
    assert.equal(await js('probe.view().status'), 'resetConflict');
    assert.equal(await js('probe.view().records'), 1);
    assert.equal(await js('probe.view().n'), 7);
    await js('probe.check();probe.flush()');
    assert.ok(!profile().pendingRewards.some((j) => ['thunder_shoes', 'devil_shoes'].includes(j.id)));
    assert.deepEqual(await js("JSON.parse(localStorage.getItem('wave-ewgf-dojo-v1-account-legacy-revision'))"), {
      bgmVol: 37,
      records: [200]
    });
    // The same 200-point result in the new generation can earn its rewards again.
    await js('probe.record();probe.check();probe.flush()');
    assert.ok(profile().pendingRewards.some((j) => j.id === 'devil_shoes'));

    // A missing IDB row and unavailable storage/profile on successive starts.
    await js("probe.eraseJournal().then(()=>sessionStorage.setItem('denyJournal','1'))");
    blockProfile = true;
    offline = true;
    await b.navigate(second, 200);
    await wait("window.probe && !probe.view().ready && probe.view().status==='retry'");
    await js('probe.inc(3);probe.flush()');
    await wait("Object.keys(localStorage).some(k=>k.includes('-recovery-'))");
    await js("sessionStorage.removeItem('denyJournal')");
    await b.navigate(second, 200);
    await wait("window.probe && !probe.view().ready && probe.view().status==='retry'");
    await js('probe.inc(4);probe.flush()');
    const recoveryCopy = await js("Object.entries(localStorage).filter(([key])=>key.includes('-recovery-'))");
    assert.ok(recoveryCopy.length);
    blockProfile = false;
    offline = false;
    await js("dispatchEvent(new Event('online'))");
    await wait("probe.view().ready && probe.view().status==='saved' && probe.view().n===14");
    assert.equal(profile().life.ewgf, 14);
    assert.equal(await js("Object.keys(localStorage).filter(k=>k.includes('-recovery-')).length"), 0);
    // Simulate termination after the IndexedDB commit but before fallback cleanup.
    await js('for(const [k,v] of ' + JSON.stringify(recoveryCopy) + ')localStorage.setItem(k,v)');
    await b.navigate(second, 200);
    await wait('window.probe?.view().ready');
    await js('probe.flush()');
    assert.equal(profile().life.ewgf, 14);
    // Same-origin reset, including response loss after the Worker committed it.
    await js('probe.record();probe.record();probe.record();window.confirm=()=>true');
    await b.send('Runtime.evaluate', {
      expression: "window.sibling=window.open(location.href,'sibling');void 0",
      userGesture: true
    });
    await wait('sibling?.probe?.view().ready && sibling.probe.view().records>=3');
    await js(
      'sibling.probe.streak();sibling.probe.streak();sibling.probe.dash();sibling.probe.dash();sibling.probe.flush()'
    );
    assert.ok(profile().life.maxStreak >= 2);
    assert.ok(profile().life.maxChain >= 2);
    loseResetAck = true;
    await js('probe.reset()');
    assert.equal(await js('probe.view().status'), 'retry');
    await js('probe.reset()');
    await wait('sibling.probe.view().gen===4 && sibling.probe.view().records===0');
    await js('sibling.probe.streak();sibling.probe.dash();sibling.probe.flush()');
    assert.equal(profile().life.ewgf, 1);
    assert.equal(profile().life.maxStreak, 1);
    assert.equal(profile().life.maxChain, 1);
    assert.ok(!profile().pendingRewards.some((j) => j.id === 'thunder_arms'));
    assert.equal(
      await js("Object.hasOwn(JSON.parse(localStorage.getItem('wave-ewgf-dojo-v1-account-legacy')),'records')"),
      false
    );
    await js('sibling.close()');
    // A lost acknowledgement may be retried after reload and after new progress.
    loseResetAck = true;
    await js('probe.record();probe.reset()');
    await b.navigate(second, 200);
    await wait('window.probe?.view().gen===5 && probe.view().ready');
    await js('probe.record();probe.inc(6);probe.flush()');
    await js('window.confirm=()=>true;probe.reset()');
    assert.equal(await js('probe.view().status'), 'saved');
    assert.equal(await js('probe.view().records'), 1);
    assert.equal(await js('probe.view().gen'), 5);
    assert.equal(profile().life.ewgf, 6);
    // Same-account, same-millisecond results from two tabs must remain distinct.
    await b.send('Runtime.evaluate', {
      expression: "window.sibling=window.open(location.href,'sibling');void 0",
      userGesture: true
    });
    await wait('sibling?.probe?.view().ready');
    const stamp = Date.now() + 100;
    await js('sibling.probe.record(' + stamp + ');probe.inc(1);probe.flush()');
    await js('sibling.close()');
    await b.navigate(second, 200);
    await wait('window.probe?.view().ready');
    assert.ok((await js('probe.dates()')).includes(stamp));
    await b.send('Runtime.evaluate', {
      expression: "window.sibling=window.open(location.href,'sibling');void 0",
      userGesture: true
    });
    await wait('sibling?.probe?.view().ready');
    await js('for(let i=1;i<=18;i++){probe.record(' + stamp + '+i);sibling.probe.record(' + stamp + '+i)}');
    await js('Promise.all([probe.history(),sibling.probe.history()])');
    await js('sibling.close()');
    await b.navigate(second, 200);
    await wait('window.probe?.view().ready');
    const dates = await js('probe.dates()');
    assert.deepEqual(
      dates,
      Array.from({ length: 30 }, (_, i) => stamp + 4 + Math.floor(i / 2))
    );
    // An empty pagehide flush cannot satisfy a failed profile read.
    await remote('reset', { generation: 5, confirm: true });
    blockProfile = true;
    await b.navigate(second, 200);
    await wait("window.probe?.view().ready && probe.view().status==='retry'");
    await js("dispatchEvent(new Event('pagehide'));probe.flush()");
    assert.equal(await js('probe.view().status'), 'retry');
    const reads = profileReads;
    blockProfile = false;
    await js("dispatchEvent(new Event('online'))");
    await wait("probe.view().gen===6 && probe.view().status==='saved'");
    assert.equal(profileReads, reads + 1);
    await js('probe.inc(5);probe.flush()');
    assert.equal(await js('probe.view().n'), 5);
    assert.equal(profile().life.ewgf, 5);

    // Lose the first reply; the sibling delivers the acknowledgement for our gesture.
    await b.send('Runtime.evaluate', {
      expression: "window.sibling=window.open(location.href,'sibling');void 0",
      userGesture: true
    });
    await wait('sibling?.probe?.view().ready && sibling.probe.view().gen===6');
    await js('probe.clearNotice();sibling.probe.clearNotice()');
    loseAck = true;
    await js('probe.gift();probe.flush()');
    assert.equal(await js('probe.notice().hidden'), true);
    assert.equal(profile().pendingRewards.filter((j) => j.kind === 'daily').length, 1);
    await js('sibling.probe.flush()');
    await wait("!probe.notice().hidden && probe.notice().kind==='daily'");
    assert.equal(await js('probe.notice().count'), 1);
    assert.equal(await js('sibling.probe.notice().hidden'), true);
    await js('probe.clearNotice();probe.gift();probe.flush()');
    assert.equal(await js('probe.notice().hidden'), true);
    await js('sibling.close()');
    await b.navigate(second, 200);
    await wait('window.probe?.view().ready');
    assert.equal(await js('probe.notice().hidden'), true);
    // A healthy, fully saved tab must check generation on reconnect. Exercise
    // both an already journaled change and a still-debounced input during the read.
    await wait("probe.view().status==='saved'");
    await js("dispatchEvent(new Event('offline'));probe.inc(12)");
    await remote('reset', { generation: 6, confirm: true });
    let releaseProfile;
    profileGate = new Promise((resolve) => { releaseProfile = resolve; });
    const beforeReconnect = profileReads;
    await js("dispatchEvent(new Event('online'));probe.inc(3);probe.persist()");
    for (let i = 0; i < 100 && profileReads === beforeReconnect; i++) await sleep(10);
    assert.equal(profileReads, beforeReconnect + 1);
    await js('probe.inc(2)');
    releaseProfile();
    profileGate = null;
    await wait("probe.view().gen===7 && probe.view().status==='saved'");
    assert.equal(await js('probe.view().n'), 5);
    assert.equal(profile().life.ewgf, 5);
    // A confirmed upload also supplies the profile after an earlier read failed.
    blockProfile = true;
    await b.navigate(second, 200);
    await wait("window.probe?.view().ready && probe.view().status==='retry'");
    blockProfile = false;
    await js('probe.inc(6);probe.flush()');
    assert.equal(await js('probe.view().status'), 'saved');
    assert.equal(await js('probe.view().n'), 11);
    assert.equal(profile().life.ewgf, 11);

    async function checkingProfile(start) {
      const reads = profileReads;
      let release;
      profileGate = new Promise((resolve) => { release = resolve; });
      await start();
      for (let i = 0; i < 120 && profileReads === reads; i++) await sleep(50);
      assert.equal(profileReads, reads + 1, 'profile request started');
      profileGate = null; // Only this request waits for release.
      return release;
    }
    // Opening the page starts the same input boundary as coming online.
    await remote('reset', { generation: 7, confirm: true });
    const releaseBoot = await checkingProfile(() => b.navigate(second, 200));
    await wait('window.probe?.view().ready');
    await js('probe.inc(5);probe.persist()');
    releaseBoot();
    await wait('probe.view().gen===8');
    await js('probe.flush()');
    assert.equal(await js('probe.view().n'), 5);
    assert.equal(profile().life.ewgf, 5);

    await b.send('Runtime.evaluate', {
      expression: "window.sibling=window.open(location.href,'sibling');void 0", userGesture: true
    });
    await wait("sibling?.probe?.view().ready && sibling.probe.view().status==='saved'");
    let gen = 8;
    for (const firstTab of ['window', 'sibling']) {
      await remote('reset', { generation: gen++, confirm: true });
      const a = await checkingProfile(() => js("dispatchEvent(new Event('online'))"));
      const b = await checkingProfile(() => js("sibling.dispatchEvent(new Event('online'))"));
      await js('probe.inc(3);sibling.probe.inc(4);Promise.all([probe.persist(),sibling.probe.persist()])');
      (firstTab === 'window' ? a : b)();
      await wait(firstTab + '.probe.view().gen===' + gen);
      (firstTab === 'window' ? b : a)();
      await wait('probe.view().gen===' + gen + ' && sibling.probe.view().gen===' + gen);
      await js('Promise.all([probe.flush(),sibling.probe.flush()])');
      assert.equal(profile().life.ewgf, 7, firstTab + ' received its profile first');
      await wait('probe.view().n===7 && sibling.probe.view().n===7');
    }
    await js('sibling.close();probe.streak();probe.streak();probe.flush()');
    assert.equal(profile().life.maxStreak, 2);
    await remote('reset', { generation: gen++, confirm: true });
    const releaseCombo = await checkingProfile(() => js("dispatchEvent(new Event('online'))"));
    await js('probe.streak();probe.persist()');
    releaseCombo();
    await wait('probe.view().gen===' + gen);
    await js('probe.flush()');
    assert.equal(profile().life.ewgf, 1);
    assert.equal(profile().life.maxStreak, 1);
    assert.ok(!profile().pendingRewards.some((j) => j.id === 'thunder_arms'));
    assert.ok(!profile().ach.thunder_arms);
    assert.ok(!(await js('probe.view().rewards')).includes('thunder_arms'));
    await js('probe.streak();probe.streak();probe.flush()');
    assert.equal(profile().life.maxStreak, 3);
    assert.ok(profile().pendingRewards.some((j) => j.id === 'thunder_arms'));
    const releaseSame = await checkingProfile(() => js("dispatchEvent(new Event('online'))"));
    await js('probe.streak();probe.persist()');
    releaseSame();
    await js('probe.flush()');
    assert.equal(profile().life.maxStreak, 4, 'a check without a reset preserves the live combo');
    // Leave an unconfirmed page while both reads and uploads fail, then reset
    // elsewhere. A newly opened document must not replay the departed one's work.
    blockProfile = offline = true;
    await b.navigate(second, 200);
    await wait("window.probe?.view().ready && probe.view().status==='retry'");
    await js('probe.inc(5);probe.flush()');
    assert.ok(await js('probe.legacyQueue()'), 'the failed upload remains in the previous-build queue');
    await b.navigate('about:blank', 100);
    await remote('reset', { generation: gen++, confirm: true });
    assert.equal(profile().life.ewgf, 0);
    blockProfile = offline = false;
    await b.navigate(second, 200);
    await wait('window.probe?.view().gen===' + gen);
    await js('probe.flush()');
    assert.equal(profile().life.ewgf, 0);
    assert.equal(await js('probe.view().n'), 0);

    const oldRun = Date.now(), newRun = oldRun + 100;
    await js('probe.record(' + oldRun + ');probe.check();probe.flush()');
    assert.ok(profile().pendingRewards.some(j => j.id === 'devil_shoes'));
    await remote('reset', { generation: gen++, confirm: true });
    const releaseTrial = await checkingProfile(() => js("dispatchEvent(new Event('online'))"));
    await js('probe.record(' + newRun + ');probe.check();probe.history()');
    releaseTrial();
    await wait('probe.view().gen===' + gen);
    await js('probe.flush()');
    assert.equal(profile().pendingRewards.filter(j => j.id === 'devil_shoes').length, 1);
    await b.navigate(second, 200);
    await wait("window.probe?.view().ready && probe.view().status==='saved'");
    assert.equal(await js('probe.recordGen(' + oldRun + ')'), gen - 1);
    assert.equal(await js('probe.recordGen(' + newRun + ')'), gen);
    assert.ok((await js('probe.view().rewards')).includes('devil_shoes'));
    // A sibling's explicit reset covers practice completed before confirmation,
    // even while our profile read is suspended.
    await b.send('Runtime.evaluate', {
      expression: "window.sibling=window.open(location.href,'sibling');void 0", userGesture: true
    });
    await wait("sibling?.probe?.view().ready && sibling.probe.view().status==='saved'");
    const releaseSibling = await checkingProfile(() => js("sibling.dispatchEvent(new Event('online'))"));
    const discardedRun = newRun + 100;
    await js('sibling.probe.inc(5);sibling.probe.record(' + discardedRun + ');sibling.probe.check();sibling.probe.persist()');
    await js('window.confirm=()=>true;probe.reset()');
    gen++;
    releaseSibling();
    await wait('sibling.probe.view().gen===' + gen);
    await js('Promise.all([probe.flush(),sibling.probe.flush(),sibling.probe.history()])');
    const afterLocalReset = [profile().life.ewgf, profile().pendingRewards.length,
      (await js('sibling.probe.dates()')).includes(discardedRun)];
    // The sibling sees the committed generation before the initiating tab
    // receives its reset receipt. It must make the same decision in this order.
    const releaseEarlyProfile = await checkingProfile(() => js("sibling.dispatchEvent(new Event('online'))"));
    await js('sibling.probe.inc(5);sibling.probe.record(' + (discardedRun + 1) + ');sibling.probe.check();sibling.probe.persist()');
    let releaseReset;
    resetReply = new Promise(resolve => { releaseReset = resolve; });
    await js('window.resetInFlight=probe.reset();void 0');
    for (let i = 0; i < 120 && resetReply; i++) await sleep(50);
    assert.equal(resetReply, null);
    gen++;
    releaseEarlyProfile();
    await wait('sibling.probe.view().gen===' + gen);
    await js('sibling.probe.flush()');
    assert.equal(profile().life.ewgf, 0);
    assert.equal(profile().pendingRewards.length, 0);
    await js('sibling.probe.inc(2);sibling.probe.flush()');
    releaseReset();
    await js('resetInFlight');
    assert.equal(profile().life.ewgf, 2);
    await js('sibling.close()');
    // Only the read fails. The ensuing upload discovers the reset generation.
    await remote('reset', { generation: gen++, confirm: true });
    const releaseFailedRead = await checkingProfile(() => js("dispatchEvent(new Event('online'))"));
    await js('probe.inc(5);probe.persist()');
    blockProfile = true;
    releaseFailedRead();
    await wait('probe.view().gen===' + gen);
    await js('probe.flush()');
    blockProfile = false;
    assert.deepEqual({ afterLocalReset, afterFailedRead: [await js('probe.view().n'), profile().life.ewgf] },
      { afterLocalReset: [0, 0, false], afterFailedRead: [5, 5] });
    // Exercise Chrome's actual online/offline events after a 503. With the
    // original generation the offline batch is valid; a reset invalidates it.
    await b.send('Network.enable');
    for (const resetWhileOffline of [false, true]) {
      blockProfile = true;
      await b.navigate(second, 200);
      await wait("window.probe?.view().ready && probe.view().status==='retry'");
      const beforeDisconnect = profile().life.ewgf;
      const network = offline => b.send('Network.emulateNetworkConditions',
        { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      await network(true);
      await wait('navigator.onLine===false');
      await js('probe.inc(5);probe.persist()');
      if (resetWhileOffline) {
        await remote('reset', { generation: gen++, confirm: true });
        assert.equal(profile().life.ewgf, 0);
      }
      blockProfile = false;
      const readsBeforeReturn = profileReads;
      await network(false);
      await wait("navigator.onLine && probe.view().gen===" + gen + " && probe.view().status==='saved'");
      assert.equal(profileReads, readsBeforeReturn + 1);
      const expected = resetWhileOffline ? 0 : beforeDisconnect + 5;
      assert.deepEqual([await js('probe.view().n'), profile().life.ewgf], [expected, expected]);
    }
    await b.send('Runtime.evaluate', {
      expression: "window.sibling=window.open(location.href,'sibling');void 0", userGesture: true
    });
    await wait("sibling?.probe?.view().ready && sibling.probe.view().status==='saved'");
    await remote('reset', { generation: gen++, confirm: true });
    const releaseGiftProfile = await checkingProfile(() => js("dispatchEvent(new Event('online'))"));
    await js('probe.clearNotice();sibling.probe.clearNotice();probe.gift();probe.persist()');
    let releaseGiftSync;
    syncReply = new Promise(resolve => { releaseGiftSync = resolve; });
    releaseGiftProfile();
    await wait('probe.view().gen===' + gen);
    assert.equal(await js('probe.notice().count'), 0);
    await js('probe.gift()'); // Another gesture before the confirmation must keep the original request.
    releaseGiftSync();
    syncReply = null;
    await js('probe.flush()');
    assert.equal(profile().pendingRewards.filter(j => j.kind === 'daily').length, 1);
    assert.equal(await js('probe.notice().count'), 1);
    assert.equal(await js('probe.notice().kind'), 'daily');
    await wait('sibling.probe.view().gen===' + gen);
    assert.equal(await js('sibling.probe.notice().count'), 0);
    await js('probe.clearNotice();probe.gift();probe.flush()');
    assert.equal(await js('probe.notice().count'), 0);
    await js('sibling.close()');
    await b.navigate(second + '/no-backend', 200);
    await wait("window.probe && getComputedStyle(accountSettings).display==='none'");
    await js(
      "probe.inc(1);dispatchEvent(new Event('online'));dispatchEvent(new Event('pagehide'));advanceSync(300000)"
    );
    await sleep(300);
    assert.equal(disabledRequests, 0);
    assert.equal(await js("!!localStorage.getItem('wave-ewgf-dojo-v1-session') && !probe.view().ready"), true);
    console.log(
      'PASS reset conflicts, historical records, cache isolation, failed boot recovery, legacy import, two tabs, lost ACK, offline restart, fresh device, reward claim and guest isolation (' +
        uploads +
        ' sync requests)'
    );
  } finally {
    b?.close();
    for (const server of servers) {
      server.closeAllConnections();
      server.close();
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
