// 内容数据：蛊虫目录（凡蛊 / 仙蛊 / 合炼配方）
// 修改后请运行 node scripts/validate-content.mjs 校验
globalThis.CONTENT = globalThis.CONTENT || {};

globalThis.CONTENT.gu = {
  moonlight: { name: "月光蛊", rank: 1, type: "凡蛊", school: "月道", icon: "月", power: 10, text: "月华凝刃，适合在青茅山夜战。" },
  ironbone: { name: "铁骨蛊", rank: 1, type: "凡蛊", school: "力道", icon: "骨", power: 14, text: "炼骨淬身，提升近身搏杀的底气。" },
  wine: { name: "酒虫", rank: 2, type: "凡蛊", school: "食道", icon: "酒", power: 12, text: "提纯真元，合炼与续航的关键蛊虫。" },
  wind: { name: "旋风蛊", rank: 2, type: "凡蛊", school: "风道", icon: "风", power: 16, text: "借山风换位，能让月刃变得更快。" },
  jade: { name: "白玉蛊", rank: 2, type: "凡蛊", school: "防御", icon: "玉", power: 15, text: "玉色护体，降低副本探索的损耗。" },
  echo: { name: "回声蛊", rank: 2, type: "凡蛊", school: "音道", icon: "声", power: 13, text: "捕捉石壁中的残念，擅长寻路和侦查。" },
  dream: { name: "梦蝶蛊", rank: 3, type: "凡蛊", school: "梦道", icon: "梦", power: 22, text: "短暂窥见可能性，但会消耗心志。" },
  moonBlade: { name: "月刃蛊", rank: 3, type: "凡蛊", school: "月道·合炼", icon: "刃", power: 28, text: "月光与旋风合炼所得，锋锐而难驭。" },
  drunkQi: { name: "醉元蛊", rank: 3, type: "凡蛊", school: "食道·合炼", icon: "醉", power: 26, text: "酒气化元，越是险境越能撑住一口真元。" },
  jadeBone: { name: "玉骨蛊", rank: 3, type: "凡蛊", school: "力道·防御", icon: "甲", power: 30, text: "白玉入骨，令肉身与空窍互相承托。" },
  shadowNeedle: { name: "影钉蛊", rank: 1, type: "凡蛊", school: "影道", icon: "钉", power: 12, text: "把一缕影子钉在地面，适合侦查、伏击与撤退。" },
  frostThread: { name: "寒丝蛊", rank: 1, type: "凡蛊", school: "冰道", icon: "丝", power: 13, text: "凝住一线寒意，能在危险来临前替主人争取半步。" }
};

globalThis.CONTENT.immortalGu = {
  cicadaRemnant: { name: "春秋蝉残蜕", rank: 6, type: "仙蛊残蜕", school: "宙道", icon: "时", text: "不是完整仙蛊，却仍能在绝境中撬动一次命数。" },
  residualMoon: { name: "残月仙蛊", rank: 6, type: "六转仙蛊", school: "月道", icon: "仙", text: "以残月福地的月华道痕为根，适合经营与杀伐。" },
  fixedTravel: { name: "定仙游", rank: 6, type: "六转仙蛊", school: "宙道", icon: "游", text: "以空间锚点穿梭五域，但必须依靠仙元催动。" },
  humanWill: { name: "人意蛊", rank: 7, type: "七转仙蛊", school: "人道", icon: "人", text: "将众生愿力汇成可用的意志，代价是背负因果。" }
};

globalThis.CONTENT.fusionRecipes = [
  { pair: ["moonlight", "wind"], output: "moonBlade", name: "月刃蛊" },
  { pair: ["wine", "moonlight"], output: "drunkQi", name: "醉元蛊" },
  { pair: ["ironbone", "jade"], output: "jadeBone", name: "玉骨蛊" }
];
