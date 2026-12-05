/* ---------- backend: ranking (cumulative, no reset — 2026-09-14 user decision), visit counter, shoutbox (Cloudflare Worker in worker/; see worker/README.md) ---------- */
function configuredBoardURL(){
  const BOARD_URL = 'https://mishima-dojo-board.mishima-dojo.workers.dev'; // Cloudflare Worker in worker/ (no trailing slash). Empty → all backend UI hidden.
  return BOARD_URL;
}
const BOARD_URL = configuredBoardURL();
const LOOPBACK_HOSTS = ['localhost', '127.0.0.1', '[::1]'];
// preview.cmd uses a loopback host and the production Worker URL. An explicitly local Worker still supplies real test data.
const PREVIEW_STATS = !REPLAY && BOARD_URL && typeof location!=='undefined' && /^https?:$/.test(location.protocol) &&
  LOOPBACK_HOSTS.includes(location.hostname) && !LOOPBACK_HOSTS.includes(new URL(BOARD_URL, location.href).hostname) ? {
    visits: {today:128, total:28416},
    pages: [
      ['practice',1165,96], ['guide/ewgf/',859,74], ['guide/backdash/',610,58],
      ['guide/wave-dash/',403,32], ['guide/wsc/',251,19],
    ].map(([page, views, today]) => ({page, views, average:views/7, today})),
  } : null;
