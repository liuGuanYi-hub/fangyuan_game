/* 蛊真人：春秋重来 2.0 — M3 第二幕「学堂争锋」逻辑自测
 * 用法：node tests/selftest-m3.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const files = [
  'data/gu.js', 'data/enemies.js', 'data/rooms.js', 'data/act2.js', 'data/act3.js',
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
  else { failed++; console.log('  FAIL ' + name + (extra !== undefined ? ' :: ' + (typeof extra === 'string' ? extra : JSON.stringify(extra)) : '')); }
}
function finishDialogue() {
  let guard = 0;
  while (G.mode === 'dialogue' && guard++ < 80) G.advanceDialogue();
}
function moveTo(x, y) {
  const p = G.run.player;
  const c = U.clampToMap(G.room.map, x, y, p.r);
  p.x = c[0]; p.y = c[1];
}
function interactNpc(idx) {
  const n = G.room.npcs[idx];
  moveTo(n.x, n.y);
  G.interact();
}
function goPortal() {
  const pt = G.entities.portal;
  moveTo(pt.x, pt.y);
  G.interact();
}
function killAllInRoom() {
  let guard = 0;
  while (guard++ < 800) {
    G.update(0.05);
    while (G.entities.enemies.length) G.damageEnemy(G.entities.enemies[0], 99999);
    if (G.mode === 'refine') { G.applyUpgrade(G.refinePicks[0].id); continue; }
    if (G.entities.roomCleared) break;
  }
}
/* 从第一幕终点（act_end）带齐基础装备进入第二幕 */
function enterAct2() {
  G.newRun('origin');
  G.enterRoom('rebirth');
  finishDialogue();
  G.applyAptitude();
  const p = G.run.player;
  B.give(p, 'moonlight', 3); B.give(p, 'boar', 2); B.give(p, 'jade_skin', 2);
  p.equipped = ['moonlight', 'boar', 'jade_skin']; B.refresh(p);
  p.stones = 100; p.materials = 30;
  G.enterRoom('act_end');
  finishDialogue();
  return p;
}

console.log('== 1. 第二幕入口与房间地图 ==');
let p = enterAct2();
assert(G.run.roomId === 'act_end', '第一幕终点');
const exit = G.pickExit(G.room);
assert(exit && exit.to === 'school_gate', '第一幕出口指向第二幕山门', exit && exit.to);
assert(G.run.flags.act1Done === true, '第一幕完成标记');
goPortal();
assert(G.run.roomId === 'school_gate', '进入第二幕学堂山门');
assert(G.currentAct() === 2, '当前幕为第二幕');
finishDialogue();
const map2 = G.actMap();
assert(map2.length >= 8 && map2[0].id === 'school_gate', '第二幕房间地图序列 8+ 节点', map2.length);
assert(G.run.checkpoint && G.run.checkpoint.roomId === 'school_gate', '山门为存档节点（进入即建立检查点）');

console.log('== 2. 月刃考核 ==');
goPortal();
assert(G.run.roomId === 'moon_blade', '进入月刃考核场');
finishDialogue();
assert(G.checkPortalOpen() === false, '考核完成前出口关闭');
interactNpc(0);
finishDialogue();
assert(G.mode === 'exam', '与考官对话后进入考核确认');
G.startExam('moon_blade');
assert(G.mode === 'playing' && G.entities.activeExam, '确认后考核开始');
assert(G.entities.enemies.length === 6, '月刃考核刷出 4 石靶 + 2 电狼', G.entities.enemies.length);
const stone0 = G.run.player.stones;
killAllInRoom();
assert(G.run.cleared['exam:moon_blade'] === true, '月刃考核完成标记');
assert(G.run.examResults && G.run.examResults.moon_blade, '记录月刃考核评级', G.run.examResults && G.run.examResults.moon_blade);
assert(G.run.player.stones > stone0, '考核奖励元石发放', stone0 + '->' + G.run.player.stones);
assert(G.checkPortalOpen() === true, '考核完成后出口开启');
// 重复挑战不重复给奖励
const stonesAfter = G.run.player.stones;
G.entities.activeExam = null;
finishDialogue();
G.startExam('moon_blade');
assert(G.run.player.stones === stonesAfter && G.mode === 'playing' && !G.entities.activeExam, '已完成考核不能重复领奖');

console.log('== 3. 拳脚演武 ==');
goPortal();
assert(G.run.roomId === 'fist_ring', '进入拳脚演武场');
finishDialogue();
interactNpc(0);
finishDialogue();
G.startExam('fist_ring');
assert(G.entities.enemies.length === 2, '拳脚演武刷出 2 石猴');
killAllInRoom();
assert(G.run.cleared['exam:fist_ring'] === true, '拳脚演武完成');
assert(G.run.examResults.fist_ring, '记录拳脚演武评级', G.run.examResults.fist_ring);
// 石靶不移动不攻击
G.enterRoom('moon_blade'); G.mode = 'playing'; G.entities.spawnQueue = []; G.entities.enemies = [];
G.spawnEnemy('target');
const tg = G.entities.enemies[0];
// 单独验证石靶接触，隔离随机出生位置和升级回血。
tg.x = G.run.player.x; tg.y = G.run.player.y;
tg.hp = 100000;
G.run.player.invuln = 0;
const tx = tg.x, ty = tg.y;
const hpT = G.run.player.hp;
for (let i = 0; i < 30; i++) G.update(0.05);
assert(tg.x === tx && tg.y === ty, '石靶保持静止');
assert(G.run.player.hp === hpT, '石靶不造成伤害');

console.log('== 4. 学堂争鸣：班头任命与同窗切磋 ==');
G.enterRoom('fist_ring'); // 回到拳脚演武场（已清场，出口直接开启）
finishDialogue();
goPortal();
assert(G.run.roomId === 'classroom', '进入学堂争鸣');
finishDialogue();
assert(G.checkPortalOpen() === false, '未完成抉择前出口关闭');
interactNpc(0); // 家老
finishDialogue();
assert(G.mode === 'choice', '家老弹出班头选择');
const stonesBeforeRole = G.run.player.stones;
G.choose(G.room.npcs[0].choices[0]);
G.mode = 'playing';
assert(G.run.flags.classRole === 'head', '接受班头之职');
assert(G.run.player.stones === stonesBeforeRole + 10, '班头补助 10 元石', G.run.player.stones + ' vs ' + (stonesBeforeRole + 10));
assert(G.checkPortalOpen() === false, '仅完成班头抉择，出口仍关闭（还需同窗）');
// 同窗切磋
G.enterRoom('classroom');
finishDialogue();
interactNpc(1); // 同窗
finishDialogue();
assert(G.mode === 'choice', '同窗弹出切磋选择');
G.choose(G.room.npcs[1].choices[0]);
G.mode = 'playing';
assert(G.run.flags.duelPath === 'duel', '选择接受切磋');
assert(G.checkPortalOpen() === true, '两项抉择完成后出口开启');
goPortal();
assert(G.run.roomId === 'duel', '进入同窗切磋台');
assert(G.room.nonLethal === true && G.entities.nonLethal === true, '切磋为非致命');
assert(G.pickExit(G.room).to === 'wander', '切磋后前往山道奇遇');
// 同窗会射击
G.update(0.05);
const beforeProj = G.entities.enemyProjectiles.length;
for (let i = 0; i < 100; i++) { G.run.player.invuln = 0; G.update(0.05); if (G.entities.enemyProjectiles.length > beforeProj) break; }
assert(G.entities.enemyProjectiles.length > 0, '同窗会发射弹幕');
// 非致命规则：气血归零判负但仍存活
G.run.player.hp = 1; G.run.player.invuln = 0; G.run.player.shield = 0; G.run.player.gu = {}; G.run.player.equipped = [];
G.damagePlayer(9999);
assert(G.mode !== 'dead' && G.run.player.hp > 0, '切磋落败不会死亡（非致命）');

console.log('== 5. 奇遇池与商队 ==');
goPortal();
assert(G.run.roomId === 'wander', '进入山道奇遇房');
assert(G.entities.encounter && G.entities.encounter.id, '按种子抽取出奇遇', G.entities.encounter && G.entities.encounter.id);
finishDialogue();
assert(G.mode === 'choice', '奇遇对话后弹出选项');
const encId = G.entities.encounter.id;
const encState = { stones: G.run.player.stones, materials: G.run.player.materials };
const beforeBag = JSON.stringify(G.run.player.bag);
G.choose(G.entities.encounter.choices[0]);
G.mode = 'playing';
assert(JSON.stringify(G.run.player.bag) !== beforeBag || G.run.player.stones !== encState.stones || G.run.player.materials !== encState.materials || encId === 'hunter_help' || encId === 'wine_trace', '奇遇选项产生真实效果', encId);
const p2 = G.run.player;
goPortal();
assert(G.run.roomId === 'frog_caravan', '进入蛤蟆商队');
finishDialogue();
G.openShop(G.room.npcs[0]);
assert(G.mode === 'shop', '与商心慈交互打开商店');
const st0 = p2.stones;
p2.stones = 100;
const buy = G.buyShopItem('caravan_boss', 'buy_materials');
assert(buy.ok && p2.stones === 88 && p2.materials >= 3, '购买蛊材扣 12 元石并得蛊材', p2.stones);
const buyLack = (() => { const old = p2.stones; p2.stones = 5; const r = G.buyShopItem('caravan_boss', 'buy_materials'); p2.stones = old; return r; })();
assert(buyLack.ok === false, '元石不足时购买失败');
G.closeShop();
assert(G.mode === 'playing', '关闭商店返回游戏');
// 回归：关闭商店后应完成商队事件并开启出口（此前 choices 永不执行导致出口卡死）
assert(G.run.flags.caravanDone === 'zijin', '离开商队货摊后 caravanDone 生效', G.run.flags.caravanDone);
assert(G.entities.portal.open === true, '商队出口自动开启（不再卡在尚未开启）');
assert(G.checkPortalOpen() === true, '商队 checkPortalOpen 为真');
// 通过传送门离开商队，确认能继续前往年末考核
moveTo(G.entities.portal.x, G.entities.portal.y);
G.interact();
assert(G.run.roomId === 'year_end', '商队出口通往年末考核', G.run.roomId);
G.enterRoom('frog_caravan');
// 紫金石解石
G.enterRoom('frog_caravan');
finishDialogue();
interactNpc(1); // 紫金石
finishDialogue();
assert(G.mode === 'choice', '紫金石弹出解石选择');
const zjStones = p2.stones;
const rolled = FY2.EVENTS.zijin_gamble.roll(U.clone(G.run), U);
const payout = rolled.effects.filter(e => e.type === 'stones').reduce((sum, e) => sum + e.amount, 0);
G.choose(G.room.npcs[1].choices[0]);
G.mode = 'playing';
assert(p2.stones === zjStones - 25 + payout, '解石扣除 25 元石后加上本次收益', zjStones + '->' + p2.stones);
assert(G.lastEventResult && G.lastEventResult.length > 0, '解石产生结果描述', G.lastEventResult);
// 重进奇遇：同一房间不再重复抽奇遇
G.enterRoom('wander');
assert(G.mode === 'playing', '奇遇房重进不再弹出对话/选择');
assert(G.run.roomId === 'wander', '重进奇遇房');

console.log('== 6. 年末考核（方正）与第二幕终 ==');
G.enterRoom('frog_caravan');
// 直接前往年末考核房间（等价于走出口）
G.run.flags.caravanDone = 'zijin';
G.run.cleared.frog_caravan = true;
G.enterRoom('year_end');
assert(G.room.type === 'boss' && G.room.nonLethal === true, '年末考核为非致命 Boss 房');
assert(G.entities.spawnQueue.length >= 1, '年末考核已排队刷出方正与电狼', G.entities.spawnQueue.length);
// 推进若干帧让刷怪队列实际生成敌人
for (let i = 0; i < 60; i++) G.update(0.05);
assert(G.entities.enemies.length >= 1 && G.entities.enemies.some(e => e.type === 'student_elite'), '年末考核刷出方正');
const sz = G.run.player.stones;
killAllInRoom();
assert(G.run.cleared.year_end === true, '年末考核清场');
assert(G.run.player.stones >= sz + 100, '年末考核奖励 100 元石', G.run.player.stones + ' vs ' + sz);
goPortal();
assert(G.run.roomId === 'act2_end', '进入第二幕终');
finishDialogue();
assert(G.run.flags.act2Done === true, '第二幕完成标记');
const stonesEnd = G.run.player.stones;
assert(G.pickExit(G.room).to === 'forest_gate', '第二幕终点通往山林');
// 跨幕进入第三幕
goPortal();
assert(G.run.roomId === 'forest_gate' && G.run.actId === 3, '进入第三幕');

console.log('== 7. 存档节点与跨幕存档 ==');
G.newRun('origin');
G.enterRoom('rebirth'); finishDialogue();
G.applyAptitude();
G.run.player.stones = 100; G.run.player.materials = 30;
B.give(G.run.player, 'moonlight', 3);
G.enterRoom('school_gate');
finishDialogue();
const cpRoom = G.run.checkpoint.roomId;
assert(cpRoom === 'school_gate', '山门进入时写入检查点', cpRoom);
const saved = FY2.Save.loadGame();
assert(saved && saved.run.roomId === 'school_gate', '第二幕进度可存档', saved && saved.run.roomId);
// 越幕后再读档
G.run.player.stones += 999;
FY2.Save.saveGame({ run: G.makeSnapshot(), checkpoint: G.makeSnapshot(), savedAt: Date.now() });
G.newRun('origin');
assert(G.loadSaved() === true, '继续修行读取第二幕存档');
assert(G.run.roomId === 'school_gate' && G.run.checkpoint.roomId === 'school_gate', '读档回到第二幕山门');

console.log('== 8. 逆命/奇遇确定性：同种子同结果 ==');
G.newRun('origin');
G.run.rngState = 123456;
const e1 = G.rollEncounter().id;
G.run.rngState = 123456;
const e2 = G.rollEncounter().id;
assert(e1 === e2, '同种子抽到相同奇遇', e1 + ' vs ' + e2);

console.log('\nM3 第二幕逻辑自测结果: ' + passed + ' 通过, ' + failed + ' 失败');
process.exit(failed ? 1 : 0);
