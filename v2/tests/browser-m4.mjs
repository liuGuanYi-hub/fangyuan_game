/* 用 Chrome DevTools Protocol 走通 M4：第四幕狼潮 → 第五幕魔性不改 → 结局结算 → 档案
 * 用法：node tests/browser-m4.mjs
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

const port = 9800 + Math.floor(Math.random() * 500);
const userData = path.join(process.env.TEMP || v2, 'fyg2-m4-profile-' + Date.now());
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

const HELPERS = `
  window.__T = {
    G: function(){ return window.__FY2.Game; },
    finish: function(){ const G=window.__FY2.Game; let n=0; while(G.mode==='dialogue'&&n++<80) G.advanceDialogue(); },
    npc: function(id){ const G=window.__FY2.Game; const p=G.run.player; const n=(G.room.npcs||[]).find(x=>x.id===id||x.name===id)||G.room.npcs[0]; if(!n) throw new Error('no npc '+G.room.id); p.x=n.x; p.y=n.y; G.interact(); },
    choose: function(id){ const G=window.__FY2.Game; let c=null; for(const n of (G.room.npcs||[])){ const l=G.npcChoices(n); const f=l.find(x=>x.id===id); if(f){c=f;break;} } if(!c) throw new Error('no choice '+id+' in '+G.room.id); G.choose(c); G.mode='playing'; G.entities.portal.open=G.checkPortalOpen(); },
    portal: function(){ const G=window.__FY2.Game; let g=0; while(g++<6 && G.mode==='refine'){ G.applyUpgrade(G.refinePicks[0].id); } const p=G.run.player; const pt=G.entities.portal; p.x=pt.x; p.y=pt.y; G.interact(); },
    kill: function(){ const G=window.__FY2.Game; let n=0; while(n++<900){ G.update(0.05); while(G.entities.enemies.length) G.damageEnemy(G.entities.enemies[0], 99999); if(G.mode==='refine'){ G.applyUpgrade(G.refinePicks[0].id); continue; } if(G.entities.roomCleared) break; } },
    jumpToAct5: function(){ const G=window.__FY2.Game; G.run.act1Done=true; G.run.act2Done=true; G.run.act3Done=true; G.run.act4Done=true; G.run.flags.act4Done=true; G.enterRoom('wolf_lake'); window.__T.finish(); },
    next: function(id){ window.__T.portal(); window.__T.finish(); const G=window.__FY2.Game; if(G.run.roomId!==id) throw new Error('expected '+id+', got '+G.run.roomId); }
  };
`;

try {
  const pageWs = await getPageWsUrl();
  const cdp = new CDP(pageWs);
  await cdp.connect();
  await cdp.send('Runtime.enable');
  await cdp.send('Page.enable');
  await sleep(900);

  console.log('== 浏览器 M4：第四幕→第五幕→结局 ==');
  // 开始原著模式，跳过第一幕前置，直接进入第四幕入口
  await cdp.eval('document.getElementById("btn-start-origin").click()');
  await sleep(400);
  await cdp.eval(HELPERS);
  await cdp.eval('(() => { const G=window.__FY2.Game; window.__T.finish(); G.applyAptitude(); G.run.act1Done=true; G.run.act2Done=true; G.run.act3Done=true; G.run.flags.act1Done=true; G.run.flags.act2Done=true; G.run.flags.act3Done=true; G.enterRoom("act3_end"); window.__T.finish(); })()');
  await sleep(300);
  check(await cdp.eval('window.__FY2.Game.run.roomId === "act3_end"'), '到达第三幕终');
  check(await cdp.eval('window.__FY2.Game.room.exits[0].to === "wolf_gate"'), '第三幕终出口指向第四幕');

  // 第四幕
  await cdp.eval('window.__T.portal(); window.__T.finish();');
  check(await cdp.eval('window.__FY2.Game.run.roomId === "wolf_gate"'), '进入 wolf_gate');
  await cdp.eval('window.__T.npc("wolf_elder"); window.__T.choose("wolf_ready"); window.__T.next("wolf_wall");');
  await cdp.eval('window.__T.kill(); window.__T.next("wolf_battle");');
  check(await cdp.eval('window.__FY2.Game.run.roomId === "wolf_battle"'), '进入 wolf_battle');
  await cdp.eval('window.__T.kill(); window.__T.next("merit_hall");');
  await cdp.eval('window.__T.npc("merit_elder"); window.__T.choose("merit_rank"); window.__T.next("yuan_spring");');
  await cdp.eval('window.__T.npc("spring_lotus"); window.__T.choose("take_lotus"); window.__T.next("wolf_king");');
  await cdp.eval('window.__T.kill(); window.__T.next("wolf_ambush");');
  await cdp.eval('window.__T.npc("ambush_choice"); window.__T.choose("ambush_gate"); window.__T.next("act4_end");');
  check(await cdp.eval('window.__FY2.Game.run.act4Done === true'), '第四幕完成');
  await sleep(300);
  check(await cdp.eval('window.__FY2.Game.mode === "chapter"'), '第四幕终弹出幕终结算');
  check(await cdp.eval('document.getElementById("btn-end-next").textContent.includes("魔性不改")'), '幕终按钮文案为继续·魔性不改', await cdp.eval('document.getElementById("btn-end-next").textContent'));
  await cdp.eval('document.getElementById("btn-end-next").click()');
  await sleep(300);
  await cdp.eval('window.__T.finish()');
  check(await cdp.eval('window.__FY2.Game.run.roomId === "wolf_lake"'), '通过幕终按钮进入第五幕 wolf_lake');

  // 第五幕：魔性不改路线
  await cdp.eval('window.__T.npc("tie_ruonan"); window.__T.choose("investigate_help"); window.__T.next("blood_lake");');
  await cdp.eval('window.__T.kill(); window.__T.npc("guyue_yidai"); window.__T.choose("bloodlake_talk"); window.__T.next("heaven_crane");');
  await cdp.eval('window.__T.kill(); window.__T.npc("crane_choice"); window.__T.choose("crane_snatch"); window.__T.next("catastrophe");');
  await cdp.eval('window.__T.npc("bai_choice"); window.__T.choose("catastrophe_ally"); window.__T.next("rebirth_hall");');
  await cdp.eval('window.__T.npc("rebirth_choice"); window.__T.choose("second_ally"); window.__T.next("blood_skull");');
  await cdp.eval('window.__T.npc("blood_choice"); window.__T.choose("blood_both"); window.__T.next("escape");');
  await cdp.eval('window.__T.npc("escape_choice"); window.__T.choose("escape_modao"); window.__T.next("act5_end");');
  await sleep(500);
  check(await cdp.eval('window.__FY2.Game.run.ended === true'), '第五幕终触发结局结算');
  check(await cdp.eval('window.__FY2.Game.run.ending && window.__FY2.Game.run.ending.id === "modao_bugai"'), '判定为魔性不改', await cdp.eval('window.__FY2.Game.run.ending && window.__FY2.Game.run.ending.id'));
  await sleep(300);
  const endingVisible = await cdp.eval('!document.getElementById("screen-ending").classList.contains("hidden")');
  check(endingVisible === true, '结局界面显示');
  const endingName = await cdp.eval('document.getElementById("ending-name").textContent');
  check(endingName === '魔性不改', '结局界面显示结局名', endingName);
  const endingNext = await cdp.eval('document.getElementById("ending-next").textContent');
  check(endingNext.includes('白骨山') && endingNext.includes('待开发'), '显示下一卷白骨山（待开发）', endingNext);
  // 截图
  const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
  const shotPath = path.join(v2, 'tests', 'browser-ending.png');
  fs.writeFileSync(shotPath, Buffer.from(shot.data, 'base64'));
  console.log('  截图已保存: ' + shotPath);

  // 档案
  await cdp.eval('document.getElementById("btn-ending-archive").click()');
  await sleep(300);
  check(await cdp.eval('!document.getElementById("screen-archive").classList.contains("hidden")'), '从结局打开档案');
  const arcText = await cdp.eval('document.getElementById("archive-list").textContent');
  check(arcText.includes('魔性不改'), '档案记录结局名', arcText.slice(0, 120));
  const codexText = await cdp.eval('document.getElementById("archive-codex").textContent');
  check(codexText.includes('魔性不改') && codexText.includes('独行天下') && codexText.includes('光阴断绝'), '图鉴显示六结局');
  const shot2 = await cdp.send('Page.captureScreenshot', { format: 'png' });
  fs.writeFileSync(path.join(v2, 'tests', 'browser-archive.png'), Buffer.from(shot2.data, 'base64'));

  // 返回主菜单
  await cdp.eval('document.getElementById("btn-archive-close").click()');
  await sleep(200);
  await cdp.eval('window.__FY2.UI.toTitle()');
  await sleep(200);
  check(await cdp.eval('!document.getElementById("screen-title").classList.contains("hidden")'), '返回主菜单');

  cdp.close();
  console.log('\nM4 浏览器测试结果: ' + passed + ' 通过, ' + failed + ' 失败');
  child.kill();
  process.exit(failed ? 1 : 0);
} catch (e) {
  console.error('M4 浏览器测试失败: ' + (e.stack || e));
  child.kill();
  process.exit(1);
}
