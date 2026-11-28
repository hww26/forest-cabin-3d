/* ============================================================
   mystery.js —— 叙事彩蛋 · 链式寻物

   【这一版的设计原则】
   ⚠️ 核心改动：不再是"7 件东西同时藏在场景里、瞎找"，
      而是**链式**——只有找到上一件，才能从那件的文字里读到最后一行
      「线索」，线索指向下一件的具体地点。第一件由小屋门口的灯自然引导。
   ⚠️ 每件旧物的文字是同一封信/日记的一段，六件连起来读是一个完整故事。
   ⚠️ 每个线索指向的都是**有名字的真实地点**（老井、秋千、栈台、木牌…），
      并且点击抬起线索自动在收集面板上把下一件的槽位点亮 + 地图标记闪烁，
      玩家不需要"猜坐标"。

   故事线：一个人在林子里住了三年，等一个说会来的人。
   三年零一天，他决定不再等了——把东西一件件留在各处，然后离开。
   ============================================================ */

/* ---------- 七个故事残片（链式） ----------
   unlock: 需要先找到谁
   hint  : 指向下一件的地点（同时是"前往"按钮的落点 id）
   leadTo: 下一件的 id
   每件 text 的末段就是"线索"，明确写出下一件在哪。 */
FC.MYSTERIES = [
  {
    id: 'letter', name: '未寄出的信', icon: '✉',
    pos: [2.35, 0, 4.10], place: 'cabin', placeName: '小屋门口',
    unlock: null,
    title: '第一件 · 未寄出的信',
    text: '门阶旁的石头上压着一封信，纸已经发脆。抬头是「见字如面」，' +
          '落款处空着，墨迹停在半句：「我在这里很好，只是——」\n\n' +
          '信没有写完，也没有寄出。翻到最后一页，角落有一行很小的字，' +
          '像是写完正文之后才补上的：「今年的井水，比往年甜。」'
  },
  {
    id: 'watch', name: '停摆的怀表', icon: '◷',
    pos: [-15.5, 0, -9.5], place: 'well', placeName: '老井',
    unlock: 'letter',
    title: '第二件 · 停摆的怀表',
    text: '井边的石沿上放着一只黄铜怀表，表壳被井水汽浸得发涩。' +
          '指针停在三点十七分，表盖内侧刻着一行小字：「留在此刻」。\n\n' +
          '它不再走，却比任何钟都准——因为那一刻之后再没有变过。' +
          '表链上还缠着一小段已经褪色的红绳，另一端是断口。\n\n' +
          '表盘背面有人用指甲刻了一行：\n' +
          '「最后一次陪她荡秋千，也是这个时间。」'
  },
  {
    id: 'nest', name: '秋千上的半截红绳', icon: '〰',
    pos: [-16.5, 0, 16.0], place: 'swing', placeName: '林间秋千',
    unlock: 'watch',
    title: '第三件 · 秋千上的红绳',
    text: '秋千的坐板边角缠着半截红绳，和怀表链上那截能对上——' +
          '是同一条绳子的两端。坐板上刻着两个名字的起笔，' +
          '一个刻得很深，一个只浅浅划了一下。\n\n' +
          '两根吊绳蹭出了光，说明这个秋千被坐过很多很多次。' +
          '而最靠里的那根，磨损得比外面那根更重——' +
          '像是有人常年坐在同一侧，给另一个人留着位置。\n\n' +
          '坐板背面有一行用铅笔写的字，被雨冲得半淡：\n' +
          '「她要是来了，先让她在小屋柴堆那儿等我 —— 壶里的水，我一直温着。」'
  },
  {
    id: 'kettle', name: '熏黑的铜壶', icon: '◍',
    pos: [3.35, 0.95, -0.95], place: 'cabin', placeName: '小屋柴堆',
    unlock: 'nest',
    title: '第四件 · 熏黑的铜壶',
    text: '小屋后的柴堆上搁着一把铜壶，壶底积了厚厚的炭。' +
          '它不是随便放的——壶嘴正对着南边的窗，' +
          '像是有人一边烧水一边望着窗外那条路。\n\n' +
          '壶里的水还是温的，只有一点干掉发甜的茶渍。' +
          '他从不喝苦茶——苦的留给等不到人的那些年。\n\n' +
          '壶身上有一道很清楚的划痕，划出了一行字：\n' +
          '「第七百三十天。余下的茶，我都泼给玫瑰花海了，开春让它们替我说话。」'
  },
  {
    id: 'seed', name: '一包花籽', icon: '❀',
    pos: [0, 0, 10.8], place: 'rosery', placeName: '玫瑰花海',
    unlock: 'kettle',
    title: '第五件 · 一包花籽',
    text: '玫瑰花海的中央立着一小块木牌，牌下的土很松，' +
          '像是被人反复翻过。挖开一寸，是一包油纸裹着的花籽。\n\n' +
          '外面用铅笔写着「明年春」。里面是玫瑰籽——' +
          '和这片花海是同一个品种。他把下一年的花，也提前备好了。\n\n' +
          '木牌背面写着：\n' +
          '「花是替她备的。可河边浅滩那块石头，我得先送回水里去。」'
  },
  {
    id: 'stone', name: '刻字的石片', icon: '▤',
    pos: [0, 0, 20.0], place: 'river', placeName: '河边浅滩',
    river: true,
    unlock: 'seed',
    title: '第六件 · 刻字的石片',
    text: '河边的浅滩上有很多被水冲圆的石头，只有这一块' +
          '是被刻过的。三个歪斜的字，是用刀尖一点点凿出来的：「勿相忘」。\n\n' +
          '石头的一半已经陷进泥沙里，说明它在水边躺了很多个汛期。' +
          '但字口很新——每隔几天就有人来把它洗亮一次。\n\n' +
          '石片的侧面还有一行更小的字，刻得潦草，像是赶时间：\n' +
          '「该记的都在林间拱桥上 —— 今天，是第一千零九十五道。」'
  },
  {
    id: 'bridge', name: '桥栏的刻痕', icon: '‖',
    pos: [0, 0, 14.4], place: 'bridge', placeName: '林间拱桥',
    bridge: true,
    unlock: 'stone',
    title: '第七件 · 桥栏的刻痕',
    text: '拱桥栏杆的内侧，排着一列短短的横线，' +
          '数一数，一千零九十五道——整整三年。\n\n' +
          '每一道都一样深，说明刻的人每天都很认真。' +
          '只有最后一道不一样：它不是划下去的，' +
          '而是收笔时顿了一下，末尾多出一个很小的句号。\n\n' +
          '一千零九十五天，是他在等一个人。\n' +
          '第一千零九十六天，他没有再刻——' +
          '他把七件东西留在林子里，走了。'
  }
];

/* ---------- 完全解开后的结局 ---------- */
FC.MYSTERY_ENDING = {
  headline: '第一千零九十六天',
  title: '第一千零九十六天',
  text: '七件旧物连起来读，是一个人在这里住了三年、' +
        '然后安静离开的故事。\n\n' +
        '他等的人始终没有来。第一年他写未寄出的信，' +
        '第二年他每天在桥栏上刻一道，第三年他把花籽' +
        '和怀表都留了下来——留下一整套"我等过你"的证据。\n\n' +
        '小屋门口的灯还亮着，柴堆也留着，井绳垂到一半。' +
        '像是他只是出门散步，把这一整座林子，' +
        '连同三年，都托付给后来的人。'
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

  this.found = {};             // id → true
  this.count = 0;
  this.total = FC.MYSTERIES.length;
  this.time = 0;
  this.nearId = null;          // 当前准星对准的旧物 id
  this.leadId = null;          // 当前"下一件"的 id（链式指引）
  this.revealed = {};          // id → true（已通过线索得知位置）

  this.items = [];
  this.byId = {};
  this.buildItems();
  this.setLead(null);
};

/* 取链上的下一件：第一件（unlock=null）永远是入口 */
FC.Mystery.prototype.nextLocked = function () {
  for (let i = 0; i < FC.MYSTERIES.length; i++) {
    const d = FC.MYSTERIES[i];
    if (this.found[d.id]) continue;
    if (!d.unlock || this.found[d.unlock]) return d;
  }
  return null;
};

/* 设置线索指向：leadId = 下一件；同时把它的"地点名"给到 UI */
FC.Mystery.prototype.setLead = function (id) {
  const d = id ? FC.MYSTERIES.find(m => m.id === id) : this.nextLocked();
  this.leadId = d ? d.id : null;
  this.leadDef = d || null;
  if (d) this.revealed[d.id] = true;
  return d;
};

/* 用真实地形高度 + 小屋/河流/新地标的实际位置校准落点
   ⚠️ 坐标分散在 terrain.js 的各处定义里，这里全部**读取**而不是硬编码，
      否则摆了新地标之后旧物会浮在半空或者陷进地里。 */
FC.Mystery.prototype.buildItems = function () {
  const three = FC.THREE;
  const R = FC.RIVER;
  const B = this.terrain.bridgeInfo;

  FC.MYSTERIES.forEach((def, idx) => {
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
      baseY: y, phase: idx * 1.37, found: false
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
