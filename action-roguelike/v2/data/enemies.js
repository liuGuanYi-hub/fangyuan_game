/* 蛊真人：春秋重来 2.0 — 敌人定义（第一幕）
 * 通过全局 FY2.ENEMY_DEFS 暴露。
 */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};

  FY2.ENEMY_DEFS = {
    wolf: {
      id: 'wolf',
      name: '电狼',
      hp: 40,
      speed: 120,
      dmg: 10,
      radius: 15,
      xp: 12,
      color: '#5a8fb8',
      ai: 'chase'
    },
    elite_wolf: {
      id: 'elite_wolf',
      name: '豪电狼',
      hp: 110,
      speed: 150,
      dmg: 16,
      radius: 21,
      xp: 28,
      color: '#7fb7dd',
      ai: 'charge',
      chargeCd: 3.2,
      chargeWindup: 0.55,
      chargeSpeed: 430
    },
    boss_wolf: {
      id: 'boss_wolf',
      name: '雷冠头狼',
      hp: 520,
      speed: 105,
      dmg: 22,
      radius: 34,
      xp: 120,
      color: '#a9d6f0',
      ai: 'boss',
      chargeCd: 2.8,
      chargeWindup: 0.6,
      chargeSpeed: 420,
      ringCd: 4.2
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
