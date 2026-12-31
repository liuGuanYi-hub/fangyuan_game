/* 蛊真人：春秋重来 2.0 — M2 打磨逻辑自测（自由构筑新蛊虫 + 原创杀招）
 * 用法：node tests/selftest-m2-polish.js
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
const G = FY2.Game, B = FY2.Build, U = FY2.util;

let passed = 0, failed = 0;
function assert(cond, name, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.log('  FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); }
}

function fresh() {
  G.newRun('origin');
  G.enterRoom('rebirth');
  while (G.mode === 'dialogue') G.advanceDialogue();
  G.applyAptitude();
  return G.run.player;
}
function combatRoom() {
  G.enterRoom('bamboo');
  G.entities.spawnQueue = [];
  G.entities.enemies = [];
  G.mode = 'playing';
  G.run.player.x = 0; G.run.player.y = 0;
}
function dummyEnemy(over) {
  return Object.assign({
    type: 'wolf', def: FY2.ENEMY_DEFS.wolf, x: 160, y: 0, vx: 0, vy: 0, r: 15,
    hp: 99999, maxHp: 99999, speed: 0, dmg: 0, xp: 0, color: '#fff',
    hitFlash: 0, slowTimer: 0, aiTimer: 99, chargeState: 0, chargeTimer: 0,
    chargeVx: 0, chargeVy: 0, ringTimer: 99, phase: 0, shield: 0,
    leapState: 0, leapTimer: 0, leapTimerCd: 99, rockTimer: 99, marks: 0, marked: false
  }, over || {});
}

console.log('== 1. 数据完整性：16种自由构筑蛊虫 + 杀招 ==');
const schools = FY2.SCHOOLS;
const pool = FY2.GU_POOL;
assert(pool.length >= 16, '三选一池包含 16+ 种凡蛊', pool.length);
for (const id of pool) {
  const def = FY2.GU_DEFS[id];
  assert(!!def && typeof def.levelDesc === 'function' && def.maxLv >= 5, '凡蛊定义完整：' + id);
}
for (const sch in schools) {
  schools[sch].forEach(id => {
    if (!FY2.GU_DEFS[id]) { failed++; console.log('  FAIL 学派引用了不存在的蛊虫 ' + id); }
  });
}
assert(schools['月道'].length >= 4 && schools['力道'].length >= 4 && schools['血道'].length >= 3 && schools['智道'].length === 3 && schools['通用'].length >= 4, '五大学派分组齐全', JSON.stringify(Object.keys(schools)));
assert(FY2.KILLS.length === 6, '原创杀招共 6 种', FY2.KILLS.length);
for (const k of FY2.KILLS) {
  assert(!!(k.id && k.name && FY2.GU_DEFS[k.main] && FY2.GU_DEFS[k.off]), '杀招定义完整：' + k.name);
}

console.log('== 2. 新蛊虫属性效果 ==');
let p = fresh();
B.give(p, 'heishi');
assert(p.maxHp > 120, '黑豕蛊增加气血', p.maxHp);
assert(p.dashRadiusBonus > 0 && p.dashDmgBonus > 0, '黑豕蛊强化冲刺', p.dashRadiusBonus + '/' + p.dashDmgBonus);
p = fresh();
B.give(p, 'huixin');
assert(p.controlledBonus > 0, '慧心蛊提供控场增伤', p.controlledBonus);
p = fresh();
B.give(p, 'juling');
assert(p.pickupRange > 1 && p.xpMult > 1, '聚灵蛊提升拾取范围与感悟获取', p.pickupRange + '/' + p.xpMult);
p = fresh();
B.give(p, 'shengxi');
assert(p.regenHp > 0 && p.regenInterval > 0, '生息蛊提供周期回血', p.regenHp + '/' + p.regenInterval);

console.log('== 3. 新蛊虫战斗触发 ==');
// 月痕蛊：命中叠层，3层引爆
p = fresh(); B.give(p, 'yuehen'); combatRoom();
let e = dummyEnemy(); G.entities.enemies.push(e);
p.essence = 100; p.essenceRegen = 0; p.costMult = 1;
G.update(0.016);
assert(G.entities.projectiles.some(pr => pr.kind === 'moonmark'), '月痕蛊发出月痕弹');
// 让弹丸命中 3 次
for (let i = 0; i < 3; i++) {
  const pr = G.entities.projectiles.find(pr => pr.kind === 'moonmark');
  if (pr) { pr.x = e.x; pr.y = e.y; pr.hitIds = []; G.update(0.016); }
}
assert(e.hp < e.maxHp, '月痕命中造成伤害');

// 月影蛊：生成追踪月影
p = fresh(); B.give(p, 'yueying'); combatRoom();
G.entities.enemies.push(dummyEnemy());
p.essence = 100; p.essenceRegen = 0;
G.update(0.016);
assert(G.entities.projectiles.some(pr => pr.kind === 'shadow'), '月影蛊生成追踪月影');

// 岩甲蛊：护盾 + 破盾冲击
p = fresh(); B.give(p, 'yanjia'); p.equipped = ['yanjia']; B.refresh(p); combatRoom();
G.entities.enemies.push(dummyEnemy({ x: 60, y: 0 }));
p.essence = 100; p.essenceRegen = 0; p.shield = 0;
G.update(0.016);
assert(p.shield > 0, '岩甲蛊生成护盾', p.shield);
const hpBefore = G.entities.enemies[0].hp;
p.shield = 5; p.invuln = 0;
G.damagePlayer(50);
assert(G.entities.enemies[0].hp < hpBefore, '岩甲破盾触发范围冲击', hpBefore + ' -> ' + G.entities.enemies[0].hp);

// 血刃蛊：耗气血发血刃
p = fresh(); B.give(p, 'xueren'); combatRoom();
G.entities.enemies.push(dummyEnemy());
p.hp = 100; p.maxHp = 100;
G.update(0.016);
assert(p.hp < 100, '血刃蛊消耗气血', p.hp);
assert(G.entities.projectiles.some(pr => pr.kind === 'blood'), '血刃蛊发出血刃');

// 血雾蛊：释放后持续伤害
p = fresh(); B.give(p, 'xuewu'); p.equipped = ['xuewu']; B.refresh(p); combatRoom();
G.entities.enemies.push(dummyEnemy({ x: 40, y: 0 }));
p.essence = 100; p.essenceRegen = 0;
G.update(0.016);
assert(p.cd.xuewuCloud > 0, '血雾蛊释放持续血雾', p.cd.xuewuCloud);
const hw = G.entities.enemies[0].hp;
for (let i = 0; i < 20; i++) G.update(0.05);
assert(G.entities.enemies[0].hp < hw, '血雾持续伤害敌人');

// 念蛊：标记目标
p = fresh(); B.give(p, 'niangu'); combatRoom();
const em = dummyEnemy(); G.entities.enemies.push(em);
p.essence = 100; p.essenceRegen = 0;
G.update(0.016);
const mindProj = G.entities.projectiles.find(pr => pr.kind === 'mind');
assert(!!mindProj, '念蛊发出念珠');
if (mindProj) { mindProj.x = em.x; mindProj.y = em.y; mindProj.hitIds = []; G.update(0.016); }
assert(em.marked === true, '念蛊命中标记目标');

// 迷魂蛊：近身减速
p = fresh(); B.give(p, 'mihun'); p.equipped = ['mihun']; B.refresh(p); combatRoom();
const es = dummyEnemy({ x: 50, y: 0 }); G.entities.enemies.push(es);
p.essence = 100; p.essenceRegen = 0;
G.update(0.016);
assert(es.slowTimer > 0, '迷魂蛊使近身敌人减速', es.slowTimer);

// 生息蛊：周期回血
p = fresh(); B.give(p, 'shengxi'); combatRoom();
p.hp = 50; p.maxHp = 120; p.cd.regen = 0;
G.update(0.016);
assert(p.hp > 50, '生息蛊周期回复气血', p.hp);

// 慧心蛊：对受控敌人增伤
p = fresh(); B.give(p, 'moonlight'); B.give(p, 'huixin'); combatRoom();
const ec = dummyEnemy({ x: 60, y: 0, slowTimer: 5 });
G.entities.enemies.push(ec);
p.essence = 100; p.essenceRegen = 0; p.costMult = 1;
G.update(0.016);
const mp = G.entities.projectiles.find(pr => !pr.kind);
assert(!!mp, '月光蛊发出月刃');
if (mp) {
  const hp0 = ec.hp;
  mp.x = ec.x; mp.y = ec.y; mp.hitIds = []; G.update(0.016);
  const dealt = hp0 - ec.hp;
  // 基础伤害 (22+6)=28 * dmgMult；受控 +8%
  assert(dealt > 28, '慧心蛊对受控敌人造成额外伤害', dealt.toFixed(1));
}

console.log('== 4. 原创杀招：解锁 / 装备 / 占用 ==');
p = fresh();
B.give(p, 'moonlight', 4); B.give(p, 'yuehen', 3);
p.stones = 100; p.materials = 20;
assert(B.unlockKill(p, 'yue_hua_qian_ren').ok === false, '主蛊未满 Lv.5 不能解锁月华千刃');
B.give(p, 'moonlight', 1); // Lv5
const unlockRes = B.unlockKill(p, 'yue_hua_qian_ren');
assert(unlockRes.ok === true, '主蛊 Lv5 + 辅蛊 Lv3 解锁月华千刃', unlockRes.reason);
assert(p.kills.indexOf('yue_hua_qian_ren') >= 0, '杀招写入已解锁列表');
assert(p.stones === 40 && p.materials === 12, '解锁消耗元石与蛊材', p.stones + '/' + p.materials);
assert(B.unlockKill(p, 'yue_hua_qian_ren').ok === false, '同一杀招不能重复解锁');
// 装备杀招：主蛊/辅蛊原效果被替换
const eqRes = B.toggleKill(p, 'yue_hua_qian_ren');
assert(eqRes.ok === true && p.killEquipped.indexOf('yue_hua_qian_ren') >= 0, '装备杀招成功');
assert(B.level(p, 'moonlight') === 0 && B.level(p, 'yuehen') === 0, '装备杀招后材料蛊普通效果被替换（level 为 0）');
// 再解锁并装备第二个杀招
B.give(p, 'boar', 5); B.give(p, 'heishi', 3);
p.stones = 100; p.materials = 20;
assert(B.unlockKill(p, 'li_po_qian_jun').ok === true, '解锁力破千军');
assert(B.toggleKill(p, 'li_po_qian_jun').ok === true, '装备第二杀招');
assert(p.killEquipped.length === 2, '杀招位最多 2 个');
// 第三个杀招不能装备
B.give(p, 'xueqi', 5); B.give(p, 'xueren', 3);
p.stones = 100; p.materials = 20;
assert(B.unlockKill(p, 'xue_hai_kuang_chao').ok === true, '解锁血海狂潮');
const third = B.toggleKill(p, 'xue_hai_kuang_chao');
assert(third.ok === false && /最多/.test(third.reason || ''), '第 3 个杀招被拒绝（最多 2 个）', third.reason);
// 卸下杀招恢复原蛊效果
B.toggleKill(p, 'yue_hua_qian_ren');
assert(B.level(p, 'moonlight') === 5 && B.level(p, 'yuehen') === 3, '卸下杀招后材料蛊原效果恢复');

console.log('== 5. 杀招战斗效果 ==');
// 月华千刃：1 秒 5 道穿透月刃
p = fresh(); B.give(p, 'moonlight', 5); B.give(p, 'yuehen', 3); p.stones = 100; p.materials = 20;
B.unlockKill(p, 'yue_hua_qian_ren'); B.toggleKill(p, 'yue_hua_qian_ren');
combatRoom(); G.entities.enemies.push(dummyEnemy({ x: 200, y: 0 }));
p.essence = 200; p.maxEssence = 200; p.essenceRegen = 0; p.costMult = 1;
G.update(0.016);
const km = G.entities.projectiles.filter(pr => pr.kind === 'killmoon');
assert(km.length === 5 && km.every(pr => pr.pierce === 3), '月华千刃一次发出 5 道穿透月刃', km.length);

// 力破千军：冲刺范围伤害与击退
p = fresh(); B.give(p, 'boar', 5); B.give(p, 'heishi', 3); p.stones = 100; p.materials = 20;
B.unlockKill(p, 'li_po_qian_jun'); B.toggleKill(p, 'li_po_qian_jun');
combatRoom();
const ed = dummyEnemy({ x: 80, y: 0 }); G.entities.enemies.push(ed);
G.run.player.equipped = ['boar','heishi']; FY2.Build.refresh(G.run.player);
const hpd = ed.hp, x0 = ed.x;
p.dashCd = 0;
G.tryDash();
assert(ed.hp < hpd, '力破千军冲刺造成范围伤害', hpd - ed.hp);
assert(ed.x > x0, '力破千军击退敌人');

// 血海狂潮：耗当前气血 5% 释放血刃
p = fresh(); B.give(p, 'xueqi', 5); B.give(p, 'xueren', 3); p.stones = 100; p.materials = 20;
B.unlockKill(p, 'xue_hai_kuang_chao'); B.toggleKill(p, 'xue_hai_kuang_chao');
combatRoom(); G.entities.enemies.push(dummyEnemy({ x: 200, y: 0 }));
p.hp = 100; p.maxHp = 100;
G.update(0.016);
assert(p.hp < 100, '血海狂潮消耗当前气血', p.hp);
assert(G.entities.projectiles.some(pr => pr.kind === 'blood'), '血海狂潮释放血刃');

// 万念囚笼：释放控制领域
p = fresh(); B.give(p, 'niangu', 5); B.give(p, 'mihun', 3); p.stones = 100; p.materials = 20;
B.unlockKill(p, 'wan_nian_qiu_long'); B.toggleKill(p, 'wan_nian_qiu_long');
combatRoom(); const ecm = dummyEnemy({ x: 60, y: 0 }); G.entities.enemies.push(ecm);
G.run.player.equipped = ['niangu','mihun']; FY2.Build.refresh(G.run.player);
p.essence = 100; p.essenceRegen = 0; p.costMult = 1;
G.update(0.016);
assert(p.cd.killCage > 0, '万念囚笼释放控制领域', p.cd.killCage);
for (let i = 0; i < 10; i++) G.update(0.05);
assert(ecm.slowTimer > 0 && ecm.hp < ecm.maxHp, '囚笼内敌人受控并受伤');

// 月照万念：月刃命中生成念珠跳跃
p = fresh(); B.give(p, 'moonlight', 5); B.give(p, 'niangu', 3); p.stones = 100; p.materials = 20;
B.unlockKill(p, 'yue_zhao_wan_nian'); B.toggleKill(p, 'yue_zhao_wan_nian');
combatRoom(); G.entities.enemies.push(dummyEnemy({ x: 200, y: 0 }));
p.essence = 100; p.essenceRegen = 0; p.costMult = 1;
G.update(0.016);
assert(G.entities.projectiles.some(pr => pr.kind === 'moonmind'), '月照万念发出月刃念珠');

// 血甲逆命：低血获得血甲
p = fresh(); B.give(p, 'bloodskull', 5); B.give(p, 'yanjia', 3); p.stones = 100; p.materials = 20;
B.unlockKill(p, 'xue_jia_ni_ming'); B.toggleKill(p, 'xue_jia_ni_ming');
combatRoom();
p.hp = 40; p.maxHp = 120; p.shield = 0;
G.update(0.016);
assert(p.shield > 0 && p.cd.bloodArmorActive === true, '血甲逆命低血获得血甲', p.shield);

console.log('\nM2 打磨逻辑自测结果: ' + passed + ' 通过, ' + failed + ' 失败');
process.exit(failed ? 1 : 0);
