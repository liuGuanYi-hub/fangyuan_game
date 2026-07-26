const SAVE_KEY = "qingmao_mud_save_v1";
const $ = (selector) => document.querySelector(selector);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const escapeHtml = (value) => String(value).replace(/[&<>'"]/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
}[char]));
const result = (text, tone = "") => ({ text, tone });

const RANK_NAMES = ["", "一转", "二转", "三转", "四转", "五转", "六转", "七转", "八转", "九转"];
const STAGE_NAMES = ["初阶", "中阶", "高阶", "巅峰"];
const RANK_ORBS = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

const GU_CATALOG = {
  moonlight: { name: "月光蛊", rank: 1, type: "凡蛊", school: "月道", icon: "月", power: 10, text: "月华凝刃，适合在青茅山夜战。" },
  ironbone: { name: "铁骨蛊", rank: 1, type: "凡蛊", school: "力道", icon: "骨", power: 14, text: "炼骨淬身，提升近身搏杀的底气。" },
  wine: { name: "酒虫", rank: 2, type: "凡蛊", school: "食道", icon: "酒", power: 12, text: "提纯真元，合炼与续航的关键蛊虫。" },
  wind: { name: "旋风蛊", rank: 2, type: "凡蛊", school: "风道", icon: "风", power: 16, text: "借山风换位，能让月刃变得更快。" },
  jade: { name: "白玉蛊", rank: 2, type: "凡蛊", school: "防御", icon: "玉", power: 15, text: "玉色护体，降低副本探索的损耗。" },
  echo: { name: "回声蛊", rank: 2, type: "凡蛊", school: "音道", icon: "声", power: 13, text: "捕捉石壁中的残念，擅长寻路和侦查。" },
  dream: { name: "梦蝶蛊", rank: 3, type: "凡蛊", school: "梦道", icon: "梦", power: 22, text: "短暂窥见可能性，但会消耗心志。" },
  moonBlade: { name: "月刃蛊", rank: 3, type: "凡蛊", school: "月道·合炼", icon: "刃", power: 28, text: "月光与旋风合炼所得，锋锐而难驭。" },
  drunkQi: { name: "醉元蛊", rank: 3, type: "凡蛊", school: "食道·合炼", icon: "醉", power: 26, text: "酒气化元，越是险境越能撑住一口真元。" },
  jadeBone: { name: "玉骨蛊", rank: 3, type: "凡蛊", school: "力道·防御", icon: "甲", power: 30, text: "白玉入骨，令肉身与空窍互相承托。" }
};

const IMMORTAL_CATALOG = {
  cicadaRemnant: { name: "春秋蝉残蜕", rank: 6, type: "仙蛊残蜕", school: "宙道", icon: "时", text: "不是完整仙蛊，却仍能在绝境中撬动一次命数。" },
  residualMoon: { name: "残月仙蛊", rank: 6, type: "六转仙蛊", school: "月道", icon: "仙", text: "以残月福地的月华道痕为根，适合经营与杀伐。" },
  humanWill: { name: "人意蛊", rank: 7, type: "七转仙蛊", school: "人道", icon: "人", text: "将众生愿力汇成可用的意志，代价是背负因果。" }
};

const GEAR_CATALOG = {
  boneKnife: { name: "竹纹骨刃", slot: "兵刃", rank: 1, power: 9, text: "矛竹与兽骨磨成，适合一转蛊师。" },
  moonRobe: { name: "青茅学徒袍", slot: "护具", rank: 1, power: 6, text: "能挡山雨，也能遮住一部分真元波动。" },
  jadeRing: { name: "残玉指环", slot: "饰物", rank: 1, power: 3, text: "玉中留有一缕不明道痕，偶尔替你稳住心神。" },
  windBoots: { name: "踏风短靴", slot: "护具", rank: 2, power: 14, text: "从青茅秘窟带出的轻身蛊器。" },
  landBell: { name: "福地听泉铃", slot: "饰物", rank: 3, power: 20, text: "能够听见地灵在资源潮汐中的呼吸。" },
  blackMantle: { name: "影鸦黑氅", slot: "护具", rank: 3, power: 21, text: "遮蔽气息，却会让魔意更容易滋长。" }
};

const MOVE_CATALOG = {
  moonSlash: { name: "月刃连斩", rank: 1, cost: 8, power: 18, school: "月道", text: "以月光蛊凝出三道交错月刃。", condition: () => true },
  wineReturn: { name: "酒气回元", rank: 2, cost: 10, power: 8, school: "食道", text: "借酒虫提炼真元，同时回复少量气血。", condition: (s) => s.guIds.includes("wine") || s.guIds.includes("drunkQi") },
  residualGuard: { name: "残月护心", rank: 3, cost: 14, power: 28, school: "月道·福地", text: "调动福地月华，下一场战斗获得额外护持。", condition: (s) => Boolean(s.blessedLand) },
  myriadShadow: { name: "万我初形", rank: 5, cost: 18, power: 42, school: "人道·魂道", text: "以意志化出数道虚影，令敌手难辨真假。", condition: (s) => s.stats.rank >= 5 || s.flags.shadowOath },
  refineWorld: { name: "炼道归真", rank: 9, cost: 30, power: 70, school: "炼道", text: "把手中蛊群视作一方天地，暂时重排其关系。", condition: (s) => s.stats.rank >= 9 }
};

const FUSION_RECIPES = [
  { pair: ["moonlight", "wind"], output: "moonBlade", name: "月刃蛊" },
  { pair: ["wine", "moonlight"], output: "drunkQi", name: "醉元蛊" },
  { pair: ["ironbone", "jade"], output: "jadeBone", name: "玉骨蛊" }
];

const ACHIEVEMENTS = [
  { id: "firstStep", name: "第一步", text: "从开窍大典前夜走出第一步。", test: (s) => s.flags.opened },
  { id: "aperture", name: "空窍初鸣", text: "完成开窍，真正踏入蛊师之路。", test: (s) => s.flags.awakened },
  { id: "unorthodox", name: "不拘一格", text: "同时掌握三种不同流派的蛊虫。", test: (s) => new Set(s.guIds.map((id) => getGu(id).school)).size >= 3 },
  { id: "wineTrail", name: "酒香寻踪", text: "沿着酒香找到地下秘洞。", test: (s) => s.flags.wineCave },
  { id: "fusion", name: "百炼成蛊", text: "完成第一次蛊虫融合。", test: (s) => s.fusedGu.length > 0 },
  { id: "blessed", name: "福地初主", text: "让地灵承认你的契约。", test: (s) => Boolean(s.blessedLand?.contract) },
  { id: "dungeon", name: "秘境征服者", text: "完成全部三个副本。", test: (s) => s.dungeonClears.length >= 3 },
  { id: "immortal", name: "仙凡之隔", text: "修为踏入六转，开始接触仙蛊。", test: (s) => s.stats.rank >= 6 },
  { id: "rankNine", name: "九转登顶", text: "将修为推至九转。", test: (s) => s.stats.rank >= 9 },
  { id: "fate", name: "逆命之蝉", text: "在命数断裂处保住一枚春秋蝉残蜕。", test: (s) => s.immortalGu.includes("cicadaRemnant") },
  { id: "guardian", name: "古月守望", text: "选择留下，让山寨在乱世中多撑一日。", test: (s) => s.ending?.id === "guardian" },
  { id: "love", name: "大爱无疆", text: "以福地和契约，护住不止一人的明天。", test: (s) => s.ending?.id === "blessed" },
  { id: "demon", name: "魔道本色", text: "不问宿命，只问自己能拿到什么。", test: (s) => s.ending?.id === "demon" }
];

const ENDINGS = {
  guardian: { id: "guardian", title: "古月守望者", subtitle: "你没有成为最自由的人，却成为了山寨最难替代的一块基石。", text: "狼潮退去时，家主阁的灯还亮着。你知道古月山寨终究只是青茅山的一处牢笼，但有人愿意守住牢笼里的火，火就不算熄灭。", tone: "守序·人道" },
  blessed: { id: "blessed", title: "残月福主", subtitle: "地灵称你为客人，众生却把你当作一方天地的主人。", text: "你没有把福地榨成一块死地，而是留出资源潮汐，让蛊师、凡人和异兽都能有一条活路。此路不一定最强，却足够长。", tone: "经营·大爱" },
  refine: { id: "refine", title: "炼道尊者", subtitle: "你把每一次失败都炼成了下一次出手的材料。", text: "九转门影前，蛊群如星。你终于明白，所谓尊者并非永远正确，而是能在天地反噬之前，重新炼出一个答案。", tone: "炼道·九转" },
  fate: { id: "fate", title: "宿命之外", subtitle: "春秋蝉只鸣了一声，你便从别人写好的结局里醒来。", text: "你没有完全掌握时间，只是在时间裂缝里留下了一枚自己的印。世间仍有宿命，但你的名字不再只属于它。", tone: "宙道·逆命" },
  demon: { id: "demon", title: "青茅魔影", subtitle: "你带走了能带走的一切，连月光都没能照见你的回头。", text: "古月山寨的山门在身后缩成一粒尘。你知道这条路会越来越冷，但冷也有冷的好处：至少没有人能用温情替你做决定。", tone: "魔道·独行" }
};

function freshState(name = "无名行者") {
  return {
    version: 1,
    playerName: name,
    currentNode: "opening",
    returnNode: "opening",
    location: "古月山寨",
    stats: {
      rank: 1, stage: 0, exp: 0, nextExp: 80,
      health: 100, maxHealth: 100,
      primeval: 48, maxPrimeval: 60,
      will: 55, maxWill: 100,
      insight: 0, reputation: 0, demon: 0, merit: 0, luck: 4
    },
    aperture: { grade: "丙等", capacity: 44, stability: 58, essence: 44 },
    inventory: { yuan: 18, materials: 3 },
    equipment: { weapon: "boneKnife", armor: "moonRobe", accessory: "jadeRing" },
    ownedGear: ["boneKnife", "moonRobe", "jadeRing"],
    guIds: [],
    immortalGu: [],
    fusedGu: [],
    killerMoves: ["moonSlash"],
    activeMove: "moonSlash",
    selectedFusion: [],
    flags: {},
    dungeonClears: [],
    blessedLand: null,
    sceneLog: [],
    history: [],
    achievements: [],
    buffs: { nextPower: 0 },
    ending: null
  };
}

function getGu(id) {
  return GU_CATALOG[id] || GU_CATALOG.moonlight;
}

function getImmortal(id) {
  return IMMORTAL_CATALOG[id] || IMMORTAL_CATALOG.cicadaRemnant;
}

function getGear(id) {
  return GEAR_CATALOG[id] || GEAR_CATALOG.boneKnife;
}

function getMove(id) {
  return MOVE_CATALOG[id] || MOVE_CATALOG.moonSlash;
}

function owned(s, id) {
  return s.guIds.includes(id);
}

function grantGu(s, id) {
  if (!s.guIds.includes(id)) s.guIds.push(id);
}

function grantGear(s, id) {
  if (!s.ownedGear.includes(id)) s.ownedGear.push(id);
}

function grantImmortal(s, id) {
  if (!s.immortalGu.includes(id)) s.immortalGu.push(id);
}

function gainExp(s, amount) {
  s.stats.exp += amount;
  while (s.stats.exp >= s.stats.nextExp && s.stats.rank < 9) {
    s.stats.exp -= s.stats.nextExp;
    s.stats.rank += 1;
    s.stats.stage = 0;
    s.stats.nextExp = 80 + (s.stats.rank - 1) * 56;
    s.stats.maxPrimeval += s.stats.rank >= 6 ? 18 : 10;
    s.stats.primeval = s.stats.maxPrimeval;
    s.stats.maxHealth += 8;
    s.stats.health = s.stats.maxHealth;
    s.aperture.stability = clamp(s.aperture.stability + 5, 0, 100);
    if (s.stats.rank === 6) {
      s.flags.immortalGate = true;
      grantImmortal(s, "residualMoon");
    }
  }
  s.stats.exp = clamp(s.stats.exp, 0, s.stats.nextExp - 1);
}

function modify(s, changes = {}) {
  Object.entries(changes).forEach(([key, value]) => {
    if (key in s.stats) s.stats[key] += value;
    else if (key in s.aperture) s.aperture[key] += value;
  });
  s.stats.health = clamp(s.stats.health, 0, s.stats.maxHealth);
  s.stats.primeval = clamp(s.stats.primeval, 0, s.stats.maxPrimeval);
  s.stats.will = clamp(s.stats.will, 0, s.stats.maxWill);
  s.aperture.stability = clamp(s.aperture.stability, 0, 100);
  s.aperture.capacity = clamp(s.aperture.capacity, 20, 100);
}

function gearPower(s) {
  return [s.equipment.weapon, s.equipment.armor, s.equipment.accessory]
    .filter(Boolean)
    .reduce((sum, id) => sum + getGear(id).power, 0);
}

function guPower(s) {
  return s.guIds.reduce((sum, id) => sum + getGu(id).power, 0);
}

function battlePower(s) {
  return s.stats.rank * 18 + gearPower(s) + guPower(s) + s.stats.insight * 2 + s.stats.merit * 0.2 + s.buffs.nextPower;
}

function resolveBattle(s, enemyName, enemyPower, reward) {
  const power = battlePower(s);
  const roll = Math.floor(Math.random() * 9);
  const won = power + roll >= enemyPower;
  s.buffs.nextPower = 0;
  if (won) {
    modify(s, { health: -Math.max(4, Math.floor(enemyPower / 9)), will: -4, merit: reward.merit || 0 });
    gainExp(s, reward.exp || 20);
    if (reward.yuan) s.inventory.yuan += reward.yuan;
    if (reward.materials) s.inventory.materials += reward.materials;
    return result(`你以 ${power + roll} 的战力压过${enemyName}（所需 ${enemyPower}），代价不小，但战利品已经落入手中。`, "good");
  }
  modify(s, { health: -Math.max(18, Math.floor(enemyPower / 2)), will: -13 });
  s.stats.demon += 1;
  if (s.stats.health <= 0) {
    s.stats.health = Math.ceil(s.stats.maxHealth * 0.35);
    s.inventory.yuan = Math.max(0, s.inventory.yuan - 3);
    return result(`你没能压过${enemyName}，在昏厥前捏碎了保命符。醒来时少了三块元石，也多了一道不肯认输的伤疤。`, "bad");
  }
  return result(`你以 ${power + roll} 的战力试探${enemyName}失败，只能带伤撤退。失败没有结束这条路，却让魔意在心底多了一寸。`, "warn");
}

function performFusion(s, first, second) {
  const recipe = FUSION_RECIPES.find((item) => item.pair.includes(first) && item.pair.includes(second) && first !== second);
  if (!recipe || !owned(s, first) || !owned(s, second)) return result("这两只蛊虫的道痕无法拼接，强行合炼只会浪费材料。", "bad");
  if (s.inventory.yuan < 4 || s.inventory.materials < 1) return result("元石或蛊材不足，炼道不是凭空变出奇迹。", "warn");
  s.inventory.yuan -= 4;
  s.inventory.materials -= 1;
  s.guIds = s.guIds.filter((id) => id !== first && id !== second);
  grantGu(s, recipe.output);
  if (!s.fusedGu.includes(recipe.output)) s.fusedGu.push(recipe.output);
  s.selectedFusion = [];
  gainExp(s, 35);
  return result(`炼道火候稳住了。${getGu(first).name}与${getGu(second).name}化作${recipe.name}，你的空窍也因此多了一道新的回响。`, "good");
}

function clearDungeon(s, id) {
  if (!s.dungeonClears.includes(id)) s.dungeonClears.push(id);
}

function finishEnding(s, id) {
  s.ending = ENDINGS[id];
  s.currentNode = "ending";
  s.location = "青茅山外";
  return result(`结局已定：${s.ending.title}。`, "good");
}

function returnFromLand(s) {
  return s.returnNode || "dungeon";
}

const NODES = {
  opening: {
    chapter: "第一幕 · 青茅山",
    location: "古月山寨",
    meta: "雨夜 · 开窍大典前一夜",
    title: "雨落青茅山",
    intro: (s) => `<p>雨线沿着古月山寨的飞檐落下。你站在窗边，听见山风穿过矛竹，像有人在黑暗里翻动一册没有写完的命书。</p><p>明日便是开窍大典。对别人而言，这是入门；对你而言，却像一扇只开一次的门。<span class="scene-emphasis">名号、资质、第一只蛊虫，都会让未来拐向不同的山脊。</span></p><p>你的手边只有一枚残玉指环。它在雨声最密的时候，轻轻震了一下。</p>`,
    choices: [
      { label: "留在屋中观雨，默记山寨布局", tag: "洞察", description: "稳住心志，先把古月山寨当作一座可供研究的牢笼。", next: "awakening", effect: (s) => { s.flags.opened = true; modify(s, { insight: 3, will: 6 }); gainExp(s, 12); return result("你没有急着证明自己。雨声替你记下了三处巡逻空隙，也让心志变得更稳。", "good"); } },
      { label: "趁雨潜入祭台，查看残玉的共鸣", tag: "险招", description: "可能提前触碰山寨旧痕，也可能让某些人开始留意你。", next: "awakening", effect: (s) => { s.flags.opened = true; s.flags.hiddenRoute = true; modify(s, { insight: 5, will: -5, demon: 2, luck: 2, stability: -5 }); gainExp(s, 18); return result("祭台下藏着一缕未散的月华。你没有取走它，只在残玉上留下了自己的气息。", "warn"); } },
      { label: "敲响隔壁的门，与同批少年结盟", tag: "人道", description: "先拿到一份人情，也许日后会有人愿意替你守住后背。", next: "awakening", effect: (s) => { s.flags.opened = true; s.flags.clanBond = true; modify(s, { reputation: 5, will: 12, luck: 1 }); gainExp(s, 15); return result("你把一盏热茶分成三杯。少年们记住了你的名字，至少在明日之前，你不再是独自一人。", "good"); } }
    ]
  },
  awakening: {
    chapter: "第二幕 · 地下灵泉",
    location: "古月山寨·灵泉洞",
    meta: "开窍大典 · 希望蛊入体",
    title: "开窍大典",
    intro: () => `<p>地下溶洞比传闻更深。灵泉在黑暗中泛着冷蓝的光，河岸的月兰花像一片没有星星的夜空。</p><p>负责主持大典的家老只说了一句：“向前走，直到你的空窍回答你。”</p><p>希望蛊化作光点，围在每个人身边。真正的差别不在光有多少，而在你是否愿意让它进入自己的命里。</p>`,
    choices: [
      { label: "向灵泉深处再走三步", tag: "乙等", description: "主动承受元气压力，扩大空窍容量。", next: "firstGu", effect: (s) => { s.flags.awakened = true; s.aperture.grade = "乙等"; s.aperture.capacity = 58; s.aperture.essence = 58; s.stats.maxPrimeval = 72; s.stats.primeval = 64; modify(s, { insight: 2, will: -7 }); gainExp(s, 26); return result("灵泉的压力像山一样压来。你咬住牙，空窍光膜向外撑开，最终停在了乙等的边缘。", "good"); } },
      { label: "守住呼吸，以丙等之姿收束希望蛊", tag: "稳妥", description: "容量不算惊人，却能换来更高的稳定与运势。", next: "firstGu", effect: (s) => { s.flags.awakened = true; s.aperture.grade = "丙等"; s.aperture.capacity = 46; s.aperture.essence = 46; modify(s, { luck: 4, will: 8, stability: 10 }); gainExp(s, 22); return result("你没有与灵泉硬争。空窍平稳落成，丙等并非终点，只是提醒你以后要用更多谋算换路。", "good"); } },
      { label: "伸手护住一名失足的少年", tag: "人道", description: "分出一部分希望蛊，让别人的空窍先稳下来。", next: "firstGu", effect: (s) => { s.flags.awakened = true; s.flags.clanBond = true; s.aperture.grade = "丙等"; s.aperture.capacity = 44; s.aperture.essence = 44; modify(s, { reputation: 8, will: 16, stability: 5 }); gainExp(s, 20); return result("你伸手接住了他。自己的空窍因此少了一分膨胀，却多了一笔日后可能兑现的人情。", "good"); } }
    ]
  },
  firstGu: {
    chapter: "第三幕 · 第一只蛊",
    location: "古月山寨·蛊室",
    meta: "一转初阶 · 本命蛊选择",
    title: "蛊室里的四条路",
    intro: () => `<p>开窍之后，蛊师才能真正看见蛊虫的价值。蛊室里摆着几只安静的虫影：月光蛊锋锐、铁骨蛊厚重、回声蛊诡秘，还有一只不合规矩的酒虫，在玉盏里缓慢翻身。</p><p>学堂家老提醒你：蛊虫要炼、要养、要用。选错并不可怕，可怕的是不肯为自己的选择付代价。</p>`,
    choices: [
      { label: "炼化月光蛊", tag: "月道", description: "攻击距离与夜战能力最均衡，适合从山寨出发。", next: "moonwell", effect: (s) => { grantGu(s, "moonlight"); s.flags.moonPath = true; gainExp(s, 20); return result("月光蛊落入空窍，像一弯冷月划过元海。你获得了第一件真正属于自己的武器。", "good"); } },
      { label: "炼化铁骨蛊", tag: "力道", description: "近身更强，后续可与白玉蛊走出玉骨路线。", next: "moonwell", effect: (s) => { grantGu(s, "ironbone"); s.flags.forcePath = true; modify(s, { health: 12, maxHealth: 5 }); gainExp(s, 20); return result("铁骨蛊沉入空窍，四肢百骸一阵发热。你知道这条路会要求你更直接地面对危险。", "good"); } },
      { label: "以两块元石换取酒虫线索", tag: "食道", description: "放弃眼前的稳妥，追一条可能改变命运的酒香。", next: "moonwell", effect: (s) => { s.inventory.yuan = Math.max(0, s.inventory.yuan - 2); grantGu(s, "wine"); s.flags.wineTrail = true; modify(s, { luck: 3, insight: 2 }); gainExp(s, 22); return result("酒虫钻入你的空窍，元海顿时清亮了一层。你也闻到一丝不属于蛊室的酒香，来自山寨外侧。", "good"); } },
      { label: "收下回声蛊，记住每一条暗路", tag: "音道", description: "攻击不强，却能让副本探索和隐藏路线更容易。", next: "moonwell", effect: (s) => { grantGu(s, "echo"); s.flags.echoPath = true; modify(s, { insight: 6, will: -2 }); gainExp(s, 20); return result("回声蛊没有发出声音，只把蛊室里每个人的呼吸都记在了你的心里。", "good"); } }
    ]
  },
  moonwell: {
    chapter: "第四幕 · 月下寻踪",
    location: "青茅山·山寨外缘",
    meta: "一转修行 · 第一场实战",
    title: "酒香与兽吼之间",
    intro: (s) => `<p>离开蛊室后，你在山寨外缘看见三条痕迹：矛竹下的野猪脚印、沿溪而上的酒香，以及灵泉支流边一圈不合时宜的回声。</p><p>${s.flags.clanBond ? "与你结盟的少年在远处等你，愿意替你看住退路。" : "没有人替你看住退路。青茅山的夜色向来只认实力。"}</p>`,
    choices: [
      { label: "追踪野猪王，拿兽材磨炼蛊术", tag: "战斗", description: "胜利可获得蛊材与功绩，失败会留下伤势。", next: "cave", effect: (s) => resolveBattle(s, "矛竹野猪", 38, { exp: 30, merit: 8, materials: 2, yuan: 2 }) },
      { label: "沿酒香追向废弃石缝", tag: "副本线索", description: "可能找到地下秘洞，也可能先撞见守洞兽。", next: "cave", effect: (s) => { grantGu(s, "wine"); s.flags.wineCave = true; modify(s, { insight: 4, will: -5 }); gainExp(s, 24); return result("酒香在石缝前变得浓烈。你看见一枚旧爪印，和一滴还未干涸的酒露。", "good"); } },
      { label: "潜入灵泉支流，听回声指路", tag: "隐线", description: "需要洞察，可能发现福地坐标的第一块碎片。", next: "cave", condition: (s) => s.stats.insight >= 2 || s.flags.echoPath, lockedReason: "你还听不懂灵泉中的回声。", effect: (s) => { grantGu(s, "echo"); s.flags.hiddenRoute = true; s.aperture.stability += 8; modify(s, { insight: 5, will: -4 }); gainExp(s, 28); return result("回声把你引向一块刻着月纹的石板。那不是蛊方，更像是一张被撕碎的福地地图。", "good"); } }
    ]
  },
  cave: {
    chapter: "第五幕 · 花酒遗洞",
    location: "青茅山·地下秘洞",
    meta: "副本入口 · 花酒遗痕",
    title: "石缝之后",
    intro: () => `<p>石门后有一片被酒气浸透的旧洞。石壁上没有完整传承，只有几段被人用指甲刻下的提醒：蛊虫不是工具，福地也不是仓库，真正要守的是自己愿意承担的因果。</p><p>洞底传来窸窣声。它既像守门的兽，也像一只被困太久的蛊虫。</p>`,
    choices: [
      { label: "正面击退守洞兽，夺取遗留蛊材", tag: "战斗", description: "需要把目前拥有的蛊虫与装备真正组合起来。", next: "dungeon", effect: (s) => { const fight = resolveBattle(s, "酒骨守洞兽", 55, { exp: 42, merit: 12, materials: 3, yuan: 4 }); if (fight.tone === "good") { s.flags.caveCleared = true; grantGu(s, "wind"); grantGear(s, "windBoots"); } return fight; } },
      { label: "以回声蛊寻找隐藏的通风道", tag: "智取", description: "洞察或隐藏路线可免去一场硬战，并找到梦道残片。", next: "dungeon", condition: (s) => s.flags.hiddenRoute || s.flags.echoPath || s.stats.insight >= 6, lockedReason: "石壁的回声太乱，暂时找不到真正的风口。", effect: (s) => { grantGu(s, "dream"); s.flags.dreamFragment = true; modify(s, { insight: 5, will: -8, luck: 2 }); gainExp(s, 38); return result("你没有惊动守洞兽，而是从风声里找出一条旧通道。尽头是一片梦道残光，足够让你窥见三种未来。", "good"); } },
      { label: "封住石门，只取眼前的酒材", tag: "克制", description: "少得一些资源，但让山寨暂时不被地下异动拖入危险。", next: "dungeon", effect: (s) => { s.inventory.materials += 2; modify(s, { reputation: 5, will: 6 }); gainExp(s, 26); return result("你没有贪取洞底全部遗产。石门合拢的一刻，里面传来一声低沉的叹息。", "good"); } }
    ]
  },
  dungeon: {
    chapter: "第六幕 · 三处副本",
    location: "青茅山·秘境岔路",
    meta: "副本系统 · 选择你的机缘",
    title: "副本岔路口",
    intro: (s) => `<p>花酒遗洞的地图在月纹石板上展开，分出三条路：<span class="scene-emphasis">青茅秘窟</span>通向残月福地，<span class="scene-emphasis">三王遗迹</span>藏着第二空窍的传闻，<span class="scene-emphasis">黑火门影</span>则把人引向不属于青茅山的阴影。</p><p>当前已完成副本：${s.dungeonClears.length} / 3。你可以反复查看系统面板，但真正的机缘只会在选择中留下印记。</p>`,
    choices: [
      { label: "进入青茅秘窟，寻找残月福地", tag: "福地", description: "开启福地系统，获得经营、地灵与资源潮汐。", next: "midgame", effect: (s) => { clearDungeon(s, "blueCave"); s.flags.foundBlessedLand = true; s.blessedLand = s.blessedLand || { name: "残月福地", stability: 42, spirit: 28, resources: 12, contract: false }; grantGear(s, "landBell"); grantImmortal(s, "residualMoon"); modify(s, { insight: 5, reputation: 4, will: -7 }); gainExp(s, 60); return result("秘窟深处不是宝库，而是一块尚未稳定的福地碎片。残月地灵没有认主，却把一枚听泉铃放在了你面前。", "good"); } },
      { label: "以二转之力探入三王遗迹", tag: "高危", description: "可获得春秋蝉残蜕线索，适合已经有战力或洞察的玩家。", next: "midgame", condition: (s) => s.stats.rank >= 2 || s.stats.insight >= 6, lockedReason: "三王遗迹的门槛不是勇气，而是至少二转或足够的洞察。", effect: (s) => { clearDungeon(s, "threeKings"); const fight = resolveBattle(s, "遗迹石傀", 78, { exp: 72, merit: 20, materials: 4, yuan: 6 }); if (fight.tone === "good") { s.flags.springFragment = true; grantImmortal(s, "cicadaRemnant"); } return fight.tone === "good" ? result(`${fight.text} 石傀碎裂后，一枚蝉翼般的残蜕浮出尘埃。`, "good") : fight; } },
      { label: "踏入黑火门影，接受魔道试炼", tag: "魔道", description: "需要一定魔意或隐藏路线，奖励黑氅与万我初形线索。", next: "midgame", condition: (s) => s.stats.demon >= 2 || s.flags.hiddenRoute, lockedReason: "门影没有向你打开。你还没有足够的魔意，也没有找到它的影钉。", effect: (s) => { clearDungeon(s, "shadowGate"); s.flags.shadowOath = true; grantGear(s, "blackMantle"); modify(s, { demon: 5, insight: 3, will: -12 }); gainExp(s, 64); return result("黑火从你脚下烧过，却没有真正伤到你。门影问你是否愿意用未来的名声换今日的自由，你没有立刻回答。", "warn"); } }
    ]
  },
  midgame: {
    chapter: "第七幕 · 山寨之外",
    location: "青茅山·风雪前线",
    meta: "分支选择 · 立场决定来路",
    title: "山门之外，路有三条",
    intro: (s) => `<p>副本中的机缘让你的修为跨过了最初的瓶颈。现在你已经不再只是学堂里的新手，山寨中的家老开始问你的意见，山外的商队也开始打听你的价格。</p><p>你可以留下守住古月山寨，也可以把资源换成更远的路，甚至将山寨本身视作一件可夺取的装备。</p><p class="scene-emphasis">这一念，会改变最终结局的门。</p>`,
    choices: [
      { label: "留下，帮山寨准备狼潮", tag: "守序", description: "获得人道与声望，最终可走向古月守望结局。", next: "wolfTide", effect: (s) => { s.flags.guardianPath = true; modify(s, { reputation: 10, merit: 12, will: 8 }); gainExp(s, 35); return result("你把副本所得的一部分交给族库，换来的是更多差事和更少自由。", "good"); } },
      { label: "随商队出山，拿资源换自由", tag: "经营", description: "元石与运势会更充足，适合经营福地和炼道。", next: "merchantRoad", effect: (s) => { s.flags.merchantPath = true; s.inventory.yuan += 12; modify(s, { luck: 6, insight: 4, reputation: 2 }); gainExp(s, 38); return result("你把山寨地图卖给商队，却留下了灵泉的秘密。自由的价格很高，好在你付得起。", "good"); } },
      { label: "带着门影的火，反过来夺权", tag: "魔道", description: "魔意与战力会上升，但人道关系会迅速恶化。", next: "shadowOath", effect: (s) => { s.flags.demonPath = true; modify(s, { demon: 10, reputation: -6, will: -8 }); gainExp(s, 45); return result("你没有再解释。影子替你推开山门，所有人都开始重新估算你的危险。", "warn"); } }
    ]
  },
  wolfTide: {
    chapter: "第八幕 · 狼潮",
    location: "古月山寨·北门",
    meta: "副本后续 · 山寨防卫战",
    title: "风雪压城",
    intro: () => `<p>狼群比记忆中的更早抵达。北门外，白毛在风雪里连成一片，族人的火把被吹得东倒西歪。家老们正在争论谁该先死，凡人们则在等一个能把命令说清楚的人。</p><p>你手里的蛊虫不够多，时间也不够多。可有些战斗，输赢之外还有另一个问题：谁会记得你站在哪里。</p>`,
    choices: [
      { label: "登上北门，正面斩杀狼王", tag: "决战", description: "以战力换取功绩与声望，适合拥有合炼蛊的玩家。", next: "ascension", effect: (s) => { const fight = resolveBattle(s, "白毛狼王", 92, { exp: 80, merit: 28, materials: 4, yuan: 4 }); if (fight.tone === "good") modify(s, { reputation: 8 }); return fight; } },
      { label: "打开族库，把资源先分给凡人", tag: "大爱", description: "牺牲个人收益，显著提升声望、心志与福地契约机会。", next: "ascension", effect: (s) => { s.inventory.yuan = Math.max(0, s.inventory.yuan - 8); modify(s, { reputation: 16, will: 16, merit: 20, demon: -2 }); gainExp(s, 65); return result("族库的门打开了。你知道这会让自己少一批突破资源，但北门后的人终于不再互相踩踏。", "good"); } },
      { label: "借狼潮逼家老交出祖传蛊方", tag: "权谋", description: "用危机换筹码，声望与魔意都会朝两边撕裂。", next: "ascension", effect: (s) => { s.inventory.materials += 6; modify(s, { insight: 10, merit: 12, reputation: -5, demon: 4 }); gainExp(s, 72); return result("你没有亲自守门，而是把家老们逼到同一张桌前。狼潮退去时，你拿到了祖传合炼蛊方。", "warn"); } }
    ]
  },
  merchantRoad: {
    chapter: "第八幕 · 宝黄天的影子",
    location: "青茅山外·商路",
    meta: "经营线 · 资源与信誉",
    title: "把命标上价格",
    intro: () => `<p>商队在山外扎营，篝火旁有人谈到宝黄天、福地与仙蛊唯一性。你第一次意识到，强者之间的交易并不比战斗温柔，只是每一滴血都换算成了数字。</p><p>你可以把资源滚成更多资源，也可以做一件不那么划算，却能让名字变得值钱的事。</p>`,
    choices: [
      { label: "用福地月华换元石", tag: "经营", description: "有福地时收益更高，没有福地也能换少量资源。", next: "ascension", effect: (s) => { const gain = s.blessedLand ? 20 : 9; s.inventory.yuan += gain; if (s.blessedLand) s.blessedLand.resources = Math.max(0, s.blessedLand.resources - 4); modify(s, { luck: 4, insight: 5 }); gainExp(s, 55); return result(`你把一批月华资源送进交易场，换回 ${gain} 块元石。商人开始用“可长期合作”来形容你。`, "good"); } },
      { label: "截下竞争商队，独吞货物", tag: "高利", description: "获得蛊材与元石，但会积累魔意和追杀。", next: "ascension", effect: (s) => { s.inventory.yuan += 18; s.inventory.materials += 5; modify(s, { demon: 7, reputation: -8, merit: 8 }); gainExp(s, 62); return result("你让货物换了主人。消息传得比商队更快，悬赏也会随之长出翅膀。", "warn"); } },
      { label: "替一支弱小商队护送到安全地", tag: "信誉", description: "短期收益少，却能为福地契约和守望结局添一笔人情。", next: "ascension", effect: (s) => { s.inventory.yuan += 6; modify(s, { reputation: 12, will: 10, merit: 18, demon: -2 }); gainExp(s, 58); return result("你收下了不高的报酬。商队离开前，那个孩子把一枚木牌塞给你，说以后会记住你的旗。", "good"); } }
    ]
  },
  shadowOath: {
    chapter: "第八幕 · 门影",
    location: "青茅山·黑火门影",
    meta: "魔道线 · 命数断口",
    title: "影子问你姓名",
    intro: () => `<p>黑火门影里没有风，只有一圈圈被烧坏的因果。你看见过去的自己在门后重复选择，也看见一个蝉翼般的残蜕悬在半空，像一个还没决定是否回到过去的念头。</p><p>门影不要求你善良，它只要求你承认：所有得到的力量，都有人在暗处替你支付代价。</p>`,
    choices: [
      { label: "献出一段旧记忆，换取春秋蝉残蜕", tag: "宙道", description: "有三王遗迹线索时可获得逆命成就。", next: "ascension", condition: (s) => s.flags.springFragment || s.immortalGu.includes("cicadaRemnant"), lockedReason: "门影里没有属于你的蝉翼残光。先去寻找三王遗迹。", effect: (s) => { grantImmortal(s, "cicadaRemnant"); s.flags.fatePath = true; modify(s, { insight: 8, will: -18, demon: 3 }); gainExp(s, 72); return result("你献出了一段不愿回忆的旧事。残蜕落入空窍时，时间像水面一样皱了一下。", "warn"); } },
      { label: "把门影炼成自己的杀招", tag: "炼道", description: "获得黑火资源和万我初形线索，不需要保留人情。", next: "ascension", effect: (s) => { s.flags.shadowOath = true; grantGear(s, "blackMantle"); modify(s, { insight: 12, demon: 6, will: -10, merit: 18 }); gainExp(s, 76); return result("你没有进入门影，而是把门影的一角炼进了自己的杀招。黑氅披上肩头，影子终于有了主人的轮廓。", "warn"); } },
      { label: "斩断门影，拒绝它替你决定", tag: "自我", description: "损失一部分资源，却能大幅提高心志与洞察。", next: "ascension", effect: (s) => { s.inventory.materials = Math.max(0, s.inventory.materials - 3); modify(s, { insight: 15, will: 20, demon: -5, reputation: 3 }); gainExp(s, 68); return result("你用自己的意志斩断了门影。它没有消失，只是从此不再能用你的名字开门。", "good"); } }
    ]
  },
  ascension: {
    chapter: "第九幕 · 炼道关",
    location: "残月福地·炼道台",
    meta: "修为提升 · 仙凡门槛",
    title: "百炼之后，再问一遍",
    intro: (s) => `<p>一路的选择把你带到残月福地的炼道台。这里没有家老，没有族规，只有一座能映出空窍内部道痕的古鼎。</p><p>当前修为：${RANK_NAMES[s.stats.rank]}·${STAGE_NAMES[s.stats.stage]}。古鼎提醒你，九转不是一条笔直的阶梯，而是九次把自己推入不可逆风险的门。</p>`,
    choices: [
      { label: "以功绩强行破境", tag: "破境", description: "消耗元石与心志，快速提升修为；资源不足时也能尝试，但会留下伤势。", next: "final", effect: (s) => { const cost = Math.min(s.inventory.yuan, 6); s.inventory.yuan -= cost; modify(s, { will: -12, health: -8 }); gainExp(s, 125); if (s.stats.rank < 9 && s.stats.exp < 40) gainExp(s, 80); return result(`你把 ${cost} 块元石投入古鼎，强行让空窍承受新的道痕。破境的声音像骨头裂开，又像门锁打开。`, "warn"); } },
      { label: "先完成一次蛊虫融合", tag: "合炼", description: "若拥有可配方的两只蛊虫，可获得炼道经验与更稳的突破。", next: "final", condition: (s) => s.guIds.length >= 2, lockedReason: "你手中还没有两只可供合炼的蛊虫。", effect: (s) => { const options = s.guIds; const recipe = FUSION_RECIPES.find((item) => item.pair.every((id) => options.includes(id))); const fusion = recipe ? performFusion(s, recipe.pair[0], recipe.pair[1]) : result("你摆开蛊虫，却找不到能够互相承托的蛊方，只能先记下这次失败。", "warn"); modify(s, { insight: 5, will: -3 }); gainExp(s, 55); return fusion; } },
      { label: "收拢心神，听福地与空窍的回声", tag: "稳道", description: "不急于破境，获得洞察、心志与契约稳定。", next: "final", effect: (s) => { modify(s, { insight: 14, will: 20, stability: 12 }); if (s.blessedLand) s.blessedLand.stability = clamp(s.blessedLand.stability + 12, 0, 100); gainExp(s, 82); return result("你没有急着把境界推高。福地的潮汐慢慢与你的元海同频，古鼎第一次对你发出没有敌意的回声。", "good"); } }
    ]
  },
  final: {
    chapter: "终幕 · 九转门影",
    location: "青茅山外·命数断崖",
    meta: "多分支终局 · 选择你的名字",
    title: "天地不替你落子",
    intro: (s) => `<p>青茅山在身后渐远。命数断崖前，一扇没有门框的门悬在空中，门内映出古月山寨、残月福地、三王遗迹与黑火门影的所有选择。</p><p>你现在拥有的不是唯一答案，而是足够支撑一次下注的力量。${s.blessedLand ? "福地地灵在门后等你。" : "你没有福地，只有自己的空窍与手中的蛊。"}</p>`,
    choices: [
      { label: "回望山寨，留下守住众人的火", tag: "守望", description: "需要声望与人道积累，通向古月守望者。", condition: (s) => s.stats.reputation >= 10 && s.stats.demon <= 8, lockedReason: "你还没有积累足够的人道声望，或者魔意已经盖过了山门的灯。", effect: (s) => finishEnding(s, "guardian") },
      { label: "与地灵立约，经营一方残月天地", tag: "大爱", description: "拥有福地即可选择，稳定度和心志越高，契约越稳。", condition: (s) => Boolean(s.blessedLand), effect: (s) => { if (s.blessedLand) s.blessedLand.contract = true; return finishEnding(s, "blessed"); } },
      { label: "把所有失败重新投入炼道", tag: "九转", description: "修为达到六转且洞察足够时，炼道之门会为你开启。", condition: (s) => s.stats.rank >= 6 && s.stats.insight >= 10, lockedReason: "至少六转，并且要有足够洞察看见蛊群背后的关系。", effect: (s) => { while (s.stats.rank < 9) gainExp(s, s.stats.nextExp); return finishEnding(s, "refine"); } },
      { label: "让春秋蝉替你改写一次落点", tag: "逆命", description: "需要持有春秋蝉残蜕，结局会走向宿命之外。", condition: (s) => s.immortalGu.includes("cicadaRemnant"), lockedReason: "你手中没有足够的时间残蜕。", effect: (s) => finishEnding(s, "fate") },
      { label: "不回头，带走所有能带走的东西", tag: "魔道", description: "不需要任何条件，但会留下最冷的一条路。", effect: (s) => finishEnding(s, "demon") }
    ]
  },
  land: {
    chapter: "福地系统 · 残月福地",
    location: "残月福地",
    meta: "地灵经营 · 资源潮汐",
    title: "福地不是仓库",
    intro: (s) => s.blessedLand ? `<p>残月福地像一口尚未填满的空窍。月华从裂缝中落下，资源潮汐只有在有人照看时才会变得温顺。</p><p>稳定度 ${s.blessedLand.stability}% · 地灵亲和 ${s.blessedLand.spirit}% · 可用资源 ${s.blessedLand.resources}</p>` : `<p>你还没有找到属于自己的福地。先去副本系统探索青茅秘窟。</p>`,
    choices: [
      { label: "安抚地灵，修补月华裂缝", tag: "经营", description: "提高稳定度与地灵亲和，消耗少量真元。", next: (s) => returnFromLand(s), condition: (s) => Boolean(s.blessedLand), effect: (s) => { s.blessedLand.stability = clamp(s.blessedLand.stability + 12, 0, 100); s.blessedLand.spirit = clamp(s.blessedLand.spirit + 8, 0, 100); modify(s, { primeval: -8, will: 8 }); gainExp(s, 25); return result("你没有催促地灵吐出资源，而是先替它补上月华裂缝。福地的风因此柔和了一些。", "good"); } },
      { label: "采集资源，支持下一次合炼", tag: "采集", description: "获得元石与蛊材，但会降低福地稳定度。", next: (s) => returnFromLand(s), condition: (s) => Boolean(s.blessedLand), effect: (s) => { const amount = Math.max(2, Math.floor(s.blessedLand.resources / 3)); s.blessedLand.resources = Math.max(0, s.blessedLand.resources - amount); s.blessedLand.stability = clamp(s.blessedLand.stability - 7, 0, 100); s.inventory.yuan += amount; s.inventory.materials += 2; gainExp(s, 20); return result(`你取走了 ${amount} 份月华资源，元石和蛊材都增加了，但福地的潮汐开始变得急促。`, "warn"); } },
      { label: "完成认主契约，让福地承认你", tag: "契约", description: "稳定度与地灵亲和达到一定程度后，可正式开启仙蛊经营线。", next: (s) => returnFromLand(s), condition: (s) => Boolean(s.blessedLand) && s.blessedLand.stability >= 48 && s.blessedLand.spirit >= 34, lockedReason: "地灵还不信任你：先修补福地，再谈认主。", effect: (s) => { s.blessedLand.contract = true; grantImmortal(s, "residualMoon"); grantGear(s, "landBell"); modify(s, { reputation: 8, insight: 6, will: 10 }); gainExp(s, 45); return result("地灵终于把一缕月华交到你掌心。契约落成，残月福地不再只是地图上的一个名字。", "good"); } }
    ]
  }
};

let state = loadState() || freshState();
let activeTab = "inventory";

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved || saved.version !== 1 || !saved.stats || !saved.currentNode) return null;
    saved.selectedFusion = saved.selectedFusion || [];
    saved.buffs = saved.buffs || { nextPower: 0 };
    saved.ownedGear = saved.ownedGear || ["boneKnife", "moonRobe", "jadeRing"];
    return saved;
  } catch (error) {
    return null;
  }
}

function saveState(showMessage = true) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    if (showMessage) updateSaveHint("已保存 · " + new Date().toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" }));
  } catch (error) {
    updateSaveHint("浏览器阻止了本地存档");
  }
}

function updateSaveHint(text) {
  const hint = $("#saveHint");
  if (hint) hint.textContent = text;
}

function pushLog(text, tone = "") {
  if (!text) return;
  state.sceneLog.push({ text, tone });
  if (state.sceneLog.length > 8) state.sceneLog.shift();
}

function checkAchievements() {
  const fresh = [];
  ACHIEVEMENTS.forEach((achievement) => {
    if (!state.achievements.includes(achievement.id) && achievement.test(state)) {
      state.achievements.push(achievement.id);
      fresh.push(achievement.name);
    }
  });
  fresh.forEach((name) => pushLog(`成就解锁：${name}`, "good"));
}

function currentNode() {
  return NODES[state.currentNode] || NODES.opening;
}

function isChoiceAvailable(choice) {
  return !choice.condition || choice.condition(state);
}

function choiceReason(choice) {
  return typeof choice.lockedReason === "function" ? choice.lockedReason(state) : (choice.lockedReason || "当前条件不足。");
}

function handleChoice(index) {
  if (state.ending) return;
  const node = currentNode();
  const choice = node.choices[index];
  if (!choice) return;
  if (!isChoiceAvailable(choice)) {
    pushLog(`选项受阻：${choiceReason(choice)}`, "warn");
    render();
    return;
  }
  const choiceText = `你选择了「${choice.label}」。`;
  pushLog(choiceText);
  const outcome = choice.effect ? choice.effect(state) : null;
  if (outcome) pushLog(typeof outcome === "string" ? outcome : outcome.text, typeof outcome === "string" ? "" : outcome.tone);
  state.history.push({ node: state.currentNode, choice: choice.label });
  const next = typeof choice.next === "function" ? choice.next(state) : choice.next;
  if (!state.ending && next) state.currentNode = next;
  if (!state.ending && node.location !== NODES[state.currentNode]?.location) state.location = NODES[state.currentNode]?.location || state.location;
  checkAchievements();
  saveState(false);
  render();
}

function useMove(id) {
  const move = getMove(id);
  if (!move.condition(state)) {
    pushLog(`杀招未成：${move.name} 的前置条件还未满足。`, "warn");
    render();
    return;
  }
  if (!state.killerMoves.includes(id)) state.killerMoves.push(id);
  if (state.stats.primeval < move.cost) {
    pushLog(`真元不足，无法催动「${move.name}」。`, "warn");
    render();
    return;
  }
  state.stats.primeval -= move.cost;
  state.activeMove = id;
  state.buffs.nextPower += move.power;
  if (id === "wineReturn") modify(state, { health: 12, will: 5 });
  if (id === "residualGuard") modify(state, { health: 10, stability: 8 });
  if (id === "myriadShadow") modify(state, { demon: 1, insight: 2 });
  pushLog(`你催动「${move.name}」，下一场战斗将获得额外战力。`, "good");
  saveState(false);
  render();
}

function equipGear(id) {
  if (!state.ownedGear.includes(id)) return;
  const gear = getGear(id);
  const slot = gear.slot === "兵刃" ? "weapon" : gear.slot === "护具" ? "armor" : "accessory";
  state.equipment[slot] = id;
  pushLog(`你装备了「${gear.name}」。`, "good");
  saveState(false);
  render();
}

function toggleFusion(id, checked) {
  if (checked && !state.selectedFusion.includes(id)) state.selectedFusion.push(id);
  if (!checked) state.selectedFusion = state.selectedFusion.filter((item) => item !== id);
  if (state.selectedFusion.length > 2) state.selectedFusion.shift();
  renderPanel();
}

function fuseSelected() {
  if (state.selectedFusion.length !== 2) {
    pushLog("合炼需要先选中两只蛊虫。", "warn");
    render();
    return;
  }
  const fusion = performFusion(state, state.selectedFusion[0], state.selectedFusion[1]);
  pushLog(fusion.text, fusion.tone);
  checkAchievements();
  saveState(false);
  render();
}

function cultivate() {
  if (state.inventory.yuan < 2) {
    pushLog("元石不足，无法维持闭关。", "warn");
    render();
    return;
  }
  state.inventory.yuan -= 2;
  modify(state, { primeval: 12, will: 7, insight: 1 });
  gainExp(state, 26);
  pushLog("你闭关一轮，元海重新变得平滑，空窍中的道痕也清晰了一些。", "good");
  checkAchievements();
  saveState(false);
  render();
}

function rest() {
  const healed = Math.max(0, state.stats.maxHealth - state.stats.health);
  modify(state, { health: Math.max(18, healed), will: 10, primeval: 10 });
  pushLog("你在山寨屋檐下调息，伤口被草药和真元暂时压住。", "good");
  saveState(false);
  render();
}

function openDungeon() {
  if (state.ending) return;
  state.returnNode = state.currentNode;
  state.currentNode = "dungeon";
  state.location = NODES.dungeon.location;
  pushLog("你重新打开了副本地图。", "good");
  render();
}

function openLand() {
  if (!state.blessedLand) {
    pushLog("你的地图上还没有福地坐标。先去副本中探索青茅秘窟。", "warn");
    render();
    return;
  }
  state.returnNode = state.currentNode;
  state.currentNode = "land";
  state.location = NODES.land.location;
  pushLog("你踏入残月福地。", "good");
  render();
}

function landAction(action) {
  if (!state.blessedLand) return;
  if (action === "stabilize") {
    state.blessedLand.stability = clamp(state.blessedLand.stability + 10, 0, 100);
    state.blessedLand.spirit = clamp(state.blessedLand.spirit + 6, 0, 100);
    modify(state, { primeval: -8, will: 8 });
    pushLog("你在福地边缘修补了一处月华裂缝。", "good");
  }
  if (action === "trade") {
    const amount = Math.max(2, Math.floor(state.blessedLand.resources / 4));
    state.blessedLand.resources = Math.max(0, state.blessedLand.resources - amount);
    state.blessedLand.stability = clamp(state.blessedLand.stability - 6, 0, 100);
    state.inventory.yuan += amount;
    state.inventory.materials += 1;
    pushLog(`你从福地取出一批月华资源，换得 ${amount} 块元石。`, "warn");
  }
  if (action === "contract") {
    if (state.blessedLand.stability < 48 || state.blessedLand.spirit < 34) {
      pushLog("地灵尚未接受你的契约，先提高稳定度与亲和。", "warn");
    } else {
      state.blessedLand.contract = true;
      grantImmortal(state, "residualMoon");
      pushLog("残月地灵接受了你的认主契约。", "good");
    }
  }
  checkAchievements();
  saveState(false);
  render();
}

function newGame() {
  const name = $("#playerName")?.value.trim() || "无名行者";
  state = freshState(name);
  updateSaveHint("新局已开始 · 旧存档仍保留");
  render();
}

function applyName() {
  const input = $("#playerName");
  const name = input?.value.trim();
  if (!name) return;
  state.playerName = name.slice(0, 16);
  pushLog(`你的名号定为「${state.playerName}」。`, "good");
  saveState(false);
  render();
}

function loadSavedGame() {
  const saved = loadState();
  if (!saved) {
    pushLog("没有找到可读取的本地存档。", "warn");
    render();
    return;
  }
  state = saved;
  updateSaveHint("已读取本地存档");
  render();
}

function renderStats() {
  const s = state.stats;
  $("#nameValue").textContent = state.playerName;
  $("#playerName").value = state.playerName;
  $("#rankValue").textContent = `${RANK_NAMES[s.rank]}·${STAGE_NAMES[s.stage]}`;
  $("#rankOrb").textContent = RANK_ORBS[s.rank];
  $("#progressValue").textContent = `${s.exp} / ${s.nextExp}`;
  $("#progressBar").style.width = `${clamp((s.exp / s.nextExp) * 100, 0, 100)}%`;
  $("#apertureValue").textContent = `${state.aperture.grade} · ${state.aperture.capacity}%`;
  $("#primevalValue").textContent = `${Math.floor(s.primeval)} / ${s.maxPrimeval}`;
  $("#healthValue").textContent = `${Math.floor(s.health)} / ${s.maxHealth}`;
  $("#willValue").textContent = `${Math.floor(s.will)} / ${s.maxWill}`;
  $("#primevalBar").style.width = `${clamp((s.primeval / s.maxPrimeval) * 100, 0, 100)}%`;
  $("#healthBar").style.width = `${clamp((s.health / s.maxHealth) * 100, 0, 100)}%`;
  $("#willBar").style.width = `${clamp((s.will / s.maxWill) * 100, 0, 100)}%`;
  $("#insightValue").textContent = s.insight;
  $("#reputationValue").textContent = s.reputation;
  $("#demonValue").textContent = s.demon;
  $("#meritValue").textContent = s.merit;
  $("#yuanValue").textContent = state.inventory.yuan;
  $("#materialValue").textContent = state.inventory.materials;
  $("#dungeonValue").textContent = `${state.dungeonClears.length} / 3`;
}

function renderScene() {
  if (state.ending) {
    $("#locationValue").textContent = state.location;
    $("#locationMeta").textContent = "本轮旅程 · 结局已落子";
    $("#chapterKicker").textContent = "终局 · 多分支结局";
    $("#sceneTitle").textContent = state.ending.title;
    $("#sceneCopy").innerHTML = `<p>${escapeHtml(state.ending.subtitle)}</p><p>${escapeHtml(state.ending.text)}</p>`;
    $("#choices").innerHTML = `<button class="choice-button" data-action="newGame"><span class="choice-number">↻</span><span class="choice-content"><strong>带着本局记忆重新开局</strong><small>保留旧存档，尝试另一条路线。</small></span><span class="choice-tag">重开</span></button>`;
    const banner = $("#endingBanner");
    banner.classList.remove("hidden");
    banner.innerHTML = `<h3>${escapeHtml(state.ending.title)}</h3><p>${escapeHtml(state.ending.subtitle)}</p><span class="ending-meta">${escapeHtml(state.ending.tone)} · 已解锁成就 ${state.achievements.length} / ${ACHIEVEMENTS.length}</span>`;
    renderLog();
    return;
  }
  const node = currentNode();
  state.location = node.location;
  $("#locationValue").textContent = node.location;
  $("#locationMeta").textContent = node.meta;
  $("#chapterKicker").textContent = node.chapter;
  $("#sceneTitle").textContent = node.title;
  $("#sceneCopy").innerHTML = node.intro(state);
  $("#endingBanner").classList.add("hidden");
  $("#choices").innerHTML = node.choices.map((choice, index) => {
    const available = isChoiceAvailable(choice);
    return `<button class="choice-button${available ? "" : " is-locked"}" data-choice="${index}">
      <span class="choice-number">${index + 1}</span>
      <span class="choice-content"><strong>${escapeHtml(choice.label)}</strong><small>${escapeHtml(available ? choice.description : choiceReason(choice))}</small></span>
      <span class="choice-tag">${escapeHtml(choice.tag || "选择")}</span>
    </button>`;
  }).join("");
  renderLog();
}

function renderLog() {
  $("#storyLog").innerHTML = state.sceneLog.length
    ? state.sceneLog.map((entry) => `<div class="log-entry ${entry.tone || ""}">${escapeHtml(entry.text)}</div>`).join("")
    : `<div class="log-entry">你的故事从这里开始。系统会记录最近的选择与后果。</div>`;
}

function renderInventory() {
  const gearRows = state.ownedGear.map((id) => {
    const gear = getGear(id);
    const slot = gear.slot === "兵刃" ? "weapon" : gear.slot === "护具" ? "armor" : "accessory";
    const equipped = state.equipment[slot] === id;
    return `<div class="item-row"><span class="item-icon">器</span><span class="item-main"><strong>${escapeHtml(gear.name)}</strong><small>${gear.slot} · ${escapeHtml(gear.text)}</small></span><span class="item-side">+${gear.power} 战力<br>${equipped ? '<span class="active-mark">已装备</span>' : `<button class="button button-small button-ghost" data-equip="${id}">装备</button>`}</span></div>`;
  }).join("");
  const guRows = state.guIds.map((id) => {
    const gu = getGu(id);
    return `<div class="item-row"><span class="item-icon">${escapeHtml(gu.icon)}</span><span class="item-main"><strong>${escapeHtml(gu.name)}</strong><small>${gu.type} · ${gu.school} · ${escapeHtml(gu.text)}</small></span><span class="item-side">${gu.rank}转<br>+${gu.power}</span></div>`;
  }).join("");
  const fusionOptions = state.guIds.map((id) => {
    const gu = getGu(id);
    return `<label class="fusion-option"><input type="checkbox" data-fusion-toggle="${id}" ${state.selectedFusion.includes(id) ? "checked" : ""} /> ${escapeHtml(gu.name)} · ${gu.school}</label>`;
  }).join("");
  $("#systemPanel").innerHTML = `<div class="panel-title"><strong>装备与蛊虫</strong><span>战力 ${Math.floor(battlePower(state))}</span></div><div class="item-list">${gearRows || '<div class="empty-panel">还没有装备。</div>'}</div><div class="panel-title" style="margin-top:15px"><strong>当前蛊虫 · ${state.guIds.length}</strong><span>炼·养·用</span></div><div class="item-list">${guRows || '<div class="empty-panel">请先在蛊室选择本命蛊。</div>'}</div><div class="fusion-box"><p>蛊虫融合 · 消耗 4 元石 + 1 蛊材</p><div class="fusion-options">${fusionOptions || '<span class="locked-text">还没有可融合的蛊虫。</span>'}</div><button class="button button-small" data-action="fuse" style="margin-top:9px">开始合炼</button></div>`;
}

function renderImmortal() {
  const rows = state.immortalGu.map((id) => {
    const gu = getImmortal(id);
    return `<div class="item-row"><span class="item-icon">${escapeHtml(gu.icon)}</span><span class="item-main"><strong>${escapeHtml(gu.name)}</strong><small>${gu.type} · ${gu.school} · ${escapeHtml(gu.text)}</small></span><span class="item-side">${gu.rank}转</span></div>`;
  }).join("");
  $("#systemPanel").innerHTML = `<div class="panel-title"><strong>仙蛊系统</strong><span>唯一性·高风险</span></div><p class="panel-note">仙蛊不能像凡蛊一样批量取得。六转之后，空窍、仙元与福地会成为新的门槛。副本中的残蜕可以提前改变你的命数，但不等同于完整仙蛊。</p><div class="item-list">${rows || '<div class="empty-panel">当前还没有仙蛊。修为达到六转，或探索高危副本后再来查看。</div>'}</div><div class="fusion-box"><p>仙凡门槛</p><span class="locked-text">当前修为：${RANK_NAMES[state.stats.rank]} · ${state.stats.rank >= 6 ? "已跨入仙道" : "仍在凡道"}</span></div>`;
}

function renderMoves() {
  const rows = Object.entries(MOVE_CATALOG).map(([id, move]) => {
    const unlocked = move.condition(state);
    const active = state.activeMove === id;
    if (unlocked && !state.killerMoves.includes(id)) state.killerMoves.push(id);
    return `<div class="item-row"><span class="item-icon">招</span><span class="item-main"><strong>${escapeHtml(move.name)} ${active ? '<span class="active-mark">· 当前</span>' : ""}</strong><small>${move.rank}转·${move.school} · ${escapeHtml(move.text)}</small></span><span class="item-side">${unlocked ? `耗 ${move.cost}<br><button class="button button-small button-ghost" data-use-move="${id}">催动</button>` : `<span class="locked-text">${move.rank}转解锁</span>`}</span></div>`;
  }).join("");
  $("#systemPanel").innerHTML = `<div class="panel-title"><strong>仙道杀招</strong><span>下一场战斗生效</span></div><p class="panel-note">杀招不会凭空创造战力。它会消耗真元，并把蛊虫、装备、修为与选择过的道路暂时拧成一股力量。</p><div class="item-list">${rows}</div>`;
}

function renderBlessed() {
  if (!state.blessedLand) {
    $("#systemPanel").innerHTML = `<div class="panel-title"><strong>福地系统</strong><span>未开启</span></div><div class="empty-panel">完成“青茅秘窟”副本后，残月福地会出现在这里。福地可以经营、交易，也会反过来要求你承担代价。</div>`;
    return;
  }
  const land = state.blessedLand;
  $("#systemPanel").innerHTML = `<div class="panel-title"><strong>${escapeHtml(land.name)}</strong><span>${land.contract ? "已认主" : "未认主"}</span></div><div class="stat-line"><span>稳定度</span><strong>${land.stability}%</strong></div><div class="mini-track"><span style="width:${land.stability}%"></span></div><div class="stat-line"><span>地灵亲和</span><strong>${land.spirit}%</strong></div><div class="mini-track will"><span style="width:${land.spirit}%"></span></div><div class="stat-line"><span>资源潮汐</span><strong>${land.resources}</strong></div><div class="quick-actions" style="margin-top:12px"><button class="button button-small button-soft" data-land-action="stabilize">修补</button><button class="button button-small button-soft" data-land-action="trade">采集</button><button class="button button-small" data-land-action="contract">认主</button></div><p class="panel-note" style="margin-top:10px">福地不是无限仓库。资源采集会降低稳定度，先经营再取用，才能让仙窍活下去。</p>`;
}

function renderAchievements() {
  const rows = ACHIEVEMENTS.map((achievement) => {
    const unlocked = state.achievements.includes(achievement.id);
    return `<div class="achievement ${unlocked ? "unlocked" : ""}"><span class="achievement-icon">${unlocked ? "✦" : "◇"}</span><span><strong>${escapeHtml(achievement.name)}</strong><small>${escapeHtml(unlocked ? achievement.text : "尚未解锁 · " + achievement.text)}</small></span></div>`;
  }).join("");
  $("#systemPanel").innerHTML = `<div class="panel-title"><strong>成就图谱</strong><span>${state.achievements.length} / ${ACHIEVEMENTS.length}</span></div><div class="item-list">${rows}</div>`;
}

function renderPanel() {
  document.querySelectorAll(".tab-button").forEach((button) => button.classList.toggle("active", button.dataset.tab === activeTab));
  if (activeTab === "inventory") renderInventory();
  if (activeTab === "immortal") renderImmortal();
  if (activeTab === "moves") renderMoves();
  if (activeTab === "blessed") renderBlessed();
  if (activeTab === "achievements") renderAchievements();
}

function render() {
  renderStats();
  renderScene();
  renderPanel();
}

document.addEventListener("click", (event) => {
  const choice = event.target.closest("[data-choice]");
  if (choice) {
    handleChoice(Number(choice.dataset.choice));
    return;
  }
  const tab = event.target.closest("[data-tab]");
  if (tab) {
    activeTab = tab.dataset.tab;
    renderPanel();
    return;
  }
  const equip = event.target.closest("[data-equip]");
  if (equip) {
    equipGear(equip.dataset.equip);
    return;
  }
  const move = event.target.closest("[data-use-move]");
  if (move) {
    useMove(move.dataset.useMove);
    return;
  }
  const land = event.target.closest("[data-land-action]");
  if (land) {
    landAction(land.dataset.landAction);
    return;
  }
  const action = event.target.closest("[data-action]");
  if (!action) return;
  const name = action.dataset.action;
  if (name === "save") saveState();
  if (name === "load") loadSavedGame();
  if (name === "newGame") newGame();
  if (name === "applyName") applyName();
  if (name === "rest") rest();
  if (name === "cultivate") cultivate();
  if (name === "openDungeon") openDungeon();
  if (name === "openLand") openLand();
  if (name === "fuse") fuseSelected();
});

document.addEventListener("change", (event) => {
  const toggle = event.target.closest("[data-fusion-toggle]");
  if (toggle) toggleFusion(toggle.dataset.fusionToggle, toggle.checked);
});

checkAchievements();
if (localStorage.getItem(SAVE_KEY)) updateSaveHint("已载入本地存档");
render();
