/* Account progress. IndexedDB serializes each change to the shared device queue.
   Only a frozen head can go on the wire. An acknowledgement removes that exact head. */
const accountSync = {
  db: null,
  baseline: null,
  ready: false,
  restoring: null,
  needsProfile: false,
  refreshing: null,
  profileCheck: null,
  giftRequest: null,
  checkFallback: true,
  generation: 0,
  serial: Promise.resolve(),
  unsaved: [],
  timer: null,
  sending: null,
  flushRequested: false,
  status: 'saved',
  seenDay: '',
  seenGift: '',
  busy: false,
  drain: false
};
const accountCopy = (x) => JSON.parse(JSON.stringify(x));
const emptyDelta = () => ({ counts: {}, earned: [], claim: [], fit: {}, day: '', gift: false });
function accountProgress() {
  return accountCopy({ life: store.life, ach: store.ach, pendingRewards: store.pendingRewards, fit: store.fit });
}
function progressDiff(before, after) {
  const d = emptyDelta();
  for (const k of LIFE_KEYS.concat(TRIAL_MODES)) {
    if (k === 'days') continue;
    const trial = TRIAL_MODES.includes(k),
      old = (trial ? before.life.trials : before.life)[k],
      n = (trial ? after.life.trials : after.life)[k];
    if (n > old) d.counts[k] = k.startsWith('max') ? n : n - old;
  }
  d.claim = Object.keys(after.ach).filter((id) => !before.ach[id]);
  d.earned = after.pendingRewards
    .filter((j) => j.kind === 'ach' && !before.pendingRewards.some((x) => x.id === j.id))
    .map((j) => j.id);
  for (const k of SLOTS) if (after.fit[k] !== before.fit[k]) d.fit[k] = after.fit[k];
  return d;
}
function deltaChanged(d) {
  return d.day || d.earned.length || d.claim.length || Object.keys(d.fit).length || Object.keys(d.counts).length;
}
function combineDelta(t, d) {
  for (const [k, n] of Object.entries(d.counts))
    t.counts[k] = k.startsWith('max') ? Math.max(t.counts[k] || 0, n) : (t.counts[k] || 0) + n;
  for (const k of ['earned', 'claim']) t[k] = [...new Set(t[k].concat(d[k]))];
  Object.assign(t.fit, d.fit);
  t.day = d.day || t.day;
  t.gift = t.gift || d.gift;
}
function overlayDelta(p, d) {
  for (const [k, n] of Object.entries(d.counts)) {
    const l = TRIAL_MODES.includes(k) ? p.life.trials : p.life;
    l[k] = k.startsWith('max') ? Math.max(l[k], n) : l[k] + n;
  }
  for (const id of d.earned)
    if (!p.ach[id] && !p.pendingRewards.some((j) => j.id === id))
      p.pendingRewards.push({ id, kind: 'ach', at: Date.now(), day: p.life.days });
  for (const id of d.claim) {
    if (!p.pendingRewards.some((j) => j.id === id)) continue;
    p.ach[id] = p.ach[id] || Date.now();
    p.pendingRewards = p.pendingRewards.filter((j) => j.id !== id);
  }
  Object.assign(p.fit, d.fit);
}
function dbOpen() {
  if (!accountSync.db)
    accountSync.db = new Promise((resolve, reject) => {
      const r = indexedDB.open('dojo-progress-v1', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('accounts');
      r.onsuccess = () => resolve(r.result);
      r.onerror = () => reject(r.error);
    }).catch((e) => {
      accountSync.db = null;
      throw e;
    });
  return accountSync.db;
}
async function journal(nick, change) {
  const db = await dbOpen(),
    key = Array.isArray(nick) ? nick : nickKey(nick);
  return new Promise((resolve, reject) => {
    const tx = db.transaction('accounts', change ? 'readwrite' : 'readonly'),
      table = tx.objectStore('accounts'),
      r = table.get(key);
    let row;
    r.onsuccess = () => {
      try {
        row = r.result;
        if (change) {
          row = change(row);
          table.put(row, key);
        }
      } catch (e) {
        tx.abort();
        reject(e);
      }
    };
    tx.oncomplete = () => resolve(row);
    tx.onabort = tx.onerror = () => reject(tx.error || Error('storage'));
  });
}
// Device-only history uses a separate IndexedDB key. Each new result has its own
// durable staging key so closing a tab before the transaction commits is safe.
const pendingLocalRecords = new Map();
let historyVersion = -1;
function addTrialRecord(m, rec) {
  store.records[m].push(rec);
  store.records[m] = store.records[m].slice(-30);
  if (!account || REPLAY) return;
  rec.accountGeneration = store.accountGeneration || 1;
  rec.recordId = crypto.randomUUID();
  const entry = { m, rec };
  if (accountSync.profileCheck) accountSync.profileCheck.records.push(entry);
  stageTrialRecord(entry);
  syncLocalRecords();
}
function stageTrialRecord(entry) {
  const key = recordPrefix + entry.rec.recordId;
  pendingLocalRecords.set(key, entry);
  try {
    localStorage.setItem(key, JSON.stringify(entry));
  } catch {}
}
function mergeLocalRecords(records, entries, floor) {
  for (const { m, rec } of entries) {
    if ((rec.accountGeneration || 1) < floor) continue;
    const existing = records[m].find((r) => r.recordId === rec.recordId);
    if (!existing) records[m].push(rec);
    else if (existing.accountGeneration < rec.accountGeneration) existing.accountGeneration = rec.accountGeneration;
  }
  for (const m of TRIAL_MODES)
    records[m] = records[m]
      .filter((r) => (r.accountGeneration || 1) >= floor)
      .sort((a, b) => a.date - b.date || (a.recordId || '').localeCompare(b.recordId || ''))
      .slice(-30);
  return records;
}
async function syncLocalRecords() {
  if (!account || REPLAY) return;
  const entries = new Map(pendingLocalRecords);
  let legacy, floor;
  try {
    floor = Number(localStorage.getItem(recordResetKey));
    legacy = unstagedLegacyRecords || JSON.parse(localStorage.getItem(recordPrefix + 'legacy'));
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(recordPrefix) || key === recordPrefix + 'legacy') continue;
      const raw = localStorage.getItem(key);
      if (raw) entries.set(key, JSON.parse(raw));
    }
    const history = await journal(['history', nickKey(account.nick)], (old) => {
      const h = old || { records: legacy || perTrial(() => []), version: 0, floor: 0 };
      h.floor = Math.max(h.floor, floor);
      mergeLocalRecords(h.records, entries.values(), h.floor);
      h.version++;
      return h;
    });
    for (const [key, {rec}] of entries) {
      if (pendingLocalRecords.get(key)?.rec.accountGeneration <= rec.accountGeneration) pendingLocalRecords.delete(key);
      const staged = JSON.parse(localStorage.getItem(key));
      if (staged && staged.rec.accountGeneration <= rec.accountGeneration) localStorage.removeItem(key);
    }
    unstagedLegacyRecords = null;
    if (legacy) localStorage.removeItem(recordPrefix + 'legacy');
    if (history.version < historyVersion) return;
    historyVersion = history.version;
    store.records = mergeLocalRecords(history.records, pendingLocalRecords.values(), history.floor);
  } catch {
    store.records = mergeLocalRecords(
      legacy && historyVersion < 0 ? legacy : store.records,
      entries.values(),
      floor || 0
    );
  }
  renderBests();
}
function newJournal(snapshot) {
  return {
    generation: snapshot.generation,
    revision: snapshot.revision,
    profile: snapshot.profile,
    device: crypto.randomUUID(),
    seq: 0,
    queue: []
  };
}
// Keep the ordinary streak when the server confirms the same generation. In
// parallel count only the current tab's inputs since verification began, so a
// reset can commit the correct peak even when an older lifetime best was higher.
function beginProfileCheck() {
  captureAccount();
  accountSync.profileCheck = { resetFloor: Number(localStorage.getItem(recordResetKey)),
    maxChain: 0, maxStreak: 0, peaks: {}, queue: [], seq: 0, records: [] };
}
async function finishProfileCheck(check) {
  if (!check || accountSync.profileCheck !== check) return;
  captureAccount();
  accountSync.profileCheck = null;
  await persistLocal();
}
function trackAccountSeries(key, length) {
  const series = accountSync.profileCheck;
  if (!series) return;
  series[key] = Math.min(length, series[key] + 1);
  series.peaks[key] = Math.max(series.peaks[key] || 0, series[key]);
}
function resetGenerationDelta(d, peaks) {
  const counts = { ...d.counts };
  delete counts.maxStreak;
  delete counts.maxChain;
  // The Worker evaluates counters; showJournal reevaluates trial achievements
  // after assigning this document's new results to the confirmed generation.
  return { ...d, counts: Object.assign(counts, peaks), earned: [] };
}
function adoptSnapshot(row, s) {
  if (!row) return newJournal(s);
  if (s.generation > row.generation) {
    const next = newJournal(s);
    // Durable batches always belong to their original generation. Each still-open
    // document rebases its own verification window when it observes this snapshot.
    next.pendingReset = row.pendingReset;
    next.signupScore = row.signupScore;
    next.guestScores = row.guestScores;
    return next;
  }
  if (s.generation === row.generation && s.revision >= row.revision && !row.queue.length) {
    row.profile = s.profile;
    row.revision = s.revision;
  }
  return row;
}
function appendDelta(row, d, giftRequest) {
  let tail = row.queue.at(-1);
  if (!tail || tail.frozen || (tail.delta.day && d.day && tail.delta.day !== d.day)) {
    tail = { seq: ++row.seq, delta: emptyDelta(), frozen: false };
    row.queue.push(tail);
  }
  if (giftRequest) tail.giftRequest ??= giftRequest;
  combineDelta(tail.delta, d);
}
function markLocalReset(generation) {
  if (generation > Number(localStorage.getItem(recordResetKey))) localStorage.setItem(recordResetKey, String(generation));
}
async function showJournal(row) {
  if (!row || row.generation < accountSync.generation) return;
  const intent = row.pendingReset;
  // A profile/sync can observe the committed reset before the initiating tab
  // gets its reply. The older generation can only return a receipt or conflict.
  if (accountSync.profileCheck && intent && intent.generation >= accountSync.generation &&
      intent.generation < row.generation && Number(localStorage.getItem(recordResetKey)) <= intent.generation) {
    const receipt = await accountApi('reset', { ...account, ...intent, confirm: true });
    if (receipt.applied) {
      markLocalReset(receipt.resetGeneration);
      await syncLocalRecords();
    }
    row = await journal(account.nick);
    if (!row || row.generation < accountSync.generation) return;
  }
  const same = accountSync.generation === row.generation;
  if (!same && accountSync.profileCheck &&
      Number(localStorage.getItem(recordResetKey)) > accountSync.profileCheck.resetFloor)
    accountSync.profileCheck = null;
  const series = accountSync.profileCheck;
  let extra = (same || series) && accountSync.baseline ? progressDiff(accountSync.baseline, accountProgress()) : null;
  const p = accountCopy(row.profile);
  let records = [];
  let carriedGiftRequest = null;
  if (!same && series) {
    records = series.records.splice(0);
    for (const b of series.queue.splice(0)) {
      accountSync.unsaved.push({ generation: row.generation, delta: b.delta, giftRequest: b.giftRequest });
      if (b.delta.gift && b.giftRequest === accountSync.giftRequest) carriedGiftRequest = b.giftRequest;
    }
    if (accountSync.unsaved.length) {
      persistLocal();
      scheduleAccount(true);
    }
  }
  const pending = row.queue.concat(accountSync.unsaved.filter(x => x.generation === row.generation));
  for (const b of pending) overlayDelta(p, b.delta);
  if (!same) {
    if (extra) extra = resetGenerationDelta(extra, series?.peaks);
    combo.n = Math.min(combo.n, series?.maxStreak || 0);
    if (!combo.n) resetCombo();
    cd.chain = Math.min(cd.chain, series?.maxChain || 0);
    cd.chainCycles = cd.chain ? cd.chainCycles.slice(-cd.chain) : [];
    if (!cd.chain) cd.lastDF = -1e9;
    accountSync.seenDay = '';
    accountSync.seenGift = '';
    accountSync.giftRequest = carriedGiftRequest;
  }
  accountSync.generation = store.accountGeneration = row.generation;
  accountSync.seenDay = [accountSync.seenDay, p.attendance, ...pending.map((b) => b.delta.day)].sort().at(-1);
  accountSync.seenGift = [
    accountSync.seenGift,
    p.life.giftDay,
    ...pending.filter((b) => b.delta.gift).map((b) => b.delta.day)
  ]
    .sort()
    .at(-1);
  for (const k of ['life', 'ach', 'pendingRewards', 'fit']) store[k] = p[k];
  accountSync.baseline = accountProgress();
  if (
    accountSync.giftRequest &&
    row.profile.pendingRewards.some((j) => j.kind === 'daily' && j.giftRequest === accountSync.giftRequest)
  ) {
    accountSync.giftRequest = null;
    rewardNoticeAdd('daily');
  }
  if (extra && deltaChanged(extra)) {
    overlayDelta(p, extra);
    store.pendingRewards = p.pendingRewards;
  }
  if (records.length) {
    const moved = records.map(({m, rec}) => ({m, rec: {...rec, accountGeneration: row.generation}}));
    for (const entry of moved) stageTrialRecord(entry);
    mergeLocalRecords(store.records, moved, 0);
    checkAch();
    syncLocalRecords();
  }
  if (!same) saveCache(); // Preserve the last known generation for a later offline start.
  lookCache = null;
  renderRewards();
  if ($('fitDlg').open) renderFit();
}
function acctStatus(s) {
  if (s === 'saved' && accountSync.needsProfile) s = accountSync.refreshing ? 'saving' : 'retry';
  accountSync.status = s;
  renderAccount();
}
function renderAccount() {
  $('accountSettings').hidden = !BOARD_URL || REPLAY;
  $('accountStatus').textContent = account
    ? account.nick + ' · ' + T('acct.' + accountSync.status)
    : T('acct.guest');
  const own = hasNick() && nickKey($('nickInput').value || '') === nickKey(store.nick);
  $('nickForm').hidden = !!account;
  $('passwordForm').hidden = !account;
  $('passwordChange').disabled = accountSync.busy;
  $('currentPass').placeholder = T('acct.current');
  $('newPass').placeholder = T('acct.new');
  $('nickTitle').textContent = account ? account.nick : T(own ? 'acct.link' : 'acct.welcome');
  $('nickNote').textContent = T(account ? 'acct.changeHelp' : own ? 'acct.help' : 'acct.registerHelp');
  $('nickSubmit').textContent = T(own ? 'acct.link' : 'acct.register');
  $('accountLogout').hidden = !account;
  $('accountLogin').disabled = accountSync.busy;
  $('accountPass').placeholder = T('acct.password');
  $('accountPass').autocomplete = own ? 'new-password' : 'current-password';
}
function accountApi(path, b, keepalive = false) {
  return boardFetch('/account/' + path, { method: 'POST', body: JSON.stringify({ v: 1, ...b }), keepalive });
}
function queueLocal(d, giftRequest, peaks) {
  if (accountSync.profileCheck) appendDelta(accountSync.profileCheck, resetGenerationDelta(d, peaks), giftRequest);
  accountSync.unsaved.push({ generation: accountSync.generation, delta: d, giftRequest });
  persistLocal();
  acctStatus('waiting');
}
// Used only while the normal IndexedDB queue is unavailable. Immutable, account-scoped
// packets let a second tab recover them without overwriting a still-running writer.
function fallbackPrefix() {
  return GUEST_STORE + '-recovery-' + JSON.stringify(nickKey(account.nick)) + '/';
}
function keepFallback(pending) {
  if (!pending.length) return;
  localStorage.setItem(fallbackPrefix() + crypto.randomUUID(), JSON.stringify(pending));
  accountSync.checkFallback = true;
}
function appendPending(row, pending) {
  for (const x of pending) {
    if (x.generation === row.generation) appendDelta(row, x.delta, x.giftRequest);
  }
}
function importFallback(row) {
  const prefix = fallbackPrefix(),
    keys = [];
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key?.startsWith(prefix)) keys.push(key);
  }
  const previous = new Set(row.recovered || []),
    recovered = [];
  for (const key of keys) {
    const raw = localStorage.getItem(key);
    if (raw === null) continue;
    if (!previous.has(key)) appendPending(row, JSON.parse(raw));
    recovered.push(key);
  }
  // Keep receipts in the same transaction as the deltas. A crash after commit
  // and before removeItem must not import the same packet on the next boot.
  row.recovered = recovered;
  return recovered;
}
function persistLocal(restore = false) {
  const s = accountSync;
  s.serial = s.serial
    .catch(() => {})
    .then(async () => {
      const pending = s.unsaved.slice();
      if (!restore && !s.ready) {
        keepFallback(pending);
        s.unsaved.splice(0, pending.length);
        return;
      }
      if (!pending.length && !restore && !s.checkFallback) return;
      let recovered = [];
      let row;
      try {
        row = await journal(account.nick, (r) => {
          if (!r) throw Error('missing journal');
          if (s.checkFallback || restore) recovered = importFallback(r);
          appendPending(r, pending);
          return r;
        });
      } catch (e) {
        s.ready = false;
        keepFallback(pending);
        s.unsaved.splice(0, pending.length);
        throw e;
      }
      s.unsaved.splice(0, pending.length);
      for (const key of recovered) localStorage.removeItem(key);
      s.checkFallback = false;
      s.ready = true;
      if (restore || row.generation !== s.generation || recovered.length) await showJournal(row);
      return row;
    })
    .catch(() => acctStatus('retry'));
  return s.serial;
}
function scheduleAccount(immediate) {
  const s = accountSync;
  if (immediate && s.timer) {
    clearTimeout(s.timer);
    s.timer = null;
  }
  if (!s.timer)
    s.timer = setTimeout(
      () => {
        s.timer = null;
        flushAccount();
      },
      immediate ? 0 : 300000
    );
}
function captureAccount() {
  if (!accountSync.baseline) return;
  const p = accountProgress(),
    d = progressDiff(accountSync.baseline, p);
  accountSync.baseline = p;
  if (deltaChanged(d)) {
    const series = accountSync.profileCheck;
    queueLocal(d, undefined, series ? series.peaks : undefined);
    if (series) series.peaks = {};
    scheduleAccount(d.earned.length || d.claim.length);
  }
}
function accountDay(day, gift) {
  if (!accountSync.baseline || (gift ? accountSync.seenGift : accountSync.seenDay) === day) return;
  accountSync.seenDay = day;
  if (gift) accountSync.seenGift = day;
  const d = emptyDelta();
  d.day = day;
  d.gift = gift;
  captureAccount();
  if (gift) accountSync.giftRequest = crypto.randomUUID();
  queueLocal(d, gift ? accountSync.giftRequest : undefined);
  scheduleAccount(true);
}
function accountDepart() {
  if (!account || REPLAY || !accountSync.baseline) return;
  if (saveTimer) {
    clearTimeout(saveTimer);
    saveTimer = null;
    save();
  }
  captureAccount();
  return flushAccount(true);
}
function flushAccount(keepalive = false) {
  const s = accountSync;
  if (!account || REPLAY) return;
  if (s.sending) {
    s.flushRequested = true;
    if (keepalive) s.drain = true;
    return s.sending;
  }
  s.drain = keepalive;
  s.flushRequested = false;
  const send = async () => {
    for (;;) {
      if (s.profileCheck && s.refreshing) await s.refreshing;
      if (!s.ready) await ensureJournal();
      captureAccount();
      const writes = persistLocal();
      await writes;
      if (!s.ready) throw Error('storage');
      let row = await journal(account.nick);
      if (row.generation > s.generation) {
        await showJournal(row);
        continue;
      }
      if (!row.queue.length) {
        if (s.serial !== writes) continue;
        if (s.unsaved.length) throw Error('storage');
        acctStatus('saved');
        return;
      }
      row = await journal(account.nick, (r) => {
        if (r.queue.length) r.queue[0].frozen = true;
        return r;
      });
      const b = row.queue[0];
      if (!b) continue;
      acctStatus('saving');
      const verifying = s.profileCheck;
      const res = await accountApi(
        'sync',
        {
          ...account,
          device: row.device,
          generation: row.generation,
          seq: b.seq,
          delta: b.delta,
          giftRequest: b.giftRequest
        },
        s.drain
      );
      captureAccount();
      await persistLocal();
      let appliedProfile = false;
      const updated = await journal(account.nick, (r) => {
        // A missing predecessor cannot be reconstructed from an old device backup.
        // This head was explicitly rejected. Resume its unconfirmed suffix on a fresh stream.
        if (res.error === 'gap' && r.device === row.device && r.queue[0]?.seq === b.seq) {
          r.device = crypto.randomUUID();
          r.seq = 0;
          for (const pending of r.queue) {
            pending.seq = ++r.seq;
            pending.frozen = false;
          }
          r.profile = res.profile;
          r.revision = res.revision;
          appliedProfile = true;
          return r;
        }
        if (res.stale) {
          const next = adoptSnapshot(r, res);
          appliedProfile = next.profile === res.profile;
          return next;
        }
        if (r.device === row.device && r.generation === row.generation && r.queue[0]?.seq === res.ack) {
          r.queue.shift();
          if (res.revision >= r.revision) {
            r.profile = res.profile;
            r.revision = res.revision;
            appliedProfile = true;
          }
        }
        return r;
      });
      await showJournal(updated);
      if (appliedProfile) {
        s.needsProfile = false;
        if (!s.refreshing) await finishProfileCheck(verifying);
      }
      notifyAccountTabs();
      // Rebasing a live check can enqueue a new-generation batch after the
      // journal snapshot above. Drain that batch before reporting success.
      if (res.stale) continue;
      if (!updated.queue.length && !s.unsaved.length) {
        acctStatus('saved');
        return;
      }
      if (
        !s.drain &&
        res.error !== 'gap' &&
        updated.queue.every((x) => !x.frozen && !x.delta.day && !x.delta.earned.length && !x.delta.claim.length)
      ) {
        acctStatus('waiting');
        scheduleAccount(false);
        return;
      }
    }
  };
  const flight = navigator.locks?.request
    ? navigator.locks.request('dojo-account-sync-' + nickKey(account.nick), send)
    : send();
  s.sending = flight.then(
    () => {
      s.sending = null;
      // A timer or pagehide may fire after the last queue read but before this flight releases its lock.
      if (s.flushRequested) return flushAccount(s.drain);
    },
    (e) => {
      s.sending = null;
      acctStatus('retry');
      if (e.message === 'auth') accountExpired();
      else scheduleAccount(false);
    }
  );
  return s.sending;
}
function notifyAccountTabs() {
  localStorage.setItem(accountRevisionKey(account.nick), crypto.randomUUID());
}
function ensureJournal() {
  const s = accountSync;
  if (!s.restoring)
    s.restoring = (async () => {
      let row = await journal(account.nick);
      if (!row) {
        const snapshot = await accountApi('profile', account);
        await journal(account.nick, (r) => adoptSnapshot(r, snapshot));
      }
      captureAccount();
      row = await persistLocal(true);
      if (!row) throw Error('storage');
      return row;
    })().finally(() => {
      s.restoring = null;
    });
  return s.restoring;
}
async function accountBoot() {
  if (!accountSync.baseline) {
    if (!accountSync.profileCheck && navigator.onLine !== false) beginProfileCheck();
    accountSync.generation = store.accountGeneration || 1;
    accountSync.baseline = accountProgress();
    accountCapture = captureAccount;
  }
  try {
    await syncLocalRecords();
    const row = await ensureJournal();
    if (row.signupScore || row.guestScores?.length) sendGuestScores(account);
    // An interrupted upload may already be included in the server profile. Replay it before reading a newer snapshot.
    if (row.queue.length) flushAccount(true);
    else refreshAccount();
  } catch (e) {
    acctStatus('retry');
    if (e.message === 'auth') accountExpired();
  }
}
function refreshAccount() {
  if (accountSync.refreshing) return accountSync.refreshing;
  accountSync.needsProfile = true;
  acctStatus('saving');
  accountSync.refreshing = readAccountProfile().finally(() => {
    accountSync.refreshing = null;
  });
  return accountSync.refreshing;
}
async function readAccountProfile() {
  const check = accountSync.profileCheck;
  try {
    const res = await accountApi('profile', account);
    captureAccount();
    await persistLocal();
    const row = await journal(account.nick, (r) => adoptSnapshot(r, res));
    await showJournal(row);
    accountSync.needsProfile = false;
    await finishProfileCheck(check);
    if (!row.queue.length) acctStatus('saved');
  } catch (e) {
    // An upload can still confirm the generation after a failed profile read.
    if (accountSync.needsProfile) acctStatus('retry');
    if (e.message === 'auth') accountExpired();
  }
}
async function sendGuestScores(identity) {
  const send = async () => {
    let row = await journal(identity.nick);
    while (row?.signupScore || row?.guestScores?.length) {
      // A previous build stored the single pending result under signupScore.
      const legacy = !!row.signupScore;
      const head = row.guestScores?.[0];
      await submitBoardEntry(legacy ? row.signupScore : head.entry, identity.nick, identity.token);
      row = await journal(identity.nick, (r) => {
        if (legacy) delete r.signupScore;
        else if (r.guestScores?.[0]?.id === head.id) r.guestScores.shift();
        return r;
      });
    }
  };
  try {
    if (navigator.locks?.request)
      await navigator.locks.request('dojo-signup-score-' + nickKey(identity.nick), send);
    else await send();
  } catch {
    /* The account journal retains unconfirmed scores and replays for the next connection. */
  }
}
async function switchAccount(path) {
  if (REPLAY || accountSync.busy || live.nickBusy || account) return;
  const nick = cleanNick($('nickInput').value),
    password = $('accountPass').value;
  if (!nickOk(nick) || password.length < 4 || password.length > 20) {
    live.nickMsg = ['acct.invalid'];
    renderNick();
    return;
  }
  if (path === 'link' && (!hasNick() || nickKey(nick) !== nickKey(store.nick))) {
    live.nickMsg = ['acct.owner'];
    renderNick();
    return;
  }
  accountSync.busy = true;
  renderNick();
  try {
    await dbOpen();
    const b = { nick, password };
    if (path === 'link') {
      b.token = store.nickToken;
    }
    if (path === 'register' || path === 'link') {
      b.profile = { ...accountProgress(), attendance: store.visitDay };
    }
    const result = rankingResult();
    const guestResult = !hasNick() && (!result?.submit || result.submit.state === 'fail');
    const entry = (path === 'register' || path === 'login') && guestResult ? boardEntry(result, mode) : null;
    const res = await accountApi(path, b);
    const row = await journal(res.nick, (r) => {
      const next = adoptSnapshot(r, res);
      if (entry) (next.guestScores ??= []).push({ id: crypto.randomUUID(), entry });
      return next;
    });
    const key = GUEST_STORE + '-account-' + nickKey(res.nick);
    const ownLegacy = hasNick() && nickKey(store.nick) === nickKey(res.nick);
    if (!localStorage.getItem(key)) {
      const local = {
        ...store,
        ...row.profile,
        accountGeneration: row.generation,
        nick: res.nick,
        nickToken: '',
        votes: ownLegacy ? store.votes : {},
        records: ownLegacy || path === 'register' ? store.records : perTrial(() => [])
      };
      localStorage.setItem(key, JSON.stringify(local));
    }
    if (ownLegacy) {
      // A cached pre-login build still reads the original key and proves ownership with its permanent token.
      // The new build returns to a separate guest identity after logout.
      if (STORE === GUEST_STORE) saveCache();
      localStorage.setItem(
        GUEST_STORE + '-guest',
        JSON.stringify({ ...store, nick: '', nickToken: '', votes: {} })
      );
      localStorage.setItem(GUEST_STORE + '-linked', '1');
    }
    if (entry) await sendGuestScores(res);
    localStorage.setItem(ACCOUNT_SESSION, JSON.stringify({ nick: res.nick, token: res.token }));
    location.reload();
  } catch (e) {
    live.nickMsg = [
      e.message === 'taken'
        ? 'acct.taken'
        : 'acct.' + ({ linked: 'linked', auth: 'auth', rate: 'rate', invalid: 'invalid' }[e.message] || 'failure')
    ];
  } finally {
    accountSync.busy = false;
    $('accountPass').value = '';
    renderNick();
  }
}
async function leaveAccount(expired = false) {
  if (!account || accountSync.busy) return;
  accountSync.busy = true;
  try {
    captureAccount();
    await persistLocal();
    if (accountSync.unsaved.length) throw Error('storage');
    if (!expired) await accountApi('logout', account);
    if (JSON.parse(localStorage.getItem(ACCOUNT_SESSION))?.token === account.token)
      localStorage.removeItem(ACCOUNT_SESSION);
    location.reload();
  } catch (e) {
    if (!expired && e.message === 'auth') {
      accountSync.busy = false;
      return leaveAccount(true);
    }
    live.nickMsg = ['acct.failure'];
    acctStatus('retry');
    renderNick();
  } finally {
    accountSync.busy = false;
  }
}
function accountExpired() {
  leaveAccount(true);
}
async function accountReset() {
  if (accountSync.busy || !confirm(T('acct.reset'))) return;
  accountSync.busy = true;
  try {
    const generation = accountSync.generation;
    const intent = (
      await journal(account.nick, (r) => {
        if (!r) throw Error('storage');
        r.pendingReset ??= { generation, requestId: crypto.randomUUID() };
        return r;
      })
    ).pendingReset;
    const res = await accountApi('reset', { ...account, ...intent, confirm: true });
    const resetSessionHere = res.applied && accountSync.generation < res.resetGeneration;
    const row = await journal(account.nick, (r) => {
      const next = adoptSnapshot(r, res);
      if (res.applied) markLocalReset(res.resetGeneration);
      if (next.pendingReset?.requestId === intent.requestId) delete next.pendingReset;
      return next;
    });
    if (res.applied) await syncLocalRecords();
    await showJournal(row);
    if (res.applied !== true) {
      save();
      renderBests();
      notifyAccountTabs();
      acctStatus('resetConflict');
      return;
    }
    jackpotPause();
    rewardNoticeClear();
    save();
    if (resetSessionHere) resetSession();
    renderBests();
    notifyAccountTabs();
    acctStatus('saved');
  } catch (e) {
    acctStatus('retry');
  } finally {
    accountSync.busy = false;
  }
}
$('accountOpen').addEventListener('click', () => openNick());
$('accountLogin').addEventListener('click', () => switchAccount('login'));
$('nickInput').addEventListener('input', renderAccount);
$('passwordForm').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!account || accountSync.busy || REPLAY) return;
  accountSync.busy = true;
  renderNick();
  try {
    await accountApi('password', {
      ...account,
      password: $('currentPass').value,
      newPassword: $('newPass').value
    });
    live.nickMsg = ['acct.changed'];
  } catch (e) {
    live.nickMsg = [e.message === 'auth' ? 'acct.auth' : e.message === 'rate' ? 'acct.rate' : 'acct.failure'];
  } finally {
    $('currentPass').value = $('newPass').value = '';
    accountSync.busy = false;
    renderNick();
  }
});
$('accountLogout').addEventListener('click', () => leaveAccount());
if (!REPLAY && typeof window !== 'undefined') {
  addEventListener('pagehide', () => {
    accountDepart();
    accountSync.profileCheck = null;
  });
  addEventListener('offline', () => {
    // Offline practice stays in its original generation's durable queue.
    // The next online event opens a fresh window for inputs eligible to cross a reset.
    accountSync.profileCheck = null;
  });
  async function verifyAfterReturn() {
    if (!account || navigator.onLine === false) return;
    if (!accountSync.profileCheck) beginProfileCheck();
    if (!accountSync.ready) {
      await accountBoot();
      if (accountSync.ready) accountDay(KST_DAY(), false);
    } else {
      if (accountSync.refreshing) await accountSync.refreshing;
      await refreshAccount();
      await persistLocal();
      const row = accountSync.ready && (await journal(account.nick));
      if (row?.signupScore || row?.guestScores?.length) sendGuestScores(account);
      if (!row || row.queue.length) await flushAccount(true);
    }
  }
  addEventListener('online', verifyAfterReturn);
  addEventListener('pageshow', (e) => { if (e.persisted) verifyAfterReturn(); });
  addEventListener('storage', async (e) => {
    if (e.key === ACCOUNT_SESSION) {
      captureAccount();
      await persistLocal();
      location.reload();
    } else if (account && (e.key === recordResetKey || (e.newValue && e.key?.startsWith(recordPrefix)))) {
      await syncLocalRecords();
    } else if (account && e.key === accountRevisionKey(account.nick)) {
      if (!accountSync.ready) {
        await accountBoot();
        return;
      }
      captureAccount();
      await persistLocal();
      await showJournal(await journal(account.nick));
    }
  });
  document.addEventListener?.('visibilitychange', () => {
    if (document.hidden) accountDepart();
  });
}
