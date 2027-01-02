/* 蛊真人：春秋重来 2.0 — 第二幕「学堂争锋」数据：房间、考核、商队、奇遇池
 * 全部为游戏化原创改编，剧情节点参考设计文档第二幕（22–86 节）的时序。
 */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};

  /* ---------- 第二幕主线地图（含分支） ----------
   * 主线：act_end(第一幕终) → school_gate(学堂山门) → moon_blade(月刃考核) → fist_ring(拳脚演武)
   *      → classroom(学堂争鸣：班头任命/同窗切磋) → frog_caravan(蛤蟆商队：赌石/交易) → zijin_stone(紫金石解石)
   *      → year_end(年末考核：挑战方正) → act2_end(第二幕终)
   * 分支：classroom 可选 同窗切磋(duel) 或 直奔商队；frog_caravan 可选 解石或 花酒遗藏石门(act1 的 shrine 也可作为支线)
   */
  FY2.ACT2 = {
    id: 2,
    title: '第二幕 · 学堂争锋',
    rooms: {
      school_gate: {
        id: 'school_gate',
        act: 2,
        type: 'story',
        title: '学堂山门',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 150 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '学堂山门，青瓦石院。新的考核季开始了——先去月刃场。' }
        ],
        npcs: [],
        portalFlags: ['schoolArrived'],
        onEnter: [{ type: 'flag', key: 'schoolArrived', value: true }],
        checkpoint: true,
        exits: [{ to: 'moon_blade', label: '前往月刃考核场' }]
      },

      moon_blade: {
        id: 'moon_blade',
        act: 2,
        type: 'exam',
        examId: 'moon_blade',
        title: '月刃考核场',
        objective: '在月刃考核中取得好成绩',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 180 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '家老', text: '月刃考核：限时清除石靶与游狼。名列前茅者可得元石奖励。' }
        ],
        npcs: [
          {
            id: 'moon_exam',
            name: '月刃考核',
            x: 0, y: -140,
            label: '开始考核',
            kind: 'exam',
            examId: 'moon_blade',
            lines: [
              { who: '旁白', text: '演武石靶立在院中，远处几头电狼放了出来。鼓声一响，考核开始！' }
            ]
          }
        ],
        checkpoint: false,
        exits: [{ to: 'fist_ring', label: '前往拳脚演武场' }]
      },

      fist_ring: {
        id: 'fist_ring',
        act: 2,
        type: 'exam',
        examId: 'fist_ring',
        title: '拳脚演武场',
        objective: '在拳脚演武中取得好成绩',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 180 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '家老', text: '拳脚演武：近身相搏，胜者可得二十元石。擂台上的比试，点到为止。' }
        ],
        npcs: [
          {
            id: 'fist_exam',
            name: '拳脚演武',
            x: 0, y: -140,
            label: '登台演武',
            kind: 'exam',
            examId: 'fist_ring',
            lines: [
              { who: '旁白', text: '擂台上，几名同窗摩拳擦掌。家老令旗一落，对手扑了上来。' }
            ]
          }
        ],
        checkpoint: false,
        exits: [{ to: 'classroom', label: '前往学堂争鸣' }]
      },

      classroom: {
        id: 'classroom',
        act: 2,
        type: 'story',
        title: '学堂争鸣',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 160 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '学堂中，同窗们议论纷纷。家老将宣布班头与副班头的人选，也可与同窗切磋一番。' }
        ],
        npcs: [
          {
            id: 'class_elder',
            name: '家老',
            x: -110, y: -140,
            label: '任职',
            lines: [
              { who: '家老', text: '班头一职，需担责任。你可愿接受？' }
            ],
            choices: [
              {
                id: 'accept_head',
                label: '接受班头之职',
                desc: '每期补助 10 元石（小）——游戏化：立得 10 元石，声望提升。',
                once: true,
                effects: [{ type: 'flag', key: 'classRole', value: 'head' }, { type: 'stones', amount: 10 }, { type: 'flag', key: 'classRoleDone', value: true }]
              },
              {
                id: 'decline_head',
                label: '婉拒班头 · 只求修行',
                desc: '不接职务，获得少量元石与蛊材（游戏化）。',
                once: true,
                effects: [{ type: 'flag', key: 'classRole', value: 'none' }, { type: 'stones', amount: 6 }, { type: 'materials', amount: 2 }, { type: 'flag', key: 'classRoleDone', value: true }]
              }
            ]
          },
          {
            id: 'class_duel',
            name: '同窗',
            x: 110, y: -140,
            label: '切磋',
            lines: [
              { who: '同窗', text: '敢不敢切磋一场？点到为止，输赢不伤和气。' }
            ],
            choices: [
              {
                id: 'duel_accept',
                label: '与同窗切磋（非致命）',
                desc: '进入切磋房：以招式击败对手，胜得元石与感悟。',
                once: true,
                effects: [{ type: 'flag', key: 'duelPath', value: 'duel' }, { type: 'flag', key: 'duelDone', value: true }]
              },
              {
                id: 'duel_skip',
                label: '不比了 · 前往商队',
                desc: '省下时间，直接去蛤蟆商队。',
                once: true,
                effects: [{ type: 'flag', key: 'duelPath', value: 'skip' }, { type: 'flag', key: 'duelDone', value: true }]
              }
            ]
          }
        ],
        portalFlags: ['classRoleDone', 'duelDone'],
        exits: [{
          toByFlag: { flag: 'duelPath', default: 'wander' },
          labels: { duel: '前往同窗切磋台', skip: '前往山道奇遇', wander: '前往山道奇遇' }
        }]
      },

      /* ---------- 随机奇遇房：进入时按种子从奇遇池抽取 ---------- */
      wander: {
        id: 'wander',
        act: 2,
        type: 'encounter',
        title: '山道奇遇',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 160 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '山道曲折，路边似乎有事发生……' }
        ],
        npcs: [],
        portalFlags: ['wanderDone'],
        onEnter: [{ type: 'flag', key: 'wanderDone', value: true }],
        exits: [{ to: 'frog_caravan', label: '前往蛤蟆商队' }]
      },

      duel: {
        id: 'duel',
        act: 2,
        type: 'duel',
        title: '同窗切磋台',
        objective: '击败同窗（非致命，不会死亡）',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 200 },
        portal: { x: 0, y: -390 },
        waves: [
          [{ type: 'student', count: 2 }],
          [{ type: 'student', count: 3 }, { type: 'student_elite', count: 1 }]
        ],
        reward: { xp: 120, stones: 30, materials: 3 },
        nonLethal: true,
        exits: [{ to: 'wander', label: '前往山道奇遇' }]
      },

      frog_caravan: {
        id: 'frog_caravan',
        act: 2,
        type: 'shop',
        title: '蛤蟆商队',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 160 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '山道上摊贩林立，货箱堆叠。蛤蟆商队的商心慈正与族人清点货物，货箱中隐约可见紫金石。' }
        ],
        npcs: [
          {
            id: 'caravan_boss',
            name: '商心慈',
            x: -120, y: -140,
            label: '交易',
            kind: 'shop',
            lines: [
              { who: '商心慈', text: '这位郎君，可要看看我的货？元石换真元、蛊材，童叟无欺。' }
            ],
            /* 关闭商店后完成商队事件并开启出口（商店交互不执行 choices，故用 onClose 效果） */
            onClose: [
              { type: 'flag', key: 'caravanDone', value: 'zijin' },
              { type: 'flag', key: 'caravanLeft', value: true }
            ],
            shopItems: [
              { id: 'buy_materials', label: '买蛊材 x3', cost: 12, effects: [{ type: 'materials', amount: 3 }], desc: '花 12 元石换 3 份蛊材。' },
              { id: 'buy_xiaoguang', label: '买小光蛊', cost: 18, effects: [{ type: 'gu', id: 'xiaoguang' }], desc: '花 18 元石换一只小光蛊。' },
              { id: 'buy_yuehen', label: '买月痕蛊', cost: 20, effects: [{ type: 'gu', id: 'yuehen' }], desc: '花 20 元石换一只月痕蛊（游戏原创）。' }
            ],
            choices: [
              {
                id: 'caravan_leave',
                label: '前往紫金石摊',
                desc: '继续行程，去看看能解出什么的紫金石。',
                once: true,
                effects: [{ type: 'flag', key: 'caravanDone', value: 'zijin' }]
              }
            ]
          },
          {
            id: 'caravan_zijin',
            name: '紫金石',
            x: 120, y: -140,
            label: '解石',
            lines: [
              { who: '旁白', text: '摊上摆着几块紫金石，解石全凭眼力与运气。' }
            ],
            choices: [
              {
                id: 'zijin_hard',
                label: '重金解石 · 一搏运气',
                desc: '花 25 元石，可能获得稀有蛊虫或元石/蛊材。',
                cond: { stonesAtLeast: 25 },
                once: true,
                effects: [{ type: 'stones', amount: -25 }, { type: 'event', id: 'zijin_gamble' }]
              },
              {
                id: 'zijin_safe',
                label: '保守换料 · 换些蛊材',
                desc: '不赌，直接获得 4 蛊材。',
                once: true,
                effects: [{ type: 'materials', amount: 4 }]
              }
            ]
          }
        ],
        portalFlags: ['caravanDone'],
        exits: [{ to: 'year_end', label: '前往年末考核' }]
      },

      year_end: {
        id: 'year_end',
        act: 2,
        type: 'boss',
        title: '年末考核 · 方正',
        objective: '击败同窗方正（非致命考核）',
        map: { shape: 'circle', r: 500 },
        spawn: { x: 0, y: 280 },
        portal: { x: 0, y: -410 },
        waves: [
          [{ type: 'student_elite', count: 1 }, { type: 'student', count: 2 }, { type: 'wolf', count: 2 }],
          [{ type: 'student_elite', count: 1 }, { type: 'student', count: 3 }, { type: 'wolf', count: 3 }],
          [{ type: 'student_elite', count: 2 }, { type: 'wolf', count: 4 }]
        ],
        reward: { xp: 260, stones: 120, materials: 8 },
        nonLethal: true,
        exits: [{ to: 'act2_end', label: '领取年末奖励' }]
      },

      act2_end: {
        id: 'act2_end',
        act: 2,
        type: 'story',
        title: '第二幕终 · 学堂争锋',
        map: { shape: 'circle', r: 460 },
        spawn: { x: 0, y: 80 },
        portal: { x: 0, y: -360 },
        intro: [
          { who: '旁白', text: '年末考核落幕。家老将奖励颁下，学堂的争锋告一段落。' },
          { who: '方源', text: '第二幕至此。学堂里的人情冷暖，不过是青茅山这盘棋的一角。' },
          { who: '旁白', text: '下一幕 · 小组与山林。家老已在后山编组，新晋蛊师们即将进山历练。' }
        ],
        onEnter: [{ type: 'flag', key: 'act2Done', value: true }, { type: 'stones', amount: 100 }],
        npcs: [],
        portalFlags: ['act2Done'],
        checkpoint: true,
        exits: [{ to: 'forest_gate', label: '下一幕 · 小组与山林' }]
      }
    }
  };

  /* ---------- 第二幕敌人补充（同窗/蛊师/石靶） ---------- */
  FY2.ENEMY_DEFS.target = {
    id: 'target', name: '石靶', hp: 55, speed: 0, dmg: 0, radius: 16, xp: 10, color: '#9aa59f', ai: 'static'
  };
  FY2.ENEMY_DEFS.student = {
    id: 'student', name: '同窗', hp: 170, speed: 135, dmg: 12, radius: 17, xp: 45, color: '#c9a66b',
    ai: 'ranged', shootCd: 1.6, projectileSpeed: 260, projectileDmg: 10
  };
  FY2.ENEMY_DEFS.student_elite = {
    id: 'student_elite', name: '方正', hp: 420, speed: 140, dmg: 18, radius: 21, xp: 120, color: '#e8dfc7',
    ai: 'ranged_elite', shootCd: 1.3, projectileSpeed: 290, projectileDmg: 14, chargeCd: 4.5, chargeWindup: 0.6, chargeSpeed: 420
  };

  /* ---------- 房间地图顺序（供 HUD 房间图显示） ---------- */
  FY2.ACT_MAP = {
    1: [
      { id: 'rebirth', label: '重生' }, { id: 'bamboo', label: '竹林' },
      { id: 'trial', label: '初炼' }, { id: 'act_end', label: '幕终' }
    ],
    2: [
      { id: 'school_gate', label: '山门' }, { id: 'moon_blade', label: '月刃' }, { id: 'fist_ring', label: '演武' },
      { id: 'classroom', label: '争鸣' }, { id: 'duel', label: '切磋' }, { id: 'wander', label: '奇遇' },
      { id: 'frog_caravan', label: '商队' }, { id: 'year_end', label: '年末' }, { id: 'act2_end', label: '幕终' }
    ]
  };

  /* 房间统一查找（两幕） */
  FY2.roomById = function (id) {
    return (FY2.ACT1 && FY2.ACT1.rooms[id]) || (FY2.ACT2 && FY2.ACT2.rooms[id]) || null;
  };

  /* ---------- 奇遇池（进入房间时按种子随机抽取） ---------- */
  FY2.ENCOUNTERS = [
    {
      id: 'uncle_aunt',
      name: '舅父舅母的算计',
      lines: [
        { who: '旁白', text: '舅父舅母登门，话里话外都想占你几分家产，脸上却堆着笑。' }
      ],
      choices: [
        { id: 'enc_stand_firm', label: '据理力争', desc: '得 8 元石，家族对你的关注略增。', effects: [{ type: 'stones', amount: 8 }, { type: 'flag', key: 'familyWatch', value: 'high' }] },
        { id: 'enc_yield', label: '暂且忍耐', desc: '换得 3 蛊材，不惹是非。', effects: [{ type: 'materials', amount: 3 }] }
      ]
    },
    {
      id: 'liquor_tail',
      name: '酒虫踪迹',
      lines: [
        { who: '旁白', text: '山道旁酒香扑鼻，似有酒虫出没的痕迹。' }
      ],
      choices: [
        { id: 'enc_follow_liquor', label: '循香追踪', desc: '得一只酒虫（若未满级）。', effects: [{ type: 'gu', id: 'liquor' }] },
        { id: 'enc_keep_watch', label: '留钱修行', desc: '得 10 元石。', effects: [{ type: 'stones', amount: 10 }] }
      ]
    },
    {
      id: 'hunter_help',
      name: '猎户求助',
      lines: [
        { who: '旁白', text: '山下猎户被野猪群逼得走投无路，向你求援。' }
      ],
      choices: [
        { id: 'enc_help_hunter', label: '出手相助', desc: '消耗 2 蛊材，换得 3 元石与猎户的善意（旗标）。', effects: [{ type: 'materials', amount: -2 }, { type: 'stones', amount: 3 }, { type: 'flag', key: 'hunterFriend', value: true }] },
        { id: 'enc_ignore_hunter', label: '事不关己', desc: '不作停留。', effects: [] }
      ]
    },
    {
      id: 'wine_trace',
      name: '四味酒',
      lines: [
        { who: '旁白', text: '市集角落，有人悄悄兜售酸甜苦辣四味酒。' }
      ],
      choices: [
        { id: 'enc_buy_wine', label: '买下四味酒', desc: '花 12 元石得 4 蛊材（合炼四味酒虫所需）。', effects: [{ type: 'stones', amount: -12 }, { type: 'materials', amount: 4 }] },
        { id: 'enc_pass_wine', label: '不感兴趣', desc: '离开。', effects: [] }
      ]
    }
  ];

  /* 紫金石解石结果表（由 G.resolveEvent('zijin_gamble') 使用） */
  FY2.EVENTS = {
    zijin_gamble: {
      title: '紫金石解石',
      roll: function (run, U) {
        var r = U.nextRand(run);
        if (r < 0.18) return { text: '紫金石裂开，一块泛着紫光的灵石滚出——得 45 元石！', effects: [{ type: 'stones', amount: 45 }] };
        if (r < 0.42) return { text: '石中封着一只沉睡的月痕蛊，你得了它。', effects: [{ type: 'gu', id: 'yuehen' }] };
        if (r < 0.68) return { text: '解出几块残玉，换得 6 份蛊材。', effects: [{ type: 'materials', amount: 6 }] };
        return { text: '石中空空如也，二十五元石打了水漂。', effects: [] };
      }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
