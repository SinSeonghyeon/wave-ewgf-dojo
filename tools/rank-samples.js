// The rank atlas's checked-in regional samples (src/pages/rank-atlas/regional.js), read without any network code.
// tools/assemble.js packages the latest season for the player viewer; tools/update-rank-regions.js rewrites the samples.
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const samplesFile = path.resolve(__dirname, '../src/pages/rank-atlas/regional.js');
const regionCount = 6; // Named region_id codes 0–5. Omit unmapped codes.
const sampleSection = /\/\/ BEGIN GENERATED SAMPLES([\s\S]*?)\/\/ END GENERATED SAMPLES/;

function readSamples(source) {
  const block=source.match(sampleSection);
  if (!block) throw new Error('Missing generated rank sample markers');
  return JSON.parse(block[1]);
}

// Package the latest season's six-region aggregate for the viewer, using the atlas's checked-in snapshot.
function latestRankSample(file = samplesFile) {
  const samples=readSamples(fs.readFileSync(file,'utf8'));
  const sample=samples.sort((a,b)=>b.season-a.season || b.date.localeCompare(a.date))[0];
  if (!sample || sample.counts.length!==regionCount) throw new Error('Missing regional rank counts');
  const counts=new Array(sample.counts[0].length).fill(0);
  for (const region of sample.counts) {
    if (!counts.length || region.length!==counts.length || !region.every(n=>Number.isSafeInteger(n) && n>=0))
      throw new Error('Invalid regional rank counts');
    region.forEach((count,index)=>{ counts[index]+=count; });
  }
  if (!counts.some(n=>n>0)) throw new Error('Empty regional rank sample');
  return {season:sample.season,date:sample.date,counts};
}

module.exports = {samplesFile, regionCount, sampleSection, readSamples, latestRankSample};
