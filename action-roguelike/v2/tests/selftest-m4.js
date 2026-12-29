/* 蛊真人：春秋重来 2.0 — M3 第二幕「学堂争锋」逻辑自测
 * 用法：node tests/selftest-m4.js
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

function start(hero, choice) {
  G.newRun('fate', hero);
  G.run.rngState = 34567;
  G.applyAptitude();
  G.enterRoom('gu_room'); finishDialogue();
  const elder = G.room.npcs[0];
  const picks = G.npcChoices(elder);
  assert(picks.length === 3, hero + ' 初选三只蛊');
  G.choose(picks[choice]);
  assert(!G.npcChoices(elder).length, '不能重复择蛊');
  assert(G.run.natalGu === (hero === 'clan' ? G.run.flags.guChosen : 'cicada'), '本命蛊正确');
  assert(B.level(G.run.player,'moonlight') === 1, '任何初选都有攻击手段');
  G.enterRoom('bamboo'); finishDialogue(); G.saveCheckpoint();
  return G.run.player;
}
for (const hero of ['clan','fangyuan']) {
  for(let i = 0; i < 3; i++) {
    const p = start(hero, i);
    const x = p.x;
    G.setKey('d',true);
    p.hp = 20; p.essence = 17;
    assert(!G.tryHeal() && p.hp === 20 && p.essence === 17, '缺真元不扣费');
    p.essence = 45;
    assert(G.tryHeal() && p.hp === 50 && p.essence === 27, '手动回春');
    assert(!G.tryHeal() && p.essence === 27, '冷却不扣费');
    G.update(0.05); G.setKey('d',false);
    assert(p.x > x && p.healCd > 0, '回春不打断移动');
    G.saveCheckpoint(); G.loadSaved();
    assert(G.run.hero === hero && G.run.player.healCd > 0, '读档保留身份和冷却');
  }
}
let p = start('clan',0);
p.cicadaCharge = 100;
G.tryCicada();
assert(!G.run.rebirths, '无蝉不能主动重生');
p.invuln = 0; G.damagePlayer(99999);
assert(G.mode === 'dead' && !G.run.rebirths, '无蝉致死直接结算');
p = start('fangyuan',0);
G.update(0.05); G.mode = 'paused'; G.update(3);
assert(G.run.chapterTime === 0.05 && G.run.pauseTime === 3, '计时排除暂停');
G.mode = 'playing';
p.cicadaCharge = 100; p.invuln = 0; G.damagePlayer(99999);
assert(G.run.rebirths === 1 && G.run.chapterTime === 0.05 && G.run.player.cicadaCharge === 0, '重生后保留用时并消耗充能');
G.run.player.cicadaCharge = 100; G.tryCicada();
G.loadSaved();
assert(G.run.player.maxHp === 102, '读档保留二次反噬');
const old = FY2.Save.loadGame();
for(const item of [old.run,old.checkpoint]) {
  delete item.hero; delete item.hasCicada; delete item.natalGu;
}
FY2.Save.saveGame(old); G.loadSaved();
assert(G.run.hasCicada && G.run.checkpoint.hero === 'fangyuan', '兼容旧逆命存档');

function choose(id) {
  const c = G.room.npcs.flatMap(n => G.npcChoices(n)).find(c => c.id === id);
  if(!c) throw Error(G.room.id + ' missing ' + id);
  G.choose(c);
  G.mode = 'playing';
}
function next(id) {
  goPortal();
  if (G.run.roomId !== id) throw Error('expected '+ id + ', got ' + G.run.roomId);
  finishDialogue();
}
for (const [idx,group] of ['qingshu','chishan','moyan','jiaosan','solo'].entries()) {
  console.log('第三幕 · '+ group);
  p = start('fangyuan',0);
  p.stones = 100; p.materials = 10;
  G.enterRoom('forest_gate'); finishDialogue();
  choose('join_'+group);
  next('group_camp');
  assert(G.run.flags.group === group,'小组选择');
  choose(idx%2 ? 'task_frozen' : 'task_deer');
  next('mountain_wander');
  G.choose(G.entities.encounter.choices[1]); G.mode = 'playing';
  next(idx%2 ? 'frozen_marsh' : 'deer_hunt');
  if(group === 'solo') {
    const before = p.stones;
    p.invuln = 0; p.hp = 1; G.damagePlayer(99999);
    assert(G.run.flags.taskFailed && before === p.stones, '捕鹿失手不发赏金');
  } else {
    killAllInRoom();
  }
  assert(G.run.flags.taskSettled, '任务已结算');
  next('beast_tide'); killAllInRoom();
  next('boar_ridge');
  choose(idx%2 ? 'boar_bypass' : 'boar_challenge');
  if(!(idx%2)) { next('boar_fight'); killAllInRoom(); }
  next('hidden_tomb'); choose('tomb_take_all');
  next('stone_monkey'); killAllInRoom();
  next('bai_meet'); choose(idx%2 ? 'bai_talk' : 'bai_fight');
  if(!(idx%2)) {
    next('bai_fight');
    if(idx === 0) {
      p.hp = 1; p.invuln = 0; p.shield = 0; p.cicadaCharge = 100;
      G.damagePlayer(99999);
      assert(!G.run.rebirths && G.run.flags.baiFightResult === 'lose','白凝冰切磋落败不触发重生');
    } else killAllInRoom();
  }
  next('qingshu_conflict'); choose('conflict_watch');
  next('act3_end');
  const end = p.stones;
  G.enterRoom('act3_end');
  assert(G.run.act3Done && p.stones === end,'第三幕完成且不重复领奖');
  G.loadSaved();
  assert(G.run.flags.group === group && G.run.roomId === 'act3_end','存档保留小组与终点');
}
console.log('M4：' + passed + ' 通过，' + failed + ' 失败');
if(failed) process.exit(1);
