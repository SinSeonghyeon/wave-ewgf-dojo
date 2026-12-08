function recordPageView(backend, page, previousPage, readerPages) {
  if (!backend || !/^https?:$/.test(location.protocol)) return;
  const key = 'dojo-pageview:' + page;
  const day = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  try {
    if (localStorage.getItem(key) === day) return;
    localStorage.setItem(key, day);
  } catch {
    return;
  }
  let source = 'direct';
  if (previousPage) {
    const tracked = ['practice','lobby',...readerPages].includes(previousPage);
    source = tracked ? 'internal:' + previousPage : 'internal';
  }
  if (!previousPage && document.referrer) {
    try {
      const referrer = new URL(document.referrer);
      const host = referrer.hostname;
      if (referrer.origin === location.origin || ['mishimaryu.com', 'www.mishimaryu.com', 'sinseonghyeon.github.io'].includes(host)) {
        const slug = referrer.pathname.replace(/^\/(?:wave-ewgf-dojo\/)?(?:(?:ko|en|ja)\/)?/, '');
        const app = !slug || slug==='index.html';
        const article = app ? referrer.searchParams.get('page') : slug;
        if (readerPages.includes(article)) source = 'internal:' + article;
        else if (app) source = 'internal:' + (referrer.searchParams.get('view')==='practice' || referrer.searchParams.has('c') ? 'practice' : 'lobby');
        else source = 'internal';
      } else if (/^(?:[\w-]+\.)?google\.(?:com|[a-z]{2}|co\.[a-z]{2}|com\.[a-z]{2})$/.test(host)) source = 'google';
      else if (/(?:^|\.)naver\.com$/.test(host)) source = 'naver';
      else if (/(?:^|\.)(?:youtube\.com|youtu\.be)$/.test(host)) source = 'youtube';
      else if (/(?:^|\.)(?:discord\.com|discord\.gg)$/.test(host)) source = 'discord';
      else if (/(?:^|\.)dcinside\.com$/.test(host)) source = 'dcinside';
      else if (/(?:^|\.)(?:reddit\.com|x\.com|twitter\.com|t\.co|facebook\.com|instagram\.com|tiktok\.com)$/.test(host)) source = 'social';
      else source = 'external';
    } catch { source = 'external'; }
  }
  fetch(backend + '/pageviews', {
    method: 'POST',
    headers: {'Content-Type': 'application/json'},
    body: JSON.stringify({page, source}),
    referrerPolicy: 'no-referrer',
    keepalive: true,
  }).then(response => {
    if (!response.ok) throw new Error('pageviews');
  }).catch(() => {
    try {
      if (localStorage.getItem(key) === day) localStorage.removeItem(key);
    } catch {}
  });
}

if (typeof module !== 'undefined') module.exports = recordPageView;
