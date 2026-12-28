/* 蛊真人：春秋重来 2.0 — 逻辑自测（Node 直接运行，不依赖 DOM）
 * 用法：node tests/selftest.js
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

// 最小 localStorage 桩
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
const U = FY2.util;

let passed = 0, failed = 0;
function assert(cond, name, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.log('  FAIL ' + name + (extra ? ' :: ' + extra : '')); }
}

function finishDialogue() {
  let guard = 0;
  while (G.mode === 'dialogue' && guard++ < 50) G.advanceDialogue();
}

function moveTo(x, y) {
  const p = G.run.player;
  const c = U.clampToMap(G.room.map, x, y, p.r);
  p.x = c[0]; p.y = c[1];
}

console.log('== 1. 开局与原著模式开窍 ==');
G.newRun('origin');
G.enterRoom('rebirth');
assert(G.mode === 'dialogue', '重生房自动播放开场对话');
finishDialogue();
assert(G.mode === 'playing', '对话结束后进入可操作状态');
assert(G.entities.portal.open === true, '重生房传送门开启');
moveTo(G.room.portal.x, G.room.portal.y);
G.interact();
assert(G.run.roomId === 'kaiqiao', '通过传送门进入开窍大典');
finishDialogue();
const hope = G.room.npcs[0];
moveTo(hope.x, hope.y);
G.interact();
const ap = G.run.player.aptitude;
assert(ap && ap.name === '丙等' && ap.ratio === 44, '原著模式固定丙等 44%', JSON.stringify(ap));
assert(G.run.player.maxEssence === 88, '真元上限 = 200 × 44% = 88', G.run.player.maxEssence);
assert(G.run.flags.kaiqiaoDone === true, '开窍完成标记');
assert(G.run.checkpoint && G.run.checkpoint.roomId === 'kaiqiao', '开窍后建立检查点');
assert(FY2.Save.loadGame() !== null, '开窍后写入 localStorage 存档');

console.log('== 2. 初始蛊选择 ==');
moveTo(G.room.portal.x, G.room.portal.y);
G.interact();
assert(G.run.roomId === 'gu_room', '进入学堂蛊室');
finishDialogue();
const elder = G.room.npcs[0];
moveTo(elder.x, elder.y);
G.interact();
finishDialogue();
assert(G.mode === 'choice', '与家老对话后弹出选择');
G.choose(elder.choices[0]);
G.mode = 'playing';
assert(G.run.player.gu.moonlight === 1, '选择月光蛊');
assert(G.run.flags.guChosen === 'moonlight', '记录初始蛊标记');
assert(G.checkPortalOpen() === true, '选蛊后传送门开启');

console.log('== 3. 酒肆抉择与元石 ==');
moveTo(G.room.portal.x, G.room.portal.y);
G.interact();
assert(G.run.roomId === 'tavern', '进入青竹酒肆');
finishDialogue();
const keeper = G.room.npcs[0];
moveTo(keeper.x, keeper.y);
G.interact();
finishDialogue();
assert(G.mode === 'choice', '酒肆掌柜弹出选择');
const beforeStones = G.run.player.stones;
G.choose(keeper.choices[0]);
G.mode = 'playing';
assert(G.run.player.stones === beforeStones - 10, '买酒扣 10 元石', beforeStones + ' -> ' + G.run.player.stones);
assert(G.run.knowledge.liquor_clue === true, '获得酒虫线索（前世情报）');
assert(G.run.flags.tavernDone === 'buy', '酒肆完成标记');

console.log('== 4. 战斗房：刷怪、击杀、清场与奖励只结算一次 ==');
moveTo(G.room.portal.x, G.room.portal.y);
G.interact();
assert(G.run.roomId === 'bamboo', '进入月下竹林');
assert(G.entities.portal.open === false, '战斗房入口关闭');
assert(G.mode === 'playing', '战斗房无开场对话');
const stonesBefore = G.run.player.stones;
const xpBefore = G.run.player.xp;
const matBefore = G.run.player.materials;
for (let i = 0; i < 200; i++) G.update(0.05);
assert(G.entities.enemies.length > 0, '敌人已刷出', G.entities.enemies.length);
// 直接击杀全部敌人，模拟战斗结束
let guard = 0;
while (guard++ < 500) {
  G.update(0.05);
  while (G.entities.enemies.length) {
    const e = G.entities.enemies[0];
    G.damageEnemy(e, 99999);
  }
  if (G.entities.roomCleared) break;
}
assert(G.entities.roomCleared === true, '清场完成');
assert(G.entities.portal.open === true, '清场后出口开启');
assert(G.run.player.stones === stonesBefore + 15, '元石奖励发放一次', G.run.player.stones + ' vs ' + (stonesBefore + 15));
assert(G.run.player.materials === matBefore + 2, '蛊材奖励发放一次');
assert(G.run.cleared.bamboo === true, '房间清场标记写入');
// 清场期间可能升级进入 refine，处理掉
if (G.mode === 'refine') { G.applyUpgrade(G.refinePicks[0].id); }
// 重新进入已清场房间：不重复刷怪、不重复给奖励
const stonesAfter = G.run.player.stones;
G.enterRoom('bamboo');
assert(G.entities.enemies.length === 0, '已清场房间重进不刷怪');
assert(G.entities.portal.open === true, '已清场房间重进出口直接开启');
assert(G.run.player.stones === stonesAfter, '重进不重复发元石奖励');

console.log('== 5. 奇遇房与休整房 ==');
moveTo(G.room.portal.x, G.room.portal.y);
G.interact();
assert(G.run.roomId === 'shrine_gate', '进入花酒遗藏石门');
finishDialogue();
const gate = G.room.npcs[0];
moveTo(gate.x, gate.y);
G.interact();
finishDialogue();
assert(G.mode === 'choice', '石门弹出奇遇选择');
G.choose(gate.choices[0]);
G.mode = 'playing';
assert(G.run.flags.shrinePath === 'trial', '选择推门而入');
assert(G.checkPortalOpen() === true, '奇遇完成后出口开启');
moveTo(G.room.portal.x, G.room.portal.y);
G.interact();
assert(G.run.roomId === 'trial', '按选择进入初炼考核');

console.log('== 6. Boss 房与第一幕终点 ==');
assert(G.room.type === 'boss', '初炼考核为 boss 房');
for (let i = 0; i < 100; i++) G.update(0.05);
let guard2 = 0;
while (guard2++ < 800) {
  G.update(0.05);
  while (G.entities.enemies.length) G.damageEnemy(G.entities.enemies[0], 99999);
  if (G.entities.roomCleared) break;
}
if (G.mode === 'refine') G.applyUpgrade(G.refinePicks[0].id);
assert(G.entities.roomCleared === true, 'Boss 房清场');
moveTo(G.room.portal.x, G.room.portal.y);
G.interact();
assert(G.run.roomId === 'act_end', '进入第一幕终');
finishDialogue();
assert(G.run.flags.act1Done === true, '第一幕完成标记');

console.log('== 7. 真实重生：回到检查点并保留 meta ==');
G.newRun('origin');
G.enterRoom('rebirth'); finishDialogue();
moveTo(G.room.portal.x, G.room.portal.y); G.interact(); finishDialogue();
moveTo(G.room.npcs[0].x, G.room.npcs[0].y); G.interact();
moveTo(G.room.portal.x, G.room.portal.y); G.interact(); finishDialogue();
const el2 = G.room.npcs[0]; moveTo(el2.x, el2.y); G.interact(); finishDialogue();
G.choose(el2.choices[0]); G.mode = 'playing';
moveTo(G.room.portal.x, G.room.portal.y); G.interact(); finishDialogue();
const kp2 = G.room.npcs[0]; moveTo(kp2.x, kp2.y); G.interact(); finishDialogue();
G.choose(kp2.choices[0]); G.mode = 'playing';
assert(G.run.knowledge.liquor_clue === true, '重生前已有前世情报');
moveTo(G.room.portal.x, G.room.portal.y); G.interact();
assert(G.run.roomId === 'bamboo', '进入战斗房（此时为检查点）');
const cpRoom = G.run.checkpoint.roomId;
const cpStones = G.run.checkpoint.player.stones;
// 改动状态：拿奖励、加蛊、改血、消耗元石
G.run.player.stones += 100;
G.run.player.gu.boar = 3;
G.run.player.hp = 5;
G.run.player.cicadaCharge = 100;
G.run.rebirths = 0; G.run.backlash = 0;
G.tryCicada();
assert(G.run.roomId === cpRoom, '重生回到检查点房间', G.run.roomId);
assert(G.run.player.stones === cpStones, '重生恢复检查点元石（不复制本时线收益）', G.run.player.stones + ' vs ' + cpStones);
assert(!G.run.player.gu.boar, '重生恢复检查点蛊虫');
assert(G.run.player.hp === G.run.player.maxHp || G.run.player.hp > 5, '重生恢复气血');
assert(G.run.knowledge.liquor_clue === true, '重生保留前世情报');
assert(G.run.rebirths === 1 && G.run.backlash === 1, '重生次数与反噬保留');
assert(G.run.player.aptitude.name === '丙等' && G.run.player.aptitude.ratio === 44, '重生后资质不变');
// 第二次重生：反噬使最大气血 -15%
const maxHpBefore = G.run.player.maxHp;
G.run.player.cicadaCharge = 100;
G.tryCicada();
assert(G.run.rebirths === 2, '可重生第二次');
assert(G.run.player.maxHp === Math.round(maxHpBefore * 0.85), '第二次重生后最大气血降低 15%', maxHpBefore + ' -> ' + G.run.player.maxHp);
// 第三次被拒绝
G.run.player.cicadaCharge = 100;
const rBefore = G.run.rebirths;
G.tryCicada();
assert(G.run.rebirths === rBefore, '普通战斗最多重生两次');

console.log('== 8. 三选一兜底：全部满级不空白 ==');
G.newRun('origin');
G.enterRoom('rebirth'); finishDialogue();
for (const id of FY2.GU_POOL) G.run.player.gu[id] = FY2.GU_DEFS[id].maxLv;
G.mode = 'playing';
G.openRefine('测试');
assert(G.mode === 'refine', '进入炼蛊选择');
assert(G.refinePicks.length === 3, '满级时仍给出 3 张兜底卡', G.refinePicks.length);
const firstPick = G.refinePicks[0].id;
const stones0 = G.run.player.stones;
G.applyUpgrade(firstPick);
assert(G.mode === 'playing', '选择后回到战斗');
assert(G.run.player.stones >= stones0, '兜底卡生效');

console.log('== 9. 逆命模式资质分布 ==');
G.newRun('fate');
let dist = {};
for (let i = 0; i < 400; i++) {
  G.newRun('fate');
  const a = G.rollAptitude();
  dist[a.name] = (dist[a.name] || 0) + 1;
  if (!(a.ratio >= 20 && a.ratio <= 100)) { failed++; console.log('  FAIL 资质范围异常 ' + JSON.stringify(a)); }
}
console.log('  分布(400次): ' + JSON.stringify(dist));
assert(dist['丙等'] > 100 && dist['甲等'] > 20 && dist['丁等'] > 30, '逆命模式分布大致符合权重');

console.log('== 10. 存档读取 ==');
G.newRun('origin');
G.enterRoom('rebirth'); finishDialogue();
moveTo(G.room.portal.x, G.room.portal.y); G.interact(); finishDialogue();
moveTo(G.room.npcs[0].x, G.room.npcs[0].y); G.interact();
G.saveCheckpoint();
const saved = FY2.Save.loadGame();
assert(saved && saved.run.roomId === 'kaiqiao', '存档记录当前房间');
assert(saved.run.player.aptitude.ratio === 44, '存档记录资质');
G.newRun('origin');
assert(G.loadSaved() === true, '继续修行读取存档');
assert(G.run.roomId === 'kaiqiao', '读取后回到存档房间');
assert(G.run.checkpoint && G.run.checkpoint.roomId === 'kaiqiao', '检查点一并恢复');

console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
process.exit(failed ? 1 : 0);
