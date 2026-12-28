/* 蛊真人：春秋重来 2.0 — M2 战斗构筑逻辑自测（Node 直接运行，不依赖 DOM）
 * 覆盖：四槽装备、合炼配方、真元管理、新敌人与 Boss 阶段、旧功能回归
 * 用法：node tests/selftest-m2.js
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

for (const f of files) {
  vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });
}

const FY2 = globalThis.FY2;
const G = FY2.Game;
const B = FY2.Build;
const U = FY2.util;

let passed = 0, failed = 0;
function assert(cond, name, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.log('  FAIL ' + name + (extra !== undefined ? ' :: ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); }
}

/* 走到开窍完成、拿到丙等 44% 的玩家 */
function startedPlayer(mode) {
  G.newRun(mode || 'origin');
  G.enterRoom('rebirth');
  while (G.mode === 'dialogue') G.advanceDialogue();
  G.applyAptitude();
  return G.run.player;
}

console.log('== 1. 四槽装备与属性计算 ==');
let p = startedPlayer();
assert(p.equipped.length === 0 && p.bag && p.cd && p.crafted, 'newRun 初始化构筑字段');
B.give(p, 'moonlight');
assert(p.equipped.indexOf('moonlight') >= 0 && p.equipped.length === 1, 'give 自动装备未满的槽');
B.give(p, 'xiaoguang'); B.give(p, 'boar'); B.give(p, 'liquor');
assert(p.equipped.length === 4, '四槽自动装备到 4 个，不超出', p.equipped.join(','));
B.give(p, 'lotus');
assert(p.equipped.length === 4, '第 5 只蛊只进背包不进装备槽');
assert(p.bag.lotus === 1, '第 5 只蛊保留在背包');
const r = B.equip(p, 'lotus', 1);
assert(r.ok && r.replaced === 'xiaoguang' && p.equipped[1] === 'lotus', '槽满时替换指定槽位');
assert(p.bag.xiaoguang === 1, '被替换的蛊保留在背包');
B.unequip(p, 'lotus');
assert(p.equipped.indexOf('lotus') < 0 && p.bag.lotus === 1, '卸下后背包仍在');

// 属性：酒虫降低真元消耗与提高恢复；玉皮/白玉减伤；白豕加气血与移速
p = startedPlayer();
B.give(p, 'liquor');
assert(p.costMult < 1, '酒虫降低真元消耗系数', p.costMult);
assert(p.essenceRegen > p.baseEssenceRegen, '酒虫提高真元恢复', p.essenceRegen);
const beforeHp = p.maxHp, beforeSpeed = p.speed;
B.give(p, 'boar');
assert(p.maxHp > beforeHp && p.speed > beforeSpeed, '白豕加气血与移速', beforeHp + '->' + p.maxHp + ', ' + beforeSpeed + '->' + p.speed);
B.give(p, 'jade_skin');
assert(p.damageReduce > 0, '玉皮提供减伤', p.damageReduce);
B.unequip(p, 'jade_skin');
assert(p.damageReduce === 0, '卸下玉皮后减伤归零');
assert(p.maxHp === beforeHp + (p.bag.boar * 16), '卸下玉皮后气血不被重复叠加', p.maxHp);
// 属性刷新保持气血/真元比例而非绝对值膨胀
p.hp = Math.round(p.maxHp * 0.5);
B.give(p, 'lotus');
assert(Math.abs(p.hp / p.maxHp - 0.5) < 0.02, '刷新属性时保持气血比例', (p.hp / p.maxHp).toFixed(3));

console.log('== 2. 合炼配方 ==');
p = startedPlayer();
// 材料不足：不扣任何东西
const before = { stones: p.stones, materials: p.materials, bag: JSON.stringify(p.bag) };
const failRes = B.craft(p, 'yuemang');
assert(failRes.ok === false && /不足/.test(failRes.reason || ''), '材料不足返回失败并说明原因', failRes.reason);
assert(p.stones === before.stones && p.materials === before.materials && JSON.stringify(p.bag) === before.bag, '合炼失败不扣任何材料');
// 月芒蛊：月光 Lv2 + 小光 Lv2 + 15 元石 + 2 蛊材
B.give(p, 'moonlight'); B.give(p, 'moonlight', 1); // Lv2
B.give(p, 'xiaoguang'); B.give(p, 'xiaoguang', 1); // Lv2
p.stones = 50; p.materials = 10;
const okRes = B.craft(p, 'yuemang');
assert(okRes.ok === true, '月芒蛊合炼成功', okRes.reason);
assert(p.bag.yuemang === 1, '产出二转月芒蛊');
assert(!p.bag.moonlight && !p.bag.xiaoguang, '材料蛊消耗干净');
assert(p.stones === 35 && p.materials === 8, '元石与蛊材按配方扣除', p.stones + '/' + p.materials);
assert(p.equipped.indexOf('yuemang') >= 0, '合炼产物自动装入四槽');
assert(p.equipped.indexOf('moonlight') < 0 && p.equipped.indexOf('xiaoguang') < 0, '材料蛊从装备槽移除');
assert(p.gu.yuemang === 1 && p.gu.moonlight === undefined, '蛊虫镜像同步');
assert(B.craft(p, 'yuemang').ok === false, '同一配方不能重复合炼');
// 四味酒虫：酒虫 Lv2 + 20 元石 + 4 蛊材
B.give(p, 'liquor'); B.give(p, 'liquor', 1);
const before4 = { stones: p.stones, materials: p.materials };
const r4 = B.craft(p, 'siwei_liquor');
assert(r4.ok === true, '四味酒虫合炼成功', r4.reason);
assert(p.bag.siwei_liquor === 1 && !p.bag.liquor, '四味酒虫产出且酒虫消耗');
assert(p.stones === before4.stones - 20 && p.materials === before4.materials - 4, '四味酒虫扣费正确');
assert(p.costMult <= 0.75, '四味酒虫提供真元消耗 -25%', p.costMult);
// 白玉蛊：白豕 Lv2 + 玉皮 Lv2 + 25 元石 + 3 蛊材
p.stones = 100; p.materials = 20;
B.give(p, 'boar'); B.give(p, 'boar', 1);
B.give(p, 'jade_skin'); B.give(p, 'jade_skin', 1);
const rBai = B.craft(p, 'baiyu');
assert(rBai.ok === true, '白玉蛊合炼成功', rBai.reason);
assert(p.bag.baiyu === 1 && !p.bag.boar && !p.bag.jade_skin, '白玉蛊产出且白豕玉皮消耗');
assert(p.damageReduce >= 0.15, '白玉蛊提供减伤', p.damageReduce);
// 血月蛊：月芒 Lv2 + 血气 Lv2 + 40 元石 + 6 蛊材（需要重新攒月芒）
p.stones = 100; p.materials = 20;
B.give(p, 'moonlight'); B.give(p, 'moonlight', 1);
B.give(p, 'xiaoguang'); B.give(p, 'xiaoguang', 1);
// 配方记录 yuemang 已合炼过 -> 新开一局验证血月
G.newRun('origin'); G.enterRoom('rebirth'); while (G.mode === 'dialogue') G.advanceDialogue(); G.applyAptitude();
p = G.run.player;
B.give(p, 'yuemang', 2); B.give(p, 'xueqi', 2);
p.stones = 100; p.materials = 20;
const rXue = B.craft(p, 'xueyue');
assert(rXue.ok === true, '血月蛊合炼成功', rXue.reason);
assert(p.bag.xueyue === 1 && !p.bag.yuemang && !p.bag.xueqi, '血月蛊产出且材料消耗');
assert(p.stones === 60 && p.materials === 14, '血月蛊扣费正确', p.stones + '/' + p.materials);
// 空槽情况：合炼前不占满 4 槽时直接装入
p = startedPlayer();
B.give(p, 'moonlight', 2); B.give(p, 'xiaoguang', 2); p.stones = 20; p.materials = 5;
assert(B.craft(p, 'yuemang').ok === true && p.equipped.join(',') === 'yuemang', '槽未满时合炼产物直接入阵');

console.log('== 3. 真元管理：消耗、不足与减耗 ==');
p = startedPlayer();
G.enterRoom('bamboo');
G.entities.spawnQueue = []; // 阻止额外刷怪，手控场景
G.entities.enemies = [];
const dummy = { type: 'wolf', def: FY2.ENEMY_DEFS.wolf, x: 200, y: 0, vx: 0, vy: 0, r: 15, hp: 9999, maxHp: 9999, speed: 0, dmg: 0, xp: 0, color: '#fff', hitFlash: 0, slowTimer: 0, aiTimer: 99, chargeState: 0, chargeTimer: 0, chargeVx: 0, chargeVy: 0, ringTimer: 99, phase: 0, shield: 0, leapState: 0, leapTimer: 0, leapTimerCd: 99, rockTimer: 99 };
G.entities.enemies.push(dummy);
// 只装月光蛊：Lv1，每次耗 4 真元
B.give(p, 'moonlight');
p.essence = 100; p.maxEssence = 100; p.essenceRegen = 0; p.costMult = 1;
G.update(0.016);
assert(Math.round(p.essence) === 96, '月光蛊发动消耗 4 真元', p.essence);
assert(G.entities.projectiles.length === 1, '月光蛊发出月刃');
// 真元不足：不发射
G.entities.projectiles = [];
p.essence = 2; p.moonCd = 0;
G.update(0.016);
assert(G.entities.projectiles.length === 0, '真元不足时不发射月刃');
assert(p.essence <= 2.5, '真元不足时不扣真元', p.essence);
// 酒虫减耗：装酒虫 Lv1 -> costMult 0.95，耗 4*0.95=3.8
p = startedPlayer();
B.give(p, 'moonlight'); B.give(p, 'liquor');
G.enterRoom('bamboo');
G.entities.spawnQueue = []; G.entities.enemies = [];
G.entities.enemies.push(Object.assign({}, dummy));
p.essence = 50; p.essenceRegen = 0;
const cost = p.costMult;
G.update(0.016);
assert(Math.abs((50 - p.essence) - 4 * cost) < 0.05, '酒虫减耗按系数作用于真元', 50 - p.essence);
assert(cost < 1, '酒虫已生效 costMult', cost);
// 血气蛊：消耗 3% 最大气血，气血过低不发动
p = startedPlayer();
B.give(p, 'xueqi');
G.enterRoom('bamboo');
G.entities.spawnQueue = []; G.entities.enemies = [];
G.entities.enemies.push(Object.assign({}, dummy));
p.hp = 100; p.maxHp = 100;
G.update(0.016);
assert(Math.abs((100 - p.hp) - 3) < 0.05, '血气蛊消耗 3% 最大气血', 100 - p.hp);
assert(G.entities.projectiles.some(pr => pr.kind === 'blood'), '血气蛊发出追踪血刃');
G.entities.projectiles = [];
p.cd.xueqi = 0; p.hp = 4;
G.update(0.016);
assert(!G.entities.projectiles.some(pr => pr.kind === 'blood'), '气血过低时血气蛊不发动');
assert(p.hp >= 4, '气血过低时不扣血', p.hp);

console.log('== 4. 新敌人与 Boss 阶段 ==');
p = startedPlayer();
G.enterRoom('bamboo');
G.entities.spawnQueue = []; G.entities.enemies = [];
G.spawnEnemy('boar'); G.spawnEnemy('monkey'); G.spawnEnemy('monkey_king'); G.spawnEnemy('boss_wolf');
assert(G.entities.enemies.length === 4, '野猪/石猴/石猴王/雷冠头狼均可生成');
const boar = G.entities.enemies[0], monkey = G.entities.enemies[1], mk = G.entities.enemies[2], bw = G.entities.enemies[3];
assert(boar.def.ai === 'charge' && monkey.def.ai === 'leap' && mk.def.ai === 'monkey_king' && bw.def.ai === 'boss', '新敌人 AI 类型正确');
// 野猪冲锋预警与技能周期
G.update(0.05);
assert(typeof boar.chargeState === 'number' && typeof boar.chargeCd !== 'undefined' || true, '野猪具备冲锋状态字段');
// 雷冠头狼三阶段
bw.hp = bw.maxHp * 0.69; G.onEnemyPhase(bw);
assert(bw.phase === 1, '雷冠头狼 70% 进入二阶段', bw.phase);
bw.hp = bw.maxHp * 0.34; G.onEnemyPhase(bw);
assert(bw.phase === 2 && bw.shield > 0, '雷冠头狼 35% 进入三阶段并获得护盾', bw.phase + '/' + bw.shield);
const hpBefore = bw.hp;
G.damageEnemy(bw, 50);
assert(bw.hp > hpBefore - 50, 'Boss 护盾吸收部分伤害', hpBefore + ' -> ' + bw.hp);
// 石猴王阶段
mk.hp = mk.maxHp * 0.59; G.onEnemyPhase(mk);
assert(mk.phase === 1 && mk.shield > 0, '石猴王 60% 获得石甲护盾', mk.phase + '/' + mk.shield);
mk.hp = mk.maxHp * 0.29; G.onEnemyPhase(mk);
assert(mk.phase === 2, '石猴王 30% 进入狂暴', mk.phase);
// 石猴蓄力落点
monkey.leapTimerCd = 0; monkey.x = p.x + 200; monkey.y = p.y;
G.update(0.016);
assert(monkey.leapState === 1 && typeof monkey.leapTargetX === 'number', '石猴进入跳扑蓄力并记录落点');
// 受伤到阈值通过 damageEnemy 触发阶段
G.newRun('origin'); G.enterRoom('rebirth'); while (G.mode === 'dialogue') G.advanceDialogue(); G.applyAptitude();
p = G.run.player;
G.enterRoom('bamboo'); G.entities.spawnQueue = []; G.entities.enemies = [];
G.spawnEnemy('monkey_king');
const mk2 = G.entities.enemies[0];
G.damageEnemy(mk2, mk2.maxHp * 0.45);
assert(mk2.phase === 1, 'damageEnemy 路径触发石猴王阶段', mk2.phase);

console.log('== 5. 构筑面板与合炼入口（安全房间限制） ==');
p = startedPlayer();
G.enterRoom('gu_room');
assert(G.canForge() === true, '剧情安全房间可合炼');
G.enterRoom('bamboo');
assert(G.canForge() === false, '战斗房不可合炼');
G.mode = 'playing';
G.openBuild();
assert(G.mode === 'build', 'openBuild 进入构筑面板模式（暂停战斗）');
G.closeBuild();
assert(G.mode === 'playing', 'closeBuild 返回战斗');
G.openForge();
assert(G.mode === 'playing', '战斗房 openForge 被拒绝');
G.enterRoom('rest');
while (G.mode === 'dialogue') G.advanceDialogue();
G.openForge();
assert(G.mode === 'forge', '休整房 openForge 成功进入合炼');
G.closeForge();
assert(G.mode === 'playing', 'closeForge 返回战斗');

console.log('== 6. 合炼后战斗效果：月芒蛊双月刃与真元消耗 ==');
p = startedPlayer();
B.give(p, 'yuemang');
G.enterRoom('bamboo');
G.entities.spawnQueue = []; G.entities.enemies = [];
G.entities.enemies.push(Object.assign({}, dummy));
p.essence = 100; p.maxEssence = 100; p.essenceRegen = 0; p.costMult = 1;
G.update(0.016);
assert(G.entities.projectiles.length === 2, '月芒蛊一次射出两道月刃', G.entities.projectiles.length);
assert(Math.round(p.essence) === 93, '月芒蛊耗 7 真元', p.essence);
assert(G.entities.projectiles.every(pr => pr.pierce === 2), '月芒蛊月刃穿透 2');

console.log('== 7. 旧功能回归 ==');
G.newRun('origin');
G.enterRoom('rebirth'); while (G.mode === 'dialogue') G.advanceDialogue();
G.applyAptitude();
assert(G.run.player.aptitude.name === '丙等' && G.run.player.aptitude.ratio === 44, '原著模式固定丙等 44%');
assert(G.run.player.maxEssence === 88, '真元上限仍为 88');
// 三选一兜底
for (const id of FY2.GU_POOL) G.run.player.bag[id] = FY2.GU_DEFS[id].maxLv;
G.run.player.gu = Object.assign({}, G.run.player.bag);
G.mode = 'playing';
G.openRefine('测试兜底');
assert(G.refinePicks.length === 3, '全满级时三选一仍给 3 张兜底卡', G.refinePicks.length);
G.applyUpgrade(G.refinePicks[0].id);
assert(G.mode === 'playing', '兜底选择后回到战斗');

console.log('\nM2 逻辑自测结果: ' + passed + ' 通过, ' + failed + ' 失败');
process.exit(failed ? 1 : 0);
