const recordPageView = require('./pageviews-client');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const backend = readFileSync(join(__dirname, '../js/26-backend-config.js'), 'utf8').match(/const BOARD_URL = '([^']*)';/)[1];

module.exports = pages => {
  if (!backend) return;
  const readerPages = JSON.stringify(pages.map(page=>page.slug));
  for (const page of pages) {
    const slug = JSON.stringify(page.slug);
    page.body += `\n<script data-pageviews>
if (/^(?:www\\.)?mishimaryu\\.com$|^sinseonghyeon\\.github\\.io$/.test(location.hostname)) {
  (${recordPageView})(${JSON.stringify(backend)}, ${slug}, '', ${readerPages});
}
</script>\n`;
  }
};
