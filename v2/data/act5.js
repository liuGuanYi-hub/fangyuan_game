/* 蛊真人：春秋重来 2.0 — 第五幕「魔性不改」数据：铁若男调查、血湖墓地、五转混战、白凝冰灾变与剧情重生、夺蛊、逃离
 * 游戏化改编，剧情时序参考设计文档第五幕（173–199 节）。全部为游戏化原创改编，非原著正文。
 * 结构参照 data/act4.js：FY2.ACT5.rooms；敌人并入 FY2.ENEMY_DEFS；事件并入 FY2.EVENTS；房间顺序并入 FY2.ACT_MAP[5]。
 */
(function (root) {
  'use strict';
  var FY2 = root.FY2 = root.FY2 || {};

  /* ---------- 第五幕主线地图 ----------
   * 主线：act4_end(第四幕终) → wolf_lake(铁若男调查) → blood_lake(血湖墓地·古月一代) → heaven_crane(天鹤上人·五转混战)
   *      → catastrophe(白凝冰自爆·灾变与剧情重生) → rebirth_hall(第二时线·前世情报) → blood_skull(血颅蛊与阴阳转身蛊)
   *      → escape(逃离青茅山) → act5_end(第五幕终·结局判定)
   *
   * 四条成功路线：
   *  魔性不改：rebirth_hall 选「与白凝冰同行」→ blood_skull 选「双夺」→ escape 选「启程白骨山」→ escapeRoute='modao'
   *  独行天下：catastrophe 选「独自撤离」→ escape 选「独自远行」→ escapeRoute='solo'
   *  古月遗脉：catastrophe 选「求援族人」（需声望/青书关系）→ escape 选「带族人撤离」→ escapeRoute='clan'
   *  一念逆天：十绝体（aptitude.key==='jue'）在 rebirth_hall 选「硬压反噬」→ escape 选「逆天之路」→ escapeRoute='defy'
   * 失败路线：灾难前/逃生时气血耗尽 → 血湖亡魂；灾变后重生耗尽且未走完 → 光阴断绝（由 FY2.Endings 判定）
   */

  FY2.ACT5 = {
    id: 5,
    title: '第五幕 · 魔性不改',
    rooms: {

      /* ---------- 1. 铁若男调查与开窍真相 ---------- */
      wolf_lake: {
        id: 'wolf_lake',
        act: 5,
        type: 'story',
        title: '铁若男 · 开窍真相',
        map: { shape: 'circle', r: 470 },
        spawn: { x: 0, y: 130 },
        portal: { x: 0, y: -380 },
        intro: [
          { who: '旁白', text: '狼潮刚歇，一位外来的蛊师便寻上门来。铁若男，商队的人，却对青茅山开窍大典的内情格外上心。' },
          { who: '铁若男', text: '古月方源？听说你开窍那日，元海有些异样。青茅山近来不太平，你在山上可曾见过什么怪事？' },
          { who: '方源', text: '前世她查到了血湖的边角，也因此被灭了口。这世……该让她查到哪一步，我自有计较。' }
        ],
        npcs: [
          {
            id: 'tie_ruonan',
            name: '铁若男',
            x: 0, y: -150,
            label: '交谈',
            lines: [
              { who: '铁若男', text: '实话实说，还是装傻？你若肯配合，我或许能保你一命。' }
            ],
            choices: [
              {
                id: 'investigate_help',
                label: '配合调查 · 试探口风',
                desc: '告知部分开窍异状，套取铁若男掌握的线索。',
                once: true,
                effects: [
                  { type: 'flag', key: 'investigateChoice', value: 'help' },
                  { type: 'knowledge', key: 'blood_truth' },
                  { type: 'flag', key: 'investigateDone', value: true },
                  { type: 'reputation', amount: 6 }
                ]
              },
              {
                id: 'investigate_hide',
                label: '隐瞒不答 · 守口如瓶',
                desc: '不露底细，铁若男另寻他路。',
                once: true,
                effects: [
                  { type: 'flag', key: 'investigateChoice', value: 'hide' },
                  { type: 'flag', key: 'investigateDone', value: true }
                ]
              },
              {
                id: 'investigate_probe',
                label: '反客为主 · 刺探来历',
                desc: '以言语试探铁若男背后的商队意图，得元石。',
                once: true,
                effects: [
                  { type: 'flag', key: 'investigateChoice', value: 'probe' },
                  { type: 'flag', key: 'investigateDone', value: true },
                  { type: 'stones', amount: 15 }
                ]
              }
            ]
          }
        ],
        portalFlags: ['investigateDone'],
        checkpoint: true,
        exits: [{ to: 'blood_lake', label: '前往血湖墓地' }]
      },

      /* ---------- 2. 血湖墓地 · 古月一代 ---------- */
      blood_lake: {
        id: 'blood_lake',
        act: 5,
        type: 'combat',
        title: '血湖墓地 · 古月一代',
        objective: '击退血湖墓地的守墓狼群，逼近古墓',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 140 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '血湖暗红如镜，湖底沉着一座古墓。墓前立着古月一代——五转蛊师，青茅山真正的底牌。守墓狼群从湖雾中扑来。' },
          { who: '方源', text: '前世我死在他与天鹤上人的交手余波里。正面硬拼，无异于送死。' }
        ],
        waves: [
          [{ type: 'wolf', count: 6 }, { type: 'boar', count: 3 }],
          [{ type: 'elite_wolf', count: 3 }, { type: 'wolf', count: 5 }],
          [{ type: 'elite_wolf', count: 2 }, { type: 'guard', count: 2 }, { type: 'wolf', count: 5 }]
        ],
        reward: { xp: 260, stones: 60, materials: 6 },
        npcs: [
          {
            id: 'guyue_yidai',
            name: '古月一代',
            x: 0, y: -160,
            label: '交谈',
            lines: [
              { who: '古月一代', text: '要么退去，要么留下。血湖的秘密，从来只给识时务的人。' }
            ],
            choices: [
              {
                id: 'bloodlake_talk',
                label: '交涉 · 以退为进',
                desc: '不动声色地周旋，套出血湖与血颅蛊的线索。',
                once: true,
                effects: [
                  { type: 'flag', key: 'bloodlakeChoice', value: 'talk' },
                  { type: 'knowledge', key: 'blood_truth' },
                  { type: 'flag', key: 'bloodlakeDone', value: true }
                ]
              },
              {
                id: 'bloodlake_yield',
                label: '退让 · 保存实力',
                desc: '暂避锋芒，保住气血与真元，为后续留力。',
                once: true,
                effects: [
                  { type: 'flag', key: 'bloodlakeChoice', value: 'yield' },
                  { type: 'flag', key: 'bloodlakeDone', value: true },
                  { type: 'heal', amount: 40 },
                  { type: 'essence', amount: 9999 }
                ]
              },
              {
                id: 'bloodlake_intel',
                label: '利用前世情报 · 先声夺人',
                desc: '凭前世见闻点破血湖秘辛，令古月一代侧目，得情报与声望。',
                once: true,
                cond: { flagAtLeast: { key: 'reputation', value: 0 } },
                effects: [
                  { type: 'flag', key: 'bloodlakeChoice', value: 'intel' },
                  { type: 'knowledge', key: 'crane_secret' },
                  { type: 'flag', key: 'bloodlakeDone', value: true },
                  { type: 'reputation', amount: 8 }
                ]
              }
            ]
          }
        ],
        portalFlags: ['bloodlakeDone'],
        onEnter: [
          { type: 'flag', key: 'bloodlakeVisited', value: true }
        ],
        checkpoint: true,
        exits: [{ to: 'heaven_crane', label: '天鹤上人至 · 五转混战' }]
      },

      /* ---------- 3. 天鹤上人与五转混战（目标为夺蛊/避险/突围，非击杀） ---------- */
      heaven_crane: {
        id: 'heaven_crane',
        act: 5,
        type: 'combat',
        title: '天鹤上人 · 五转混战',
        objective: '在五转混战中夺蛊 / 避险 / 突围',
        map: { shape: 'circle', r: 500 },
        spawn: { x: 0, y: 150 },
        portal: { x: 0, y: -410 },
        intro: [
          { who: '旁白', text: '天际一声鹤唳，白衣老者踏空而来——天鹤上人。两位五转蛊师的气息撞在一起，整片血湖都在震颤。' },
          { who: '方源', text: '五转交锋，余波就能碾死一转小辈。此时不是分生死的时候——夺蛊、避险、突围，能拿到一样就是赢。' }
        ],
        waves: [
          [{ type: 'guard', count: 3 }, { type: 'elite_wolf', count: 2 }],
          [{ type: 'guard', count: 4 }, { type: 'student_elite', count: 2 }],
          [{ type: 'student_elite', count: 3 }, { type: 'elite_wolf', count: 3 }]
        ],
        reward: { xp: 300, stones: 80, materials: 8 },
        npcs: [
          {
            id: 'crane_choice',
            name: '天鹤上人',
            x: 0, y: -170,
            label: '决断',
            lines: [
              { who: '旁白', text: '两强相争，血湖翻涌。血颅蛊在墓中隐隐发光，退路则被余波截断了大半。' }
            ],
            choices: [
              {
                id: 'crane_snatch',
                label: '趁乱夺蛊',
                desc: '冒险潜入墓中夺取血颅蛊，成功则得传承线索，失败则受伤。',
                once: true,
                effects: [
                  { type: 'flag', key: 'craneChoice', value: 'snatch' },
                  { type: 'flag', key: 'bloodSkull', value: true },
                  { type: 'knowledge', key: 'crane_secret' },
                  { type: 'flag', key: 'craneDone', value: true },
                  { type: 'stones', amount: 20 }
                ]
              },
              {
                id: 'crane_avoid',
                label: '避险 · 远离余波',
                desc: '退至墓侧避其锋芒，保存气血真元。',
                once: true,
                effects: [
                  { type: 'flag', key: 'craneChoice', value: 'avoid' },
                  { type: 'flag', key: 'craneDone', value: true },
                  { type: 'heal', amount: 60 },
                  { type: 'essence', amount: 9999 }
                ]
              },
              {
                id: 'crane_break',
                label: '突围 · 寻找退路',
                desc: '不恋战，借余波掩护寻找逃离血湖的路线。',
                once: true,
                effects: [
                  { type: 'flag', key: 'craneChoice', value: 'break' },
                  { type: 'flag', key: 'escapeReady', value: true },
                  { type: 'flag', key: 'craneDone', value: true },
                  { type: 'reputation', amount: 4 }
                ]
              }
            ]
          }
        ],
        portalFlags: ['craneDone'],
        checkpoint: true,
        exits: [{ to: 'catastrophe', label: '白凝冰自爆 · 灾变降临' }]
      },

      /* ---------- 4. 白凝冰自爆 / 灾变与剧情重生 ---------- */
      catastrophe: {
        id: 'catastrophe',
        act: 5,
        type: 'story',
        title: '白凝冰 · 灾变',
        map: { shape: 'circle', r: 500 },
        spawn: { x: 0, y: 150 },
        portal: { x: 0, y: -410 },
        intro: [
          { who: '旁白', text: '一声清冽的脆响。白发白衣的白凝冰立于血湖之畔，周身寒气如潮水般漫开，整座青茅山都在她脚下结冰。' },
          { who: '白凝冰', text: '古月方源，你想用这残局困住我？那便一同葬在这冰里吧！' },
          { who: '旁白', text: '霜蓝的寒光吞没视野。这是前世的灾变——若不逆转光阴，青茅山将冰封于此刻。' }
        ],
        npcs: [
          {
            id: 'bai_choice',
            name: '白凝冰',
            x: 0, y: -170,
            label: '决断',
            lines: [
              { who: '旁白', text: '冰潮将至。春秋蝉在空窍中剧烈震颤，它只能再带你回溯一次——是求援、独行，还是与白凝冰同行？' }
            ],
            choices: [
              {
                id: 'catastrophe_ally',
                label: '与白凝冰同行 · 共谋后路',
                desc: '设法与白凝冰达成默契，为原著路线铺路。',
                once: true,
                effects: [
                  { type: 'flag', key: 'catastropheChoice', value: 'ally' },
                  { type: 'flag', key: 'allyBai', value: true },
                  { type: 'flag', key: 'baiRelation', value: 70 },
                  { type: 'flag', key: 'catastrophe', value: true },
                  { type: 'flag', key: 'catastropheDone', value: true },
                  { type: 'storyRebirth' }
                ]
              },
              {
                id: 'catastrophe_solo',
                label: '独自撤离 · 不寄望于人',
                desc: '趁冰潮未合围，独身寻路离开青茅山。',
                once: true,
                effects: [
                  { type: 'flag', key: 'catastropheChoice', value: 'solo' },
                  { type: 'flag', key: 'escapeReady', value: true },
                  { type: 'flag', key: 'catastrophe', value: true },
                  { type: 'flag', key: 'catastropheDone', value: true },
                  { type: 'storyRebirth' }
                ]
              },
              {
                id: 'catastrophe_clan',
                label: '求援族人 · 聚拢残部',
                desc: '以声望与情分求援，带古月一脉一同撤离。',
                once: true,
                cond: { flagAtLeast: { key: 'reputation', value: 12 } },
                showLocked: true,
                lockHint: '需家族声望达到 12',
                effects: [
                  { type: 'flag', key: 'catastropheChoice', value: 'clan' },
                  { type: 'flag', key: 'escapeReady', value: true },
                  { type: 'flag', key: 'catastrophe', value: true },
                  { type: 'flag', key: 'catastropheDone', value: true },
                  { type: 'storyRebirth' }
                ]
              }
            ]
          }
        ],
        onEnter: [
          { type: 'flag', key: 'catastrophe', value: true }
        ],
        portalFlags: ['catastropheDone'],
        checkpoint: true,
        exits: [{ to: 'rebirth_hall', label: '春秋蝉鸣 · 第二时线' }]
      },

      /* ---------- 5. 第二时线 · 前世情报 ---------- */
      rebirth_hall: {
        id: 'rebirth_hall',
        act: 5,
        type: 'story',
        title: '第二时线 · 前世情报',
        map: { shape: 'circle', r: 470 },
        spawn: { x: 0, y: 140 },
        portal: { x: 0, y: -380 },
        intro: [
          { who: '旁白', text: '金色古纹在眼前倒卷。再睁眼时，冰潮尚未合围，血湖仍在翻涌——你回到了灾变之前。' },
          { who: '方源', text: '春秋蝉以力尽为代价，换我一次重来的机会。这一世，我知道血颅蛊藏在哪里。' }
        ],
        npcs: [
          {
            id: 'rebirth_choice',
            name: '春秋蝉',
            x: 0, y: -160,
            label: '回溯',
            lines: [
              { who: '旁白', text: '前世记忆在识海中翻涌。血湖、白凝冰、血颅蛊……这一时线，该把筹码押在哪一边？' }
            ],
            choices: [
              {
                id: 'second_ally',
                label: '利用情报 · 与白凝冰同行',
                desc: '凭前世记忆与白凝冰达成合作，共同夺取血颅蛊与阴阳转身蛊。',
                once: true,
                effects: [
                  { type: 'flag', key: 'secondTimeline', value: true },
                  { type: 'flag', key: 'allyBai', value: true },
                  { type: 'flag', key: 'baiRelation', value: 75 },
                  { type: 'flag', key: 'rebirthHallDone', value: true }
                ]
              },
              {
                id: 'second_self',
                label: '利用情报 · 独善其身',
                desc: '不结盟，凭自己的记忆走一条独行之路。',
                once: true,
                effects: [
                  { type: 'flag', key: 'secondTimeline', value: true },
                  { type: 'flag', key: 'escapeReady', value: true },
                  { type: 'flag', key: 'rebirthHallDone', value: true }
                ]
              },
              {
                id: 'second_suppress',
                label: '硬压反噬 · 逆天改命',
                desc: '十绝体才有此底气：以十绝体压制春秋蝉的反噬，一念逆天。',
                once: true,
                cond: { aptitudeKey: 'jue' },
                showLocked: true,
                lockHint: '需十绝体资质',
                effects: [
                  { type: 'flag', key: 'secondTimeline', value: true },
                  { type: 'flag', key: 'suppressBacklash', value: true },
                  { type: 'flag', key: 'rebirthHallDone', value: true }
                ]
              }
            ]
          }
        ],
        portalFlags: ['rebirthHallDone'],
        checkpoint: true,
        exits: [{ to: 'blood_skull', label: '争夺血颅蛊与阴阳转身蛊' }]
      },

      /* ---------- 6. 血颅蛊与阴阳转身蛊 ---------- */
      blood_skull: {
        id: 'blood_skull',
        act: 5,
        type: 'story',
        title: '血颅蛊 · 阴阳转身蛊',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 140 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '血湖墓室深处，两枚蛊虫静静悬浮——血颅蛊，可逆改资质；阴阳转身蛊，可改易根骨、扭转白凝冰的命运。' },
          { who: '方源', text: '前世这两样东西，一样都没落到我手里。这世，我要它们都归我。' }
        ],
        npcs: [
          {
            id: 'blood_choice',
            name: '墓室',
            x: 0, y: -160,
            label: '夺取',
            lines: [
              { who: '旁白', text: '两蛊同源，取之需以真元温养，亦需白凝冰的配合。取舍之间，路线已定。' }
            ],
            choices: [
              {
                id: 'blood_both',
                label: '双夺 · 血颅蛊与阴阳转身蛊',
                desc: '同时夺取两蛊（需已与白凝冰同行）。',
                once: true,
                cond: { flag: 'allyBai' },
                showLocked: true,
                lockHint: '需已与白凝冰同行',
                effects: [
                  { type: 'flag', key: 'bloodSkull', value: true },
                  { type: 'flag', key: 'yinyang', value: true },
                  { type: 'flag', key: 'allyBai', value: true },
                  { type: 'flag', key: 'bloodSkullDone', value: true },
                  { type: 'flag', key: 'escapeReady', value: true }
                ]
              },
              {
                id: 'blood_only_skull',
                label: '只取血颅蛊',
                desc: '取血颅蛊改易资质，放弃阴阳转身蛊。',
                once: true,
                effects: [
                  { type: 'flag', key: 'bloodSkull', value: true },
                  { type: 'flag', key: 'bloodSkullDone', value: true },
                  { type: 'flag', key: 'escapeReady', value: true }
                ]
              },
              {
                id: 'blood_give_up',
                label: '放弃传承 · 只求脱身',
                desc: '不取蛊，保存实力与退路，为逃离做准备。',
                once: true,
                effects: [
                  { type: 'flag', key: 'bloodSkullDone', value: true },
                  { type: 'flag', key: 'escapeReady', value: true },
                  { type: 'flag', key: 'escapeChosen', value: true }
                ]
              }
            ]
          }
        ],
        portalFlags: ['bloodSkullDone'],
        checkpoint: true,
        exits: [{ to: 'escape', label: '逃离青茅山' }]
      },

      /* ---------- 7. 逃离青茅山（最终撤离选择） ---------- */
      escape: {
        id: 'escape',
        act: 5,
        type: 'story',
        title: '逃离青茅山',
        map: { shape: 'circle', r: 480 },
        spawn: { x: 0, y: 140 },
        portal: { x: 0, y: -390 },
        intro: [
          { who: '旁白', text: '冰潮压境，血湖翻涌。青茅山已不可留。退路有三，前路只有一条。' },
          { who: '方源', text: '走哪条路，便定哪般结局。' }
        ],
        npcs: [
          {
            id: 'escape_choice',
            name: '山门',
            x: 0, y: -160,
            label: '启程',
            lines: [
              { who: '旁白', text: '血颅蛊在空窍中嗡鸣，白凝冰立在身侧，古月一脉的残部在远处相望。最后的选择，在你。' }
            ],
            choices: [
              {
                id: 'escape_modao',
                label: '与白凝冰启程 · 白骨山',
                desc: '携血颅蛊与阴阳转身蛊，与白凝冰一同启程白骨山（原著路线）。',
                once: true,
                cond: { flag: 'allyBai' },
                showLocked: true,
                lockHint: '需与白凝冰同行，并已取得血颅蛊与阴阳转身蛊',
                effects: [
                  { type: 'flag', key: 'escapeRoute', value: 'modao' },
                  { type: 'flag', key: 'escapeChosen', value: true },
                  { type: 'flag', key: 'act5Done', value: true }
                ]
              },
              {
                id: 'escape_solo',
                label: '独自远行 · 独行天下',
                desc: '不托庇于族，不寄望于人，孤身走出青茅山。',
                once: true,
                cond: { flag: 'catastropheChoice', value: 'solo' },
                showLocked: true,
                lockHint: '需在灾变时选择独自撤离',
                effects: [
                  { type: 'flag', key: 'escapeRoute', value: 'solo' },
                  { type: 'flag', key: 'escapeChosen', value: true },
                  { type: 'flag', key: 'act5Done', value: true }
                ]
              },
              {
                id: 'escape_clan',
                label: '带古月族人撤离 · 古月遗脉',
                desc: '聚拢残部，带着古月一脉走出青茅山（需声望或青书关系）。',
                once: true,
                cond: { flag: 'catastropheChoice', value: 'clan' },
                showLocked: true,
                lockHint: '需在灾变时选择求援族人',
                effects: [
                  { type: 'flag', key: 'escapeRoute', value: 'clan' },
                  { type: 'flag', key: 'escapeChosen', value: true },
                  { type: 'flag', key: 'act5Done', value: true }
                ]
              },
              {
                id: 'escape_defy',
                label: '逆天之路 · 一念逆天',
                desc: '十绝体硬压反噬，逆天改命（需十绝体与抑制反噬）。',
                once: true,
                cond: { flag: 'suppressBacklash', aptitudeKey: 'jue' },
                showLocked: true,
                lockHint: '需十绝体并在第二时线选择硬压反噬',
                effects: [
                  { type: 'flag', key: 'escapeRoute', value: 'defy' },
                  { type: 'flag', key: 'escapeChosen', value: true },
                  { type: 'flag', key: 'act5Done', value: true }
                ]
              }
            ]
          }
        ],
        portalFlags: ['escapeChosen'],
        checkpoint: true,
        exits: [{ to: 'act5_end', label: '第五幕终 · 结局判定' }]
      },

      /* ---------- 8. 第五幕终 · 结局判定 ---------- */
      act5_end: {
        id: 'act5_end',
        act: 5,
        type: 'story',
        title: '第五幕终 · 魔性不改',
        ending: true,
        map: { shape: 'circle', r: 460 },
        spawn: { x: 0, y: 80 },
        portal: { x: 0, y: -370 },
        intro: [
          { who: '旁白', text: '青茅山的风雪落在身后。你走出了那片困住前世的山，前方是白骨山的方向。' },
          { who: '方源', text: '前世我死在血湖，这一世，我要带着自己的答案走出去。' },
          { who: '旁白', text: '第五幕终。结局将由你的抉择与因果判定。' }
        ],
        onEnter: [
          { type: 'flag', key: 'act5Done', value: true },
          { type: 'event', id: 'm5_ending_resolve' }
        ],
        npcs: [],
        portalFlags: ['act5Done'],
        checkpoint: true,
        exits: [{ to: 'act5_end', label: '第五幕终 · 结局判定' }]
      }
    }
  };

  /* ---------- 第五幕敌人（古月一代 / 天鹤上人；五转，非必须击杀） ---------- */
  FY2.ENEMY_DEFS = FY2.ENEMY_DEFS || {};
  if (!FY2.ENEMY_DEFS.gu_yue_yidai) {
    FY2.ENEMY_DEFS.gu_yue_yidai = {
      id: 'gu_yue_yidai', name: '古月一代', hp: 1200, speed: 120, dmg: 28, radius: 30, xp: 260, color: '#bd494b',
      ai: 'boss', shootCd: 1.4, projectileSpeed: 280, projectileDmg: 18,
      chargeCd: 2.6, chargeWindup: 0.6, chargeSpeed: 440, bossBar: true
    };
  }
  if (!FY2.ENEMY_DEFS.tianhe_shangren) {
    FY2.ENEMY_DEFS.tianhe_shangren = {
      id: 'tianhe_shangren', name: '天鹤上人', hp: 1500, speed: 130, dmg: 30, radius: 30, xp: 300, color: '#c9a66b',
      ai: 'boss', shootCd: 1.2, projectileSpeed: 300, projectileDmg: 20,
      chargeCd: 2.4, chargeWindup: 0.55, chargeSpeed: 460, bossBar: true
    };
  }

  /* ---------- 第五幕房间地图顺序（供 HUD 房间图显示） ---------- */
  FY2.ACT_MAP = FY2.ACT_MAP || {};
  FY2.ACT_MAP[5] = [
    { id: 'wolf_lake', label: '真相' },
    { id: 'blood_lake', label: '血湖' },
    { id: 'heaven_crane', label: '混战' },
    { id: 'catastrophe', label: '灾变' },
    { id: 'rebirth_hall', label: '回溯' },
    { id: 'blood_skull', label: '夺蛊' },
    { id: 'escape', label: '逃离' },
    { id: 'act5_end', label: '幕终' }
  ];

  /* ---------- 第五幕结局事件（结局由 FY2.Endings.resolve 判定；此事件只做提示） ---------- */
  FY2.EVENTS = FY2.EVENTS || {};
  FY2.EVENTS.m5_ending_resolve = {
    roll: function (run, U) {
      var flags = (run && run.flags) || {};
      var route = flags.escapeRoute || '';
      var names = { modao: '魔性不改', solo: '独行天下', clan: '古月遗脉', defy: '一念逆天' };
      var text = '第五幕终：' + (names[route] ? '你选择了「' + names[route] + '」之路。' : '结局将由因果判定。');
      return { text: text, effects: [] };
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
