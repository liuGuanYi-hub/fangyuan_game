/* 蛊真人：春秋重来 2.0 — 通用工具与确定性随机 */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};

  var U = FY2.util = {};

  U.clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };

  U.dist = function (ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay;
    return Math.sqrt(dx * dx + dy * dy);
  };

  U.clone = function (o) { return JSON.parse(JSON.stringify(o)); };

  /* mulberry32 推进一格，状态存在 run.rngState 中，保证同一局可复现 */
  U.nextRand = function (run) {
    run.rngState = (run.rngState + 0x6D2B79F5) | 0;
    var t = run.rngState;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  U.randInt = function (run, n) { return Math.floor(U.nextRand(run) * n); };

  U.shuffle = function (run, arr) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(U.nextRand(run) * (i + 1));
      var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
    }
    return arr;
  };

  U.clampToMap = function (map, x, y, r) {
    r = r || 0;
    if (map.shape === 'circle') {
      var d = Math.hypot(x, y);
      var max = Math.max(1, map.r - r);
      if (d > max) {
        var k = max / (d || 1);
        return [x * k, y * k];
      }
      return [x, y];
    }
    var hw = Math.max(1, map.w - r), hh = Math.max(1, map.h - r);
    return [Math.max(-hw, Math.min(hw, x)), Math.max(-hh, Math.min(hh, y))];
  };

  /* 在地图内部取一个点，避开给定坐标附近 minDist */
  U.pointInMap = function (map, rngRun, margin, avoidX, avoidY, minDist) {
    for (var tries = 0; tries < 12; tries++) {
      var ang = U.nextRand(rngRun) * Math.PI * 2;
      var d;
      if (map.shape === 'circle') {
        d = (map.r - margin) * (0.35 + 0.65 * U.nextRand(rngRun));
      } else {
        d = Math.min(map.w, map.h) * (0.45 + 0.5 * U.nextRand(rngRun));
      }
      var pt = U.clampToMap(map, Math.cos(ang) * d, Math.sin(ang) * d, margin);
      if (avoidX === undefined || U.dist(pt[0], pt[1], avoidX, avoidY) >= (minDist || 0)) {
        return { x: pt[0], y: pt[1] };
      }
    }
    return { x: 0, y: 0 };
  };

  /* 数值文字：44 -> 四成四，80 -> 八成，100 -> 十成 */
  U.ratioText = function (ratio) {
    var digits = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九'];
    if (ratio >= 100) return '十成';
    var tens = Math.floor(ratio / 10);
    var ones = ratio % 10;
    var s = (tens === 10 ? '十' : digits[tens]) + '成';
    if (ones > 0) s += digits[ones];
    return s;
  };

  /* 时间戳 → YYYY-MM-DD HH:mm（档案显示用） */
  U.formatTime = function (ts) {
    try {
      var d = new Date(ts);
      if (isNaN(d.getTime())) return '';
      var p = function (n) { return n < 10 ? '0' + n : '' + n; };
      return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
    } catch (e) { return ''; }
  };
})(typeof window !== 'undefined' ? window : globalThis);
