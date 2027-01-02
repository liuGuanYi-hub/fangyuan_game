/* 蛊真人：春秋重来 2.0 — 逻辑自测（Node 直接运行，不依赖 DOM）
 * 用法：node tests/selftest.js
 *
 * M5 节奏：第一幕主线为 重生（开场/开窍/择蛊/酒肆）→ 月下竹林 → 初炼考核 → 第一幕终；
 * 旧版独立房间（kaiqiao/gu_room/tavern/shrine_gate/rest/stone_cave）保留为可选支线，本测试也覆盖其可用性。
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
  while (G.mode === 'dialogue' && guard++ < 80) G.advanceDialogue();
}

function moveTo(x, y) {
  const p = G.run.player;
  const c = U.clampToMap(G.room.map, x, y, p.r);
  p.x = c[0]; p.y = c[1];
}

function interactNpc(id) {
  const n = (G.room.npcs || []).find(x => x.id === id || x.name === id) || G.room.npcs[0];
  moveTo(n.x, n.y);
  G.interact();
}

function choose(id) {
  const n = (G.room.npcs || []).find(x => (x.choices || []).some(c => c.id === id));
  if (!n) throw new Error('missing choice ' + id + ' in ' + G.room.id);
  const c = G.npcChoices(n).find(x => x.id === id);
  if (!c) throw new Error('choice not available ' + id);
  G.choose(c);
  G.mode = 'playing';
}

function goPortal() {
  moveTo(G.room.portal.x, G.room.portal.y);
  G.interact();
}

function killRoom() {
  let guard = 0;
  while (guard++ < 1200) {
    G.update(0.05);
    while (G.entities.enemies.length) G.damageEnemy(G.entities.enemies[0], 99999);
    if (G.mode === 'refine') { G.applyUpgrade(G.refinePicks[0].id); continue; }
    if (G.entities.roomCleared) break;
  }
}

console.log('== 1. 开局、开窍与择蛊（重生房合并流程） ==');
G.newRun('origin');
G.enterRoom('rebirth');
assert(G.mode === 'dialogue', '重生房自动播放开场对话');
finishDialogue();
assert(G.mode === 'playing', '对话结束后进入可操作状态');
assert(G.entities.portal.open === false, '未择蛊时传送门关闭');
assert((G.room.npcs || []).length === 3, '重生房含希望蛊/家老/酒肆掌柜三个交互点');
const hope = G.room.npcs.find(n => n.id === 'hope_gu');
moveTo(hope.x, hope.y);
G.interact();
const ap = G.run.player.aptitude;
assert(ap && ap.name === '丙等' && ap.ratio === 44, '原著模式固定丙等 44%', JSON.stringify(ap));
assert(G.run.player.maxEssence === 88, '真元上限 = 200 × 44% = 88', G.run.player.maxEssence);
assert(G.run.flags.kaiqiaoDone === true, '开窍完成标记');
assert(G.run.checkpoint && G.run.checkpoint.roomId === 'rebirth', '开窍后建立检查点');
assert(FY2.Save.loadGame() !== null, '开窍后写入 localStorage 存档');
// 已开窍后再交互不重复触发
moveTo(hope.x, hope.y);
G.interact();
assert(G.run.flags.kaiqiaoDone === true, '已开窍不重复触发');

console.log('== 2. 初始蛊选择 ==');
interactNpc('gu_elder');
finishDialogue();
assert(G.mode === 'choice', '与家老对话后弹出选择');
choose('pick_moonlight');
assert(G.run.player.gu.moonlight === 1, '选择月光蛊');
assert(G.run.flags.guChosen === 'moonlight', '记录初始蛊标记');
assert(G.checkPortalOpen() === true, '择蛊后传送门开启');

console.log('== 3. 酒肆抉择与元石 ==');
interactNpc('tavern_keeper');
finishDialogue();
assert(G.mode === 'choice', '酒肆掌柜弹出选择');
const beforeStones = G.run.player.stones;
choose('buy_wine');
assert(G.run.player.stones === beforeStones - 10, '买酒扣 10 元石', beforeStones + ' -> ' + G.run.player.stones);
assert(G.run.knowledge.liquor_clue === true, '获得酒虫线索（前世情报）');
assert(G.run.flags.tavernDone === 'buy', '酒肆完成标记');

console.log('== 4. 战斗房：多波刷怪、击杀、清场与奖励只结算一次 ==');
goPortal();
assert(G.run.roomId === 'bamboo', '进入月下竹林');
assert(G.entities.portal.open === false, '战斗房入口关闭');
assert(G.mode === 'playing', '战斗房无开场对话');
const stonesBefore = G.run.player.stones;
const matBefore = G.run.player.materials;
for (let i = 0; i < 200; i++) G.update(0.05);
assert(G.entities.enemies.length > 0, '敌人已刷出', G.entities.enemies.length);
// 竹林 4 波：记录总波数并确认清场
const waveCount = G.room.waves.length;
assert(waveCount >= 4, '竹林波次 >= 4', waveCount);
const totalEnemies = G.room.waves.reduce((s, w) => s + w.reduce((a, g) => a + g.count, 0), 0);
assert(totalEnemies >= 20, '竹林怪物总数 >= 20', totalEnemies);
killRoom();
assert(G.entities.roomCleared === true, '清场完成');
assert(G.entities.portal.open === true, '清场后出口开启');
assert(G.run.player.stones === stonesBefore + 22, '元石奖励发放一次', G.run.player.stones + ' vs ' + (stonesBefore + 22));
assert(G.run.player.materials === matBefore + 3, '蛊材奖励发放一次');
assert(G.run.cleared.bamboo === true, '房间清场标记写入');
if (G.mode === 'refine') { G.applyUpgrade(G.refinePicks[0].id); }
// 重新进入已清场房间：不重复刷怪、不重复给奖励
const stonesAfter = G.run.player.stones;
G.enterRoom('bamboo');
assert(G.entities.enemies.length === 0, '已清场房间重进不刷怪');
assert(G.entities.portal.open === true, '已清场房间重进出口直接开启');
assert(G.run.player.stones === stonesAfter, '重进不重复发元石奖励');

console.log('== 5. 可选支线房间仍可用 ==');
// 石门支线
G.enterRoom('shrine_gate');
finishDialogue();
assert(G.mode === 'choice' || G.mode === 'playing', '石门房可进入');
const gate = G.room.npcs[0];
moveTo(gate.x, gate.y);
G.interact();
finishDialogue();
assert(G.mode === 'choice', '石门弹出奇遇选择');
choose('enter_shrine');
assert(G.run.flags.shrinePath === 'trial', '选择推门而入');
assert(G.checkPortalOpen() === true, '奇遇完成后出口开启');
moveTo(G.room.portal.x, G.room.portal.y);
G.interact();
assert(G.run.roomId === 'trial', '按选择进入初炼考核');
// 旧版独立开窍/择蛊/酒肆/休整房间仍可进入
G.newRun('origin');
G.enterRoom('kaiqiao');
assert(G.run.roomId === 'kaiqiao' && G.room.npcs.length > 0, '旧版开窍房支线保留');
G.enterRoom('gu_room');
assert(G.run.roomId === 'gu_room', '旧版蛊室支线保留');
G.enterRoom('rest');
assert(G.run.roomId === 'rest' && G.canForge() === true, '休整房可合炼');
G.enterRoom('stone_cave');
assert(G.run.roomId === 'stone_cave' && G.room.waves.length >= 2, '石猴洞支线保留');

console.log('== 6. Boss 房与第一幕终点 ==');
G.newRun('origin');
G.enterRoom('rebirth'); finishDialogue();
interactNpc('hope_gu');
interactNpc('gu_elder'); finishDialogue();
choose('pick_moonlight');
goPortal(); // -> bamboo
assert(G.run.roomId === 'bamboo', '进入竹林');
killRoom();
goPortal(); // -> trial
assert(G.run.roomId === 'trial', '进入初炼考核');
assert(G.room.type === 'boss', '初炼考核为 boss 房');
assert(G.room.waves.length >= 3, '初炼考核 >= 3 波', G.room.waves.length);
killRoom();
assert(G.entities.roomCleared === true, 'Boss 房清场');
goPortal();
assert(G.run.roomId === 'act_end', '进入第一幕终');
finishDialogue();
assert(G.run.flags.act1Done === true, '第一幕完成标记');

console.log('== 7. 真实重生：回到检查点并保留 meta ==');
G.newRun('origin');
G.enterRoom('rebirth'); finishDialogue();
interactNpc('hope_gu');
interactNpc('gu_elder'); finishDialogue();
choose('pick_moonlight');
interactNpc('tavern_keeper'); finishDialogue();
choose('buy_wine');
assert(G.run.knowledge.liquor_clue === true, '重生前已有前世情报');
goPortal(); // -> bamboo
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
interactNpc('hope_gu');
G.saveCheckpoint();
const saved = FY2.Save.loadGame();
assert(saved && saved.run.roomId === 'rebirth', '存档记录当前房间');
assert(saved.run.player.aptitude.ratio === 44, '存档记录资质');
G.newRun('origin');
assert(G.loadSaved() === true, '继续修行读取存档');
assert(G.run.roomId === 'rebirth', '读取后回到存档房间');
assert(G.run.checkpoint && G.run.checkpoint.roomId === 'rebirth', '检查点一并恢复');

console.log('\n结果: ' + passed + ' 通过, ' + failed + ' 失败');
process.exit(failed ? 1 : 0);
