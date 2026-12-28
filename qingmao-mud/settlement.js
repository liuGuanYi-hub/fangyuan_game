(() => {
  "use strict";

  const refs = {
    view: document.querySelector("#settlementView"),
    canvas: document.querySelector("#settlementCanvas"),
    inspector: document.querySelector("#settlementInspector"),
    notice: document.querySelector("#settlementNotice"),
    day: document.querySelector("#settlementDayValue"),
    time: document.querySelector("#settlementTimeValue"),
    weather: document.querySelector("#settlementWeatherValue"),
    population: document.querySelector("#settlementPopulationValue"),
    food: document.querySelector("#settlementFoodValue"),
    wood: document.querySelector("#settlementWoodValue"),
    stone: document.querySelector("#settlementStoneValue"),
    material: document.querySelector("#settlementMaterialValue"),
  };

  if (!refs.view || !refs.canvas || !refs.inspector) return;

  const SAVE_KEY = "qingmao-settlement-v0";
  const SAVE_VERSION = 1;
  const WORLD = { width: 2400, height: 1600 };
  const COLORS = {
    grass: "#668b53",
    grassLight: "#769960",
    grassDark: "#4f7649",
    road: "#c7b77d",
    roadEdge: "#a18f5c",
    water: "#367f8d",
    waterLight: "#63acaa",
    wood: "#8a5b3b",
    roof: "#b27750",
    roofLight: "#d3a16b",
    stone: "#8d9a8a",
    ink: "#273827",
    cream: "#f3e5bb",
  };

  const BUILDINGS = [
    { id: "clan-hall", name: "古月议事堂", type: "核心建筑", icon: "堂", x: 1170, y: 278, w: 285, h: 155, color: "#855c3f", roof: "#c59664", desc: "处理山寨事务、发布命令和安置重要访客。", status: "今日有 2 项议事", capacity: "容纳 12 人", output: "秩序 +1 / 日", tags: ["核心", "议事", "剧情节点"] },
    { id: "square", name: "山寨广场", type: "公共区域", icon: "坛", x: 1165, y: 720, w: 260, h: 175, color: "#a58d65", roof: "#d8c28b", desc: "居民交换消息、领取任务和举行开窍仪式的地方。", status: "居民往来频繁", capacity: "可见居民 24 人", output: "关系事件", tags: ["公共", "事件触发"] },
    { id: "herbalist", name: "药圃", type: "生产建筑", icon: "药", x: 715, y: 390, w: 205, h: 135, color: "#6f8b50", roof: "#a7be73", desc: "种植药草与恢复类蛊材，受到天气和劳力影响。", status: "生长中 · 还需 2 日", capacity: "岗位 2 / 3", output: "药材 +4 / 日", tags: ["种植", "药材"] },
    { id: "warehouse", name: "族库仓房", type: "仓储建筑", icon: "库", x: 1560, y: 435, w: 235, h: 140, color: "#7d5c45", roof: "#a86f4c", desc: "储存粮食、木材、石材和蛊材，满仓后生产会停滞。", status: "仓储正常 · 62%", capacity: "容量 620 / 1000", output: "资源入库", tags: ["仓储", "后勤"] },
    { id: "gu-room", name: "蛊室", type: "特殊建筑", icon: "蛊", x: 1945, y: 560, w: 220, h: 135, color: "#66556b", roof: "#8e6682", desc: "炼养蛊虫的危险场所，后续将接入现有蛊虫与蛊方系统。", status: "火候稳定", capacity: "工位 1 / 2", output: "蛊材转化", tags: ["炼蛊", "剧情接入"] },
    { id: "workshop", name: "木石工坊", type: "生产建筑", icon: "工", x: 1515, y: 795, w: 245, h: 145, color: "#805e42", roof: "#b67b4e", desc: "加工木材、石材和基础工具，为建设与防御提供材料。", status: "运行中 · 1 名工匠", capacity: "岗位 1 / 2", output: "工具 +2 / 日", tags: ["加工", "建设"] },
    { id: "farm-west", name: "西侧旱田", type: "农田", icon: "田", x: 430, y: 925, w: 385, h: 250, color: "#657f43", roof: "#9cae5a", desc: "普通粮食作物，稳定但需要持续安排劳力。", status: "播种期 · 72%", capacity: "岗位 2 / 2", output: "粮食 +18 / 日", tags: ["粮食", "耕作"] },
    { id: "farm-south", name: "南侧药田", type: "农田", icon: "田", x: 875, y: 1170, w: 350, h: 210, color: "#5f8148", roof: "#91a75d", desc: "靠近溪水，适合种植高耗水的灵草。", status: "休耕中", capacity: "岗位 0 / 2", output: "可重新开垦", tags: ["药草", "溪水"] },
    { id: "gate", name: "山寨正门", type: "防御建筑", icon: "门", x: 280, y: 780, w: 210, h: 150, color: "#6e5946", roof: "#8e7155", desc: "外来者、商队和危险都会从这里进入山寨。", status: "守卫 2 人", capacity: "防御 18", output: "预警范围", tags: ["防御", "入口"] },
    { id: "watchtower", name: "东侧瞭望台", type: "防御建筑", icon: "望", x: 1925, y: 1005, w: 125, h: 125, color: "#735b44", roof: "#b18152", desc: "观察河岸与山道，提前发现野兽和陌生蛊师。", status: "视野良好", capacity: "驻守 1 人", output: "预警 +12", tags: ["防御", "观察"] },
    { id: "guest-house", name: "商队客舍", type: "生活建筑", icon: "客", x: 1260, y: 1050, w: 230, h: 135, color: "#866348", roof: "#ba7c54", desc: "临时接待商队与散修，影响交易和外部消息。", status: "空房 3 间", capacity: "居住 8 人", output: "交易机会", tags: ["居住", "交易"] },
  ];

  const BUILD_OPTIONS = [
    { id: "grain-store", name: "新粮仓", type: "仓储建筑", icon: "仓", x: 845, y: 235, w: 205, h: 125, color: "#856444", roof: "#bd8858", desc: "扩充粮食储存与分发能力，减少每日结算的浪费。", status: "刚建成 · 等待入库", capacity: "容量 +240", output: "粮食仓储 +240", tags: ["仓储", "粮食"], buildCost: { wood: 35, stone: 20 }, maxWorkers: 1 },
    { id: "training-yard", name: "演武场", type: "防御建筑", icon: "武", x: 1630, y: 1110, w: 235, h: 150, color: "#76594a", roof: "#a66d4f", desc: "训练居民与守卫，提升山寨在危机事件中的防御准备。", status: "刚建成 · 可安排教习", capacity: "岗位 2 / 2", output: "防御准备 +3 / 日", tags: ["防御", "训练"], buildCost: { wood: 42, stone: 34, material: 6 }, maxWorkers: 2 },
    { id: "river-shed", name: "河岸转运棚", type: "运输建筑", icon: "运", x: 1850, y: 1320, w: 220, h: 125, color: "#6d6848", roof: "#a78a54", desc: "缩短河岸资源到仓房的运输时间，支持后续水路贸易。", status: "刚建成 · 等待搬运", capacity: "岗位 2 / 2", output: "运输效率 +20%", tags: ["运输", "河岸"], buildCost: { wood: 50, stone: 12, material: 4 }, maxWorkers: 2 },
  ];

  const RESOURCES = [
    { id: "woodline", name: "东林伐木点", type: "木材资源", icon: "木", x: 1775, y: 180, radius: 44, amount: "木材 126", desc: "附近林木茂盛，适合安排伐木者。", tags: ["木材", "采集"] },
    { id: "quarry", name: "灰岩采石点", type: "石材资源", icon: "石", x: 1790, y: 870, radius: 40, amount: "石材 97", desc: "灰白色岩层裸露在山坡，采集效率稳定。", tags: ["石材", "采集"] },
    { id: "spring", name: "地下灵泉入口", type: "探索资源", icon: "泉", x: 1750, y: 1220, radius: 44, amount: "异常灵息", desc: "灵泉深处尚未探索，可能与蛊材潮汐有关。", tags: ["探索", "剧情"] },
    { id: "grain-stack", name: "秋粮堆", type: "粮食资源", icon: "粮", x: 515, y: 1240, radius: 34, amount: "粮食 412", desc: "刚刚收回的粮食，足够山寨维持一段时间。", tags: ["粮食", "仓前"] },
    { id: "ore-pile", name: "废弃矿料", type: "蛊材资源", icon: "材", x: 2140, y: 1080, radius: 35, amount: "蛊材 35", desc: "从旧矿道里拣出的残余材料，品质参差不齐。", tags: ["蛊材", "探索"] },
  ];

  const NPCS = [
    { id: "npc-fangzheng", name: "古月方正", type: "居民 · 学徒", icon: "方", x: 1030, y: 560, phase: 1.4, range: 35, color: "#7966b6", status: "前往学堂", energy: "体力 82%", relation: "家族信任 28", desc: "正在山寨中学习基础蛊术，偶尔会来广场寻找兄长。", tags: ["学堂", "角色"] },
    { id: "npc-mira", name: "林药娘", type: "居民 · 药师", icon: "林", x: 870, y: 455, phase: 2.8, range: 26, color: "#d26f6e", status: "照料药圃", energy: "体力 64%", relation: "药圃熟练度 2", desc: "负责药圃与伤药，是山寨里最早发现灵泉异状的人。", tags: ["药圃", "任务"] },
    { id: "npc-mason", name: "石叔", type: "居民 · 工匠", icon: "石", x: 1470, y: 850, phase: 4.2, range: 32, color: "#b47f60", status: "加工木石", energy: "体力 71%", relation: "工坊熟练度 3", desc: "正在工坊加工修墙材料，脾气急但做事可靠。", tags: ["工坊", "建设"] },
    { id: "npc-guard-a", name: "古月守卫甲", type: "居民 · 守卫", icon: "卫", x: 420, y: 790, phase: 5.1, range: 20, color: "#556e96", status: "巡查正门", energy: "体力 91%", relation: "防御职责", desc: "沿着正门与广场之间的路线巡查。", tags: ["防御", "巡逻"] },
    { id: "npc-guard-b", name: "古月守卫乙", type: "居民 · 守卫", icon: "卫", x: 1940, y: 1020, phase: 0.8, range: 24, color: "#4f7f93", status: "驻守瞭望台", energy: "体力 88%", relation: "防御职责", desc: "从瞭望台观察东侧山道与河岸。", tags: ["防御", "观察"] },
    { id: "npc-farmer-a", name: "阿禾", type: "居民 · 农夫", icon: "禾", x: 655, y: 1005, phase: 2.1, range: 42, color: "#cf9960", status: "收割旱田", energy: "体力 55%", relation: "粮食产出 +2", desc: "正在西侧旱田收割，晚些时候会把粮食运到仓房。", tags: ["农田", "粮食"] },
    { id: "npc-farmer-b", name: "春妹", type: "居民 · 农夫", icon: "春", x: 490, y: 1050, phase: 3.6, range: 30, color: "#d16c83", status: "收割旱田", energy: "体力 48%", relation: "粮食产出 +2", desc: "负责田垄边缘的作物，正在等待运输任务。", tags: ["农田", "粮食"] },
    { id: "npc-carrier", name: "木生", type: "居民 · 搬运工", icon: "木", x: 1250, y: 620, phase: 5.7, range: 76, color: "#8f704a", status: "运送木材", energy: "体力 67%", relation: "仓储效率 +1", desc: "在工坊、仓房和采集点之间往返。", tags: ["运输", "后勤"] },
    { id: "npc-merchant", name: "商队客人", type: "访客 · 行商", icon: "商", x: 1310, y: 1090, phase: 1.1, range: 23, color: "#c6a068", status: "等待交易", energy: "心情 73%", relation: "交易机会", desc: "携带少量外地消息，是否接待会影响后续商队事件。", tags: ["商队", "交易"] },
    { id: "npc-apprentice-a", name: "小岚", type: "居民 · 学徒", icon: "岚", x: 1180, y: 580, phase: 6.3, range: 28, color: "#6b9e9b", status: "在广场休息", energy: "体力 78%", relation: "学堂进度 1", desc: "刚完成今日的基础功课，正在等待下一项安排。", tags: ["学堂", "休息"] },
    { id: "npc-apprentice-b", name: "阿默", type: "居民 · 学徒", icon: "默", x: 1270, y: 640, phase: 4.9, range: 25, color: "#9b7265", status: "前往蛊室", energy: "体力 69%", relation: "蛊术进度 1", desc: "对蛊室的火候很感兴趣，但暂时还不能独自炼蛊。", tags: ["蛊室", "学徒"] },
    { id: "npc-herb-a", name: "青芽", type: "居民 · 采药人", icon: "芽", x: 770, y: 470, phase: 0.2, range: 30, color: "#6e9b65", status: "采集药草", energy: "体力 61%", relation: "药材产出 +1", desc: "在药圃边缘寻找成熟的灵草。", tags: ["药圃", "采集"] },
  ];

  const JOB_OPTIONS = {
    woodcutting: { label: "伐木", targetId: "woodline", targetName: "东林伐木点", resourceKey: "wood", resourceLabel: "木材" },
    stonecutting: { label: "采石", targetId: "quarry", targetName: "灰岩采石点", resourceKey: "stone", resourceLabel: "石材" },
    farming: { label: "耕作", targetId: "farm-west", targetName: "西侧旱田", resourceKey: "food", resourceLabel: "粮食" },
    transport: { label: "运输", targetId: "warehouse", targetName: "族库仓房", resourceKey: null, resourceLabel: "混合资源" },
    idle: { label: "休息", targetId: "square", targetName: "山寨广场", resourceKey: null, resourceLabel: "" },
  };

  const DEFAULT_ASSIGNMENTS = {
    "npc-mason": { type: "stonecutting", targetId: "quarry", progress: 0 },
    "npc-farmer-a": { type: "farming", targetId: "farm-west", progress: 0 },
    "npc-carrier": { type: "transport", targetId: "warehouse", progress: 0, activeTaskId: null },
  };

  const TREE_SPOTS = buildSpots(125, 73, 140, 80, 1830, 80, 1420);
  const FLOWER_SPOTS = buildSpots(92, 131, 90, 180, 1840, 170, 1260);

  const state = {
    day: 12,
    minute: 16 * 60 + 40,
    speed: 1,
    selected: null,
    buildMode: false,
    population: 24,
    populationCapacity: 36,
    resources: { food: 412, wood: 126, stone: 97, material: 35 },
    resourceStock: { woodline: 84, quarry: 62, spring: 12, "grain-stack": 160, "ore-pile": 28 },
    builtBuildingIds: [],
    jobAssignments: JSON.parse(JSON.stringify(DEFAULT_ASSIGNMENTS)),
    transportQueue: [],
    transportSequence: 1,
    jobAccumulator: 0,
    camera: { x: 1220, y: 760, zoom: 0.78 },
    log: [
      "林药娘发现药圃边缘的灵草提前开花。",
      "木生已接到运送木材的任务。",
      "薄雾从东侧河岸漫入山寨。",
    ],
  };

  const view = { width: 0, height: 0, dpr: 1 };
  const pointer = { active: false, moved: false, id: null, x: 0, y: 0, startX: 0, startY: 0 };
  let lastFrame = performance.now();
  let lastUiUpdate = 0;
  let lastPersist = 0;
  let noticeTimer = null;

  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>'"]/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "'": "&#39;", '"': "&quot;" })[char]);
  }

  function buildSpots(count, seed, spread, minX, maxX, minY = 100, maxY = 1300) {
    return Array.from({ length: count }, (_, index) => {
      const xSeed = Math.sin((index + 1) * seed) * 43758.5453;
      const ySeed = Math.sin((index + 1) * (seed + 17)) * 9371.113;
      const sizeSeed = Math.sin((index + 1) * (seed + 31)) * 1777.3;
      return {
        x: minX + (xSeed - Math.floor(xSeed)) * (maxX - minX),
        y: minY + (ySeed - Math.floor(ySeed)) * (maxY - minY),
        size: spread * (0.72 + (sizeSeed - Math.floor(sizeSeed)) * 0.55),
      };
    });
  }

  function roundRect(context, x, y, width, height, radius) {
    const r = Math.min(radius, width / 2, height / 2);
    context.beginPath();
    context.moveTo(x + r, y);
    context.arcTo(x + width, y, x + width, y + height, r);
    context.arcTo(x + width, y + height, x, y + height, r);
    context.arcTo(x, y + height, x, y, r);
    context.arcTo(x, y, x + width, y, r);
    context.closePath();
  }

  function formatTime(totalMinutes) {
    const hours = Math.floor(totalMinutes / 60) % 24;
    const minutes = Math.floor(totalMinutes % 60);
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
  }

  function currentWeather() {
    const cycle = Math.floor((state.day - 12) / 2 + 4) % 4;
    return ["薄雾 · 秋", "微雨 · 秋", "晴朗 · 秋", "山风 · 秋"][cycle];
  }

  function getCanvasSize() {
    const rect = refs.canvas.getBoundingClientRect();
    return { width: rect.width, height: rect.height };
  }

  function resizeCanvas() {
    const size = getCanvasSize();
    if (!size.width || !size.height) return;
    view.width = size.width;
    view.height = size.height;
    view.dpr = Math.min(window.devicePixelRatio || 1, 2);
    refs.canvas.width = Math.floor(view.width * view.dpr);
    refs.canvas.height = Math.floor(view.height * view.dpr);
    clampCamera();
    renderCanvas();
  }

  function clampCamera() {
    if (!view.width || !view.height) return;
    const halfWidth = view.width / state.camera.zoom / 2;
    const halfHeight = view.height / state.camera.zoom / 2;
    state.camera.x = halfWidth >= WORLD.width / 2 ? WORLD.width / 2 : clamp(state.camera.x, halfWidth, WORLD.width - halfWidth);
    state.camera.y = halfHeight >= WORLD.height / 2 ? WORLD.height / 2 : clamp(state.camera.y, halfHeight, WORLD.height - halfHeight);
  }

  function worldToScreen(x, y) {
    return {
      x: (x - state.camera.x) * state.camera.zoom + view.width / 2,
      y: (y - state.camera.y) * state.camera.zoom + view.height / 2,
    };
  }

  function screenToWorld(x, y) {
    return {
      x: (x - view.width / 2) / state.camera.zoom + state.camera.x,
      y: (y - view.height / 2) / state.camera.zoom + state.camera.y,
    };
  }

  function getNpcPosition(npc) {
    const cycle = state.minute / 42 + npc.phase;
    return {
      x: npc.x + Math.cos(cycle) * npc.range,
      y: npc.y + Math.sin(cycle * 0.78) * npc.range * 0.55,
    };
  }

  function getActiveBuildings() {
    const builtOptions = BUILD_OPTIONS.filter((building) => state.builtBuildingIds.includes(building.id));
    return BUILDINGS.concat(builtOptions);
  }

  function getBuildingById(id) {
    return getActiveBuildings().find((building) => building.id === id) || null;
  }

  function getResourceById(id) {
    return RESOURCES.find((resource) => resource.id === id) || null;
  }

  function getAssignment(npcId) {
    return state.jobAssignments[npcId] || null;
  }

  function getJobOption(assignment) {
    return assignment ? JOB_OPTIONS[assignment.type] || JOB_OPTIONS.idle : null;
  }

  function getActiveTransportTask(npcId) {
    return state.transportQueue.find((task) => task.carrierId === npcId && task.progress < 1) || null;
  }

  function getNpcLiveStatus(npc) {
    const assignment = getAssignment(npc.id);
    if (!assignment) return npc.status;
    const job = getJobOption(assignment);
    if (assignment.type === "transport") {
      const task = getActiveTransportTask(npc.id);
      return task ? `运输${getResourceLabel(task.resourceKey)}` : "等待运输任务";
    }
    if (assignment.type === "idle") return "在山寨广场休息";
    return `${job.label} · ${job.targetName}`;
  }

  function getResourceLabel(resourceKey) {
    return { food: "粮食", wood: "木材", stone: "石材", material: "蛊材" }[resourceKey] || resourceKey || "资源";
  }

  function getResourceRemaining(resource) {
    return Object.prototype.hasOwnProperty.call(state.resourceStock, resource.id) ? state.resourceStock[resource.id] : null;
  }

  function getResourceDisplay(resource) {
    const remaining = getResourceRemaining(resource);
    if (remaining === null) return resource.amount;
    return remaining > 0 ? `剩余 ${remaining}` : "暂时枯竭";
  }

  function getAssignedWorkers(targetId) {
    return NPCS.filter((npc) => getAssignment(npc.id)?.targetId === targetId);
  }

  function getBuildingMaxWorkers(building) {
    if (building.maxWorkers) return building.maxWorkers;
    if (building.id === "warehouse") return 2;
    if (building.id === "farm-west" || building.id === "farm-south") return 2;
    if (building.id === "herbalist" || building.id === "workshop" || building.id === "gu-room") return 2;
    return 0;
  }

  function formatCost(cost) {
    return Object.entries(cost).map(([key, value]) => `${getResourceLabel(key)} ${value}`).join(" · ");
  }

  function canAfford(cost) {
    return Object.entries(cost).every(([key, value]) => state.resources[key] >= value);
  }

  function getQueuedAmount(resourceKey) {
    return state.transportQueue.filter((task) => task.resourceKey === resourceKey).reduce((sum, task) => sum + task.amount, 0);
  }

  function getSelectedEntity() {
    if (!state.selected) return null;
    const collection = state.selected.kind === "building" ? getActiveBuildings() : state.selected.kind === "npc" ? NPCS : RESOURCES;
    return collection.find((item) => item.id === state.selected.id) || null;
  }

  function selectedPosition(entity) {
    if (!entity) return null;
    return entity.id.startsWith("npc-") ? getNpcPosition(entity) : { x: entity.x, y: entity.y };
  }

  function drawMap(context) {
    context.fillStyle = COLORS.grass;
    context.fillRect(0, 0, WORLD.width, WORLD.height);

    context.globalAlpha = 0.17;
    for (let x = 40; x < WORLD.width; x += 120) {
      for (let y = 40; y < WORLD.height; y += 120) {
        const offset = Math.sin(x * 0.018 + y * 0.011) * 10;
        context.fillStyle = (x + y) % 240 === 0 ? COLORS.grassLight : COLORS.grassDark;
        context.beginPath();
        context.ellipse(x + offset, y, 42, 23, 0.2, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.globalAlpha = 1;

    context.save();
    context.fillStyle = COLORS.water;
    context.beginPath();
    context.moveTo(2060, 0);
    context.bezierCurveTo(1950, 260, 2070, 490, 2010, 700);
    context.bezierCurveTo(1940, 930, 2070, 1130, 1960, 1600);
    context.lineTo(WORLD.width, WORLD.height);
    context.lineTo(WORLD.width, 0);
    context.closePath();
    context.fill();
    context.fillStyle = "rgba(115, 194, 178, 0.28)";
    context.beginPath();
    context.moveTo(2130, 0);
    context.bezierCurveTo(2030, 240, 2140, 460, 2085, 710);
    context.bezierCurveTo(2020, 960, 2150, 1150, 2040, 1600);
    context.lineTo(2090, 1600);
    context.bezierCurveTo(2205, 1170, 2070, 940, 2150, 690);
    context.bezierCurveTo(2225, 445, 2105, 220, 2200, 0);
    context.closePath();
    context.fill();
    context.strokeStyle = "rgba(214, 238, 202, 0.25)";
    context.lineWidth = 4;
    for (let index = 0; index < 8; index += 1) {
      const y = 110 + index * 174;
      context.beginPath();
      context.moveTo(2070, y);
      context.bezierCurveTo(2140, y - 20, 2210, y + 30, 2360, y - 4);
      context.stroke();
    }
    context.restore();

    drawRoad(context, [[150, 860], [550, 840], [890, 760], [1165, 805], [1525, 860], [1880, 850]]);
    drawRoad(context, [[1165, 805], [1180, 540], [1310, 355]]);
    drawRoad(context, [[1165, 805], [1000, 1050], [1030, 1260]]);
    drawRoad(context, [[1525, 860], [1750, 1220]]);
    drawRoad(context, [[1880, 850], [1940, 1020]]);

    TREE_SPOTS.forEach((tree) => drawTree(context, tree.x, tree.y, tree.size));
    FLOWER_SPOTS.forEach((flower) => drawFlower(context, flower.x, flower.y, flower.size * 0.14));

    drawDock(context);
  }

  function drawRoad(context, points) {
    context.save();
    context.lineCap = "round";
    context.lineJoin = "round";
    context.beginPath();
    points.forEach((point, index) => {
      if (index === 0) context.moveTo(point[0], point[1]);
      else context.lineTo(point[0], point[1]);
    });
    context.strokeStyle = "rgba(70, 75, 45, 0.24)";
    context.lineWidth = 64;
    context.stroke();
    context.strokeStyle = COLORS.roadEdge;
    context.lineWidth = 54;
    context.stroke();
    context.strokeStyle = COLORS.road;
    context.lineWidth = 43;
    context.stroke();
    context.restore();
  }

  function drawTree(context, x, y, size) {
    context.save();
    context.globalAlpha = 0.35;
    context.fillStyle = "#263d2b";
    context.beginPath();
    context.ellipse(x + 5, y + size * 0.42, size * 0.38, size * 0.14, 0, 0, Math.PI * 2);
    context.fill();
    context.globalAlpha = 1;
    context.fillStyle = "#694d35";
    context.fillRect(x - size * 0.07, y + size * 0.08, size * 0.14, size * 0.4);
    context.fillStyle = "#355b3b";
    context.beginPath();
    context.arc(x, y - size * 0.12, size * 0.32, 0, Math.PI * 2);
    context.arc(x - size * 0.23, y + size * 0.04, size * 0.24, 0, Math.PI * 2);
    context.arc(x + size * 0.22, y + size * 0.06, size * 0.25, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "rgba(140, 179, 96, 0.45)";
    context.beginPath();
    context.arc(x - size * 0.1, y - size * 0.22, size * 0.12, 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawFlower(context, x, y, size) {
    context.save();
    context.fillStyle = "rgba(231, 217, 147, 0.7)";
    context.beginPath();
    context.arc(x, y, Math.max(2, size), 0, Math.PI * 2);
    context.arc(x + size * 1.6, y - size * 0.5, Math.max(1.5, size * 0.7), 0, Math.PI * 2);
    context.fill();
    context.restore();
  }

  function drawDock(context) {
    context.save();
    context.strokeStyle = "#785839";
    context.lineWidth = 24;
    context.lineCap = "round";
    context.beginPath();
    context.moveTo(1880, 1290);
    context.lineTo(2150, 1350);
    context.stroke();
    context.strokeStyle = "#c3945e";
    context.lineWidth = 15;
    context.beginPath();
    context.moveTo(1880, 1290);
    context.lineTo(2150, 1350);
    context.stroke();
    for (let index = 0; index < 5; index += 1) {
      const x = 1880 + index * 68;
      const y = 1290 + index * 15;
      context.fillStyle = "#744c34";
      context.fillRect(x - 10, y - 34, 20, 68);
    }
    context.fillStyle = "#835638";
    context.beginPath();
    context.ellipse(2190, 1390, 86, 25, -0.12, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#c89c63";
    context.beginPath();
    context.moveTo(2125, 1388);
    context.lineTo(2180, 1295);
    context.lineTo(2238, 1384);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawBuilding(context, building) {
    const left = building.x - building.w / 2;
    const top = building.y - building.h / 2;
    context.save();
    context.fillStyle = "rgba(38, 54, 34, 0.34)";
    roundRect(context, left + 11, top + 17, building.w, building.h, 12);
    context.fill();
    context.fillStyle = building.color;
    roundRect(context, left, top, building.w, building.h, 10);
    context.fill();
    context.strokeStyle = "rgba(249, 226, 157, 0.26)";
    context.lineWidth = 4;
    context.stroke();

    if (building.type === "农田") drawFarm(context, building, left, top);
    else drawRoof(context, building, left, top);

    context.fillStyle = "rgba(251, 227, 163, 0.85)";
    context.beginPath();
    context.arc(building.x, top + building.h - 22, 9, 0, Math.PI * 2);
    context.fill();
    if (state.camera.zoom > 0.58) {
      context.fillStyle = "rgba(28, 50, 30, 0.86)";
      context.font = `600 ${Math.max(12, 15 / state.camera.zoom)}px Microsoft YaHei, sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(building.name, building.x, top - 17);
    }
    const workers = getAssignedWorkers(building.id);
    if (workers.length) {
      workers.slice(0, 4).forEach((worker, index) => {
        context.fillStyle = "#f1d27e";
        context.beginPath();
        context.arc(left + 19 + index * 16, top + 13, 4, 0, Math.PI * 2);
        context.fill();
      });
    }
    if (state.selected?.kind === "building" && state.selected.id === building.id) drawSelection(context, building.x, building.y, Math.max(building.w, building.h) * 0.6);
    context.restore();
  }

  function drawRoof(context, building, left, top) {
    context.fillStyle = building.roof;
    context.beginPath();
    context.moveTo(left - 10, top + 31);
    context.lineTo(building.x, top - 32);
    context.lineTo(left + building.w + 10, top + 31);
    context.closePath();
    context.fill();
    context.strokeStyle = "rgba(69, 48, 34, 0.32)";
    context.lineWidth = 3;
    for (let line = -2; line < building.w / 26; line += 1) {
      const x = left + 15 + line * 26;
      context.beginPath();
      context.moveTo(x, top + 25);
      context.lineTo(building.x + (x - building.x) * 0.48, top - 22);
      context.stroke();
    }
    context.fillStyle = "rgba(249, 227, 162, 0.65)";
    context.fillRect(building.x - 10, top + 48, 20, 34);
  }

  function drawFarm(context, building, left, top) {
    context.fillStyle = "rgba(53, 70, 38, 0.3)";
    for (let row = 0; row < 5; row += 1) {
      const y = top + 34 + row * ((building.h - 58) / 5);
      context.fillRect(left + 18, y, building.w - 36, 8);
      context.fillStyle = "rgba(154, 176, 86, 0.8)";
      for (let plant = 0; plant < 9; plant += 1) {
        context.beginPath();
        context.arc(left + 33 + plant * ((building.w - 66) / 8), y + 4, 3, 0, Math.PI * 2);
        context.fill();
      }
      context.fillStyle = "rgba(53, 70, 38, 0.3)";
    }
    context.strokeStyle = "rgba(240, 214, 139, 0.65)";
    context.lineWidth = 3;
    context.strokeRect(left + 7, top + 7, building.w - 14, building.h - 14);
  }

  function drawResource(context, resource) {
    context.save();
    const remaining = getResourceRemaining(resource);
    if (remaining === 0) context.globalAlpha = 0.42;
    context.fillStyle = "rgba(33, 71, 55, 0.32)";
    context.beginPath();
    context.ellipse(resource.x + 4, resource.y + resource.radius * 0.48, resource.radius * 0.86, resource.radius * 0.26, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = resource.type.includes("粮") ? "#d2b26b" : resource.type.includes("木") ? "#6b593a" : resource.type.includes("石") ? "#9fa899" : "#6fa69a";
    context.beginPath();
    context.arc(resource.x, resource.y, resource.radius * 0.65, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = "rgba(246, 226, 157, 0.7)";
    context.lineWidth = 3;
    context.stroke();
    context.fillStyle = "#f5e7bd";
    context.font = `700 ${Math.max(11, 15 / state.camera.zoom)}px Microsoft YaHei, sans-serif`;
    context.textAlign = "center";
    context.textBaseline = "middle";
    context.fillText(resource.icon, resource.x, resource.y);
    if (state.camera.zoom > 0.65) {
      context.fillStyle = "rgba(28, 50, 30, 0.86)";
      context.font = `600 ${Math.max(11, 14 / state.camera.zoom)}px Microsoft YaHei, sans-serif`;
      context.fillText(resource.name, resource.x, resource.y + resource.radius + 17);
      context.font = `500 ${Math.max(9, 11 / state.camera.zoom)}px Microsoft YaHei, sans-serif`;
      context.fillText(getResourceDisplay(resource), resource.x, resource.y + resource.radius + 31);
    }
    if (state.selected?.kind === "resource" && state.selected.id === resource.id) drawSelection(context, resource.x, resource.y, resource.radius * 1.2);
    context.restore();
  }

  function drawTransportQueue(context) {
    const warehouse = getBuildingById("warehouse");
    if (!warehouse) return;
    state.transportQueue.slice(0, 16).forEach((task) => {
      const source = getResourceById(task.sourceId) || getBuildingById(task.sourceId);
      if (!source) return;
      const carrier = task.carrierId ? NPCS.find((npc) => npc.id === task.carrierId) : null;
      const sourcePosition = carrier ? getNpcPosition(carrier) : { x: source.x, y: source.y };
      const progress = carrier ? 0.2 + task.progress * 0.62 : 0.08;
      const x = sourcePosition.x + (warehouse.x - sourcePosition.x) * progress;
      const y = sourcePosition.y + (warehouse.y - sourcePosition.y) * progress;
      context.save();
      context.translate(x, y);
      context.fillStyle = task.carrierId ? "#d6b76f" : "#a5c9a2";
      roundRect(context, -8, -8, 16, 16, 3);
      context.fill();
      context.fillStyle = "#304a34";
      context.font = "700 9px Microsoft YaHei, sans-serif";
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(getResourceLabel(task.resourceKey).slice(0, 1), 0, 0);
      context.restore();
    });
  }

  function drawNpc(context, npc) {
    const position = getNpcPosition(npc);
    context.save();
    context.fillStyle = "rgba(33, 55, 37, 0.35)";
    context.beginPath();
    context.ellipse(position.x, position.y + 16, 17, 7, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = npc.color;
    context.beginPath();
    context.arc(position.x, position.y + 3, 13, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#f2d9ac";
    context.beginPath();
    context.arc(position.x, position.y - 9, 8, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = "#46362e";
    context.beginPath();
    context.arc(position.x, position.y - 12, 8, Math.PI, Math.PI * 2);
    context.fill();
    if (state.selected?.kind === "npc" && state.selected.id === npc.id) drawSelection(context, position.x, position.y, 24);
    if (state.camera.zoom > 0.7) {
      context.fillStyle = "rgba(31, 50, 31, 0.84)";
      context.font = `600 ${Math.max(10, 13 / state.camera.zoom)}px Microsoft YaHei, sans-serif`;
      context.textAlign = "center";
      context.textBaseline = "middle";
      context.fillText(npc.name, position.x, position.y + 31);
    }
    context.restore();
  }

  function drawSelection(context, x, y, radius) {
    context.save();
    context.strokeStyle = "rgba(253, 226, 125, 0.94)";
    context.lineWidth = 4;
    context.setLineDash([8, 6]);
    context.beginPath();
    context.arc(x, y, radius, 0, Math.PI * 2);
    context.stroke();
    context.setLineDash([]);
    context.restore();
  }

  function renderCanvas() {
    if (!view.width || !view.height) return;
    const context = refs.canvas.getContext("2d");
    context.setTransform(view.dpr, 0, 0, view.dpr, 0, 0);
    context.clearRect(0, 0, view.width, view.height);
    context.save();
    context.translate(view.width / 2, view.height / 2);
    context.scale(state.camera.zoom, state.camera.zoom);
    context.translate(-state.camera.x, -state.camera.y);
    drawMap(context);
    getActiveBuildings().forEach((building) => drawBuilding(context, building));
    RESOURCES.forEach((resource) => drawResource(context, resource));
    drawTransportQueue(context);
    NPCS.forEach((npc) => drawNpc(context, npc));
    context.restore();
  }

  function renderHud() {
    refs.day.textContent = `第 ${state.day} 日`;
    refs.time.textContent = formatTime(state.minute);
    refs.weather.textContent = currentWeather();
    refs.population.textContent = `${state.population} / ${state.populationCapacity}`;
    refs.food.textContent = String(state.resources.food);
    refs.wood.textContent = String(state.resources.wood);
    refs.stone.textContent = String(state.resources.stone);
    refs.material.textContent = String(state.resources.material);
    document.querySelectorAll("[data-settlement-speed]").forEach((button) => button.classList.toggle("active", Number(button.dataset.settlementSpeed) === state.speed));
    const buildToggle = document.querySelector("#settlementBuildToggle");
    if (buildToggle) {
      buildToggle.classList.toggle("active", state.buildMode);
      buildToggle.textContent = state.buildMode ? "关闭建设" : "建设";
    }
  }

  function renderBuildPanel() {
    const options = BUILD_OPTIONS.filter((building) => !state.builtBuildingIds.includes(building.id));
    const content = options.length
      ? options.map((building) => {
        const affordable = canAfford(building.buildCost);
        return `<button class="settlement-build-option ${affordable ? "" : "is-disabled"}" data-settlement-build="${building.id}" ${affordable ? "" : "disabled"}>
          <span class="build-option-icon">${escapeHtml(building.icon)}</span>
          <span><strong>${escapeHtml(building.name)}</strong><small>${escapeHtml(building.output)}</small><em>${escapeHtml(formatCost(building.buildCost))}</em></span>
        </button>`;
      }).join("")
      : `<p class="settlement-empty-note">固定地块已经全部建成，后续版本开放自由选址。</p>`;
    return `<div class="inspector-section settlement-build-section">
      <div class="settlement-section-heading"><strong>建设面板</strong><button class="settlement-inline-button" data-settlement-action="toggleBuild">${state.buildMode ? "关闭" : "打开"}</button></div>
      ${state.buildMode ? `<p class="settlement-section-note">第一版使用固定地块，建成后会立即接入地图和岗位系统。</p><div class="settlement-build-list">${content}</div>` : `<p class="settlement-section-note">消耗木材、石材和蛊材，扩充山寨的生产与运输能力。</p>`}
    </div>`;
  }

  function renderTransportSummary() {
    const queue = state.transportQueue;
    const rows = queue.length
      ? queue.slice(0, 5).map((task) => {
        const carrier = task.carrierId ? NPCS.find((npc) => npc.id === task.carrierId) : null;
        return `<div class="settlement-transport-row"><span>${escapeHtml(getResourceLabel(task.resourceKey))} ×${task.amount}</span><strong>${carrier ? `运输中 · ${escapeHtml(carrier.name)}` : "待运输"}</strong></div>`;
      }).join("")
      : `<p class="settlement-empty-note">暂无待运输资源。安排采集岗位后，这里会出现入库任务。</p>`;
    return `<div class="inspector-section"><strong>采集与运输</strong><div class="inspector-stats"><div class="inspector-stat"><span>待处理任务</span><strong>${queue.length}</strong></div><div class="inspector-stat"><span>已分配岗位</span><strong>${Object.keys(state.jobAssignments).length} 人</strong></div></div><div class="settlement-transport-list">${rows}</div></div>`;
  }

  function renderJobButtons(npc) {
    const current = getAssignment(npc.id);
    return Object.entries(JOB_OPTIONS).map(([jobType, job]) => {
      const active = current?.type === jobType;
      const node = getResourceById(job.targetId);
      const depleted = node && getResourceRemaining(node) === 0;
      const disabled = depleted && jobType !== "idle";
      return `<button class="settlement-job-button ${active ? "active" : ""}" data-settlement-job-npc="${npc.id}" data-settlement-job="${jobType}" ${disabled ? "disabled" : ""}>${active ? "✓ " : ""}${escapeHtml(job.label)}</button>`;
    }).join("");
  }

  function renderInspector() {
    const entity = getSelectedEntity();
    if (!entity) {
      refs.inspector.innerHTML = `
        ${renderBuildPanel()}
        <div class="inspector-empty">
          <div class="inspector-empty-mark">寨</div>
          <h3>观察山寨</h3>
          <p>点击地图上的居民、建筑或资源点，查看当前状态。拖动地图可以巡视古月山寨外围。</p>
        </div>
        <div class="inspector-section">
          <strong>当前运行</strong>
          <div class="inspector-stats">
            <div class="inspector-stat"><span>山寨状态</span><strong>运转平稳</strong></div>
            <div class="inspector-stat"><span>居民活动</span><strong>${Object.keys(state.jobAssignments).length} 人已安排</strong></div>
            <div class="inspector-stat"><span>今日事件</span><strong>${state.transportQueue.length} 项物流任务</strong></div>
          </div>
        </div>
        ${renderTransportSummary()}`;
      return;
    }

    const kindLabel = entity.type;
    const isNpc = entity.id.startsWith("npc-");
    const isResource = Boolean(getResourceById(entity.id));
    const isBuilding = !isNpc && !isResource;
    const icon = entity.icon || "·";
    let rows = "";
    let actionSection = "";

    if (isNpc) {
      const assignment = getAssignment(entity.id);
      const job = getJobOption(assignment);
      rows = `<div class="inspector-stat"><span>当前行动</span><strong>${escapeHtml(getNpcLiveStatus(entity))}</strong></div><div class="inspector-stat"><span>当前岗位</span><strong>${escapeHtml(job?.label || "未安排")}</strong></div><div class="inspector-stat"><span>个人状态</span><strong>${escapeHtml(entity.energy)}</strong></div><div class="inspector-stat"><span>关系 / 专长</span><strong>${escapeHtml(entity.relation)}</strong></div>`;
      actionSection = `<div class="inspector-section"><strong>分配岗位</strong><p class="settlement-section-note">采集会生成运输任务，搬运工完成入库后资源才会增加。</p><div class="settlement-job-grid">${renderJobButtons(entity)}</div></div>`;
    } else if (isBuilding) {
      const workers = getAssignedWorkers(entity.id);
      const maxWorkers = getBuildingMaxWorkers(entity);
      rows = `<div class="inspector-stat"><span>当前状态</span><strong>${escapeHtml(entity.status)}</strong></div><div class="inspector-stat"><span>容量 / 岗位</span><strong>${escapeHtml(entity.capacity)}</strong></div><div class="inspector-stat"><span>已安排岗位</span><strong>${workers.length} / ${maxWorkers || "—"}</strong></div><div class="inspector-stat"><span>产出 / 作用</span><strong>${escapeHtml(entity.output)}</strong></div>`;
      actionSection = `<div class="inspector-section"><strong>可用操作</strong><div class="inspector-actions"><button class="settlement-button" data-settlement-inspector-action="focus">聚焦镜头</button><button class="settlement-button secondary" data-settlement-action="toggleBuild">建设面板</button></div></div>`;
    } else {
      const remaining = getResourceRemaining(entity);
      const queued = entity.id === "woodline" ? getQueuedAmount("wood") : entity.id === "quarry" ? getQueuedAmount("stone") : 0;
      rows = `<div class="inspector-stat"><span>当前储量</span><strong>${escapeHtml(getResourceDisplay(entity))}</strong></div><div class="inspector-stat"><span>待入库数量</span><strong>${queued}</strong></div><div class="inspector-stat"><span>采集方式</span><strong>安排居民前往</strong></div><div class="inspector-stat"><span>风险评估</span><strong>${entity.id === "spring" ? "未知" : remaining === 0 ? "暂无资源" : "低"}</strong></div>`;
      actionSection = `<div class="inspector-section"><strong>可用操作</strong><div class="inspector-actions"><button class="settlement-button" data-settlement-inspector-action="focus">聚焦镜头</button><button class="settlement-button secondary" data-settlement-action="toggleBuild">建设面板</button></div></div>`;
    }

    refs.inspector.innerHTML = `
      ${renderBuildPanel()}
      <div class="inspector-heading">
        <div class="inspector-icon">${escapeHtml(icon)}</div>
        <div><h3>${escapeHtml(entity.name)}</h3><p>${escapeHtml(kindLabel)}</p></div>
      </div>
      <div class="inspector-section"><strong>对象描述</strong><p>${escapeHtml(entity.desc)}</p></div>
      <div class="inspector-section"><strong>当前状态</strong><div class="inspector-stats">${rows}</div></div>
      ${actionSection}
      <div class="inspector-section"><strong>标签</strong><div class="inspector-tags">${entity.tags.map((tag) => `<span class="inspector-tag">${escapeHtml(tag)}</span>`).join("")}</div></div>
      ${isNpc || state.transportQueue.length ? renderTransportSummary() : ""}
      <div class="inspector-section"><strong>最近记录</strong><div class="settlement-log">${state.log.slice(0, 3).map((entry) => `<div class="settlement-log-entry">${escapeHtml(entry)}</div>`).join("")}</div></div>`;
  }

  function showNotice(message) {
    refs.notice.textContent = message;
    refs.notice.classList.add("is-visible");
    window.clearTimeout(noticeTimer);
    noticeTimer = window.setTimeout(() => refs.notice.classList.remove("is-visible"), 2600);
  }

  function persistState() {
    const payload = {
      version: SAVE_VERSION,
      day: state.day,
      minute: state.minute,
      speed: state.speed,
      selected: state.selected,
      population: state.population,
      populationCapacity: state.populationCapacity,
      resources: state.resources,
      resourceStock: state.resourceStock,
      builtBuildingIds: state.builtBuildingIds,
      jobAssignments: state.jobAssignments,
      transportQueue: state.transportQueue,
      transportSequence: state.transportSequence,
      jobAccumulator: state.jobAccumulator,
      log: state.log,
      camera: state.camera,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
  }

  function restoreState() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved || ![0, SAVE_VERSION].includes(saved.version)) return;
      state.day = Number.isFinite(saved.day) ? saved.day : state.day;
      state.minute = Number.isFinite(saved.minute) ? saved.minute : state.minute;
      state.speed = [0, 1, 3, 8].includes(saved.speed) ? saved.speed : state.speed;
      state.selected = saved.selected && ["building", "npc", "resource"].includes(saved.selected.kind) ? saved.selected : null;
      state.population = Number.isFinite(saved.population) ? saved.population : state.population;
      state.populationCapacity = Number.isFinite(saved.populationCapacity) ? saved.populationCapacity : state.populationCapacity;
      if (saved.resources) state.resources = { ...state.resources, ...saved.resources };
      if (saved.resourceStock) state.resourceStock = { ...state.resourceStock, ...saved.resourceStock };
      if (Array.isArray(saved.builtBuildingIds)) state.builtBuildingIds = saved.builtBuildingIds.filter((id) => BUILD_OPTIONS.some((building) => building.id === id));
      if (saved.jobAssignments && typeof saved.jobAssignments === "object") state.jobAssignments = saved.jobAssignments;
      if (Array.isArray(saved.transportQueue)) state.transportQueue = saved.transportQueue;
      state.transportSequence = Number.isFinite(saved.transportSequence) ? saved.transportSequence : state.transportSequence;
      state.jobAccumulator = Number.isFinite(saved.jobAccumulator) ? saved.jobAccumulator : state.jobAccumulator;
      if (Array.isArray(saved.log)) state.log = saved.log.slice(0, 6);
      if (saved.camera) state.camera = { ...state.camera, ...saved.camera };
    } catch (error) {
      console.warn("村寨存档读取失败，使用默认状态。", error);
    }
  }

  function setMode(open) {
    if (open) {
      refs.view.classList.remove("hidden");
      document.body.classList.add("settlement-open");
      document.querySelector("#characterSelect")?.classList.add("hidden");
      window.requestAnimationFrame(() => {
        resizeCanvas();
        refs.canvas.focus({ preventScroll: true });
        showNotice("村寨模式已开启：点击地图对象查看详情。");
      });
    } else {
      persistState();
      refs.view.classList.add("hidden");
      document.body.classList.remove("settlement-open");
    }
  }

  function zoomAt(screenX, screenY, nextZoom) {
    const before = screenToWorld(screenX, screenY);
    state.camera.zoom = clamp(nextZoom, 0.48, 1.45);
    const after = screenToWorld(screenX, screenY);
    state.camera.x += before.x - after.x;
    state.camera.y += before.y - after.y;
    clampCamera();
    renderCanvas();
    persistState();
  }

  function findHit(worldX, worldY) {
    for (let index = NPCS.length - 1; index >= 0; index -= 1) {
      const npc = NPCS[index];
      const position = getNpcPosition(npc);
      if (Math.hypot(worldX - position.x, worldY - position.y) <= 28) return { kind: "npc", id: npc.id };
    }
    for (let index = RESOURCES.length - 1; index >= 0; index -= 1) {
      const resource = RESOURCES[index];
      if (Math.hypot(worldX - resource.x, worldY - resource.y) <= resource.radius + 12) return { kind: "resource", id: resource.id };
    }
    const buildings = getActiveBuildings();
    for (let index = buildings.length - 1; index >= 0; index -= 1) {
      const building = buildings[index];
      if (worldX >= building.x - building.w / 2 - 10 && worldX <= building.x + building.w / 2 + 10 && worldY >= building.y - building.h / 2 - 36 && worldY <= building.y + building.h / 2 + 10) return { kind: "building", id: building.id };
    }
    return null;
  }

  function selectAt(screenX, screenY) {
    const hit = findHit(screenToWorld(screenX, screenY).x, screenToWorld(screenX, screenY).y);
    state.selected = hit;
    renderInspector();
    renderCanvas();
    if (hit) {
      const entity = getSelectedEntity();
      showNotice(`已选中：${entity.name}`);
    }
    persistState();
  }

  function focusSelected() {
    const entity = getSelectedEntity();
    const position = selectedPosition(entity);
    if (!position) return;
    state.camera.x = position.x;
    state.camera.y = position.y;
    clampCamera();
    renderCanvas();
    showNotice(`镜头已聚焦：${entity.name}`);
    persistState();
  }

  function buildBuilding(buildingId) {
    const building = BUILD_OPTIONS.find((option) => option.id === buildingId);
    if (!building || state.builtBuildingIds.includes(buildingId)) return;
    if (!canAfford(building.buildCost)) {
      const missing = Object.entries(building.buildCost).filter(([key, value]) => state.resources[key] < value).map(([key, value]) => `${getResourceLabel(key)}还差 ${value - state.resources[key]}`);
      showNotice(`资源不足：${missing.join("、")}`);
      return;
    }
    Object.entries(building.buildCost).forEach(([key, value]) => { state.resources[key] -= value; });
    state.builtBuildingIds.push(buildingId);
    state.selected = { kind: "building", id: buildingId };
    state.buildMode = false;
    state.log.unshift(`新建「${building.name}」，固定地块已接入山寨系统。`);
    state.log = state.log.slice(0, 6);
    renderHud();
    renderInspector();
    renderCanvas();
    showNotice(`已建成：${building.name}`);
    persistState();
  }

  function assignJob(npcId, jobType) {
    const npc = NPCS.find((item) => item.id === npcId);
    const job = JOB_OPTIONS[jobType];
    if (!npc || !job) return;
    const resourceNode = getResourceById(job.targetId);
    if (resourceNode && getResourceRemaining(resourceNode) === 0 && jobType !== "idle") {
      showNotice(`${resourceNode.name}暂时没有可采集资源。`);
      return;
    }
    state.jobAssignments[npcId] = { type: jobType, targetId: job.targetId, progress: 0, activeTaskId: null };
    state.selected = { kind: "npc", id: npcId };
    state.log.unshift(`${npc.name}已安排为${job.label}${job.targetName ? `，目标：${job.targetName}` : ""}。`);
    state.log = state.log.slice(0, 6);
    renderInspector();
    renderCanvas();
    showNotice(`${npc.name}：${job.label}`);
    persistState();
  }

  function enqueueTransport(resourceKey, sourceId) {
    if (state.transportQueue.length >= 24) return false;
    state.transportQueue.push({ id: `haul-${state.transportSequence++}`, resourceKey, amount: 1, sourceId, progress: 0, carrierId: null });
    return true;
  }

  function simulateJobTick() {
    const assignments = Object.entries(state.jobAssignments);
    const carriers = new Set(assignments.filter(([, assignment]) => assignment.type === "transport").map(([npcId]) => npcId));
    state.transportQueue.forEach((task) => {
      if (task.carrierId && !carriers.has(task.carrierId)) task.carrierId = null;
    });

    assignments.forEach(([npcId, assignment]) => {
      const job = getJobOption(assignment);
      if (!job || !["woodcutting", "stonecutting", "farming"].includes(assignment.type)) return;
      const resourceNode = getResourceById(job.targetId);
      if (resourceNode && getResourceRemaining(resourceNode) === 0) return;
      if (enqueueTransport(job.resourceKey, job.targetId)) {
        if (resourceNode) state.resourceStock[resourceNode.id] = Math.max(0, state.resourceStock[resourceNode.id] - 1);
        assignment.progress = (assignment.progress || 0) + 1;
      }
    });

    assignments.forEach(([npcId, assignment]) => {
      if (assignment.type !== "transport") return;
      const task = state.transportQueue.find((item) => item.carrierId === npcId && item.progress < 1) || state.transportQueue.find((item) => !item.carrierId);
      if (!task) {
        assignment.activeTaskId = null;
        return;
      }
      task.carrierId = npcId;
      task.progress = Math.min(1, task.progress + 0.5);
      assignment.activeTaskId = task.id;
      if (task.progress >= 1) {
        state.resources[task.resourceKey] = Math.min(1000, state.resources[task.resourceKey] + task.amount);
        state.transportQueue = state.transportQueue.filter((item) => item.id !== task.id);
        assignment.activeTaskId = null;
        const npc = NPCS.find((item) => item.id === npcId);
        state.log.unshift(`${npc?.name || "搬运工"}已将${getResourceLabel(task.resourceKey)}送入族库仓房。`);
        state.log = state.log.slice(0, 6);
      }
    });
  }

  function simulateJobs(gameMinutes) {
    state.jobAccumulator += gameMinutes;
    while (state.jobAccumulator >= 15) {
      state.jobAccumulator -= 15;
      simulateJobTick();
    }
  }

  function advanceTime(deltaSeconds) {
    if (!state.speed) return;
    const previousDay = state.day;
    const gameMinutes = deltaSeconds * state.speed * 5;
    state.minute += gameMinutes;
    simulateJobs(gameMinutes);
    while (state.minute >= 1440) {
      state.minute -= 1440;
      state.day += 1;
      state.resources.food = Math.max(0, state.resources.food - 12);
      state.resources.wood += 4;
      state.resources.stone += 2;
      state.log.unshift(`第 ${state.day} 日清晨结算：居民消耗粮食 12，工坊补充木材与石材。`);
      state.log = state.log.slice(0, 6);
    }
    if (state.day !== previousDay) showNotice(`新的一天开始了：第 ${state.day} 日`);
  }

  function onPointerDown(event) {
    pointer.active = true;
    pointer.moved = false;
    pointer.id = event.pointerId;
    pointer.x = event.offsetX;
    pointer.y = event.offsetY;
    pointer.startX = event.offsetX;
    pointer.startY = event.offsetY;
    refs.canvas.classList.add("is-dragging");
    refs.canvas.setPointerCapture(event.pointerId);
  }

  function onPointerMove(event) {
    if (!pointer.active || pointer.id !== event.pointerId) return;
    const x = event.offsetX;
    const y = event.offsetY;
    const dx = x - pointer.x;
    const dy = y - pointer.y;
    if (Math.hypot(x - pointer.startX, y - pointer.startY) > 5) pointer.moved = true;
    state.camera.x -= dx / state.camera.zoom;
    state.camera.y -= dy / state.camera.zoom;
    pointer.x = x;
    pointer.y = y;
    clampCamera();
    renderCanvas();
  }

  function onPointerUp(event) {
    if (!pointer.active || pointer.id !== event.pointerId) return;
    if (!pointer.moved) selectAt(event.offsetX, event.offsetY);
    pointer.active = false;
    refs.canvas.classList.remove("is-dragging");
    if (refs.canvas.hasPointerCapture(event.pointerId)) refs.canvas.releasePointerCapture(event.pointerId);
    persistState();
  }

  refs.canvas.addEventListener("pointerdown", onPointerDown);
  refs.canvas.addEventListener("pointermove", onPointerMove);
  refs.canvas.addEventListener("pointerup", onPointerUp);
  refs.canvas.addEventListener("pointercancel", onPointerUp);
  refs.canvas.addEventListener("wheel", (event) => {
    event.preventDefault();
    const rect = refs.canvas.getBoundingClientRect();
    zoomAt(event.clientX - rect.left, event.clientY - rect.top, state.camera.zoom * (event.deltaY < 0 ? 1.1 : 0.91));
  }, { passive: false });

  document.addEventListener("keydown", (event) => {
    if (refs.view.classList.contains("hidden")) return;
    if (["INPUT", "TEXTAREA"].includes(document.activeElement?.tagName)) return;
    const step = 100 / state.camera.zoom;
    if (event.key === "ArrowLeft") state.camera.x -= step;
    else if (event.key === "ArrowRight") state.camera.x += step;
    else if (event.key === "ArrowUp") state.camera.y -= step;
    else if (event.key === "ArrowDown") state.camera.y += step;
    else if (event.key === "+" || event.key === "=") zoomAt(view.width / 2, view.height / 2, state.camera.zoom * 1.12);
    else if (event.key === "-") zoomAt(view.width / 2, view.height / 2, state.camera.zoom * 0.9);
    else return;
    event.preventDefault();
    clampCamera();
    renderCanvas();
    persistState();
  });

  document.addEventListener("click", (event) => {
    const action = event.target.closest("[data-settlement-action]");
    if (action) {
      const name = action.dataset.settlementAction;
      if (name === "open") setMode(true);
      if (name === "close") setMode(false);
      if (name === "toggleBuild") {
        state.buildMode = !state.buildMode;
        if (state.buildMode) state.selected = null;
        renderHud();
        renderInspector();
        showNotice(state.buildMode ? "建设面板已打开：选择一个固定地块建造。" : "建设面板已关闭。");
        persistState();
      }
      if (name === "save") {
        persistState();
        showNotice("村寨镜头与当前状态已保存。");
      }
    }

    const build = event.target.closest("[data-settlement-build]");
    if (build) buildBuilding(build.dataset.settlementBuild);

    const job = event.target.closest("[data-settlement-job-npc]");
    if (job) assignJob(job.dataset.settlementJobNpc, job.dataset.settlementJob);

    const speed = event.target.closest("[data-settlement-speed]");
    if (speed) {
      state.speed = Number(speed.dataset.settlementSpeed);
      renderHud();
      showNotice(state.speed ? `时间速度：${state.speed}×` : "时间已暂停");
      persistState();
    }

    const inspectorAction = event.target.closest("[data-settlement-inspector-action]");
    if (inspectorAction?.dataset.settlementInspectorAction === "focus") focusSelected();
  });

  window.addEventListener("resize", resizeCanvas);
  if (window.ResizeObserver) new ResizeObserver(resizeCanvas).observe(refs.canvas);

  function frame(now) {
    const deltaSeconds = Math.min(0.12, (now - lastFrame) / 1000);
    lastFrame = now;
    advanceTime(deltaSeconds);
    renderCanvas();
    if (now - lastUiUpdate > 240) {
      renderHud();
      renderInspector();
      lastUiUpdate = now;
    }
    if (now - lastPersist > 2000) {
      persistState();
      lastPersist = now;
    }
    window.requestAnimationFrame(frame);
  }

  restoreState();
  renderHud();
  renderInspector();
  window.requestAnimationFrame(frame);
})();
