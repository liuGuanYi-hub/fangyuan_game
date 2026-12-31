/* 蛊真人：春秋重来 2.0 — 启动、输入与主循环 */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};
  var G = FY2.Game;

  function init() {
    var canvas = document.getElementById('game-canvas');
    FY2.Render.init(canvas);
    FY2.UI.init();

    // 鼠标瞄准
    canvas.addEventListener('mousemove', function (e) {
      var rect = canvas.getBoundingClientRect();
      var sx = e.clientX - rect.left, sy = e.clientY - rect.top;
      G.input.aimX = sx - rect.width / 2;
      G.input.aimY = sy - rect.height / 2;
      G.input.aimActive = true;
    });

    // 键盘
    root.addEventListener('keydown', function (e) {
      var k = e.key.toLowerCase();
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].indexOf(k) >= 0) e.preventDefault();
      if (G.mode === 'playing') {
        if (k === ' ' || k === 'shift') G.tryDash();
        if (k === 'r' && !e.repeat) G.tryHeal();
        if (k === 'e' || k === 'q') G.tryCicada();
        if (k === 'f') G.interact();
        if (k === 'p' || k === 'escape') FY2.UI.togglePause();
        if (k === 'b') G.openBuild();
        if (k === 'g') G.openForge();
      } else if (G.mode === 'paused') {
        if (k === 'p' || k === 'escape') FY2.UI.togglePause();
        if (k === 'b') G.openBuild();
      } else if (G.mode === 'build') {
        if (k === 'escape' || k === 'b') G.closeBuild();
        if (k === 'g') G.openForge();
      } else if (G.mode === 'forge') {
        if (k === 'escape' || k === 'g') G.closeForge();
      }
      G.setKey(k, true);
    });
    root.addEventListener('keyup', function (e) { G.setKey(e.key.toLowerCase(), false); });

    // 触屏摇杆
    var joyBase = document.getElementById('joy-base');
    var joyKnob = document.getElementById('joy-knob');
    var joy = { active: false, id: null, sx: 0, sy: 0 };
    function resetJoy() {
      joy.active = false; joy.id = null;
      G.input.touchActive = false; G.input.touchMoveX = 0; G.input.touchMoveY = 0;
      if (joyKnob) joyKnob.style.transform = 'translate(-50%, -50%)';
    }
    if (joyBase) {
      joyBase.addEventListener('touchstart', function (e) {
        e.preventDefault();
        FY2.Audio.unlock();
        var t = e.changedTouches[0];
        var rect = joyBase.getBoundingClientRect();
        joy.active = true; joy.id = t.identifier;
        joy.sx = rect.left + rect.width / 2; joy.sy = rect.top + rect.height / 2;
        updateJoy(t);
      }, { passive: false });
      root.addEventListener('touchmove', function (e) {
        if (!joy.active) return;
        for (var i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === joy.id) { updateJoy(e.changedTouches[i]); break; }
        }
      }, { passive: true });
      root.addEventListener('touchend', function (e) {
        for (var i = 0; i < e.changedTouches.length; i++) {
          if (e.changedTouches[i].identifier === joy.id) { resetJoy(); break; }
        }
      });
      function updateJoy(t) {
        var dx = t.clientX - joy.sx, dy = t.clientY - joy.sy;
        var d = Math.hypot(dx, dy);
        var max = 36;
        if (d > max) { dx = dx / d * max; dy = dy / d * max; }
        G.input.touchMoveX = dx / max; G.input.touchMoveY = dy / max;
        G.input.touchActive = true;
        if (joyKnob) joyKnob.style.transform = 'translate(calc(-50% + ' + dx + 'px), calc(-50% + ' + dy + 'px))';
      }
    }
    root.addEventListener('touchcancel', resetJoy);
    document.getElementById('touch-heal').addEventListener('touchstart', function (e) {
      e.preventDefault();
      G.tryHeal();
    }, { passive: false });
    var touchDash = document.getElementById('touch-dash');
    if (touchDash) touchDash.addEventListener('touchstart', function (e) { e.preventDefault(); FY2.Audio.unlock(); if (G.mode === 'playing') G.tryDash(); }, { passive: false });
    var touchCicada = document.getElementById('touch-cicada');
    if (touchCicada) touchCicada.addEventListener('touchstart', function (e) { e.preventDefault(); if (G.mode === 'playing') G.tryCicada(); }, { passive: false });
    var touchInteract = document.getElementById('touch-interact');
    if (touchInteract) touchInteract.addEventListener('touchstart', function (e) { e.preventDefault(); if (G.mode === 'playing') G.interact(); }, { passive: false });

    // 主循环
    var last = performance.now();
    document.addEventListener('visibilitychange', function () { last = performance.now(); });
    function loop(ts) {
      var dt = Math.max(0, (ts - last) / 1000);
      last = ts;
      G.update(dt);
      FY2.Render.draw();
      FY2.UI.tick(dt);
      requestAnimationFrame(loop);
    }
    requestAnimationFrame(loop);

    // 测试钩子
    root.__FY2 = { Game: G, UI: FY2.UI, Save: FY2.Save, Render: FY2.Render };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})(typeof window !== 'undefined' ? window : globalThis);
