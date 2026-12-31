# v2 M4 契约（第四幕「青茅山狼潮」、第五幕「魔性不改」、结局/剧情重生/前世情报/档案）

> 状态：M4 开发锁定版。任何并行开发者都必须遵守；需要改接口由 lead 先改本文件并通知。

## 0. 硬约束

- 原生 HTML/CSS/JS，经典 `<script>`，无 import/export/fetch，无外部依赖/CDN/字体/图片，`file://` 双击可运行。
- 简体中文文案；不使用 Emoji 做图标；不修改旧版 HTML 与 `参考/`。
- 每个数据/脚本用 IIFE 包裹，挂到 `window.FY2`。
- 只写自己负责的文件，不改别人文件。发现问题写进最终消息。
- 现有代码关键约定：
  - `FY2.roomById(id)` 已按 ACT1→ACT2→ACT3 查找，**由 lead 改为同时查找 ACT4/ACT5**；数据侧只需定义 `FY2.ACT4 = {id:4, title:'第四幕 · 青茅山狼潮', rooms:{...}}`、`FY2.ACT5 = {id:5, title:'第五幕 · 魔性不改', rooms:{...}}`。
  - 房间字段沿用 `rooms.js/act2.js/act3.js`：`id, act, type, title, subtitle?, map:{shape:'circle',r}|{shape:'rect',w,h}, spawn:{x,y}, portal:{x,y}, intro:[{who,text}], npcs:[], waves?/reward?, portalFlags:[], checkpoint:true, exits:[{to,label}], onEnter:[effects]`。
  - 现有 `G.mode` 值：`title | playing | dialogue | choice | refine | paused | dead | reborn | chapter | build | forge | shop | exam`。
  - 现有 `G.emit` 事件可用于 UI：`roomEnter, actEnter, chapterComplete, dialogueOpen, dialogueClose, choicesOpen, choiceMade, roomCleared, playerDead, rebirth, saved, toast, kaiqiao, shopOpen, shopClose, refineOpen, upgraded, buildChanged` 等。
  - 现有 effects 类型：`flag, knowledge, stones, materials, gu, heal, essence, xp, event, reputation, groupRelation, qingshuRelation, chishanRelation, moyanRelation, jiaosanRelation, baiRelation, teamMorale, maxHp, dmgMult, moonDmgBonus`。
  - 现有 NPC kind：`kaiqiao, forge, exam, shop`；其余走 `lines/choices`。choice 字段：`id, label, once:true, cond:{flag/notFlag/flagAtLeast/stonesAtLeast/materialsAtLeast}, effects:[...]`。
  - 现有敌人 AI：`ranged, ranged_elite, charge, boss, skittish, leap, monkey_king, static`；`enemy.def` 取 `FY2.ENEMY_DEFS[type]`，字段含 `id,name,hp,speed,dmg,radius,xp,color,ai,projectileSpeed,projectileDmg,shootCd,chargeCd,chargeWindup,chargeSpeed,bossBar` 等。
  - 现有 `FY2.ACT_MAP[act]` 是 HUD 房间序列数组 `[{id,label}]`。

## 1. 加载顺序（index.html，lead 与界面负责）

```
data/gu.js
data/enemies.js
data/rooms.js
data/act2.js
data/act3.js
data/act4.js
data/act5.js
data/endings.js
src/util.js
src/audio.js
src/save.js
src/build.js
src/game.js
src/render.js
src/endings.js
src/ui.js
src/main.js
```

## 2. 文件所有权

| 方向 | 文件 | 说明 |
|---|---|---|
| 内容-第四幕 | `data/act4.js` | 第四幕房间、敌人、事件、奇遇、ACT_MAP[4] |
| 内容-第五幕 | `data/act5.js` | 第五幕房间、敌人、事件、ACT_MAP[5] |
| 内容-结局 | `data/endings.js` | `FY2.ENDINGS` 六种结局判定配置（纯数据） |
| 逻辑-结局 | `src/endings.js` | `FY2.Endings` 判定/结算/剧情重生/前世情报规则（纯逻辑，可 Node 测试） |
| 界面 | `index.html`、`styles.css`、`src/ui.js` | 结局界面、档案、重生/前世情报展示、新增 DOM |
| 测试 | `tests/selftest-act4.js`、`tests/selftest-act5.js` | 内容与路线数据自测（由内容负责人写，或 lead 写） |
| lead | `src/game.js`、`src/save.js`、`src/build.js`、`src/render.js`（按需）、`tests/selftest-m5.js`、`v2/README.md`、`v2/CONTRACT-M4.md` | 引擎接入、存档迁移、总测试 |

**重要**：`src/game.js` 由 lead 统一修改；内容/逻辑/界面负责人不要改 game.js。需要引擎支持的钩子写进最终消息，lead 接入。

## 3. 数据契约

### 3.1 data/act4.js → `FY2.ACT4`

```js
FY2.ACT4 = { id: 4, title: '第四幕 · 青茅山狼潮', rooms: { ... } };
```
房间（id 固定，path 主线）：
- `act3_end` 的 exits 将改为 `{to:'wolf_gate', label:'下一幕 · 青茅山狼潮'}`（由 lead 改 act3.js 的 exits，内容第五幕无需动 act3）。
- `wolf_gate` story（act4 山门/寨外）：onEnter flag `act4Start`；choice 入口；exits `wolf_wall`
- `wolf_wall` combat：电狼+精英电狼两波；reward；checkpoint?（不设也可）；exits `wolf_battle`
- `wolf_battle` combat：狼潮（电狼+精英电狼+守卫）；reward；checkpoint:true；exits `merit_hall`
- `merit_hall` story：战功兑换/晋升三转——NPC 给 choice（兑换元石/蛊材/经验），提升 rank?（简化：给 stones/materials，flag `meritDone`）；exits `yuan_spring`
- `yuan_spring` story：元泉与天元宝莲——NPC choice 取得天元宝莲（首次），或留钱修行；exits `wolf_king`
- `wolf_king` boss：雷冠头狼（必须新敌人 `thunder_wolf_king`，三阶段，`bossBar:true`）；reward；checkpoint:true；exits `wolf_ambush`
- `wolf_ambush` story：狡电狈伏击与突围——NPC choice（守寨门/救援队友/优先突围，三选一，写 flags `ambushChoice` + 资源/关系），可选小战斗或直接结束；exits `act4_end`
- `act4_end` story：第四幕终——onEnter: flag `act4Done:true`、stones 120、event `a4_end_settle`；exits `wolf_lake`（第五幕入口）
- 另设 `wolf_lake` 由 act5.js 提供；`act4_end` 的 exits 指向 `wolf_lake`。

敌人（并入 `FY2.ENEMY_DEFS`，不覆盖已有 key）：`thunder_wolf_king`（雷冠头狼，hp 700，speed 140，dmg 20，radius 26，xp 160，color '#8cc8e8'，ai:'boss'，bossBar:true）、`cunning_bei`（狡电狈，hp 420，speed 150，dmg 18，radius 22，xp 130，color '#9b7fd1'，ai:'ranged_elite'，bossBar:true）。
`FY2.ACT_MAP[4] = [{id:'wolf_gate',label:'狼潮'},{id:'wolf_wall',label:'寨墙'},{id:'wolf_battle',label:'狼战'},{id:'merit_hall',label:'战功'},{id:'yuan_spring',label:'元泉'},{id:'wolf_king',label:'头狼'},{id:'wolf_ambush',label:'伏击'},{id:'act4_end',label:'幕终 4'}]`。
`FY2.EVENTS.a4_end_settle = { roll: function(run, U){ return { text:'...', effects:[] }; } }`。

### 3.2 data/act5.js → `FY2.ACT5`

```js
FY2.ACT5 = { id: 5, title: '第五幕 · 魔性不改', rooms: { ... } };
```
房间（id 固定）：
- `wolf_lake` story：铁若男调查与开窍真相——NPC 铁若男 choice（配合调查/隐瞒/试探），写 `investigateChoice`、`knowledge`；exits `blood_lake`
- `blood_lake` story：血湖墓地与古月一代——NPC 古月一代 choice（交涉/退让/利用前世情报），flags `bloodlakeChoice`；exits `heaven_crane`
- `heaven_crane` story：天鹤上人与五转混战——目标为夺蛊/避险/突围而非击杀；NPC choice（夺蛊/避险/突围，按条件锁），flags `craneChoice`；可选 `resolveEvent('m5_crane')`；exits `catastrophe`
- `catastrophe` story：白凝冰自爆与灾变/剧情重生——onEnter flags `catastrophe:true`；NPC 白凝冰 choice（合作/独行/求援/独自撤离），flags `catastropheChoice`；第五幕剧情重生设置见 3.4；exits `rebirth_hall`
- `rebirth_hall` story：剧情重生归来的第二时线——携带前世情报的选项（`showLocked` 显示条件），flags `secondTimeline:true`；exits `blood_skull`
- `blood_skull` story：血颅蛊与阴阳转身蛊——NPC choice（夺血颅蛊/夺阴阳转身蛊/放弃传承/双夺需条件），flags `bloodSkull`, `yinyang`, `escapeReady`；onEnter 可给 `knowledge`；exits `escape`
- `escape` story：逃离青茅山——最终撤离选择（`魔性不改`/`独行天下`/`古月遗脉`/`一念逆天` 路线倾向），exits `act5_end`
- `act5_end` story/ending：第五幕终——onEnter flag `act5Done:true`、event `m5_ending_resolve`（由 lead 的引擎在进入时调用 `FY2.Endings.resolve` 并进入结局）；checkpoint:true；exits 指向自己（`to:'act5_end', label:'第五幕终 · 结局判定'`）。

敌人（并入 `FY2.ENEMY_DEFS`）：`gu_yue_yidai`（古月一代，hp 1200，ai:'boss'，bossBar:true，color '#bd494b'，非必须击杀——房内用 NPC/剧情，不强制战斗）、`tianhe_shangren`（天鹤上人，hp 1500，ai:'boss'，bossBar:true，color '#c9a66b'），用于可选/演出性战斗或预留。
`FY2.ACT_MAP[5] = [{id:'wolf_lake',label:'真相'},{id:'blood_lake',label:'血湖'},{id:'heaven_crane',label:'混战'},{id:'catastrophe',label:'灾变'},{id:'rebirth_hall',label:'回溯'},{id:'blood_skull',label:'夺蛊'},{id:'escape',label:'逃离'},{id:'act5_end',label:'幕终 5'}]`。

第五幕必须为每个路线提供真实可达路径：
- 原著路线（魔性不改）：`rebirth_hall` 选合作 + `blood_skull` 双夺（需 `secondTimeline` 且血颅/阴阳条件）+ `escape` 选启程白骨山
- 独行天下：`catastrophe` 选独行/提前退路 + `escape` 选独自撤离
- 古月遗脉：`catastrophe` 选求援（需声望/队伍条件，或 `qingshuRelation`/`reputation` 达标）+ `escape` 选带族人撤离
- 一念逆天：`mode==='defy'` 且 `aptitude.key==='jue'` + `rebirth_hall` 抑制反噬知识 flag `suppressBacklash` + `escape` 选逆天之路
- 血湖亡魂：`mode!=='fangyuan'`? 不设；定义为在 `catastrophe` 前/`escape` 前无安全退路且 `hp<=0`（由引擎结算）
- 光阴断绝：`catastrophe` 后`rebirths>=2` 且 `act5Done` 前失败/耗尽（由引擎结算）
结局优先级由 `data/endings.js` 给出。

### 3.3 data/endings.js → `FY2.ENDINGS`（纯数据，lead 的 src/endings.js 读取）

```js
FY2.ENDINGS = [
  { id:'modao_bugai', name:'魔性不改', type:'原著路线', priority:90,
    label:'魔性不改', summary:'掌握血湖真相，剧情重生后夺取血颅蛊与阴阳转身蛊，与白凝冰启程白骨山。',
    nextVolume:'白骨山', nextVolumeStatus:'待开发',
    conditions:[ { flag:'bloodSkull', value:true }, { flag:'yinyang', value:true }, { flag:'allyBai', value:true } ],
    routeFlag:'escapeRoute', routeValue:'modao' },
  ...
];
```
判定规则（在 `src/endings.js` 实现；数据文件只声明配置）：
- 结局由 `routeFlag`（`escapeRoute`）+ 路线 flags + 条件共同判定，优先级降序；`finalChoice==='modao'|'solo'|'clan'|'defy'` 优先匹配，但必须同时满足 `conditions`；不满足返回 `fallback:'sui'`（血湖亡魂）或说明。
- 六种结局 id/name 固定：`modao_bugai`（魔性不改）、`duxing_tianxia`（独行天下）、`guyue_yimai`（古月遗脉）、`yinian_nitian`（一念逆天）、`xuehu_wanghun`（血湖亡魂）、`guangyin_duanjue`（光阴断绝）。

### 3.4 剧情重生与前世情报（`src/endings.js` 导出，lead 接入）

`FY2.Endings = {`
- `resolve(run, G) -> { id, name, type, summary, nextVolume, nextVolumeStatus, success:boolean, detail }`
- `canStoryRebirth(run) -> { ok:boolean, reason:string }`：第五幕灾变前/中最多 1 次剧情重生（与普通战斗 `rebirths<2` 分开，`run.storyRebirths` 字段）；条件：`catastrophe` 已发生且未用尽且 `secondTimeline` 未 true。
- `applyStoryRebirth(run) -> { ok, roll, text }`：剧情重生概率/判定（确定性基于 seed，成功返回 `roll`；失败返回原因）；成功后设置 `run.storyRebirths += 1`、`run.flags.secondTimeline = true`、`run.flags.storyRebirthDone = true`，保留 `knowledge`。
- `intelOptions(run) -> [{id,label,desc,cond,effects}]`：根据 `run.knowledge`（`liquor_clue`、`jiaosan_grudge` 等）返回可在剧情中显示的前世情报选项；`hasIntel(run,key)`。
- `finalize(run, G) -> { ok, ending, archiveEntry }`：写入 `run.ended=true`、`run.ending=ending`，并调用 `FY2.Save.addArchive`（需去重，同一 run 只写一次；以 `run.ended` 判断）。lead 在 `act5_end` 进入时调用。

### 3.5 前世档案与图鉴

`FY2.Save.archive` 现有 `{version:1, entries:[]}`，每条 `{aptitude, ending, rebirths, ...}`。M4 需扩展（lead 改 save.js 与 ui.js）：
- 每条新增 `mode, hero, name(结局名), type, act(到达幕), knowledge:[...], time(时间戳)`，旧档缺字段安全降级。
- 档案界面显示：资质、结局、到达幕、重生次数、前世情报数、时间；可查看已解锁图鉴（六种结局 + 至少 6 种蛊虫/敌人）。
- 跨局解锁（`fyg2_meta_v1` 或 archive 内 `unlocks`）：保留知识、图鉴解锁、初始蛊解锁——M4 只要求 archive 记录与新局可选「已解锁图鉴」，不强制做初始蛊解锁（可预留）。

## 4. 引擎接入（lead 负责，内容/逻辑/界面不直接改）

- `game.js`：`roomDef` 查 ACT4/ACT5；`actTitle` 加 4/5；`actMap` 读 ACT_MAP[4/5]；`newRun` 加 `storyRebirths:0, act4Done:false, act5Done:false, ending:null`；`makeSnapshot/loadSaved` 持久化这些字段（向后兼容）；`enterRoom` 对 `def.ending` 触发结算；`interact` 对结局房触发；`chapterComplete` 对 act4_end/act5_end 行为。
- `src/endings.js` 由 lead 按本契约实现，或由逻辑负责人实现后 lead 接入。
- `ui.js`：新增 `screen-ending` 结局结算界面（显示结局名/类型/摘要/下一卷待开发/返回主菜单/查看档案）、`btn-end-next` 对 act1 保持原行为、act4/act5 幕终按钮文案改为「继续下一幕」/「查看结局」；档案显示扩展字段。

## 5. 测试契约

- `tests/selftest-act4.js`：ACT4 数据完整性（exits 闭合、房间类型/战斗波次、敌人定义、ACT_MAP[4]、事件可解析）；从 `act3_end` 可经 `wolf_gate` 走到 `wolf_king`/`act4_end`。
- `tests/selftest-act5.js`：ACT5 数据完整性；从 `act4_end` 可经 `wolf_lake` 走到 `act5_end`；四条成功路线（modao/solo/clan/defy）各有可达 choice 与 flags；失败结局 conditions 可表达。
- `tests/selftest-m5.js`（lead）：`FY2.Endings.resolve` 六结局判定、优先级、剧情重生、档案去重、旧档迁移、内存加载 ACT1–ACT5 全链路。
- 现有 `tests/selftest*.js` 不得回退（M1–M4 必须继续通过）。

## 6. 并行分工

- **content-act4**（子代理）：`data/act4.js` + `tests/selftest-act4.js`。
- **content-act5**（子代理）：`data/act5.js` + `tests/selftest-act5.js`。
- **logic-endings**（子代理）：`data/endings.js` + `src/endings.js` + 自测（可临时 node -e）。
- **ui-beta**（子代理）：`index.html` + `styles.css` + `src/ui.js` 的结局界面/档案扩展/加载顺序补充；不改 game.js。
- **lead**：整合 `game.js`、`save.js`、act3_end exits、加载顺序校验、`tests/selftest-m5.js`、README、全量测试。

完成标准：所有 `tests/selftest*.js` 通过（新增 act4/act5/m5），浏览器冒烟仍过，六结局各有可达路线与判定，旧档安全迁移，中文 Git 提交。
