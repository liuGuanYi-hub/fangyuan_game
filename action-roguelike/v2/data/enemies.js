/* 蛊真人：春秋重来 2.0 — 敌人定义（第一幕 + M2 扩展）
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
    boar: {
      id: 'boar',
      name: '野猪',
      hp: 58,
      speed: 135,
      dmg: 14,
      radius: 18,
      xp: 18,
      color: '#8a6a4a',
      ai: 'charge',
      chargeCd: 2.4,
      chargeWindup: 0.45,
      chargeSpeed: 470
    },
    monkey: {
      id: 'monkey',
      name: '石猴',
      hp: 46,
      speed: 128,
      dmg: 15,
      radius: 16,
      xp: 16,
      color: '#9aa59f',
      ai: 'leap',
      leapCd: 2.8,
      leapWindup: 0.55,
      leapRadius: 70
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
    },
    monkey_king: {
      id: 'monkey_king',
      name: '石猴王',
      hp: 460,
      speed: 120,
      dmg: 24,
      radius: 32,
      xp: 140,
      color: '#c7c2b4',
      ai: 'monkey_king',
      leapCd: 2.6,
      leapWindup: 0.6,
      leapRadius: 95,
      rockCd: 2.4,
      rockSpeed: 300
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
