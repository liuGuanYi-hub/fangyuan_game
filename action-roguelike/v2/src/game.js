/* 蛊真人：春秋重来 2.0 — 战斗与房间逻辑（不依赖 DOM，可在 Node 下做逻辑自测） */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};
  var U = FY2.util;

  var G = FY2.Game = {
    run: null,
    mode: 'title', // title | playing | dialogue | choice | refine | paused | dead | reborn | ended
    room: null,
    entities: null,
    keys: {},
    input: { aimX: 0, aimY: 0, aimActive: false, touchMoveX: 0, touchMoveY: 0, touchActive: false },
    listeners: {},
    time: 0,

    on: function (evt, fn) {
      (this.listeners[evt] = this.listeners[evt] || []).push(fn);
    },
    emit: function (evt, data) {
      var ls = this.listeners[evt];
      if (!ls) return;
      for (var i = 0; i < ls.length; i++) {
        try { ls[i](data); } catch (e) { if (root.console) root.console.error(e); }
      }
    },

    /* ---------- 局与开局 ---------- */
    newRun: function (mode) {
      mode = mode || 'origin';
      var run = {
        seed: ((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 0x7fffffff)) || 1,
        rngState: 0,
        mode: mode,
        roomId: 'rebirth',
        visited: [],
        flags: {},
        knowledge: {},
        rebirths: 0,
        backlash: 0,
        checkpoint: null,
        player: {
          x: 0, y: 0, r: 17, vx: 0, vy: 0, facing: 0, invuln: 0,
          dashCd: 0, dashTimer: 0, dashDirX: 1, dashDirY: 0, dashMaxCd: 1.8,
          moonCd: 0, cicadaCharge: 0,
          aptitude: null,
          aptitudeRatio: 0,
          rank: 1,
          rankName: '一转初阶',
          level: 1,
          xp: 0,
          xpNext: 70,
          hp: 120, maxHp: 120,
          essence: 100, maxEssence: 100,
          essenceRegen: 8,
          speed: 248,
          stones: 20,
          materials: 0,
          dmgMult: 1,
          shield: 0, shieldTimer: 0,
          gu: {},
          slots: 4
        },
        cleared: {},
        ended: false,
        ending: null,
        act1Done: false
      };
      run.rngState = (run.seed ^ 0x9E3779B9) | 0;
      this.run = run;
      return run;
    },

    rollAptitude: function () {
      var run = this.run;
      if (run.mode === 'origin') {
        return { key: 'bing', name: '丙等', ratio: 44 };
      }
      var r = U.nextRand(run);
      if (r < 0.01) return { key: 'jue', name: '十绝体', ratio: 100 };
      if (r < 0.10) return { key: 'jia', name: '甲等', ratio: 80 + Math.floor(U.nextRand(run) * 20) };
      if (r < 0.35) return { key: 'yi', name: '乙等', ratio: 60 + Math.floor(U.nextRand(run) * 20) };
      if (r < 0.80) return { key: 'bing', name: '丙等', ratio: 40 + Math.floor(U.nextRand(run) * 20) };
      return { key: 'ding', name: '丁等', ratio: 20 + Math.floor(U.nextRand(run) * 20) };
    },

    applyAptitude: function () {
      var run = this.run;
      if (run.player.aptitude) return run.player.aptitude;
      var ap = this.rollAptitude();
      run.player.aptitude = ap;
      run.player.aptitudeRatio = ap.ratio;
      run.player.maxEssence = Math.round(200 * ap.ratio / 100);
      run.player.essence = run.player.maxEssence;
      run.player.essenceRegen = 7 + Math.round(ap.ratio * 0.02);
      this.emit('aptitude', ap);
      return ap;
    },

    /* ---------- 存档与检查点 ---------- */
    makeSnapshot: function () {
      var run = this.run;
      var snap = U.clone({
        roomId: run.roomId,
        visited: run.visited,
        flags: run.flags,
        knowledge: run.knowledge,
        rebirths: run.rebirths,
        backlash: run.backlash,
        player: run.player,
        cleared: run.cleared,
        seed: run.seed,
        rngState: run.rngState,
        mode: run.mode,
        ended: run.ended,
        ending: run.ending,
        act1Done: run.act1Done
      });
      return snap;
    },

    saveCheckpoint: function () {
      var run = this.run;
      if (!run || run.ended) return;
      if (!run.player.aptitude) return; // 开窍后才建立检查点
      run.checkpoint = this.makeSnapshot();
      FY2.Save.saveGame({ run: this.makeSnapshot(), checkpoint: this.makeSnapshot(), savedAt: Date.now() });
      this.emit('saved');
    },

    restoreCheckpoint: function () {
      var run = this.run;
      if (!run || !run.checkpoint) return false;
      var cp = U.clone(run.checkpoint);
      // 保留跨时间线的 meta：前世情报、重生次数与反噬
      cp.knowledge = run.knowledge;
      cp.rebirths = run.rebirths;
      cp.backlash = run.backlash;
      cp.mode = run.mode;
      cp.seed = run.seed;
      cp.rngState = run.rngState;
      // 反噬保留：第二次重生后最大气血降低 15%（基于检查点基数计算，避免反复叠加）
      if (cp.backlash >= 2) {
        cp.player.maxHp = Math.max(20, Math.round(cp.player.maxHp * 0.85));
        cp.player.hp = Math.min(cp.player.hp, cp.player.maxHp);
      }
      this.run = cp;
      this.run.checkpoint = run.checkpoint;
      return true;
    },

    loadSaved: function () {
      var saved = FY2.Save.loadGame();
      if (!saved) return false;
      this.run = U.clone(saved.run);
      this.run.checkpoint = U.clone(saved.checkpoint);
      return true;
    },

    /* ---------- 房间生命周期 ---------- */
    roomDef: function (id) {
      return FY2.ACT1.rooms[id];
    },

    enterRoom: function (roomId) {
      var run = this.run;
      if (!run) return;
      var def = this.roomDef(roomId);
      if (!def) return;
      run.roomId = roomId;
      this.room = def;
      this.time = 0;

      // 重置本地战斗状态
      this.entities = {
        enemies: [], projectiles: [], enemyProjectiles: [], orbs: [], particles: [], floatTexts: [],
        portal: { open: false, x: def.portal.x, y: def.portal.y, r: 34, glow: 0 },
        waveIndex: -1,
        spawnQueue: [],
        spawnTimer: 0,
        roomCleared: false,
        clearedRewardGiven: false
      };

      // 首次进入：记录 visited、执行 onEnter
      if (run.visited.indexOf(roomId) < 0) run.visited.push(roomId);
      if (def.onEnter && !run.cleared['enter:' + roomId]) {
        this.applyEffects(def.onEnter);
        run.cleared['enter:' + roomId] = true;
      }

      // 玩家出生点
      var sp = U.clampToMap(def.map, def.spawn.x, def.spawn.y, 17);
      run.player.x = sp[0]; run.player.y = sp[1];
      run.player.vx = 0; run.player.vy = 0;
      run.player.facing = 0; run.player.invuln = 0.6;

      // 已清场房间直接开门（重复进入不重复结算）
      var isCombat = def.type === 'combat' || def.type === 'boss' || def.type === 'elite';
      if (isCombat && run.cleared[roomId]) {
        this.entities.roomCleared = true;
        this.entities.portal.open = true;
      } else if (isCombat) {
        this.entities.portal.open = false;
        this.startNextWave();
      } else {
        this.entities.portal.open = this.checkPortalOpen();
      }

      this.mode = 'playing';
      this.emit('roomEnter', def);

      // 剧情房首次进入自动播放开场对话
      if (def.intro && def.intro.length && !run.cleared['intro:' + roomId]) {
        run.cleared['intro:' + roomId] = true;
        this.startDialogue(def.intro, null);
      }
    },

    checkPortalOpen: function () {
      var def = this.room;
      if (!def) return false;
      if (def.type === 'combat' || def.type === 'boss' || def.type === 'elite') {
        return this.entities.roomCleared;
      }
      var flags = def.portalFlags || [];
      for (var i = 0; i < flags.length; i++) {
        if (!this.run.flags[flags[i]]) return false;
      }
      return true;
    },

    /* ---------- 战斗 ---------- */
    startNextWave: function () {
      var def = this.room;
      var ent = this.entities;
      ent.waveIndex += 1;
      if (!def.waves || ent.waveIndex >= def.waves.length) {
        this.clearRoom();
        return;
      }
      var wave = def.waves[ent.waveIndex];
      ent.spawnQueue = [];
      for (var i = 0; i < wave.length; i++) {
        for (var k = 0; k < wave[i].count; k++) ent.spawnQueue.push(wave[i].type);
      }
      ent.spawnTimer = 0.4;
      this.emit('waveStart', { index: ent.waveIndex, total: def.waves.length });
    },

    spawnEnemy: function (type) {
      var run = this.run, def = FY2.ENEMY_DEFS[type];
      if (!def) return;
      var map = this.room.map;
      var pos = U.pointInMap(map, run, def.radius + 24, run.player.x, run.player.y, 260);
      var hpScale = 1 + 0.05 * Math.max(0, (run.player.rank - 1));
      var hp = Math.round(def.hp * hpScale);
      this.entities.enemies.push({
        type: type, def: def,
        x: pos.x, y: pos.y, vx: 0, vy: 0,
        r: def.radius,
        hp: hp, maxHp: hp,
        speed: def.speed, dmg: def.dmg,
        xp: def.xp, color: def.color,
        hitFlash: 0, slowTimer: 0,
        aiTimer: 1 + U.nextRand(run) * 1.5,
        chargeState: 0, chargeTimer: 0, chargeVx: 0, chargeVy: 0,
        ringTimer: 2 + U.nextRand(run) * 2
      });
    },

    clearRoom: function () {
      var def = this.room, run = this.run, ent = this.entities;
      ent.roomCleared = true;
      ent.portal.open = true;
      if (!run.cleared[def.id]) {
        run.cleared[def.id] = true;
        if (def.reward) {
          if (def.reward.xp) this.addXp(def.reward.xp);
          if (def.reward.stones) run.player.stones += def.reward.stones;
          if (def.reward.materials) run.player.materials += def.reward.materials;
        }
        this.emit('roomCleared', def);
      }
    },

    /* ---------- 玩家动作 ---------- */
    tryDash: function () {
      var p = this.run.player;
      if (this.mode !== 'playing' || p.dashCd > 0) return;
      var dx = 0, dy = 0;
      var k = this.keys;
      if (k['w'] || k['arrowup']) dy -= 1;
      if (k['s'] || k['arrowdown']) dy += 1;
      if (k['a'] || k['arrowleft']) dx -= 1;
      if (k['d'] || k['arrowright']) dx += 1;
      if (this.input.touchActive) { dx += this.input.touchMoveX; dy += this.input.touchMoveY; }
      if (dx === 0 && dy === 0) { dx = Math.cos(p.facing); dy = Math.sin(p.facing); }
      var len = Math.hypot(dx, dy) || 1;
      p.dashDirX = dx / len; p.dashDirY = dy / len;
      p.dashTimer = 0.19; p.dashCd = p.dashMaxCd || 1.8;
      p.invuln = Math.max(p.invuln || 0, 0.28);
      FY2.Audio.dash();
      var boarLv = p.gu.boar || 0;
      if (boarLv > 0) {
        var rad = 85 + boarLv * 22;
        var dmg = (16 + boarLv * 12) * p.dmgMult;
        var enemies = this.entities.enemies;
        for (var i = enemies.length - 1; i >= 0; i--) {
          var e = enemies[i];
          if (U.dist(e.x, e.y, p.x, p.y) < rad + e.r) {
            this.damageEnemy(e, dmg);
            var d = U.dist(e.x, e.y, p.x, p.y) || 1;
            e.x += (e.x - p.x) / d * 38;
            e.y += (e.y - p.y) / d * 38;
          }
        }
      }
    },

    tryCicada: function () {
      var p = this.run.player, run = this.run;
      if (this.mode !== 'playing') return;
      if ((p.cicadaCharge || 0) < 100) return;
      if (run.rebirths >= 2) { this.emit('toast', '光阴反噬过重，无法再次重生'); return; }
      run.rebirths += 1;
      run.backlash += 1;
      FY2.Audio.cicada();
      this.emit('rebirth', { count: run.rebirths });
      this.mode = 'reborn';
      // 回退到最近检查点
      if (this.restoreCheckpoint()) {
        this.enterRoom(this.run.roomId);
      } else {
        this.mode = 'playing';
      }
      this.saveCheckpoint();
    },

    damageEnemy: function (e, dmg) {
      e.hp -= dmg;
      e.hitFlash = 0.1;
      this.entities.floatTexts.push({ x: e.x, y: e.y - e.r - 6, text: String(Math.round(dmg)), life: 0.7, color: '#9effea' });
      FY2.Audio.hit();
      if (e.hp <= 0) this.killEnemy(e);
    },

    killEnemy: function (e) {
      var arr = this.entities.enemies;
      var idx = arr.indexOf(e);
      if (idx < 0) return;
      arr.splice(idx, 1);
      var p = this.run.player;
      p.cicadaCharge = Math.min(100, (p.cicadaCharge || 0) + (e.type === 'boss_wolf' ? 35 : e.type === 'elite_wolf' ? 8 : 2));
      if (p.gu.bloodskull) {
        var heal = 1 + Math.floor(p.gu.bloodskull * 0.8);
        p.hp = Math.min(p.maxHp, p.hp + heal);
      }
      for (var i = 0; i < (e.type === 'boss_wolf' ? 6 : 1); i++) {
        this.entities.orbs.push({ x: e.x + (U.nextRand(this.run) - 0.5) * 20, y: e.y + (U.nextRand(this.run) - 0.5) * 20, xp: Math.ceil(e.xp / (e.type === 'boss_wolf' ? 6 : 1)) });
      }
      this.entities.particles.push({ x: e.x, y: e.y, r: 20, life: 0.4, color: e.color });
      this.emit('enemyKilled', e);
    },

    damagePlayer: function (dmg) {
      var p = this.run.player;
      if (this.mode !== 'playing' || p.invuln > 0) return;
      var reduce = 1 - Math.min(0.5, (p.gu.jade_skin || 0) * 0.04);
      dmg = dmg * reduce;
      if (p.shield > 0) {
        var absorbed = Math.min(p.shield, dmg);
        p.shield -= absorbed; dmg -= absorbed;
      }
      if (dmg > 0) p.hp -= dmg;
      p.invuln = 0.65;
      FY2.Audio.hurt();
      if (p.hp <= 0) {
        if ((p.cicadaCharge || 0) >= 100 && this.run.rebirths < 2) {
          this.tryCicada();
        } else {
          p.hp = 0;
          this.mode = 'dead';
          this.emit('playerDead');
        }
      }
    },

    addXp: function (amt) {
      var p = this.run.player;
      p.xp += amt;
      while (p.xp >= p.xpNext) {
        p.xp -= p.xpNext;
        p.level += 1;
        p.xpNext = Math.floor(p.xpNext * 1.32 + 28);
        if (p.level % 2 === 1) {
          p.rank += 1;
          p.maxEssence += 20;
          p.essence = p.maxEssence;
          p.maxHp += 16;
          p.hp = Math.min(p.maxHp, p.hp + 26);
        }
        FY2.Audio.levelUp();
        this.openRefine('境界精进 · Lv.' + p.level);
        break; // 一次只处理一个升级，避免弹窗覆盖
      }
    },

    openRefine: function (subtitle) {
      if (this.mode !== 'playing') return;
      var p = this.run.player;
      var picks = [];
      var pool = FY2.GU_POOL.slice();
      var run = this.run;
      U.shuffle(run, pool);
      for (var i = 0; i < pool.length && picks.length < 3; i++) {
        var id = pool[i], def = FY2.GU_DEFS[id];
        if (!def) continue;
        var cur = p.gu[id] || 0;
        if (cur < def.maxLv) picks.push({ id: id, cur: cur });
      }
      // 兜底：全部满级时给元石/治疗，绝不空白
      if (picks.length === 0) picks.push({ id: '_fallback_stones', cur: 0 });
      if (picks.length === 1) picks.push({ id: '_fallback_heal', cur: 0 });
      if (picks.length === 2) picks.push({ id: '_fallback_stones', cur: 0 });
      this.refinePicks = picks;
      this.refineSubtitle = subtitle || '择一蛊虫炼化';
      this.mode = 'refine';
      this.emit('refineOpen', { picks: picks, subtitle: this.refineSubtitle });
    },

    applyUpgrade: function (id) {
      var p = this.run.player;
      if (id === '_fallback_stones') { p.stones += 12; }
      else if (id === '_fallback_heal') { p.hp = Math.min(p.maxHp, p.hp + 35); }
      else {
        p.gu[id] = (p.gu[id] || 0) + 1;
        if (id === 'liquor') { p.essenceRegen += 2; p.maxEssence += 10; }
        if (id === 'boar') { p.maxHp += 16; p.hp += 16; p.speed += 14; }
        if (id === 'lotus') { p.maxEssence += 18; p.essenceRegen += 3; }
        if (id === 'bloodskull') { p.maxHp += 12; p.hp = Math.min(p.maxHp, p.hp + 12); }
      }
      FY2.Audio.pickup();
      this.mode = 'playing';
      p.invuln = Math.max(p.invuln || 0, 0.8);
      this.emit('upgraded', id);
      // 若还有溢出经验，继续弹出下一次炼蛊
      if (p.xp >= p.xpNext) this.addXp(0);
    },

    /* ---------- 剧情/效果 ---------- */
    startDialogue: function (lines, onDone) {
      this.dialogue = { lines: lines, index: 0, onDone: onDone };
      this.mode = 'dialogue';
      this.emit('dialogueOpen', this.dialogue);
    },
    advanceDialogue: function () {
      if (this.mode !== 'dialogue' || !this.dialogue) return;
      this.dialogue.index += 1;
      if (this.dialogue.index >= this.dialogue.lines.length) {
        var cb = this.dialogue.onDone;
        this.dialogue = null;
        this.mode = 'playing';
        this.emit('dialogueClose');
        if (cb) cb();
      } else {
        this.emit('dialogueOpen', this.dialogue);
      }
    },

    applyEffects: function (effects) {
      var run = this.run, p = run.player;
      for (var i = 0; i < effects.length; i++) {
        var ef = effects[i];
        if (ef.type === 'flag') run.flags[ef.key] = ef.value;
        else if (ef.type === 'knowledge') run.knowledge[ef.key] = true;
        else if (ef.type === 'stones') p.stones = Math.max(0, p.stones + ef.amount);
        else if (ef.type === 'materials') p.materials = Math.max(0, p.materials + ef.amount);
        else if (ef.type === 'gu') { p.gu[ef.id] = (p.gu[ef.id] || 0) + 1; }
        else if (ef.type === 'heal') p.hp = Math.min(p.maxHp, p.hp + ef.amount);
        else if (ef.type === 'essence') p.essence = Math.min(p.maxEssence, p.essence + ef.amount);
        else if (ef.type === 'xp') this.addXp(ef.amount);
      }
      if (this.entities) this.entities.portal.open = this.checkPortalOpen();
    },

    condOk: function (cond) {
      if (!cond) return true;
      var p = this.run.player;
      if (cond.stonesAtLeast !== undefined && p.stones < cond.stonesAtLeast) return false;
      if (cond.flag && !this.run.flags[cond.flag]) return false;
      return true;
    },

    choose: function (choice) {
      if (choice.cond && !this.condOk(choice.cond)) return;
      if (choice.once && this.run.cleared['choice:' + choice.id]) return;
      this.applyEffects(choice.effects || []);
      if (choice.once) this.run.cleared['choice:' + choice.id] = true;
      this.emit('choiceMade', choice);
    },

    /* ---------- 交互 ---------- */
    interact: function () {
      var run = this.run, p = run.player, def = this.room;
      if (!def || this.mode !== 'playing') return;
      // 传送门
      if (this.entities.portal.open && U.dist(p.x, p.y, this.entities.portal.x, this.entities.portal.y) < 70) {
        var exit = this.pickExit(def);
        if (exit) {
          if (exit.to === run.roomId) { this.emit('toast', '第一幕已完成，敬请期待后续'); return; }
          this.saveCheckpoint();
          FY2.Audio.portal();
          this.emit('portal');
          this.enterRoom(exit.to);
          this.saveCheckpoint();
        }
        return;
      }
      // NPC
      var npcs = def.npcs || [];
      for (var i = 0; i < npcs.length; i++) {
        var n = npcs[i];
        if (U.dist(p.x, p.y, n.x, n.y) < 70) {
          if (n.kind === 'kaiqiao') {
            var ap = this.applyAptitude();
            run.cleared['kaiqiao'] = true;
            run.flags['kaiqiaoDone'] = true;
            this.entities.portal.open = this.checkPortalOpen();
            this.saveCheckpoint();
            this.emit('kaiqiao', ap);
            return;
          }
          var lines = (n.lines || []).slice();
          var choices = (n.choices || []).filter(function (c) {
            if (c.once && run.cleared['choice:' + c.id]) return false;
            return true;
          });
          var self = this;
          this.startDialogue(lines, function () {
            if (choices.length) self.openChoices(n, choices);
          });
          return;
        }
      }
      this.emit('toast', '附近没有可交互的对象');
    },

    openChoices: function (npc, choices) {
      this.mode = 'choice';
      this.emit('choicesOpen', { npc: npc, choices: choices });
    },

    pickExit: function (def) {
      var ex = (def.exits || [])[0];
      if (!ex) return null;
      if (ex.toByFlag) {
        var val = this.run.flags[ex.toByFlag.flag];
        var to = val ? (this.roomDef(val) ? val : ex.toByFlag.default) : ex.toByFlag.default;
        return { to: to, label: ex.labels[to] || '' };
      }
      return ex;
    },

    exitLabel: function (def) {
      var exit = this.pickExit(def);
      return exit ? exit.label : '';
    },

    /* ---------- 输入 ---------- */
    setKey: function (k, down) { this.keys[k] = down; },

    /* ---------- 每帧更新 ---------- */
    update: function (dt) {
      if (this.mode !== 'playing' || !this.run || !this.room) return;
      dt = Math.min(0.05, dt || 0);
      this.time += dt;
      var run = this.run, p = run.player, ent = this.entities, def = this.room;
      var map = def.map;

      // 移动
      var mx = 0, my = 0, k = this.keys;
      if (k['w'] || k['arrowup']) my -= 1;
      if (k['s'] || k['arrowdown']) my += 1;
      if (k['a'] || k['arrowleft']) mx -= 1;
      if (k['d'] || k['arrowright']) mx += 1;
      if (this.input.touchActive) { mx += this.input.touchMoveX; my += this.input.touchMoveY; }
      var mLen = Math.hypot(mx, my);
      if (mLen > 1) { mx /= mLen; my /= mLen; }

      if (p.dashTimer > 0) {
        p.dashTimer -= dt;
        p.vx = p.dashDirX * 720; p.vy = p.dashDirY * 720;
      } else {
        p.vx = mx * p.speed; p.vy = my * p.speed;
      }
      var np = U.clampToMap(map, p.x + p.vx * dt, p.y + p.vy * dt, p.r || 17);
      p.x = np[0]; p.y = np[1];

      // 朝向：鼠标 > 最近敌人 > 移动方向
      if (this.input.aimActive) {
        p.facing = Math.atan2(this.input.aimY - 0, this.input.aimX - 0);
      } else if (mLen > 0.1) {
        p.facing = Math.atan2(my, mx);
      }

      // 冷却与恢复
      if (p.invuln > 0) p.invuln -= dt;
      if (p.dashCd > 0) p.dashCd -= dt;
      p.essence = Math.min(p.maxEssence, p.essence + p.essenceRegen * dt);
      p.cicadaCharge = Math.min(100, (p.cicadaCharge || 0) + dt * 0.85);
      var skinLv = p.gu.jade_skin || 0;
      if (skinLv > 0) {
        p.shieldTimer = (p.shieldTimer || 0) - dt;
        if (p.shieldTimer <= 0) { p.shieldTimer = 8; p.shield = Math.min(skinLv * 9, (p.shield || 0) + skinLv * 9); }
      }

      // 月刃自动索敌
      p.moonCd = (p.moonCd || 0) - dt;
      if (p.moonCd <= 0) {
        var moonLv = p.gu.moonlight || 0;
        var cost = Math.max(1.5, 4 - (p.gu.liquor || 0) * 0.2);
        if (moonLv > 0 && p.essence >= cost && ent.enemies.length > 0) {
          p.essence -= cost;
          var target = this.nearestEnemy(640);
          var ang = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.facing;
          var dmg = (22 + moonLv * 6) * p.dmgMult;
          ent.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(ang) * 520, vy: Math.sin(ang) * 520, r: 9, dmg: dmg, life: 1.6, pierce: moonLv >= 5 ? 3 : 1, hitIds: [] });
          p.moonCd = 0.62;
          FY2.Audio.moon();
        }
      }

      // 刷怪
      if (ent.spawnQueue.length > 0) {
        ent.spawnTimer -= dt;
        if (ent.spawnTimer <= 0) {
          this.spawnEnemy(ent.spawnQueue.shift());
          ent.spawnTimer = 0.5;
        }
      } else if (ent.enemies.length === 0 && !ent.roomCleared && def.waves) {
        if (ent.waveIndex < def.waves.length - 1) this.startNextWave();
        else this.clearRoom();
      }

      // 投射物
      for (var i = ent.projectiles.length - 1; i >= 0; i--) {
        var pr = ent.projectiles[i];
        pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
        if (pr.life <= 0) { ent.projectiles.splice(i, 1); continue; }
        for (var j = ent.enemies.length - 1; j >= 0; j--) {
          var e = ent.enemies[j];
          if (pr.hitIds.indexOf(e) >= 0) continue;
          if (U.dist(pr.x, pr.y, e.x, e.y) < e.r + pr.r) {
            pr.hitIds.push(e);
            this.damageEnemy(e, pr.dmg);
            pr.pierce -= 1;
            if (pr.pierce <= 0) { ent.projectiles.splice(i, 1); break; }
          }
        }
      }
      // 敌方投射物
      for (var m = ent.enemyProjectiles.length - 1; m >= 0; m--) {
        var ep = ent.enemyProjectiles[m];
        ep.x += ep.vx * dt; ep.y += ep.vy * dt; ep.life -= dt;
        if (ep.life <= 0) { ent.enemyProjectiles.splice(m, 1); continue; }
        if (U.dist(ep.x, ep.y, p.x, p.y) < ep.r + 17 - 3) {
          this.damagePlayer(ep.dmg);
          ent.enemyProjectiles.splice(m, 1);
        }
      }

      // 敌人 AI
      for (var n = ent.enemies.length - 1; n >= 0; n--) {
        var en = ent.enemies[n];
        if (en.hitFlash > 0) en.hitFlash -= dt;
        var dx = p.x - en.x, dy = p.y - en.y;
        var d = Math.hypot(dx, dy) || 1;
        var nx = dx / d, ny = dy / d;
        if (en.def.ai === 'charge' || en.def.ai === 'boss') {
          if (en.chargeState === 0) {
            en.aiTimer -= dt;
            if (en.aiTimer <= 0) {
              en.chargeState = 1;
              en.chargeTimer = en.def.chargeWindup || 0.55;
              en.chargeVx = nx; en.chargeVy = ny;
            } else {
              en.x += nx * en.speed * dt; en.y += ny * en.speed * dt;
            }
          } else if (en.chargeState === 1) {
            en.chargeTimer -= dt;
            if (en.chargeTimer <= 0) {
              en.chargeState = 2;
              en.chargeTimer = 0.45;
              en.chargeVx *= en.def.chargeSpeed || 420;
              en.chargeVy *= en.def.chargeSpeed || 420;
            }
          } else {
            en.x += en.chargeVx * dt; en.y += en.chargeVy * dt;
            en.chargeTimer -= dt;
            if (en.chargeTimer <= 0) { en.chargeState = 0; en.aiTimer = en.def.chargeCd || 3; }
          }
          if (en.def.ai === 'boss') {
            en.ringTimer -= dt;
            if (en.ringTimer <= 0) {
              en.ringTimer = en.def.ringCd || 4.2;
              var bolts = 10;
              for (var b = 0; b < bolts; b++) {
                var ba = (b / bolts) * Math.PI * 2 + this.time;
                ent.enemyProjectiles.push({ x: en.x, y: en.y, vx: Math.cos(ba) * 230, vy: Math.sin(ba) * 230, r: 7, dmg: 14 + run.player.rank * 2, life: 2.4 });
              }
            }
          }
        } else {
          en.x += nx * en.speed * dt; en.y += ny * en.speed * dt;
        }
        var clamped = U.clampToMap(map, en.x, en.y, en.r);
        en.x = clamped[0]; en.y = clamped[1];
        if (U.dist(en.x, en.y, p.x, p.y) < en.r + 17 - 4) this.damagePlayer(en.dmg);
      }

      // 经验球
      for (var o = ent.orbs.length - 1; o >= 0; o--) {
        var orb = ent.orbs[o];
        var odx = p.x - orb.x, ody = p.y - orb.y;
        var od = Math.hypot(odx, ody);
        if (od < 155) { var pull = (1 - od / 155) * 440 + 120; orb.x += (odx / (od || 1)) * pull * dt; orb.y += (ody / (od || 1)) * pull * dt; }
        if (od < 17 + 12) {
          this.addXp(orb.xp);
          FY2.Audio.pickup();
          ent.orbs.splice(o, 1);
        }
      }
      // 特效
      for (var q = ent.floatTexts.length - 1; q >= 0; q--) {
        ent.floatTexts[q].life -= dt; ent.floatTexts[q].y -= 26 * dt;
        if (ent.floatTexts[q].life <= 0) ent.floatTexts.splice(q, 1);
      }
      for (var w = ent.particles.length - 1; w >= 0; w--) {
        ent.particles[w].life -= dt;
        if (ent.particles[w].life <= 0) ent.particles.splice(w, 1);
      }

      // 传送门状态
      if (!ent.portal.open) ent.portal.open = this.checkPortalOpen();
    },

    nearestEnemy: function (maxRange) {
      var best = null, bestD = maxRange || 640;
      var arr = this.entities.enemies, p = this.run.player;
      for (var i = 0; i < arr.length; i++) {
        var d = U.dist(arr[i].x, arr[i].y, p.x, p.y);
        if (d < bestD) { bestD = d; best = arr[i]; }
      }
      return best;
    }
  };

  /* 供 Node 自测直接使用 */
  FY2._internal = FY2._internal || {};
})(typeof window !== 'undefined' ? window : globalThis);
