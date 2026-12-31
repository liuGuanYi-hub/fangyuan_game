/* 蛊真人：春秋重来 2.0 — 战斗构筑系统（M2）
 * 四槽装备、背包、合炼配方、真元消耗与效果统一入口。
 * 不依赖 DOM，可在 Node 下自测。
 */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};
  var U = FY2.util;

  function hasKill(id) {
    var ks = FY2.KILLS || [];
    for (var i = 0; i < ks.length; i++) if (ks[i].id === id) return true;
    return false;
  }
  function getKill(id) {
    var ks = FY2.KILLS || [];
    for (var i = 0; i < ks.length; i++) if (ks[i].id === id) return ks[i];
    return null;
  }

  var Build = FY2.Build = {
    SLOTS: 4,

    /* 确保玩家数据结构存在（兼容旧存档） */
    ensure: function (p) {
      if (!p.bag) {
        p.bag = {};
        // 仅首次迁移：旧存档只有 gu 没有 bag，从这里初始化背包
        Object.keys(p.gu || {}).forEach(function (id) { if (p.gu[id] > 0) p.bag[id] = p.gu[id]; });
      }
      if (!Array.isArray(p.equipped)) {
        p.equipped = [];
        var ids = Object.keys(p.bag);
        for (var i = 0; i < ids.length && p.equipped.length < this.SLOTS; i++) p.equipped.push(ids[i]);
      }
      // p.gu 作为 p.bag 的只读镜像：合炼/卸下后不得从旧镜像复活已消耗蛊虫
      p.gu = {};
      Object.keys(p.bag).forEach(function (id) { if (p.bag[id] > 0) p.gu[id] = p.bag[id]; });
      if (!p.equipped.every(function (id) { return p.bag[id] > 0; })) {
        p.equipped = p.equipped.filter(function (id) { return p.bag[id] > 0; });
      }
      // 旧存档迁移：从当前数值反推基础属性，避免 refresh 重复叠加
      if (p.baseMaxHp === undefined) {
        var lv = Math.max(0, (p.level || 1) - 1);
        var boarLv = p.bag.boar || 0, lotusLv = p.bag.lotus || 0, liquorLv = p.bag.liquor || 0, bloodLv = p.bag.bloodskull || 0;
        p.baseMaxHp = Math.max(1, (p.maxHp || 120) - lv * 16 - boarLv * 16 - bloodLv * 12);
        p.baseMaxEssence = Math.max(1, (p.maxEssence || 100) - lv * 10 - lotusLv * 18 - liquorLv * 10);
        p.baseEssenceRegen = Math.max(1, (p.essenceRegen || 8) - lotusLv * 3 - liquorLv * 2);
        p.baseSpeed = Math.max(60, (p.speed || 248) - boarLv * 14);
        p.baseDmgMult = p.dmgMult || 1;
      }
      if (p.baseMoonDmgBonus === undefined) p.baseMoonDmgBonus = 0;
      if (!p.cd) p.cd = {};
      if (!p.crafted) p.crafted = {};
      if (!p.kills) p.kills = [];            // 已解锁的杀招 id
      if (!Array.isArray(p.killEquipped)) p.killEquipped = []; // 已装备的杀招 id（最多 2）
      if (p.damageReduce === undefined) p.damageReduce = 0;
      if (p.costMult === undefined) p.costMult = 1;
      if (p.moonDmgBonus === undefined) p.moonDmgBonus = 0;
      // 清理已失效的杀招（避免旧档引用不存在/重复）
      p.kills = p.kills.filter(function (id, i, arr) { return id && arr.indexOf(id) === i && hasKill(id); });
      p.killEquipped = p.killEquipped.filter(function (id, i, arr) { return id && arr.indexOf(id) === i && p.kills.indexOf(id) >= 0; });
      if (p.killEquipped.length > 2) p.killEquipped.length = 2;
      // 根据已装备杀招刷新占用蛊虫（供 level() 判断沉默）
      var consumed = [];
      p.killEquipped.forEach(function (kid) {
        var k = getKill(kid);
        if (!k) return;
        if (consumed.indexOf(k.main) < 0) consumed.push(k.main);
        if (consumed.indexOf(k.off) < 0) consumed.push(k.off);
      });
      p.consumedGu = consumed;
    },

    /* 给玩家一只蛊：若槽位未满且不在装备中则自动装备 */
    give: function (p, id, lv) {
      this.ensure(p);
      lv = lv || 1;
      p.bag[id] = (p.bag[id] || 0) + lv;
      p.gu[id] = p.bag[id];
      if (p.equipped.indexOf(id) < 0 && p.equipped.length < this.SLOTS) p.equipped.push(id);
      this.refresh(p);
    },

    /* 升级（三选一）：只影响背包等级；若已装备同步 */
    upgrade: function (p, id) {
      this.ensure(p);
      p.bag[id] = (p.bag[id] || 0) + 1;
      p.gu[id] = p.bag[id];
      if (p.equipped.indexOf(id) < 0 && p.equipped.length < this.SLOTS) p.equipped.push(id);
      this.refresh(p);
    },

    /* 卸下某蛊：从装备槽移除，等级保留在背包 */
    unequip: function (p, id) {
      this.ensure(p);
      var i = p.equipped.indexOf(id);
      if (i >= 0) p.equipped.splice(i, 1);
      this.refresh(p);
    },

    /* 装备背包中的某蛊：槽满时替换指定槽位（slotIndex 可为空则替换第一个） */
    equip: function (p, id, replaceIndex) {
      this.ensure(p);
      if (!(p.bag[id] > 0)) return { ok: false, reason: '背包中没有这只蛊' };
      if (p.equipped.indexOf(id) >= 0) return { ok: true, replaced: null };
      if (p.equipped.length < this.SLOTS) {
        p.equipped.push(id);
        this.refresh(p);
        return { ok: true, replaced: null };
      }
      var idx = (replaceIndex === undefined || replaceIndex === null || replaceIndex < 0 || replaceIndex >= p.equipped.length) ? 0 : replaceIndex;
      var old = p.equipped[idx];
      p.equipped[idx] = id;
      this.refresh(p);
      return { ok: true, replaced: old };
    },

    /* 装备效果查询：只有已装备且未被杀招占用的蛊才生效 */
    has: function (p, id) { return this.ensure(p), p.equipped.indexOf(id) >= 0 && (p.bag[id] || 0) > 0 && !this.suppressed(p, id); },
    level: function (p, id) { return this.has(p, id) ? (p.bag[id] || 0) : 0; },

    /* 根据当前装备计算派生属性（护盾/回复等在进房或更换装备时刷新） */
    computeStats: function (p) {
      this.ensure(p);
      var st = {
        maxHp: p.baseMaxHp || 120,
        maxEssence: p.baseMaxEssence || 100,
        essenceRegen: p.baseEssenceRegen || 8,
        speed: p.baseSpeed || 248,
        dmgMult: p.baseDmgMult || 1,
        damageReduce: 0,
        costMult: 1,
        moonDmgBonus: p.baseMoonDmgBonus || 0,
        pickupRange: 1,
        xpMult: 1,
        controlledBonus: 0,
        regenHp: 0,
        regenInterval: 0,
        dashRadiusBonus: 0,
        dashDmgBonus: 0
      };
      // 等级成长（每级 +16 气血 +10 真元，与旧逻辑一致）
      var levelBonus = Math.max(0, (p.level || 1) - 1);
      st.maxHp += levelBonus * 16;
      st.maxEssence += levelBonus * 10;

      var self = this;
      // 先根据已装备杀招计算被占用的蛊虫（原蛊效果被替换）
      var consumed = [];
      (p.killEquipped || []).forEach(function (kid) {
        var k = getKill(kid);
        if (!k) return;
        if (consumed.indexOf(k.main) < 0) consumed.push(k.main);
        if (consumed.indexOf(k.off) < 0) consumed.push(k.off);
      });
      p.equipped.forEach(function (id) {
        if (consumed.indexOf(id) >= 0) return; // 被杀招占用：原蛊效果不再触发
        var lv = p.bag[id] || 0;
        if (!lv) return;
        if (id === 'boar') { st.maxHp += lv * 16; st.speed += lv * 14; }
        else if (id === 'jade_skin') { st.damageReduce = Math.min(0.5, st.damageReduce + lv * 0.04); }
        else if (id === 'lotus') { st.maxEssence += lv * 18; st.essenceRegen += lv * 3; }
        else if (id === 'liquor') { st.maxEssence += lv * 10; st.essenceRegen += lv * 2; st.costMult *= (1 - Math.min(0.5, lv * 0.05)); }
        else if (id === 'siwei_liquor') { st.maxEssence += 30 + lv * 6; st.essenceRegen += 8 + lv * 3; st.costMult *= 0.75; }
        else if (id === 'baiyu') { st.damageReduce = Math.min(0.6, st.damageReduce + 0.15 + lv * 0.02); }
        else if (id === 'bloodskull') { st.maxHp += lv * 12; }
        else if (id === 'xiaoguang') { st.moonDmgBonus += lv * 0.12; }
        else if (id === 'heishi') { st.maxHp += 15 + lv * 5; st.dashRadiusBonus += lv * 10; st.dashDmgBonus += lv * 4; }
        else if (id === 'yanjia') { st.dashDmgBonus += 0; /* 护盾由 game.js 处理 */ }
        else if (id === 'huixin') { st.controlledBonus += lv * 0.08; }
        else if (id === 'shengxi') { st.regenHp += 2 + lv; st.regenInterval = Math.max(4, 10 - lv * 0.8); }
        else if (id === 'juling') { st.pickupRange += lv * 0.2; st.xpMult += lv * 0.05; }
      });
      if (p.backlashPenalty) st.maxHp = Math.max(20, Math.round(st.maxHp * 0.85));
      st.costMult = Math.max(0.35, st.costMult);
      // 昭示：已装备蛊虫提供攻击加成（白豕力道 +3%/级）
      var boarOn = p.equipped.indexOf('boar') >= 0 ? (p.bag.boar || 0) : 0;
      if (boarOn > 0) st.dmgMult *= 1 + boarOn * 0.03;
      // 杀招占槽：记录被替换的蛊虫
      st._consumed = consumed;
      return st;
    },

    /* 把计算出的属性写回玩家（保留当前气血/真元比例） */
    refresh: function (p) {
      var st = this.computeStats(p);
      var hpRatio = p.maxHp > 0 ? p.hp / p.maxHp : 1;
      var esRatio = p.maxEssence > 0 ? p.essence / p.maxEssence : 1;
      p.maxHp = Math.round(st.maxHp);
      p.maxEssence = Math.round(st.maxEssence);
      p.essenceRegen = st.essenceRegen;
      p.speed = st.speed;
      p.dmgMult = st.dmgMult;
      p.damageReduce = st.damageReduce;
      p.costMult = st.costMult;
      p.moonDmgBonus = st.moonDmgBonus;
      p.pickupRange = st.pickupRange;
      p.xpMult = st.xpMult;
      p.controlledBonus = st.controlledBonus;
      p.regenHp = st.regenHp;
      p.regenInterval = st.regenInterval;
      p.dashRadiusBonus = st.dashRadiusBonus;
      p.dashDmgBonus = st.dashDmgBonus;
      p.consumedGu = st._consumed || [];
      p.hp = U.clamp(Math.round(p.maxHp * hpRatio), 1, p.maxHp);
      p.essence = U.clamp(esRatio * p.maxEssence, 0, p.maxEssence);
      p.rankName = this.rankName(p.rank);
    },

    /* 境界名：rank 1..15（一转初阶 → 五转尊者）；15 以上固定五转尊者 */
    rankName: function (rank) {
      var r = Math.max(1, Math.min(15, Number(rank) || 1));
      if (r >= 15) return '五转尊者';
      var tiers = ['一', '二', '三', '四'];
      var stages = ['初阶', '中阶', '高阶', '巅峰'];
      var tier = Math.floor((r - 1) / 4);
      var stage = (r - 1) % 4;
      return tiers[tier] + '转' + stages[stage];
    },

    /* ---------- 原创杀招 ---------- */
    getKill: function (id) { return getKill(id); },

    /* 是否已被装备的杀招占用（占用后原蛊不再触发） */
    suppressed: function (p, id) {
      this.ensure(p);
      return (p.consumedGu || []).indexOf(id) >= 0;
    },

    /* 杀招是否可解锁：主蛊 Lv5 + 辅蛊 Lv3 + 元石/蛊材 */
    canUnlockKill: function (p, kill) {
      this.ensure(p);
      if (p.kills.indexOf(kill.id) >= 0) return false;
      if ((p.bag[kill.main] || 0) < 5) return false;
      if ((p.bag[kill.off] || 0) < 3) return false;
      if ((p.stones || 0) < kill.stones) return false;
      if ((p.materials || 0) < kill.materials) return false;
      return true;
    },

    /* 解锁杀招：消耗元石与蛊材（不消耗蛊虫本身，蛊虫仍可在双槽中保留） */
    unlockKill: function (p, killId) {
      this.ensure(p);
      var k = getKill(killId);
      if (!k) return { ok: false, reason: '未知杀招' };
      if (p.kills.indexOf(killId) >= 0) return { ok: false, reason: '该杀招已解锁' };
      if (!this.canUnlockKill(p, k)) {
        var miss = [];
        if ((p.bag[k.main] || 0) < 5) miss.push((FY2.GU_DEFS[k.main] || {}).name + ' Lv.5');
        if ((p.bag[k.off] || 0) < 3) miss.push((FY2.GU_DEFS[k.off] || {}).name + ' Lv.3');
        if ((p.stones || 0) < k.stones) miss.push('元石 ' + k.stones);
        if ((p.materials || 0) < k.materials) miss.push('蛊材 ' + k.materials);
        return { ok: false, reason: '条件不足：' + miss.join('、') };
      }
      p.stones -= k.stones;
      p.materials -= k.materials;
      p.kills.push(killId);
      this.refresh(p);
      return { ok: true, kill: k };
    },

    /* 装备/卸下杀招：最多同时装备 2 个 */
    toggleKill: function (p, killId) {
      this.ensure(p);
      var k = getKill(killId);
      if (!k) return { ok: false, reason: '未知杀招' };
      if (p.kills.indexOf(killId) < 0) return { ok: false, reason: '尚未解锁该杀招' };
      var i = p.killEquipped.indexOf(killId);
      if (i >= 0) {
        p.killEquipped.splice(i, 1);
        this.refresh(p);
        return { ok: true, equipped: false };
      }
      if (p.killEquipped.length >= 2) return { ok: false, reason: '最多同时装备 2 个杀招' };
      p.killEquipped.push(killId);
      this.refresh(p);
      return { ok: true, equipped: true };
    },

    /* 配方是否满足 */
    canCraft: function (p, recipe) {
      this.ensure(p);
      for (var id in recipe.needs) {
        if (!recipe.needs.hasOwnProperty(id)) continue;
        if (!((p.bag[id] || 0) >= recipe.needs[id])) return false;
      }
      if ((p.stones || 0) < (recipe.stones || 0)) return false;
      if ((p.materials || 0) < (recipe.materials || 0)) return false;
      return true;
    },

    /* 未满足的条件列表（用于 UI 提示） */
    missing: function (p, recipe) {
      this.ensure(p);
      var out = [];
      for (var id in recipe.needs) {
        if (!recipe.needs.hasOwnProperty(id)) continue;
        var cur = p.bag[id] || 0;
        if (cur < recipe.needs[id]) {
          var def = FY2.GU_DEFS[id] || { name: id };
          out.push(def.name + ' Lv.' + cur + '/' + recipe.needs[id]);
        }
      }
      if ((p.stones || 0) < (recipe.stones || 0)) out.push('元石 ' + (p.stones || 0) + '/' + recipe.stones);
      if ((p.materials || 0) < (recipe.materials || 0)) out.push('蛊材 ' + (p.materials || 0) + '/' + recipe.materials);
      return out;
    },

    /* 执行合炼：消耗材料，产出二转/三转蛊（占一槽），若槽满则自动卸下第一个材料蛊以腾位 */
    craft: function (p, recipeId) {
      this.ensure(p);
      var recipe = null;
      for (var i = 0; i < FY2.RECIPES.length; i++) if (FY2.RECIPES[i].id === recipeId) recipe = FY2.RECIPES[i];
      if (!recipe) return { ok: false, reason: '未知配方' };
      if (p.crafted && p.crafted[recipeId]) return { ok: false, reason: '该蛊已合炼过' };
      if (!this.canCraft(p, recipe)) return { ok: false, reason: '材料不足：' + this.missing(p, recipe).join('、') };

      // 消耗材料蛊
      for (var id in recipe.needs) {
        if (!recipe.needs.hasOwnProperty(id)) continue;
        p.bag[id] -= recipe.needs[id];
        if (p.bag[id] <= 0) {
          delete p.bag[id];
          var ei = p.equipped.indexOf(id);
          if (ei >= 0) p.equipped.splice(ei, 1);
        }
      }
      p.stones -= recipe.stones || 0;
      p.materials -= recipe.materials || 0;
      // 产出新蛊（自动装备；槽满时替换第一个槽）
      p.bag[recipe.result] = 1;
      if (p.equipped.indexOf(recipe.result) < 0) {
        if (p.equipped.length >= this.SLOTS) p.equipped[0] = recipe.result;
        else p.equipped.push(recipe.result);
      }
      if (!p.crafted) p.crafted = {};
      p.crafted[recipeId] = true;
      // 材料蛊消耗后同步镜像（避免旧 gu 镜像把已消耗蛊虫复活）
      p.gu = {};
      Object.keys(p.bag).forEach(function (gid) { if (p.bag[gid] > 0) p.gu[gid] = p.bag[gid]; });
      this.refresh(p);
      return { ok: true, recipe: recipe };
    },

    /* 供 UI 展示：当前装备与背包摘要 */
    summary: function (p) {
      this.ensure(p);
      return {
        equipped: p.equipped.map(function (id) { return { id: id, lv: p.bag[id] || 0, def: FY2.GU_DEFS[id] }; }),
        bag: Object.keys(p.bag).filter(function (id) { return p.bag[id] > 0; }).map(function (id) { return { id: id, lv: p.bag[id], def: FY2.GU_DEFS[id] }; })
      };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
