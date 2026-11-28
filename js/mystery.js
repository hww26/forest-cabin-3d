/* ============================================================
   mystery.js —— 叙事彩蛋与收集系统

   在小屋与林间藏 7 件可发现的旧物，每件都有一段文字。
   集齐全部后解锁结局。

   设计要点：
   ⚠️ 每件旧物都锚定在场景里真实存在的位置（窗前、桥头、炉边…），
      不是随便撒点 —— 观众是"顺着生活痕迹"去发现的，
      所以坐标必须跟 cabin.js / terrain.js 的实际布局对得上。
   ⚠️ 拾取物自带一个缓慢旋转的微光标记，但只在"看得到且不太远"时显形，
      避免满屏光点破坏画面。
   ============================================================ */

/* ---------- 七个故事残片 ----------
   串成一条线：一个曾在林中长住的人，陆续留下这些东西，
   最后一片信里说出了他为什么离开。 */
FC.MYSTERIES = [
  {
    id: 'letter', name: '未寄出的信', icon: '✉',
    // 门口台阶旁的石头上
    pos: [2.35, 0, 4.10], hint: '门口的石阶旁',
    title: '未寄出的信',
    text: '纸张已经发脆。抬头是"见字如面"，落款处空着，墨迹停在"我在这里很好，只是……"。往后翻，每一页都写着同一天的日期。'
  },
  {
    id: 'watch', name: '停摆的怀表', icon: '◷',
    // 小屋内桌上（与 cabin 的桌位对应）
    pos: [-0.95, 0.86, -0.30], hint: '屋内，桌面上',
    title: '停摆的怀表',
    text: '黄铜外壳磨得发亮，指针停在三点十七分。表盖内侧刻着一行小字：「留在此刻」。它不再走，却比任何钟都准。'
  },
  {
    id: 'nest', name: '空鸟巢', icon: '⌂',
    pos: [-9.10, 0, 2.30], hint: '西侧那棵大树下',
    title: '空鸟巢',
    text: '一场大风雨后从树上落下来，巢还完整。里面缠着一缕很细的、红色的线——像是从谁的衣服上勾下来的。'
  },
  {
    id: 'stone', name: '刻字的石片', icon: '▤',
    // 河边（与 FC.RIVER 对齐）
    pos: [0, 0, 20.0], hint: '河边浅滩上', river: true,
    title: '刻字的石片',
    text: '石头被水冲得很圆，上面刻着三个歪斜的字，像是用刀尖一点点凿出来的：「勿相忘」。雨水每隔几天就把它洗亮一次。'
  },
  {
    id: 'bridge', name: '桥栏上的刻痕', icon: '‖',
    pos: [0, 0, 14.4], hint: '拱桥的栏杆上', bridge: true,
    title: '桥栏上的刻痕',
    text: '栏杆内侧排着一列短短的横线，数了数，正好一千零九十五道。横线的末尾换了一种笔迹，只画了一个小小的句号。'
  },
  {
    id: 'kettle', name: '熏黑的铜壶', icon: '◍',
    pos: [3.35, 0.95, -0.95], hint: '小屋后的柴堆上',
    title: '熏黑的铜壶',
    text: '壶底积着厚厚一层炭，说明它被用了很久很久。壶里居然是干净的，还残留一点干掉的、带着甜味的茶渍。'
  },
  {
    id: 'seed', name: '一包花籽', icon: '❀',
    // 玫瑰花海中央（CLEARING 中心）
    pos: [0, 0, 10.8], hint: '玫瑰花海的中央',
    title: '一包花籽',
    text: '油纸包着，外面用铅笔写着「明年春」。里面是玫瑰籽——和这片花海是同一个品种。他把下一年的花，也提前备好了。'
  }
];

/* ---------- 集齐后的结局 ---------- */
FC.MYSTERY_ENDING = {
  title: '第一千零九十六天',
  text: '七件旧物拼在一起，是一个人在林子里住了三年、然后安静离开的故事。' +
        '桥栏上的一千零九十五道刻痕，是他数着日子等的人；' +
        '花籽是他留下的下一季；那份信始终没有寄出去。\n\n' +
        '小屋门口的灯，亮着。像是还有人，只是恰好在外面散步。'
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

  this.items = [];
  this.buildItems();
};

/* 用真实地形高度 + 小屋/河流实际位置校准落点
   ⚠️ 硬编码的 y 一旦和地形不符，物件就会陷进地里或浮在半空 */
FC.Mystery.prototype.buildItems = function () {
  const three = FC.THREE;
  const R = FC.RIVER;

  FC.MYSTERIES.forEach((def, idx) => {
    let x = def.pos[0], y = def.pos[1], z = def.pos[2];

    // 桥：x 要贴到桥面中心，y 用桥面高度
    if (def.bridge && this.terrain.bridgeInfo) {
      const B = this.terrain.bridgeInfo;
      x = B.x + B.span * 0.5;
      z = B.z;
      y = B.deckY + 0.10;
    } else if (def.river) {
      // 河边：贴到河岸上（水面外一侧）
      x = R.riverX(z) - (R.halfW + 0.9);
      y = FC.terrainHeight(x, z);
    } else if (y === 0) {
      // 落地物件：用真实地形高度
      y = FC.terrainHeight(x, z);
    } else {
      // 屋内 / 桌上等固定高度，加一点地形修正（小屋地基在同一水平面）
      y = y;
    }

    const g = new three.Group();
    g.position.set(x, y, z);

    /* --- 物件本体：一个小巧的低多边形形状 --- */
    const bodyCol = ['#c8a86a', '#b8925c', '#8d8878', '#a8834f', '#9a7a63', '#c0a070', '#b0985e'][idx % 7];
    let body;
    const shape = def.id;
    if (shape === 'letter') {
      body = new three.Mesh(new three.BoxGeometry(0.26, 0.03, 0.18), FC.mat(bodyCol, { rough: .85 }));
    } else if (shape === 'watch') {
      body = new three.Mesh(new three.CylinderGeometry(0.075, 0.075, 0.026, 12), FC.mat('#c9a227', { rough: .4, metal: .75 }));
    } else if (shape === 'nest') {
      body = new three.Mesh(new three.TorusGeometry(0.20, 0.075, 6, 12), FC.mat('#7a6242', { rough: .96 }));
    } else if (shape === 'stone') {
      body = new three.Mesh(FC.blob(0.20, 1, 0.30), FC.mat(bodyCol, { rough: .95 }));
    } else if (shape === 'bridge') {
      body = new three.Mesh(new three.BoxGeometry(0.02, 0.10, 0.30), FC.mat('#6a5236', { rough: .9 }));
    } else if (shape === 'kettle') {
      body = new three.Mesh(new three.SphereGeometry(0.17, 10, 8), FC.mat('#5c4a34', { rough: .55, metal: .55 }));
    } else {
      body = new three.Mesh(new three.BoxGeometry(0.14, 0.19, 0.10), FC.mat('#c8b078', { rough: .88 }));
    }
    body.castShadow = true;
    body.receiveShadow = true;
    body.userData.mysteryId = def.id;
    g.add(body);

    /* --- 拾取判定用的大号隐形包围体 ---
       ⚠️ 小物件在屏幕上只有几像素，直接点本体几乎点不中，
          所以套一个不可见的大球专供射线检测。 */
    const hit = new three.Mesh(
      new three.SphereGeometry(0.85, 8, 6),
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
    this.items.push({
      def, group: g, body, hit, marker, dia, halo,
      baseY: y, phase: idx * 1.37, found: false
    });
  });
};

/* ---------- 射线检测：返回被点中的旧物 ---------- */
FC.Mystery.prototype.pick = function (raycaster) {
  const objs = this.items.filter(it => !it.found).map(it => it.hit);
  if (!objs.length) return null;
  const hits = raycaster.intersectObjects(objs, false);
  if (!hits.length) return null;
  // 只认 12m 内，避免隔着整片森林点到
  if (hits[0].distance > 12) return null;
  const id = hits[0].object.userData.mysteryId;
  return this.items.find(it => it.def.id === id) || null;
};

/* ---------- 记录发现 ---------- */
FC.Mystery.prototype.discover = function (item) {
  if (!item || item.found) return null;
  item.found = true;
  item.foundT = 0;
  this.found[item.def.id] = true;
  this.count++;
  const all = this.count >= this.total;
  return { item, def: item.def, all, count: this.count, total: this.total };
};

FC.Mystery.prototype.isAllFound = function () { return this.count >= this.total; };

/* ---------- 星光标记亮度：只在"不太远 + 还没找到"时可见 ---------- */
FC.Mystery.prototype.update = function (dt, camera) {
  this.time += dt;
  const cam = camera.position;
  this.items.forEach(it => {
    // 已找到：标记熄灭，本体留着
    const target = it.found ? 0 : 1;

    const d = cam.distanceTo(it.group.position);
    // 8m 内渐显，28m 外不可见 —— 避免远处一片光点
    const vis = FC.clamp(1 - (d - 8) / 20, 0, 1);
    const breathe = 0.72 + 0.28 * Math.sin(this.time * 2.1 + it.phase);
    const a = target * vis * breathe;

    it.dia.material.opacity = FC.damp(it.dia.material.opacity, a * 0.9, 6, dt);
    it.halo.material.opacity = FC.damp(it.halo.material.opacity, a * 0.55, 6, dt);
    it.marker.rotation.y += dt * 0.9;
    it.marker.position.y = 0.52 + Math.sin(this.time * 1.4 + it.phase) * 0.055;

    // 找到瞬间：本体下沉一点、轻微转一下，像是"被收进口袋"
    if (it.found && it.foundT < 0.9) {
      it.foundT += dt;
      const k = FC.clamp(it.foundT / 0.9, 0, 1);
      it.body.rotation.y = k * 0.9;
    }
  });
};
