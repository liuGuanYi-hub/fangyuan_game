const SAVE_KEY = "qingmao_mud_save_v2";
const LEGACY_SAVE_KEY = "qingmao_mud_save_v1";
const SAVE_VERSION = 2;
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
  1: { maxRank: 3, maxStage: 3, expScale: 0.42 },
  2: { maxRank: 4, maxStage: 3, maxStageByRank: { 4: 0 }, expScale: 0.5 },
  3: { maxRank: 6, maxStage: 3, expScale: 0.8 },
  4: { maxRank: 7, maxStage: 3, expScale: 0.9 },
  5: { maxRank: 8, maxStage: 3, expScale: 1 },
  6: { maxRank: 9, maxStage: 3, expScale: 1 }
};

function progressionRule(s) {
  return PROGRESSION_RULES[s?.volumeState?.current || 1] || PROGRESSION_RULES[1];
}

function maxStageFor(s, rank = s.stats.rank) {
  const rule = progressionRule(s);
  return rule.maxStageByRank?.[rank] ?? rule.maxStage;
}

function ensureProgression(s) {
  s.progression = {
    volumeCap: s.volumeState?.current || 1,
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
    ...(s.progression || {})
  };
  s.progression.milestones = s.progression.milestones || [];
  s.progression.breakthroughPrepCount = s.progression.breakthroughPrepCount || 0;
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
  jadeBone: { name: "玉骨蛊", rank: 3, type: "凡蛊", school: "力道·防御", icon: "甲", power: 30, text: "白玉入骨，令肉身与空窍互相承托。" }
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

const NPC_CATALOG = {
  fangyuan: { id: "fangyuan", name: "方源", avatar: "源", faction: "古月山寨·游离者", stance: "冷静观望", text: "永远在把别人今天的选择，换算成自己明天的筹码。" },
  bainingbing: { id: "bainingbing", name: "白凝冰", avatar: "冰", faction: "白家山寨·战斗者", stance: "危险游离", text: "她把每一次濒死都当作确认自我的方式。" },
  shangxinci: { id: "shangxinci", name: "商心慈", avatar: "慈", faction: "商队与商家城·经营者", stance: "善意中立", text: "她相信人心可以成为一支队伍的护城河。" },
  guyue_fangzheng: { id: "guyue_fangzheng", name: "古月方正", avatar: "正", faction: "古月山寨·学堂", stance: "家族成长", text: "他在兄长的阴影和家族的期待之间寻找自己的名字。" },
  tie_ruonan: { id: "tie_ruonan", name: "铁若男", avatar: "铁", faction: "正道势力·铁家", stance: "追查真相", text: "她相信证据与责任，却也必须面对正道规则的裂缝。" },
  weiyang: { id: "weiyang", name: "魏央", avatar: "魏", faction: "商家城·护卫", stance: "可靠审慎", text: "他会先观察你如何对待弱者，再决定是否把后背交给你。" },
  heiloulan: { id: "heiloulan", name: "黑楼兰", avatar: "黑", faction: "北原·黑家与王庭", stance: "复仇强硬", text: "她把王庭当作复仇的棋盘，也把每一名盟友的底线记在心里。" },
  taibai_yunsheng: { id: "taibai_yunsheng", name: "太白云生", avatar: "白", faction: "北原·散修", stance: "守护中立", text: "他不愿用别人的死换自己的仙途，却总被局势逼着选择先救谁。" },
  mo_ya: { id: "mo_ya", name: "墨瑶意志", avatar: "墨", faction: "真阳楼·残意", stance: "执念利用", text: "她藏在真传与楼层之间，愿意用半真半假的记忆换取一次重见天日。" }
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

const VOLUME_QUESTS = {
  volume2_caravan: { id: "volume2_caravan", title: "商队出山", type: "卷主线", volume: 2, npcId: "shangxinci", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "护送商队穿过白骨山，决定救援、交易或夺取货物。", reward: "商家城入口与商心慈关系线", unlockText: "第一卷卷末存档", expiresAfter: null },
  volume2_three_kings: { id: "volume2_three_kings", title: "三王传承与狐仙福地", type: "卷主线", volume: 2, npcId: "bainingbing", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "完成三王传承竞争，取得狐仙福地的稳定入口。", reward: "力道路线、定仙游与福地经营", unlockText: "完成商队出山", expiresAfter: null },
  volume3_wangting: { id: "volume3_wangting", title: "常山阴的王庭棋局", type: "卷主线", volume: 3, npcId: "weiyang", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "在北原建立常山阴身份，处理部落、王庭和个人真名的冲突。", reward: "北原身份与战争声望", unlockText: "取得狐仙福地入口", expiresAfter: null },
  volume3_true_sun: { id: "volume3_true_sun", title: "真阳楼崩解", type: "卷主线", volume: 3, npcId: "tie_ruonan", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "在多方争夺中摧毁八十八角真阳楼，选择公开、偷取或牺牲。", reward: "六转仙僵与智慧蛊助力", unlockText: "完成王庭棋局", expiresAfter: null },
  volume4_shadow: { id: "volume4_shadow", title: "影宗与仙僵困局", type: "卷主线", volume: 4, npcId: "fangyuan", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "处理僵盟、梦境和影宗残部的交易，找到摆脱仙僵的解法。", reward: "至尊仙胎蛊线索", unlockText: "真阳楼战后存档", expiresAfter: null },
  volume4_immortal_body: { id: "volume4_immortal_body", title: "义天山换身", type: "卷主线", volume: 4, npcId: "bainingbing", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "在义天山大战中完成至尊仙胎蛊夺取与身体置换。", reward: "至尊仙体与影宗追杀状态", unlockText: "完成影宗与仙僵困局", expiresAfter: null },
  volume5_fate_war: { id: "volume5_fate_war", title: "宿命终战", type: "卷主线", volume: 5, npcId: "tie_ruonan", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "组织五域人意，承受天意与天庭围剿，推动宿命蛊毁灭。", reward: "五域界壁消散与第六卷入口", unlockText: "拥有至尊仙体", expiresAfter: null },
  volume5_human_will: { id: "volume5_human_will", title: "五域人意盟约", type: "支线", volume: 5, npcId: "shangxinci", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "用救援、交易和阵营信誉建立跨域人意网络。", reward: "NPC 生存率与大爱盟分支", unlockText: "宿命终战进行中", expiresAfter: null },
  volume6_crazy_demon: { id: "volume6_crazy_demon", title: "气潮与疯魔窟", type: "卷主线", volume: 6, npcId: "weiyang", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "穿过气潮和疯魔窟，争夺尊者复活所需的战场主动权。", reward: "尊者级战场权限", unlockText: "宿命蛊毁灭", expiresAfter: null },
  volume6_three_venerables: { id: "volume6_three_venerables", title: "三尊战场", type: "卷主线", volume: 6, npcId: "fangyuan", availableTo: ["fangyuan", "bainingbing", "shangxinci"], goal: "在三尊动态关系中推进至方源、巨阳战星宿的原文收录节点。", reward: "六卷版本检查点，不生成伪造的原文结局", unlockText: "完成气潮与疯魔窟", expiresAfter: null }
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
  relationship.lastEvent = changes.event || "新的选择";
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
  if (!s.volumeState.completed.includes(volume)) {
    s.volumeState.completed.push(volume);
    s.volumeState.history.push({ volume, at: s.history.length });
  }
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
      wisdomGuSupport: false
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
  return true;
}

function gainExp(s, amount, source = "story") {
  ensureProgression(s);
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

function resolveBattle(s, enemyName, enemyPower, reward) {
  const power = battlePower(s);
  const roll = Math.floor(Math.random() * 9);
  const volume = s.volumeState?.current || 1;
  const stagePressure = volume === 1
    ? (s.stats.rank === 1 ? 6 : s.stats.rank === 2 ? 10 : 14)
    : volume === 2 ? 10 : 0;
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
  if (!state.ending) return;
  const nextVolume = state.volumeState?.current;
  const nextNode = nextVolume === 2 && state.lastCompletedVolume === 1
    ? "vol2Caravan"
    : nextVolume === 3 && state.lastCompletedVolume === 2
      ? "vol3BlessedLand"
      : null;
  if (!nextNode) {
    pushLog("下一卷任务已经记录，但对应剧情节点还没有在本版本开放。", "warn");
    render();
    return;
  }
  state.ending = null;
  state.currentNode = nextNode;
  state.returnNode = nextNode;
  state.location = resolveNodeField(NODES[nextNode], "location", state);
  pushLog(nextVolume === 2 ? "你沿着卷末存档进入第二卷：南疆商队已经在雨里等你。" : "你沿着狐仙福地的资源潮汐进入第三卷：北原的风正在等待一个新的身份。", "good");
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

function nodeChoices(node, stateValue) {
  const choices = resolveNodeField(node, "choices", stateValue) || [];
  return stateValue.currentNode === "moonwell" ? [...choices, ...relationshipChoices(stateValue)] : choices;
}

function finishVolumeCheckpoint(s, volume, ending) {
  completeVolume(s, volume);
  s.lastCompletedVolume = volume;
  evaluateNpcEndings(s);
  s.ending = ending;
  s.currentNode = "ending";
  s.location = ending.location || VOLUME_CATALOG.find((item) => item.id === volume)?.location || s.location;
  return result(`第${volume}卷卷末存档已写入：${ending.title}。第${volume + 1}卷任务包已开放。`, "good");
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

function finishThirdVolumeRoute(s, route) {
  const progression = ensureProgression(s);
  if (!progression.immortalZombie || s.stats.rank < 6 || !s.flags.trueSunDestroyed) return result("真阳楼的残局还没有结算，你还不能带着六转仙僵和北原战后状态离开。", "warn");
  advanceQuest(s, "volume3_wangting");
  advanceQuest(s, "volume3_true_sun");
  s.flags.thirdVolumeRoute = route;
  return finishVolumeCheckpoint(s, 3, {
    id: `volume3_${route}`,
    title: route === "blackLoulan" ? "王庭废墟·黑楼兰盟约" : route === "taibai" ? "王庭废墟·太白升仙" : "王庭废墟·真阳楼崩毁",
    subtitle: "六转仙僵 · 智慧蛊助力 · 北原战后存档",
    text: "真阳楼的光从北原天幕坠落。有人带着仙途活下来，有人带着军令离开，也有人把巨阳遗产的秘密埋进新的身份。你没有赢得一场干净的战争，只把第四卷的追杀与资源压力一并带在身上。",
    tone: "北原·仙僵化",
    location: "北原·王庭福地废墟"
  });
}

function completeThirdVolumeRoute(s, route) {
  const ascension = prepareSixTurn(s);
  if (!s.progression?.immortalZombie) return ascension;
  const checkpoint = finishThirdVolumeRoute(s, route);
  return result(`${ascension.text} ${checkpoint.text}`, checkpoint.tone);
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
    intro: (s) => `<p>真阳楼的核心已经崩裂，王庭福地却没有因此安静。大同风幕正在聚拢，所有活着离开的人都要为巨阳遗产和北原战争支付最后一笔账。</p><p>当前修为：${RANK_NAMES[s.stats.rank]}·${STAGE_NAMES[s.stats.stage]}。仙僵化需要五转巅峰、元石、蛊材和洞察；突破之后，你将以六转仙僵与智慧蛊助力进入第四卷。</p><p class="scene-emphasis">这一步没有普通经验捷径。你可以先搜集材料，或使用“闭关修行”把当前阶段推进到五转巅峰。</p>`,
    choices: [
      { label: "承受六臂天尸王异变", tag: "仙僵化", description: "完成第三卷主线卷末突破，承受仙窍失去生机的代价。", condition: (s) => Boolean(s.flags.trueSunDestroyed) && s.stats.rank === 5 && s.stats.stage === 3 && s.inventory.yuan >= 28 && s.inventory.materials >= 8 && s.stats.insight >= 24, effect: (s) => completeThirdVolumeRoute(s, "trueSun") },
      { label: "与太白云生共同渡过仙僵化", tag: "人道盟约", description: "需要完成太白云生的升仙护持，第三卷卷末会保留额外的盟友状态。", condition: (s) => Boolean(s.flags.trueSunDestroyed && s.flags.taibaiAscension) && s.stats.rank === 5 && s.stats.stage === 3 && s.inventory.yuan >= 28 && s.inventory.materials >= 8 && s.stats.insight >= 24, effect: (s) => completeThirdVolumeRoute(s, "taibai") },
      { label: "让黑楼兰的军令替你遮掩仙僵气息", tag: "黑家盟约", description: "需要黑楼兰盟约，第四卷将保留王庭盟友和追杀压力。", condition: (s) => Boolean(s.flags.trueSunDestroyed && s.flags.blackLoulanAlliance) && s.stats.rank === 5 && s.stats.stage === 3 && s.inventory.yuan >= 28 && s.inventory.materials >= 8 && s.stats.insight >= 24, effect: (s) => completeThirdVolumeRoute(s, "blackLoulan") },
      { label: "暂留废墟，继续筹措仙僵化材料", tag: "准备", description: "不推进卷末，先用行动补齐元石、蛊材和洞察。", condition: (s) => !s.progression?.immortalZombie, effect: (s) => { s.inventory.yuan += 6; s.inventory.materials += 2; modify(s, { insight: 4, will: -4 }); gainExp(s, 24, "cultivation"); return result("你把真阳楼废墟中还能用的东西一一收起。没有人会为这份谨慎喝彩，但它可能让你在仙僵化后多活几日。", "good"); } }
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
    intro: (s) => `<p>花酒遗洞的地图在月纹石板上展开，分出三条路：<span class="scene-emphasis">青茅秘窟</span>通向残月福地，<span class="scene-emphasis">三王遗迹</span>藏着第二空窍的传闻，<span class="scene-emphasis">黑火门影</span>则把人引向不属于青茅山的阴影。</p><p>当前已完成副本：${s.dungeonClears.length} / 3。你可以反复查看系统面板，但真正的机缘只会在选择中留下印记。</p>`,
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
      { label: "护送凡人和古月方正撤离", tag: "人道", description: "放弃一部分资源，换取方正的信任与守望结局条件。", next: "final", effect: (s) => { s.flags.ruinEvacuation = true; s.flags.guardianPath = true; updateRelationship(s, "guyue_fangzheng", { affinity: 16, trust: 12, relation: "血潮共生", event: "血潮前护送撤离" }); if (s.quests?.fangyuan_first_advantage?.status === "active") advanceQuest(s, "fangyuan_first_advantage"); modify(s, { reputation: 12, will: -8, merit: 8 }); s.inventory.yuan = Math.max(0, s.inventory.yuan - 4); return result("你没有去抢最后一批蛊材，而是把凡人和方正推上后山窄道。身后的火光吞掉了山寨，至少有一部分人记得是谁替他们挡过第一道血浪。", "good"); } },
      { label: "趁血潮混乱，夺走血颅蛊残片", tag: "魔道", description: "取得卷末资源和回溯线索，但会让正道关系与山寨声望恶化。", next: "final", effect: (s) => { s.flags.bloodSkullClue = true; s.inventory.materials += 3; modify(s, { insight: 10, demon: 7, reputation: -8, will: -10 }); updateRelationship(s, "tie_ruonan", { affinity: -6, trust: -3, relation: "血潮追查", event: "夺取血颅蛊残片" }); return result("你从坍塌的祭台下剜出一块血色残片。它没有立刻认主，却把血颅蛊的气息留在你的手上，也把铁家的追查引向了你。", "warn"); } },
      { label: "与白凝冰并肩，斩开血鬼尸封锁", tag: "宿敌同盟", description: "正面承担血鬼尸的压力，换取白凝冰关系和临时同盟线。", next: "final", condition: (s) => s.characterId === "bainingbing" || Boolean(s.npcs?.bainingbing), lockedReason: "你还没有在血潮中找到那个愿意把后背交给你的冰道蛊师。", effect: (s) => { const fight = resolveBattle(s, "血鬼尸封锁", 112, { exp: 32, merit: 12, materials: 2, yuan: 3 }); s.flags.baiRuinAlliance = fight.tone === "good"; updateRelationship(s, "bainingbing", { affinity: fight.tone === "good" ? 14 : -8, trust: fight.tone === "good" ? 8 : -4, relation: fight.tone === "good" ? "毁山临盟" : "血潮竞争", event: "青茅山毁灭前并肩" }); return result(`${fight.text} ${fight.tone === "good" ? "你们没有成为朋友，却在山寨毁灭前共享了一条活路。" : "血潮把你们隔开，白凝冰的目光却记住了你没有后退。"}`, fight.tone); } },
      { label: "循着残玉回声，确认回溯退路", tag: "逆命伏笔", description: "只有方源能从残玉中辨出一条未完成的回溯脉络。", next: "final", condition: (s) => s.characterId === "fangyuan" && s.stats.insight >= 8, lockedReason: "残玉的回声还没有拼成一条能承受命数的退路。", effect: (s) => { s.flags.returnRoute = true; s.flags.fatePath = true; modify(s, { insight: 12, will: -18, demon: 2 }); updateRelationship(s, "bainingbing", { affinity: 6, trust: 3, relation: "回溯知情", event: "残玉回声指向退路" }); return result("残玉在血雾里回应了一次。你没有看见完整的未来，只确认了一个事实：若山寨毁灭，仍有一条路能把某些东西带走。", "bad"); } }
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
      { label: "把所有失败重新投入炼道", tag: "九转", description: "第三卷以后才开放，第一卷不会提前进入九转炼道。", condition: (s) => s.volumeState?.current >= 3 && s.stats.rank >= 6 && s.stats.insight >= 10, lockedReason: "九转炼道属于后续卷目，第一、二卷尚未开放。", effect: (s) => { while (s.stats.rank < 9) gainExp(s, s.stats.nextExp, "cultivation"); return finishEnding(s, "refine"); } },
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
let activeTab = "inventory";
let choiceInteractionLocked = false;
let animateLatestLogEntry = false;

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
    saved.quests = saved.quests || createInitialQuests(saved.characterId);
    saved.volumeState = saved.volumeState || createVolumeState();
    saved.volumeState.unlocked = saved.volumeState.unlocked || [1];
    saved.volumeState.completed = saved.volumeState.completed || [];
    saved.volumeState.history = saved.volumeState.history || [];
    ensureProgression(saved);
    saved.progression.volumeCap = saved.volumeState.current || saved.progression.volumeCap || 1;
    if (legacy) saved.progression.legacySandbox = true;
    saved.npcEndings = { ...createNpcEndingState(), ...(saved.npcEndings || {}) };
    saved.lastCompletedVolume = saved.lastCompletedVolume || 0;
    saved.questHistory = saved.questHistory || [];
    saved.selectedFusion = saved.selectedFusion || [];
    saved.buffs = saved.buffs || { nextPower: 0 };
    saved.ownedGear = saved.ownedGear || ["boneKnife", "moonRobe", "jadeRing"];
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
      const outcome = choice.effect ? choice.effect(state) : null;
      if (outcome) pushLog(typeof outcome === "string" ? outcome : outcome.text, typeof outcome === "string" ? "" : outcome.tone);
      state.history.push({ node: state.currentNode, choice: choice.label });
      const next = typeof choice.next === "function" ? choice.next(state) : choice.next;
      if (!state.ending && next) state.currentNode = next;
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
  if (state.inventory.yuan < 4) {
    pushLog("元石不足，无法维持闭关。", "warn");
    render();
    return;
  }
  state.inventory.yuan -= 4;
  modify(state, { primeval: 10, will: 5, insight: 1 });
  gainExp(state, 10, "cultivation");
  pushLog("你闭关一轮，元海重新变得平滑，只推进当前阶段的积累，不能绕过卷内突破条件。", "good");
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
  characterSelectionOpen = false;
  activeTab = "inventory";
  pushLog(profile.welcome, "good");
  updateSaveHint("新局已开始 · 角色档案已建立");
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
  $("#nameValue").textContent = state.playerName;
  $("#playerName").value = state.playerName;
  $("#characterRoleValue").textContent = profile.name;
  $("#characterTitleValue").textContent = `${profile.title} · ${profile.faction}`;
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
  $("#dungeonValue").textContent = `${state.dungeonClears.length} / 3`;
}

function renderScene() {
  if (state.ending) {
    evaluateNpcEndings(state);
    const independentEndings = Object.values(state.npcEndings || {}).filter((ending) => ending.status === "achieved").length;
    const nextVolume = state.volumeState?.current;
    const nextVolumeInfo = VOLUME_CATALOG.find((volume) => volume.id === nextVolume);
    const continuation = nextVolume === 2 && state.lastCompletedVolume === 1
      ? `<button class="choice-button" data-action="continueVolume"><span class="choice-number">→</span><span class="choice-content"><strong>进入第二卷 · ${escapeHtml(nextVolumeInfo?.subtitle || "南疆路线")}</strong><small>继承本局的角色、资源、关系和第一卷卷末状态。</small></span><span class="choice-tag">续卷</span></button>`
      : "";
    $("#locationValue").textContent = state.location;
    $("#locationMeta").textContent = "本轮旅程 · 结局已落子";
    $("#chapterKicker").textContent = "终局 · 多分支结局";
    $("#sceneTitle").textContent = state.ending.title;
    $("#sceneCopy").innerHTML = `<p>${escapeHtml(state.ending.subtitle)}</p><p>${escapeHtml(state.ending.text)}</p><p class="scene-emphasis">六卷进度：已完成第 ${state.lastCompletedVolume || 1} 卷，当前开放第 ${state.volumeState?.current || 1} 卷。NPC 独立结局达成：${independentEndings} 个。</p>`;
    $("#choices").innerHTML = `${continuation}<button class="choice-button" data-action="newGame"><span class="choice-number">↻</span><span class="choice-content"><strong>带着本局记忆重新开局</strong><small>保留旧存档，尝试另一条路线。</small></span><span class="choice-tag">重开</span></button>`;
    const banner = $("#endingBanner");
    banner.classList.remove("hidden");
    banner.innerHTML = `<h3>${escapeHtml(state.ending.title)}</h3><p>${escapeHtml(state.ending.subtitle)}</p><span class="ending-meta">${escapeHtml(state.ending.tone)} · NPC 独立结局 ${independentEndings} 个 · 已解锁成就 ${state.achievements.length} / ${ACHIEVEMENTS.length}</span>`;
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
  state.location = location;
  $("#locationValue").textContent = location;
  $("#locationMeta").textContent = meta;
  $("#chapterKicker").textContent = chapter;
  $("#sceneTitle").textContent = title;
  $("#sceneCopy").innerHTML = intro;
  $("#endingBanner").classList.add("hidden");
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
    return `<div class="volume-row ${complete ? "completed" : unlocked ? "active" : "locked"}"><div class="volume-top"><span class="volume-number">${volume.id}</span><div><strong>第${volume.id}卷 · ${escapeHtml(volume.title)}</strong><small>${escapeHtml(volume.subtitle)} · ${escapeHtml(volume.location)}</small></div><span class="volume-status">${status}</span></div><p>${escapeHtml(volume.goal)}</p><div class="volume-meta"><span>任务 ${completed} / ${quests.length} 完成</span><span>${escapeHtml(unlocked ? volume.gate : `前置：${volume.gate}`)}</span></div><div class="volume-progress"><span style="width:${quests.length ? (completed / quests.length) * 100 : 0}%"></span></div></div>`;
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
}

function render() {
  evaluateNpcEndings(state);
  renderCharacterSelect();
  renderStats();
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
  const action = event.target.closest("[data-action]");
  if (!action) return;
  const name = action.dataset.action;
  if (name === "save") saveState();
  if (name === "load") loadSavedGame();
  if (name === "newGame") openCharacterSelect();
  if (name === "continueVolume") continueVolume();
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
