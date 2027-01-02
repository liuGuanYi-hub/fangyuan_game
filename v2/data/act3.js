/* 蛊真人：春秋重来 2.0 — 第三幕「小组与山林」数据：小组、任务、石猴洞、白凝冰与青书冲突
 * 全部为游戏化原创改编，剧情节点参考设计文档第三幕（87–144 节）的时序。
 * 结构参照 data/act2.js：FY2.ACT3.rooms；敌人并入 FY2.ENEMY_DEFS；奇遇并入 FY2.ENCOUNTERS；事件并入 FY2.EVENTS。
 */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};

  /* ---------- 第三幕主线地图（含分支） ----------
   * 主线：act2_end(第二幕终) → forest_gate(山林入口：小组选择) → group_camp(小组营地：领任务/队伍/合炼/商店)
   *      → mountain_wander(山道奇遇，按种子抽第三幕奇遇) → deer_hunt(捕捉野鹿，非致命) 或 frozen_marsh(腐泥冻土) → beast_tide(小兽潮)
   *      → boar_ridge(野猪坡岔路：挑战/绕行) → boar_fight(獠牙野猪王，可选) → hidden_tomb(深层花酒遗藏)
   *      → stone_monkey(石猴洞：石猴王) → bai_meet(白凝冰遭遇：交战/周旋/撤退) → bai_fight(可选遭遇战)
   *      → qingshu_conflict(古月青书与白凝冰冲突：援助/观望/借势) → act3_end(第三幕终)
   * 分支：forest_gate 五条路线（青书/赤山/漠颜/角三/独立）改变任务报酬、队友与关系；
   *      group_camp 的角三组可忍让/反制/借势脱离；boar_ridge 可绕行；bai_meet 可周旋或撤退。
   */

  /* ---------- 五人小组定义（玩家 + 4 名 AI 队友；独立路线无队友） ---------- */
  FY2.ACT3_GROUPS = {
    qingshu: {
      id: 'qingshu', name: '青书组', lead: '古月青书', school: '族长一系',
      members: ['古月青书', '古月赤练', '古月漠北', '古月角三'],
      desc: '团队治疗、救援与声望。任务报酬中等，声望成长最快；每清场一间战斗房回复 15% 气血（需有队友存活）。',
      task: { label: '捕捉野鹿', pay: 30, materials: 3, rating: '甲' },
      effects: [
        { type: 'flag', key: 'group', value: 'qingshu' },
        { type: 'flag', key: 'groupName', value: '青书组' },
        { type: 'flag', key: 'groupLead', value: '古月青书' },
        { type: 'flag', key: 'groupSchool', value: '族长一系' },
        { type: 'flag', key: 'teamSupport', value: 'heal' },
        { type: 'flag', key: 'teamMembers', value: 4 },
        { type: 'flag', key: 'teamAlive', value: 4 },
        { type: 'reputation', amount: 10 },
        { type: 'groupRelation', amount: 62 },
        { type: 'qingshuRelation', amount: 70 }
      ]
    },
    chishan: {
      id: 'chishan', name: '赤山组', lead: '古月赤山', school: '赤脉',
      members: ['古月赤山', '古月赤练', '古月赤火', '古月赤铜'],
      desc: '力道近战、前线抗伤。任务报酬偏低，但气血上限 +12、伤害 +4%。',
      task: { label: '捕捉野鹿', pay: 24, materials: 2, rating: '乙' },
      effects: [
        { type: 'flag', key: 'group', value: 'chishan' },
        { type: 'flag', key: 'groupName', value: '赤山组' },
        { type: 'flag', key: 'groupLead', value: '古月赤山' },
        { type: 'flag', key: 'groupSchool', value: '赤脉' },
        { type: 'flag', key: 'teamSupport', value: 'melee' },
        { type: 'flag', key: 'teamMembers', value: 4 },
        { type: 'flag', key: 'teamAlive', value: 4 },
        { type: 'reputation', amount: 6 },
        { type: 'groupRelation', amount: 58 },
        { type: 'chishanRelation', amount: 66 },
        { type: 'maxHp', amount: 12 },
        { type: 'dmgMult', amount: 0.04 }
      ]
    },
    moyan: {
      id: 'moyan', name: '漠颜组', lead: '古月漠颜', school: '漠脉',
      members: ['古月漠颜', '古月漠北', '古月漠青', '古月漠沙'],
      desc: '远程火力、物资支持。任务报酬最高，额外获得 4 蛊材与月道伤害 +6%。',
      task: { label: '捕捉野鹿', pay: 34, materials: 4, rating: '甲' },
      effects: [
        { type: 'flag', key: 'group', value: 'moyan' },
        { type: 'flag', key: 'groupName', value: '漠颜组' },
        { type: 'flag', key: 'groupLead', value: '古月漠颜' },
        { type: 'flag', key: 'groupSchool', value: '漠脉' },
        { type: 'flag', key: 'teamSupport', value: 'ranged' },
        { type: 'flag', key: 'teamMembers', value: 4 },
        { type: 'flag', key: 'teamAlive', value: 4 },
        { type: 'reputation', amount: 5 },
        { type: 'groupRelation', amount: 60 },
        { type: 'moyanRelation', amount: 68 },
        { type: 'materials', amount: 4 },
        { type: 'moonDmgBonus', amount: 0.06 }
      ]
    },
    jiaosan: {
      id: 'jiaosan', name: '角三组', lead: '古月角三', school: '杂脉（受排挤）',
      members: ['古月角三', '古月角木', '古月角石', '古月角水'],
      desc: '低报酬、组内刁难、反制与脱离隐藏剧情。任务报酬最低；在营地可忍让、反制，或借势脱离转投青书组。',
      task: { label: '捕捉野鹿', pay: 14, materials: 1, rating: '丙' },
      effects: [
        { type: 'flag', key: 'group', value: 'jiaosan' },
        { type: 'flag', key: 'groupName', value: '角三组' },
        { type: 'flag', key: 'groupLead', value: '古月角三' },
        { type: 'flag', key: 'groupSchool', value: '杂脉（受排挤）' },
        { type: 'flag', key: 'teamSupport', value: 'none' },
        { type: 'flag', key: 'teamMembers', value: 4 },
        { type: 'flag', key: 'teamAlive', value: 4 },
        { type: 'reputation', amount: 2 },
        { type: 'groupRelation', amount: 38 },
        { type: 'jiaosanRelation', amount: 30 }
      ]
    },
    solo: {
      id: 'solo', name: '独立路线', lead: '独行', school: '无派系',
      members: [],
      desc: '原创路线：不依靠团队，缺队友支援但更自由。立得 10 元石 + 3 蛊材；无队友，任务结算无队伍犒赏。',
      task: { label: '独自进山', pay: 26, materials: 3, rating: '乙' },
      effects: [
        { type: 'flag', key: 'group', value: 'solo' },
        { type: 'flag', key: 'groupName', value: '独立路线' },
        { type: 'flag', key: 'groupLead', value: '独行' },
        { type: 'flag', key: 'groupSchool', value: '无派系' },
        { type: 'flag', key: 'teamSupport', value: 'none' },
        { type: 'flag', key: 'teamMembers', value: 0 },
        { type: 'flag', key: 'teamAlive', value: 0 },
        { type: 'reputation', amount: 3 },
        { type: 'groupRelation', amount: 50 },
        { type: 'stones', amount: 10 },
        { type: 'materials', amount: 3 }
      ]
    }
  };

  var GROUP_IDS = ['qingshu', 'chishan', 'moyan', 'jiaosan', 'solo'];
  var GROUP_LABELS = {
    qingshu: '加入青书组 · 族长一系',
    chishan: '加入赤山组 · 赤脉',
    moyan: '加入漠颜组 · 漠脉',
    jiaosan: '加入角三组 · 忍让或反制',
    solo: '独立路线 · 不入任何小组'
  };
  var GROUP_DESCS = {
    qingshu: '团队治疗与声望。任务 30 元石 + 3 蛊材（甲等）；每清场回复 15% 气血；青书关系 +70。',
    chishan: '力道近战与前线抗伤。任务 24 元石 + 2 蛊材（乙等）；气血上限 +12、伤害 +4%；赤山关系 +66。',
    moyan: '远程火力与物资支持。任务 34 元石 + 4 蛊材（甲等）；立得 4 蛊材、月道伤害 +6%；漠颜关系 +68。',
    jiaosan: '低报酬、组内刁难，但可反制或借势脱离。任务 14 元石 + 1 蛊材（丙等）；角三关系 +30。',
    solo: '缺队友支援但更自由。立得 10 元石 + 3 蛊材；任务 26 元石 + 3 蛊材（乙等），结算无队伍犒赏。'
  };

  function groupChoices() {
    var out = [];
    for (var i = 0; i < GROUP_IDS.length; i++) {
      var id = GROUP_IDS[i];
      out.push({
        id: 'join_' + id,
        label: GROUP_LABELS[id],
        desc: GROUP_DESCS[id],
        cond: { notFlag: 'group' },
        once: true,
        effects: FY2.ACT3_GROUPS[id].effects
      });
    }
    return out;
  }

  /* 各路线下的队伍任务（在 group_camp 领取；pay / materials / rating 来自所选小组） */
  function taskChoices() {
    var out = [];
    for (var i = 0; i < GROUP_IDS.length; i++) {
      var g = FY2.ACT3_GROUPS[GROUP_IDS[i]];
      out.push({
        id: 'task_deer',
        label: '领取任务 · 捕捉野鹿（' + g.name + '）',
        desc: '前往野鹿坡捕捉野鹿（非致命）。结算：' + g.task.pay + ' 元石 + ' + g.task.materials + ' 蛊材，基础评价 ' + g.task.rating + '（甲 +12 / 乙 +6 元石）。',
        cond: { flag: 'group', value: g.id, notFlag: 'taskTaken' },
        once: true,
        effects: [
          { type: 'flag', key: 'taskChosen', value: 'deer_hunt' },
          { type: 'flag', key: 'taskGroup', value: g.id },
          { type: 'flag', key: 'taskPay', value: g.task.pay },
          { type: 'flag', key: 'taskMaterials', value: g.task.materials },
          { type: 'flag', key: 'taskRating', value: g.task.rating },
          { type: 'flag', key: 'taskTaken', value: true }
        ]
      });
      out.push({
        id: 'task_frozen',
        label: '领取任务 · 腐泥冻土（' + g.name + '）',
        desc: '清点腐泥冻土兽迹并驱散野兽。结算：' + (g.task.pay + 6) + ' 元石 + ' + (g.task.materials + 1) + ' 蛊材，基础评价 甲。',
        cond: { flag: 'group', value: g.id, notFlag: 'taskTaken' },
        once: true,
        effects: [
          { type: 'flag', key: 'taskChosen', value: 'frozen_marsh' },
          { type: 'flag', key: 'taskGroup', value: g.id },
          { type: 'flag', key: 'taskPay', value: g.task.pay + 6 },
          { type: 'flag', key: 'taskMaterials', value: g.task.materials + 1 },
          { type: 'flag', key: 'taskRating', value: '甲' },
          { type: 'flag', key: 'taskTaken', value: true }
        ]
      });
    }
    return out;
  }

  FY2.ACT3 = {
    id: 3,
    title: '第三幕 · 小组与山林',
    rooms: {
      /* ---------- 1. 山林入口：小组选择 ---------- */
      forest_gate: {
        id: 'forest_gate',
        act: 3,
        type: 'story',
        title: '山林入口 · 小组选择',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 170 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '学堂后山，密林晨雾。家老将新晋蛊师编为五人小组，准备进山历练——青书、赤山、漠颜各领一组，角三也拉起队伍。' },
          { who: '方源', text: '青书背后是族长一系，赤山、漠颜各成派系，角三那组……倒是有人情可做文章。' }
        ],
        npcs: [
          {
            id: 'group_elder',
            name: '家老',
            x: 0, y: -130,
            label: '选择小组',
            lines: [
              { who: '家老', text: '进山之前，先定去处。每组各有长短，报酬与风评也不同。你想好了？' }
            ],
            choices: groupChoices()
          }
        ],
        portalFlags: ['group'],
        checkpoint: true,
        exits: [{ to: 'group_camp', label: '前往小组营地' }]
      },

      /* ---------- 2. 小组营地：任务、队伍、商店、合炼、刁难、休整 ---------- */
      group_camp: {
        id: 'group_camp',
        act: 3,
        type: 'rest',
        title: '小组营地',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 190 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '山腰营地，篝火旁支起合炼鼎，山货郎的担子也歇在一边。各小组在此领受进山任务、分派蛊材、结算功劳。' }
        ],
        onEnter: [
          { type: 'heal', amount: 9999 },
          { type: 'essence', amount: 9999 }
        ],
        npcs: [
          {
            id: 'camp_leader',
            name: '领队',
            x: -170, y: -150,
            label: '领取任务',
            lines: [
              { who: '领队', text: '山里的活儿就两件：去野鹿坡捕捉野鹿，或去腐泥冻土清点兽迹。领了任务，便去营地外动手；功成回来结算。' }
            ],
            choices: taskChoices()
          },
          {
            id: 'camp_team',
            name: '队友',
            x: -60, y: -165,
            label: '队伍',
            lines: [
              { who: '旁白', text: '篝火边，队友们擦拭蛊虫、清点行囊，也在打量你这个新来的人。' }
            ],
            choices: [
              {
                id: 'team_check',
                label: '照看队友 · 分派蛊材',
                desc: '花 2 蛊材为队友疗伤、分派物资：队伍关系 +6、声望 +3、士气 +8。',
                cond: { flagAtLeast: { key: 'teamAlive', value: 1 }, materialsAtLeast: 2 },
                once: true,
                effects: [
                  { type: 'materials', amount: -2 },
                  { type: 'reputation', amount: 3 },
                  { type: 'groupRelation', amount: 6 },
                  { type: 'teamMorale', amount: 8 }
                ]
              },
              {
                id: 'team_leave',
                label: '各走各路 · 不欠人情',
                desc: '不投入资源，保存实力。',
                once: true,
                effects: []
              }
            ]
          },
          {
            id: 'camp_shop',
            name: '山货郎',
            x: 60, y: -165,
            label: '交易',
            kind: 'shop',
            lines: [
              { who: '山货郎', text: '进山一趟，二转蛊的胚材总得备齐。小光、酒虫、月光，我这里都有现成的。' }
            ],
            shopItems: [
              { id: 'buy_xiaoguang2', label: '小光蛊 · Lv.2', cost: 30, effects: [{ type: 'gu', id: 'xiaoguang', lv: 2 }], desc: '月芒蛊合炼胚材（月光蛊 Lv.2 + 小光蛊 Lv.2）。' },
              { id: 'buy_liquor2', label: '酒虫 · Lv.2', cost: 28, effects: [{ type: 'gu', id: 'liquor', lv: 2 }], desc: '四味酒虫合炼胚材（酒虫 Lv.2）。' },
              { id: 'buy_moonlight2', label: '月光蛊 · Lv.2', cost: 30, effects: [{ type: 'gu', id: 'moonlight', lv: 2 }], desc: '月芒蛊合炼胚材（月光蛊 Lv.2 + 小光蛊 Lv.2）。' },
              { id: 'buy_materials', label: '蛊材 x4', cost: 14, effects: [{ type: 'materials', amount: 4 }], desc: '花 14 元石换 4 份蛊材。' }
            ],
            choices: []
          },
          {
            id: 'camp_forge',
            name: '合炼鼎',
            x: 170, y: -150,
            kind: 'forge',
            label: '合炼',
            lines: []
          },
          {
            id: 'camp_jiaosan',
            name: '角三',
            x: 0, y: -250,
            label: '组长刁难',
            condFlag: 'group',
            condValue: 'jiaosan',
            lines: [
              { who: '古月角三', text: '新来的，这趟进山你多出点力。报酬嘛……按规矩，先扣三成，剩下的看表现。' }
            ],
            choices: [
              {
                id: 'js_yield',
                label: '忍让 · 先应下',
                desc: '接受刁难：任务报酬 -10 元石，角三关系 +8、队伍关系 +4；记下他的人情把柄（前世情报）。',
                cond: { flag: 'group', value: 'jiaosan', notFlag: 'jiaosanCountered' },
                once: true,
                effects: [
                  { type: 'stones', amount: -10 },
                  { type: 'jiaosanRelation', amount: 8 },
                  { type: 'groupRelation', amount: 4 },
                  { type: 'flag', key: 'jiaosanTolerance', value: true },
                  { type: 'knowledge', key: 'jiaosan_grudge' }
                ]
              },
              {
                id: 'js_counter',
                label: '反制 · 当众对质',
                desc: '揭破角三克扣：角三关系 -12、队伍关系 -4，声望 +8，得 5 蛊材；解锁「借势脱离」。',
                cond: { flag: 'group', value: 'jiaosan', notFlag: 'jiaosanTolerance' },
                once: true,
                effects: [
                  { type: 'jiaosanRelation', amount: -12 },
                  { type: 'groupRelation', amount: -4 },
                  { type: 'reputation', amount: 8 },
                  { type: 'materials', amount: 5 },
                  { type: 'flag', key: 'jiaosanCountered', value: true },
                  { type: 'flag', key: 'jiaosanBreakUnlocked', value: true }
                ]
              },
              {
                id: 'js_break',
                label: '借势脱离 · 转投青书组',
                desc: '需先反制角三。退出角三组、改投青书组：青书关系 +50、角三关系 -20、声望 +5、得 6 元石。',
                cond: { flag: 'jiaosanBreakUnlocked', notFlag: 'jiaosanBreak' },
                showLocked: true,
                lockHint: '需先在营地反制角三，才谈得上借势脱离',
                once: true,
                effects: [
                  { type: 'flag', key: 'group', value: 'qingshu' },
                  { type: 'flag', key: 'groupName', value: '青书组' },
                  { type: 'flag', key: 'groupLead', value: '古月青书' },
                  { type: 'flag', key: 'groupSchool', value: '族长一系' },
                  { type: 'flag', key: 'teamSupport', value: 'heal' },
                  { type: 'groupRelation', amount: 22 },
                  { type: 'qingshuRelation', amount: 50 },
                  { type: 'jiaosanRelation', amount: -20 },
                  { type: 'reputation', amount: 5 },
                  { type: 'stones', amount: 6 },
                  { type: 'flag', key: 'jiaosanBreak', value: true }
                ]
              }
            ]
          },
          {
            id: 'camp_rest',
            name: '篝火',
            x: 0, y: 60,
            label: '调息',
            lines: [
              { who: '方源', text: '篝火正旺。进山之前，先把气血与真元养足。' }
            ]
          }
        ],
        portalFlags: ['taskChosen'],
        exits: [{ to: 'mountain_wander', label: '沿山道进山 · 山道奇遇' }]
      },

      /* ---------- 2.5 山道奇遇（第三幕奇遇池按种子抽取） ---------- */
      mountain_wander: {
        id: 'mountain_wander',
        act: 3,
        type: 'encounter',
        title: '山道奇遇',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 160 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '领了任务，众人沿山道进山。林间雾气渐浓，路边似有动静……' }
        ],
        npcs: [],
        portalFlags: ['mountainWanderDone'],
        onEnter: [{ type: 'flag', key: 'mountainWanderDone', value: true }],
        exits: [{
          toByFlag: { flag: 'taskChosen', default: 'deer_hunt' },
          labels: { deer_hunt: '前往野鹿坡 · 捕捉野鹿', frozen_marsh: '前往腐泥冻土 · 清点兽迹' }
        }]
      },

      /* ---------- 3a. 捕捉野鹿（非致命） ---------- */
      deer_hunt: {
        id: 'deer_hunt',
        act: 3,
        type: 'duel',
        title: '野鹿坡 · 捕捉野鹿',
        objective: '捕捉野鹿（非致命；野鹿会逃跑与冲撞，失手放跑则无任务赏金）',
        map: { shape: 'circle', r: 500 },
        spawn: { x: 0, y: 300 },
        portal: { x: 0, y: -420 },
        intro: [
          { who: '旁白', text: '野鹿坡草叶挂霜，两头野鹿正低头啃食。稍有动静，它们便会撒蹄狂奔。' }
        ],
        waves: [
          [{ type: 'deer', count: 2 }, { type: 'boar', count: 1 }]
        ],
        reward: { xp: 80, stones: 15, materials: 2 },
        nonLethal: true,
        onClear: [{ type: 'event', id: 'a3_task_pay' }],
        onLose: [{ type: 'flag', key: 'taskFailed', value: true }, { type: 'event', id: 'a3_task_pay' }],
        exits: [{ to: 'beast_tide', label: '前往小兽潮' }]
      },

      /* ---------- 3b. 腐泥冻土 ---------- */
      frozen_marsh: {
        id: 'frozen_marsh',
        act: 3,
        type: 'combat',
        title: '腐泥冻土',
        objective: '清点冻土兽迹，驱散盘踞的野兽',
        map: { shape: 'circle', r: 500 },
        spawn: { x: 0, y: 300 },
        portal: { x: 0, y: -420 },
        intro: [
          { who: '旁白', text: '腐泥冻土，泥沼半冻，兽迹杂乱。几头电狼和野猪把这里当了窝。' }
        ],
        waves: [
          [{ type: 'wolf', count: 4 }, { type: 'boar', count: 2 }],
          [{ type: 'boar', count: 3 }, { type: 'elite_wolf', count: 1 }],
          [{ type: 'wolf', count: 4 }, { type: 'boar', count: 2 }]
        ],
        reward: { xp: 150, stones: 30, materials: 3 },
        onClear: [{ type: 'event', id: 'a3_task_pay' }],
        exits: [{ to: 'beast_tide', label: '前往小兽潮' }]
      },

      /* ---------- 4. 小兽潮（两波） ---------- */
      beast_tide: {
        id: 'beast_tide',
        act: 3,
        type: 'combat',
        title: '小兽潮',
        objective: '击退山林小兽潮',
        map: { shape: 'circle', r: 500 },
        spawn: { x: 0, y: 310 },
        portal: { x: 0, y: -430 },
        intro: [
          { who: '旁白', text: '林间忽然响起一片窸窣。电狼、野猪与石猴被什么惊动，成群朝坡上涌来。' }
        ],
        waves: [
          [{ type: 'wolf', count: 4 }, { type: 'boar', count: 3 }],
          [{ type: 'monkey', count: 3 }, { type: 'wolf', count: 4 }],
          [{ type: 'elite_wolf', count: 2 }, { type: 'boar', count: 3 }, { type: 'monkey', count: 2 }]
        ],
        reward: { xp: 190, stones: 40, materials: 4 },
        exits: [{ to: 'boar_ridge', label: '前往野猪坡岔路' }]
      },

      /* ---------- 5. 野猪坡岔路（挑战或绕行） ---------- */
      boar_ridge: {
        id: 'boar_ridge',
        act: 3,
        type: 'story',
        title: '野猪坡 · 岔路',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 160 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '坡上泥地被拱得翻起，一串硕大的蹄印通向林子深处。绕过去，便是花酒遗藏；直行，则要面对獠牙野猪王。' }
        ],
        npcs: [
          {
            id: 'ridge_trail',
            name: '岔路',
            x: 0, y: -130,
            label: '选择路径',
            lines: [
              { who: '方源', text: '野猪王守着这条近路。硬闯还是绕行，得看手里的底牌。' }
            ],
            choices: [
              {
                id: 'boar_challenge',
                label: '硬闯 · 挑战獠牙野猪王',
                desc: '进入可选精英战：野猪群与獠牙野猪王（冲锋、高血）。胜得额外元石、蛊材与感悟。',
                cond: { notFlag: 'boarDone' },
                once: true,
                effects: [
                  { type: 'flag', key: 'boarPath', value: 'boar_fight' },
                  { type: 'flag', key: 'boarDone', value: true }
                ]
              },
              {
                id: 'boar_bypass',
                label: '绕行 · 保存气力',
                desc: '避开野猪王，直接前往深层花酒遗藏。',
                cond: { notFlag: 'boarDone' },
                once: true,
                effects: [
                  { type: 'flag', key: 'boarPath', value: 'hidden_tomb' },
                  { type: 'flag', key: 'boarDone', value: true }
                ]
              }
            ]
          }
        ],
        portalFlags: ['boarDone'],
        exits: [{
          toByFlag: { flag: 'boarPath', default: 'hidden_tomb' },
          labels: { boar_fight: '挑战獠牙野猪王', hidden_tomb: '绕行 · 前往深层花酒遗藏' }
        }]
      },

      /* ---------- 5b. 野猪坡战斗（可选） ---------- */
      boar_fight: {
        id: 'boar_fight',
        act: 3,
        type: 'combat',
        title: '野猪坡 · 獠牙野猪王',
        objective: '击退野猪群并击败獠牙野猪王',
        map: { shape: 'circle', r: 500 },
        spawn: { x: 0, y: 310 },
        portal: { x: 0, y: -430 },
        waves: [
          [{ type: 'boar', count: 4 }, { type: 'wolf', count: 2 }],
          [{ type: 'boar_king', count: 1 }, { type: 'boar', count: 3 }],
          [{ type: 'boar_king', count: 1 }, { type: 'elite_wolf', count: 2 }, { type: 'boar', count: 3 }]
        ],
        reward: { xp: 200, stones: 55, materials: 5 },
        exits: [{ to: 'hidden_tomb', label: '深入深层花酒遗藏' }]
      },

      /* ---------- 6. 深层花酒遗藏 ---------- */
      hidden_tomb: {
        id: 'hidden_tomb',
        act: 3,
        type: 'story',
        title: '深层花酒遗藏',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 160 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '坡后石壁裂开一道缝隙，酒香与花香从深处涌出。这里才是花酒行者真正的遗藏。' },
          { who: '方源', text: '石台上的玉匣还封着旧主人的蛊方。白豕、玉皮、月芒、四味酒……正是合炼二转蛊的材料。' }
        ],
        npcs: [
          {
            id: 'tomb_cache',
            name: '遗藏石台',
            x: 0, y: -130,
            label: '开启遗藏',
            lines: [
              { who: '旁白', text: '石台上摆着三只玉匣，分别封着白豕蛊、玉皮蛊与花酒酿材。取舍只在一次。' }
            ],
            choices: [
              {
                id: 'tomb_take_all',
                label: '三匣齐开 · 尽取遗藏',
                desc: '获得白豕蛊 Lv.2、玉皮蛊 Lv.2（合炼白玉蛊胚材）、4 蛊材、25 元石。',
                cond: { notFlag: 'tombDone' },
                once: true,
                effects: [
                  { type: 'gu', id: 'boar', lv: 2 },
                  { type: 'gu', id: 'jade_skin', lv: 2 },
                  { type: 'materials', amount: 4 },
                  { type: 'stones', amount: 25 },
                  { type: 'flag', key: 'tombPath', value: 'all' },
                  { type: 'flag', key: 'tombDone', value: true }
                ]
              },
              {
                id: 'tomb_take_gu',
                label: '只取蛊虫 · 留下酒酿与元石',
                desc: '获得白豕蛊 Lv.2、玉皮蛊 Lv.2 与 10 元石；声望 +3（不贪遗藏）。',
                cond: { notFlag: 'tombDone' },
                once: true,
                effects: [
                  { type: 'gu', id: 'boar', lv: 2 },
                  { type: 'gu', id: 'jade_skin', lv: 2 },
                  { type: 'stones', amount: 10 },
                  { type: 'reputation', amount: 3 },
                  { type: 'flag', key: 'tombPath', value: 'gu' },
                  { type: 'flag', key: 'tombDone', value: true }
                ]
              },
              {
                id: 'tomb_leave',
                label: '不动遗藏 · 原路退出',
                desc: '不取任何物品，保存气力，直接前往石猴洞。',
                cond: { notFlag: 'tombDone' },
                once: true,
                effects: [
                  { type: 'flag', key: 'tombPath', value: 'leave' },
                  { type: 'flag', key: 'tombDone', value: true }
                ]
              }
            ]
          }
        ],
        portalFlags: ['tombDone'],
        exits: [{ to: 'stone_monkey', label: '前往石猴洞 · 石猴王' }]
      },

      /* ---------- 7. 石猴洞：石猴与石猴王 ---------- */
      stone_monkey: {
        id: 'stone_monkey',
        act: 3,
        type: 'boss',
        title: '石猴洞 · 石猴王',
        objective: '击败石猴王（跳砸、投石、60% 石甲护盾、30% 狂暴）',
        map: { shape: 'circle', r: 500 },
        spawn: { x: 0, y: 310 },
        portal: { x: 0, y: -430 },
        waves: [
          [{ type: 'monkey', count: 4 }, { type: 'boar', count: 2 }],
          [{ type: 'monkey_king', count: 1 }, { type: 'monkey', count: 3 }],
          [{ type: 'monkey_king', count: 1 }, { type: 'elite_wolf', count: 2 }, { type: 'monkey', count: 2 }]
        ],
        reward: { xp: 260, stones: 90, materials: 7 },
        exits: [{ to: 'bai_meet', label: '出洞 · 白凝冰遭遇' }]
      },

      /* ---------- 8. 白凝冰遭遇（战/谈/退） ---------- */
      bai_meet: {
        id: 'bai_meet',
        act: 3,
        type: 'story',
        title: '白凝冰 · 遭遇',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 170 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '山林深处，一道白衣身影立在溪畔。白凝冰。青茅山百年难遇的天才，也是前世记忆中那个最难测的人。' },
          { who: '白凝冰', text: '方源？你倒比传闻里沉得住气。这山里的东西，不是谁都能拿的。' }
        ],
        npcs: [
          {
            id: 'bai_npc',
            name: '白凝冰',
            x: 0, y: -130,
            label: '应对白凝冰',
            lines: [
              { who: '白凝冰', text: '要动手，还是各退一步？又或者，你有本事从我眼皮底下走掉？' }
            ],
            choices: [
              {
                id: 'bai_fight',
                label: '迎战 · 试探白凝冰',
                desc: '进入遭遇战（非致命，可全身而退）。胜则白凝冰关系 +15、声望 +8；败则关系 -5。',
                cond: { notFlag: 'baiMeetDone' },
                once: true,
                effects: [
                  { type: 'flag', key: 'baiPath', value: 'bai_fight' },
                  { type: 'flag', key: 'baiMeetDone', value: true }
                ]
              },
              {
                id: 'bai_talk',
                label: '周旋 · 以情报换交锋',
                desc: '不战而谈：白凝冰关系 +8、声望 +4、得 3 蛊材；解锁冲突中的「借势」选项。',
                cond: { notFlag: 'baiMeetDone' },
                once: true,
                effects: [
                  { type: 'flag', key: 'baiPath', value: 'qingshu_conflict' },
                  { type: 'flag', key: 'baiMeetDone', value: true },
                  { type: 'baiRelation', amount: 8 },
                  { type: 'reputation', amount: 4 },
                  { type: 'materials', amount: 3 },
                  { type: 'flag', key: 'baiTalked', value: true }
                ]
              },
              {
                id: 'bai_retreat',
                label: '撤退 · 不与她纠缠',
                desc: '保存实力：白凝冰关系 -6、声望 -2，但立即回复全部气血与真元。',
                cond: { notFlag: 'baiMeetDone' },
                once: true,
                effects: [
                  { type: 'flag', key: 'baiPath', value: 'qingshu_conflict' },
                  { type: 'flag', key: 'baiMeetDone', value: true },
                  { type: 'baiRelation', amount: -6 },
                  { type: 'reputation', amount: -2 },
                  { type: 'heal', amount: 9999 },
                  { type: 'essence', amount: 9999 }
                ]
              }
            ]
          }
        ],
        portalFlags: ['baiMeetDone'],
        exits: [{
          toByFlag: { flag: 'baiPath', default: 'qingshu_conflict' },
          labels: { bai_fight: '迎战白凝冰', qingshu_conflict: '前往古月青书与白凝冰冲突' }
        }]
      },

      /* ---------- 8b. 白凝冰遭遇战（战斗房，非致命） ---------- */
      bai_fight: {
        id: 'bai_fight',
        act: 3,
        type: 'duel',
        title: '白凝冰 · 遭遇战',
        objective: '与白凝冰交手（非致命；胜败均可继续）',
        map: { shape: 'circle', r: 500 },
        spawn: { x: 0, y: 300 },
        portal: { x: 0, y: -420 },
        intro: [
          { who: '白凝冰', text: '有点意思。那就让我看看，你这学堂里出来的蛊师，到底有几分成色。' }
        ],
        waves: [
          [{ type: 'bai_ningbing', count: 1 }]
        ],
        reward: { xp: 180, stones: 20, materials: 3 },
        nonLethal: true,
        onClear: [
          { type: 'baiRelation', amount: 15 },
          { type: 'reputation', amount: 8 },
          { type: 'flag', key: 'baiFightResult', value: 'win' }
        ],
        onLose: [
          { type: 'baiRelation', amount: -5 },
          { type: 'flag', key: 'baiFightResult', value: 'lose' }
        ],
        exits: [{ to: 'qingshu_conflict', label: '前往古月青书与白凝冰冲突' }]
      },

      /* ---------- 9. 古月青书与白凝冰冲突 ---------- */
      qingshu_conflict: {
        id: 'qingshu_conflict',
        act: 3,
        type: 'story',
        title: '古月青书与白凝冰 · 冲突',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 170 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '溪谷尽头，古月青书带人拦住白凝冰。一方要她交出山林遗藏，一方寸步不让。' },
          { who: '白凝冰', text: '交代？就凭你们这些学堂里练出来的花架子？' }
        ],
        npcs: [
          {
            id: 'conflict_qingshu',
            name: '古月青书',
            x: 0, y: -130,
            label: '介入冲突',
            lines: [
              { who: '古月青书', text: '方源，你也在。此事你要如何自处？' }
            ],
            choices: [
              {
                id: 'conflict_aid',
                label: '援助青书 · 压制白凝冰',
                desc: '青书关系 +12、声望 +10，得 40 元石；白凝冰关系 -8。',
                cond: { notFlag: 'conflictDone' },
                once: true,
                effects: [
                  { type: 'flag', key: 'conflictPath', value: 'aid' },
                  { type: 'flag', key: 'conflictDone', value: true },
                  { type: 'qingshuRelation', amount: 12 },
                  { type: 'reputation', amount: 10 },
                  { type: 'stones', amount: 40 },
                  { type: 'baiRelation', amount: -8 }
                ]
              },
              {
                id: 'conflict_watch',
                label: '观望 · 不偏不倚',
                desc: '两不相帮：白凝冰关系 +4、声望 +2、得 3 蛊材；青书关系不变。',
                cond: { notFlag: 'conflictDone' },
                once: true,
                effects: [
                  { type: 'flag', key: 'conflictPath', value: 'watch' },
                  { type: 'flag', key: 'conflictDone', value: true },
                  { type: 'baiRelation', amount: 4 },
                  { type: 'reputation', amount: 2 },
                  { type: 'materials', amount: 3 }
                ]
              },
              {
                id: 'conflict_leverage',
                label: '借势 · 以白凝冰之局逼青书让步',
                desc: '需曾与白凝冰周旋。青书关系 -8、白凝冰关系 +10、声望 +12、得 60 元石；记下「独行天下」线索。',
                cond: { flag: 'baiTalked', notFlag: 'conflictDone' },
                showLocked: true,
                lockHint: '需先在白凝冰遭遇中选择「周旋」',
                once: true,
                effects: [
                  { type: 'flag', key: 'conflictPath', value: 'leverage' },
                  { type: 'flag', key: 'conflictDone', value: true },
                  { type: 'qingshuRelation', amount: -8 },
                  { type: 'baiRelation', amount: 10 },
                  { type: 'reputation', amount: 12 },
                  { type: 'stones', amount: 60 },
                  { type: 'flag', key: 'soloClue', value: true }
                ]
              }
            ]
          }
        ],
        portalFlags: ['conflictDone'],
        exits: [{ to: 'act3_end', label: '前往第三幕终' }]
      },

      /* ---------- 10. 第三幕终 ---------- */
      act3_end: {
        id: 'act3_end',
        act: 3,
        type: 'story',
        title: '第三幕终 · 小组与山林',
        map: { shape: 'circle', r: 460 },
        spawn: { x: 0, y: 80 },
        portal: { x: 0, y: -360 },
        intro: [
          { who: '旁白', text: '山林之行落幕。小组、山林、白凝冰……青茅山的风向要变了。下一幕 · 青茅山狼潮，狼群已至寨外。' }
        ],
        onEnter: [
          { type: 'flag', key: 'act3Done', value: true },
          { type: 'stones', amount: 100 },
          { type: 'event', id: 'a3_end_settle' }
        ],
        npcs: [],
        portalFlags: ['act3Done'],
        checkpoint: true,
        exits: [{ to: 'wolf_gate', label: '下一幕 · 青茅山狼潮' }]
      }
    }
  };

  /* ---------- 第三幕敌人（野鹿 / 獠牙野猪王 / 白凝冰） ---------- */
  FY2.ENEMY_DEFS.deer = {
    id: 'deer', name: '野鹿', hp: 62, speed: 150, dmg: 10, radius: 15, xp: 20, color: '#c9b27a',
    ai: 'skittish', chargeCd: 3.2, chargeWindup: 0.45, chargeSpeed: 430
  };
  FY2.ENEMY_DEFS.boar_king = {
    id: 'boar_king', name: '獠牙野猪王', hp: 300, speed: 132, dmg: 22, radius: 28, xp: 90, color: '#a9794f',
    ai: 'charge', chargeCd: 2.2, chargeWindup: 0.5, chargeSpeed: 500, bossBar: true
  };
  FY2.ENEMY_DEFS.bai_ningbing = {
    id: 'bai_ningbing', name: '白凝冰', hp: 520, speed: 138, dmg: 20, radius: 24, xp: 150, color: '#dfe9f2',
    ai: 'ranged_elite', shootCd: 1.15, projectileSpeed: 300, projectileDmg: 13,
    chargeCd: 4.0, chargeWindup: 0.5, chargeSpeed: 420, bossBar: true
  };
  if (FY2.ENEMY_DEFS.boss_wolf) FY2.ENEMY_DEFS.boss_wolf.bossBar = true;
  if (FY2.ENEMY_DEFS.monkey_king) FY2.ENEMY_DEFS.monkey_king.bossBar = true;

  /* ---------- 第三幕房间地图顺序（供 HUD 房间图显示） ---------- */
  FY2.ACT_MAP = FY2.ACT_MAP || {};
  FY2.ACT_MAP[3] = [
    { id: 'forest_gate', label: '入山' },
    { id: 'group_camp', label: '营地' },
    { id: 'mountain_wander', label: '奇遇' },
    { id: 'deer_hunt', label: '野鹿' },
    { id: 'frozen_marsh', label: '冻土' },
    { id: 'beast_tide', label: '兽潮' },
    { id: 'boar_ridge', label: '野猪' },
    { id: 'boar_fight', label: '猪王' },
    { id: 'hidden_tomb', label: '遗藏' },
    { id: 'stone_monkey', label: '石猴' },
    { id: 'bai_meet', label: '白凝冰' },
    { id: 'bai_fight', label: '遭遇战' },
    { id: 'qingshu_conflict', label: '青书' },
    { id: 'act3_end', label: '幕终' }
  ];

  /* ---------- 第三幕奇遇池（并入 FY2.ENCOUNTERS；山道奇遇房按种子抽取） ---------- */
  var ACT3_ENCOUNTERS = [
    {
      id: 'a3_team_talk',
      name: '队友夜话',
      act: 3,
      lines: [
        { who: '旁白', text: '夜里守火，同组的人围坐过来，说起各自进山前的旧事。' }
      ],
      choices: [
        { id: 'a3_team_share', cond: { materialsAtLeast: 1 }, lockHint: '蛊材不足', label: '分享干粮与蛊材', desc: '花 1 蛊材：声望 +4、队伍关系 +5。', effects: [{ type: 'materials', amount: -1 }, { type: 'reputation', amount: 4 }, { type: 'groupRelation', amount: 5 }] },
        { id: 'a3_team_listen', label: '只听不说', desc: '得 2 蛊材。', effects: [{ type: 'materials', amount: 2 }] }
      ]
    },
    {
      id: 'a3_jiaosan',
      name: '角三刁难',
      act: 3,
      lines: [
        { who: '古月角三', text: '进了山，规矩就得听我的。这趟你多背些蛊材，报酬的事……回头再说。' }
      ],
      choices: [
        { id: 'a3_js_accept', label: '接下刁难', desc: '得 1 蛊材，角三关系 +6，声望 -2。', effects: [{ type: 'materials', amount: 1 }, { type: 'jiaosanRelation', amount: 6 }, { type: 'reputation', amount: -2 }] },
        { id: 'a3_js_refuse', label: '当场拒绝', desc: '角三关系 -8，声望 +4。', effects: [{ type: 'jiaosanRelation', amount: -8 }, { type: 'reputation', amount: 4 }] }
      ]
    },
    {
      id: 'a3_four_wine',
      name: '四味酒',
      act: 3,
      lines: [
        { who: '旁白', text: '山间小肆挂着「酸甜苦辣」的酒旗，酒香里藏着合炼四味酒虫的引子。' }
      ],
      choices: [
        { id: 'a3_wine_buy', cond: { stonesAtLeast: 12 }, lockHint: '元石不足', label: '买下四味酒', desc: '花 12 元石，得 4 蛊材（四味酒虫合炼材料）。', effects: [{ type: 'stones', amount: -12 }, { type: 'materials', amount: 4 }] },
        { id: 'a3_wine_pass', label: '不感兴趣', desc: '离开。', effects: [] }
      ]
    },
    {
      id: 'a3_wild_herb',
      name: '山间药圃',
      act: 3,
      lines: [
        { who: '旁白', text: '背阴的崖缝里生着一丛灵草，年份不浅。' }
      ],
      choices: [
        { id: 'a3_herb_take', label: '采药', desc: '得 3 蛊材，声望 +1。', effects: [{ type: 'materials', amount: 3 }, { type: 'reputation', amount: 1 }] },
        { id: 'a3_herb_guard', label: '守着药圃等它再长', desc: '得 8 元石。', effects: [{ type: 'stones', amount: 8 }] }
      ]
    }
  ];

  FY2.ENCOUNTERS = FY2.ENCOUNTERS || [];
  for (var ei = 0; ei < ACT3_ENCOUNTERS.length; ei++) FY2.ENCOUNTERS.push(ACT3_ENCOUNTERS[ei]);

  /* ---------- 第三幕事件 ---------- */
  FY2.EVENTS = FY2.EVENTS || {};

  /* 小组任务结算：按领取时记录的报酬与评价发放；队员存活≥3 可把丙等抬到乙等 */
  FY2.EVENTS.a3_task_pay = {
    title: '小组任务结算',
    roll: function (run) {
      var f = run.flags || {};
      if (f.taskSettled) return { text: '任务已经结算过了。', effects: [] };
      var pay = Number(f.taskPay) || 0;
      var mats = Number(f.taskMaterials) || 0;
      var rating = f.taskRating || '乙';
      if (f.taskFailed) { rating = '丁'; pay = 0; mats = 0; }
      else if (rating === '丙' && (Number(f.teamAlive) || 0) >= 3) rating = '乙';
      var bonus = rating === '甲' ? 12 : rating === '乙' ? 6 : 0;
      var effects = [
        { type: 'flag', key: 'taskSettled', value: true },
        { type: 'flag', key: 'taskFinalRating', value: rating },
        { type: 'flag', key: 'taskBonus', value: bonus }
      ];
      if (pay > 0) effects.push({ type: 'stones', amount: pay + bonus });
      if (mats > 0) effects.push({ type: 'materials', amount: mats });
      var text = f.taskFailed
        ? '任务失手，评价 丁：无任务赏金。'
        : '任务结算 · 评价 ' + rating + '：' + pay + ' 元石 + ' + mats + ' 蛊材' + (bonus ? '，评价赏 ' + bonus + ' 元石' : '') + '。';
      return { text: text, effects: effects };
    }
  };

  /* 第三幕终结算：队友存活犒赏（每人 5 元石） */
  FY2.EVENTS.a3_end_settle = {
    title: '第三幕终结算',
    roll: function (run) {
      var f = run.flags || {};
      var team = Number(f.teamAlive) || 0;
      var bonus = team * 5;
      var effects = [{ type: 'flag', key: 'teamBonus', value: bonus }];
      if (bonus > 0) effects.push({ type: 'stones', amount: bonus });
      var text = team > 0
        ? '队伍犒赏：' + team + ' 名队友存活 × 5 元石 = ' + bonus + ' 元石。'
        : '独行无队友，队伍犒赏为 0。';
      return { text: text, effects: effects };
    }
  };

  /* 第三幕房间统一查找（三幕；覆盖 act2.js 中的两幕版本） */
  FY2.roomById = function (id) {
    return (FY2.ACT1 && FY2.ACT1.rooms[id]) || (FY2.ACT2 && FY2.ACT2.rooms[id]) || (FY2.ACT3 && FY2.ACT3.rooms[id]) ||
      (FY2.ACT4 && FY2.ACT4.rooms[id]) || (FY2.ACT5 && FY2.ACT5.rooms[id]) || null;
  };
})(typeof window !== 'undefined' ? window : globalThis);
