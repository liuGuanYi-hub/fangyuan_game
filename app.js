const SAVE_KEY = "qingmao_mud_save_v2";
const LEGACY_SAVE_KEY = "qingmao_mud_save_v1";
const META_SAVE_KEY = "qingmao_mud_meta_v1";
const SAVE_VERSION = 2;
const META_VERSION = 1;
const $ = (selector) => document.querySelector(selector);
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const escapeHtml = (value) => String(value).replace(/[&<>'"]/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;"
}[char]));
const result = (text, tone = "") => ({ text, tone });

const RANK_NAMES = ["", "一转", "二转", "三转", "四转", "五转", "六转", "七转", "八转", "九转"];
const STAGE_NAMES = ["初阶", "中阶", "高阶", "巅峰"];
const RANK_ORBS = ["", "一", "二", "三", "四", "五", "六", "七", "八", "九"];

const PROGRESSION_RULES = {
  1: { maxRank: 3, maxStage: 3, expScale: 0.32, cultivationExp: 6 },
  2: { maxRank: 4, maxStage: 3, maxStageByRank: { 4: 0 }, expScale: 0.38, cultivationExp: 6 },
  3: { maxRank: 6, maxStage: 3, expScale: 0.55, cultivationExp: 7 },
  4: { maxRank: 7, maxStage: 3, expScale: 0.62, cultivationExp: 7 },
  5: { maxRank: 8, maxStage: 3, expScale: 0.7, cultivationExp: 8 },
  6: { maxRank: 9, maxStage: 3, expScale: 0.4, cultivationExp: 6 }
};

function progressionRule(s) {
  return PROGRESSION_RULES[s?.volumeState?.current || 1] || PROGRESSION_RULES[1];
}

function maxStageFor(s, rank = s.stats.rank) {
  const rule = progressionRule(s);
  return rule.maxStageByRank?.[rank] ?? rule.maxStage;
}

function ensureRunSystems(s) {
  s.runClock = {
    day: 1,
    action: 0,
    actionsPerDay: 4,
    totalActions: 0,
    volumeActions: {},
    ...(s.runClock || {})
  };
  s.runClock.day = Math.max(1, Number(s.runClock.day) || 1);
  s.runClock.action = clamp(Number(s.runClock.action) || 0, 0, s.runClock.actionsPerDay - 1);
  s.runClock.actionsPerDay = Math.max(2, Number(s.runClock.actionsPerDay) || 4);
  s.runClock.totalActions = Math.max(0, Number(s.runClock.totalActions) || 0);
  s.runClock.volumeActions = { ...(s.runClock.volumeActions || {}) };
  const currentVolume = s.volumeState?.current || 1;
  if (typeof s.runClock.volumeActions[currentVolume] !== "number") {
    s.runClock.volumeActions[currentVolume] = s.runClock.totalActions;
  }
  s.worldState = { enemyAlert: 0, unresolvedFailures: 0, ...s.worldState };
  s.worldState.enemyAlert = clamp(Number(s.worldState.enemyAlert) || 0, 0, 10);
  s.worldState.unresolvedFailures = Math.max(0, Number(s.worldState.unresolvedFailures) || 0);
  s.activeEvents = Array.isArray(s.activeEvents) ? s.activeEvents : [];
  s.eventHistory = Array.isArray(s.eventHistory) ? s.eventHistory.slice(-30) : [];
  return s;
}

function expireRunEvents(s) {
  ensureRunSystems(s);
  const clock = s.runClock;
  const active = [];
  s.activeEvents.forEach((event) => {
    if (event.expiresAt >= clock.day) {
      active.push(event);
      return;
    }
    s.eventHistory.push({ ...event, status: "expired", resolvedAt: clock.day });
  });
  s.activeEvents = active;
  if (s.eventHistory.length > 30) s.eventHistory = s.eventHistory.slice(-30);
}

function triggerDailyEvent(s) {
  ensureRunSystems(s);
  const available = DAILY_EVENT_CATALOG.filter((event) => event.condition(s) && !s.activeEvents.some((active) => active.id === event.id));
  if (!available.length) return null;
  const event = available[(s.runClock.day - 1) % available.length];
  s.activeEvents.push({
    id: event.id,
    title: event.title,
    description: event.description,
    location: event.location,
    startedAt: s.runClock.day,
    expiresAt: s.runClock.day + event.duration
  });
  if (event.id === "shadowPursuit") s.worldState.enemyAlert = clamp(s.worldState.enemyAlert + 1, 0, 10);
  return `第${s.runClock.day}日事件：${event.title}。${event.description}`;
}

function advanceRunClock(s, cost = 1) {
  ensureRunSystems(s);
  if (s.ending || cost <= 0) return { logs: [] };
  const clock = s.runClock;
  const volume = s.volumeState?.current || 1;
  clock.totalActions += cost;
  clock.action += cost;
  clock.volumeActions[volume] = (clock.volumeActions[volume] || 0) + cost;
  const logs = [];
  while (clock.action >= clock.actionsPerDay) {
    clock.action -= clock.actionsPerDay;
    clock.day += 1;
    expireRunEvents(s);
    const eventLog = triggerDailyEvent(s);
    if (eventLog) logs.push(eventLog);
  }
  return { logs };
}

function resolveRunEvent(s, eventId) {
  ensureRunSystems(s);
  const eventIndex = s.activeEvents.findIndex((event) => event.id === eventId);
  if (eventIndex < 0) return result("这件事已经错过了最合适的处理时机。", "warn");
  const event = s.activeEvents[eventIndex];
  if (event.expiresAt < s.runClock.day) {
    expireRunEvents(s);
    return result("你赶到时，只看见灯火已经熄灭。", "warn");
  }
  const finish = (text, tone = "good", changes = {}) => {
    s.activeEvents.splice(eventIndex, 1);
    s.eventHistory.push({ ...event, status: "resolved", resolvedAt: s.runClock.day });
    s.worldState.unresolvedFailures = Math.max(0, s.worldState.unresolvedFailures - (changes.failures || 0));
    modify(s, changes);
    return result(text, tone);
  };
  if (event.id === "caravanDistress") {
    if (s.inventory.yuan < 3) return result("你没有三块元石支付护卫和药材，商队只能继续在雨线外等待。", "warn");
    s.inventory.yuan -= 3;
    s.flags.caravanDistressResolved = true;
    updateRelationship(s, "weiyang", { affinity: 6, trust: 5, relation: "限时救援盟约", event: "响应商队求援" });
    return finish("你把三块元石换成药材和一条安全路。商队没有记住你的慷慨，只记住你在最晚的时刻仍然赶到了。", "good", { reputation: 7, merit: 6 });
  }
  if (event.id === "clanSupply") {
    if (s.inventory.materials < 1) return result("族库要的是实物蛊材，不是空口的忠诚。", "warn");
    s.inventory.materials -= 1;
    s.flags.clanSupplyResolved = true;
    updateRelationship(s, "guyue_fangzheng", { affinity: 4, trust: 3, event: "补上族库缺口" });
    return finish("你把最后一份合用蛊材交进族库，家老没有夸你，只把你的名字从待观察名单上划掉。", "good", { reputation: 5, will: 4 });
  }
  if (event.id === "shadowPursuit") {
    if (s.stats.insight < 6 && !s.flags.hiddenRoute) return result("你还看不清追踪者的落脚点，贸然迎上去只会把自己送进影子里。", "warn");
    s.flags.shadowPursuitResolved = true;
    s.worldState.enemyAlert = Math.max(0, s.worldState.enemyAlert - 2);
    return finish("你用一段假路线把窥视者引向空巷。魔道没有消失，只是暂时失去了你的坐标。", "warn", { insight: 5, will: -6 });
  }
  if (event.id === "rescueSignal") {
    if (s.stats.health < Math.ceil(s.stats.maxHealth * 0.35)) return result("你自身的伤势还没有稳住，暂时无法赶去回应那盏灯。", "warn");
    s.flags.rescueSignalResolved = true;
    updateRelationship(s, "weiyang", { affinity: 5, trust: 4, relation: "灯火救援线", event: "回应山外救援信号" });
    return finish("你沿着三短一长的灯火找到失散的脚夫。回程多花了一日，但商队营地从此多了一条愿意收留伤者的规矩。", "good", { reputation: 6, merit: 8, will: -4 });
  }
  return finish("你处理了一件没有写进账本的急事。", "good");
}

function ensureProgression(s) {
  s.progression = {
    volumeCap: s.volumeState?.current || 1,
    deathCount: 0,
    fatalEvents: [],
    firstVolumeWolfTideDeath: false,
    milestones: [],
    humanBeastBurialUsed: false,
    stoneApertureUsed: false,
    secondApertureRoute: false,
    fixedTravelRoute: false,
    fourTurnReady: false,
    legacySandbox: false,
    rankBeforeReset: null,
    breakthroughPrepCount: 0,
    immortalZombie: false,
    wisdomGuSupport: false,
    wisdomDeductions: 0,
    zombieAlliance: false,
    immortalEconomyReady: false,
    thirdVolumeAftermath: false,
    shadowSectTrust: 0,
    dreamRealmContact: false,
    supremeFetusClue: false,
    immortalBodyReady: false,
    yitianBattleStarted: false,
    yitianBattleWon: false,
    yitianBattleRoute: null,
    bodySwapRoute: null,
    bodySwapCompleted: false,
    supremeImmortalBody: false,
    volume4BodyExit: false,
    fourthVolumeRoute: null,
    fifthVolumeEntry: false,
    shadowSuccession: false,
    supremeApertureAwakened: false,
    heavenCourtPursuit: false,
    fateWarPrepared: false,
    humanWillNetwork: 0,
    fifthVolumeMiddleStarted: false,
    blackFanCaveEntered: false,
    blackFanInheritance: false,
    reverseRiverRoute: null,
    persistenceGuClue: false,
    wuYiSeaIdentity: null,
    wuYiDreamEntry: false,
     shadowInheritanceRoute: null,
     shadowSectLegacy: false,
     fifthVolumeLateStarted: false,
     superDreamStage: 0,
     superDreamRoute: null,
     superDreamComplete: false,
     superDreamFailureCount: 0,
     dragonPalaceEntered: false,
     dragonPalaceRoute: null,
     dragonPalaceInheritance: false,
     wuShuaiAwakened: false,
     qihaiContact: false,
     qihaiRoute: null,
     qihaiAlliance: false,
     qihaiTruth: false,
     fateWarStage: 0,
     fateWarRoute: null,
     redLotusEcho: false,
     fateGuDestroyed: false,
     fiveRegionBarrierBroken: false,
     fifthVolumeComplete: false,
     sixthVolumeStarted: false,
     qiTideStage: 0,
     qiTideRoute: null,
     qiGongFruitCount: 0,
     qiTideDamage: 0,
     crazyDemonStage: 0,
     crazyDemonRoute: null,
     crazyDemonMap: false,
     venerableRevivalStage: 0,
     venerableRevivalRoute: null,
     venerableRevivalSupport: [],
     threeVenerablesStage: 0,
     threeVenerablesRoute: null,
     starConstellationPressure: 0,
     giantSunPressure: 0,
     limitlessEcho: false,
     paradiseHumanity: false,
     sixthVolumeCheckpoint: false,
     originalEndpointReached: false,
     continuationPackStarted: false,
     continuationStage: 0,
     continuationRoute: null,
     continuationFaction: null,
     continuationPact: false,
     continuationSeed: false,
     continuationGateOpened: false,
     continuationConflictStage: 0,
     continuationOutcome: null,
     continuationEndpoint: false,
     continuationPack2Started: false,
     continuationPack2Stage: 0,
     continuationPack2Route: null,
     continuationPack2Faction: null,
     continuationPack2TrialCount: 0,
     continuationPack2Contract: false,
     continuationPack2Outcome: null,
     continuationPack2Endpoint: false,
     sixthBattleFailureCount: 0,
     ninthTurnRefinementStarted: false,
     ninthTurnRefinementStage: 0,
     ninthTurnRefinementRoute: null,
     ninthTurnRefinementHeat: 0,
     ninthTurnRefinementFailureCount: 0,
     ninthTurnRefinementReady: false,
     ninthTurnRefinementComplete: false,
     ninthTurnRefinementOutcome: null,
     ninthTurnRefinementReturnEnding: null,
     volumeActionCounts: {},
     paceRecords: [],
     ...(s.progression || {})
  };
  s.progression.milestones = s.progression.milestones || [];
  s.progression.fatalEvents = s.progression.fatalEvents || [];
  s.progression.breakthroughPrepCount = s.progression.breakthroughPrepCount || 0;
  s.progression.venerableRevivalSupport = s.progression.venerableRevivalSupport || [];
  s.progression.volumeActionCounts = s.progression.volumeActionCounts || {};
  s.progression.paceRecords = s.progression.paceRecords || [];
  return s.progression;
}

function stageExpFor(rank, stage) {
  return 80 + (rank - 1) * 22 + stage * 18;
}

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
  jadeBone: { name: "玉骨蛊", rank: 3, type: "凡蛊", school: "力道·防御", icon: "甲", power: 30, text: "白玉入骨，令肉身与空窍互相承托。" },
  shadowNeedle: { name: "影钉蛊", rank: 1, type: "凡蛊", school: "影道", icon: "钉", power: 12, text: "把一缕影子钉在地面，适合侦查、伏击与撤退。" },
  frostThread: { name: "寒丝蛊", rank: 1, type: "凡蛊", school: "冰道", icon: "丝", power: 13, text: "凝住一线寒意，能在危险来临前替主人争取半步。" }
};

const IMMORTAL_CATALOG = {
  cicadaRemnant: { name: "春秋蝉残蜕", rank: 6, type: "仙蛊残蜕", school: "宙道", icon: "时", text: "不是完整仙蛊，却仍能在绝境中撬动一次命数。" },
  residualMoon: { name: "残月仙蛊", rank: 6, type: "六转仙蛊", school: "月道", icon: "仙", text: "以残月福地的月华道痕为根，适合经营与杀伐。" },
  fixedTravel: { name: "定仙游", rank: 6, type: "六转仙蛊", school: "宙道", icon: "游", text: "以空间锚点穿梭五域，但必须依靠仙元催动。" },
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

const META_UNLOCK_CATALOG = {
  shadowNeedle: { id: "shadowNeedle", name: "影钉蛊·开局候选", type: "新蛊虫", cost: 4, description: "下一局开局获得影钉蛊，增加侦查与撤退路线。" },
  frostThread: { id: "frostThread", name: "寒丝蛊·开局候选", type: "新蛊虫", cost: 5, description: "下一局开局获得寒丝蛊，增加冰道与危险预警路线。" },
  bloodShadowDungeon: { id: "bloodShadowDungeon", name: "血影古战场", type: "新副本", cost: 8, description: "在第一卷副本地图中开启第四条高危探索路线。" },
  daoSeed: { id: "daoSeed", name: "道痕初积", type: "开局道痕", cost: 6, description: "下一局开局获得少量洞察与空窍稳定度。" },
  openingSupply: { id: "openingSupply", name: "遗产物资箱", type: "开局资源", cost: 5, description: "下一局开局获得少量元石与蛊材。" },
  fangzhengToken: { id: "fangzhengToken", name: "方正旧盟·开局线索", type: "角色专属", cost: 7, role: "fangyuan", description: "方源开局时获得古月方正的旧盟线索，提前开放一次人道回访。" },
  iceDeadline: { id: "iceDeadline", name: "冰魄期限·开局线索", type: "角色专属", cost: 7, role: "bainingbing", description: "白凝冰开局时获得十绝体期限线索，减少一次试探成本。" },
  merchantLedger: { id: "merchantLedger", name: "商路旧账·开局线索", type: "角色专属", cost: 7, role: "shangxinci", description: "商心慈开局时获得一份旧账，提前开放商队交易与救援回访。" }
};

const LOCATION_CATALOG = {
  school: { id: "school", name: "学堂", location: "古月山寨·学堂", tag: "洞察", description: "听一堂不增加修为的基础课，换取线索与心志。", condition: (s) => (s.volumeState?.current || 1) === 1 },
  clanVault: { id: "clanVault", name: "族库", location: "古月山寨·族库", tag: "资源", description: "按家族权限领取或兑换一份有限物资。", condition: (s) => (s.volumeState?.current || 1) <= 2 },
  taskHall: { id: "taskHall", name: "任务阁", location: "古月山寨·任务阁", tag: "任务", description: "查看当前区域的委托，不立即推进主线。", condition: () => true },
  tradingGround: { id: "tradingGround", name: "交易场", location: "古月山寨·交易场", tag: "交易", description: "用元石和蛊材换取路线资源与阵营信誉。", condition: () => true },
  caravanCamp: { id: "caravanCamp", name: "商队营地", location: "南疆商路·临时营地", tag: "回访", description: "处理商队、人情与战斗失败留下的伤势。", condition: (s) => (s.volumeState?.current || 1) <= 2 || Boolean(s.flags.merchantPath) }
};

const DAILY_EVENT_CATALOG = [
  { id: "caravanDistress", title: "商队求援", location: "tradingGround", duration: 2, condition: (s) => (s.volumeState?.current || 1) <= 2, description: "一支商队在雨线上失去护卫，正在寻找愿意承担风险的人。" },
  { id: "clanSupply", title: "族库缺口", location: "clanVault", duration: 2, condition: (s) => (s.volumeState?.current || 1) === 1, description: "族库药材短缺，家老正在寻找能补上缺口的蛊师。" },
  { id: "shadowPursuit", title: "魔道窥视", location: "tradingGround", duration: 2, condition: (s) => (s.stats.demon || 0) >= 2 || (s.worldState?.enemyAlert || 0) >= 2, description: "陌生影子在交易场外徘徊，继续拖延会让敌人更容易锁定你。" },
  { id: "rescueSignal", title: "山外救援信号", location: "caravanCamp", duration: 2, condition: (s) => (s.volumeState?.current || 1) <= 2, description: "远处有人点起三短一长的灯火，等待一支不一定会到来的援手。" }
];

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
  demon: { id: "demon", title: "青茅魔影", subtitle: "你带走了能带走的一切，连月光都没能照见你的回头。", text: "古月山寨的山门在身后缩成一粒尘。你知道这条路会越来越冷，但冷也有冷的好处：至少没有人能用温情替你做决定。", tone: "魔道·独行" },
  death: { id: "death", title: "命陨途中", subtitle: "这条路没有替弱者保留第二次机会。", text: "你留下的不是一个可以继续推进的结局，而是一笔会改变山寨、商队和后来者的死亡记录。若想走到更远处，只能重新开始，并在下一局为每一次冒险准备足够的代价。", tone: "死亡·本局终止", location: "命数断崖" }
};

const NPC_CATALOG = {
  fangyuan: { id: "fangyuan", name: "方源", avatar: "源", faction: "古月山寨·游离者", stance: "冷静观望", text: "永远在把别人今天的选择，换算成自己明天的筹码。" },
  bainingbing: { id: "bainingbing", name: "白凝冰", avatar: "冰", faction: "白家山寨·战斗者", stance: "危险游离", text: "她把每一次濒死都当作确认自我的方式。" },
  shangxinci: { id: "shangxinci", name: "商心慈", avatar: "慈", faction: "商队与商家城·经营者", stance: "善意中立", text: "她相信人心可以成为一支队伍的护城河。" },
  guyue_fangzheng: { id: "guyue_fangzheng", name: "古月方正", avatar: "正", faction: "古月山寨·学堂", stance: "家族成长", text: "他在兄长的阴影和家族的期待之间寻找自己的名字。" },
  tie_ruonan: { id: "tie_ruonan", name: "铁若男", avatar: "铁", faction: "正道势力·铁家", stance: "追查真相", text: "她相信证据与责任，却也必须面对正道规则的裂缝。" },
  weiyang: { id: "weiyang", name: "魏央", avatar: "魏", faction: "商家城·护卫", stance: "可靠审慎", text: "他会先观察你如何对待弱者，再决定是否把后背交给你。" },
  heiloulan: { id: "heiloulan", name: "黑楼兰", avatar: "黑", faction: "北原·黑家与王庭", stance: "复仇强硬", text: "她把王庭当作复仇的棋盘，也把每一名盟友的底线记在心里。" },
  taibai_yunsheng: { id: "taibai_yunsheng", name: "太白云生", avatar: "白", faction: "北原·散修", stance: "守护中立", text: "他不愿用别人的死换自己的仙途，却总被局势逼着选择先救谁。" },
  mo_ya: { id: "mo_ya", name: "墨瑶意志", avatar: "墨", faction: "真阳楼·残意", stance: "执念利用", text: "她藏在真传与楼层之间，愿意用半真半假的记忆换取一次重见天日。" },
  yingwuxie: { id: "yingwuxie", name: "影无邪", avatar: "影", faction: "影宗·魂道分魂", stance: "宿命筹谋", text: "他不把自己当作一个完整的人，只把每一段残魂都当作可以继续完成的任务。" },
  wushuai: { id: "wushuai", name: "吴帅", avatar: "帅", faction: "东海·龙宫", stance: "梦道谋局", text: "他把龙宫当作一场等待醒来的梦，也把异人和人族的未来拆成可以重新组合的分身。" },
  qihai_ancestor: { id: "qihai_ancestor", name: "气海老祖", avatar: "气", faction: "东海·气海洞天", stance: "异人共主", text: "他以气海为名聚拢异人，却不愿让任何人看清自己究竟代表哪一方天地。" },
  longgong: { id: "longgong", name: "龙公", avatar: "龙", faction: "天庭·龙公", stance: "宿命守门", text: "他相信宿命应当归位，也相信自己可以替天地承担所有不容失败的命令。" },
  fengjiuge: { id: "fengjiuge", name: "凤九歌", avatar: "凤", faction: "中洲·凤九歌", stance: "歌道观世", text: "他的歌声能替天庭压住一场战局，也能在某个无人注意的音节里留下自己的判断。" },
  juyang_immortal: { id: "juyang_immortal", name: "巨阳仙尊", avatar: "阳", faction: "长生天·气运道", stance: "气运霸道", text: "他把北原和气运都视作可以下注的筹码，却不会轻易放弃任何一张底牌。" },
  star_constellation: { id: "star_constellation", name: "星宿仙尊", avatar: "星", faction: "天庭·智道", stance: "秩序推演", text: "她把天庭的每一次补救都写进更大的推演，也必须面对宿命崩毁后的未知。" },
  limitless_demon: { id: "limitless_demon", name: "无极魔尊", avatar: "极", faction: "疯魔窟·求真残响", stance: "推演求真", text: "他的遗留推演不承诺安全，只承诺把天地尚未回答的问题继续推到尽头。" },
  paradise_earth: { id: "paradise_earth", name: "乐土仙尊", avatar: "乐", faction: "人道·异人遗志", stance: "众生救赎", text: "他的遗志不替众生决定方向，只想让异人和凡人都保留选择方向的机会。" }
};

const START_RELATIONSHIPS = {
  fangyuan: {
    bainingbing: { affinity: 38, trust: 12, relation: "危险同盟", note: "互相欣赏，也互相准备着下杀手。" },
    guyue_fangzheng: { affinity: -8, trust: 0, relation: "兄弟裂痕", note: "血缘还在，选择已经开始分叉。" },
    shangxinci: { affinity: 8, trust: 4, relation: "未相识", note: "商家城的名字暂时只存在于情报里。" },
    tie_ruonan: { affinity: -18, trust: 0, relation: "调查对象", note: "她正在追查贾金生之死。" },
    weiyang: { affinity: 0, trust: 0, relation: "未相识", note: "尚未在商家城交汇。" }
  },
  bainingbing: {
    fangyuan: { affinity: 32, trust: 6, relation: "宿敌", note: "只有他可能理解你的寒意，也只有他值得你先杀。" },
    guyue_fangzheng: { affinity: 0, trust: 0, relation: "陌生", note: "古月山寨的另一个天才与自己无关。" },
    shangxinci: { affinity: 2, trust: 0, relation: "未相识", note: "商路上的温柔暂时无法吸引你。" },
    tie_ruonan: { affinity: 18, trust: 8, relation: "互相利用", note: "她想借你的力量，你也需要她的情报。" },
    weiyang: { affinity: -4, trust: 0, relation: "观察", note: "护卫的谨慎只会让你更想试探。" }
  },
  shangxinci: {
    fangyuan: { affinity: 4, trust: 0, relation: "未相识", note: "商队传闻里有一个不肯吃亏的少年。" },
    bainingbing: { affinity: -2, trust: 0, relation: "未相识", note: "她的战斗名声还没有传到你的货车边。" },
    guyue_fangzheng: { affinity: 4, trust: 3, relation: "远方同龄人", note: "你听过古月山寨的学堂故事。" },
    tie_ruonan: { affinity: 10, trust: 4, relation: "正道往来", note: "她的家族信誉可以换来一条护送路线。" },
    weiyang: { affinity: 28, trust: 16, relation: "护卫与雇主", note: "他愿意保护商队，但还在观察你如何用钱。" }
  }
};

const QUEST_CATALOG = {
  fangyuan_first_advantage: { id: "fangyuan_first_advantage", title: "先手的三条线", type: "主线", volume: 1, npcId: "guyue_fangzheng", availableTo: ["fangyuan"], goal: "在开窍大典前建立一条可靠的人情或情报线。", reward: "古月方正关系线提前开放", expiresAfter: 6 },
  fangyuan_iron_trace: { id: "fangyuan_iron_trace", title: "铁家来客的视线", type: "隐藏", volume: 1, npcId: "tie_ruonan", availableTo: ["fangyuan"], goal: "在铁若男锁定你之前，决定提供假线索还是换取交易。", reward: "调查线分支", expiresAfter: 10 },
  bai_ice_trial: { id: "bai_ice_trial", title: "冰魄试炼", type: "主线", volume: 1, npcId: "fangyuan", availableTo: ["bainingbing"], goal: "完成冰壁与寒泉试炼，决定方源是宿敌还是可利用的对手。", reward: "方源关系分支", expiresAfter: 6 },
  bai_tie_pact: { id: "bai_tie_pact", title: "铁家借刀", type: "支线", volume: 1, npcId: "tie_ruonan", availableTo: ["bainingbing"], goal: "在铁家情报和方源动向之间做一次取舍。", reward: "正道调查线分支", expiresAfter: 12 },
  shang_caravan_rescue: { id: "shang_caravan_rescue", title: "商队不弃人", type: "主线", volume: 1, npcId: "weiyang", availableTo: ["shangxinci"], goal: "在商队抵达商家城前完成一次救援或公开分账。", reward: "魏央信任与商家城入口", expiresAfter: 6 },
  shang_trade_pact: { id: "shang_trade_pact", title: "一纸商路盟约", type: "支线", volume: 1, npcId: "tie_ruonan", availableTo: ["shangxinci"], goal: "用交易、救援或正道信誉换取一条安全商路。", reward: "正道与商队双重关系线", expiresAfter: 12 }
};

const VOLUME_CATALOG = [
  { id: 1, title: "魔性不改", subtitle: "青茅山脱身", location: "青茅山、古月山寨", goal: "完成开窍、家族博弈、狼潮与离开故土的第一卷检查点。", gate: "完成当前角色的第一卷主线，并在终幕落子。" },
  { id: 2, title: "魔子出山", subtitle: "三王山与狐仙福地", location: "白骨山、商队、商家城、三叉山", goal: "在南疆资源竞争中建立商路或传承优势，取得狐仙福地入口。", gate: "继承第一卷卷末存档，保留至少一条 NPC 关系线。" },
  { id: 3, title: "魔头乱世", subtitle: "王庭与真阳楼", location: "狐仙福地、北原、王庭福地", goal: "以身份伪装卷入王庭之争，摧毁真阳楼并承受仙僵化。", gate: "完成狐仙福地入口与三王传承任务。" },
  { id: 4, title: "魔君纵横", subtitle: "影宗与至尊仙体", location: "北原、东海、琅琊福地、义天山", goal: "经营仙僵资源、破解影宗布局，完成至尊仙胎蛊换身。", gate: "继承六转仙僵、智慧蛊助力和真阳楼战后状态。" },
  { id: 5, title: "魔王雄霸", subtitle: "五域与宿命大战", location: "五域、两天、光阴长河、天庭", goal: "在天意与天庭围剿下扩张人意，推动宿命蛊毁灭。", gate: "拥有至尊仙体，并完成影宗或多域资源线。" },
  { id: 6, title: "魔尊永生", subtitle: "尊者复活与三尊争霸", location: "五域两天、疯魔窟、三尊战场", goal: "经历气潮、疯魔窟和尊者复活，推进至原文收录的三尊战场节点。", gate: "宿命蛊毁灭，五域界壁消散，第六卷入口开启。" }
];

const CONTINUATION_PACKAGE = {
  id: "independent_continuation_v1",
  title: "独立续写包·界外新局",
  label: "原创内容，不属于原文收录主线",
  description: "从三尊战场之后继续推演五域新秩序，路线、阵营和结算均为本项目独立创作。"
};

const CONTINUATION_PACKAGE_2 = {
  id: "independent_continuation_v2",
  title: "独立续写包·边界回响",
  label: "原创内容，不属于原文收录主线",
  description: "承接第一包的五域新秩序，继续处理界外潮汐、第二道标与新阵营契约。"
};

const VOLUME_QUESTS = {
  volume2_caravan: { id: "volume2_caravan", title: "商队出山", type: "卷主线", volume: 2, npcId: "shangxinci", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "护送商队穿过白骨山，决定救援、交易或夺取货物。", reward: "商家城入口与商心慈关系线", unlockText: "第一卷卷末存档", expiresAfter: null },
  volume2_three_kings: { id: "volume2_three_kings", title: "三王传承与狐仙福地", type: "卷主线", volume: 2, npcId: "bainingbing", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "完成三王传承竞争，取得狐仙福地的稳定入口。", reward: "力道路线、定仙游与福地经营", unlockText: "完成商队出山", expiresAfter: null },
  volume3_wangting: { id: "volume3_wangting", title: "常山阴的王庭棋局", type: "卷主线", volume: 3, npcId: "weiyang", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "在北原建立常山阴身份，处理部落、王庭和个人真名的冲突。", reward: "北原身份与战争声望", unlockText: "取得狐仙福地入口", expiresAfter: null },
  volume3_true_sun: { id: "volume3_true_sun", title: "真阳楼崩解", type: "卷主线", volume: 3, npcId: "tie_ruonan", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "在多方争夺中摧毁八十八角真阳楼，选择公开、偷取或牺牲。", reward: "六转仙僵与智慧蛊助力", unlockText: "完成王庭棋局", expiresAfter: null },
  volume3_immortal_economy: { id: "volume3_immortal_economy", title: "仙僵资源账", type: "支线", volume: 3, npcId: "mo_ya", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "在仙窍失去生机后，建立一条可以持续供养智慧蛊和仙僵之身的资源线。", reward: "智道推演、僵盟契约或福地供养状态", unlockText: "完成仙僵化", expiresAfter: null },
  volume4_shadow: { id: "volume4_shadow", title: "影宗与仙僵困局", type: "卷主线", volume: 4, npcId: "fangyuan", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "处理僵盟、梦境和影宗残部的交易，找到摆脱仙僵的解法。", reward: "至尊仙胎蛊线索", unlockText: "真阳楼战后存档", expiresAfter: null },
  volume4_immortal_body: { id: "volume4_immortal_body", title: "义天山换身", type: "卷主线", volume: 4, npcId: "bainingbing", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "在义天山大战中完成至尊仙胎蛊夺取与身体置换。", reward: "至尊仙体与影宗追杀状态", unlockText: "完成影宗与仙僵困局", expiresAfter: null },
  volume5_fate_war: { id: "volume5_fate_war", title: "宿命终战", type: "卷主线", volume: 5, npcId: "tie_ruonan", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "组织五域人意，承受天意与天庭围剿，推动宿命蛊毁灭。", reward: "五域界壁消散与第六卷入口", unlockText: "拥有至尊仙体", expiresAfter: null },
  volume5_human_will: { id: "volume5_human_will", title: "五域人意盟约", type: "支线", volume: 5, npcId: "shangxinci", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "用救援、交易和阵营信誉建立跨域人意网络。", reward: "NPC 生存率与大爱盟分支", unlockText: "宿命终战进行中", expiresAfter: null },
  volume5_black_fan: { id: "volume5_black_fan", title: "黑凡洞天与楚度", type: "卷主线", volume: 5, npcId: "heiloulan", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "取得黑凡真传的资源与宙道线索，决定以洞天、楚度或北原盟约进入下一段战争。", reward: "黑凡洞天资源点与宙道线索", unlockText: "第五卷入口开放", expiresAfter: null },
  volume5_reverse_river: { id: "volume5_reverse_river", title: "逆流河与坚持蛊", type: "支线", volume: 5, npcId: "taibai_yunsheng", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "在逆流河的回溯压力中保住盟友、交易或坚持蛊线索。", reward: "坚持蛊线索与光阴长河风险状态", unlockText: "宿命或人意线索成立", expiresAfter: null },
  volume5_wu_yi_sea: { id: "volume5_wu_yi_sea", title: "武遗海与南疆梦境", type: "卷主线", volume: 5, npcId: "tie_ruonan", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "以武家身份、人意盟约或影宗暗线进入南疆超级梦境。", reward: "武遗海身份与梦境探索资格", unlockText: "黑凡洞天、逆流河或五域人意线成立", expiresAfter: null },
  volume5_shadow_inheritance: { id: "volume5_shadow_inheritance", title: "影宗继承与落魄谷", type: "卷主线", volume: 5, npcId: "yingwuxie", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "处理紫山真君、影无邪、白凝冰和黑楼兰之间的影宗继承分歧。", reward: "影宗遗产、落魄谷供养与多身份分支", unlockText: "召回影宗残部", expiresAfter: null },
  volume5_super_dream: { id: "volume5_super_dream", title: "武遗海完整超级梦境", type: "卷主线", volume: 5, npcId: "yingwuxie", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "穿过阵道、暗道和人意三层梦境，决定梦境资源由谁承担、谁带走。", reward: "梦境境界、龙宫入口与宿命战场筹码", unlockText: "完成武遗海入口与影宗继承", expiresAfter: null },
  volume5_dragon_palace: { id: "volume5_dragon_palace", title: "龙宫与吴帅梦种", type: "卷主线", volume: 5, npcId: "wushuai", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "进入东海龙宫，处理吴帅分身、梦道遗产和异人未来的取舍。", reward: "龙宫梦道遗产与吴帅独立结局条件", unlockText: "完成完整超级梦境", expiresAfter: null },
  volume5_qihai: { id: "volume5_qihai", title: "气海老祖与异人盟约", type: "卷主线", volume: 5, npcId: "qihai_ancestor", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "查清气海老祖的真身与布局，决定与异人结盟、揭破或交易。", reward: "气海盟约、真身情报与宿命战场支援", unlockText: "龙宫路线或五域人意线成立", expiresAfter: null },
  volume5_fate_war_final: { id: "volume5_fate_war_final", title: "中洲宿命大战", type: "卷主线", volume: 5, npcId: "longgong", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "经过炼蛊大会、凤九歌歌道和红莲后手，让众生人意冲击宿命蛊。", reward: "宿命蛊毁灭、五域界壁消散与第六卷入口", unlockText: "完成超级梦境、龙宫和气海线索", expiresAfter: null },
  volume6_crazy_demon: { id: "volume6_crazy_demon", title: "气潮与疯魔窟", type: "卷主线", volume: 6, npcId: "limitless_demon", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "穿过气潮和疯魔窟，争夺尊者复活所需的战场主动权。", reward: "疯魔窟深层坐标与尊者战场权限", unlockText: "宿命蛊毁灭", expiresAfter: null },
  volume6_three_venerables: { id: "volume6_three_venerables", title: "三尊战场", type: "卷主线", volume: 6, npcId: "juyang_immortal", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "在三尊动态关系中推进至方源、巨阳战星宿的原文收录节点。", reward: "六卷版本检查点，不生成伪造的原文结局", unlockText: "完成气潮与疯魔窟", expiresAfter: null }
};
Object.assign(QUEST_CATALOG, VOLUME_QUESTS);

const NPC_ENDING_CATALOG = {
  guyue_fangzheng_guardian: {
    id: "guyue_fangzheng_guardian", npcId: "guyue_fangzheng", title: "古月方正·火种继承者", goal: "在兄长阴影与家族存亡之间保住自己的判断。", outcome: "他没有成为任何人的复制品，而是带着山寨留下的火种走向新的家族。", conditions: [
      { label: "建立古月人道联系", test: (s) => Boolean(s.flags.clanBond) || (s.npcs?.guyue_fangzheng?.affinity || 0) >= 20 },
      { label: "完成第一卷人道任务", test: (s) => s.quests?.fangyuan_first_advantage?.status === "completed" || Boolean(s.flags.guardianPath) }
    ]
  },
  bainingbing_free: {
    id: "bainingbing_free", npcId: "bainingbing", title: "白凝冰·冰魄自立", goal: "不把自己的终点交给宿命、家族或方源定义。", outcome: "她在冰壁之外留下自己的路标，既没有成为谁的影子，也没有把锋芒交给任何阵营。", conditions: [
      { label: "冰道或宿敌关系成立", test: (s) => Boolean(s.flags.icePath) || (s.npcs?.bainingbing?.affinity || 0) >= 25 },
      { label: "完成冰魄试炼", test: (s) => s.quests?.bai_ice_trial?.status === "completed" || Boolean(s.flags.demonPath) }
    ]
  },
  shangxinci_caravan: {
    id: "shangxinci_caravan", npcId: "shangxinci", title: "商心慈·商道护城", goal: "让商队、凡人和商家城的利益不再只能靠牺牲弱者维持。", outcome: "她把一支商队变成了一座会移动的城，契约之外仍然保留着人的名字。", conditions: [
      { label: "商路关系达到信任", test: (s) => Boolean(s.flags.merchantPath) || (s.npcs?.shangxinci?.trust || 0) >= 8 },
      { label: "完成救援或人意任务", test: (s) => s.quests?.shang_caravan_rescue?.status === "completed" || s.quests?.volume5_human_will?.status === "completed" || Boolean(s.flags.rescuePath) }
    ]
  },
  tie_ruonan_truth: {
    id: "tie_ruonan_truth", npcId: "tie_ruonan", title: "铁若男·证据之外", goal: "在正道规则、家族责任和真实证据之间做出自己的判断。", outcome: "她没有放弃追查，却开始追问谁有权定义正道，铁家因此多了一位不肯沉默的继承者。", conditions: [
      { label: "调查线被触发", test: (s) => Boolean(s.quests?.fangyuan_iron_trace) || Boolean(s.quests?.bai_tie_pact) },
      { label: "信任或正道声望达标", test: (s) => (s.npcs?.tie_ruonan?.trust || 0) >= 8 || s.stats.reputation >= 12 || s.quests?.volume5_fate_war?.status === "completed" }
    ]
  },
  weiyang_guard: {
    id: "weiyang_guard", npcId: "weiyang", title: "魏央·后背有人", goal: "在商队和大势力之间守住值得保护的人。", outcome: "他不再只是商家城的一把刀，而成为许多人敢于走上商路的理由。", conditions: [
      { label: "完成一次救援", test: (s) => Boolean(s.flags.rescuePath) || s.quests?.shang_caravan_rescue?.status === "completed" },
      { label: "魏央信任达到可靠", test: (s) => (s.npcs?.weiyang?.trust || 0) >= 20 || (s.npcs?.weiyang?.affinity || 0) >= 40 }
    ]
  },
  fangyuan_free: {
    id: "fangyuan_free", npcId: "fangyuan", title: "方源·先手之外", goal: "在重生、天意和自己的计算之间保留一条不被利用的路。", outcome: "他仍然冷酷，却不再把所有人都视为可替换的棋子；那一丝人意成为他自己的弱点，也是自由。", conditions: [
      { label: "完成至少一条六卷主线", test: (s) => [2, 3, 4, 5, 6].some((volume) => s.volumeState?.completed?.includes(volume)) },
      { label: "人意或命运路线成立", test: (s) => s.stats.reputation >= 20 || Boolean(s.flags.fatePath) || s.quests?.volume5_human_will?.status === "completed" }
    ]
  },
  heiloulan_war: {
    id: "heiloulan_war", npcId: "heiloulan", title: "黑楼兰·王庭遗志", goal: "在复仇、王庭和盟友之间保住自己的战争选择。", outcome: "她没有把王庭的胜负交给任何一个人，而是带着自己的军令和未偿的仇走向北原更深处。", conditions: [
      { label: "建立王庭盟约", test: (s) => Boolean(s.flags.blackLoulanAlliance) || (s.npcs?.heiloulan?.trust || 0) >= 12 },
      { label: "真阳楼战后仍在场", test: (s) => s.npcs?.heiloulan?.survival !== "死亡" && Boolean(s.flags.trueSunDestroyed) }
    ]
  },
  taibai_yunsheng_guardian: {
    id: "taibai_yunsheng_guardian", npcId: "taibai_yunsheng", title: "太白云生·升仙守护", goal: "在王庭战争和仙途中保住救人的底线。", outcome: "他带着升仙后的第一缕仙元回望北原，知道自己守住的不是某个人，而是一条仍然允许善意存在的路。", conditions: [
      { label: "在真阳楼前救援", test: (s) => Boolean(s.flags.taibaiRescue) },
      { label: "完成升仙护持", test: (s) => Boolean(s.flags.taibaiAscension) }
    ]
  },
  mo_ya_legacy: {
    id: "mo_ya_legacy", npcId: "mo_ya", title: "墨瑶意志·残意留痕", goal: "让被巨阳遗产困住的执念留下一个不再受楼层支配的出口。", outcome: "墨瑶没有真正复生，却把最后一段记忆从真阳楼中剥离，成为你进入更深仙道遗产时的一道危险提示。", conditions: [
      { label: "与墨瑶意志交易", test: (s) => Boolean(s.flags.moYaBargain) },
      { label: "见证真阳楼崩毁", test: (s) => Boolean(s.flags.trueSunDestroyed) }
    ]
  },
  yingwuxie_shadow: {
    id: "yingwuxie_shadow", npcId: "yingwuxie", title: "影无邪·残魂续命", goal: "让影宗的残魂在宿命与自我之间保住一条不被吞没的路。", outcome: "影无邪没有把自己交还给任何一具完整的肉身，他带着影宗留下的坐标继续追逐那场尚未结束的布局。", conditions: [
      { label: "影宗暗线成立", test: (s) => Boolean(s.flags.shadowSectDeal || s.flags.shadowSectClue) },
      { label: "梦境线留下出口", test: (s) => Boolean(s.progression?.dreamRealmContact || s.flags.dreamRealmContact) }
    ]
  },
  wushuai_dragon: {
    id: "wushuai_dragon", npcId: "wushuai", title: "吴帅·龙宫梦种", goal: "让吴帅的分身选择不被龙宫和宿命同时吞没。", outcome: "吴帅没有成为龙宫的一道旧命令，而是带着梦道分身把异人未来藏进了五域新的潮汐。", conditions: [
      { label: "进入龙宫梦境", test: (s) => Boolean(s.progression?.dragonPalaceEntered) },
      { label: "保留吴帅的分身选择", test: (s) => Boolean(s.progression?.wuShuaiAwakened || s.flags.wuShuaiIndependent || s.progression?.fateWarRoute === "dragonSacrifice") }
    ]
  },
  qihai_ancestor_legacy: {
    id: "qihai_ancestor_legacy", npcId: "qihai_ancestor", title: "气海老祖·异人留脉", goal: "在异人联盟、天庭布局和自身真身之间留下可被追问的选择。", outcome: "气海老祖没有把异人变成一支无名军队，他留下的气海盟约允许异人在宿命崩毁后拥有自己的方向。", conditions: [
      { label: "接触气海老祖", test: (s) => Boolean(s.progression?.qihaiContact) },
      { label: "完成真身或异人盟约分支", test: (s) => Boolean(s.progression?.qihaiTruth || s.progression?.qihaiAlliance) }
    ]
  },
  longgong_fate: {
    id: "longgong_fate", npcId: "longgong", title: "龙公·宿命守门人", goal: "让龙公面对宿命之外仍然存在的众生选择。", outcome: "龙公守住了自己的职责，却第一次承认宿命并不能替所有人回答代价。", conditions: [
      { label: "进入中洲宿命战场", test: (s) => (s.progression?.fateWarStage || 0) >= 1 },
      { label: "宿命蛊受到人意冲击", test: (s) => Boolean(s.progression?.fateGuDestroyed || s.flags.longGongDefeated) }
    ]
  },
  fengjiuge_song: {
    id: "fengjiuge_song", npcId: "fengjiuge", title: "凤九歌·歌中留缝", goal: "在天庭的歌声与个人判断之间保住一处不被命令抹去的音节。", outcome: "凤九歌的歌声仍然响彻中洲，却在最关键的转调处替众生留下一条不被宿命写死的缝隙。", conditions: [
      { label: "在宿命大战中与凤九歌交锋", test: (s) => Boolean(s.flags.fengJiGeSong || (s.progression?.fateWarStage || 0) >= 2) },
      { label: "保留人意或个人判断", test: (s) => Boolean(s.progression?.humanWillNetwork || s.flags.fengJiGePersonalChoice || s.progression?.fateWarRoute === "humanWill") }
    ]
  },
  juyang_immortal_luck: {
    id: "juyang_immortal_luck", npcId: "juyang_immortal", title: "巨阳仙尊·气运下注", goal: "让巨阳的气运不只服务于胜负，也面对五域众生的代价。", outcome: "巨阳仍然把气运握在手里，却承认北原之外也有不能被一笔勾销的选择。", conditions: [
      { label: "穿过气潮并接入长生天气运", test: (s) => Boolean((s.progression?.qiTideStage || 0) >= 1 && ((s.progression?.giantSunPressure || 0) > 0 || s.progression?.venerableRevivalRoute === "giantSun")) },
      { label: "在三尊战场留下下注", test: (s) => s.progression?.threeVenerablesRoute === "giantSun" || s.progression?.originalEndpointReached === true }
    ]
  },
  star_constellation_order: {
    id: "star_constellation_order", npcId: "star_constellation", title: "星宿仙尊·秩序之外", goal: "让星宿的推演承认宿命崩毁后仍有无法提前计算的人意。", outcome: "星宿没有放下天庭，却把一处未知写进了推演边缘：未来不能只由旧秩序替众生决定。", conditions: [
      { label: "进入尊者复活战场", test: (s) => (s.progression?.venerableRevivalStage || 0) >= 1 },
      { label: "三尊战场改变推演", test: (s) => Boolean((s.progression?.starConstellationPressure || 0) > 0 || s.progression?.threeVenerablesRoute === "humanWill" || s.progression?.originalEndpointReached) }
    ]
  },
  limitless_demon_truth: {
    id: "limitless_demon_truth", npcId: "limitless_demon", title: "无极魔尊·推演未尽", goal: "让疯魔窟的推演继续逼问天地，而不是被某一尊者提前封死。", outcome: "疯魔窟没有给出终极答案，却把一条仍在增长的推演裂缝留给后来者。", conditions: [
      { label: "取得疯魔窟深层坐标", test: (s) => Boolean(s.progression?.crazyDemonMap || s.progression?.limitlessEcho) },
      { label: "保留无极推演裂缝", test: (s) => Boolean(s.progression?.limitlessEcho || s.progression?.threeVenerablesRoute === "limitless" || s.progression?.originalEndpointReached) }
    ]
  },
  paradise_earth_humanity: {
    id: "paradise_earth_humanity", npcId: "paradise_earth", title: "乐土仙尊·众生留路", goal: "让异人与凡人在气潮和尊者战场中保留活路。", outcome: "乐土的遗志没有替众生选定未来，却让更多名字穿过气潮，进入宿命崩毁后的新天地。", conditions: [
      { label: "在气潮中护住众生", test: (s) => Boolean(s.progression?.paradiseHumanity || s.progression?.humanWillNetwork) },
      { label: "把人道带入三尊战场", test: (s) => s.progression?.threeVenerablesRoute === "humanWill" || Boolean(s.progression?.originalEndpointReached && s.progression?.humanWillNetwork) }
    ]
  }
};

function createVolumeState() {
  return { current: 1, unlocked: [1], completed: [], history: [] };
}

function createNpcEndingState() {
  return Object.fromEntries(Object.values(NPC_ENDING_CATALOG).map((ending) => [ending.id, { id: ending.id, status: "pending", conditions: [], evaluatedAt: 0 }]));
}

function relationshipTier(affinity) {
  if (affinity >= 70) return "深度同盟";
  if (affinity >= 40) return "信任";
  if (affinity <= -60) return "死敌";
  if (affinity <= -20) return "敌对";
  return "往来";
}

function createNpcState(characterId) {
  const starts = START_RELATIONSHIPS[characterId] || {};
  return Object.fromEntries(Object.entries(NPC_CATALOG)
    .filter(([id]) => id !== characterId)
    .map(([id, npc]) => {
      const start = starts[id] || { affinity: 0, trust: 0, relation: "陌生", note: "还没有发生足以改变关系的事件。" };
      return [id, { affinity: start.affinity, trust: start.trust, relation: start.relation, note: start.note, status: "在场", survival: "在场", goalProgress: 0, lastEvent: "开局" }];
    }));
}

function createQuestState(questId, startedAt = 0) {
  const quest = QUEST_CATALOG[questId];
  if (!quest) return null;
  return { id: questId, status: "active", progress: 0, startedAt, expiresAfter: quest.expiresAfter || null };
}

function createInitialQuests(characterId) {
  return Object.fromEntries(Object.values(QUEST_CATALOG)
    .filter((quest) => quest.volume === 1 && quest.availableTo.includes(characterId) && quest.type !== "隐藏")
    .map((quest) => [quest.id, createQuestState(quest.id, 0)]));
}

function updateRelationship(s, npcId, changes = {}) {
  if (!s.npcs?.[npcId]) return;
  const relationship = s.npcs[npcId];
  if (typeof changes.affinity === "number") relationship.affinity = clamp(relationship.affinity + changes.affinity, -100, 100);
  if (typeof changes.trust === "number") relationship.trust = clamp(relationship.trust + changes.trust, -100, 100);
  if (changes.relation) relationship.relation = changes.relation;
  else if (typeof changes.affinity === "number" && !relationship.relation.includes("宿敌") && !relationship.relation.includes("兄弟")) relationship.relation = relationshipTier(relationship.affinity);
  if (changes.note) relationship.note = changes.note;
  if (changes.survival) relationship.survival = changes.survival;
  if (changes.survivalEvent) relationship.survivalEvent = changes.survivalEvent;
  relationship.lastEvent = changes.event || "新的选择";
}

function setNpcSurvival(s, npcId, survival, event) {
  if (!s.npcs?.[npcId]) return;
  updateRelationship(s, npcId, { survival, survivalEvent: event, event });
}

function startQuest(s, questId) {
  if (!QUEST_CATALOG[questId] || s.quests?.[questId]) return;
  s.quests[questId] = createQuestState(questId, s.history.length);
}

function advanceQuest(s, questId, amount = 1) {
  const quest = s.quests?.[questId];
  if (!quest || quest.status !== "active") return;
  const definition = QUEST_CATALOG[questId];
  quest.progress = clamp(quest.progress + amount, 0, 1);
  if (quest.progress >= 1) {
    quest.status = "completed";
    s.questHistory = s.questHistory || [];
    s.questHistory.push({ id: questId, outcome: "completed", at: s.history.length });
    if (definition.npcId) updateRelationship(s, definition.npcId, { trust: 8, event: `完成任务：${definition.title}` });
  }
}

function failExpiredQuests(s) {
  Object.values(s.quests || {}).forEach((quest) => {
    if (quest.status !== "active" || !quest.expiresAfter) return;
    if (s.history.length - quest.startedAt > quest.expiresAfter) {
      quest.status = "failed";
      s.questHistory = s.questHistory || [];
      s.questHistory.push({ id: quest.id, outcome: "failed", at: s.history.length });
    }
  });
}

function unlockVolume(s, volume) {
  if (!VOLUME_CATALOG.some((item) => item.id === volume)) return;
  s.volumeState = s.volumeState || createVolumeState();
  if (!s.volumeState.unlocked.includes(volume)) s.volumeState.unlocked.push(volume);
  s.volumeState.current = Math.max(s.volumeState.current, volume);
  ensureProgression(s).volumeCap = s.volumeState.current;
  Object.values(QUEST_CATALOG)
    .filter((quest) => quest.volume === volume && quest.availableTo.includes(s.characterId))
    .forEach((quest) => startQuest(s, quest.id));
}

function completeVolume(s, volume) {
  s.volumeState = s.volumeState || createVolumeState();
  ensureRunSystems(s);
  if (!s.volumeState.completed.includes(volume)) {
    s.volumeState.completed.push(volume);
    s.volumeState.history.push({ volume, at: s.history.length });
  }
  const nextVolume = volume + 1;
  if (typeof s.runClock.volumeActions[nextVolume] !== "number") s.runClock.volumeActions[nextVolume] = 0;
  unlockVolume(s, volume + 1);
}

function evaluateNpcEndings(s) {
  s.npcEndings = s.npcEndings || createNpcEndingState();
  Object.values(NPC_ENDING_CATALOG).forEach((ending) => {
    const npc = s.npcs?.[ending.npcId];
    if (!npc) return;
    const conditions = ending.conditions.map((condition) => ({ label: condition.label, met: Boolean(condition.test(s)) }));
    const status = npc.survival === "死亡" ? "failed" : conditions.every((condition) => condition.met) ? "achieved" : "pending";
    s.npcEndings[ending.id] = { id: ending.id, status, conditions, evaluatedAt: s.history.length };
    npc.endingStatus = status;
    npc.goalProgress = Math.round((conditions.filter((condition) => condition.met).length / conditions.length) * 100);
  });
  return s.npcEndings;
}

const CHARACTER_PROFILES = {
  fangyuan: {
    id: "fangyuan",
    name: "方源",
    title: "重生的魔道蛊师",
    faction: "古月山寨·游离者",
    avatar: "源",
    summary: "用五百年记忆换取先手，在家族与命数的夹缝里为自己开路。",
    tags: ["信息差", "炼道", "多路线"],
    startHint: "古月山寨 · 开窍大典前夜",
    welcome: "你选择了方源。重生不是答案，只是比别人早一步看见问题。",
    initial: {}
  },
  bainingbing: {
    id: "bainingbing",
    name: "白凝冰",
    title: "北冥冰魄体的天才",
    faction: "白家山寨·战斗者",
    avatar: "冰",
    summary: "以战斗验证存在，在十绝体的死亡压力下寻找属于自己的破局之路。",
    tags: ["战斗", "北冥冰魄体", "十绝体", "宿敌线"],
    startHint: "白家山寨 · 冰壁试炼",
    welcome: "你选择了白凝冰。若天地注定要你燃尽，那就先让它记住冰裂的声音。",
    initial: {
      stats: { rank: 3, stage: 3, exp: 0, nextExp: stageExpFor(3, 3), health: 112, maxHealth: 112, primeval: 72, maxPrimeval: 82, will: 64, insight: 5, reputation: 2, demon: 1, merit: 10, luck: 2 },
      aperture: { grade: "甲等", capacity: 72, stability: 48, essence: 72 },
      inventory: { yuan: 24, materials: 4 },
      equipment: { weapon: "boneKnife", armor: "windBoots", accessory: "jadeRing" },
      ownedGear: ["boneKnife", "moonRobe", "jadeRing", "windBoots"],
      guIds: ["ironbone", "jade"],
      flags: { bainingbingStart: true, forcePath: true, tenExtremeBody: true, northDarkIceSoul: true }
    },
    scenes: {
      opening: {
        chapter: "第一幕 · 白家山寨",
        location: "白家山寨·冰壁",
        meta: "北冥冰魄体 · 风雪将至",
        title: "冰壁之下",
        intro: () => `<p>白家山寨的冰壁在夜色里泛着蓝光。你站在裂痕前，听见体内的北冥冰魄体像一座正在下沉的雪山。</p><p>别人把天才当作祝福，你只知道这份资质正在一点点缩短你的时间。<span class="scene-emphasis">活下去，或者把死亡也炼成一场足够漂亮的战斗。</span></p>`,
        choices: [
          { label: "独自走向冰壁深处", tag: "战斗", description: "用寒气淬炼蛊虫，先把身体的崩坏压回去。", next: "awakening", effect: (s) => { s.flags.icePath = true; advanceQuest(s, "bai_ice_trial"); updateRelationship(s, "fangyuan", { affinity: -3, event: "独自迎向冰壁" }); modify(s, { insight: 3, will: -6, merit: 5 }); gainExp(s, 18, "cultivation"); return result("你让寒气贯入经脉。疼痛没有消失，只是暂时学会了服从。", "warn"); } },
          { label: "接受白家长老的试探", tag: "家族", description: "换取资源和身份，却让白家更早看清你的危险。", next: "awakening", effect: (s) => { s.flags.clanBond = true; advanceQuest(s, "bai_ice_trial"); updateRelationship(s, "tie_ruonan", { affinity: 4, trust: 2, event: "接受家族试探" }); modify(s, { reputation: 8, will: 5, luck: 2 }); gainExp(s, 16); return result("长老递来一枚冰纹令牌。你接下它，也记住了递令牌的人站在谁的一边。", "good"); } },
          { label: "追问十绝体的最后期限", tag: "逆命", description: "提前触碰死亡真相，获得洞察但积累更多心志压力。", next: "awakening", effect: (s) => { s.flags.hiddenRoute = true; startQuest(s, "bai_tie_pact"); updateRelationship(s, "fangyuan", { affinity: 6, trust: 3, relation: "值得一战", event: "追问十绝体期限" }); modify(s, { insight: 8, will: -12, demon: 2 }); gainExp(s, 22); return result("答案比传闻更冷：你的时间不是一条河，而是一块正在融化的冰。", "bad"); } }
        ]
      },
      awakening: {
        chapter: "第二幕 · 冰魄试炼",
        location: "白家山寨·寒泉",
        meta: "二转高阶 · 本命蛊淬炼",
        title: "让寒意先低头",
        intro: () => `<p>寒泉从冰壁底部涌出，白家蛊师把一只只蛊虫投入泉眼，等待它们在极寒中筛出真正的主人。</p><p>你已经拥有比同龄人更锋利的刀，却还没有决定这把刀要为谁出鞘。</p>`,
        choices: [
          { label: "以战意压住寒泉", tag: "战斗", description: "提升心志与战斗经验，继续沿战斗路线推进。", next: "firstGu", effect: (s) => { s.flags.iceTrial = true; modify(s, { will: 8, merit: 8, demon: 1 }); gainExp(s, 22, "cultivation"); return result("寒泉在你脚下结成一圈裂纹。你没有胜过它，只是让它承认你暂时不会倒下。", "good"); } },
          { label: "记下每一名蛊师的破绽", tag: "洞察", description: "减少眼前消耗，为后续关系与背叛线留下情报。", next: "firstGu", effect: (s) => { s.flags.iceIntel = true; modify(s, { insight: 10, will: -3, luck: 2 }); gainExp(s, 20); return result("你没有急着出手。寒泉边的每一次呼吸，都变成了未来可以交易的情报。", "good"); } }
        ]
      },
      firstGu: {
        chapter: "第三幕 · 冰室蛊匣",
        location: "白家山寨·冰室",
        meta: "本命蛊选择 · 白家试炼",
        title: "冰室里的锋刃",
        intro: () => `<p>冰室中没有月光，只有三道被寒气封存的蛊影。它们不问你是否会死，只问你愿意用什么方式活到下一场战斗。</p>`,
        choices: [
          { label: "炼化旋风蛊，先夺身位", tag: "风道", description: "让战斗更快，也为之后的追杀和撤退留下余地。", next: "moonwell", effect: (s) => { grantGu(s, "wind"); s.flags.windPath = true; modify(s, { insight: 3 }); gainExp(s, 20); return result("旋风蛊绕着冰室转了一圈，像一枚终于找到出口的刀。", "good"); } },
          { label: "炼化白玉蛊，承受更多反噬", tag: "防御", description: "增加容错，适合与十绝体压力和高危副本周旋。", next: "moonwell", effect: (s) => { grantGu(s, "jade"); modify(s, { will: 6, health: 8 }); gainExp(s, 20); return result("白玉蛊贴上经脉。你没有变得更自由，却暂时更难被击倒。", "good"); } }
        ]
      }
    }
  },
  shangxinci: {
    id: "shangxinci",
    name: "商心慈",
    title: "商路上的人心守护者",
    faction: "商队与商家城·经营者",
    avatar: "慈",
    summary: "从一支风雨飘摇的商队开始，用信誉、交易和救援重新定义力量。",
    tags: ["经营", "人道", "交易线"],
    startHint: "南疆商路 · 商队遇袭前",
    welcome: "你选择了商心慈。有人把人心当作弱点，你要让它成为一支队伍活下去的理由。",
    initial: {
      stats: { rank: 1, stage: 0, exp: 0, nextExp: 80, health: 92, maxHealth: 92, primeval: 40, maxPrimeval: 52, will: 78, insight: 4, reputation: 12, demon: 0, merit: 8, luck: 9 },
      aperture: { grade: "丙等", capacity: 38, stability: 68, essence: 38 },
      inventory: { yuan: 28, materials: 2 },
      guIds: ["wine", "echo"],
      flags: { merchantPath: true, merchantSeed: true, clanBond: true }
    },
    scenes: {
      opening: {
        chapter: "第一幕 · 南疆商路",
        location: "南疆商路·雨棚",
        meta: "商队遇袭前 · 信誉未定",
        title: "把一盏灯递给谁",
        intro: () => `<p>雨水沿着商队的油布往下淌。货箱里装着蛊材、药草和足够让几户人家过冬的粮食，队伍里的人却在争论遇袭时该先保哪一箱货。</p><p>你没有最强的修为，也没有一把能替所有人做决定的刀。你能拿出来的，只有一句话，以及别人愿不愿意相信这句话。</p>`,
        choices: [
          { label: "先清点伤员，再决定货物", tag: "救援", description: "牺牲一部分行程效率，换取队伍信任与隐藏救援线。", next: "awakening", effect: (s) => { s.flags.rescuePath = true; advanceQuest(s, "shang_caravan_rescue"); updateRelationship(s, "weiyang", { affinity: 8, trust: 10, relation: "共同救援", event: "先救伤员" }); s.inventory.yuan = Math.max(0, s.inventory.yuan - 3); modify(s, { reputation: 10, will: 8, merit: 6 }); gainExp(s, 14); return result("你把最贵的货箱留在雨里，先让伤员喝到热水。队伍没有立刻变强，却愿意在下一次命令前等你说完。", "good"); } },
          { label: "用货物换取沿途护卫", tag: "交易", description: "支付元石与蛊材，提前建立商路盟约。", next: "awakening", effect: (s) => { s.flags.tradePath = true; advanceQuest(s, "shang_caravan_rescue"); updateRelationship(s, "weiyang", { affinity: 5, trust: 4, relation: "护卫与雇主", event: "用货物换护卫" }); s.inventory.yuan = Math.max(0, s.inventory.yuan - 5); s.inventory.materials += 1; modify(s, { luck: 5, insight: 4 }); gainExp(s, 16); return result("你没有讨价还价太久。护卫接过货契，也把下一处安全落脚点写进了你的账本。", "good"); } },
          { label: "趁混乱记下每个人的私账", tag: "情报", description: "获得交易筹码，但会让一部分人开始提防你。", next: "awakening", effect: (s) => { s.flags.merchantIntel = true; startQuest(s, "shang_trade_pact"); updateRelationship(s, "weiyang", { affinity: -8, trust: -4, relation: "互相提防", event: "记录商队私账" }); modify(s, { insight: 11, reputation: -3, demon: 1 }); gainExp(s, 18); return result("你记下了谁欠谁一条命，也记下了谁愿意在背后推别人一把。商路的账从来不只用元石结算。", "warn"); } }
        ]
      },
      awakening: {
        chapter: "第二幕 · 商队立契",
        location: "南疆商路·临时营地",
        meta: "经营路线 · 人情与资源",
        title: "一纸货契，几条人命",
        intro: () => `<p>雨停后，队伍在临时营地重新分配货物。有人想把亏损压到脚夫身上，有人想用一批药材换取附近蛊师的保护。</p><p>你可以把商队经营成一架更快的车，也可以让它成为一群人在乱世里互相托底的地方。</p>`,
        choices: [
          { label: "公开账目，按伤势重新分配", tag: "人道", description: "提高人望，降低短期收益，开启救援和 NPC 个人任务。", next: "firstGu", effect: (s) => { s.flags.openLedger = true; modify(s, { reputation: 8, will: 6, merit: 5, yuan: -2 }); gainExp(s, 20); return result("你把账本摊在所有人面前。有人不满意，但没有人能再说自己的损失被藏起来了。", "good"); } },
          { label: "以货换路，先把商队送到商家城", tag: "交易", description: "加快推进，积累元石，但会留下未解决的人情债。", next: "firstGu", effect: (s) => { s.flags.fastTrade = true; s.inventory.yuan += 6; modify(s, { luck: 4, insight: 5, reputation: 2 }); gainExp(s, 22); return result("货契落印，商路重新开动。有人说你太会算，也有人开始把下一笔生意交给你。", "good"); } },
          { label: "救下被追杀的陌生蛊师", tag: "隐藏", description: "承担追杀风险，可能换来一条正道或魔道关系线。", next: "firstGu", effect: (s) => { s.flags.rescuedGusMaster = true; modify(s, { reputation: 6, will: -5, merit: 10, luck: 3 }); gainExp(s, 24); return result("你让陌生人藏进药材车。商队多了一名不能公开姓名的客人，也多了一条未来可能改变阵营的线。", "warn"); } }
        ]
      },
      firstGu: {
        chapter: "第三幕 · 商队蛊匣",
        location: "南疆商路·货车内",
        meta: "本命蛊选择 · 交易与护送",
        title: "蛊匣里的三种答案",
        intro: () => `<p>商队把几只蛊虫放进了你的货车。它们的价值可以写在账本上，但真正决定路线的，是你会先用它们保护谁。</p>`,
        choices: [
          { label: "留下酒虫，稳住队伍真元", tag: "食道", description: "提升续航与交易线的资源效率。", next: "moonwell", effect: (s) => { grantGu(s, "wine"); s.flags.winePath = true; modify(s, { reputation: 3, will: 4 }); gainExp(s, 20); return result("酒虫在掌心翻身。你想到的不是如何击杀敌人，而是如何让下一段路上还有人能出手。", "good"); } },
          { label: "收下回声蛊，记录商路秘密", tag: "情报", description: "增强侦查和隐藏任务发现能力。", next: "moonwell", effect: (s) => { grantGu(s, "echo"); s.flags.echoPath = true; modify(s, { insight: 8, will: -2 }); gainExp(s, 20); return result("回声蛊把车轮、脚步和低声争吵都收进了壳里。你的账本从今天起有了听见秘密的耳朵。", "good"); } }
        ]
      }
    }
  }
};

function getCharacterProfile(characterId) {
  return CHARACTER_PROFILES[characterId] || CHARACTER_PROFILES.fangyuan;
}

function freshState(characterId = "fangyuan", name = "") {
  const profile = getCharacterProfile(characterId);
  const initial = profile.initial || {};
  return {
    version: SAVE_VERSION,
    playerName: name || profile.name,
    characterId: profile.id,
    characterName: profile.name,
    characterTitle: profile.title,
    faction: profile.faction,
    currentNode: "opening",
    returnNode: "opening",
    location: profile.startHint.split(" · ")[0],
    stats: {
      rank: 1, stage: 0, exp: 0, nextExp: 80,
      health: 100, maxHealth: 100,
      primeval: 48, maxPrimeval: 60,
      will: 55, maxWill: 100,
      insight: 0, reputation: 0, demon: 0, merit: 0, luck: 4,
      ...initial.stats
    },
    aperture: { grade: "丙等", capacity: 44, stability: 58, essence: 44, ...initial.aperture },
    inventory: { yuan: 18, materials: 3, ...initial.inventory },
    equipment: { weapon: "boneKnife", armor: "moonRobe", accessory: "jadeRing", ...initial.equipment },
    ownedGear: [...(initial.ownedGear || ["boneKnife", "moonRobe", "jadeRing"])],
    guIds: [...(initial.guIds || [])],
    immortalGu: [...(initial.immortalGu || [])],
    fusedGu: [...(initial.fusedGu || [])],
    killerMoves: [...(initial.killerMoves || ["moonSlash"])],
    activeMove: initial.activeMove || "moonSlash",
    selectedFusion: [],
    flags: { characterStart: true, ...(initial.flags || {}) },
    npcs: createNpcState(profile.id),
    quests: createInitialQuests(profile.id),
    volumeState: createVolumeState(),
    progression: {
      volumeCap: 1,
      deathCount: 0,
      fatalEvents: [],
      firstVolumeWolfTideDeath: false,
      milestones: [],
      humanBeastBurialUsed: false,
      stoneApertureUsed: false,
      secondApertureRoute: false,
      fixedTravelRoute: false,
      fourTurnReady: false,
      legacySandbox: false,
      rankBeforeReset: null,
      breakthroughPrepCount: 0,
      immortalZombie: false,
      wisdomGuSupport: false,
      wisdomDeductions: 0,
      zombieAlliance: false,
      immortalEconomyReady: false,
      thirdVolumeAftermath: false,
      shadowSectTrust: 0,
      dreamRealmContact: false,
      supremeFetusClue: false,
      immortalBodyReady: false,
      yitianBattleStarted: false,
      yitianBattleWon: false,
      yitianBattleRoute: null,
      bodySwapRoute: null,
      bodySwapCompleted: false,
      supremeImmortalBody: false,
      volume4BodyExit: false,
      fourthVolumeRoute: null,
      fifthVolumeEntry: false,
      shadowSuccession: false,
      supremeApertureAwakened: false,
      heavenCourtPursuit: false,
      fateWarPrepared: false,
      humanWillNetwork: 0,
      fifthVolumeMiddleStarted: false,
      blackFanCaveEntered: false,
      blackFanInheritance: false,
      reverseRiverRoute: null,
      persistenceGuClue: false,
      wuYiSeaIdentity: null,
       wuYiDreamEntry: false,
       shadowInheritanceRoute: null,
       shadowSectLegacy: false,
       fifthVolumeLateStarted: false,
       superDreamStage: 0,
       superDreamRoute: null,
       superDreamComplete: false,
       superDreamFailureCount: 0,
       dragonPalaceEntered: false,
       dragonPalaceRoute: null,
       dragonPalaceInheritance: false,
       wuShuaiAwakened: false,
       qihaiContact: false,
       qihaiRoute: null,
       qihaiAlliance: false,
       qihaiTruth: false,
       fateWarStage: 0,
       fateWarRoute: null,
       redLotusEcho: false,
       fateGuDestroyed: false,
       fiveRegionBarrierBroken: false,
       fifthVolumeComplete: false,
       sixthVolumeStarted: false,
       qiTideStage: 0,
       qiTideRoute: null,
       qiGongFruitCount: 0,
       qiTideDamage: 0,
       crazyDemonStage: 0,
       crazyDemonRoute: null,
       crazyDemonMap: false,
       venerableRevivalStage: 0,
       venerableRevivalRoute: null,
       venerableRevivalSupport: [],
       threeVenerablesStage: 0,
       threeVenerablesRoute: null,
       starConstellationPressure: 0,
       giantSunPressure: 0,
       limitlessEcho: false,
       paradiseHumanity: false,
       sixthVolumeCheckpoint: false,
       originalEndpointReached: false,
       continuationPackStarted: false,
       continuationStage: 0,
       continuationRoute: null,
       continuationFaction: null,
       continuationPact: false,
       continuationSeed: false,
       continuationGateOpened: false,
       continuationConflictStage: 0,
       continuationOutcome: null,
       continuationEndpoint: false,
       continuationPack2Started: false,
       continuationPack2Stage: 0,
       continuationPack2Route: null,
       continuationPack2Faction: null,
       continuationPack2TrialCount: 0,
       continuationPack2Contract: false,
       continuationPack2Outcome: null,
       continuationPack2Endpoint: false,
       sixthBattleFailureCount: 0,
       ninthTurnRefinementStarted: false,
       ninthTurnRefinementStage: 0,
       ninthTurnRefinementRoute: null,
       ninthTurnRefinementHeat: 0,
       ninthTurnRefinementFailureCount: 0,
       ninthTurnRefinementReady: false,
       ninthTurnRefinementComplete: false,
       ninthTurnRefinementOutcome: null,
       ninthTurnRefinementReturnEnding: null,
       volumeActionCounts: {},
       paceRecords: []
     },
    npcEndings: createNpcEndingState(),
    lastCompletedVolume: 0,
    questHistory: [],
    dungeonClears: [],
    blessedLand: null,
    sceneLog: [],
    history: [],
    achievements: [],
    buffs: { nextPower: 0 },
    runClock: { day: 1, action: 0, actionsPerDay: 4, totalActions: 0, volumeActions: { 1: 0 } },
    worldState: { enemyAlert: 0, unresolvedFailures: 0 },
    activeEvents: [],
    eventHistory: [],
    ending: null
  };
}

function createMetaProgression() {
  return {
    version: META_VERSION,
    daoMarks: 0,
    lifetimeDaoMarks: 0,
    totalDeaths: 0,
    unlocked: [],
    deathHistory: []
  };
}

function loadMetaProgression() {
  const fallback = createMetaProgression();
  try {
    const raw = localStorage.getItem(META_SAVE_KEY);
    if (!raw) return fallback;
    const saved = JSON.parse(raw);
    if (!saved || saved.version !== META_VERSION) return fallback;
    const validIds = new Set(Object.keys(META_UNLOCK_CATALOG));
    return {
      ...fallback,
      ...saved,
      unlocked: Array.isArray(saved.unlocked) ? saved.unlocked.filter((id) => validIds.has(id)) : [],
      deathHistory: Array.isArray(saved.deathHistory) ? saved.deathHistory.slice(-30) : []
    };
  } catch (error) {
    return fallback;
  }
}

function saveMetaProgression() {
  try {
    localStorage.setItem(META_SAVE_KEY, JSON.stringify(metaProgression));
  } catch (error) {
    updateSaveHint("跨局遗产暂时无法写入浏览器");
  }
}

function isMetaUnlocked(id) {
  return metaProgression.unlocked.includes(id);
}

function availableDungeonCount(s) {
  return 3 + (isMetaUnlocked("bloodShadowDungeon") ? 1 : 0);
}

function applyMetaUnlocks(s) {
  if (isMetaUnlocked("shadowNeedle")) grantGu(s, "shadowNeedle");
  if (isMetaUnlocked("frostThread")) grantGu(s, "frostThread");
  if (isMetaUnlocked("daoSeed")) {
    modify(s, { insight: 3 });
    s.aperture.stability = clamp((s.aperture.stability || 0) + 5, 0, 100);
    s.flags.metaDaoSeed = true;
  }
  if (isMetaUnlocked("openingSupply")) {
    s.inventory.yuan += 6;
    s.inventory.materials += 1;
    s.flags.metaSupply = true;
  }
  if (s.characterId === "fangyuan" && isMetaUnlocked("fangzhengToken")) {
    s.flags.clanBond = true;
    s.flags.fangzhengLegacyClue = true;
    updateRelationship(s, "guyue_fangzheng", { affinity: 6, trust: 4, relation: "旧盟线索", event: "跨局遗产带回旧盟线索" });
  }
  if (s.characterId === "bainingbing" && isMetaUnlocked("iceDeadline")) {
    s.flags.hiddenRoute = true;
    s.flags.iceDeadlineClue = true;
    modify(s, { insight: 4, will: -3 });
  }
  if (s.characterId === "shangxinci" && isMetaUnlocked("merchantLedger")) {
    s.flags.merchantIntel = true;
    s.flags.merchantLedger = true;
    s.inventory.yuan += 3;
    updateRelationship(s, "weiyang", { affinity: 4, trust: 3, relation: "旧账互认", event: "跨局遗产带回商路旧账" });
  }
}

function calculateDeathLegacy(s) {
  const progression = ensureProgression(s);
  const volume = s.volumeState?.current || 1;
  const completedQuests = Object.values(s.quests || {}).filter((quest) => quest.status === "completed").length;
  const rankDepth = Math.max(1, (s.stats.rank - 1) * 2 + s.stats.stage);
  const volumeDepth = Math.max(0, volume - 1) * 2;
  const trackedActions = Math.max(s.history?.length || 0, s.runClock?.totalActions || 0);
  const actionDepth = Math.min(10, Math.floor(trackedActions / 4));
  const questDepth = Math.min(6, completedQuests);
  const dungeonDepth = Math.min(6, (s.dungeonClears?.length || 0) * 2);
  const milestoneDepth = Math.min(8, progression.milestones.length);
  const endpointDepth = progression.originalEndpointReached ? 10 : 0;
  const raw = rankDepth + volumeDepth + actionDepth + questDepth + dungeonDepth + milestoneDepth + endpointDepth;
  const daoMarks = clamp(1 + Math.floor(raw / 3), 1, 30);
  return {
    daoMarks,
    sources: [
      { label: "修为深度", value: rankDepth },
      { label: "卷内进度", value: volumeDepth + actionDepth },
      { label: "任务与探索", value: questDepth + dungeonDepth },
      { label: "关键节点", value: milestoneDepth + endpointDepth }
    ].filter((source) => source.value > 0),
    volume,
    rank: s.stats.rank,
    stage: s.stats.stage,
    deathReason: s.deathRecord?.reason || "unknown"
  };
}

function settleDeathLegacy(s) {
  if (s.deathLegacy?.settled) return s.deathLegacy;
  const settlement = calculateDeathLegacy(s);
  metaProgression.daoMarks += settlement.daoMarks;
  metaProgression.lifetimeDaoMarks += settlement.daoMarks;
  metaProgression.totalDeaths += 1;
  metaProgression.deathHistory.push({ ...settlement, at: Date.now() });
  if (metaProgression.deathHistory.length > 30) metaProgression.deathHistory = metaProgression.deathHistory.slice(-30);
  s.deathLegacy = { ...settlement, settled: true, claimedUnlocks: [] };
  saveMetaProgression();
  return s.deathLegacy;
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

function promoteRank(s, rank, stage = 0) {
  s.stats.rank = rank;
  s.stats.stage = stage;
  s.stats.exp = 0;
  s.stats.nextExp = stageExpFor(rank, stage);
  s.stats.maxPrimeval += rank >= 6 ? 18 : 10;
  s.stats.primeval = s.stats.maxPrimeval;
  s.stats.maxHealth += 8;
  s.stats.health = s.stats.maxHealth;
  s.aperture.stability = clamp(s.aperture.stability + 5, 0, 100);
  if (rank >= 6) s.flags.immortalGate = true;
}

function canAutoAdvanceRank(s, nextRank) {
  const volume = s.volumeState?.current || 1;
  const progression = ensureProgression(s);
  if (volume === 1 && s.characterId === "fangyuan" && nextRank === 3) return progression.humanBeastBurialUsed;
  if (volume === 2 && nextRank === 4) return progression.fourTurnReady;
  if (volume === 6 && nextRank === 9) return false;
  return true;
}

function gainExp(s, amount, source = "story") {
  const progression = ensureProgression(s);
  if (!["cultivation", "combat", "fusion"].includes(source)) {
    s.stats.insight += Math.max(1, Math.floor(amount / 12));
    return;
  }
  const rule = progressionRule(s);
  const scaledAmount = Math.max(1, Math.round(amount * (rule.expScale || 1)));
  s.stats.exp += scaledAmount;
  while (s.stats.exp >= s.stats.nextExp) {
    const maxStage = maxStageFor(s);
    if (s.stats.stage < maxStage) {
      s.stats.exp -= s.stats.nextExp;
      s.stats.stage += 1;
      s.stats.nextExp = stageExpFor(s.stats.rank, s.stats.stage);
      continue;
    }
    const nextRank = s.stats.rank + 1;
    if (s.stats.rank >= rule.maxRank || !canAutoAdvanceRank(s, nextRank)) {
      const overflow = Math.max(0, s.stats.exp - (s.stats.nextExp - 1));
      if (overflow > 0) {
        s.stats.insight += Math.max(1, Math.floor(overflow / 6));
        if (overflow >= 12) s.inventory.materials += Math.floor(overflow / 12);
        progression.cappedOverflow = (progression.cappedOverflow || 0) + overflow;
      }
      s.stats.exp = s.stats.nextExp - 1;
      progression.cappedAt = `${s.stats.rank}-${s.stats.stage}`;
      break;
    }
    s.stats.exp -= s.stats.nextExp;
    promoteRank(s, nextRank, 0);
  }
  s.stats.exp = clamp(s.stats.exp, 0, s.stats.nextExp - 1);
}

function useHumanBeastBurial(s) {
  const progression = ensureProgression(s);
  if (s.characterId !== "fangyuan" || s.volumeState?.current !== 1) return result("这条血腥秘方只在青茅山卷末的方源路线中成立。", "warn");
  if (progression.humanBeastBurialUsed) return result("人兽葬生蛊已经吞入空窍，不能重复合炼。", "warn");
  if (s.stats.rank !== 2 || s.stats.stage !== 3) return result("人兽葬生蛊只为二转巅峰蛊师打开三转之门。", "warn");
  if (!s.flags.humanBeastRecipe) return result("你还没有找到人兽葬生蛊的完整秘方。", "warn");
  if (s.inventory.materials < 5 || s.inventory.yuan < 12) return result("合炼人兽葬生蛊还缺少蛊材或元石。", "warn");
  s.inventory.materials -= 5;
  s.inventory.yuan -= 12;
  progression.humanBeastBurialUsed = true;
  progression.milestones.push("人兽葬生蛊·二转巅峰升三转");
  s.flags.humanBeastBurial = true;
  promoteRank(s, 3, 0);
  modify(s, { health: -18, will: -16, stability: -12 });
  return result("人兽葬生蛊在空窍中化开，黑红真元冲破晶膜。你以二转巅峰之身，强行踏入三转初阶。", "warn");
}

function useStoneAperture(s) {
  const progression = ensureProgression(s);
  if (s.characterId !== "fangyuan" || s.volumeState?.current !== 1) return result("石窍蛊不是普通修行资源。", "warn");
  if (!progression.humanBeastBurialUsed || s.stats.rank !== 3 || s.stats.stage !== 0) return result("只有完成人兽葬生蛊、处在三转初阶时，才有资格承受石窍蛊。", "warn");
  if (progression.stoneApertureUsed) return result("石窍蛊已经消耗，三转巅峰不可重复强求。", "warn");
  if (s.inventory.materials < 3 || s.inventory.yuan < 8) return result("炼化石窍蛊还缺少元石或蛊材。", "warn");
  s.inventory.materials -= 3;
  s.inventory.yuan -= 8;
  progression.stoneApertureUsed = true;
  progression.futurePotentialLocked = true;
  progression.milestones.push("石窍蛊·三转初阶升三转巅峰");
  s.flags.stoneAperture = true;
  s.stats.stage = 3;
  s.stats.exp = 0;
  s.stats.nextExp = stageExpFor(3, 3);
  modify(s, { health: -12, will: -20, stability: -20 });
  return result("石窍蛊把空窍的潜力榨成石壁。三转初阶被硬生生推到三转巅峰，但这份力量已经写下代价。", "bad");
}

function prepareFourTurn(s) {
  const progression = ensureProgression(s);
  if (s.volumeState?.current !== 2 || s.stats.rank !== 3 || s.stats.stage !== 3) return result("三王传承还没有把你的三转底蕴推到足以冲击四转的位置。", "warn");
  if (s.inventory.yuan < 18 || s.inventory.materials < 5 || s.stats.insight < 12) return result("冲击四转还缺少元石、蛊材或足够的洞察。", "warn");
  s.inventory.yuan -= 18;
  s.inventory.materials -= 5;
  progression.fourTurnReady = true;
  progression.milestones.push("三王传承·三转巅峰冲击四转");
  promoteRank(s, 4, 0);
  modify(s, { health: -10, will: -18, stability: -10 });
  return result("三转巅峰的真元冲开窍壁，淡金色真元第一次在空窍中流动。你踏入四转初阶。", "good");
}

function prepareSixTurn(s) {
  const progression = ensureProgression(s);
  if (s.volumeState?.current !== 3 || s.stats.rank !== 5 || s.stats.stage !== 3) return result("王庭战争还没有把你的五转底蕴推到足以承受仙僵化的位置。", "warn");
  if (s.inventory.yuan < 28 || s.inventory.materials < 8 || s.stats.insight < 24) return result("承受六转仙僵化还缺少元石、蛊材或足够的智道洞察。", "warn");
  s.inventory.yuan -= 28;
  s.inventory.materials -= 8;
  progression.immortalZombie = true;
  progression.wisdomGuSupport = true;
  progression.milestones.push("真阳楼崩毁·六转仙僵与智慧蛊助力");
  s.flags.immortalZombie = true;
  s.flags.wisdomGuSupport = true;
  promoteRank(s, 6, 0);
  modify(s, { health: -18, will: -24, stability: -18, demon: 3 });
  return result("大同风幕卷过王庭福地，肉身与仙窍同时失去生机。你以六转修为醒来，成为一具必须依靠智慧蛊和资源继续前进的仙僵。", "bad");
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

function registerFailure(s, source) {
  ensureRunSystems(s);
  s.worldState.unresolvedFailures += 1;
  s.worldState.enemyAlert = clamp(s.worldState.enemyAlert + 1, 0, 10);
  s.flags.lastFailureSource = source;
  s.flags.recoveryRouteOpen = true;
}

function finishDeath(s, reason, title, subtitle, text, tone = "死亡·本局终止") {
  const progression = ensureProgression(s);
  const volume = s.volumeState?.current || 1;
  recordVolumePace(s, volume);
  progression.deathCount = (progression.deathCount || 0) + 1;
  progression.fatalEvents = progression.fatalEvents || [];
  progression.fatalEvents.push({ reason, volume, node: s.currentNode, rank: s.stats.rank, stage: s.stats.stage, at: s.history.length });
  progression.milestones.push(`第${volume}卷·死亡·${reason}`);
  s.flags = s.flags || {};
  s.flags.lastDeathReason = reason;
  s.deathRecord = { reason, volume, node: s.currentNode, rank: s.stats.rank, stage: s.stats.stage, at: s.history.length };
  settleDeathLegacy(s);
  s.ending = {
    ...ENDINGS.death,
    title: title || ENDINGS.death.title,
    subtitle: subtitle || ENDINGS.death.subtitle,
    text: text || ENDINGS.death.text,
    tone,
    location: s.location || ENDINGS.death.location
  };
  s.currentNode = "ending";
  s.location = s.ending.location;
  evaluateNpcEndings(s);
  return result(`本局终止：${s.ending.title}。死亡记录已写入存档。`, "bad");
}

function canSurviveFirstVolumeWolfTide(s) {
  if ((s.volumeState?.current || 1) !== 1) return true;
  return s.stats.rank >= 3 || (s.stats.rank === 2 && s.stats.stage >= 2);
}

function requireFirstVolumeWolfTideMinimum(s, route) {
  if (canSurviveFirstVolumeWolfTide(s)) return null;
  const progression = ensureProgression(s);
  progression.firstVolumeWolfTideDeath = true;
  return finishDeath(
    s,
    "first_volume_wolf_tide_underpowered",
    "狼潮下的死局",
    "二转高阶之前，青茅山没有给你留下正面迎战的资格。",
    `${route}没有改变结果。狼群越过北门时，你的修为还不足以在混乱中护住自己，也不足以护住身边的人。这里不是失败后撤退，而是原著式的死亡节点。`
  );
}

function resolveBattle(s, enemyName, enemyPower, reward) {
  const power = battlePower(s);
  const roll = Math.floor(Math.random() * 9);
  const volume = s.volumeState?.current || 1;
  const progression = ensureProgression(s);
  const stagePressure = volume === 1
    ? (s.stats.rank === 1 ? 6 : s.stats.rank === 2 ? 10 : 14)
    : volume === 2 ? 10 : volume === 6
      ? 18 + Math.floor((progression.qiTideDamage || 0) * 0.35) + (progression.sixthBattleFailureCount || 0) * 8
      : 0;
  const requiredPower = enemyPower + stagePressure;
  const won = power + roll >= requiredPower;
  s.buffs.nextPower = 0;
  if (won) {
    modify(s, { health: -Math.max(4, Math.floor(enemyPower / 9)), will: -4, merit: reward.merit || 0 });
    gainExp(s, reward.exp || 20, "combat");
    if (reward.yuan) s.inventory.yuan += reward.yuan;
    if (reward.materials) s.inventory.materials += reward.materials;
    return result(`你以 ${power + roll} 的战力压过${enemyName}（本阶段所需 ${requiredPower}），代价不小，但战利品已经落入手中。`, "good");
  }
  modify(s, { health: -Math.max(18, Math.floor(enemyPower / 2)), will: -13 });
  registerFailure(s, enemyName);
  s.stats.demon += 1;
  if (volume === 6) progression.sixthBattleFailureCount = (progression.sixthBattleFailureCount || 0) + 1;
  const failureGap = requiredPower - (power + roll);
  const deathChance = typeof reward?.deathChance === "number" ? reward.deathChance : volume === 1 ? 0.12 : volume === 2 ? 0.08 : 0.05;
  const criticalFailure = failureGap >= (reward?.criticalFailureGap || 20);
  const lethalFailure = Boolean(reward?.lethal) && (criticalFailure || Math.random() < deathChance);
  const healthFailure = s.stats.health <= 0 && (criticalFailure || Math.random() < deathChance);
  if (lethalFailure || healthFailure) {
    return finishDeath(
      s,
      `battle_${enemyName}`,
      `${enemyName}·战死`,
      "保命符没有替你抹掉所有代价。",
      `你在${enemyName}面前失去最后的退路。战场不会因为你还有未完成的愿望就停下来，伤势、修为和选择共同把这一局推向终点。`
    );
  }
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
  gainExp(s, 35, "fusion");
  return result(`炼道火候稳住了。${getGu(first).name}与${getGu(second).name}化作${recipe.name}，你的空窍也因此多了一道新的回响。`, "good");
}

function clearDungeon(s, id) {
  if (!s.dungeonClears.includes(id)) s.dungeonClears.push(id);
}

function canCloseFirstVolume(s) {
  if ((s.volumeState?.current || 1) !== 1) return true;
  if (s.characterId !== "fangyuan") return true;
  return Boolean(s.progression?.humanBeastBurialUsed && s.progression?.stoneApertureUsed);
}

function applyFirstVolumeReset(s) {
  if ((s.volumeState?.current || 1) !== 1) return;
  const progression = ensureProgression(s);
  progression.rankBeforeReset = { rank: s.stats.rank, stage: s.stats.stage, exp: s.stats.exp };
  progression.volumeCap = 2;
  progression.milestones.push("第一卷卷末·血颅蛊与回溯");
  if (s.characterId === "fangyuan") {
    s.stats.rank = 1;
    s.stats.stage = 0;
    s.stats.exp = 0;
    s.stats.nextExp = stageExpFor(1, 0);
    s.flags.bloodSkullReset = true;
    s.flags.firstVolumeThreePeak = Boolean(progression.stoneApertureUsed);
  }
}

function finishEnding(s, id) {
  const completedVolume = s.volumeState?.current || 1;
  recordVolumePace(s, completedVolume);
  if (completedVolume === 1) applyFirstVolumeReset(s);
  completeVolume(s, completedVolume);
  s.lastCompletedVolume = completedVolume;
  evaluateNpcEndings(s);
  s.ending = ENDINGS[id];
  s.currentNode = "ending";
  s.location = "青茅山外";
  const independent = Object.values(s.npcEndings).filter((ending) => ending.status === "achieved").length;
  return result(`结局已定：${s.ending.title}。本局有 ${independent} 位 NPC 达成独立结局条件。`, "good");
}

function continueVolume() {
  if (!state.ending || state.ending.id === "death") return;
  const nextVolume = state.volumeState?.current;
  const nextNode = nextVolume === 2 && state.lastCompletedVolume === 1
    ? "vol2Caravan"
    : nextVolume === 3 && state.lastCompletedVolume === 2
      ? "vol3BlessedLand"
      : nextVolume === 4 && state.lastCompletedVolume === 3
        ? "vol4ZombieAlliance"
        : nextVolume === 5 && state.lastCompletedVolume === 4
          ? "vol5FateWar"
          : nextVolume === 6 && state.lastCompletedVolume === 5
            ? "vol6QiTide"
            : null;
  if (!nextNode) {
    pushLog("下一卷任务已经记录，但对应剧情节点还没有在本版本开放。", "warn");
    render();
    return;
  }
  state.ending = null;
  state.currentNode = nextNode;
  state.returnNode = nextNode;
  if (nextVolume === 5) {
    ensureProgression(state).fifthVolumeEntry = true;
    state.flags.fifthVolumeEntry = true;
  }
  if (nextVolume === 6) startSixthVolume(state);
  state.location = resolveNodeField(NODES[nextNode], "location", state);
  const volumeMessage = {
    2: "你沿着卷末存档进入第二卷：南疆商队已经在雨里等你。",
    3: "你沿着狐仙福地的资源潮汐进入第三卷：北原的风正在等待一个新的身份。",
    4: "你带着六转仙僵、智慧蛊助力和战后资源账进入第四卷：北原的影子已经先一步抵达。",
    5: "你带着至尊仙体和义天山的卷末账册进入第五卷：五域的天意追杀已经开始。",
    6: "你带着宿命蛊毁灭后的新世界进入第六卷：气潮已经越过五域界壁。"
  }[nextVolume] || "你沿着上一卷留下的路进入新的旅程。";
  pushLog(volumeMessage, "good");
  saveState(false);
  render();
}

function startContinuationPackage() {
  const progression = ensureProgression(state);
  if (state.volumeState?.current !== 6 || !progression.originalEndpointReached) {
    pushLog("独立续写包只能从第六卷原文收录终点进入。", "warn");
    render();
    return;
  }
  if (progression.continuationEndpoint) {
    pushLog("独立续写包已经完成，后续内容等待新的原创内容包。", "warn");
    render();
    return;
  }
  startContinuationState(state);
  state.ending = null;
  state.currentNode = "continuationDawn";
  state.returnNode = "continuationDawn";
  state.location = resolveNodeField(NODES.continuationDawn, "location", state);
  pushLog(`${CONTINUATION_PACKAGE.title}已开启：${CONTINUATION_PACKAGE.label}。`, "good");
  saveState(false);
  render();
}

function returnFromLand(s) {
  return s.returnNode || "dungeon";
}

function getRoleSceneField(stateValue, sceneId, field, fallback) {
  const profile = getCharacterProfile(stateValue.characterId);
  const scene = profile.scenes?.[sceneId];
  const value = scene?.[field] === undefined ? fallback : scene[field];
  return typeof value === "function" ? value(stateValue) : value;
}

function resolveNodeField(node, field, stateValue) {
  const value = node?.[field];
  return typeof value === "function" ? value(stateValue) : value;
}

function relationshipChoices(stateValue) {
  if (stateValue.currentNode !== "moonwell") return [];
  if (stateValue.characterId === "fangyuan") {
    return [{
      label: "给古月方正留一条撤路",
      tag: "关系",
      description: "需要已有同窗或人道联系，可把兄弟关系推进到可见任务线。",
      next: "cave",
      condition: (s) => Boolean(s.flags.clanBond) || (s.npcs?.guyue_fangzheng?.affinity || 0) >= 15,
      lockedReason: "你与古月方正还没有建立足够的人情，先在开局选择靠近他。",
      effect: (s) => { startQuest(s, "fangyuan_first_advantage"); advanceQuest(s, "fangyuan_first_advantage"); updateRelationship(s, "guyue_fangzheng", { affinity: 10, trust: 8, relation: "可托后背", event: "在山寨外缘留退路" }); return result("你没有把退路只留给自己。古月方正未必明白你的用意，但他记住了这条路。", "good"); }
    }];
  }
  if (stateValue.characterId === "bainingbing") {
    return [{
      label: "向方源留下冰纹挑战书",
      tag: "宿敌",
      description: "把方源从模糊的传闻变成一条必须回应的关系线。",
      next: "cave",
      condition: (s) => Boolean(s.flags.icePath) || (s.npcs?.fangyuan?.affinity || 0) >= 20,
      lockedReason: "你还没有给方源留下足够清晰的信号。",
      effect: (s) => { startQuest(s, "bai_ice_trial"); advanceQuest(s, "bai_ice_trial"); updateRelationship(s, "fangyuan", { affinity: -4, trust: 5, relation: "宿敌·待决", event: "留下冰纹挑战书" }); return result("冰纹刻进石壁。你没有邀请方源结盟，也没有宣告杀意，只让他知道：这场战斗迟早会发生。", "warn"); }
    }];
  }
  if (stateValue.characterId === "shangxinci") {
    return [{
      label: "把护卫名单交给魏央",
      tag: "信任",
      description: "完成商队救援后，正式把魏央推进可靠护卫关系。",
      next: "cave",
      condition: (s) => Boolean(s.flags.rescuePath || s.flags.tradePath) || (s.npcs?.weiyang?.trust || 0) >= 8,
      lockedReason: "魏央还没有看到你如何处理商队的损失，暂时不会接过这份名单。",
      effect: (s) => { startQuest(s, "shang_caravan_rescue"); advanceQuest(s, "shang_caravan_rescue"); updateRelationship(s, "weiyang", { affinity: 10, trust: 12, relation: "可靠护卫", event: "交付护卫名单" }); startQuest(s, "shang_trade_pact"); return result("魏央接过名单，没有先看报酬，而是先看你有没有把伤员的名字写在第一行。", "good"); }
    }];
  }
  return [];
}

function metaDungeonChoices(stateValue) {
  if (!isMetaUnlocked("bloodShadowDungeon")) return [];
  return [{
    label: "进入血影古战场",
    tag: "跨局遗产",
    description: "永久解锁的高危副本，二转或足够洞察后才能辨认入口；失败可能战死。",
    next: "midgame",
    condition: (s) => s.stats.rank >= 2 || s.stats.insight >= 8,
    lockedReason: "需要至少二转或 8 点洞察，才能辨认血影古战场的入口。",
    effect: (s) => {
      const fight = resolveBattle(s, "血影古战场守门影", 96, {
        exp: 42,
        merit: 16,
        materials: 3,
        yuan: 8,
        lethal: true,
        deathChance: 0.16,
        criticalFailureGap: 20
      });
      if (fight.tone === "good") {
        clearDungeon(s, "bloodShadow");
        s.flags.bloodShadowCleared = true;
        return result(`${fight.text} 你从战场边缘带回一枚没有归属的道痕，第四处副本因此被记录。`, "good");
      }
      return result(`${fight.text} 血影古战场没有被你真正征服，入口仍在等待下一次准备。`, fight.tone);
    }
  }];
}

function nodeChoices(node, stateValue) {
  let choices = resolveNodeField(node, "choices", stateValue) || [];
  if (stateValue.currentNode === "moonwell") choices = [...choices, ...relationshipChoices(stateValue)];
  if (stateValue.currentNode === "dungeon") choices = [...choices, ...metaDungeonChoices(stateValue)];
  return choices;
}

function finishVolumeCheckpoint(s, volume, ending) {
  recordVolumePace(s, volume);
  completeVolume(s, volume);
  s.lastCompletedVolume = volume;
  evaluateNpcEndings(s);
  s.ending = ending;
  s.currentNode = "ending";
  s.location = ending.location || VOLUME_CATALOG.find((item) => item.id === volume)?.location || s.location;
  const message = volume === 6
    ? `第六卷原文收录节点已写入：${ending.title}。未完结部分等待后续内容包。`
    : `第${volume}卷卷末存档已写入：${ending.title}。第${volume + 1}卷任务包已开放。`;
  return result(message, "good");
}

const VOLUME_PACE_TARGETS = {
  1: { min: 25, max: 35 },
  2: { min: 35, max: 45 }
};

function recordVolumePace(s, volume) {
  const progression = ensureProgression(s);
  ensureRunSystems(s);
  const actions = Number(s.runClock.volumeActions?.[volume]) || 0;
  progression.volumeActionCounts[volume] = actions;
  progression.paceRecords = progression.paceRecords.filter((record) => record.volume !== volume);
  progression.paceRecords.push({ volume, actions, target: VOLUME_PACE_TARGETS[volume] || null, recordedAt: s.history.length });
}

function volumePaceHint(s, volume) {
  const actions = Number(s.runClock?.volumeActions?.[volume]) || 0;
  const target = VOLUME_PACE_TARGETS[volume];
  if (!target) return `本卷已行动 ${actions} 次`;
  if (actions < target.min) return `本卷已行动 ${actions} 次 · 路线偏快`;
  if (actions > target.max) return `本卷已行动 ${actions} 次 · 代价累积较深`;
  return `本卷已行动 ${actions} 次 · 节奏稳定`;
}

function finishSecondVolumeRoute(s, route, ending, prepared = false) {
  const breakthrough = prepared ? null : prepareFourTurn(s);
  if (breakthrough && breakthrough.tone !== "good") return breakthrough;
  const progression = ensureProgression(s);
  if (route === "secondAperture") {
    if (progression.fixedTravelRoute || s.immortalGu.includes("fixedTravel")) return result("你已经选择定仙游路线，第二空窍蛊不能在同一局获得。", "warn");
    progression.secondApertureRoute = true;
    s.flags.secondAperture = true;
  }
  if (route === "fixedTravel") {
    if (progression.secondApertureRoute || s.flags.secondAperture) return result("第二空窍已经占据了这条选择，定仙游不能再被同局炼成。", "warn");
    progression.fixedTravelRoute = true;
    s.flags.fixedTravel = true;
    grantImmortal(s, "fixedTravel");
  }
  return finishVolumeCheckpoint(s, 2, ending);
}

function finishThirdVolumeRoute(s, exitRoute = "alone") {
  const progression = ensureProgression(s);
  if (!progression.immortalZombie || s.stats.rank < 6 || !s.flags.trueSunDestroyed || !progression.thirdVolumeAftermath || !progression.immortalEconomyReady) return result("真阳楼的残局还没有结算，你还不能带着六转仙僵和北原战后状态离开。", "warn");
  startQuest(s, "volume3_immortal_economy");
  advanceQuest(s, "volume3_wangting");
  advanceQuest(s, "volume3_true_sun");
  advanceQuest(s, "volume3_immortal_economy");
  s.flags.thirdVolumeExit = exitRoute;
  const exitCopy = {
    wisdom: { title: "仙僵余波·智道退场", subtitle: "你把智慧蛊推演出的活路藏在仙窍深处，带着一份没人能轻易夺走的判断离开北原。", tone: "智道·自持" },
    zombieAlliance: { title: "仙僵余波·僵盟契约", subtitle: "你用资源和契约换来仙僵之身的续命账，却也让自己被另一张更冷的网记住。", tone: "仙僵·交易" },
    ally: { title: "仙僵余波·盟友未散", subtitle: "王庭已经崩毁，黑楼兰或太白云生仍把一条关系带出了废墟，第四卷会从这条线继续追问。", tone: "北原·盟约" },
    alone: { title: "仙僵余波·独行北原", subtitle: "你封存福地与真阳楼的秘密，带着仙僵之身独自离开，所有追杀都只能沿着你的背影追来。", tone: "仙僵·独行" }
  }[exitRoute] || { title: "仙僵余波·独行北原", subtitle: "你封存福地与真阳楼的秘密，带着仙僵之身独自离开。", tone: "仙僵·独行" };
  return finishVolumeCheckpoint(s, 3, {
    id: `volume3_${exitRoute}`,
    title: exitCopy.title,
    subtitle: exitCopy.subtitle,
    text: "真阳楼的光从北原天幕坠落。你没有赢得一场干净的战争，只把六转仙僵、智慧蛊的消耗、狐仙福地的资源账和王庭战后的追杀一并带在身上。下一卷不会替你抹去这些代价。",
    tone: exitCopy.tone,
    location: "北原·王庭福地废墟"
  });
}

function completeThirdVolumeRoute(s, route) {
  const ascension = prepareSixTurn(s);
  if (!s.progression?.immortalZombie) return ascension;
  const progression = ensureProgression(s);
  progression.thirdVolumeAftermath = true;
  s.flags.thirdVolumeAftermath = true;
  s.flags.thirdVolumeRoute = route;
  startQuest(s, "volume3_immortal_economy");
  return result(`${ascension.text} 真阳楼虽然已经崩毁，仙僵之身却不能靠一场突破永久维持。你需要为智慧蛊、仙窍和下一次战斗重新建立资源秩序。`, ascension.tone);
}

function resolveYitianBattle(s, route, enemyName, enemyPower, routeText) {
  ensureProgression(s).yitianBattleStarted = true;
  s.flags.yitianBattleStarted = true;
  const fight = resolveBattle(s, enemyName, enemyPower, { exp: 88, merit: 26, materials: 4, yuan: 16 });
  const progression = ensureProgression(s);
  if (fight.tone === "good") {
    progression.yitianBattleWon = true;
    progression.yitianBattleRoute = route;
    s.flags.yitianBattleWon = true;
    s.flags.yitianMountainBattle = route;
    advanceQuest(s, "volume4_shadow", 0.35);
    advanceQuest(s, "volume4_immortal_body", 0.2);
    updateRelationship(s, "yingwuxie", { affinity: route === "shadow" ? 6 : -2, trust: route === "shadow" ? 4 : 1, relation: route === "shadow" ? "义天山共谋" : "换身竞逐", event: `义天山大战·${route}` });
  } else {
    progression.yitianBattleWon = false;
    s.flags.yitianBattleWon = false;
    modify(s, { stability: -8, insight: 3 });
  }
  return result(`${fight.text} ${fight.tone === "good" ? routeText : "阵眼没有被你撕开，至尊仙胎蛊的气息退回山腹。你还活着，但必须重新安排下一次进攻。"}`, fight.tone);
}

function completeSupremeImmortalBody(s, route) {
  const progression = ensureProgression(s);
  if (!progression.yitianBattleWon) return result("义天山的阵眼还没有被打开，换身只能停留在梦境里的想象。", "warn");
  if (progression.bodySwapCompleted) return result("至尊仙体已经成为你的新身，不能重复进行换身。", "warn");
  progression.bodySwapRoute = route;
  progression.bodySwapCompleted = true;
  progression.supremeImmortalBody = true;
  progression.milestones.push(`义天山大战·至尊仙体换身·${route}`);
  s.flags.bodySwapCompleted = true;
  s.flags.supremeImmortalBody = true;
  s.flags.shadowSectPursuit = true;
  s.flags.immortalBody = "至尊仙体";
  s.stats.maxHealth += 24;
  s.stats.health = s.stats.maxHealth;
  s.stats.maxPrimeval += 24;
  s.stats.primeval = s.stats.maxPrimeval;
  s.aperture.stability = clamp(s.aperture.stability + 24, 0, 100);
  modify(s, { insight: 12, will: -18, reputation: -6 });
  advanceQuest(s, "volume4_shadow");
  advanceQuest(s, "volume4_immortal_body");
  updateRelationship(s, "yingwuxie", { affinity: route === "影宗护持" ? 12 : -6, trust: route === "影宗护持" ? 8 : -2, relation: route === "影宗护持" ? "换身共谋" : "至尊仙体争夺", event: `完成至尊仙体换身·${route}` });
  return result(`至尊仙胎蛊在义天山阵眼中化作新的血肉。你没有获得一件可以收进库房的仙蛊，而是让至尊仙体替你重新承担仙窍、气血与宿命的重量。${route === "僵盟护持" ? "僵盟的仙材保住了换身，却也在新身上留下了一笔契约账。" : route === "福地护持" ? "狐仙福地的月华替你护住识海，地灵却因此失去了一部分稳定。" : route === "智道推演" ? "智慧蛊替你避开最凶的道痕反噬，但它也看见了影宗正在逼近。" : "影宗的坐标兑现了，影无邪没有把这次换身当成结束。"}`, "warn");
}

function finishFourthVolumeRoute(s, route = "alone") {
  const progression = ensureProgression(s);
  if (s.volumeState?.current !== 4 || !progression.bodySwapCompleted || !progression.supremeImmortalBody || !progression.volume4BodyExit) {
    return result("义天山的换身与退场条件还没有全部完成，第四卷不能结算。", "warn");
  }
  if (progression.fourthVolumeRoute) return result("第四卷已经完成结算，新的身躯和卷末路线不能重复登记。", "warn");

  const routes = {
    shadowSuccession: {
      title: "至尊仙体·影宗余火",
      subtitle: "你没有接过影宗的旧旗，却接过了紫山真君留下的未完布局。",
      tone: "影宗·继承",
      text: "义天山的山火熄灭前，影无邪把一枚残缺令牌送到你脚下。你可以把它当作追杀的凭证，也可以把它当作一簇仍能点燃五域的火种。你选择带着影宗残部进入下一卷，让他们的命运不再只围绕一具残魂打转。"
    },
    zombiePass: {
      title: "至尊仙体·僵盟通行",
      subtitle: "你用旧契约换来东海的落脚点，也把新身的消息写进了僵盟账册。",
      tone: "僵盟·交易",
      text: "僵盟没有要求你立刻交出至尊仙体，只在契约末尾加上了一枚东海落脚印记。那不是保护，而是一笔允许你活下去的交易。第五卷的风从海上吹来，僵盟会记得你欠下的每一份利息。"
    },
    orthodoxBuffer: {
      title: "至尊仙体·正道缓冲",
      subtitle: "影宗的坐标成为你换取喘息的证据，正道也因此暂缓了第一轮围杀。",
      tone: "正道·缓冲",
      text: "你把影宗的追踪线交给正道，却没有交出至尊仙体的控制权。铁若男的传讯只给出一段短暂的安全窗口：足够你离开义天山，不足以让天庭和影宗忘记你的名字。你带着证据进入五域，正道的缓冲期也从此开始倒计时。"
    },
    alone: {
      title: "至尊仙体·独行五域",
      subtitle: "你没有把新身交给任何盟约，义天山之后只剩自己的选择。",
      tone: "五域·独行",
      text: "你把所有令牌和契约都留在义天山外，只带走至尊仙体、未清的追杀和一份不完整的五域地图。没有势力替你承担下一场战争，也没有人能用旧账替你决定方向。第五卷从一条无人担保的路开始。"
    }
  }[route] || null;
  if (!routes) return result("这条第四卷退场路线不存在。", "warn");

  progression.fourthVolumeRoute = route;
  progression.milestones.push(`第四卷卷末结算·${route}`);
  s.flags.fourthVolumeRoute = route;
  if (route === "shadowSuccession") {
    progression.shadowSuccession = true;
    s.flags.shadowSuccession = true;
    updateRelationship(s, "yingwuxie", { affinity: 8, trust: 6, relation: "影宗余火盟友", event: "继承影宗残部进入五域" });
    modify(s, { insight: 8, will: -6, reputation: -4 });
  }
  if (route === "zombiePass") {
    s.flags.eastSeaZombiePass = true;
    progression.shadowSectTrust += 2;
    updateRelationship(s, "mo_ya", { affinity: 6, trust: 4, relation: "东海通行契", event: "以至尊仙体换取僵盟通行" });
    modify(s, { insight: 5, will: -4, reputation: -3 });
  }
  if (route === "orthodoxBuffer") {
    progression.heavenCourtPursuit = true;
    s.flags.heavenCourtPursuit = true;
    updateRelationship(s, "tie_ruonan", { affinity: 5, trust: 5, relation: "正道缓冲盟友", event: "以影宗情报换取五域缓冲" });
    modify(s, { reputation: 10, insight: 6, will: -8 });
  }
  if (route === "alone") modify(s, { insight: 10, will: 6, reputation: 4 });
  advanceQuest(s, "volume4_shadow", 1);
  advanceQuest(s, "volume4_immortal_body", 1);
  return finishVolumeCheckpoint(s, 4, {
    id: `volume4_${route}`,
    title: routes.title,
    subtitle: routes.subtitle,
    text: routes.text,
    tone: routes.tone,
    location: "义天山外·五域边缘"
  });
}

function startFifthMiddle(s) {
  const progression = ensureProgression(s);
  progression.fifthVolumeMiddleStarted = true;
  s.flags.fifthVolumeMiddleStarted = true;
  startQuest(s, "volume5_black_fan");
  startQuest(s, "volume5_reverse_river");
  startQuest(s, "volume5_wu_yi_sea");
  startQuest(s, "volume5_shadow_inheritance");
}

function startFifthLate(s) {
  const progression = ensureProgression(s);
  startFifthMiddle(s);
  progression.fifthVolumeLateStarted = true;
  s.flags.fifthVolumeLateStarted = true;
  startQuest(s, "volume5_super_dream");
  startQuest(s, "volume5_dragon_palace");
  startQuest(s, "volume5_qihai");
  startQuest(s, "volume5_fate_war_final");
}

function advanceSuperDream(s, route, stage, text, tone = "good") {
  startFifthLate(s);
  const progression = ensureProgression(s);
  progression.dreamRealmContact = true;
  progression.superDreamStage = Math.max(progression.superDreamStage || 0, stage);
  progression.superDreamRoute = route;
  progression.superDreamComplete = progression.superDreamStage >= 3;
  s.flags.dreamRealmContact = true;
  s.flags.superDreamStage = progression.superDreamStage;
  if (progression.superDreamComplete) s.flags.superDreamComplete = true;
  advanceQuest(s, "volume5_super_dream", progression.superDreamComplete ? 1 : 0.28);
  updateRelationship(s, "yingwuxie", { trust: progression.superDreamComplete ? 8 : 3, event: `完成超级梦境第${stage}层·${route}` });
  return result(text, tone);
}

function finishFifthVolume(s, route = "humanWill") {
  const progression = ensureProgression(s);
  if (s.volumeState?.current !== 5 || !progression.superDreamComplete || !progression.fateGuDestroyed || progression.fateWarStage < 3) {
    return result("超级梦境和宿命战场还没有完成全部阶段，宿命蛊不能在这里提前结算。", "warn");
  }
  if (progression.fifthVolumeComplete) return result("第五卷已经完成结算，宿命蛊毁灭的结果不能重复登记。", "warn");
  progression.fifthVolumeComplete = true;
  progression.fateWarRoute = route;
  progression.fiveRegionBarrierBroken = true;
  progression.milestones.push(`第五卷卷末·宿命蛊毁灭·${route}`);
  s.flags.fateGuDestroyed = true;
  s.flags.fiveRegionBarrierBroken = true;
  s.flags.fifthVolumeComplete = true;
  advanceQuest(s, "volume5_fate_war");
  advanceQuest(s, "volume5_fate_war_final");
  if (progression.humanWillNetwork) advanceQuest(s, "volume5_human_will");
  advanceQuest(s, "volume5_super_dream");
  advanceQuest(s, "volume5_dragon_palace");
  advanceQuest(s, "volume5_qihai");
  updateRelationship(s, "longgong", { affinity: -10, trust: 4, relation: "宿命战场对手", event: "宿命蛊毁灭" });
  updateRelationship(s, "fengjiuge", { affinity: route === "humanWill" ? 8 : -4, trust: route === "humanWill" ? 6 : 2, relation: route === "humanWill" ? "歌中留缝" : "战后观望", event: "宿命大战卷末" });
  return finishVolumeCheckpoint(s, 5, {
    id: `volume5_${route}`,
    title: route === "dragonSacrifice" ? "宿命蛊毁灭·龙宫梦种" : route === "qihaiAlliance" ? "宿命蛊毁灭·气海人意" : "宿命蛊毁灭·五域人意",
    subtitle: "五域界壁在众生的选择中消散，宿命不再是唯一的答案。",
    text: "中洲炼蛊大会的火光、凤九歌留下的转调、红莲后手的时间回声和五域众生的人意同时撞向宿命蛊。它没有被某一个人单独击碎，而是在越来越多不肯接受既定命运的选择中崩毁。界壁消散后，五域与两天第一次真正连成一片；第六卷的气潮与疯魔窟，也从这片失去旧秩序的天地里升起。",
    tone: "宿命崩毁·五域融合",
    location: "中洲·宿命战场废墟"
  });
}

function resolveFateWar(s, route, enemyName, enemyPower, victoryText) {
  startFifthLate(s);
  const fight = resolveBattle(s, enemyName, enemyPower, { exp: 126, merit: 36, materials: 6, yuan: 24 });
  if (fight.tone !== "good") return result(`${fight.text} ${victoryText} 暂时没有发生，战场仍在等待下一次落子。`, fight.tone);
  const progression = ensureProgression(s);
  progression.fateGuDestroyed = true;
  progression.fateWarStage = 4;
  progression.fateWarRoute = route;
  s.flags.fateGuDestroyed = true;
  if (route === "dragonSacrifice") s.flags.wuShuaiIndependent = true;
  if (route === "humanWill") s.flags.fengJiGePersonalChoice = true;
  if (route === "qihaiAlliance") progression.qihaiTruth = true;
  updateRelationship(s, "longgong", { affinity: -12, trust: 5, relation: "宿命战场对手", event: `宿命大战·${route}` });
  advanceQuest(s, "volume5_fate_war_final", 1);
  return finishFifthVolume(s, route) || result(`${fight.text} ${victoryText}`, "good");
}

function startSixthVolume(s) {
  const progression = ensureProgression(s);
  if (s.volumeState?.current !== 6 || !progression.fifthVolumeComplete || !progression.fateGuDestroyed) return false;
  progression.sixthVolumeStarted = true;
  s.flags.sixthVolumeStarted = true;
  startQuest(s, "volume6_crazy_demon");
  startQuest(s, "volume6_three_venerables");
  return true;
}

function addVenerableSupport(s, npcId) {
  const progression = ensureProgression(s);
  if (!progression.venerableRevivalSupport.includes(npcId)) progression.venerableRevivalSupport.push(npcId);
}

function finishSixthVolume(s, route = "balanced") {
  const progression = ensureProgression(s);
  if (s.volumeState?.current !== 6 || progression.crazyDemonStage < 2 || progression.venerableRevivalStage < 2 || progression.threeVenerablesStage < 1) {
    return result("气潮、疯魔窟和尊者复活的条件还没有汇入三尊战场，不能提前写下收录节点。", "warn");
  }
  if (progression.sixthVolumeCheckpoint) return result("第六卷的原文收录节点已经记录，后续胜负仍等待新的内容包。", "warn");
  progression.threeVenerablesRoute = route;
  progression.threeVenerablesStage = 2;
  progression.sixthVolumeCheckpoint = true;
  progression.originalEndpointReached = true;
  progression.milestones.push(`第六卷原文收录节点·方源巨阳战星宿·${route}`);
  s.flags.sixthVolumeCheckpoint = true;
  s.flags.originalEndpointReached = true;
  if (route === "humanWill") progression.paradiseHumanity = true;
  if (route === "giantSun") progression.giantSunPressure += 1;
  if (route === "limitless") progression.limitlessEcho = true;
  advanceQuest(s, "volume6_crazy_demon");
  advanceQuest(s, "volume6_three_venerables");
  updateRelationship(s, "juyang_immortal", { affinity: route === "giantSun" ? 12 : 3, trust: 6, relation: "三尊战场下注", event: "三尊战场收录节点" });
  updateRelationship(s, "star_constellation", { affinity: route === "humanWill" ? -5 : 2, trust: 5, relation: "推演之外的对手", event: "三尊战场收录节点" });
  updateRelationship(s, "limitless_demon", { affinity: route === "limitless" ? 10 : 4, trust: 7, relation: "疯魔窟推演继承", event: "三尊战场收录节点" });
  updateRelationship(s, "paradise_earth", { affinity: route === "humanWill" ? 12 : 5, trust: 7, relation: "人道遗志同行", event: "三尊战场收录节点" });
  return finishVolumeCheckpoint(s, 6, {
    id: `volume6_${route}`,
    title: "第六卷原文收录节点·方源、巨阳战星宿",
    subtitle: "三尊战场已经展开，原文收录到此为止。",
    text: "气潮冲开五域旧有的边界，疯魔窟的推演把尊者遗留重新拖回世间。你没有替后续胜负写下答案，只在方源、巨阳仙尊与星宿仙尊的战场上留下了一次选择：让气运、人意、秩序或求真成为下一段故事的先手。这里是当前原文收录终点，未完结部分将由后续内容包继续承接。",
    tone: "原文收录检查点·未完结",
    location: "疯魔窟外·三尊战场"
  });
}

function startContinuationState(s) {
  const progression = ensureProgression(s);
  if (s.volumeState?.current !== 6 || !progression.originalEndpointReached) return false;
  progression.continuationPackStarted = true;
  s.flags.continuationPackStarted = true;
  return true;
}

function advanceContinuation(s, route, stage, faction, text, tone = "good") {
  if (!startContinuationState(s)) return result("独立续写包只能从第六卷原文收录终点进入。", "warn");
  const progression = ensureProgression(s);
  progression.continuationStage = Math.max(progression.continuationStage || 0, stage);
  progression.continuationRoute = route;
  progression.continuationFaction = faction;
  progression.continuationPact = progression.continuationPact || stage >= 1;
  progression.continuationSeed = progression.continuationSeed || stage >= 2;
  progression.continuationGateOpened = progression.continuationGateOpened || stage >= 3;
  progression.continuationConflictStage = Math.max(progression.continuationConflictStage || 0, Math.max(0, stage - 1));
  s.flags.continuationRoute = route;
  s.flags.continuationStage = progression.continuationStage;
  if (stage >= 2) s.flags.continuationSeed = true;
  const npcByRoute = {
    humanity: "paradise_earth",
    qihai: "qihai_ancestor",
    limitless: "limitless_demon",
    giantSun: "juyang_immortal",
    personal: "fangyuan"
  };
  const npcId = npcByRoute[route];
  if (npcId && s.npcs?.[npcId]) updateRelationship(s, npcId, { affinity: stage >= 3 ? 12 : 6, trust: stage >= 3 ? 8 : 4, relation: `${faction}·续写分支`, event: `独立续写包第${stage}阶段` });
  return result(text, tone);
}

function finishContinuationPackage(s, route = "personal") {
  const progression = ensureProgression(s);
  if (s.volumeState?.current !== 6 || !progression.originalEndpointReached || progression.continuationStage < 3) {
    return result("你还没有走完独立续写包的三段推演，新的五域秩序不能在这里定型。", "warn");
  }
  if (progression.continuationEndpoint) return result("独立续写包已经完成结算，后续内容等待新的原创内容包。", "warn");
  const endings = {
    humanity: { title: "独立续写·五域新盟约", subtitle: "众生先于尊者，成为新秩序的第一条边界。", text: "你没有让旧时代的尊者替五域重新命名。大爱盟把气潮撤离线、异人洞天和凡人城池写进一份不完整的盟约，盟约不能保证和平，却让更多人拥有拒绝被代表的资格。", tone: "原创续写·人道", location: "五域交界·新盟约城" },
    qihai: { title: "独立续写·异人共生洞天", subtitle: "气海不再只是藏身处，而成为异人与人族共同试错的天地。", text: "你把界外道标交给气海老祖，却没有让异人再次成为某一位强者的军队。新洞天向五域开放，第一批进入者带着不同的愿望和同样的风险，开始试着把共生写成可被追问的制度。", tone: "原创续写·异人", location: "东海·新生气海洞天" },
    limitless: { title: "独立续写·界外推演裂缝", subtitle: "疯魔窟的答案没有出现，问题却终于走出了洞窟。", text: "你把界外道标嵌进无极留下的推演裂缝。没有人因此获得终极真理，只有一条不断增长的未知穿过五域上空，提醒所有尊者：宿命崩毁之后，天地仍然可以提出新的问题。", tone: "原创续写·求真", location: "五域之外·无名裂缝" },
    giantSun: { title: "独立续写·气运边界", subtitle: "巨阳的气运第一次被写进一份必须共同承担的契约。", text: "你没有夺走巨阳的气运，也没有让长生天独占界外潮汐。新的气运边界把胜负、资源和代价同时公开，任何一方都可以下注，但再也不能假装自己没有看见被下注者的名字。", tone: "原创续写·气运", location: "北原·长生天新界" },
    personal: { title: "独立续写·无名先手", subtitle: "你没有替新天地选择主人，只留下了几个可以打开的出口。", text: "你拒绝把界外道标交给单一阵营。五域新局因此没有明确的旗帜，却保留了更多出路：气海、疯魔窟、大爱盟和长生天都只能从自己的边界出发，重新争取下一次被相信的机会。", tone: "原创续写·独行", location: "五域交界·无名道标" }
  }[route] || endings.personal;
  progression.continuationOutcome = route;
  progression.continuationEndpoint = true;
  progression.milestones.push(`${CONTINUATION_PACKAGE.title}·${endings.title}`);
  s.flags.continuationEndpoint = true;
  evaluateNpcEndings(s);
  s.ending = { id: `continuation_${route}`, ...endings };
  s.currentNode = "ending";
  s.location = endings.location;
  return result(`独立续写包已结算：${endings.title}。第六卷原文收录终点保持不变，后续内容仍属于本项目原创分支。`, "good");
}

function startContinuationPackage2State(s) {
  const progression = ensureProgression(s);
  if (s.volumeState?.current !== 6 || !progression.originalEndpointReached || !progression.continuationEndpoint) return false;
  progression.continuationPack2Started = true;
  s.flags.continuationPack2Started = true;
  return true;
}

function startContinuationPackage2() {
  const progression = ensureProgression(state);
  if (state.volumeState?.current !== 6 || !progression.originalEndpointReached || !progression.continuationEndpoint) {
    pushLog("独立续写包第二包需要先完成第一包，并从第六卷原文收录终点继续。", "warn");
    render();
    return;
  }
  if (progression.continuationPack2Endpoint) {
    pushLog("独立续写包第二包已经完成，后续内容等待新的原创内容包。", "warn");
    render();
    return;
  }
  startContinuationPackage2State(state);
  state.ending = null;
  state.currentNode = "continuation2Dawn";
  state.returnNode = "continuation2Dawn";
  state.location = resolveNodeField(NODES.continuation2Dawn, "location", state);
  pushLog(`${CONTINUATION_PACKAGE_2.title}已开启：${CONTINUATION_PACKAGE_2.label}。`, "good");
  saveState(false);
  render();
}

function advanceContinuationPackage2(s, route, stage, faction, text, tone = "good") {
  if (!startContinuationPackage2State(s)) return result("独立续写包第二包需要先完成第一包。", "warn");
  const progression = ensureProgression(s);
  progression.continuationPack2Stage = Math.max(progression.continuationPack2Stage || 0, stage);
  progression.continuationPack2Route = route;
  progression.continuationPack2Faction = faction;
  progression.continuationPack2Contract = progression.continuationPack2Contract || stage >= 1;
  progression.continuationPack2TrialCount += stage >= 2 ? 1 : 0;
  s.flags.continuationPack2Route = route;
  s.flags.continuationPack2Stage = progression.continuationPack2Stage;
  const npcByRoute = {
    humanity: "paradise_earth",
    qihai: "qihai_ancestor",
    limitless: "limitless_demon",
    giantSun: "juyang_immortal",
    personal: "fangyuan"
  };
  const npcId = npcByRoute[route];
  if (npcId && s.npcs?.[npcId]) updateRelationship(s, npcId, { affinity: stage >= 3 ? 14 : 7, trust: stage >= 3 ? 10 : 5, relation: `${faction}·第二包分支`, event: `独立续写包第二包第${stage}阶段` });
  return result(text, tone);
}

function finishContinuationPackage2(s, route = "personal") {
  const progression = ensureProgression(s);
  if (s.volumeState?.current !== 6 || !progression.originalEndpointReached || !progression.continuationEndpoint || progression.continuationPack2Stage < 3) {
    return result("第二包的三段边界试炼还没有完成，新的契约不能在这里落地。", "warn");
  }
  if (progression.continuationPack2Endpoint) return result("独立续写包第二包已经完成结算，后续内容等待新的原创内容包。", "warn");
  const endings = {
    humanity: { title: "独立续写二包·五域共治边界", subtitle: "新生城不再只是被保护的对象，也开始参与决定保护规则。", text: "你把第一包留下的迁徙盟约改成公开议席。凡人、异人和蛊师都能提出边界修订，但每次修订都必须先回答谁会承担代价。新秩序没有因此变得温柔，却终于有了被追问的入口。", tone: "原创续写二包·人道", location: "五域交界·共治边界" },
    qihai: { title: "独立续写二包·气海回声", subtitle: "洞天的门向外打开，也让外面的冲突进入了洞天。", text: "你让气海洞天接住第二道标，却拒绝把它变成封闭的避难所。异人与人族第一次共同维护一条会把危险带进来的通道，共生因此不再是口号，而是一份每天都可能失败的账。", tone: "原创续写二包·异人", location: "东海·气海回声洞天" },
    limitless: { title: "独立续写二包·第二道标裂变", subtitle: "无极的推演没有终点，只有越来越难以撤回的问题。", text: "第二道标在疯魔窟边缘裂成三枚不同的答案。你没有替后来者封死其中任何一枚，代价是五域从此必须同时面对三种可能的界外来客。未知被保存，也被放大。", tone: "原创续写二包·求真", location: "五域之外·第二道标裂缝" },
    giantSun: { title: "独立续写二包·气运新税契", subtitle: "气运仍然可以下注，但下注者必须先公开账本。", text: "你与长生天重新拟定边界税契：所有气运收益都要留下可查的受益者和受损者。巨阳没有交出气运，却第一次接受气运不应只由赢家解释。", tone: "原创续写二包·气运", location: "北原·长生天边界账" },
    personal: { title: "独立续写二包·无名回声", subtitle: "你没有建立新的王座，只让多个出口彼此听见。", text: "第二道标没有被任何阵营夺走。你把气海、疯魔窟、大爱盟和长生天的回声接到同一条线上，谁都无法独占答案，也谁都不能假装没有听见下一次危机。", tone: "原创续写二包·独行", location: "五域交界·无名回声" }
  }[route] || endings.personal;
  progression.continuationPack2Outcome = route;
  progression.continuationPack2Endpoint = true;
  progression.milestones.push(`${CONTINUATION_PACKAGE_2.title}·${endings.title}`);
  s.flags.continuationPack2Endpoint = true;
  evaluateNpcEndings(s);
  s.ending = { id: `continuation2_${route}`, ...endings };
  s.currentNode = "ending";
  s.location = endings.location;
  return result(`独立续写包第二包已结算：${endings.title}。第六卷原文收录终点与第一包结算均保持不变。`, "good");
}

function restoreNinthTurnRefinementEnding(s) {
  const progression = ensureProgression(s);
  s.ending = progression.ninthTurnRefinementReturnEnding || {
    id: `volume6_${progression.threeVenerablesRoute || "balanced"}`,
    title: "第六卷原文收录节点·方源、巨阳战星宿",
    subtitle: "三尊战场已经展开，原文收录到此为止。",
    text: "你没有替后续胜负写下答案，只把当前战场条件保存下来。",
    tone: "原文收录检查点·未完结",
    location: "疯魔窟外·三尊战场"
  };
  s.currentNode = "ending";
  s.returnNode = "ending";
  s.location = s.ending.location;
  progression.ninthTurnRefinementReturnEnding = null;
}

function startNinthTurnRefinement() {
  const progression = ensureProgression(state);
  if (state.volumeState?.current !== 6 || !progression.originalEndpointReached || state.stats.rank < 8) {
    pushLog("九转炼道试场需要第六卷原文收录终点，以及至少八转巅峰的底蕴。", "warn");
    render();
    return;
  }
  if (progression.ninthTurnRefinementComplete) {
    pushLog("九转炼道已经完成，炉心不再接受重复开火。", "warn");
    render();
    return;
  }
  progression.ninthTurnRefinementStarted = true;
  progression.ninthTurnRefinementReturnEnding = state.ending ? JSON.parse(JSON.stringify(state.ending)) : progression.ninthTurnRefinementReturnEnding;
  state.ending = null;
  state.currentNode = "ninthRefinementDawn";
  state.returnNode = "ninthRefinementDawn";
  state.location = resolveNodeField(NODES.ninthRefinementDawn, "location", state);
  pushLog("九转炼道试场已开启：这是原文收录终点之后的原创玩法，不改写三尊战场结局。", "warn");
  saveState(false);
  render();
}

function beginNinthTurnRefinement(s, route, faction, cost, text, tone = "warn") {
  const progression = ensureProgression(s);
  if (s.volumeState?.current !== 6 || !progression.originalEndpointReached || s.stats.rank < 8 || s.stats.stage < 3) return result("只有八转巅峰，才有资格把九转炼道当作一次真正的开火。", "warn");
  if (s.inventory.yuan < cost.yuan || s.inventory.materials < cost.materials) return result("九转炼道的仙材和元石还不够，不能用普通蛊材填补炉心。", "warn");
  s.inventory.yuan -= cost.yuan;
  s.inventory.materials -= cost.materials;
  progression.ninthTurnRefinementStarted = true;
  progression.ninthTurnRefinementStage = 1;
  progression.ninthTurnRefinementRoute = route;
  progression.ninthTurnRefinementHeat += cost.heat;
  progression.ninthTurnRefinementReady = false;
  progression.ninthTurnRefinementFailureCount = progression.ninthTurnRefinementFailureCount || 0;
  updateRelationship(s, faction === "humanity" ? "paradise_earth" : faction === "limitless" ? "limitless_demon" : faction === "giantSun" ? "juyang_immortal" : "fangyuan", { affinity: 8, trust: 5, relation: "九转炼道见证者", event: "进入九转炼道试场" });
  modify(s, cost.effect || {});
  return result(text, tone);
}

function forgeNinthTurnEmbryo(s) {
  const progression = ensureProgression(s);
  if (progression.ninthTurnRefinementStage !== 1) return result("炉心还没有完成第一轮开火。", "warn");
  if (s.stats.insight < 110 || s.inventory.yuan < 24 || s.inventory.materials < 10 || s.aperture.stability < 30 || progression.ninthTurnRefinementHeat < 20) {
    return result("九转雏形尚未稳定：需要洞察、仙材、元石、空窍稳定和足够炉温共同达标。", "warn");
  }
  s.inventory.yuan -= 24;
  s.inventory.materials -= 10;
  progression.ninthTurnRefinementStage = 2;
  progression.ninthTurnRefinementReady = true;
  progression.ninthTurnRefinementHeat += 40;
  progression.milestones.push("原创九转炼道·雏形成炉");
  modify(s, { health: -12, will: -20, insight: 14, stability: -16 });
  return result("三尊战场之外，九转炉心第一次有了完整轮廓。它没有替你赢下任何一场战斗，却把八转巅峰之后唯一可控的火候留在了手里。", "bad");
}

function finishNinthTurnRefinement(s, route = "personal") {
  const progression = ensureProgression(s);
  if (progression.ninthTurnRefinementStage !== 2 || !progression.ninthTurnRefinementReady) return result("九转雏形还没有成炉，不能承受最后一次反噬。", "warn");
  if (s.stats.rank !== 8 || s.stats.stage !== 3) return result("九转炼道的最后一步必须从八转巅峰开始。", "warn");
  if (s.stats.insight < 120 || s.inventory.yuan < 36 || s.inventory.materials < 8 || s.aperture.stability < 20) return result("最后一炉还缺少洞察、仙材、元石或空窍稳定，贸然开火只会毁掉九转雏形。", "warn");
  s.inventory.yuan -= 36;
  s.inventory.materials -= 8;
  progression.ninthTurnRefinementComplete = true;
  progression.ninthTurnRefinementReady = false;
  progression.ninthTurnRefinementStage = 3;
  progression.ninthTurnRefinementOutcome = route;
  progression.milestones.push(`原创九转炼道·${route}`);
  promoteRank(s, 9, 0);
  modify(s, { health: -20, will: -24, stability: -22, insight: 20 });
  restoreNinthTurnRefinementEnding(s);
  evaluateNpcEndings(s);
  return result("九转炉心轰然闭合。你没有改写三尊战场的胜负，却在原文收录终点之后，以一炉不属于旧时代的炼道成果踏入九转。", "bad");
}

function sealNinthTurnEmbryo(s) {
  const progression = ensureProgression(s);
  if (progression.ninthTurnRefinementStage !== 2 || !progression.ninthTurnRefinementReady) return result("还没有可以封存的九转雏形。", "warn");
  progression.ninthTurnRefinementOutcome = "sealed";
  progression.ninthTurnRefinementFailureCount += 1;
  modify(s, { insight: 18, will: 8, stability: 8 });
  restoreNinthTurnRefinementEnding(s);
  return result("你把九转雏形封进备用炉窍，没有急着用一场反噬换取境界。它仍然可能成为下一包的火种。", "good");
}

const NODES = {
  vol2Caravan: {
    chapter: "第二卷 · 南疆出山",
    location: (s) => s.characterId === "shangxinci" ? "南疆商路·商队营地" : "南疆·白骨山外",
    meta: "卷二开局 · 商队遇袭",
    title: "商队从雨线里来",
    intro: (s) => {
      const roleText = {
        fangyuan: "你把青茅山留在身后，换了一个更适合在商路上活下去的名字。南疆的每一块元石都带着别人的血价，商队正好需要一个不怕算账的人。",
        bainingbing: "你没有把冰壁的寒意留在故乡。商队的油布被风撕开，白家与方源的传闻在货箱之间流动，你决定先用自己的刀验证谁值得靠近。",
        shangxinci: "你从商队中央醒来，周围是伤员、货箱和等待你开口的人。商路不会因为善意停下，但你仍然可以决定它先碾过谁。"
      }[s.characterId];
      return `<p>南疆的雨比青茅山更重。商队在白骨山外被截断，护卫、货物和一队来不及长大的凡人挤在同一片泥地上。</p><p>${roleText || "你在商路上重新计算自己的位置。"}</p><p class="scene-emphasis">“商队出山”任务已经开启。你可以救援、交易，也可以让黑土这个名字先于你抵达商家城。</p>`;
    },
    choices: [
      { label: "先清点伤员，再护送商队", tag: "救援", description: "牺牲一部分行程效率，换取商心慈与魏央的信任。", next: "vol2WhiteBone", effect: (s) => { startQuest(s, "volume2_caravan"); advanceQuest(s, "volume2_caravan", 0.25); s.flags.volume2Rescue = true; s.flags.rescuePath = true; updateRelationship(s, "shangxinci", { affinity: 10, trust: 7, relation: "商路互信", event: "商队先救伤员" }); updateRelationship(s, "weiyang", { affinity: 8, trust: 10, relation: "共同救援", event: "南疆商路救援" }); modify(s, { reputation: 10, will: 8, merit: 8 }); gainExp(s, 45); return result("你把最贵的药材先分给伤员。魏央接过护卫名单，商心慈也第一次把商队的账本交到你手里。", "good"); } },
      { label: "以蛊材换取沿途护卫契", tag: "交易", description: "用资源购买安全路线，商路会更快，但人情不会自动增加。", next: "vol2WhiteBone", effect: (s) => { startQuest(s, "volume2_caravan"); advanceQuest(s, "volume2_caravan", 0.25); s.flags.volume2Trade = true; s.flags.tradePath = true; updateRelationship(s, "shangxinci", { affinity: 6, trust: 5, relation: "商路往来", event: "用蛊材换护卫" }); updateRelationship(s, "weiyang", { affinity: 5, trust: 5, relation: "护卫与雇主", event: "签下南疆护卫契" }); s.inventory.materials = Math.max(0, s.inventory.materials - 1); s.inventory.yuan += 8; modify(s, { luck: 5, insight: 4 }); gainExp(s, 42); return result("你没有把安全寄托在一句承诺上，而是把护卫路线、货损上限和违约代价写进契纸。", "good"); } },
      { label: "夺下货箱，先用黑土身份换路", tag: "身份", description: "获得资源与情报，但会让商队把你视作危险的竞争者。", next: "vol2WhiteBone", effect: (s) => { startQuest(s, "volume2_caravan"); advanceQuest(s, "volume2_caravan", 0.25); s.flags.blackSoil = true; s.flags.volume2Predator = true; updateRelationship(s, "shangxinci", { affinity: -12, trust: -6, relation: "商路敌意", event: "黑土夺取货箱" }); updateRelationship(s, "weiyang", { affinity: -5, trust: -4, relation: "危险对象", event: "黑土夺货" }); s.inventory.yuan += 16; s.inventory.materials += 3; modify(s, { demon: 5, reputation: -7, insight: 8 }); gainExp(s, 50); return result("你让一只货箱换了主人，也让“黑土”这个名字提前出现在商家城的悬赏账上。", "warn"); } }
    ]
  },
  vol2WhiteBone: {
    chapter: "第二卷 · 白骨山",
    location: "白骨山·白骨洞外",
    meta: "白骨传承 · 商队过山",
    title: "白骨山不欢迎空手来客",
    intro: (s) => {
      const routeText = s.flags.volume2Rescue
        ? "你护住了伤员，商队因此没有在第一道骨兽关前散掉。"
        : s.flags.boneInheritanceClue
          ? "白骨洞中的回声已经记住你，传承的线索正从石缝里一点点浮出来。"
          : s.flags.bonePass === "blackSoil"
            ? "黑土的名号替你换来一纸通行令，但白骨山的散修仍在衡量你值不值得放行。"
            : "商队被迫停在骨雾边缘，所有人都在等一个能让队伍继续前进的决定。";
      return `<p>白骨山的雨水沿着灰白山壁流下，像无数道没有合拢的伤口。商队若想进入商家城，必须穿过白骨洞外的骨兽道；而洞中埋着一段足以改变后来者命数的传承。</p><p>${routeText}</p><p class="scene-emphasis">你可以救人、探传承、借黑土的名号换路，也可以和白凝冰暂时把刀锋对准同一个敌人。</p>`;
    },
    choices: [
      { label: "护住伤员，绕过骨兽道", tag: "救援", description: "牺牲一部分行程效率，换取商心慈与魏央更深的信任。", next: "vol2Merchant", effect: (s) => { s.flags.whiteBoneRescue = true; s.flags.bonePass = "rescue"; advanceQuest(s, "volume2_caravan", 0.5); updateRelationship(s, "shangxinci", { affinity: 8, trust: 5, relation: "白骨山互信", event: "护送伤员过骨兽道" }); updateRelationship(s, "weiyang", { affinity: 10, trust: 8, relation: "并肩救援", event: "白骨山救援" }); s.inventory.yuan = Math.max(0, s.inventory.yuan - 3); modify(s, { reputation: 8, will: 6, merit: 8 }); return result("你把最容易被骨兽盯上的伤员放在队伍中央，用护卫和货箱围出一条窄路。骨雾散开时，商队终于看见了通往商家城的山口。", "good"); } },
      { label: "强闯骨兽王巢，抢在传承关闭前开路", tag: "高危", description: "以战斗换取最快路线；严重失误或伤势过重时可能死在白骨山。", next: "vol2Merchant", actionCost: 2, condition: (s) => s.stats.rank >= 2 || s.flags.blackSoil || s.flags.baiBoneAlliance, lockedReason: "白骨山不是一转蛊师能硬闯的地方：至少二转，或先取得魔道/同盟路线。", effect: (s) => { const fight = resolveBattle(s, "白骨山骨兽王巢", 124, { exp: 42, merit: 18, materials: 4, yuan: 7, lethal: true, deathChance: 0.16, criticalFailureGap: 22 }); if (s.ending) return fight; s.flags.bonePass = fight.tone === "good" ? "beastKing" : "wounded"; s.flags.boneInheritanceClue = fight.tone === "good" || s.flags.boneInheritanceClue; setNpcSurvival(s, "shangxinci", fight.tone === "good" ? "商队随行" : "商队受损", "白骨山强闯骨兽王巢"); setNpcSurvival(s, "weiyang", fight.tone === "good" ? "负伤护卫" : "重伤休整", "白骨山强闯骨兽王巢"); updateRelationship(s, "weiyang", { affinity: fight.tone === "good" ? 5 : -8, trust: fight.tone === "good" ? 4 : -5, relation: fight.tone === "good" ? "负伤同行" : "救命债", event: "白骨山强闯骨兽王巢" }); return result(`${fight.text} ${fight.tone === "good" ? "骨兽王倒下后，传承入口短暂亮起，商队得以从最快的山口通过。" : "你们没有倒在骨兽王爪下，却只能带着伤势绕向商家城。"}`, fight.tone); } },
      { label: "进入白骨洞，寻找骨肉团圆蛊线索", tag: "传承", description: "从白骨传承中寻找改变商队与自身命数的线索，代价是让同行者暴露在骨兽视线下。", next: "vol2Merchant", condition: (s) => (s.stats.insight || 0) >= 6 || s.flags.hiddenRoute || s.flags.volume2Rescue, lockedReason: "骨洞的回声太乱，你还无法从中辨认出传承线索。", effect: (s) => { s.flags.boneInheritanceClue = true; s.flags.bonePass = "inheritance"; advanceQuest(s, "volume2_caravan", 0.5); s.inventory.materials += 2; updateRelationship(s, "bainingbing", { affinity: 6, trust: 3, relation: "白骨同行", event: "白骨洞传承线索" }); modify(s, { insight: 10, will: -8 }); return result("你没有贸然触碰骨壁上的蛊纹，而是先记下每一道回声的间隔。石缝深处浮出一缕骨肉相连的气息，足够你带着线索离开，却不足以让你现在就取走传承。", "warn"); } },
      { label: "以黑土身份换取通行令", tag: "身份", description: "用魔道名号和一笔资源买路，商队会更快，但商心慈会记住这份危险。", next: "vol2Merchant", condition: (s) => Boolean(s.flags.blackSoil) || (s.stats.demon || 0) >= 3, lockedReason: "魔道散修不会为陌生人开路；先让黑土的名号或魔意抵达白骨山。", effect: (s) => { s.flags.blackSoil = true; s.flags.bonePass = "blackSoil"; advanceQuest(s, "volume2_caravan", 0.5); s.inventory.yuan += 10; modify(s, { demon: 4, reputation: -6, insight: 8 }); updateRelationship(s, "shangxinci", { affinity: -6, trust: -4, relation: "白骨山提防", event: "黑土换取白骨通行令" }); return result("你把黑土的名号压在通行令上，又把一袋元石推到散修面前。骨兽道让开了一线，商队也因此知道：这条路不是免费的。", "warn"); } },
      { label: "与白凝冰暂结盟，斩断骨兽道", tag: "宿敌同盟", description: "让十绝体的锋芒替商队开路，胜负会重新定义你与白凝冰的关系。", next: "vol2Merchant", condition: (s) => s.characterId === "bainingbing" || Boolean(s.npcs?.bainingbing) && (((s.npcs?.bainingbing?.affinity || 0) >= 20) || s.flags.baiRuinAlliance || s.flags.baiTicket), lockedReason: "白凝冰还没有把你视为值得并肩的对手。", effect: (s) => { const fight = resolveBattle(s, "白骨山骨兽群", 96, { exp: 36, merit: 16, materials: 3, yuan: 5 }); s.flags.baiBoneAlliance = fight.tone === "good"; s.flags.bonePass = "alliance"; advanceQuest(s, "volume2_caravan", 0.5); updateRelationship(s, "bainingbing", { affinity: fight.tone === "good" ? 10 : -6, trust: fight.tone === "good" ? 5 : -3, relation: fight.tone === "good" ? "白骨临盟" : "危险竞争", event: "白骨山并肩斩兽" }); return result(`${fight.text} ${fight.tone === "good" ? "你们没有交换誓言，只交换了一次背靠背的出刀。骨兽道被斩开，商队得以继续上路。" : "骨兽退入雾中，你们之间的距离却比出发前更难测量。"}`, fight.tone); } }
    ]
  },
  vol2Merchant: {
    chapter: "第二卷 · 商家城",
    location: "商家城·外城交易场",
    meta: "身份与信誉 · 商心慈线",
    title: "每一盏灯都有账本",
    intro: (s) => {
      const boneRoute = s.flags.whiteBoneRescue
        ? "你带着救援伤员的名声进城，商心慈愿意把一处临时铺面交给你打理。"
        : s.flags.boneInheritanceClue
          ? "白骨洞的线索还藏在袖中，几家蛊师已经从你的货单里闻到了传承的味道。"
          : s.flags.bonePass === "blackSoil"
            ? "黑土换来的通行令让你先一步入城，但商家城的眼线也先一步记下了你的行踪。"
            : s.flags.baiBoneAlliance
              ? "你和白凝冰并肩斩开的山口成了最醒目的谈资，演武场很快会有人来试你的刀。"
              : "你带着白骨山的灰尘进入外城，商队的货损和护卫名册都在等待你的处置。";
      return `<p>商队终于抵达外城。这里的灯火比古月山寨明亮，却没有一盏灯白白照人：货物、血缘、护卫和名声都在暗中标价。</p><p>${boneRoute}</p><p class="scene-emphasis">商队出山的任务已经完成，三王传承的竞争者正在外城集结。你可以先建立自己的立足处，再决定以什么身份进入传承。</p>`;
    },
    choices: [
      { label: "替商心慈保住认亲凭据", tag: "人道", description: "帮助她在商队中站稳，换取一条稳定的传承情报线。", next: "vol2ThreeKings", effect: (s) => { advanceQuest(s, "volume2_caravan"); startQuest(s, "volume2_three_kings"); s.flags.merchantTrust = true; updateRelationship(s, "shangxinci", { affinity: 14, trust: 10, relation: "商路盟友", event: "保住认亲凭据" }); updateRelationship(s, "weiyang", { affinity: 5, trust: 5, relation: "可信同行", event: "商家城护送" }); modify(s, { reputation: 12, will: 8, merit: 10 }); gainExp(s, 46); return result("你没有替商心慈做决定，只把被人动过的凭据放回她手中。她第一次用自己的名字，而不是货物价值，向商队发号施令。", "good"); } },
      { label: "登上演武场，以力道争筹码", tag: "演武", description: "连续挑战会留下伤势，但胜利能换来三王传承的入场令。", next: "vol2ThreeKings", effect: (s) => { startQuest(s, "volume2_three_kings"); advanceQuest(s, "volume2_caravan"); const fight = resolveBattle(s, "商家城演武对手", 88, { exp: 58, merit: 18, materials: 3, yuan: 8 }); s.flags.arenaPath = true; advanceQuest(s, "volume2_three_kings", fight.tone === "good" ? 0.5 : 0.25); updateRelationship(s, "bainingbing", { affinity: 6, trust: 3, relation: "演武竞争", event: "商家城演武" }); return result(`${fight.text} ${fight.tone === "good" ? "你的名字被写进传承候选名单。" : "你带伤拿到入场令，代价会在三王山继续追上来。"}`, fight.tone); } },
      { label: "以黑土身份倒卖传承情报", tag: "魔道交易", description: "提前获取三王山路线，但商心慈与正道势力会重新评估你。", next: "vol2ThreeKings", effect: (s) => { startQuest(s, "volume2_three_kings"); advanceQuest(s, "volume2_caravan"); advanceQuest(s, "volume2_three_kings", 0.5); s.flags.transmissionTrade = true; s.flags.blackSoil = true; updateRelationship(s, "shangxinci", { affinity: -5, trust: -3, relation: "利益合作", event: "倒卖传承情报" }); updateRelationship(s, "tie_ruonan", { affinity: -3, trust: 2, relation: "追查交易", event: "商家城情报流通" }); s.inventory.yuan += 22; modify(s, { insight: 12, reputation: -4, demon: 3 }); gainExp(s, 52); return result("你把三王山的地图拆成三份卖给三拨人。每个人都以为自己买到了先手，只有你知道先手也会互相冲撞。", "warn"); } },
      { label: "在外城摆出临时药材摊", tag: "经营", description: "把白骨山带出的材料变成商家城的第一份信用，适合商心慈路线。", next: "vol2ThreeKings", condition: (s) => Boolean(s.flags.whiteBoneRescue || s.flags.boneInheritanceClue || s.flags.bonePass === "blackSoil" || s.flags.baiBoneAlliance), lockedReason: "你还没有带着足够的白骨山资源和信誉进入外城交易场。", effect: (s) => { startQuest(s, "volume2_three_kings"); advanceQuest(s, "volume2_caravan"); advanceQuest(s, "volume2_three_kings", 0.35); s.flags.merchantStall = true; s.inventory.yuan += 8; s.inventory.materials = Math.max(0, s.inventory.materials - 1); updateRelationship(s, "shangxinci", { affinity: 12, trust: 8, relation: "外城合伙", event: "外城药材摊" }); updateRelationship(s, "weiyang", { affinity: 5, trust: 3, relation: "经营护卫", event: "外城摊位护持" }); modify(s, { reputation: 10, will: 4, insight: 6 }); return result("你没有急着把白骨山的材料卖给最高价，而是先在外城摆出一张小桌。第一批客人带走药材，也把你的名字带进了商家城的账本。", "good"); } }
    ]
  },
  vol2ThreeKings: {
    chapter: "第二卷 · 三叉山",
    location: "三叉山·三王传承入口",
    meta: "传承竞争 · 三条道痕",
    title: "三王山不收旁观者",
    intro: (s) => `<p>三叉山的山势像三只互相撕咬的手。犬王、信王、爆王留下的传承彼此排斥，竞争者却都想把三条路的钥匙攥在掌心。</p><p>${s.flags.arenaPath ? "演武场的伤还没有结痂，你已经被认作可以争夺传承的对手。" : s.flags.transmissionTrade ? "你卖出的地图正在山中交错，下一次相遇很可能不是交易。" : "商队的灯火在山脚缩成一点，传承中的声音开始要求你下注。"}</p>`,
    choices: [
      { label: "犬王传承：先救出被困蛊师", tag: "救援", description: "牺牲一段探索时间，换取兽群线和更多可靠盟友。", next: "vol2Inheritance", effect: (s) => { startQuest(s, "volume2_three_kings"); advanceQuest(s, "volume2_three_kings", 0.5); s.flags.kingPath = "dog"; s.flags.dogKing = true; updateRelationship(s, "weiyang", { affinity: 8, trust: 6, relation: "传承同行", event: "犬王传承救援" }); modify(s, { merit: 14, will: 8, insight: 5 }); gainExp(s, 58); return result("犬群散开时，被困的蛊师把一枚传承骨牌塞给你。它不值元石，却能让一条路在关键时刻为你亮起。", "good"); } },
      { label: "信王传承：解开信念石阵", tag: "智取", description: "以洞察和信誉换取地灵线索，适合经营与人道路线。", next: "vol2Inheritance", effect: (s) => { startQuest(s, "volume2_three_kings"); advanceQuest(s, "volume2_three_kings", 0.5); s.flags.kingPath = "belief"; s.flags.beliefKing = true; updateRelationship(s, "tie_ruonan", { affinity: 7, trust: 6, relation: "证据盟友", event: "信王石阵取证" }); modify(s, { insight: 16, will: 6, reputation: 5 }); gainExp(s, 62); return result("石阵没有问你强不强，只问你愿意为哪一句承诺付出代价。你用一段真实的商路记录换来了地灵的回应。", "good"); } },
      { label: "爆王传承：强夺传承钥匙", tag: "高危", description: "以战斗抢下最快入口，失败会积累魔意并降低 NPC 信任。", next: "vol2Inheritance", effect: (s) => { startQuest(s, "volume2_three_kings"); advanceQuest(s, "volume2_three_kings", 0.5); s.flags.kingPath = "blast"; s.flags.blastKing = true; const fight = resolveBattle(s, "爆王传承守门兽", 118, { exp: 80, merit: 22, materials: 5, yuan: 10 }); updateRelationship(s, "bainingbing", { affinity: fight.tone === "good" ? 10 : -6, trust: fight.tone === "good" ? 4 : -3, relation: fight.tone === "good" ? "强者互认" : "危险竞争", event: "爆王传承争夺" }); modify(s, { demon: fight.tone === "good" ? 2 : 5 }); return result(`${fight.text} ${fight.tone === "good" ? "钥匙在你手中发热，三王山的地灵开始重新计算你的资格。" : "钥匙没有落袋，但传承已经记住了你的杀意。"}`, fight.tone); } }
    ]
  },
  vol2Inheritance: {
    chapter: "第二卷 · 三王传承",
    location: "三叉山·传承腹地",
    meta: "第二空窍 · 地灵选择",
    title: "传承尽头不是宝箱",
    intro: (s) => `<p>三王留下的真正考验不在最后一只蛊虫，而在你愿意让谁替你承担传承的代价。石壁后有第二空窍蛊的残影，另一侧则传来狐仙福地衰弱的呼吸。</p><p>当前传承路线：${s.flags.kingPath === "dog" ? "犬王·救援" : s.flags.kingPath === "belief" ? "信王·取证" : "爆王·强夺"}。无论选择哪一条，狐仙福地都不会再等第二次。</p>`,
    choices: [
      { label: "修补地灵裂隙，换取福地坐标", tag: "经营", description: "优先获得狐仙福地入口，保留后续经营和商路关系；仙蛊不会在三王传承阶段提前发放。", next: "vol2FoxLand", effect: (s) => { startQuest(s, "volume2_three_kings"); advanceQuest(s, "volume2_three_kings", 0.5); s.flags.foxLandEntrance = true; s.flags.landRepair = true; s.blessedLand = { name: "狐仙福地·外域", stability: 52, spirit: 38, resources: 18, contract: false }; grantGear(s, "landBell"); modify(s, { insight: 10, reputation: 8, will: -6 }); gainExp(s, 78); return result("你没有先伸手拿蛊，而是用传承骨牌补上福地裂隙。地灵把一枚坐标推到你脚边，仙蛊的门槛仍然留在卷末。", "good"); } },
      { label: "以第二空窍蛊换取传承全图", tag: "力量", description: "获得第二空窍的雏形与更高容量；这条路线与定仙游互斥，卷末不能再取定仙游。", next: "vol2FoxLand", effect: (s) => { startQuest(s, "volume2_three_kings"); advanceQuest(s, "volume2_three_kings", 0.5); ensureProgression(s).secondApertureRoute = true; s.flags.foxLandEntrance = true; s.flags.secondAperture = true; s.blessedLand = { name: "狐仙福地·未认主", stability: 34, spirit: 22, resources: 20, contract: false }; s.aperture.capacity = clamp(s.aperture.capacity + 12, 20, 100); s.aperture.essence = clamp(s.aperture.essence + 8, 0, s.aperture.capacity); modify(s, { insight: 6, demon: 2, will: -12 }); gainExp(s, 90); return result("第二空窍的光膜只存在了一瞬，却足够让你的空窍拓宽。你已经押下注窍路线，定仙游将不再属于这一局。", "warn"); } },
      { label: "把传承坐标卖给竞争者", tag: "交易", description: "用传承换资源和商路保护，狐仙福地的初始稳定度会下降。", next: "vol2FoxLand", effect: (s) => { startQuest(s, "volume2_three_kings"); advanceQuest(s, "volume2_three_kings", 0.5); s.flags.foxLandEntrance = true; s.flags.transmissionTrade = true; s.blessedLand = { name: "狐仙福地·被标价", stability: 26, spirit: 18, resources: 26, contract: false }; s.inventory.yuan += 36; updateRelationship(s, "shangxinci", { affinity: 8, trust: 4, relation: "传承交易", event: "出售狐仙福地坐标" }); updateRelationship(s, "tie_ruonan", { affinity: -8, trust: -4, relation: "重大嫌疑", event: "传承坐标外泄" }); modify(s, { reputation: -6, insight: 8, demon: 4 }); gainExp(s, 84); return result("地图换成元石，元石又换成更大的地图。只是当狐仙福地的坐标被三方同时记住时，你知道这笔交易迟早会回来收账。", "warn"); } }
    ]
  },
  vol2FoxLand: {
    chapter: "第二卷 · 狐仙福地",
    location: "狐仙福地·外域",
    meta: "仙凡门槛 · 卷末检查点",
    title: "地灵把一方天地递给谁",
    intro: (s) => `<p>狐仙福地并不是一座藏满宝物的仓库。月华从破碎的天空落下，石人、异兽和地灵的残念都在等待一个新的秩序。</p><p>福地稳定度 ${s.blessedLand?.stability || 0}% · 地灵亲和 ${s.blessedLand?.spirit || 0}% · 资源 ${s.blessedLand?.resources || 0}。三王传承的任务已经完成，真正的卷末选择现在才开始。</p>`,
    choices: [
      { label: "炼定仙游，保住资源潮汐", tag: "卷末仙蛊", description: "三转巅峰完成资源准备后突破四转初阶，只在第二卷狐仙福地卷末获得定仙游；不能与第二空窍路线并存。", condition: (s) => Boolean(s.blessedLand) && !ensureProgression(s).secondApertureRoute && s.stats.rank === 3 && s.stats.stage === 3 && s.blessedLand.stability >= 40, lockedReason: "需要三转巅峰、福地稳定度和足够的元石、蛊材与洞察，且不能已经选择第二空窍。", effect: (s) => { const breakthrough = prepareFourTurn(s); if (breakthrough.tone !== "good") return breakthrough; s.blessedLand.contract = true; s.blessedLand.stability = clamp(s.blessedLand.stability + 12, 0, 100); s.blessedLand.spirit = clamp(s.blessedLand.spirit + 18, 0, 100); s.flags.foxLandContract = true; updateRelationship(s, "shangxinci", { affinity: 8, trust: 6, relation: "福地盟友", event: "以福地契约守住商路" }); modify(s, { reputation: 12, insight: 8, will: 12 }); return finishSecondVolumeRoute(s, "fixedTravel", { id: "volume2_fixed_travel", title: "狐仙福地·定仙游入手", subtitle: "你以四转初阶的代价，换来一条只在卷末才打开的空间坐标。", text: "三王山的传承沉入福地边缘，商队的灯火则在远处变成一条可被重新组织的路。定仙游终于落入手中，但第二空窍的可能性已经被你亲手放下。", tone: "宙道·卷末", location: "狐仙福地" }, true); } },
      { label: "炼化第二空窍，放弃定仙游", tag: "互斥路线", description: "以第二空窍换取更高容量，再完成四转初阶突破；本局不再获得定仙游。", condition: (s) => Boolean(s.blessedLand) && ensureProgression(s).secondApertureRoute && s.stats.rank === 3 && s.stats.stage === 3, lockedReason: "需要已经选择第二空窍路线，并在资源、洞察与三转巅峰上完成卷末突破。", effect: (s) => { const breakthrough = prepareFourTurn(s); if (breakthrough.tone !== "good") return breakthrough; s.blessedLand.stability = clamp(s.blessedLand.stability - 8, 0, 100); s.blessedLand.spirit = clamp(s.blessedLand.spirit + 4, 0, 100); modify(s, { insight: 10, will: -14, demon: 2 }); return finishSecondVolumeRoute(s, "secondAperture", { id: "volume2_second_aperture", title: "狐仙福地·第二空窍", subtitle: "你放弃定仙游，把更大的空窍和更长的凡道握在手里。", text: "第二空窍的光膜在福地深处稳定下来。你没有提前触碰六转仙元，也没有把定仙游写进这局命数；四转初阶，已经是第二卷末足够沉重的代价。", tone: "力量·互斥", location: "狐仙福地" }, true); } },
      { label: "让白凝冰决定谁拿福地门票", tag: "宿敌", description: "在第二空窍路线之上把选择交给最危险的同路人，可能换来临时同盟，也可能提前引爆背叛。", condition: (s) => (Boolean(s.npcs?.bainingbing) || s.characterId === "bainingbing") && ensureProgression(s).secondApertureRoute && s.stats.rank === 3 && s.stats.stage === 3, lockedReason: "需要第二空窍路线、三转巅峰和卷末突破资格。", effect: (s) => { const breakthrough = prepareFourTurn(s); if (breakthrough.tone !== "good") return breakthrough; s.flags.baiTicket = true; updateRelationship(s, "bainingbing", { affinity: 12, trust: 8, relation: "福地临盟", event: "共享狐仙福地门票" }); updateRelationship(s, "fangyuan", { affinity: 8, trust: 5, relation: "临时同盟", event: "狐仙福地共同落子" }); if (s.blessedLand) { s.blessedLand.contract = true; s.blessedLand.spirit = clamp(s.blessedLand.spirit + 6, 0, 100); } modify(s, { reputation: 5, will: 6, insight: 10 }); return finishSecondVolumeRoute(s, "secondAperture", { id: "volume2_alliance", title: "狐仙福地·方白临盟", subtitle: "宿敌没有消失，只是在仙窍门前暂时把刀收回鞘中。", text: "福地的门没有问你们谁更正确，只记录了谁愿意在资源最少的时候留下一个位置。你获得第二空窍，却没有得到定仙游，第三卷的关系因此更危险也更有价值。", tone: "临盟·宿敌", location: "狐仙福地" }, true); } }
    ]
  },
  vol3BlessedLand: {
    chapter: "第三卷 · 狐仙福地",
    location: "狐仙福地·外域",
    meta: "福地经营 · 北原前夜",
    title: "福地养得起多少野心",
    intro: (s) => {
      const land = s.blessedLand || { stability: 0, spirit: 0, resources: 0 };
      return `<p>狐仙福地刚刚接纳新的秩序，月华、石人和异兽都在试探你的边界。福地不是一座可以随意搬空的仓库，它会把每一次取用都记在稳定度上。</p><p>当前稳定度 ${land.stability}% · 地灵亲和 ${land.spirit}% · 资源 ${land.resources}。北原的王庭之争正在逼近，你必须先决定带什么样的福地底牌出发。</p><p class="scene-emphasis">你可以修补福地、换取军资、深入荡魂山，也可以先用一纸保护约把仙鹤门的视线引开。</p>`;
    },
    choices: [
      { label: "修补福地裂隙，先保住根基", tag: "经营", description: "提高稳定度和地灵亲和，换取前往北原前的一批蛊材。", next: "vol3NorthernPass", effect: (s) => { startQuest(s, "volume3_wangting"); s.blessedLand = s.blessedLand || { name: "狐仙福地", stability: 48, spirit: 34, resources: 24, contract: true }; s.blessedLand.stability = clamp(s.blessedLand.stability + 12, 0, 100); s.blessedLand.spirit = clamp(s.blessedLand.spirit + 8, 0, 100); s.inventory.materials += 2; modify(s, { insight: 8, will: 8, reputation: 5 }); gainExp(s, 30, "cultivation"); return result("你先补上福地最深处的裂缝，地灵才愿意把一批封存蛊材交给你。北原的风再急，也不能先吹垮你的根基。", "good"); } },
      { label: "以宝黄天交易补足军资", tag: "交易", description: "用福地资源换元石与情报，稳定度会下降，但北原身份更容易站稳。", next: "vol3NorthernPass", effect: (s) => { startQuest(s, "volume3_wangting"); s.blessedLand = s.blessedLand || { name: "狐仙福地", stability: 48, spirit: 34, resources: 24, contract: true }; const amount = Math.max(4, Math.floor((s.blessedLand.resources || 12) / 2)); s.blessedLand.resources = Math.max(0, s.blessedLand.resources - amount); s.blessedLand.stability = clamp(s.blessedLand.stability - 8, 0, 100); s.inventory.yuan += 24 + amount; s.inventory.materials += 3; modify(s, { insight: 8, reputation: 4, will: -4 }); gainExp(s, 24, "cultivation"); return result(`你把 ${amount} 份福地资源送入宝黄天，换回元石、蛊材和一份北原势力名录。稳定度下降了，但你的军资终于有了重量。`, "warn"); } },
      { label: "深入荡魂山边缘，取一批魂道资源", tag: "高危探索", description: "让异兽和魂道余波替你筛选资源，失败会留下伤势与魔意。", next: "vol3NorthernPass", effect: (s) => { startQuest(s, "volume3_wangting"); const fight = resolveBattle(s, "荡魂山边缘异兽", 124, { exp: 76, merit: 20, materials: 5, yuan: 14 }); s.flags.soulMountain = fight.tone === "good"; modify(s, { insight: fight.tone === "good" ? 9 : 3, demon: fight.tone === "good" ? 1 : 3 }); return result(`${fight.text} ${fight.tone === "good" ? "魂道资源被你封进蛊材匣，足够支撑一次北原冒险。" : "你只带回少量资源，却已经听见荡魂山在福地边缘留下的低鸣。"}`, fight.tone); } },
      { label: "与仙鹤门签下临时保护约", tag: "阵营交易", description: "支付元石换取仙鹤门暂时收回追查，未来会留下盟约代价。", next: "vol3NorthernPass", condition: (s) => s.inventory.yuan >= 8 || Boolean(s.flags.foxLandContract), lockedReason: "没有足够元石或福地契约，仙鹤门不会替你遮掩行踪。", effect: (s) => { startQuest(s, "volume3_wangting"); s.inventory.yuan = Math.max(0, s.inventory.yuan - 8); s.flags.cranePact = true; modify(s, { reputation: 8, insight: 5, will: -6 }); gainExp(s, 28, "cultivation"); return result("仙鹤门收下元石，也在契约背面留下了一行小字：北原之行若带回仙道遗产，保护约将自动转为索取。", "warn"); } }
    ]
  },
  vol3NorthernPass: {
    chapter: "第三卷 · 北原渡口",
    location: "黄龙江·北原渡口",
    meta: "身份伪装 · 常山阴入口",
    title: "北原只认得胜者的名字",
    intro: (s) => `<p>黄龙江把南疆与北原分成两种风。你从狐仙福地带来的资源已经装入行囊，真正需要藏好的却是自己的来历。</p><p>${s.flags.cranePact ? "仙鹤门的保护约替你挡住了第一轮追查，但契约的另一端正在等待收账。" : s.flags.soulMountain ? "荡魂山的余波还贴在你的蛊材匣上，北原的老牌蛊师一眼就能看出这不是普通商货。" : "渡口的蛊师正在询问你的来路，常山阴这个名字可以成为盾牌，也可以成为将来追杀你的证据。"}</p>`,
    choices: [
      { label: "以常山阴之名进入葛家", tag: "身份", description: "借狼王旧名换取北原落脚处，身份越稳，暴露时的代价越重。", next: "vol3Wangting", effect: (s) => { startQuest(s, "volume3_wangting"); s.flags.changshanYin = true; s.flags.identityEstablished = true; s.flags.wolfArmy = true; grantGear(s, "blackMantle"); advanceQuest(s, "volume3_wangting", 0.35); updateRelationship(s, "heiloulan", { affinity: 8, trust: 4, relation: "王庭观察", event: "常山阴身份进入北原" }); modify(s, { reputation: 10, merit: 8, insight: 6, will: -5 }); gainExp(s, 42, "cultivation"); return result("你用常山阴的经历讲完一段不长不短的故事，葛家没有完全相信，却愿意先把狼群和一处营地交给你。", "good"); } },
      { label: "以本名潜入北原，暂不认领狼王身份", tag: "隐匿", description: "减少身份暴露风险，换取更多观察时间，但王庭不会立刻给你席位。", next: "vol3Wangting", effect: (s) => { startQuest(s, "volume3_wangting"); s.flags.identityHidden = true; advanceQuest(s, "volume3_wangting", 0.25); modify(s, { insight: 14, reputation: -2, demon: 1, will: 5 }); gainExp(s, 34, "cultivation"); return result("你没有急着让北原记住一个名字。先记下部族旗号、粮道和谁在夜里更换守卫，身份可以晚些再亮。", "good"); } },
      { label: "以福地军资换取黑家邀请", tag: "阵营交易", description: "用资源购买黑家席位，让王庭的核心人物提前看见你的价值。", next: "vol3Wangting", condition: (s) => s.inventory.yuan >= 18 || Boolean(s.flags.merchantTrust) || Boolean(s.flags.foxLandContract), lockedReason: "你还没有足够的军资或商路信誉，黑家不会为陌生人递出邀请。", effect: (s) => { startQuest(s, "volume3_wangting"); s.inventory.yuan = Math.max(0, s.inventory.yuan - 18); s.flags.blackHouseInvitation = true; advanceQuest(s, "volume3_wangting", 0.4); updateRelationship(s, "heiloulan", { affinity: 10, trust: 7, relation: "军资合作者", event: "以福地军资换黑家邀请" }); modify(s, { reputation: 12, insight: 6, will: -4 }); gainExp(s, 36, "cultivation"); return result("黑家没有问你是不是常山阴，只问你能把多少资源送到王庭战线上。邀请令落入手中，代价也一并写进了背面。", "warn"); } },
      { label: "救下被追杀的太白云生", tag: "救援", description: "在身份尚未站稳时承担追杀，换取一位未来仙道盟友。", next: "vol3Wangting", effect: (s) => { startQuest(s, "volume3_wangting"); const fight = resolveBattle(s, "追杀太白云生的北原蛊师", 118, { exp: 58, merit: 14, materials: 3, yuan: 10 }); s.flags.taibaiRescue = fight.tone === "good"; advanceQuest(s, "volume3_wangting", fight.tone === "good" ? 0.4 : 0.2); updateRelationship(s, "taibai_yunsheng", { affinity: fight.tone === "good" ? 14 : 3, trust: fight.tone === "good" ? 10 : 2, relation: fight.tone === "good" ? "北原救命之交" : "受助同行", event: "北原渡口救援" }); return result(`${fight.text} ${fight.tone === "good" ? "太白云生没有追问你的真名，只把一枚旧令牌交给你。" : "你没有彻底甩开追杀，但太白云生记住了你曾经回头。"}`, fight.tone); } }
    ]
  },
  vol3Wangting: {
    chapter: "第三卷 · 北原王庭",
    location: "北原·王庭营地",
    meta: "王庭之争 · 阵营下注",
    title: "王庭的火只照亮下注的人",
    intro: (s) => `<p>北原的部族把粮草、俘虏和狼群都摆上了同一张战局图。黑楼兰需要兵权，东方余亮需要时间，刘文武则等着别人先暴露底牌。</p><p>${s.flags.changshanYin ? "常山阴的名字已经进入王庭席位，你可以把狼群变成军队，也可以把身份藏到更深处。" : "你还没有一个能让所有人闭嘴的名字，只能先用资源和情报替自己买一块站脚的雪地。"}</p><p class="scene-emphasis">王庭不是一次战斗，而是一场持续消耗盟友、粮道和身份的战争。</p>`,
    choices: [
      { label: "拥护黑楼兰，先夺王庭兵权", tag: "黑家盟约", description: "以军令和资源换取黑楼兰的信任，真阳楼阶段会得到一条强攻路线。", next: "vol3TrueSun", effect: (s) => { startQuest(s, "volume3_true_sun"); s.flags.blackLoulanAlliance = true; advanceQuest(s, "volume3_wangting", 0.5); updateRelationship(s, "heiloulan", { affinity: 16, trust: 10, relation: "王庭盟友", event: "拥护黑楼兰争王" }); modify(s, { reputation: 10, merit: 16, will: -8 }); gainExp(s, 56, "cultivation"); return result("你把军令压在黑楼兰面前，没有承诺永远服从，只承诺在真阳楼之前不让她先输。她接受了这份带着锋刃的盟约。", "good"); } },
      { label: "以狼群和战功换取王庭席位", tag: "奴道", description: "用常山阴的狼群参与战线，换取真阳楼入场资格。", next: "vol3TrueSun", condition: (s) => Boolean(s.flags.wolfArmy), lockedReason: "没有狼群或常山阴身份，你还无法在王庭战线上证明自己的价值。", effect: (s) => { startQuest(s, "volume3_true_sun"); const fight = resolveBattle(s, "王庭战线守军", 138, { exp: 84, merit: 22, materials: 4, yuan: 12 }); s.flags.wangtingMerit = fight.tone === "good"; advanceQuest(s, "volume3_wangting", fight.tone === "good" ? 0.5 : 0.25); updateRelationship(s, "heiloulan", { affinity: fight.tone === "good" ? 8 : -3, trust: fight.tone === "good" ? 5 : -2, relation: fight.tone === "good" ? "战功盟友" : "暂时利用", event: "王庭战线立功" }); return result(`${fight.text} ${fight.tone === "good" ? "你的狼群被写进王庭战功簿，真阳楼的入口因此对你打开。" : "你带着损失换来一枚入场令，黑楼兰开始重新估算你的价值。"}`, fight.tone); } },
      { label: "向东方余亮出售一份假情报", tag: "魔道交易", description: "以假情报扰乱竞争者，换取真阳楼关卡线索，但会损害黑家信任。", next: "vol3TrueSun", condition: (s) => (s.stats.insight || 0) >= 12, lockedReason: "你的洞察还不足以编出能骗过东方余亮的战局情报。", effect: (s) => { startQuest(s, "volume3_true_sun"); s.flags.falseIntel = true; advanceQuest(s, "volume3_wangting", 0.4); s.inventory.yuan += 20; updateRelationship(s, "heiloulan", { affinity: -6, trust: -4, relation: "互相提防", event: "向东方余亮出售假情报" }); modify(s, { insight: 12, reputation: -7, demon: 4, will: -5 }); gainExp(s, 48, "cultivation"); return result("你卖给东方余亮的地图少了一道真正的粮道，却多了一条足以让他误判的时间线。王庭没有立刻爆炸，但所有人都开始提前拔刀。", "warn"); } },
      { label: "护送太白云生进入王庭", tag: "人道", description: "让一位不愿放弃救人的蛊师活到真阳楼前，未来可能影响升仙结果。", next: "vol3TrueSun", condition: (s) => Boolean(s.flags.taibaiRescue), lockedReason: "你还没有与太白云生建立足以共同穿过王庭的信任。", effect: (s) => { startQuest(s, "volume3_true_sun"); s.flags.taibaiEscort = true; advanceQuest(s, "volume3_wangting", 0.5); updateRelationship(s, "taibai_yunsheng", { affinity: 10, trust: 8, relation: "王庭同行", event: "护送太白云生进入王庭" }); modify(s, { reputation: 12, will: 8, merit: 10 }); gainExp(s, 44, "cultivation"); return result("太白云生没有问你为何要卷进王庭，只在你分配粮道时补上了最容易被忽略的伤员名单。你们终于一起走到真阳楼的阴影下。", "good"); } }
    ]
  },
  vol3TrueSun: {
    chapter: "第三卷 · 真阳楼",
    location: "王庭福地·真阳楼外层",
    meta: "琉璃楼主令 · 墨瑶残意",
    title: "真阳楼不把遗产交给旁观者",
    intro: (s) => `<p>八十八角真阳楼悬在王庭福地上空，楼层像一枚枚被巨阳意志打磨过的棋子。每一层都有资源，也都有一个会把竞争者推向彼此的规则。</p><p>${s.flags.blackLoulanAlliance ? "黑楼兰的军令替你打开了强攻入口。" : s.flags.falseIntel ? "你卖出的假情报正在楼外发酵，真阳楼内的竞争者会比预想更快相遇。" : "你只能从一枚不完整的琉璃楼主令开始，逐层证明自己不是来捡遗产的。"}</p>`,
    choices: [
      { label: "凭黑楼兰盟约领取琉璃楼主令", tag: "强攻", description: "把王庭盟约换成真阳楼入场凭证，后续可以直接挑战关键关卡。", next: "vol3TrueSunDepth", condition: (s) => Boolean(s.flags.blackLoulanAlliance), lockedReason: "黑楼兰还没有把王庭军令压到你手里。", effect: (s) => { startQuest(s, "volume3_true_sun"); s.flags.trueSunToken = "black"; advanceQuest(s, "volume3_true_sun", 0.4); updateRelationship(s, "heiloulan", { trust: 6, event: "以王庭盟约换取楼主令" }); modify(s, { merit: 10, will: -6, insight: 6 }); return result("黑楼兰把一枚染血的琉璃楼主令推给你。她没有说这是信任，只说真阳楼里最先掉下去的人，通常没有第二次解释的机会。", "good"); } },
      { label: "以常山阴狼群闯过前三关", tag: "奴道战术", description: "用狼群消耗楼层守卫，换取材料和更深的真传坐标。", next: "vol3TrueSunDepth", condition: (s) => Boolean(s.flags.changshanYin || s.flags.wolfArmy), lockedReason: "没有常山阴身份或狼群，你无法承担前三关的持续消耗。", effect: (s) => { startQuest(s, "volume3_true_sun"); const fight = resolveBattle(s, "真阳楼前三关守卫", 152, { exp: 96, merit: 18, materials: 5, yuan: 14 }); if (fight.tone === "good") s.flags.trueSunToken = "wolf"; advanceQuest(s, "volume3_true_sun", fight.tone === "good" ? 0.5 : 0.2); return result(`${fight.text} ${fight.tone === "good" ? "狼群替你撕开前三层的封锁，楼主令的残片在血光里显形。" : "狼群退回阴影，你只带走一份残缺坐标，真阳楼暂时没有承认你的资格。"}`, fight.tone); } },
      { label: "与墨瑶意志交易一段真传记忆", tag: "智道交易", description: "让残意替你标出一条安全楼层，但必须承受真假记忆混杂的代价。", next: "vol3TrueSunDepth", condition: (s) => (s.stats.insight || 0) >= 12, lockedReason: "你的洞察还不足以分辨墨瑶意志话语中的真传与陷阱。", effect: (s) => { startQuest(s, "volume3_true_sun"); s.flags.moYaBargain = true; s.flags.trueSunToken = "memory"; advanceQuest(s, "volume3_true_sun", 0.4); updateRelationship(s, "mo_ya", { affinity: 10, trust: 4, relation: "残意交易", event: "与墨瑶意志交易真传记忆" }); modify(s, { insight: 14, will: -14, demon: 3 }); return result("墨瑶把一段不属于你的记忆塞进识海。你看见真阳楼曾经如何吞下一个女人的执念，也看见了一条通往深层真传的窄路。", "warn"); } },
      { label: "先救太白云生，再进入真传层", tag: "救援", description: "让太白云生带着救人经验进入真阳楼，后续升仙护持条件会更稳定。", next: "vol3TrueSunDepth", condition: (s) => Boolean(s.flags.taibaiEscort), lockedReason: "太白云生还没有跟你一起走到真阳楼门前。", effect: (s) => { startQuest(s, "volume3_true_sun"); s.flags.taibaiRescue = true; s.flags.trueSunToken = "guardian"; advanceQuest(s, "volume3_true_sun", 0.35); updateRelationship(s, "taibai_yunsheng", { affinity: 8, trust: 8, relation: "真传同行", event: "救援太白云生进入真传层" }); modify(s, { reputation: 10, will: 8, insight: 5 }); return result("你先把太白云生从楼层裂隙边拉回来，再让他看见真传入口。真阳楼没有因此变得仁慈，却少了一名被它随手吞掉的人。", "good"); } }
    ]
  },
  vol3TrueSunDepth: {
    chapter: "第三卷 · 真阳楼深层",
    location: "王庭福地·真阳楼深层",
    meta: "巨阳遗产 · 大同风幕",
    title: "真传越近，活路越少",
    intro: (s) => `<p>楼层深处没有王庭的喧哗，只有巨阳意志留下的冷光。墨瑶的残意在石壁后低语，黑楼兰的军令则在你袖中发热。</p><p>${s.flags.moYaBargain ? "你带着一段真假难辨的记忆前进，任何一扇门都可能要求你先承认自己被利用。" : s.flags.trueSunToken ? "琉璃楼主令的残片已经指向最后一层，真正的代价不再是入场，而是能否活着离开。" : "你还缺一把能打开深层真传的钥匙，楼层正在把你的退路一寸寸收走。"}</p>`,
    choices: [
      { label: "引爆大同风幕，毁掉真阳楼核心", tag: "毁楼", description: "正面承受巨阳意志的反噬，成功后进入六转仙僵化准备。", next: (s) => s.flags.trueSunDestroyed ? "vol3Ascension" : "vol3TrueSunDepth", condition: (s) => Boolean(s.flags.trueSunToken || s.flags.moYaBargain), lockedReason: "你还没有取得楼主令残片或墨瑶意志的深层记忆。", effect: (s) => { const fight = resolveBattle(s, "真阳楼核心守卫", 176, { exp: 112, merit: 26, materials: 6, yuan: 16 }); if (fight.tone === "good") { s.flags.trueSunDestroyed = true; advanceQuest(s, "volume3_true_sun", 0.5); } return result(`${fight.text} ${fight.tone === "good" ? "大同风幕从核心处炸开，八十八角真阳楼开始失去支撑。" : "核心守卫没有倒下，楼层把你的退路重新封死。"}`, fight.tone); } },
      { label: "护住太白云生，完成升仙前的最后救援", tag: "人道", description: "在真阳楼崩毁前守住太白云生，成功后既能毁楼也能留下独立结局条件。", next: (s) => s.flags.trueSunDestroyed ? "vol3Ascension" : "vol3TrueSunDepth", condition: (s) => Boolean(s.flags.taibaiRescue || s.flags.taibaiEscort), lockedReason: "你还没有把太白云生带到真阳楼深层。", effect: (s) => { const fight = resolveBattle(s, "真阳楼崩毁前的追兵", 160, { exp: 104, merit: 22, materials: 5, yuan: 12 }); if (fight.tone === "good") { s.flags.trueSunDestroyed = true; s.flags.taibaiAscension = true; advanceQuest(s, "volume3_true_sun", 0.5); updateRelationship(s, "taibai_yunsheng", { affinity: 12, trust: 10, relation: "升仙守护", event: "真阳楼深层护持升仙" }); } return result(`${fight.text} ${fight.tone === "good" ? "太白云生抓住破碎真传的光，升仙的门槛在真阳楼坍塌前打开。" : "你和太白云生暂时退回上一层，升仙与毁楼都还没有完成。"}`, fight.tone); } },
      { label: "吞下巨阳真传，放弃公开毁楼", tag: "遗产", description: "以墨瑶记忆和洞察换取隐秘出口，真阳楼会被你从内部改写。", next: "vol3Ascension", condition: (s) => Boolean(s.flags.moYaBargain) && (s.stats.insight || 0) >= 18, lockedReason: "墨瑶的记忆还不完整，无法替你定位巨阳真传的隐秘出口。", effect: (s) => { s.flags.giantSunLegacy = true; s.flags.trueSunDestroyed = true; advanceQuest(s, "volume3_true_sun", 0.5); updateRelationship(s, "mo_ya", { affinity: 8, trust: 5, relation: "遗产共谋", event: "吞下巨阳真传" }); modify(s, { insight: 16, will: -18, demon: 4 }); return result("你没有让大同风幕从外部撕开真阳楼，而是把巨阳真传的一段核心道痕吞进自己的空窍。楼层仍会崩毁，只是没有人能确认是谁先改写了它。", "warn"); } },
      { label: "在楼层废墟中搜集仙僵化材料", tag: "准备", description: "只可进行一次，补足元石、蛊材与洞察，避免关键突破变成无路可走的锁。", next: "vol3TrueSunDepth", condition: (s) => !s.flags.zhenyangScavenge, effect: (s) => { s.flags.zhenyangScavenge = true; s.inventory.yuan += 10; s.inventory.materials += 3; modify(s, { insight: 6, will: -6 }); gainExp(s, 38, "cultivation"); return result("你没有急着冲向最后一层，而是在坍塌的楼板下找到一批封存材料。它们不够替你承受仙僵化，却能让下一次准备少一道断口。", "good"); } }
    ]
  },
  vol3Ascension: {
    chapter: "第三卷 · 仙僵化",
    location: "王庭福地·大同风幕",
    meta: "六转仙僵 · 智慧蛊助力",
    title: "真阳楼之后，先失去肉身",
    intro: (s) => `<p>真阳楼的核心已经崩裂，王庭福地却没有因此安静。大同风幕正在聚拢，所有活着离开的人都要为巨阳遗产和北原战争支付最后一笔账。</p><p>当前修为：${RANK_NAMES[s.stats.rank]}·${STAGE_NAMES[s.stats.stage]}。仙僵化需要五转巅峰、元石、蛊材和洞察；突破之后，你还要处理仙窍失去生机、智慧蛊消耗和仙僵资源供给，才能真正进入第四卷。</p><p class="scene-emphasis">这一步没有普通经验捷径。你可以先搜集材料，或使用“闭关修行”把当前阶段推进到五转巅峰。</p>`,
    choices: [
      { label: "承受六臂天尸王异变", tag: "仙僵化", description: "完成第三卷关键突破，承受仙窍失去生机的代价，随后处理仙僵资源账。", next: "vol3ImmortalAftermath", condition: (s) => Boolean(s.flags.trueSunDestroyed) && s.stats.rank === 5 && s.stats.stage === 3 && s.inventory.yuan >= 28 && s.inventory.materials >= 8 && s.stats.insight >= 24, effect: (s) => completeThirdVolumeRoute(s, "trueSun") },
      { label: "与太白云生共同渡过仙僵化", tag: "人道盟约", description: "需要完成太白云生的升仙护持，之后仍要为仙窍和智慧蛊筹措供给。", next: "vol3ImmortalAftermath", condition: (s) => Boolean(s.flags.trueSunDestroyed && s.flags.taibaiAscension) && s.stats.rank === 5 && s.stats.stage === 3 && s.inventory.yuan >= 28 && s.inventory.materials >= 8 && s.stats.insight >= 24, effect: (s) => completeThirdVolumeRoute(s, "taibai") },
      { label: "让黑楼兰的军令替你遮掩仙僵气息", tag: "黑家盟约", description: "需要黑楼兰盟约，之后可以用王庭关系换取仙僵资源。", next: "vol3ImmortalAftermath", condition: (s) => Boolean(s.flags.trueSunDestroyed && s.flags.blackLoulanAlliance) && s.stats.rank === 5 && s.stats.stage === 3 && s.inventory.yuan >= 28 && s.inventory.materials >= 8 && s.stats.insight >= 24, effect: (s) => completeThirdVolumeRoute(s, "blackLoulan") },
      { label: "暂留废墟，继续筹措仙僵化材料", tag: "准备", description: "不推进卷末，先用行动补齐元石、蛊材和洞察。", condition: (s) => !s.progression?.immortalZombie, effect: (s) => { s.inventory.yuan += 6; s.inventory.materials += 2; modify(s, { insight: 4, will: -4 }); gainExp(s, 24, "cultivation"); return result("你把真阳楼废墟中还能用的东西一一收起。没有人会为这份谨慎喝彩，但它可能让你在仙僵化后多活几日。", "good"); } }
    ]
  },
  vol3ImmortalAftermath: {
    chapter: "第三卷 · 真阳楼余波",
    location: "王庭福地·真阳楼废墟",
    meta: "仙僵余波 · 智慧蛊与盟约",
    title: "活下来以后，先算自己还能活多久",
    intro: (s) => `<p>仙僵化没有带来真正的安宁。你的肉身失去生机，智慧蛊在空窍深处发出细密的鸣响，真阳楼的残火则把王庭福地照成一张没有遮掩的账本。</p><p>当前修为：${RANK_NAMES[s.stats.rank]}·${STAGE_NAMES[s.stats.stage]} · 元石 ${s.inventory.yuan} · 蛊材 ${s.inventory.materials}。${s.flags.thirdVolumeRoute === "taibai" ? "太白云生已经从真传层活下来，他希望你先把救人的路留住。" : s.flags.thirdVolumeRoute === "blackLoulan" ? "黑楼兰的军令还在你手里，王庭毁灭后它既能遮掩身份，也能换来资源。" : "没有人会替你承担仙僵之身的消耗，哪怕智慧蛊已经在帮你寻找答案。"}</p><p class="scene-emphasis">这一段不再直接提高修为。你要决定的是：用智慧换判断、用盟约换资源，还是把福地继续经营成自己的供给线。</p>`,
    choices: [
      { label: "让智慧蛊推演大同风幕余痕", tag: "智道", description: "消耗元石与心志，换取一段关于仙窍衰败和追杀路线的判断。", next: "vol3ImmortalEconomy", condition: (s) => Boolean(s.progression?.wisdomGuSupport) && s.stats.insight >= 24 && s.inventory.yuan >= 6, lockedReason: "智慧蛊已经在场，但你还缺少六点元石或足够的洞察来承受第一次推演。", effect: (s) => { const progression = ensureProgression(s); s.inventory.yuan -= 6; progression.wisdomDeductions += 1; s.flags.wisdomDeduced = true; advanceQuest(s, "volume3_immortal_economy", 0.35); updateRelationship(s, "mo_ya", { affinity: s.flags.moYaBargain ? 5 : -2, trust: 3, relation: "智道互探", event: "推演大同风幕余痕" }); modify(s, { insight: 12, will: -12, stability: -6 }); return result("智慧蛊沿着大同风幕的裂痕推演下去。你看见仙窍会在哪里失血，也看见一条不必立刻暴露身份的资源线。答案没有让你更强，只让你少走一步死路。", "warn"); } },
      { label: "以僵盟契约换取仙僵资源", tag: "仙僵交易", description: "交出一部分王庭战功与自由，换取元石、蛊材和一个暂时安全的落脚处。", next: "vol3ImmortalEconomy", condition: (s) => s.stats.rank >= 6, effect: (s) => { const progression = ensureProgression(s); progression.zombieAlliance = true; s.flags.zombieAlliance = true; s.inventory.yuan += 12; s.inventory.materials += 4; advanceQuest(s, "volume3_immortal_economy", 0.4); updateRelationship(s, "heiloulan", { affinity: -2, trust: 2, relation: "战后资源盟", event: "以王庭战功换仙僵资源" }); modify(s, { reputation: -5, will: -10, insight: 6, demon: 2 }); return result("僵盟没有问你是否愿意成为仙僵，只把一份资源契约推到你面前。你换来四份蛊材和一条供给线，也把自己的名字写进了另一张名单。", "warn"); } },
      { label: "让狐仙福地承担一次仙窍供养", tag: "福地经营", description: "消耗福地资源，换取仙僵化后的第一笔稳定供给。", next: "vol3ImmortalEconomy", condition: (s) => Boolean(s.blessedLand?.contract) && s.blessedLand.resources >= 4, lockedReason: "福地还没有认主，或当前资源不足以承担仙僵化后的第一次供养。", effect: (s) => { const amount = Math.min(8, Math.max(4, Math.floor(s.blessedLand.resources / 2))); s.blessedLand.resources = Math.max(0, s.blessedLand.resources - amount); s.blessedLand.stability = clamp(s.blessedLand.stability - 10, 0, 100); s.inventory.yuan += amount + 6; s.inventory.materials += 2; s.flags.blessedLandSupply = true; advanceQuest(s, "volume3_immortal_economy", 0.4); modify(s, { insight: 5, will: 6 }); return result(`你让地灵从资源潮汐里拨出 ${amount} 份供养。福地的稳定度因此下降，却终于成为仙僵之身可以依靠的根基。`, "good"); } },
      { label: "守住盟友的战后退路", tag: "人道盟约", description: "把真阳楼崩毁后的第一条撤离路线留给黑楼兰或太白云生，关系会转化为后续资源与情报。", next: "vol3ImmortalEconomy", condition: (s) => Boolean(s.flags.blackLoulanAlliance || s.flags.taibaiAscension), effect: (s) => { s.flags.allyRoute = true; advanceQuest(s, "volume3_immortal_economy", 0.35); if (s.flags.taibaiAscension) { updateRelationship(s, "taibai_yunsheng", { affinity: 8, trust: 8, relation: "战后守望", event: "守住真阳楼战后退路" }); } if (s.flags.blackLoulanAlliance) { updateRelationship(s, "heiloulan", { affinity: 6, trust: 5, relation: "废墟盟约", event: "守住真阳楼战后退路" }); } modify(s, { reputation: 10, will: 10, insight: 4 }); return result("你没有把所有撤离名额都换成自己的资源。黑楼兰或太白云生因此带着一份可以继续活下去的路线离开，盟约也从战场承诺变成了战后筹码。", "good"); } },
      { label: "不许诺任何人，先观察仙僵之身", tag: "自持", description: "不消耗关键资源，先稳住心志，再进入仙僵经济的真正选择。", next: "vol3ImmortalEconomy", effect: (s) => { advanceQuest(s, "volume3_immortal_economy", 0.2); modify(s, { insight: 4, will: 8, demon: 1 }); return result("你没有急着加入任何一张名单。仙窍的死寂、智慧蛊的低鸣和远处的追杀声，先替你说明了北原的下一条规则：活着本身也要付账。", "good"); } }
    ]
  },
  vol3ImmortalEconomy: {
    chapter: "第三卷 · 仙僵资源账",
    location: "王庭福地·战后宝黄天",
    meta: "仙道经济 · 供养与追杀",
    title: "仙窍死了，账不能停",
    intro: (s) => `<p>你已经离开真阳楼最危险的核心，却还没有离开它留下的规则。仙僵之身不需要凡人的饮食，却需要仙元、蛊材、福地资源和足够准确的情报。</p><p>智慧蛊助力：${s.progression?.wisdomGuSupport ? "在场" : "未成"} · 推演次数：${s.progression?.wisdomDeductions || 0} · 福地供养：${s.flags.blessedLandSupply ? "已建立" : "未建立"} · 僵盟契约：${s.progression?.zombieAlliance ? "已签" : "未签"}。</p><p class="scene-emphasis">这里的选择不会把你直接推到更高转数。它们决定第四卷开始时，你是有一条可持续的资源线，还是带着空荡的仙窍和更多追杀上路。</p>`,
    choices: [
      { label: "在宝黄天出售王庭战利品", tag: "交易", description: "消耗蛊材换取元石和情报，把战争所得变成仙僵供给。", next: "vol3Exit", condition: (s) => s.inventory.materials >= 2, effect: (s) => { const progression = ensureProgression(s); s.inventory.materials -= 2; s.inventory.yuan += 18; s.flags.goldenHeavenTrade = true; progression.immortalEconomyReady = true; advanceQuest(s, "volume3_immortal_economy"); modify(s, { insight: 6, reputation: 3, will: -4 }); return result("宝黄天的报价先问材料，再问来历。两份战利品换成元石和一条北原追杀情报，你终于把仙僵之身的第一笔账记成了可持续的收入。", "good"); } },
      { label: "让智慧蛊推演仙窍衰败", tag: "智道", description: "以心志和气血换取对仙窍、福地和追杀路线的长期判断。", next: "vol3Exit", condition: (s) => Boolean(s.flags.wisdomDeduced || (s.progression?.wisdomGuSupport && s.stats.insight >= 28)), effect: (s) => { const progression = ensureProgression(s); progression.immortalEconomyReady = true; s.flags.wisdomEconomy = true; progression.wisdomDeductions += 1; modify(s, { health: -10, will: -16, insight: 14, stability: -8 }); advanceQuest(s, "volume3_immortal_economy"); return result("智慧蛊把仙窍的死寂拆成一层层纹路。你没有得到一件新的仙蛊，却知道哪一种供养会先掏空福地，哪一种追杀必须提前绕开。", "warn"); } },
      { label: "让狐仙福地继续承担供养", tag: "经营", description: "牺牲一部分福地稳定度，换取元石、蛊材和更长的战后缓冲。", next: "vol3Exit", condition: (s) => Boolean(s.blessedLand?.contract) && s.blessedLand.resources >= 3, effect: (s) => { const progression = ensureProgression(s); const amount = Math.min(7, Math.max(3, Math.floor(s.blessedLand.resources / 2))); s.blessedLand.resources = Math.max(0, s.blessedLand.resources - amount); s.blessedLand.stability = clamp(s.blessedLand.stability - 8, 0, 100); s.inventory.yuan += amount + 8; s.inventory.materials += 3; s.flags.blessedLandSupply = true; progression.immortalEconomyReady = true; advanceQuest(s, "volume3_immortal_economy"); modify(s, { insight: 7, will: 4 }); return result(`地灵又拨出 ${amount} 份资源，福地的潮汐变得急促，却让你有足够余量面对下一次仙僵消耗。`, "warn"); } },
      { label: "去北原旧战场搜集仙僵材料", tag: "高危搜集", description: "冒险回到战线废墟，成功会得到更多材料，失败会留下伤势与魔意。", next: "vol3Exit", condition: (s) => s.stats.rank >= 6, effect: (s) => { const progression = ensureProgression(s); const fight = resolveBattle(s, "北原旧战场的仙僵猎手", 196, { exp: 120, merit: 24, materials: 7, yuan: 12 }); progression.immortalEconomyReady = true; s.flags.battlefieldScavenge = fight.tone === "good"; advanceQuest(s, "volume3_immortal_economy"); return result(`${fight.text} ${fight.tone === "good" ? "你从废墟里取走七份仙僵材料，足够把下一卷的第一笔资源账推迟几日。" : "你没有拿到完整材料，却确认旧战场仍有人在用你的仙僵气息寻找猎物。"}`, fight.tone); } },
      { label: "封存现有资源，接受仙僵之身的消耗", tag: "退场准备", description: "不再追逐额外收益，保留现有资源，带着真实的缺口离开王庭福地。", next: "vol3Exit", effect: (s) => { const progression = ensureProgression(s); progression.immortalEconomyReady = true; s.flags.resourceConservative = true; advanceQuest(s, "volume3_immortal_economy"); modify(s, { will: 12, insight: 5, stability: -4 }); return result("你把现有元石和蛊材分成几份，给智慧蛊、仙窍和下一场战斗各留一份。资源并不充足，但至少没有被一场贪心的交易提前耗尽。", "good"); } }
    ]
  },
  vol3Exit: {
    chapter: "第三卷 · 北原战后",
    location: "北原·王庭福地出口",
    meta: "第三卷卷末 · 战后退场",
    title: "带走资源，也带走代价",
    intro: (s) => `<p>王庭福地的风已经变了。真阳楼崩毁后的火光正在远处熄灭，黑楼兰、太白云生和墨瑶意志留下的痕迹，则分别指向三种不同的未来。</p><p>六转仙僵已经醒来，智慧蛊也在空窍深处等待下一次推演。你现在拥有的不是一个干净的胜利，而是一条资源线、几段关系和一份会在第四卷继续发作的战后账。</p><p class="scene-emphasis">这是第三卷真正的卷末落点。选择会改变存档标题和下一卷继承的关系，但不会让你跳过第四卷的影宗与仙僵困局。</p>`,
    choices: [
      { label: "以智慧蛊推演结果换一条安全退路", tag: "智道", description: "保留智慧蛊的推演成果，带着更准确的仙窍判断进入第四卷。", condition: (s) => Boolean(s.flags.wisdomDeduced && s.progression?.immortalEconomyReady), lockedReason: "你还没有完成智慧蛊推演，或没有建立一条可以维持仙僵之身的资源线。", effect: (s) => finishThirdVolumeRoute(s, "wisdom") },
      { label: "接受僵盟的资源契约", tag: "仙僵交易", description: "让僵盟成为下一卷的资源入口，同时接受契约带来的追踪和约束。", condition: (s) => Boolean(s.progression?.zombieAlliance && s.progression?.immortalEconomyReady), lockedReason: "你还没有签下僵盟契约，或还没把仙僵资源账结清。", effect: (s) => finishThirdVolumeRoute(s, "zombieAlliance") },
      { label: "带着盟友信物离开王庭废墟", tag: "盟友", description: "把黑楼兰或太白云生的战后关系带入下一卷，保留额外的救援与交易可能。", condition: (s) => Boolean(s.flags.allyRoute && s.progression?.immortalEconomyReady), lockedReason: "你还没有为盟友留下战后退路，或资源线尚未稳定。", effect: (s) => finishThirdVolumeRoute(s, "ally") },
      { label: "封存福地与真阳楼秘密，独自离开", tag: "独行", description: "不把关键关系交给任何势力，保留资源和秘密，但下一卷会独自承担追杀。", condition: (s) => Boolean(s.progression?.immortalEconomyReady), lockedReason: "仙僵化后的资源账还没有结清，暂时无法安全离开。", effect: (s) => finishThirdVolumeRoute(s, "alone") }
    ]
  },
  vol4ZombieAlliance: {
    chapter: "第四卷 · 仙僵北原",
    location: "北原·仙僵集市",
    meta: "第四卷入口 · 僵盟与影宗",
    title: "仙僵的第一笔账，谁来替你记",
    intro: (s) => `<p>你带着六转仙僵之身离开王庭福地，北原的风却没有放过真阳楼的余烬。仙僵集市藏在一处被遗忘的地下洞天里，来往者都用化名交易，也都在观察谁的仙窍已经死去。</p><p>当前资源：元石 ${s.inventory.yuan} · 蛊材 ${s.inventory.materials} · 福地供养 ${s.flags.blessedLandSupply ? "已建立" : "未建立"}。${s.progression?.zombieAlliance ? "你手里已经有僵盟契约的旧痕，但契约从来不会因为旧而失效。" : "你还没有把自己的名字交给僵盟，影宗却已经在集市另一端留下了魂道气息。"}</p><p class="scene-emphasis">第四卷不会把仙僵当成更高一阶的奖励。你要在僵盟的资源、影宗的秘密和自己的自由之间先选一条落脚路。</p>`,
    choices: [
      { label: "以战后契约正式加入僵盟", tag: "僵盟", description: "交出一部分自由，换取固定资源、仙僵情报和影宗的第一条线索。", next: "vol4ShadowTrace", condition: (s) => s.stats.rank >= 6, effect: (s) => { const progression = ensureProgression(s); startQuest(s, "volume4_shadow"); startQuest(s, "volume4_immortal_body"); progression.zombieAlliance = true; s.flags.zombieAllianceEntry = true; s.flags.zombieLedgerClue = true; s.flags.shadowSectClue = true; s.inventory.yuan += 12; s.inventory.materials += 3; progression.shadowSectTrust = Math.max(0, progression.shadowSectTrust - 2); updateRelationship(s, "yingwuxie", { affinity: -3, trust: 1, relation: "影宗观察", event: "以僵盟契约进入北原" }); updateRelationship(s, "mo_ya", { affinity: 3, trust: 2, relation: "残意引路", event: "以僵盟契约进入北原" }); modify(s, { reputation: -6, insight: 8, will: -8 }); return result("僵盟收下你的新契约，也把一份写着影宗残魂坐标的账册交给你。资源是现成的，代价也写得同样清楚：从今以后，你的仙窍衰败会被更多人知道。", "warn"); } },
      { label: "只做僵盟交易，不交出真名", tag: "资源交易", description: "保留独立身份，用蛊材和战功换取仙僵资源，但交易价格会更高。", next: "vol4ShadowTrace", condition: (s) => s.stats.rank >= 6 && (s.inventory.materials >= 2 || s.inventory.yuan >= 8), effect: (s) => { const progression = ensureProgression(s); startQuest(s, "volume4_shadow"); startQuest(s, "volume4_immortal_body"); s.flags.zombieAllianceTrade = true; if (s.inventory.materials >= 2) s.inventory.materials -= 2; else s.inventory.yuan -= 8; s.inventory.yuan += 16; s.inventory.materials += 2; progression.shadowSectTrust += 2; modify(s, { insight: 10, will: -4, reputation: 2 }); return result("你没有把真名写进僵盟名册，只把两份材料和一段战功换成了元石、坐标与一条不完整的影宗消息。独立的价格通常比加入更贵。", "good"); } },
      { label: "让智慧蛊检查僵盟账册", tag: "智道", description: "从资源流向中找出影宗的暗线，提前取得梦境和换身线索。", next: "vol4ShadowTrace", condition: (s) => Boolean(s.progression?.wisdomGuSupport) && s.stats.insight >= 30, lockedReason: "智慧蛊已经在场，但你还没有足够洞察读懂僵盟账册里的空白。", effect: (s) => { const progression = ensureProgression(s); startQuest(s, "volume4_shadow"); startQuest(s, "volume4_immortal_body"); s.flags.zombieLedgerClue = true; s.flags.shadowSectClue = true; progression.shadowSectTrust += 5; modify(s, { insight: 14, will: -10, reputation: 4 }); updateRelationship(s, "yingwuxie", { affinity: 5, trust: 2, relation: "账册互探", event: "智慧蛊检查僵盟账册" }); return result("智慧蛊没有去看僵盟写下的名字，而是看资源消失的位置。三条账线在同一处断开：影宗正在寻找一片能容纳残魂的梦境。", "good"); } },
      { label: "以狐仙福地供养仙僵，不入僵盟", tag: "福地主权", description: "消耗福地资源换取缓冲，保留自由，但会让福地稳定度继续下降。", next: "vol4ShadowTrace", condition: (s) => Boolean(s.blessedLand?.contract) && s.blessedLand.resources >= 4, effect: (s) => { const progression = ensureProgression(s); startQuest(s, "volume4_shadow"); startQuest(s, "volume4_immortal_body"); const amount = Math.min(8, Math.max(4, Math.floor(s.blessedLand.resources / 2))); s.blessedLand.resources = Math.max(0, s.blessedLand.resources - amount); s.blessedLand.stability = clamp(s.blessedLand.stability - 10, 0, 100); s.flags.blessedLandAutonomy = true; progression.shadowSectTrust += 1; s.inventory.yuan += amount + 6; modify(s, { insight: 6, will: 8, reputation: 5 }); return result(`你让狐仙福地拨出 ${amount} 份资源，换来一段不必向僵盟低头的时间。地灵没有拒绝，却把稳定度下降的声音直接传进了你的识海。`, "warn"); } },
      { label: "隐藏气息，先观察仙僵集市", tag: "谨慎", description: "不急着下注，先记下僵盟和影宗分别在寻找什么。", next: "vol4ShadowTrace", effect: (s) => { const progression = ensureProgression(s); startQuest(s, "volume4_shadow"); startQuest(s, "volume4_immortal_body"); s.flags.zombieMarketObserved = true; progression.shadowSectTrust += 1; modify(s, { insight: 8, will: 6, demon: 1 }); return result("你没有先问价格，也没有先报名字。集市里三名仙僵在交换同一类梦道材料，影宗的踪迹因此比僵盟的招揽更早露出水面。", "good"); } }
    ]
  },
  vol4ShadowTrace: {
    chapter: "第四卷 · 影宗暗线",
    location: "北原·影宗残殿",
    meta: "魂道残痕 · 僵盟保护",
    title: "影子没有来找你，它一直在你身上",
    intro: (s) => `<p>仙僵集市之外，一座只剩半面墙的残殿把月光切成两段。你身上的仙僵气息、智慧蛊的推演痕迹和真阳楼留下的记忆，都在这里被重新标价。</p><p>${s.flags.zombieLedgerClue ? "僵盟账册已经替你标出残殿入口，但那几笔被抹去的资源正说明影宗不希望任何人找到这里。" : s.flags.blessedLandAutonomy ? "狐仙福地替你挡住了第一轮追踪，你暂时没有欠僵盟一条命，却也没有它的保护。" : "残殿里有人用你的旧身份写过一段批注，落款只有一个影字。"}</p><p class="scene-emphasis">影宗提供的真相永远带着用途；你可以交易、追查、背叛，也可以让僵盟先替你撞开门。</p>`,
    choices: [
      { label: "接受影宗的半份真相", tag: "影宗交易", description: "以一个未来承诺换取梦境坐标和至尊仙胎蛊的第一条线索。", next: "vol4DreamTrace", condition: (s) => Boolean(s.flags.shadowSectClue || s.flags.zombieLedgerClue || s.flags.zombieMarketObserved), lockedReason: "你还没有从僵盟账册或仙僵集市中找到影宗的入口。", effect: (s) => { const progression = ensureProgression(s); startQuest(s, "volume4_shadow"); s.flags.shadowSectDeal = true; s.flags.shadowSectClue = true; progression.shadowSectTrust += 12; advanceQuest(s, "volume4_shadow", 0.45); updateRelationship(s, "yingwuxie", { affinity: 10, trust: 7, relation: "影宗交易", event: "接受影宗半份真相" }); updateRelationship(s, "mo_ya", { affinity: -3, trust: 1, relation: "残意与影宗互疑", event: "接受影宗半份真相" }); modify(s, { insight: 12, will: -14, demon: 3 }); return result("残殿里的人没有现身，只把半段梦境坐标写在墙上。你答应的不是忠诚，而是一次未来的回报；影宗接受了，因为它更相信欠账而不是誓言。", "warn"); } },
      { label: "追踪影宗残魂，不签任何契约", tag: "追查", description: "用战斗和洞察撕开残殿的守门魂影，夺走一段真实坐标。", next: "vol4DreamTrace", condition: (s) => (s.stats.insight >= 30 || s.flags.wisdomDeduced) && (s.flags.shadowSectClue || s.flags.zombieMarketObserved), lockedReason: "你已经看见影宗的痕迹，但还缺少足够洞察或智慧蛊推演来追上它。", effect: (s) => { const fight = resolveBattle(s, "影宗追魂使", 214, { exp: 108, merit: 18, materials: 4, yuan: 10 }); if (fight.tone === "good") { s.flags.shadowSectClue = true; s.flags.shadowSectPursuit = true; advanceQuest(s, "volume4_shadow", 0.55); updateRelationship(s, "yingwuxie", { affinity: -4, trust: 4, relation: "魂道追猎", event: "追踪影宗残魂" }); } else { advanceQuest(s, "volume4_shadow", 0.2); } return result(`${fight.text} ${fight.tone === "good" ? "守门魂影碎开后，真正的梦境坐标落进你的手里。" : "魂影退入残殿深处，你只确认影宗确实在寻找某个能承载残魂的容器。"}`, fight.tone); } },
      { label: "把影宗情报卖给正道", tag: "正道交易", description: "用影宗坐标换取元石和正道保护，但会让影无邪把你列入优先清除名单。", next: "vol4DreamTrace", condition: (s) => (s.stats.reputation >= 20 || (s.npcs?.tie_ruonan?.trust || 0) >= 8) && Boolean(s.flags.shadowSectClue || s.flags.zombieLedgerClue), lockedReason: "正道还不相信你的情报来源，或你没有拿到足以交易的影宗线索。", effect: (s) => { startQuest(s, "volume4_shadow"); s.flags.shadowSectBetrayal = true; s.inventory.yuan += 22; advanceQuest(s, "volume4_shadow", 0.5); updateRelationship(s, "yingwuxie", { affinity: -14, trust: -8, relation: "影宗死敌", event: "把影宗情报卖给正道" }); updateRelationship(s, "tie_ruonan", { affinity: 8, trust: 7, relation: "共同调查", event: "交易影宗情报" }); modify(s, { reputation: 12, insight: 8, will: -5 }); return result("正道接过你给出的坐标，却没有接过你的名字。元石和保护令一并到手，影宗的追杀也从暗处变成了明确的方向。", "warn"); } },
      { label: "让僵盟替你撞开残殿", tag: "僵盟保护", description: "以僵盟契约承担第一轮冲突，自己保留观察影宗的机会。", next: "vol4DreamTrace", condition: (s) => Boolean(s.progression?.zombieAlliance || s.flags.zombieAllianceEntry || s.flags.zombieAllianceTrade), lockedReason: "你还没有僵盟契约或交易凭证，无法让它替你承担残殿的第一轮反噬。", effect: (s) => { startQuest(s, "volume4_shadow"); s.flags.zombieAllianceShield = true; s.flags.shadowSectClue = true; advanceQuest(s, "volume4_shadow", 0.35); updateRelationship(s, "yingwuxie", { affinity: -5, trust: 2, relation: "僵盟对立", event: "让僵盟撞开影宗残殿" }); modify(s, { reputation: -4, insight: 6, will: -8, merit: 8 }); return result("僵盟的两名仙僵替你撞开残殿，魂道反噬也顺着契约回到你的身上。门开了，影宗第一次看清你不是一个完全孤立的仙僵。", "bad"); } },
      { label: "先查仙僵身上的梦痕", tag: "自查", description: "暂不进入残殿，先确认真阳楼留下的梦道痕迹是否已经寄生在自己身上。", next: "vol4DreamTrace", effect: (s) => { startQuest(s, "volume4_shadow"); s.flags.dreamMark = true; advanceQuest(s, "volume4_shadow", 0.25); modify(s, { insight: 10, will: -6, demon: 1 }); return result("你没有立刻触碰残殿。仙僵胸口的一道旧痕先亮了起来，里面藏着真阳楼崩毁前没有来得及说完的半句梦话。", "good"); } }
    ]
  },
  vol4DreamTrace: {
    chapter: "第四卷 · 梦境入口",
    location: "北原·梦境边缘",
    meta: "至尊仙胎蛊线索 · 魂道试探",
    title: "梦里没有真正的出口",
    intro: (s) => `<p>梦境从仙僵胸口的旧痕里长出来。它没有完整的天空，只有一片片被人剪下的记忆：真阳楼、影宗残殿、某具尚未成形的身体，以及一只不肯被任何人真正掌握的蛊。</p><p>${s.flags.shadowSectDeal ? "影宗给你的坐标正在梦境深处发光，它可能通向至尊仙胎蛊，也可能只是把你的意识送进另一张网。" : s.flags.shadowSectBetrayal ? "正道保护令只能挡住梦境外的追杀，梦里那具身体的轮廓仍在把你往更深处牵引。" : "你还没有把梦境交给任何势力，正因此每一步都需要自己承担。"}</p><p class="scene-emphasis">这里的收获不是立刻换身，而是决定你是否拥有进入义天山前夜的资格。</p>`,
    choices: [
      { label: "进入梦境，寻找至尊仙胎蛊线索", tag: "梦道冒险", description: "正面承受梦境守卫，成功后锁定换身坐标，失败会留下梦伤。", next: "vol4BodyPreparation", condition: (s) => Boolean(s.flags.shadowSectDeal || s.flags.shadowSectClue || s.flags.dreamMark), effect: (s) => { const progression = ensureProgression(s); const fight = resolveBattle(s, "梦境守卫·残魂容器", 226, { exp: 116, merit: 20, materials: 5, yuan: 12 }); progression.dreamRealmContact = true; s.flags.dreamRealmContact = true; if (fight.tone === "good") { progression.supremeFetusClue = true; s.flags.supremeFetusClue = true; advanceQuest(s, "volume4_shadow", 0.4); updateRelationship(s, "yingwuxie", { affinity: 4, trust: 4, relation: "梦境共谋", event: "进入梦境寻找换身线索" }); } else { advanceQuest(s, "volume4_shadow", 0.2); } return result(`${fight.text} ${fight.tone === "good" ? "梦境深处浮出一枚尚未完整的蛊影，至尊仙胎蛊的换身坐标被你记住了。" : "你从梦境边缘退回，虽然没有锁定蛊影，却确认换身线索确实存在。"}`, fight.tone); } },
      { label: "让智慧蛊拆解梦境结构", tag: "智道", description: "以心志和洞察换取最稳定的换身线索，但会让仙窍稳定度进一步下降。", next: "vol4BodyPreparation", condition: (s) => Boolean(s.progression?.wisdomGuSupport) && s.stats.insight >= 34, lockedReason: "智慧蛊可以替你看见梦境结构，但当前洞察还不足以承受拆解反噬。", effect: (s) => { const progression = ensureProgression(s); progression.dreamRealmContact = true; progression.supremeFetusClue = true; s.flags.dreamRealmContact = true; s.flags.supremeFetusClue = true; progression.shadowSectTrust += 4; advanceQuest(s, "volume4_shadow", 0.65); updateRelationship(s, "yingwuxie", { affinity: 6, trust: 3, relation: "梦道互证", event: "智慧蛊拆解梦境结构" }); modify(s, { insight: 16, will: -20, stability: -12, health: -8 }); return result("智慧蛊把梦境拆成一层层可供推演的道痕。你没有被梦吞掉，却看见了那具身体真正的入口：不是一件奖励，而是一场必须承担因果的换身。", "warn"); } },
      { label: "用僵盟仙材换取梦境坐标", tag: "僵盟交易", description: "交出三份仙僵材料，换取一条不必亲自穿过守卫的梦境捷径。", next: "vol4BodyPreparation", condition: (s) => Boolean(s.progression?.zombieAlliance || s.flags.zombieAllianceEntry || s.flags.zombieAllianceTrade) && s.inventory.materials >= 3, lockedReason: "僵盟交易线或仙僵材料不足，无法购买梦境坐标。", effect: (s) => { const progression = ensureProgression(s); s.inventory.materials -= 3; progression.dreamRealmContact = true; progression.supremeFetusClue = true; s.flags.dreamRealmContact = true; s.flags.supremeFetusClue = true; advanceQuest(s, "volume4_shadow", 0.55); modify(s, { insight: 8, reputation: -4, will: -8 }); return result("僵盟没有告诉你坐标来自谁，只把一枚冷硬的梦道材料放在桌上。你付出三份仙材，换来一条绕开守卫的捷径和一笔新的欠账。", "warn"); } },
      { label: "让狐仙地灵护住识海", tag: "福地供养", description: "消耗福地稳定度保护意识，换取一次安全接触梦境核心的机会。", next: "vol4BodyPreparation", condition: (s) => Boolean(s.blessedLand?.contract) && s.blessedLand.resources >= 4, lockedReason: "狐仙福地还没有足够资源替你承受梦境反噬。", effect: (s) => { const progression = ensureProgression(s); const amount = Math.min(8, Math.max(4, Math.floor(s.blessedLand.resources / 2))); s.blessedLand.resources = Math.max(0, s.blessedLand.resources - amount); s.blessedLand.stability = clamp(s.blessedLand.stability - 12, 0, 100); progression.dreamRealmContact = true; s.flags.dreamRealmContact = true; if (s.flags.shadowSectClue) { progression.supremeFetusClue = true; s.flags.supremeFetusClue = true; } advanceQuest(s, "volume4_shadow", 0.45); modify(s, { insight: 10, will: 6 }); return result(`地灵替你把 ${amount} 份福地资源化成一层月华护膜。梦境核心终于露出轮廓，至尊仙胎蛊的线索也不再只是影宗口中的一句话。`, "good"); } },
      { label: "暂退梦境，保留一枚梦痕", tag: "谨慎", description: "不强行夺取换身线索，先把梦境坐标带回僵盟或福地继续分析。", next: "vol4BodyPreparation", effect: (s) => { const progression = ensureProgression(s); progression.dreamRealmContact = true; s.flags.dreamRealmContact = true; s.flags.dreamMarkKept = true; advanceQuest(s, "volume4_shadow", 0.3); modify(s, { insight: 6, will: 8 }); return result("你没有在梦境里贪取更多。那枚梦痕被封进识海，像一扇暂时关上的门，等你准备好再决定由谁来推开。", "good"); } }
    ]
  },
  vol4BodyPreparation: {
    chapter: "第四卷 · 义天山前夜",
    location: "北原·梦境与现实交界",
    meta: "至尊仙胎蛊 · 换身准备",
    title: "换身之前，先决定舍掉什么",
    intro: (s) => `<p>梦境退潮后，你已经看见至尊仙胎蛊的轮廓，却还没有真正得到它。仙僵之身、狐仙福地、僵盟契约和影宗残魂，都在等待你为下一次换身先付出一部分代价。</p><p>梦境接触：${s.progression?.dreamRealmContact ? "已建立" : "未建立"} · 至尊仙胎蛊线索：${s.progression?.supremeFetusClue ? "已锁定" : "仍残缺"} · 换身准备：${s.progression?.immortalBodyReady ? "已完成" : "未完成"} · 义天山战况：${s.progression?.yitianBattleWon ? "阵眼已破" : "尚未开战"}。</p><p class="scene-emphasis">坐标锁定只是把你送到义天山门前。真正的夺取、反噬和换身，都要在战场上完成。</p>`,
    choices: [
      { label: "锁定至尊仙胎蛊换身坐标", tag: "换身准备", description: "用影宗和梦境线索把义天山前夜的目标写入仙窍，随后进入真正的大战。", next: "vol4YitianBattle", condition: (s) => !s.progression?.immortalBodyReady && Boolean(s.progression?.supremeFetusClue && s.progression?.dreamRealmContact), lockedReason: (s) => s.progression?.immortalBodyReady ? "换身坐标已经锁定，真正的战场还在更远处。" : "你还没有同时取得梦境接触和至尊仙胎蛊的可靠线索。", effect: (s) => { const progression = ensureProgression(s); progression.immortalBodyReady = true; s.flags.immortalBodyReady = true; startQuest(s, "volume4_immortal_body"); advanceQuest(s, "volume4_shadow"); advanceQuest(s, "volume4_immortal_body", 0.65); updateRelationship(s, "yingwuxie", { affinity: 8, trust: 5, relation: "换身共谋", event: "锁定至尊仙胎蛊换身坐标" }); modify(s, { insight: 12, will: -12, reputation: -2 }); return result("你把换身坐标写入识海，没有立刻夺取那具身体。影宗得到了一次兑现承诺的机会，你也终于知道义天山的战场会在哪里打开。", "warn"); } },
      { label: "以僵盟仙材筹备换身", tag: "僵盟路线", description: "消耗四份仙僵材料换取换身仪式所需的护持，准备完成后直接进入义天山。", next: "vol4YitianBattle", condition: (s) => !s.progression?.immortalBodyReady && Boolean(s.progression?.zombieAlliance || s.flags.zombieAllianceEntry || s.flags.zombieAllianceTrade) && s.inventory.materials >= 4, lockedReason: "你还没有僵盟资源线，或手中的仙僵材料不足四份。", effect: (s) => { const progression = ensureProgression(s); s.inventory.materials -= 4; progression.immortalBodyReady = true; s.flags.immortalBodyReady = true; s.flags.zombieBodyPact = true; startQuest(s, "volume4_immortal_body"); advanceQuest(s, "volume4_immortal_body", 0.8); modify(s, { insight: 8, will: -8, reputation: -5 }); return result("僵盟把四份仙材炼成护持换身的冷光。你获得了仪式所需的准备，也把自己送到了义天山的第一道战线上。", "warn"); } },
      { label: "前往义天山，开启换身大战", tag: "战场入口", description: "已有换身准备时，进入义天山夺取至尊仙胎蛊；失败后仍可回到这里筹备。", next: "vol4YitianBattle", condition: (s) => Boolean(s.progression?.immortalBodyReady && !s.progression?.bodySwapCompleted), lockedReason: "先完成梦境、线索和换身准备，义天山的阵眼才会回应你。", effect: (s) => { ensureProgression(s).yitianBattleStarted = true; return result("你把坐标钉入北原与南疆交界的风里。义天山没有给你第二条安全路，只有一处正在被影宗和天意同时撕开的阵眼。", "warn"); } },
      { label: "以狐仙福地供养仙僵肉身，延后换身", tag: "福地路线", description: "先稳住现有肉身和仙窍，不急着把至尊仙胎蛊变成唯一答案。", next: "vol4BodyPreparation", condition: (s) => Boolean(s.blessedLand?.contract) && s.blessedLand.resources >= 3, lockedReason: "福地还没有足够资源继续承担仙僵肉身的消耗。", effect: (s) => { const amount = Math.min(6, Math.max(3, Math.floor(s.blessedLand.resources / 2))); s.blessedLand.resources = Math.max(0, s.blessedLand.resources - amount); s.blessedLand.stability = clamp(s.blessedLand.stability - 7, 0, 100); s.flags.bodyExchangeDelayed = true; modify(s, { health: 10, will: 10, insight: 6 }); return result(`你让狐仙福地拨出 ${amount} 份资源，暂时把仙僵肉身从崩坏边缘拉回。至尊仙胎蛊的坐标没有消失，只是换身的时间被你推迟了。`, "good"); } },
      { label: "回到影宗暗线，继续追问影无邪", tag: "影宗追问", description: "如果你还不愿决定换身归属，可以回到残殿寻找更多关于影宗的真相。", next: "vol4ShadowTrace", effect: (s) => { startQuest(s, "volume4_shadow"); modify(s, { insight: 8, will: -4, demon: 1 }); return result("你没有把换身坐标交给任何人。梦境的门重新合拢，影无邪留下的那段残魂却还在等你回去问第二个问题。", "warn"); } },
      { label: "回到仙僵集市，重新安排资源", tag: "资源周转", description: "返回僵盟入口，继续交易或观察，不强行推进换身。", next: "vol4ZombieAlliance", effect: (s) => { modify(s, { insight: 5, will: 6 }); return result("你把换身线索封存，重新走回仙僵集市。没有人会因为你暂时不下注而停止下注，资源账还会继续增长。", "good"); } }
    ]
  },
  vol4YitianBattle: {
    chapter: "第四卷 · 义天山大战",
    location: "南疆·义天山",
    meta: "影宗布局 · 至尊仙胎蛊争夺",
    title: "义天山，谁在替天意开门",
    intro: (s) => `<p>义天山的山火从地脉深处翻起。影宗把梦境坐标钉在阵眼边缘，僵盟的仙僵在外围互相试探，至尊仙胎蛊则像一枚尚未写完的命令，藏在所有人都不敢先碰的位置。</p><p>换身准备：${s.progression?.immortalBodyReady ? "已完成" : "未完成"} · 战场状态：${s.progression?.yitianBattleWon ? "阵眼已破" : s.progression?.yitianBattleStarted ? "交战中" : "等待落子"} · 上次路线：${s.progression?.yitianBattleRoute || "尚未选择"}。</p><p class="scene-emphasis">你必须先夺下阵眼，才有资格决定由哪一种代价承受换身反噬。战斗失败不会替你结束义天山，只会让下一次进攻更贵。</p>`,
    choices: [
      { label: "借影宗坐标撕开梦道阵眼", tag: "影宗路线", description: "让影无邪提供最短的入阵路，换取影宗对新身的优先追踪。", next: (s) => s.progression?.yitianBattleWon ? "vol4BodySwap" : "vol4YitianBattle", condition: (s) => Boolean(s.progression?.immortalBodyReady && !s.progression?.yitianBattleWon && (s.flags.shadowSectDeal || s.flags.shadowSectPursuit || s.flags.shadowSectClue)), lockedReason: "影宗坐标还没有指向义天山阵眼。", effect: (s) => resolveYitianBattle(s, "shadow", "影宗梦道守门人", 268, "梦道裂口被你撕开，阵眼第一次暴露在真实的天光下。影无邪没有现身，却把一条追踪线留在了你的新身上。") },
      { label: "让僵盟仙僵承受第一轮反噬", tag: "僵盟路线", description: "以契约和仙材换取正面突破，胜利后会留下更深的僵盟债。", next: (s) => s.progression?.yitianBattleWon ? "vol4BodySwap" : "vol4YitianBattle", condition: (s) => Boolean(s.progression?.immortalBodyReady && !s.progression?.yitianBattleWon && (s.progression?.zombieAlliance || s.flags.zombieAllianceEntry || s.flags.zombieAllianceTrade)), lockedReason: "没有僵盟契约或交易凭证，没人会替你挡下义天山的第一轮天意。", effect: (s) => { modify(s, { reputation: -5, will: -6 }); return resolveYitianBattle(s, "zombie", "义天山·僵盟仙僵阵列", 282, "僵盟仙僵在山火中排成一线，阵眼被硬生生撞出一道缺口。你得到进入核心的资格，也把自己的名字写进僵盟账册。"); } },
      { label: "让智慧蛊推演阵眼缺口", tag: "智道路线", description: "用洞察和心志换取较低的正面战斗压力，但推演会伤及仙窍稳定。", next: (s) => s.progression?.yitianBattleWon ? "vol4BodySwap" : "vol4YitianBattle", condition: (s) => Boolean(s.progression?.immortalBodyReady && !s.progression?.yitianBattleWon && s.progression?.wisdomGuSupport && s.stats.insight >= 46), lockedReason: "智慧蛊已经在场，但你的洞察还不足以推演义天山的多重阵眼。", effect: (s) => { modify(s, { insight: -10, stability: -10, will: -8 }); return resolveYitianBattle(s, "wisdom", "义天山·天意阵眼", 246, "你没有和整座义天山硬撞，而是让智慧蛊找出阵眼之间的一息空白。那一息足够你踏进核心。") } },
      { label: "以狐仙福地月华护住本体", tag: "福地路线", description: "消耗六份福地资源和稳定度，把换身前的本体送过火线。", next: (s) => s.progression?.yitianBattleWon ? "vol4BodySwap" : "vol4YitianBattle", condition: (s) => Boolean(s.progression?.immortalBodyReady && !s.progression?.yitianBattleWon && s.blessedLand?.contract && s.blessedLand.resources >= 6), lockedReason: "狐仙福地没有足够资源替你承受义天山火线。", effect: (s) => { s.blessedLand.resources -= 6; s.blessedLand.stability = clamp(s.blessedLand.stability - 12, 0, 100); return resolveYitianBattle(s, "blessed", "义天山·月华火线", 254, "福地月华在你身外结成薄膜，山火烧穿三层道痕后终于露出阵眼。地灵保住了你的本体，却记下了这笔消耗。") } },
      { label: "独自闯入阵眼，拒绝任何势力替你记账", tag: "独行路线", description: "不依赖影宗、僵盟或福地，正面承受最高战斗压力，胜利后保留最多自由。", next: (s) => s.progression?.yitianBattleWon ? "vol4BodySwap" : "vol4YitianBattle", condition: (s) => Boolean(s.progression?.immortalBodyReady && !s.progression?.yitianBattleWon && s.stats.will >= 28), lockedReason: "你的心志还不足以独自承受义天山阵眼的连续反噬。", effect: (s) => { modify(s, { reputation: 6, will: -8 }); return resolveYitianBattle(s, "alone", "义天山·无名守阵者", 304, "你没有把名字交给任何一面旗。阵眼在你独自承受反噬后裂开，所有势力都知道这具新身不会属于谁的契约。") } },
      { label: "撤回换身前夜，重新筹备", tag: "退场", description: "战斗尚未成功时回到前夜，修复伤势、调度资源，再决定下一次进攻方式。", next: "vol4BodyPreparation", condition: (s) => Boolean(s.progression?.immortalBodyReady && !s.progression?.yitianBattleWon), effect: (s) => { modify(s, { will: 6, insight: 5 }); return result("你没有让一次失败替你决定结局。义天山的火线暂时退到视野之外，下一次进入阵眼前，你会先重新核对资源和退路。", "good"); } }
    ]
  },
  vol4BodySwap: {
    chapter: "第四卷 · 至尊仙体换身",
    location: "义天山·至尊仙胎蛊阵眼",
    meta: "身体置换 · 仙体归属",
    title: "一具身体，九天十地的账",
    intro: (s) => {
      const progression = ensureProgression(s);
      if (!progression.bodySwapCompleted) return `<p>阵眼已经被撕开，至尊仙胎蛊就在你与影宗、僵盟之间缓慢转动。它不是一个会自动落入库房的奖励，而是一场把旧身、关系和未来一起押上的身体置换。</p><p>义天山路线：${progression.yitianBattleRoute || "未定"} · 仙窍稳定度：${s.aperture.stability}% · 当前心志：${s.stats.will}。</p><p class="scene-emphasis">选择一种护持方式，承担对应的资源、关系或心志代价。只有完成换身，至尊仙体才会真正写入你的状态。</p>`;
      return `<p>至尊仙胎蛊已经化入你的血肉。新身没有让义天山安静下来，反而让影宗、僵盟和正道同时确认了一件事：你已经从仙僵的旧账里脱身，却进入了更大的猎场。</p><p>换身方式：${progression.bodySwapRoute || "未知"} · 至尊仙体：已完成 · 影宗追踪：${s.flags.shadowSectPursuit ? "已留下" : "未留下"}。</p><p class="scene-emphasis">你可以处理换身后的第一轮追杀，也可以带着新身退出义天山，把下一卷的战火留给未来。</p>`;
    },
    choices: [
      { label: "以仙僵残躯承受换身反噬", tag: "硬扛", description: "不向任何势力借力，消耗心志与稳定度完成最直接的身体置换。", next: "vol4BodySwap", condition: (s) => Boolean(s.progression?.yitianBattleWon && !s.progression?.bodySwapCompleted && s.stats.will >= 20 && s.aperture.stability >= 10), lockedReason: "阵眼已破，但你的心志或仙窍稳定度还承受不起直接换身。", effect: (s) => completeSupremeImmortalBody(s, "仙僵硬扛") },
      { label: "让智慧蛊先推演换身道痕", tag: "智道护持", description: "以洞察换稳定，避开最危险的道痕冲突，但会让智慧蛊和心志一起受损。", next: "vol4BodySwap", condition: (s) => Boolean(s.progression?.yitianBattleWon && !s.progression?.bodySwapCompleted && s.progression?.wisdomGuSupport && s.stats.insight >= 48 && s.stats.will >= 28), lockedReason: "智慧蛊助力、洞察或心志不足，无法先推演换身道痕。", effect: (s) => { modify(s, { insight: -12, will: -8, stability: -5 }); return completeSupremeImmortalBody(s, "智道推演"); } },
      { label: "让僵盟仙材稳住至尊蛊阵", tag: "僵盟护持", description: "消耗两份仙僵材料换取外力护持，换身成功后仍会留下契约追索。", next: "vol4BodySwap", condition: (s) => Boolean(s.progression?.yitianBattleWon && !s.progression?.bodySwapCompleted && (s.progression?.zombieAlliance || s.flags.zombieAllianceEntry || s.flags.zombieAllianceTrade) && s.inventory.materials >= 2), lockedReason: "僵盟资源线或仙僵材料不足，无法稳定至尊蛊阵。", effect: (s) => { s.inventory.materials -= 2; modify(s, { reputation: -8, will: -5 }); return completeSupremeImmortalBody(s, "僵盟护持"); } },
      { label: "以狐仙福地月华护住识海", tag: "福地护持", description: "消耗六份福地资源和稳定度，降低换身对意识的冲击。", next: "vol4BodySwap", condition: (s) => Boolean(s.progression?.yitianBattleWon && !s.progression?.bodySwapCompleted && s.blessedLand?.contract && s.blessedLand.resources >= 6), lockedReason: "狐仙福地资源或契约不足，无法在换身时护住识海。", effect: (s) => { s.blessedLand.resources -= 6; s.blessedLand.stability = clamp(s.blessedLand.stability - 14, 0, 100); modify(s, { will: 6, reputation: 4 }); return completeSupremeImmortalBody(s, "福地护持"); } },
      { label: "借至尊仙体追杀影宗追兵", tag: "战后追杀", description: "用新身迎接第一批追兵，胜利可把影无邪的独立结局推进到下一阶段。", next: "vol4BodySwap", condition: (s) => Boolean(s.progression?.bodySwapCompleted && !s.flags.yitianPursuitDone), lockedReason: "先完成至尊仙体换身，才有资格在义天山外反追影宗。", effect: (s) => { const fight = resolveBattle(s, "影宗追杀队", 288, { exp: 42, merit: 14, materials: 2, yuan: 12 }); if (fight.tone === "good") { s.flags.yitianPursuitDone = true; s.flags.shadowSectCounterattack = true; updateRelationship(s, "yingwuxie", { affinity: -10, trust: 5, relation: "新身追猎", event: "至尊仙体追杀影宗追兵" }); } return result(`${fight.text} ${fight.tone === "good" ? "追杀队没有带走你的新身，反而留下了一枚影宗令牌。影无邪的独立结局因此不再只是残魂续命，而多了一条主动反击的路。" : "你击退了第一轮追杀，却没有抓住真正的影宗主使。新身的气息已经传遍义天山外。"}`, fight.tone); } },
      { label: "让僵盟见证新身，清算旧契约", tag: "契约清算", description: "只在僵盟路线下开放，换取资源与暂时通行，但会把新身的消息交给僵盟。", next: "vol4BodySwap", condition: (s) => Boolean(s.progression?.bodySwapCompleted && (s.progression?.zombieAlliance || s.flags.zombieAllianceEntry || s.flags.zombieAllianceTrade) && !s.flags.zombieContractSettled), lockedReason: "你没有僵盟契约，或已经完成这次契约清算。", effect: (s) => { s.flags.zombieContractSettled = true; s.inventory.yuan += 18; s.inventory.materials += 2; modify(s, { reputation: -4, will: 5 }); updateRelationship(s, "mo_ya", { affinity: 4, trust: 2, relation: "僵盟见证", event: "以至尊仙体清算僵盟旧契" }); return result("僵盟确认你已经换身，却没有立刻要求你交出新身的主导权。它收下旧契约的利息，给你一段穿过北原集市的通行时间。", "warn"); } },
      { label: "带着至尊仙体离开义天山", tag: "新身退场", description: "封存义天山的换身结果，把至尊仙体和影宗追杀一起带入后续旅程。", next: "vol4BodySwap", condition: (s) => Boolean(s.progression?.bodySwapCompleted && !s.progression?.volume4BodyExit), lockedReason: "先完成身体置换，义天山外的路才会真正属于你的新身。", effect: (s) => { const progression = ensureProgression(s); progression.volume4BodyExit = true; s.flags.volume4BodyExit = true; advanceQuest(s, "volume4_immortal_body"); return result("你没有在义天山停留到所有人都看清你的新身。山火留在身后，至尊仙体、影宗追杀和未清的僵盟账则一起进入下一段路。", "good"); } },
      { label: "回到梦境，核对影无邪的残魂", tag: "影宗余线", description: "完成换身后重新追问影宗布局，把独立结局条件推进到更深处。", next: "vol4ShadowTrace", condition: (s) => Boolean(s.progression?.bodySwapCompleted && (s.flags.shadowSectDeal || s.flags.shadowSectClue)), lockedReason: "你还没有完成换身，不能让新身的气息进入影宗梦境。", effect: (s) => { s.flags.shadowBodyContact = true; updateRelationship(s, "yingwuxie", { affinity: 4, trust: 3, relation: "新身与残魂", event: "换身后回到梦境追问影无邪" }); return result("梦境里的影无邪没有祝贺你。他只确认了新身是否仍然属于你，然后把更远处的追杀坐标压进一枚梦痕。", "warn"); } }
    ]
  },
  vol4Settlement: {
    chapter: "第四卷·义天山卷末",
    location: "义天山外·五域边缘",
    meta: "卷末结算 · 至尊仙体的去向",
    title: "新身离山，旧账随行",
    intro: (s) => {
      const progression = ensureProgression(s);
      const routeText = progression.bodySwapRoute || "未知换身路线";
      return `<p>义天山的火线终于退到远处。你已经完成至尊仙体换身，换身方式是${routeText}；影宗追杀、僵盟旧契与正道窥视，却没有因为新身落地而消失。</p><p>第四卷最后的选择不是领取一件奖励，而是决定你用什么身份进入五域：接过影宗余火、换取僵盟通行、向正道交出证据，或谁也不依靠。</p><p class="scene-emphasis">卷末结算会记录你的路线，并开启第五卷“魔王雄霸”的第一处落脚点。</p>`;
    },
    choices: [
      { label: "继承影宗残部，带着追杀进入五域", tag: "影宗继承", description: "把影宗残部从一具残魂的旧局中带出来，换取第五卷的影宗支援。", next: "vol5FateWar", condition: (s) => Boolean(s.progression?.volume4BodyExit && (s.flags.shadowSectDeal || s.flags.shadowSectClue || s.flags.shadowBodyContact || s.progression?.shadowSectTrust >= 8)), lockedReason: "你还没有与影宗残部建立足够的联系，无法接过这簇余火。", effect: (s) => finishFourthVolumeRoute(s, "shadowSuccession") },
      { label: "以僵盟通行契换取东海落脚点", tag: "僵盟交易", description: "把新身的消息写进僵盟账册，换取东海路线和一段可利用的安全期。", next: "vol5FateWar", condition: (s) => Boolean(s.progression?.volume4BodyExit && (s.progression?.zombieAlliance || s.flags.zombieAllianceEntry || s.flags.zombieAllianceTrade || s.flags.zombieContractSettled)), lockedReason: "你还没有僵盟契约或交易凭证，无法换取东海的落脚点。", effect: (s) => finishFourthVolumeRoute(s, "zombiePass") },
      { label: "向正道交出影宗情报，换取追杀缓冲", tag: "正道缓冲", description: "用影宗坐标与证据换取铁家和正道的短暂保护，但会让天庭更早注意到你。", next: "vol5FateWar", condition: (s) => Boolean(s.progression?.volume4BodyExit && (s.flags.shadowSectBetrayal || s.stats.reputation >= 20 || (s.npcs?.tie_ruonan?.trust || 0) >= 8)), lockedReason: "正道还没有足够理由替你挡下追杀。", effect: (s) => finishFourthVolumeRoute(s, "orthodoxBuffer") },
      { label: "不立新约，独自离开义天山", tag: "独行", description: "不把至尊仙体交给任何阵营，带着自己的地图与未清旧账进入五域。", next: "vol5FateWar", condition: (s) => Boolean(s.progression?.volume4BodyExit), lockedReason: "先完成换身并离开义天山。", effect: (s) => finishFourthVolumeRoute(s, "alone") }
    ]
  },
  vol5FateWar: {
    chapter: "第五卷·魔王雄霸",
    location: "五域·中洲边界",
    meta: "至尊仙窍 · 天意追杀",
    title: "新身落地，宿命已经先一步追来",
    intro: (s) => {
      const progression = ensureProgression(s);
      const routeText = {
        shadowSuccession: "影宗余火",
        zombiePass: "僵盟通行",
        orthodoxBuffer: "正道缓冲",
        alone: "独行五域"
      }[progression.fourthVolumeRoute] || "未定身份";
      return `<p>你从义天山外踏入五域，带来的不是一场胜利，而是一具新身、一座仍未稳定的至尊仙窍和一份会被天意追踪的卷末账册。</p><p>第四卷路线：${routeText}。第五卷不会自动替你提高修为；每一次扩张都要支付资源、暴露风险或失去一段关系。</p><p class="scene-emphasis">天庭的追杀令还没有落到所有人手里，但第一枚棋子已经落下。你可以先经营、结盟，也可以先追查天意。</p>`;
    },
    choices: [
      { label: "召回影宗残部，接过紫山真君留下的火种", tag: "影宗", description: "将影宗残部从追杀名单中重新组织起来，建立第五卷的第一条暗线。", next: "vol5ShadowInheritance", condition: (s) => Boolean(s.progression?.supremeImmortalBody && (s.progression?.shadowSuccession || s.flags.shadowSectDeal || s.flags.shadowBodyContact || s.flags.shadowSectPursuit) && !s.flags.volume5ShadowCall), lockedReason: "你还没有留下足以召回影宗残部的坐标。", effect: (s) => { s.flags.volume5ShadowCall = true; s.progression.shadowSuccession = true; s.flags.shadowSuccession = true; startFifthMiddle(s); advanceQuest(s, "volume5_fate_war", 0.2); updateRelationship(s, "yingwuxie", { affinity: 8, trust: 6, relation: "五域暗线盟友", event: "第五卷召回影宗残部" }); modify(s, { insight: 10, will: -8, demon: 3, reputation: -5 }); return result("你没有召回一支完整的影宗，只召回了几枚愿意继续下注的残魂。它们带来第一份中洲情报：天庭已经在寻找至尊仙窍的气息。", "warn"); } },
      { label: "安置至尊仙窍的第一处资源点", tag: "仙窍经营", description: "消耗仙材建立资源点，让至尊仙窍从换身后的空壳开始真正运转。", next: "vol5BlackFan", condition: (s) => Boolean(s.progression?.supremeImmortalBody && !s.progression?.supremeApertureAwakened && s.inventory.materials >= 2), lockedReason: "仙材不足，暂时不能为至尊仙窍建立第一处资源点。", effect: (s) => { s.inventory.materials -= 2; s.progression.supremeApertureAwakened = true; s.flags.supremeApertureResource = true; startFifthMiddle(s); advanceQuest(s, "volume5_fate_war", 0.2); modify(s, { insight: 12, will: -6, reputation: 4 }); return result("你没有急着把至尊仙窍铺成一片疆土，而是先钉下一处能自给的资源点。仙窍第一次回应你的意志，也第一次暴露在天意的感知边缘。", "good"); } },
      { label: "让商心慈组织五域人意盟约", tag: "人道", description: "把商路、救援与旧日信任编成跨域网络，为未来的人意反击保留火种。", next: "vol5WuYiSea", condition: (s) => Boolean(!s.flags.humanWillNetwork && ((s.npcs?.shangxinci?.trust || 0) >= 8 || s.flags.merchantPath || s.flags.rescuePath)), lockedReason: "商心慈还没有足够的商路信任替你牵动五域人意。", effect: (s) => { s.progression.humanWillNetwork = 1; s.flags.humanWillNetwork = true; startFifthMiddle(s); advanceQuest(s, "volume5_human_will", 0.35); updateRelationship(s, "shangxinci", { affinity: 10, trust: 8, relation: "五域人意盟友", event: "组织五域人意盟约" }); modify(s, { reputation: 12, will: 10, insight: 6 }); return result("商心慈没有把盟约写成一张服从名单。她把救援路线、商队信誉和每一处愿意互助的名字接在一起，五域人意因此第一次有了可以被追踪、也可以被保护的形状。", "good"); } },
      { label: "潜入中洲，探查天庭追杀令", tag: "正道情报", description: "先确认天庭锁定的是至尊仙体、影宗残部，还是你身上的某一条命运线。", next: "vol5WuYiSea", condition: (s) => Boolean(!s.progression?.heavenCourtPursuit && (s.stats.insight >= 30 || (s.npcs?.tie_ruonan?.trust || 0) >= 8)), lockedReason: "你还没有足够的洞察或正道情报，贸然进入中洲只会提前暴露。", effect: (s) => { s.progression.heavenCourtPursuit = true; s.flags.heavenCourtPursuit = true; startFifthMiddle(s); advanceQuest(s, "volume5_fate_war", 0.3); updateRelationship(s, "tie_ruonan", { affinity: 4, trust: 5, relation: "天庭情报线", event: "探查天庭追杀令" }); modify(s, { insight: 14, will: -12, reputation: 6 }); return result("你从中洲边界的三份通缉令里看见了不同的名字，却在它们的道痕底部看见同一枚天意印记。天庭暂时还不知道你的路线，但已经知道至尊仙窍还活着。", "warn"); } },
      { label: "沿光阴长河追查天意在重生中的手脚", tag: "宿命", description: "把第四卷留下的回溯线索与天意痕迹接起来，为宿命终战提前准备。", next: "vol5ReverseRiver", condition: (s) => Boolean(!s.progression?.fateWarPrepared && (s.flags.fixedTravel || s.progression?.fixedTravelRoute || s.flags.fatePath || s.stats.insight >= 40)), lockedReason: "光阴长河的线索还不完整，暂时无法追查重生背后的天意痕迹。", effect: (s) => { s.progression.fateWarPrepared = true; s.flags.fateWarPrepared = true; startFifthMiddle(s); advanceQuest(s, "volume5_fate_war", 0.35); modify(s, { insight: 18, will: -16, demon: 4 }); return result("光阴长河没有给你答案，只让你看见几处被天意反复擦拭的痕迹。重生不是一条干净的退路，宿命终战也因此提前进入你的棋盘。", "bad"); } },
      { label: "进入龙宫，追查吴帅的梦道分身", tag: "龙宫", description: "完成完整超级梦境后进入东海龙宫，决定梦道遗产是否由吴帅保留。", next: "vol5DragonPalace", condition: (s) => Boolean(!s.progression?.dragonPalaceEntered && s.progression?.superDreamComplete), lockedReason: "完整超级梦境还没有完成，龙宫入口不会在五域棋局中显形。", effect: (s) => { startFifthLate(s); advanceQuest(s, "volume5_fate_war", 0.2); return result("三层梦境的最后一枚梦钉在五域棋局上亮起，东海深处传来吴帅分身的回应。龙宫不是终点，却是宿命大战前必须处理的一笔梦道遗产。", "warn"); } },
      { label: "追问气海老祖的异人盟约", tag: "气海", description: "在龙宫或五域人意线成立后进入气海洞天，先决定异人是否成为真正盟友。", next: "vol5QihaiAncestor", condition: (s) => Boolean(!s.progression?.qihaiContact && (s.progression?.dragonPalaceInheritance || s.progression?.humanWillNetwork)), lockedReason: "龙宫遗产或五域人意网络还没有形成，气海老祖不会回应你的追问。", effect: (s) => { startFifthLate(s); advanceQuest(s, "volume5_fate_war", 0.2); return result("五域人意和龙宫梦种在棋盘边缘同时发热，气海洞天的入口因此短暂出现。气海老祖没有邀请你，只是允许你问第一个问题。", "good"); } },
      { label: "开启中洲宿命大战", tag: "卷末主线", description: "把完整超级梦境、龙宫和气海线索带入炼蛊大会，开始四阶段宿命战场。", next: "vol5FateBattle", condition: (s) => Boolean(!s.progression?.fateGuDestroyed && s.progression?.fateWarStage === 0 && s.progression?.superDreamComplete && s.progression?.dragonPalaceInheritance && (s.progression?.qihaiTruth || s.progression?.qihaiAlliance)), lockedReason: "进入宿命大战前，必须完成完整超级梦境、龙宫遗产和气海真身或盟约线。", effect: (s) => { startFifthLate(s); s.progression.fateWarStage = 0; advanceQuest(s, "volume5_fate_war", 0.55); advanceQuest(s, "volume5_fate_war_final", 0.08); return result("你把梦境、龙宫和气海的三份账册摊在中洲地图上。没有一条线可以单独击碎宿命蛊，但它们终于愿意在同一场战争里承担彼此的风险。", "warn"); } }
    ]
  },
  vol5BlackFan: {
    chapter: "第五卷·黑凡洞天",
    location: "北原·黑凡洞天",
    meta: "宙道遗产 · 洞天资源账",
    title: "黑凡洞天不收无名之客",
    intro: (s) => {
      const progression = ensureProgression(s);
      const status = progression.blackFanInheritance ? "黑凡真传已经落入你的资源账" : progression.blackFanCaveEntered ? "洞天入口已经打开，真传还在等你支付代价" : "至尊仙窍的第一处资源点正在回应黑凡洞天的坐标";
      return `<p>北原的风从黑凡洞天门前刮过，洞天没有迎客的石碑，只有一串按时间道痕排列的资源账。每一笔元石、每一处族群和每一段真传，都在问你能否承担它们被天意发现后的后果。</p><p>${status}。楚度的名字藏在另一页，像一条可以借力、也可以反过来牵制你的线。</p><p class="scene-emphasis">黑凡洞天不会直接把修为推上去。你要先决定：拿真传、拿盟友，还是只带走一条时间道痕。</p>`;
    },
    choices: [
      { label: "接管黑凡真传的资源账", tag: "黑凡真传", description: "消耗元石或蛊材取得洞天第一层真传，建立至尊仙窍的稳定供给线。", next: "vol5FateWar", condition: (s) => Boolean(!s.progression?.blackFanInheritance && s.progression?.supremeApertureAwakened && (s.inventory.yuan >= 12 || s.inventory.materials >= 2)), lockedReason: "至尊仙窍还没有稳定资源点，或你暂时付不起黑凡真传的入门代价。", effect: (s) => { startFifthMiddle(s); s.progression.blackFanCaveEntered = true; s.progression.blackFanInheritance = true; s.flags.blackFanCaveEntered = true; s.flags.blackFanInheritance = true; s.flags.blackFanTimeDao = true; if (s.inventory.yuan >= 12) s.inventory.yuan -= 12; else s.inventory.materials -= 2; advanceQuest(s, "volume5_black_fan", 0.6); updateRelationship(s, "heiloulan", { affinity: 6, trust: 5, relation: "黑凡遗产合作者", event: "接管黑凡真传资源账" }); modify(s, { insight: 14, will: -10, reputation: 5 }); return result("黑凡洞天没有给你一件可以立刻使用的宝物，而是交出一套会持续索取资源的时间道痕。你把第一笔账记进至尊仙窍，也把黑凡真传的名字写进第五卷的主线。", "warn"); } },
      { label: "让楚度替你试探北原势力", tag: "北原盟约", description: "借黑凡传人的声望摸清长生天、黑家与散修的态度，但会让你的新身多一层可追踪的身份。", next: "vol5FateWar", condition: (s) => Boolean(!s.flags.chuDuContact && (s.flags.blackLoulanAlliance || (s.npcs?.heiloulan?.trust || 0) >= 12 || s.progression?.shadowSuccession)), lockedReason: "你还没有北原盟约或足够的影宗筹码，楚度不会替你试探各方。", effect: (s) => { startFifthMiddle(s); s.flags.chuDuContact = true; s.flags.blackFanCaveEntered = true; s.progression.blackFanCaveEntered = true; advanceQuest(s, "volume5_black_fan", 0.35); updateRelationship(s, "heiloulan", { affinity: 5, trust: 4, relation: "北原试探盟友", event: "让楚度试探北原势力" }); updateRelationship(s, "taibai_yunsheng", { affinity: 4, trust: 3, relation: "黑凡线索互通", event: "楚度传递北原情报" }); modify(s, { insight: 10, will: -6, reputation: 8 }); return result("楚度没有替你宣布立场，只替你把三份不同的北原态度送回洞天：有人想买真传，有人想借至尊仙体，有人已经把你写进了天庭的观察名单。", "good"); } },
      { label: "以至尊仙窍吞并一处洞天资源点", tag: "仙窍经营", description: "把黑凡洞天的时间道痕接入自己的资源点，收益更高，暴露也更快。", next: "vol5FateWar", condition: (s) => Boolean(s.progression?.blackFanInheritance && !s.flags.blackFanResourceMerged && s.stats.insight >= 40), lockedReason: "你还没有读懂黑凡洞天的时间道痕，贸然吞并只会让仙窍先失控。", effect: (s) => { startFifthMiddle(s); s.flags.blackFanResourceMerged = true; s.flags.supremeApertureResource = true; advanceQuest(s, "volume5_black_fan", 0.35); modify(s, { insight: -4, will: -8, reputation: -4 }); s.inventory.yuan += 14; s.inventory.materials += 2; return result("你没有整座吞并黑凡洞天，而是只接入一处能自给的资源点。仙窍得到了一段时间道痕，天意也因此多了一条可以顺藤摸瓜的入口。", "warn"); } },
      { label: "只带走黑凡的时间道痕，暂不深入洞天", tag: "保守取舍", description: "保留洞天主权和更多退路，把时间道痕留给逆流河的下一次推演。", next: "vol5ReverseRiver", condition: (s) => Boolean(s.progression?.blackFanCaveEntered && !s.flags.blackFanTimeDao), lockedReason: "你还没有真正接触黑凡洞天的入口。", effect: (s) => { startFifthMiddle(s); s.flags.blackFanTimeDao = true; s.progression.blackFanCaveEntered = true; advanceQuest(s, "volume5_black_fan", 0.3); modify(s, { insight: 8, will: 4, reputation: 2 }); return result("你没有把黑凡洞天的门推到底，只从门缝里取走一缕时间道痕。它不够让你掌握真传，却足够让逆流河认出你的脚步。", "good"); } },
      { label: "返回五域棋局，先处理其他入口", tag: "回流", description: "暂不在黑凡洞天下注，把已获得的线索带回第五卷主线。", next: "vol5FateWar", effect: (s) => { startFifthMiddle(s); return result("你把黑凡洞天的门重新合上。洞天没有消失，只是把下一次开门的代价记得更清楚。", "good"); } }
    ]
  },
  vol5ReverseRiver: {
    chapter: "第五卷·逆流河",
    location: "北原·逆流河岸",
    meta: "宙道险境 · 坚持蛊线索",
    title: "逆流河不问你从哪里来",
    intro: (s) => `<p>逆流河从天边倒卷而来，河水里没有普通的浪，只有被时间反复冲刷的选择。你在黑凡洞天留下的时间道痕、五域人意盟约和重生线索，都在河面上显出不同的倒影。</p><p>这里没有一次选择就能得到坚持蛊的捷径。你能带走的最多是一段线索，或一名盟友；你必须把剩下的代价留在河里。</p><p class="scene-emphasis">逆流河的成功不提高修为，只会改变你之后面对天意和追杀时的退路。</p>`,
    choices: [
      { label: "以人意护送盟友渡过逆流河", tag: "人道", description: "让商心慈组织的人意网络承受第一轮回流，保住盟友与坚持蛊线索。", next: "vol5WuYiSea", condition: (s) => Boolean(!s.progression?.reverseRiverRoute && s.progression?.humanWillNetwork && s.stats.will >= 20), lockedReason: "五域人意网络或心志不足，无法替盟友承受逆流河。", effect: (s) => { startFifthMiddle(s); s.progression.reverseRiverRoute = "humanWill"; s.progression.persistenceGuClue = true; s.flags.reverseRiverHuman = true; s.flags.persistenceGuClue = true; advanceQuest(s, "volume5_reverse_river", 0.65); updateRelationship(s, "shangxinci", { affinity: 8, trust: 7, relation: "逆流河共渡", event: "以人意护送盟友渡河" }); modify(s, { will: -16, health: -8, reputation: 10, insight: 8 }); return result("人意没有把逆流河变成一条平路，只把最危险的回流分摊给了愿意互相记住名字的人。盟友渡过去了，坚持蛊的线索也在河心留下了一点不肯熄灭的光。", "good"); } },
      { label: "以时间道痕独自承受逆流", tag: "宙道", description: "用黑凡与重生线索对抗河水，保留最多个人自由，但会承受更强反噬。", next: "vol5WuYiSea", condition: (s) => Boolean(!s.progression?.reverseRiverRoute && (s.progression?.fateWarPrepared || s.progression?.fixedTravelRoute || s.flags.blackFanTimeDao) && s.stats.insight >= 35), lockedReason: "时间道痕还不足以辨认逆流河的方向。", effect: (s) => { startFifthMiddle(s); s.progression.reverseRiverRoute = "timeDao"; s.progression.persistenceGuClue = true; s.flags.reverseRiverTime = true; s.flags.persistenceGuClue = true; advanceQuest(s, "volume5_reverse_river", 0.7); modify(s, { insight: -8, will: -20, health: -12, demon: 3 }); return result("你没有让任何人替你分担逆流。河水把重生前后的影子冲到一起，只留下一个模糊的结论：坚持蛊并非奖励，而是拒绝被时间改写的证据。", "bad"); } },
      { label: "用元石换取逆流河摆渡", tag: "交易", description: "向河岸散修购买一条短暂安全的水线，代价较低，但坚持蛊线索会变得不完整。", next: "vol5FateWar", condition: (s) => Boolean(!s.progression?.reverseRiverRoute && s.inventory.yuan >= 16), lockedReason: "河岸摆渡人不接受空口承诺，至少需要十六块元石。", effect: (s) => { startFifthMiddle(s); s.inventory.yuan -= 16; s.progression.reverseRiverRoute = "trade"; s.progression.persistenceGuClue = true; s.flags.reverseRiverTrade = true; s.flags.persistenceGuClue = true; advanceQuest(s, "volume5_reverse_river", 0.45); modify(s, { reputation: -4, insight: 6, will: -6 }); return result("摆渡人只让你看见坚持蛊线索的一角，然后把船划向下游。你保住了资源和退路，却无法确认河心那道光究竟是不是你要找的答案。", "warn"); } },
      { label: "先退回岸上，等待下一次潮汐", tag: "回流", description: "不强行进入逆流河，把线索和资源留到更合适的时机。", next: "vol5FateWar", effect: (s) => { startFifthMiddle(s); modify(s, { will: 5, insight: 3 }); return result("你没有把一次试探当成最后机会。逆流河继续倒向天空，岸上的人却开始记住你的等待。", "good"); } }
    ]
  },
  vol5WuYiSea: {
    chapter: "第五卷·武遗海与南疆梦境",
    location: "南疆·武遗海外围",
    meta: "身份潜入 · 超级梦境",
    title: "武遗海的入口不认本名",
    intro: (s) => {
      const progression = ensureProgression(s);
      const identity = progression.wuYiSeaIdentity || "尚未选择";
      return `<p>南疆的武遗海像一片被梦境遗忘的海，海面下埋着武家遗产，也埋着影宗和天庭同时寻找的超级梦境。</p><p>当前身份：${identity}。你可以借武家旁系的名义进入，也可以让人意盟护送梦境队伍，或把影宗残部藏进梦境潮汐。</p><p class="scene-emphasis">进入武遗海意味着暴露一条长期身份线。离开时，你带走的不会只是梦境境界，还会有一批必须承担后果的同行者。</p>`;
    },
    choices: [
      { label: "以武家旁系身份进入武遗海", tag: "身份", description: "借黑凡洞天或北原盟约换取武家外海名册，获得最稳的梦境入口。", next: "vol5ShadowInheritance", condition: (s) => Boolean(!s.progression?.wuYiSeaIdentity && (s.progression?.blackFanInheritance || s.flags.blackLoulanAlliance || s.stats.reputation >= 20)), lockedReason: "武家不接受没有来历的至尊仙体，你还缺一层黑凡或北原身份。", effect: (s) => { startFifthMiddle(s); s.progression.wuYiSeaIdentity = "武家旁系"; s.flags.wuYiSeaIdentity = "wujia"; advanceQuest(s, "volume5_wu_yi_sea", 0.45); updateRelationship(s, "heiloulan", { affinity: 4, trust: 3, relation: "武遗海身份线", event: "以武家旁系身份进入武遗海" }); modify(s, { reputation: 8, insight: 10, will: -6 }); return result("武家没有核验你的全部真名，只核验了你能否让一支梦境队伍活着回来。旁系名册替你打开海门，也替你留下了可以被追查的身份。", "good"); } },
      { label: "以五域人意盟约护送梦境队伍", tag: "人道梦境", description: "让商路与救援网络先进入梦境，换取更高的人意收益和更大的保护压力。", next: "vol5ShadowInheritance", condition: (s) => Boolean(!s.progression?.wuYiDreamEntry && s.progression?.humanWillNetwork), lockedReason: "五域人意盟约还没有足够的网络，不能护送梦境队伍。", effect: (s) => { startFifthMiddle(s); s.progression.wuYiDreamEntry = true; s.progression.wuYiSeaIdentity = "人意护送"; s.flags.wuYiDreamEntry = true; s.flags.wuYiDreamRoute = "humanWill"; advanceQuest(s, "volume5_wu_yi_sea", 0.55); advanceQuest(s, "volume5_human_will", 0.25); updateRelationship(s, "shangxinci", { affinity: 9, trust: 6, relation: "梦境护送盟友", event: "以人意盟约护送武遗海梦境队伍" }); modify(s, { will: 12, reputation: 8, insight: 6 }); return result("人意盟约没有派出一支军队，而是派出一串彼此记得路线的普通人。梦境的第一层因此不再只属于强者，天庭也更快看见了这条人道线。", "warn"); } },
      { label: "借影宗残部潜入超级梦境", tag: "影宗梦道", description: "把影宗残部藏进梦境深处，先争夺梦境资源，再决定是否继承影宗。", next: "vol5ShadowInheritance", condition: (s) => Boolean(!s.progression?.wuYiDreamEntry && (s.progression?.shadowSuccession || s.flags.volume5ShadowCall)), lockedReason: "影宗残部还没有找到能避开天庭感知的梦境入口。", effect: (s) => { startFifthMiddle(s); s.progression.wuYiDreamEntry = true; s.progression.wuYiSeaIdentity = "影宗潜入"; s.flags.wuYiDreamEntry = true; s.flags.wuYiDreamRoute = "shadow"; advanceQuest(s, "volume5_wu_yi_sea", 0.6); advanceQuest(s, "volume5_shadow_inheritance", 0.25); updateRelationship(s, "yingwuxie", { affinity: 10, trust: 7, relation: "梦境潜入同谋", event: "借影宗残部潜入武遗海" }); modify(s, { insight: 16, will: -18, demon: 4 }); return result("影宗残部没有在海面出现，它们沿着你的梦痕进入武遗海。梦境因此替你遮住了一部分至尊仙体气息，也把影宗的继承问题推到眼前。", "warn"); } },
      { label: "用正道情报交换一枚梦境名额", tag: "正道交易", description: "向铁家递交天庭追杀令的证据，换取一次合法进入超级梦境的机会。", next: "vol5ShadowInheritance", condition: (s) => Boolean(!s.progression?.wuYiDreamEntry && s.progression?.heavenCourtPursuit && (s.npcs?.tie_ruonan?.trust || 0) >= 8), lockedReason: "铁若男还没有足够信任把武遗海梦境名额交给你。", effect: (s) => { startFifthMiddle(s); s.progression.wuYiDreamEntry = true; s.progression.wuYiSeaIdentity = "正道交易"; s.flags.wuYiDreamEntry = true; s.flags.wuYiDreamRoute = "orthodox"; advanceQuest(s, "volume5_wu_yi_sea", 0.5); updateRelationship(s, "tie_ruonan", { affinity: 6, trust: 5, relation: "武遗海证据盟友", event: "以天庭情报交换梦境名额" }); modify(s, { reputation: 10, insight: 8, will: -10 }); return result("铁若男没有替你掩盖至尊仙体，只替你把一份证据递进了武家外海。梦境名额到手，正道也因此成为这场争夺的见证者。", "warn"); } },
      { label: "返回五域棋局，暂不暴露身份", tag: "回流", description: "把武遗海的入口保留到更好的时机，避免梦境和身份同时暴露。", next: "vol5FateWar", effect: (s) => { startFifthMiddle(s); modify(s, { will: 4, insight: 4 }); return result("你没有把武遗海当成必须立刻夺下的宝库。海门在身后合拢，梦境的潮声却已经记住了你的气息。", "good"); } }
    ]
  },
  vol5ShadowInheritance: {
    chapter: "第五卷·影宗继承",
    location: "南疆·超级梦境深处",
    meta: "紫山真君 · 影无邪 · 落魄谷",
    title: "影宗的旗帜先问你要牺牲谁",
    intro: (s) => {
      const progression = ensureProgression(s);
      const route = progression.shadowInheritanceRoute || "尚未决定";
      return `<p>梦境深处没有完整的影宗，只有紫山真君留下的传承片段、影无邪不肯熄灭的残魂，以及白凝冰、黑楼兰等人各自不愿交出的自由。</p><p>当前继承路线：${route}。继承影宗并不等于获得一张可以调动所有人的令牌，而是要决定谁掌握遗产、谁承担追杀、谁保留自己的名字。</p><p class="scene-emphasis">完成这里的选择会推进影宗继承任务，但不会直接完成第五卷。后续还需要龙宫、气海和宿命大战来验证这份遗产。</p>`;
    },
    choices: [
      { label: "接过紫山真君留下的影宗令", tag: "正式继承", description: "让影无邪成为残魂网络的第一联系人，正式启动影宗遗产线。", next: "vol5SuperDream", condition: (s) => Boolean(!s.progression?.shadowSectLegacy && s.flags.volume5ShadowCall && (s.progression?.wuYiDreamEntry || s.flags.wuYiDreamEntry || s.progression?.blackFanCaveEntered)), lockedReason: "影宗残部已经被召回，但你还没有为它们找到可以藏身的梦境或洞天。", effect: (s) => { startFifthMiddle(s); s.progression.shadowInheritanceRoute = "purpleMountain"; s.progression.shadowSectLegacy = true; s.flags.shadowSectLegacy = true; advanceQuest(s, "volume5_shadow_inheritance", 1); advanceQuest(s, "volume5_fate_war", 0.25); updateRelationship(s, "yingwuxie", { affinity: 12, trust: 8, relation: "影宗继承共主", event: "接过紫山真君影宗令" }); updateRelationship(s, "bainingbing", { affinity: 5, trust: 3, relation: "影宗独立盟友", event: "影宗继承中保留白凝冰独立性" }); modify(s, { insight: 14, will: -12, reputation: -6, demon: 5 }); return result("紫山真君留下的不是一套完整传承，而是一张写满牺牲顺序的名单。你接过影宗令，却把名单撕成几份：影无邪负责联络，白凝冰保留独立，黑楼兰的外线不被纳入魂道控制。", "warn"); } },
      { label: "让白凝冰保留独立身份", tag: "十绝体盟约", description: "不把白凝冰收进影宗名册，以独立战力换取未来对天庭与影宗都不可替代的盟友。", next: "vol5SuperDream", condition: (s) => Boolean(!s.flags.bainingbingShadowAlly && (s.progression?.shadowSuccession || s.flags.shadowSectLegacy || s.flags.volume5ShadowCall)), lockedReason: "影宗继承线还没有形成，暂时无法为白凝冰保留一条独立出口。", effect: (s) => { startFifthMiddle(s); s.flags.bainingbingShadowAlly = true; s.progression.shadowInheritanceRoute = s.progression.shadowInheritanceRoute || "baiIndependent"; advanceQuest(s, "volume5_shadow_inheritance", 0.35); updateRelationship(s, "bainingbing", { affinity: 10, trust: 6, relation: "影宗外部盟友", event: "保留白凝冰独立身份" }); modify(s, { will: 10, reputation: 6, insight: 6 }); return result("你没有让影宗替白凝冰命名。她保留自己的剑、自己的十绝体和自己的选择，作为盟友站在影宗之外，正因为如此才不会成为影宗的一枚消耗品。", "good"); } },
      { label: "让黑楼兰掌握影宗北原外线", tag: "外线盟约", description: "把影宗的北原情报交给黑楼兰，让她以自己的军令而非魂道契约掌控外线。", next: "vol5SuperDream", condition: (s) => Boolean(!s.flags.shadowNorthernNetwork && (s.flags.blackLoulanAlliance || (s.npcs?.heiloulan?.trust || 0) >= 12)), lockedReason: "黑楼兰还没有足够的北原盟约，无法接管影宗外线。", effect: (s) => { startFifthMiddle(s); s.flags.shadowNorthernNetwork = true; s.progression.shadowInheritanceRoute = s.progression.shadowInheritanceRoute || "northernNetwork"; advanceQuest(s, "volume5_shadow_inheritance", 0.4); updateRelationship(s, "heiloulan", { affinity: 10, trust: 8, relation: "影宗北原外线盟友", event: "让黑楼兰掌握影宗北原外线" }); modify(s, { reputation: 12, will: -6, insight: 8 }); return result("黑楼兰接过的不是影宗令，而是一张北原外线地图。她允许这张网存在，却不允许任何残魂替她发号施令。", "good"); } },
      { label: "以至尊仙窍供养落魄谷", tag: "魂道资源", description: "消耗蛊材把落魄谷的一处资源点接入至尊仙窍，换取影宗残魂的持续行动能力。", next: "vol5SuperDream", condition: (s) => Boolean(!s.flags.luopoSupply && s.progression?.supremeApertureAwakened && s.inventory.materials >= 3), lockedReason: "至尊仙窍资源点尚未稳定，或你没有足够蛊材供养落魄谷。", effect: (s) => { startFifthMiddle(s); s.inventory.materials -= 3; s.flags.luopoSupply = true; s.progression.shadowSectLegacy = true; s.progression.shadowInheritanceRoute = s.progression.shadowInheritanceRoute || "luopoSupply"; advanceQuest(s, "volume5_shadow_inheritance", 0.55); updateRelationship(s, "yingwuxie", { affinity: 6, trust: 4, relation: "落魄谷供养线", event: "以至尊仙窍供养落魄谷" }); modify(s, { insight: 8, will: -14, reputation: -4, demon: 4 }); return result("落魄谷没有成为你的仓库。你只供养了一处能让残魂继续行动的节点，代价是至尊仙窍的资源潮从此带上魂道气息。", "warn"); } },
      { label: "只带走影宗名单，不立即继承", tag: "保留退路", description: "记录紫山真君留下的名单和分身线索，把正式继承延后到宿命大战前。", next: "vol5SuperDream", condition: (s) => Boolean(!s.progression?.shadowInheritanceRoute && (s.progression?.shadowSuccession || s.flags.volume5ShadowCall)), lockedReason: "你还没有接触影宗残部，无法带走继承名单。", effect: (s) => { startFifthMiddle(s); s.progression.shadowInheritanceRoute = "observe"; s.flags.shadowLegacyList = true; advanceQuest(s, "volume5_shadow_inheritance", 0.6); modify(s, { insight: 16, will: 4, reputation: 2 }); return result("你把名单记进自己的识海，却没有立刻把名字写成影宗继承人。紫山真君的遗产因此保留了不止一种主人，影无邪也第一次承认你可能会拒绝他的安排。", "good"); } },
      { label: "返回完整超级梦境，暂不决定继承人", tag: "回流", description: "先把影宗分歧留在梦境里，继续处理三层梦境和五域人意线。", next: "vol5SuperDream", effect: (s) => { startFifthMiddle(s); return result("你没有在梦境里替所有人宣布未来。影宗的旗帜暂时落在地上，等你用完整梦境和下一场战争决定谁有资格把它捡起来。", "good"); } }
    ]
  },
  vol5SuperDream: {
    chapter: "第五卷·完整超级梦境",
    location: "南疆·武遗海超级梦境",
    meta: "阵道 · 暗道 · 人意梦境",
    title: "梦境不只藏着传承，也藏着谁会被留下",
    intro: (s) => {
      startFifthLate(s);
      const progression = ensureProgression(s);
      const stages = ["入口未稳", "第一层·阵道潮汐", "第二层·暗道伪梦", "第三层·人意回声", "梦境闭环已成"];
      const stage = progression.superDreamComplete ? 4 : progression.superDreamStage;
      return `<p>武遗海的超级梦境没有一条可以直达深处的路。阵道把入口拆成九个方向，暗道把天庭的窥探藏进梦中梦，最后一层则要求你带着真实的人意穿过并不属于任何人的幻境。</p><p>当前进度：${stages[stage] || stages[0]} · 梦境路线：${progression.superDreamRoute || "尚未决定"} · 失败代价：${progression.superDreamFailureCount || 0} 次。${progression.wuYiSeaIdentity ? `武遗海身份：${progression.wuYiSeaIdentity}。` : "你还需要一条武遗海身份或影宗入口才能稳定梦境。"}</p><p class="scene-emphasis">梦境境界不会凭空提高。每深入一层，你都要选择由洞察、人意或影宗残魂承担代价；完整梦境完成后，龙宫的梦道入口才会显形。</p>`;
    },
    choices: [
      { label: "第一层：以阵道拆解梦境潮汐", tag: "阵道梦境", description: "先找出武遗海梦境的真实入口，避免把天庭伪梦当成传承。", next: "vol5SuperDream", condition: (s) => Boolean((s.progression?.superDreamStage || 0) === 0 && (s.progression?.wuYiDreamEntry || s.progression?.wuYiSeaIdentity || s.progression?.shadowSectLegacy || s.progression?.shadowSuccession)), lockedReason: "你还没有拿到武遗海身份、梦境名额或影宗残部的入口线索。", effect: (s) => advanceSuperDream(s, "formation", 1, "你没有追着最亮的梦境入口走，而是先把九处阵眼逐一标记。第一个真正的梦境入口因此浮出海面，天庭留下的伪梦则在阵纹中自行崩解。", "good") },
      { label: "第二层：以暗道切开天庭伪梦", tag: "暗道试探", description: "识破梦中梦的追杀，把天庭的观察线反过来变成一条可利用的路径。", next: "vol5SuperDream", condition: (s) => Boolean(s.progression?.superDreamStage === 1 && s.stats.insight >= 38 && s.stats.will >= 18), lockedReason: "第一层已经打开，但你的洞察或心志不足以识破第二层伪梦。", effect: (s) => { const outcome = advanceSuperDream(s, "darkDao", 2, "第二层梦境把天庭的追杀令伪装成一场欢迎。你没有回答梦中的名字，而是沿着暗道反向追踪，找到一枚指向中洲炼蛊大会的梦痕。", "warn"); s.flags.superDreamDarkDao = true; modify(s, { insight: -8, will: -12, demon: 3 }); return outcome; } },
      { label: "第三层：让五域人意穿过梦境", tag: "人意梦境", description: "让普通人的记忆成为梦境锚点，换取最完整的梦道资源和最明显的天庭注视。", next: (s) => s.progression?.superDreamComplete ? "vol5DragonPalace" : "vol5SuperDream", condition: (s) => Boolean(s.progression?.superDreamStage === 2 && s.progression?.humanWillNetwork), lockedReason: "第二层已经松动，但五域人意盟约还没有足够的名字作为梦境锚点。", effect: (s) => { const outcome = advanceSuperDream(s, "humanWill", 3, "第三层没有强者的脸，只有商队、救援队和失去故土的人留下的记忆。你让他们彼此记住，梦境终于不再寻找一个唯一主人，龙宫的梦道潮汐在远处回应。", "good"); updateRelationship(s, "shangxinci", { affinity: 8, trust: 6, relation: "梦境人意锚点", event: "以五域人意穿过超级梦境" }); modify(s, { will: -14, reputation: 10, insight: 10 }); return outcome; } },
      { label: "第三层：让影宗残魂承担梦境反噬", tag: "影宗梦道", description: "以影宗残魂换取更快的梦境闭环，梦道资源会更集中，但影无邪的消耗也会加深。", next: (s) => s.progression?.superDreamComplete ? "vol5DragonPalace" : "vol5SuperDream", condition: (s) => Boolean(s.progression?.superDreamStage === 2 && (s.progression?.shadowSectLegacy || s.flags.volume5ShadowCall)), lockedReason: "影宗继承线还没有形成，无法让残魂替你承担第三层梦境。", effect: (s) => { const outcome = advanceSuperDream(s, "shadow", 3, "影无邪把自己的残魂拆成数枚梦钉，替你压住第三层不断倒塌的边界。梦境闭环完成了，但每一枚梦钉都让影宗距离彻底消散更近一步。", "bad"); s.flags.shadowDreamCore = true; updateRelationship(s, "yingwuxie", { affinity: -4, trust: 10, relation: "梦境共损", event: "以影宗残魂完成第三层梦境" }); modify(s, { will: -20, insight: 14, demon: 5 }); return outcome; } },
      { label: "带走一块梦境碎片，暂时退出", tag: "保留退路", description: "不强行完成三层梦境，保住身份与资源，但龙宫入口只能延后。", next: "vol5FateWar", condition: (s) => Boolean(s.progression?.superDreamStage > 0 && !s.progression?.superDreamComplete), effect: (s) => { startFifthLate(s); s.progression.superDreamFailureCount += 1; advanceQuest(s, "volume5_super_dream", 0.35); modify(s, { will: 8, insight: 4, reputation: -2 }); return result("你从梦境边缘带走一块不会自行消散的碎片。它保住了下一次进入的坐标，也提醒你：完整梦境不是一次勇敢就能换来的答案。", "warn"); } },
      { label: "整理梦境闭环，确认龙宫梦种坐标", tag: "梦境完成", description: "完成三层梦境后登记梦道资源，让东海龙宫的入口显形。", next: "vol5DragonPalace", condition: (s) => Boolean(s.progression?.superDreamComplete), effect: (s) => { startFifthLate(s); advanceQuest(s, "volume5_super_dream"); s.flags.dragonPalaceDreamSeed = true; modify(s, { insight: 8, will: 4, reputation: 3 }); return result("三层梦境在你身后合拢，阵道、暗道和人意没有互相吞没，反而共同指向一枚沉在东海深处的梦种。龙宫终于不再只是传闻。", "good"); } }
    ]
  },
  vol5DragonPalace: {
    chapter: "第五卷·龙宫",
    location: "东海·龙宫梦境",
    meta: "吴帅分身 · 梦道遗产 · 异人未来",
    title: "龙宫醒来之前，先问谁有资格做梦",
    intro: (s) => {
      startFifthLate(s);
      const progression = ensureProgression(s);
      return `<p>东海深处没有一座安静的宫殿。龙宫藏在梦境和海流重叠的位置，吴帅的分身在殿门后反复醒来又沉睡，把异人、梦道和未来的战争拆成一张张可以被不同人拿走的牌。</p><p>当前路线：${progression.dragonPalaceRoute || "尚未进入"} · 龙宫遗产：${progression.dragonPalaceInheritance ? "已取得" : "未取得"} · 吴帅分身：${progression.wuShuaiAwakened ? "已唤醒" : "仍在梦中"}。</p><p class="scene-emphasis">龙宫不会直接赠送一件仙蛊。你要决定让吴帅保留独立选择，还是把梦道遗产变成宿命战场的一次性筹码。</p>`;
    },
    choices: [
      { label: "以完整梦境唤醒吴帅残梦", tag: "梦道进入", description: "用三层梦境的闭环打开龙宫正门，先听吴帅说明自己的分身计划。", next: "vol5DragonPalace", condition: (s) => Boolean(!s.progression?.dragonPalaceEntered && s.progression?.superDreamComplete), lockedReason: "完整超级梦境还没有闭合，龙宫正门无法回应你的梦种。", effect: (s) => { startFifthLate(s); s.progression.dragonPalaceEntered = true; s.progression.dragonPalaceRoute = "dream"; s.flags.dragonPalaceEntered = true; advanceQuest(s, "volume5_dragon_palace", 0.4); updateRelationship(s, "wushuai", { affinity: 8, trust: 5, relation: "龙宫梦道会面", event: "以完整梦境唤醒吴帅残梦" }); modify(s, { insight: 12, will: -8 }); return result("龙宫正门没有打开，而是在你的识海里长出一条海流。吴帅的残梦沿着海流醒来，他第一句话不是询问至尊仙体，而是问你愿不愿意让异人拥有不被任何一方完全代言的未来。", "good"); } },
      { label: "用僵盟通行换取东海龙宫坐标", tag: "僵盟交易", description: "把旧契约换成进入龙宫的坐标，代价是僵盟会记录你的东海行动。", next: "vol5DragonPalace", condition: (s) => Boolean(!s.progression?.dragonPalaceEntered && s.flags.eastSeaZombiePass && s.inventory.yuan >= 10), lockedReason: "你没有东海僵盟通行凭证，或暂时付不起十块元石的海上坐标费。", effect: (s) => { startFifthLate(s); s.inventory.yuan -= 10; s.progression.dragonPalaceEntered = true; s.progression.dragonPalaceRoute = "zombiePass"; s.flags.dragonPalaceEntered = true; advanceQuest(s, "volume5_dragon_palace", 0.28); updateRelationship(s, "mo_ya", { affinity: 4, trust: 3, relation: "龙宫坐标交易", event: "用僵盟通行换龙宫坐标" }); modify(s, { insight: 8, will: -6, reputation: -4 }); return result("僵盟把龙宫坐标藏在一份旧契约的潮痕里。你付出十块元石和一次可被追查的海上行动，终于在梦境外侧找到龙宫的门。", "warn"); } },
      { label: "让五域人意先替龙宫救出异人", tag: "人意护持", description: "先救出被梦道潮汐困住的异人，再决定是否取走龙宫核心。", next: "vol5DragonPalace", condition: (s) => Boolean(!s.progression?.dragonPalaceEntered && s.progression?.humanWillNetwork), lockedReason: "五域人意盟约还没有足够的网络，无法在东海潮汐里同时救人。", effect: (s) => { startFifthLate(s); s.progression.dragonPalaceEntered = true; s.progression.dragonPalaceRoute = "humanWill"; s.flags.dragonPalaceEntered = true; s.flags.dragonPalaceRescue = true; advanceQuest(s, "volume5_dragon_palace", 0.35); updateRelationship(s, "qihai_ancestor", { affinity: 6, trust: 4, relation: "异人救援线", event: "以五域人意救出龙宫异人" }); modify(s, { will: -12, reputation: 12, insight: 6 }); return result("人意盟约没有先夺龙宫，而是先把被梦道潮汐卷住的异人一一记名。吴帅的残梦因此退开半步，气海老祖也第一次注意到你不是来单独取宝的。", "good"); } },
      { label: "夺取龙宫梦道核心", tag: "高危争夺", description: "正面承受龙宫梦道守卫，胜利后获得梦道遗产并进入气海老祖线。", next: (s) => s.progression?.dragonPalaceInheritance ? "vol5QihaiAncestor" : "vol5DragonPalace", condition: (s) => Boolean(s.progression?.dragonPalaceEntered && !s.progression?.dragonPalaceInheritance), lockedReason: "你还没有找到龙宫入口，不能触碰梦道核心。", effect: (s) => { const fight = resolveBattle(s, "龙宫梦道守卫", 338, { exp: 112, merit: 28, materials: 5, yuan: 18 }); if (fight.tone === "good") { s.progression.dragonPalaceInheritance = true; s.progression.wuShuaiAwakened = true; s.flags.dragonPalaceInheritance = true; s.flags.wuShuaiAwakened = true; advanceQuest(s, "volume5_dragon_palace", 1); updateRelationship(s, "wushuai", { affinity: 10, trust: 8, relation: "龙宫遗产共主", event: "取得龙宫梦道核心" }); } return result(`${fight.text} ${fight.tone === "good" ? "梦道核心没有变成一枚可以收进库房的战利品，它把吴帅的分身和龙宫的异人名册一起交到你手中。" : "梦道核心重新沉入海底，吴帅的残梦也暂时拒绝回答你。"}`, fight.tone); } },
      { label: "让吴帅保留分身，带走一枚龙宫梦种", tag: "独立分身", description: "不夺取龙宫全部核心，允许吴帅以独立分身继续观察五域。", next: "vol5QihaiAncestor", condition: (s) => Boolean(s.progression?.dragonPalaceEntered && !s.progression?.dragonPalaceInheritance && s.stats.will >= 22), lockedReason: "你还没有进入龙宫，或心志不足以承受保留分身后的双重追杀。", effect: (s) => { startFifthLate(s); s.progression.dragonPalaceInheritance = true; s.progression.wuShuaiAwakened = true; s.progression.dragonPalaceRoute = "independent"; s.flags.dragonPalaceInheritance = true; s.flags.wuShuaiAwakened = true; s.flags.wuShuaiIndependent = true; advanceQuest(s, "volume5_dragon_palace", 1); updateRelationship(s, "wushuai", { affinity: 14, trust: 10, relation: "龙宫独立分身盟友", event: "保留吴帅独立分身" }); modify(s, { insight: 8, will: -16, reputation: 6, demon: 2 }); return result("你没有拔走龙宫的根，只取走一枚会在不同梦境之间转移的梦种。吴帅保留自己的分身，代价是龙宫、影宗和天庭都会把这次选择记在你身上。", "good"); } },
      { label: "返回五域棋局，暂不触碰龙宫核心", tag: "回流", description: "把吴帅和龙宫留在东海，先处理气海线索或宿命战场准备。", next: "vol5FateWar", effect: (s) => { startFifthLate(s); modify(s, { insight: 4, will: 4 }); return result("龙宫重新沉入海流。你没有把梦道遗产带走，却记住了吴帅醒来时的眼神：他知道下一次见面时，宿命战场会要求你们站在同一边或互相牺牲。", "good"); } }
    ]
  },
  vol5QihaiAncestor: {
    chapter: "第五卷·气海老祖",
    location: "东海·气海洞天",
    meta: "异人联盟 · 真身迷局 · 五域融合前夜",
    title: "气海老祖把真身藏在所有人的愿望里",
    intro: (s) => {
      startFifthLate(s);
      const progression = ensureProgression(s);
      return `<p>气海洞天像一口倒悬在东海上空的深井。异人从四面八方把愿望投入其中，气海老祖则用这些愿望组织联盟、遮蔽真身，也等待五域界壁出现第一道裂缝。</p><p>接触状态：${progression.qihaiContact ? "已经会面" : "尚未会面"} · 当前路线：${progression.qihaiRoute || "未定"} · 异人盟约：${progression.qihaiAlliance ? "已建立" : "未建立"} · 真身判断：${progression.qihaiTruth ? "已看破" : "仍是谜"}。</p><p class="scene-emphasis">气海线不是单纯的敌我选择。你可以揭破气海老祖、与他结盟，或者把他的异人网络交给凤九歌和中洲正道。</p>`;
    },
    choices: [
      { label: "以龙宫梦种换取气海老祖会面", tag: "东海会面", description: "让吴帅的梦道遗产成为进入气海洞天的凭证。", next: "vol5QihaiAncestor", condition: (s) => Boolean(!s.progression?.qihaiContact && (s.progression?.dragonPalaceInheritance || s.progression?.dragonPalaceEntered)), lockedReason: "龙宫梦种还没有回应，气海洞天不会为陌生人打开。", effect: (s) => { startFifthLate(s); s.progression.qihaiContact = true; s.progression.qihaiRoute = "dragonPalace"; s.flags.qihaiContact = true; advanceQuest(s, "volume5_qihai", 0.35); updateRelationship(s, "qihai_ancestor", { affinity: 8, trust: 4, relation: "气海会面", event: "以龙宫梦种换气海老祖会面" }); modify(s, { insight: 10, will: -8 }); return result("气海老祖没有以本体迎接你，只让一片气海替他开口。吴帅的梦种在气海上浮出一张异人名册，名册最后一页却被人提前撕去。", "warn"); } },
      { label: "以五域人意联合异人洞天", tag: "异人盟约", description: "把商路和救援网络接入气海，让异人先成为盟友而不是被动资源。", next: "vol5QihaiAncestor", condition: (s) => Boolean(!s.progression?.qihaiContact && s.progression?.humanWillNetwork), lockedReason: "五域人意盟约还没有足够的互信，无法接住气海洞天的异人愿望。", effect: (s) => { startFifthLate(s); s.progression.qihaiContact = true; s.progression.qihaiRoute = "humanWill"; s.progression.qihaiAlliance = true; s.flags.qihaiContact = true; s.flags.qihaiAlliance = true; advanceQuest(s, "volume5_qihai", 0.55); updateRelationship(s, "qihai_ancestor", { affinity: 12, trust: 8, relation: "异人盟约共主", event: "以五域人意联合异人洞天" }); modify(s, { reputation: 12, will: -10, insight: 8 }); return result("你没有要求异人先宣誓效忠。你把每一条救援路线和每一个愿意互助的名字交给气海，异人们第一次看见一份不以血统为门槛的盟约。", "good"); } },
      { label: "追查气海老祖的真身与天庭布局", tag: "真身推演", description: "以龙宫、逆流河和洞察线索锁定气海老祖的真正意图，失败会承受气海反噬。", next: (s) => s.progression?.qihaiTruth ? "vol5FateWar" : "vol5QihaiAncestor", condition: (s) => Boolean(s.progression?.qihaiContact && !s.progression?.qihaiTruth && s.stats.insight >= 55), lockedReason: "气海老祖已经与你接触，但你的洞察还不足以从异人愿望中找出他的真身。", effect: (s) => { const fight = resolveBattle(s, "气海老祖的外道化身", 352, { exp: 108, merit: 24, materials: 4, yuan: 16 }); if (fight.tone === "good") { s.progression.qihaiTruth = true; s.progression.qihaiRoute = "truth"; s.flags.qihaiTruth = true; advanceQuest(s, "volume5_qihai", 0.75); updateRelationship(s, "qihai_ancestor", { affinity: -4, trust: 10, relation: "真身揭破·暂时合作", event: "看破气海老祖真身" }); } return result(`${fight.text} ${fight.tone === "good" ? "外道化身散开后，你看见气海老祖并不只藏在一处洞天。他把自己拆进异人愿望，也把五域融合当作一场必须提前布局的战争。" : "气海把你的推演冲散，真身线索重新沉入愿望底部。"}`, fight.tone); } },
      { label: "先与气海老祖结盟，暂不揭破真身", tag: "暂时同盟", description: "以宿命大战为共同敌人，保留气海老祖的秘密，换取异人支援。", next: "vol5FateWar", condition: (s) => Boolean(s.progression?.qihaiContact && !s.progression?.qihaiAlliance && (s.progression?.dragonPalaceInheritance || s.progression?.humanWillNetwork)), lockedReason: "你还没有足够的龙宫或人意筹码，让气海老祖把异人支援交给你。", effect: (s) => { startFifthLate(s); s.progression.qihaiAlliance = true; s.progression.qihaiRoute = "alliance"; s.flags.qihaiAlliance = true; advanceQuest(s, "volume5_qihai", 0.75); updateRelationship(s, "qihai_ancestor", { affinity: 10, trust: 6, relation: "宿命战场暂盟", event: "与气海老祖结盟" }); modify(s, { will: 8, reputation: -4, insight: 6, demon: 2 }); return result("气海老祖没有承诺永远站在你这一边，只承诺在宿命蛊仍然控制众生时，把异人洞天的第一口气借给你。你接受这份不完整的同盟，也把真身疑云留到战场上。", "warn"); } },
      { label: "把气海情报交给凤九歌", tag: "正道交易", description: "以气海真身与异人名册换取中洲宿命战场的短暂通行。", next: "vol5FateWar", condition: (s) => Boolean(s.progression?.qihaiContact && s.progression?.heavenCourtPursuit && !s.flags.qihaiIntelToFeng), lockedReason: "你还没有正道情报线，不能把气海秘密交给凤九歌。", effect: (s) => { startFifthLate(s); s.flags.qihaiIntelToFeng = true; s.progression.qihaiRoute = "orthodoxTrade"; advanceQuest(s, "volume5_qihai", 0.6); updateRelationship(s, "fengjiuge", { affinity: 6, trust: 5, relation: "气海情报交易", event: "向凤九歌交付气海情报" }); modify(s, { reputation: 10, insight: 12, will: -10 }); return result("凤九歌没有承诺替你保密，只把气海情报写进一段尚未演奏的曲谱。你得到进入中洲战场的短暂通行，气海老祖也知道自己的名字已经接近天庭的耳朵。", "warn"); } },
      { label: "返回宿命棋局，先不决定气海立场", tag: "回流", description: "把气海老祖的真身与盟约保留到宿命战场，再决定是否揭破。", next: "vol5FateWar", effect: (s) => { startFifthLate(s); modify(s, { insight: 4, will: 4 }); return result("你没有替气海老祖把所有愿望归类。洞天仍在东海上空倒悬，等中洲宿命战场逼迫每个盟友公开自己的真正立场。", "good"); } }
    ]
  },
  vol5FateBattle: {
    chapter: "第五卷·宿命大战",
    location: "中洲·宿命战场",
    meta: "炼蛊大会 · 凤九歌 · 红莲后手",
    title: "宿命不是一面墙，而是一场必须有人先撞上去的战局",
    intro: (s) => {
      startFifthLate(s);
      const progression = ensureProgression(s);
      const stageText = ["尚未入场", "第一阶段·中洲炼蛊大会", "第二阶段·凤九歌歌道", "第三阶段·红莲后手", "宿命蛊已崩毁"][progression.fateWarStage] || "尚未入场";
      return `<p>中洲炼蛊大会的旗帜在天庭上空展开。龙公守着宿命的正门，凤九歌把歌声压进每一道阵纹，红莲留下的时间回声则从逆流河尽头传来。你带来的完整梦境、龙宫梦种和气海盟约，终于被迫在同一张战场上同时结算。</p><p>战场进度：${stageText} · 梦境：${progression.superDreamComplete ? "完整" : "未完成"} · 龙宫：${progression.dragonPalaceInheritance ? "已取得" : "未取得"} · 气海：${progression.qihaiTruth || progression.qihaiAlliance ? "已有立场" : "未定"} · 人意：${progression.humanWillNetwork ? "已成网" : "未成网"}。</p><p class="scene-emphasis">宿命蛊不会因为一次战斗自动毁灭。你必须先进入中洲，再穿过歌道和时间后手，最后让多个阵营共同承担一次不可回头的冲击。</p>`;
    },
    choices: [
      { label: "第一战：以完整梦境夺下炼蛊大会名额", tag: "梦道入场", description: "用三层梦境的闭环绕开天庭第一层封锁，正式进入宿命战场。", next: "vol5FateBattle", condition: (s) => Boolean(s.progression?.fateWarStage === 0 && s.progression?.superDreamComplete), lockedReason: "完整超级梦境还没有完成，无法在炼蛊大会中隐藏真正的入场路径。", effect: (s) => { startFifthLate(s); s.progression.fateWarStage = 1; s.progression.fateWarRoute = "dream"; s.flags.fateWarEntry = "dream"; advanceQuest(s, "volume5_fate_war_final", 0.25); updateRelationship(s, "longgong", { affinity: -4, trust: 2, relation: "宿命战场入侵者", event: "以完整梦境进入炼蛊大会" }); return result("完整梦境把炼蛊大会的九重封锁折成一条短暂的梦路。你没有瞒过龙公，却让他必须在众目睽睽之下回应一个不属于天庭秩序的入场者。", "warn"); } },
      { label: "第一战：以正道缓冲换取大会名额", tag: "正道入场", description: "让铁家与凤九歌的短暂判断为你挡住第一轮天庭盘问。", next: "vol5FateBattle", condition: (s) => Boolean(s.progression?.fateWarStage === 0 && s.progression?.superDreamComplete && s.progression?.heavenCourtPursuit), lockedReason: "你还没有完整梦境或正道情报，无法获得炼蛊大会的合法名额。", effect: (s) => { startFifthLate(s); s.progression.fateWarStage = 1; s.progression.fateWarRoute = "orthodox"; s.flags.fateWarEntry = "orthodox"; advanceQuest(s, "volume5_fate_war_final", 0.25); updateRelationship(s, "fengjiuge", { affinity: 5, trust: 4, relation: "大会观望者", event: "以正道缓冲进入炼蛊大会" }); return result("铁家的证据和凤九歌的沉默共同替你留出一席。你知道这不是认可，只是正道第一次承认：有些人进场，不能单靠宿命安排。", "good"); } },
      { label: "第一战：以龙宫梦种伪装成异人遗产", tag: "龙宫入场", description: "把吴帅的梦道遗产带入中洲，让龙公先判断龙宫而不是你的本名。", next: "vol5FateBattle", condition: (s) => Boolean(s.progression?.fateWarStage === 0 && s.progression?.superDreamComplete && s.progression?.dragonPalaceInheritance), lockedReason: "龙宫梦种和完整梦境还没有同时落入你的手里。", effect: (s) => { startFifthLate(s); s.progression.fateWarStage = 1; s.progression.fateWarRoute = "dragon"; s.flags.fateWarEntry = "dragon"; advanceQuest(s, "volume5_fate_war_final", 0.25); updateRelationship(s, "wushuai", { affinity: 5, trust: 5, relation: "中洲梦种同行", event: "以龙宫梦种进入宿命战场" }); return result("龙宫梦种在中洲上空化作一片不属于天庭的海。龙公的目光因此先落在吴帅的梦道分身上，给你争到第一轮真正的呼吸。", "warn"); } },
      { label: "第二战：让凤九歌的歌声承认人意", tag: "歌道交锋", description: "正面穿过凤九歌的歌道封锁，或在转调中留下一个不被宿命写死的音节。", next: "vol5FateBattle", condition: (s) => Boolean(s.progression?.fateWarStage === 1 && (s.progression?.humanWillNetwork || s.progression?.qihaiAlliance || s.progression?.dragonPalaceInheritance)), lockedReason: "第一阶段已经入场，但你还没有足够的人意、异人或龙宫支援穿过歌道。", effect: (s) => { const fight = resolveBattle(s, "凤九歌·歌道封锁", 382, { exp: 106, merit: 26, materials: 4, yuan: 14 }); if (fight.tone === "good") { s.progression.fateWarStage = 2; s.flags.fengJiGeSong = true; advanceQuest(s, "volume5_fate_war_final", 0.28); updateRelationship(s, "fengjiuge", { affinity: 10, trust: 8, relation: "歌中留缝", event: "穿过凤九歌歌道封锁" }); } return result(`${fight.text} ${fight.tone === "good" ? "歌声没有停止，却在最关键的转调里留下一个不属于天庭的音节。凤九歌没有替你让路，只让这道缝隙存在了一息。" : "歌道把你的梦境和气海支援同时压回战场边缘，下一次交锋必须付出更重代价。"}`, fight.tone); } },
      { label: "第二战：沿逆流河的回声绕过歌道", tag: "宙道回声", description: "不与凤九歌正面争胜，用坚持蛊线索和红莲回声寻找另一条战场路径。", next: "vol5FateBattle", condition: (s) => Boolean(s.progression?.fateWarStage === 1 && s.progression?.persistenceGuClue), lockedReason: "逆流河还没有留下足够的坚持蛊线索，无法绕过歌道封锁。", effect: (s) => { startFifthLate(s); s.progression.fateWarStage = 2; s.flags.redLotusEcho = true; advanceQuest(s, "volume5_fate_war_final", 0.3); updateRelationship(s, "fengjiuge", { affinity: 3, trust: 3, relation: "歌道观察", event: "沿逆流河回声绕过歌道" }); modify(s, { insight: 14, will: -16, demon: 3 }); return result("你没有试图压过凤九歌的歌声，而是沿逆流河留下的回声进入歌道背面。红莲的时间痕迹在此处短暂亮起，像有人提前替你把下一道门推开。", "warn"); } },
      { label: "第三战：追查红莲留下的时间后手", tag: "红莲后手", description: "把坚持蛊线索、逆流河和宿命战场连接起来，找出能让人意进入核心的时间缝隙。", next: "vol5FateBattle", condition: (s) => Boolean(s.progression?.fateWarStage === 2 && (s.progression?.persistenceGuClue || s.flags.redLotusEcho)), lockedReason: "凤九歌阶段尚未完成，或你还没有足够的逆流河线索。", effect: (s) => { startFifthLate(s); s.progression.fateWarStage = 3; s.progression.redLotusEcho = true; s.flags.redLotusEcho = true; advanceQuest(s, "volume5_fate_war_final", 0.35); updateRelationship(s, "longgong", { affinity: -6, trust: 4, relation: "红莲后手对手", event: "追查红莲时间后手" }); modify(s, { insight: 18, will: -14, reputation: 4 }); return result("红莲没有把答案留在某一只蛊里。他把时间缝隙藏进一代代不肯接受安排的选择，逆流河的水声因此成为宿命核心第一次出现的裂响。", "good"); } },
      { label: "第三战：让气海异人牵制天庭外阵", tag: "异人战场", description: "以气海老祖的联盟或真身判断，调动异人洞天承担外围天庭压力。", next: "vol5FateBattle", condition: (s) => Boolean(s.progression?.fateWarStage === 2 && (s.progression?.qihaiAlliance || s.progression?.qihaiTruth)), lockedReason: "气海老祖还没有把异人支援交给你，无法牵制天庭外阵。", effect: (s) => { startFifthLate(s); s.progression.fateWarStage = 3; s.progression.redLotusEcho = true; s.flags.redLotusEcho = true; s.flags.qihaiBattleSupport = true; advanceQuest(s, "volume5_fate_war_final", 0.35); updateRelationship(s, "qihai_ancestor", { affinity: 8, trust: 8, relation: "宿命战场异人支援", event: "以气海异人牵制天庭外阵" }); updateRelationship(s, "longgong", { affinity: -5, trust: 3, relation: "异人战场对手", event: "气海异人进入宿命战场" }); modify(s, { will: -16, reputation: 8, insight: 10 }); return result("气海洞天的第一口气越过中洲外阵。异人没有替你冲向宿命核心，却把天庭外围的每一处缝隙撑开，让众生的选择第一次能够真正抵达战场深处。", "good"); } },
      { label: "最终冲击：让五域人意撞碎宿命蛊", tag: "五域人意", description: "以完整梦境、龙宫、气海和人意网络共同承受宿命反噬，推动五域界壁消散。", next: "vol5FateBattle", condition: (s) => Boolean(s.progression?.fateWarStage === 3 && s.progression?.superDreamComplete && s.progression?.dragonPalaceInheritance && s.progression?.humanWillNetwork && (s.progression?.qihaiTruth || s.progression?.qihaiAlliance)), lockedReason: "宿命核心前的四条支援线还没有同时成立：完整梦境、龙宫、气海和五域人意缺一不可。", effect: (s) => resolveFateWar(s, "humanWill", "天庭宿命核心", 410, "五域人意没有变成一柄属于某个人的刀，而是让无数选择同时撞向宿命蛊。") },
      { label: "最终冲击：让吴帅牺牲龙宫梦道核心", tag: "龙宫牺牲", description: "以吴帅保留的独立分身和龙宫梦道核心撕开宿命正门，代价是龙宫遗产永久损耗。", next: "vol5FateBattle", condition: (s) => Boolean(s.progression?.fateWarStage === 3 && s.progression?.superDreamComplete && s.progression?.dragonPalaceInheritance && s.progression?.wuShuaiAwakened), lockedReason: "吴帅分身或龙宫梦道遗产还没有准备好承担宿命正门的反噬。", effect: (s) => resolveFateWar(s, "dragonSacrifice", "宿命正门·龙宫梦道", 426, "吴帅把龙宫梦道核心推入宿命正门，自己则保留一枚不肯消失的分身。") },
      { label: "最终冲击：让气海老祖以异人真身下注", tag: "气海下注", description: "以气海真身判断和异人盟约为筹码，让气海老祖承担一次无法撤回的公开选择。", next: "vol5FateBattle", condition: (s) => Boolean(s.progression?.fateWarStage === 3 && s.progression?.superDreamComplete && (s.progression?.qihaiTruth || s.progression?.qihaiAlliance)), lockedReason: "气海线还没有形成真身判断或异人盟约，无法让气海老祖公开下注。", effect: (s) => resolveFateWar(s, "qihaiAlliance", "宿命核心·气海异人真身", 398, "气海老祖把所有异人的愿望同时放回战场，让宿命蛊第一次面对不愿被统一解释的众生。") }
    ]
  },
  vol6QiTide: {
    chapter: "第六卷·气潮初起",
    location: "五域两天·气潮前线",
    meta: "卷六入口 · 宿命崩毁后的第一口气",
    title: "旧界壁碎了，先涌进来的是气潮",
    intro: (s) => {
      startSixthVolume(s);
      const progression = ensureProgression(s);
      const routeText = { humanWill: "护住众生", qiFruit: "采气炼果", supremeAperture: "以仙窍承潮", qihai: "异人引潮" }[progression.qiTideRoute] || "尚未选择";
      return `<p>宿命蛊毁灭后，五域没有立刻迎来自由。界壁消散的缺口先被两天元气灌满，气潮像一场没有潮汐规律的天灾，卷走洞天、城池和来不及改名的凡人。</p><p>气潮路线：${routeText} · 气功果：${progression.qiGongFruitCount} 枚 · 承受代价：${progression.qiTideDamage}。</p><p class="scene-emphasis">第六卷的第一步不是提高修为，而是决定谁有资格穿过这场气潮，谁会把气潮变成下一场尊者战争的燃料。</p>`;
    },
    choices: [
      { label: "迎着气潮护住五域凡人", tag: "人道", description: "牺牲一部分仙窍稳定，换取乐土遗志与人意网络的延续。", next: "vol6CrazyDemon", condition: (s) => s.progression?.qiTideStage === 0, effect: (s) => { startSixthVolume(s); const progression = ensureProgression(s); progression.qiTideStage = 1; progression.qiTideRoute = "humanWill"; progression.qiTideDamage += 18; progression.paradiseHumanity = true; s.flags.paradiseHumanity = true; advanceQuest(s, "volume6_crazy_demon", 0.28); updateRelationship(s, "paradise_earth", { affinity: 12, trust: 8, relation: "气潮中的人道同行", event: "护住气潮中的凡人" }); modify(s, { health: -16, will: 14, reputation: 12, stability: -16 }); return result("你没有把气潮当作可以绕开的地图障碍。仙窍承受第一轮冲击时，数座凡人城池沿着你留下的气口活了下来。乐土遗志没有现身，只把一条更宽的人道缝隙留给后来者。", "good"); } },
      { label: "摘取气功果，记录气潮的脉络", tag: "气道", description: "用洞察和气血换取一枚气功果，之后可用它试探疯魔窟外层。", next: "vol6CrazyDemon", condition: (s) => Boolean(s.progression?.qiTideStage === 0 && (s.stats.insight >= 60 || s.stats.rank >= 7)), effect: (s) => { startSixthVolume(s); const progression = ensureProgression(s); progression.qiTideStage = 1; progression.qiTideRoute = "qiFruit"; progression.qiGongFruitCount += 1; progression.qiTideDamage += 10; progression.milestones.push("第六卷入口·气功果入手"); s.inventory.materials += 2; advanceQuest(s, "volume6_crazy_demon", 0.28); updateRelationship(s, "limitless_demon", { affinity: 6, trust: 5, relation: "气潮推演线索", event: "摘取气功果" }); modify(s, { health: -10, will: -12, insight: 16, stability: -8 }); return result("你没有让气潮替自己命名。你从两道乱流交汇处摘下一枚气功果，果核里记录着一条通往疯魔窟外层的短暂脉络。", "warn"); } },
      { label: "以至尊仙窍承受第一轮气潮", tag: "至尊仙窍", description: "把界壁崩毁的压力引入仙窍，获得一条直达疯魔窟的安全窗口。", next: "vol6CrazyDemon", condition: (s) => Boolean(s.progression?.qiTideStage === 0 && s.progression?.supremeImmortalBody), effect: (s) => { startSixthVolume(s); const progression = ensureProgression(s); progression.qiTideStage = 1; progression.qiTideRoute = "supremeAperture"; progression.qiTideDamage += 24; advanceQuest(s, "volume6_crazy_demon", 0.32); updateRelationship(s, "star_constellation", { affinity: -4, trust: 3, relation: "天庭观测对象", event: "以至尊仙窍承受气潮" }); modify(s, { health: -20, will: -8, insight: 12, stability: -22 }); return result("至尊仙窍像一张被强行撑开的网。气潮从你的仙窍边缘擦过，留下无法立刻修补的裂纹，却也让你看见了疯魔窟在天地尽头的影子。", "bad"); } },
      { label: "让气海异人牵引气潮，先救洞天", tag: "异人", description: "用气海盟约换取异人洞天的撤离路线，让异人不必成为气潮的第一批祭品。", next: "vol6CrazyDemon", condition: (s) => Boolean(s.progression?.qiTideStage === 0 && (s.progression?.qihaiAlliance || s.progression?.humanWillNetwork)), effect: (s) => { startSixthVolume(s); const progression = ensureProgression(s); progression.qiTideStage = 1; progression.qiTideRoute = "qihai"; progression.qiTideDamage += 12; progression.paradiseHumanity = true; s.flags.paradiseHumanity = true; advanceQuest(s, "volume6_crazy_demon", 0.3); updateRelationship(s, "paradise_earth", { affinity: 8, trust: 9, relation: "异人撤离同盟", event: "以气海盟约牵引气潮" }); updateRelationship(s, "qihai_ancestor", { affinity: 6, trust: 5, relation: "气潮撤离同盟", event: "异人洞天撤离气潮" }); modify(s, { health: -12, will: 10, reputation: 8, insight: 8, stability: -12 }); return result("气海洞天先吐出一口气，把异人从气潮的正面推开。你没有因此获得更多力量，只获得了一张写着撤离路线的薄纸，以及异人愿意再次回头的理由。", "good"); } }
    ]
  },
  vol6CrazyDemon: {
    chapter: "第六卷·疯魔窟",
    location: "疯魔窟·外层裂谷",
    meta: "气潮之后 · 深层坐标争夺",
    title: "疯魔窟不欢迎答案",
    intro: (s) => {
      startSixthVolume(s);
      const progression = ensureProgression(s);
      const stageText = ["尚未穿过外层", "已取得外层坐标", "已取得深层坐标"][progression.crazyDemonStage] || "尚未穿过外层";
      return `<p>疯魔窟没有门，只有被无数次推演撞出来的裂谷。每一道裂谷都像一个没有完成的答案，气潮从缝隙中灌入，又把闯入者的记忆推回更早的选择。</p><p>当前进度：${stageText} · 路线：${progression.crazyDemonRoute || "未定"} · 气功果：${progression.qiGongFruitCount} 枚。</p><p class="scene-emphasis">这里的代价不是修为变少，而是你必须决定：尊者留下的推演由谁继续，谁来承担它逼近真相时的反噬。</p>`;
    },
    choices: [
      { label: "用气功果撞开疯魔窟外层", tag: "气道试探", description: "消耗一枚气功果，承受推演反噬，取得进入深层的第一张坐标。", next: "vol6CrazyDemon", condition: (s) => Boolean(s.progression?.crazyDemonStage === 0 && s.progression?.qiGongFruitCount > 0), effect: (s) => { const progression = ensureProgression(s); progression.qiGongFruitCount -= 1; const fight = resolveBattle(s, "疯魔窟外层推演", 438, { exp: 88, merit: 24, materials: 3, yuan: 10 }); if (fight.tone === "good") { progression.crazyDemonStage = 1; progression.crazyDemonRoute = "qiFruit"; advanceQuest(s, "volume6_crazy_demon", 0.35); updateRelationship(s, "limitless_demon", { affinity: 8, trust: 7, relation: "疯魔窟外层试探", event: "用气功果撞开外层" }); } return result(`${fight.text} ${fight.tone === "good" ? "气功果在裂谷中碎开，果核映出一张只存在三息的坐标图。" : "果核被推演吞掉，裂谷没有因此变得更浅。"}`, fight.tone); } },
      { label: "救出被疯魔意困住的异人", tag: "救援", description: "把气潮中保留下来的撤离路线带入裂谷，先让名字而不是推演通过。", next: "vol6CrazyDemon", condition: (s) => Boolean(s.progression?.crazyDemonStage === 0 && (s.progression?.paradiseHumanity || s.progression?.humanWillNetwork)), effect: (s) => { const progression = ensureProgression(s); const fight = resolveBattle(s, "疯魔意·异人囚笼", 426, { exp: 82, merit: 28, materials: 2, yuan: 8 }); if (fight.tone === "good") { progression.crazyDemonStage = 1; progression.crazyDemonRoute = "humanity"; progression.paradiseHumanity = true; advanceQuest(s, "volume6_crazy_demon", 0.36); updateRelationship(s, "paradise_earth", { affinity: 10, trust: 8, relation: "疯魔窟救援同路", event: "救出疯魔意中的异人" }); } return result(`${fight.text} ${fight.tone === "good" ? "异人的名字没有被疯魔意抹平，裂谷深处因此亮起一条不属于任何尊者的路。" : "救援路线被推演截断，仍有名字困在裂谷另一端。"}`, fight.tone); } },
      { label: "以长生天气运换取疯魔窟坐标", tag: "气运交易", description: "让巨阳的气运替你压住第一层疯魔意，换取一枚不完整的深层坐标。", next: "vol6CrazyDemon", condition: (s) => Boolean(s.progression?.crazyDemonStage === 0 && (s.stats.reputation >= 15 || s.progression?.qiTideRoute === "supremeAperture")), effect: (s) => { const progression = ensureProgression(s); progression.crazyDemonStage = 1; progression.crazyDemonRoute = "giantSun"; progression.giantSunPressure += 1; advanceQuest(s, "volume6_crazy_demon", 0.35); updateRelationship(s, "juyang_immortal", { affinity: 8, trust: 6, relation: "长生天气运交易", event: "以气运交换疯魔窟坐标" }); modify(s, { will: -14, reputation: 5, insight: 8, stability: -10 }); return result("长生天的气运像一只压住裂谷的手。它没有替你走进疯魔窟，只把坐标的第一半交给你，另一半藏在巨阳仙尊没有说出口的条件里。", "warn"); } },
      { label: "用元石和蛊材买下残缺坐标", tag: "交易", description: "不替任何尊者下注，直接用资源把进入外层的机会买下来。", next: "vol6CrazyDemon", condition: (s) => Boolean(s.progression?.crazyDemonStage === 0 && s.inventory.yuan >= 12 && s.inventory.materials >= 2), effect: (s) => { const progression = ensureProgression(s); s.inventory.yuan -= 12; s.inventory.materials -= 2; progression.crazyDemonStage = 1; progression.crazyDemonRoute = "trade"; advanceQuest(s, "volume6_crazy_demon", 0.32); modify(s, { insight: 8, reputation: -3, will: 4 }); return result("你从一名不肯留下姓名的仙人手里买到残缺坐标。它不保证安全，却至少没有把你的下一步交给某位尊者的好恶。", "good"); } },
      { label: "退回气潮边缘，补齐一枚残缺气功果", tag: "补给", description: "消耗元石换取气潮样本，为下一次进入疯魔窟准备代价。", next: "vol6CrazyDemon", condition: (s) => Boolean(s.progression?.crazyDemonStage === 0 && s.inventory.yuan >= 8), effect: (s) => { const progression = ensureProgression(s); s.inventory.yuan -= 8; progression.qiGongFruitCount += 1; modify(s, { health: -6, insight: 5, will: -4 }); return result("你退回气潮边缘，没有得到新的答案，却从一片被风压碎的果壳中收集到一枚残缺气功果。疯魔窟仍在原地等你。", "warn"); } },
      { label: "以无极推演打开疯魔窟深层坐标", tag: "无极残响", description: "需要先取得外层坐标，再以足够洞察承受无极推演的反噬。", next: "vol6VenerableRevival", condition: (s) => Boolean(s.progression?.crazyDemonStage === 1 && s.stats.insight >= 80), effect: (s) => { const progression = ensureProgression(s); progression.crazyDemonStage = 2; progression.crazyDemonRoute = "limitless"; progression.crazyDemonMap = true; progression.limitlessEcho = true; addVenerableSupport(s, "limitless_demon"); advanceQuest(s, "volume6_crazy_demon", 0.65); updateRelationship(s, "limitless_demon", { affinity: 12, trust: 10, relation: "无极推演继承者", event: "打开疯魔窟深层坐标" }); modify(s, { insight: 22, will: -18, stability: -16 }); return result("你沿着外层坐标把自己的推演嵌进疯魔窟。无极的残响没有告诉你答案，只把深层坐标推到眼前，并允许你带着一道未闭合的裂缝离开。", "bad"); } },
      { label: "以气功果压住深层疯魔意", tag: "深层强闯", description: "消耗一枚气功果，正面冲过深层入口，失败会留下持续反噬。", next: "vol6VenerableRevival", condition: (s) => Boolean(s.progression?.crazyDemonStage === 1 && s.progression?.qiGongFruitCount > 0), effect: (s) => { const progression = ensureProgression(s); progression.qiGongFruitCount -= 1; const fight = resolveBattle(s, "疯魔窟深层疯魔意", 486, { exp: 102, merit: 32, materials: 4, yuan: 14 }); if (fight.tone === "good") { progression.crazyDemonStage = 2; progression.crazyDemonRoute = "qiFruit"; progression.crazyDemonMap = true; addVenerableSupport(s, "limitless_demon"); advanceQuest(s, "volume6_crazy_demon", 0.68); updateRelationship(s, "limitless_demon", { affinity: 8, trust: 8, relation: "疯魔窟深层闯入者", event: "强闯疯魔窟深层" }); } return result(`${fight.text} ${fight.tone === "good" ? "深层的坐标被你带出一角，尊者复活的旧阵眼也因此暴露在气潮里。" : "气功果被深层疯魔意咬碎，你只能从外层裂谷重新整理坐标。"}`, fight.tone); } },
      { label: "用长生天条件换取深层坐标", tag: "北原气运", description: "已经和长生天建立联系后，可把一部分疯魔窟风险转交给巨阳的气运。", next: "vol6VenerableRevival", condition: (s) => Boolean(s.progression?.crazyDemonStage === 1 && ((s.progression?.giantSunPressure || 0) > 0 || s.progression?.crazyDemonRoute === "giantSun")), effect: (s) => { const progression = ensureProgression(s); progression.crazyDemonStage = 2; progression.crazyDemonRoute = "giantSun"; progression.crazyDemonMap = true; addVenerableSupport(s, "juyang_immortal"); advanceQuest(s, "volume6_crazy_demon", 0.65); updateRelationship(s, "juyang_immortal", { affinity: 10, trust: 8, relation: "疯魔窟坐标共谋", event: "以长生天气运取得深层坐标" }); modify(s, { will: -20, reputation: 6, insight: 10, stability: -12 }); return result("巨阳仙尊没有替你承担疯魔窟，只让长生天的气运把最危险的一段推演挪开。深层坐标落入手中时，你知道这笔账迟早要在三尊战场上结算。", "warn"); } },
      { label: "用资源买下深层坐标，拒绝替尊者下注", tag: "独行交易", description: "消耗更多元石和蛊材，保留自己的战场主动权。", next: "vol6VenerableRevival", condition: (s) => Boolean(s.progression?.crazyDemonStage === 1 && s.inventory.yuan >= 18 && s.inventory.materials >= 2), effect: (s) => { const progression = ensureProgression(s); s.inventory.yuan -= 18; s.inventory.materials -= 2; progression.crazyDemonStage = 2; progression.crazyDemonRoute = "trade"; progression.crazyDemonMap = true; advanceQuest(s, "volume6_crazy_demon", 0.62); modify(s, { insight: 12, reputation: -6, will: 8, stability: -8 }); return result("你用资源买下深层坐标，没有把自己的名字写进任何尊者的遗产账。疯魔窟的代价仍在身上，但下一步至少属于你自己。", "good"); } }
    ]
  },
  vol6VenerableRevival: {
    chapter: "第六卷·尊者复活",
    location: "疯魔窟·尊者旧阵眼",
    meta: "复活条件 · 三尊底牌",
    title: "尊者留下的不是遗产，而是必须有人承担的条件",
    intro: (s) => {
      startSixthVolume(s);
      const progression = ensureProgression(s);
      const stageText = ["尚未下注", "已有一位尊者得到支援", "复活条件已经汇入三尊战场"][progression.venerableRevivalStage] || "尚未下注";
      const supports = progression.venerableRevivalSupport.length ? progression.venerableRevivalSupport.map((id) => NPC_CATALOG[id]?.name || id).join("、") : "暂无";
      return `<p>疯魔窟深层不是一座陵墓。旧阵眼正在气潮里重新运转，星宿的推演、巨阳的气运、无极的求真和乐土的人道遗志都在这里留下了互相冲突的复活条件。</p><p>复活进度：${stageText} · 已接入：${supports}。</p><p class="scene-emphasis">你不能让所有尊者同时复活，也不能替他们直接决定未来。你只能选择先把哪一种条件送进三尊战场。</p>`;
    },
    choices: [
      { label: "护住无极推演的最后阵眼", tag: "求真", description: "以疯魔窟深层坐标为凭，保住无极留下的未完成推演。", next: "vol6VenerableRevival", condition: (s) => Boolean(s.progression?.venerableRevivalStage === 0 && s.progression?.crazyDemonMap && (s.progression?.limitlessEcho || s.stats.insight >= 90)), effect: (s) => { const progression = ensureProgression(s); progression.venerableRevivalStage = 1; progression.venerableRevivalRoute = "limitless"; progression.limitlessEcho = true; addVenerableSupport(s, "limitless_demon"); advanceQuest(s, "volume6_three_venerables", 0.18); updateRelationship(s, "limitless_demon", { affinity: 12, trust: 8, relation: "复活阵眼守护", event: "护住无极推演阵眼" }); modify(s, { insight: 16, will: -12, stability: -14 }); return result("你没有把无极的阵眼交给任何一位尊者。推演裂缝在气潮中继续增长，疯魔窟因此暂时没有被谁封成一条唯一的答案。", "bad"); } },
      { label: "让星宿的天庭推演先行复苏", tag: "天庭秩序", description: "用天庭情报或正道声望换取一处可控的复活窗口。", next: "vol6VenerableRevival", condition: (s) => Boolean(s.progression?.venerableRevivalStage === 0 && (s.progression?.heavenCourtPursuit || s.stats.reputation >= 32)), effect: (s) => { const progression = ensureProgression(s); progression.venerableRevivalStage = 1; progression.venerableRevivalRoute = "starConstellation"; progression.starConstellationPressure += 1; addVenerableSupport(s, "star_constellation"); advanceQuest(s, "volume6_three_venerables", 0.18); updateRelationship(s, "star_constellation", { affinity: 8, trust: 7, relation: "天庭复活窗口", event: "让星宿推演先行复苏" }); modify(s, { insight: 14, reputation: 8, will: -10, stability: -8 }); return result("你把天庭的推演送进旧阵眼。星光没有立刻照亮五域，只在气潮最混乱的地方划出一条秩序边界，提醒所有人：星宿已经重新看见了战场。", "warn"); } },
      { label: "与巨阳交换北原气运的复活窗口", tag: "气运", description: "把疯魔窟的一部分风险交给长生天，换取巨阳的气运下注。", next: "vol6VenerableRevival", condition: (s) => Boolean(s.progression?.venerableRevivalStage === 0 && ((s.progression?.giantSunPressure || 0) > 0 || s.progression?.crazyDemonRoute === "giantSun")), effect: (s) => { const progression = ensureProgression(s); progression.venerableRevivalStage = 1; progression.venerableRevivalRoute = "giantSun"; progression.giantSunPressure += 1; addVenerableSupport(s, "juyang_immortal"); advanceQuest(s, "volume6_three_venerables", 0.18); updateRelationship(s, "juyang_immortal", { affinity: 10, trust: 8, relation: "复活窗口交易", event: "交换北原气运复活窗口" }); modify(s, { will: -16, reputation: 6, insight: 8, stability: -10 }); return result("北原气运涌入旧阵眼，像一轮不肯坠落的太阳。巨阳的复活条件因此获得位置，而你也看见他把下一场下注的筹码藏在了人群之外。", "warn"); } },
      { label: "让乐土遗志照看气潮中的异人", tag: "人道遗志", description: "以救援和异人盟约守住复活阵眼旁的凡人、异人和小型洞天。", next: "vol6VenerableRevival", condition: (s) => Boolean(s.progression?.venerableRevivalStage === 0 && (s.progression?.paradiseHumanity || s.progression?.humanWillNetwork)), effect: (s) => { const progression = ensureProgression(s); progression.venerableRevivalStage = 1; progression.venerableRevivalRoute = "paradiseEarth"; progression.paradiseHumanity = true; addVenerableSupport(s, "paradise_earth"); advanceQuest(s, "volume6_three_venerables", 0.18); updateRelationship(s, "paradise_earth", { affinity: 12, trust: 9, relation: "复活阵眼人道护持", event: "让乐土遗志照看异人" }); modify(s, { will: 16, reputation: 10, insight: 6, stability: -12 }); return result("乐土遗志没有让任何尊者提前醒来。它先让阵眼旁的异人和凡人活下来，旧阵因此多了一种不以尊者为中心的呼吸。", "good"); } },
      { label: "把三尊的复活条件摊开，带入下一场战局", tag: "暂不站队", description: "先不替任何一尊完成复活，把彼此冲突的条件保留到三尊战场。", next: "vol6ThreeVenerables", condition: (s) => Boolean(s.progression?.venerableRevivalStage === 1), effect: (s) => { const progression = ensureProgression(s); progression.venerableRevivalStage = 2; progression.threeVenerablesStage = 0; advanceQuest(s, "volume6_three_venerables", 0.42); modify(s, { insight: 10, will: 6 }); return result("你把复活条件一一摊开，没有替任何一尊盖下印章。三尊的名字因此同时出现在同一张战场地图上，下一步将不再只是遗产争夺。", "good"); } },
      { label: "把人道盟约压进复活阵眼", tag: "大爱盟", description: "让异人和凡人的存续成为三尊都必须回应的条件。", next: "vol6ThreeVenerables", condition: (s) => Boolean(s.progression?.venerableRevivalStage === 1 && (s.progression?.humanWillNetwork || s.progression?.paradiseHumanity)), effect: (s) => { const progression = ensureProgression(s); progression.venerableRevivalStage = 2; progression.threeVenerablesStage = 0; progression.paradiseHumanity = true; advanceQuest(s, "volume6_three_venerables", 0.48); updateRelationship(s, "paradise_earth", { affinity: 10, trust: 8, relation: "三尊战场人道筹码", event: "把人道盟约压入复活阵眼" }); modify(s, { will: 12, reputation: 10, insight: 6, stability: -10 }); return result("你没有替尊者选择盟友，而是把众生的存续本身放进复活条件。三尊都可以忽略一名敌人，却不能轻易忽略一片正在呼吸的人。", "good"); } },
      { label: "拒绝替任何尊者承担复活代价", tag: "独立判断", description: "带着条件和疑问离开阵眼，把主动权留给三尊战场。", next: "vol6ThreeVenerables", condition: (s) => Boolean(s.progression?.venerableRevivalStage === 1), effect: (s) => { const progression = ensureProgression(s); progression.venerableRevivalStage = 2; progression.threeVenerablesStage = 0; progression.venerableRevivalRoute = "uncommitted"; advanceQuest(s, "volume6_three_venerables", 0.4); modify(s, { will: 18, insight: 8, reputation: -4 }); return result("你从旧阵眼里带走了全部条件，却没有替任何一尊点燃复活的最后一寸火。疯魔窟没有挽留，仿佛它知道真正的战场还在外面。", "warn"); } }
    ]
  },
  vol6ThreeVenerables: {
    chapter: "第六卷·三尊战场",
    location: "五域交界·三尊战场",
    meta: "原文收录终点前 · 三尊动态关系",
    title: "方源、巨阳与星宿，谁先把未知写成自己的名字",
    intro: (s) => {
      startSixthVolume(s);
      const progression = ensureProgression(s);
      const stageText = ["三尊尚在试探", "战场主动权已交锋", "原文收录节点已记录"][progression.threeVenerablesStage] || "三尊尚在试探";
      const supportText = progression.venerableRevivalSupport.length ? progression.venerableRevivalSupport.map((id) => NPC_CATALOG[id]?.name || id).join("、") : "暂无";
      return `<p>五域交界处，气潮把战场切成数层。星宿的推演试图恢复天庭秩序，巨阳的气运从北原压来，而方源没有替任何一方把未知变成承诺。疯魔窟深处的无极残响和乐土遗志，也在等待一次不属于旧尊者的落子。</p><p>战场进度：${stageText} · 尊者支援：${supportText} · 当前倾向：${progression.threeVenerablesRoute || "未定"}。</p><p class="scene-emphasis">这里不会生成“谁赢了”的伪结局。你要做的是把选择保存成当前原文收录终点的战场条件。</p>`;
    },
    choices: [
      { label: "先让星宿与巨阳互相试探", tag: "战场平衡", description: "不急着替任何一方决战，观察两种旧秩序如何争夺气潮。", next: "vol6ThreeVenerables", condition: (s) => Boolean(s.progression?.threeVenerablesStage === 0), effect: (s) => { const progression = ensureProgression(s); progression.threeVenerablesStage = 1; progression.threeVenerablesRoute = "balance"; updateRelationship(s, "star_constellation", { affinity: -3, trust: 4, relation: "三尊战场试探", event: "观察星宿与巨阳交锋" }); updateRelationship(s, "juyang_immortal", { affinity: 4, trust: 4, relation: "三尊战场试探", event: "观察星宿与巨阳交锋" }); modify(s, { insight: 14, will: -8, reputation: 4 }); return result("星光与气运在五域上空第一次正面相撞。你没有抢先出手，却看清了两位尊者都在寻找同一个缺口：方源留下的未知。", "warn"); } },
      { label: "把大爱盟推入三尊战场", tag: "人意先手", description: "让凡人、异人和不愿被旧秩序代言的人先占住战场边缘。", next: "vol6ThreeVenerables", condition: (s) => Boolean(s.progression?.threeVenerablesStage === 0 && (s.progression?.humanWillNetwork || s.progression?.paradiseHumanity)), effect: (s) => { const progression = ensureProgression(s); progression.threeVenerablesStage = 1; progression.threeVenerablesRoute = "humanWill"; progression.paradiseHumanity = true; updateRelationship(s, "paradise_earth", { affinity: 12, trust: 10, relation: "三尊战场人意先手", event: "大爱盟进入三尊战场" }); updateRelationship(s, "star_constellation", { affinity: -6, trust: 3, relation: "人意变量", event: "大爱盟进入三尊战场" }); modify(s, { will: 18, reputation: 12, insight: 8, health: -10 }); return result("大爱盟没有冲向尊者本体，而是先占住每一条气潮撤离线。三尊交锋时，战场上第一次出现不属于任何一尊者的共同利益。", "good"); } },
      { label: "用疯魔窟推演换取三息主动权", tag: "无极裂缝", description: "把无极的未完成推演推到战场中心，迫使三尊同时回应未知。", next: "vol6ThreeVenerables", condition: (s) => Boolean(s.progression?.threeVenerablesStage === 0 && (s.progression?.limitlessEcho || s.progression?.crazyDemonMap)), effect: (s) => { const progression = ensureProgression(s); progression.threeVenerablesStage = 1; progression.threeVenerablesRoute = "limitless"; progression.limitlessEcho = true; updateRelationship(s, "limitless_demon", { affinity: 12, trust: 10, relation: "三尊战场推演裂缝", event: "以无极推演换主动权" }); modify(s, { insight: 20, will: -16, stability: -18 }); return result("疯魔窟的裂缝落在三尊之间。它没有帮助你击败任何人，却让星宿的推演、巨阳的气运和方源的计算同时出现了一个无法提前填平的空白。", "bad"); } },
      { label: "让方源保留最后一手", tag: "方源路线", description: "暂不替三尊宣布胜负，把当前局面作为原文收录终点保存下来。", next: "vol6ThreeVenerables", condition: (s) => Boolean(s.progression?.threeVenerablesStage === 0), effect: (s) => { const progression = ensureProgression(s); progression.threeVenerablesStage = 1; progression.threeVenerablesRoute = "personal"; modify(s, { insight: 12, will: 10, reputation: 2 }); return result("你把最后一手藏在没有人能完全看懂的地方。三尊战场继续运转，而方源、巨阳与星宿的下一次正面交锋被保留为未完结的悬念。", "warn"); } },
      { label: "以五域人意牵制星宿，逼巨阳先出手", tag: "原文节点·人意", description: "保存一条人意先手路线，让星宿的推演和巨阳的气运同时失去绝对主动权。", next: "vol6ThreeVenerables", condition: (s) => Boolean(s.progression?.threeVenerablesStage === 1 && (s.progression?.humanWillNetwork || s.progression?.paradiseHumanity)), effect: (s) => finishSixthVolume(s, "humanWill") },
      { label: "让巨阳以气运压住星宿的第一轮推演", tag: "原文节点·气运", description: "把长生天的下注记录为三尊战场条件，不替巨阳写下最终胜负。", next: "vol6ThreeVenerables", condition: (s) => Boolean(s.progression?.threeVenerablesStage === 1 && ((s.progression?.giantSunPressure || 0) > 0 || s.progression?.threeVenerablesRoute === "giantSun")), effect: (s) => finishSixthVolume(s, "giantSun") },
      { label: "让无极裂缝继续逼问三尊", tag: "原文节点·求真", description: "保留疯魔窟的未知，让三尊战场进入无法提前收束的状态。", next: "vol6ThreeVenerables", condition: (s) => Boolean(s.progression?.threeVenerablesStage === 1 && (s.progression?.limitlessEcho || s.progression?.threeVenerablesRoute === "limitless")), effect: (s) => finishSixthVolume(s, "limitless") },
      { label: "记录三尊战场，不替后续胜负落笔", tag: "原文收录终点", description: "以当前局势写入第六卷版本检查点，后续内容等待新的剧情包。", next: "vol6ThreeVenerables", condition: (s) => Boolean(s.progression?.threeVenerablesStage === 1), effect: (s) => finishSixthVolume(s, "balanced") }
    ]
  },
  opening: {
    chapter: "第一幕 · 青茅山",
    location: "古月山寨",
    meta: "雨夜 · 开窍大典前一夜",
    title: "雨落青茅山",
    intro: (s) => `<p>雨线沿着古月山寨的飞檐落下。你站在窗边，听见山风穿过矛竹，像有人在黑暗里翻动一册没有写完的命书。</p><p>明日便是开窍大典。对别人而言，这是入门；对你而言，却像一扇只开一次的门。<span class="scene-emphasis">名号、资质、第一只蛊虫，都会让未来拐向不同的山脊。</span></p><p>你的手边只有一枚残玉指环。它在雨声最密的时候，轻轻震了一下。</p>`,
    choices: [
      { label: "留在屋中观雨，默记山寨布局", tag: "洞察", description: "稳住心志，先把古月山寨当作一座可供研究的牢笼。", next: "awakening", effect: (s) => { s.flags.opened = true; advanceQuest(s, "fangyuan_first_advantage"); modify(s, { insight: 3, will: 6 }); gainExp(s, 12); return result("你没有急着证明自己。雨声替你记下了三处巡逻空隙，也让心志变得更稳。", "good"); } },
      { label: "趁雨潜入祭台，查看残玉的共鸣", tag: "险招", description: "可能提前触碰山寨旧痕，也可能让某些人开始留意你。", next: "awakening", effect: (s) => { s.flags.opened = true; startQuest(s, "fangyuan_iron_trace"); updateRelationship(s, "tie_ruonan", { affinity: -5, event: "祭台留下残玉气息" }); s.flags.hiddenRoute = true; modify(s, { insight: 5, will: -5, demon: 2, luck: 2, stability: -5 }); gainExp(s, 18); return result("祭台下藏着一缕未散的月华。你没有取走它，只在残玉上留下了自己的气息。", "warn"); } },
      { label: "敲响隔壁的门，与同批少年结盟", tag: "人道", description: "先拿到一份人情，也许日后会有人愿意替你守住后背。", next: "awakening", effect: (s) => { s.flags.opened = true; advanceQuest(s, "fangyuan_first_advantage"); updateRelationship(s, "guyue_fangzheng", { affinity: 12, trust: 9, relation: "同窗", event: "雨夜结盟" }); s.flags.clanBond = true; modify(s, { reputation: 5, will: 12, luck: 1 }); gainExp(s, 15); return result("你把一盏热茶分成三杯。少年们记住了你的名字，至少在明日之前，你不再是独自一人。", "good"); } }
    ]
  },
  awakening: {
    chapter: "第二幕 · 地下灵泉",
    location: "古月山寨·灵泉洞",
    meta: "开窍大典 · 希望蛊入体",
    title: "开窍大典",
    intro: () => `<p>地下溶洞比传闻更深。灵泉在黑暗中泛着冷蓝的光，河岸的月兰花像一片没有星星的夜空。</p><p>负责主持大典的家老只说了一句：“向前走，直到你的空窍回答你。”</p><p>希望蛊化作光点，围在每个人身边。真正的差别不在光有多少，而在你是否愿意让它进入自己的命里。</p>`,
    choices: [
      { label: "向灵泉深处再走三步", tag: "乙等", description: "主动承受元气压力，扩大空窍容量。", next: "firstGu", effect: (s) => { s.flags.awakened = true; s.aperture.grade = "乙等"; s.aperture.capacity = 58; s.aperture.essence = 58; s.stats.maxPrimeval = 72; s.stats.primeval = 64; modify(s, { insight: 2, will: -7 }); gainExp(s, 26, "cultivation"); return result("灵泉的压力像山一样压来。你咬住牙，空窍光膜向外撑开，最终停在了乙等的边缘。", "good"); } },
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
    intro: (s) => `<p>花酒遗洞的地图在月纹石板上展开，分出三条路：<span class="scene-emphasis">青茅秘窟</span>通向残月福地，<span class="scene-emphasis">三王遗迹</span>藏着第二空窍的传闻，<span class="scene-emphasis">黑火门影</span>则把人引向不属于青茅山的阴影。${isMetaUnlocked("bloodShadowDungeon") ? "地图边缘还浮出一处被死亡遗产唤醒的血影古战场。" : ""}</p><p>当前已完成副本：${s.dungeonClears.length} / ${availableDungeonCount(s)}。你可以反复查看系统面板，但真正的机缘只会在选择中留下印记。</p>`,
    choices: [
      { label: "进入青茅秘窟，寻找残月福地", tag: "自由探索", description: "月华从秘窟深处传来，像有一方未曾见过的天地正在等待你的脚步。", next: "midgame", effect: (s) => { clearDungeon(s, "blueCave"); ensureProgression(s).legacySandbox = true; s.flags.foundBlessedLand = true; s.blessedLand = s.blessedLand || { name: "残月福地", stability: 42, spirit: 28, resources: 12, contract: false }; grantGear(s, "landBell"); modify(s, { insight: 5, reputation: 4, will: -7 }); gainExp(s, 60); return result("秘窟深处不是宝库，而是一块尚未稳定的福地碎片。你取走坐标与听泉铃，身后的月华随即沉入黑暗。", "good"); } },
      { label: "以二转之力探入三王遗迹", tag: "自由探索", description: "石傀守在遗迹深处，只有足够的修为或洞察才能看清它留下的路。", next: "midgame", condition: (s) => s.stats.rank >= 2 || s.stats.insight >= 6, lockedReason: "三王遗迹的门槛不是勇气，而是至少二转或足够的洞察。", effect: (s) => { clearDungeon(s, "threeKings"); ensureProgression(s).legacySandbox = true; const fight = resolveBattle(s, "遗迹石傀", 78, { exp: 72, merit: 20, materials: 4, yuan: 6 }); if (fight.tone === "good") s.flags.springFragment = true; return fight.tone === "good" ? result(`${fight.text} 石傀碎裂后，只有一缕关于蝉翼的远古气息浮出尘埃。`, "good") : fight; } },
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
      { label: "留下，帮山寨准备狼潮", tag: "守序", description: "获得人道与声望，最终可走向古月守望结局。", next: "wolfTide", effect: (s) => { s.flags.guardianPath = true; if (s.characterId === "fangyuan") s.flags.humanBeastRecipe = true; modify(s, { reputation: 10, merit: 12, will: 8 }); gainExp(s, 35); return result("你把副本所得的一部分交给族库，换来的是更多差事和更少自由。", "good"); } },
      { label: "随商队出山，拿资源换自由", tag: "经营", description: "元石与运势会更充足，适合经营福地和炼道。", next: "merchantRoad", effect: (s) => { s.flags.merchantPath = true; if (s.characterId === "fangyuan") s.flags.humanBeastRecipe = true; s.inventory.yuan += 12; modify(s, { luck: 6, insight: 4, reputation: 2 }); gainExp(s, 38); return result("你把山寨地图卖给商队，却留下了灵泉的秘密。自由的价格很高，好在你付得起。", "good"); } },
      { label: "带着门影的火，反过来夺权", tag: "魔道", description: "魔意与战力会上升，但人道关系会迅速恶化。", next: "shadowOath", effect: (s) => { s.flags.demonPath = true; if (s.characterId === "fangyuan") s.flags.humanBeastRecipe = true; modify(s, { demon: 10, reputation: -6, will: -8 }); gainExp(s, 45); return result("你没有再解释。影子替你推开山门，所有人都开始重新估算你的危险。", "warn"); } }
    ]
  },
  wolfTide: {
    chapter: "第八幕 · 狼潮",
    location: "古月山寨·北门",
    meta: "副本后续 · 山寨防卫战",
    title: "风雪压城",
    intro: (s) => `<p>狼群比记忆中的更早抵达。北门外，白毛在风雪里连成一片，族人的火把被吹得东倒西歪。家老们正在争论谁该先死，凡人们则在等一个能把命令说清楚的人。</p><p>你手里的蛊虫不够多，时间也不够多。可有些战斗，输赢之外还有另一个问题：谁会记得你站在哪里。</p><p class="scene-emphasis">二转高阶，是在狼潮中保住性命的最低资格。未到此境，留下便是死。</p>`,
    choices: [
      { label: "登上北门，正面斩杀狼王", tag: "决战", description: "以战力换取功绩与声望；二转高阶以下选择此路会直接战死。", next: "ascension", actionCost: 2, effect: (s) => { const death = requireFirstVolumeWolfTideMinimum(s, "正面斩杀狼王"); if (death) return death; const fight = resolveBattle(s, "白毛狼王", 92, { exp: 50, merit: 28, materials: 4, yuan: 4, lethal: true, deathChance: 0.24, criticalFailureGap: 16 }); if (fight.tone === "good") { modify(s, { reputation: 8 }); setNpcSurvival(s, "guyue_fangzheng", "北门支援", "狼潮北门战"); } return fight; } },
      { label: "打开族库，把资源先分给凡人", tag: "大爱", description: "牺牲个人收益，显著提升声望；但二转高阶以下仍不足以在狼潮中活下来。", next: "ascension", actionCost: 2, effect: (s) => { const death = requireFirstVolumeWolfTideMinimum(s, "打开族库救人"); if (death) return death; s.inventory.yuan = Math.max(0, s.inventory.yuan - 8); modify(s, { reputation: 16, will: 16, merit: 20, demon: -2 }); setNpcSurvival(s, "guyue_fangzheng", "族库撤离准备", "狼潮中分配族库资源"); gainExp(s, 30); return result("族库的门打开了。你知道这会让自己少一批突破资源，但北门后的人终于不再互相踩踏。", "good"); } },
      { label: "借狼潮逼家老交出祖传蛊方", tag: "权谋", description: "用危机换筹码；修为不足时，连权谋也无法替你跨过死亡门槛。", next: "ascension", actionCost: 2, effect: (s) => { const death = requireFirstVolumeWolfTideMinimum(s, "逼家老交出蛊方"); if (death) return death; s.inventory.materials += 6; modify(s, { insight: 10, merit: 12, reputation: -5, demon: 4 }); setNpcSurvival(s, "guyue_fangzheng", "山寨内应", "狼潮中逼家老交涉"); gainExp(s, 34); return result("你没有亲自守门，而是把家老们逼到同一张桌前。狼潮退去时，你拿到了祖传合炼蛊方。", "warn"); } },
      { label: "组织撤入后山，护送伤员离开北门", tag: "撤退", description: "不争狼王功绩，支付药材和元石换取一条活路；二转高阶以下仍会死在狼潮里。", next: "ascension", actionCost: 2, condition: (s) => canSurviveFirstVolumeWolfTide(s) && s.inventory.yuan >= 4 && s.stats.health >= 30, lockedReason: "撤退也需要二转高阶、四块元石和足够气血，狼潮不会为没有准备的人让路。", effect: (s) => { s.inventory.yuan -= 4; s.inventory.materials = Math.max(0, s.inventory.materials - 1); modify(s, { health: -16, will: -10, reputation: 10, merit: 10, demon: -2 }); s.flags.wolfTideRetreat = true; setNpcSurvival(s, "guyue_fangzheng", "后山撤离", "狼潮中组织后山撤退"); setNpcSurvival(s, "bainingbing", "前线失联", "狼潮中撤入后山"); gainExp(s, 28); return result("你没有把活路押在狼王身上。伤员先走，火把随后熄灭，北门失守的消息传来时，后山已经留下了一条能继续走的窄路。", "warn"); } }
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
      { label: "献出一段旧记忆，换取春秋蝉残蜕", tag: "宙道", description: "第三卷以后才开放的逆命线，第一卷只能留下远古线索。", next: "ascension", condition: (s) => s.volumeState?.current >= 3 && (s.flags.springFragment || s.immortalGu.includes("cicadaRemnant")), lockedReason: "春秋蝉残蜕属于第三卷以后的逆命线。", effect: (s) => { grantImmortal(s, "cicadaRemnant"); s.flags.fatePath = true; modify(s, { insight: 8, will: -18, demon: 3 }); gainExp(s, 72); return result("你献出了一段不愿回忆的旧事。残蜕落入空窍时，时间像水面一样皱了一下。", "warn"); } },
      { label: "把门影炼成自己的杀招", tag: "炼道", description: "获得黑火资源和万我初形线索，不需要保留人情。", next: "ascension", effect: (s) => { s.flags.shadowOath = true; grantGear(s, "blackMantle"); modify(s, { insight: 12, demon: 6, will: -10, merit: 18 }); gainExp(s, 76); return result("你没有进入门影，而是把门影的一角炼进了自己的杀招。黑氅披上肩头，影子终于有了主人的轮廓。", "warn"); } },
      { label: "斩断门影，拒绝它替你决定", tag: "自我", description: "损失一部分资源，却能大幅提高心志与洞察。", next: "ascension", effect: (s) => { s.inventory.materials = Math.max(0, s.inventory.materials - 3); modify(s, { insight: 15, will: 20, demon: -5, reputation: 3 }); gainExp(s, 68); return result("你用自己的意志斩断了门影。它没有消失，只是从此不再能用你的名字开门。", "good"); } }
    ]
  },
  ascensionPrep: {
    chapter: "第九幕 · 炼道关",
    location: "残月福地·炼道台外",
    meta: "突破准备 · 缺口与代价",
    title: "先把缺口一一补上",
    intro: (s) => {
      const missing = [];
      if (s.characterId === "fangyuan") {
        if (s.stats.rank !== 2 || s.stats.stage !== 3) missing.push("二转巅峰");
        if (!s.flags.humanBeastRecipe) missing.push("完整秘方");
        if (s.inventory.materials < 5) missing.push(`蛊材 ${5 - s.inventory.materials}份`);
        if (s.inventory.yuan < 12) missing.push(`元石 ${12 - s.inventory.yuan}块`);
      }
      return `<p>炼道台没有催你硬闯。你把石盘上的缺口一项项记下，准备从族库、商路或自身气血中找回代价。</p><p class="scene-emphasis">当前缺口：${missing.length ? missing.join("、") : "已经齐备"}。</p>`;
    },
    choices: [
      { label: "向族库递交功绩，换取蛊材与残方", tag: "筹措", description: "用功绩换取蛊材，并补全人兽葬生蛊的线索。", next: "ascension", condition: (s) => s.stats.merit >= 8, lockedReason: "族库不会赊账：至少拿出八点功绩。", effect: (s) => { modify(s, { merit: -8, reputation: -2, insight: 2 }); s.inventory.materials += 3; if (s.characterId === "fangyuan") s.flags.humanBeastRecipe = true; ensureProgression(s).breakthroughPrepCount += 1; return result("你用功绩换来三份蛊材和一页被火燎过的残方。缺口还在，但已经有了可以拼合的方向。", "warn"); } },
      { label: "以元石向商队买下冷门蛊材", tag: "交易", description: "直接购买蛊材与残方，不欠族库人情。", next: "ascension", condition: (s) => s.inventory.yuan >= 8, lockedReason: "商队只认现钱：至少需要八块元石。", effect: (s) => { s.inventory.yuan -= 8; s.inventory.materials += 4; if (s.characterId === "fangyuan") s.flags.humanBeastRecipe = true; modify(s, { insight: 3, reputation: -1 }); ensureProgression(s).breakthroughPrepCount += 1; return result("商队从车底取出几只封蜡匣。你付出的不是一笔便宜价钱，却终于把秘方缺的那一角补上。", "good"); } },
      { label: "以气血换取炼道台的残识", tag: "代价", description: "受一次反噬，换来蛊材和秘方线索。", next: "ascension", condition: (s) => s.stats.health >= 28, lockedReason: "你的伤势已经不适合再承受一次炼道台反噬。", effect: (s) => { modify(s, { health: -18, will: -10, insight: 4 }); s.inventory.materials += 5; if (s.characterId === "fangyuan") s.flags.humanBeastRecipe = true; ensureProgression(s).breakthroughPrepCount += 1; return result("炼道台从你的气血里剥下一缕热意，石盘上随即浮出完整的残方轮廓。代价已经先落在身上。", "bad"); } },
      { label: "绕去山外商路，再回来", tag: "周转", description: "暂不硬闯炼道台，先从交易和护送中筹足突破所需。", next: "merchantRoad", effect: (s) => { modify(s, { will: 4, insight: 2 }); return result("你把石盘上的缺口记在心里，转身走向山外商路。等资源和路都谈妥，再回来面对这道门。", "good"); } }
    ]
  },
  ascension: {
    chapter: "第九幕 · 炼道关",
    location: "残月福地·炼道台",
    meta: "卷内突破 · 修为门槛",
    title: "三转之前，先付代价",
    intro: (s) => `<p>炼道台不再替你把境界推高。它只把空窍的裂纹、蛊材的重量和每一次选择的代价摆到眼前。</p><p>当前修为：${RANK_NAMES[s.stats.rank]}·${STAGE_NAMES[s.stats.stage]}。第一卷最高只能走到三转巅峰，方源若想越过这道门，必须先完成两次不能回头的特殊突破。</p><p class="scene-emphasis">普通经验只能磨厚当前阶段，不能替你跳过人兽葬生蛊和石窍蛊。</p>`,
    choices: [
      { label: "合炼人兽葬生蛊，强行破入三转", tag: "魔道秘方", description: "方源专属突破：需要二转巅峰、完整秘方、蛊材和元石。", next: "ascension", condition: (s) => s.characterId === "fangyuan" && !s.progression?.humanBeastBurialUsed && s.stats.rank === 2 && s.stats.stage === 3 && s.flags.humanBeastRecipe, lockedReason: "人兽葬生蛊只为二转巅峰打开三转之门；秘方、材料或时机尚未齐全。", effect: (s) => useHumanBeastBurial(s) },
      { label: "炼化石窍蛊，强登三转巅峰", tag: "一次性蛊", description: "完成方源的第二次特殊突破，榨干空窍潜力并留下后遗症。", next: "ruinPrelude", condition: (s) => s.characterId === "fangyuan" && s.progression?.humanBeastBurialUsed && !s.progression?.stoneApertureUsed && s.stats.rank === 3 && s.stats.stage === 0, lockedReason: "必须先用人兽葬生蛊进入三转初阶，才能承受石窍蛊。", effect: (s) => useStoneAperture(s) },
      { label: "以角色专属路线稳住卷末", tag: "群像", description: "白凝冰与商心慈不强制使用方源的两只蛊，以各自关系、战斗或商路目标完成第一卷。", next: "ruinPrelude", condition: (s) => s.characterId !== "fangyuan", effect: (s) => { modify(s, { insight: 8, will: 12, merit: 8 }); gainExp(s, 28); return result("你没有复制方源的答案，而是用自己的关系和代价把境界稳住。", "good"); } },
      { label: "暂退炼道台，筹措突破材料", tag: "准备", description: "没有必要用空手去撞一扇门。先补齐缺口，再回来。", next: "ascensionPrep", effect: (s) => result("你没有把空窍和命交给一场没有把握的强闯。先找材料，先找线索，炼道台会一直在这里。", "warn") }
    ]
  },
  ruinPrelude: {
    chapter: "终幕前 · 青茅山崩塌",
    location: "古月山寨·血潮前线",
    meta: "青茅山毁灭 · 最后一夜",
    title: "血潮先淹没谁",
    intro: (s) => {
      const roleText = {
        fangyuan: "你已经把两次特殊突破的代价压进空窍，血腥气却从山腹深处涌了出来。青茅山没有给你庆功的时间。",
        bainingbing: "你在寒意里听见山寨内部传来骨头碎裂的声音。白家想让你守住门，方源的名字却从血潮另一端传来。",
        shangxinci: "你手里的资源救不了整座山寨，只能决定哪一小群人先活下来。商路上学到的每一笔账，此刻都要用人的名字来结算。"
      }[s.characterId] || "血潮从山腹深处涌出，所有人都知道青茅山已经没有完整的明天。";
      return `<p>血鬼尸的腥气穿过山道，家老们终于停止争论。古月山寨的石墙正在开裂，凡人、蛊师和没有来得及收走的蛊材一起被推向同一片混乱。</p><p>${roleText}</p><p class="scene-emphasis">这不是一场可以救下所有人的战斗。你只能决定谁带着火种离开，谁会把名字留在血潮里。</p>`;
    },
    choices: [
      { label: "护送凡人和古月方正撤离", tag: "人道", description: "放弃一部分资源，换取方正的信任与守望结局条件。", next: "final", actionCost: 2, effect: (s) => { s.flags.ruinEvacuation = true; s.flags.guardianPath = true; updateRelationship(s, "guyue_fangzheng", { affinity: 16, trust: 12, relation: "血潮共生", event: "血潮前护送撤离", survival: "已撤离" }); setNpcSurvival(s, "bainingbing", "血潮失联", "护送凡人与方正撤离"); if (s.quests?.fangyuan_first_advantage?.status === "active") advanceQuest(s, "fangyuan_first_advantage"); modify(s, { reputation: 12, will: -8, merit: 8 }); s.inventory.yuan = Math.max(0, s.inventory.yuan - 4); return result("你没有去抢最后一批蛊材，而是把凡人和方正推上后山窄道。身后的火光吞掉了山寨，至少有一部分人记得是谁替他们挡过第一道血浪。", "good"); } },
      { label: "听从暗号，放弃蛊材撤入山外商路", tag: "撤退", description: "不带走血颅蛊残片，支付元石换取商队接应；若伤势过重，撤退也会失败。", next: "final", actionCost: 2, condition: (s) => (s.flags.rescuePath || s.flags.wolfTideRetreat || s.stats.will >= 35) && s.inventory.yuan >= 5 && s.stats.health >= Math.ceil(s.stats.maxHealth * 0.35), lockedReason: "你还没有接上救援暗号，或缺少五块元石与足够气血。", effect: (s) => { s.flags.ruinRetreat = true; s.flags.rescuePath = true; s.inventory.yuan -= 5; modify(s, { reputation: 6, will: -12, health: -12, demon: -2, merit: 6 }); setNpcSurvival(s, "guyue_fangzheng", "后山撤离", "血潮中沿商路暗号撤退"); setNpcSurvival(s, "weiyang", "山外接应", "血潮中接应撤退队伍"); return result("你放弃祭台下的蛊材，沿着三短一长的暗号穿过山外商路。身后没有带出完整的家族，至少带出了一条没有立即断掉的生路。", "warn"); } },
      { label: "趁血潮混乱，夺走血颅蛊残片", tag: "魔道", description: "取得卷末资源和回溯线索，但会让正道关系与山寨声望恶化。", next: "final", actionCost: 2, effect: (s) => { s.flags.bloodSkullClue = true; s.inventory.materials += 3; modify(s, { insight: 10, demon: 7, reputation: -8, will: -10 }); setNpcSurvival(s, "guyue_fangzheng", "山寨失散", "血潮中夺取血颅蛊残片"); setNpcSurvival(s, "tie_ruonan", "山外追查", "血潮后追查血颅蛊残片"); updateRelationship(s, "tie_ruonan", { affinity: -6, trust: -3, relation: "血潮追查", event: "夺取血颅蛊残片" }); return result("你从坍塌的祭台下剜出一块血色残片。它没有立刻认主，却把血颅蛊的气息留在你的手上，也把铁家的追查引向了你。", "warn"); } },
      { label: "与白凝冰并肩，斩开血鬼尸封锁", tag: "宿敌同盟", description: "正面承担血鬼尸的压力，换取白凝冰关系和临时同盟线；严重失误可能战死。", next: "final", actionCost: 2, condition: (s) => s.characterId === "bainingbing" || Boolean(s.npcs?.bainingbing), lockedReason: "你还没有在血潮中找到那个愿意把后背交给你的冰道蛊师。", effect: (s) => { const fight = resolveBattle(s, "血鬼尸封锁", 112, { exp: 32, merit: 12, materials: 2, yuan: 3, lethal: true, deathChance: 0.2, criticalFailureGap: 18 }); if (s.ending) return fight; s.flags.baiRuinAlliance = fight.tone === "good"; setNpcSurvival(s, "bainingbing", fight.tone === "good" ? "并肩突围" : "血潮失散", "青茅山毁灭前并肩"); updateRelationship(s, "bainingbing", { affinity: fight.tone === "good" ? 14 : -8, trust: fight.tone === "good" ? 8 : -4, relation: fight.tone === "good" ? "毁山临盟" : "血潮竞争", event: "青茅山毁灭前并肩" }); return result(`${fight.text} ${fight.tone === "good" ? "你们没有成为朋友，却在山寨毁灭前共享了一条活路。" : "血潮把你们隔开，白凝冰的目光却记住了你没有后退。"}`, fight.tone); } },
      { label: "循着残玉回声，确认回溯退路", tag: "逆命伏笔", description: "只有方源能从残玉中辨出一条未完成的回溯脉络。", next: "final", actionCost: 2, condition: (s) => s.characterId === "fangyuan" && s.stats.insight >= 8, lockedReason: "残玉的回声还没有拼成一条能承受命数的退路。", effect: (s) => { s.flags.returnRoute = true; s.flags.fatePath = true; modify(s, { insight: 12, will: -18, demon: 2 }); setNpcSurvival(s, "guyue_fangzheng", "待确认", "残玉回声指向回溯退路"); setNpcSurvival(s, "bainingbing", "回溯知情", "残玉回声指向退路"); updateRelationship(s, "bainingbing", { affinity: 6, trust: 3, relation: "回溯知情", event: "残玉回声指向退路" }); return result("残玉在血雾里回应了一次。你没有看见完整的未来，只确认了一个事实：若山寨毁灭，仍有一条路能把某些东西带走。", "bad"); } }
    ]
  },
  final: {
    chapter: "终幕 · 九转门影",
    location: "青茅山外·命数断崖",
    meta: "多分支终局 · 选择你的名字",
    title: "天地不替你落子",
    intro: (s) => `<p>青茅山在身后渐远。命数断崖前，一扇没有门框的门悬在空中，门内映出古月山寨、残月福地、三王遗迹与黑火门影的所有选择。</p><p>你现在拥有的不是唯一答案，而是足够支撑一次下注的力量。${s.blessedLand ? "福地地灵在门后等你。" : "你没有福地，只有自己的空窍与手中的蛊。"}</p>`,
    choices: [
      { label: "回望山寨，留下守住众人的火", tag: "守望", description: "需要声望、人道积累和第一卷关键突破，通向古月守望结局。", condition: (s) => canCloseFirstVolume(s) && s.stats.reputation >= 10 && s.stats.demon <= 8, lockedReason: "第一卷仍缺少关键突破，或你还没有积累足够的人道声望。", effect: (s) => finishEnding(s, "guardian") },
      { label: "与地灵立约，经营一方残月天地", tag: "大爱", description: "拥有福地且完成当前卷突破后才可选择。", condition: (s) => canCloseFirstVolume(s) && Boolean(s.blessedLand), lockedReason: "当前卷的修为与命数还没有走到福地契约可以承受的位置。", effect: (s) => { if (s.blessedLand) s.blessedLand.contract = true; return finishEnding(s, "blessed"); } },
      { label: "进入原文终点后的九转炼道试场", tag: "九转", description: "只能从第六卷原文收录终点之后进入，九转不再由经验直接灌满。", condition: (s) => Boolean(s.volumeState?.current === 6 && s.progression?.originalEndpointReached && s.stats.rank >= 8), lockedReason: "九转炼道试场需要第六卷原文收录终点，以及八转巅峰底蕴。", effect: (s) => { startNinthTurnRefinement(); return result("你把炼道台从结局边缘重新拖回眼前。九转不会凭空出现，先从炉心的第一道裂纹开始。", "warn"); } },
      { label: "让春秋蝉替你改写一次落点", tag: "逆命", description: "需要当前卷突破完成并持有春秋蝉残蜕。", condition: (s) => canCloseFirstVolume(s) && s.immortalGu.includes("cicadaRemnant") && s.volumeState?.current >= 2, lockedReason: "春秋蝉残蜕与逆命结局要等到第二卷以后才能成立。", effect: (s) => finishEnding(s, "fate") },
      { label: "不回头，带走所有能带走的东西", tag: "魔道", description: "完成当前卷的关键突破后才能离开。", condition: (s) => canCloseFirstVolume(s), lockedReason: "你还没有完成当前卷的关键突破。", effect: (s) => finishEnding(s, "demon") }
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
      { label: "完成认主契约，让福地承认你", tag: "契约", description: "稳定度与地灵亲和达到一定程度后，可正式开启福地经营线；仙蛊要等后续卷目。", next: (s) => returnFromLand(s), condition: (s) => Boolean(s.blessedLand) && s.blessedLand.stability >= 48 && s.blessedLand.spirit >= 34, lockedReason: "地灵还不信任你：先修补福地，再谈认主。", effect: (s) => { s.blessedLand.contract = true; if ((s.volumeState?.current || 1) >= 3) grantImmortal(s, "residualMoon"); grantGear(s, "landBell"); modify(s, { reputation: 8, insight: 6, will: 10 }); gainExp(s, 45); return result("地灵终于把一缕月华交到你掌心。契约落成，福地不再只是地图上的一个名字；真正的仙蛊仍要等后续卷目。", "good"); } }
    ]
  }
};

const CONTINUATION_NODES = {
  continuationDawn: {
    chapter: "独立续写包·界外新局",
    location: "五域交界·三尊战场余波",
    meta: "原创续写包 · 第一阶段",
    title: "三尊战场之后，谁来替新天地命名",
    intro: (s) => {
      startContinuationState(s);
      const progression = ensureProgression(s);
      return `<p><strong>${CONTINUATION_PACKAGE.title}</strong>：${CONTINUATION_PACKAGE.description}</p><p>三尊的战场没有结束，只是从五域中心移开。气潮沿着界壁消散后的空隙继续流动，新的道标从界外落下，像一枚没有任何尊者签名的种子。</p><p class="scene-emphasis">以下内容是本项目原创续写，不属于原文收录主线。你可以选择阵营，也可以保留无名先手。</p><p>当前状态：${progression.continuationPackStarted ? "续写包已开启" : "等待开启"} · 既有路线：${progression.threeVenerablesRoute || "未定"}。</p>`;
    },
    choices: [
      { label: "让大爱盟接管气潮迁徙线", tag: "原创·人道", description: "把凡人、异人和新生城的撤离线连成第一份新盟约。", next: "continuationFrontier", condition: (s) => Boolean(s.progression?.continuationStage === 0 && (s.progression?.humanWillNetwork || s.progression?.paradiseHumanity)), effect: (s) => advanceContinuation(s, "humanity", 1, "大爱盟", "你没有先问谁有资格统治，只先把气潮迁徙线上每一座还亮着灯的城标出来。新盟约从撤离路线开始，而不是从尊者的印章开始。", "good") },
      { label: "向气海异人开放新洞天坐标", tag: "原创·异人", description: "让气海老祖和异人洞天接住界外道标，建立共生试验场。", next: "continuationFrontier", condition: (s) => Boolean(s.progression?.continuationStage === 0 && (s.progression?.qihaiAlliance || s.progression?.qihaiTruth)), effect: (s) => advanceContinuation(s, "qihai", 1, "气海异人盟约", "你把界外道标的第一层坐标交给气海老祖，却把最后一层留在公开账册里。异人可以进入新洞天，但任何人都不能独占这条路。", "good") },
      { label: "以疯魔窟推演追查界外裂缝", tag: "原创·求真", description: "让无极残响继续追问界外道标的来源，接受未知扩大后的风险。", next: "continuationFrontier", condition: (s) => Boolean(s.progression?.continuationStage === 0 && (s.progression?.limitlessEcho || s.progression?.crazyDemonMap)), effect: (s) => advanceContinuation(s, "limitless", 1, "无极推演裂缝", "你没有把道标交给任何一面旗帜，而是把它嵌进疯魔窟的推演裂缝。裂缝没有回答来源，只把更远处的黑暗推到了五域边缘。", "warn") },
      { label: "以长生天气运购买边界时间", tag: "原创·气运", description: "用巨阳留下的气运筹码换取一段不被界外潮汐吞没的窗口。", next: "continuationFrontier", condition: (s) => Boolean(s.progression?.continuationStage === 0 && ((s.progression?.giantSunPressure || 0) > 0 || s.progression?.venerableRevivalRoute === "giantSun")), effect: (s) => advanceContinuation(s, "giantSun", 1, "长生天气运契约", "你没有把界外道标当成无主之物。长生天以气运买下一段边界时间，代价是所有进入这段时间的人都必须公开自己的下注。", "warn") },
      { label: "保留无名先手，亲自建立临时阵眼", tag: "原创·独行", description: "不把新天地交给单一阵营，先把几个出口同时保留下来。", next: "continuationFrontier", condition: (s) => s.progression?.continuationStage === 0, effect: (s) => advanceContinuation(s, "personal", 1, "无名先手", "你没有替新天地挑选主人。临时阵眼同时接通气海、疯魔窟、大爱盟和长生天，谁都能来，但谁也不能先把出口封死。", "warn") }
    ]
  },
  continuationFrontier: {
    chapter: "独立续写包·界外新局",
    location: "五域边界·界外道标",
    meta: "原创续写包 · 第二阶段",
    title: "道标落地，第一批代价也跟着落地",
    intro: (s) => {
      const progression = ensureProgression(s);
      const routeText = { humanity: "大爱盟迁徙线", qihai: "气海共生线", limitless: "无极推演线", giantSun: "长生天气运线", personal: "无名多出口" }[progression.continuationRoute] || "未定";
      return `<p>界外道标落地后，五域边界出现一片没有旧地图承认的新地带。它可以成为新生城，也可以成为异人洞天、推演裂缝或气运关隘。每种命名都会让另一种可能变得更窄。</p><p>当前路线：${routeText} · 盟约：${progression.continuationPact ? "已建立" : "未建立"} · 道标种子：${progression.continuationSeed ? "已激活" : "未激活"}。</p><p class="scene-emphasis">第二阶段不会直接给予修为。你需要用资源、关系和阵营信誉，决定新地带先保护谁。</p>`;
    },
    choices: [
      { label: "让新生城先活下来", tag: "人道护持", description: "把界外道标变成可迁徙、可救援的新生城。", next: "continuationConvergence", condition: (s) => Boolean(s.progression?.continuationStage === 1 && (s.progression?.continuationRoute === "humanity" || s.progression?.paradiseHumanity)), effect: (s) => { s.inventory.yuan = Math.max(0, s.inventory.yuan - 14); return advanceContinuation(s, "humanity", 2, "新生城盟约", "你先修的不是城墙，而是撤离名单。元石被换成道路和粮仓，界外道标因此有了第一批不会立刻消失的名字。", "good"); } },
      { label: "接纳异人梦种，打开共生洞天", tag: "异人共生", description: "把道标的一半交给气海异人，换取洞天的共同维护。", next: "continuationConvergence", condition: (s) => Boolean(s.progression?.continuationStage === 1 && (s.progression?.continuationRoute === "qihai" || s.progression?.qihaiAlliance)), effect: (s) => { s.inventory.materials = Math.max(0, s.inventory.materials - 4); return advanceContinuation(s, "qihai", 2, "共生洞天", "梦种在界外道标里生根，气海洞天第一次与五域新地带共享一条呼吸。异人没有获得免死承诺，却获得了共同维护出口的资格。", "good"); } },
      { label: "把道标嵌入无极推演", tag: "未知扩张", description: "让推演继续向界外延伸，接受新的裂缝可能反过来吞噬五域。", next: "continuationConvergence", condition: (s) => Boolean(s.progression?.continuationStage === 1 && (s.progression?.continuationRoute === "limitless" || s.progression?.limitlessEcho)), effect: (s) => { modify(s, { will: -18, insight: 20, stability: -12 }); return advanceContinuation(s, "limitless", 2, "界外推演", "你把道标推进无极裂缝。裂缝因此变宽，五域也因此看见了更远的天幕；没有人能保证那片天幕下没有新的敌人。", "bad"); } },
      { label: "公开气运账，换取边界停战", tag: "气运契约", description: "让长生天、天庭和大爱盟共同看见界外道标的收益与代价。", next: "continuationConvergence", condition: (s) => Boolean(s.progression?.continuationStage === 1 && (s.progression?.continuationRoute === "giantSun" || s.progression?.giantSunPressure)), effect: (s) => { modify(s, { reputation: 12, will: -10, insight: 8 }); return advanceContinuation(s, "giantSun", 2, "公开气运账", "你把道标的收益和代价同时写进账册。气运仍然可以下注，但任何阵营都不能再假装看不见被下注者的名字。", "warn"); } },
      { label: "亲自夺取第一枚界外道标", tag: "无名夺标", description: "不替阵营做决定，先把新地带的主动权握在自己手里。", next: "continuationConvergence", condition: (s) => s.progression?.continuationStage === 1, effect: (s) => { const fight = resolveBattle(s, "界外道标守卫", 468, { exp: 64, merit: 18, materials: 3, yuan: 12 }); if (fight.tone !== "good") return fight; return advanceContinuation(s, "personal", 2, "无名夺标", `${fight.text} 你夺下第一枚道标，却没有立刻出售它。新地带的主动权暂时落在一个没有阵营旗号的人手里。`, "warn"); } }
    ]
  },
  continuationConvergence: {
    chapter: "独立续写包·界外新局",
    location: "界外新地带·四方汇流处",
    meta: "原创续写包 · 第三阶段",
    title: "新秩序不是终点，而是一次公开的取舍",
    intro: (s) => {
      const progression = ensureProgression(s);
      return `<p>四条路线在界外新地带汇流。新生城需要资源，异人需要空间，推演需要未知，气运需要下注。旧时代的尊者仍然能够影响这里，却无法单独替这里命名。</p><p>当前倾向：${progression.continuationFaction || "未定"} · 冲突阶段：${progression.continuationConflictStage} · 阵营契约：${progression.continuationPact ? "已留下代价" : "尚未成立"}。</p><p class="scene-emphasis">第三阶段会把本包路线写成原创结算条件；它不改变第六卷原文收录终点，只为后续原创内容留下接口。</p>`;
    },
    choices: [
      { label: "立下五域新盟约", tag: "原创结算·人道", description: "让迁徙线、异人洞天和新生城共同成为契约的见证者。", next: "continuationSettlement", condition: (s) => Boolean(s.progression?.continuationStage === 2 && (s.progression?.continuationRoute === "humanity" || s.progression?.paradiseHumanity)), effect: (s) => advanceContinuation(s, "humanity", 3, "五域新盟约", "你把所有愿意留下名字的人召到同一张桌前。盟约不保证彼此善良，只保证每一次扩张都必须留下可以追问的代价。", "good") },
      { label: "开放异人共生洞天", tag: "原创结算·异人", description: "让异人和人族共同维护界外道标，不再由单一强者保管。", next: "continuationSettlement", condition: (s) => Boolean(s.progression?.continuationStage === 2 && (s.progression?.continuationRoute === "qihai" || s.progression?.qihaiAlliance)), effect: (s) => advanceContinuation(s, "qihai", 3, "异人共生洞天", "气海老祖打开洞天的第二重门，却把钥匙交给了共同维护者。界外新地带因此不属于人族，也不属于异人，而属于一场还可能失败的共生试验。", "good") },
      { label: "把界外裂缝交给无极推演", tag: "原创结算·求真", description: "不封闭未知，让新的天幕继续提出无法立刻回答的问题。", next: "continuationSettlement", condition: (s) => Boolean(s.progression?.continuationStage === 2 && (s.progression?.continuationRoute === "limitless" || s.progression?.limitlessEcho)), effect: (s) => advanceContinuation(s, "limitless", 3, "界外推演裂缝", "你没有把裂缝封成遗迹，而是让它继续生长。后来者可能因此找到路，也可能因此遇见更大的黑暗；这两件事都被写进了包的代价。", "bad") },
      { label: "把气运边界写成共同契约", tag: "原创结算·气运", description: "让长生天的气运成为公开规则，而不是某一方的私产。", next: "continuationSettlement", condition: (s) => Boolean(s.progression?.continuationStage === 2 && (s.progression?.continuationRoute === "giantSun" || s.progression?.giantSunPressure)), effect: (s) => advanceContinuation(s, "giantSun", 3, "气运共同契约", "巨阳的气运仍然强大，却第一次被写进一份需要共同签名的边界契约。下注没有消失，只是再也不能隐去代价。", "warn") },
      { label: "保留多个出口，不替新天地定名", tag: "原创结算·独行", description: "保存气海、推演、大爱盟和长生天的同时存在，等待下一包继续展开。", next: "continuationSettlement", condition: (s) => s.progression?.continuationStage === 2, effect: (s) => advanceContinuation(s, "personal", 3, "无名多出口", "你没有把新地带压缩成一个答案。四个出口同时保留，彼此之间仍有冲突，却也都拥有继续改变自己的机会。", "warn") }
    ]
  },
  continuationSettlement: {
    chapter: "独立续写包·界外新局",
    location: "界外新地带·原创结算点",
    meta: "原创续写包 · 第一包结算",
    title: "把这一包故事交给下一次选择",
    intro: (s) => {
      const progression = ensureProgression(s);
      const routeText = { humanity: "五域新盟约", qihai: "异人共生洞天", limitless: "界外推演裂缝", giantSun: "气运共同契约", personal: "无名多出口" }[progression.continuationRoute] || "未定";
      return `<p>界外道标已经不再是无主的种子。它被写进一条盟约、一座洞天、一条裂缝、一份气运契约，或几个同时存在的出口。</p><p>本包路线：${routeText} · 原文终点：保持不变 · 原创结算：${progression.continuationStage >= 3 ? "已准备" : "未准备"}。</p><p class="scene-emphasis">这是独立续写包第一包的结算页。结算只记录原创世界状态，不把本包内容追认成原文剧情。</p>`;
    },
    choices: [
      { label: "完成独立续写包·五域新盟约", tag: "原创结算", description: "以人道路线保存第一包的结算状态。", next: "continuationSettlement", condition: (s) => Boolean(s.progression?.continuationStage === 3 && s.progression?.continuationRoute === "humanity"), effect: (s) => finishContinuationPackage(s, "humanity") },
      { label: "完成独立续写包·异人共生洞天", tag: "原创结算", description: "以异人路线保存第一包的结算状态。", next: "continuationSettlement", condition: (s) => Boolean(s.progression?.continuationStage === 3 && s.progression?.continuationRoute === "qihai"), effect: (s) => finishContinuationPackage(s, "qihai") },
      { label: "完成独立续写包·界外推演裂缝", tag: "原创结算", description: "以求真路线保存第一包的结算状态。", next: "continuationSettlement", condition: (s) => Boolean(s.progression?.continuationStage === 3 && s.progression?.continuationRoute === "limitless"), effect: (s) => finishContinuationPackage(s, "limitless") },
      { label: "完成独立续写包·气运共同契约", tag: "原创结算", description: "以气运路线保存第一包的结算状态。", next: "continuationSettlement", condition: (s) => Boolean(s.progression?.continuationStage === 3 && s.progression?.continuationRoute === "giantSun"), effect: (s) => finishContinuationPackage(s, "giantSun") },
      { label: "完成独立续写包·无名多出口", tag: "原创结算", description: "保留多路线接口，等待下一包继续扩展。", next: "continuationSettlement", condition: (s) => Boolean(s.progression?.continuationStage === 3 && s.progression?.continuationRoute === "personal"), effect: (s) => finishContinuationPackage(s, "personal") }
    ]
  }
};

const CONTINUATION_PACKAGE_2_NODES = {
  continuation2Dawn: {
    chapter: "独立续写包·边界回响",
    location: "五域交界·第二道标前",
    meta: "原创续写包第二包 · 第一阶段",
    title: "第一道标留下的，不只是秩序",
    intro: (s) => {
      const progression = ensureProgression(s);
      const routeText = { humanity: "五域新盟约", qihai: "异人共生洞天", limitless: "界外推演裂缝", giantSun: "气运共同契约", personal: "无名多出口" }[progression.continuationOutcome] || "未定";
      return `<p><strong>${CONTINUATION_PACKAGE_2.title}</strong>：${CONTINUATION_PACKAGE_2.description}</p><p>第一包结算后的新秩序还没有稳定。第二枚界外道标沿着第一枚留下的边界回声落下，它没有选择主人，只把所有旧路线的代价重新放大。</p><p>第一包路线：${routeText} · 第二包状态：${progression.continuationPack2Started ? "已开启" : "等待开启"}。</p><p class="scene-emphasis">以下内容仍是本项目原创续写，不属于原文收录主线，也不改变第六卷原文终点。</p>`;
    },
    choices: [
      { label: "把第二道标交给五域共治议席", tag: "原创·人道", description: "让第一包的盟约面对一次真正的边界修订。", next: "continuation2Trial", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 0 && (s.progression?.continuationOutcome === "humanity" || s.progression?.humanWillNetwork || s.progression?.paradiseHumanity)), effect: (s) => advanceContinuationPackage2(s, "humanity", 1, "五域共治议席", "你没有把第二道标当成第一包的附属品，而是把它交给一张需要不断补写名字的议席表。共治从承诺变成了每天都要重新协商的工作。", "good") },
      { label: "让气海洞天接住第二道标回声", tag: "原创·异人", description: "把新道标放进共生洞天，观察洞天能否承受五域的目光。", next: "continuation2Trial", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 0 && (s.progression?.continuationOutcome === "qihai" || s.progression?.qihaiAlliance || s.progression?.qihaiTruth)), effect: (s) => advanceContinuationPackage2(s, "qihai", 1, "气海回声议约", "气海洞天打开一条新的呼吸孔。你把第二道标放进去，却把洞天的维护权写成轮换制，避免共生再次变成某一位强者的私产。", "good") },
      { label: "沿无极裂缝追踪第二道标", tag: "原创·求真", description: "接受第二道标可能不是一枚道标，而是一组正在分裂的问题。", next: "continuation2Trial", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 0 && (s.progression?.continuationOutcome === "limitless" || s.progression?.limitlessEcho || s.progression?.crazyDemonMap)), effect: (s) => advanceContinuationPackage2(s, "limitless", 1, "第二道标推演线", "你沿着无极裂缝追上第二道标。它没有被炼成钥匙，反而在靠近时分出几种互相矛盾的可能。", "warn") },
      { label: "用气运账买下第二道标的时间", tag: "原创·气运", description: "把长生天的气运契约再向边界推进一步。", next: "continuation2Trial", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 0 && (s.progression?.continuationOutcome === "giantSun" || s.progression?.giantSunPressure || s.progression?.venerableRevivalRoute === "giantSun")), effect: (s) => advanceContinuationPackage2(s, "giantSun", 1, "边界气运税契", "长生天的气运买下一段边界时间。你要求所有进入这段时间的人公开下注，第二道标因此没有被任何一方悄悄带走。", "warn") },
      { label: "保留第二道标，先听完所有回声", tag: "原创·独行", description: "不替任何阵营决定第二包的主人，把冲突推迟到下一阶段。", next: "continuation2Trial", condition: (s) => s.progression?.continuationPack2Stage === 0, effect: (s) => advanceContinuationPackage2(s, "personal", 1, "无名回声中枢", "你没有立刻给第二道标命名。五条旧路线的回声同时留在边界上，谁都能发言，却谁都不能先把其他声音抹去。", "warn") }
    ]
  },
  continuation2Trial: {
    chapter: "独立续写包·边界回响",
    location: "界外新地带·第二道标试场",
    meta: "原创续写包第二包 · 第二阶段",
    title: "第二道标要求你先承担，再谈扩张",
    intro: (s) => {
      const progression = ensureProgression(s);
      return `<p>第二道标落地后，第一包留下的秩序开始互相拉扯。它可以成为共治边界，也可以成为洞天、裂缝、气运账或无名中枢，但每种选择都会让另一种出口变窄。</p><p>当前路线：${progression.continuationPack2Faction || "未定"} · 试炼次数：${progression.continuationPack2TrialCount} · 契约：${progression.continuationPack2Contract ? "已留下代价" : "未成立"}。</p><p class="scene-emphasis">第二阶段不直接给予修为。资源、关系、声望和空窍稳定，才是这一包真正的推进条件。</p>`;
    },
    choices: [
      { label: "用元石修建共治边界", tag: "人道护持", description: "消耗 20 元石，把第二道标变成可被多方检查的城市边界。", next: "continuation2Convergence", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 1 && s.progression?.continuationPack2Route === "humanity" && s.inventory.yuan >= 20), effect: (s) => { s.inventory.yuan -= 20; modify(s, { reputation: 14, will: -6, insight: 8 }); return advanceContinuationPackage2(s, "humanity", 2, "共治边界", "你先修的不是高墙，而是一套公开账。第二道标的每一寸扩张都必须留下谁被保护、谁被迫迁移的记录。", "good"); } },
      { label: "让异人轮换维护洞天", tag: "异人共生", description: "消耗 5 蛊材，让气海回声不再由单一强者守护。", next: "continuation2Convergence", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 1 && s.progression?.continuationPack2Route === "qihai" && s.inventory.materials >= 5), effect: (s) => { s.inventory.materials -= 5; modify(s, { stability: -10, will: 14, reputation: 8 }); return advanceContinuationPackage2(s, "qihai", 2, "轮换洞天", "洞天钥匙在不同族群之间轮换。每一次交接都可能出错，却也让共生第一次不再依赖某一个人的善意。", "good"); } },
      { label: "接受第二道标裂变", tag: "未知扩张", description: "以 20 点洞察换取更多出口，同时承受未知扩大后的反噬。", next: "continuation2Convergence", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 1 && s.progression?.continuationPack2Route === "limitless" && s.stats.insight >= 20), effect: (s) => { modify(s, { insight: 20, will: -18, stability: -14 }); return advanceContinuationPackage2(s, "limitless", 2, "第二道标裂变", "第二道标裂成三种互不承认的答案。你保留了它们，也等于把三种潜在灾难一并留在五域之外。", "bad"); } },
      { label: "公开边界气运税契", tag: "气运契约", description: "消耗 16 元石，把气运收益与受损者同时写进账册。", next: "continuation2Convergence", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 1 && s.progression?.continuationPack2Route === "giantSun" && s.inventory.yuan >= 16), effect: (s) => { s.inventory.yuan -= 16; modify(s, { reputation: 16, will: -12, insight: 10 }); return advanceContinuationPackage2(s, "giantSun", 2, "公开税契", "气运仍然可以下注，但账册开始记录每个下注者没有看见的那一面。长生天因此获得了收益，也失去了隐瞒代价的便利。", "warn"); } },
      { label: "让多个出口互相校验", tag: "无名试炼", description: "消耗 8 点心志，保留所有路线的退路。", next: "continuation2Convergence", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 1 && s.stats.will >= 8), effect: (s) => { modify(s, { will: -8, insight: 16, reputation: 4 }); return advanceContinuationPackage2(s, "personal", 2, "多出口校验", "你把四种阵营方案同时放上桌，让它们互相暴露漏洞。没有人得到完整胜利，但第二道标暂时没有被任何一条路线吞掉。", "warn"); } }
    ]
  },
  continuation2Convergence: {
    chapter: "独立续写包·边界回响",
    location: "五域交界·第二道标汇流处",
    meta: "原创续写包第二包 · 第三阶段",
    title: "一条边界要如何允许下一条边界存在",
    intro: (s) => {
      const progression = ensureProgression(s);
      return `<p>第二道标已经完成第一次试炼。它不再等待主人，而要求所有参与者回答一个更难的问题：如果下一次界外潮汐带来新的边界，谁有权决定它不能进入？</p><p>当前倾向：${progression.continuationPack2Faction || "未定"} · 旧秩序冲突：${progression.continuationConflictStage || 0} · 第二道标试炼：${progression.continuationPack2TrialCount} 次。</p><p class="scene-emphasis">第三阶段会把第二包的状态写成原创结算条件，但仍不会把任何内容追认成原文剧情。</p>`;
    },
    choices: [
      { label: "建立五域边界议席", tag: "原创结算·人道", description: "让所有受影响者拥有修改规则的席位。", next: "continuation2Settlement", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 2 && s.progression?.continuationPack2Route === "humanity"), effect: (s) => advanceContinuationPackage2(s, "humanity", 3, "五域边界议席", "你没有把边界交给最强者，而是给每个受影响者留下修改规则的席位。议席不保证共识，却让沉默不再被误认为同意。", "good") },
      { label: "让气海成为开放试错区", tag: "原创结算·异人", description: "把第二道标的风险与维护权同时交给共生洞天。", next: "continuation2Settlement", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 2 && s.progression?.continuationPack2Route === "qihai"), effect: (s) => advanceContinuationPackage2(s, "qihai", 3, "开放试错区", "气海洞天没有承诺永远安全，只承诺每次失败都公开原因。异人与人族共同承担风险，也共同拥有关闭或重开的权利。", "good") },
      { label: "把三种裂变答案同时留下", tag: "原创结算·求真", description: "不封闭第二道标，让未知继续拥有提出问题的资格。", next: "continuation2Settlement", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 2 && s.progression?.continuationPack2Route === "limitless"), effect: (s) => advanceContinuationPackage2(s, "limitless", 3, "三重裂变答案", "你把三种裂变答案同时留下。后来者可能因此找到新的道路，也可能因此遇见新的敌人，两种可能都被写进了边界的责任。", "bad") },
      { label: "把气运税契交给共同见证", tag: "原创结算·气运", description: "让长生天的规则接受五域共同查验。", next: "continuation2Settlement", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 2 && s.progression?.continuationPack2Route === "giantSun"), effect: (s) => advanceContinuationPackage2(s, "giantSun", 3, "共同见证税契", "巨阳的气运仍然强大，却第一次需要在共同见证下运行。下注没有消失，隐瞒代价的权力先消失了。", "warn") },
      { label: "让第二道标保持无名", tag: "原创结算·独行", description: "保存所有退路，等下一包继续回答边界之外的问题。", next: "continuation2Settlement", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 2), effect: (s) => advanceContinuationPackage2(s, "personal", 3, "无名边界", "你没有替第二道标选择主人。所有出口仍然互相听见，冲突没有被消灭，却也没有被某个名字提前封死。", "warn") }
    ]
  },
  continuation2Settlement: {
    chapter: "独立续写包·边界回响",
    location: "界外新地带·第二包结算点",
    meta: "原创续写包第二包 · 结算",
    title: "第二道标把责任交还给后来者",
    intro: (s) => {
      const progression = ensureProgression(s);
      const routeText = { humanity: "五域共治边界", qihai: "气海回声", limitless: "第二道标裂变", giantSun: "气运新税契", personal: "无名回声" }[progression.continuationPack2Route] || "未定";
      return `<p>第二道标已经完成一次可追问的落地。它没有替五域创造一个永远正确的答案，只把路线、代价和下一次改写规则的资格同时保存下来。</p><p>本包路线：${routeText} · 第一包：已完成 · 原文收录终点：保持不变 · 第二包结算：${progression.continuationPack2Stage >= 3 ? "已准备" : "未准备"}。</p><p class="scene-emphasis">这是独立续写包第二包的原创结算页，不属于原文收录主线。</p>`;
    },
    choices: [
      { label: "完成第二包·五域共治边界", tag: "原创结算", description: "保存人道路线的第二包结算。", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 3 && s.progression?.continuationPack2Route === "humanity"), effect: (s) => finishContinuationPackage2(s, "humanity") },
      { label: "完成第二包·气海回声", tag: "原创结算", description: "保存异人共生路线的第二包结算。", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 3 && s.progression?.continuationPack2Route === "qihai"), effect: (s) => finishContinuationPackage2(s, "qihai") },
      { label: "完成第二包·第二道标裂变", tag: "原创结算", description: "保存求真路线的第二包结算。", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 3 && s.progression?.continuationPack2Route === "limitless"), effect: (s) => finishContinuationPackage2(s, "limitless") },
      { label: "完成第二包·气运新税契", tag: "原创结算", description: "保存气运路线的第二包结算。", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 3 && s.progression?.continuationPack2Route === "giantSun"), effect: (s) => finishContinuationPackage2(s, "giantSun") },
      { label: "完成第二包·无名回声", tag: "原创结算", description: "保存独行路线的第二包结算。", condition: (s) => Boolean(s.progression?.continuationPack2Stage === 3 && s.progression?.continuationPack2Route === "personal"), effect: (s) => finishContinuationPackage2(s, "personal") }
    ]
  }
};

const NINTH_REFINEMENT_NODES = {
  ninthRefinementDawn: {
    chapter: "原创炼道试场·九转边界",
    location: "五域之外·万道熔炉",
    meta: "原文收录终点之后 · 九转炼道第一阶段",
    title: "八转巅峰之后，先问炉心能否承受你的名字",
    intro: (s) => {
      const progression = ensureProgression(s);
      return `<p>三尊战场的悬念没有被你改写。你只是沿着原文收录终点之外的一条原创裂缝，找到一座没有尊者署名的万道熔炉。</p><p>当前修为：${RANK_NAMES[s.stats.rank]}·${STAGE_NAMES[s.stats.stage]} · 炉温：${progression.ninthTurnRefinementHeat} · 失败次数：${progression.ninthTurnRefinementFailureCount}。</p><p class="scene-emphasis">九转炼道不是普通经验奖励。它需要路线、资源、洞察、空窍稳定和一次愿意承担反噬的决定。</p>`;
    },
    choices: [
      { label: "以无极残响清理第一炉", tag: "求真炼道", description: "以疯魔窟的未完成推演校准炉心，接受未知反噬。", next: "ninthRefinementCrucible", condition: (s) => Boolean(s.progression?.limitlessEcho || s.progression?.crazyDemonMap), effect: (s) => beginNinthTurnRefinement(s, "limitless", "limitless", { yuan: 18, materials: 4, heat: 24, effect: { insight: 12, will: -16, stability: -10 } }, "无极残响穿过炉壁。它没有告诉你九转是什么，只逼你先承认自己无法控制所有变量。", "bad") },
      { label: "以人意盟约稳住炉心", tag: "人道炼道", description: "让众生选择成为炉火的缓冲层，代价是你要分出自己的心志。", next: "ninthRefinementCrucible", condition: (s) => Boolean(s.progression?.humanWillNetwork || s.progression?.paradiseHumanity), effect: (s) => beginNinthTurnRefinement(s, "humanity", "humanity", { yuan: 14, materials: 6, heat: 22, effect: { reputation: 10, will: -10, stability: -8 } }, "大爱盟没有替你炼成九转，只把每一个被影响者的名字压进炉心，让炼道不再只是一个人的胜负。", "good") },
      { label: "以巨阳气运压住第一轮反噬", tag: "气运炼道", description: "借长生天气运换取短暂稳定，之后必须偿还公开的代价。", next: "ninthRefinementCrucible", condition: (s) => Boolean((s.progression?.giantSunPressure || 0) > 0 || s.progression?.venerableRevivalRoute === "giantSun"), effect: (s) => beginNinthTurnRefinement(s, "giantSun", "giantSun", { yuan: 20, materials: 3, heat: 26, effect: { insight: 10, will: -14, stability: -12, reputation: -4 } }, "长生天把气运压在炉口。炉火暂时听话，却把每一分稳定都记成了未来必须公开偿还的账。", "warn") },
      { label: "以自身为炉，独行开火", tag: "独行炼道", description: "需要高洞察与完整资源，失败会直接损伤气血和空窍。", next: "ninthRefinementCrucible", condition: (s) => s.stats.insight >= 120, effect: (s) => beginNinthTurnRefinement(s, "personal", "personal", { yuan: 26, materials: 8, heat: 30, effect: { health: -20, will: -18, stability: -14, insight: 8 } }, "你没有借任何尊者的手。自己的经历、失败和没有说出口的答案一起落进炉心，火焰因此变得最危险，也最像你。", "bad") },
      { label: "暂时离开万道熔炉", tag: "保留火种", description: "不改写原文收录终点，等待下一次准备完成后再来。", effect: (s) => { restoreNinthTurnRefinementEnding(s); return result("你没有把八转巅峰押进一座陌生的炉子。万道熔炉没有熄灭，九转边界仍在等你。", "warn"); } }
    ]
  },
  ninthRefinementCrucible: {
    chapter: "原创炼道试场·九转边界",
    location: "五域之外·万道熔炉",
    meta: "原文收录终点之后 · 九转炼道第二阶段",
    title: "炉火不替你决定，反噬会",
    intro: (s) => {
      const progression = ensureProgression(s);
      const stageText = progression.ninthTurnRefinementStage === 2 ? "九转雏形已成，等待最后承受" : "第一轮火候尚在试探";
      return `<p>炉心把不同道痕压成同一瞬间。任何一条路线都不能单独解决问题：人意能缓冲反噬，却不能代替洞察；气运能购买时间，却不能替你承担失败。</p><p>${stageText} · 炉温：${progression.ninthTurnRefinementHeat} · 当前路线：${progression.ninthTurnRefinementRoute || "未定"} · 空窍稳定：${s.aperture.stability}%。</p><p class="scene-emphasis">普通闭关和剧情经验不会跳过这里。你可以反复试炉，但每次试错都会留下真实代价。</p>`;
    },
    choices: [
      { label: "把三道标炼成九转雏形", tag: "炼道核心", description: "需要洞察、仙材、元石、空窍稳定和足够炉温。", next: "ninthRefinementCrucible", condition: (s) => Boolean(s.progression?.ninthTurnRefinementStage === 1), effect: (s) => forgeNinthTurnEmbryo(s) },
      { label: "用失败反推下一炉火候", tag: "试错", description: "消耗资源换取洞察，失败次数会提高后续风险。", next: "ninthRefinementCrucible", condition: (s) => Boolean(s.progression?.ninthTurnRefinementStage === 1 && s.inventory.yuan >= 10 && s.inventory.materials >= 3), effect: (s) => { const progression = ensureProgression(s); s.inventory.yuan -= 10; s.inventory.materials -= 3; progression.ninthTurnRefinementFailureCount += 1; progression.ninthTurnRefinementHeat += 8; modify(s, { insight: 12, will: -8, stability: -10 }); return result("炉心在失败中裂开一线。你没有得到九转雏形，却看见了下一次不能重走的错误。", "warn"); } },
      { label: "承受九转反噬，完成炼道飞升", tag: "九转初阶", description: "需要九转雏形、八转巅峰和最后一轮资源准备。", next: "ending", condition: (s) => Boolean(s.progression?.ninthTurnRefinementStage === 2 && s.progression?.ninthTurnRefinementRoute === "humanity"), effect: (s) => finishNinthTurnRefinement(s, "humanity") },
      { label: "把九转成果交给无极推演", tag: "九转·求真", description: "让九转成果成为界外推演的第一枚稳定变量。", next: "ending", condition: (s) => Boolean(s.progression?.ninthTurnRefinementStage === 2 && s.progression?.ninthTurnRefinementRoute === "limitless"), effect: (s) => finishNinthTurnRefinement(s, "limitless") },
      { label: "把九转成果藏在自己手里", tag: "九转·独行", description: "不替任何阵营解释九转，只让成果回到自己的命里。", next: "ending", condition: (s) => Boolean(s.progression?.ninthTurnRefinementStage === 2), effect: (s) => finishNinthTurnRefinement(s, "personal") },
      { label: "封存九转雏形，保留下一炉", tag: "保留火种", description: "不突破，暂时把九转雏形保存为后续原创内容接口。", next: "ending", condition: (s) => Boolean(s.progression?.ninthTurnRefinementStage === 2), effect: (s) => sealNinthTurnEmbryo(s) },
      { label: "退出试场，保留原文终点", tag: "返回", description: "不完成九转炼道，回到进入试场前的结算页。", next: "ending", condition: (s) => Boolean(s.progression?.ninthTurnRefinementStage >= 1), effect: (s) => { restoreNinthTurnRefinementEnding(s); return result("你把炉火留在身后，三尊战场的原文收录终点没有被改写。", "warn"); } }
    ]
  }
};

Object.assign(NODES, CONTINUATION_NODES, CONTINUATION_PACKAGE_2_NODES, NINTH_REFINEMENT_NODES);

const ROLE_NODE_IDS = ["opening", "awakening", "firstGu"];
ROLE_NODE_IDS.forEach((nodeId) => {
  const baseNode = NODES[nodeId];
  NODES[nodeId] = {
    ...baseNode,
    chapter: (s) => getRoleSceneField(s, nodeId, "chapter", baseNode.chapter),
    location: (s) => getRoleSceneField(s, nodeId, "location", baseNode.location),
    meta: (s) => getRoleSceneField(s, nodeId, "meta", baseNode.meta),
    title: (s) => getRoleSceneField(s, nodeId, "title", baseNode.title),
    intro: (s) => getRoleSceneField(s, nodeId, "intro", baseNode.intro),
    choices: (s) => getRoleSceneField(s, nodeId, "choices", baseNode.choices)
  };
});

const savedState = loadState();
let state = savedState || freshState("fangyuan");
let characterSelectionOpen = !savedState;
let metaProgression = loadMetaProgression();
let activeTab = "inventory";
let choiceInteractionLocked = false;
let animateLatestLogEntry = false;

if (state.ending?.id === "death" && !state.deathLegacy?.settled) {
  settleDeathLegacy(state);
  saveState(false);
}

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY) || localStorage.getItem(LEGACY_SAVE_KEY);
    if (!raw) return null;
    const saved = JSON.parse(raw);
    if (!saved || ![1, SAVE_VERSION].includes(saved.version) || !saved.stats || !saved.currentNode) return null;
    const legacy = saved.version === 1;
    saved.version = SAVE_VERSION;
    saved.characterId = saved.characterId || "fangyuan";
    const profile = getCharacterProfile(saved.characterId);
    saved.characterName = saved.characterName || profile.name;
    saved.characterTitle = saved.characterTitle || profile.title;
    saved.faction = saved.faction || profile.faction;
    saved.npcs = { ...createNpcState(saved.characterId), ...(saved.npcs || {}) };
    Object.values(saved.npcs).forEach((npc) => {
      npc.survival = npc.survival || npc.status || "在场";
      npc.goalProgress = typeof npc.goalProgress === "number" ? npc.goalProgress : 0;
      npc.endingStatus = npc.endingStatus || "pending";
    });
    saved.volumeState = saved.volumeState || createVolumeState();
    saved.volumeState.unlocked = saved.volumeState.unlocked || [1];
    saved.volumeState.completed = saved.volumeState.completed || [];
    saved.volumeState.history = saved.volumeState.history || [];
    saved.quests = { ...createInitialQuests(saved.characterId), ...(saved.quests || {}) };
    Object.values(QUEST_CATALOG)
      .filter((quest) => quest.volume === saved.volumeState.current && quest.availableTo.includes(saved.characterId))
      .forEach((quest) => {
        if (!saved.quests[quest.id]) saved.quests[quest.id] = createQuestState(quest.id, saved.history?.length || 0);
      });
    ensureProgression(saved);
    saved.progression.volumeCap = saved.volumeState.current || saved.progression.volumeCap || 1;
    if (legacy) saved.progression.legacySandbox = true;
    saved.npcEndings = { ...createNpcEndingState(), ...(saved.npcEndings || {}) };
    saved.lastCompletedVolume = saved.lastCompletedVolume || 0;
    saved.questHistory = saved.questHistory || [];
    saved.selectedFusion = saved.selectedFusion || [];
    saved.buffs = saved.buffs || { nextPower: 0 };
    saved.ownedGear = saved.ownedGear || ["boneKnife", "moonRobe", "jadeRing"];
    ensureRunSystems(saved);
    return saved;
  } catch (error) {
    return null;
  }
}

function saveState(showMessage = true) {
  if (characterSelectionOpen) {
    updateSaveHint("请先选择角色开始新局");
    return;
  }
  try {
    evaluateNpcEndings(state);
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
  animateLatestLogEntry = true;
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

function animateStoryCard(className, duration) {
  const card = document.querySelector(".story-card");
  if (!card) return;
  card.classList.remove(className);
  void card.offsetWidth;
  card.classList.add(className);
  window.setTimeout(() => card.classList.remove(className), duration);
}

function handleChoice(index) {
  if (state.ending || choiceInteractionLocked) return;
  const node = currentNode();
  const choices = nodeChoices(node, state);
  const choice = choices[index];
  if (!choice) return;
  if (!isChoiceAvailable(choice)) {
    pushLog(`选项受阻：${choiceReason(choice)}`, "warn");
    renderLog();
    animateStoryCard("is-choice-locked", 380);
    return;
  }
  const choiceText = `你选择了「${choice.label}」。`;
  const selectedButton = document.querySelector(`[data-choice="${index}"]`);
  choiceInteractionLocked = true;
  document.querySelectorAll(".choice-button").forEach((button) => {
    button.disabled = true;
  });
  selectedButton?.classList.add("is-choosing");
  pushLog(choiceText);
  renderLog();
  window.setTimeout(() => {
    try {
      const clockResult = advanceRunClock(state, Number(choice.actionCost) || 1);
      clockResult.logs.forEach((text) => pushLog(text, "warn"));
      const outcome = choice.effect ? choice.effect(state) : null;
      if (outcome) pushLog(typeof outcome === "string" ? outcome : outcome.text, typeof outcome === "string" ? "" : outcome.tone);
      state.history.push({ node: state.currentNode, choice: choice.label });
      const next = typeof choice.next === "function" ? choice.next(state) : choice.next;
      if (!state.ending && next) state.currentNode = next;
      if (!state.ending && state.currentNode === "vol4BodySwap" && state.progression?.volume4BodyExit) state.currentNode = "vol4Settlement";
      const previousLocation = resolveNodeField(node, "location", state);
      const nextLocation = resolveNodeField(NODES[state.currentNode], "location", state);
      if (!state.ending && previousLocation !== nextLocation) state.location = nextLocation || state.location;
      failExpiredQuests(state);
      checkAchievements();
      saveState(false);
      render();
      animateStoryCard("is-entering", 560);
    } finally {
      choiceInteractionLocked = false;
    }
  }, 280);
}

function useMove(id) {
  if (state.ending) return;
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
  const clockResult = advanceRunClock(state, 1);
  clockResult.logs.forEach((text) => pushLog(text, "warn"));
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
  if (state.ending) return;
  if (!state.ownedGear.includes(id)) return;
  const gear = getGear(id);
  const slot = gear.slot === "兵刃" ? "weapon" : gear.slot === "护具" ? "armor" : "accessory";
  state.equipment[slot] = id;
  pushLog(`你装备了「${gear.name}」。`, "good");
  saveState(false);
  render();
}

function toggleFusion(id, checked) {
  if (state.ending) return;
  if (checked && !state.selectedFusion.includes(id)) state.selectedFusion.push(id);
  if (!checked) state.selectedFusion = state.selectedFusion.filter((item) => item !== id);
  if (state.selectedFusion.length > 2) state.selectedFusion.shift();
  renderPanel();
}

function fuseSelected() {
  if (state.ending) return;
  if (state.selectedFusion.length !== 2) {
    pushLog("合炼需要先选中两只蛊虫。", "warn");
    render();
    return;
  }
  const fusion = performFusion(state, state.selectedFusion[0], state.selectedFusion[1]);
  pushLog(fusion.text, fusion.tone);
  if (fusion.tone === "good") {
    const clockResult = advanceRunClock(state, 1);
    clockResult.logs.forEach((text) => pushLog(text, "warn"));
  }
  checkAchievements();
  saveState(false);
  render();
}

function cultivate() {
  if (state.ending) return;
  const volume = state.volumeState?.current || 1;
  const rule = progressionRule(state);
  const cost = volume === 6 ? 12 : 4;
  if (state.inventory.yuan < cost) {
    pushLog("元石不足，无法维持闭关。", "warn");
    render();
    return;
  }
  state.inventory.yuan -= cost;
  const clockResult = advanceRunClock(state, 1);
  clockResult.logs.forEach((text) => pushLog(text, "warn"));
  const gains = volume === 6 ? { primeval: 7, will: 3, insight: 1 } : { primeval: 10, will: 5, insight: 1 };
  modify(state, gains);
  gainExp(state, rule.cultivationExp, "cultivation");
  pushLog(volume === 6
    ? "你在气潮余波中闭关一轮，先稳住仙窍裂纹。第六卷闭关消耗更高，只推进当前阶段的积累，不能替代九转炼道条件。"
    : "你闭关一轮，元海重新变得平滑，只推进当前阶段的积累，不能绕过卷内突破条件。", volume === 6 ? "warn" : "good");
  checkAchievements();
  saveState(false);
  render();
}

function rest() {
  if (state.ending) return;
  if (state.inventory.yuan < 2) {
    pushLog("元石不足，连一剂压住伤势的药汤都买不起。", "warn");
    render();
    return;
  }
  state.inventory.yuan -= 2;
  const clockResult = advanceRunClock(state, 1);
  clockResult.logs.forEach((text) => pushLog(text, "warn"));
  const recovery = Math.max(18, Math.floor(state.stats.maxHealth * 0.45));
  modify(state, { health: recovery, will: 7, primeval: 6 });
  state.worldState.unresolvedFailures = Math.max(0, state.worldState.unresolvedFailures - 1);
  state.worldState.enemyAlert = Math.max(0, state.worldState.enemyAlert - 1);
  pushLog("你花元石煎了一剂药汤，在屋檐下调息。伤势缓了一层，但还没有恢复到可以无视代价的程度。", "good");
  saveState(false);
  render();
}

function visitLocation(id) {
  if (state.ending) return;
  const place = LOCATION_CATALOG[id];
  if (!place || !place.condition(state)) {
    pushLog("这个地点暂时没有向你开放。", "warn");
    render();
    return;
  }
  const clockResult = advanceRunClock(state, 1);
  clockResult.logs.forEach((text) => pushLog(text, "warn"));
  let message = "";
  let tone = "good";
  if (id === "school") {
    state.flags.schoolVisited = true;
    if (!state.flags.schoolLessonTaken) {
      state.flags.schoolLessonTaken = true;
      modify(state, { insight: 3, will: 3 });
      if (state.characterId === "fangyuan") startQuest(state, "fangyuan_first_advantage");
      if (state.characterId === "bainingbing") startQuest(state, "bai_ice_trial");
      message = "你听完一堂关于蛊虫相生的课。先生没有替你增加一分修为，却指出了三处容易被忽略的代价。";
    } else {
      modify(state, { will: 2, insight: 1 });
      message = "学堂里已经换了新的课表。你没有再追逐境界，只把一条关于资源和伤势的笔记补进自己的账。";
    }
  }
  if (id === "clanVault") {
    state.flags.clanVaultVisited = true;
    if (!state.flags.clanVaultClaimed) {
      state.flags.clanVaultClaimed = true;
      state.inventory.materials += 1;
      modify(state, { reputation: 2, merit: 2 });
      message = "族库按你的权限发下一份蛊材。物资不多，却提醒你：家族给出的每一件东西都在等着回账。";
    } else if (state.inventory.yuan >= 2) {
      state.inventory.yuan -= 2;
      state.inventory.materials += 1;
      message = "你用两块元石换了一份普通蛊材。族库不会无限供养任何人，下一次兑换要等新的功绩。";
    } else {
      modify(state, { will: 2 });
      message = "族库的门再次合上。你没有足够元石，也没有新的功绩，只能先把这次查访记在心里。";
      tone = "warn";
    }
  }
  if (id === "taskHall") {
    state.flags.taskHallVisited = true;
    if (state.characterId === "fangyuan") startQuest(state, "fangyuan_first_advantage");
    if (state.characterId === "bainingbing") { startQuest(state, "bai_ice_trial"); startQuest(state, "bai_tie_pact"); }
    if (state.characterId === "shangxinci") { startQuest(state, "shang_caravan_rescue"); startQuest(state, "shang_trade_pact"); }
    modify(state, { insight: 2, reputation: 1 });
    message = "任务阁没有给你一条必胜的路，只把当前区域的委托和失败后果摊在桌上。你终于知道该为哪一件事预留行动。";
  }
  if (id === "tradingGround") {
    state.flags.tradingGroundVisited = true;
    if (state.inventory.materials >= 1) {
      state.inventory.materials -= 1;
      state.inventory.yuan += 4;
      modify(state, { reputation: 2, luck: 1 });
      message = "你把一份蛊材换成四块元石和一条商路传闻。交易扩大了选择，不会替你提升境界。";
    } else {
      modify(state, { insight: 2 });
      message = "你没有可供交换的蛊材，只在摊位间听见几句关于商队和魔道影子的传闻。";
      tone = "warn";
    }
  }
  if (id === "caravanCamp") {
    state.flags.caravanCampVisited = true;
    if (state.worldState.unresolvedFailures > 0 && state.inventory.materials >= 1) {
      state.inventory.materials -= 1;
      state.worldState.unresolvedFailures = Math.max(0, state.worldState.unresolvedFailures - 1);
      state.worldState.enemyAlert = Math.max(0, state.worldState.enemyAlert - 1);
      modify(state, { health: 20, will: 5 });
      message = "商队药师用一份蛊材替你处理伤口。失败留下的账没有消失，但至少不再继续恶化。";
    } else {
      updateRelationship(state, "weiyang", { affinity: 3, trust: 2, event: "回访商队营地" });
      modify(state, { reputation: 2, insight: 2 });
      message = "你在商队营地听完一轮路线变更。有人愿意为你留一盏灯，但下一次求援仍要付出真正的代价。";
    }
  }
  pushLog(message, tone);
  saveState(false);
  render();
}

function resolveLimitedEvent(eventId) {
  if (state.ending) return;
  if (!state.activeEvents.some((event) => event.id === eventId)) {
    pushLog("这件限时事件已经离开当前时间线。", "warn");
    render();
    return;
  }
  const clockResult = advanceRunClock(state, 1);
  clockResult.logs.forEach((text) => pushLog(text, "warn"));
  const outcome = resolveRunEvent(state, eventId);
  pushLog(outcome.text, outcome.tone);
  checkAchievements();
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
  if (state.ending) return;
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
  if (state.ending) return;
  if (!state.blessedLand) return;
  const clockResult = advanceRunClock(state, 1);
  clockResult.logs.forEach((text) => pushLog(text, "warn"));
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
      if ((state.volumeState?.current || 1) >= 3) grantImmortal(state, "residualMoon");
      pushLog("残月地灵接受了你的认主契约。", "good");
    }
  }
  checkAchievements();
  saveState(false);
  render();
}

function openCharacterSelect() {
  characterSelectionOpen = true;
  const input = $("#characterNameInput");
  if (input) input.value = "";
  updateSaveHint("请选择角色开始新局");
  render();
}

function startCharacterGame(characterId) {
  const profile = getCharacterProfile(characterId);
  const name = $("#characterNameInput")?.value.trim().slice(0, 16) || profile.name;
  state = freshState(profile.id, name);
  applyMetaUnlocks(state);
  characterSelectionOpen = false;
  activeTab = "inventory";
  pushLog(profile.welcome, "good");
  updateSaveHint("新局已开始 · 角色档案已建立");
  saveState(false);
  render();
}

function unlockMeta(id) {
  if (!state.ending || state.ending.id !== "death") return;
  const item = META_UNLOCK_CATALOG[id];
  const settlement = state.deathLegacy;
  if (!item || !settlement?.settled) return;
  settlement.claimedUnlocks = settlement.claimedUnlocks || [];
  if (isMetaUnlocked(id)) {
    pushLog(`「${item.name}」已经在更早的旅程中解锁。`, "warn");
    render();
    return;
  }
  if (settlement.claimedUnlocks.length >= 1) {
    pushLog("本次死亡结算只能带走一项遗产，下一次死亡后还可以继续选择。", "warn");
    render();
    return;
  }
  if (metaProgression.daoMarks < item.cost) {
    pushLog(`道痕不足，解锁「${item.name}」还需要 ${item.cost - metaProgression.daoMarks} 道痕。`, "warn");
    render();
    return;
  }
  metaProgression.daoMarks -= item.cost;
  metaProgression.unlocked.push(id);
  settlement.claimedUnlocks.push(id);
  saveMetaProgression();
  pushLog(`跨局遗产已解锁：${item.name}。下一局开始时生效。`, "good");
  saveState(false);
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
    characterSelectionOpen = true;
    render();
    return;
  }
  state = saved;
  characterSelectionOpen = false;
  updateSaveHint("已读取本地存档");
  render();
}

function renderCharacterSelect() {
  const overlay = $("#characterSelect");
  const cards = $("#characterCards");
  if (!overlay || !cards) return;
  overlay.classList.toggle("hidden", !characterSelectionOpen);
  if (!characterSelectionOpen) return;
  const note = overlay.querySelector(".character-select-note");
  if (note) note.textContent = `跨局道痕：${metaProgression.daoMarks} · 永久解锁：${metaProgression.unlocked.length} / ${Object.keys(META_UNLOCK_CATALOG).length}。死亡越深入，下一局可携带的遗产越多。`;
  cards.innerHTML = Object.values(CHARACTER_PROFILES).map((profile) => {
    const initial = profile.initial || {};
    const stats = initial.stats || {};
    const aperture = initial.aperture || {};
    const rank = stats.rank || 1;
    return `<button class="character-card" data-character="${escapeHtml(profile.id)}">
      <span class="character-card-top"><span class="character-avatar">${escapeHtml(profile.avatar)}</span><span><strong>${escapeHtml(profile.name)}</strong><small>${escapeHtml(profile.title)}</small></span><span class="character-rank">${escapeHtml(RANK_NAMES[rank])}</span></span>
      <span class="character-summary">${escapeHtml(profile.summary)}</span>
      <span class="character-tags">${profile.tags.map((tag) => `<span>${escapeHtml(tag)}</span>`).join("")}</span>
      <span class="character-meta"><span>${escapeHtml(profile.startHint)}</span><span>${escapeHtml(aperture.grade || "丙等")} · 好感起点 ${stats.reputation || 0}</span></span>
      <span class="character-select-cta">选择此角色 <b>→</b></span>
    </button>`;
  }).join("");
}

function renderStats() {
  const s = state.stats;
  const profile = getCharacterProfile(state.characterId);
  const bodyStatus = state.progression?.supremeImmortalBody ? " · 至尊仙体" : state.progression?.immortalZombie ? " · 六转仙僵" : "";
  $("#nameValue").textContent = state.playerName;
  $("#playerName").value = state.playerName;
  $("#characterRoleValue").textContent = profile.name;
  $("#characterTitleValue").textContent = `${profile.title} · ${profile.faction}${bodyStatus}`;
  $("#characterAvatarValue").textContent = profile.avatar;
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
  $("#dungeonValue").textContent = `${state.dungeonClears.length} / ${availableDungeonCount(state)}`;
}

function renderScene() {
  if (state.ending) {
    const deathEnding = state.ending.id === "death";
    evaluateNpcEndings(state);
    const independentEndings = Object.values(state.npcEndings || {}).filter((ending) => ending.status === "achieved").length;
    const nextVolume = state.volumeState?.current;
    const nextVolumeInfo = VOLUME_CATALOG.find((volume) => volume.id === nextVolume);
    const canContinue = !deathEnding && ((nextVolume === 2 && state.lastCompletedVolume === 1)
      || (nextVolume === 3 && state.lastCompletedVolume === 2)
      || (nextVolume === 4 && state.lastCompletedVolume === 3)
      || (nextVolume === 5 && state.lastCompletedVolume === 4)
      || (nextVolume === 6 && state.lastCompletedVolume === 5));
    const continuation = canContinue
      ? `<button class="choice-button" data-action="continueVolume"><span class="choice-number">→</span><span class="choice-content"><strong>进入第${nextVolume}卷 · ${escapeHtml(nextVolumeInfo?.subtitle || "下一段旅程")}</strong><small>继承本局的角色、资源、关系和上一卷战后状态。</small></span><span class="choice-tag">续卷</span></button>`
      : "";
    const canStartContinuation = Boolean(state.progression?.originalEndpointReached && state.lastCompletedVolume === 6 && !state.progression?.continuationEndpoint);
    const continuationPackageButton = canStartContinuation
      ? `<button class="choice-button" data-action="startContinuation"><span class="choice-number">✦</span><span class="choice-content"><strong>${escapeHtml(CONTINUATION_PACKAGE.title)}</strong><small>${escapeHtml(CONTINUATION_PACKAGE.label)} · 从三尊战场余波开始新的原创分支。</small></span><span class="choice-tag">原创续写</span></button>`
      : "";
    const canStartContinuation2 = Boolean(state.progression?.originalEndpointReached && state.lastCompletedVolume === 6 && state.progression?.continuationEndpoint && !state.progression?.continuationPack2Endpoint);
    const continuationPackage2Button = canStartContinuation2
      ? `<button class="choice-button" data-action="startContinuation2"><span class="choice-number">✦</span><span class="choice-content"><strong>${escapeHtml(CONTINUATION_PACKAGE_2.title)}</strong><small>${escapeHtml(CONTINUATION_PACKAGE_2.label)} · 承接第一包的第二道标与边界回响。</small></span><span class="choice-tag">原创续写</span></button>`
      : "";
    const canStartNinthRefinement = Boolean(state.progression?.originalEndpointReached && state.lastCompletedVolume === 6 && state.stats.rank >= 8 && !state.progression?.ninthTurnRefinementComplete);
    const ninthRefinementButton = canStartNinthRefinement
      ? `<button class="choice-button" data-action="startNinthRefinement"><span class="choice-number">✦</span><span class="choice-content"><strong>九转炼道试场·万道熔炉</strong><small>原创玩法，不改变第六卷原文收录终点；需要八转巅峰、资源和真实炼道代价。</small></span><span class="choice-tag">原创炼道</span></button>`
      : "";
    const deathLegacy = deathEnding ? state.deathLegacy : null;
    const legacySources = deathLegacy?.sources?.map((source) => `${source.label} +${source.value}`).join(" · ") || "这段旅程留下了无法抹去的痕迹";
    const claimedUnlocks = deathLegacy?.claimedUnlocks || [];
    const legacyRows = deathLegacy?.settled
      ? Object.values(META_UNLOCK_CATALOG).map((item) => {
        const unlocked = isMetaUnlocked(item.id);
        const chosen = claimedUnlocks.includes(item.id);
        const roleLocked = item.role && item.role !== state.characterId;
        const unavailable = unlocked || chosen || claimedUnlocks.length >= 1 || metaProgression.daoMarks < item.cost;
        const status = unlocked ? "已永久解锁" : chosen ? "本局已选择" : claimedUnlocks.length >= 1 ? "本局已选其他遗产" : metaProgression.daoMarks < item.cost ? `还需 ${item.cost - metaProgression.daoMarks} 道痕` : roleLocked ? "其他角色开局生效" : `消耗 ${item.cost} 道痕`;
        return `<button class="choice-button legacy-choice${unavailable ? " is-locked" : ""}" data-action="unlockMeta" data-unlock="${escapeHtml(item.id)}"><span class="choice-number">✦</span><span class="choice-content"><strong>${escapeHtml(item.name)}</strong><small>${escapeHtml(item.description)} · ${status}</small></span><span class="choice-tag">${escapeHtml(item.type)}</span></button>`;
      }).join("")
      : "";
    const deathLegacyPanel = deathLegacy?.settled
      ? `<section class="death-legacy-panel"><div class="death-legacy-heading"><strong>死亡遗产 · 本局获得 ${deathLegacy.daoMarks} 道痕</strong><span>可用道痕 ${metaProgression.daoMarks}</span></div><p>你可以把这次旅程的一部分痕迹带到下一局。每次死亡结算只能选择一项，已解锁的遗产会永久保留。</p><small class="death-legacy-sources">留下痕迹：${escapeHtml(legacySources)}</small><div class="death-legacy-list">${legacyRows}</div></section>`
      : "";
    const packageStatus = state.progression?.continuationPack2Endpoint
      ? ` · ${CONTINUATION_PACKAGE_2.title}已完成`
      : state.progression?.continuationPack2Started
        ? ` · ${CONTINUATION_PACKAGE_2.title}进行中`
        : state.progression?.continuationEndpoint
          ? ` · ${CONTINUATION_PACKAGE.title}已完成`
          : state.progression?.continuationPackStarted
            ? ` · ${CONTINUATION_PACKAGE.title}进行中`
            : "";
    const refinementStatus = state.progression?.ninthTurnRefinementComplete
      ? " · 原创九转炼道已完成"
      : state.progression?.ninthTurnRefinementStarted
        ? " · 原创九转炼道进行中"
        : "";
    $("#locationValue").textContent = state.location;
    $("#locationMeta").textContent = deathEnding ? "本轮旅程 · 角色已死亡" : "本轮旅程 · 结局已落子";
    $("#chapterKicker").textContent = deathEnding ? "终局 · 死亡结算" : "终局 · 多分支结局";
    $("#sceneTitle").textContent = state.ending.title;
    const volumeProgressText = state.lastCompletedVolume ? `已完成第 ${state.lastCompletedVolume} 卷` : "尚未完成任何一卷";
    $("#sceneCopy").innerHTML = `<p>${escapeHtml(state.ending.subtitle)}</p><p>${escapeHtml(state.ending.text)}</p><p class="scene-emphasis">六卷进度：${volumeProgressText}，当前开放第 ${state.volumeState?.current || 1} 卷${packageStatus}${refinementStatus}。NPC 独立结局达成：${independentEndings} 个。</p>`;
    $("#choices").innerHTML = `${continuation}${continuationPackageButton}${continuationPackage2Button}${ninthRefinementButton}${deathLegacyPanel}<button class="choice-button" data-action="newGame"><span class="choice-number">↻</span><span class="choice-content"><strong>带着本局记忆重新开局</strong><small>保留旧存档，尝试另一条路线。</small></span><span class="choice-tag">重开</span></button>`;
    const quickActions = document.querySelector(".quick-actions");
    if (quickActions) quickActions.classList.toggle("hidden", deathEnding);
    const banner = $("#endingBanner");
    banner.classList.remove("hidden");
    banner.innerHTML = `<h3>${escapeHtml(state.ending.title)}</h3><p>${escapeHtml(state.ending.subtitle)}</p><span class="ending-meta">${escapeHtml(state.ending.tone)} · NPC 独立结局 ${independentEndings} 个 · 已解锁成就 ${state.achievements.length} / ${ACHIEVEMENTS.length}</span>`;
    renderConditionPanel([]);
    renderLog();
    return;
  }
  const node = currentNode();
  const location = resolveNodeField(node, "location", state);
  const meta = resolveNodeField(node, "meta", state);
  const chapter = resolveNodeField(node, "chapter", state);
  const title = resolveNodeField(node, "title", state);
  const intro = resolveNodeField(node, "intro", state);
  const choices = nodeChoices(node, state);
  renderConditionPanel(choices);
  state.location = location;
  $("#locationValue").textContent = location;
  $("#locationMeta").textContent = meta;
  $("#chapterKicker").textContent = chapter;
  $("#sceneTitle").textContent = title;
  $("#sceneCopy").innerHTML = intro;
  $("#endingBanner").classList.add("hidden");
  const quickActions = document.querySelector(".quick-actions");
  if (quickActions) quickActions.classList.remove("hidden");
  $("#choices").innerHTML = choices.map((choice, index) => {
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
  const logElement = $("#storyLog");
  logElement.innerHTML = state.sceneLog.length
    ? state.sceneLog.map((entry, index) => `<div class="log-entry ${entry.tone || ""}${animateLatestLogEntry && index === state.sceneLog.length - 1 ? " is-new" : ""}">${escapeHtml(entry.text)}</div>`).join("")
    : `<div class="log-entry">你的故事从这里开始。系统会记录最近的选择与后果。</div>`;
  const countElement = $("#storyLogCount");
  if (countElement) countElement.textContent = `${state.sceneLog.length} 条`;
  logElement.scrollTop = logElement.scrollHeight;
  animateLatestLogEntry = false;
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
  const bodyStatus = state.progression?.supremeImmortalBody ? "至尊仙体已完成换身" : state.progression?.immortalZombie ? "当前仍为六转仙僵之身" : "尚未进入仙道肉身路线";
  $("#systemPanel").innerHTML = `<div class="panel-title"><strong>仙蛊系统</strong><span>唯一性·高风险</span></div><p class="panel-note">仙蛊不能像凡蛊一样批量取得。六转之后，空窍、仙元与福地会成为新的门槛。副本中的残蜕可以提前改变你的命数，但不等同于完整仙蛊。</p><div class="item-list">${rows || '<div class="empty-panel">当前还没有仙蛊。修为达到六转，或探索高危副本后再来查看。</div>'}</div><div class="fusion-box"><p>仙凡门槛</p><span class="locked-text">当前修为：${RANK_NAMES[state.stats.rank]} · ${state.stats.rank >= 6 ? "已跨入仙道" : "仍在凡道"} · ${bodyStatus}</span></div>`;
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

function renderNPCs() {
  evaluateNpcEndings(state);
  const endingStatusText = { achieved: "可达成", pending: "条件未齐", failed: "已失效" };
  const rows = Object.entries(state.npcs || {}).map(([id, relationship]) => {
    const npc = NPC_CATALOG[id];
    if (!npc) return "";
    const ending = Object.values(NPC_ENDING_CATALOG).find((item) => item.npcId === id);
    const endingState = ending ? state.npcEndings?.[ending.id] : null;
    const endingConditions = ending ? ending.conditions.map((condition, index) => {
      const met = endingState?.conditions?.[index]?.met ?? Boolean(condition.test(state));
      return `<span class="npc-condition ${met ? "met" : ""}">${met ? "✓" : "○"} ${escapeHtml(condition.label)}</span>`;
    }).join("") : "";
    const affinity = clamp(relationship.affinity, -100, 100);
    const affinityWidth = clamp((affinity + 100) / 2, 0, 100);
    const affinityTone = affinity < 0 ? "negative" : "positive";
    return `<div class="npc-row"><span class="npc-avatar">${escapeHtml(npc.avatar)}</span><div class="npc-main"><div class="npc-top"><strong>${escapeHtml(npc.name)}</strong><span class="pill">${escapeHtml(relationship.relation)}</span></div><small>${escapeHtml(npc.faction)} · ${escapeHtml(npc.stance)}</small><p>${escapeHtml(relationship.note)}</p><span class="npc-event">最近：${escapeHtml(relationship.lastEvent || "开局")} · 生存：${escapeHtml(relationship.survival || "在场")}</span><div class="npc-ending"><div><strong>独立结局：${escapeHtml(ending?.title || "待建立")}</strong><span class="npc-ending-status ${endingState?.status || "pending"}">${endingStatusText[endingState?.status] || "待建立"}</span></div><small>${escapeHtml(ending?.goal || "该人物暂未建立独立结局条件。")}</small><div class="npc-conditions">${endingConditions}</div></div></div><div class="npc-side"><strong>${relationship.affinity > 0 ? "+" : ""}${relationship.affinity}</strong><small>好感 · 信任 ${relationship.trust > 0 ? "+" : ""}${relationship.trust}</small><div class="affinity-track ${affinityTone}"><span style="width:${affinityWidth}%"></span></div><em>${escapeHtml(relationshipTier(affinity))} · 目标 ${relationship.goalProgress || 0}%</em></div></div>`;
  }).join("");
  $("#systemPanel").innerHTML = `<div class="panel-title"><strong>人物关系谱</strong><span>${Object.keys(state.npcs || {}).length} 位关键人物</span></div><p class="panel-note">关系不会只由好感决定。信任影响救援与交易，立场会在师徒、同盟、背叛和正道调查之间留下分叉。</p><div class="npc-list">${rows || '<div class="empty-panel">暂时没有可追踪的人物。</div>'}</div>`;
}

function renderQuests() {
  const quests = Object.values(QUEST_CATALOG).filter((quest) => quest.availableTo.includes(state.characterId));
  const volumeState = state.volumeState || createVolumeState();
  const statusText = { active: "进行中", completed: "已完成", failed: "已失败", undiscovered: "未触发", locked: "未开放" };
  const rows = quests.map((definition) => {
    const quest = state.quests?.[definition.id];
    const isLocked = definition.volume > 1 && !volumeState.unlocked.includes(definition.volume);
    const status = quest?.status || (isLocked ? "locked" : "undiscovered");
    const progress = quest ? Math.round(quest.progress * 100) : 0;
    const npc = NPC_CATALOG[definition.npcId];
    const volume = VOLUME_CATALOG.find((item) => item.id === definition.volume);
    const deadline = status === "active" && quest.expiresAfter ? `限时 · ${Math.max(0, quest.expiresAfter - (state.history.length - quest.startedAt))}幕` : "";
    const stateHint = status === "locked" ? `解锁条件：${definition.unlockText || volume?.gate || "完成上一卷"}` : deadline || (status === "completed" ? "分支已落子" : status === "failed" ? "错过窗口" : status === "undiscovered" ? "等待触发" : "已接取");
    return `<div class="quest-row ${status}"><div class="quest-top"><strong>${escapeHtml(definition.title)}</strong><span class="quest-volume">卷${definition.volume} · ${escapeHtml(volume?.subtitle || "")}</span><span class="quest-type">${escapeHtml(definition.type)}</span><span class="quest-status">${statusText[status]}</span></div><p>${escapeHtml(definition.goal)}</p><div class="quest-meta"><span>关联：${escapeHtml(npc?.name || "未知人物")}</span><span>奖励：${escapeHtml(definition.reward)}</span><span>${escapeHtml(stateHint)}</span></div><div class="quest-progress"><span style="width:${progress}%"></span></div></div>`;
  }).join("");
  const completed = quests.filter((quest) => state.quests?.[quest.id]?.status === "completed").length;
  $("#systemPanel").innerHTML = `<div class="panel-title"><strong>六卷任务链</strong><span>当前第 ${volumeState.current} 卷 · ${completed} / ${quests.length} 已完成</span></div><p class="panel-note">主线推动六卷剧情，支线改变阵营往来，隐藏任务则会把 NPC 的独立结局条件提前写入本局。灰色任务会在上一卷卷末存档后解锁。</p><div class="quest-list">${rows || '<div class="empty-panel">当前角色暂无任务。</div>'}</div>`;
}

function renderVolumes() {
  const volumeState = state.volumeState || createVolumeState();
  const rows = VOLUME_CATALOG.map((volume) => {
    const quests = Object.values(QUEST_CATALOG).filter((quest) => quest.volume === volume.id && quest.availableTo.includes(state.characterId));
    const completed = quests.filter((quest) => state.quests?.[quest.id]?.status === "completed").length;
    const unlocked = volumeState.unlocked.includes(volume.id);
    const complete = volumeState.completed.includes(volume.id);
    const status = complete ? "已完成" : unlocked ? (volumeState.current === volume.id ? "当前卷" : "已开放") : "未开放";
    const pace = complete
      ? `本卷行动 ${state.progression?.volumeActionCounts?.[volume.id] || 0} 次`
      : volumeState.current === volume.id ? volumePaceHint(state, volume.id) : "";
    return `<div class="volume-row ${complete ? "completed" : unlocked ? "active" : "locked"}"><div class="volume-top"><span class="volume-number">${volume.id}</span><div><strong>第${volume.id}卷 · ${escapeHtml(volume.title)}</strong><small>${escapeHtml(volume.subtitle)} · ${escapeHtml(volume.location)}</small></div><span class="volume-status">${status}</span></div><p>${escapeHtml(volume.goal)}</p><div class="volume-meta"><span>任务 ${completed} / ${quests.length} 完成</span><span>${escapeHtml(unlocked ? volume.gate : `前置：${volume.gate}`)}</span>${pace ? `<span>${escapeHtml(pace)}</span>` : ""}</div><div class="volume-progress"><span style="width:${quests.length ? (completed / quests.length) * 100 : 0}%"></span></div></div>`;
  }).join("");
  $("#systemPanel").innerHTML = `<div class="panel-title"><strong>六卷路线图</strong><span>当前第 ${volumeState.current} 卷</span></div><p class="panel-note">卷末存档会解锁下一卷任务包。第六卷只推进至原文收录的“三尊战星宿”检查点，不生成未经资料确认的后续结局。</p><div class="volume-list">${rows}</div>`;
}

function renderAchievements() {
  const rows = ACHIEVEMENTS.map((achievement) => {
    const unlocked = state.achievements.includes(achievement.id);
    return `<div class="achievement ${unlocked ? "unlocked" : ""}"><span class="achievement-icon">${unlocked ? "✦" : "◇"}</span><span><strong>${escapeHtml(achievement.name)}</strong><small>${escapeHtml(unlocked ? achievement.text : "尚未解锁 · " + achievement.text)}</small></span></div>`;
  }).join("");
  $("#systemPanel").innerHTML = `<div class="panel-title"><strong>成就图谱</strong><span>${state.achievements.length} / ${ACHIEVEMENTS.length}</span></div><div class="item-list">${rows}</div>`;
}

function renderLocations() {
  ensureRunSystems(state);
  const rows = Object.values(LOCATION_CATALOG).map((place) => {
    const available = place.condition(state);
    const events = state.activeEvents.filter((event) => event.location === place.id);
    const eventButtons = events.map((event) => `<button class="button button-small event-button" data-event-action="${escapeHtml(event.id)}">响应「${escapeHtml(event.title)}」 · ${Math.max(0, event.expiresAt - state.runClock.day + 1)}日内</button>`).join("");
    return `<div class="location-row ${available ? "" : "locked"}"><div class="location-main"><div class="location-row-top"><strong>${escapeHtml(place.name)}</strong><span class="pill">${escapeHtml(place.tag)}</span></div><small>${escapeHtml(place.location)}</small><p>${escapeHtml(available ? place.description : "当前卷目还没有开放这里的往来。")}</p></div><div class="location-side">${available ? `<button class="button button-small button-ghost" data-location-action="${escapeHtml(place.id)}">访问</button>${eventButtons}` : "未开放"}</div></div>`;
  }).join("");
  const eventText = state.activeEvents.length ? `限时事件 ${state.activeEvents.length} 件 · 处理后会记录关系、资源与警戒变化` : "当前没有限时事件，行动日推进后会出现新的请求。";
  $("#systemPanel").innerHTML = `<div class="panel-title"><strong>可回访地点</strong><span>第 ${state.runClock.day} 日 · ${state.runClock.action} / ${state.runClock.actionsPerDay} 行动</span></div><p class="panel-note">${eventText}</p><div class="location-alert">敌人警戒 ${state.worldState.enemyAlert} · 未处理失败 ${state.worldState.unresolvedFailures}</div><div class="location-list">${rows}</div>`;
}

function renderActionStatus() {
  const element = $("#actionStatus");
  if (!element) return;
  if (state.ending) {
    element.classList.add("hidden");
    return;
  }
  ensureRunSystems(state);
  const remaining = state.runClock.actionsPerDay - state.runClock.action;
  element.classList.remove("hidden");
  element.innerHTML = `<span>第 ${state.runClock.day} 日 · 行动 ${state.runClock.action} / ${state.runClock.actionsPerDay}</span><strong>还可行动 ${remaining} 次</strong><span>每次行动都会推进事件、警戒或关系状态。</span>`;
}

function renderConditionPanel(choices) {
  const element = $("#conditionPanel");
  if (!element) return;
  if (state.ending) {
    element.classList.add("hidden");
    element.innerHTML = "";
    return;
  }
  const locked = choices.filter((choice) => !isChoiceAvailable(choice)).slice(0, 2);
  const eventHints = state.activeEvents.slice(0, 2).map((event) => `限时：${event.title} · ${Math.max(0, event.expiresAt - state.runClock.day + 1)}日内`).join("；");
  const lockedHints = locked.map((choice) => choiceReason(choice)).join("；");
  const hints = [eventHints, lockedHints ? `可推动方向：${lockedHints}` : "当前选项均可尝试"].filter(Boolean);
  element.classList.remove("hidden");
  element.innerHTML = `<span class="condition-label">当前推进</span><span>${escapeHtml(hints.join(" · "))}</span>`;
}

function renderPanel() {
  document.querySelectorAll(".tab-button").forEach((button) => button.classList.toggle("active", button.dataset.tab === activeTab));
  if (activeTab === "inventory") renderInventory();
  if (activeTab === "immortal") renderImmortal();
  if (activeTab === "moves") renderMoves();
  if (activeTab === "blessed") renderBlessed();
  if (activeTab === "npcs") renderNPCs();
  if (activeTab === "quests") renderQuests();
  if (activeTab === "volumes") renderVolumes();
  if (activeTab === "achievements") renderAchievements();
  if (activeTab === "locations") renderLocations();
}

function render() {
  ensureRunSystems(state);
  evaluateNpcEndings(state);
  renderCharacterSelect();
  renderStats();
  renderActionStatus();
  renderScene();
  renderPanel();
}

document.addEventListener("click", (event) => {
  const character = event.target.closest("[data-character]");
  if (character) {
    startCharacterGame(character.dataset.character);
    return;
  }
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
  const location = event.target.closest("[data-location-action]");
  if (location) {
    visitLocation(location.dataset.locationAction);
    return;
  }
  const eventAction = event.target.closest("[data-event-action]");
  if (eventAction) {
    resolveLimitedEvent(eventAction.dataset.eventAction);
    return;
  }
  const action = event.target.closest("[data-action]");
  if (!action) return;
  const name = action.dataset.action;
  if (name === "save") saveState();
  if (name === "load") loadSavedGame();
  if (name === "newGame") openCharacterSelect();
  if (name === "unlockMeta") unlockMeta(action.dataset.unlock);
  if (name === "continueVolume") continueVolume();
  if (name === "startContinuation") startContinuationPackage();
  if (name === "startContinuation2") startContinuationPackage2();
  if (name === "startNinthRefinement") startNinthTurnRefinement();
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
