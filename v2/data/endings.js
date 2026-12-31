/* 蛊真人：春秋重来 2.0 — 六结局配置（data/endings.js，纯数据 / 经典 script / 无 DOM） */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};

  /*
   * 结局优先级说明（priority 降序，高者优先）：
   * 1. 原著路线「魔性不改」优先级最高（90），压过一切原创路线：
   *    即便玩家在 escapeRoute 选了 solo/clan/defy，只要同时满足原著三条件
   *    （血颅蛊 + 阴阳转身蛊 + 白凝冰同行），依旧判定为魔性不改。
   * 2. 原创路线按 独行天下 80 > 古月遗脉 70 > 一念逆天 60 排列；
   *    显式 escapeRoute（modao|solo|clan|defy）会先匹配对应结局，但必须满足该结局
   *    conditions；条件不满足时回退到失败结局（血湖亡魂 / 光阴断绝）。
   * 3. 失败结局优先级最低：血湖亡魂 20（无安全退路命陨），光阴断绝 10（重生耗尽/时线尽断）。
   *
   * conditions 写法（由 src/endings.js 解释）：
   *   { flag:'key', value:true }                  run.flags[key] 为真（布尔/数值均可）
   *   { flag:'key', equals:'str' }                run.flags[key] === 字符串
   *   { flag:'key', notValue:true }               run.flags[key] 不为该值
   *   { flag:'key', gte:12 }                      Number(run.flags[key]) >= 数值
   *   { flag:'key', lte:0 }                       Number(run.flags[key]) <= 数值
   *   { flag:'key', truthy:true }                 同 value:true（显式写法）
   *   { any:[ {...}, {...} ] }                    任一子条件满足（用于「声望 或 青书关系」这类）
   *   { all:[ {...}, {...} ] }                    全部子条件满足
   *   { aptitudeKey:'jue' }                       资质 key 判定（run.aptitude / run.player.aptitude / G.run.*）
   * 条件项可带 { optional:true }，表示不参与该结局的硬判定，仅作接入提示（如灾难已发生）。
   *   { run:function(run,G){ return true; }, label:'说明' }  自定义动态条件（纯函数；仅失败结局使用）
   *
   * 失败结局不含 routeFlag：
   *   xuehu_wanghun  当游戏以失败/阵亡结算，或按 flags 推导后无任何成功路线成立时的默认回退；
   *   guangyin_duanjue 当灾难后 rebirths>=2 且第五幕未完成（时间线耗尽），或明显的光阴断绝
   *                    （阵亡且重生已用尽），否则回退到血湖亡魂。
   */

  FY2.ENDINGS = [
    {
      /* 原著路线（最高优先级）：掌握血湖真相，剧情重生后夺取血颅蛊与阴阳转身蛊，与白凝冰启程白骨山。 */
      id: 'modao_bugai',
      name: '魔性不改',
      type: '原著路线',
      success: true,
      priority: 90,
      label: '魔性不改',
      summary: '掌握血湖真相，剧情重生后夺取血颅蛊与阴阳转身蛊，与白凝冰启程白骨山。',
      nextVolume: '白骨山',
      nextVolumeStatus: '待开发',
      routeFlag: 'escapeRoute',
      routeValue: 'modao',
      conditions: [
        { flag: 'bloodSkull', value: true },
        { flag: 'yinyang', value: true },
        { flag: 'allyBai', value: true },
        { flag: 'secondTimeline', value: true }
      ]
    },
    {
      /* 原创路线：走独行之路，独自撤离青茅山，不被大势裹挟。 */
      id: 'duxing_tianxia',
      name: '独行天下',
      type: '原创路线',
      success: true,
      priority: 80,
      label: '独行天下',
      summary: '弃阵独行，不托庇于族，不寄望于天，孤身一人闯出青茅山狼潮与血湖之劫。',
      nextVolume: '白骨山',
      nextVolumeStatus: '待开发',
      routeFlag: 'escapeRoute',
      routeValue: 'solo',
      conditions: [
        { flag: 'catastropheChoice', equals: 'solo' }
      ]
    },
    {
      /* 原创路线：带古月族人撤离，靠声望/队伍关系/青书关系立住古月遗脉。 */
      id: 'guyue_yimai',
      name: '古月遗脉',
      type: '原创路线',
      success: true,
      priority: 70,
      label: '古月遗脉',
      summary: '求援四方，以声望与族中情分聚拢残部，带古月一脉走出青茅山。',
      nextVolume: '白骨山',
      nextVolumeStatus: '待开发',
      routeFlag: 'escapeRoute',
      routeValue: 'clan',
      conditions: [
        { flag: 'catastropheChoice', equals: 'clan' },
        { any: [
          { flag: 'reputation', gte: 12 },
          { flag: 'qingshuRelation', gte: 12 },
          { flag: 'groupRelation', gte: 45 }
        ] }
      ]
    },
    {
      /* 原创路线：逆命而行，压住反噬，走上逆天之路。 */
      id: 'yinian_nitian',
      name: '一念逆天',
      type: '原创路线',
      success: true,
      priority: 60,
      label: '一念逆天',
      summary: '不服天意，以十绝体硬压反噬，一念既起，逆天改命。',
      nextVolume: '白骨山',
      nextVolumeStatus: '待开发',
      routeFlag: 'escapeRoute',
      routeValue: 'defy',
      conditions: [
        { flag: 'suppressBacklash', value: true },
        { aptitudeKey: 'jue', label: '十绝体（aptitude.key === "jue"）' }
      ]
    },
    {
      /* 失败结局（默认回退）：无安全退路 / 阵亡。
       * 由引擎在灾难前或逃生失败时结算；resolve 中作为「显式路线条件不满足」的 fallback。 */
      id: 'xuehu_wanghun',
      name: '血湖亡魂',
      type: '失败结局',
      success: false,
      priority: 20,
      label: '血湖亡魂',
      summary: '未得传承，亦无退路，血湖之畔魂归青茅山，再入轮回。',
      nextVolume: '',
      nextVolumeStatus: '',
      failKind: 'death',
      failureCause: 'noSafeRoute',
      conditions: [
        { run: function (run) {
            return (typeof run.hp === 'number' && run.hp <= 0) ||
                   (run.flags && run.flags.killed === true) ||
                   (run.flags && run.flags.endingFail === 'xuehu_wanghun');
          }, label: '无安全退路且气血耗尽（hp<=0）/ 灾难前阵亡' }
      ],
      /* 回退判定：无任何成功路线成立且无失败信号时，默认归入此结局 */
      isDefaultFail: true
    },
    {
      /* 失败结局：灾难后重生耗尽（rebirths>=2）且第五幕未完成，光阴断绝。 */
      id: 'guangyin_duanjue',
      name: '光阴断绝',
      type: '失败结局',
      success: false,
      priority: 10,
      label: '光阴断绝',
      summary: '春秋蝉力尽，光阴不再倒流，岁月断于青茅山，此身再无重来。',
      nextVolume: '',
      nextVolumeStatus: '',
      failKind: 'time',
      failureCause: 'timelineExhausted',
      conditions: [
        { flag: 'catastrophe', value: true },
        { optional: true, flag: 'act5Done', notValue: true, label: '灾难后尚未走完第五幕' },
        { run: function (run) {
            return (Number(run.rebirths) || 0) >= 2;
          }, label: 'reborn 次数已达上限（rebirths>=2）' },
        { any: [
          { flag: 'endingFail', equals: 'guangyin_duanjue' },
          { run: function (run,G) { return !!(G && G.failed) || !!(run.flags && run.flags.failed === true); }, label: '引擎结算失败' }
        ] }
      ]
    }
  ];
})(typeof window !== 'undefined' ? window : globalThis);
