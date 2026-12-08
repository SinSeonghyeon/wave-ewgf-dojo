const sidestep = require('./sidestep');
const atlasCopy = require('../rank-atlas/copy.json');

module.exports = function dataPages(lang, ui) {
  const languageIndex = ['ko', 'en', 'ja'].indexOf(lang);
  const title = atlasCopy.title[languageIndex];
  const description = atlasCopy.description[languageIndex];
  const atlas = {
    slug: 'data/rank-atlas/', title, description, lead: atlasCopy.lead[languageIndex], updated: '2026-12-06',
    body: `<iframe class="rank-atlas-frame" src="../../../rank-atlas/${lang}.html" title="${title}" height="520"></iframe>`
  };
  const studies=[sidestep(lang),atlas];
  // The player-record card below is not a page with its own date. The list counts as updated on the day it was added.
  const lookupCardAdded='2026-12-06';
  const index={
    slug:'data/', title:ui.data, description:ui.dataLead, lead:ui.dataLead,
    updated:[...studies.map(p=>p.updated),lookupCardAdded].sort().at(-1),
    body:`<ul class="cards data-index">${studies.map(p=>`<li><a href="@${p.slug}"><span class="card-name">${p.title}<span aria-hidden="true">→</span></span><p>${p.description}</p></a></li>`).join('')}
      <li><a href="../#playerViewer" data-lookup><span class="card-name">${ui.lookupTitle}<span aria-hidden="true">→</span></span><p>${ui.lookupLead}</p></a></li></ul>`,
  };
  return [index,...studies];
};
