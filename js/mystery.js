/* ============================================================
   mystery.js —— 叙事彩蛋 · 四季各自独立的信物与线索链

   【这一版的设计原则】（用户在上一版基础上提的四点改动）
   ⚠️① 背景音乐：见 audio.js（16 小节曲式小品，A 小调，
        A 段下行叹息"忧伤"、B 段上行跳跃"欢快"，三遍换织体）
   ⚠️② 门前那个"黑黑的会动的东西"已删除 —— 是小径上的蚂蚁，
        其实例缩放写成了 0.5×0.36×0.9 **米**，每只接近一米长。
   ⚠️③ 四件信物各自安放在**不同的地方**：不再是"七件固定实体、四季换文案"，
        而是**四季各有一套七件信物、各自有自己的落点**（共 28 件、28 个落点）。
        每季的活动区域也不同：
          春 · 小屋周边 + 花海（他刚住下，活动半径小）
          夏 · 河边 + 拱桥 + 池塘（暑气重，往水边去）
          秋 · 林间深处（他走进林子收拾东西）
          冬 · 井台 + 秋千 + 小径（他把最后的东西留在这些地方）
   ⚠️④ 不同季节找到的**信物不一样**（造型/名字都换），信物里的**内容也不一样**。

   同一个人在林子里住了三年，等一个说会来的人：
     春 —— 他刚写下第一封信，还相信她会来。
     夏 —— 他熬过第一个没有她的盛夏，开始焦灼。
     秋 —— 他开始把她留下过的一切都收好。
     冬 —— 他把东西一件件留在林子里，决定不再等了。
   ============================================================ */

/* ============================================================
   落点表：28 个手放坐标
   ------------------------------------------------------------
   ⚠️ 坐标只写 x/z，y 由地形高度（或地标自身高度）算出，避免浮空或陷地。
   ⚠️ placeName 是给玩家看的地点名；文本末句必须点名下一件的 placeName。
   ⚠️ goto 决定"前往"按钮跳到哪个既有场景（不新增按钮）。
   ============================================================ */
FC.MYSTERY_SPOTS = {
  /* --- 春：小屋周边 + 花海 --- */
  porchFront: { x:  2.75, z:  4.55, placeName: '门廊台阶',   goto: 'cabin' },
  windowSill: { x: -4.25, z:  0.60, placeName: '西窗下',     goto: 'cabin' },
  galleyWall: { x:  4.35, z:  1.60, placeName: '小屋东墙根', goto: 'cabin' },
  porchLeft:  { x: -2.75, z:  4.55, placeName: '门廊西侧',   goto: 'cabin' },
  eaveBack:   { x: -3.10, z: -4.35, placeName: '后檐下',     goto: 'cabin' },
  rosery:     { x:  1.50, z: 10.60, placeName: '玫瑰花海',   goto: 'rosery', yOff: 0.04 },
  roseArch:   { x:  5.20, z:  9.40, placeName: '花架旁',     goto: 'rosery' },

  /* --- 夏：河边 + 拱桥 + 池塘 --- */
  riverShore: { x:  0,    z: 20.00, placeName: '河边浅滩',   goto: 'river', river: true },
  pondEdge:   { x: 23.50, z: -17.80, placeName: '池塘岸边',  goto: 'pond' },
  pondDeck:   { x: 13.20, z: -20.00, placeName: '池塘栈台',  goto: 'pond', dock: true },
  trailRock:  { x:  6.50, z: 18.50, placeName: '小径旁石堆', goto: 'rosery' },
  bridgeRail: { x:  0,    z: 14.40, placeName: '拱桥栏杆',   goto: 'bridge', bridge: true },
  bridgeFoot: { x:  0,    z: 14.40, placeName: '桥头',       goto: 'bridge', bridgeFoot: true },
  riverBend:  { x:  0,    z: 30.00, placeName: '河湾',       goto: 'river', river: true },

  /* --- 秋：林间深处 --- */
  forestFloor: { x:  -9.50, z: -15.50, placeName: '林间空地',   goto: 'well' },
  deepWood:    { x: -14.00, z:  26.00, placeName: '密林深处',   goto: 'swing' },
  mushroomLog: { x: -11.80, z:  12.00, placeName: '倒木旁',     goto: 'swing' },
  stumpSide:   { x:  -6.00, z:  20.50, placeName: '老树桩',     goto: 'swing' },
  deerLawn:    { x:  -4.00, z: -20.00, placeName: '西林草甸',   goto: 'well' },
  fernPatch:   { x:  -3.50, z:  24.50, placeName: '蕨类丛',     goto: 'swing' },
  signBase:    { x:  12.74, z:  23.15, placeName: '指路木牌下', goto: 'sign', sign: true },

  /* --- 冬：井台 + 秋千 + 小径 --- */
  wellRim:   { x: -14.20, z:  -9.20, placeName: '老石井',   goto: 'well',  well: true },
  wellBack:  { x: -16.60, z: -11.20, placeName: '井后石堆', goto: 'well' },
  swingSeat: { x: -16.30, z:  17.15, placeName: '林间秋千', goto: 'swing' },
  swingSide: { x: -14.80, z:  17.60, placeName: '秋千侧',   goto: 'swing' },
  pathBend:  { x:   1.90, z:  12.60, placeName: '小径拐弯', goto: 'rosery' },
  rockSide:  { x:  10.60, z:   3.40, placeName: '路边岩',   goto: 'cabin' },
  fencePost: { x:  -8.20, z:   6.70, placeName: '木栅栏',   goto: 'rosery' }
};

/* ============================================================
   四季信物表：每季七件，名字 / 图标 / 造型 / 落点**全都不一样**
   ------------------------------------------------------------
   shape 决定造型（见 buildRelicShape），season 决定染色与光晕颜色。
   ============================================================ */
FC.MYSTERY_RELICS = {

  /* -------------------- 春 · 等信 -------------------- */
  spring: [
    { id: 'letter',   name: '未寄出的信',   icon: '✉', shape: 'letter',  spot: 'porchFront' },
    { id: 'lantern',  name: '缺口的马灯',   icon: '⊙', shape: 'lamp',    spot: 'windowSill' },
    { id: 'kettle',   name: '熏黑的铜壶',   icon: '◍', shape: 'kettle',  spot: 'galleyWall' },
    { id: 'inkstone', name: '磨穿的砚台',   icon: '◇', shape: 'stone',   spot: 'porchLeft' },
    { id: 'seedbag',  name: '一包花籽',     icon: '❀', shape: 'pouch',   spot: 'eaveBack' },
    { id: 'rosetag',  name: '木花牌',       icon: '▤', shape: 'tally',   spot: 'rosery' },
    { id: 'redcord',  name: '半截红绳',     icon: '〰', shape: 'cord',    spot: 'roseArch' }
  ],

  /* -------------------- 夏 · 骤雨 -------------------- */
  summer: [
    { id: 'jar',       name: '粗瓷水罐',   icon: '◉', shape: 'jar',     spot: 'riverShore' },
    { id: 'reedpipe',  name: '一截芦管',   icon: '⚏', shape: 'pipe',    spot: 'pondEdge' },
    { id: 'fan',       name: '半把蒲扇',   icon: '❋', shape: 'fan',     spot: 'pondDeck' },
    { id: 'compass',   name: '黄铜指北针', icon: '✦', shape: 'compass', spot: 'trailRock' },
    { id: 'tally',     name: '桥栏的刻痕', icon: '‖', shape: 'tally',   spot: 'bridgeRail' },
    { id: 'basket',    name: '竹编鱼篓',   icon: '⊔', shape: 'basket',  spot: 'bridgeFoot' },
    { id: 'whetstone', name: '刻字的石片', icon: '▢', shape: 'stone',   spot: 'riverBend' }
  ],

  /* -------------------- 秋 · 雁过 -------------------- */
  autumn: [
    { id: 'watch',     name: '停摆的怀表',   icon: '◷', shape: 'watch',   spot: 'forestFloor' },
    { id: 'glove',     name: '一只旧手套',   icon: '☚', shape: 'glove',   spot: 'deepWood' },
    { id: 'stack',     name: '一叠写废的信纸', icon: '▭', shape: 'stack', spot: 'mushroomLog' },
    { id: 'whistle',   name: '木哨',         icon: '♪', shape: 'whistle', spot: 'stumpSide' },
    { id: 'cage',      name: '空鸟笼',       icon: '⊠', shape: 'cage',    spot: 'deerLawn' },
    { id: 'flatstone', name: '磨平的石片',   icon: '▦', shape: 'stone',   spot: 'fernPatch' },
    { id: 'coin',      name: '一枚铜钱',     icon: '◎', shape: 'coin',    spot: 'signBase' }
  ],

  /* -------------------- 冬 · 归雪 -------------------- */
  winter: [
    { id: 'globe',      name: '冻住的玻璃球', icon: '◐', shape: 'globe',   spot: 'wellRim' },
    { id: 'pin',        name: '铜别针',       icon: '⊢', shape: 'pin',     spot: 'wellBack' },
    { id: 'scarf',      name: '织了一半的围巾', icon: '≈', shape: 'cloth', spot: 'swingSeat' },
    { id: 'palette',    name: '铝制颜料碟',   icon: '◔', shape: 'palette', spot: 'swingSide' },
    { id: 'woodbird',   name: '木刻小鸟',     icon: '➤', shape: 'woodbird', spot: 'pathBend' },
    { id: 'lampshade',  name: '旧灯罩',       icon: '⌾', shape: 'lamp',    spot: 'rockSide' },
    { id: 'lastletter', name: '最后一封信',   icon: '✉', shape: 'letter',  spot: 'fencePost' }
  ]
};

/* ============================================================
   四季故事：每季一条线索链 + 七段文案 + 七条痕迹旁注 + 结局
   ------------------------------------------------------------
   ⚠️ order 是**这一季的寻找顺序**，unlock 由代码按 order 自动推导。
   ⚠️ 每段 text 的**末句必须点名下一件的 placeName**，否则链会断。
   ⚠️ 文案写"看到什么/摸到什么/天气怎样"，而不是抽象抒情。
   ============================================================ */
FC.MYSTERY_SEASONS = {

  /* -------------------- 春 · 等信 -------------------- */
  spring: {
    label: '春',
    sub: '等信',
    prologue: '林子里还留着上一场雪的湿气。这是第一年，他还相信她会来。',
    accent: '#ffd9e6',
    order: ['letter', 'lantern', 'kettle', 'inkstone', 'seedbag', 'rosetag', 'redcord'],
    notes: {
      letter:   '信封折角处有一道压得很深的指甲印。',
      lantern:  '灯罩缺口正对着门，像是常年挂在同一个位置。',
      kettle:   '壶把上缠着一圈旧布条，防烫。',
      inkstone: '砚池底部被磨得发亮，中间凹下去一小片。',
      seedbag:  '纸包一角印着半枚模糊的指印。',
      rosetag:  '木牌背面有一行被晒白的铅笔字。',
      redcord:  '绳头被火烧过一下，结了个很紧的结。'
    },
    texts: {
      letter:
        '门廊台阶的第二级上，青苔刚返绿，一封折了角的信压在檐石下。' +
        '纸边被一冬的雪水泡皱过又晒平，摸上去发涩。抬头是「见字如面」，' +
        '落款处空着，墨迹停在半句「我在这里很好，只是——」。\n\n' +
        '有一缕柳絮落在信封上，像是替谁回了话。翻到最后一页，' +
        '角落补了一行很小的字：\n「窗台上那盏灯，昨晚没点着——我还留着它，就在西窗下。」',
      lantern:
        '西窗下摆着一盏旧马灯，玻璃罩磕出一个缺口，铁皮上有一层薄锈。' +
        '拎起它，煤油味淡得几乎闻不到了。灯芯剪得很整齐，' +
        '说明有人一直在照料它，哪怕没点。\n\n' +
        '灯座底下刻着一行小字：\n「壶我挂在小屋东墙根了。等雨停，就烧水等她。」',
      kettle:
        '小屋东墙根的墙上钉着一枚木钉，铜壶就挂在上面。' +
        '壶身熏得发黑，壶底有一圈常年是热的痕迹。' +
        '壶嘴朝着南边的窗——正对着那条进林子的小路。\n\n' +
        '壶身上有一道很清楚的划痕，划出一行字：\n' +
        '「砚台我搁在门廊西侧了。她写信爱用浓墨，我多磨了半池。」',
      inkstone:
        '门廊西侧的矮凳上放着那方砚台。晨露在里面存了浅浅一层，' +
        '墨已经化开，颜色淡得像是被水冲过很多遍。\n\n' +
        '砚池中间被磨穿了，凹陷下去一小片，摸上去很滑。' +
        '磨出这个坑，不是一年两年的事。\n\n' +
        '砚台背面刻着：\n「花籽我收在后檐下了。原先打算种满那片花海，等春天。」',
      seedbag:
        '绕到小屋后檐，土是松的，还带着潮气。墙根埋着一只油纸包，' +
        '外面用铅笔写着「明年春」。\n\n' +
        '纸包很轻，摇了摇，里面沙沙响。埋得不深，' +
        '像是随时准备再挖出来重种。\n\n' +
        '纸包背面另有一行快要褪尽的淡痕：\n「花牌还立在花海里。等第一场春雨，就该翻土了——就在玫瑰花海中央。」',
      rosetag:
        '玫瑰花海刚冒出新芽，土是松的，海子中央立着一块木花牌。' +
        '牌面被雨打出毛刺，铅笔字迹还在：第一年他替每一株都写了名字。\n\n' +
        '牌下的土被反复翻过，松得能一把抓起来。\n\n' +
        '木牌边角刻着一行小字：\n「绳子在花架旁，去年捆枝用的那一截，还没扔。」',
      redcord:
        '花架的木格上系着半截红绳，风一吹就轻轻晃。绳头被火烧过一下，' +
        '结得很紧，像是怕它松。\n\n' +
        '红绳下面压着一枝去年没剪的枯枝，枝条上还挂着干透的花萼。' +
        '第一年的春天，他没有舍得把它剪掉。'
    },
    ending: {
      headline: '第一年的春天',
      text: '他把信留在门口，把灯留在窗下，把壶挂在墙根——' +
            '像是替自己保管一个还没结束的春天。\n\n' +
            '这一年的他，还相信她会来。信没写完，是因为他觉得' +
            '总有下一封；花籽提前备好，是因为他打算种满那片花海。\n\n' +
            '小屋门口的灯整夜亮着。壶里温着水，砚台里存着化开的墨。'
    }
  },

  /* -------------------- 夏 · 骤雨 -------------------- */
  summer: {
    label: '夏',
    sub: '骤雨',
    prologue: '暑气最盛的时节。这是第二年，他开始数日子了。',
    accent: '#ffe6a8',
    order: ['jar', 'reedpipe', 'fan', 'compass', 'tally', 'basket', 'whetstone'],
    notes: {
      jar:       '罐口一圈被水浸得发白，常年提着它往返河边。',
      reedpipe:  '芦管吹口有一道压痕，是常咬的地方。',
      fan:       '扇骨断了两根，剩下的被摸得发亮。',
      compass:   '玻璃盖上全是划痕，指针却擦得很干净。',
      tally:     '其中一道比别的都深，像是刻的时候使了力。',
      basket:    '篓口卡着一小片鱼鳞，晒干了。',
      whetstone: '字口里没有一粒沙，被人洗过。'
    },
    texts: {
      jar:
        '河边浅滩的湿沙里卧着一只粗瓷水罐，暑气把它烘得温热。' +
        '罐口一圈被水浸得发白，罐身有一道裂，用铁箍箍着。\n\n' +
        '他没有走远，只是弯腰就能舀到水——这罐子，' +
        '大概是这一年里他用得最多的东西。\n\n' +
        '罐底刻着一行歪字：\n「池塘岸边那根芦管，是我削来给她吹的。她还不知道怎么吹。」',
      reedpipe:
        '池塘岸边的草丛里横着一截芦管，削得很整齐，一端有咬过的压痕。' +
        '管口对着水面，风一过就发出很轻的一声呜。\n\n' +
        '管壁上刻着七个很短的道，数一数，是七天。\n\n' +
        '管尾用指甲划着一行字：\n「蒲扇我落在池塘栈台上了。她怕热，我总想着她哪天来。」',
      fan:
        '池塘栈台尽头横躺着半把蒲扇，扇骨断了两根，剩下的被摸得发亮。' +
        '扇面画着一小片水纹，墨被汗浸开过。\n\n' +
        '栈台的木板上有一圈干掉的睡莲花印——有人曾经在这里摆过一束花。\n\n' +
        '扇柄上用刀刻着：\n「指北针我丢在小径旁石堆上了。那天想抄近路，没找回来。」',
      compass:
        '小径旁的石堆缝里卡着一枚黄铜指北针，玻璃盖上全是划痕，' +
        '指针却擦得很干净，还牢牢指着北。\n\n' +
        '针盒边缘被捏得发亮。指针不晃，说明他每次看，' +
        '都是朝着同一个方向。\n\n' +
        '盒盖内侧刻着一行：\n「拱桥栏杆上的横线，我数到第二百道了。」',
      tally:
        '拱桥栏杆的内侧排着一列短短的横线，数一数，正在第二百道收住。' +
        '桥下的河水正涨，浑黄的水撞在桥墩上，响得比平时闷。\n\n' +
        '每一道都被摸得发亮——那是每天一遍的手势。\n\n' +
        '第二百道旁边有人用指甲补了三个字，刻得很急：\n「桥头见。」',
      basket:
        '桥头近侧的岸坡上搁着一只竹编鱼篓，篓口卡着一小片鱼鳞，' +
        '晒干了，在太阳底下发亮。\n\n' +
        '篓子是空的。他编它，大概不是为了鱼。\n\n' +
        '篓身上用炭笔写着：\n「刻字的石片被水冲到河湾了，我隔几天就去洗一遍。」',
      whetstone:
        '河湾的浅滩被晒得发白，只有那块刻字的石片是湿的——' +
        '有人刚刚把它洗过一遍，水痕还没干。\n\n' +
        '三个歪斜的字「勿相忘」，是用刀尖一点点凿出来的，字口被水磨得发亮。\n\n' +
        '第二年的夏天，河水还没有把它冲走。'
    },
    ending: {
      headline: '第二年的夏天',
      text: '他熬过了第一个没有她的盛夏。水天天提，桥栏天天刻，' +
            '石头隔几天就洗一遍——他把等待过成了一种日课。\n\n' +
            '水罐放在河边，扇子落在栈台，芦管削好了没人吹。' +
            '这些物件都不值钱，可它们全是"她来了就能用上"的东西。\n\n' +
            '这一年的他还没有放弃，只是开始记日子了。'
    }
  },

  /* -------------------- 秋 · 雁过 -------------------- */
  autumn: {
    label: '秋',
    sub: '雁过',
    prologue: '叶子开始往回落的季节——但没有一片是往回落的。第三年。',
    accent: '#ffb173',
    order: ['watch', 'glove', 'stack', 'whistle', 'cage', 'flatstone', 'coin'],
    notes: {
      watch:     '表镜上裂了一条细缝，是被石头磕的。',
      glove:     '左手的那只，掌心磨出一个洞。',
      stack:     '最上面一张只写了两个字，就停住了。',
      whistle:   '吹口被温得发亮，是常含着的。',
      cage:      '笼门的搭扣是从里面拨开的。',
      flatstone: '新刻的笔画比原来深，像是刻的人手稳了。',
      coin:      '方孔边缘被磨圆了，穿过多年的绳。'
    },
    texts: {
      watch:
        '林间空地上落满黄叶，踩上去簌簌响。一只黄铜怀表搁在一块平石上，' +
        '表壳被秋雨养出一层薄绿，指针停在三点十七分，' +
        '表盖内侧刻着「留在此刻」。\n\n' +
        '表链断了一截，断口很齐，像是被谁一把扯断的。\n\n' +
        '表盘背面用指甲刻着一行：\n「手套我丢在密林深处了，那只磨破了的，她戴过。」',
      glove:
        '密林深处的地面比别处暗，落叶积得更厚。一只旧手套埋在叶下，' +
        '只露出半截手指，左手的那只，掌心磨出一个洞。\n\n' +
        '手套是细毛线的，比他的手小了一圈。\n\n' +
        '手背上用线缝了一个字，线头已经起毛：\n「写废的信纸我都收在倒木旁了。写坏的，我一张都没舍得烧。」',
      stack:
        '倒木的树皮上搁着一叠信纸，被雨泡过又晒干，页边卷起。' +
        '最上面一张只写了两个字，就停住了，笔尖在纸上顿出一个墨点。\n\n' +
        '纸叠得很齐，少说也有几十张。被石头压着，' +
        '说明他是打算再回来的。\n\n' +
        '最底下那张写着：\n「木哨我落在老树桩上了。她说过，听见哨声就知道我在。」',
      whistle:
        '老树桩的裂纹里插着一只小木哨，吹口被温得发亮，' +
        '是常含着的。木头是榉木，削得很光，边角没有一处毛刺。\n\n' +
        '哨声很低，像鸟叫。他大概在这片林子里吹过很多次，' +
        '每次都没有人回应。\n\n' +
        '哨身上刻着一行：\n「鸟笼我挂在西林草甸上了。笼子空了，我一直没敢摘下来。」',
      cage:
        '西林草甸的矮枝上挂着一只竹编鸟笼，笼门是开着的，' +
        '搭扣从里面被拨开了。笼底铺着一层干草，草里没有羽毛。\n\n' +
        '他不养鸟。空笼子挂了这么久，' +
        '大概只是想让某样东西守在草甸上。\n\n' +
        '笼架下系着一小片木牌：\n「磨平的那块石片在蕨类丛里，我把它翻到最上面了。」',
      flatstone:
        '蕨类丛的枝叶被压平了一块，正中央摆着那片磨平的石片。' +
        '原来是「勿相忘」三个字，现在旁边又添了新刻的笔画，' +
        '刻得比原来深，像是刻的人手稳了。\n\n' +
        '石片被翻到最上面，四面朝外，谁都一眼看得见。\n\n' +
        '石片背面刻着：\n「铜钱我压在指路木牌下面了。就一枚，够她坐一趟车回来。」',
      coin:
        '指路木牌下面压着一枚铜钱，方孔边缘被磨圆了，' +
        '穿过多年的绳，钱面上「嘉庆通宝」四个字还看得清。\n\n' +
        '木牌上原本写着进林子的小路，不知什么时候，' +
        '有人用刀在下面补了一行小字：\n「去小屋里坐坐。」\n\n' +
        '第三年的秋天，他把这枚钱留在路边，' +
        '像是给还没来的人备好了路费。'
    },
    ending: {
      headline: '第三年的秋天',
      text: '他开始把她留下过的一切都收好：把信纸叠齐，把石头翻到明处，' +
            '把笼子留着，把钱压在路口。\n\n' +
            '这一年的他终于明白，他整理的其实是一个不会再来的日子。' +
            '把东西一件件摆到显眼的地方，是在替自己做一个了结。\n\n' +
            '秋天是一年里最像告别的季节：叶子落下来，但没有一片是往回落的。'
    }
  },

  /* -------------------- 冬 · 归雪 -------------------- */
  winter: {
    label: '冬',
    sub: '归雪',
    prologue: '最后一场雪。他决定不再等了——把三年留下的东西都留在这儿。',
    accent: '#cfe2ff',
    order: ['globe', 'pin', 'scarf', 'palette', 'woodbird', 'lampshade', 'lastletter'],
    notes: {
      globe:      '里面的水冻住了，雪花不会再飘。',
      pin:        '针尖钝了，别在最厚的布上也扎不进去。',
      scarf:      '织到一半就停了，毛线头还留着。',
      palette:    '每个格里的颜料都干成了硬块。',
      woodbird:   '翅膀还没削完，只有一边能张开。',
      lampshade:  '灯罩里面被熏黑了一圈。',
      lastletter: '信封没封口，信纸比前几封都薄。'
    },
    texts: {
      globe:
        '第一场雪落在井台上，井沿旁搁着个玻璃球，里面的水冻住了，' +
        '雪花不会再飘，也不再沉下去。\n\n' +
        '球底座的木头上刻着日期，是三年里最早的那一天。' +
        '他一直留着，说明那是他愿意记住的一天。\n\n' +
        '底座侧面刻着一行小字：\n「井后石堆下面，别着一样东西。」',
      pin:
        '井后的石堆被雪盖了一层，石块缝里别着一枚铜别针，' +
        '针尖钝了，别在最厚的布上也扎不进去。\n\n' +
        '别针的头上缠着一小段毛线，和别的东西能对上。\n\n' +
        '别针下面压着一张纸条，墨色很新：\n「围巾挂在林间秋千上了。只织了一半，我不会收针。」',
      scarf:
        '秋千的两根吊绳上挂着雪，坐板被雪托着，一动不动。' +
        '坐板上搭着一条没织完的围巾，只织了一半，毛线头还留着。\n\n' +
        '线是浅灰的，粗的那一种，摸上去有点扎手。\n\n' +
        '围巾的边角别着一张纸条：\n「颜料碟我留在秋千侧边了。她的画，我一幅都没带来。」',
      palette:
        '秋千侧边的草垛里扣着一只铝制颜料碟，每个格里的颜料都干成了硬块，' +
        '红的、赭的、还有一个洗过的空格。\n\n' +
        '碟子上没有笔。他把笔收到别处去了，' +
        '只留下这一碟干掉的颜色。\n\n' +
        '碟背面用刀刻着：\n「木刻小鸟我掉在小径拐弯那儿了，找过一个夏天也没找齐。」',
      woodbird:
        '小径拐弯的落叶底下翻出一只木刻小鸟，翅膀还没削完，' +
        '只有一边能张开。刀痕很新，是这一年冬天才刻的。\n\n' +
        '小鸟的眼睛点了一半。他大概刻到这里就停了。\n\n' +
        '鸟腹上用刀尖写着：\n「旧灯罩在路边岩上，磕碎了半边，我把它扶正了。」',
      lampshade:
        '路边那块大石头上摆着一只旧灯罩，磕碎了半边，' +
        '里面被熏黑了一圈。雪落进去，积在碎口上像一小片墨。\n\n' +
        '他把碎掉的那半边也拾回来，靠着摆好——' +
        '哪怕它再也没法用了。\n\n' +
        '灯罩上用炭笔写了一行：\n「最后一封信，我压在木栅栏下面了。这封我没打算寄。」',
      lastletter:
        '木栅栏下压着一封信，雪把栅栏填平了，只露出信封的一角。' +
        '信封没封口，信纸比前几封都薄，寒气把它护得很好。\n\n' +
        '这一封不是写给她的。抬头空着，' +
        '正文只有一句，笔迹很稳：\n「我在这里住了三年。这里很好。」\n\n' +
        '这是冬天的最后一件。他把林子收拾干净，转身走进了雪里。'
    },
    ending: {
      headline: '第一千零九十六天',
      text: '他等的人始终没有来。第一年他写没寄出的信，' +
            '第二年他每天在桥栏上刻一道，第三年他把围巾、颜料和玻璃球都留了下来——' +
            '留下一整套「我等过你」的证据。\n\n' +
            '最后一场雪里，他把灯罩扶正、把石片翻到明处、把最后一封信压在栅栏下，' +
            '然后走进雪里，没有再回头。\n\n' +
            '小屋门口的灯还亮着，井绳垂到一半。像是他只是出门散步，' +
            '把这一整座林子，连同三年，都托付给后来的人。'
    }
  }
};

/* 兼容旧引用 */
FC.MYSTERIES = FC.MYSTERY_RELICS.spring;
FC.MYSTERY_ARK = FC.MYSTERY_RELICS.spring;
FC.MYSTERY_ENDING = { headline: '第一千零九十六天', title: '第一千零九十六天', text: '' };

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
  this.seasonDef = FC.MYSTERY_SEASONS.summer;
  this.relics = [];            // 本季的七件信物（定义）
  this.found = {};             // id → true
  this.count = 0;
  this.total = 7;
  this.time = 0;
  this.nearId = null;
  this.leadId = null;
  this.leadDef = null;
  this.revealed = {};

  this.items = [];
  this.byId = {};
  this.rebuild();              // 建本季的信物
  this.applySeason('summer');
};

/* ============================================================
   落点换算：从 FC.MYSTERY_SPOTS 的 x/z 推出世界坐标
   ⚠️ y 全部由地形高度或地标自身高度算出，绝不硬编码，
      否则季节一换、落点一动就浮空/陷地。
   ============================================================ */
FC.Mystery.prototype.spotPos = function (spotKey) {
  const three = FC.THREE;
  const P = FC.MYSTERY_SPOTS[spotKey];
  if (!P) return new three.Vector3(0, 0, 0);
  const T = this.terrain, R = FC.RIVER;
  let x = P.x, z = P.z, y = 0;

  if (P.bridge) {
    const B = T.bridgeInfo;
    x = B.x + B.span * 0.42;
    z = B.z - B.deckW * 0.34;
    y = B.deckY + 0.52;
  } else if (P.bridgeFoot) {
    const B = T.bridgeInfo;
    x = B.x - B.span * 0.60;
    z = B.z + 3.0;
    y = FC.terrainHeight(x, z) + 0.04;
  } else if (P.river) {
    x = R.riverX(z) - (R.halfW + 0.9);
    y = FC.terrainHeight(x, z) + 0.04;
  } else if (P.dock) {
    const D = T.dockInfo;
    y = D.deckY + 0.10;
  } else if (P.well) {
    const W = T.wellInfo;
    x = W.x + 1.30; z = W.z + 0.30;
    y = W.y + 0.06;
  } else if (P.sign) {
    const S = T.signInfo;
    x = S.x - 0.06; z = S.z + 0.55;
    y = S.y + 0.04;
  } else {
    y = FC.terrainHeight(x, z) + 0.04;
  }
  return new three.Vector3(x, y, z);
};

/* ============================================================
   造型库：低多边形小物件。每个信物一个造型，四季尽量不重样。
   ⚠️ 材质**不走 FC.mat 缓存**：缓存会让不同季节的信物共用同一个材质，
      注入季节染色后会互相污染（秋千花藤那次踩过这个坑）。
   ============================================================ */
function mkMat(hex, o) {
  const three = FC.THREE;
  o = o || {};
  const m = new three.MeshStandardMaterial({
    color: new three.Color(hex),
    roughness: o.rough === undefined ? 0.85 : o.rough,
    metalness: o.metal === undefined ? 0 : o.metal,
    flatShading: true
  });
  return m;
}

FC.Mystery.prototype.buildRelicShape = function (shape, idx) {
  const three = FC.THREE;
  const g = new three.Group();
  const WOOD = ['#c8a86a', '#b8925c', '#a8834f', '#b0985e', '#c0a070'][idx % 5];
  const DARK = '#6a5236';
  const BRASS = '#c9a227';
  const CLOTH = '#cfc0a4';

  const add = (mesh, x, y, z, ry, rx, rz) => {
    mesh.position.set(x || 0, y || 0, z || 0);
    if (ry) mesh.rotation.y = ry;
    if (rx) mesh.rotation.x = rx;
    if (rz) mesh.rotation.z = rz;
    mesh.castShadow = true; mesh.receiveShadow = true;
    g.add(mesh);
    return mesh;
  };

  switch (shape) {
    case 'letter': {
      const env = new three.Mesh(new three.BoxGeometry(0.26, 0.032, 0.18), mkMat(WOOD, { rough: .85 }));
      env.rotation.y = 0.42; add(env, 0, 0, 0);
      // 信纸边露出一角
      const pap = new three.Mesh(new three.BoxGeometry(0.20, 0.012, 0.13), mkMat('#efe4cc', { rough: .95 }));
      pap.rotation.y = 0.42 + 0.1; add(pap, 0.01, 0.020, 0.005);
      break;
    }
    case 'watch': {
      const b = new three.Mesh(new three.CylinderGeometry(0.075, 0.075, 0.028, 14), mkMat(BRASS, { rough: .38, metal: .78 }));
      b.rotation.x = Math.PI / 2; b.rotation.z = 0.5; add(b, 0, 0, 0);
      const ring = new three.Mesh(new three.TorusGeometry(0.026, 0.008, 5, 12), mkMat(BRASS, { rough: .4, metal: .8 }));
      ring.rotation.x = Math.PI / 2; add(ring, 0, 0.014, -0.10);
      // 断掉的一小段表链
      add(new three.Mesh(FC.blob(0.030, 1, 0.28), mkMat(BRASS, { rough: .45, metal: .7 })), -0.07, 0.004, -0.13, 0, 0, -0.6);
      break;
    }
    case 'cord': {
      const c = new three.Mesh(new three.TorusGeometry(0.105, 0.020, 5, 12, Math.PI * 1.3), mkMat('#a63b32', { rough: .8 }));
      c.rotation.set(Math.PI / 2, 0.32, 0); add(c, 0, 0.02, 0);
      const c2 = new three.Mesh(new three.TorusGeometry(0.070, 0.018, 5, 10, Math.PI * 0.8), mkMat('#8f3229', { rough: .82 }));
      c2.rotation.set(Math.PI / 2, -0.5, 0); add(c2, 0.09, 0.018, 0.06);
      break;
    }
    case 'stone': {
      const s = new three.Mesh(FC.blob(0.19, 1, 0.28), mkMat('#8d8878', { rough: .95 }));
      s.scale.set(1, 0.70, 1); add(s, 0, 0, 0);
      // 刻痕：浅浅一道亮线
      const cut = new three.Mesh(new three.BoxGeometry(0.15, 0.006, 0.012), mkMat('#d8d2c2', { rough: .8 }));
      add(cut, 0, 0.098, 0.02, 0.3);
      break;
    }
    case 'tally': {
      const w = new three.Mesh(new three.BoxGeometry(0.34, 0.10, 0.034), mkMat(DARK, { rough: .9 }));
      w.rotation.y = -0.35; add(w, 0, 0, 0);
      // 四道刻痕
      for (let i = 0; i < 4; i++) {
        const t = new three.Mesh(new three.BoxGeometry(0.010, 0.070, 0.010), mkMat('#e2d6b8', { rough: .85 }));
        add(t, -0.105 + i * 0.030, 0.002, 0.019, -0.35);
      }
      break;
    }
    case 'kettle': {
      const b = new three.Mesh(new three.SphereGeometry(0.155, 10, 8), mkMat('#5c4a34', { rough: .55, metal: .55 }));
      b.scale.set(1, 0.86, 1); add(b, 0, 0.02, 0);
      const sp = new three.Mesh(new three.CylinderGeometry(0.032, 0.052, 0.20, 6), mkMat('#5c4a34', { rough: .55, metal: .55 }));
      sp.rotation.z = -0.9; add(sp, 0.175, 0.075, 0);
      const hd = new three.Mesh(new three.TorusGeometry(0.075, 0.016, 5, 12, Math.PI), mkMat('#6b5840', { rough: .6, metal: .5 }));
      hd.rotation.z = Math.PI * 0.5; add(hd, -0.16, 0.06, 0);
      break;
    }
    case 'pouch': {
      const p = new three.Mesh(FC.blob(0.135, 1, 0.22), mkMat('#c8b078', { rough: .95 }));
      p.scale.set(1, 0.88, 0.78); add(p, 0, 0, 0);
      // 捆口麻绳
      const t = new three.Mesh(new three.TorusGeometry(0.062, 0.012, 4, 10), mkMat('#8a7a5c', { rough: .95 }));
      t.rotation.x = Math.PI / 2; add(t, 0, 0.10, 0);
      break;
    }
    case 'lamp': {
      // 立式提灯：底座 + 玻璃罩 + 提环
      add(new three.Mesh(new three.CylinderGeometry(0.085, 0.10, 0.045, 10), mkMat('#4b463f', { rough: .6, metal: .45 })), 0, 0, 0);
      const gl = new three.Mesh(new three.CylinderGeometry(0.062, 0.072, 0.16, 10), mkMat('#d8c9a0', { rough: .25, metal: 0 }));
      gl.material.transparent = true; gl.material.opacity = 0.55;
      add(gl, 0, 0.11, 0);
      add(new three.Mesh(new three.CylinderGeometry(0.070, 0.055, 0.035, 10), mkMat('#4b463f', { rough: .6, metal: .45 })), 0, 0.205, 0);
      const hd = new three.Mesh(new three.TorusGeometry(0.055, 0.010, 4, 12, Math.PI), mkMat('#4b463f', { rough: .6, metal: .45 }));
      hd.rotation.z = Math.PI * 0.5; add(hd, 0, 0.225, 0);
      break;
    }
    case 'jar': {
      const b = new three.Mesh(new three.CylinderGeometry(0.105, 0.085, 0.24, 12), mkMat('#a8a192', { rough: .82 }));
      add(b, 0, 0.10, 0);
      const neck = new three.Mesh(new three.CylinderGeometry(0.062, 0.088, 0.055, 12), mkMat('#968f81', { rough: .82 }));
      add(neck, 0, 0.245, 0);
      const hoop = new three.Mesh(new three.TorusGeometry(0.098, 0.011, 4, 14), mkMat('#5a5348', { rough: .5, metal: .6 }));
      hoop.rotation.x = Math.PI / 2; add(hoop, 0, 0.115, 0);
      break;
    }
    case 'pipe': {
      const p = new three.Mesh(new three.CylinderGeometry(0.020, 0.024, 0.30, 6), mkMat('#b6b06a', { rough: .9 }));
      add(p, 0, 0.09, 0, 0.4, 0, Math.PI / 2);
      const p2 = new three.Mesh(new three.CylinderGeometry(0.018, 0.020, 0.16, 6), mkMat('#a8a260', { rough: .9 }));
      add(p2, 0.13, 0.05, 0.06, 0.9, 0, Math.PI / 2);
      break;
    }
    case 'fan': {
      const f = new three.Mesh(new three.CircleGeometry(0.20, 12, 0, Math.PI * 0.62), mkMat('#d8c9a4', { rough: .95 }));
      f.material.side = three.DoubleSide;
      f.rotation.set(-Math.PI / 2 + 0.5, 0, -0.5); add(f, 0, 0.06, 0);
      for (let i = 0; i < 4; i++) {
        const s = new three.Mesh(new three.BoxGeometry(0.010, 0.006, 0.19), mkMat('#8a7a58', { rough: .85 }));
        add(s, -0.06 + i * 0.042, 0.02, 0.02, 0, 0, -0.5 + i * 0.30);
      }
      break;
    }
    case 'compass': {
      add(new three.Mesh(new three.CylinderGeometry(0.078, 0.078, 0.030, 14), mkMat(BRASS, { rough: .38, metal: .8 })), 0, 0, 0);
      const face = new three.Mesh(new three.CylinderGeometry(0.062, 0.062, 0.034, 14), mkMat('#efe6d0', { rough: .6 }));
      add(face, 0, 0.004, 0);
      const nd = new three.Mesh(new three.BoxGeometry(0.012, 0.010, 0.086), mkMat('#b23a2e', { rough: .6 }));
      add(nd, 0, 0.024, 0.008, 0.5);
      break;
    }
    case 'basket': {
      const b = new three.Mesh(new three.CylinderGeometry(0.115, 0.085, 0.20, 10, 1, true), mkMat('#b09468', { rough: .95 }));
      b.material.side = three.DoubleSide; add(b, 0, 0.10, 0);
      add(new three.Mesh(new three.CylinderGeometry(0.085, 0.085, 0.020, 10), mkMat('#9a8058', { rough: .95 })), 0, 0.005, 0);
      // 笼口收边
      const rim = new three.Mesh(new three.TorusGeometry(0.113, 0.011, 4, 14), mkMat('#8a7450', { rough: .95 }));
      rim.rotation.x = Math.PI / 2; add(rim, 0, 0.20, 0);
      break;
    }
    case 'stack': {
      // 一叠信纸：几层薄片，页边不齐
      for (let i = 0; i < 5; i++) {
        const s = new three.Mesh(new three.BoxGeometry(0.24, 0.016, 0.17), mkMat(i === 0 ? '#f0e8d4' : '#e2d8c0', { rough: .96 }));
        add(s, (i % 2 ? 0.012 : -0.010), i * 0.016, (i % 3 ? -0.008 : 0.009), 0.10 * i);
      }
      break;
    }
    case 'whistle': {
      const w = new three.Mesh(new three.BoxGeometry(0.085, 0.052, 0.042), mkMat('#a8834f', { rough: .9 }));
      w.rotation.y = 0.5; add(w, 0, 0.02, 0);
      const m = new three.Mesh(new three.BoxGeometry(0.055, 0.026, 0.030), mkMat('#8d6c3e', { rough: .9 }));
      m.rotation.y = 0.5; add(m, 0.055, 0.014, 0.03);
      break;
    }
    case 'cage': {
      const g2 = new three.Group();
      const base = new three.Mesh(new three.CylinderGeometry(0.145, 0.145, 0.020, 12), mkMat('#9a8058', { rough: .95 }));
      g2.add(base);
      const top = new three.Mesh(new three.CylinderGeometry(0.100, 0.145, 0.020, 12), mkMat('#9a8058', { rough: .95 }));
      top.position.y = 0.26; g2.add(top);
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.28;
        const bar = new three.Mesh(new three.CylinderGeometry(0.007, 0.007, 0.26, 4), mkMat('#b09468', { rough: .95 }));
        bar.position.set(Math.cos(a) * 0.132, 0.135, Math.sin(a) * 0.132);
        g2.add(bar);
      }
      const hd = new three.Mesh(new three.TorusGeometry(0.055, 0.010, 4, 12, Math.PI), mkMat('#8a7450', { rough: .9 }));
      hd.rotation.z = Math.PI * 0.5; hd.position.y = 0.30; g2.add(hd);
      g2.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.add(g2);
      break;
    }
    case 'glove': {
      add(new three.Mesh(new three.BoxGeometry(0.12, 0.032, 0.20), mkMat(CLOTH, { rough: .98 })), 0, 0.016, 0, -0.5);
      for (let i = 0; i < 4; i++) {
        const f = new three.Mesh(new three.BoxGeometry(0.026, 0.026, 0.085), mkMat('#c4b598', { rough: .98 }));
        add(f, -0.030 + i * 0.022, 0.016, 0.135, -0.5);
      }
      const th = new three.Mesh(new three.BoxGeometry(0.026, 0.026, 0.070), mkMat('#c4b598', { rough: .98 }));
      add(th, 0.055, 0.016, 0.055, 0.6);
      break;
    }
    case 'coin': {
      const c = new three.Mesh(new three.CylinderGeometry(0.062, 0.062, 0.012, 16), mkMat('#b08f4a', { rough: .45, metal: .7 }));
      add(c, 0, 0, 0);
      const hole = new three.Mesh(new three.BoxGeometry(0.024, 0.020, 0.024), mkMat('#3a3120', { rough: .9 }));
      add(hole, 0, 0.001, 0);
      break;
    }
    case 'globe': {
      const sph = new three.Mesh(new three.SphereGeometry(0.115, 12, 10), mkMat('#bcd6e8', { rough: .18 }));
      sph.material.transparent = true; sph.material.opacity = 0.72;
      add(sph, 0, 0.135, 0);
      add(new three.Mesh(new three.CylinderGeometry(0.050, 0.062, 0.040, 10), mkMat('#6b5840', { rough: .7 })), 0, 0.020, 0);
      break;
    }
    case 'pin': {
      const ring = new three.Mesh(new three.TorusGeometry(0.028, 0.008, 5, 12), mkMat(BRASS, { rough: .45, metal: .75 }));
      add(ring, 0, 0.022, 0, 0, Math.PI / 2, 0);
      const bar = new three.Mesh(new three.CylinderGeometry(0.006, 0.005, 0.155, 5), mkMat('#c0c0b8', { rough: .35, metal: .85 }));
      add(bar, 0, 0.012, 0.078, 0, Math.PI / 2, 0);
      break;
    }
    case 'cloth': {
      // 搭着的半条围巾：两三段起伏
      for (let i = 0; i < 3; i++) {
        const s = new three.Mesh(new three.BoxGeometry(0.30, 0.026, 0.085), mkMat('#b9b5ac', { rough: .98 }));
        add(s, -0.05 + i * 0.10, 0.016 + i * 0.005, i * 0.02, 0.18 * i, 0, 0.05 * i);
      }
      break;
    }
    case 'palette': {
      const p = new three.Mesh(new three.CircleGeometry(0.145, 12), mkMat('#cfd2d4', { rough: .55, metal: .3 }));
      p.rotation.x = -Math.PI / 2; add(p, 0, 0.014, 0);
      const COLS = ['#b23a2e', '#b06a2c', '#8a6a2c', '#3a5a4a'];
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * 6.28 + 0.4;
        const d = new three.Mesh(new three.CylinderGeometry(0.030, 0.030, 0.014, 8), mkMat(COLS[i], { rough: .95 }));
        add(d, Math.cos(a) * 0.078, 0.026, Math.sin(a) * 0.078);
      }
      break;
    }
    case 'woodbird': {
      add(new three.Mesh(FC.blob(0.10, 1, 0.17), mkMat('#b8925c', { rough: .92 })), 0, 0.05, 0, 0.3);
      add(new three.Mesh(FC.blob(0.065, 1, 0.075), mkMat('#c8a86a', { rough: .92 })), 0.03, 0.115, 0.06, 0.3);
      // 只削好一边的翅膀
      const w = new three.Mesh(new three.BoxGeometry(0.115, 0.014, 0.055), mkMat('#a8834f', { rough: .92 }));
      add(w, 0.07, 0.075, -0.01, 0.3, 0, -0.35);
      const beak = new three.Mesh(new three.ConeGeometry(0.018, 0.045, 4), mkMat('#8a6a2c', { rough: .9 }));
      beak.rotation.z = -Math.PI / 2; add(beak, 0.10, 0.115, 0.075);
      break;
    }
    default: {
      const b = new three.Mesh(new three.BoxGeometry(0.14, 0.19, 0.11), mkMat(WOOD, { rough: .88 }));
      b.rotation.y = 0.3; add(b, 0, 0.05, 0);
    }
  }
  return g;
};

/* ============================================================
   建信物：清空重建（换季时调用 —— 位置/造型/数量全换）
   ============================================================ */
FC.Mystery.prototype.rebuild = function () {
  const three = FC.THREE;
  // 清空旧的一组
  while (this.group.children.length) {
    const c = this.group.children.pop();
    this.group.remove(c);
    c.traverse && c.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) {
        if (Array.isArray(o.material)) o.material.forEach(m => m.dispose());
        else o.material.dispose();
      }
    });
  }
  this.items = [];
  this.byId = {};

  const list = this.relics;
  this.total = list.length;

  list.forEach((def, idx) => {
    const p = this.spotPos(def.spot);
    const g = new three.Group();
    g.position.copy(p);

    /* --- 本体 --- */
    const bodyG = this.buildRelicShape(def.shape, idx);
    g.add(bodyG);

    /* --- 拾取判定用的大号隐形包围体 ---
       ⚠️ 小物件在屏幕上只有几像素，直接点本体几乎点不中，
          所以套一个不可见的大球专供射线检测。 */
    const hit = new three.Mesh(
      new three.SphereGeometry(0.95, 8, 6),
      new three.MeshBasicMaterial({ visible: false })
    );
    hit.position.y = 0.35;
    hit.userData.mysteryId = def.id;
    hit.userData.isHitProxy = true;
    g.add(hit);

    /* --- 微光标记：慢速旋转的菱形 + 柔光晕（颜色随季节） --- */
    const acc = (this.seasonDef && this.seasonDef.accent) || '#ffe9a8';
    const marker = new three.Group();
    marker.position.y = 0.62;
    const dia = new three.Mesh(
      new three.OctahedronGeometry(0.095, 0),
      new three.MeshBasicMaterial({
        color: new three.Color(acc), transparent: true, opacity: 0.0,
        blending: three.AdditiveBlending, depthWrite: false
      })
    );
    marker.add(dia);
    const halo = new three.Sprite(new three.SpriteMaterial({
      map: FC.makeGlowTexture(), color: new three.Color(acc),
      transparent: true, opacity: 0, blending: three.AdditiveBlending, depthWrite: false
    }));
    halo.scale.set(1.0, 1.0, 1);
    marker.add(halo);
    g.add(marker);

    this.group.add(g);
    const it = {
      def, group: g, body: bodyG, hit, marker, dia, halo,
      baseY: p.y, phase: idx * 1.37, found: false, foundT: 0
    };
    this.items.push(it);
    this.byId[def.id] = it;
  });
};

/* ---------- 取链上的下一件：遍历本季表找"未找到且前置已满足"的那件 ---------- */
FC.Mystery.prototype.nextLocked = function () {
  for (let i = 0; i < this.relics.length; i++) {
    const d = this.relics[i];
    if (this.found[d.id]) continue;
    if (!d.unlock || this.found[d.unlock]) return d;
  }
  return null;
};

FC.Mystery.prototype.setLead = function (id) {
  const d = id ? this.relics.find(m => m.id === id) : this.nextLocked();
  this.leadId = d ? d.id : null;
  this.leadDef = d || null;
  if (d) this.revealed[d.id] = true;
  return d;
};

/* 本季信物的落点信息（给 UI 用） */
FC.Mystery.prototype.spotOf = function (id) {
  const d = this.relics.find(m => m.id === id);
  if (!d) return null;
  const P = FC.MYSTERY_SPOTS[d.spot];
  return P || null;
};

/* ============================================================
   换季：换成这一季的**信物表 + 线索链 + 文案**，并重建模型
   ============================================================ */
FC.Mystery.prototype.applySeason = function (id) {
  const S = FC.MYSTERY_SEASONS[id];
  if (!S) return false;
  this.season = id;
  this.seasonDef = S;
  /* 本季的七件信物（深拷贝，序列号/unlock 要写进去，不能污染常量表） */
  this.relics = FC.MYSTERY_RELICS[id].map(r => {
    const spot = FC.MYSTERY_SPOTS[r.spot];
    return {
      id: r.id, name: r.name, icon: r.icon, shape: r.shape, spot: r.spot,
      place: spot ? spot.goto : 'cabin',
      placeName: spot ? spot.placeName : '林中',
      unlock: null, text: '', note: '', title: r.name
    };
  });

  const ord = S.order;
  const rank = {};
  ord.forEach((oid, i) => { rank[oid] = i; });
  this.relics.forEach(d => {
    d.text = S.texts[d.id] || '';
    d.note = (S.notes && S.notes[d.id]) || '';
    d.isLeadOrder = rank[d.id] === 0;
  });
  // 按 order 推导 unlock（order[i] 的前置是 order[i-1]）
  for (let i = 1; i < ord.length; i++) {
    const d = this.relics.find(m => m.id === ord[i]);
    if (d) d.unlock = ord[i - 1];
  }
  // 序号写进 title：「第N件 · 名字」
  ord.forEach((oid, i) => {
    const d = this.relics.find(m => m.id === oid);
    if (d) d.title = '第' + (i + 1) + '件 · ' + d.name;
  });

  this.rebuild();     // 位置/造型/数量都换了，整组重建
  return true;
};

/* 本季该件的文案 / 旁注 / 小序 / 结局 */
FC.Mystery.prototype.textFor = function (id) {
  const S = FC.MYSTERY_SEASONS[this.season];
  return (S && S.texts[id]) || '';
};
FC.Mystery.prototype.noteFor = function (id) {
  const S = FC.MYSTERY_SEASONS[this.season];
  return (S && S.notes && S.notes[id]) || '';
};
FC.Mystery.prototype.prologue = function () {
  const S = FC.MYSTERY_SEASONS[this.season];
  return (S && S.prologue) || '';
};
FC.Mystery.prototype.ending = function () {
  const S = FC.MYSTERY_SEASONS[this.season];
  const e = (S && S.ending) || { headline: '', text: '' };
  return { title: e.title || e.headline || '', text: e.text };
};

/* ---------- 归位：换季后信物全部重新可寻 ---------- */
FC.Mystery.prototype.reset = function () {
  this.found = {};
  this.count = 0;
  this.revealed = {};
  this.nearId = null;
  this.items.forEach(it => {
    it.found = false;
    it.foundT = 0;
    it.body.rotation.y = 0;
    it.body.position.y = 0;
    it.dia.material.opacity = 0;
    it.halo.material.opacity = 0;
  });
  this.setLead(null);
  return this.leadDef;
};

/* ---------- 射线检测：只认"链上可找的那一件" ---------- */
FC.Mystery.prototype.pick = function (raycaster) {
  const cand = [];
  for (let i = 0; i < this.items.length; i++) {
    const it = this.items[i];
    if (it.found) continue;
    const d = it.def;
    if (d.unlock && !this.found[d.unlock]) continue;
    cand.push(it.hit);
  }
  if (!cand.length) return null;
  const hits = raycaster.intersectObjects(cand, false);
  if (!hits.length) return null;
  if (hits[0].distance > 16) return null;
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
  const next = all ? null : this.setLead();
  return {
    item, def: item.def, all, count: this.count, total: this.total,
    next: next || null
  };
};

FC.Mystery.prototype.isAllFound = function () { return this.count >= this.total; };

/* ---------- 星光标记亮度：只给"链上当前该找的那件"显示微光 ---------- */
FC.Mystery.prototype.update = function (dt, camera) {
  this.time += dt;
  const cam = camera.position;
  this.items.forEach(it => {
    const isLead = (it.def.id === this.leadId) && !it.found;
    const d = cam.distanceTo(it.group.position);
    const vis = isLead ? FC.clamp(1 - (d - 6) / 34, 0, 1) : 0;
    const breathe = 0.68 + 0.32 * Math.sin(this.time * 2.4 + it.phase);
    const a = it.found ? 0 : vis * breathe;

    it.dia.material.opacity = FC.damp(it.dia.material.opacity, a * 0.95, 6, dt);
    it.halo.material.opacity = FC.damp(it.halo.material.opacity, a * 0.62, 6, dt);
    it.marker.rotation.y += dt * (isLead ? 1.5 : 0.5);
    it.marker.position.y = 0.62 + Math.sin(this.time * 1.4 + it.phase) * (isLead ? 0.09 : 0.03);

    const sc = FC.damp(it.marker.scale.x, isLead ? 1.22 : 1, 4, dt);
    it.marker.scale.set(sc, sc, sc);

    // 找到瞬间：本体转一下、轻轻抬起来，像是"被收进口袋"
    if (it.found && it.foundT < 0.9) {
      it.foundT += dt;
      const k = FC.clamp(it.foundT / 0.9, 0, 1);
      it.body.rotation.y = k * 0.9;
      it.body.position.y = k * 0.16;
    }
  });
};
