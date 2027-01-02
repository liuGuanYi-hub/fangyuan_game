/* 蛊真人：春秋重来 2.0 — 浏览器完整流程测试（从主菜单打到第一幕通关）
 * 用法：node tests/browser-playthrough.mjs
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

const port = 9400 + Math.floor(Math.random() * 400);
const userData = path.join(process.env.TEMP || v2, 'fyg2-play-profile-' + Date.now());
const child = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=' + port, '--user-data-dir=' + userData,
  '--window-size=1280,800', '--allow-file-access-from-files', indexUrl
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
  for (let i = 0; i < 30; i++) {
    const m = await cdp.eval('window.__FY2.Game.mode');
    if (m !== 'dialogue') break;
    await cdp.eval('document.getElementById("btn-dialogue-next").click()');
    await sleep(90);
  }
}

async function interactAt(cdp, x, y) {
  await cdp.eval(`(() => { const G = window.__FY2.Game; const p = G.run.player; const c = FY2.util.clampToMap(G.room.map, ${x}, ${y}, p.r); p.x = c[0]; p.y = c[1]; G.interact(); })()`);
  await sleep(220);
}

async function goPortal(cdp) {
  // 若有炼蛊弹窗（清场后经验球拾取触发），像真实玩家一样先选一张再走传送门
  for (let i = 0; i < 6; i++) {
    const refine = await cdp.eval('window.__FY2.Game.mode === "refine"');
    if (!refine) break;
    await cdp.eval('document.querySelector("#refine-grid .refine-card").click()');
    await sleep(120);
  }
  await cdp.eval(`(() => { const G = window.__FY2.Game; const p = G.run.player; const pt = G.entities.portal; p.x = pt.x; p.y = pt.y; G.interact(); })()`);
  await sleep(260);
}

async function pickFirstChoice(cdp) {
  const visible = await cdp.eval('!document.getElementById("screen-choices").classList.contains("hidden")');
  if (!visible) return false;
  await cdp.eval('document.querySelector("#choice-list .choice-card").click()');
  await sleep(200);
  return true;
}

async function clearRoom(cdp, maxSteps = 600) {
  for (let i = 0; i < maxSteps; i++) {
    const done = await cdp.eval('window.__FY2.Game.entities.roomCleared === true');
    if (done) return true;
    await cdp.eval('window.__FY2.Game.update(0.05)');
    const refine = await cdp.eval('window.__FY2.Game.mode === "refine"');
    if (refine) {
      await cdp.eval('document.querySelector("#refine-grid .refine-card").click()');
      await sleep(60);
      continue;
    }
    // 直接击杀场上敌人，验证清场/结算链路
    await cdp.eval(`(() => { const G = window.__FY2.Game; while (G.entities.enemies.length) G.damageEnemy(G.entities.enemies[0], 99999); })()`);
  }
  return false;
}

try {
  const pageWs = await getPageWsUrl();
  const cdp = new CDP(pageWs);
  await cdp.connect();
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await sleep(800);

  console.log('== 完整流程：原著模式 · 第一幕 ==');
  await cdp.eval('document.getElementById("btn-start-origin").click()');
  await sleep(350);
  await finishDialogue(cdp);
  // 新版第一幕：开窍、择蛊、酒肆线索都在重生房内完成
  await interactAt(cdp, 0, -120); // 希望蛊
  await sleep(1100);
  await cdp.eval('document.getElementById("btn-kaiqiao-close").click()');
  await sleep(200);
  await interactAt(cdp, -150, -140); // 家老（择蛊）
  await finishDialogue(cdp);
  check(await pickFirstChoice(cdp), '学堂蛊室选择月光蛊');
  await interactAt(cdp, 150, -140); // 酒肆掌柜
  await finishDialogue(cdp);
  check(await pickFirstChoice(cdp), '酒肆买酒追问线索');
  const hasClue = await cdp.eval('window.__FY2.Game.run.knowledge.liquor_clue === true');
  check(hasClue, '获得酒虫线索');

  // 竹林战斗
  await goPortal(cdp); // -> bamboo
  await sleep(400);
  const roomBamboo = await cdp.eval('window.__FY2.Game.run.roomId');
  check(roomBamboo === 'bamboo', '进入月下竹林', roomBamboo);
  const shotCombat = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-combat.png'), Buffer.from(shotCombat.data, 'base64'));
  const cleared1 = await clearRoom(cdp, 1600);
  check(cleared1, '竹林清场');
  const portalOpen = await cdp.eval('window.__FY2.Game.entities.portal.open === true');
  check(portalOpen, '竹林出口开启');
  const guAfter = await cdp.eval('JSON.stringify(window.__FY2.Game.run.player.gu)');
  console.log('  当前蛊虫: ' + guAfter);
  const level = await cdp.eval('window.__FY2.Game.run.player.level');
  check(level >= 2, '战斗后升级', level);

  // 初炼考核
  await goPortal(cdp); // -> trial
  await sleep(300);
  // 等 Boss 出现后截一张 Boss 血条位置的图
  for (let i = 0; i < 60; i++) { await cdp.eval('window.__FY2.Game.update(0.05)'); const hasBoss = await cdp.eval('window.__FY2.Game.entities.enemies.some(e => e.def && e.def.bossBar)'); if (hasBoss) break; }
  await sleep(200);
  const shotBoss = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-boss.png'), Buffer.from(shotBoss.data, 'base64'));
  const roomTrial = await cdp.eval('window.__FY2.Game.run.roomId');
  check(roomTrial === 'trial', '进入初炼考核', roomTrial);
  const cleared2 = await clearRoom(cdp, 1600);
  check(cleared2, 'Boss 房清场');

  // 第一幕终
  await goPortal(cdp); // -> act_end
  await finishDialogue(cdp);
  const actDone = await cdp.eval('window.__FY2.Game.run.flags.act1Done === true');
  check(actDone, '第一幕完成标记');
  const shotEnd = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-act-end.png'), Buffer.from(shotEnd.data, 'base64'));

  check(await cdp.eval('window.__FY2.Game.mode === "chapter" && document.getElementById("end-summary").textContent.includes("秒")'), '第一幕结算与用时');
  await cdp.eval('document.getElementById("btn-end-next").click()');
  await finishDialogue(cdp);
  check(await cdp.eval('window.__FY2.Game.run.roomId === "school_gate"'), '结算后进入第二幕');

  // 春秋蝉重生（回到检查点）
  const roomBefore = await cdp.eval('window.__FY2.Game.run.roomId');
  const stonesBefore = await cdp.eval('window.__FY2.Game.run.player.stones');
  const boarCheckpoint = await cdp.eval('(window.__FY2.Game.run.checkpoint.player.gu.boar || 0)');
  await cdp.eval(`(() => { const G = window.__FY2.Game; G.run.player.stones += 500; G.run.player.gu.boar = 4; G.run.player.cicadaCharge = 100; G.tryCicada(); })()`);
  await sleep(250);
  const roomAfter = await cdp.eval('window.__FY2.Game.run.roomId');
  const stonesAfter = await cdp.eval('window.__FY2.Game.run.player.stones');
  const rebirths = await cdp.eval('window.__FY2.Game.run.rebirths');
  const boar = await cdp.eval('(window.__FY2.Game.run.player.gu.boar || 0)');
  check(rebirths === 1, '重生次数 +1', rebirths);
  check(stonesAfter === stonesBefore, '重生恢复检查点元石', stonesBefore + ' vs ' + stonesAfter);
  check(boar === boarCheckpoint, '重生恢复检查点蛊虫（丢弃本时线新增）', boar + ' vs ' + boarCheckpoint);
  const toastText = await cdp.eval('document.getElementById("toast").textContent');
  check(toastText.includes('春秋蝉'), '重生提示显示', toastText);
  const shotRebirth = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-rebirth.png'), Buffer.from(shotRebirth.data, 'base64'));

  // 暂停 / 保存 / 返回主菜单 / 继续
  await cdp.eval('document.getElementById("btn-pause").click()');
  await sleep(150);
  const paused = await cdp.eval('window.__FY2.Game.mode === "paused"');
  check(paused, '暂停生效');
  await cdp.eval('document.getElementById("btn-save").click()');
  await sleep(150);
  const saved = await cdp.eval('!!window.__FY2.Save.loadGame()');
  check(saved, '暂停菜单保存成功');
  await cdp.eval('document.getElementById("btn-resume").click()');
  await sleep(150);
  const resumed = await cdp.eval('window.__FY2.Game.mode === "playing"');
  check(resumed, '继续前行恢复游戏');

  // 检查无 JS 报错
  check(cdp.errors.length === 0, '全程无控制台报错', cdp.errors.join(' | '));

  cdp.close();
  console.log('\n完整流程结果: ' + passed + ' 通过, ' + failed + ' 失败');
  child.kill();
  process.exit(failed ? 1 : 0);
} catch (e) {
  console.error('流程测试失败: ' + (e.stack || e));
  child.kill();
  process.exit(1);
}

