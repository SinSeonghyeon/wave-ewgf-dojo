/* ---------- lobby, sidebar and article reader ---------- */
let siteView = 'practice';
let activeReaderPage = '';
let loadedReaderPage = '';
let readerReturnView = 'lobby';
let readerRequest;
let readerControls;
let readerSelection;
let readerSourcePage = '';
let popularPages;
let popularStatus = 'nav.loading';
let popularLoadedAt = 0;
let popularLoading = false;
const readerPages = [...$('navTree').querySelectorAll('[data-page]')].map(link=>link.dataset.page);
const atlasPage = 'data/rank-atlas/';
const readerHeadSelector = 'title,meta[name="description"],link[rel="canonical"],link[rel="alternate"][hreflang],meta[property^="og:"],meta[name^="twitter:"],script[type="application/ld+json"]';
let appHead;

function restoreAppHead() {
  if (!appHead) return;
  document.head.querySelectorAll(readerHeadSelector).forEach(node=>node.remove());
  document.head.append(...appHead);
  appHead = undefined;
}

function atlasPath(lang) { return new URL(ASSET_ROOT+lang+'/'+atlasPage, location.href).pathname; }
function atlasPathLang() { return LANGS.find(lang=>location.pathname===atlasPath(lang)); }

function setSidebar(expanded) {
  $('navTree').hidden = !expanded;
  $('appShell').dataset.expanded = String(expanded);
  $('navOpen').setAttribute('aria-expanded', String(expanded));
  const label = $('navToggleLabel');
  label.dataset.i18n = expanded ? 'nav.collapse' : 'nav.expand';
  label.textContent = T(label.dataset.i18n);
}

function renderSiteSelection() {
  const lookupLink = $('navTree').querySelector('[data-lookup]');
  if (lookupLink && siteView==='lookup') {
    lookupLink.setAttribute('aria-current', 'page');
    lookupLink.closest('details').open = true;
  } else lookupLink?.removeAttribute('aria-current');
  for (const id of ['navLobby', 'navPractice', 'navGuide', 'navData']) {
    const link = $(id);
    const view = id==='navLobby' ? 'lobby' : id==='navPractice' ? 'practice' : 'reader';
    const category = link.dataset.page;
    link.dataset.active = String((id==='navData' && siteView==='lookup') || (view===siteView && (!category || activeReaderPage.startsWith(category))));
    if (view===siteView && (!category || activeReaderPage===category)) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  for (const link of $('navTree').querySelectorAll('[data-page]')) {
    if (link.dataset.page===activeReaderPage && activeReaderPage!=='guide/' && activeReaderPage!=='data/') {
      link.setAttribute('aria-current', 'page');
      for (let branch=link.closest('details'); branch; branch=branch.parentElement.closest('details')) branch.open = true;
    } else link.removeAttribute('aria-current');
  }
}

function visiblePage() { return siteView==='reader' ? loadedReaderPage || readerReturnView : siteView; }

function viewerReturnURL() {
  const route=window.history.state?.readerPlayer;
  if (!route || typeof route.href!=='string') return null;
  const url=new URL(route.href,location.href);
  if (url.origin!==location.origin || url.hash!=='#playerViewer') return null;
  // The language may have changed while reading. Return to the same profile in the current language.
  if (PAGE_LANG) url.pathname=new URL(ASSET_ROOT+store.lang+'/',location.href).pathname;
  return url;
}
// Called by the viewer when a profile finishes loading. Back, Forward and reload reopen this
// player instead of repeating a nickname search that may list several people.
function rememberViewerProfile(id) {
  if (!siteRoutingEnabled() || location.hash!=='#playerViewer' || window.history.state?.viewerId===id) return;
  window.history.replaceState({...window.history.state,viewerId:id},'');
}
// Keep the viewer's scroll position on its history entry before leaving it.
function rememberViewerScroll() {
  if (siteView!=='lookup' || !siteRoutingEnabled()) return;
  window.history.replaceState({...window.history.state,viewerScroll:Math.round(window.scrollY)},'');
}
function viewerScroll() {
  const state=window.history.state, id=playerViewerViews.get($('playerViewer'))?.profileId();
  return id && state?.viewerId===id && Number.isFinite(state.viewerScroll) ? state.viewerScroll : 0;
}
function renderPlayerTools() {
  mountPlayerViewer($('playerViewer'));
}

function setSiteView(view, firstVisit = false) {
  const previousPage = visiblePage();
  const enteringPractice = view==='practice' && (firstVisit || siteView!=='practice');
  if (siteView==='lookup' && view!=='lookup') playerViewerViews.get($('playerViewer'))?.cancelPending();
  if (siteView!==view && siteView==='practice') {
    ++shareOpenRequest; // font loading may outlive the screen, even across a round trip
    stopStage();
    practiceLastAt = 0;
    donateNudgeDefer();
    endTrial(true);
    resetInput();
    jackpotPause();
    $('practiceView').querySelectorAll('dialog[open]').forEach(dialog=>dialog.close());
  }
  if (view!=='reader' && activeReaderPage) {
    restoreAppHead();
    readerRequest?.abort();
    readerControls = undefined;
    readerSelection = undefined;
    activeReaderPage = '';
    loadedReaderPage = '';
    $('readerArticle').shadowRoot?.replaceChildren();
  }
  siteView = view;
  $('appShell').dataset.view = view;
  $('lobby').hidden = view!=='lobby';
  $('practiceView').hidden = view!=='practice';
  $('reader').hidden = view!=='reader';
  $('playerLookup').hidden = view!=='lookup';
  if (view==='lookup') renderPlayerTools();
  checkSiteNick();
  if (enteringPractice) {
    // The first stage frame can run before ResizeObserver after revealing a hidden canvas.
    resize();
    applyTouchLayout();
    startStage();
    renderRewards();
    if (boardLoadPending) boardLoad();
  }
  renderSiteSelection();
  if (!PREVIEW_STATS && (view==='lobby' || view==='practice') && (firstVisit || previousPage!==view)) recordPageView(BOARD_URL, view, firstVisit ? '' : previousPage, readerPages);
  if (view==='lobby') {
    if (!live.posts) postsLoad();
    loadPopularPages();
  }
}

function renderPopularPages() {
  const list = $('popularList');
  if (!list.replaceChildren) return;
  list.replaceChildren();
  const rows = popularPages || [];
  $('popularStatus').textContent = rows.length ? (PREVIEW_STATS ? T('nav.previewData') : '') : T(BOARD_URL ? popularStatus : 'nav.unavailable');
  const number = new Intl.NumberFormat(LOCALE[store.lang], {maximumFractionDigits:1});
  const weeklyItem = $('popularItem').content.firstElementChild;
  for (const {page, average, today} of rows) {
    const source = [...$('navTree').querySelectorAll('[data-page]')].find(a=>a.dataset.page===page);
    if (page!=='practice' && !source) continue;
    const li = weeklyItem.cloneNode(true);
    const a = li.firstElementChild;
    a.querySelector('.popular-name').textContent = page==='practice' ? T('nav.practiceHome') : source.textContent;
    const rank = list.children.length+1;
    a.querySelector('.popular-rank-number').textContent = T('nav.popularRank', rank);
    if (rank===1) a.querySelector('.popular-rank').insertAdjacentHTML('afterbegin', CROWN_SVG);
    a.querySelector('.popular-average').textContent = T('nav.popularAverage', number.format(average));
    a.querySelector('.popular-today').textContent = T('nav.popularToday', Number.isFinite(today) ? number.format(today) : '—');
    if (page==='practice') {
      a.href = '#practiceView';
      a.dataset.practice = '';
    } else {
      a.href = source.href;
      a.dataset.page = page;
    }
    list.append(li);
  }
}

async function loadPopularPages() {
  if (!BOARD_URL || popularLoading || Date.now()-popularLoadedAt<120000) return;
  popularLoading = true;
  renderPopularPages();
  try {
    const data = await boardFetch('/pageviews');
    popularPages = data.pages.filter(row=>typeof row.page==='string' && Number.isFinite(row.average) && Number.isFinite(row.views));
    popularStatus = 'nav.empty';
    popularLoadedAt = Date.now();
  } catch {
    popularStatus = 'nav.popularError';
  } finally {
    popularLoading = false;
    renderPopularPages();
  }
}

function scrollReaderSection(target) {
  $('readerArticle').style.setProperty('--reader-menu-height', $('sidebar').getBoundingClientRect().height+'px');
  target.scrollIntoView({block:'start'});
}

function scrollReaderHash(root) {
  const target = root.getElementById(location.hash.slice(1));
  if (target?.matches('#sidestep > section')) scrollReaderSection(target);
}

async function openReader(page, {focus = true, source = visiblePage(), returnView = readerReturnView} = {}) {
  restoreAppHead();
  readerSourcePage = source;
  readerRequest?.abort();
  readerSelection = page===activeReaderPage ? readerControls?.selection() ?? readerSelection : undefined;
  readerControls = undefined;
  const controller = readerRequest = new AbortController();
  readerReturnView = returnView;
  activeReaderPage = page;
  setSiteView('reader');
  const back = $('readerBack');
  const playerURL=readerReturnView==='viewer' && viewerReturnURL();
  back.href = playerURL ? playerURL.href : readerReturnView==='practice' ? '#practiceView' : '#lobby';
  back.toggleAttribute('data-practice', readerReturnView==='practice');
  back.toggleAttribute('data-lobby', readerReturnView==='lobby');
  const backLabel = $('readerBackLabel');
  backLabel.dataset.i18n = playerURL ? 'nav.returnPlayer' : readerReturnView==='practice' ? 'nav.resume' : 'nav.return';
  backLabel.textContent = T(backLabel.dataset.i18n);
  const url = new URL(ASSET_ROOT+store.lang+'/'+page, location.href);
  const host = $('readerArticle');
  const root = host.shadowRoot || host.attachShadow({mode:'open'});
  root.replaceChildren();
  const status = $('readerStatus');
  const fallback = $('readerFallback');
  status.textContent = T('nav.loading');
  fallback.href = url.href;
  if (page==='data/rank-atlas/') fallback.search = '?standalone=1';
  fallback.hidden = true;
  if (focus) window.scrollTo(0, 0);
  try {
    const response = await fetch(url, {signal:controller.signal, mode:'same-origin'});
    if (!response.ok) throw new Error('reader response');
    const parsed = new DOMParser().parseFromString(await response.text(), 'text/html');
    const article = parsed.querySelector('article');
    if (controller.signal.aborted) return;
    if (!article) throw new Error('reader markup');
    if (page===atlasPage) {
      appHead = [...document.head.querySelectorAll(readerHeadSelector)];
      appHead.forEach(node=>node.remove());
      for (const node of parsed.head.querySelectorAll(readerHeadSelector)) document.head.append(document.importNode(node,true));
    }
    article.querySelectorAll('script').forEach(script=>script.remove());
    article.querySelectorAll('a[href]').forEach(a=>{ a.href = new URL(a.getAttribute('href'), url).href; });
    const chartFrame = article.querySelector('iframe.rank-atlas-frame[src]');
    if (chartFrame) {
      // Restore the comparison before the translated frame draws for the first time.
      chartFrame.rankAtlasSelection = readerSelection;
      readerControls = {selection: () => chartFrame.readRankAtlasSelection?.() ?? chartFrame.rankAtlasSelection};
      chartFrame.src = new URL(chartFrame.getAttribute('src'), url).href;
      // A gesture inside this same-origin frame activates the parent too, but its events do not bubble out.
      chartFrame.addEventListener('load', () => {
        const doc = chartFrame.contentDocument;
        if (!doc) return;
        const unlock = event => {
          if (event.isTrusted && (!navigator.userActivation || navigator.userActivation.isActive)) unlockAudio();
        };
        for (const type of ['pointerup', 'keydown']) doc.addEventListener(type, unlock, {signal:controller.signal});
      }, {signal:controller.signal});
    }
    article.lang = store.lang;
    const assets = new URL(ASSET_ROOT+'data-assets/sidestep/', location.href);
    if (page==='data/sidestep/') {
      article.style.setProperty('--sidestep-portraits', 'url("'+new URL('portraits.webp', assets).href+'")');
      for (const link of article.querySelectorAll('.data-tabs a')) link.dataset.section = link.hash.slice(1);
    }
    if (chartFrame && (focus || !source) && matchMedia('(max-width:899px), (max-height:740px)').matches) {
      // Its initial height changes when the embedded chart lays out the season rows.
      chartFrame.addEventListener('load', () => requestAnimationFrame(() => {
        if (controller.signal.aborted) return;
        const heading = article.querySelector('h1');
        const menuHeight = matchMedia('(max-width:899px)').matches ? $('sidebar').getBoundingClientRect().height : 0;
        heading.style.scrollMarginTop = (menuHeight + 4) + 'px';
        heading.scrollIntoView({block:'start'});
      }), {once:true, signal:controller.signal});
    }
    root.append($('readerStyles').content.cloneNode(true), article);
    loadedReaderPage = page;
    status.textContent = '';
    if (!PREVIEW_STATS) recordPageView(BOARD_URL, page, source, readerPages);
    if (focus) {
      const title = article.querySelector('h1');
      if (title) { title.tabIndex = -1; title.focus({preventScroll:true}); }
    }
    if (page==='data/sidestep/') {
      try {
        const interactive = await import(new URL('reader.mjs', assets).href);
        if (controller.signal.aborted) return;
        readerControls = interactive.mount(root,controller.signal,readerSelection);
      } catch {
        if (controller.signal.aborted) return;
        status.textContent = T('nav.staticReader');
      }
      scrollReaderHash(root);
    }
  } catch {
    if (controller.signal.aborted) return;
    status.textContent = T('nav.loadError');
    fallback.hidden = false;
  }
}

function renderSiteLanguage() {
  if (siteView==='lookup') renderPlayerTools();
  renderPopularPages();
  if (activeReaderPage) openReader(activeReaderPage, {focus:false, source:readerSourcePage});
}

function siteRoutingEnabled() {
  return typeof location!=='undefined' && /^https?:$/.test(location.protocol);
}

function showSiteLocation(firstVisit = false, startFree = false) {
  const query = new URLSearchParams(location.search);
  if (location.hash==='#playerLookup' && siteRoutingEnabled()) {
    // The separate EWGF search tab was folded into the viewer. Keep its old address working.
    const url = new URL(location.href);
    url.hash = 'playerViewer';
    window.history.replaceState(window.history.state, '', url);
  }
  const hash = location.hash;
  if (hash==='#playerLookup' || hash==='#playerViewer') {
    goSiteDestination('lookup', hash, firstVisit);
    const player = query.get('player');
    const savedId=window.history.state?.viewerId;
    if (player && (!savedId || playerViewerViews.get($('playerViewer'))?.profileId()!==savedId))
      searchViewer(player,query.get('asName')==='1',savedId);
    return;
  }
  const lobbyAnchor = ['#lobby','#lobbyResources','#postsCard'].includes(hash);
  const practiceAnchor = ['#practiceView','#histCard','#bestsCard','#boardCard'].includes(hash);
  const publicLang = atlasPathLang();
  const page = publicLang ? atlasPage : query.get('page');
  if (!lobbyAnchor && !practiceAnchor && readerPages.includes(page)) {
    if (page===atlasPage && !publicLang) {
      const url = new URL(location.href);
      url.pathname = atlasPath(store.lang);
      url.searchParams.delete('page');
      url.searchParams.delete('view');
      url.searchParams.delete('c');
      window.history.replaceState(window.history.state, '', url);
    }
    if (siteView==='reader' && loadedReaderPage===page && activeReaderPage===page && $('readerArticle').shadowRoot?.querySelector('article')?.lang===store.lang) {
      if (readerControls?.syncLocation) readerControls.syncLocation();
      else scrollReaderHash($('readerArticle').shadowRoot);
      return;
    }
    const returnView = viewerReturnURL() ? 'viewer' : window.history.state?.readerReturnView==='practice' ? 'practice' : 'lobby';
    openReader(page, {focus:!firstVisit, source:firstVisit ? '' : visiblePage(), returnView});
    return;
  }
  const practice = !lobbyAnchor && (practiceAnchor || query.get('view')==='practice' || query.has('c'));
  goSiteDestination(practice ? 'practice' : 'lobby', hash, firstVisit, startFree);
}

function siteInit() {
  if (REPLAY) return;
  if (typeof ResizeObserver==='function') {
    const header = document.querySelector('#appShell > header.top');
    if (header) new ResizeObserver(() => {
      document.documentElement.style.setProperty('--dojo-header-height', Math.ceil(header.getBoundingClientRect().height)+'px');
    }).observe(header);
  }
  if (siteRoutingEnabled()) {
    // Unlike fragment links, these document-relative URLs must survive pushState to an article.
    for (const link of document.querySelectorAll('link[rel="icon"],a[hreflang]')) link.href = link.href;
    showSiteLocation(true);
    if (siteView==='practice') window.history.replaceState({...window.history.state, char:charId()}, '');
  } else {
    checkSiteNick();
    boardLoad();
  }
  renderPopularPages();
}

function goSiteDestination(view, hash, firstVisit = false, startFree = false) {
  if (startFree) setMode('free');
  setSiteView(view, firstVisit);
  if (firstVisit && !hash) return;
  const destination = view==='lookup' ? $('playerLookup') : $(hash.slice(1) || (view==='practice' ? 'practiceView' : 'lobby'));
  if (destination && !destination.closest('[hidden]')) {
    destination.tabIndex = -1;
    destination.classList.add('site-focus-target');
    if (!modalOpen()) destination.focus({preventScroll:true});
    // Returning to an already loaded profile restores where the visitor left it.
    if (view==='lookup') window.scrollTo(0, viewerScroll());
    else if (destination.id==='lobby' || destination.id==='practiceView') window.scrollTo(0, 0);
    else destination.scrollIntoView();
  } else window.scrollTo(0, 0);
}

function navigateSite(view, hash, page, startFree) {
  if (!siteRoutingEnabled()) {
    goSiteDestination(view, hash, false, startFree);
    return;
  }
  const url = new URL(location.href);
  url.searchParams.delete('page');
  url.searchParams.delete('view');
  url.searchParams.delete('player');
  url.searchParams.delete('asName');
  if (atlasPathLang()) url.pathname = new URL(ASSET_ROOT+(PAGE_LANG ? store.lang+'/' : ''), location.href).pathname;
  if (page===atlasPage) {
    url.pathname = atlasPath(store.lang);
    url.searchParams.delete('c');
  }
  else if (page) url.searchParams.set('page', page);
  else if (view==='practice') {
    url.searchParams.set('view', 'practice');
    if (charId()!==CHAR_DEFAULT) url.searchParams.set('c', charId());
  }
  else url.searchParams.delete('c');
  url.hash = ['#lobby', '#practiceView'].includes(hash) || page ? '' : hash;
  let returnView = siteView==='reader' ? readerReturnView : siteView;
  let readerPlayer = siteView==='reader' ? window.history.state?.readerPlayer : null;
  rememberViewerScroll();
  if (page && siteView==='lookup') {
    returnView='viewer';
    const profileURL=new URL(location.href), id=playerViewerViews.get($('playerViewer'))?.profileId();
    profileURL.hash='playerViewer';
    if (id && !profileURL.searchParams.get('player')) profileURL.searchParams.set('player',id);
    readerPlayer={href:profileURL.pathname+profileURL.search+profileURL.hash,id,scroll:window.history.state?.viewerScroll};
    window.history.replaceState({...window.history.state,viewerId:id},'',profileURL);
  }
  const state = page ? {readerReturnView:returnView,readerPlayer} : view==='practice' ? {char:charId()} : null;
  if (url.href!==location.href) window.history.pushState(state, '', url);
  showSiteLocation(false, startFree);
}

addEventListener('popstate', () => {
  if (REPLAY || !siteRoutingEnabled()) return;
  setChar(new URLSearchParams(location.search).get('c') || window.history.state?.char, false);
  const lang = atlasPathLang() || (PAGE_LANG && LANGS.find(l=>location.pathname.endsWith('/'+l+'/')));
  if (lang && lang!==store.lang) {
    restoreAppHead();
    store.lang = lang;
    save();
    renderAll();
    renderPopularPages();
  }
  showSiteLocation();
});

$('navOpen').addEventListener('click', () => setSidebar($('navTree').hidden));
function searchViewer(player, forceName, savedId) {
  $('globalPlayer').value = player;
  $('globalPlayerAsName').hidden = !/^[a-z0-9]{12}$/i.test(player.trim());
  playerViewerViews.get($('playerViewer')).search(savedId || player, !savedId && forceName);
}
$('globalPlayer').addEventListener('input', () => {
  $('globalPlayerAsName').hidden = !/^[a-z0-9]{12}$/i.test($('globalPlayer').value.trim());
});
$('globalPlayerSearch').addEventListener('keydown', event => event.stopPropagation());
$('globalPlayerSearch').addEventListener('submit', event => {
  event.preventDefault();
  const player = $('globalPlayer').value.trim();
  if (!player) { $('globalPlayer').focus(); return; }
  const forceName = event.submitter===$('globalPlayerAsName');
  if (!siteRoutingEnabled()) {
    goSiteDestination('lookup', '#playerViewer');
    searchViewer(player, forceName);
    return;
  }
  const url = new URL(location.href);
  for (const key of ['page','view','c','asName']) url.searchParams.delete(key);
  if (atlasPathLang()) url.pathname = new URL(ASSET_ROOT+(PAGE_LANG ? store.lang+'/' : ''),location.href).pathname;
  url.searchParams.set('player', player);
  if (forceName) url.searchParams.set('asName', '1');
  url.hash = 'playerViewer';
  rememberViewerScroll();
  if (url.href!==location.href) window.history.pushState(null, '', url);
  else window.history.replaceState(null,'',url);
  showSiteLocation();
});
$('sidebar').addEventListener('keydown', event => {
  if ((event.key==='Enter' || event.key===' ') && event.target.closest?.('a,button,summary')) event.stopPropagation();
});
$('appShell').addEventListener('click', event => {
  if (REPLAY || event.defaultPrevented || event.button!==0 ||
      event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const link = event.composedPath()[0].closest?.('a');
  if (!link || link.target || link=== $('readerFallback')) return;
  if (link===$('readerBack') && readerReturnView==='viewer' && viewerReturnURL()) {
    event.preventDefault();
    const {id,scroll}=window.history.state.readerPlayer;
    window.history.pushState({viewerId:id,viewerScroll:scroll},'',viewerReturnURL());
    showSiteLocation();
    return;
  }
  if (siteView==='reader' && link.dataset.section) {
    const heading=$('readerArticle').shadowRoot?.getElementById(link.dataset.section);
    if(heading){
      event.preventDefault();
      if (link.closest('.data-tabs') && location.hash!==link.hash) window.history.pushState(window.history.state,'',link.hash);
      heading.focus({preventScroll:true});
      scrollReaderSection(heading);
      return;
    }
  }
  let page = link.dataset.page;
  let practice = 'practice' in link.dataset;
  const lobby = 'lobby' in link.dataset;
  if ('lookup' in link.dataset) {
    event.preventDefault();
    if (matchMedia('(max-width:899px)').matches) setSidebar(false);
    navigateSite('lookup', '#playerViewer');
    return;
  }
  if (siteView==='reader' && !page && !practice && !lobby) {
    const base = new URL(ASSET_ROOT+store.lang+'/', location.href);
    const url = new URL(link.href);
    if (url.origin===base.origin && url.pathname.startsWith(base.pathname)) {
      const slug = url.pathname.slice(base.pathname.length);
      if (!slug && url.searchParams.get('view')==='practice') practice = true;
      else if (readerPages.includes(slug)) page = slug;
    }
  }
  if (page ? !siteRoutingEnabled() : !practice && !lobby) return;
  event.preventDefault();
  if (matchMedia('(max-width:899px)').matches && $('sidebar').contains(link)) setSidebar(false);
  navigateSite(lobby ? 'lobby' : 'practice', link.hash, page, link===$('lobbyEnter'));
});
