/* ============================================================
   mystery.js —— 叙事彩蛋 · 季节链式寻物

   【这一版的设计原则】
   ⚠️ 链式：只有找到上一件，才能从那件的文字里读到最后一行「线索」，
      线索明确指向下一件的**有名字的真实地点**。第一件由小屋门口的灯自然引导。
   ⚠️ 四季各有独立故事线：七件旧物的**实体位置固定**（信/怀表/红绳/铜壶/
      花籽/石片/刻痕，模型不重建），但每个季节有**自己的一套解锁顺序 +
      七段独立文案**（共 28 段）。换季 = 换线索链 = 换一个故事。
   ⚠️ 换季时旧物归位（重新可寻），并给玩家提示。

   同一个人在林子里住了三年，等一个说会来的人：
     春 —— 他刚写下第一封信，还相信她会来。
     夏 —— 他熬过第一个没有她的盛夏，开始焦灼。
     秋 —— 他开始把她留下过的一切都收好。
     冬 —— 他把东西一件件留在林子里，决定不再等了。
   ============================================================ */

/* ---------- 七件旧物（实体：位置 / 造型 / 图标，四季不变） ----------
   ⚠️ pos 只是初值，真正的落点由 buildItems() 用真实地形高度 + 地标坐标校准。
   ⚠️ place 决定"前往"按钮跳到哪个场景；placeName 是给玩家看的地点名。 */
FC.MYSTERY_ARK = [
  { id: 'letter', name: '未寄出的信', icon: '✉',
    place: 'cabin',  placeName: '小屋门口', pos: [2.35, 0, 4.10] },
  { id: 'watch',  name: '停摆的怀表', icon: '◷',
    place: 'well',   placeName: '老石井',   pos: [-15.5, 0, -9.5] },
  { id: 'nest',   name: '半截红绳',   icon: '〰',
    place: 'swing',  placeName: '林间秋千', pos: [-16.5, 0, 16.0] },
  { id: 'kettle', name: '熏黑的铜壶', icon: '◍',
    place: 'cabin',  placeName: '小屋柴堆', pos: [3.35, 0.95, -0.95] },
  { id: 'seed',   name: '一包花籽',   icon: '❀',
    place: 'rosery', placeName: '玫瑰花海', pos: [0, 0, 10.8] },
  { id: 'stone',  name: '刻字的石片', icon: '▤',
    place: 'river',  placeName: '河边浅滩', pos: [0, 0, 20.0], river: true },
  { id: 'bridge', name: '桥栏的刻痕', icon: '‖',
    place: 'bridge', placeName: '林间拱桥', pos: [0, 0, 14.4], bridge: true }
];

/* ============================================================
   四季：各有一条线索链 + 七段故事

   ⚠️ order 是**这一季的寻找顺序**，unlock 由代码按 order 自动推导
     （order[i] 的前置就是 order[i-1]，第一件无前置）。
   ⚠️ 每段 text 的**末句必须点名下一件的 placeName**，否则链会断。
   ⚠️ 文案尽量写"看到什么/摸到什么/天气怎样"，而不是抽象的抒情——
     玩家是在林子里找东西，细节越具体，越像真的有人在三年前住过。
   ============================================================ */
FC.MYSTERY_SEASONS = {

  /* -------------------- 春 · 等信 -------------------- */
  spring: {
    label: '春',
    sub: '等信',
    prologue: '林子里还留着上一场雪的湿气。这是第一年，他还相信她会来。',
    order: ['letter', 'watch', 'nest', 'kettle', 'seed', 'stone', 'bridge'],
    notes: {
      letter: '信封折角处有一道压得很深的指甲印。',
      watch:  '表镜上裂了一条细缝，是被井台石棱磕的。',
      nest:   '坐板右侧磨出浅浅一道凹痕，常年有人坐同一侧。',
      kettle: '壶把上缠着一圈旧布条，防烫。',
      seed:   '纸包一角印着半枚模糊的指印。',
      stone:  '石片背面还留着一道没刻完的横。',
      bridge: '第一道旁边有划掉又重刻的痕迹。'
    },
    texts: {
      letter:
        '门阶上的青苔刚返绿，一封折了角的信压在屋檐石下。' +
        '纸边被一冬的雪水泡皱过又晒平，摸上去发涩。抬头是「见字如面」，' +
        '落款处空着，墨迹停在半句「我在这里很好，只是——」。\n\n' +
        '有一缕柳絮落在信封上，像是替谁回了话。翻到最后一页，' +
        '角落补了一行很小的字：\n「井台上的冰刚刚化，我去看了——表还在那儿，虽然早就停了。」',
      watch:
        '井台上的薄冰正化成水珠，一颗一颗顺着石缝往下滴。' +
        '一只黄铜怀表搁在井沿，表壳被水汽养出一层薄绿，' +
        '指针停在三点十七分，表盖内侧刻着「留在此刻」。\n\n' +
        '表链上还缠着一小段红绳，断口很齐，像是被谁一把扯断的。' +
        '表盘背面用指甲刻着一行：\n「春分那天，她说要荡到最高——林子西边那个秋千，我修好了。」',
      nest:
        '秋千的木板被一冬的雪泡胀了，手按上去还往外渗水。' +
        '坐板边角缠着半截红绳，和怀表链上那截能对上——是同一条绳子的两端。' +
        '绳结里卡着一粒没发芽的草籽。\n\n' +
        '板背面用铅笔写着，字迹被雨水冲得半淡：\n' +
        '「水一直温在小屋柴堆的那把壶里，我怕她推门进来没有热水。」',
      kettle:
        '柴堆最上层搁着一把铜壶，壶盖边缘结着一圈白霜，壶身却是温的。' +
        '壶嘴朝着南边的窗——正对着那条进林子的小路。' +
        '像是有人一边烧水一边望着路。\n\n' +
        '壶身上有一道很清楚的划痕，划出一行字：\n' +
        '「花籽我埋在玫瑰花海最中央。等第一场春雨，就该翻土了。」',
      seed:
        '玫瑰花海刚冒出新芽，土是松的，还带着潮气。' +
        '海子中央立着一小块木牌，牌下的土被反复翻过。挖开一寸，' +
        '是一包油纸裹着的花籽，外面用铅笔写着「明年春」。\n\n' +
        '纸包背面另有一行快要褪尽的淡痕：\n「河边浅滩那块石头，替我送回去。」',
      stone:
        '春汛刚过，浅滩上多了一层被水冲圆的新石头，只有这一块是刻过的——' +
        '三个歪斜的字「勿相忘」，是用刀尖一点点凿出来的，字口被春水磨得发亮。\n\n' +
        '石片的侧面还有一行更小的字，刻得潦草，像是赶时间：\n' +
        '「该说的话，都在林间拱桥上。」',
      bridge:
        '拱桥栏杆的内侧排着一列短短的横线，数一数，正在第三百六十五道收住。' +
        '第一年的春天，他只刻到这里。\n\n' +
        '每一道都一样深，说明刻的人每天都很认真。' +
        '桥下的水刚解冻，响得比平时欢。\n\n' +
        '第一年的春天，他在等一个还没来的人。'
    },
    ending: {
      headline: '第一年的春天',
      text: '他把信留在门口，把表留在井台，把一段红绳系在秋千上——' +
            '像是替自己保管一个还没结束的春天。\n\n' +
            '这一年的他，还相信她会来。信没写完，是因为他觉得' +
            '总有下一封；花籽提前备好，是因为他打算种满那片花海。\n\n' +
            '小屋门口的灯整夜亮着。柴堆上是温着的壶，井台边是停摆的表。'
    }
  },

  /* -------------------- 夏 · 骤雨 -------------------- */
  summer: {
    label: '夏',
    sub: '骤雨',
    prologue: '暑气最盛的时节。这是第二年，他开始数日子了。',
    order: ['seed', 'nest', 'letter', 'watch', 'kettle', 'bridge', 'stone'],
    notes: {
      seed:   '油纸被暑气蒸出一层油光，摸上去发黏。',
      nest:   '吊绳上有一小段被磨得发亮，正好是一个人手掌的宽度。',
      letter: '信纸被松脂黏住的那一角，撕开时会响。',
      watch:  '表壳上有一层薄薄的汗渍印，被反复捏过。',
      kettle: '壶底炭层里夹着一小片没烧尽的纸屑。',
      bridge: '第二百道横线比别的都深，像是刻的时候使了力。',
      stone:  '石片被洗过，字口里没有一粒沙。'
    },
    texts: {
      seed:
        '花海正开到最盛，香气闷在湿热里。海子中央那块木牌被晒得发烫，' +
        '牌下的土被翻松过——一只油纸包躺在寸许深处，写着「等雨」。\n\n' +
        '玫瑰的品种比别的都野，杆上全是刺，像是替谁守着这片地。\n\n' +
        '纸背用铅笔补了一行：\n「她说秋天回来。秋千我修好了，就在林子西边。」',
      nest:
        '蝉声里，秋千的两根吊绳被蹭出了光，说明被坐过很多很多次。' +
        '板角那半截红绳被晒褪成浅粉，绳结里卡着一朵干透的小花。\n\n' +
        '最靠里的那根绳，磨损得比外面那根更重——' +
        '像是有人常年坐在同一侧，给另一个人留着位置。\n\n' +
        '板背面有一行铅笔字，被雨水冲得半淡：\n' +
        '「门上那封信，我写了一半就没敢往下写——它还压在小屋门口的石头上。」',
      letter:
        '连日闷热，门阶的木头被晒得往下渗松脂，黏住了一角信纸。' +
        '那封折角的信还压在檐石下，抬头「见字如面」，' +
        '停在「我在这里很好，只是——」。\n\n' +
        '纸的最后一角有一行后来补的字，墨色比正文新：\n' +
        '「井台上的表，比这个夏天还准。」',
      watch:
        '井口冒出的凉气是整座林子里最舒服的地方。怀表搁在井沿，' +
        '被一夏天的暑气烘得温热，指针还是停在三点十七分。\n\n' +
        '表链那截红绳的另一端，断在去年的春天。\n\n' +
        '表盘背面刻着：\n「壶里的水我天天换，就温在小屋柴堆上。我怕她哪天推门进来，没有热的。」',
      kettle:
        '壶底积了厚厚一层炭。整个夏天，他几乎每天都烧一次水——' +
        '尽管没有人来喝。壶嘴正对着南窗，窗台上有一圈被热气熏出的白痕。\n\n' +
        '壶身划痕划出一行字：\n' +
        '「桥栏刻到第二百道了。剩下的，都是替她记的日子。」',
      bridge:
        '桥下的河水正涨，浑黄的水撞在桥墩上。栏杆内侧的每一道横线' +
        '都被摸得发亮——那是每天一遍的手势。\n\n' +
        '数到第二百道，旁边有人用指甲补了三个字，刻得很急：\n「浅滩见。」',
      stone:
        '盛夏的浅滩被晒得发白，只有那块刻字的石头是湿的——' +
        '有人刚刚把它洗过一遍，水痕还没干。\n\n' +
        '三个字「勿相忘」。第二年的夏天，河水还没有把它冲走。\n\n' +
        '石片陷进泥沙的那一半，边缘被水磨得圆滑。'
    },
    ending: {
      headline: '第二年的夏天',
      text: '他熬过了第一个没有她的盛夏。水天天烧，桥栏天天刻，' +
            '石头隔几天就洗一遍——他把等待过成了一种日课。\n\n' +
            '花海开得比谁都野，像是他替她说过的那些话，' +
            '全从土里冒了出来。\n\n' +
            '这一年的他还没有放弃，只是开始记日子了。'
    }
  },

  /* -------------------- 秋 · 雁过 -------------------- */
  autumn: {
    label: '秋',
    sub: '雁过',
    prologue: '叶子开始往回落的季节——但没有一片是往回落的。第三年。',
    order: ['kettle', 'seed', 'stone', 'bridge', 'nest', 'watch', 'letter'],
    notes: {
      kettle: '壶里那点茶渍是甜的，他不喝苦茶。',
      seed:   '麻绳上那片红叶被压得平平的，压了很久。',
      stone:  '新刻的笔画比原来深，像是刻的人手稳了。',
      bridge: '第八百道末尾那个"等"字，刻得比别的轻。',
      nest:   '红绳比春天细了一圈，绳结松了半分。',
      watch:  '表链那截红绳颜色比秋千上那截深，它没见过太阳。',
      letter: '信末补的那句话墨色比正文新很多。'
    },
    texts: {
      kettle:
        '第一场秋风过后，柴堆上落了满满一层金叶。铜壶凉了，' +
        '壶底积着一层干掉的茶渍——只有一点发甜的味道。他从不喝苦茶，' +
        '苦的留给等不到人的那些年。\n\n' +
        '壶身那道划痕里也嵌了半片叶子：\n' +
        '「花籽还留在玫瑰花海，她说秋天回来，正好赶得上翻土下种。」',
      seed:
        '玫瑰已经开始落叶，花海比盛夏矮了半截，枝杆却更硬了。' +
        '土里那只油纸包还在，铅笔字还清楚：「明年春」。\n\n' +
        '包口的麻绳上系着一片压平的红叶，像是谁顺手别上去的。\n\n' +
        '纸背补了一行：\n「先替我把浅滩上的那块石头洗干净。」',
      stone:
        '秋汛刚退，河滩上铺了一层红黄的落叶，踩上去簌簌响。' +
        '刻字的石片被水冲到半陷进沙里，那三个字还亮着，' +
        '字口里盛着一点秋水。\n\n' +
        '石片侧面又添了新痕，笔画比原来深：\n' +
        '「桥栏上的横线，我数到第八百道了。」',
      bridge:
        '桥头那棵树的叶子全红了，落了半条桥面。栏杆内侧的横线' +
        '密得像树的年轮，一道挨着一道。\n\n' +
        '第八百道的末尾，多出一个很小的字，刻得比别的都轻：\n「等」。\n\n' +
        '桥下的水面上，漂着一片不肯跟着水走的红叶——' +
        '它打转的地方，正对着林子西边那个秋千。',
      nest:
        '秋千的坐板积了薄薄一层落叶，风一吹就往下掉。红绳被秋风扯得更细，' +
        '绳结松了半分，露出里面那朵干花。\n\n' +
        '板背面那行铅笔字被秋雨洗淡了一层：\n' +
        '「表链那一段我还留着，就搁在老石井的井台上。停住的时刻，正好是她笑起来的时候。」',
      watch:
        '井台上的草枯黄了一片，风一大就贴着地跑。怀表盖里结了点霜气，' +
        '指针仍旧停在三点十七分。\n\n' +
        '表链上那截红绳的颜色，比在秋千上找到的那截深——' +
        '它没怎么见过太阳。\n\n' +
        '表背新刻了一行：\n「门上那封信，我想今年冬天就能合上了——它还压在小屋门口。」',
      letter:
        '门阶上落满枯叶，那封信被压在檐石下，风一翻就沙沙响。' +
        '抬头「见字如面」，落款还是空的。\n\n' +
        '第三年的秋天，他终于把「只是——」后面那句写完了，' +
        '补在纸的最下方，笔画很稳：\n「只是我怕的不是等不到，是我先忘了你的样子。」'
    },
    ending: {
      headline: '第三年的秋天',
      text: '他开始把她留下过的一切都收好：把花籽留着，把石头洗干净，' +
            '把秋千修好，把表擦亮。\n\n' +
            '信上的最后半句，他花了两年才写完。写完之后他没有寄——' +
            '因为收信人早就不在名单上了。\n\n' +
            '秋天是一年里最像告别的季节：叶子落下来，但没有一片是往回落的。'
    }
  },

  /* -------------------- 冬 · 归雪 -------------------- */
  winter: {
    label: '冬',
    sub: '归雪',
    prologue: '最后一场雪。他决定不再等了——把三年留下的东西都留在这儿。',
    order: ['watch', 'stone', 'kettle', 'seed', 'bridge', 'letter', 'nest'],
    notes: {
      watch:  '表壳上的雪被哈气化开又冻上，留了一圈白印。',
      stone:  '字口里的水冻成一条白线，说明有人天天来洗。',
      kettle: '壶盖上的霜花一朵一朵排得很整齐，不像自然结的。',
      seed:   '木牌被雪糊了一半，只看得见一个"春"字。',
      bridge: '最后一道横线雪还没盖住，是新的。',
      letter: '信纸比春天更脆，寒气把它护得很好。',
      nest:   '绳结里那朵干花是整片林子里最后一块暖色。'
    },
    texts: {
      watch:
        '第一场雪落在井台上，盖住了半个怀表。表壳冷得刺手，' +
        '指针停在三点十七分，像是被冻在了那里。\n\n' +
        '表盖内侧那行「留在此刻」被哈气糊了一层白雾，' +
        '擦掉之后还是那四个字。\n\n' +
        '表背新刻的字很浅，几乎被雪盖住：\n' +
        '「河边的石头该收了。再冻一个冬天，字就没了。」',
      stone:
        '河面结了薄冰，浅滩上的石头冻在一起。刻字的那块被翻到最上面，' +
        '字口里的水冻成了一条白线——还是清的，说明有人天天来洗。\n\n' +
        '「勿相忘」三个字在雪里显得格外黑。\n\n' +
        '石片侧面刻着：\n「壶该从柴堆上撤下来了。」',
      kettle:
        '柴堆盖了一层雪，只有铜壶是干净的——像是刚被人擦过。' +
        '壶是凉的，壶盖边缘结着霜花，一朵一朵排得很整齐。\n\n' +
        '壶身那道划痕里塞着一点干掉的茶叶，硬得像石头。\n\n' +
        '划痕最后一行：\n「花籽还留在玫瑰花海。明年总会有人种。」',
      seed:
        '雪把整片花海按平了，只剩些干枯的花枝戳出雪面。那块木牌还立着，' +
        '土冻得硬邦邦，油纸包挖不出来——他也没有挖。\n\n' +
        '牌面被雪糊了一半，只看得见一个「春」字。\n\n' +
        '纸包边角露出一行小字：\n「桥上的横线，凑够一千零九十五道了。」',
      bridge:
        '桥面积了雪，一行脚印从桥头走到桥心，就再也没有往前。' +
        '栏杆内侧最后一横是新的，雪还没盖住它。\n\n' +
        '那道线收笔的时候顿了一下，末尾多出一个很小的句号——' +
        '像是在一句话的末尾，把句号点上了。\n\n' +
        '第一千零九十五道。他在这一天停了笔。' +
        '桥这头的雪地上，脚印转了个方向，朝着小屋门口去了。',
      letter:
        '雪把门阶填平了，只露出压信的那块檐石一角。信还在，' +
        '被寒气护得很好，纸比春天时更脆。\n\n' +
        '正文还是那半句「我在这里很好，只是——」。' +
        '最后一行是后来补上去的，笔迹和前面不太一样：\n' +
        '「剩下的，都留在秋千上了。」',
      nest:
        '秋千的两根吊绳上挂着雪，坐板被雪托着，一动不动。' +
        '红绳冻得发硬，绳结里那朵干花还留着一点点颜色，' +
        '是整片林子里最后一块暖色。\n\n' +
        '板背的铅笔字在雪光里反倒清楚：\n' +
        '「她要是来了，先让她在这儿坐一会儿。」\n\n' +
        '这是冬天的最后一件。他把林子收拾干净，转身走进了雪里。'
    },
    ending: {
      headline: '第一千零九十六天',
      text: '他等的人始终没有来。第一年他写没寄出的信，' +
            '第二年他每天在桥栏上刻一道，第三年他把花籽和怀表都留了下来——' +
            '留下一整套「我等过你」的证据。\n\n' +
            '最后一场雪里，他把壶从柴堆上撤下、把石头收进兜里、' +
            '把秋千收拾干净，然后走进雪里，没有再回头。\n\n' +
            '小屋门口的灯还亮着，井绳垂到一半。像是他只是出门散步，' +
            '把这一整座林子，连同三年，都托付给后来的人。'
    }
  }
};

/* 兼容旧引用：FC.MYSTERIES 就是实体表（文案 / unlock 会随季节写进去） */
FC.MYSTERIES = FC.MYSTERY_ARK;

FC.MYSTERY_ENDING = {
  headline: '第一千零九十六天',
  title: '第一千零九十六天',
  text: '七件旧物连起来读，是一个人在这里住了三年、然后安静离开的故事。\n\n' +
        '他等的人始终没有来。第一年他写没寄出的信，' +
        '第二年他每天在桥栏上刻一道，第三年他把花籽和怀表都留了下来。\n\n' +
        '小屋门口的灯还亮着，柴堆也留着，井绳垂到一半。'
};

/* ============================================================ */
FC.Mystery = function (scene, terrain, cabin, quality) {
  const three = FC.THREE;
  this.scene = scene;
  this.terrain = terrain;
  this.cabin = cabin;
  this.quality = quality || 'mid';
  this.group = new three.Group();
  this.group.name = 'mystery';
  scene.add(this.group);

  this.season = 'summer';
  this.found = {};             // id → true
  this.count = 0;
  this.total = FC.MYSTERY_ARK.length;
  this.time = 0;
  this.nearId = null;          // 当前准星对准的旧物 id
  this.leadId = null;          // 当前"下一件"的 id（链式指引）
  this.leadDef = null;
  this.revealed = {};          // id → true（已通过线索得知位置）

  this.items = [];
  this.byId = {};
  this.buildItems();
  this.applySeason('summer');  // 写入夏季的 order / 文案 / title
  this.setLead(null);
};

/* ---------- 取链上的下一件：遍历实体表找"未找到且前置已满足"的那件 ----------
   ⚠️ 四季的 unlock 链都是单链，所以这里结果唯一。 */
FC.Mystery.prototype.nextLocked = function () {
  for (let i = 0; i < FC.MYSTERY_ARK.length; i++) {
    const d = FC.MYSTERY_ARK[i];
    if (this.found[d.id]) continue;
    if (!d.unlock || this.found[d.unlock]) return d;
  }
  return null;
};

/* 设置线索指向：leadId = 下一件；同时把它的"地点名"给到 UI */
FC.Mystery.prototype.setLead = function (id) {
  const d = id ? FC.MYSTERY_ARK.find(m => m.id === id) : this.nextLocked();
  this.leadId = d ? d.id : null;
  this.leadDef = d || null;
  if (d) this.revealed[d.id] = true;
  return d;
};

/* ============================================================
   换季：把这一季的寻找顺序（unlock）与文案写进实体表
   ------------------------------------------------------------
   ⚠️ 实体表 FC.MYSTERY_ARK 与 this.items[i].def 是**同一个对象**，
      所以写这里就等于同时更新了每个 item 的故事，不必重建模型。
   ============================================================ */
FC.Mystery.prototype.applySeason = function (id) {
  const S = FC.MYSTERY_SEASONS[id];
  if (!S) return false;
  this.season = id;
  this.seasonDef = S;

  const ord = S.order;
  const rank = {};
  ord.forEach((oid, i) => { rank[oid] = i; });

  FC.MYSTERY_ARK.forEach(d => {
    d.unlock = null;
    d.text = S.texts[d.id] || '';
    d.note = (S.notes && S.notes[d.id]) || '';
    d.isLeadOrder = rank[d.id] === 0;
  });
  // 按 order 推导 unlock（order[i] 的前置是 order[i-1]）
  for (let i = 1; i < ord.length; i++) {
    const d = FC.MYSTERY_ARK.find(m => m.id === ord[i]);
    if (d) d.unlock = ord[i - 1];
  }
  // 序号写进 title：「第N件 · 名字」，N 随季节顺序变化
  ord.forEach((oid, i) => {
    const d = FC.MYSTERY_ARK.find(m => m.id === oid);
    if (d) d.title = '第' + (i + 1) + '件 · ' + d.name;
  });
  return true;
};

/* 本季该件的文案 */
FC.Mystery.prototype.textFor = function (id) {
  const S = FC.MYSTERY_SEASONS[this.season];
  return (S && S.texts[id]) || '';
};

/* 本季该件的「痕迹旁注」（一行小字） */
FC.Mystery.prototype.noteFor = function (id) {
  const S = FC.MYSTERY_SEASONS[this.season];
  return (S && S.notes && S.notes[id]) || '';
};

/* 本季小序（换季时的氛围句） */
FC.Mystery.prototype.prologue = function () {
  const S = FC.MYSTERY_SEASONS[this.season];
  return (S && S.prologue) || '';
};

/* 本季的结局（统一成 { title, text } 结构给 UI 用） */
FC.Mystery.prototype.ending = function () {
  const S = FC.MYSTERY_SEASONS[this.season];
  const e = (S && S.ending) || FC.MYSTERY_ENDING;
  return { title: e.title || e.headline || '', text: e.text };
};

/* ---------- 归位：换季后旧物全部重新可寻 ---------- */
FC.Mystery.prototype.reset = function () {
  this.found = {};
  this.count = 0;
  this.revealed = {};
  this.nearId = null;
  this.items.forEach(it => {
    it.found = false;
    it.foundT = 0;
    it.body.rotation.y = 0;
    it.dia.material.opacity = 0;
    it.halo.material.opacity = 0;
  });
  this.setLead(null);
  return this.leadDef;
};

/* 用真实地形高度 + 小屋/河流/新地标的实际位置校准落点
   ⚠️ 坐标分散在 terrain.js 的各处定义里，这里全部**读取**而不是硬编码，
      否则摆了新地标之后旧物会浮在半空或者陷进地里。 */
FC.Mystery.prototype.buildItems = function () {
  const three = FC.THREE;
  const R = FC.RIVER;
  const B = this.terrain.bridgeInfo;

  FC.MYSTERY_ARK.forEach((def, idx) => {
    let x = def.pos[0], y = def.pos[1], z = def.pos[2];

    if (def.bridge && B) {
      // 桥：贴到桥面栏杆内侧（刻痕就在栏杆上）
      x = B.x + B.span * 0.42;
      z = B.z - B.deckW * 0.34;
      y = B.deckY + 0.52;
    } else if (def.river) {
      // 河边：贴到河岸浅滩上
      x = R.riverX(z) - (R.halfW + 0.9);
      y = FC.terrainHeight(x, z) + 0.04;
    } else if (def.place === 'well') {
      const W = FC.WELL;
      x = W.x + 1.30; z = W.z + 0.30;
      y = FC.terrainHeight(x, z) + 0.06;
    } else if (def.place === 'swing') {
      const S = FC.SWING;
      x = S.x + 0.20; z = S.z + 1.15;
      y = FC.terrainHeight(x, z) + 0.05;
    } else if (def.place === 'rosery') {
      x = 1.5; z = 10.6;                     // 花海中央的木牌脚下
      y = FC.terrainHeight(x, z) + 0.04;
    } else if (y === 0) {
      y = FC.terrainHeight(x, z) + 0.04;
    }

    const g = new three.Group();
    g.position.set(x, y, z);

    /* --- 物件本体：小巧的低多边形形状 --- */
    const bodyCol = ['#c8a86a', '#b8925c', '#8d8878', '#a8834f', '#9a7a63', '#c0a070', '#b0985e'][idx % 7];
    let body;
    const shape = def.id;
    if (shape === 'letter') {
      body = new three.Mesh(new three.BoxGeometry(0.26, 0.03, 0.18), FC.mat(bodyCol, { rough: .85 }));
      body.rotation.y = 0.4;
    } else if (shape === 'watch') {
      body = new three.Mesh(new three.CylinderGeometry(0.075, 0.075, 0.026, 12), FC.mat('#c9a227', { rough: .4, metal: .75 }));
      body.rotation.x = Math.PI / 2;
      body.rotation.z = 0.5;
    } else if (shape === 'nest') {
      // 半截红绳：一小段弧
      body = new three.Mesh(new three.TorusGeometry(0.11, 0.022, 5, 10, Math.PI * 1.25), FC.mat('#a63b32', { rough: .8 }));
      body.rotation.set(Math.PI / 2, 0.3, 0);
    } else if (shape === 'stone') {
      body = new three.Mesh(FC.blob(0.20, 1, 0.30), FC.mat(bodyCol, { rough: .95 }));
      body.scale.set(1, 0.72, 1);
    } else if (shape === 'bridge') {
      // 桥栏刻痕：一小片带刻线的木条
      body = new three.Mesh(new three.BoxGeometry(0.34, 0.10, 0.035), FC.mat('#6a5236', { rough: .9 }));
      body.rotation.y = -0.35;
    } else if (shape === 'kettle') {
      body = new three.Mesh(new three.SphereGeometry(0.17, 10, 8), FC.mat('#5c4a34', { rough: .55, metal: .55 }));
      body.scale.set(1, 0.86, 1);
      // 壶嘴
      const sp = new three.Mesh(new three.CylinderGeometry(0.035, 0.055, 0.22, 6), FC.mat('#5c4a34', { rough: .55, metal: .55 }));
      sp.rotation.z = -0.9; sp.position.set(0.19, 0.06, 0);
      g.add(sp);
    } else {
      body = new three.Mesh(new three.BoxGeometry(0.14, 0.19, 0.11), FC.mat('#c8b078', { rough: .88 }));
      body.rotation.y = 0.3;
    }
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData.mysteryId = def.id;
    g.add(body);

    /* --- 拾取判定用的大号隐形包围体 ---
       ⚠️ 小物件在屏幕上只有几像素，直接点本体几乎点不中，
          所以套一个不可见的大球专供射线检测。 */
    const hit = new three.Mesh(
      new three.SphereGeometry(0.95, 8, 6),
      new three.MeshBasicMaterial({ visible: false })
    );
    hit.userData.mysteryId = def.id;
    hit.userData.isHitProxy = true;
    g.add(hit);

    /* --- 微光标记：慢速旋转的菱形 + 柔光晕 --- */
    const marker = new three.Group();
    marker.position.y = 0.52;
    const dia = new three.Mesh(
      new three.OctahedronGeometry(0.085, 0),
      new three.MeshBasicMaterial({
        color: new three.Color('#ffe9a8'), transparent: true, opacity: 0.0,
        blending: three.AdditiveBlending, depthWrite: false
      })
    );
    marker.add(dia);
    const halo = new three.Sprite(new three.SpriteMaterial({
      map: FC.makeGlowTexture(), color: new three.Color('#ffd980'),
      transparent: true, opacity: 0, blending: three.AdditiveBlending, depthWrite: false
    }));
    halo.scale.set(0.95, 0.95, 1);
    marker.add(halo);
    g.add(marker);

    this.group.add(g);
    const it = {
      def, group: g, body, hit, marker, dia, halo,
      baseY: y, phase: idx * 1.37, found: false, foundT: 0
    };
    this.items.push(it);
    this.byId[def.id] = it;
  });
};

/* ---------- 射线检测：只认"链上可找的那一件" ----------
   ⚠️ 这是"变简单"的关键：不能再靠运气点到别的地方的旧物，
      射线只跟"当前指向的那一件"求交。玩家跟着线索走一定找得到。 */
FC.Mystery.prototype.pick = function (raycaster) {
  const cand = [];
  for (let i = 0; i < this.items.length; i++) {
    const it = this.items[i];
    if (it.found) continue;
    const d = it.def;
    // 可拾取条件：无前置，或前置已找到
    if (d.unlock && !this.found[d.unlock]) continue;
    cand.push(it.hit);
  }
  if (!cand.length) return null;
  const hits = raycaster.intersectObjects(cand, false);
  if (!hits.length) return null;
  // 放宽到 14m：链式玩法下玩家就是奔着它来的，不该因为差两米点不中
  if (hits[0].distance > 14) return null;
  const id = hits[0].object.userData.mysteryId;
  return this.byId[id] || null;
};

/* ---------- 记录发现 ---------- */
FC.Mystery.prototype.discover = function (item) {
  if (!item || item.found) return null;
  item.found = true;
  item.foundT = 0;
  this.found[item.def.id] = true;
  this.count++;
  const all = this.count >= this.total;
  // 链式推进：把指向接到下一件（nextLocked 自动取"前置已满足"的那件）
  const next = all ? null : this.setLead();
  return {
    item, def: item.def, all, count: this.count, total: this.total,
    next: next || null
  };
};

FC.Mystery.prototype.isAllFound = function () { return this.count >= this.total; };

/* ---------- 星光标记亮度：
   只给"链上当前该找的那件"显示微光，其余一律不显示。
   （旧版是"满地光点"，玩家根本不知道先找哪个。） */
FC.Mystery.prototype.update = function (dt, camera) {
  this.time += dt;
  const cam = camera.position;
  this.items.forEach(it => {
    const isLead = (it.def.id === this.leadId) && !it.found;
    const d = cam.distanceTo(it.group.position);
    // 指向的那件：40m 内就可见，且带脉冲滚动；其余不可见
    const vis = isLead ? FC.clamp(1 - (d - 6) / 34, 0, 1) : 0;
    const breathe = 0.68 + 0.32 * Math.sin(this.time * 2.4 + it.phase);
    const a = it.found ? 0 : vis * breathe;

    it.dia.material.opacity = FC.damp(it.dia.material.opacity, a * 0.95, 6, dt);
    it.halo.material.opacity = FC.damp(it.halo.material.opacity, a * 0.62, 6, dt);
    it.marker.rotation.y += dt * (isLead ? 1.5 : 0.5);
    it.marker.position.y = 0.52 + Math.sin(this.time * 1.4 + it.phase) * (isLead ? 0.09 : 0.03);

    // 指向的那件：稍微放大一点，视觉上"跳出来"
    const sc = FC.damp(it.marker.scale.x, isLead ? 1.22 : 1, 4, dt);
    it.marker.scale.set(sc, sc, sc);

    // 找到瞬间：本体转一下，像是"被收进口袋"
    if (it.found && it.foundT < 0.9) {
      it.foundT += dt;
      const k = FC.clamp(it.foundT / 0.9, 0, 1);
      it.body.rotation.y = k * 0.9;
    }
  });
};
