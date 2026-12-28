/* 蛊真人：春秋重来 2.0 — 蛊虫定义
 * 所有数值为初始测试值，可试玩后调整。
 * 通过全局 FY2.GU_DEFS 暴露，兼容 file:// 经典脚本加载。
 */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};

  FY2.GU_DEFS = {
    moonlight: {
      id: 'moonlight',
      name: '月光蛊',
      icon: '月',
      tier: 'jade',
      school: '月道',
      maxLv: 5,
      desc: '催动月刃自动索敌攻击。每0.62秒发出一道月刃，耗4真元。',
      levelDesc: function (lv) { return '月刃伤害 ' + (22 + lv * 6) + '，穿透 ' + (lv >= 5 ? 3 : 1); }
    },
    liquor: {
      id: 'liquor',
      name: '酒虫',
      icon: '酒',
      tier: 'gold',
      school: '通用',
      maxLv: 5,
      desc: '精炼真元，改善修行。减少真元消耗并提高真元恢复。',
      levelDesc: function (lv) { return '真元消耗 -' + (lv * 5) + '%，恢复 +' + (lv * 2) + '/秒'; }
    },
    boar: {
      id: 'boar',
      name: '白豕蛊',
      icon: '豕',
      tier: 'jade',
      school: '力道',
      maxLv: 5,
      desc: '强化气血与身法，冲刺时产生震荡波。',
      levelDesc: function (lv) { return '气血 +' + (lv * 16) + '，速度 +' + (lv * 14) + '，冲刺震荡 ' + (lv * 12) + ' 伤害'; }
    },
    jade_skin: {
      id: 'jade_skin',
      name: '玉皮蛊',
      icon: '玉',
      tier: 'jade',
      school: '力道',
      maxLv: 5,
      desc: '防御蛊虫，周期性生成护盾并减少所受伤害。',
      levelDesc: function (lv) { return '每8秒获得 ' + (lv * 9) + ' 护盾，受伤 -' + (lv * 4) + '%'; }
    },
    lotus: {
      id: 'lotus',
      name: '天元宝莲',
      icon: '莲',
      tier: 'gold',
      school: '通用',
      maxLv: 5,
      desc: '三转稀有资源蛊，提升真元上限与恢复。',
      levelDesc: function (lv) { return '真元上限 +' + (lv * 18) + '，恢复 +' + (lv * 3) + '/秒'; }
    },
    bloodskull: {
      id: 'bloodskull',
      name: '血颅蛊',
      icon: '血',
      tier: 'crimson',
      school: '血道',
      maxLv: 5,
      desc: '卷末重要剧情资源，此处为游戏化测试效果：击杀回血。',
      levelDesc: function (lv) { return '击杀回复 ' + (1 + Math.floor(lv * 0.8)) + ' 气血'; }
    }
  };

  // 升级三选一池：只包含本幕可获得的蛊虫（后续幕再扩展）
  FY2.GU_POOL = ['moonlight', 'liquor', 'boar', 'jade_skin', 'lotus', 'bloodskull'];
})(typeof window !== 'undefined' ? window : globalThis);
