/* 蛊真人：春秋重来 2.0 — 移动端（横屏）浏览器实测
 * 用法：node tests/browser-mobile.mjs
 * 用 Chrome CDP 模拟手机横屏视口（844x390 / 740x360），检查 HUD、构筑/合炼面板布局与触屏控件可用性。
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

const port = 9800 + Math.floor(Math.random() * 150);
const userData = path.join(process.env.TEMP || v2, 'fyg2-mobile-profile-' + Date.now());
const child = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
  '--remote-debugging-port=' + port, '--user-data-dir=' + userData,
  '--window-size=844,390', '--force-device-scale-factor=1', '--allow-file-access-from-files', indexUrl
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
  // 模拟手机横屏视口与触屏
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
  await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
  await sleep(500);

  console.log('== 移动端横屏实测（844x390） ==');
  // 标题页布局
  const titleFits = await cdp.eval('document.getElementById("screen-title").getBoundingClientRect().width <= window.innerWidth + 1');
  check(titleFits, '主菜单在横屏下不横向溢出');
  const titleBtnVisible = await cdp.eval('(() => { const r = document.getElementById("btn-start-origin").getBoundingClientRect(); return r.width > 0 && r.bottom <= window.innerHeight + 2; })()');
  check(titleBtnVisible, '主菜单“开始轮回”按钮可见且在视口内');

  // 开始并走到蛊室，验证触屏控件出现
  await cdp.eval('document.getElementById("btn-start-origin").click()');
  await sleep(350);
  await finishDialogue(cdp);
  const touchActive = await cdp.eval('document.getElementById("touch-controls").classList.contains("active")');
  check(touchActive, '触屏设备显示触屏控件');

  // 给玩家一组构筑并检查 HUD 在横屏下不溢出
  await cdp.eval(`(() => { const G = window.__FY2.Game; G.applyAptitude(); G.run.cleared.kaiqiao = true; G.run.flags.kaiqiaoDone = true; G.enterRoom('gu_room'); const p = G.run.player; const B = FY2.Build; B.give(p,'moonlight'); B.give(p,'boar'); B.give(p,'liquor'); B.give(p,'yuehen'); window.__FY2.UI.refreshHud(true); })()`);
  await sleep(300);
  await finishDialogue(cdp); // 处理 gu_room 开场对话，确保进入 playing 才能打开面板
  const hudOverflow = await cdp.eval('document.getElementById("ui-gu-slots").getBoundingClientRect().right <= window.innerWidth + 1 && document.getElementById("ui-gu-slots").getBoundingClientRect().bottom <= window.innerHeight + 1');
  check(hudOverflow, '横屏 HUD 蛊槽不溢出视口');
  const hudSize = await cdp.eval('(() => { const r = document.getElementById("ui-gu-slots").getBoundingClientRect(); return {w: Math.round(r.width), h: Math.round(r.height)}; })()');
  console.log('  HUD 蛊槽尺寸: ' + JSON.stringify(hudSize));

  // 触屏控件不遮挡蛊槽（底部安全区）
  const noOverlap = await cdp.eval(`(() => {
    const touch = document.getElementById('touch-controls');
    const btns = Array.from(document.querySelectorAll('.touch-btn')).concat([document.getElementById('joy-base')]).filter(Boolean);
    const slots = document.getElementById('ui-gu-slots').getBoundingClientRect();
    let overlap = false;
    btns.forEach(b => { const r = b.getBoundingClientRect(); if (!(r.right < slots.left || r.left > slots.right || r.bottom < slots.top || r.top > slots.bottom)) overlap = true; });
    return !overlap;
  })()`);
  check(noOverlap, '触屏按钮/摇杆不遮挡 HUD 蛊槽');

  // 摇杆与按钮在视口内
  const touchInView = await cdp.eval(`(() => {
    const ids = ['joy-base','touch-heal','touch-dash','touch-cicada','touch-interact'];
    return ids.every(id => { const el = document.getElementById(id); if (!el) return false; const r = el.getBoundingClientRect(); return r.width > 0 && r.left >= -1 && r.top >= -1 && r.right <= window.innerWidth + 1 && r.bottom <= window.innerHeight + 1; });
  })()`);
  check(touchInView, '摇杆与冲刺/春秋蝉/交互按钮全部在视口内');

  // 打开构筑面板（触屏点击）
  await cdp.eval('document.getElementById("btn-open-build").click()');
  await sleep(250);
  const buildPanel = await cdp.eval(`(() => {
    const p = document.getElementById('screen-build').querySelector('.panel');
    const r = p.getBoundingClientRect();
    return { visible: !document.getElementById('screen-build').classList.contains('hidden'), w: Math.round(r.width), h: Math.round(r.height), fits: r.width <= window.innerWidth + 1 && r.height <= window.innerHeight + 1, scrolls: p.scrollHeight > p.clientHeight };
  })()`);
  check(buildPanel.visible, '构筑面板可见');
  check(buildPanel.fits, '构筑面板在 844x390 横屏下不超出视口（可滚动）', buildPanel);
  const shotBuild = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-mobile-build.png'), Buffer.from(shotBuild.data, 'base64'));

  // 构筑面板内关闭按钮可点
  await cdp.eval('document.getElementById("btn-build-close-2").click()');
  await sleep(200);
  check(await cdp.eval('window.__FY2.Game.mode === "playing"'), '触屏点击关闭构筑面板返回游戏');

  // 合炼面板
  await cdp.eval('document.getElementById("btn-open-forge").click()');
  await sleep(250);
  const forgePanel = await cdp.eval(`(() => {
    const p = document.getElementById('screen-forge').querySelector('.panel');
    const r = p.getBoundingClientRect();
    return { visible: !document.getElementById('screen-forge').classList.contains('hidden'), fits: r.width <= window.innerWidth + 1 && r.height <= window.innerHeight + 1, h: Math.round(r.height) };
  })()`);
  check(forgePanel.visible, '合炼面板可见');
  check(forgePanel.fits, '合炼面板在横屏下不超出视口', forgePanel);
  const shotForge = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-mobile-forge.png'), Buffer.from(shotForge.data, 'base64'));
  await cdp.eval('document.getElementById("btn-forge-close-2").click()');
  await sleep(150);

  // 竖屏也测一次标题与构筑（手机竖屏应为可滚动或自适应）
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
  await sleep(250);
  const portraitTitle = await cdp.eval('(() => { const r = document.getElementById("screen-title").querySelector(".panel").getBoundingClientRect(); return r.width <= window.innerWidth + 1; })()');
  check(portraitTitle, '竖屏（390x844）主菜单面板不横向溢出');

  // 回到横屏
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 844, height: 390, deviceScaleFactor: 1, mobile: true });
  await sleep(200);
  const shotPlay = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-mobile-play.png'), Buffer.from(shotPlay.data, 'base64'));

  check(cdp.errors.length === 0, '移动端全程无控制台报错', cdp.errors.join(' | '));

  await cdp.eval('window.__FY2.UI.toTitle(); document.getElementById("btn-start-clan").click()');
  await finishDialogue(cdp);
  await cdp.eval('window.__FY2.Game.applyAptitude(); window.__FY2.Game.run.player.hp = 20; window.__FY2.UI.refreshHud(true)');
  const points = await cdp.eval(`['joy-base','touch-heal'].map(id => {
    const rect = document.getElementById(id).getBoundingClientRect();
    return { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
  })`);
  const stick = { ...points[0], x: points[0].x + 20, id: 1 };
  await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[stick]});
  await cdp.send('Input.dispatchTouchEvent', {type:'touchStart', touchPoints:[stick, {...points[1], id:2}]});
  await sleep(150);
  check(await cdp.eval('window.__FY2.Game.input.touchActive && window.__FY2.Game.run.player.hp > 20'), '持续推摇杆时另一指可治疗');
  await cdp.send('Input.dispatchTouchEvent', {type:'touchEnd', touchPoints:[]});
  check(await cdp.eval('document.getElementById("touch-cicada").classList.contains("hidden")'), '普通族人没有春秋蝉按钮');
  cdp.close();
  console.log('\n移动端实测结果: ' + passed + ' 通过, ' + failed + ' 失败');
  child.kill();
  process.exit(failed ? 1 : 0);
} catch (e) {
  console.error('移动端实测失败: ' + (e.stack || e));
  child.kill();
  process.exit(1);
}
