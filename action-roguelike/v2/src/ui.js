/* 蛊真人：春秋重来 2.0 — DOM 界面绑定 */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};
  var U = FY2.util, G = FY2.Game, Save = FY2.Save;
  var $ = function (id) { return document.getElementById(id); };

  var UI = FY2.UI = {
    hudTick: 0,
    toastTimer: null,
    settings: null,

    show: function (id) { var el = $(id); if (el) el.classList.remove('hidden'); },
    hide: function (id) { var el = $(id); if (el) el.classList.add('hidden'); },
    hideAllOverlays: function () {
      ['screen-archive', 'screen-settings', 'screen-kaiqiao', 'screen-dialogue', 'screen-choices',
        'screen-refine', 'screen-pause', 'screen-dead', 'screen-end', 'screen-title'].forEach(function (id) {
          UI.hide(id);
        });
    },

    toast: function (msg) {
      var el = $('toast');
      if (!el) return;
      el.textContent = msg;
      el.classList.add('show');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
    },

    init: function () {
      var self = this;
      this.settings = Save.loadSettings();
      FY2.Audio.setMuted(this.settings.muted);
      var muteBox = $('set-mute');
      if (muteBox) muteBox.checked = !!this.settings.muted;
      $('btn-mute').textContent = this.settings.muted ? '×' : '♪';

      // 标题菜单
      $('btn-start-origin').addEventListener('click', function () { self.startRun('origin'); });
      $('btn-start-fate').addEventListener('click', function () { self.startRun('fate'); });
      $('btn-continue').addEventListener('click', function () { self.continueRun(); });
      $('btn-archive').addEventListener('click', function () { self.openArchive(); });
      $('btn-settings').addEventListener('click', function () { self.openSettings(); });
      $('btn-archive-close').addEventListener('click', function () { self.hide('screen-archive'); self.show('screen-title'); });
      $('btn-settings-close').addEventListener('click', function () { self.hide('screen-settings'); self.show('screen-title'); });
      if (muteBox) muteBox.addEventListener('change', function () { self.toggleMute(muteBox.checked); });

      $('btn-kaiqiao-close').addEventListener('click', function () { self.hide('screen-kaiqiao'); self.refreshHud(true); });
      $('btn-dialogue-next').addEventListener('click', function () { G.advanceDialogue(); });
      $('screen-dialogue').addEventListener('click', function (e) { if (e.target.id !== 'btn-dialogue-next') G.advanceDialogue(); });

      $('btn-resume').addEventListener('click', function () { self.togglePause(); });
      $('btn-save').addEventListener('click', function () { G.saveCheckpoint(); self.toast('已保存进度'); });
      $('btn-restart-pause').addEventListener('click', function () { self.hideAllOverlays(); self.startRun(G.run ? G.run.mode : 'origin'); });
      $('btn-to-title').addEventListener('click', function () { self.toTitle(); });

      $('btn-retry').addEventListener('click', function () { self.hideAllOverlays(); self.startRun(G.run ? G.run.mode : 'origin'); });
      $('btn-dead-title').addEventListener('click', function () { self.toTitle(); });
      $('btn-end-title').addEventListener('click', function () { self.toTitle(); });
      $('btn-pause').addEventListener('click', function () { self.togglePause(); });
      $('btn-mute').addEventListener('click', function () { self.toggleMute(!self.settings.muted); });

      // 键盘事件（对话/选择中空格也可推进）
      root.addEventListener('keydown', function (e) {
        if (e.key === ' ' && G.mode === 'dialogue') { e.preventDefault(); G.advanceDialogue(); }
      });

      G.on('roomEnter', function () { self.refreshHud(true); });
      G.on('dialogueOpen', function (d) { self.showDialogue(d); });
      G.on('dialogueClose', function () { self.hide('screen-dialogue'); });
      G.on('choicesOpen', function (d) { self.showChoices(d); });
      G.on('refineOpen', function (d) { self.showRefine(d); });
      G.on('kaiqiao', function (ap) { self.showKaiqiao(ap); });
      G.on('playerDead', function () { self.showDead(); });
      G.on('rebirth', function () { self.toast('春秋蝉 · 逆流重来'); });
      G.on('toast', function (msg) { self.toast(msg); });
      G.on('roomCleared', function (def) { self.toast('房间已清场'); });
      G.on('saved', function () { self.refreshSaveHint(); });

      this.refreshSaveHint();
      this.refreshHud(true);
    },

    startRun: function (mode) {
      FY2.Audio.unlock();
      this.hideAllOverlays();
      $('hud').classList.remove('hidden');
      if (this.isTouch()) $('touch-controls').classList.add('active');
      G.newRun(mode);
      G.enterRoom('rebirth');
      this.refreshHud(true);
    },

    continueRun: function () {
      if (!G.loadSaved()) { this.toast('没有可继续的存档'); return; }
      FY2.Audio.unlock();
      this.hideAllOverlays();
      $('hud').classList.remove('hidden');
      if (this.isTouch()) $('touch-controls').classList.add('active');
      G.enterRoom(G.run.roomId);
      this.refreshHud(true);
    },

    toTitle: function () {
      G.mode = 'title';
      $('hud').classList.add('hidden');
      $('touch-controls').classList.remove('active');
      this.hideAllOverlays();
      this.show('screen-title');
      this.refreshSaveHint();
    },

    refreshSaveHint: function () {
      var saved = Save.loadGame();
      var btn = $('btn-continue');
      var hint = $('save-hint');
      if (saved && saved.run) {
        if (btn) btn.disabled = false;
        if (hint) hint.textContent = '已有存档：' + (FY2.Game.roomDef(saved.run.roomId) || {}).title + ' · 第 ' + saved.run.player.rank + ' 转';
      } else {
        if (btn) btn.disabled = true;
        if (hint) hint.textContent = '暂无存档，选择模式开始新的一世。';
      }
    },

    openArchive: function () {
      var arc = Save.loadArchive();
      var list = $('archive-list');
      list.innerHTML = '';
      if (!arc.entries.length) {
        var empty = document.createElement('div');
        empty.className = 'archive-empty';
        empty.textContent = '尚无前世记录。完成或结束一局后，会在此留下痕迹。';
        list.appendChild(empty);
      } else {
        arc.entries.forEach(function (en) {
          var div = document.createElement('div');
          div.className = 'archive-item';
          div.innerHTML = '<b>' + (en.aptitude || '未开窍') + '</b> · ' + (en.ending || '途中') + ' · 重生 ' + (en.rebirths || 0) + ' 次 · 第 ' + (en.rank || 1) + ' 转';
          list.appendChild(div);
        });
      }
      this.hide('screen-title');
      this.show('screen-archive');
    },

    openSettings: function () {
      this.hide('screen-title');
      this.show('screen-settings');
    },

    toggleMute: function (m) {
      this.settings.muted = !!m;
      FY2.Audio.setMuted(!!m);
      Save.saveSettings(this.settings);
      $('btn-mute').textContent = m ? '×' : '♪';
      var box = $('set-mute');
      if (box) box.checked = !!m;
    },

    togglePause: function () {
      if (G.mode === 'playing') {
        G.mode = 'paused';
        this.show('screen-pause');
      } else if (G.mode === 'paused') {
        G.mode = 'playing';
        this.hide('screen-pause');
      }
    },

    /* ---------- 对话 ---------- */
    showDialogue: function (d) {
      var line = d.lines[d.index];
      if (!line) return;
      $('dlg-who').textContent = line.who || '旁白';
      $('dlg-text').textContent = line.text || '';
      this.show('screen-dialogue');
    },

    /* ---------- 选项 ---------- */
    showChoices: function (d) {
      var self = this;
      $('choice-title').textContent = d.npc.name + ' · 抉择';
      var list = $('choice-list');
      list.innerHTML = '';
      d.choices.forEach(function (c) {
        var btn = document.createElement('button');
        btn.className = 'choice-card';
        var ok = G.condOk(c.cond);
        if (!ok) btn.classList.add('locked');
        btn.innerHTML = '<div class="cc-title">' + c.label + '</div><div class="cc-desc">' + (c.desc || '') + '</div>';
        if (ok) {
          btn.addEventListener('click', function () {
            G.choose(c);
            self.hide('screen-choices');
            G.mode = 'playing';
            G.entities.portal.open = G.checkPortalOpen();
            self.refreshHud(true);
          });
        }
        list.appendChild(btn);
      });
      this.show('screen-choices');
    },

    /* ---------- 炼蛊三选一 ---------- */
    showRefine: function (d) {
      var self = this;
      $('refine-sub').textContent = d.subtitle;
      $('refine-seal').textContent = '破境 · 炼蛊';
      var grid = $('refine-grid');
      grid.innerHTML = '';
      d.picks.forEach(function (pick) {
        var card = document.createElement('button');
        card.className = 'refine-card';
        if (pick.id === '_fallback_stones') {
          card.innerHTML = '<div class="rc-tag">兜底</div><div class="rc-title">元石 · 12</div><div class="rc-desc">诸蛊皆满，取元石以蓄后劲。</div><div class="rc-foot">点击领取</div>';
        } else if (pick.id === '_fallback_heal') {
          card.innerHTML = '<div class="rc-tag">兜底</div><div class="rc-title">调息 · 回复气血</div><div class="rc-desc">回复 35 气血。</div><div class="rc-foot">点击领取</div>';
        } else {
          var def = FY2.GU_DEFS[pick.id];
          var tag = pick.cur === 0 ? '新炼蛊虫' : '精炼 Lv.' + pick.cur + ' → Lv.' + (pick.cur + 1);
          card.innerHTML = '<div class="rc-tag">' + tag + '</div><div class="rc-title">' + def.icon + ' ' + def.name + '</div><div class="rc-desc">' + def.levelDesc(pick.cur + 1) + '</div><div class="rc-foot">点击炼化</div>';
        }
        card.addEventListener('click', function () {
          G.applyUpgrade(pick.id);
          self.hide('screen-refine');
          self.refreshHud(true);
        });
        grid.appendChild(card);
      });
      this.show('screen-refine');
    },

    /* ---------- 开窍 ---------- */
    showKaiqiao: function (ap) {
      $('kq-name').textContent = ap.name;
      $('kq-desc').textContent = '元海开窍，真元比例 ' + ap.ratio + '%（' + U.ratioText(ap.ratio) + '）。';
      $('kq-note').textContent = '希望蛊入体，元海如镜……';
      var bar = $('kq-bar');
      bar.style.width = '0%';
      this.show('screen-kaiqiao');
      $('btn-kaiqiao-close').classList.add('hidden');
      setTimeout(function () { bar.style.width = ap.ratio + '%'; }, 80);
      setTimeout(function () { $('btn-kaiqiao-close').classList.remove('hidden'); }, 950);
    },

    /* ---------- 死亡/结束 ---------- */
    showDead: function () {
      var run = G.run;
      $('dead-epitaph').textContent = run && run.rebirths > 0 ? '已逆流光阴 ' + run.rebirths + ' 次，然大势难违，来世再争。' : '春秋蝉未曾蓄满，青茅山月色如初。';
      this.recordArchive('命陨途中');
      this.show('screen-dead');
    },

    recordArchive: function (ending) {
      var run = G.run;
      if (!run) return;
      Save.addArchive({
        aptitude: run.player.aptitude ? run.player.aptitude.name : '未开窍',
        ending: ending,
        rebirths: run.rebirths || 0,
        rank: run.player.rank || 1,
        at: Date.now()
      });
    },

    /* ---------- HUD ---------- */
    refreshHud: function (force) {
      var G = FY2.Game, run = G.run;
      if (!run || !G.room) return;
      var p = run.player, def = G.room;
      var rank = p.rankName;
      $('ui-rank').textContent = rank;
      $('ui-hp-text').textContent = Math.max(0, Math.ceil(p.hp)) + ' / ' + Math.ceil(p.maxHp);
      $('ui-hp-bar').style.width = Math.max(0, Math.min(100, (p.hp / p.maxHp) * 100)) + '%';
      $('ui-essence-text').textContent = Math.floor(p.essence) + ' / ' + Math.ceil(p.maxEssence);
      $('ui-essence-bar').style.width = Math.max(0, Math.min(100, (p.essence / p.maxEssence) * 100)) + '%';
      $('ui-level').textContent = p.level;
      $('ui-xp-bar').style.width = Math.max(0, Math.min(100, (p.xp / p.xpNext) * 100)) + '%';
      $('ui-aptitude').textContent = p.aptitude ? (p.aptitude.name + ' ' + p.aptitude.ratio + '%') : '未开窍';
      $('ui-stones').textContent = p.stones;
      $('ui-materials').textContent = p.materials;
      $('ui-rebirths').textContent = run.rebirths;
      $('ui-room-title').textContent = def.title;
      $('ui-room-obj').textContent = this.objectiveText(def);
      $('ui-wave').textContent = '第一幕 · 魔性不改';

      // Boss 血条
      var boss = null;
      for (var i = 0; i < G.entities.enemies.length; i++) {
        if (G.entities.enemies[i].type === 'boss_wolf') { boss = G.entities.enemies[i]; break; }
      }
      if (boss) {
        $('boss-bar-wrap').classList.remove('hidden');
        $('ui-boss-name').textContent = boss.def.name;
        var pct = Math.max(0, Math.min(100, (boss.hp / boss.maxHp) * 100));
        $('ui-boss-hp').textContent = Math.ceil(pct) + '%';
        $('ui-boss-bar').style.width = pct + '%';
      } else {
        $('boss-bar-wrap').classList.add('hidden');
      }

      // 蛊槽
      var slots = $('ui-gu-slots');
      slots.innerHTML = '';
      Object.keys(p.gu).forEach(function (id) {
        var g = FY2.GU_DEFS[id];
        if (!g) return;
        var el = document.createElement('div');
        el.className = 'gu-slot';
        el.innerHTML = '<span class="gu-lv">Lv.' + p.gu[id] + '</span><span class="gu-ico">' + g.icon + '</span><span class="gu-nm">' + g.name + '</span>';
        slots.appendChild(el);
      });
      var cicada = document.createElement('button');
      cicada.type = 'button';
      var pct2 = Math.floor(p.cicadaCharge || 0);
      cicada.className = 'gu-slot cicada' + (pct2 >= 100 ? ' ready' : '');
      cicada.innerHTML = '<span class="gu-lv">' + (pct2 >= 100 ? '满' : pct2 + '%') + '</span><span class="gu-ico">蝉</span><span class="gu-nm">春秋蝉</span>';
      cicada.addEventListener('click', function () { G.tryCicada(); });
      slots.appendChild(cicada);
      $('touch-cicada-pct').textContent = pct2 + '%';
    },

    objectiveText: function (def) {
      if (!G.entities) return '';
      var ent = G.entities;
      if (ent.roomCleared) {
        var exit = G.pickExit(def);
        return exit ? '出口已开启：' + (exit.label || '继续') : '';
      }
      if (def.type === 'combat' || def.type === 'boss') {
        var left = ent.enemies.length + ent.spawnQueue.length;
        return (def.objective || '清除敌人') + '（剩余 ' + left + '）';
      }
      if (def.npcs && def.npcs.length) return '与 ' + def.npcs[0].name + ' 交互（F）';
      return '探索房间';
    },

    tick: function (dt) {
      if (FY2.Game.mode !== 'playing') return;
      this.hudTick += dt;
      if (this.hudTick > 0.1) { this.hudTick = 0; this.refreshHud(); }
    },

    isTouch: function () {
      return 'ontouchstart' in root || (root.navigator && root.navigator.maxTouchPoints > 0);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
