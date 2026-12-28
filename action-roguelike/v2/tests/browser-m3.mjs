/* 蛊真人：春秋重来 2.0 — M3 第二幕浏览器测试（考核确认、商队商店、奇遇池、房间地图、存档节点）
 * 用法：node tests/browser-m3.mjs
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

const port = 9950 + Math.floor(Math.random() * 100);
const userData = path.join(process.env.TEMP || v2, 'fyg2-m3-profile-' + Date.now());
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

try {
  const pageWs = await getPageWsUrl();
  const cdp = new CDP(pageWs);
  await cdp.connect();
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await sleep(800);

  console.log('== M3 第二幕浏览器测试 ==');
  // 直接进入第二幕测试场景：开始游戏 + 开窍 + 给装备 + 进入山门
  await cdp.eval('document.getElementById("btn-start-origin").click()');
  await sleep(300);
  const finishDlg = () => cdp.eval('(() => { const G = window.__FY2.Game; let g = 0; while (G.mode === "dialogue" && g++ < 80) G.advanceDialogue(); return G.mode; })()');
  await finishDlg();
  await cdp.eval(`(() => { const G = window.__FY2.Game; const p = G.run.player; G.applyAptitude(); G.run.flags.act1Done = true; FY2.Build.give(p, 'moonlight', 3); FY2.Build.give(p, 'boar', 2); FY2.Build.give(p, 'jade_skin', 2); p.equipped = ['moonlight', 'boar', 'jade_skin']; FY2.Build.refresh(p); p.stones = 150; p.materials = 30; G.enterRoom('school_gate'); })()`);
  await sleep(250);
  await finishDlg();
  check(await cdp.eval('window.__FY2.Game.run.roomId === "school_gate"'), '进入第二幕山门');
  const mapNodes = await cdp.eval('document.querySelectorAll("#ui-room-map .rm-node").length');
  check(mapNodes >= 8, 'HUD 渲染第二幕房间地图', mapNodes);
  const curNode = await cdp.eval('(document.querySelector("#ui-room-map .rm-node.current") || {}).textContent');
  check(curNode === '山门', '房间地图高亮当前房间', curNode);
  check(await cdp.eval('window.__FY2.Game.run.checkpoint.roomId === "school_gate"'), '山门存档节点写入');

  // 前往月刃考核场
  await cdp.eval('(() => { const G = window.__FY2.Game; const p = G.run.player; const pt = G.entities.portal; p.x = pt.x; p.y = pt.y; G.interact(); })()');
  await sleep(250);
  await finishDlg();
  check(await cdp.eval('window.__FY2.Game.run.roomId === "moon_blade"'), '进入月刃考核场');
  const examActive = await cdp.eval('window.__FY2.Game.room.type === "exam"');
  check(examActive, '月刃考核场类型为 exam');

  // 走向考官并交互
  await cdp.eval('(() => { const G = window.__FY2.Game; const p = G.run.player; const n = G.room.npcs[0]; p.x = n.x; p.y = n.y; G.interact(); })()');
  await sleep(200);
  await finishDlg();
  await sleep(150);
  const examPanel = await cdp.eval('!document.getElementById("screen-exam").classList.contains("hidden")');
  check(examPanel, '考官对话后显示考核确认面板');
  const examTitle = await cdp.eval('document.getElementById("exam-title").textContent');
  check(examTitle.includes('月刃考核'), '考核确认面板显示月刃考核', examTitle);
  const shotExam = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-exam.png'), Buffer.from(shotExam.data, 'base64'));
  // 点击开始考核
  await cdp.eval('document.getElementById("btn-exam-start").click()');
  await sleep(250);
  check(await cdp.eval('window.__FY2.Game.mode === "playing" && !!window.__FY2.Game.entities.activeExam'), '点击开始考核后进入考核');
  const enemiesSpawned = await cdp.eval('window.__FY2.Game.entities.enemies.length + window.__FY2.Game.entities.spawnQueue.length');
  check(enemiesSpawned === 6, '考核刷出 4 石靶 + 2 电狼', enemiesSpawned);
  // 直接击杀完成考核
  await cdp.eval(`(() => { const G = window.__FY2.Game; let g = 0; while (g++ < 400 && !G.entities.roomCleared) { G.update(0.05); while (G.entities.enemies.length) G.damageEnemy(G.entities.enemies[0], 99999); if (G.mode === 'refine') { document.querySelector('#refine-grid .refine-card').click(); } } })()`);
  await sleep(300);
  const examDone = await cdp.eval('window.__FY2.Game.run.cleared["exam:moon_blade"] === true');
  check(examDone, '浏览器内完成月刃考核');
  const grade = await cdp.eval('(window.__FY2.Game.run.examResults || {}).moon_blade');
  check(!!grade, '记录考核评级', grade);
  // 已清场弹窗可能停在 refine，处理掉
  await cdp.eval('(() => { const G = window.__FY2.Game; if (G.mode === "refine") { G.applyUpgrade(G.refinePicks[0].id); } })()');
  await sleep(150);

  // 前往商队：直接进入 frog_caravan
  await cdp.eval('window.__FY2.Game.enterRoom("frog_caravan")');
  await sleep(250);
  await finishDlg();
  await cdp.eval('(() => { const G = window.__FY2.Game; const p = G.run.player; const n = G.room.npcs[0]; p.x = n.x; p.y = n.y; G.interact(); })()');
  await sleep(250);
  const shopPanel = await cdp.eval('!document.getElementById("screen-shop").classList.contains("hidden")');
  check(shopPanel, '与商心慈交互打开商店');
  const shopCards = await cdp.eval('document.querySelectorAll("#shop-list .shop-card").length');
  check(shopCards === 3, '商店显示 3 件商品', shopCards);
  const stonesBeforeBuy = await cdp.eval('window.__FY2.Game.run.player.stones');
  await cdp.eval('document.querySelector("#shop-list .shop-card[data-item=buy_materials] .sc-btn").click()');
  await sleep(200);
  const stonesAfterBuy = await cdp.eval('window.__FY2.Game.run.player.stones');
  check(stonesAfterBuy === stonesBeforeBuy - 12, '点击购买扣 12 元石', stonesBeforeBuy + '->' + stonesAfterBuy);
  const shotShop = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-shop.png'), Buffer.from(shotShop.data, 'base64'));
  await cdp.eval('document.getElementById("btn-shop-close").click()');
  await sleep(200);
  check(await cdp.eval('window.__FY2.Game.mode === "playing"'), '关闭商店返回游戏');

  // 紫金石解石
  await cdp.eval('(() => { const G = window.__FY2.Game; const p = G.run.player; const n = G.room.npcs[1]; p.x = n.x; p.y = n.y; G.interact(); })()');
  await sleep(200);
  await finishDlg();
  await sleep(150);
  const choiceVisible = await cdp.eval('!document.getElementById("screen-choices").classList.contains("hidden")');
  check(choiceVisible, '紫金石弹出解石选择');
  await cdp.eval('document.querySelector("#choice-list .choice-card").click()');
  await sleep(250);
  check(await cdp.eval('window.__FY2.Game.mode === "playing"'), '选择解石后回到游戏');
  const eventText = await cdp.eval('window.__FY2.Game.lastEventResult || ""');
  check(eventText.length > 0, '解石产生随机结果提示', eventText);

  // 奇遇池
  await cdp.eval('window.__FY2.Game.enterRoom("wander")');
  await sleep(250);
  const encId = await cdp.eval('(window.__FY2.Game.entities.encounter || {}).id');
  check(!!encId, '山道奇遇抽出奇遇', encId);
  await finishDlg();
  await sleep(150);
  const encChoiceVisible = await cdp.eval('!document.getElementById("screen-choices").classList.contains("hidden")');
  check(encChoiceVisible, '奇遇对话后弹出选项');
  const encTitle = await cdp.eval('document.getElementById("choice-title").textContent');
  check(encTitle.length > 0, '奇遇显示名称', encTitle);
  await cdp.eval('document.querySelector("#choice-list .choice-card").click()');
  await sleep(200);
  check(await cdp.eval('window.__FY2.Game.mode === "playing"'), '奇遇选择后回到游戏');
  const shotWander = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-act2.png'), Buffer.from(shotWander.data, 'base64'));

  // 非致命切磋房
  await cdp.eval('window.__FY2.Game.enterRoom("duel")');
  await sleep(250);
  check(await cdp.eval('window.__FY2.Game.entities.nonLethal === true'), '切磋房标记为非致命');
  await cdp.eval('(() => { const G = window.__FY2.Game; G.update(0.1); G.run.player.hp = 1; G.run.player.invuln = 0; G.run.player.shield = 0; G.damagePlayer(9999); })()');
  await sleep(150);
  check(await cdp.eval('window.__FY2.Game.mode !== "dead" && window.__FY2.Game.run.player.hp > 0'), '切磋失败不触发死亡');

  check(cdp.errors.length === 0, '全程无控制台报错', cdp.errors.join(' | '));

  cdp.close();
  console.log('\nM3 第二幕浏览器测试结果: ' + passed + ' 通过, ' + failed + ' 失败');
  child.kill();
  process.exit(failed ? 1 : 0);
} catch (e) {
  console.error('M3 浏览器测试失败: ' + (e.stack || e));
  child.kill();
  process.exit(1);
}
