// In-game rank ID order, shared by replay counts and the English badge sprite.
window.rankAtlasData = {
  ranks: [
    {"name":"Beginner","ko":"비기너","ja":"入門生"},
    {"name":"1st Dan","ko":"1단","ja":"初段"},
    {"name":"2nd Dan","ko":"2단","ja":"二段"},
    {"name":"Fighter","ko":"파이터","ja":"勇士"},
    {"name":"Strategist","ko":"스트래티지스트","ja":"策士"},
    {"name":"Combatant","ko":"컴배턴트","ja":"闘士"},
    {"name":"Brawler","ko":"브롤러","ja":"餓狼"},
    {"name":"Ranger","ko":"레인저","ja":"荒鷲"},
    {"name":"Cavalry","ko":"캐벌리","ja":"猛象"},
    {"name":"Warrior","ko":"워리어","ja":"剛拳"},
    {"name":"Assailant","ko":"어세일런트","ja":"邪拳"},
    {"name":"Dominator","ko":"도미네이터","ja":"戒拳"},
    {"name":"Vanquisher","ko":"뱅퀴셔","ja":"修羅"},
    {"name":"Destroyer","ko":"디스트로이어","ja":"羅刹"},
    {"name":"Eliminator","ko":"엘리미네이터","ja":"羅傑"},
    {"name":"Garyu","ko":"가류","ja":"臥龍"},
    {"name":"Shinryu","ko":"신류","ja":"真龍"},
    {"name":"Tenryu","ko":"텐류","ja":"天龍"},
    {"name":"Mighty Ruler","ko":"마이티 룰러","ja":"拳帝"},
    {"name":"Flame Ruler","ko":"플레임 룰러","ja":"炎帝"},
    {"name":"Battle Ruler","ko":"배틀 룰러","ja":"戦帝"},
    {"name":"Fujin","ko":"풍신","ja":"風神"},
    {"name":"Raijin","ko":"뇌신","ja":"雷神"},
    {"name":"Kishin","ko":"귀신","ja":"鬼神"},
    {"name":"Bushin","ko":"무신","ja":"武神"},
    {"name":"Tekken King","ko":"철권왕","ja":"鉄拳王"},
    {"name":"Tekken Emperor","ko":"철권황제","ja":"鉄拳覇皇"},
    {"name":"Tekken God","ko":"철권신","ja":"鉄拳神"},
    {"name":"Tekken God Supreme","ko":"철권신 슈프림","ja":"鉄拳神極"},
    {"name":"God of Destruction","ko":"파괴신","ja":"破壊神"},
    {"name":"God of Destruction 1","ko":"파괴신 1","ja":"破壊神 壱"},
    {"name":"God of Destruction 2","ko":"파괴신 2","ja":"破壊神 弐"},
    {"name":"God of Destruction 3","ko":"파괴신 3","ja":"破壊神 参"},
    {"name":"God of Destruction 4","ko":"파괴신 4","ja":"破壊神 肆"},
    {"name":"God of Destruction 5","ko":"파괴신 5","ja":"破壊神 伍"},
    {"name":"God of Destruction 6","ko":"파괴신 6","ja":"破壊神 陸"},
    {"name":"God of Destruction 7","ko":"파괴신 7","ja":"破壊神 漆"},
    {"name":"God of Destruction Ouroboros","ko":"파괴신 우로보로스","ja":"破壊神∞"}
  ],
  series: [],
  // Dated external reference values. The chart computes its own shares from the season samples.
  referenceCutoffs: [
    {game:8, season:3, rank:'Fujin', source:'TekkenHistory (ewgf.gg)', date:'2026-11-30', percent:70.45},
    {game:7, season:4, rank:'Fujin', source:'TekkenHistory', date:'2021-09', percent:9.34}
  ],
  translations: {
    "철권 8 시즌 1": ["Tekken 8 S1","鉄拳8 シーズン1"],
    "철권 8 시즌 2": ["Tekken 8 S2","鉄拳8 シーズン2"],
    "철권 8 시즌 3": ["Tekken 8 S3","鉄拳8 シーズン3"]
  }
};
