/* 蛊真人：春秋重来 2.0 — M4 逻辑自测（第四幕/第五幕/六结局/剧情重生/档案/旧档迁移）
 * 用法：node tests/selftest-act5.js
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const root = path.join(__dirname, '..');
const files = [
  'data/gu.js', 'data/enemies.js', 'data/rooms.js', 'data/act2.js', 'data/act3.js',
  'data/act4.js', 'data/act5.js', 'data/endings.js',
  'src/util.js', 'src/audio.js', 'src/save.js', 'src/build.js', 'src/game.js', 'src/endings.js'
];
const store = {};
globalThis.localStorage = {
  getItem: (k) => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: (k) => { delete store[k]; }
};
for (const f of files) vm.runInThisContext(fs.readFileSync(path.join(root, f), 'utf8'), { filename: f });

const FY2 = globalThis.FY2;
const G = FY2.Game, U = FY2.util, E = FY2.Endings;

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
function interactNpc(id) {
  const n = (G.room.npcs || []).find(n => n.id === id || n.name === id) || G.room.npcs[0];
  if (!n) throw new Error('no npc in ' + G.room.id);
  moveTo(n.x, n.y);
  G.interact();
}
function choose(id) {
  const npcs = G.room.npcs || [];
  let found = null;
  for (const n of npcs) {
    const list = G.npcChoices(n);
    const c = list.find(x => x.id === id);
    if (c) { found = c; break; }
  }
  if (!found) throw new Error(G.room.id + ' missing choice ' + id);
  G.choose(found);
  G.mode = 'playing';
}
function goPortal() {
  const pt = G.entities.portal;
  moveTo(pt.x, pt.y);
  G.interact();
}
function next(id) {
  goPortal();
  if (G.run.roomId !== id) throw new Error('expected ' + id + ', got ' + G.run.roomId);
  finishDialogue();
}
function killAllInRoom() {
  let guard = 0;
  while (guard++ < 900) {
    G.update(0.05);
    while (G.entities.enemies.length) G.damageEnemy(G.entities.enemies[0], 99999);
    if (G.mode === 'refine') { G.applyUpgrade(G.refinePicks[0].id); continue; }
    if (G.entities.roomCleared) break;
  }
}
function start(hero) {
  G.newRun('origin', hero || 'fangyuan');
  G.run.rngState = 34567;
  G.applyAptitude();
  G.enterRoom('gu_room'); finishDialogue();
  const elder = G.room.npcs[0];
  const picks = G.npcChoices(elder);
  G.choose(picks[0]);
  G.mode = 'playing';
  // 直接进入第三幕终点，减少重复路径
  G.run.act1Done = true; G.run.act2Done = true; G.run.act3Done = true;
  G.enterRoom('act3_end'); finishDialogue();
  return G.run.player;
}

console.log('== 1. 第四幕数据与流程 ==');
const A4 = FY2.ACT4, A5 = FY2.ACT5;
assert(A4 && A4.id === 4 && A4.rooms && Object.keys(A4.rooms).length >= 8, 'ACT4 房间 >= 8', A4 && Object.keys(A4.rooms || {}));
assert(A5 && A5.id === 5 && A5.rooms && Object.keys(A5.rooms).length >= 8, 'ACT5 房间 >= 8', A5 && Object.keys(A5.rooms || {}));
for (const [act, rooms] of [[4, A4.rooms], [5, A5.rooms]]) {
  for (const [id, def] of Object.entries(rooms)) {
    assert(def.id === id, act + ' 房间 id 一致 ' + id);
    assert(def.act === act, act + ' 房间 act 正确 ' + id);
    assert(def.title && def.map && def.spawn && def.portal && def.exits, act + ' 房间字段齐全 ' + id);
    for (const ex of def.exits) {
      if (ex.to) assert(!!FY2.roomById(ex.to) || ex.to === 'wolf_lake', act + ' exits 闭合 ' + id + ' -> ' + ex.to);
      if (ex.toByFlag) assert(!!FY2.roomById(ex.toByFlag.default), act + ' exits 默认闭合 ' + id);
    }
  }
}
assert(FY2.ENEMY_DEFS.thunder_wolf_king && FY2.ENEMY_DEFS.cunning_bei, '第四幕敌人已注册');
assert(FY2.ENEMY_DEFS.gu_yue_yidai && FY2.ENEMY_DEFS.tianhe_shangren, '第五幕敌人已注册');
assert(FY2.ACT_MAP[4] && FY2.ACT_MAP[4].length === 8, 'ACT_MAP[4] 8 节点');
assert(FY2.ACT_MAP[5] && FY2.ACT_MAP[5].length === 8, 'ACT_MAP[5] 8 节点');
assert(FY2.ENDINGS && FY2.ENDINGS.length === 6, '六结局配置');

console.log('== 2. 第四幕完整流程 ==');
let p = start('fangyuan');
G.enterRoom('act3_end'); finishDialogue();
goPortal();
assert(G.run.roomId === 'wolf_gate', 'act3_end 传送进入 wolf_gate');
finishDialogue();
interactNpc('wolf_elder'); choose('wolf_ready');
next('wolf_wall');
killAllInRoom();
assert(G.entities.roomCleared, 'wolf_wall 清场');
next('wolf_battle'); killAllInRoom();
next('merit_hall'); finishDialogue();
interactNpc('merit_elder'); choose('merit_rank');
assert(G.run.player.rankName === '三转初阶' || G.run.player.rank >= 3, '战功晋升三转', G.run.player.rankName + '/' + G.run.player.rank);
next('yuan_spring'); finishDialogue();
interactNpc('spring_lotus'); choose('take_lotus');
assert(FY2.Build.level(G.run.player, 'lotus') >= 1, '获得天元宝莲');
next('wolf_king'); killAllInRoom();
assert(G.run.cleared['wolf_king'], '雷冠头狼 Boss 清场');
next('wolf_ambush'); finishDialogue();
interactNpc('ambush_choice'); choose('ambush_gate');
next('act4_end'); finishDialogue();
assert(G.run.act4Done === true, '第四幕完成标记');
assert(G.run.player.stones > 0, '第四幕结算有元石');
goPortal();
assert(G.run.roomId === 'wolf_lake', 'act4_end 进入第五幕 wolf_lake');

console.log('== 3. 第五幕四条成功路线 ==');
function runAct5(route) {
  G.newRun('origin', 'fangyuan');
  G.run.rngState = 34567;
  G.applyAptitude();
  G.enterRoom('gu_room'); finishDialogue();
  G.choose(G.npcChoices(G.room.npcs[0])[0]); G.mode = 'playing';
  G.run.act1Done = true; G.run.act2Done = true; G.run.act3Done = true; G.run.act4Done = true;
  G.enterRoom('wolf_lake'); finishDialogue();
  if (route === 'clan') { G.run.flags.reputation = 20; }
  if (route === 'defy') { G.run.player.aptitude = { key: 'jue', name: '十绝体', ratio: 100 }; }
  interactNpc('tie_ruonan'); choose('investigate_help');
  next('blood_lake'); finishDialogue();
  killAllInRoom();
  interactNpc('guyue_yidai'); choose('bloodlake_talk');
  next('heaven_crane'); finishDialogue();
  killAllInRoom();
  interactNpc('crane_choice'); choose(route === 'solo' ? 'crane_break' : 'crane_snatch');
  next('catastrophe'); finishDialogue();
  interactNpc('bai_choice');
  choose(route === 'modao' ? 'catastrophe_ally' : route === 'solo' ? 'catastrophe_solo' : route === 'clan' ? 'catastrophe_clan' : 'catastrophe_solo');
  next('rebirth_hall'); finishDialogue();
  interactNpc('rebirth_choice');
  choose(route === 'modao' ? 'second_ally' : route === 'defy' ? 'second_suppress' : 'second_self');
  next('blood_skull'); finishDialogue();
  interactNpc('blood_choice');
  choose(route === 'modao' ? 'blood_both' : route === 'solo' ? 'blood_give_up' : route === 'clan' ? 'blood_only_skull' : 'blood_give_up');
  next('escape'); finishDialogue();
  interactNpc('escape_choice');
  choose(route === 'modao' ? 'escape_modao' : route === 'solo' ? 'escape_solo' : route === 'clan' ? 'escape_clan' : 'escape_defy');
  next('act5_end'); finishDialogue();
  return G.run;
}
for (const [route, expectId, expectName] of [['modao', 'modao_bugai', '魔性不改'], ['solo', 'duxing_tianxia', '独行天下'], ['clan', 'guyue_yimai', '古月遗脉'], ['defy', 'yinian_nitian', '一念逆天']]) {
  const run = runAct5(route);
  assert(run.ended === true, route + ' 已结算');
  assert(run.ending && run.ending.id === expectId, route + ' 结局=' + expectName, run.ending && run.ending.id);
  assert(run.flags.escapeRoute === route, route + ' escapeRoute 正确', run.flags.escapeRoute);
  assert(run.flags.act5Done === true, route + ' act5Done');
  assert(run.ending.nextVolume === '白骨山' && run.ending.nextVolumeStatus === '待开发', route + ' 下一卷待开发');
}

console.log('== 4. 失败结局与优先级 ==');
// 血湖亡魂：显式路线条件不满足且无其它成功条件
let failRun = { flags: { escapeRoute: 'modao' }, player: { aptitude: { key: 'bing', name: '丙等' } }, mode: 'origin' };
let r1 = E.resolve(failRun, {});
assert(r1.id === 'xuehu_wanghun', '条件不满足回退血湖亡魂', r1.id);
// 光阴断绝：灾变后重生耗尽
let timeRun = { flags: { catastrophe: true, endingFail: 'guangyin_duanjue' }, rebirths: 2, player: { aptitude: { key: 'bing' } } };
let r2 = E.resolve(timeRun, {});
assert(r2.id === 'guangyin_duanjue', '灾变后重生耗尽=光阴断绝', r2.id);
// 优先级：同时满足 modao 与 solo 条件时，显式 solo 但原著条件俱在 → 应判 modao（priority 90 > 80）
let prioRun = {
  flags: { escapeRoute: 'solo', bloodSkull: true, yinyang: true, allyBai: true, secondTimeline: true, catastropheChoice: 'solo' },
  player: { aptitude: { key: 'bing' } }
};
let r3 = E.resolve(prioRun, {});
assert(r3.id === 'modao_bugai', '原著路线优先于独行', r3.id);

console.log('== 5. 剧情重生与前世情报 ==');
let sr = { flags: { catastrophe: true }, knowledge: { liquor_clue: true }, seed: 42, rebirths: 0, storyRebirths: 0 };
assert(E.canStoryRebirth(sr).ok === true, '灾变后可剧情重生');
let ok1 = E.applyStoryRebirth(sr);
assert(sr.flags.secondTimeline === true && sr.storyRebirths === 1, '剧情重生写入 secondTimeline 与次数', JSON.stringify({ ok: ok1.ok, roll: ok1.roll }));
assert(E.canStoryRebirth(sr).ok === false, '剧情重生最多一次');
assert(E.intelOptions(sr).length >= 1 && E.hasIntel(sr, 'liquor_clue'), '前世情报可读取');

console.log('== 6. 存档与旧档迁移 ==');
G.newRun('origin', 'fangyuan');
G.applyAptitude();
G.enterRoom('gu_room'); finishDialogue();
G.choose(G.npcChoices(G.room.npcs[0])[0]); G.mode = 'playing';
G.saveCheckpoint();
assert(FY2.Save.loadGame() !== null, 'M4 存档写入');
assert(FY2.Save.loadGame().run.act4Done === false && FY2.Save.loadGame().run.storyRebirths === 0, '存档含 M4 字段');
let old = FY2.Save.loadGame();
delete old.run.act4Done; delete old.run.act5Done; delete old.run.storyRebirths;
delete old.checkpoint.act4Done; delete old.checkpoint.act5Done; delete old.checkpoint.storyRebirths;
FY2.Save.saveGame(old);
assert(G.loadSaved() === true, '旧档可加载');
assert(G.run.act4Done === false && G.run.storyRebirths === 0, '旧档缺字段安全补全');
// 档案去重
const arcBefore = FY2.Save.loadArchive().entries.length;
let dupRun = { ended: true, ending: { id: 'modao_bugai', name: '魔性不改' }, flags: {}, player: { aptitude: { name: '丙等' } } };
E.finalize(dupRun, {});
const arcAfter = FY2.Save.loadArchive().entries.length;
assert(arcAfter === arcBefore, '已结算 run 不重复写档案', arcBefore + '->' + arcAfter);

console.log('M4 逻辑自测结果: ' + passed + ' 通过, ' + failed + ' 失败');
if (failed) process.exit(1);

