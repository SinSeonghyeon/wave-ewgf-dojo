// Buckets are ordered strongest first: [ladder index, observed count or share (%), tier color, optional pooled end index].
// S1: printed PC counts, https://i.redd.it/scffdne40yjz.png. The final count covers 1st through 3rd Dan.
// S2–S4: Olbaze, Average!C2:C34, E2:E34, I2:I35, using the stored ODS cell values multiplied by 100.
// The PC workbook was linked from https://www.reddit.com/r/Tekken/comments/mld22g/.
window.rankAtlasSeven = {
  ranks: ["1st Dan", "2nd Dan", "3rd Dan", "Initiate", "Mentor", "Expert", "Grand Master", "Brawler", "Marauder", "Fighter", "Vanguard", "Warrior", "Vindicator", "Juggernaut", "Usurper", "Vanquisher", "Destroyer", "Savior", "Overlord", "Genbu", "Byakko", "Seiryu", "Suzaku", "Mighty Ruler", "Revered Ruler", "Divine Ruler", "Eternal Ruler", "Fujin", "Raijin", "Yaksa", "Ryujin", "Emperor", "Tekken King", "Tekken God", "True Tekken God", "Tekken God Prime", "Tekken God Omega"],
  samples: [
    {season: 1, date: "2017-08", rankCounts: [
      [26, 4, "#f06aab"],
      [25, 14, "#ee4f9f"],
      [24, 27, "#ec559f"],
      [23, 27, "#f573b3"],
      [22, 60, "#ef3b66"],
      [21, 81, "#ef3b66"],
      [20, 100, "#e62f3c"],
      [19, 186, "#ee3a2c"],
      [18, 302, "#eb4e1b"],
      [17, 440, "#ef5a2a"],
      [16, 690, "#f1641f"],
      [15, 1140, "#f3841d"],
      [14, 1269, "#f5bf1a"],
      [13, 1616, "#e6d716"],
      [12, 2086, "#f0cf18"],
      [11, 2747, "#d8dd16"],
      [10, 3637, "#9ccf2e"],
      [9, 4603, "#3fc24f"],
      [8, 4742, "#2cbf8a"],
      [7, 5256, "#7ac72f"],
      [6, 5180, "#19c3c3"],
      [5, 3731, "#2ec9c9"],
      [4, 2889, "#45dddd"],
      [3, 2840, "#6ae8e8"],
      [0, 10602, "#6b7280", 2]
    ]},
    {season: 2, date: "2019-07", rankShares: [
      [35, 0.431100042378961, "#fde047"],
      [34, 0.180062611021153, "#f7cf17"],
      [33, 0.218175581368999, "#f5b51e"],
      [32, 0.257135506613463, "#7c3aed"],
      [31, 0.413313989549966, "#8b35d6"],
      [30, 0.408232260170254, "#1f6fe0"],
      [29, 0.627593578394518, "#43a6f4"],
      [28, 0.830862753583026, "#43a6f4"],
      [27, 1.39950827117288, "#5bc0f8"],
      [26, 0.808841926270938, "#f06aab"],
      [25, 1.03989122206854, "#ee4f9f"],
      [24, 1.33327639825729, "#ec559f"],
      [23, 2.21292375388556, "#f573b3"],
      [22, 1.63360660459831, "#ef3b66"],
      [21, 2.0370959173475, "#ef3b66"],
      [20, 2.48394932080357, "#e62f3c"],
      [19, 3.47488654984754, "#ee3a2c"],
      [18, 2.76717103823289, "#eb4e1b"],
      [17, 3.38307663905407, "#ef5a2a"],
      [16, 3.56686585162034, "#f1641f"],
      [15, 4.8671110089095, "#f3841d"],
      [14, 2.80736674766742, "#f5bf1a"],
      [13, 4.32466988188852, "#e6d716"],
      [12, 4.17866888555205, "#f0cf18"],
      [11, 7.1084701590347, "#d8dd16"],
      [10, 4.97549376686925, "#9ccf2e"],
      [9, 7.6525587497046, "#3fc24f"],
      [8, 4.96794283055826, "#2cbf8a"],
      [7, 7.41551359734576, "#7ac72f"],
      [6, 6.20580791850515, "#19c3c3"],
      [5, 5.62547442334196, "#2ec9c9"],
      [4, 3.83950063284193, "#45dddd"],
      [3, 6.52385158154117, "#6ae8e8"]
    ]},
    {season: 3, date: "2020-03", rankShares: [
      [35, 0.839668920189971, "#fde047"],
      [34, 0.339819655701771, "#f7cf17"],
      [33, 0.376645926760201, "#f5b51e"],
      [32, 0.428591926993027, "#7c3aed"],
      [31, 0.693411737978239, "#8b35d6"],
      [30, 0.688471628446011, "#1f6fe0"],
      [29, 0.99999792955411, "#43a6f4"],
      [28, 1.30598531997456, "#43a6f4"],
      [27, 2.06406758273833, "#5bc0f8"],
      [26, 1.14790181494325, "#f06aab"],
      [25, 1.42634435221431, "#ee4f9f"],
      [24, 1.809726791973, "#ec559f"],
      [23, 3.04714937965178, "#f573b3"],
      [22, 2.21182176783862, "#ef3b66"],
      [21, 2.70553332048375, "#ef3b66"],
      [20, 3.20253827948369, "#e62f3c"],
      [19, 4.39594898223899, "#ee3a2c"],
      [18, 3.4076276752156, "#eb4e1b"],
      [17, 4.06980938484858, "#ef5a2a"],
      [16, 3.93178045616406, "#f1641f"],
      [15, 5.03417575009826, "#f3841d"],
      [14, 2.63244128409958, "#f5bf1a"],
      [13, 4.38561966230797, "#e6d716"],
      [12, 3.705381549749, "#f0cf18"],
      [11, 6.57607558547167, "#d8dd16"],
      [10, 3.81038732036374, "#9ccf2e"],
      [9, 6.75139748435659, "#3fc24f"],
      [8, 3.74370482369599, "#2cbf8a"],
      [7, 6.61555516509809, "#7ac72f"],
      [6, 4.54609837196096, "#19c3c3"],
      [5, 4.37723644613206, "#2ec9c9"],
      [4, 2.84406596779054, "#45dddd"],
      [3, 5.88501775548371, "#6ae8e8"]
    ]},
    {season: 4, date: "2021-03-22", published: "2021-04-06", rankShares: [
      [36, 0.0948860329834205, "#8b35d6"],
      [35, 0.690146678926907, "#fde047"],
      [34, 0.449825570998424, "#f7cf17"],
      [33, 0.479424166653072, "#f5b51e"],
      [32, 0.586125276914274, "#7c3aed"],
      [31, 0.862135226516881, "#8b35d6"],
      [30, 0.811464379634849, "#1f6fe0"],
      [29, 1.15629410925752, "#43a6f4"],
      [28, 1.59223391933154, "#43a6f4"],
      [27, 2.61758773917036, "#5bc0f8"],
      [26, 1.56762932541287, "#f06aab"],
      [25, 1.9024710515636, "#ee4f9f"],
      [24, 2.52550321935589, "#ec559f"],
      [23, 4.06219409498983, "#f573b3"],
      [22, 3.15718353649584, "#ef3b66"],
      [21, 3.67339278910654, "#ef3b66"],
      [20, 4.22924084295257, "#e62f3c"],
      [19, 5.31030578987458, "#ee3a2c"],
      [18, 4.07797336876756, "#eb4e1b"],
      [17, 4.59130278575495, "#ef5a2a"],
      [16, 3.98248352208787, "#f1641f"],
      [15, 4.7452839469161, "#f3841d"],
      [14, 2.17036067314024, "#f5bf1a"],
      [13, 3.95336404655486, "#e6d716"],
      [12, 2.77362625297459, "#f0cf18"],
      [11, 5.3491099269512, "#d8dd16"],
      [10, 2.91160607777209, "#9ccf2e"],
      [9, 5.37498045918777, "#3fc24f"],
      [8, 2.93027837051312, "#2cbf8a"],
      [7, 5.98914793555172, "#7ac72f"],
      [6, 3.55822623687827, "#19c3c3"],
      [5, 4.65599308188864, "#2ec9c9"],
      [4, 2.28384225730313, "#45dddd"],
      [3, 4.88437730761895, "#6ae8e8"]
    ]}
  ]
};

// Calculate rank intervals and cumulative thresholds from the same observations as the histogram.
for (const sample of window.rankAtlasSeven.samples) {
  const buckets = sample.rankCounts || sample.rankShares;
  if (sample.rankCounts) sample.sampleSize = buckets.reduce((sum, [, count]) => sum + count, 0);
  const percent = value => sample.rankCounts ? 100 * value / sample.sampleSize : value;
  let cumulative = 0;
  sample.rows = buckets.map(([level, value, color, lastLevel], i) => {
    cumulative += value;
    const count = sample.rankCounts ? value : undefined;
    const share = percent(value);
    // The last bucket covers the remainder of the population, including floating-point residue.
    const hi = i === buckets.length - 1 ? 100 : percent(cumulative);
    const name = lastLevel === undefined ? window.rankAtlasSeven.ranks[level] : "1st–3rd Dan";
    return {level, lastLevel, name, color, count, share, hi};
  });
}
