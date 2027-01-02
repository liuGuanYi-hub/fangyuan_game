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
        'screen-refine', 'screen-pause', 'screen-dead', 'screen-end', 'screen-title',
        'screen-build', 'screen-forge', 'screen-exam', 'screen-shop', 'screen-ending'].forEach(function (id) {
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

    /* 波次横幅：短暂提示当前波次（多波战斗房） */
    showWaveBanner: function (d) {
      var el = $('wave-banner');
      if (!el) return;
      if (!d || d.total <= 1) { el.classList.add('hidden'); return; }
      var text = $('wave-banner-text');
      if (text) text.textContent = '第 ' + (d.index + 1) + ' / ' + d.total + ' 波';
      el.classList.remove('hidden');
      el.classList.remove('show');
      void el.offsetWidth;
      el.classList.add('show');
      clearTimeout(this.waveBannerTimer);
      this.waveBannerTimer = setTimeout(function () { el.classList.remove('show'); }, 1300);
    },

    init: function () {
      var self = this;
      this.settings = Save.loadSettings();
      FY2.Audio.setMuted(this.settings.muted);
      var muteBox = $('set-mute');
      if (muteBox) muteBox.checked = !!this.settings.muted;
      $('btn-mute').textContent = this.settings.muted ? '×' : '♪';

      // 标题菜单
      $('btn-start-clan').addEventListener('click', function () { self.startRun('fate', 'clan'); });
      $('btn-heal').addEventListener('click', function () { G.tryHeal(); });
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
      $('btn-restart-pause').addEventListener('click', function () { self.hideAllOverlays(); self.startRun(G.run.mode, G.run.hero); });
      $('btn-to-title').addEventListener('click', function () { self.toTitle(); });

      $('btn-retry').addEventListener('click', function () { self.hideAllOverlays(); self.startRun(G.run.mode, G.run.hero); });
      $('btn-dead-title').addEventListener('click', function () { self.toTitle(); });
      $('btn-end-retry').addEventListener('click', function () { self.startRun(G.run.mode, G.run.hero); });
      $('btn-end-next').addEventListener('click', function () {
        if (G.mode !== 'chapter') return;
        // 第五幕终：走结局判定
        if (G.room && (G.room.ending || G.room.id === 'act5_end')) {
          self.hide('screen-end');
          if (typeof G.resolveEnding === 'function') G.resolveEnding();
          else self.toast('结局判定尚未就绪');
          return;
        }
        self.hide('screen-end');
        G.enterRoom(G.pickExit(G.room).to);
        G.saveCheckpoint();
      });
      G.on('chapterComplete', function () {
        var run = G.run;
        G.mode = 'chapter';
        G.saveCheckpoint();
        var sec = Math.floor(run.chapterTime);
        var build = run.player.equipped.filter(Boolean).map(function (id) { return FY2.GU_DEFS[id].name; });
        $('end-summary').textContent = (run.hero === 'clan' ? '古月族人' : '古月方源') +
          ' · ' + Math.floor(sec / 60) + ' 分 ' + sec % 60 + ' 秒 · 暂停 ' + Math.floor(run.pauseTime) + ' 秒' +
          '\n重生 ' + run.rebirths + ' 次 · 元石 ' + run.player.stones + '\n' + (build.join(' · ') || '未装备蛊虫');
        var nextBtn = $('btn-end-next');
        if (nextBtn) {
          if (G.room && G.room.ending) nextBtn.textContent = '查看结局';
          else if (G.room && G.room.id === 'act4_end') nextBtn.textContent = '继续 · 魔性不改';
          else if (G.room && G.room.id === 'act3_end') nextBtn.textContent = '继续 · 青茅山狼潮';
          else if (G.room && G.room.id === 'act2_end') nextBtn.textContent = '继续 · 小组与山林';
          else nextBtn.textContent = '继续 · 学堂争锋';
        }
        self.show('screen-end');
      });
      $('btn-end-title').addEventListener('click', function () { self.toTitle(); });
      // 结局结算界面按钮
      var bindEnd = function (id, fn) { var el = $(id); if (el) el.addEventListener('click', fn); };
      bindEnd('btn-ending-archive', function () { self.hide('screen-ending'); self.openArchive(); });
      bindEnd('btn-ending-title', function () { self.toTitle(); });
      bindEnd('btn-ending-retry', function () { self.hideAllOverlays(); self.startRun(G.run.mode, G.run.hero); });
      $('btn-pause').addEventListener('click', function () { self.togglePause(); });
      $('btn-mute').addEventListener('click', function () { self.toggleMute(!self.settings.muted); });

      // 构筑 / 合炼
      this.swapPick = null;
      var bind = function (id, fn) { var el = $(id); if (el) el.addEventListener('click', fn); };
      bind('btn-open-build', function () { if (G.run && (G.mode === 'playing' || G.mode === 'paused')) G.openBuild(); });
      bind('btn-open-forge', function () {
        if (!G.run || (G.mode !== 'playing' && G.mode !== 'paused' && G.mode !== 'build')) return;
        if (G.mode === 'build') { G.closeBuild(); }
        if (!G.canForge()) { self.toast('战斗之中无法合炼，需在休整或安全房间进行'); return; }
        G.openForge();
      });
      bind('btn-build-close', function () { G.closeBuild(); });
      bind('btn-build-close-2', function () { G.closeBuild(); });
      bind('btn-build-forge', function () { G.closeBuild(); G.openForge(); });
      bind('btn-forge-close', function () { G.closeForge(); });
      bind('btn-forge-close-2', function () { G.closeForge(); });
      bind('btn-forge-build', function () { G.closeForge(); G.openBuild(); });

      // 考核 / 商店按钮
      bind('btn-exam-start', function () {
        var exam = G.pendingExam || self.pendingExam;
        self.hide('screen-exam');
        self.pendingExam = null;
        if (exam) { G.startExam(exam.examId); self.refreshHud(true); }
      });
      bind('btn-exam-cancel', function () { self.hide('screen-exam'); self.pendingExam = null; G.cancelExam(); });
      bind('btn-shop-close', function () { G.closeShop(); });

      // 键盘事件（对话/选择中空格也可推进）
      root.addEventListener('keydown', function (e) {
        if (e.key === ' ' && G.mode === 'dialogue') { e.preventDefault(); G.advanceDialogue(); }
      });

      G.on('roomEnter', function () { self.refreshHud(true); });
      G.on('actEnter', function (d) { self.toast('进入' + d.title); });
      G.on('dialogueOpen', function (d) { self.showDialogue(d); });
      G.on('dialogueClose', function () { self.hide('screen-dialogue'); });
      G.on('choicesOpen', function (d) { self.showChoices(d); });
      G.on('refineOpen', function (d) { self.showRefine(d); });
      G.on('kaiqiao', function (ap) { self.showKaiqiao(ap); });
      G.on('playerDead', function () { self.showDead(); });
      G.on('rebirth', function () { self.toast('春秋蝉 · 逆流重来'); });
      G.on('storyRebirth', function (d) { self.toast((d && d.text) || '春秋蝉鸣 · 第二次回溯'); });
      G.on('endingResolved', function (payload) { self.showEnding(payload); });
      G.on('ending', function (payload) { self.showEnding(payload); });
      G.on('toast', function (msg) { self.toast(msg); });
      G.on('roomCleared', function (def) { self.toast('房间已清场'); });
      G.on('saved', function () { self.refreshSaveHint(); });
      G.on('waveStart', function (d) { self.showWaveBanner(d); });
      G.on('buildOpen', function () { self.showBuild(); });
      G.on('buildClose', function () { self.hide('screen-build'); self.swapPick = null; });
      G.on('forgeOpen', function () { self.showForge(); });
      G.on('forgeClose', function () { self.hide('screen-forge'); });
      G.on('killsChanged', function () {});
      G.on('examStart', function (d) { self.toast('考核开始：' + d.examId); });
      G.on('examEnd', function (d) {
        self.toast('考核完成：评级 ' + d.grade + '，获得 ' + d.stones + ' 元石');
      });
      G.on('examConfirm', function (d) { self.showExamConfirm(d); });
      G.on('examCancel', function () { self.hide('screen-exam'); self.pendingExam = null; });
      G.on('shopOpen', function (d) { self.showShop(d.npc); });
      G.on('shopClose', function () { self.hide('screen-shop'); });
      G.on('eventResult', function (d) {
        var res = $('event-result');
        if (res) { res.textContent = d.text; res.classList.remove('hidden'); }
      });
      G.on('buildChanged', function () {
        if (G.mode === 'build') self.showBuild();
        else if (G.mode === 'forge') self.showForge();
        self.refreshHud(true);
      });
      G.on('crafted', function (recipe) { self.toast('合炼成功：' + recipe.name); });

      this.refreshSaveHint();
      this.refreshHud(true);
    },

    startRun: function (mode, hero) {
      FY2.Audio.unlock();
      this.hideAllOverlays();
      $('hud').classList.remove('hidden');
      if (this.isTouch()) $('touch-controls').classList.add('active');
      G.newRun(mode, hero);
      G.enterRoom('rebirth');
      this.refreshHud(true);
    },

    continueRun: function () {
      if (!G.loadSaved()) { this.toast('没有可继续的存档'); return; }
      if (G.run && G.run.ended) { this.toast('此局已终局，请开始新的一世'); return; }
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
        if (saved.run.ended) {
          if (btn) btn.disabled = true;
          if (hint) hint.textContent = '此局已终局：' + (saved.run.ending && saved.run.ending.name ? saved.run.ending.name : '结局已定') + '。选择模式开始新的一世。';
        } else {
          if (btn) btn.disabled = false;
          if (hint) hint.textContent = '已有存档：' + (FY2.Game.roomDef(saved.run.roomId) || {}).title + ' · 第 ' + saved.run.player.rank + ' 转';
        }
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
          var name = en.name || en.ending || '途中';
          var type = en.type ? ' · ' + en.type : '';
          var act = en.act ? ' · 第 ' + en.act + ' 幕' : '';
          var kn = en.knowledge && en.knowledge.length ? ' · 前世情报 ' + en.knowledge.length : '';
          div.innerHTML = '<b>' + (en.aptitude || '未开窍') + '</b> · ' + name + type + act +
            ' · 重生 ' + (en.rebirths || 0) + ' 次' + kn +
            (en.rank ? ' · 第 ' + en.rank + ' 转' : '') +
            (en.time ? ' · <span class="archive-time">' + (FY2.util && FY2.util.formatTime ? FY2.util.formatTime(en.time) : new Date(en.time).toLocaleString()) + '</span>' : '');
          list.appendChild(div);
        });
      }
      this.renderCodex();
      this.hide('screen-title');
      this.show('screen-archive');
    },

    /* 图鉴：六结局 + 蛊虫/敌人（M4 档案扩展） */
    renderCodex: function () {
      var box = $('archive-codex');
      if (!box) return;
      var endings = (FY2.ENDINGS || []).map(function (e) { return e.name; });
      var guNames = [];
      var guDefs = FY2.GU_DEFS || {};
      Object.keys(guDefs).slice(0, 8).forEach(function (id) { if (guDefs[id] && guDefs[id].name) guNames.push(guDefs[id].name); });
      var enNames = [];
      var enDefs = FY2.ENEMY_DEFS || {};
      ['wolf', 'boar', 'monkey', 'elite_wolf', 'boss_wolf', 'monkey_king', 'thunder_wolf_king', 'cunning_bei'].forEach(function (id) {
        if (enDefs[id] && enDefs[id].name && enNames.indexOf(enDefs[id].name) < 0) enNames.push(enDefs[id].name);
      });
      var row = function (label, arr) {
        return '<div class="codex-row"><span class="codex-label">' + label + '</span><span class="codex-tags">' +
          arr.map(function (n) { return '<span class="codex-tag">' + n + '</span>'; }).join('') + '</span></div>';
      };
      box.innerHTML = row('结局', endings) + row('蛊虫', guNames) + row('敌人', enNames);
    },

    /* 结局结算界面 */
    showEnding: function (payload) {
      var ending = (payload && payload.ending) || (G.run && G.run.ending) || {};
      var seal = $('ending-seal'), name = $('ending-name'), type = $('ending-type');
      var summary = $('ending-summary'), detail = $('ending-detail'), next = $('ending-next');
      if (seal) seal.textContent = ending.success === false ? '身死道消' : (ending.type === '原著路线' ? '原著路线' : '轮回结局');
      if (name) name.textContent = ending.name || '未名结局';
      if (type) type.textContent = ending.type || (ending.success === false ? '失败结局' : '');
      if (summary) summary.textContent = ending.summary || '';
      if (detail) {
        if (ending.detail) { detail.textContent = ending.detail; detail.classList.remove('hidden'); }
        else { detail.textContent = ''; detail.classList.add('hidden'); }
      }
      if (next) {
        if (ending.nextVolume) next.textContent = '下一卷 · ' + ending.nextVolume + '（' + (ending.nextVolumeStatus || '待开发') + '）';
        else next.textContent = '轮回已尽，来世再争。';
      }
      G.mode = 'ended';
      // 进入结局界面时收起残留的 toast，避免遮挡按钮
      var toastEl = $('toast');
      if (toastEl) { toastEl.classList.remove('show'); toastEl.textContent = ''; }
      clearTimeout(this.toastTimer);
      this.hideAllOverlays();
      $('hud').classList.add('hidden');
      this.show('screen-ending');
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
      var clan = G.run.hero === 'clan';
      $('dlg-who').textContent = clan && line.who === '方源' ? '你' : line.who || '旁白';
      var text = line.text || '';
      if (clan) text = text.replace('方源？', '古月家的少年？').replace('方源，你', '小兄弟，你')
        .replace('前世曾闻', '听族人说').replace('前世我错过的东西，这一世要一件件拿回来。', '来日学堂争锋，且看我如何立足。')
        .replace('也是前世记忆中那个最难测的人', '也是族中长辈提到的劲敌');
      $('dlg-text').textContent = text;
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
        btn.innerHTML = '<div class="cc-title">' + c.label + '</div><div class="cc-desc">' + (c.desc || '') +
          (!ok && c.lockHint ? '<span class="cc-lock">（' + c.lockHint + '）</span>' : '') + '</div>';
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
      var p = G.run.player;
      FY2.Build.ensure(p);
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
          var swapNote = (p.equipped && p.equipped.length >= FY2.Build.SLOTS && p.equipped.indexOf(pick.id) < 0) ? ' · 槽位已满，可在构筑面板替换' : '';
          card.innerHTML = '<div class="rc-tag">' + tag + '</div><div class="rc-title">' + def.icon + ' ' + def.name + '</div><div class="rc-desc">' + def.levelDesc(pick.cur + 1) + '</div><div class="rc-foot">点击炼化' + swapNote + '</div>';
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

    /* ---------- 构筑面板 ---------- */
    showBuild: function () {
      var self = this;
      var p = G.run.player;
      FY2.Build.ensure(p);
      var eqWrap = $('build-equipped');
      eqWrap.innerHTML = '';
      for (var i = 0; i < FY2.Build.SLOTS; i++) {
        var id = p.equipped[i];
        var slot = document.createElement('button');
        slot.type = 'button';
        slot.className = 'build-slot' + (id ? '' : ' empty');
        slot.dataset.slot = String(i);
        slot.dataset.gu = id || '';
        if (id) {
          var def = FY2.GU_DEFS[id] || { name: id, icon: '?', desc: '', levelDesc: function () { return ''; } };
          var lv = p.bag[id] || 0;
          slot.innerHTML = '<span class="bs-idx">槽 ' + (i + 1) + '</span><span class="bs-ico">' + def.icon + '</span><span class="bs-name">' + def.name + ' Lv.' + lv + '</span><span class="bs-lv">' + def.levelDesc(lv) + '</span><span class="bs-hint">点击卸下</span>';
          (function (guId) {
            slot.addEventListener('click', function () {
              if (self.swapPick) return; // 由替换捕获监听处理
              G.unequipGu(guId);
              self.showBuild();
            });
          })(id);
        } else {
          slot.innerHTML = '<span class="bs-idx">槽 ' + (i + 1) + '</span><span class="bs-ico">＋</span><span class="bs-name">空槽</span><span class="bs-hint">从下方背包装备</span>';
          slot.disabled = true;
        }
        eqWrap.appendChild(slot);
      }
      $('build-slot-hint').textContent = p.equipped.length + ' / ' + FY2.Build.SLOTS + (this.swapPick ? ' · 选择替换槽位' : '');

      // 替换槽提示
      var swapEl = $('build-swap');
      if (swapEl) {
        swapEl.innerHTML = '';
        if (this.swapPick) {
          var info = document.createElement('div');
          info.className = 'build-swap-hint';
          info.textContent = '槽位已满：点击上方一个已装备的槽位，用「' + (FY2.GU_DEFS[this.swapPick] || {}).name + '」替换它。';
          swapEl.appendChild(info);
          var cancel = document.createElement('button');
          cancel.type = 'button';
          cancel.className = 'secondary-btn small';
          cancel.textContent = '取消替换';
          cancel.addEventListener('click', function () { self.swapPick = null; self.showBuild(); });
          swapEl.appendChild(cancel);
          // 点击已装备槽位完成替换
          Array.prototype.forEach.call(eqWrap.children, function (child) {
            var idx = Number(child.dataset.slot);
            var oldId = p.equipped[idx];
            if (!oldId) return;
            child.addEventListener('click', function (ev) {
              ev.stopImmediatePropagation();
              var pick = self.swapPick;
              self.swapPick = null;
              var res = G.equipGu(pick, idx);
              if (!res.ok) self.toast(res.reason || '装备失败');
              self.showBuild();
            }, true);
          });
        }
      }

      // 属性
      var st = FY2.Build.computeStats(p);
      $('build-stats').innerHTML =
        '<span>气血上限 <b>' + Math.round(st.maxHp) + '</b></span>' +
        '<span>真元上限 <b>' + Math.round(st.maxEssence) + '</b></span>' +
        '<span>真元恢复 <b>' + st.essenceRegen.toFixed(1) + '/s</b></span>' +
        '<span>移速 <b>' + Math.round(st.speed) + '</b></span>' +
        '<span>减伤 <b>' + Math.round(st.damageReduce * 100) + '%</b></span>' +
        '<span>真元消耗 <b>×' + st.costMult.toFixed(2) + '</b></span>' +
        '<span>伤害倍率 <b>×' + st.dmgMult.toFixed(2) + '</b></span>' +
        '<span>月道加成 <b>+' + Math.round(st.moonDmgBonus * 100) + '%</b></span>' +
        '<span>控场增伤 <b>+' + Math.round(st.controlledBonus * 100) + '%</b></span>' +
        '<span>拾取范围 <b>×' + (st.pickupRange || 1).toFixed(2) + '</b></span>' +
        '<span>感悟获取 <b>×' + (st.xpMult || 1).toFixed(2) + '</b></span>' +
        '<span>回血 <b>' + (st.regenHp ? st.regenHp + ' 每 ' + st.regenInterval.toFixed(1) + ' 秒' : '—') + '</b></span>';

      // 杀招区块（若 DOM 存在）
      var killSection = $('build-kills');
      if (killSection) {
        killSection.innerHTML = '';
        FY2.KILLS.forEach(function (kill) {
          var unlocked = p.kills.indexOf(kill.id) >= 0;
          var equipped = p.killEquipped.indexOf(kill.id) >= 0;
          var canUnlock = !unlocked && FY2.Build.canUnlockKill(p, kill);
          var missed = [];
          if (!unlocked) {
            if ((p.bag[kill.main] || 0) < 5) missed.push((FY2.GU_DEFS[kill.main] || {}).name + ' Lv.' + (p.bag[kill.main] || 0) + '/5');
            if ((p.bag[kill.off] || 0) < 3) missed.push((FY2.GU_DEFS[kill.off] || {}).name + ' Lv.' + (p.bag[kill.off] || 0) + '/3');
            if ((p.stones || 0) < kill.stones) missed.push('元石 ' + (p.stones || 0) + '/' + kill.stones);
            if ((p.materials || 0) < kill.materials) missed.push('蛊材 ' + (p.materials || 0) + '/' + kill.materials);
          }
          var kc = document.createElement('div');
          kc.className = 'kill-card' + (equipped ? ' equipped' : unlocked ? ' unlocked' : canUnlock ? ' ready' : ' locked');
          kc.dataset.kill = kill.id;
          var mainDef = FY2.GU_DEFS[kill.main] || { name: kill.main };
          var offDef = FY2.GU_DEFS[kill.off] || { name: kill.off };
          kc.innerHTML = '<div class="kc-head"><span class="kc-name">' + kill.name + '</span><span class="kc-school">' + kill.school + '</span></div>' +
            '<div class="kc-desc">' + kill.desc + '</div>' +
            '<div class="kc-req">' + mainDef.name + ' Lv.5 + ' + offDef.name + ' Lv.3 · 元石 ' + kill.stones + ' · 蛊材 ' + kill.materials + '</div>' +
            (equipped ? '<div class="kc-note">已装备 · 占杀招位（最多 2 个），材料蛊的普通效果被替换</div>' :
              (unlocked ? '<div class="kc-note">已解锁，点击装备</div>' :
                (missed.length ? '<div class="kc-missing">缺少：' + missed.join('、') + '</div>' : '<div class="kc-note">条件已满足，可解锁</div>'))) +
            '<button type="button" class="primary-btn small kc-btn" ' + ((unlocked || canUnlock) ? '' : 'disabled') + '>' + (equipped ? '卸下' : unlocked ? '装备' : '解锁') + '</button>';
          var kb = kc.querySelector('.kc-btn');
          if (kb) kb.addEventListener('click', function () {
            var res;
            if (!unlocked) res = G.unlockKill(kill.id);
            else res = G.toggleKill(kill.id);
            if (res && !res.ok) self.toast(res.reason || '操作失败');
            else if (res && res.ok) self.toast(unlocked ? (res.equipped ? '已装备杀招：' + kill.name : '已卸下杀招：' + kill.name) : '已解锁杀招：' + kill.name);
            self.showBuild();
          });
          killSection.appendChild(kc);
        });
      }

      // 背包
      var bagWrap = $('build-bag');
      bagWrap.innerHTML = '';
      var ids = Object.keys(p.bag).filter(function (id) { return p.bag[id] > 0; });
      $('build-bag-hint').textContent = '共 ' + ids.length + ' 种' + (p.bag && Object.keys(p.bag).length ? '' : '，升级后可获得蛊虫');
      if (!ids.length) {
        var empty = document.createElement('div');
        empty.className = 'build-empty';
        empty.textContent = '背包空空。击败敌人、拾取经验升级后，可以在三选一里炼化蛊虫。';
        bagWrap.appendChild(empty);
      }
      ids.sort(function (a, b) { return (p.equipped.indexOf(b) >= 0 ? 1 : 0) - (p.equipped.indexOf(a) >= 0 ? 1 : 0); });
      ids.forEach(function (id) {
        var def = FY2.GU_DEFS[id];
        if (!def) return;
        var lv = p.bag[id];
        var equipped = p.equipped.indexOf(id) >= 0;
        var card = document.createElement('button');
        card.type = 'button';
        card.className = 'build-bag-card' + (equipped ? ' equipped' : '');
        card.dataset.gu = id;
        card.innerHTML = '<div class="bb-head"><span class="bb-ico">' + def.icon + '</span><span class="bb-name">' + def.name + '</span><span class="bb-lv">Lv.' + lv + '/' + def.maxLv + '</span>' + (equipped ? '<span class="bb-tag">已装备</span>' : '') + '</div>' +
          '<div class="bb-desc">' + def.desc + (def.origin === 'original' ? '（游戏原创）' : def.origin === 'game' ? '（游戏化）' : '') + '</div><div class="bb-level">' + def.levelDesc(lv) + '</div>' +
          '<div class="bb-foot">' + (equipped ? '点击卸下' : (p.equipped.length >= FY2.Build.SLOTS ? '槽位已满 · 点击选择替换' : '点击装备')) + '</div>';
        card.addEventListener('click', function () {
          if (equipped) {
            self.swapPick = null;
            G.unequipGu(id);
            self.showBuild();
          } else if (p.equipped.length < FY2.Build.SLOTS) {
            var res = G.equipGu(id);
            if (!res.ok) self.toast(res.reason || '装备失败');
            self.showBuild();
          } else {
            self.swapPick = id;
            self.toast('槽位已满，请点击上方要替换的槽位');
            self.showBuild();
          }
        });
        bagWrap.appendChild(card);
      });

      // 合炼入口状态
      var forgeBtn = $('btn-build-forge');
      if (forgeBtn) forgeBtn.disabled = !G.canForge();
      this.show('screen-build');
    },

    /* ---------- 合炼面板 ---------- */
    showForge: function () {
      var self = this;
      var p = G.run.player;
      FY2.Build.ensure(p);
      $('forge-res').innerHTML = '<span>元石 <b>' + (p.stones || 0) + '</b></span><span>蛊材 <b>' + (p.materials || 0) + '</b></span><span>已合炼 <b>' + Object.keys(p.crafted || {}).length + '</b> 种</span>';
      var list = $('forge-list');
      list.innerHTML = '';
      FY2.RECIPES.forEach(function (recipe) {
        var done = !!(p.crafted && p.crafted[recipe.id]);
        var can = !done && FY2.Build.canCraft(p, recipe);
        var resultDef = FY2.GU_DEFS[recipe.result] || { name: recipe.name, desc: '', levelDesc: function () { return ''; } };
        var needsHtml = '';
        for (var gid in recipe.needs) {
          if (!recipe.needs.hasOwnProperty(gid)) continue;
          var gd = FY2.GU_DEFS[gid] || { name: gid, icon: '?' };
          var cur = p.bag[gid] || 0;
          var need = recipe.needs[gid];
          var okCls = cur >= need ? 'ok' : 'lack';
          needsHtml += '<span class="forge-need ' + okCls + '">' + gd.name + ' Lv.' + cur + '/' + need + '</span>';
        }
        var missing = done ? [] : FY2.Build.missing(p, recipe);
        var card = document.createElement('div');
        card.className = 'forge-card' + (done ? ' done' : can ? ' ready' : ' locked');
        card.dataset.recipe = recipe.id;
        card.innerHTML = '<div class="fc-head"><span class="fc-name">' + recipe.name + '</span><span class="fc-state">' + (done ? '已合炼' : can ? '可合炼' : '材料不足') + '</span></div>' +
          '<div class="fc-desc">' + recipe.desc + '</div>' +
          '<div class="fc-result">产出：' + resultDef.name + ' ' + resultDef.levelDesc(1) + '</div>' +
          '<div class="fc-needs">' + needsHtml + '<span class="forge-need ' + ((p.stones || 0) >= recipe.stones ? 'ok' : 'lack') + '">元石 ' + (p.stones || 0) + '/' + recipe.stones + '</span>' +
          '<span class="forge-need ' + ((p.materials || 0) >= recipe.materials ? 'ok' : 'lack') + '">蛊材 ' + (p.materials || 0) + '/' + recipe.materials + '</span></div>' +
          (missing.length && !done ? '<div class="fc-missing">缺少：' + missing.join('、') + '</div>' : '') +
          '<button type="button" class="primary-btn small fc-btn" ' + (can ? '' : 'disabled') + '>' + (done ? '已合炼' : '合炼') + '</button>';
        var btn = card.querySelector('.fc-btn');
        if (btn) {
          btn.addEventListener('click', function () {
            var res = G.craftRecipe(recipe.id);
            if (!res.ok) self.toast(res.reason || '合炼失败');
            self.showForge();
            self.refreshHud(true);
          });
        }
        list.appendChild(card);
      });
      this.show('screen-forge');
    },

    /* ---------- 学堂考核确认 ---------- */
    showExamConfirm: function (d) {
      var def = G.room;
      this.pendingExam = d;
      G.mode = 'exam';
      var titles = { moon_blade: '月刃考核', fist_ring: '拳脚演武' };
      var descs = {
        moon_blade: '限时清除 4 个石靶与 2 头电狼。用时越短评级越高：18 秒内甲等（10 元石）、35 秒内乙等（7 元石）、否则丙等（5 元石）。',
        fist_ring: '击败 2 只石猴。18 秒内甲等（20 元石）、35 秒内乙等（14 元石）、否则丙等（10 元石）。'
      };
      $('exam-seal').textContent = '学堂考核';
      $('exam-title').textContent = (titles[d.examId] || '学堂考核') + ' · 开始？';
      $('exam-desc').textContent = descs[d.examId] || '考核期间无法离开，完成可得评级奖励。';
      this.show('screen-exam');
    },

    /* ---------- 商队商店 ---------- */
    showShop: function (npc) {
      var self = this;
      var p = G.run.player;
      $('shop-title').textContent = (npc.name || '商人') + '的货摊';
      $('shop-res').innerHTML = '<span>元石 <b>' + (p.stones || 0) + '</b></span><span>蛊材 <b>' + (p.materials || 0) + '</b></span>';
      var list = $('shop-list');
      list.innerHTML = '';
      (npc.shopItems || []).forEach(function (item) {
        var can = (p.stones || 0) >= item.cost;
        var card = document.createElement('div');
        card.className = 'shop-card';
        card.dataset.item = item.id;
        card.innerHTML = '<div class="sc-name">' + item.label + '</div><div class="sc-desc">' + (item.desc || '') + '</div>' +
          '<div class="sc-cost">价格：' + item.cost + ' 元石</div>' +
          '<button type="button" class="primary-btn small sc-btn" ' + (can ? '' : 'disabled') + '>购买</button>';
        var btn = card.querySelector('.sc-btn');
        if (btn) btn.addEventListener('click', function () {
          var res = G.buyShopItem(npc.id, item.id);
          if (!res.ok) self.toast(res.reason || '购买失败');
          else self.toast('购得：' + item.label);
          self.showShop(npc);
          self.refreshHud(true);
        });
        list.appendChild(card);
      });
      this.show('screen-shop');
    },

    /* ---------- 开窍 ---------- */    showKaiqiao: function (ap) {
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
      var ending = null;
      if (FY2.Endings && typeof FY2.Endings.resolve === 'function') {
        try {
          ending = FY2.Endings.resolve(run, G);
          if (FY2.Endings.finalize) FY2.Endings.finalize(run, G);
        } catch (e) { ending = null; }
      }
      if (ending) {
        $('dead-epitaph').textContent = '结局 · ' + ending.name + '：' + (ending.summary || '') +
          (run && run.rebirths > 0 ? '（已逆流光阴 ' + run.rebirths + ' 次）' : '');
      } else {
        $('dead-epitaph').textContent = run && run.rebirths > 0 ? '已逆流光阴 ' + run.rebirths + ' 次，然大势难违，来世再争。' : (run.hasCicada ? '春秋蝉未曾蓄满，青茅山月色如初。' : '山间月色如初，来世再争。');
        this.recordArchive('命陨途中');
      }
      if (run && run.ended && FY2.Save && FY2.Save.clearGame) FY2.Save.clearGame();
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
      $('ui-hero').textContent = run.hero === 'clan' ? '古月族人' : '古月方源';
      var status = !p.aptitude ? '未开窍' : p.healCd > 0 ? Math.ceil(p.healCd) + '秒' :
        p.essence < G.recovery.cost ? '真元不足' : G.recovery.cost + ' 真元';
      $('btn-heal').textContent = '回春 R · ' + status;
      $('heal-status').textContent = status;
      $('touch-cicada').classList.toggle('hidden', !run.hasCicada);
      $('hint-cicada').classList.toggle('hidden', !run.hasCicada);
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
      if ($('ui-group')) $('ui-group').textContent = run.flags.groupName || '未入组';
      if ($('ui-reputation')) $('ui-reputation').textContent = Number(run.flags.reputation) || 0;
      if ($('ui-team')) $('ui-team').textContent = run.flags.group ? ((Number(run.flags.teamAlive) || 0) + ' / ' + (Number(run.flags.teamMembers) || 0)) : '—';
      $('ui-room-title').textContent = def.title;
      $('ui-room-obj').textContent = this.objectiveText(def);
      var actNo = (G.currentAct ? G.currentAct() : (def.act || 1));
      var actLabel = G.actTitle ? G.actTitle(actNo) : (actNo === 2 ? '第二幕 · 学堂争锋' : actNo === 3 ? '第三幕 · 小组与山林' : '第一幕 · 魔性不改');
      // 波次进度：仅战斗房显示（第 N / 总波）
      var waveText = '';
      if (def.waves && def.waves.length > 1 && G.entities) {
        var wi = Math.max(0, Math.min(def.waves.length - 1, G.entities.waveIndex));
        waveText = ' · 第 ' + (wi + 1) + '/' + def.waves.length + ' 波';
      }
      $('ui-wave').textContent = actLabel + waveText;
      // 房间地图
      var mapEl = $('ui-room-map');
      if (mapEl) {
        var seq = G.actMap ? G.actMap() : [];
        if (!seq.length) { mapEl.innerHTML = ''; }
        else {
          mapEl.innerHTML = '';
          seq.forEach(function (node) {
            var span = document.createElement('span');
            var visited = run.visited.indexOf(node.id) >= 0;
            var current = node.id === run.roomId;
            var done = !!run.cleared[node.id];
            span.className = 'rm-node' + (current ? ' current' : done ? ' done' : visited ? ' visited' : '');
            span.textContent = node.label;
            span.dataset.room = node.id;
            mapEl.appendChild(span);
          });
        }
      }
      // M2 构筑摘要
      if ($('ui-essence-regen')) $('ui-essence-regen').textContent = (p.essenceRegen || 0).toFixed(1);
      if ($('ui-damage-reduce')) $('ui-damage-reduce').textContent = Math.round((p.damageReduce || 0) * 100) + '%';
      if ($('ui-dmg-mult')) $('ui-dmg-mult').textContent = '×' + (p.dmgMult || 1).toFixed(2);
      var forgeBtn = $('btn-open-forge');
      if (forgeBtn) {
        var canForge = G.mode === 'playing' || G.mode === 'paused';
        forgeBtn.classList.toggle('disabled', !G.canForge());
        forgeBtn.disabled = !G.canForge();
      }

      // Boss 血条
      var boss = null;
      for (var i = 0; i < G.entities.enemies.length; i++) {
        var bd = G.entities.enemies[i].def || {};
        if (bd.bossBar || G.entities.enemies[i].type === 'boss_wolf') { boss = G.entities.enemies[i]; break; }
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

      // 蛊槽：4 个装备槽 + 春秋蝉槽（独立第五槽）
      var slots = $('ui-gu-slots');
      slots.innerHTML = '';
      FY2.Build.ensure(p);
      for (var si = 0; si < FY2.Build.SLOTS; si++) {
        var slotId = p.equipped[si];
        var el = document.createElement('button');
        el.type = 'button';
        el.className = 'gu-slot' + (slotId ? '' : ' empty');
        if (slotId && FY2.GU_DEFS[slotId]) {
          var g = FY2.GU_DEFS[slotId];
          el.innerHTML = '<span class="gu-lv">Lv.' + (p.bag[slotId] || 0) + '</span><span class="gu-ico">' + g.icon + '</span><span class="gu-nm">' + g.name + '</span>';
          el.title = g.name + '：' + g.levelDesc(p.bag[slotId] || 0) + '（点击打开构筑）';
          el.addEventListener('click', function () { if (G.run && (G.mode === 'playing' || G.mode === 'paused')) G.openBuild(); });
        } else {
          el.innerHTML = '<span class="gu-lv">空</span><span class="gu-ico">＋</span><span class="gu-nm">装蛊</span>';
          el.addEventListener('click', function () { if (G.run && (G.mode === 'playing' || G.mode === 'paused')) G.openBuild(); });
        }
        slots.appendChild(el);
      }
      if (!run.hasCicada) {
        var natal = document.createElement('div');
        natal.className = 'gu-slot cicada';
        var defGu = FY2.GU_DEFS[run.natalGu];
        natal.innerHTML = '<span class="gu-ico">命</span><span class="gu-nm">' + (defGu ? defGu.name : '未觉醒') + '</span>';
        slots.appendChild(natal);
        return;
      }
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
      if (def.type === 'exam') {
        if (ent.activeExam && !ent.activeExam.finished) return '考核进行中：清除目标';
        if (G.run.cleared['exam:' + def.examId]) {
          var res = G.run.examResults && G.run.examResults[def.examId];
          return '考核已完成' + (res ? '（评级 ' + res + '）' : '');
        }
        return '与 ' + (def.npcs && def.npcs[0] ? def.npcs[0].name : '考核官') + ' 交互开始考核（F）';
      }
      if (ent.roomCleared) {
        var exit = G.pickExit(def);
        return exit ? '出口已开启：' + (exit.label || '继续') : '';
      }
      if (def.type === 'combat' || def.type === 'boss' || def.type === 'elite' || def.type === 'duel') {
        var left = ent.enemies.length + ent.spawnQueue.length;
        return (def.objective || '清除敌人') + '（剩余 ' + left + '）';
      }
      if (def.type === 'shop') return '与商队交易，或前往紫金石摊';
      if (def.npcs && def.npcs.length) {
        var npcs = def.npcs.filter(function (n) { return G.npcVisible ? G.npcVisible(n) : true; });
        if (npcs.length) return '与 ' + npcs[0].name + ' 交互（F）';
      }
      if (def.type === 'rest') return '调息、合炼，或与营地众人交互（F）';
      if (def.type === 'encounter') return '探索山道奇遇';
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
