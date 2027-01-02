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

    /* 是否装备了指定杀招 */
    hasKill: function (killId) {
      var p = this.run && this.run.player;
      return !!(p && p.killEquipped && p.killEquipped.indexOf(killId) >= 0);
    },

    /* ---------- 学堂考核 ---------- */
    openExamConfirm: function (examId, npc) {
      if (this.run.cleared['exam:' + examId]) { this.emit('toast', '此项考核已完成'); return; }
      this.pendingExam = { examId: examId, npc: npc };
      this.mode = 'exam';
      this.emit('examConfirm', { examId: examId, npc: npc });
    },

    cancelExam: function () {
      this.pendingExam = null;
      if (this.mode === 'exam') this.mode = 'playing';
      this.emit('examCancel');
    },

    startExam: function (examId) {
      var def = this.room;
      if (!def || !def.examId) return;
      var run = this.run;
      if (run.cleared['exam:' + examId]) { this.emit('toast', '此项考核已完成'); return; }
      this.pendingExam = null;
      var ent = this.entities;
      ent.activeExam = { id: examId, startedAt: this.time, finished: false };
      this.mode = 'playing';
      // 月刃考核：刷出石靶与游狼；拳脚演武：刷出石猴
      if (examId === 'moon_blade') {
        for (var i = 0; i < 4; i++) this.spawnEnemy('target');
        for (var j = 0; j < 2; j++) this.spawnEnemy('wolf');
      } else if (examId === 'fist_ring') {
        this.spawnEnemy('monkey');
        this.spawnEnemy('monkey');
      } else {
        this.entities.waves = [[{ type: 'target', count: 3 }]];
        this.startNextWave();
      }
      this.emit('examStart', { examId: examId });
    },

    finishExam: function (exam) {
      if (exam.finished) return;
      exam.finished = true;
      var run = this.run, p = run.player;
      var timeUsed = this.time - exam.startedAt;
      // 评级：用时越短奖励越高
      var grade = timeUsed <= 18 ? '甲' : timeUsed <= 35 ? '乙' : '丙';
      var rewardStones = grade === '甲' ? 25 : grade === '乙' ? 15 : 10;
      if (exam.id === 'moon_blade') rewardStones = grade === '甲' ? 10 : grade === '乙' ? 7 : 5;
      if (exam.id === 'fist_ring') rewardStones = grade === '甲' ? 20 : grade === '乙' ? 14 : 10;
      if (!run.cleared['exam:' + exam.id]) {
        run.cleared['exam:' + exam.id] = true;
        p.stones += rewardStones;
        this.addXp(grade === '甲' ? 60 : grade === '乙' ? 40 : 25);
        run.examResults = run.examResults || {};
        run.examResults[exam.id] = grade;
      }
      this.emit('examEnd', { examId: exam.id, grade: grade, time: timeUsed, stones: rewardStones });
      this.entities.portal.open = this.checkPortalOpen();
    },

    /* ---------- 局与开局 ---------- */
    newRun: function (mode, hero) {
      mode = mode || 'origin';
      var run = {
        seed: ((Date.now() & 0x7fffffff) ^ Math.floor(Math.random() * 0x7fffffff)) || 1,
        rngState: 0,
        mode: mode,
        hero: hero === 'clan' ? 'clan' : 'fangyuan',
        hasCicada: hero !== 'clan',
        natalGu: hero === 'clan' ? null : 'cicada',
        chapterTime: 0,
        pauseTime: 0,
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
          damageReduce: 0,
          costMult: 1,
          moonDmgBonus: 0,
          shield: 0, shieldTimer: 0,
          gu: {},
          bag: {},
          equipped: [],
          crafted: {},
          slots: 4,
          /* 基础属性（资质开窍与等级成长前） */
          baseMaxHp: 120,
          baseMaxEssence: 100,
          baseEssenceRegen: 8,
          baseSpeed: 248,
          baseDmgMult: 1,
          cd: {}
        },
        cleared: {},
        ended: false,
        ending: null,
        act1Done: false,
        act2Done: false,
        act3Done: false,
        act4Done: false,
        act5Done: false,
        storyRebirths: 0,
        actId: 1
      };
      run.rngState = (run.seed ^ 0x9E3779B9) | 0;
      FY2.Build.ensure(run.player);
      FY2.Build.refresh(run.player);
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
      run.player.baseMaxEssence = Math.round(200 * ap.ratio / 100);
      run.player.baseEssenceRegen = 7 + Math.round(ap.ratio * 0.02);
      run.player.essence = run.player.baseMaxEssence;
      run.player.maxEssence = run.player.baseMaxEssence;
      run.player.essenceRegen = run.player.baseEssenceRegen;
      FY2.Build.ensure(run.player);
      FY2.Build.refresh(run.player);
      run.player.essence = run.player.maxEssence;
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
        hero: run.hero, hasCicada: run.hasCicada, natalGu: run.natalGu,
        chapterTime: run.chapterTime, pauseTime: run.pauseTime,
        ended: run.ended,
        ending: run.ending,
        act1Done: run.act1Done,
        act2Done: run.act2Done,
        act3Done: run.act3Done,
        act4Done: run.act4Done,
        act5Done: run.act5Done,
        storyRebirths: run.storyRebirths || 0,
        actId: run.actId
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
      cp.chapterTime = run.chapterTime;
      cp.pauseTime = run.pauseTime;
      cp.player.cicadaCharge = 0;
      cp.rebirths = run.rebirths;
      cp.backlash = run.backlash;
      cp.mode = run.mode;
      cp.seed = run.seed;
      cp.rngState = run.rngState;
      // 反噬保留：第二次重生后最大气血降低 15%（基于检查点基数计算，避免反复叠加）
      if (cp.backlash >= 2) {
        cp.player.backlashPenalty = true;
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
      // 旧档只有方源，逆命也沿用原有的春秋蝉。
      [this.run, this.run.checkpoint].forEach(function (state) {
        if (!state) return;
        state.hero = state.hero || 'fangyuan';
        if (state.hasCicada == null) state.hasCicada = state.hero === 'fangyuan';
        if (!state.natalGu && state.hero === 'fangyuan') state.natalGu = 'cicada';
        if (state.backlash >= 2) state.player.backlashPenalty = true;
        state.chapterTime = state.chapterTime || 0;
        state.pauseTime = state.pauseTime || 0;
      });
      // 兼容旧存档（M1 无 bag/equipped/cd 等字段；M3 前无第三幕字段）
      this.run.flags = this.run.flags || {};
      this.run.cleared = this.run.cleared || {};
      this.run.visited = this.run.visited || [];
      this.run.knowledge = this.run.knowledge || {};
      if (this.run.act1Done === undefined) this.run.act1Done = !!this.run.flags.act1Done;
      if (this.run.act2Done === undefined) this.run.act2Done = !!this.run.flags.act2Done;
      if (this.run.act3Done === undefined) this.run.act3Done = !!this.run.flags.act3Done;
      if (this.run.act4Done === undefined) this.run.act4Done = !!this.run.flags.act4Done;
      if (this.run.act5Done === undefined) this.run.act5Done = !!this.run.flags.act5Done;
      if (this.run.storyRebirths === undefined) this.run.storyRebirths = 0;
      if (this.run.actId === undefined) {
        var savedDef = this.roomDef(this.run.roomId);
        this.run.actId = (savedDef && savedDef.act) || 1;
      }
      if (this.run.checkpoint) {
        var cp = this.run.checkpoint;
        cp.flags = cp.flags || {};
        cp.cleared = cp.cleared || {};
        cp.visited = cp.visited || [];
        cp.knowledge = cp.knowledge || {};
        if (cp.act1Done === undefined) cp.act1Done = !!cp.flags.act1Done;
        if (cp.act2Done === undefined) cp.act2Done = !!cp.flags.act2Done;
        if (cp.act3Done === undefined) cp.act3Done = !!cp.flags.act3Done;
        if (cp.act4Done === undefined) cp.act4Done = !!cp.flags.act4Done;
        if (cp.act5Done === undefined) cp.act5Done = !!cp.flags.act5Done;
        if (cp.storyRebirths === undefined) cp.storyRebirths = 0;
        if (cp.actId === undefined) {
          var cpDef = this.roomDef(cp.roomId);
          cp.actId = (cpDef && cpDef.act) || 1;
        }
      }
      FY2.Build.ensure(this.run.player);
      FY2.Build.refresh(this.run.player);
      return true;
    },

    /* ---------- 房间生命周期 ---------- */
    roomDef: function (id) {
      if (FY2.roomById) {
        var found = FY2.roomById(id);
        if (found) return found;
      }
      return (FY2.ACT1 && FY2.ACT1.rooms[id]) || (FY2.ACT2 && FY2.ACT2.rooms[id]) || (FY2.ACT3 && FY2.ACT3.rooms[id]) ||
        (FY2.ACT4 && FY2.ACT4.rooms[id]) || (FY2.ACT5 && FY2.ACT5.rooms[id]) || null;
    },

    currentAct: function () {
      return this.room ? (this.room.act || 1) : 1;
    },

    actTitle: function (act) {
      var titles = { 1: '第一幕 · 魔性不改', 2: '第二幕 · 学堂争锋', 3: '第三幕 · 小组与山林', 4: '第四幕 · 青茅山狼潮', 5: '第五幕 · 魔性不改' };
      return titles[act] || ('第 ' + act + ' 幕');
    },

    /* 房间地图序列（HUD 显示） */
    actMap: function () {
      var act = this.currentAct();
      return (FY2.ACT_MAP && FY2.ACT_MAP[act]) || [];
    },

    enterRoom: function (roomId) {
      var run = this.run;
      if (!run) return;
      var def = this.roomDef(roomId);
      if (!def) return;
      run.roomId = roomId;
      var prevAct = run.actId || 1;
      if (def.act && def.act !== prevAct) run.chapterTime = run.pauseTime = 0;
      if (def.act) run.actId = def.act;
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
        clearedRewardGiven: false,
        nonLethal: !!def.nonLethal,
        activeExam: null,
        encounter: null
      };

      // 首次进入：记录 visited、执行 onEnter
      if (run.visited.indexOf(roomId) < 0) run.visited.push(roomId);
      if (def.onEnter && !run.cleared['enter:' + roomId]) {
        this.applyEffects(def.onEnter);
        run.cleared['enter:' + roomId] = true;
      }

      // 存档节点：进入带 checkpoint 的房间时建立检查点（放在 onEnter 之后，保证幕终奖励/标记也进入检查点）
      if (def.checkpoint && run.player.aptitude) this.saveCheckpoint();

      // 玩家出生点
      var sp = U.clampToMap(def.map, def.spawn.x, def.spawn.y, 17);
      run.player.x = sp[0]; run.player.y = sp[1];
      run.player.vx = 0; run.player.vy = 0;
      run.player.facing = 0; run.player.invuln = 0.6;
      run.player.dashTimer = 0; run.player.dashCd = 0;

      // 已清场房间直接开门（重复进入不重复结算）
      var isCombat = def.type === 'combat' || def.type === 'boss' || def.type === 'elite' || def.type === 'duel';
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
      if (def.act && def.act !== prevAct && run.visited.length > 1) {
        this.emit('actEnter', { act: def.act, title: this.actTitle(def.act) });
      }

      // 奇遇房：按种子从奇遇池抽取并展示选项（在 mode/emit 之后启动对话，避免被覆盖）
      if (def.type === 'encounter' && !run.cleared['encounter:' + roomId]) {
        run.cleared['encounter:' + roomId] = true;
        var enc = this.rollEncounter();
        this.entities.encounter = enc;
        def.encounterId = enc.id;
        var encLines = enc.lines || [{ who: '旁白', text: enc.name }];
        var self2 = this;
        this.startDialogue(encLines, function () { self2.openChoices({ name: enc.name }, enc.choices); });
      } else if (def.type === 'encounter') {
        // 重进奇遇房：不再对话/选择，出口直接开放
        this.entities.portal.open = this.checkPortalOpen();
      }

      // 剧情房首次进入自动播放开场对话（奇遇房已由上面的 encounter 对话接管）
      if (def.type !== 'encounter' && def.intro && def.intro.length && !run.cleared['intro:' + roomId]) {
        run.cleared['intro:' + roomId] = true;
        var intro = def.intro;
        if (roomId === 'rebirth' && run.hero === 'clan') {
          intro = [{ who: '旁白', text: '青茅山月色正浓。你是古月一族的少年，明日便要下山开窍。' },
            { who: '家老', text: '开窍后去学堂蛊室，选一只与你性命相连的本命蛊。' }];
        } else if (roomId === 'gu_room' && run.hero === 'fangyuan') {
          intro = [{ who: '方源', text: '春秋蝉已是我的本命蛊。还要选一只起手蛊，应付山中的狼群。' }];
        }
        // 开局房同时承载开窍/择蛊：避免重复播放整段剧情，只在首次进入播放
        var game = this;
        this.startDialogue(intro, function () {
          if (roomId === 'act_end') game.emit('chapterComplete');
          if (roomId === 'act4_end') game.emit('chapterComplete');
          if (def.ending && !run.ended) game.resolveEnding();
        });
      } else if (def.ending && !run.ended) {
        // 结局房无 intro 或重入：直接进入结算
        var gameEnd2 = this;
        setTimeout(function () { if (!run.ended) gameEnd2.resolveEnding(); }, 0);
      }
    },

    /* 从奇遇池按种子抽取一个（避免与上次重复） */
    rollEncounter: function () {
      // 按当前幕筛选：带 act 字段的奇遇只在对应幕出现；未标注 act 的旧奇遇归第二幕
      var act = this.currentAct();
      var pool = (FY2.ENCOUNTERS || []).filter(function (e) { return (e.act || 2) === act; });
      if (!pool.length) return null;
      var run = this.run;
      var idx = U.randInt(run, pool.length);
      var enc = pool[idx];
      // 去重只针对同一房间/局内连续出现；用 run 内部游标实现，不影响纯函数式重放
      run._lastEncounter = enc.id;
      return enc;
    },

    /* NPC 显示条件（第三幕角三组只在玩家加入角三组后出现） */
    npcVisible: function (n) {
      if (!n || !this.run) return false;
      if (n.condFlag) {
        var v = this.run.flags[n.condFlag];
        if (n.condValue !== undefined ? v !== n.condValue : !v) return false;
      }
      return true;
    },

    /* 当前可显示的 NPC 选项：一次性选项用过即隐藏；条件未满足的选项默认隐藏，
     * 带 showLocked:true 的保留为锁定态（用于提示隐藏条件） */
    npcChoices: function (npc) {
      var run = this.run, out = [], self = this;
      if (npc.id === 'gu_elder' && run.flags.guChosen) return [];
      (npc.choices || []).forEach(function (c) {
        if (c.once && run.cleared['choice:' + c.id]) return;
        if (c.cond && !self.condOk(c.cond) && !c.showLocked) return;
        out.push(c);
      });
      return out;
    },

    checkPortalOpen: function () {
      var def = this.room;
      if (!def) return false;
      if (def.type === 'combat' || def.type === 'boss' || def.type === 'elite' || def.type === 'duel') {
        return this.entities.roomCleared;
      }
      if (def.type === 'exam') {
        return !!this.run.cleared['exam:' + def.examId];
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
        ringTimer: 2 + U.nextRand(run) * 2,
        phase: 0, shield: 0,
        leapState: 0, leapTimer: 0, leapTargetX: 0, leapTargetY: 0, leapTimerCd: def.leapCd || 2.8,
        rockTimer: def.rockCd || 2.4,
        shootTimer: 0,
        fleeState: 0, fleeTimer: 0, fleeCd: 1.2, fleeVx: 0, fleeVy: 0,
        telegraph: 0
      });
    },

    clearRoom: function () {
      var def = this.room, run = this.run, ent = this.entities;
      ent.roomCleared = true;
      ent.portal.open = true;
      if (!run.cleared[def.id]) {
        run.cleared[def.id] = true;
        if (def.reward && !ent.duelLost) {
          if (def.reward.xp) this.addXp(def.reward.xp);
          if (def.reward.stones) run.player.stones += def.reward.stones;
          if (def.reward.materials) run.player.materials += def.reward.materials;
        }
        if (run.flags.teamSupport === 'heal' && !ent.duelLost) {
          run.player.hp = Math.min(run.player.maxHp, run.player.hp + Math.round(run.player.maxHp * 0.15));
        }
        this.emit('roomCleared', def);
        // 清场/落败钩子：非致命房允许 onLose（例如白凝冰遭遇战落败仍可继续）
        if (!ent.duelLost && def.onClear && def.onClear.length) this.applyEffects(def.onClear);
        if (ent.duelLost && def.onLose && def.onLose.length) this.applyEffects(def.onLose);
      }
      // 考核房奖励/记录
      if (ent.activeExam) this.finishExam(ent.activeExam);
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
      // 力破千军：冲刺释放 180% 攻击范围伤害、击退与短暂无敌
      if (this.hasKill('li_po_qian_jun')) {
        this.runSkillDash();
      } else {
        var boarLv = FY2.Build.level(p, 'boar');
        if (boarLv > 0) {
          var rad = 85 + boarLv * 22 + (p.dashRadiusBonus || 0);
          var dmg = (16 + boarLv * 12 + (p.dashDmgBonus || 0)) * p.dmgMult;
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
      }
    },

    /* 力破千军冲刺技：180% 攻击范围伤害 + 击退 + 短暂无敌 */
    runSkillDash: function () {
      var p = this.run.player, ent = this.entities;
      var rad = 190 + (p.dashRadiusBonus || 0);
      var dmg = 130 * p.dmgMult;
      p.invuln = Math.max(p.invuln || 0, 0.7);
      ent.particles.push({ x: p.x, y: p.y, r: rad * 0.5, life: 0.45, color: '#c9a66b' });
      for (var i = ent.enemies.length - 1; i >= 0; i--) {
        var e = ent.enemies[i];
        var d = U.dist(e.x, e.y, p.x, p.y);
        if (d < rad + e.r) {
          this.damageEnemy(e, dmg, '#ffd966');
          var dd = d || 1;
          e.x += (e.x - p.x) / dd * 110;
          e.y += (e.y - p.y) / dd * 110;
        }
      }
    },

    recovery: { cost: 18, cooldown: 12, fraction: 0.25 },

    tryHeal: function () {
      if (!this.run || this.mode !== 'playing') return false;
      var p = this.run.player, skill = this.recovery;
      var reason = !p.aptitude ? '开窍后可用回春蛊' :
        p.hp >= p.maxHp ? '气血已满' :
        p.healCd > 0 ? '回春蛊冷却中' :
        p.essence < skill.cost ? '真元不足，回春蛊需要 ' + skill.cost + ' 真元' : '';
      if (reason) { this.emit('toast', reason); return false; }
      var gain = Math.min(p.maxHp - p.hp, Math.ceil(p.maxHp * skill.fraction));
      p.hp += gain;
      p.essence -= skill.cost;
      p.healCd = skill.cooldown;
      this.entities.floatTexts.push({ x: p.x, y: p.y - 28, text: '回春 +' + Math.round(gain), life: 1, color: '#87e9b0' });
      return true;
    },

    tryCicada: function () {
      if (!this.run || !this.run.hasCicada || !this.run.checkpoint || !this.entities || this.entities.nonLethal) return;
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

    damageEnemy: function (e, dmg, color) {
      // 石猴王 / Boss 阶段护盾：减伤并消耗护盾
      if (e.shield > 0) {
        var absorbed = Math.min(e.shield, dmg * 0.6);
        e.shield -= absorbed;
        dmg -= absorbed;
      }
      e.hp -= dmg;
      e.hitFlash = 0.1;
      this.entities.floatTexts.push({ x: e.x, y: e.y - e.r - 6, text: String(Math.round(dmg)), life: 0.7, color: color || '#9effea' });
      FY2.Audio.hit();
      if (e.hp <= 0) this.killEnemy(e);
      else this.onEnemyPhase(e);
    },

    /* Boss 阶段切换：血量阈值触发新招式/护盾 */
    onEnemyPhase: function (e) {
      if (e.type === 'boss_wolf') {
        var pct = e.hp / e.maxHp;
        if (pct <= 0.7 && e.phase < 1) {
          e.phase = 1;
          e.ringCd = 2.6; e.chargeCd = 2.2; e.speed = Math.round(e.speed * 1.12);
          this.entities.floatTexts.push({ x: e.x, y: e.y - e.r - 24, text: '雷冠怒 · 二阶段', life: 1.2, color: '#ffd966' });
        }
        if (pct <= 0.35 && e.phase < 2) {
          e.phase = 2;
          e.speed = Math.round(e.speed * 1.18);
          e.ringCd = 1.8;
          e.shield = Math.round(e.maxHp * 0.15);
          this.entities.floatTexts.push({ x: e.x, y: e.y - e.r - 24, text: '狂雷 · 三阶段', life: 1.2, color: '#ff7b8a' });
        }
      } else if (e.type === 'monkey_king') {
        var pct2 = e.hp / e.maxHp;
        if (pct2 <= 0.6 && e.phase < 1) {
          e.phase = 1;
          e.shield = Math.round(e.maxHp * 0.18);
          e.leapCd = 1.9;
          this.entities.floatTexts.push({ x: e.x, y: e.y - e.r - 24, text: '石甲护体', life: 1.2, color: '#ffd966' });
        }
        if (pct2 <= 0.3 && e.phase < 2) {
          e.phase = 2;
          e.rockCd = 1.3; e.leapCd = 1.5;
          this.entities.floatTexts.push({ x: e.x, y: e.y - e.r - 24, text: '乱石崩 · 狂暴', life: 1.2, color: '#ff7b8a' });
        }
      } else if (e.type === 'boar_king') {
        // 獠牙野猪王：50% 獠牙暴怒（更快的冲锋与移速），30% 狂暴（冲锋伤害提升）
        var pct3 = e.hp / e.maxHp;
        if (pct3 <= 0.5 && e.phase < 1) {
          e.phase = 1;
          e.speed = Math.round(e.speed * 1.12);
          e.chargeCd = 1.7;
          this.entities.floatTexts.push({ x: e.x, y: e.y - e.r - 24, text: '獠牙暴怒 · 二阶段', life: 1.2, color: '#ffd966' });
        }
        if (pct3 <= 0.3 && e.phase < 2) {
          e.phase = 2;
          e.chargeCd = 1.3;
          e.dmg = Math.round(e.dmg * 1.2);
          this.entities.floatTexts.push({ x: e.x, y: e.y - e.r - 24, text: '狂暴冲撞 · 三阶段', life: 1.2, color: '#ff7b8a' });
        }
      } else if (e.type === 'bai_ningbing') {
        // 白凝冰：65% 寒霜加速（更快射击与冲锋），35% 冰心（护盾 + 密集冰弹）
        var pct4 = e.hp / e.maxHp;
        if (pct4 <= 0.65 && e.phase < 1) {
          e.phase = 1;
          e.shootTimer = 0.3;
          e.aiTimer = Math.min(e.aiTimer, 1.2);
          this.entities.floatTexts.push({ x: e.x, y: e.y - e.r - 24, text: '寒霜加速 · 二阶段', life: 1.2, color: '#9fd8f2' });
        }
        if (pct4 <= 0.35 && e.phase < 2) {
          e.phase = 2;
          e.shield = Math.round(e.maxHp * 0.15);
          e.shootTimer = 0.2;
          this.entities.floatTexts.push({ x: e.x, y: e.y - e.r - 24, text: '冰心护体 · 三阶段', life: 1.2, color: '#ff7b8a' });
        }
      }
    },

    killEnemy: function (e) {
      var arr = this.entities.enemies;
      var idx = arr.indexOf(e);
      if (idx < 0) return;
      arr.splice(idx, 1);
      var p = this.run.player;
      if (this.run.hasCicada) p.cicadaCharge = Math.min(100, (p.cicadaCharge || 0) + (e.type === 'boss_wolf' ? 35 : e.type === 'monkey_king' ? 35 : e.type === 'elite_wolf' ? 8 : 2));
      var bloodLv = FY2.Build.level(p, 'bloodskull');
      if (bloodLv > 0) {
        var heal = 1 + Math.floor(bloodLv * 0.8);
        p.hp = Math.min(p.maxHp, p.hp + heal);
      }
      for (var i = 0; i < (e.type === 'boss_wolf' || e.type === 'monkey_king' ? 6 : 1); i++) {
        this.entities.orbs.push({ x: e.x + (U.nextRand(this.run) - 0.5) * 20, y: e.y + (U.nextRand(this.run) - 0.5) * 20, xp: Math.ceil(e.xp / (e.type === 'boss_wolf' || e.type === 'monkey_king' ? 6 : 1)) });
      }
      this.entities.particles.push({ x: e.x, y: e.y, r: 20, life: 0.4, color: e.color });
      this.emit('enemyKilled', e);
    },

    damagePlayer: function (dmg) {
      var p = this.run.player;
      if (this.mode !== 'playing' || p.invuln > 0) return;
      var reduce = 1 - Math.min(0.6, p.damageReduce || 0);
      dmg = dmg * reduce;
      var hadShield = p.shield > 0;
      if (p.shield > 0) {
        var absorbed = Math.min(p.shield, dmg);
        p.shield -= absorbed; dmg -= absorbed;
      }
      // 护盾破碎触发：岩甲蛊范围伤害；血甲逆命血爆
      if (hadShield && p.shield <= 0) {
        var yjLv = FY2.Build.level(p, 'yanjia');
        if (yjLv > 0) {
          for (var yi = this.entities.enemies.length - 1; yi >= 0; yi--) {
            var eY = this.entities.enemies[yi];
            if (U.dist(eY.x, eY.y, p.x, p.y) < 130 + eY.r) this.damageEnemy(eY, yjLv * 9 * p.dmgMult, '#c25d41');
          }
          this.entities.particles.push({ x: p.x, y: p.y, r: 60, life: 0.4, color: '#c25d41' });
        }
        if (this.hasKill('xue_jia_ni_ming')) {
          for (var bi = this.entities.enemies.length - 1; bi >= 0; bi--) {
            var eB = this.entities.enemies[bi];
            if (U.dist(eB.x, eB.y, p.x, p.y) < 150 + eB.r) this.damageEnemy(eB, 30 * p.dmgMult, '#ff7d8a');
          }
          p.hp = Math.min(p.maxHp, p.hp + 8);
          p.cd.bloodArmorActive = false;
          p.cd.bloodArmorCd = 15;
          this.entities.particles.push({ x: p.x, y: p.y, r: 70, life: 0.4, color: '#ff7d8a' });
        }
      }
      if (dmg > 0) p.hp -= dmg;
      p.invuln = 0.65;
      FY2.Audio.hurt();
      // 非致命切磋/考核：气血归零时判负（不死亡、不触发重生），回满气血并结束切磋
      if (p.hp <= 0 && this.entities && this.entities.nonLethal) {
        p.hp = Math.max(1, Math.round(p.maxHp * 0.5));
        this.emit('toast', '点到为止 · 切磋落败');
        if (this.room && (this.room.type === 'duel' || this.room.onLose)) {
          this.entities.duelLost = true;
          this.entities.enemyProjectiles = [];
          this.entities.enemies = [];
          this.entities.spawnQueue = [];
          this.clearRoom();
        }
        return;
      }
      if (p.hp <= 0) {
        if (this.run.hasCicada && this.run.checkpoint && (p.cicadaCharge || 0) >= 100 && this.run.rebirths < 2) {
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
        }
        FY2.Build.refresh(p);
        p.hp = Math.min(p.maxHp, p.hp + 26);
        FY2.Audio.levelUp();
        this.openRefine('境界精进 · Lv.' + p.level);
        break; // 一次只处理一个升级，避免弹窗覆盖
      }
    },

    openRefine: function (subtitle) {
      if (this.mode !== 'playing') return;
      var p = this.run.player;
      FY2.Build.ensure(p);
      var picks = [];
      var pool = FY2.GU_POOL.slice();
      var run = this.run;
      U.shuffle(run, pool);
      for (var i = 0; i < pool.length && picks.length < 3; i++) {
        var id = pool[i], def = FY2.GU_DEFS[id];
        if (!def) continue;
        var cur = p.bag[id] || 0;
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
      FY2.Build.ensure(p);
      if (id === '_fallback_stones') { p.stones += 12; }
      else if (id === '_fallback_heal') { p.hp = Math.min(p.maxHp, p.hp + 35); }
      else {
        FY2.Build.upgrade(p, id);
      }
      FY2.Audio.pickup();
      this.mode = 'playing';
      p.invuln = Math.max(p.invuln || 0, 0.8);
      this.emit('upgraded', id);
      // 若还有溢出经验，继续弹出下一次炼蛊
      if (p.xp >= p.xpNext) this.addXp(0);
    },

    /* 玩家更换装备/合炼后刷新属性并保持比例 */
    refreshBuild: function () {
      var p = this.run.player;
      FY2.Build.ensure(p);
      FY2.Build.refresh(p);
      this.emit('buildChanged');
    },

    /* 解锁/装备杀招（构筑面板 / 合炼房调用） */
    unlockKill: function (killId) {
      var p = this.run.player;
      var res = FY2.Build.unlockKill(p, killId);
      if (res.ok) { this.emit('killsChanged', res.kill); this.emit('buildChanged'); }
      return res;
    },

    toggleKill: function (killId) {
      var p = this.run.player;
      var res = FY2.Build.toggleKill(p, killId);
      if (res.ok) { this.emit('killsChanged', res.kill); this.emit('buildChanged'); }
      return res;
    },

    /* 玩家主动合炼（休整房调用） */
    craftRecipe: function (recipeId) {
      var p = this.run.player;
      var res = FY2.Build.craft(p, recipeId);
      if (res.ok) {
        this.emit('crafted', res.recipe);
        this.emit('buildChanged');
      }
      return res;
    },

    /* ---------- 构筑面板 / 合炼面板 ---------- */
    canForge: function () {
      var def = this.room;
      if (!def) return false;
      return def.type === 'rest' || def.type === 'story' || def.type === 'event';
    },

    openBuild: function () {
      if (!this.run || (this.mode !== 'playing' && this.mode !== 'paused')) return;
      this.prevMode = this.mode;
      this.mode = 'build';
      this.emit('buildOpen');
    },

    closeBuild: function () {
      if (this.mode !== 'build') return;
      this.mode = 'playing';
      this.emit('buildClose');
    },

    openForge: function () {
      if (!this.run || (this.mode !== 'playing' && this.mode !== 'paused' && this.mode !== 'build')) return;
      if (!this.canForge()) { this.emit('toast', '战斗之中无法合炼，需在休整或安全房间进行'); return; }
      this.prevMode = this.mode;
      this.mode = 'forge';
      this.emit('forgeOpen');
    },

    closeForge: function () {
      if (this.mode !== 'forge') return;
      this.mode = 'playing';
      this.emit('forgeClose');
    },

    /* 装备背包中的蛊；槽满时可指定替换槽位 */
    equipGu: function (id, replaceIndex) {
      var p = this.run.player;
      var res = FY2.Build.equip(p, id, replaceIndex);
      if (res.ok) {
        FY2.Build.refresh(p);
        this.emit('buildChanged');
      }
      return res;
    },

    unequipGu: function (id) {
      var p = this.run.player;
      FY2.Build.unequip(p, id);
      FY2.Build.refresh(p);
      this.emit('buildChanged');
      return { ok: true };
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
        if (ef.type === 'flag') {
          run.flags[ef.key] = ef.value;
          if (/^act[1-5]Done$/.test(ef.key)) run[ef.key] = ef.value;
        }
        else if (ef.type === 'knowledge') run.knowledge[ef.key] = true;
        else if (ef.type === 'stones') p.stones = Math.max(0, p.stones + ef.amount);
        else if (ef.type === 'materials') p.materials = Math.max(0, p.materials + ef.amount);
        else if (ef.type === 'gu') { FY2.Build.give(p, ef.id, ef.lv || 1); }
        else if (ef.type === 'heal') p.hp = Math.min(p.maxHp, p.hp + ef.amount);
        else if (ef.type === 'essence') p.essence = Math.min(p.maxEssence, p.essence + ef.amount);
        else if (ef.type === 'xp') this.addXp(ef.amount);
        else if (ef.type === 'event') this.resolveEvent(ef.id);
        else if (ef.type === 'reputation') run.flags.reputation = Math.max(0, (Number(run.flags.reputation) || 0) + (Number(ef.amount) || 0));
        else if (ef.type === 'groupRelation' || ef.type === 'qingshuRelation' || ef.type === 'chishanRelation' ||
                 ef.type === 'moyanRelation' || ef.type === 'jiaosanRelation' || ef.type === 'baiRelation') {
          run.flags[ef.type] = Math.max(0, (Number(run.flags[ef.type]) || 0) + (Number(ef.amount) || 0));
        } else if (ef.type === 'teamMorale') {
          run.flags.teamMorale = Math.max(0, (Number(run.flags.teamMorale) || 0) + (Number(ef.amount) || 0));
        } else if (ef.type === 'maxHp') {
          p.baseMaxHp = Math.max(1, (Number(p.baseMaxHp) || 120) + (Number(ef.amount) || 0));
          FY2.Build.refresh(p);
        } else if (ef.type === 'dmgMult') {
          p.baseDmgMult = Math.max(0.1, (Number(p.baseDmgMult) || 1) + (Number(ef.amount) || 0));
          FY2.Build.refresh(p);
        } else if (ef.type === 'moonDmgBonus') {
          p.baseMoonDmgBonus = Math.max(0, (Number(p.baseMoonDmgBonus) || 0) + (Number(ef.amount) || 0));
          FY2.Build.refresh(p);
        } else if (ef.type === 'storyRebirth') {
          this.storyRebirth();
        } else if (ef.type === 'ending') {
          this.resolveEnding();
        } else if (ef.type === 'rank') {
          p.rank = Math.max(1, (Number(p.rank) || 1) + (Number(ef.amount) || 0));
          if (p.rank > 15) p.rank = 15;
          FY2.Build.refresh(p);
        }
      }
      if (this.entities) this.entities.portal.open = this.checkPortalOpen();
    },

    /* 第五幕剧情重生：与普通战斗重生次数分开，最多一次（规则由 FY2.Endings 判定） */
    storyRebirth: function () {
      var run = this.run;
      if (!run || run.ended) return { ok: false, reason: '本局已结束' };
      if (!FY2.Endings || typeof FY2.Endings.applyStoryRebirth !== 'function') {
        return { ok: false, reason: '剧情重生规则未就绪' };
      }
      var res = FY2.Endings.applyStoryRebirth(run);
      if (res && res.ok) {
        this.emit('storyRebirth', res);
        this.emit('toast', res.text || '春秋蝉鸣，光阴回溯');
      } else if (res) {
        this.emit('toast', res.text || res.reason || '剧情重生未能发动');
      }
      return res;
    },

    /* 结局判定与结算：写档案、标记 run.ended、通知界面 */
    resolveEnding: function () {
      var run = this.run;
      if (!run) return null;
      if (run.ended && run.ending) return run.ending;
      if (!FY2.Endings || typeof FY2.Endings.resolve !== 'function') {
        this.emit('toast', '结局规则未就绪');
        return null;
      }
      var ending = FY2.Endings.resolve(run, this);
      if (!ending) return null;
      if (FY2.Endings.finalize) FY2.Endings.finalize(run, this);
      run.ended = true;
      run.ending = ending;
      /* 结局后不再保留可继续的战斗检查点；清掉存档，避免从结局房继续 */
      if (FY2.Save && FY2.Save.clearGame) FY2.Save.clearGame();
      this.mode = 'ended';
      this.emit('endingResolved', { ending: ending, run: run });
      return ending;
    },

    /* 解石等随机事件：按种子掷骰并应用结果，界面提示 */
    resolveEvent: function (eventId) {
      var ev = FY2.EVENTS && FY2.EVENTS[eventId];
      if (!ev) return;
      var res = ev.roll(this.run, U);
      if (res.effects) this.applyEffects(res.effects);
      this.lastEventResult = res.text;
      this.emit('eventResult', { id: eventId, text: res.text });
      this.emit('toast', res.text);
    },

    condOk: function (cond) {
      if (!cond) return true;
      var p = this.run.player;
      var flags = this.run.flags || {};
      if (cond.stonesAtLeast !== undefined && p.stones < cond.stonesAtLeast) return false;
      if (cond.materialsAtLeast !== undefined && (p.materials || 0) < cond.materialsAtLeast) return false;
      if (cond.flag) {
        if (cond.value !== undefined) {
          if (flags[cond.flag] !== cond.value) return false;
        } else if (!flags[cond.flag]) return false;
      }
      if (cond.notFlag && flags[cond.notFlag]) return false;
      if (cond.flagAtLeast) {
        var fa = cond.flagAtLeast;
        if ((Number(flags[fa.key]) || 0) < fa.value) return false;
      }
      if (cond.aptitudeKey) {
        var apt = p.aptitude;
        var ak = apt ? (apt.key || apt.id || '') : '';
        if (ak !== cond.aptitudeKey) return false;
      }
      return true;
    },

    choose: function (choice) {
      if (choice.cond && !this.condOk(choice.cond)) return;
      if (choice.once && this.run.cleared['choice:' + choice.id]) return;
      var initial = (choice.effects || []).find(function (ef) { return ef.type === 'flag' && ef.key === 'guChosen'; });
      if (initial && this.run.flags.guChosen) return;
      this.applyEffects(choice.effects || []);
      if (initial) {
        if (!this.run.natalGu) this.run.natalGu = initial.value;
        if (initial.value !== 'moonlight') FY2.Build.give(this.run.player, 'moonlight', 1);
      }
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
          if (exit.to === run.roomId) {
            var msg = run.flags.act5Done || run.flags.act4Done || run.flags.act3Done
              ? '本幕已完成，敬请期待后续'
              : '本幕已完成，敬请期待后续';
            this.emit('toast', msg);
            return;
          }
          this.saveCheckpoint();
          FY2.Audio.portal();
          this.emit('portal');
          this.enterRoom(exit.to);
          // 进入后若为新存档节点会再存一次；否则保留进入前的检查点状态
          this.saveCheckpoint();
        }
        return;
      }
      // NPC
      var npcs = def.npcs || [];
      for (var i = 0; i < npcs.length; i++) {
        var n = npcs[i];
        if (!this.npcVisible(n)) continue;
        if (U.dist(p.x, p.y, n.x, n.y) < 70) {
          if (n.kind === 'kaiqiao') {
            // 已开窍后不再重复触发演出
            if (run.flags['kaiqiaoDone'] || run.player.aptitude) { this.emit('toast', '开窍已成，去择蛊吧'); return; }
            var ap = this.applyAptitude();
            run.cleared['kaiqiao'] = true;
            run.flags['kaiqiaoDone'] = true;
            this.entities.portal.open = this.checkPortalOpen();
            this.saveCheckpoint();
            this.emit('kaiqiao', ap);
            return;
          }
          if (n.kind === 'forge') {
            this.openForge();
            return;
          }
          if (n.kind === 'exam') {
            var linesE = (n.lines || []).slice();
            var selfE = this;
            if (linesE.length) this.startDialogue(linesE, function () { selfE.openExamConfirm(n.examId, n); });
            else this.openExamConfirm(n.examId, n);
            return;
          }
          if (n.kind === 'shop') {
            this.openShop(n);
            return;
          }
          var avail = this.npcChoices(n);
          var lines = (n.lines || []).slice();
          if (n.id === 'gu_elder') {
            if (!avail.length) { this.emit('toast', '已择蛊，请前往出口'); return; }
            if (run.hero === 'fangyuan') lines = [{ who: '家老', text: '从这三只蛊中择一，带去山中历练吧。' }];
          }
          if (!lines.length && avail.length) { this.openChoices(n, avail); return; }
          var choices = avail;
          var self = this;
          this.startDialogue(lines, function () {
            if (choices.length) self.openChoices(n, choices);
          });
          return;
        }
      }
      this.emit('toast', '附近没有可交互的对象');
    },

    /* ---------- 商队商店 ---------- */
    openShop: function (npc) {
      this.shopNpc = npc;
      this.mode = 'shop';
      this.emit('shopOpen', { npc: npc, items: npc.shopItems || [], shopId: npc.id });
    },

    buyShopItem: function (shopNpcId, itemId) {
      var def = this.room;
      var npc = null;
      (def.npcs || []).forEach(function (n) { if (n.id === shopNpcId) npc = n; });
      if (!npc) return { ok: false, reason: '找不到商人' };
      var item = null;
      (npc.shopItems || []).forEach(function (it) { if (it.id === itemId) item = it; });
      if (!item) return { ok: false, reason: '找不到商品' };
      if ((this.run.player.stones || 0) < item.cost) return { ok: false, reason: '元石不足' };
      this.run.player.stones -= item.cost;
      this.applyEffects(item.effects || []);
      return { ok: true, item: item };
    },

    closeShop: function () {
      if (this.mode !== 'shop') return;
      var npc = this.shopNpc;
      this.mode = 'playing';
      this.emit('shopClose');
      // 商店 NPC 的 onClose 效果（如商心慈：离开货摊后完成商队事件并开启出口）
      if (npc && npc.onClose && npc.onClose.length) {
        this.applyEffects(npc.onClose);
      }
      this.shopNpc = null;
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

    /* 幕终是否为「下一幕」入口（供界面决定按钮文案）；第五幕终返回 'ending' */
    exitKind: function () {
      var def = this.room;
      if (!def) return 'normal';
      if (def.ending) return 'ending';
      if (def.id === 'act_end') return 'next-act';
      if (def.id === 'act2_end' || def.id === 'act3_end' || def.id === 'act4_end') return 'next-act';
      return 'normal';
    },

    /* ---------- 输入 ---------- */
    setKey: function (k, down) { this.keys[k] = down; },

    /* ---------- 每帧更新 ---------- */
    update: function (dt) {
      dt = Math.max(0, dt || 0);
      if (this.run && this.room && this.mode !== 'title' && this.mode !== 'dead' && this.mode !== 'chapter') {
        if (this.mode === 'paused') this.run.pauseTime += dt;
        else this.run.chapterTime += dt;
      }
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
      if (p.dashTimer > 0) { /* dashTimer 在移动段已递减 */ }
      p.essence = Math.min(p.maxEssence, p.essence + p.essenceRegen * dt);
      p.healCd = Math.max(0, (p.healCd || 0) - dt);
      if (run.hasCicada) p.cicadaCharge = Math.min(100, (p.cicadaCharge || 0) + dt * 0.85);
      if (!p.cd) p.cd = {};

      // 生息蛊：周期回复气血
      var regenLv = FY2.Build.level(p, 'shengxi');
      if (regenLv > 0) {
        p.cd.regen = (p.cd.regen || 0) - dt;
        if (p.cd.regen <= 0) {
          var interval = Math.max(4, 10 - regenLv * 0.8);
          p.cd.regen = interval;
          p.hp = Math.min(p.maxHp, p.hp + (2 + regenLv));
        }
      }

      // 力道持续输出：白豕蛊 / 黑豕蛊提供周期性震荡（不占主动槽）
      var boarPassiveLv = FY2.Build.level(p, 'boar');
      var heiPassiveLv = FY2.Build.level(p, 'heishi');
      if ((boarPassiveLv > 0 || heiPassiveLv > 0) && ent.enemies.length > 0) {
        p.cd.boarPulse = (p.cd.boarPulse || 0) - dt;
        if (p.cd.boarPulse <= 0) {
          p.cd.boarPulse = 1.3;
          var pulseRad = 55 + boarPassiveLv * 8 + heiPassiveLv * 7;
          var pulseDmg = (4 + boarPassiveLv * 1.5 + heiPassiveLv * 1.8) * p.dmgMult;
          for (var pi = ent.enemies.length - 1; pi >= 0; pi--) {
            var eP = ent.enemies[pi];
            if (U.dist(eP.x, eP.y, p.x, p.y) < pulseRad + eP.r) this.damageEnemy(eP, pulseDmg, '#d7fff6');
          }
        }
      }

      // 血道持续输出：血颅蛊 / 血气蛊提供周期性血环（不占主动槽）
      var bloodPassiveLv = FY2.Build.level(p, 'bloodskull');
      var xueqiPassiveLv = FY2.Build.level(p, 'xueqi');
      if ((bloodPassiveLv > 0 || xueqiPassiveLv > 0) && ent.enemies.length > 0) {
        p.cd.bloodPulse = (p.cd.bloodPulse || 0) - dt;
        if (p.cd.bloodPulse <= 0) {
          p.cd.bloodPulse = 1.0;
          var bRad = 60 + bloodPassiveLv * 7 + xueqiPassiveLv * 6;
          var bDmg = (5 + bloodPassiveLv * 2.2 + xueqiPassiveLv * 2.6) * p.dmgMult;
          for (var bi2 = ent.enemies.length - 1; bi2 >= 0; bi2--) {
            var eB2 = ent.enemies[bi2];
            if (U.dist(eB2.x, eB2.y, p.x, p.y) < bRad + eB2.r) this.damageEnemy(eB2, bDmg, '#ff9aa8');
          }
        }
      }

      // 杀招：血甲逆命（低血获得血甲，破盾血爆）
      var xjEquipped = this.hasKill('xue_jia_ni_ming');
      if (xjEquipped && !p.cd.bloodArmorActive && (p.hp / p.maxHp) < 0.5 && (p.cd.bloodArmorCd || 0) <= 0) {
        p.shield = Math.min((p.shield || 0) + 28 + (p.bag.bloodskull || 5) * 4, p.maxHp * 0.8);
        p.cd.bloodArmorActive = true;
        p.cd.bloodArmorCd = 15;
        this.entities.floatTexts.push({ x: p.x, y: p.y - 26, text: '血甲逆命', life: 1.1, color: '#ff7d8a' });
      }
      if (p.cd.bloodArmorActive) {
        p.cd.bloodArmorCd = Math.max(0, (p.cd.bloodArmorCd || 15) - dt);
      }
      if ((p.cd.bloodArmorCd || 0) <= 0) p.cd.bloodArmorActive = false;

      // 护盾类蛊：玉皮蛊 / 白玉蛊，消耗真元
      var skinLv = FY2.Build.level(p, 'jade_skin');
      var baiyuLv = FY2.Build.level(p, 'baiyu');
      p.cd.shield = (p.cd.shield || 0) - dt;
      if (p.cd.shield <= 0) {
        if (baiyuLv > 0) {
          var bCost = 5 * (p.costMult || 1);
          if (p.essence >= bCost) {
            p.essence -= bCost;
            p.shield = Math.min((p.shield || 0) + 18 + baiyuLv * 5, p.maxHp * 0.6);
            p.cd.shield = 6;
          } else { p.cd.shield = 0.4; }
        } else if (skinLv > 0) {
          var sCost = 6 * (p.costMult || 1);
          if (p.essence >= sCost) {
            p.essence -= sCost;
            p.shield = Math.min((p.shield || 0) + skinLv * 9, p.maxHp * 0.6);
            p.cd.shield = 8;
          } else { p.cd.shield = 0.4; }
        }
      }

      // 月道蛊：月光蛊 / 月芒蛊 / 血月蛊（同时只触发最高级的一只；被杀招占用时不触发）
      p.moonCd = (p.moonCd || 0) - dt;
      if (p.moonCd <= 0 && ent.enemies.length > 0) {
        var moonLv = FY2.Build.level(p, 'moonlight');
        var mangLv = FY2.Build.level(p, 'yuemang');
        var bloodMoonLv = FY2.Build.level(p, 'xueyue');
        var target = this.nearestEnemy(640);
        var ang = target ? Math.atan2(target.y - p.y, target.x - p.x) : p.facing;
        var xgBonus = p.moonDmgBonus || 0;
        if (bloodMoonLv > 0) {
          var costX = 10 * (p.costMult || 1);
          if (p.essence >= costX) {
            p.essence -= costX;
            var dmgX = (48 + bloodMoonLv * 10) * p.dmgMult * (1 + xgBonus);
            for (var bx = -1; bx <= 1; bx++) {
              var a2 = ang + bx * 0.05;
              ent.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(a2) * 560, vy: Math.sin(a2) * 560, r: 10, dmg: dmgX, life: 1.7, pierce: 3, hitIds: [], kind: 'bloodmoon', heal: 1 });
            }
            // 血月蛊：每次命中额外耗 2 真元（消耗较高，维持高输出代价）
            p.moonCd = 0.7;
            FY2.Audio.moon();
          } else { p.moonCd = 0.2; }
        } else if (mangLv > 0) {
          var costM = 7 * (p.costMult || 1);
          if (p.essence >= costM) {
            p.essence -= costM;
            var dmgM = (34 + mangLv * 8) * p.dmgMult * (1 + xgBonus);
            for (var bm = -1; bm <= 1; bm += 2) {
              var a3 = ang + bm * 0.05;
              ent.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(a3) * 560, vy: Math.sin(a3) * 560, r: 9, dmg: dmgM, life: 1.6, pierce: 2, hitIds: [] });
            }
            p.moonCd = 0.7;
            FY2.Audio.moon();
          } else { p.moonCd = 0.2; }
        } else if (moonLv > 0) {
          var cost = Math.max(1.5, 4 * (p.costMult || 1));
          if (p.essence >= cost) {
            p.essence -= cost;
            var dmg = (22 + moonLv * 6) * p.dmgMult * (1 + xgBonus);
            ent.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(ang) * 520, vy: Math.sin(ang) * 520, r: 9, dmg: dmg, life: 1.6, pierce: moonLv >= 5 ? 3 : 1, hitIds: [] });
            p.moonCd = 0.62;
            FY2.Audio.moon();
          } else { p.moonCd = 0.2; }
        }
      }

      // 血气蛊：消耗自身气血发射追踪血刃，气血不足不发动
      var xueqiLv = FY2.Build.level(p, 'xueqi');
      if (xueqiLv > 0 && ent.enemies.length > 0) {
        p.cd.xueqi = (p.cd.xueqi || 0) - dt;
        if (p.cd.xueqi <= 0) {
          var hpCost = p.maxHp * 0.03;
          if (p.hp > hpCost * 1.5) {
            p.hp -= hpCost;
            var t2 = this.nearestEnemy(700);
            var ang2 = t2 ? Math.atan2(t2.y - p.y, t2.x - p.x) : p.facing;
            ent.projectiles.push({
              x: p.x, y: p.y, vx: Math.cos(ang2) * 480, vy: Math.sin(ang2) * 480,
              r: 8, dmg: (18 + xueqiLv * 5) * p.dmgMult, life: 2.0, pierce: 1, hitIds: [], kind: 'blood', homing: t2 || null, speed: 480
            });
            p.cd.xueqi = 2.0;
            FY2.Audio.hit();
          } else { p.cd.xueqi = 0.5; }
        }
      }

      /* ===== 自由构筑：扩展蛊虫与杀招 ===== */
      // 月痕蛊：命中叠月痕，3 层引爆
      var yuehenLv = FY2.Build.level(p, 'yuehen');
      if (yuehenLv > 0 && ent.enemies.length > 0) {
        p.cd.yuehen = (p.cd.yuehen || 0) - dt;
        if (p.cd.yuehen <= 0) {
          var cY = 3 * (p.costMult || 1);
          if (p.essence >= cY) {
            p.essence -= cY;
            var tY = this.nearestEnemy(640);
            var angY = tY ? Math.atan2(tY.y - p.y, tY.x - p.x) : p.facing;
            ent.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(angY) * 500, vy: Math.sin(angY) * 500, r: 8, dmg: (14 + yuehenLv * 3) * p.dmgMult, life: 1.5, pierce: 1, hitIds: [], kind: 'moonmark', markDmg: (26 + yuehenLv * 8) * p.dmgMult });
            p.cd.yuehen = 1.5;
          } else { p.cd.yuehen = 0.3; }
        }
      }
      // 月影蛊：周期生成追踪月影
      var yueyingLv = FY2.Build.level(p, 'yueying');
      if (yueyingLv > 0 && ent.enemies.length > 0) {
        p.cd.yueying = (p.cd.yueying || 0) - dt;
        if (p.cd.yueying <= 0) {
          var cYY = 7 * (p.costMult || 1);
          if (p.essence >= cYY) {
            p.essence -= cYY;
            var countYY = yueyingLv >= 5 ? 2 : 1;
            for (var yi = 0; yi < countYY; yi++) {
              var tYY = this.nearestEnemy(700);
              ent.projectiles.push({ x: p.x, y: p.y, vx: 0, vy: 0, r: 8, dmg: (20 + yueyingLv * 7) * p.dmgMult, life: 2.8, pierce: 1, hitIds: [], kind: 'shadow', homing: tYY || null, speed: 420 });
            }
            p.cd.yueying = 5;
          } else { p.cd.yueying = 0.4; }
        }
      }
      // 岩甲蛊：周期护盾；破盾冲击
      var yanjiaLv = FY2.Build.level(p, 'yanjia');
      if (yanjiaLv > 0) {
        p.cd.yanjia = (p.cd.yanjia || 0) - dt;
        if (p.cd.yanjia <= 0) {
          var cR = 6 * (p.costMult || 1);
          if (p.essence >= cR) {
            p.essence -= cR;
            p.shield = Math.min((p.shield || 0) + yanjiaLv * 10, p.maxHp * 0.6);
            p.cd.yanjia = 8;
          } else p.cd.yanjia = 0.4;
        }
      }
      // 血刃蛊：耗气血发血刃，低血增伤
      var xuerenLv = FY2.Build.level(p, 'xueren');
      if (xuerenLv > 0 && ent.enemies.length > 0) {
        p.cd.xueren = (p.cd.xueren || 0) - dt;
        if (p.cd.xueren <= 0) {
          var hpCostR = p.maxHp * 0.025;
          if (p.hp > hpCostR * 1.5) {
            p.hp -= hpCostR;
            var tR = this.nearestEnemy(640);
            var angR = tR ? Math.atan2(tR.y - p.y, tR.x - p.x) : p.facing;
            var lowBonus = (p.hp / p.maxHp) < 0.4 ? 1.5 : 1;
            ent.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(angR) * 540, vy: Math.sin(angR) * 540, r: 9, dmg: (34 + xuerenLv * 9) * p.dmgMult * lowBonus, life: 1.6, pierce: 2, hitIds: [], kind: 'blood' });
            p.cd.xueren = 1.4;
          } else p.cd.xueren = 0.4;
        }
      }
      // 血雾蛊：6 秒持续血雾
      var xuewuLv = FY2.Build.level(p, 'xuewu');
      if (xuewuLv > 0) {
        if (p.cd.xuewuCloud > 0) {
          p.cd.xuewuCloud -= dt;
          p.cd.xuewuTick = (p.cd.xuewuTick || 0) - dt;
          if (p.cd.xuewuTick <= 0) {
            p.cd.xuewuTick = 0.5;
            var wuRad = 100 + xuewuLv * 10;
            for (var wi = ent.enemies.length - 1; wi >= 0; wi--) {
              var eW = ent.enemies[wi];
              if (U.dist(eW.x, eW.y, p.x, p.y) < wuRad + eW.r) this.damageEnemy(eW, (8 + xuewuLv * 4) * p.dmgMult * 0.5, '#ff9aa8');
            }
          }
        } else {
          p.cd.xuewu2 = (p.cd.xuewu2 || 0) - dt;
          if (p.cd.xuewu2 <= 0) {
            var cW = 8 * (p.costMult || 1);
            if (p.essence >= cW) {
              p.essence -= cW;
              p.cd.xuewuCloud = 6;
              p.cd.xuewuTick = 0;
              p.cd.xuewu2 = 9;
            } else p.cd.xuewu2 = 0.4;
          }
        }
      }
      // 念蛊：念珠标记目标（受伤加成）
      var nianguLv = FY2.Build.level(p, 'niangu');
      if (nianguLv > 0 && ent.enemies.length > 0) {
        p.cd.niangu = (p.cd.niangu || 0) - dt;
        if (p.cd.niangu <= 0) {
          var cN = 3 * (p.costMult || 1);
          if (p.essence >= cN) {
            p.essence -= cN;
            var tN = this.nearestEnemy(640);
            var angN = tN ? Math.atan2(tN.y - p.y, tN.x - p.x) : p.facing;
            ent.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(angN) * 520, vy: Math.sin(angN) * 520, r: 8, dmg: (22 + nianguLv * 7) * p.dmgMult, life: 1.6, pierce: 1, hitIds: [], kind: 'mind', markPct: nianguLv * 0.04 });
            p.cd.niangu = 1.6;
          } else p.cd.niangu = 0.3;
        }
      }
      // 迷魂蛊：近身减速
      var mihunLv = FY2.Build.level(p, 'mihun');
      if (mihunLv > 0 && ent.enemies.length > 0) {
        p.cd.mihun = (p.cd.mihun || 0) - dt;
        if (p.cd.mihun <= 0) {
          var cMi = 6 * (p.costMult || 1);
          if (p.essence >= cMi) {
            p.essence -= cMi;
            var mRad = 150;
            var mDur = 1.5 + mihunLv * 0.3;
            for (var mi = 0; mi < ent.enemies.length; mi++) {
              var eM = ent.enemies[mi];
              if (U.dist(eM.x, eM.y, p.x, p.y) < mRad + eM.r) {
                eM.slowTimer = Math.max(eM.slowTimer || 0, mDur);
                eM.marked = true;
              }
            }
            ent.particles.push({ x: p.x, y: p.y, r: mRad * 0.45, life: 0.4, color: '#c9a66b' });
            p.cd.mihun = 5;
          } else p.cd.mihun = 0.4;
        }
      }

      // 杀招：月华千刃（每 1 秒 5 道穿透月刃，命中叠月痕，3 层引爆）
      if (this.hasKill('yue_hua_qian_ren')) {
        p.cd.killMoon = (p.cd.killMoon || 0) - dt;
        if (p.cd.killMoon <= 0 && ent.enemies.length > 0) {
          var cK1 = 8 * (p.costMult || 1);
          if (p.essence >= cK1) {
            p.essence -= cK1;
            var tK1 = this.nearestEnemy(700);
            var aK1 = tK1 ? Math.atan2(tK1.y - p.y, tK1.x - p.x) : p.facing;
            for (var kk = -2; kk <= 2; kk++) {
              var ak = aK1 + kk * 0.03;
              ent.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(ak) * 580, vy: Math.sin(ak) * 580, r: 10, dmg: (32 + (p.bag.moonlight || 5) * 6) * p.dmgMult, life: 1.8, pierce: 3, hitIds: [], kind: 'killmoon', markDmg: 48 * p.dmgMult });
            }
            p.cd.killMoon = 1.0;
            FY2.Audio.moon();
          } else p.cd.killMoon = 0.3;
        }
      }
      // 杀招：万念囚笼（每 7 秒持续 3 秒控制领域，领域内敌人受控并持续受伤）
      if (this.hasKill('wan_nian_qiu_long')) {
        if (p.cd.killCage > 0) {
          p.cd.killCage -= dt;
          p.cd.killCageTick = (p.cd.killCageTick || 0) - dt;
          if (p.cd.killCageTick <= 0) {
            p.cd.killCageTick = 0.4;
            for (var ci = ent.enemies.length - 1; ci >= 0; ci--) {
              var eC = ent.enemies[ci];
              if (U.dist(eC.x, eC.y, p.x, p.y) < 190 + eC.r) {
                eC.slowTimer = Math.max(eC.slowTimer || 0, 0.8);
                eC.marked = true;
                this.damageEnemy(eC, 30 * p.dmgMult, '#c9a66b');
              }
            }
            // 念珠追击：每秒向最近敌人追加一枚自动命中念珠
            p.cd.killCageBolt = (p.cd.killCageBolt || 0) - dt;
            if (p.cd.killCageBolt <= 0) {
              p.cd.killCageBolt = 0.4;
              var tC = this.nearestEnemy(700);
              if (tC) this.damageEnemy(tC, 34 * p.dmgMult, '#e8dfc7');
            }
          }
        } else {
          p.cd.killCage2 = (p.cd.killCage2 || 0) - dt;
          if (p.cd.killCage2 <= 0 && ent.enemies.length > 0) {
            var cK4 = 10 * (p.costMult || 1);
            if (p.essence >= cK4) {
              p.essence -= cK4;
              p.cd.killCage = 3;
              p.cd.killCageTick = 0;
              p.cd.killCage2 = 7;
              ent.particles.push({ x: p.x, y: p.y, r: 80, life: 0.5, color: '#c9a66b' });
            } else p.cd.killCage2 = 0.4;
          }
        }
      }
      // 杀招：血海狂潮（每 3 秒消耗当前气血 5% 释放血刃，击杀蓄血气，满额回血）
      if (this.hasKill('xue_hai_kuang_chao')) {
        p.cd.killBlood = (p.cd.killBlood || 0) - dt;
        if (p.cd.killBlood <= 0 && ent.enemies.length > 0) {
          var costBlood = (p.hp || 1) * 0.05;
          if (p.hp > costBlood * 2) {
            p.hp -= costBlood;
            var tB = this.nearestEnemy(700);
            var aB = tB ? Math.atan2(tB.y - p.y, tB.x - p.x) : p.facing;
            for (var bb = -1; bb <= 1; bb++) {
              var ab = aB + bb * 0.05;
              ent.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(ab) * 560, vy: Math.sin(ab) * 560, r: 10, dmg: (70 + (p.bag.xueqi || 5) * 10) * p.dmgMult, life: 1.7, pierce: 3, hitIds: [], kind: 'blood' });
            }
            // 满额回血爆发：每 5 次释放触发一次蓄血回复
            p.cd.killBloodCharge = (p.cd.killBloodCharge || 0) + 1;
            if (p.cd.killBloodCharge >= 5) {
              p.cd.killBloodCharge = 0;
              p.hp = Math.min(p.maxHp, p.hp + p.maxHp * 0.03);
            }
            p.cd.killBlood = 2.2;
          } else p.cd.killBlood = 0.5;
        }
      }
      // 杀招：月照万念（每 1.3 秒月刃命中生成念珠，在附近敌人间跳跃）
      if (this.hasKill('yue_zhao_wan_nian')) {
        p.cd.killMoonMind = (p.cd.killMoonMind || 0) - dt;
        if (p.cd.killMoonMind <= 0 && ent.enemies.length > 0) {
          var cKM = 7 * (p.costMult || 1);
          if (p.essence >= cKM) {
            p.essence -= cKM;
            var tKM = this.nearestEnemy(700);
            var aKM = tKM ? Math.atan2(tKM.y - p.y, tKM.x - p.x) : p.facing;
            for (var kmj = -1; kmj <= 1; kmj++) {
              var aKM2 = aKM + kmj * 0.04;
              ent.projectiles.push({ x: p.x, y: p.y, vx: Math.cos(aKM2) * 540, vy: Math.sin(aKM2) * 540, r: 9, dmg: (36 + (p.bag.moonlight || 5) * 6.5) * p.dmgMult, life: 1.7, pierce: 2, hitIds: [], kind: 'moonmind', chainDmg: 34 * p.dmgMult });
            }
            p.cd.killMoonMind = 1.5;
          } else p.cd.killMoonMind = 0.3;
        }
      }

      // 刷怪
      if (ent.spawnQueue.length > 0) {
        ent.spawnTimer -= dt;
        if (ent.spawnTimer <= 0) {
          this.spawnEnemy(ent.spawnQueue.shift());
          ent.spawnTimer = 0.5;
        }
      } else if (ent.enemies.length === 0 && !ent.roomCleared) {
        if (def.type === 'exam') {
          if (ent.activeExam && !ent.activeExam.finished) this.clearRoom();
        } else if (def.waves) {
          if (ent.waveIndex < def.waves.length - 1) this.startNextWave();
          else this.clearRoom();
        }
      }

      // 投射物
      for (var i = ent.projectiles.length - 1; i >= 0; i--) {
        var pr = ent.projectiles[i];
        // 追踪（血气蛊血刃）
        if (pr.homing && pr.homing.hp > 0) {
          var ha = Math.atan2(pr.homing.y - pr.y, pr.homing.x - pr.x);
          var hvx = Math.cos(ha) * (pr.speed || 480), hvy = Math.sin(ha) * (pr.speed || 480);
          pr.vx += (hvx - pr.vx) * Math.min(1, dt * 6);
          pr.vy += (hvy - pr.vy) * Math.min(1, dt * 6);
        }
        pr.x += pr.vx * dt; pr.y += pr.vy * dt; pr.life -= dt;
        if (pr.life <= 0) { ent.projectiles.splice(i, 1); continue; }
        for (var j = ent.enemies.length - 1; j >= 0; j--) {
          var e = ent.enemies[j];
          if (pr.hitIds.indexOf(e) >= 0) continue;
          if (U.dist(pr.x, pr.y, e.x, e.y) < e.r + pr.r) {
            pr.hitIds.push(e);
            var finalDmg = pr.dmg;
            // 标记增伤（念蛊）与慧心蛊：对受控/标记敌人伤害提升
            if (e.slowTimer > 0 || e.marked) {
              finalDmg *= 1 + (p.controlledBonus || 0) + (e.markPct || 0);
            }
            this.damageEnemy(e, finalDmg, pr.kind === 'blood' ? '#ff7d8a' : pr.kind === 'bloodmoon' || pr.kind === 'killmoon' ? '#ff9aa8' : pr.kind === 'moonmark' ? '#c9a66b' : pr.kind === 'mind' || pr.kind === 'moonmind' ? '#e8dfc7' : undefined);
            if (pr.kind === 'bloodmoon' && pr.heal) {
              p.hp = Math.min(p.maxHp, p.hp + pr.heal);
            }
            // 月痕 / 月华千刃：命中叠层，3 层引爆
            if (pr.kind === 'moonmark' || pr.kind === 'killmoon' || pr.kind === 'moonmind') {
              e.marks = (e.marks || 0) + 1;
              if (e.marks >= 3) {
                e.marks = 0;
                this.damageEnemy(e, (pr.markDmg || 30) * 1.0, '#ffd966');
              }
            }
            // 月照万念：命中时念珠跳跃至附近敌人
            if (pr.kind === 'moonmind' && pr.chainDmg && !pr.chained) {
              pr.chained = true;
              var near = this.nearestEnemyExcept(e, 260);
              if (near) this.damageEnemy(near, pr.chainDmg, '#e8dfc7');
            }
            // 念蛊标记
            if (pr.kind === 'mind' && pr.markPct) {
              e.marked = true;
              e.markPct = Math.max(e.markPct || 0, pr.markPct);
            }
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
          if (this.entities !== ent || ent.duelLost || this.mode === 'dead') return;
          ent.enemyProjectiles.splice(m, 1);
        }
      }

      // 敌人 AI
      for (var n = ent.enemies.length - 1; n >= 0; n--) {
        var en = ent.enemies[n];
        if (!en) continue;
        if (en.hitFlash > 0) en.hitFlash -= dt;
        if (en.shield > 0) en.shield = Math.max(0, en.shield - dt * 2);
        if (en.def.ai === 'static') continue; // 石靶：不移动、不攻击
        var dx = p.x - en.x, dy = p.y - en.y;
        var d = Math.hypot(dx, dy) || 1;
        var nx = dx / d, ny = dy / d;
        var ai = en.def.ai;
        if (ai === 'ranged' || ai === 'ranged_elite') {
          // 同窗/方正：远程射击 + 保持距离
          if (!en.shootTimer) en.shootTimer = 1 + U.nextRand(run) * 1.2;
          en.shootTimer -= dt;
          if (d > 210) { en.x += nx * en.speed * dt; en.y += ny * en.speed * dt; }
          else if (d < 130) { en.x -= nx * en.speed * 0.7 * dt; en.y -= ny * en.speed * 0.7 * dt; }
          if (en.shootTimer <= 0 && d < 520) {
            en.shootTimer = en.def.shootCd || 1.6;
            ent.enemyProjectiles.push({ x: en.x, y: en.y, vx: nx * (en.def.projectileSpeed || 260), vy: ny * (en.def.projectileSpeed || 260), r: 6, dmg: en.def.projectileDmg || 10, life: 2.4, color: '#c9a66b' });
          }
          if (ai === 'ranged_elite') {
            // 方正：周期性蓄力冲锋
            en.aiTimer -= dt;
            if (en.aiTimer <= 0 && en.chargeState === 0) {
              en.chargeState = 1; en.chargeTimer = en.def.chargeWindup || 0.6;
              en.chargeVx = nx; en.chargeVy = ny; en.aiTimer = en.def.chargeCd || 4.5;
            }
            if (en.chargeState === 1) {
              en.chargeTimer -= dt;
              if (en.chargeTimer <= 0) {
                en.chargeState = 2; en.chargeTimer = 0.45;
                en.chargeVx *= en.def.chargeSpeed || 420; en.chargeVy *= en.def.chargeSpeed || 420;
              }
            } else if (en.chargeState === 2) {
              en.x += en.chargeVx * dt; en.y += en.chargeVy * dt;
              en.chargeTimer -= dt;
              if (en.chargeTimer <= 0) en.chargeState = 0;
            }
            // 白凝冰：二阶段扇形冰弹，三阶段环形冰弹（护盾由 onEnemyPhase 赋予）
            if (en.type === 'bai_ningbing' && en.phase >= 1) {
              en.iceCd = (en.iceCd === undefined ? 2.2 : en.iceCd) - dt;
              if (en.iceCd <= 0) {
                en.iceCd = en.phase >= 2 ? 1.6 : 2.6;
                var iceCount = en.phase >= 2 ? 12 : 5;
                for (var ic = 0; ic < iceCount; ic++) {
                  var ia = en.phase >= 2 ? (ic / iceCount) * Math.PI * 2 + this.time
                    : Math.atan2(p.y - en.y, p.x - en.x) + (ic - (iceCount - 1) / 2) * 0.2;
                  ent.enemyProjectiles.push({
                    x: en.x, y: en.y,
                    vx: Math.cos(ia) * (en.phase >= 2 ? 250 : 290),
                    vy: Math.sin(ia) * (en.phase >= 2 ? 250 : 290),
                    r: 8, dmg: 14 + run.player.rank * 2, life: 2.4, color: '#9fd8f2'
                  });
                }
              }
            }
          }
        } else if (ai === 'charge' || ai === 'boss') {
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
          if (ai === 'boss') {
            en.ringTimer -= dt;
            if (en.ringTimer <= 0) {
              en.ringTimer = (en.phase >= 2 ? 1.8 : en.phase >= 1 ? 2.8 : (en.def.ringCd || 4.2));
              var bolts = en.phase >= 2 ? 14 : 10;
              for (var b = 0; b < bolts; b++) {
                var ba = (b / bolts) * Math.PI * 2 + this.time;
                ent.enemyProjectiles.push({ x: en.x, y: en.y, vx: Math.cos(ba) * 230, vy: Math.sin(ba) * 230, r: 7, dmg: 14 + run.player.rank * 2, life: 2.4, color: '#8cc8e8' });
              }
              if (en.phase >= 1) {
                // 第二阶段：十字弹幕
                for (var cb = 0; cb < 4; cb++) {
                  var ca = cb * Math.PI / 2 + this.time * 0.5;
                  ent.enemyProjectiles.push({ x: en.x, y: en.y, vx: Math.cos(ca) * 300, vy: Math.sin(ca) * 300, r: 8, dmg: 16 + run.player.rank * 2, life: 2.0, color: '#c9a66b' });
                }
              }
            }
          }
        } else if (ai === 'skittish') {
          // 野鹿：见人便逃；被逼到地图边缘时蓄力冲撞（可捕捉，非致命）
          if (en.fleeCd === undefined) en.fleeCd = 1.2;
          if (en.fleeState === 0) {
            en.fleeCd -= dt;
            // 远离玩家逃跑，受击（hitFlash）也会惊走
            var edge = Math.hypot(en.x, en.y);
            var atEdge = edge > map.r - en.r - 90;
            if (atEdge && en.fleeCd <= 0) {
              en.fleeState = 1;
              en.fleeTimer = en.def.chargeWindup || 0.45;
              en.fleeVx = nx; en.fleeVy = ny;
              en.fleeCd = (en.def.chargeCd || 3.2);
            } else {
              en.x -= nx * en.speed * dt;
              en.y -= ny * en.speed * dt;
            }
          } else {
            en.fleeTimer -= dt;
            if (en.fleeTimer <= 0) {
              en.fleeState = 0;
              en.x += en.fleeVx * (en.def.chargeSpeed || 430) * 0.25;
              en.y += en.fleeVy * (en.def.chargeSpeed || 430) * 0.25;
            } else {
              en.x += en.fleeVx * 40 * dt; en.y += en.fleeVy * 40 * dt;
            }
          }
          if (en.hitFlash > 0 && en.fleeState === 0) {
            // 受击惊走：立刻反向拉开
            en.x -= nx * 160 * dt; en.y -= ny * 160 * dt;
          }
        } else if (ai === 'leap') {
          // 石猴：蓄力后跳到玩家位置，落地范围伤害
          if (en.leapState === 0) {
            en.leapTimerCd -= dt;
            if (en.leapTimerCd <= 0 && d < 300) {
              en.leapState = 1;
              en.leapTimer = en.def.leapWindup || 0.55;
              en.leapTargetX = p.x; en.leapTargetY = p.y;
            } else {
              en.x += nx * en.speed * dt; en.y += ny * en.speed * dt;
            }
          } else if (en.leapState === 1) {
            en.leapTimer -= dt;
            if (en.leapTimer <= 0) {
              en.x = en.leapTargetX; en.y = en.leapTargetY;
              en.leapState = 0;
              en.leapTimerCd = en.def.leapCd || 2.8;
              var lr = en.def.leapRadius || 70;
              if (U.dist(en.x, en.y, p.x, p.y) < lr + 17) this.damagePlayer(en.dmg);
              ent.particles.push({ x: en.x, y: en.y, r: lr * 0.5, life: 0.4, color: '#c7c2b4' });
            }
          }
        } else if (ai === 'monkey_king') {
          // 石猴王：跳砸 + 投石 + 阶段护盾
          if (en.leapState === 0) {
            en.leapTimerCd -= dt;
            en.rockTimer -= dt;
            if (en.rockTimer <= 0) {
              en.rockTimer = en.phase >= 2 ? 1.3 : (en.def.rockCd || 2.4);
              var rocks = en.phase >= 2 ? 5 : 3;
              for (var rb = 0; rb < rocks; rb++) {
                var ra = Math.atan2(p.y - en.y, p.x - en.x) + (rb - (rocks - 1) / 2) * 0.28;
                ent.enemyProjectiles.push({ x: en.x, y: en.y, vx: Math.cos(ra) * (en.def.rockSpeed || 300), vy: Math.sin(ra) * (en.def.rockSpeed || 300), r: 10, dmg: 16 + run.player.rank * 2, life: 2.2, color: '#9aa59f' });
              }
            }
            if (en.leapTimerCd <= 0 && d < 340) {
              en.leapState = 1;
              en.leapTimer = en.def.leapWindup || 0.6;
              en.leapTargetX = p.x; en.leapTargetY = p.y;
            } else {
              en.x += nx * en.speed * dt; en.y += ny * en.speed * dt;
            }
          } else {
            en.leapTimer -= dt;
            if (en.leapTimer <= 0) {
              en.x = en.leapTargetX; en.y = en.leapTargetY;
              en.leapState = 0;
              en.leapTimerCd = en.phase >= 2 ? 1.5 : (en.def.leapCd || 2.6);
              var lr2 = en.def.leapRadius || 95;
              if (U.dist(en.x, en.y, p.x, p.y) < lr2 + 17) this.damagePlayer(en.dmg);
              ent.particles.push({ x: en.x, y: en.y, r: lr2 * 0.5, life: 0.4, color: '#c7c2b4' });
            }
          }
        } else {
          en.x += nx * en.speed * dt; en.y += ny * en.speed * dt;
        }
        var clamped = U.clampToMap(map, en.x, en.y, en.r);
        en.x = clamped[0]; en.y = clamped[1];
        if (U.dist(en.x, en.y, p.x, p.y) < en.r + 17 - 4) this.damagePlayer(en.dmg);
        if (this.entities !== ent || ent.duelLost || this.mode === 'dead') return;
      }

      // 经验球（聚灵蛊提升拾取范围与感悟）
      for (var o = ent.orbs.length - 1; o >= 0; o--) {
        var orb = ent.orbs[o];
        var odx = p.x - orb.x, ody = p.y - orb.y;
        var od = Math.hypot(odx, ody);
        var pRange = 155 * (1 + ((p.pickupRange || 1) - 1));
        if (od < pRange) { var pull = (1 - od / pRange) * 440 + 120; orb.x += (odx / (od || 1)) * pull * dt; orb.y += (ody / (od || 1)) * pull * dt; }
        if (od < 17 + 12) {
          this.addXp(orb.xp * (p.xpMult || 1));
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

    nearestEnemy: function (maxRange, exclude) {
      var best = null, bestD = maxRange || 640;
      var arr = this.entities.enemies, p = this.run.player;
      for (var i = 0; i < arr.length; i++) {
        if (exclude && arr[i] === exclude) continue;
        var d = U.dist(arr[i].x, arr[i].y, p.x, p.y);
        if (d < bestD) { bestD = d; best = arr[i]; }
      }
      return best;
    },

    nearestEnemyExcept: function (exclude, maxRange) {
      return this.nearestEnemy(maxRange || 640, exclude);
    }
  };

  /* 供 Node 自测直接使用 */
  FY2._internal = FY2._internal || {};
})(typeof window !== 'undefined' ? window : globalThis);
