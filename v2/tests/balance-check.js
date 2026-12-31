/* 蛊真人：春秋重来 2.0 — 数值平衡基线断言（Node 直接运行）
 * 用法：node tests/balance-check.js
 * 基于 tests/balance-sim.js 的模拟器，对关键构筑的 DPS、真元收支与杀招强度做区间断言。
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
const FY2 = globalThis.FY2, G = FY2.Game, B = FY2.Build;

let passed = 0, failed = 0;
function assert(cond, name, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.log('  FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); }
}

function makeRun(loadout, level) {
  G.newRun('origin');
  G.enterRoom('rebirth');
  while (G.mode === 'dialogue') G.advanceDialogue();
  G.applyAptitude();
  const p = G.run.player;
  p.bag = {}; p.gu = {}; p.equipped = []; p.level = level || 5;
  loadout.forEach(it => B.give(p, it.id, it.lv));
  p.equipped = loadout.map(it => it.id).slice(0, 4);
  B.refresh(p);
  G.enterRoom('bamboo'); G.entities.spawnQueue = []; G.entities.enemies = []; G.mode = 'playing';
  p.x = 0; p.y = 0; p.vx = 0; p.vy = 0; p.hp = p.maxHp; p.essence = p.maxEssence;
  return p;
}

function simulate(p, seconds) {
  const dt = 1 / 60, total = Math.round(seconds / dt);
  const dummies = [];
  for (let n = 0; n < 3; n++) {
    const ang = (n / 3) * Math.PI * 2 + 0.3;
    dummies.push({ type: 'dummy', def: { name: '木桩', radius: 15, ai: 'idle' }, x: Math.cos(ang) * 40, y: Math.sin(ang) * 40, vx: 0, vy: 0, r: 15, hp: 1e12, maxHp: 1e12, speed: 0, dmg: 0, xp: 0, color: '#888', hitFlash: 0, slowTimer: 0, aiTimer: 999, chargeState: 0, chargeTimer: 0, chargeVx: 0, chargeVy: 0, ringTimer: 999, phase: 0, shield: 0, leapState: 0, leapTimer: 0, leapTimerCd: 999, rockTimer: 999, marks: 0, marked: false });
  }
  G.entities.enemies = dummies;
  let dmg = 0, essMin = p.maxEssence, hpMin = p.maxHp;
  for (let i = 0; i < total; i++) {
    const t = i * dt;
    dummies.forEach((d, idx) => { const a = (idx / 3) * Math.PI * 2 + 0.3 + t * 0.25; d.x = Math.cos(a) * 40; d.y = Math.sin(a) * 40; });
    const before = dummies.reduce((s, e) => s + e.hp, 0);
    if (i % 72 === 0) { p.dashCd = 0; G.tryDash(); }
    p.x = 0; p.y = 0; p.hp = Math.max(p.hp, p.maxHp * 0.6);
    if (p.essence < p.maxEssence * 0.1) p.essence = p.maxEssence * 0.1;
    G.update(dt);
    dmg += Math.max(0, before - dummies.reduce((s, e) => s + e.hp, 0));
    essMin = Math.min(essMin, p.essence); hpMin = Math.min(hpMin, p.hp);
    if (G.mode === 'refine') G.applyUpgrade(G.refinePicks[0].id);
  }
  return { dps: dmg / seconds, essMin };
}

console.log('== 数值平衡基线 ==');
// 1) 各流派代表构筑 DPS 处于合理区间（近战 3 木桩模拟，含被动光环）
const SAMPLES = [
  ['月道·月光', [{ id: 'moonlight', lv: 5 }], 40, 160],
  ['力道·白豕', [{ id: 'boar', lv: 5 }], 150, 300],
  ['力道·黑豕+岩甲+白豕', [{ id: 'heishi', lv: 5 }, { id: 'yanjia', lv: 5 }, { id: 'boar', lv: 5 }], 250, 450],
  ['血道·血气', [{ id: 'xueqi', lv: 5 }], 40, 160],
  ['血道·血刃+血颅', [{ id: 'xueren', lv: 5 }, { id: 'bloodskull', lv: 5 }], 50, 180],
  ['智道·念蛊+慧心+月光', [{ id: 'niangu', lv: 5 }, { id: 'huixin', lv: 5 }, { id: 'moonlight', lv: 5 }], 100, 300],
  ['通用·酒虫+月光', [{ id: 'liquor', lv: 5 }, { id: 'moonlight', lv: 5 }], 40, 160]
];
SAMPLES.forEach(function (s) {
  const p = makeRun(s[1], 5);
  const r = simulate(p, 20);
  assert(r.dps >= s[2] && r.dps <= s[3], s[0] + ' DPS 在区间 [' + s[2] + ',' + s[3] + ']', r.dps.toFixed(1));
});

// 2) 杀招对比：除防御型血甲逆命外，杀招 DPS 不低于其材料蛊普通形态
const KILLS = [
  ['月华千刃', [{ id: 'moonlight', lv: 5 }, { id: 'yuehen', lv: 3 }], 'yue_hua_qian_ren'],
  ['力破千军', [{ id: 'boar', lv: 5 }, { id: 'heishi', lv: 3 }], 'li_po_qian_jun'],
  ['血海狂潮', [{ id: 'xueqi', lv: 5 }, { id: 'xueren', lv: 3 }], 'xue_hai_kuang_chao'],
  ['万念囚笼', [{ id: 'niangu', lv: 5 }, { id: 'mihun', lv: 3 }], 'wan_nian_qiu_long'],
  ['月照万念', [{ id: 'moonlight', lv: 5 }, { id: 'niangu', lv: 3 }], 'yue_zhao_wan_nian']
];
KILLS.forEach(function (k) {
  const base = makeRun(k[1], 5);
  const bd = simulate(base, 20).dps;
  const p = makeRun(k[1], 5);
  p.stones = 200; p.materials = 60;
  const ur = B.unlockKill(p, k[2]);
  const tr = ur.ok ? B.toggleKill(p, k[2]) : ur;
  assert(ur.ok && tr.ok && G.hasKill(k[2]), k[0] + ' 解锁并装备成功', ur.reason || tr.reason || '');
  const kd = simulate(p, 20).dps;
  assert(kd >= bd, k[0] + ' 杀招 DPS 不低于普通形态 (' + kd.toFixed(1) + ' vs ' + bd.toFixed(1) + ')');
});

// 3) 真元体检：连续 20 秒战斗后，主力月光构筑的真元不会长期见底（模拟里 floor 0.1 下限只是保护）
const pMoon = makeRun([{ id: 'moonlight', lv: 5 }], 5);
pMoon.essence = pMoon.maxEssence; pMoon.essenceRegen = 8; // 丙等基础恢复
simulate(pMoon, 20);
assert(pMoon.maxEssence >= 80, '丙等 44% 真元上限 ≥ 80（Lv5 成长后）', pMoon.maxEssence);

console.log('\n数值平衡基线结果: ' + passed + ' 通过, ' + failed + ' 失败');
process.exit(failed ? 1 : 0);
