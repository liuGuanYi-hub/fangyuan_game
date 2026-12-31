/* 蛊真人：春秋重来 2.0 — 结局判定 / 剧情重生 / 前世情报 / 结算入档（src/endings.js，纯逻辑，可 Node 测试） */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};

  var FAIL_FALLBACK = 'xuehu_wanghun';
  var FAIL_TIME = 'guangyin_duanjue';

  /* 六结局固定 id / 名称（与 data/endings.js 对齐，用于旧档/缺数据时的降级） */
  var KNOWN = {
    modao_bugai:     { name: '魔性不改', type: '原著路线', success: true,  priority: 90 },
    duxing_tianxia:  { name: '独行天下', type: '原创路线', success: true,  priority: 80 },
    guyue_yimai:     { name: '古月遗脉', type: '原创路线', success: true,  priority: 70 },
    yinian_nitian:   { name: '一念逆天', type: '原创路线', success: true,  priority: 60 },
    xuehu_wanghun:   { name: '血湖亡魂', type: '失败结局', success: false, priority: 20 },
    guangyin_duanjue:{ name: '光阴断绝', type: '失败结局', success: false, priority: 10 }
  };
  var FAIL_IDS = [FAIL_FALLBACK, FAIL_TIME];

  var DEFAULT_TEXT = '前尘已尽，唯余此念。';

  /* ---------- 小工具（不依赖 util，Node 可单独加载） ---------- */
  function num(v) { var n = Number(v); return isFinite(n) ? n : 0; }
  function truthy(v) { return v === true || (v !== false && v != null && v !== '' && v !== 0 && v !== '0' && v !== 'false'); }
  function flagsOf(run) { return (run && run.flags && typeof run.flags === 'object') ? run.flags : {}; }
  function listOf(run) {
    if (!run) return [];
    var k = run.knowledge;
    try {
      if (Array.isArray(k)) return k.filter(Boolean);
      if (k && typeof k === 'object') {
        var out = [], ks = Object.keys(k);
        for (var i = 0; i < ks.length; i++) { if (truthy(k[ks[i]])) out.push(ks[i]); }
        return out;
      }
    } catch (e) {}
    return [];
  }
  function flagList(run) {
    var f = flagsOf(run), out = [];
    for (var k in f) { if (Object.prototype.hasOwnProperty.call(f, k) && truthy(f[k])) out.push(k); }
    return out;
  }
  function safeCall(fn, run, G) { try { return !!fn(run, G); } catch (e) { return false; } }

  /* 读取六结局配置：优先 FY2.ENDINGS，缺失/为空时用内置最小副本降级 */
  function configs() {
    var list = (FY2 && Array.isArray(FY2.ENDINGS)) ? FY2.ENDINGS : null;
    if (list && list.length) return list;
    var out = [];
    for (var id in KNOWN) {
      if (!Object.prototype.hasOwnProperty.call(KNOWN, id)) continue;
      var k = KNOWN[id];
      out.push({
        id: id, name: k.name, type: k.type, success: k.success, priority: k.priority,
        label: k.name, summary: '', nextVolume: k.success ? '白骨山' : '', nextVolumeStatus: k.success ? '待开发' : '',
        conditions: []
      });
    }
    return out;
  }
  function byId(id) {
    var list = configs();
    for (var i = 0; i < list.length; i++) { if (list[i].id === id) return list[i]; }
    return null;
  }
  function isFail(c) { return !c || c.success === false || FAIL_IDS.indexOf(c.id) >= 0; }
  function isFeature(c) { return c && c.success !== false && c.failKind == null && FAIL_IDS.indexOf(c.id) < 0; }

  /* 取资质 key：兼容 run.aptitude / G.run.aptitude / run.player.aptitude / G.run.player.aptitude 与 aptitude 为字符串 */
  function aptitudeKeyOf(run, G) {
    var cands = [run && run.aptitude, G && G.run && G.run.aptitude,
                 run && run.player && run.player.aptitude, G && G.run && G.run.player && G.run.player.aptitude];
    for (var i = 0; i < cands.length; i++) {
      var a = cands[i];
      if (!a) continue;
      var k = typeof a === 'string' ? a : (a.key || a.id || '');
      if (k) return String(k);
    }
    return '';
  }

  /* 条件求值：统一解释 conditions 数组（见 data/endings.js 注释） */
  function evalCond(c, run, G) {
    if (!c) return true;
    if (c.optional) return true;
    if (Array.isArray(c.all)) { for (var i = 0; i < c.all.length; i++) if (!evalCond(c.all[i], run, G)) return false; return true; }
    if (Array.isArray(c.any)) { for (var j = 0; j < c.any.length; j++) if (evalCond(c.any[j], run, G)) return true; return false; }
    if (typeof c.run === 'function') return safeCall(c.run, run, G);
    if (c.runDefault !== undefined) return truthy(c.runDefault);
    if (c.aptitudeKey !== undefined) return aptitudeKeyOf(run, G) === String(c.aptitudeKey);
    var f = flagsOf(run), v = (c.flag != null) ? f[c.flag] : undefined;
    if (c.equals !== undefined) return String(v) === String(c.equals);
    if (c.notEquals !== undefined) return !(v != null && String(v) === String(c.notEquals));
    if (c.notValue !== undefined) return !(v != null && truthy(v) === truthy(c.notValue));
    if (c.gte !== undefined) return num(v) >= num(c.gte);
    if (c.lte !== undefined) return num(v) <= num(c.lte);
    if (c.gt !== undefined) return num(v) > num(c.gt);
    if (c.lt !== undefined) return num(v) < num(c.lt);
    if (c.truthy !== undefined) return !!v === !!c.truthy;
    if (c.value !== undefined) {
      /* value 为布尔：按真值判断；value 为字符串/数字：等值比较 */
      if (typeof c.value === 'boolean') return truthy(v) === c.value;
      return v != null && String(v) === String(c.value);
    }
    return !!v;
  }
  /* 返回未满足的条件说明（用于 detail） */
  function missingConds(cfg, run, G) {
    var out = [], conds = (cfg && Array.isArray(cfg.conditions)) ? cfg.conditions : [];
    for (var i = 0; i < conds.length; i++) {
      var c = conds[i];
      if (c.optional) continue;
      if (!evalCond(c, run, G)) out.push(labelOf(c));
    }
    return out;
  }
  function labelOf(c) {
    if (!c) return '';
    if (c.label) return String(c.label);
    if (c.any) return c.any.map(labelOf).join(' 或 ');
    if (c.all) return c.all.map(labelOf).join(' 且 ');
    if (c.run) return c.label || '特殊条件';
    return c.flag || '';
  }

  /* 结局对象：{ id, name, type, summary, nextVolume, nextVolumeStatus, success, detail, route, priority } */
  function makeEnding(cfg, detail, route) {
    cfg = cfg || byId(FAIL_FALLBACK) || {};
    return {
      id: cfg.id,
      name: cfg.name || (KNOWN[cfg.id] && KNOWN[cfg.id].name) || cfg.label || '未名结局',
      type: cfg.type || (KNOWN[cfg.id] && KNOWN[cfg.id].type) || (cfg.success === false ? '失败结局' : '原创路线'),
      summary: cfg.summary || '',
      nextVolume: cfg.nextVolume || '',
      nextVolumeStatus: cfg.nextVolumeStatus || '',
      success: cfg.success !== false && FAIL_IDS.indexOf(cfg.id) < 0,
      detail: detail || '',
      route: route || null,
      priority: typeof cfg.priority === 'number' ? cfg.priority : (KNOWN[cfg.id] ? KNOWN[cfg.id].priority : 0)
    };
  }

  /* 是否「第五幕已走到终点可以判结局」：有路线 flag / 逃亡选择，或 act5Done 且（灾难或逃路） */
  function atEnding(run) {
    var f = flagsOf(run);
    if (f.escapeRoute != null && f.escapeRoute !== '') return true;
    if (f.escapeReady === true) return true;
    if (f.act5Done === true && (f.catastrophe === true || f.escapeChosen === true || f.escapeRoute != null)) return true;
    return false;
  }

  /* 引擎结算失败信号（阵亡）：G.mode==='dead' / G.failed / G.run.hp<=0 / flags.killed / flags.endingFail */
  function failedSignal(run, G, mode) {
    var f = flagsOf(run);
    if (G && (G.failed === true || G.mode === 'dead')) return true;
    if (mode === 'fail' || mode === 'dead') return true;
    if (run && (run.hp != null && num(run.hp) <= 0)) return true;
    if (f.killed === true || f.dead === true || f.failed === true) return true;
    if (f.endingFail === FAIL_FALLBACK || f.endingFail === FAIL_TIME) return true;
    return false;
  }

  /* 是否「时间线耗尽 / 光阴断绝」：灾难后 rebirths>=2 且第五幕未走完，或明确的光阴断绝信号 */
  function timeExhausted(run, G, mode) {
    var f = flagsOf(run);
    if (f.endingFail === FAIL_TIME) return true;
    if (f.timeBroken === true || f.guangyinDuanjue === true || f.endingFail === 'time') return true;
    var act5Done = f.act5Done === true || (run && run.act5Done === true);
    if (f.catastrophe === true && !act5Done && num(run && run.rebirths) >= 2) return true;
    if (mode === 'time' && num(run && run.rebirths) >= 2) return true;
    return false;
  }

  /* 判定失败结局：光阴断绝优先于血湖亡魂（仅当确有 enumerable 的光阴断绝条件） */
  function resolveFailure(run, G, mode, reason) {
    var g = byId(FAIL_TIME);
    if (g && timeExhausted(run, G, mode)) {
      return makeEnding(g, '重生耗尽：' + (reason || '光阴断绝，此身再无重来。'), 'fallback');
    }
    var x = byId(FAIL_FALLBACK);
    var extra = (reason ? reason + '；' : '') + (mode === 'fail' || (G && G.mode === 'dead') ? '气血耗尽，无安全退路。' : '无路可退，魂归血湖。');
    return makeEnding(x, extra, 'fallback');
  }

  /* 显式 escapeRoute 判定：优先匹配对应结局，但必须满足该结局 conditions；不满足回退失败结局 */
  function resolveExplicit(route, run, G, mode) {
    var list = configs(), chosen = null, i;
    /* 原著路线优先级最高（priority 90）：即使显式选了原创路线，只要原著三条件俱在仍判魔性不改 */
    var top = null;
    for (i = 0; i < list.length; i++) {
      var tc = list[i];
      if (!isFeature(tc)) continue;
      if (!top || (tc.priority || 0) > (top.priority || 0)) top = tc;
    }
    if (top && top.id === 'modao_bugai' && missingConds(top, run, G).length === 0) {
      return makeEnding(top, '原著三条件俱在，优先级最高，判魔性不改。', 'explicit');
    }
    for (i = 0; i < list.length; i++) {
      var c = list[i];
      if (!isFeature(c)) continue;
      if (c.routeFlag === 'escapeRoute' && c.routeValue === route) { chosen = c; break; }
    }
    /* 兼容旧字段名 finalChoice（契约 3.3：finalChoice==='modao'|'solo'|'clan'|'defy'） */
    if (!chosen) {
      for (i = 0; i < list.length; i++) {
        var cc = list[i];
        if (isFeature(cc) && cc.routeValue === route) { chosen = cc; break; }
      }
    }
    if (!chosen) {
      /* 未知路线值：不猜，按失败回退（但若原著条件成立则走高优先级原著结局） */
      var modao = byId('modao_bugai');
      if (modao && missingConds(modao, run, G).length === 0) return makeEnding(modao, '路线值未知，但原著三条件俱在。', 'explicit');
      return resolveFailure(run, G, mode, '路线「' + route + '」条件不满足');
    }
    var miss = missingConds(chosen, run, G);
    if (miss.length === 0) {
      return makeEnding(chosen, '选择路线：' + (chosen.label || chosen.name), 'explicit');
    }
    /* 路线条件不满足：原著路线缺条件时优先看其它是否成立，再回退失败 */
    for (i = 0; i < list.length; i++) {
      var alt = list[i];
      if (!isFeature(alt) || alt === chosen) continue;
      if (missingConds(alt, run, G).length === 0) {
        return makeEnding(alt, '路线条件不满足（缺：' + miss.join('、') + '），改判 ' + alt.name, 'recheck');
      }
    }
    return resolveFailure(run, G, mode, '路线「' + (chosen.label || chosen.name) + '」条件不满足（缺：' + miss.join('、') + '）');
  }

  /* 无 escapeRoute 时按 flags 推导：
   * 原著 secondTimeline + bloodSkull + yinyang + allyBai → modao
   * solo → duxing；clan（需声望/关系/青书条件）→ guyue
   * defy + suppressBacklash（+十绝体）→ yinian；否则失败 */
  function inferRoute(run, G, mode) {
    var f = flagsOf(run);
    var list = configs();

    /* 原著三条件 + 第二时线：优先级最高 */
    var modao = byId('modao_bugai');
    if (modao && missingConds(modao, run, G).length === 0) {
      var st = f.secondTimeline === true || f.storyRebirthDone === true;
      if (st) return makeEnding(modao, '依据 flags：secondTimeline + 血颅蛊 + 阴阳转身蛊 + 白凝冰同行。', 'infer');
      /* 血颅+阴阳+白凝冰俱在但无剧情重生：原著路线未成立（剧情重生是原著必要条件） */
    }
    var solo = byId('duxing_tianxia');
    if (solo && missingConds(solo, run, G).length === 0) return makeEnding(solo, '依据 flags：独行路线。', 'infer');
    var clan = byId('guyue_yimai');
    if (clan && missingConds(clan, run, G).length === 0) return makeEnding(clan, '依据 flags：求援带族撤离。', 'infer');
    var defy = byId('yinian_nitian');
    if (defy && missingConds(defy, run, G).length === 0) return makeEnding(defy, '依据 flags：十绝体 + 抑制反噬，逆天而行。', 'infer');
    return resolveFailure(run, G, mode, '未满足任何成功结局条件');
  }

  /* 主判定：resolve(run, G) -> { id, name, type, summary, nextVolume, nextVolumeStatus, success, detail } */
  function resolve(run, G) {
    if (!run || typeof run !== 'object') {
      return makeEnding(byId(FAIL_FALLBACK), '无有效存档，按血湖亡魂结算。', 'fallback');
    }
    var f = flagsOf(run);
    var mode = (G && typeof G.mode === 'string') ? G.mode : '';
    var route = f.escapeRoute;
    var explicit = (route != null && route !== '') ? String(route) : null;

    /* 1) 显式路线：优先匹配，但必须满足该结局 conditions；不满足回退失败结局 */
    if (explicit) {
      /* 失败信号优先处理：即使路线条件成立，若引擎已判阵亡也回退失败 */
      if (failedSignal(run, G, mode)) return resolveFailure(run, G, mode, '');
      return resolveExplicit(explicit, run, G, mode);
    }

    /* 2) 无路线 flag：先看失败信号（阵亡 / 光阴断绝），再按 flags 推导 */
    if (failedSignal(run, G, mode) || timeExhausted(run, G, mode)) {
      return resolveFailure(run, G, mode, '');
    }
    /* 未在结局点（例如剧情中途被 call 到）且无任何路线 flag：按失败回退（安全降级），
     * 但若已有成功条件组合（secondTimeline 等）仍按推导给出结局。 */
    return inferRoute(run, G, mode);
  }

  /* ---------- 剧情重生（第五幕灾变，最多 1 次，独立于普通战斗 rebirths） ---------- */
  function canStoryRebirth(run) {
    if (!run || typeof run !== 'object') return { ok: false, reason: '无有效存档' };
    var f = flagsOf(run);
    if (f.catastrophe !== true) return { ok: false, reason: '灾变尚未发生' };
    if (f.act5Done === true || run.act5Done === true) return { ok: false, reason: '第五幕已经结束' };
    if (f.secondTimeline === true) return { ok: false, reason: '已在第二时线，无法再次回溯' };
    if (num(run.storyRebirths) >= 1) return { ok: false, reason: '剧情重生已用尽（最多一次）' };
    if (f.storyRebirthDone === true) return { ok: false, reason: '剧情重生已使用' };
    return { ok: true, reason: '' };
  }

  /* 剧情重生确定性判定：基于 seed 计算 roll（0..1）；roll <= chance 才成功。
   * 成功：storyRebirths+1、flags.secondTimeline=true、flags.storyRebirthDone=true，保留 knowledge。
   * 旧档缺 seed 时用 run.rngState 或 run.rebirths 兜底，保证同局面可复现、不崩。 */
  function applyStoryRebirth(run) {
    if (!run || typeof run !== 'object') return { ok: false, roll: 1, text: '无有效存档，无法剧情重生。' };
    var ck = canStoryRebirth(run);
    if (!ck.ok) return { ok: false, roll: 1, text: '剧情重生不可用：' + ck.reason };
    /* M4：主线卷末的剧情重生按「预留一次」处理，必定成功进入第二时线；
     * 失败概率、空窍压力曲线留待 M5 调优（当前不引入随机失败，避免主线卡死与测试抖动）。 */
    var chance = 1;
    var seed = (typeof run.seed === 'number' && isFinite(run.seed)) ? run.seed :
               (typeof run.rngState === 'number' && isFinite(run.rngState)) ? run.rngState : 1;
    var s = (seed | 0) ^ 0x9E3779B9;
    s = Math.imul(s ^ (s >>> 16), 0x45d9f3b);
    s = Math.imul(s ^ (s >>> 16), 0x45d9f3b);
    s = (s ^ (s >>> 16)) >>> 0;
    var roll = s / 4294967296;
    if (roll > chance) {
      return { ok: false, roll: roll, text: '春秋蝉力有未逮，光阴于灾变之瞬倒卷不及……（判定未过，请再试一次或接受此局）' };
    }
    run.storyRebirths = num(run.storyRebirths) + 1;
    run.flags = run.flags || {};
    run.flags.secondTimeline = true;
    run.flags.storyRebirthDone = true;
    run.knowledge = run.knowledge || {};
    return { ok: true, roll: roll, text: '灾变之瞬，春秋蝉再振双翅——意识溯回灾变之前，前尘记忆与前世情报尽数保留，此即第二时线。' };
  }

  /* ---------- 前世情报 ---------- */
  var INTEL = [
    { id: 'liquor_clue', key: 'liquor_clue', label: '酒虫线索', desc: '前世追查所得：酒虫藏于古月山寨深处的酒坛之下——循此线索可先人一步。',
      cond: { knowledge: 'liquor_clue' }, effects: [{ type: 'flag', key: 'intel_liquor' }] },
    { id: 'jiaosan_grudge', key: 'jiaosan_grudge', label: '角三旧怨', desc: '前世被角三组刁难的记忆犹在——你知道他们会在哪一步发难，可提前反制或借势。',
      cond: { knowledge: 'jiaosan_grudge' }, effects: [{ type: 'flag', key: 'intel_jiaosan' }] },
    { id: 'bai_bloodlake', key: 'bai_bloodlake', label: '白凝冰·血湖秘辛', desc: '前世目睹白凝冰自爆灾变——知其来历与血湖之秘，交涉时可先声夺人。',
      cond: { knowledge: 'bai_bloodlake' }, effects: [{ type: 'flag', key: 'intel_bai' }] },
    { id: 'blood_truth', key: 'blood_truth', label: '血湖真相', desc: '血湖墓地与古月一代的真相——你知道传承所在，也知危险几何。',
      cond: { knowledge: 'blood_truth' }, effects: [{ type: 'flag', key: 'intel_blood' }] },
    { id: 'crane_secret', key: 'crane_secret', label: '天鹤上人秘闻', desc: '天鹤上人与五转混战的前世见闻——夺蛊避险，先机在握。',
      cond: { knowledge: 'crane_secret' }, effects: [{ type: 'flag', key: 'intel_crane' }] }
  ];
  function hasIntel(run, key) {
    if (!run || key == null) return false;
    var k = run.knowledge;
    if (Array.isArray(k)) return k.indexOf(key) >= 0;
    if (k && typeof k === 'object') return truthy(k[key]);
    return false;
  }
  /* 根据 run.knowledge 返回情报选项数组 [{id,label,desc,cond,effects}]；无情报或旧档缺字段返回 [] */
  function intelOptions(run) {
    var out = [];
    if (!run) return out;
    var ks = listOf(run);
    for (var i = 0; i < INTEL.length; i++) {
      var it = INTEL[i];
      if (hasIntel(run, it.key) || ks.indexOf(it.key) >= 0) {
        out.push({
          id: it.id, key: it.key, label: it.label, desc: it.desc,
          cond: { knowledge: it.key }, effects: it.effects.slice()
        });
      }
    }
    return out;
  }

  /* ---------- 结算入档 ---------- */
  function archiveEntry(run, ending) {
    ending = ending || {};
    var list = listOf(run);
    var apt = (run && run.player && run.player.aptitude) || (run && run.aptitude) || (ending && ending.aptitude) || null;
    var aptName = '未开窍', aptKey = '';
    if (apt) {
      if (typeof apt === 'string') { aptName = apt; aptKey = apt; }
      else { aptName = apt.name || apt.key || '未开窍'; aptKey = apt.key || ''; }
    }
    var act = 0;
    if (run) {
      if (typeof run.actId === 'number') act = run.actId;
      else if (run.flags && typeof run.flags.act === 'number') act = run.flags.act;
      else if (run.act5Done || (run.flags && run.flags.act5Done)) act = 5;
      else if (run.act4Done || (run.flags && run.flags.act4Done)) act = 4;
      else if (run.act3Done || (run.flags && run.flags.act3Done)) act = 3;
      else if (run.act2Done || (run.flags && run.flags.act2Done)) act = 2;
      else if (run.act1Done || (run.flags && run.flags.act1Done)) act = 1;
      else act = 1;
    }
    return {
      aptitude: aptName,
      aptitudeKey: aptKey,
      ending: ending.id || '',
      name: ending.name || '',
      type: ending.type || '',
      mode: (run && run.mode) || '',
      hero: (run && run.hero) || 'fangyuan',
      act: act,
      knowledge: list.slice(),
      rebirths: num(run && run.rebirths),
      storyRebirths: num(run && run.storyRebirths),
      time: Date.now()
    };
  }

  /* finalize(run, G) -> { ok, ending, archiveEntry, duplicate? }
   * 设置 run.ended=true、run.ending=ending，并调用 FY2.Save.addArchive 写入档案（去重：run.ended 已 true 则不再写）。 */
  function finalize(run, G) {
    if (!run || typeof run !== 'object') {
      var e0 = makeEnding(byId(FAIL_FALLBACK), '无有效存档。', 'fallback');
      return { ok: false, ending: e0, archiveEntry: null };
    }
    var wasEnded = run.ended === true;
    /* 已结算：不再判定、不再写档案 */
    if (wasEnded && run.ending && typeof run.ending === 'object' && run.ending.id) {
      return { ok: false, duplicate: true, ending: run.ending, archiveEntry: null };
    }
    var ending;
    if (run.ending && typeof run.ending === 'object' && run.ending.id) ending = run.ending;
    else if (typeof run.ending === 'string' && byId(run.ending)) ending = makeEnding(byId(run.ending), '沿用已定结局。', 'existing');
    else ending = resolve(run, G);
    run.ended = true;
    run.ending = ending;
    /* 归档失败也不改结局（旧档/无 Save 环境安全降级） */
    var entry = null;
    try {
      entry = archiveEntry(run, ending);
      if (FY2 && FY2.Save && typeof FY2.Save.addArchive === 'function') {
        FY2.Save.addArchive(entry);
      }
    } catch (e) { /* 忽略归档异常，保证结算流程不被破坏 */ }
    return { ok: true, ending: ending, archiveEntry: entry };
  }

  FY2.Endings = {
    resolve: resolve,
    canStoryRebirth: canStoryRebirth,
    applyStoryRebirth: applyStoryRebirth,
    intelOptions: intelOptions,
    hasIntel: hasIntel,
    finalize: finalize,
    /* 供引擎/UI 查询的辅助导出（只读） */
    ids: Object.keys(KNOWN),
    get: function (id) { return byId(id); },
    all: function () { return configs().slice(); },
    evaluate: function (cfg, run, G) { return missingConds(cfg, run, G).length === 0; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
