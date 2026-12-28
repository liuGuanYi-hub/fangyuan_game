/* 用 Chrome DevTools Protocol 打开 file:// 页面做端到端冒烟（不依赖 puppeteer）
 * 用法：node tests/browser-smoke.mjs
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

const port = 9333 + Math.floor(Math.random() * 500);
const userData = path.join(process.env.TEMP || v2, 'fyg2-smoke-profile-' + Date.now());
const args = [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=' + port, '--user-data-dir=' + userData,
  '--window-size=1280,800', '--allow-file-access-from-files', indexUrl
];
const child = spawn(CHROME, args, { stdio: 'ignore' });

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
  constructor(wsUrl) { this.wsUrl = wsUrl; this.id = 0; this.pending = new Map(); }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((res, rej) => { this.ws.onopen = res; this.ws.onerror = rej; });
    this.ws.onmessage = (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
      } else if (msg.method === 'Runtime.consoleAPICalled') {
        const text = (msg.params.args || []).map(a => a.value ?? a.description ?? '').join(' ');
        if (msg.params.type === 'error') console.log('  [console.error] ' + text);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        console.log('  [pageerror] ' + (msg.params.exceptionDetails?.exception?.description || msg.params.exceptionDetails?.text));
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

  console.log('== 浏览器冒烟：' + indexUrl + ' ==');
  const title = await cdp.eval('document.title');
  check(title.includes('蛊真人：春秋重来 2.0'), '页面标题正确', title);
  const hasFY2 = await cdp.eval('typeof window.__FY2 === "object" && !!window.__FY2.Game');
  check(hasFY2 === true, '脚本加载成功（file:// 经典脚本）');
  const startVisible = await cdp.eval('!document.getElementById("screen-title").classList.contains("hidden")');
  check(startVisible === true, '主菜单可见');

  // 点击原著模式开始
  await cdp.eval('document.getElementById("btn-start-origin").click()');
  await sleep(400);
  let mode = await cdp.eval('window.__FY2.Game.mode');
  check(mode === 'dialogue', '开始后播放开场对话', mode);
  const dlgVisible = await cdp.eval('!document.getElementById("screen-dialogue").classList.contains("hidden")');
  check(dlgVisible === true, '对话框显示');
  const dlgWho = await cdp.eval('document.getElementById("dlg-who").textContent');
  check(dlgWho === '旁白', '对话说话人正确', dlgWho);

  // 点完对话
  for (let i = 0; i < 10; i++) {
    const m = await cdp.eval('window.__FY2.Game.mode');
    if (m !== 'dialogue') break;
    await cdp.eval('document.getElementById("btn-dialogue-next").click()');
    await sleep(120);
  }
  mode = await cdp.eval('window.__FY2.Game.mode');
  check(mode === 'playing', '对话结束进入可操作状态', mode);
  const room = await cdp.eval('window.__FY2.Game.run.roomId');
  check(room === 'rebirth', '当前房间为重生房', room);

  // 通过传送门交互走到开窍房（把玩家移到传送门）
  await cdp.eval(`(() => { const G = window.__FY2.Game; const p = G.run.player; const pt = G.entities.portal; p.x = pt.x; p.y = pt.y; G.interact(); })()`);
  await sleep(250);
  let room2 = await cdp.eval('window.__FY2.Game.run.roomId');
  check(room2 === 'kaiqiao', '按 F 交互进入开窍大典', room2);
  for (let i = 0; i < 10; i++) {
    const m = await cdp.eval('window.__FY2.Game.mode');
    if (m !== 'dialogue') break;
    await cdp.eval('window.__FY2.Game.advanceDialogue()');
    await sleep(80);
  }
  // 走到希望蛊前交互
  await cdp.eval(`(() => { const G = window.__FY2.Game; const p = G.run.player; const n = G.room.npcs[0]; p.x = n.x; p.y = n.y; G.interact(); })()`);
  await sleep(300);
  const kqVisible = await cdp.eval('!document.getElementById("screen-kaiqiao").classList.contains("hidden")');
  check(kqVisible === true, '开窍演出面板显示');
  const kqName = await cdp.eval('document.getElementById("kq-name").textContent');
  check(kqName === '丙等', '原著模式显示丙等', kqName);
  const kqDesc = await cdp.eval('document.getElementById("kq-desc").textContent');
  check(kqDesc.includes('44%'), '开窍面板显示 44%', kqDesc);
  await sleep(1100);
  const closeVisible = await cdp.eval('!document.getElementById("btn-kaiqiao-close").classList.contains("hidden")');
  check(closeVisible === true, '开窍完成后出现收功按钮');
  await cdp.eval('document.getElementById("btn-kaiqiao-close").click()');
  await sleep(200);
  const kqHidden = await cdp.eval('document.getElementById("screen-kaiqiao").classList.contains("hidden")');
  check(kqHidden === true, '收功后返回游戏');

  const hudVisible = await cdp.eval('!document.getElementById("hud").classList.contains("hidden")');
  check(hudVisible === true, 'HUD 可见');
  const aptText = await cdp.eval('document.getElementById("ui-aptitude").textContent');
  check(aptText.includes('丙等'), 'HUD 显示资质', aptText);
  const essText = await cdp.eval('document.getElementById("ui-essence-text").textContent');
  check(essText.startsWith('88'), 'HUD 真元上限为 88', essText);

  // 存档存在
  const saved = await cdp.eval('!!window.__FY2.Save.loadGame()');
  check(saved === true, '开窍后自动存档写入 localStorage');
  // 存档键独立，不碰旧版
  const oldKey = await cdp.eval('localStorage.getItem("gzr_best_score")');
  check(oldKey === null, '未读写旧版 gzr_best_score');

  // 截图
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const shotPath = path.join(v2, 'tests', 'browser-smoke.png');
  fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
  console.log('  截图已保存: ' + shotPath);

  // 回到主菜单并检查继续修行按钮可用
  await cdp.eval('window.__FY2.UI.toTitle()');
  await sleep(200);
  const contDisabled = await cdp.eval('document.getElementById("btn-continue").disabled');
  check(contDisabled === false, '有存档时“继续修行”可用');

  // 继续修行
  await cdp.eval('document.getElementById("btn-continue").click()');
  await sleep(300);
  const room3 = await cdp.eval('window.__FY2.Game.run.roomId');
  check(room3 === 'kaiqiao', '继续修行回到存档房间', room3);

  // M2：HUD 显示 4 个装备槽（共 5 槽含春秋蝉）
  const slotCount = await cdp.eval('document.querySelectorAll("#ui-gu-slots .gu-slot").length');
  check(slotCount === 5, 'HUD 显示 4 装备槽 + 春秋蝉槽', slotCount);
  const equipSlotCount = await cdp.eval('document.querySelectorAll("#ui-gu-slots .gu-slot:not(.cicada)").length');
  check(equipSlotCount === 4, 'HUD 装备槽为 4 个', equipSlotCount);

  cdp.close();
  console.log('\n浏览器冒烟结果: ' + passed + ' 通过, ' + failed + ' 失败');
  child.kill();
  process.exit(failed ? 1 : 0);
} catch (e) {
  console.error('冒烟失败: ' + (e.stack || e));
  child.kill();
  process.exit(1);
}
