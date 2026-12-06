// Run manually with Node 22+: node tools/update-rank-regions.js
// Wavu Wank documents /api/replays as an inclusive endpoint with a 700-second lookback.
// Keep one request in flight, and write the aggregate only after all three samples pass.
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {setTimeout: delay} = require('node:timers/promises');

const defaultOutput = path.resolve(__dirname, '../src/pages/rank-atlas/regional.js');
const dates = ['2025-03-23', '2026-03-08', '2026-11-29'];
const regionCount = 6; // Named region_id codes 0–5. Omit unmapped codes.
const interval = 700;

async function replays(end, fetchImpl) {
  const url = 'https://wank.wavu.wiki/api/replays?before=' + end;
  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      const response = await fetchImpl(url, {
        headers: {'User-Agent': 'MishimaDojoRankAtlas/1.0'},
        signal: AbortSignal.timeout(30000)
      });
      if (!response.ok) throw new Error(url + ' returned HTTP ' + response.status);
      const rows = await response.json();
      return rows.filter(row => row.battle_type === 2 && end - interval < row.battle_at && row.battle_at <= end);
    } catch (error) {
      if (attempt === 3) throw error;
      await delay(2000 * attempt);
    }
  }
}

async function sampleDay(date, season, fetchImpl) {
  const accounts = new Map();
  const conflicts = new Set();
  const size = season === 1 ? 30 : 38;
  const windows = new Map();
  const dayStart = Date.parse(date + 'T00:00:00Z') / 1000;
  for (let hour = 0; hour < 24; hour += 3) {
    const rows = await replays(dayStart + hour * 3600 + interval - 1, fetchImpl);
    const eligibleIds = new Set();
    windows.set(hour, eligibleIds);
    for (const row of rows) {
      for (const side of ['p1_', 'p2_']) {
        const rawId = row[side + 'polaris_id'];
        const region = row[side + 'region_id'];
        const rank = row[side + 'rank'];
        if (typeof rawId !== 'string' && !(Number.isSafeInteger(rawId) && rawId > 0)) continue;
        const id = String(rawId).trim();
        if (!id || !Number.isInteger(region) || !Number.isInteger(rank)) continue;
        if (region >= 0 && region < regionCount && rank >= 0 && rank < size) eligibleIds.add(id);
        const previous = accounts.get(id);
        if (previous && previous.region !== region) conflicts.add(id);
        if (!previous || previous.rank < rank) accounts.set(id, {region, rank});
      }
    }
  }
  const counts = Array.from({length: regionCount}, () => Array(size).fill(0));
  for (const [id, {region, rank}] of accounts) {
    if (conflicts.has(id) || !counts[region]) continue;
    if (rank < 0 || rank >= size) throw new Error('Unknown rank ' + rank + ' for ' + date);
    counts[region][rank]++;
  }
  const totals = counts.map(region => region.reduce((sum, count) => sum + count, 0));
  const missing = totals.flatMap((total, region) => total === 0 ? [region] : []);
  // A later replay can disqualify an account that was a window's only eligible ID.
  const emptyHours = [];
  for (const [hour, ids] of windows) {
    if (!Array.from(ids).some(id => !conflicts.has(id))) emptyHours.push(String(hour).padStart(2, '0') + ':00');
  }
  const gaps = [];
  if (emptyHours.length) gaps.push('UTC ' + emptyHours.join(', '));
  if (missing.length) gaps.push('region IDs ' + missing.join(', '));
  if (gaps.length) throw new Error(`Season ${season} (${date}): no eligible accounts for ${gaps.join(' / ')}`);
  return {date, season, collectedAt: new Date().toISOString(), windowStartOffsetSeconds: 0, counts};
}

function signed(value) {
  return value > 0 ? '+' + value : String(value);
}

async function updateRankRegions({output = defaultOutput, fetchImpl = fetch, dryRun = false, report = console.log} = {}) {
  const samples = [];
  for (const [index, date] of dates.entries()) samples.push(await sampleDay(date, index + 1, fetchImpl));
  const original = fs.readFileSync(output, 'utf8');
  const section = /\/\/ BEGIN GENERATED SAMPLES([\s\S]*?)\/\/ END GENERATED SAMPLES/;
  const block = original.match(section);
  if (!block) throw new Error('Missing generated sample markers in ' + output);
  const stored = JSON.parse(block[1]);
  const regions = ['Asia', 'Middle East', 'Oceania', 'Americas', 'Europe', 'Africa'];
  for (const sample of samples) {
    const previous = stored.find(item => item.date === sample.date && item.season === sample.season);
    for (const [region, counts] of sample.counts.entries()) {
      const old = previous?.counts[region];
      if (old?.length !== counts.length || !old.every(n => Number.isSafeInteger(n) && n >= 0)) {
        throw new Error(`Invalid stored counts for S${sample.season} ${regions[region]}`);
      }
      const before = old.reduce((sum, n) => sum + n, 0);
      const after = counts.reduce((sum, n) => sum + n, 0);
      const ranks = counts.flatMap((n, rank) => n === old[rank] ? [] : [`${rank}:${signed(n - old[rank])}`]);
      report(`S${sample.season} ${sample.date} ${regions[region]}: ${before} -> ${after} (${signed(after - before)}); rank ID deltas: ${ranks.join(', ') || 'none'}`);
    }
  }
  if (dryRun) return;
  const generated = samples.map(sample => '  ' + JSON.stringify(sample)).join(',\n');
  const replacement = '// BEGIN GENERATED SAMPLES\n[\n' + generated + '\n]\n// END GENERATED SAMPLES';
  const temporary = output + '.' + process.pid + '.tmp';
  try {
    fs.writeFileSync(temporary, original.replace(section, replacement), {flag: 'wx'});
    fs.renameSync(temporary, output);
  } finally {
    fs.rmSync(temporary, {force: true});
  }
}

if (require.main === module) {
  const args = process.argv.slice(2);
  if (args.some(arg => arg !== '--dry-run')) throw new Error('Usage: node tools/update-rank-regions.js [--dry-run]');
  updateRankRegions({dryRun: args.includes('--dry-run')}).catch(error => { console.error(error); process.exitCode = 1; });
}
module.exports = {updateRankRegions};
