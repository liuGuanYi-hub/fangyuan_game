/* 蛊真人：春秋重来 2.0 — 蛊虫与合炼配方定义
 * 所有数值为初始测试值，可试玩后调整。
 * 通过全局 FY2.GU_DEFS / FY2.RECIPES 暴露，兼容 file:// 经典脚本加载。
 */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};

  /* cost: 每次触发消耗的真元；hpCostPct: 以最大气血百分比为代价（血道） */
  FY2.GU_DEFS = {
    moonlight: {
      id: 'moonlight',
      name: '月光蛊',
      icon: '月',
      tier: 'jade',
      school: '月道',
      maxLv: 5,
      active: true,
      cost: 4,
      cd: 0.62,
      desc: '催动月刃自动索敌攻击。每0.62秒发出一道月刃。',
      levelDesc: function (lv) { return '月刃伤害 ' + (22 + lv * 6) + '，穿透 ' + (lv >= 5 ? 3 : 1) + '，耗真元 ' + 4; }
    },
    xiaoguang: {
      id: 'xiaoguang',
      name: '小光蛊',
      icon: '光',
      tier: 'jade',
      school: '月道',
      maxLv: 5,
      desc: '增幅月道蛊虫的月刃威力，也是合炼月芒蛊的材料。',
      levelDesc: function (lv) { return '月刃伤害 +' + (lv * 12) + '%；与月光蛊可合炼月芒蛊'; }
    },
    liquor: {
      id: 'liquor',
      name: '酒虫',
      icon: '酒',
      tier: 'gold',
      school: '通用',
      maxLv: 5,
      desc: '精炼真元，改善修行。减少真元消耗并提高真元恢复。',
      levelDesc: function (lv) { return '真元消耗 -' + (lv * 5) + '%，恢复 +' + (lv * 2) + '/秒，上限 +' + (lv * 10); }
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
      active: true,
      cost: 6,
      cd: 8,
      desc: '防御蛊虫，周期性消耗真元生成护盾并减少所受伤害。',
      levelDesc: function (lv) { return '每8秒耗6真元获得 ' + (lv * 9) + ' 护盾，受伤 -' + (lv * 4) + '%'; }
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
    },
    xueqi: {
      id: 'xueqi',
      name: '血气蛊',
      icon: '气',
      tier: 'crimson',
      school: '血道',
      maxLv: 5,
      active: true,
      cost: 0,
      hpCostPct: 3,
      cd: 2.0,
      desc: '以自身气血为代价射出追踪血刃，气血过低时不发动。也是合炼血月蛊的材料。',
      levelDesc: function (lv) { return '每2秒耗3%气血发追踪血刃，伤害 ' + (18 + lv * 5); }
    },

    /* ---------- 自由构筑（逆命模式 / 扩展）：各流派主动蛊 ---------- */
    yuehen: {
      id: 'yuehen',
      name: '月痕蛊',
      icon: '痕',
      tier: 'jade',
      school: '月道',
      origin: 'original',
      maxLv: 5,
      active: true,
      cost: 3,
      cd: 1.5,
      desc: '游戏原创。命中叠月痕，3层引爆。',
      levelDesc: function (lv) { return '每1.5秒耗3真元射月痕，命中叠层，3层爆炸伤害 ' + (26 + lv * 8); }
    },
    yueying: {
      id: 'yueying',
      name: '月影蛊',
      icon: '影',
      tier: 'jade',
      school: '月道',
      origin: 'original',
      maxLv: 5,
      active: true,
      cost: 7,
      cd: 5,
      desc: '游戏原创。每5秒消耗7真元生成追踪月影。',
      levelDesc: function (lv) { return '每5秒耗7真元生成 ' + (lv >= 5 ? 2 : 1) + ' 道追踪月影，伤害 ' + (20 + lv * 7); }
    },
    heishi: {
      id: 'heishi',
      name: '黑豕蛊',
      icon: '黑',
      tier: 'jade',
      school: '力道',
      maxLv: 5,
      desc: '游戏化。增加气血并强化冲刺。',
      levelDesc: function (lv) { return '气血 +' + (15 + lv * 5) + '；冲刺震荡半径 +' + (lv * 10) + '，伤害 +' + (lv * 4); }
    },
    yanjia: {
      id: 'yanjia',
      name: '岩甲蛊',
      icon: '岩',
      tier: 'jade',
      school: '力道',
      origin: 'original',
      maxLv: 5,
      active: true,
      cost: 6,
      cd: 8,
      desc: '游戏原创。周期性消耗真元生成护盾，破盾时冲击周围敌人。',
      levelDesc: function (lv) { return '每8秒耗6真元获得 ' + (lv * 10) + ' 护盾；护盾破碎时造成 ' + (lv * 9) + ' 范围伤害'; }
    },
    xueren: {
      id: 'xueren',
      name: '血刃蛊',
      icon: '刃',
      tier: 'crimson',
      school: '血道',
      origin: 'game',
      maxLv: 5,
      active: true,
      cost: 0,
      hpCostPct: 2.5,
      cd: 1.8,
      desc: '游戏化。以气血为代价发射血刃，气血不足时不发动。',
      levelDesc: function (lv) { return '每1.8秒耗2.5%气血发血刃，伤害 ' + (24 + lv * 7) + '；低血时伤害提升'; }
    },
    xuewu: {
      id: 'xuewu',
      name: '血雾蛊',
      icon: '雾',
      tier: 'crimson',
      school: '血道',
      origin: 'game',
      maxLv: 5,
      active: true,
      cost: 8,
      cd: 9,
      desc: '游戏化。在身周持续释放血雾，雾中敌人持续受伤。',
      levelDesc: function (lv) { return '每9秒耗8真元释放6秒血雾，范围 ' + (90 + lv * 8) + '，每秒伤 ' + (4 + lv * 2); }
    },
    niangu: {
      id: 'niangu',
      name: '念蛊',
      icon: '念',
      tier: 'gold',
      school: '智道',
      origin: 'game',
      maxLv: 5,
      active: true,
      cost: 3,
      cd: 2.0,
      desc: '游戏化。每2秒耗3真元发射念珠，优先标记目标。',
      levelDesc: function (lv) { return '每2秒耗3真元发念珠，伤害 ' + (16 + lv * 6) + '；标记目标受到伤害 +' + (lv * 3) + '%'; }
    },
    mihun: {
      id: 'mihun',
      name: '迷魂蛊',
      icon: '魂',
      tier: 'gold',
      school: '智道',
      origin: 'game',
      maxLv: 5,
      active: true,
      cost: 6,
      cd: 5,
      desc: '游戏化。近身释放迷魂，使敌人短暂减速。',
      levelDesc: function (lv) { return '每5秒耗6真元使近身敌人减速60%，持续 ' + (1.5 + lv * 0.3) + ' 秒'; }
    },
    huixin: {
      id: 'huixin',
      name: '慧心蛊',
      icon: '慧',
      tier: 'gold',
      school: '智道',
      origin: 'original',
      maxLv: 5,
      desc: '游戏原创。对受控（减速/标记）敌人伤害提升。',
      levelDesc: function (lv) { return '对受控敌人伤害 +' + (lv * 8) + '%'; }
    },
    shengxi: {
      id: 'shengxi',
      name: '生息蛊',
      icon: '息',
      tier: 'jade',
      school: '通用',
      origin: 'original',
      maxLv: 5,
      desc: '游戏原创。周期性回复气血。',
      levelDesc: function (lv) { return '每 ' + Math.max(4, 10 - lv * 0.8).toFixed(1) + ' 秒回复 ' + (2 + lv) + ' 气血'; }
    },
    juling: {
      id: 'juling',
      name: '聚灵蛊',
      icon: '灵',
      tier: 'jade',
      school: '通用',
      origin: 'original',
      maxLv: 5,
      desc: '游戏原创。提升经验球拾取范围与感悟获取。',
      levelDesc: function (lv) { return '拾取范围 +' + (lv * 20) + '，感悟获取 +' + (lv * 5) + '%'; }
    },

    /* ---------- 合炼所得（二转 / 三转） ---------- */
    yuemang: {
      id: 'yuemang',
      name: '月芒蛊',
      icon: '芒',
      tier: 'gold',
      school: '月道',
      maxLv: 5,
      active: true,
      cost: 7,
      cd: 0.7,
      desc: '二转月道蛊。每次射出两道月刃，穿透两敌。',
      levelDesc: function (lv) { return '月刃伤害 ' + (34 + lv * 8) + ' ×2 道，穿透 2，耗真元 7'; }
    },
    siwei_liquor: {
      id: 'siwei_liquor',
      name: '四味酒虫',
      icon: '味',
      tier: 'gold',
      school: '通用',
      maxLv: 5,
      desc: '二转酒道蛊。两只酒虫与酸甜苦辣四味酒合炼而成，真元消耗 -25%。',
      levelDesc: function (lv) { return '真元消耗 -25%，恢复 +' + (8 + lv * 3) + '/秒，上限 +' + (30 + lv * 6); }
    },
    baiyu: {
      id: 'baiyu',
      name: '白玉蛊',
      icon: '玉',
      tier: 'gold',
      school: '力道',
      maxLv: 5,
      active: true,
      cost: 5,
      cd: 6,
      desc: '二转防御蛊。白豕与玉皮合炼，强化防御，不保留白豕的力量提升。',
      levelDesc: function (lv) { return '每6秒耗5真元获得 ' + (18 + lv * 5) + ' 护盾，受伤 -' + (15 + lv * 2) + '%'; }
    },
    xueyue: {
      id: 'xueyue',
      name: '血月蛊',
      icon: '血月',
      tier: 'crimson',
      school: '月道',
      maxLv: 5,
      active: true,
      cost: 10,
      cd: 0.65,
      desc: '三转月道蛊。月芒与血气合炼，三道血月刃，命中回复气血。',
      levelDesc: function (lv) { return '血月刃伤害 ' + (48 + lv * 10) + ' ×3 道，穿透 3，命中回 1 气血，耗真元 10'; }
    }
  };

  /* 升级三选一池：只包含本幕可获得的凡蛊（合炼产物不进池） */
  FY2.GU_POOL = [
    'moonlight', 'xiaoguang', 'yuehen', 'yueying',
    'boar', 'heishi', 'jade_skin', 'yanjia',
    'liquor', 'lotus', 'bloodskull', 'xueqi', 'xueren', 'xuewu',
    'niangu', 'mihun', 'huixin',
    'shengxi', 'juling'
  ];

  /* 学派分组（供构筑面板与杀招展示） */
  FY2.SCHOOLS = {
    '月道': ['moonlight', 'xiaoguang', 'yuehen', 'yueying', 'yuemang', 'xueyue'],
    '力道': ['boar', 'heishi', 'jade_skin', 'yanjia', 'baiyu'],
    '血道': ['bloodskull', 'xueqi', 'xueren', 'xuewu'],
    '智道': ['niangu', 'mihun', 'huixin'],
    '通用': ['liquor', 'lotus', 'siwei_liquor', 'shengxi', 'juling']
  };

  /* 原创杀招：主蛊 Lv5 + 辅蛊 Lv3 可解锁，占一槽（独立于 4 个普通蛊槽，最多装备 2 个）
   * 配方解锁后消耗元石与蛊材；装备时两个材料蛊的原始效果不再触发（game.js 中处理） */
  FY2.KILLS = [
    {
      id: 'yue_hua_qian_ren',
      name: '月华千刃',
      main: 'moonlight', off: 'yuehen',
      stones: 60, materials: 8,
      desc: '月华千刃：每1秒5道穿透月刃，命中叠月痕，3层引爆。',
      school: '月道'
    },
    {
      id: 'li_po_qian_jun',
      name: '力破千军',
      main: 'boar', off: 'heishi',
      stones: 50, materials: 6,
      desc: '冲刺时释放震荡：180%攻击范围伤害、击退与短暂无敌。',
      school: '力道'
    },
    {
      id: 'xue_hai_kuang_chao',
      name: '血海狂潮',
      main: 'xueqi', off: 'xueren',
      stones: 55, materials: 8,
      desc: '每3秒消耗当前气血5%释放血刃，击杀蓄血气，满额爆发回血。',
      school: '血道'
    },
    {
      id: 'wan_nian_qiu_long',
      name: '万念囚笼',
      main: 'niangu', off: 'mihun',
      stones: 65, materials: 9,
      desc: '每7秒释放持续3秒的控制领域，领域内敌人持续受伤并受念珠追击。',
      school: '智道'
    },
    {
      id: 'yue_zhao_wan_nian',
      name: '月照万念',
      main: 'moonlight', off: 'niangu',
      stones: 55, materials: 7,
      desc: '月刃命中时生成念珠，在附近敌人间跳跃。',
      school: '月道'
    },
    {
      id: 'xue_jia_ni_ming',
      name: '血甲逆命',
      main: 'bloodskull', off: 'yanjia',
      stones: 60, materials: 8,
      desc: '低血时获得血甲，破盾血爆，冷却15秒。',
      school: '血道'
    }
  ];

  /* 合炼配方：needs 为所需蛊虫及最低等级；materials 为蛊材；stones 为元石 */
  FY2.RECIPES = [
    {
      id: 'yuemang',
      name: '月芒蛊',
      result: 'yuemang',
      needs: { moonlight: 2, xiaoguang: 2 },
      stones: 15,
      materials: 2,
      desc: '月光蛊 Lv.2 + 小光蛊 Lv.2（两只小光蛊炼入）→ 二转月芒蛊。'
    },
    {
      id: 'siwei_liquor',
      name: '四味酒虫',
      result: 'siwei_liquor',
      needs: { liquor: 2 },
      stones: 20,
      materials: 4,
      desc: '酒虫 Lv.2 + 酸甜苦辣四味酒（蛊材 4）→ 二转四味酒虫。'
    },
    {
      id: 'baiyu',
      name: '白玉蛊',
      result: 'baiyu',
      needs: { boar: 2, jade_skin: 2 },
      stones: 25,
      materials: 3,
      desc: '白豕蛊 Lv.2 + 玉皮蛊 Lv.2 → 二转白玉蛊（强化防御，不保留白豕力量）。'
    },
    {
      id: 'xueyue',
      name: '血月蛊',
      result: 'xueyue',
      needs: { yuemang: 2, xueqi: 2 },
      stones: 40,
      materials: 6,
      desc: '月芒蛊 Lv.2 + 血气蛊 Lv.2 → 三转血月蛊。'
    }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
