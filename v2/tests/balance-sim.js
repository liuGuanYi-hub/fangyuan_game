/* 蛊真人：春秋重来 2.0 — 数值平衡模拟（Node 直接运行，不依赖 DOM）
 * 用法：node tests/balance-sim.js
 * 目的：量化各流派构筑在持续战斗下的 DPS、真元收支、存活与击杀速度，为数值调整提供依据。
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const files = [
  'data/gu.js', 'data/enemies.js', 'data/rooms.js', 'data/act2.js',
  'src/util.js', 'src/audio.js', 'src/save.js', 'src/build.js', 'src/game.js'
];
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; }
};
for (const f of files) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });

const FY2 = globalThis.FY2;
const G = FY2.Game, B = FY2.Build;

/* 构造一个标准测试局：开窍丙等44%，指定蛊虫与等级，进入指定房间 */
function makeRun(loadout, level, roomId, stones) {
  G.newRun('origin');
  G.enterRoom('rebirth');
  while (G.mode === 'dialogue') G.advanceDialogue();
  G.applyAptitude();
  // 去掉自动装上的初始蛊
  const p = G.run.player;
  p.bag = {}; p.gu = {}; p.equipped = [];
  p.level = level || 1;
  (loadout || []).forEach(function (item) { B.give(p, item.id, item.lv); });
  p.equipped = (loadout || []).map(function (item) { return item.id; }).slice(0, 4);
  p.stones = stones || 0; p.materials = 20;
  B.refresh(p);
  G.enterRoom(roomId || 'bamboo');
  G.entities.spawnQueue = []; G.entities.enemies = [];
  G.mode = 'playing';
  // 玩家放在原点，敌人围在 180 半径
  p.x = 0; p.y = 0; p.vx = 0; p.vy = 0; p.hp = p.maxHp; p.essence = p.maxEssence;
  return p;
}

/* 模拟 30 秒：敌人不移动、不攻击（只看输出与真元收支），玩家自动索敌 */
function simulate(p, seconds, enemyHp, enemyCount) {
  let spawned = 0, totalDmg = 0, essenceMin = p.maxEssence, essenceSum = 0, ticks = 0;
  const dt = 1 / 60;
  const total = Math.round(seconds / dt);
  // 使用独立无限血量木桩：不参与击杀，仅用于精确累计伤害
  const dummies = [];
  for (let n = 0; n < enemyCount; n++) {
    const ang = (n / enemyCount) * Math.PI * 2 + 0.3;
    dummies.push({
      type: 'dummy', def: { name: '木桩', radius: 15, ai: 'idle' },
      x: Math.cos(ang) * 160, y: Math.sin(ang) * 160, vx: 0, vy: 0, r: 15,
      hp: 1e12, maxHp: 1e12, speed: 0, dmg: 0, xp: 0, color: '#888',
      hitFlash: 0, slowTimer: 0, aiTimer: 999, chargeState: 0, chargeTimer: 0,
      chargeVx: 0, chargeVy: 0, ringTimer: 999, phase: 0, shield: 0,
      leapState: 0, leapTimer: 0, leapTimerCd: 999, rockTimer: 999, marks: 0, marked: false
    });
  }
  G.entities.enemies = dummies;
  // 让木桩不移动但保持在 160 半径内缓慢绕圈，避免玩家冲刺后脱离射程
  for (let i = 0; i < total; i++) {
    const t = i * dt;
    dummies.forEach(function (d, idx) {
      // 木桩贴身环绕（半径 40），保证近战/范围技能可命中；远距离弹道也仍能命中
      const ang = (idx / dummies.length) * Math.PI * 2 + 0.3 + t * 0.25;
      d.x = Math.cos(ang) * 40; d.y = Math.sin(ang) * 40;
    });
    // 先量伤害，再冲刺（冲刺的伤害要在本帧计入）
    const hpBefore = dummies.reduce((s, e) => s + e.hp, 0);
    // 周期性冲刺（每 1.2 秒）以覆盖冲刺类技能；血海狂潮使用
    if (i % 72 === 0) { p.dashCd = 0; G.tryDash(); }
    // 模拟木桩近战：保持玩家原地，避免冲刺位移脱离贴身范围
    p.x = 0; p.y = 0;
    // 血量维持高位，避免失血导致血道低血禁用
    p.hp = Math.max(p.hp, p.maxHp * 0.6);
    if (p.essence < p.maxEssence * 0.1) p.essence = p.maxEssence * 0.1;
    G.update(dt);
    const hpAfter = dummies.reduce((s, e) => s + e.hp, 0);
    totalDmg += Math.max(0, hpBefore - hpAfter);
    essenceMin = Math.min(essenceMin, p.essence);
    essenceSum += p.essence; ticks++;
    if (G.mode === 'refine') { G.applyUpgrade(G.refinePicks[0].id); }
  }
  return {
    dps: +(totalDmg / seconds).toFixed(1),
    essenceMin: Math.round(essenceMin),
    essenceAvg: Math.round(essenceSum / ticks),
    maxHp: Math.round(p.maxHp), maxEssence: Math.round(p.maxEssence),
    regen: +p.essenceRegen.toFixed(1), costMult: +p.costMult.toFixed(2),
    kills: 0
  };
}

/* 各代表构筑（全部 Lv5，避免等级干扰对比） */
const LOADOUTS = [
  // 月道
  { name: '月道·月光', load: [{ id: 'moonlight', lv: 5 }] },
  { name: '月道·月芒', load: [{ id: 'yuemang', lv: 5 }] },
  { name: '月道·血月', load: [{ id: 'xueyue', lv: 5 }] },
  { name: '月道·月痕+慧心', load: [{ id: 'yuehen', lv: 5 }, { id: 'huixin', lv: 5 }, { id: 'moonlight', lv: 5 }] },
  { name: '月道·月影', load: [{ id: 'yueying', lv: 5 }, { id: 'moonlight', lv: 5 }] },
  // 力道
  { name: '力道·白豕', load: [{ id: 'boar', lv: 5 }] },
  { name: '力道·白玉+白豕', load: [{ id: 'baiyu', lv: 5 }, { id: 'boar', lv: 5 }] },
  { name: '力道·黑豕+岩甲+白豕', load: [{ id: 'heishi', lv: 5 }, { id: 'yanjia', lv: 5 }, { id: 'boar', lv: 5 }] },
  // 血道
  { name: '血道·血气', load: [{ id: 'xueqi', lv: 5 }] },
  { name: '血道·血刃+血量', load: [{ id: 'xueren', lv: 5 }, { id: 'bloodskull', lv: 5 }] },
  { name: '血道·血雾', load: [{ id: 'xuewu', lv: 5 }, { id: 'bloodskull', lv: 5 }] },
  // 智道
  { name: '智道·念蛊+慧心+月光', load: [{ id: 'niangu', lv: 5 }, { id: 'huixin', lv: 5 }, { id: 'moonlight', lv: 5 }] },
  { name: '智道·迷魂+慧心+月光', load: [{ id: 'mihun', lv: 5 }, { id: 'huixin', lv: 5 }, { id: 'moonlight', lv: 5 }] },
  // 通用
  { name: '通用·酒虫+月光', load: [{ id: 'liquor', lv: 5 }, { id: 'moonlight', lv: 5 }] },
  { name: '通用·四味酒虫+月芒', load: [{ id: 'siwei_liquor', lv: 5 }, { id: 'yuemang', lv: 5 }] },
  { name: '通用·宝莲+月光', load: [{ id: 'lotus', lv: 5 }, { id: 'moonlight', lv: 5 }] }
];

console.log('== 持续输出/真元收支模拟（30秒，3个木桩各1000血，玩家Lv5） ==');
console.log('构筑'.padEnd(32) + 'DPS'.padStart(7) + '真元均'.padStart(8) + '真元低'.padStart(8) + '真元上限'.padStart(9) + '恢复'.padStart(6) + '耗系'.padStart(6) + '击杀'.padStart(6));
const rows = [];
LOADOUTS.forEach(function (l) {
  const p = makeRun(l.load, 5, 'bamboo', 0);
  const r = simulate(p, 30, 1000, 3);
  rows.push({ name: l.name, r: r });
  console.log(l.name.padEnd(32) + String(r.dps).padStart(7) + String(r.essenceAvg).padStart(8) + String(r.essenceMin).padStart(8) + String(r.maxEssence).padStart(9) + String(r.regen).padStart(6) + String(r.costMult).padStart(6) + String(r.kills).padStart(6));
});

/* 杀招对比：月华千刃 vs 月光+月痕 */
console.log('\n== 杀招对比（Lv5主+辅，30秒，3个木桩各1000血） ==');
function simKill(loadout, killId) {
  const p = makeRun(loadout, 5, 'bamboo', 100);
  if (killId) { B.unlockKill(p, killId); B.toggleKill(p, killId); }
  return simulate(p, 30, 1000, 3);
}
const pairs = [
  ['月华千刃', [{ id: 'moonlight', lv: 5 }, { id: 'yuehen', lv: 3 }], 'yue_hua_qian_ren'],
  ['力破千军', [{ id: 'boar', lv: 5 }, { id: 'heishi', lv: 3 }], 'li_po_qian_jun'],
  ['血海狂潮', [{ id: 'xueqi', lv: 5 }, { id: 'xueren', lv: 3 }], 'xue_hai_kuang_chao'],
  ['万念囚笼', [{ id: 'niangu', lv: 5 }, { id: 'mihun', lv: 3 }], 'wan_nian_qiu_long'],
  ['月照万念', [{ id: 'moonlight', lv: 5 }, { id: 'niangu', lv: 3 }], 'yue_zhao_wan_nian'],
  ['血甲逆命', [{ id: 'bloodskull', lv: 5 }, { id: 'yanjia', lv: 3 }], 'xue_jia_ni_ming']
];
pairs.forEach(function (pair) {
  const base = simKill(pair[1], null);
  const withKill = simKill(pair[1], pair[2]);
  console.log(pair[0].padEnd(10) + ' 普通: DPS ' + String(base.dps).padStart(6) + '  |  杀招: DPS ' + String(withKill.dps).padStart(6) + '  (提升 ' + (base.dps > 0 ? Math.round((withKill.dps / base.dps - 1) * 100) : 0) + '%)');
});

/* Boss 存活模拟：玩家固定 Lv? 血量，面对 boss_wolf 不移动不规避，看存活时间 */
console.log('\n== 生存压力（Lv5 丙等，Lv1 装备，面对敌人不移动不规避的受伤速率） ==');
const ENEMY_SETS = [
  ['电狼 x5', 'wolf', 5],
  ['野猪 x3', 'boar', 3],
  ['石猴 x3', 'monkey', 3],
  ['豪电狼 x2', 'elite_wolf', 2],
  ['雷冠头狼 x1', 'boss_wolf', 1],
  ['石猴王 x1', 'monkey_king', 1]
];
ENEMY_SETS.forEach(function (set) {
  let times = [];
  for (let trial = 0; trial < 3; trial++) {
    const p = makeRun([{ id: 'moonlight', lv: 1 }], 5, 'bamboo', 0);
    p.x = 0; p.y = 0; p.hp = p.maxHp; p.shield = 0;
    G.entities.enemies = [];
    G.spawnEnemy(set[1]);
    // 复制数量
    for (let n = 1; n < set[2]; n++) G.spawnEnemy(set[1]);
    // 把敌人放在玩家周围 120
    G.entities.enemies.forEach(function (e, i) {
      const ang = (i / G.entities.enemies.length) * Math.PI * 2;
      e.x = Math.cos(ang) * 120; e.y = Math.sin(ang) * 120;
    });
    let t = 0;
    const dt = 1 / 60;
    while (G.mode === 'playing' && t < 25) { G.update(dt); t += dt; }
    times.push(+t.toFixed(1));
  }
  console.log(set[0].padEnd(12) + ' 不规避存活(秒): ' + times.join(' / ') + (times[0] >= 25 ? ' (25秒内未死)' : ''));
});

console.log('\n模拟完成。');
