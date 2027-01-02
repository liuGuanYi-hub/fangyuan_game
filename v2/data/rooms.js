/* 蛊真人：春秋重来 2.0 — 第一幕垂直切片：房间与剧情数据
 * 所有内容为游戏化改编，非原著正文。
 *
 * M5 节奏调整：
 *  - 主线压缩为 4 个房间：重生（开场剧情 + 开窍 + 择蛊 + 酒肆线索）→ 月下竹林（4 波）→ 初炼考核（3 波含 Boss）→ 第一幕终。
 *  - 剧情只在开场与幕终各一次；酒肆/石门/休整/石猴洞保留为可选支线房间（供直接进入或后续扩展）。
 *  - 战斗房波次与怪物数量显著提高，避免“一章太短、怪太少”。
 */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};

  FY2.ACT1 = {
    id: 1,
    title: '第一幕 · 魔性不改',
    rooms: {
      /* ---------- 1. 重生 · 青茅山月夜（开场剧情 + 开窍 + 择蛊 + 酒肆线索） ---------- */
      rebirth: {
        id: 'rebirth',
        act: 1,
        type: 'story',
        title: '重生 · 青茅山月夜',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 60 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '青茅山的月光，照了五百年。' },
          { who: '旁白', text: '你睁开眼，指尖还残留着前世血湖的寒意。春秋蝉在空窍中嗡鸣，光阴倒流，少年之身重回故里。' },
          { who: '方源', text: '前世我为求长生，步步算计，终是落得身死道消。这一世……我要从青茅山开始，把路重新走一遍。' },
          { who: '旁白', text: '山脚下溶洞深处，一年一度的开窍大典即将开始。希望蛊就在前方，家老与酒肆掌柜也在等你。' }
        ],
        npcs: [
          {
            id: 'hope_gu',
            name: '希望蛊',
            x: 0, y: -120,
            kind: 'kaiqiao',
            label: '开窍',
            hint: '上前开窍'
          },
          {
            id: 'gu_elder',
            name: '家老',
            x: -150, y: -140,
            label: '择蛊',
            condFlag: 'kaiqiaoDone',
            lines: [
              { who: '家老', text: '开窍已成，选一只蛊虫炼化为本命蛊吧。选好了，便以精血炼化。' }
            ],
            choices: [
              {
                id: 'pick_moonlight',
                label: '月光蛊（攻伐）',
                desc: '自动发射月刃，适合正面战斗。',
                once: true,
                effects: [{ type: 'gu', id: 'moonlight' }, { type: 'flag', key: 'guChosen', value: 'moonlight' }]
              },
              {
                id: 'pick_liquor',
                label: '酒虫（蓄养）',
                desc: '减少真元消耗、加快恢复，另配月光蛊用于攻伐。',
                once: true,
                effects: [{ type: 'gu', id: 'liquor' }, { type: 'flag', key: 'guChosen', value: 'liquor' }]
              },
              {
                id: 'pick_xiaoguang',
                label: '小光蛊（月道辅材）',
                desc: '另配月光蛊，增幅月刃威力，可合炼二转月芒蛊。',
                once: true,
                effects: [{ type: 'gu', id: 'xiaoguang' }, { type: 'flag', key: 'guChosen', value: 'xiaoguang' }]
              }
            ]
          },
          {
            id: 'tavern_keeper',
            name: '酒肆掌柜',
            x: 150, y: -140,
            label: '交谈',
            lines: [
              { who: '酒肆掌柜', text: '小郎君，可要尝尝新酿的青竹酒？后山竹林近日总有狼嚎，夜里莫要乱走。' },
              { who: '方源', text: '酒气之中……似有几分异样。前世曾闻，青茅山有一缕酒虫踪迹，藏于竹林深处。' }
            ],
            choices: [
              {
                id: 'buy_wine',
                label: '买酒追问线索',
                desc: '花费 10 元石，获得酒虫线索（前世情报）。',
                cond: { stonesAtLeast: 10 },
                once: true,
                effects: [
                  { type: 'stones', amount: -10 },
                  { type: 'knowledge', key: 'liquor_clue' },
                  { type: 'flag', key: 'tavernDone', value: 'buy' }
                ]
              },
              {
                id: 'keep_stones',
                label: '留钱修行',
                desc: '不追问线索，获得 20 元石。',
                once: true,
                effects: [
                  { type: 'stones', amount: 20 },
                  { type: 'flag', key: 'tavernDone', value: 'save' }
                ]
              },
              {
                id: 'buy_xueqi',
                label: '以血换蛊 · 血气蛊',
                desc: '花费 15 元石，从游方蛊师处换得血气蛊（血道，可合炼血月蛊）。',
                cond: { stonesAtLeast: 15 },
                once: true,
                effects: [
                  { type: 'stones', amount: -15 },
                  { type: 'gu', id: 'xueqi' },
                  { type: 'flag', key: 'tavernDone', value: 'xueqi' }
                ]
              }
            ]
          }
        ],
        portalFlags: ['guChosen'],
        exits: [{ to: 'bamboo', label: '前往月下竹林' }]
      },

      /* ---------- 2. 月下竹林（主线战斗房：4 波） ---------- */
      bamboo: {
        id: 'bamboo',
        act: 1,
        type: 'combat',
        title: '月下竹林',
        objective: '清除竹林中的电狼与野猪',
        map: { shape: 'circle', r: 500 },
        spawn: { x: 0, y: 320 },
        portal: { x: 0, y: -430 },
        waves: [
          [{ type: 'wolf', count: 5 }, { type: 'boar', count: 2 }],
          [{ type: 'wolf', count: 6 }, { type: 'elite_wolf', count: 1 }],
          [{ type: 'boar', count: 3 }, { type: 'monkey', count: 2 }, { type: 'wolf', count: 4 }],
          [{ type: 'elite_wolf', count: 2 }, { type: 'wolf', count: 5 }]
        ],
        reward: { xp: 110, stones: 22, materials: 3 },
        checkpoint: true,
        exits: [{ to: 'trial', label: '深入花酒遗藏 · 初炼考核' }]
      },

      /* ---------- 3. 初炼考核（主线 Boss 房：3 波） ---------- */
      trial: {
        id: 'trial',
        act: 1,
        type: 'boss',
        title: '初炼考核 · 豪电狼',
        objective: '击败守门豪电狼，取得传承',
        map: { shape: 'circle', r: 500 },
        spawn: { x: 0, y: 320 },
        portal: { x: 0, y: -430 },
        waves: [
          [{ type: 'wolf', count: 4 }, { type: 'boar', count: 2 }],
          [{ type: 'elite_wolf', count: 2 }, { type: 'wolf', count: 4 }],
          [{ type: 'boss_wolf', count: 1 }, { type: 'elite_wolf', count: 1 }, { type: 'wolf', count: 4 }]
        ],
        reward: { xp: 200, stones: 50, materials: 5 },
        checkpoint: true,
        exits: [{ to: 'act_end', label: '走出石门' }]
      },

      /* ---------- 4. 第一幕终（幕终剧情） ---------- */
      act_end: {
        id: 'act_end',
        act: 1,
        type: 'story',
        title: '第一幕终 · 魔性不改',
        map: { shape: 'circle', r: 460 },
        spawn: { x: 0, y: 80 },
        portal: { x: 0, y: -360 },
        intro: [
          { who: '旁白', text: '守门豪电狼倒下，石门后的酒香扑面而来。花酒行者的传承静静躺在石台上。' },
          { who: '方源', text: '第一幕至此。前世我错过的东西，这一世要一件件拿回来。' },
          { who: '旁白', text: '前往山门，迎接下一幕 · 学堂争锋。' }
        ],
        onEnter: [{ type: 'flag', key: 'act1Done', value: true }],
        npcs: [],
        portalFlags: ['act1Done'],
        checkpoint: true,
        exits: [{ to: 'school_gate', label: '下一幕 · 学堂争锋' }]
      },

      /* ================= 以下为可选支线 / 兼容保留房间 ================= */

      /* ---------- 开窍大典（旧版独立开窍房，保留为可选支线） ---------- */
      kaiqiao: {
        id: 'kaiqiao',
        act: 1,
        type: 'story',
        title: '开窍大典',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 120 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '地下溶洞幽深，元海如镜，白色希望蛊在头顶缓缓游动。族中家老立于水畔，少年们依次上前。' },
          { who: '家老', text: '开窍，是蛊师修行的第一道门槛。希望蛊入体，元海开窍，资质几何，便看你们各自的造化。' }
        ],
        npcs: [
          {
            id: 'hope_gu',
            name: '希望蛊',
            x: 0, y: -120,
            kind: 'kaiqiao',
            label: '开窍',
            hint: '上前开窍'
          }
        ],
        portalFlags: ['kaiqiaoDone'],
        exits: [{ to: 'gu_room', label: '前往学堂蛊室' }]
      },

      /* ---------- 学堂蛊室（旧版独立择蛊房，保留为可选支线） ---------- */
      gu_room: {
        id: 'gu_room',
        act: 1,
        type: 'story',
        title: '学堂蛊室',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 140 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '学堂蛊室中，木架上摆满了各家炼制的蛊虫。家老允你挑选一只作为本命蛊。' },
          { who: '家老', text: '月光蛊攻伐，酒虫蓄养。二者皆是凡蛊，却可走出不同的路。你选哪一个？' }
        ],
        npcs: [
          {
            id: 'gu_elder',
            name: '家老',
            x: 0, y: -140,
            label: '择蛊',
            lines: [
              { who: '家老', text: '选好了，便以精血炼化，此后它便是你的本命蛊。' }
            ],
            choices: [
              {
                id: 'pick_moonlight',
                label: '月光蛊（攻伐）',
                desc: '自动发射月刃，适合正面战斗。',
                once: true,
                effects: [{ type: 'gu', id: 'moonlight' }, { type: 'flag', key: 'guChosen', value: 'moonlight' }]
              },
              {
                id: 'pick_liquor',
                label: '酒虫（蓄养）',
                desc: '减少真元消耗、加快恢复，另配月光蛊用于攻伐。',
                once: true,
                effects: [{ type: 'gu', id: 'liquor' }, { type: 'flag', key: 'guChosen', value: 'liquor' }]
              },
              {
                id: 'pick_xiaoguang',
                label: '小光蛊（月道辅材）',
                desc: '另配月光蛊，增幅月刃威力，可合炼二转月芒蛊。',
                once: true,
                effects: [{ type: 'gu', id: 'xiaoguang' }, { type: 'flag', key: 'guChosen', value: 'xiaoguang' }]
              }
            ]
          }
        ],
        portalFlags: ['guChosen'],
        exits: [{ to: 'tavern', label: '前往青竹酒肆' }]
      },

      /* ---------- 青竹酒肆（旧版独立酒肆房，保留为可选支线） ---------- */
      tavern: {
        id: 'tavern',
        act: 1,
        type: 'story',
        title: '青竹酒肆',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 150 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '月色下的青竹酒肆，灯笼摇晃，酒坛成列。老掌柜正在擦拭柜台。' }
        ],
        npcs: [
          {
            id: 'tavern_keeper',
            name: '酒肆掌柜',
            x: 0, y: -140,
            label: '交谈',
            lines: [
              { who: '酒肆掌柜', text: '小郎君，可要尝尝新酿的青竹酒？对了，后山竹林近日总有狼嚎，夜里莫要乱走。' },
              { who: '方源', text: '酒气之中……似有几分异样。前世曾闻，青茅山有一缕酒虫踪迹，藏于竹林深处。' }
            ],
            choices: [
              {
                id: 'buy_wine',
                label: '买酒追问线索',
                desc: '花费 10 元石，获得酒虫线索（前世情报）。',
                cond: { stonesAtLeast: 10 },
                once: true,
                effects: [
                  { type: 'stones', amount: -10 },
                  { type: 'knowledge', key: 'liquor_clue' },
                  { type: 'flag', key: 'tavernDone', value: 'buy' }
                ]
              },
              {
                id: 'keep_stones',
                label: '留钱修行',
                desc: '不追问线索，获得 20 元石。',
                once: true,
                effects: [
                  { type: 'stones', amount: 20 },
                  { type: 'flag', key: 'tavernDone', value: 'save' }
                ]
              },
              {
                id: 'buy_xueqi',
                label: '以血换蛊 · 血气蛊',
                desc: '花费 15 元石，从游方蛊师处换得血气蛊（血道，可合炼血月蛊）。',
                cond: { stonesAtLeast: 15 },
                once: true,
                effects: [
                  { type: 'stones', amount: -15 },
                  { type: 'gu', id: 'xueqi' },
                  { type: 'flag', key: 'tavernDone', value: 'xueqi' }
                ]
              }
            ]
          }
        ],
        portalFlags: ['tavernDone'],
        exits: [{ to: 'bamboo', label: '前往月下竹林' }]
      },

      /* ---------- 花酒传承入口（可选支线） ---------- */
      shrine_gate: {
        id: 'shrine_gate',
        act: 1,
        type: 'event',
        title: '花酒遗藏 · 石门',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 160 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '竹林尽处，一道覆满青苔的石门半掩。门上刻着酒葫芦与一轮残月，隐隐有花香与酒气渗出。' }
        ],
        npcs: [
          {
            id: 'stone_gate',
            name: '传承石门',
            x: 0, y: -140,
            label: '探查',
            lines: [
              { who: '旁白', text: '石门之后传来低沉的兽吼与酒香。花酒行者的传承就在其中，但守门之兽已近在咫尺。' }
            ],
            choices: [
              {
                id: 'enter_shrine',
                label: '推门而入 · 接受初炼考核',
                desc: '与守门豪电狼一战，胜则得传承。',
                once: true,
                effects: [{ type: 'flag', key: 'shrinePath', value: 'trial' }, { type: 'flag', key: 'shrineGateDone', value: true }]
              },
              {
                id: 'retreat_rest',
                label: '保守撤退 · 先休整再战',
                desc: '在山洞休整恢复，再回来挑战。',
                once: true,
                effects: [{ type: 'flag', key: 'shrinePath', value: 'rest' }, { type: 'flag', key: 'shrineGateDone', value: true }]
              }
            ]
          }
        ],
        portalFlags: ['shrineGateDone'],
        exits: [{
          toByFlag: { flag: 'shrinePath', default: 'trial' },
          labels: { trial: '推门而入 · 初炼考核', rest: '前往山洞休整' }
        }]
      },

      /* ---------- 休整房（可选支线） ---------- */
      rest: {
        id: 'rest',
        act: 1,
        type: 'rest',
        title: '山洞 · 休整',
        map: { shape: 'circle', r: 460 },
        spawn: { x: 0, y: 120 },
        portal: { x: 0, y: -360 },
        intro: [
          { who: '旁白', text: '山洞静谧，篝火噼啪。你盘膝调息，真元缓缓充盈。' }
        ],
        onEnter: [
          { type: 'heal', amount: 9999 },
          { type: 'essence', amount: 9999 },
          { type: 'flag', key: 'rested', value: true }
        ],
        npcs: [
          {
            id: 'rest_fire',
            name: '篝火',
            x: -110, y: -120,
            label: '调息',
            lines: [
              { who: '方源', text: '伤势已复，真元已满。石门后的守门之兽，该去会一会了。' }
            ]
          },
          {
            id: 'forge_cauldron',
            name: '合炼鼎',
            x: 110, y: -120,
            kind: 'forge',
            label: '合炼',
            lines: []
          },
          {
            id: 'monkey_cave',
            name: '石猴洞',
            x: 0, y: -250,
            label: '探索',
            lines: [
              { who: '旁白', text: '洞口乱石嶙峋，隐约传来石猴的啼叫与碎石声。洞中似有遗落的蛊材。' }
            ],
            choices: [
              {
                id: 'enter_monkey_cave',
                label: '深入石猴洞 · 挑战石猴王',
                desc: '可选精英战：石猴王多阶段跳砸、投石与护盾，胜则获得额外蛊材与元石。',
                once: true,
                effects: [{ type: 'flag', key: 'restPath', value: 'stone_cave' }, { type: 'flag', key: 'monkeyCaveDone', value: true }]
              },
              {
                id: 'skip_monkey_cave',
                label: '不节外生枝 · 直接去初炼考核',
                desc: '保留状态，前往石门挑战雷冠头狼。',
                once: true,
                effects: [{ type: 'flag', key: 'restPath', value: 'trial' }]
              }
            ]
          }
        ],
        portalFlags: ['rested'],
        exits: [{
          toByFlag: { flag: 'restPath', default: 'trial' },
          labels: { trial: '返回石门 · 初炼考核', stone_cave: '进入石猴洞 · 石猴王' }
        }]
      },

      /* ---------- 石猴洞（可选精英房） ---------- */
      stone_cave: {
        id: 'stone_cave',
        act: 1,
        type: 'boss',
        title: '石猴洞 · 石猴王',
        objective: '击败石猴王，取得洞中蛊材',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 300 },
        portal: { x: 0, y: -400 },
        waves: [
          [{ type: 'monkey', count: 2 }, { type: 'boar', count: 1 }],
          [{ type: 'monkey_king', count: 1 }]
        ],
        reward: { xp: 120, stones: 35, materials: 5 },
        exits: [{ to: 'trial', label: '前往石门 · 初炼考核' }]
      }
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
