// Replay region_id mapping: github.com/chiefeelface/Tekken-8-Data-Tools/blob/main/src/enums.py
// Counts are distinct observed Polaris IDs in one day. Compare against the live API with tools/update-rank-regions.js --dry-run.
(() => {
  const atlas = window.rankAtlasData;
  const regions = ['아시아', '중동', '오세아니아', '아메리카', '유럽', '아프리카'];
  const samples =
// BEGIN GENERATED SAMPLES
[
  {"date": "2025-03-23", "season": 1, "originalAggregateSavedAt": "2026-12-05T14:15:31Z", "windowStartOffsetSeconds": 1, "counts": [
      [4,9,6,12,15,10,25,17,25,50,49,86,85,113,121,290,268,293,371,401,550,685,625,578,537,429,353,238,133,45],
      [2,2,2,7,6,9,8,4,11,14,17,16,21,23,24,65,42,64,75,80,99,144,129,133,121,90,67,43,32,16],
      [1,1,2,4,1,1,1,1,2,5,6,10,14,8,18,42,26,28,47,49,49,73,55,42,65,32,28,18,12,10],
      [8,17,15,27,23,22,43,27,56,79,83,98,122,136,170,317,287,317,363,375,498,628,613,529,499,383,326,226,139,57],
      [16,11,16,16,25,17,35,22,36,66,86,85,117,112,136,279,227,286,300,346,448,573,546,500,435,371,285,173,83,32],
      [0,0,0,0,0,0,0,0,2,1,4,3,1,6,6,7,6,7,12,6,9,19,16,8,15,10,6,2,2,1]
  ]},
  {"date": "2026-03-08", "season": 2, "originalAggregateSavedAt": "2026-12-05T14:15:50Z", "windowStartOffsetSeconds": 1, "counts": [
      [15,17,15,22,24,16,23,27,22,33,27,28,56,26,35,110,74,79,190,145,344,673,661,787,1027,790,613,424,300,293,84,19,1,1,0,0,0,0],
      [4,7,6,3,11,6,6,9,7,5,15,9,12,10,15,18,22,15,58,26,87,169,151,169,256,195,190,146,120,105,36,10,0,0,0,0,0,0],
      [3,2,1,1,3,4,3,4,0,3,5,3,5,1,3,12,13,6,15,16,44,70,79,76,103,101,84,55,50,36,13,5,1,0,0,0,0,0],
      [52,21,45,40,57,44,76,47,42,70,64,51,103,78,58,180,165,133,271,249,431,730,652,810,1007,758,633,414,338,257,98,25,3,0,0,0,0,0],
      [55,22,43,33,49,41,74,35,35,63,41,45,93,65,61,138,128,118,264,222,376,660,600,695,878,719,549,417,302,209,75,31,3,0,0,0,0,0],
      [0,0,0,0,0,0,0,1,0,4,2,1,0,3,3,1,0,6,3,7,9,14,18,10,30,31,25,28,17,8,1,0,0,0,0,0,0,0]
  ]},
  {"date": "2026-11-29", "season": 3, "originalAggregateSavedAt": "2026-12-05T14:16:07Z", "windowStartOffsetSeconds": 1, "counts": [
      [61,26,29,32,26,22,33,27,31,31,24,42,55,49,33,72,55,64,68,81,76,104,121,176,212,341,446,586,676,938,799,714,541,406,290,132,5,0],
      [2,0,1,0,1,1,1,1,2,1,1,6,3,2,5,7,9,10,9,11,17,35,28,44,61,76,89,114,175,238,196,164,134,86,72,36,1,0],
      [4,2,2,4,1,2,4,0,1,7,2,4,3,6,5,5,4,6,10,4,12,7,12,20,26,41,33,57,72,86,71,61,44,26,26,14,0,0],
      [64,25,25,35,20,26,37,39,41,42,47,33,54,48,51,59,84,77,102,100,110,128,125,213,220,326,376,455,521,701,502,445,321,252,167,120,7,0],
      [52,30,19,33,20,28,42,40,35,32,31,36,49,47,42,54,61,67,69,84,72,108,136,162,188,309,336,396,457,689,465,440,359,242,180,121,8,0],
      [0,0,1,0,0,0,1,0,1,1,0,0,2,0,0,2,1,1,1,0,4,2,1,3,1,6,5,24,17,35,21,28,17,12,10,5,0,0]
  ]}
]
// END GENERATED SAMPLES
  ;
  const start = samples[0].windowStartOffsetSeconds;
  const clock = seconds => new Date(seconds * 1000).toISOString().slice(11,19);
  const firstWindow = clock(start) + '–' + clock(start + 699);
  const sampleNote = '일요일 UTC ' + firstWindow + ' 구간부터 3시간마다 700초씩 8회 추출. 지역 코드별로 계정마다 관측된 최고 계급을 집계했습니다. 게임 내 지역은 거주 국가와 다를 수 있습니다.';
  Object.assign(atlas.translations, {
    '아시아': ['Asia', 'アジア'],
    '중동': ['Middle East', '中東'],
    '오세아니아': ['Oceania', 'オセアニア'],
    '아메리카': ['Americas', 'アメリカ'],
    '유럽': ['Europe', 'ヨーロッパ'],
    '아프리카': ['Africa', 'アフリカ'],
    [sampleNote]: [
      'Eight 700-second windows spaced three hours apart with the first covering ' + firstWindow + ' UTC on Sunday. Each account counts once at its highest observed rank within its replay region. In-game region can differ from country of residence.',
      '日曜のUTC ' + firstWindow + ' の区間から3時間おきに700秒ずつ計8回抽出。リプレイの地域コード別に、各アカウントで観測した最高段位を集計。ゲーム内の地域は居住国と異なる場合があります。'
    ]
  });

  for (const sample of samples) {
    for (let regionId = 0; regionId < regions.length; regionId++) {
      const counts = sample.counts[regionId];
      const sampleSize = counts.reduce((sum, count) => sum + count, 0);
      if (!sampleSize) continue;
      let cumulative = 0;
      const rows = counts.map((count, index) => ({ rank: atlas.ranks[index], count })).reverse()
        .map(({rank, count}) => {
          cumulative += count;
          return { ...rank, count, top: 100 * cumulative / sampleSize };
        });
      atlas.series.push({
        id: 't8s' + sample.season + '-region-' + regionId,
        scope: 'region', game: 8, season: sample.season,
        label: '철권 8 시즌 ' + sample.season,
        date: sample.date, region: regions[regionId],
        source: 'Wavu Wank', url: 'https://wank.wavu.wiki/api',
        sampleNote, sampleSize, completeRanks: true, rows
      });
    }
  }
})();
