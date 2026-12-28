/* 蛊真人：春秋重来 2.0 — M2 浏览器测试（构筑面板 / 合炼面板 / 4槽HUD / 交互）
 * 用法：node tests/browser-m2.mjs
 */
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const v2 = path.resolve(__dirname, '..');
const indexUrl = 'file:///' + path.join(v2, 'index.html').replace(/\\/g, '/');

const CHROME = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
].find(p => fs.existsSync(p));
if (!CHROME) { console.error('找不到 Chrome/Edge'); process.exit(2); }

const port = 9600 + Math.floor(Math.random() * 300);
const userData = path.join(process.env.TEMP || v2, 'fyg2-m2-profile-' + Date.now());
const child = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=' + port, '--user-data-dir=' + userData,
  '--window-size=1280,860', '--allow-file-access-from-files', indexUrl
], { stdio: 'ignore' });

async function getPageWsUrl() {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + port + '/json');
      if (r.ok) {
        const list = await r.json();
        const page = list.find(t => t.type === 'page' && t.url && t.url.indexOf('index.html') >= 0);
        if (page && page.webSocketDebuggerUrl) return page.webSocketDebuggerUrl;
      }
    } catch (e) {}
    await sleep(200);
  }
  throw new Error('Chrome 页面调试端口未就绪');
}

class CDP {
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); this.errors = []; }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        const text = (msg.params.args || []).map(a => a.value ?? a.description ?? '').join(' ');
        this.errors.push('console.error: ' + text);
        console.log('  [console.error] ' + text);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        const d = msg.params.exceptionDetails;
        const text = d?.exception?.description || d?.text || '';
        this.errors.push('pageerror: ' + text);
        console.log('  [pageerror] ' + text);
      }
    };
  }
  send(method, params = {}) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error('eval 异常: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
    return r.result?.value;
  }
  close() { try { this.ws.close(); } catch (e) {} }
}

let failed = 0, passed = 0;
function check(cond, name, extra) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.log('  FAIL ' + name + (extra !== undefined ? ' :: ' + JSON.stringify(extra) : '')); }
}

async function finishDialogue(cdp) {
  for (let i = 0; i < 40; i++) {
    const m = await cdp.eval('window.__FY2.Game.mode');
    if (m !== 'dialogue') break;
    await cdp.eval('document.getElementById("btn-dialogue-next").click()');
    await sleep(60);
  }
}

try {
  const pageWs = await getPageWsUrl();
  const cdp = new CDP(pageWs);
  await cdp.connect();
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await sleep(800);

  console.log('== M2 浏览器测试：构筑 / 合炼 ==');
  // 开始原著模式，走到开窍后
  await cdp.eval('document.getElementById("btn-start-origin").click()');
  await sleep(300);
  await finishDialogue(cdp);
  // 直接切到学堂蛊室并开窍，减少前置步骤
  await cdp.eval(`(() => { const G = window.__FY2.Game; G.applyAptitude(); G.run.cleared.kaiqiao = true; G.run.flags.kaiqiaoDone = true; G.enterRoom('gu_room'); })()`);
  await sleep(250);
  await finishDialogue(cdp);
  check(await cdp.eval('window.__FY2.Game.run.roomId === "gu_room"'), '进入学堂蛊室（安全房间）');

  // ---- 1. 4 槽 HUD ----
  const slots = await cdp.eval('Array.from(document.querySelectorAll("#ui-gu-slots .gu-slot")).map(el => el.className)');
  check(slots.length === 5, 'HUD 蛊槽数为 5（4 装备槽 + 春秋蝉）', slots.length);
  check(slots.filter(c => !c.includes('cicada')).length === 4, '其中 4 个为普通装备槽', slots.filter(c => !c.includes('cicada')).length);
  const emptyCount = await cdp.eval('document.querySelectorAll("#ui-gu-slots .gu-slot.empty").length');
  check(emptyCount === 4, '未装备时 4 个槽显示为空', emptyCount);

  // 给玩家蛊虫并验证 HUD 更新
  await cdp.eval(`(() => { const p = window.__FY2.Game.run.player; const B = FY2.Build; B.give(p, 'moonlight'); B.give(p, 'xiaoguang'); B.give(p, 'boar'); B.give(p, 'liquor'); window.__FY2.UI.refreshHud(true); })()`);
  await sleep(150);
  const filled = await cdp.eval('document.querySelectorAll("#ui-gu-slots .gu-slot:not(.cicada):not(.empty)").length');
  check(filled === 4, '装备 4 只蛊后 HUD 4 槽全部显示', filled);
  const brief = await cdp.eval('document.getElementById("ui-essence-regen").textContent');
  check(Number(brief) > 8, 'HUD 显示酒虫提升后的真元恢复', brief);

  // ---- 2. 打开构筑面板 ----
  await cdp.eval('document.getElementById("btn-open-build").click()');
  await sleep(200);
  check(await cdp.eval('window.__FY2.Game.mode === "build"'), '点击构筑按钮进入 build 模式（游戏暂停）');
  check(await cdp.eval('!document.getElementById("screen-build").classList.contains("hidden")'), '构筑面板可见');
  const eqSlots = await cdp.eval('document.querySelectorAll("#build-equipped .build-slot:not(.empty)").length');
  check(eqSlots === 4, '构筑面板显示 4 个已装备槽', eqSlots);
  const bagCards = await cdp.eval('document.querySelectorAll("#build-bag .build-bag-card").length');
  check(bagCards >= 4, '构筑面板背包显示蛊虫卡片', bagCards);
  const statsText = await cdp.eval('document.getElementById("build-stats").textContent');
  check(statsText.includes('真元恢复') && statsText.includes('减伤'), '构筑面板显示属性面板', statsText.slice(0, 40));
  const killCards = await cdp.eval('document.querySelectorAll("#build-kills .kill-card").length');
  check(killCards === 6, '构筑面板显示 6 种原创杀招', killCards);
  // 杀招解锁与装备（补足材料后）
  await cdp.eval(`(() => { const p = window.__FY2.Game.run.player; FY2.Build.give(p,'moonlight',4); p.bag.moonlight=5; p.bag.yuehen=3; FY2.Build.give(p,'yuehen',3); p.stones=200; p.materials=60; FY2.Build.refresh(p); window.__FY2.UI.showBuild(); })()`);
  await sleep(180);
  await cdp.eval('document.querySelector("#build-kills .kill-card[data-kill=yue_hua_qian_ren] .kc-btn").click()');
  await sleep(180);
  const unlocked = await cdp.eval('window.__FY2.Game.run.player.kills.indexOf("yue_hua_qian_ren") >= 0');
  check(unlocked, '点击解锁月华千刃');
  await cdp.eval('document.querySelector("#build-kills .kill-card[data-kill=yue_hua_qian_ren] .kc-btn").click()');
  await sleep(180);
  const killEquipped = await cdp.eval('window.__FY2.Game.run.player.killEquipped.indexOf("yue_hua_qian_ren") >= 0');
  check(killEquipped, '点击装备月华千刃');

  // 卸下一只已装备蛊虫
  await cdp.eval('document.querySelector("#build-equipped .build-slot:not(.empty)").click()');
  await sleep(150);
  const afterUnequip = await cdp.eval('window.__FY2.Game.run.player.equipped.length');
  check(afterUnequip === 3, '点击已装备槽位可卸下蛊虫', afterUnequip);
  // 从背包重新装备
  const bagNotEquipped = await cdp.eval('(document.querySelector("#build-bag .build-bag-card:not(.equipped)") || {}).click && 1');
  await cdp.eval('(document.querySelector("#build-bag .build-bag-card:not(.equipped)") || {click(){}}).click()');
  await sleep(150);
  const afterEquip = await cdp.eval('window.__FY2.Game.run.player.equipped.length');
  check(afterEquip === 4, '点击背包装备蛊虫回槽位', afterEquip);

  // 槽满时尝试装备第 5 只蛊 -> 进入替换选择状态
  // 先把之前为杀招测试加入的蛊虫从背包移除，保证唯一未装备蛊虫是 lotus
  await cdp.eval(`(() => { const p = window.__FY2.Game.run.player; ['moonlight','xiaoguang','boar','liquor','yuehen','yuemang'].forEach(id => { if (id !== 'lotus' && id !== 'moonlight' && id !== 'xiaoguang' && id !== 'boar' && id !== 'liquor') delete p.bag[id]; }); FY2.Build.give(p, 'lotus'); window.__FY2.UI.showBuild(); })()`);
  await sleep(120);
  await cdp.eval('document.querySelector("#build-bag .build-bag-card:not(.equipped)[data-gu=lotus]").click()');
  await sleep(150);
  const swapHint = await cdp.eval('(document.querySelector("#build-swap .build-swap-hint") || {}).textContent || ""');
  check(swapHint.includes('替换'), '槽满时点击背包蛊虫提示替换槽位', swapHint);
  await cdp.eval('document.querySelector("#build-equipped .build-slot:not(.empty)").click()');
  await sleep(150);
  const lotusEquipped = await cdp.eval('window.__FY2.Game.run.player.equipped.indexOf("lotus") >= 0');
  check(lotusEquipped === true, '点击槽位完成替换，新蛊入阵');

  // 合炼入口：安全房间可用
  const forgeBtnEnabled = await cdp.eval('!document.getElementById("btn-build-forge").disabled');
  check(forgeBtnEnabled === true, '安全房间构筑面板中“前往合炼”可用');
  await cdp.eval('document.getElementById("btn-build-forge").click()');
  await sleep(200);
  check(await cdp.eval('window.__FY2.Game.mode === "forge"'), '点击后进入 forge 合炼模式');
  check(await cdp.eval('!document.getElementById("screen-forge").classList.contains("hidden")'), '合炼面板可见');
  const recipeCards = await cdp.eval('document.querySelectorAll("#forge-list .forge-card").length');
  check(recipeCards === 4, '合炼面板显示 4 个配方', recipeCards);

  // 初始材料不足：合炼按钮禁用
  const btnDisabled = await cdp.eval('document.querySelector("#forge-list .forge-card .fc-btn").disabled');
  check(btnDisabled === true, '材料不足时合炼按钮禁用');

  // 补足材料：月光 Lv2 + 小光 Lv2 + 元石/蛊材
  await cdp.eval(`(() => { const p = window.__FY2.Game.run.player; p.bag.moonlight = 2; p.bag.xiaoguang = 2; p.stones = 100; p.materials = 20; FY2.Build.refresh(p); window.__FY2.UI.showForge(); })()`);
  await sleep(200);
  const firstReady = await cdp.eval('document.querySelector("#forge-list .forge-card[data-recipe=yuemang] .fc-state").textContent');
  check(firstReady === '可合炼', '补足材料后月芒蛊配方变为可合炼', firstReady);
  await cdp.eval('document.querySelector("#forge-list .forge-card[data-recipe=yuemang] .fc-btn").click()');
  await sleep(250);
  const hasYuemang = await cdp.eval('window.__FY2.Game.run.player.bag.yuemang === 1 && !window.__FY2.Game.run.player.bag.moonlight');
  check(hasYuemang, '点击合炼后产出月芒蛊并消耗材料蛊');
  const forgeState = await cdp.eval('document.querySelector("#forge-list .forge-card[data-recipe=yuemang] .fc-state").textContent');
  check(forgeState === '已合炼', '合炼后面板显示已合炼', forgeState);
  const shotForge = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-forge.png'), Buffer.from(shotForge.data, 'base64'));

  // 返回构筑 -> 返回战斗
  await cdp.eval('document.getElementById("btn-forge-build").click()');
  await sleep(150);
  check(await cdp.eval('window.__FY2.Game.mode === "build"'), '从合炼返回构筑面板');
  const shotBuild = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-build.png'), Buffer.from(shotBuild.data, 'base64'));
  await cdp.eval('document.getElementById("btn-build-close-2").click()');
  await sleep(200);
  check(await cdp.eval('window.__FY2.Game.mode === "playing"'), '关闭面板回到战斗状态');
  const yuemangOnHud = await cdp.eval('document.getElementById("ui-gu-slots").textContent.includes("月芒蛊")');
  check(yuemangOnHud, 'HUD 显示合炼出的月芒蛊');

  // ---- 3. 战斗房禁止合炼 ----
  await cdp.eval(`(() => { const G = window.__FY2.Game; G.enterRoom('bamboo'); })()`);
  await sleep(250);
  const forgeBtnDisabledInCombat = await cdp.eval('document.getElementById("btn-open-forge").disabled');
  check(forgeBtnDisabledInCombat === true || forgeBtnDisabledInCombat === undefined ? forgeBtnDisabledInCombat !== false : false, '战斗房中合炼按钮禁用', forgeBtnDisabledInCombat);
  // 战斗房用 API 直接调用应被拒绝
  await cdp.eval('window.__FY2.Game.openForge()');
  await sleep(120);
  const stillPlaying = await cdp.eval('window.__FY2.Game.mode === "playing" && document.getElementById("screen-forge").classList.contains("hidden")');
  check(stillPlaying, '战斗房调用 openForge 被拒绝');
  await sleep(300);
  const shotCombat = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-combat-m2.png'), Buffer.from(shotCombat.data, 'base64'));

  check(cdp.errors.length === 0, '全程无控制台报错', cdp.errors.join(' | '));

  cdp.close();
  console.log('\nM2 浏览器测试结果: ' + passed + ' 通过, ' + failed + ' 失败');
  child.kill();
  process.exit(failed ? 1 : 0);
} catch (e) {
  console.error('M2 浏览器测试失败: ' + (e.stack || e));
  child.kill();
  process.exit(1);
}
