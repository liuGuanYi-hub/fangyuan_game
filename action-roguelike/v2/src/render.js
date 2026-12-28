/* 蛊真人：春秋重来 2.0 — Canvas 2D 渲染（暗金水墨风） */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};
  var U = FY2.util;

  var R = FY2.Render = {
    canvas: null, ctx: null, W: 0, H: 0, DPR: 1,

    init: function (canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d');
      this.resize();
      var self = this;
      root.addEventListener('resize', function () { self.resize(); });
    },

    resize: function () {
      if (!this.canvas) return;
      this.W = root.innerWidth;
      this.H = root.innerHeight;
      this.DPR = Math.min(root.devicePixelRatio || 1, 2);
      this.canvas.width = Math.floor(this.W * this.DPR);
      this.canvas.height = Math.floor(this.H * this.DPR);
      this.canvas.style.width = this.W + 'px';
      this.canvas.style.height = this.H + 'px';
      this.ctx.setTransform(this.DPR, 0, 0, this.DPR, 0, 0);
    },

    draw: function () {
      var ctx = this.ctx, G = FY2.Game;
      if (!ctx) return;
      ctx.save();
      // 背景
      var bg = ctx.createRadialGradient(this.W * 0.5, this.H * 0.42, 60, this.W * 0.5, this.H * 0.5, Math.max(this.W, this.H) * 0.78);
      bg.addColorStop(0, '#152026');
      bg.addColorStop(0.55, '#0b1216');
      bg.addColorStop(1, '#05080a');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, this.W, this.H);

      if (G.mode === 'title' || !G.run || !G.room) {
        this.drawTitleBackdrop(ctx);
        ctx.restore();
        return;
      }

      var p = G.run.player;
      ctx.translate(this.W / 2 - p.x, this.H / 2 - p.y);

      var def = G.room;
      this.drawRoomFloor(ctx, def);

      // 传送门
      var portal = G.entities.portal;
      this.drawPortal(ctx, portal);

      // NPC
      var npcs = def.npcs || [];
      for (var i = 0; i < npcs.length; i++) this.drawNpc(ctx, npcs[i], p);

      // 敌人
      var enemies = G.entities.enemies;
      for (var e = 0; e < enemies.length; e++) this.drawEnemy(ctx, enemies[e]);

      // 投射物
      var projs = G.entities.projectiles;
      for (var k = 0; k < projs.length; k++) {
        var pr = projs[k];
        var pcol = '#9ef7e2', pglow = '#63b6a6';
        if (pr.kind === 'blood') { pcol = '#ff7d8a'; pglow = '#bd494b'; }
        else if (pr.kind === 'bloodmoon' || pr.kind === 'killmoon') { pcol = '#ff9aa8'; pglow = '#bd494b'; }
        else if (pr.kind === 'moonmark') { pcol = '#e8dfc7'; pglow = '#c9a66b'; }
        else if (pr.kind === 'mind' || pr.kind === 'moonmind') { pcol = '#f2e6c8'; pglow = '#c9a66b'; }
        else if (pr.kind === 'shadow') { pcol = '#c8c2b0'; pglow = '#63b6a6'; }
        ctx.save();
        ctx.fillStyle = pcol;
        ctx.shadowColor = pglow; ctx.shadowBlur = 14;
        ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r, 0, Math.PI * 2); ctx.fill();
        if (pr.kind === 'bloodmoon') {
          ctx.strokeStyle = 'rgba(232,223,199,0.5)'; ctx.lineWidth = 1.5;
          ctx.beginPath(); ctx.arc(pr.x, pr.y, pr.r + 4, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      }
      var eprojs = G.entities.enemyProjectiles;
      for (var m = 0; m < eprojs.length; m++) {
        var ep = eprojs[m];
        ctx.save();
        ctx.fillStyle = ep.color || '#8cc8e8';
        ctx.shadowColor = ep.color || '#8cc8e8'; ctx.shadowBlur = 12;
        ctx.beginPath(); ctx.arc(ep.x, ep.y, ep.r, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // 经验球
      var orbs = G.entities.orbs;
      for (var o = 0; o < orbs.length; o++) {
        var orb = orbs[o];
        ctx.save();
        ctx.fillStyle = '#c9a66b';
        ctx.shadowColor = '#c9a66b'; ctx.shadowBlur = 10;
        ctx.beginPath(); ctx.arc(orb.x, orb.y, 4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }

      // 粒子
      var parts = G.entities.particles;
      for (var q = 0; q < parts.length; q++) {
        var pt = parts[q];
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.life / 0.4);
        ctx.strokeStyle = pt.color || '#c9a66b';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pt.x, pt.y, pt.r * (1 - pt.life / 0.4) + 4, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }

      // 玩家
      this.drawPlayer(ctx, p);

      // 飘字
      var fts = G.entities.floatTexts;
      for (var f = 0; f < fts.length; f++) {
        var ft = fts[f];
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, ft.life / 0.7));
        ctx.fillStyle = ft.color || '#fff';
        ctx.font = '13px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(ft.text, ft.x, ft.y);
        ctx.restore();
      }

      // 交互提示
      this.drawInteractHint(ctx, def, p, portal);

      ctx.restore();

      // 屏幕空间：重生特效
      if (G.mode === 'reborn' || (G.rebirthFlash && G.rebirthFlash > 0)) {
        this.drawRebirthOverlay(ctx);
      }
    },

    drawTitleBackdrop: function (ctx) {
      var W = this.W, H = this.H;
      // 月
      ctx.save();
      var moon = ctx.createRadialGradient(W * 0.72, H * 0.22, 10, W * 0.72, H * 0.22, 180);
      moon.addColorStop(0, 'rgba(232,223,199,0.85)');
      moon.addColorStop(0.35, 'rgba(201,166,107,0.25)');
      moon.addColorStop(1, 'rgba(201,166,107,0)');
      ctx.fillStyle = moon;
      ctx.beginPath(); ctx.arc(W * 0.72, H * 0.22, 180, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e8dfc7';
      ctx.beginPath(); ctx.arc(W * 0.72, H * 0.22, 46, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      // 山影
      ctx.save();
      ctx.fillStyle = 'rgba(10,16,19,0.9)';
      ctx.beginPath();
      ctx.moveTo(0, H);
      ctx.lineTo(0, H * 0.72);
      ctx.lineTo(W * 0.18, H * 0.55);
      ctx.lineTo(W * 0.32, H * 0.68);
      ctx.lineTo(W * 0.5, H * 0.5);
      ctx.lineTo(W * 0.68, H * 0.7);
      ctx.lineTo(W * 0.84, H * 0.58);
      ctx.lineTo(W, H * 0.75);
      ctx.lineTo(W, H);
      ctx.closePath(); ctx.fill();
      ctx.restore();
    },

    drawRoomFloor: function (ctx, def) {
      var map = def.map;
      ctx.save();
      var floorTint = { combat: 'rgba(26,44,44,0.92)', boss: 'rgba(44,30,30,0.92)', rest: 'rgba(36,40,30,0.92)', event: 'rgba(34,32,42,0.92)' }[def.type] || null;
      if (map.shape === 'circle') {
        var g = ctx.createRadialGradient(0, 0, 80, 0, 0, map.r);
        g.addColorStop(0, floorTint || 'rgba(30,48,52,0.9)');
        g.addColorStop(1, 'rgba(12,20,24,0.95)');
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(0, 0, map.r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(201,166,107,0.35)';
        ctx.lineWidth = 3;
        ctx.setLineDash([12, 10]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = floorTint || 'rgba(22,34,38,0.92)';
        ctx.fillRect(-map.w, -map.h, map.w * 2, map.h * 2);
        ctx.strokeStyle = 'rgba(201,166,107,0.35)';
        ctx.lineWidth = 3;
        ctx.strokeRect(-map.w, -map.h, map.w * 2, map.h * 2);
      }
      // 地面纹路
      ctx.globalAlpha = 0.08;
      ctx.strokeStyle = '#c9a66b';
      ctx.lineWidth = 1;
      var r = map.shape === 'circle' ? map.r : Math.min(map.w, map.h);
      for (var i = 0; i < 5; i++) {
        ctx.beginPath(); ctx.arc(0, 0, r * (0.2 + i * 0.16), 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    },

    drawPortal: function (ctx, portal) {
      if (!portal) return;
      ctx.save();
      var t = FY2.Game.time || 0;
      if (!portal.open) {
        ctx.globalAlpha = 0.35;
        ctx.strokeStyle = '#6b7a75';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(portal.x, portal.y, portal.r, 0, Math.PI * 2); ctx.stroke();
        ctx.fillStyle = '#6b7a75';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('尚未开启', portal.x, portal.y + portal.r + 18);
      } else {
        var pulse = 0.6 + 0.4 * Math.sin(t * 3);
        ctx.shadowColor = '#c9a66b'; ctx.shadowBlur = 24 * pulse;
        ctx.strokeStyle = '#c9a66b';
        ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(portal.x, portal.y, portal.r, 0, Math.PI * 2); ctx.stroke();
        ctx.strokeStyle = 'rgba(232,223,199,0.6)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(portal.x, portal.y, portal.r * 0.62, 0, Math.PI * 2); ctx.stroke();
        ctx.shadowBlur = 0;
        ctx.fillStyle = '#e8dfc7';
        ctx.font = '12px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('F 进入', portal.x, portal.y + portal.r + 18);
      }
      ctx.restore();
    },

    drawNpc: function (ctx, npc, p) {
      ctx.save();
      ctx.shadowColor = npc.kind === 'kaiqiao' ? '#e8dfc7' : '#c9a66b';
      ctx.shadowBlur = 16;
      ctx.fillStyle = npc.kind === 'kaiqiao' ? '#f2efe4' : '#c9a66b';
      ctx.beginPath(); ctx.arc(npc.x, npc.y, 16, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#101719';
      ctx.font = 'bold 13px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(npc.name.charAt(0), npc.x, npc.y + 1);
      ctx.fillStyle = '#e8dfc7';
      ctx.font = '12px sans-serif';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(npc.name, npc.x, npc.y - 24);
      var d = U.dist(npc.x, npc.y, p.x, p.y);
      if (d < 70) {
        ctx.fillStyle = '#c9a66b';
        ctx.font = '12px sans-serif';
        ctx.fillText('F ' + (npc.label || '交互'), npc.x, npc.y + 36);
      }
      ctx.restore();
    },

    drawEnemy: function (ctx, e) {
      ctx.save();
      // 石猴 / 石猴王：蓄力落点预警圈
      if (e.leapState === 1) {
        var lr = (e.def.leapRadius || 70);
        ctx.save();
        ctx.fillStyle = 'rgba(189,73,75,0.16)';
        ctx.strokeStyle = 'rgba(189,73,75,0.75)';
        ctx.lineWidth = 2;
        ctx.setLineDash([8, 6]);
        ctx.beginPath(); ctx.arc(e.leapTargetX, e.leapTargetY, lr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      // 月痕层数标记
      if (e.marks > 0) {
        ctx.save();
        ctx.strokeStyle = '#c9a66b'; ctx.lineWidth = 2;
        for (var mk = 0; mk < e.marks; mk++) {
          ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 4 + mk * 4, 0, Math.PI * 2); ctx.stroke();
        }
        ctx.restore();
      }
      // 念蛊标记（受伤加成）
      if (e.marked) {
        ctx.save();
        ctx.strokeStyle = 'rgba(232,223,199,0.8)'; ctx.lineWidth = 1.5;
        ctx.setLineDash([3, 4]);
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 10, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
      ctx.fillStyle = e.hitFlash > 0 ? '#ffffff' : e.color;
      ctx.shadowColor = e.color; ctx.shadowBlur = 12;
      ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      // 阶段护盾环
      if (e.shield > 0) {
        ctx.strokeStyle = 'rgba(201,166,107,0.85)'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r + 6, 0, Math.PI * 2); ctx.stroke();
      }
      var nameColor = e.def.ai === 'boss' || e.def.ai === 'monkey_king' ? '#e8dfc7' : '#101719';
      ctx.fillStyle = (e.def.ai === 'boss' || e.def.ai === 'monkey_king') ? '#101719' : nameColor;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(e.def.name.charAt(0), e.x, e.y + 1);
      ctx.textBaseline = 'alphabetic';
      // 血条
      if (e.hp < e.maxHp) {
        var w = e.r * 2;
        ctx.fillStyle = 'rgba(0,0,0,0.6)';
        ctx.fillRect(e.x - w / 2, e.y - e.r - 12, w, 4);
        ctx.fillStyle = '#bd494b';
        ctx.fillRect(e.x - w / 2, e.y - e.r - 12, w * Math.max(0, e.hp / e.maxHp), 4);
      }
      // Boss / 石猴王阶段标识
      if ((e.def.ai === 'boss' || e.def.ai === 'monkey_king') && e.phase > 0) {
        ctx.fillStyle = e.phase >= 2 ? '#ff8e9b' : '#ffd966';
        ctx.font = '10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(e.phase >= 2 ? '狂暴' : '二阶段', e.x, e.y - e.r - 20);
      }
      // 冲锋预警
      if (e.chargeState === 1) {
        ctx.strokeStyle = '#bd494b'; ctx.lineWidth = 2; ctx.setLineDash([6, 5]);
        ctx.beginPath(); ctx.moveTo(e.x, e.y);
        ctx.lineTo(e.x + e.chargeVx * 160, e.y + e.chargeVy * 160);
        ctx.stroke(); ctx.setLineDash([]);
      }
      ctx.restore();
    },

    drawPlayer: function (ctx, p) {
      ctx.save();
      // 冲刺拖尾
      if (p.invuln > 0) { ctx.globalAlpha = 0.55; }
      ctx.shadowColor = '#63b6a6'; ctx.shadowBlur = 18;
      ctx.fillStyle = '#1b2c30';
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r || 17, 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = '#63b6a6'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r || 17, 0, Math.PI * 2); ctx.stroke();
      // 朝向
      ctx.strokeStyle = '#e8dfc7'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + Math.cos(p.facing) * 22, p.y + Math.sin(p.facing) * 22);
      ctx.stroke();
      // 护盾
      if (p.shield > 0) {
        ctx.strokeStyle = 'rgba(140,200,232,0.7)'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(p.x, p.y, (p.r || 17) + 6, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.restore();
    },

    drawInteractHint: function (ctx, def, p, portal) {
      if (!def) return;
      // 交互提示由 drawNpc / drawPortal 处理
    },

    drawRebirthOverlay: function (ctx) {
      ctx.save();
      ctx.fillStyle = 'rgba(201,166,107,0.18)';
      ctx.fillRect(0, 0, this.W, this.H);
      ctx.restore();
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
