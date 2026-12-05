const sidestep = require('./sidestep');

module.exports = function dataPages(lang, ui) {
  const studies=[sidestep(lang)];
  const index={
    slug:'data/', title:ui.data, description:ui.dataLead, lead:ui.dataLead,
    updated:studies.map(p=>p.updated).sort().at(-1),
    body:`<ul class="cards data-index">${studies.map(p=>`<li><a href="@${p.slug}"><span class="card-name">${p.title}<span aria-hidden="true">→</span></span><p>${p.description}</p></a></li>`).join('')}</ul>`,
  };
  return [index,...studies];
};
