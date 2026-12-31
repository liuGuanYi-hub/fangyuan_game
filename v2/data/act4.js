/* 蛊真人：春秋重来 2.0 — 第四幕「青茅山狼潮」数据：寨墙、狼战、战功、元泉、雷冠头狼、狡电狈伏击
 * 游戏化改编，剧情时序参考设计文档第四幕（145–172 节）。全部为游戏化原创改编，非原著正文。
 * 结构参照 data/act3.js：FY2.ACT4.rooms；敌人并入 FY2.ENEMY_DEFS；事件并入 FY2.EVENTS；房间顺序并入 FY2.ACT_MAP[4]。
 */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};

  /* ---------- 第四幕主线地图 ----------
   * 主线：act3_end(第三幕终) → wolf_gate(寨外山门) → wolf_wall(寨墙防守) → wolf_battle(狼潮主战)
   *      → merit_hall(战功兑换 / 晋升三转) → yuan_spring(元泉与天元宝莲) → wolf_king(雷冠头狼)
   *      → wolf_ambush(狡电狈伏击：守寨门/救援队友/优先突围) → act4_end(第四幕终) → wolf_lake(第五幕入口)
   */

  FY2.ACT4 = {
    id: 4,
    title: '第四幕 · 青茅山狼潮',
    rooms: {

      /* ---------- 1. 寨外山门：狼潮将至 ---------- */
      wolf_gate: {
        id: 'wolf_gate',
        act: 4,
        type: 'story',
        title: '青茅山 · 寨外山门',
        subtitle: '第四幕 · 青茅山狼潮',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 120 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '山林归来，青茅山的风已经变了。寨门外雪粒如沙，远处狼嚎此起彼伏。' },
          { who: '家老', text: '电狼群循着血腥而来，寨墙外的守夜弟子已经挡不住了。所有蛊师，上墙！' },
          { who: '方源', text: '狼潮。前世这一夜，青茅山折了不少人。这一次，我知道它们会从哪片林子扑来。' }
        ],
        npcs: [
          {
            id: 'wolf_elder',
            name: '守寨家老',
            x: 0, y: -150,
            label: '交谈',
            lines: [
              { who: '守寨家老', text: '狼群先攻寨墙，再冲寨门。你若能守住寨墙，家老会按战功赏你元石与蛊材。' }
            ],
            choices: [
              {
                id: 'wolf_ready',
                label: '守住寨墙 · 迎战狼潮',
                desc: '前往寨墙，抵御第一波电狼。',
                once: true,
                effects: [
                  { type: 'flag', key: 'act4Start', value: true },
                  { type: 'flag', key: 'wolfGateDone', value: true }
                ]
              }
            ]
          }
        ],
        portalFlags: ['wolfGateDone'],
        checkpoint: true,
        exits: [{ to: 'wolf_wall', label: '登上寨墙 · 迎战狼潮' }]
      },

      /* ---------- 2. 寨墙防守（战斗房） ---------- */
      wolf_wall: {
        id: 'wolf_wall',
        act: 4,
        type: 'combat',
        title: '寨墙防线',
        objective: '清除冲上寨墙的电狼',
        map: { shape: 'circle', r: 500 },
        spawn: { x: 0, y: 320 },
        portal: { x: 0, y: -430 },
        waves: [
          [{ type: 'wolf', count: 4 }],
          [{ type: 'wolf', count: 4 }, { type: 'elite_wolf', count: 1 }]
        ],
        reward: { xp: 80, stones: 18, materials: 2 },
        exits: [{ to: 'wolf_battle', label: '狼潮涌来 · 杀入战团' }]
      },

      /* ---------- 3. 狼潮主战（战斗房，检查点） ---------- */
      wolf_battle: {
        id: 'wolf_battle',
        act: 4,
        type: 'combat',
        title: '狼潮 · 寨门血战',
        objective: '击退豪电狼与狼群',
        map: { shape: 'circle', r: 520 },
        spawn: { x: 0, y: 340 },
        portal: { x: 0, y: -450 },
        waves: [
          [{ type: 'wolf', count: 5 }, { type: 'guard', count: 1 }],
          [{ type: 'elite_wolf', count: 2 }, { type: 'wolf', count: 3 }]
        ],
        reward: { xp: 110, stones: 24, materials: 3 },
        checkpoint: true,
        exits: [{ to: 'merit_hall', label: '战事暂歇 · 前往战功堂' }]
      },

      /* ---------- 4. 战功兑换 / 晋升三转（剧情房） ---------- */
      merit_hall: {
        id: 'merit_hall',
        act: 4,
        type: 'story',
        title: '战功堂 · 晋升三转',
        map: { shape: 'circle', r: 460 },
        spawn: { x: 0, y: 120 },
        portal: { x: 0, y: -370 },
        intro: [
          { who: '旁白', text: '战功堂内灯火通明。墙上挂着狼头，案上堆着赏赐的元石与蛊材。家老执笔登记着参战者的功劳。' },
          { who: '家老', text: '守寨有功者，按功行赏。战功够了，可当场晋阶三转。' }
        ],
        npcs: [
          {
            id: 'merit_elder',
            name: '战功堂家老',
            x: 0, y: -150,
            label: '领取战功',
            lines: [
              { who: '战功堂家老', text: '你的战功记在册上了。是要元石蛊材，还是借战功晋阶三转？' }
            ],
            choices: [
              {
                id: 'merit_rank',
                label: '借战功晋阶 · 三转初阶',
                desc: '修为更上一层，三转初阶。',
                once: true,
                effects: [
                  { type: 'flag', key: 'meritChoice', value: 'rank' },
                  { type: 'flag', key: 'meritDone', value: true },
                  { type: 'rank', amount: 1 }
                ]
              },
              {
                id: 'merit_goods',
                label: '换取元石与蛊材',
                desc: '得 40 元石与 4 份蛊材。',
                once: true,
                effects: [
                  { type: 'flag', key: 'meritChoice', value: 'goods' },
                  { type: 'flag', key: 'meritDone', value: true },
                  { type: 'stones', amount: 40 },
                  { type: 'materials', amount: 4 }
                ]
              }
            ]
          }
        ],
        portalFlags: ['meritDone'],
        exits: [{ to: 'yuan_spring', label: '前往元泉 · 寻天元宝莲' }]
      },

      /* ---------- 5. 元泉与天元宝莲（剧情房） ---------- */
      yuan_spring: {
        id: 'yuan_spring',
        act: 4,
        type: 'story',
        title: '元泉 · 天元宝莲',
        map: { shape: 'circle', r: 470 },
        spawn: { x: 0, y: 140 },
        portal: { x: 0, y: -380 },
        intro: [
          { who: '旁白', text: '寨后山壁间一道元泉汩汩涌出，泉眼中央生着一株通体晶莹的宝莲，莲叶上凝着月华般的真元。' },
          { who: '方源', text: '天元宝莲。前世它落在旁人手里，成了某位家老的私产。这世，该归我。' }
        ],
        npcs: [
          {
            id: 'spring_lotus',
            name: '天元宝莲',
            x: 0, y: -160,
            label: '采摘',
            lines: [
              { who: '旁白', text: '宝莲灵气氤氲，采摘需以真元温养。泉边还散落着不少温养真元的元石。' }
            ],
            choices: [
              {
                id: 'take_lotus',
                label: '采天元宝莲 · 纳入蛊囊',
                desc: '获得天元宝莲（三转稀有资源蛊，战斗与成长皆有大用）。',
                once: true,
                effects: [
                  { type: 'gu', id: 'lotus', lv: 1 },
                  { type: 'flag', key: 'lotusTaken', value: true },
                  { type: 'flag', key: 'springDone', value: true }
                ]
              },
              {
                id: 'spring_rest',
                label: '先在泉边调息 · 再取宝莲',
                desc: '回复部分气血真元，并得 20 元石。',
                once: true,
                effects: [
                  { type: 'heal', amount: 60 },
                  { type: 'essence', amount: 9999 },
                  { type: 'stones', amount: 20 },
                  { type: 'flag', key: 'lotusTaken', value: true },
                  { type: 'flag', key: 'springDone', value: true }
                ]
              }
            ]
          }
        ],
        portalFlags: ['springDone'],
        checkpoint: true,
        exits: [{ to: 'wolf_king', label: '狼啸逼近 · 雷冠头狼' }]
      },

      /* ---------- 6. 雷冠头狼（Boss 房） ---------- */
      wolf_king: {
        id: 'wolf_king',
        act: 4,
        type: 'boss',
        title: '雷冠头狼',
        objective: '击败雷冠头狼 · 狼群首领',
        map: { shape: 'circle', r: 520 },
        spawn: { x: 0, y: 340 },
        portal: { x: 0, y: -450 },
        waves: [
          [{ type: 'wolf', count: 4 }],
          [{ type: 'thunder_wolf_king', count: 1 }]
        ],
        reward: { xp: 150, stones: 40, materials: 4 },
        checkpoint: true,
        exits: [{ to: 'wolf_ambush', label: '狼潮退去 · 狡电狈伏击' }]
      },

      /* ---------- 7. 狡电狈伏击（剧情房：三选一） ---------- */
      wolf_ambush: {
        id: 'wolf_ambush',
        act: 4,
        type: 'story',
        title: '狡电狈伏击 · 突围',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 140 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '雷冠头狼倒下，狼群却未溃散。一头浑身紫电的狡电狈立在寨墙缺口，嘶鸣着指挥残狼分三路合围。' },
          { who: '方源', text: '狡电狈。它是有智的——围魏救赵，趁我守寨门时去袭粮仓，或是截杀救援的队友。' }
        ],
        npcs: [
          {
            id: 'ambush_choice',
            name: '狡电狈',
            x: 0, y: -160,
            label: '决断',
            lines: [
              { who: '旁白', text: '粮仓方向火光冲天，队友在侧翼呼救，而寨门后的退路正被狼群封死。三处告急，只能先救一处。' }
            ],
            choices: [
              {
                id: 'ambush_gate',
                label: '守寨门 · 战功为上',
                desc: '守住寨门与粮仓，得大量战功与元石。',
                once: true,
                effects: [
                  { type: 'flag', key: 'ambushChoice', value: 'gate' },
                  { type: 'flag', key: 'ambushDone', value: true },
                  { type: 'stones', amount: 30 },
                  { type: 'materials', amount: 3 },
                  { type: 'reputation', amount: 10 }
                ]
              },
              {
                id: 'ambush_rescue',
                label: '救援队友 · 保存力量',
                desc: '救下受困队友，队伍关系与好感提升。',
                once: true,
                effects: [
                  { type: 'flag', key: 'ambushChoice', value: 'rescue' },
                  { type: 'flag', key: 'ambushDone', value: true },
                  { type: 'groupRelation', amount: 8 },
                  { type: 'qingshuRelation', amount: 8 },
                  { type: 'baiRelation', amount: 6 },
                  { type: 'materials', amount: 2 }
                ]
              },
              {
                id: 'ambush_break',
                label: '优先突围 · 保全实力',
                desc: '不恋战，保全实力但声望受损。',
                once: true,
                effects: [
                  { type: 'flag', key: 'ambushChoice', value: 'break' },
                  { type: 'flag', key: 'ambushDone', value: true },
                  { type: 'stones', amount: 10 },
                  { type: 'reputation', amount: -6 }
                ]
              }
            ]
          }
        ],
        portalFlags: ['ambushDone'],
        exits: [{ to: 'act4_end', label: '狼潮暂退 · 前往第四幕终' }]
      },

      /* ---------- 8. 第四幕终 ---------- */
      act4_end: {
        id: 'act4_end',
        act: 4,
        type: 'story',
        title: '第四幕终 · 青茅山狼潮',
        map: { shape: 'circle', r: 460 },
        spawn: { x: 0, y: 80 },
        portal: { x: 0, y: -370 },
        intro: [
          { who: '旁白', text: '狼潮退去，寨墙上血迹未干。雷冠头狼的首级悬在寨门，青茅山暂得喘息。' },
          { who: '方源', text: '狼潮退了，真正的风暴才刚开始。血湖……天鹤上人……前世的债，该一笔笔算了。' },
          { who: '旁白', text: '第四幕至此。下一幕 · 魔性不改。' }
        ],
        onEnter: [
          { type: 'flag', key: 'act4Done', value: true },
          { type: 'stones', amount: 100 },
          { type: 'event', id: 'a4_end_settle' }
        ],
        npcs: [],
        portalFlags: ['act4Done'],
        checkpoint: true,
        exits: [{ to: 'wolf_lake', label: '下一幕 · 魔性不改' }]
      }
    }
  };

  /* ---------- 第四幕敌人（雷冠头狼 / 狡电狈） ---------- */
  FY2.ENEMY_DEFS = FY2.ENEMY_DEFS || {};
  if (!FY2.ENEMY_DEFS.thunder_wolf_king) {
    FY2.ENEMY_DEFS.thunder_wolf_king = {
      id: 'thunder_wolf_king', name: '雷冠头狼', hp: 700, speed: 140, dmg: 20, radius: 26, xp: 160, color: '#8cc8e8',
      ai: 'boss', shootCd: 1.6, projectileSpeed: 260, projectileDmg: 12,
      chargeCd: 2.2, chargeWindup: 0.5, chargeSpeed: 460, bossBar: true
    };
  }
  if (!FY2.ENEMY_DEFS.cunning_bei) {
    FY2.ENEMY_DEFS.cunning_bei = {
      id: 'cunning_bei', name: '狡电狈', hp: 420, speed: 150, dmg: 18, radius: 22, xp: 130, color: '#9b7fd1',
      ai: 'ranged_elite', shootCd: 1.1, projectileSpeed: 300, projectileDmg: 13,
      chargeCd: 3.6, chargeWindup: 0.5, chargeSpeed: 420, bossBar: true
    };
  }

  /* ---------- 第四幕房间地图顺序（供 HUD 房间图显示） ---------- */
  FY2.ACT_MAP = FY2.ACT_MAP || {};
  FY2.ACT_MAP[4] = [
    { id: 'wolf_gate', label: '山门' },
    { id: 'wolf_wall', label: '寨墙' },
    { id: 'wolf_battle', label: '狼战' },
    { id: 'merit_hall', label: '战功' },
    { id: 'yuan_spring', label: '元泉' },
    { id: 'wolf_king', label: '头狼' },
    { id: 'wolf_ambush', label: '伏击' },
    { id: 'act4_end', label: '幕终' }
  ];

  /* ---------- 第四幕终结算事件 ---------- */
  FY2.EVENTS = FY2.EVENTS || {};
  FY2.EVENTS.a4_end_settle = {
    roll: function (run, U) {
      var flags = (run && run.flags) || {};
      var bonus = 0, text = '第四幕终：狼潮退去，青茅山暂得喘息。';
      if (flags.ambushChoice === 'gate') { bonus = 20; text += '守寨门有功，家老另赏 ' + bonus + ' 元石。'; }
      else if (flags.ambushChoice === 'rescue') { text += '救下队友，寨中人记住了你的情分。'; }
      else if (flags.ambushChoice === 'break') { text += '你选择突围保全，寨中议论纷纷。'; }
      return { text: text, effects: bonus ? [{ type: 'stones', amount: bonus }] : [] };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
