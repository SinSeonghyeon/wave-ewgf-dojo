const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const os = require('node:os');
const {updateRankRegions} = require('../tools/update-rank-regions.js');

const directory = path.join(__dirname, '../src/pages/rank-atlas');
const firstSnapshot = require('./fixtures/rank-atlas-2026-12-05.json');

function firstSnapshotScript() {
  const script = fs.readFileSync(path.join(directory,'regional.js'),'utf8');
  return script.replace(/(\/\/ BEGIN GENERATED SAMPLES)[\s\S]*?(\/\/ END GENERATED SAMPLES)/,
    '$1\n'+JSON.stringify(firstSnapshot)+'\n$2');
}

test('original replay snapshot retains the published totals and upper-rank counts', () => {
  const context = vm.createContext({window:{}});
  vm.runInContext(fs.readFileSync(path.join(directory,'data.js'),'utf8'),context);
  vm.runInContext(firstSnapshotScript(),context);
  const {series}=context.window.rankAtlasData;
  for (const [season,total,fujin,rare] of [[1,20752,11210,null],[2,25082,18938,0],[3,21486,18294,21]]) {
    const regions=series.filter(s=>s.season===season);
    assert.equal(regions.length,6);
    assert.equal(regions.reduce((n,s)=>n+s.sampleSize,0),total);
    for(const [rank,expected] of [['Fujin',fujin],['God of Destruction 7',rare]]) {
      let observed=0;
      for(const region of regions) {
        const index=region.rows.findIndex(row=>row.name===rank);
        if(expected===null) assert.equal(index,-1);
        else assert.ok(index>=0);
        observed+=region.rows.slice(0,index+1).reduce((n,row)=>n+row.count,0);
      }
      if(expected!==null) assert.equal(observed,expected);
    }
  }
});

test('rank updater replaces the generated data only after every season has eligible accounts in all six regions', async t => {
  for (const scenario of ['missing IDs', 'conflicting accounts', 'missing region', 'only first window valid', 'later conflict empties window', 'valid']) {
    await t.test(scenario, async t => {
      const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'dojo-rank-update-'));
      t.after(() => fs.rmSync(temp, {recursive:true, force:true}));
      const output = path.join(temp, 'regional.js');
      const original = firstSnapshotScript();
      fs.writeFileSync(output, original);
      fs.utimesSync(output, 1000000000, 1000000000);
      const initialTime = fs.statSync(output).mtimeMs;
      const requests = [];
      const fetchImpl = async url => {
        const end = Number(new URL(url).searchParams.get('before'));
        const time = new Date(end * 1000);
        const date = time.toISOString().slice(0,10);
        const window = time.getUTCHours() / 3;
        assert.equal(end % 10800, 699, 'inclusive end of the 700-second window');
        requests.push(date);
        const rows = [0,2,4].map(firstRegion => {
          const row = {battle_type:2, battle_at:end};
          for (const [side, region] of [['p1_', firstRegion], ['p2_', firstRegion + 1]]) {
            row[side + 'polaris_id'] = window === 0 ? region + 1 : String(region + 1);
            row[side + 'rank'] = window + 1;
            row[side + 'region_id'] = region;
            if (date === '2026-03-08') {
              if (scenario === 'missing IDs') {
                delete row[side + 'polaris_id'];
                if (window % 2) row[side + 'polaris_id'] = region % 2 ? '  ' : {};
              }
              if (scenario === 'conflicting accounts' && window === 7) row[side + 'region_id'] = (region + 1) % 6;
              if (scenario === 'missing region' && region === 5) row[side + 'region_id'] = 99;
              if (scenario === 'only first window valid' && window > 0) delete row[side + 'polaris_id'];
              if (scenario === 'later conflict empties window') {
                if (window === 0) {
                  row[side + 'polaris_id'] = 77;
                  row[side + 'region_id'] = 0;
                }
                if (window === 7 && region === 1) row[side + 'polaris_id'] = '77';
              }
            }
          }
          return row;
        });
        if (scenario === 'valid') {
          rows[0].battle_at = end - 699;
          for (const outside of [end - 700, end + 1]) {
            rows.push({...rows[0], battle_at:outside, p1_polaris_id:'outside' + outside});
          }
        }
        return {ok:true, json:async () => rows};
      };
      if (scenario !== 'valid') {
        const reason = {
          'missing region': /region IDs 5$/,
          'missing IDs': /region IDs 0, 1, 2, 3, 4, 5$/,
          'conflicting accounts': /region IDs 0, 1, 2, 3, 4, 5$/,
          'only first window valid': /2026-03-08.*UTC 03:00, 06:00, 09:00, 12:00, 15:00, 18:00, 21:00$/,
          'later conflict empties window': /2026-03-08.*UTC 00:00$/
        }[scenario];
        await assert.rejects(updateRankRegions({output,fetchImpl}), reason);
        assert.deepEqual(requests, [...Array(8).fill('2025-03-23'), ...Array(8).fill('2026-03-08')]);
        assert.equal(fs.readFileSync(output,'utf8'),original);
        assert.equal(fs.statSync(output).mtimeMs,initialTime);
      } else {
        const preview = [];
        await updateRankRegions({output,fetchImpl,dryRun:true,report:line => preview.push(line)});
        assert.equal(preview.length,18);
        assert.match(preview[0], /^S1 2025-03-23 Asia: \d+ -> 1 \(-\d+\); rank ID deltas: 0:-4/);
        assert.equal(fs.statSync(output).mtimeMs,initialTime);
        assert.equal(fs.readFileSync(output,'utf8'),original);
        requests.length = 0;
        const published = [];
        await updateRankRegions({output,fetchImpl,report:line => published.push(line)});
        assert.deepEqual(published,preview);
        assert.equal(requests.length,24);
        const result = fs.readFileSync(output,'utf8');
        const generated = /\/\/ BEGIN GENERATED SAMPLES[\s\S]*?\/\/ END GENERATED SAMPLES/;
        assert.notEqual(result,original);
        assert.equal(result.replace(generated,''),original.replace(generated,''));
        const context = vm.createContext({window:{}});
        vm.runInContext(fs.readFileSync(path.join(directory,'data.js'),'utf8'),context);
        vm.runInContext(result,context);
        const {series} = context.window.rankAtlasData;
        assert.equal(series.length,18);
        for (const sample of series) {
          assert.equal(sample.sampleSize,1);
          assert.equal(sample.rows.find(row=>row.name==='Cavalry').count,1,'highest observed rank for the same account');
        }
      }
      assert.deepEqual(fs.readdirSync(temp),['regional.js']);
    });
  }
});

function atlasData() {
  const context = vm.createContext({window: {}});
  for (const file of ['data.js', 'regional.js']) {
    vm.runInContext(fs.readFileSync(path.join(directory, file), 'utf8'), context, {filename: file});
  }
  return context.window.rankAtlasData;
}

test('the assembled viewer uses the current atlas season for individual shares and cumulative percentiles', () => {
  const {series,ranks}=atlasData();
  const season=Math.max(...series.map(s=>s.season));
  const samples=series.filter(s=>s.game===8 && s.season===season && s.scope==='region');
  const total=samples.reduce((sum,s)=>sum+s.sampleSize,0);
  const source=require('../tools/assemble').assemble();
  const sample=source.match(/const sample=(\{"season":\d+,"date":"[\d-]+","counts":\[[\d,]+\]\});/)[1];
  const common=fs.readFileSync(path.join(directory,'distribution.js'),'utf8').replace(/\r\n/g,'\n');
  const viewer=fs.readFileSync(path.join(directory,'../../js/35-player-labels.js'),'utf8')
    .replace(/\r\n/g,'\n').replace('/*@@CURRENT_RANK_SAMPLE@@*/null',sample);
  assert.ok(source.includes(common.trim()) && source.includes(viewer.trim()));
  const actual=vm.runInNewContext(common+viewer+'\nviewerRankDistribution()');
  assert.equal(actual.season,season);
  assert.equal(actual.date,samples[0].date);
  assert.equal(actual.total,total);
  assert.equal(actual.rows.length,ranks.length);
  let atOrAbove=total;
  actual.rows.forEach((row,index)=>{
    const count=samples.reduce((sum,s)=>sum+s.rows.find(r=>r.name===ranks[index].name).count,0);
    assert.equal(row.code,index);
    assert.equal(row.count,count);
    assert.equal(row.share,100*count/total);
    assert.equal(row.top,100*atOrAbove/total);
    atOrAbove-=count;
  });
});

test('regional rank counts account for the full sample, with percentages ordered strongest first', () => {
  const {series} = atlasData();
  assert.equal(new Set(series.map(s => s.id)).size, series.length);
  const regional = series.filter(s => s.scope === 'region' && s.game === 8);
  assert.ok(regional.length);
  for (const s of regional) {
    assert.match(s.date, /^\d{4}-\d{2}(?:-\d{2})?$/, s.id);
    assert.ok(s.id && s.region && s.game && s.season && s.source && s.rows.length, s.id);
    assert.equal(new URL(s.url).protocol, 'https:', s.id);
    assert.ok(s.sampleSize == null || Number.isSafeInteger(s.sampleSize) && s.sampleSize > 0, s.id);
    assert.equal(new Set(s.rows.map(row => row.name)).size, s.rows.length, s.id);
    let players = 0;
    for (const {name, top, count} of s.rows) {
      assert.ok(name && Number.isInteger(count) && count >= 0, s.id + ' ' + name);
      players += count;
      assert.ok(Math.abs(players - s.sampleSize * top / 100) < 1e-7, s.id + ' ' + name);
    }
    assert.equal(players, s.sampleSize, s.id);
  }
  for (const season of [1, 2, 3]) {
    const samples = regional.filter(s => s.season === season);
    assert.equal(new Set(samples.map(s => s.region)).size, 6);
    assert.ok(samples.every(s => s.rows.length === (season === 1 ? 30 : 38)));
    assert.equal(new Set(samples.map(s => s.date)).size, 1);
  }
});

test('atlas dataset labels and coverage descriptions have English and Japanese alternatives', () => {
  const {series, translations} = atlasData();
  for (const s of series) {
    for (const label of [s.region, s.source, s.label, s.sampleNote]) {
      if (!/[가-힣]/.test(label)) continue;
      const pair = translations[label];
      assert.ok(Array.isArray(pair) && pair.length === 2 && pair.every(t => typeof t === 'string' && t.trim()), label);
    }
  }
});

test('Tekken 7 Season 4 uses the March 22 PC snapshot and preserves the earlier ladders', () => {
  const context = vm.createContext({window: {}});
  vm.runInContext(fs.readFileSync(path.join(directory, 'seven-data.js'), 'utf8'), context);
  const {ranks, samples} = context.window.rankAtlasSeven;
  assert.deepEqual(Array.from(samples, s => s.season).sort(), [1, 2, 3, 4]);
  const s4 = samples.find(s => s.season === 4);
  assert.equal(s4.date, '2021-03-22');
  // Sum Olbaze's Average!I2:I35 at full precision, strongest first, then round.
  const expected = [0.09,0.79,1.23,1.71,2.30,3.16,3.97,5.13,6.72,9.34,
    10.91,12.81,15.34,19.40,22.56,26.23,30.46,35.77,39.85,44.44,
    48.42,53.17,55.34,59.29,62.06,67.41,70.32,75.70,78.63,84.62,
    88.18,92.83,95.12,100];
  assert.deepEqual(Array.from(s4.rows, row => Number(row.hi.toFixed(2))), expected);
  const names = Array.from(s4.rows, row => row.name);
  assert.equal(new Set(names).size, 34);
  assert.equal(names[0], 'Tekken God Omega');
  assert.equal(names.at(-1), 'Initiate');
  assert.equal(names[expected.findIndex(top => top >= 50)], 'Vanquisher');
  for (const previous of samples.filter(s => s.season < 4)) {
    assert.ok(previous.rows.every(row => row.name !== 'Tekken God Omega'), 'Omega first appears in S4');
  }
  const firstSeason = samples.find(s => s.season === 1);
  assert.equal(firstSeason.sampleSize,54269);
  const pooled=firstSeason.rows.at(-1);
  assert.equal(pooled.count,10602,'pooled Dan observations from the PC chart');
  assert.equal(pooled.hi,100);
  assert.deepEqual(Array.from(ranks.slice(pooled.level, pooled.lastLevel+1)), ['1st Dan', '2nd Dan', '3rd Dan']);
  assert.equal(firstSeason.rows.filter(row=>row.level<=pooled.lastLevel).length,1,'one measured bucket for the three badge images');
  for (const sample of samples) {
    let cumulative=0;
    for (const [i,row] of sample.rows.entries()) {
      const bucket=(sample.rankCounts || sample.rankShares)[i];
      const expectedShare=sample.rankCounts ? 100*bucket[1]/sample.sampleSize : bucket[1];
      assert.equal(row.level,bucket[0]);
      assert.equal(row.share,expectedShare);
      cumulative+=expectedShare;
      assert.ok(Math.abs(row.hi-cumulative)<1e-10, 'cutoff uses the original shares at full precision');
    }
    assert.equal(sample.rows.at(-1).hi,100,'the weakest bucket reaches the exact slider endpoint');
  }
  assert.equal(firstSeason.rows.find(r=>r.hi>=53.2).name,'Brawler');
  assert.equal(firstSeason.rows.find(r=>r.hi>=53.49).name,'Grand Master');
  assert.equal(s4.rows.find(r=>r.hi>=53.17).name,'Usurper','display rounding must not move the true boundary');
});
