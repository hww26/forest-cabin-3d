/* ============================================================
   terrain.js —— 地形 / 草甸 / 小径 / 池塘 / 碎石 / 蘑菇
   低多边形风格：地面用较大面片 + 平面着色，靠顶点色做色块变化
   ============================================================ */

FC.smoothstep = function (a, b, x) {
  const t = FC.clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/* ---------- 地形高度场 ----------
   小屋与空地（半径 17 内）保持水平，向外逐渐起伏成丘陵
   右侧后方挖一个池塘凹陷
   东侧挖一条南北走向的蜿蜒河流（z 从 -70 到 +70） */
FC.POND = { x: 17, z: -20, r: 5.6, depth: 2.7 };
/* 河道：小屋东侧，只走 z ∈ [6, 72]（北段穿林），避开池塘(z=-20) */
FC.RIVER = {
  z0: 6, z1: 72,          // 河道起止
  waterY: -0.85,          // 全局水面高度（比小屋地坪低）
  depth: 2.2,             // 河床再往下挖的深度
  halfW: 3.4,             // 河道半宽（水面处）
  bankW: 2.6,             // 岸坡过渡带宽度
  riverX: function (z) {  // 蜿蜒中心线
    return 26 + Math.sin(z * 0.05) * 5.5 + Math.sin(z * 0.13 + 1.7) * 2.4;
  },
  // 桥的位置（离空地近，转头可见）
  bridgeZ: 14
};
FC.riverDist = function (x, z) {   // 点到河道中心线的横向距离（河道外返回大值）
  if (z < FC.RIVER.z0 || z > FC.RIVER.z1) return 1e9;
  return Math.abs(x - FC.RIVER.riverX(z));
};

/* ---------- 新地标：老井 / 秋千 / 池塘栈台 / 指路木牌 ----------
   ⚠️ 这些坐标同时被三处引用，必须集中定义、只此一份：
      1. terrain 的建造函数（把东西摆在这里）
      2. FC.LANDMARKS → FC.blocked()（阻止树/草/蘑菇长进地标里）
      3. main.js 的"前往"传送点（相机落位）
   改坐标只改这里，别处不硬编码。 */
FC.WELL  = { x: -15.5, z: -9.5 };                      // 西侧林间的老石井
FC.SWING = { x: -16.5, z: 16.0, ry: 0.42 };            // 玫瑰园外西侧的秋千
FC.DOCK  = { x0: 9.6, x1: 13.6, z: -20.0, deckY: -0.50, w: 1.9 };  // 池塘木栈台
FC.SIGN  = { x: 12.8, z: 22.6 };                        // 小径尽头指路木牌

/* ⚠️ 半径要盖过树冠：低模树冠半径普遍 4~6m，取 2.8 的话树照样长到井口上、
   把地标整个埋进叶子堆里。这里按"地标本体 + 一圈观景余量"来定。 */
FC.LANDMARKS = [
  { x: FC.WELL.x,  z: FC.WELL.z,  r: 6.2 },   // 老井：井沿 + 辘轳 + 前置空地
  { x: FC.SWING.x, z: FC.SWING.z, r: 7.0 },   // 秋千：要留出摆动的正面空间
  { x: (FC.DOCK.x0 + FC.DOCK.x1) / 2, z: FC.DOCK.z, r: 6.0 },  // 栈台
  { x: FC.SIGN.x,  z: FC.SIGN.z,  r: 4.6 }    // 木牌：小，但要留出看牌的距离
];

/* ---------- 两点之间架一根圆柱（木料/绳/柱的通用做法） ----------
   用"朝向量"而不是手动推欧拉角，斜柱、斜撑、缆绳都能一句话摆好。 */
FC.strut = function (arr, ax, ay, az, bx, by, bz, r, hex) {
  const three = FC.THREE;
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-4) return null;
  const g = new three.CylinderGeometry(r, r * 1.06, len, 6);
  g.translate(0, len * 0.5, 0);
  const dir = new three.Vector3(dx, dy, dz).normalize();
  const q = new three.Quaternion().setFromUnitVectors(new three.Vector3(0, 1, 0), dir);
  g.applyMatrix4(new three.Matrix4().compose(new three.Vector3(ax, ay, az), q, new three.Vector3(1, 1, 1)));
  FC.tintGeo(g, hex);
  arr.push(g);
  return g;
};
FC.terrainHeight = function (x, z) {
  const r = Math.hypot(x, z);
  const flat = FC.smoothstep(17, 42, r);
  let h = Math.sin(x * 0.077) * 1.7 + Math.cos(z * 0.064) * 1.9 + Math.sin((x * 0.6 + z * 0.8) * 0.043) * 1.4;
  h += Math.sin(x * 0.21 + z * 0.13) * 0.5;
  h *= flat;
  // 池塘
  const px = x - FC.POND.x, pz = z - FC.POND.z;
  const pd2 = px * px + pz * pz;
  /* ⚠️ 凹陷半宽不能随便取大：取太大（如 7.2）会在池塘外圈形成
     "水位以下却没有水"的浅盆地，从岸上看是一大片亮色地面，非常假。
     这里用 5.0，让岸坡在离中心约 5m 处就收到水位附近。 */
  h -= FC.POND.depth * Math.exp(-pd2 / (2 * 5.0 * 5.0));
  // 河道剖面：水线以内钳位出河床；水线到岸顶平滑混回自然地形（不产生峭壁）
  const rd = FC.riverDist(x, z);
  const W = FC.RIVER.halfW, B = FC.RIVER.bankW;
  if (rd < W + B) {
    if (rd <= W) {
      // 河床：中心最深，到水线处抬到水面下 0.14
      const t = FC.smoothstep(0, W, rd);
      const bed = FC.RIVER.waterY - FC.RIVER.depth * (1 - t) - 0.14;
      if (h > bed) h = bed;
    } else {
      // 岸坡：从"水下岸台"平滑混回自然地形
      const sB = FC.smoothstep(W, W + B, rd);
      const lo = Math.min(h, FC.RIVER.waterY - 0.14);
      const hb = lo + (h - lo) * sB;
      // 湿岸浅滩：在水线上方托一条窄平台，保证水面条带边缘总埋进岸里
      const fs = FC.smoothstep(W + 0.2, W + 0.7, rd) * (1 - FC.smoothstep(W + 1.3, W + B, rd));
      const floor = FC.RIVER.waterY + 0.62 * fs - 0.30 * (1 - fs);
      h = Math.max(hb, floor);
    }
  }
  return h;
};

/* 地面采点辅助：是否属于"建筑禁区" */
FC.blocked = function (x, z) {
  if (Math.abs(x) < 6.6 && Math.abs(z) < 6.6) return true;              // 小屋及屋檐
  const pd = Math.hypot(x - FC.POND.x, z - FC.POND.z);
  if (pd < 7.6) return true;                                            // 池塘
  if (FC.riverDist(x, z) < FC.RIVER.halfW + FC.RIVER.bankW + 0.8) return true;  // 河道及岸坡
  // 新地标：树/草/蘑菇/倒木都不许长进来（否则老井会被树穿、秋千会卡在树干上）
  for (let i = 0; i < FC.LANDMARKS.length; i++) {
    const L = FC.LANDMARKS[i];
    const dx = x - L.x, dz = z - L.z;
    if (dx * dx + dz * dz < L.r * L.r) return true;
  }
  return false;
};

/* ============================================================ */
FC.Terrain = function (scene, quality) {
  const three = FC.THREE;
  this.group = new three.Group();
  this.group.name = 'terrain';
  scene.add(this.group);
  this.quality = quality || 'mid';
  this.time = 0;

  /* ---------------- 小径中心线（小屋门口 → 林间） ---------------- */
  this.pathPts = [];
  const raw = [
    [0.0, 3.4], [0.25, 6.2], [0.9, 9.4], [1.9, 12.6],
    [3.4, 15.6], [5.6, 18.2], [8.4, 20.2], [11.8, 21.6]
  ];
  raw.forEach(p => this.pathPts.push(new three.Vector2(p[0], p[1])));

  /* ---------------- 地面 ---------------- */
  this.buildGround();
  /* ---------------- 小径 ---------------- */
  this.buildPath();
  /* ---------------- 草丛 ---------------- */
  this.buildGrass();
  /* ---------------- 岩石 ---------------- */
  this.buildRocks();
  /* ---------------- 池塘 ---------------- */
  this.buildPond();
  /* ---------------- 河流 ---------------- */
  this.buildRiver();
  /* ---------------- 拱桥 ---------------- */
  this.buildBridge();
  /* ---------------- 水草 ---------------- */
  this.buildRiverWeeds();
  /* ---------------- 蘑菇 / 蕨类 ---------------- */
  this.buildDetails();
  /* ---------------- 新地标：老井 / 秋千 / 栈台 / 木牌 ---------------- */
  this.buildWell();
  this.buildSwing();
  this.buildDock();
  this.buildSign();
};

/* ---------- 点到路径中心线的距离 ---------- */
FC.Terrain.prototype.distToPath = function (x, z) {
  let best = 1e9;
  const pts = this.pathPts;
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const vx = b.x - a.x, vz = b.y - a.y;
    const wx = x - a.x, wz = z - a.y;
    const len2 = vx * vx + vz * vz;
    let t = len2 > 0 ? (wx * vx + wz * vz) / len2 : 0;
    t = FC.clamp(t, 0, 1);
    const d = Math.hypot(x - (a.x + vx * t), z - (a.y + vz * t));
    if (d < best) best = d;
  }
  return best;
};

/* ============================================================ */
FC.Terrain.prototype.buildGround = function () {
  const three = FC.THREE;
  const SIZE = 260, SEG = this.quality === 'low' ? 64 : 104;
  const geo = new three.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const col = new Float32Array(pos.count * 3);
  const c = new three.Color();
  const dark = new three.Color(FC.PAL.grassDark);
  const mid  = new three.Color(FC.PAL.grassMid);
  const lite = new three.Color(FC.PAL.grassLite);
  const dirt = new three.Color('#6b5537');
  const sand = new three.Color('#7d7357');
  const rng = FC.rng(31337);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const h = FC.terrainHeight(x, z);
    pos.setY(i, h);

    // 高度 + 噪声决定基色
    const n1 = Math.sin(x * 0.31 + z * 0.17) * 0.5 + 0.5;
    const n2 = Math.sin(x * 0.09 - z * 0.13 + 1.7) * 0.5 + 0.5;
    const hiT = FC.clamp((h + 3.4) / 7.2, 0, 1);
    c.copy(dark).lerp(mid, FC.clamp(hiT * 1.15 + n2 * 0.34, 0, 1));
    c.lerp(lite, FC.clamp((n1 - 0.52) * 1.1, 0, 0.62));
    // 山顶偏黄绿，洼地偏深
    if (h > 1.6) c.lerp(new three.Color('#8ea35c'), FC.clamp((h - 1.6) / 3.4, 0, .5));

    // 小径：把靠近中心线的顶点染成土色
    const dp = this.distToPath(x, z);
    if (dp < 2.3) {
      const w = 1 - FC.smoothstep(0.9, 2.3, dp);
      c.lerp(dirt, w * 0.94);
      c.offsetHSL(0, 0, (rng() - .5) * 0.03);
    }
    // 池塘边缘染成湿沙色
    const pd = Math.hypot(x - FC.POND.x, z - FC.POND.z);
    if (pd < 8.4) {
      const w = 1 - FC.smoothstep(4.2, 8.4, pd);
      c.lerp(sand, w * 0.72);
    } else if (FC.riverDist(x, z) < FC.RIVER.halfW + FC.RIVER.bankW + 1.6) {
      // 河岸湿沙：越靠水边越湿越深
      const rd = FC.riverDist(x, z);
      const w = 1 - FC.smoothstep(FC.RIVER.halfW - 0.4, FC.RIVER.halfW + FC.RIVER.bankW + 1.6, rd);
      c.lerp(sand, w * 0.78);
      if (rd < FC.RIVER.halfW * 0.8) c.lerp(new three.Color('#4e4636'), 0.55);  // 水下河床深色
    } else {
      // 随机草色斑块，打破单一（幅度加大 → 避免整片地面变成一块均匀亮绿）
      c.offsetHSL(0, (rng() - .5) * 0.11, (rng() - .5) * 0.075);
    }
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new three.BufferAttribute(col, 3));
  geo.computeVertexNormals();

  this.groundMat = new three.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: 0.97, metalness: 0
  });
  FC.applySeason(this.groundMat, 'ground');
  this.ground = new three.Mesh(geo, this.groundMat);
  this.ground.receiveShadow = true;
  this.ground.name = 'ground';
  this.group.add(this.ground);

  /* 地面以外的"远景幕布"：更远的丘陵剪影，增强纵深（低模平面着色） */
  this.buildHills();
};

/* ---------- 远景丘陵（环绕一圈的低多边形山脊） ---------- */
FC.Terrain.prototype.buildHills = function () {
  const three = FC.THREE;
  const geos = [];
  const rng = FC.rng(6060);
  for (let i = 0; i < 34; i++) {
    const a = (i / 34) * Math.PI * 2 + rng() * 0.1;
    const rad = 96 + rng() * 62;
    const hgt = 11 + rng() * 26;
    const wid = 22 + rng() * 34;
    const g = FC.cone(wid * 0.5, hgt, 5 + (rng() * 3 | 0), 0.24,
      rng() < 0.4 ? '#3d5f42' : (rng() < 0.6 ? '#4a6d48' : '#56784e'));
    FC.place(g, Math.cos(a) * rad, hgt * 0.5 - 3.5, Math.sin(a) * rad, 1, rng() * 6.28);
    geos.push(g);
  }
  const merged = FC.mergeGeos(geos);
  this.hills = new three.Mesh(merged, FC.matVertex({ rough: 1, emissive: '#0a1210', ei: 0.06 }));
  this.hills.receiveShadow = false;
  this.hills.castShadow = false;
  this.group.add(this.hills);
};

/* ============================================================ */
/* 小径：沿中心线的带状网格 + 顶点色（土色渐变） */
FC.Terrain.prototype.buildPath = function () {
  const three = FC.THREE;
  const pts = this.pathPts;
  // 细分平滑
  const curve = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    const steps = 7;
    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const t2 = t * t * (3 - 2 * t);
      curve.push(new three.Vector2(
        a.x + (b.x - a.x) * t2 + Math.sin((i * 7 + s) * 1.7) * 0.12,
        a.y + (b.y - a.y) * t2
      ));
    }
  }
  curve.push(pts[pts.length - 1].clone());

  const verts = [], cols = [], idx = [];
  const cDark = new three.Color('#6a5334');
  const cLite = new three.Color('#8d7449');
  const c = new three.Color();
  for (let i = 0; i < curve.length; i++) {
    const p = curve[i];
    const prev = curve[Math.max(0, i - 1)];
    const next = curve[Math.min(curve.length - 1, i + 1)];
    let dx = next.x - prev.x, dz = next.y - prev.y;
    const L = Math.hypot(dx, dz) || 1; dx /= L; dz /= L;
    const nx = -dz, nz = dx;                                   // 法向
    const t = i / (curve.length - 1);
    const w = (1.34 - t * 0.42) * (0.86 + Math.sin(i * 1.3) * 0.14);
    for (let k = -1; k <= 1; k += 2) {
      const x = p.x + nx * w * k, z = p.y + nz * w * k;
      verts.push(x, FC.terrainHeight(x, z) + 0.055, z);
      const edge = Math.abs(k) === 1 ? 1 : 0;
      c.copy(cLite).lerp(cDark, edge * 0.55 + (i % 3) * 0.08);
      cols.push(c.r, c.g, c.b);
    }
    if (i > 0) {
      const b0 = (i - 1) * 2, b1 = i * 2;
      idx.push(b0, b1, b0 + 1, b1, b1 + 1, b0 + 1);
    }
  }
  const geo = new three.BufferGeometry();
  geo.setAttribute('position', new three.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new three.Float32BufferAttribute(cols, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  this.path = new three.Mesh(geo, new three.MeshStandardMaterial({
    vertexColors: true, flatShading: false, roughness: .98, metalness: 0,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
  }));
  this.path.receiveShadow = true;
  this.group.add(this.path);

  /* 踏脚石：沿路径零星放石板 */
  const stones = [];
  const rng = FC.rng(7788);
  for (let i = 4; i < curve.length - 2; i += 3) {
    if (rng() < 0.34) continue;
    const p = curve[i];
    const off = (rng() - .5) * 0.85;
    const r = 0.34 + rng() * 0.28;
    const g = new three.SphereGeometry(r, 5, 3);
    const pp = g.attributes.position;
    for (let k = 0; k < pp.count; k++) {
      const s = 1 + (rng() - .5) * .45;
      pp.setXYZ(k, pp.getX(k) * s, pp.getY(k) * 0.34 * s, pp.getZ(k) * s);
    }
    g.computeVertexNormals();
    FC.place(g, p.x + off, FC.terrainHeight(p.x, p.y) + 0.06, p.y + (rng() - .5) * .5, 1, rng() * 6.28);
    FC.tintGeo(g, rng() < .5 ? '#8b8375' : '#9a917f');
    stones.push(g);
  }
  if (stones.length) {
    const m = new three.Mesh(FC.mergeGeos(stones), FC.matVertex({ rough: .96 }));
    m.receiveShadow = true; m.castShadow = true;
    this.group.add(m);
  }
};

/* ============================================================ */
/* 草丛：手工写顶点缓冲，把所有草叶塞进一个 mesh */
FC.Terrain.prototype.buildGrass = function () {
  const three = FC.THREE;
  const N = this.quality === 'low' ? 1500 : (this.quality === 'mid' ? 3400 : 6200);
  const BLADES = 5;
  const VPT = BLADES * 4;                 // 每丛 4 顶点/叶
  const verts = new Float32Array(N * VPT * 3);
  const cols  = new Float32Array(N * VPT * 3);
  const idx   = new Uint32Array(N * BLADES * 6);
  const rng = FC.rng(20260);

  const cBase = new three.Color();
  const cTip  = new three.Color();
  const G1 = new three.Color('#3a5a2c'), G2 = new three.Color('#668a41'), G3 = new three.Color('#8aa552');
  const W1 = new three.Color('#5d7040'), W2 = new three.Color('#7d8b4c');   // 杂枯草

  let vo = 0, io = 0, placed = 0, guard = 0;
  while (placed < N && guard < N * 30) {
    guard++;
    const a = rng() * Math.PI * 2;
    const r = 2.6 + Math.pow(rng(), 0.72) * 48;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (FC.blocked(x, z)) continue;
    if (this.distToPath(x, z) < 0.95) continue;
    // 远处稀疏，近处密
    if (r > 26 && rng() > 0.72 - (r - 26) / 120) continue;

    const y = FC.terrainHeight(x, z);
    const scale = 0.72 + rng() * 0.85;
    // 少量偏黄枯草，增加色彩层次
    const dry = rng() < 0.18;
    const tone = rng();
    cBase.copy(dry ? W1 : (tone < .4 ? G1 : (tone < .8 ? G2 : G3)));
    cTip.copy(cBase).offsetHSL(0.014, -0.04, dry ? 0.2 : 0.16);

    for (let b = 0; b < BLADES; b++) {
      const ba = (b / BLADES) * Math.PI * 2 + rng() * 1.1;
      const br = rng() * 0.17 * scale;
      const bx = x + Math.cos(ba) * br, bz = z + Math.sin(ba) * br;
      const hh = (0.30 + rng() * 0.36) * scale;
      const w0 = (0.038 + rng() * 0.03) * scale;
      const w1 = w0 * 0.16;
      // 弯曲方向
      const lean = (rng() - .5) * 0.42;
      const dx = Math.cos(ba + 1.57) * lean, dz = Math.sin(ba + 1.57) * lean;
      const tx = bx + dx * hh * 0.6, tz = bz + dz * hh * 0.6;
      const px = -Math.sin(ba), pz = Math.cos(ba);   // 叶面法向的横向

      // 0 左下 1 右下 2 右上 3 左上
      const put = (X, Y, Z, c) => {
        verts[vo * 3] = X; verts[vo * 3 + 1] = Y; verts[vo * 3 + 2] = Z;
        cols[vo * 3] = c.r; cols[vo * 3 + 1] = c.g; cols[vo * 3 + 2] = c.b;
        vo++;
      };
      put(bx - px * w0, y, bz - pz * w0, cBase);
      put(bx + px * w0, y, bz + pz * w0, cBase);
      put(tx + px * w1, y + hh, tz + pz * w1, cTip);
      put(tx - px * w1, y + hh, tz - pz * w1, cTip);
      const o = vo - 4;
      idx[io++] = o; idx[io++] = o + 1; idx[io++] = o + 2;
      idx[io++] = o; idx[io++] = o + 2; idx[io++] = o + 3;
    }
    placed++;
  }

  const geo = new three.BufferGeometry();
  geo.setAttribute('position', new three.BufferAttribute(verts.subarray(0, vo * 3), 3));
  geo.setAttribute('color',    new three.BufferAttribute(cols.subarray(0, vo * 3), 3));
  geo.setIndex(new three.BufferAttribute(idx.subarray(0, io), 1));
  geo.computeVertexNormals();

  this.grassMat = new three.MeshStandardMaterial({
    vertexColors: true, roughness: .95, metalness: 0,
    side: three.DoubleSide
  });
  FC.applySeason(this.grassMat, 'ground');
  this.grass = new three.Mesh(geo, this.grassMat);
  this.grass.castShadow = false;      // 草不投影，省性能
  this.grass.receiveShadow = true;
  this.grass.name = 'grass';
  this.group.add(this.grass);

  // 记录原始位置用于风动
  this.grassGeo = geo;
};

/* ============================================================ */
/* 岩石 */
FC.Terrain.prototype.buildRocks = function () {
  const three = FC.THREE;
  const geos = [];
  const rng = FC.rng(5150);
  const count = this.quality === 'low' ? 22 : 48;
  for (let i = 0; i < count; i++) {
    const a = rng() * Math.PI * 2;
    const r = 7 + Math.pow(rng(), .7) * 42;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (FC.blocked(x, z)) continue;
    if (this.distToPath(x, z) < 1.3) continue;
    const s = 0.4 + rng() * 1.55;
    const g = new three.IcosahedronGeometry(s, 0);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      p.setXYZ(k, p.getX(k) * (1 + (rng() - .5) * .5),
                  p.getY(k) * (0.52 + rng() * .5),
                  p.getZ(k) * (1 + (rng() - .5) * .5));
    }
    g.computeVertexNormals();
    FC.place(g, x, FC.terrainHeight(x, z) + s * 0.24, z, 1, rng() * 6.28);
    FC.tintGeo(g, rng() < .45 ? '#7f7a6e' : (rng() < .6 ? '#8e897c' : '#6d6a60'));
    geos.push(g);
  }
  if (!geos.length) return;
  const m = new three.Mesh(FC.mergeGeos(geos), FC.matVertex({ rough: .98 }));
  m.castShadow = true; m.receiveShadow = true;
  this.group.add(m);
  // 岩石上覆的青苔
  const moss = [];
  const rng2 = FC.rng(5151);
  for (let i = 0; i < (this.quality === 'low' ? 8 : 20); i++) {
    const a = rng2() * Math.PI * 2;
    const r = 8 + rng2() * 34;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (FC.blocked(x, z)) continue;
    const g = FC.blob(0.32 + rng2() * 0.42, 0, .5, '#4f7434');
    FC.place(g, x, FC.terrainHeight(x, z) + 0.05, z, 1, rng2() * 6.28);
    moss.push(g);
  }
  if (moss.length) {
    const mm = new three.Mesh(FC.mergeGeos(moss), FC.matVertex({ rough: .96 }));
    mm.receiveShadow = true; this.group.add(mm);
  }
};

/* ============================================================ */
/* 池塘：低多边形水面 + 着色器涟漪（颜色跟随天气） */
FC.Terrain.prototype.buildPond = function () {
  const three = FC.THREE;
  const P = FC.POND;

  /* ---------- 用水位高度反求真实岸线半径 ----------
     ⚠️ 这是"水面看起来像水"的关键：水面圆盘必须**正好撑到岸线**。
        硬编码半径（旧值 r+0.5）一旦和地形的凹陷不匹配，就会
        要么埋进岸里（只露一小块），要么在岸上摊出一圈"陆上水皮"。
        做法：沿若干方向从中心向外走，找到 terrainHeight 第一次
        升到水位以上的半径，取这些半径的平滑值。 */
  const WATER_Y = -0.62;
  let sumR = 0, cnt = 0;
  const dirs = 24;
  for (let i = 0; i < dirs; i++) {
    const a = (i / dirs) * Math.PI * 2;
    const cx = Math.cos(a), cz = Math.sin(a);
    let hit = 0;
    for (let d = 0.6; d < 13; d += 0.2) {
      if (FC.terrainHeight(P.x + cx * d, P.z + cz * d) >= WATER_Y) { hit = d; break; }
    }
    if (hit > 0) { sumR += hit; cnt++; }
  }
  const edgeR = cnt ? (sumR / cnt) : P.r;      // 平均岸线半径
  const meshR = edgeR + 0.35;                   // 稍微压过岸线一点，别露出缝隙

  const geo = new three.CircleGeometry(Math.max(3.4, meshR), 26, 1);
  geo.rotateX(-Math.PI / 2);
  // 边界不规则化
  const pos = geo.attributes.position;
  const rng = FC.rng(9911);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const d = Math.hypot(x, z);
    if (d > 0.1) {
      const k = 1 + (rng() - .5) * 0.22;
      pos.setX(i, x * k); pos.setZ(i, z * k);
    }
  }
  geo.computeVertexNormals();

  this.waterMat = new three.ShaderMaterial({
    uniforms: {
      uTime:     { value: 0 },
      uDeep:     { value: new three.Color('#1d3b3a') },
      uShallow:  { value: new three.Color('#3d6b62') },
      uSky:      { value: new three.Color('#9dc6e0') },
      uRipple:   { value: 1 },
      uRain:     { value: 0 }
    },
    vertexShader: `
      uniform float uTime, uRipple;
      varying vec3 vPos;
      varying vec3 vN;
      void main(){
        vec3 p = position;
        p.y += sin(p.x * 1.5 + uTime * 1.15) * 0.035 * uRipple
             + sin(p.z * 1.9 - uTime * 0.86) * 0.030 * uRipple;
        vPos = p;
        // 解析法线
        float e = 0.35;
        vec3 tx = vec3(1.0, 0.0, 0.0);
        vec3 tz = vec3(0.0, 0.0, 1.0);
        float dx = (sin((p.x+e)*1.5 + uTime*1.15) - sin((p.x-e)*1.5 + uTime*1.15)) * 0.5 / e * 0.035 * uRipple;
        float dz = (sin((p.z+e)*1.9 - uTime*0.86) - sin((p.z-e)*1.9 - uTime*0.86)) * 0.5 / e * 0.030 * uRipple;
        vN = normalize(vec3(-dx, 1.0, -dz));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uDeep, uShallow, uSky;
      uniform float uTime, uRain;
      varying vec3 vPos;
      varying vec3 vN;
      void main(){
        vec3 n = normalize(vN);
        /* ⚠️ 旧写法用 pow(1-n.y, 2.2) 做菲涅尔：水面近乎水平 → n.y≈1 →
           菲涅尔≈0 → 天光反射几乎为零，水面永远是块深色板子。
           真水的特征恰恰相反：斜看时反光最强。这里改用"掠射角"判据，
           保证在正常的岸上视角就能看到一层明亮天光。 */
        vec3 V = normalize(cameraPosition - vPos);
        float fres = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 3.0);
        vec3 col = mix(uDeep, uShallow, clamp(n.y * 0.5 + 0.42, 0.0, 1.0));
        // 天光：基础 0.10 打底，掠射角再叠加 —— 有"亮面"但不过曝
        col = mix(col, uSky, clamp(0.10 + fres * 0.78, 0.0, 0.62));
        // 细碎波光（静态也有一点点，避免整片死板）
        float sp = sin(vPos.x * 2.3 + uTime * 0.9) * sin(vPos.z * 2.7 - uTime * 0.7);
        col += vec3(0.035) * max(0.0, sp);
        // 雨点涟漪环
        float rip = sin(vPos.x * 5.2 + uTime * 3.0) * sin(vPos.z * 5.6 - uTime * 2.4);
        col += vec3(0.09) * max(0.0, rip) * uRain;
        gl_FragColor = vec4(col, 0.92);
      }`,
    transparent: true,
    side: three.DoubleSide
  });
  this.water = new three.Mesh(geo, this.waterMat);
  // 水位与"岸线反求"用的是同一个值，改这里要同步上面 buildPond 的 WATER_Y
  this.water.position.set(P.x, WATER_Y, P.z);
  // 只做轻微压扁（0.94），保留自然形状；不再大幅压成椭圆
  this.water.scale.set(1, 1, 0.94);
  this.water.renderOrder = 1;
  this.group.add(this.water);
};

/* ============================================================ */
/* 河流：沿蜿蜒中心线铺一条低模水面（顶点起伏模拟流动） */
FC.Terrain.prototype.buildRiver = function () {
  const three = FC.THREE;
  const R = FC.RIVER;
  // 河面：沿中心线每 2m 一个横截面，横向 7 个采样点，覆盖 z ∈ [z0, z1]
  const verts = [], idx = [];
  const Z0 = R.z0, Z1 = R.z1, STEP = 2.2, COLS = 7;
  let row = 0;
  for (let z = Z0; z <= Z1; z += STEP, row++) {
    const cx = R.riverX(z);
    for (let k = 0; k < COLS; k++) {
      const t = k / (COLS - 1);                      // 0~1 横向
      const x = cx + (t - 0.5) * 2 * (R.halfW + 0.7); // 稍微盖过岸线
      // 河面横向边缘略微翘起，插入岸里避免露缝
      const edge = Math.abs(t - 0.5) * 2;            // 0 中心 → 1 边缘
      const y = R.waterY + edge * edge * 0.55;
      verts.push(x, y, z + (row % 2) * 0.4);         // 行间错位，破整齐感
    }
  }
  const cols = Math.round((Z1 - Z0) / STEP);
  for (let r = 0; r < cols; r++) {
    for (let k = 0; k < COLS - 1; k++) {
      const a = r * COLS + k, b = a + COLS;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geo = new three.BufferGeometry();
  geo.setAttribute('position', new three.Float32BufferAttribute(verts, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  // 水流方向 = 沿 z 轴（河道南北走向）
  this.riverMat = new three.ShaderMaterial({
    uniforms: {
      uTime:   { value: 0 },
      uDeep:   { value: new three.Color('#1e4f48') },
      uLite:   { value: new three.Color('#63a08a') },
      uSky:    { value: new three.Color('#9dc6e0') },
      uSun:    { value: 0 },       // 黄昏暖霞在河面的强度（0~1）
      uFlow:   { value: 1 },       // 流速视觉倍率
      uRain:   { value: 0 }
    },
    vertexShader: `
      uniform float uTime, uFlow;
      varying vec3 vPos;
      varying vec3 vN;
      void main(){
        vec3 p = position;
        // 流动：沿 -z 方向推进的两列波 + 横向小涟漪
        float flow = p.z * 0.55 + uTime * 2.3 * uFlow;
        p.y += sin(flow * 2.1 + p.x * 1.3) * 0.045
             + sin(flow * 3.7 - p.x * 2.2) * 0.028
             + sin(p.x * 3.1 + uTime * 1.4) * 0.018;
        vPos = p;
        float e = 0.3;
        float f = p.z * 0.55 + uTime * 2.3 * uFlow;
        float dx = (sin(f*2.1+(p.x+e)*1.3)-sin(f*2.1+(p.x-e)*1.3)) * 0.045 * 0.5 / e;
        float dy = (sin((p.z+e)*0.55*2.1+uTime*2.3*uFlow)-sin((p.z-e)*0.55*2.1+uTime*2.3*uFlow)) * 0.045 * 0.275 / e;
        vN = normalize(vec3(-dx, 1.0, -dy));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uDeep, uLite, uSky;
      uniform float uTime, uRain, uSun;
      varying vec3 vPos;
      varying vec3 vN;
      void main(){
        vec3 n = normalize(vN);
        /* ⚠️ 同池塘：用"掠射角"而不是 n.y 做菲涅尔，
           否则正对河面看时天光反射为 0，河水是块死板的深色板。 */
        vec3 V = normalize(cameraPosition - vPos);
        float fres = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 2.6);
        vec3 col = mix(uDeep, uLite, clamp(n.y * 0.35 + 0.34, 0.0, 1.0));
        // 天光：基础 0.10 打底 + 掠射角叠加，河面始终有"亮带"但不过曝
        col = mix(col, uSky, clamp(0.10 + fres * 0.82, 0.0, 0.60));

        // 流动高光条（模拟阳光在水面拉出的亮带）
        float sparkle = sin(vPos.z * 2.2 - uTime * 3.4 + sin(vPos.x * 1.7 + uTime) * 1.4);
        col += vec3(0.10, 0.11, 0.09) * max(0.0, sparkle) * (0.5 + fres);

        /* —— 黄昏碎金：沿河道方向铺一层宽窄不匀的暖金反光带 ——
           四道频率不同的正弦叠加 + 缓慢漂移，避免"整齐的网格"。
           ① 宽缓的长波：整条河的暖色基调
           ② 中频：拉出成片的金色反光斑
           ③ 细高频：碎金闪烁颗粒 */
        float g1 = sin(vPos.z * 0.42 - uTime * 0.62);
        float g2 = sin(vPos.z * 1.06 + vPos.x * 0.75 - uTime * 1.02);
        float g3 = sin(vPos.z * 2.35 - vPos.x * 0.55 - uTime * 1.55);
        float g4 = sin(vPos.z * 5.1  + vPos.x * 1.9  - uTime * 2.4);
        float gold = max(0.0, g1 * 0.42 + g2 * 0.30 + g3 * 0.22 + g4 * 0.16);
        gold = pow(gold, 1.25);
        vec3 goldCol = vec3(1.00, 0.70, 0.36);
        col += goldCol * gold * uSun * (0.55 + fres * 2.4);

        // 暖霞整体染色：让河面在水天相接处呈现暮色
        col = mix(col, goldCol * 0.80, uSun * 0.42 * (0.30 + fres));

        // 雨点打在河面的细碎环纹
        float rip = sin(vPos.x * 7.3 + uTime * 5.1) * sin(vPos.z * 8.1 - uTime * 4.6);
        col += vec3(0.10) * max(0.0, rip) * uRain * 1.4;

        // 透明度：越靠近俯视中心越透，斜看反光更实（露出水下的鱼）
        float see = clamp(n.y * 1.1 - 0.25, 0.0, 1.0);
        float a = mix(0.94, 0.62, see);
        gl_FragColor = vec4(col, a);
      }`,
    transparent: true,
    side: three.DoubleSide
  });
  this.river = new three.Mesh(geo, this.riverMat);
  this.river.renderOrder = 1;
  this.river.receiveShadow = false;
  this.group.add(this.river);

  // 岸边一排卵石（顺河走，隔几个随机丢）
  const stones = [];
  const rng = FC.rng(4711);
  for (let z = Z0 + 1.5; z < Z1 - 1.5; z += 1.1) {
    if (rng() < 0.55) continue;
    const side = rng() < 0.5 ? -1 : 1;
    const off = R.halfW + R.bankW * (0.15 + rng() * 0.75);
    const x = R.riverX(z) + side * off;
    if (FC.blocked(x, z)) continue;
    const s = 0.14 + rng() * 0.30;
    const g = new three.IcosahedronGeometry(s, 0);
    const p = g.attributes.position;
    for (let k = 0; k < p.count; k++) {
      p.setXYZ(k, p.getX(k) * (1 + (rng() - .5) * .4), p.getY(k) * 0.55, p.getZ(k) * (1 + (rng() - .5) * .4));
    }
    g.computeVertexNormals();
    FC.place(g, x, FC.terrainHeight(x, z) + s * 0.18, z, 1, rng() * 6.28);
    FC.tintGeo(g, rng() < .5 ? '#8d8678' : '#77705f');
    stones.push(g);
  }
  if (stones.length) {
    const m = new three.Mesh(FC.mergeGeos(stones), FC.matVertex({ rough: .97 }));
    m.castShadow = true; m.receiveShadow = true;
    this.group.add(m);
  }
};

/* ============================================================ */
/* 拱桥：跨在河上（z = bridgeZ）
   结构：半圆石拱圈（切向砌块）+ 拱肩挡墙 + 两端落岸的桥面 + 石栏杆
   关键：桥面高度沿 x 用"两端贴岸 + 中央抛物线起拱"剖面，保证端头真的落在岸坡上 */
FC.Terrain.prototype.buildBridge = function () {
  const three = FC.THREE;
  const R = FC.RIVER;
  const zB = R.bridgeZ;
  const cx0 = R.riverX(zB);

  // 桥全长：稍多于（水面半宽 + 岸坡带宽），端头正好压在两岸岸顶
  const span = (R.halfW + R.bankW + 0.9) * 2;
  const deckW = 2.3;                                   // 桥面宽
  const xL = cx0 - span / 2, xR = cx0 + span / 2;
  const yL = FC.terrainHeight(xL, zB);                 // 西端（空地一侧）岸面高
  const yR = FC.terrainHeight(xR, zB);                 // 东端（丘陵一侧）岸面高
  const rise = 1.1;                                    // 中央拱起量
  // 桥面顶面标高：两端贴岸，中央抛物线起拱（u∈[0,1] 沿桥长）
  const deckTop = u => yL + (yR - yL) * u + rise * 4 * u * (1 - u);

  // 拱圈：半圆，起拱线略高于水面
  const rA = R.halfW;                                  // 拱圈中线半径
  const yC = R.waterY + 0.07;                          // 起拱线标高
  const ringT = 0.5;                                   // 拱圈厚度
  const rOut = rA + ringT / 2, rIn = rA - ringT / 2;

  const geos = [];
  const STONE = ['#9a9284', '#8b8375', '#a29a8a'];
  const LITE  = '#b0a898';

  /* —— 拱圈：沿半圆砌一圈切向石块 —— */
  const arcSeg = 15;
  for (let i = 0; i < arcSeg; i++) {
    const a0 = Math.PI * (i / arcSeg), a1 = Math.PI * ((i + 1) / arcSeg);
    const am = (a0 + a1) / 2;
    const arcLen = (a1 - a0) * rA * 1.06;
    const block = new three.BoxGeometry(arcLen, ringT, deckW * 0.92);
    FC.tintGeo(block, STONE[i % STONE.length]);
    // 先绕 Z 转 (am + π/2)，把盒子的长边（局部 x）摆到圆的切线方向
    const m4 = new three.Matrix4().makeRotationZ(am + Math.PI / 2);
    m4.setPosition(cx0 + Math.cos(am) * rA, yC + Math.sin(am) * rA, zB);
    block.applyMatrix4(m4);
    geos.push(block);
  }
  /* 拱脚墩石：两端起拱处压两块大方石 */
  [-1, 1].forEach(s => {
    const bx = cx0 + s * rA;
    const b = new three.BoxGeometry(1.1, 1.3, deckW * 0.96);
    FC.tintGeo(b, STONE[1]);
    FC.place(b, bx, yC - 0.25, zB, 1, 0);
    geos.push(b);
  });

  /* —— 拱肩挡墙 + 桥面：逐段生成，墙填充拱圈/地面与桥面底之间的空隙 —— */
  const deckSegs = 11;
  const slabT = 0.24;
  for (let i = 0; i < deckSegs; i++) {
    const u0 = i / deckSegs, u1 = (i + 1) / deckSegs;
    const um = (u0 + u1) / 2;
    const x0 = cx0 - span / 2 + span * u0, x1 = cx0 - span / 2 + span * u1;
    const xm = (x0 + x1) / 2;
    const top = deckTop(um);
    const deckBot = top - slabT;

    /* 挡墙：底边取"拱圈外弧顶"或"自然地坪"，两者取上包络 */
    const dx = Math.abs(xm - cx0);
    let bottom;
    if (dx <= rOut) {
      bottom = yC + Math.sqrt(Math.max(0.01, rOut * rOut - dx * dx));
    } else {
      bottom = Math.min(FC.terrainHeight(xm, zB), deckBot - 0.05);
    }
    if (deckBot - bottom > 0.06) {
      const wall = new three.BoxGeometry((x1 - x0) * 1.01, deckBot - bottom, deckW * 0.95);
      FC.tintGeo(wall, STONE[(i + 2) % 3]);
      FC.place(wall, xm, (deckBot + bottom) / 2, zB, 1, 0);
      geos.push(wall);
    }

    /* 桥面板 */
    const slab = new three.BoxGeometry((x1 - x0) * 1.04, slabT, deckW);
    FC.tintGeo(slab, STONE[(i + 1) % 3]);
    FC.place(slab, xm, top - slabT / 2, zB, 1, 0);
    geos.push(slab);

    /* 桥面边缘压顶石（浅色窄条，增加石桥质感） */
    for (let side = -1; side <= 1; side += 2) {
      const cop = new three.BoxGeometry((x1 - x0) * 1.02, 0.09, 0.20);
      FC.tintGeo(cop, LITE);
      FC.place(cop, xm, top + 0.04, zB + side * (deckW / 2 - 0.10), 1, 0);
      geos.push(cop);
    }
  }

  /* —— 栏杆：桥面两侧矮柱 + 扶手（贴合桥面曲线） —— */
  for (let side = -1; side <= 1; side += 2) {
    const posts = 8;
    const zR = zB + side * (deckW / 2 - 0.12);
    for (let i = 0; i <= posts; i++) {
      const u = i / posts;
      const x = cx0 - span / 2 + span * u;
      const top = deckTop(u);
      const post = new three.CylinderGeometry(0.075, 0.09, 0.52, 6);
      FC.tintGeo(post, '#8b8375');
      FC.place(post, x, top + 0.28, zR, 1, 0);
      geos.push(post);
      if (i % 2 === 0) {
        const ball = new three.SphereGeometry(0.105, 6, 4);
        FC.tintGeo(ball, '#a89f8d');
        FC.place(ball, x, top + 0.58, zR, 1, 0);
        geos.push(ball);
      }
    }
    // 扶手：分 5 段折线贴桥面坡度
    for (let i = 0; i < 5; i++) {
      const u0 = i / 5, u1 = (i + 1) / 5;
      const x0 = cx0 - span / 2 + span * u0, x1 = cx0 - span / 2 + span * u1;
      const xm = (x0 + x1) / 2;
      const ym = (deckTop(u0) + deckTop(u1)) / 2 + 0.52;
      const segLen = Math.hypot(x1 - x0, deckTop(u1) - deckTop(u0)) * 1.02;
      const slope = Math.atan2(deckTop(u1) - deckTop(u0), x1 - x0);
      const rail = new three.BoxGeometry(segLen, 0.07, 0.10);
      FC.tintGeo(rail, '#9a9284');
      // 先绕 Z 倾斜，再平移到目标位置
      const mr = new three.Matrix4().makeRotationZ(slope);
      mr.setPosition(xm, ym, zR);
      rail.applyMatrix4(mr);
      geos.push(rail);
    }
  }

  /* —— 两端引桥护坡石（压住桥台与岸坡交界） —— */
  [-1, 1].forEach(s => {
    const x = cx0 + s * (span / 2 + 0.3);
    const y = FC.terrainHeight(x, zB);
    for (let k = 0; k < 4; k++) {
      const st = new three.IcosahedronGeometry(0.26 + (k % 2) * 0.14, 0);
      FC.tintGeo(st, STONE[k % 3]);
      FC.place(st, x + s * k * 0.32, y + 0.08, zB + (k - 1.5) * 0.5, 1, k * 1.3);
      geos.push(st);
    }
  });

  const m = new three.Mesh(FC.mergeGeos(geos), FC.matVertex({ rough: .94 }));
  m.castShadow = true; m.receiveShadow = true;
  this.group.add(m);
  this.bridge = m;

  // 供生物/音频使用的取水点与桥面信息
  this.bridgeInfo = { x: cx0, z: zB, span, deckY: deckTop(0.5), deckW, yL, yR, deckTop };

  /* 桥上的石灯（夜景重点） */
  this.buildBridgeLamps();
};

/* ============================================================ */
/* 桥上石灯：挂在桥面栏杆柱头上，随天色自动点亮
   ⚠️ 桥离小屋较远、相机经常隔水远看，所以灯要"看得见"：
      自发光球 + 一层暖色光晕 sprite（放大到 1.5~3）+ 两端各一盏点光。
      灯架几何体合并成单个 mesh，省 draw call。 */
FC.Terrain.prototype.buildBridgeLamps = function () {
  const three = FC.THREE;
  const B = this.bridgeInfo;
  if (!B || !B.deckTop) return;
  const DECK_W = B.deckW;

  this.bridgeLamps = [];

  /* 灯位：沿桥长取 3 个点（两端 + 正中央），两侧对称 → 共 6 盏 */
  const us = [0.06, 0.5, 0.94];
  const spots = [];
  us.forEach(u => {
    const x = B.x - B.span / 2 + B.span * u;
    const top = B.deckTop(u);
    spots.push({ x, y: top, u });
  });

  const lampParts = [];   // 石制灯架合并成一个 mesh（省 draw call）
  spots.forEach((s, si) => {
    [-1, 1].forEach(side => {
      const z = B.z + side * (DECK_W / 2 - 0.10);
      // 立柱顶的球头 → 灯笼挂在它下面一点
      const hangY = s.y + 0.50;

      // —— 灯架（石制 + 深色金属灯身）——
      const arm = new three.CylinderGeometry(0.012, 0.012, 0.26, 5);
      arm.translate(s.x, hangY + 0.13, z);
      FC.tintGeo(arm, '#2f2a24');
      lampParts.push(arm);

      // 灯罩（小伞形，暖色半透）
      const shade = new three.ConeGeometry(0.115, 0.13, 6, 1, true);
      shade.translate(s.x, hangY + 0.04, z);
      FC.tintGeo(shade, '#332d24');
      lampParts.push(shade);

      // 灯身底座
      const base = new three.CylinderGeometry(0.052, 0.062, 0.045, 6);
      base.translate(s.x, hangY - 0.145, z);
      FC.tintGeo(base, '#2f2a24');
      lampParts.push(base);

      // —— 灯泡（自发光球，稍大一圈，远处也能看见）——
      const glassMat = new three.MeshStandardMaterial({
        color: '#fff0a8', emissive: new three.Color('#ffd733'), emissiveIntensity: 0,
        roughness: .30, metalness: 0, transparent: true, opacity: .96
      });
      const bulb = new three.Mesh(new three.SphereGeometry(0.072, 8, 6), glassMat);
      bulb.position.set(s.x, hangY - 0.07, z);
      this.group.add(bulb);

      // —— 光晕 sprite（隔水远看时主要靠它看见灯）——
      const glow = new three.Sprite(new three.SpriteMaterial({
        map: FC.makeGlowTexture(), color: new three.Color('#ffe066'),
        transparent: true, opacity: 0, blending: three.AdditiveBlending, depthWrite: false
      }));
      glow.scale.set(1.5, 1.5, 1);
      glow.position.set(s.x, hangY - 0.07, z);
      this.group.add(glow);

      // —— 点光：只给两端两站（共 4 盏），控制场景光源总数 ——
      let light = null;
      if (this.quality !== 'low' && si !== 1) {
        light = new three.PointLight(new three.Color('#ffd94f'), 0, 6.4, 2.0);
        light.position.set(s.x, hangY - 0.09, z);
        this.group.add(light);
      }

      this.bridgeLamps.push({ glassMat, glow, light, phase: (si * 2 + (side > 0 ? 1 : 0)) * 1.3 });
    });
  });

  const frameMesh = new three.Mesh(FC.mergeGeos(lampParts), FC.matVertex({ rough: .82 }));
  frameMesh.castShadow = true;
  this.group.add(frameMesh);
};

/* ============================================================ */
/* 水草：河道两岸水线内外，长条叶随"水流+风"摆动（复用全局风 uniform） */
FC.Terrain.prototype.buildRiverWeeds = function () {
  const three = FC.THREE;
  const R = FC.RIVER;
  const N = this.quality === 'low' ? 60 : 150;
  const verts = [], cols = [], idx = [];
  const rng = FC.rng(8264);
  const c1 = new three.Color('#2f5d3a'), c2 = new three.Color('#4a7d4a'), c3 = new three.Color('#5f9455');
  let vo = 0;
  let placed = 0, guard = 0;
  while (placed < N && guard < N * 20) {
    guard++;
    const z = R.z0 + 1.2 + rng() * (R.z1 - R.z0 - 2.4);
    const side = rng() < 0.5 ? -1 : 1;
    // 水线内外：off ∈ [-0.5(水下) ~ +1.2(湿岸)]
    const offF = -0.35 + rng() * 1.45;
    const x = R.riverX(z) + side * (R.halfW + offF);
    const y = FC.terrainHeight(x, z);
    // 水下的要贴河床，岸上的贴地面 —— terrainHeight 已保证
    if (y > R.waterY + 0.75) continue;            // 太高处的不要（限制了只在岸边一条带）
    const scale = 0.8 + rng() * 1.0;
    const clumps = 2 + (rng() * 2 | 0);
    for (let b = 0; b < clumps; b++) {
      const ba = rng() * 6.28;
      const bx = x + Math.cos(ba) * 0.14, bz = z + Math.sin(ba) * 0.14;
      const hh = (0.35 + rng() * 0.5) * scale;
      const w0 = 0.035 * scale;
      const lean = (rng() - .5) * 0.5;
      const dx = Math.cos(ba + 1.57) * lean, dz = Math.sin(ba + 1.57) * lean;
      const tx = bx + dx * hh, tz = bz + dz * hh;
      const px = -Math.sin(ba), pz = Math.cos(ba);
      const c = rng() < .4 ? c1 : (rng() < .7 ? c2 : c3);
      const cTip = c.clone().offsetHSL(0.01, 0, 0.12);
      const put = (X, Y, Z, C) => {
        verts.push(X, Y, Z);
        cols.push(C.r, C.g, C.b);
        vo++;
      };
      put(bx - px * w0, y, bz - pz * w0, c);
      put(bx + px * w0, y, bz + pz * w0, c);
      put(tx + px * w0 * 0.2, y + hh, tz + pz * w0 * 0.2, cTip);
      put(tx - px * w0 * 0.2, y + hh, tz - pz * w0 * 0.2, cTip);
      const o = vo - 4;
      idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    }
    placed++;
  }
  const geo = new three.BufferGeometry();
  geo.setAttribute('position', new three.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new three.Float32BufferAttribute(cols, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  // 水草的摆动：与草甸同一套全局风 uniform，但相位用顶点 xz —— 顶点风注入方式一致即可
  this.weedMat = new three.MeshStandardMaterial({
    vertexColors: true, roughness: .9, metalness: 0, side: three.DoubleSide
  });
  FC.applyWind(this.weedMat, 0.5, 1.7, -0.6, 0.5);   // 幅度中等，水边柔摆
  const m = new three.Mesh(geo, this.weedMat);
  m.receiveShadow = true;
  this.group.add(m);
};

/* ============================================================ */
/* 蘑菇 / 蕨类 / 倒木：靠近小屋与路径的细节 */
FC.Terrain.prototype.buildDetails = function () {
  const three = FC.THREE;
  const rng = FC.rng(3701);

  /* --- 蘑菇 --- */
  const shrooms = [];
  const CAP = ['#c94a3c', '#d9694a', '#e0cdb4', '#8d5a3c'];
  for (let i = 0; i < (this.quality === 'low' ? 14 : 34); i++) {
    const a = rng() * 6.28, r = 4 + rng() * 30;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (FC.blocked(x, z)) continue;
    if (this.distToPath(x, z) < 1.0) continue;
    const y = FC.terrainHeight(x, z);
    const s = 0.6 + rng() * 0.9;
    const stem = new three.CylinderGeometry(0.055 * s, 0.075 * s, 0.26 * s, 6);
    FC.place(stem, x, y + 0.13 * s, z, 1, rng() * 6.28);
    FC.tintGeo(stem, '#e8dcc4');
    shrooms.push(stem);
    const cap = new three.SphereGeometry(0.16 * s, 7, 4, 0, 6.28, 0, Math.PI * 0.54);
    FC.place(cap, x, y + 0.27 * s, z, 1, rng() * 6.28);
    FC.tintGeo(cap, CAP[(rng() * CAP.length) | 0]);
    shrooms.push(cap);
  }
  if (shrooms.length) {
    const m = new three.Mesh(FC.mergeGeos(shrooms), FC.matVertex({ rough: .88 }));
    m.castShadow = true; m.receiveShadow = true;
    this.group.add(m);
  }

  /* --- 蕨类 / 大叶杂草（比草更高更有形） --- */
  const ferns = [];
  const rng3 = FC.rng(3702);
  for (let i = 0; i < (this.quality === 'low' ? 26 : 62); i++) {
    const a = rng3() * 6.28, r = 4.5 + Math.pow(rng3(), .7) * 36;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (FC.blocked(x, z)) continue;
    if (this.distToPath(x, z) < 1.15) continue;
    const y = FC.terrainHeight(x, z);
    const s = 0.7 + rng3() * 0.9;
    for (let b = 0; b < 5; b++) {
      const ba = (b / 5) * 6.28 + rng3() * 0.6;
      const leaf = new three.ConeGeometry(0.13 * s, 0.85 * s, 3);
      const g = leaf.clone();
      FC.place(g, x + Math.cos(ba) * 0.1, y + 0.36 * s, z + Math.sin(ba) * 0.1, 1, 0, 0);
      // 向外张开
      const m4 = new three.Matrix4().makeRotationAxis(new three.Vector3(Math.cos(ba), 0, Math.sin(ba)).cross(new three.Vector3(0, 1, 0)).normalize(), 0.62);
      g.applyMatrix4(m4);
      g.translate(Math.cos(ba) * 0.18 * s, 0, Math.sin(ba) * 0.18 * s);
      FC.tintGeo(g, rng3() < .5 ? '#3f6b30' : '#4d7a38');
      ferns.push(g);
    }
  }
  if (ferns.length) {
    const m = new three.Mesh(FC.mergeGeos(ferns), FC.matVertex({ rough: .95 }));
    m.castShadow = true;
    this.group.add(m);
  }

  /* --- 倒木 --- */
  const logs = [];
  const rng4 = FC.rng(3703);
  for (let i = 0; i < 5; i++) {
    const a = 0.4 + rng4() * 5.6, r = 15 + rng4() * 24;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (FC.blocked(x, z)) continue;
    // 别把倒木丢进玫瑰花海和主路上（会显得像泥堆）
    if (FC.inClearing(x, z, 1.05)) continue;
    if (this.distToPath(x, z) < 2.6) continue;
    const len = 2.8 + rng4() * 2.6, rad = 0.22 + rng4() * 0.16;
    const g = new three.CylinderGeometry(rad * 0.86, rad, len, 8);
    g.rotateZ(Math.PI / 2);
    const ry = rng4() * 3.14;
    const m4 = new three.Matrix4().makeRotationY(ry);
    g.applyMatrix4(m4);
    g.translate(x, FC.terrainHeight(x, z) + rad * 0.85, z);
    FC.tintGeo(g, '#6b5238');
    logs.push(g);
    // 苔藓
    for (let k = 0; k < 4; k++) {
      const t = (rng4() - .5) * len * 0.8;
      const mg = FC.blob(rad * (0.5 + rng4() * .5), 0, .5, '#51793a');
      FC.place(mg, x + Math.cos(ry) * t, FC.terrainHeight(x, z) + rad * 1.35, z - Math.sin(ry) * t, 1, rng4() * 6.28);
      logs.push(mg);
    }
  }
  if (logs.length) {
    const m = new three.Mesh(FC.mergeGeos(logs), FC.matVertex({ rough: .97 }));
    m.castShadow = true; m.receiveShadow = true;
    this.group.add(m);
  }
};

/* ============================================================
   新地标①：老石井（西侧林间）
   井台 = 一圈立砌的石头 + 木质辘轳架，井口是真正的洞（不是贴图）。
   ============================================================ */
FC.Terrain.prototype.buildWell = function () {
  const three = FC.THREE;
  const W = FC.WELL;
  const baseY = FC.terrainHeight(W.x, W.z);
  const stones = [], woods = [];
  const rng = FC.rng(5501);

  const R = 1.05;                    // 井口半径
  const WALL_H = 0.98;               // 井圈高出地面的高度
  const seg = 14;

  /* ⚠️ 关键结构认知：地面是一整块平面，"往地下挖"是看不到的
     —— 井底、井壁、井水若都放在 baseY 以下，从井口俯视只会看到
     绿色地面把井口糊住（实测就是这个现象）。
     所以井必须是**立在地面之上的实心石砌圆筒**：
       井圈：baseY → baseY+WALL_H（实心，挡光）
       井水：baseY + 0.30（在地面以上，俯视就能看见水面）
       井壁内侧：水面到井圈顶之间的一段深色石壁
     这样从井口往下看 = 一圈石沿 + 一汪深色的水。 */
  const WATER_UP = 0.30;             // 水面高出地面的量
  const waterY = baseY + WATER_UP;

  // 实体井壁：从地面立到井圈顶的实心石筒（挡住外侧石块之间的缝）
  const core = new three.CylinderGeometry(R - 0.03, R + 0.01, WALL_H, seg, 1, true);
  FC.place(core, W.x, baseY + WALL_H * 0.5, W.z, 1, 0);
  FC.tintGeo(core, '#7b756e');
  stones.push(core);

  // 外侧：立砌石块（一块一块竖直贴上去，拼出手砌感）
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * 6.28;
    const hh = WALL_H * (0.72 + rng() * 0.24);
    const mx = W.x + Math.cos(a) * (R + 0.035), mz = W.z + Math.sin(a) * (R + 0.035);
    // ⚠️ 竖直砌块：起点与终点同一 xz，不然会斜成螺旋状
    FC.strut(stones, mx, baseY - 0.05, mz, mx, baseY + hh, mz, 0.175 + rng() * 0.04,
             rng() < .5 ? '#96908a' : '#837d77');
  }
  // 内侧：水面之下的深色石壁（井水的"盆"，让水面有依托、不悬空）
  const innerH = (waterY + 0.10) - baseY;
  for (let i = 0; i < seg; i++) {
    const a = (i / seg) * 6.28;
    const g = new three.BoxGeometry(2 * Math.PI * (R - 0.06) / seg * 1.06, innerH, 0.09);
    FC.place(g, W.x + Math.cos(a) * (R - 0.075), baseY + innerH * 0.5,
             W.z + Math.sin(a) * (R - 0.075), 1, -a + Math.PI / 2);
    FC.tintGeo(g, i % 2 ? '#30302c' : '#3a3934');
    stones.push(g);
  }
  // 井底（水面之下的一块暗盘，防"看穿到地面"）
  const bed = new three.CircleGeometry(R - 0.05, seg + 4, 1);
  bed.rotateX(-Math.PI / 2);
  FC.place(bed, W.x, baseY + 0.04, W.z, 1, 0);
  FC.tintGeo(bed, '#24241f');
  stones.push(bed);
  // 井圈顶面的压顶石（把内侧板压住，形成完整的"沿"）
  const cap = new three.TorusGeometry(R - 0.05, 0.075, 5, seg);
  cap.rotateX(-Math.PI / 2);
  FC.place(cap, W.x, baseY + WALL_H, W.z, 1, 0);
  FC.tintGeo(cap, '#8d8781');
  stones.push(cap);


  /* ============================================================
     井水：井底盘之上的一张圆形水面
     ------------------------------------------------------------
     ⚠️ 之前井里只有暗盘 + 井壁，从井口看下去是"一口干井"，
        用户指出"井里面要有水呀，你那个井里面没有水，只有草"。
     ⚠️ 水面不能是纯色圆盘（会像一块地垫）：照抄池塘那套
        —— 视角相关的菲涅尔 + 涟漪，但颜色更深、更冷，
        因为井水不见天光，只在井口有一小圈反光。
     ⚠️ 半径比井口略小（R*0.96），贴着井壁内衬，避免穿模。
     ============================================================ */
  this.wellWaterY = waterY;
  const wgeo = new three.CircleGeometry(R - 0.125, seg + 6, 1);
  wgeo.rotateX(-Math.PI / 2);
  // 边缘轻微不规则，别是个标准圆
  const wpos = wgeo.attributes.position;
  const wrng = FC.rng(5522);
  for (let i = 0; i < wpos.count; i++) {
    const x = wpos.getX(i), z = wpos.getZ(i);
    const d = Math.hypot(x, z);
    if (d > 0.1) { const k = 1 + (wrng() - .5) * 0.05; wpos.setX(i, x * k); wpos.setZ(i, z * k); }
  }
  wgeo.computeVertexNormals();

  this.wellWaterMat = new three.ShaderMaterial({
    uniforms: {
      uTime:  { value: 0 },
      uDeep:  { value: new three.Color('#0e2a2c') },
      uLite:  { value: new three.Color('#27585c') },
      uSky:   { value: new three.Color('#9dc6e0') },
      uSun:   { value: 0 },
      uRain:  { value: 0 }
    },
    vertexShader: `
      uniform float uTime;
      varying vec3 vPos;
      varying vec3 vN;
      void main(){
        vec3 p = position;
        // 井水几乎静，只有极细小的一圈圈涟漪
        p.y += sin(length(p.xz) * 7.0 - uTime * 1.6) * 0.010;
        vPos = p;
        float e = 0.18;
        float dr = (sin(length(vec2(p.x+e,p.z)) * 7.0 - uTime*1.6)
                  - sin(length(vec2(p.x-e,p.z)) * 7.0 - uTime*1.6)) * 0.5 / e * 0.010;
        vN = normalize(vec3(-dr, 1.0, 0.0));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: `
      uniform vec3 uDeep, uLite, uSky;
      uniform float uTime, uSun, uRain;
      varying vec3 vPos;
      varying vec3 vN;
      void main(){
        vec3 n = normalize(vN);
        // 井水：从井口俯视时是掠射角，天光在井壁上打出一小圈亮反光
        vec3 V = normalize(cameraPosition - vPos);
        float fres = pow(1.0 - clamp(dot(n, V), 0.0, 1.0), 2.4);
        vec3 col = mix(uDeep, uLite, 0.42);
        col = mix(col, uSky, clamp(0.06 + fres * 0.85, 0.0, 0.66) * (0.55 + uSun * 0.55));
        // 极细的波光
        float sp = sin(vPos.x * 9.0 + uTime * 1.1) * sin(vPos.z * 10.5 - uTime * 0.9);
        col += vec3(0.03) * max(0.0, sp);
        // 雨点
        float rip = sin(vPos.x * 16.0 + uTime * 3.4) * sin(vPos.z * 17.0 - uTime * 2.9);
        col += vec3(0.10) * max(0.0, rip) * uRain;
        gl_FragColor = vec4(col, 0.94);
      }`,
    transparent: true,
    side: three.DoubleSide
  });
  const wellWater = new three.Mesh(wgeo, this.wellWaterMat);
  wellWater.position.set(W.x, waterY, W.z);
  wellWater.renderOrder = 1;
  this.group.add(wellWater);
  this.wellWater = wellWater;


  /* --- 辘轳：两根立木 + 一根横轴 + 摇柄 + 吊桶 --- */
  const postH = 1.62;
  const px = [W.x - R * 0.86, W.x + R * 0.86];
  px.forEach((x, i) => {
    FC.strut(woods, x, baseY, W.z, x, baseY + postH, W.z, 0.085, '#6f5637');
    // 底脚石
    const f = new three.BoxGeometry(0.42, 0.14, 0.42);
    FC.place(f, x, baseY + 0.07, W.z, 1, rng() * 0.4);
    FC.tintGeo(f, '#8b857e');
    stones.push(f);
  });
  // 横轴（可转，单独存起来做动画）
  const axis = new three.Mesh(new three.CylinderGeometry(0.065, 0.065, R * 2.5, 8),
    FC.mat('#7a5f3c', { rough: .8 }));
  axis.rotation.z = Math.PI / 2;
  axis.position.set(W.x, baseY + postH - 0.16, W.z);
  axis.castShadow = true;
  this.group.add(axis);
  // 轴上的绳
  const ropeMat = FC.mat('#b9a577', { rough: .95 });
  this.wellRope = new three.Mesh(new three.CylinderGeometry(0.018, 0.018, 0.9, 5), ropeMat);
  this.wellRope.position.set(W.x + 0.30, baseY + postH - 0.62, W.z);
  this.group.add(this.wellRope);
  // 吊桶
  const bucket = new three.Mesh(new three.CylinderGeometry(0.15, 0.12, 0.26, 9, 1, true),
    FC.matBasic('#6a5236', 1, { side: three.DoubleSide, rough: .9 }));
  bucket.position.set(W.x + 0.30, baseY + postH - 1.02, W.z);
  bucket.castShadow = true;
  this.group.add(bucket);
  this.wellBucket = bucket;
  this.wellRopeBaseY = baseY + postH - 0.62;
  this.wellBucketBaseY = baseY + postH - 1.02;

  // 摇柄
  FC.strut(woods, W.x + R * 0.86, baseY + postH - 0.16, W.z,
           W.x + R * 0.86 + 0.34, baseY + postH - 0.16, W.z + 0.30, 0.045, '#6a5238');

  const m = new three.Mesh(FC.mergeGeos(stones), FC.matVertex({ rough: .95 }));
  m.castShadow = true; m.receiveShadow = true;
  this.group.add(m);
  const mw = new three.Mesh(FC.mergeGeos(woods), FC.matVertex({ rough: .88 }));
  mw.castShadow = true;
  this.group.add(mw);

  this.wellAxis = axis;
  this.wellInfo = { x: W.x, y: baseY, z: W.z };
};

/* ============================================================
   新地标②：林间秋千（玫瑰园西侧）
   两根斜柱 + 一根横梁 + 两块木座，绳不是直的——用两段带垂度的绳。
   ============================================================ */
FC.Terrain.prototype.buildSwing = function () {
  const three = FC.THREE;
  const S = FC.SWING;
  const baseY = FC.terrainHeight(S.x, S.z);
  const woods = [], ropes = [], plank = [], vines = [], blooms = [];
  const rng = FC.rng(5502);

  const cos = Math.cos(S.ry), sin = Math.sin(S.ry);
  // 局部 → 世界（沿 ry 旋转）
  const W_ = (lx, lz) => [S.x + lx * cos - lz * sin, S.z + lx * sin + lz * cos];

  const SPAN = 3.05;                 // 两柱间距
  const H = 3.15;                    // 梁高
  const A = W_(-SPAN / 2, 0);
  const B = W_( SPAN / 2, 0);
  const AY = FC.terrainHeight(A[0], A[1]);
  const BY = FC.terrainHeight(B[0], B[1]);

  // 斜撑成 A 字
  [[A, AY, -1], [B, BY, 1]].forEach(([P, PY, sgn]) => {
    const legIn = W_(sgn * (SPAN / 2 - 0.52), 0);
    FC.strut(woods, P[0], PY, P[1], legIn[0], PY + H, legIn[1], 0.105, '#6d5436');
    // 后拉绳（斜拉到地面后方，增加"搭起来的"结构感）
    const back = W_(sgn * (SPAN / 2 + 0.9), 1.5);
    FC.strut(ropes, legIn[0], PY + H - 0.12, legIn[1], back[0], FC.terrainHeight(back[0], back[1]), back[1], 0.035, '#b6a071');
  });
  // 横梁
  const topA = W_(-(SPAN / 2 - 0.52), 0), topB = W_( (SPAN / 2 - 0.52), 0);
  FC.strut(woods, topA[0], AY + H, topA[1], topB[0], BY + H, topB[1], 0.10, '#7a5f3c');

  /* --- 坐板（两根绳吊着） --- */
  const seatY = baseY + 1.02;
  const ROPE_FROM_Y = AY + H - 0.06;
  const seatW = 0.78, seatD = 0.30;
  const sA = W_(-seatW / 2, 0), sB = W_( seatW / 2, 0);
  [-1, 1].forEach(sgn => {
    const top = W_(sgn * (seatW / 2 - 0.04), 0);
    const bot = W_(sgn * (seatW / 2 - 0.04), 0);
    // 绳子：从梁到坐板，带一点垂度（两段）
    const midY = (ROPE_FROM_Y + seatY + 0.22) / 2;
    FC.strut(ropes, top[0], ROPE_FROM_Y, top[1], bot[0], midY, bot[1], 0.026, '#c3b184');
    FC.strut(ropes, bot[0], midY, bot[1], bot[0], seatY + 0.06, bot[1], 0.026, '#c3b184');
  });
  [sA, sB].forEach(P => {
    const g = new three.BoxGeometry(seatD, 0.075, seatD);
    FC.place(g, P[0], seatY, P[1], 1, -S.ry);
    FC.tintGeo(g, '#8a6c46');
    plank.push(g);
  });
  const g2 = new three.BoxGeometry(seatD, 0.075, seatD);
  FC.place(g2, S.x, seatY, S.z, 1, -S.ry);
  FC.tintGeo(g2, '#8a6c46');
  plank.push(g2);
  // 三块板连成一条座（横向连接木）
  const cA = W_(-seatW / 2, 0), cB = W_( seatW / 2, 0);
  FC.strut(plank, cA[0], seatY - 0.06, cA[1], cB[0], seatY - 0.06, cB[1], 0.035, '#7a5f3c');

  const mw = new three.Mesh(FC.mergeGeos(woods), FC.matVertex({ rough: .9 }));
  mw.castShadow = true; mw.receiveShadow = true;
  this.group.add(mw);
  const mr = new three.Mesh(FC.mergeGeos(ropes), FC.matVertex({ rough: .96 }));
  mr.castShadow = true;
  this.group.add(mr);
  const mp = new three.Mesh(FC.mergeGeos(plank), FC.matVertex({ rough: .92 }));
  mp.castShadow = true;
  this.group.add(mp);

  /* ============================================================
     花藤装饰：沿两根吊绳螺旋攀上横梁，再垂到坐板
     ------------------------------------------------------------
     ⚠️ 用"参数曲线撒点"而不是手摆位置：沿绳子路径按 t 取点，
        在点周围绕圈放小叶片与小花瓣，天然形成缠绕感。
     ⚠️ 全部合并进 vines / blooms 两个网格 —— 几十上百个小几何
        只占 1~2 个 draw call。
     ============================================================ */
  const vrng = FC.rng(5521);
  const leafHex = ['#5e8f3a', '#6fa044', '#4f7d33', '#7aa84c'];
  const bloomHex = ['#e88aa8', '#f0a8c0', '#d9728f', '#f3c0d2', '#e5b3dd'];

  // 两条吊绳 + 后拉绳都缠；一条螺旋参数化
  const vinePaths = [];
  [-1, 1].forEach(sgn => {
    const top = W_(sgn * (seatW / 2 - 0.04), 0);
    vinePaths.push({
      a: [top[0], ROPE_FROM_Y, top[1]],
      b: [top[0], seatY + 0.10, top[1]]
    });
  });
  // 横梁：沿梁走一条
  vinePaths.push({ a: [topA[0], AY + H, topA[1]], b: [topB[0], BY + H, topB[1]] });

  vinePaths.forEach((P, pi) => {
    const ax = P.a[0], ay = P.a[1], az = P.a[2];
    const bx = P.b[0], by = P.b[1], bz = P.b[2];
    const len = Math.hypot(bx - ax, by - ay, bz - az);
    const N = Math.max(10, Math.round(len * 9));
    // 路径方向 + 一个与它垂直的"绕圈轴"
    const dirx = (bx - ax) / len, diry = (by - ay) / len, dirz = (bz - az) / len;
    // 随便取一个不平行向量做叉积，得到绕绳的局部坐标架
    let ux = 0, uy = 0, uz = 1;
    if (Math.abs(diry) > 0.9) { ux = 1; uy = 0; uz = 0; }
    let nx = diry * uz - dirz * uy, ny = dirz * ux - dirx * uz, nz = dirx * uy - diry * ux;
    const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    let mx = diry * nz - dirz * ny, my = dirz * nx - dirx * nz, mz = dirx * ny - diry * nx;
    const ml = Math.hypot(mx, my, mz) || 1; mx /= ml; my /= ml; mz /= ml;

    const turns = pi === 2 ? 6 : 9;    // 横梁上圈少些
    for (let i = 0; i < N; i++) {
      const t = i / (N - 1);
      const cx = ax + (bx - ax) * t;
      const cy = ay + (by - ay) * t;
      const cz = az + (bz - az) * t;
      const ang = t * turns * 6.283 + pi * 1.7;
      const rad = 0.062;
      const cA = Math.cos(ang) * rad, sA = Math.sin(ang) * rad;
      const px = cx + nx * cA + mx * sA;
      const py = cy + ny * cA + my * sA;
      const pz = cz + nz * cA + mz * sA;

      // 叶片：小三角片，朝向随机
      if (vrng() < 0.72) {
        const s = 0.055 + vrng() * 0.035;
        const g = new three.ConeGeometry(s, s * 1.9, 3);
        FC.place(g, px, py, pz, 1, vrng() * 6.28, vrng() * 0.5);
        FC.tintGeo(g, leafHex[(vrng() * leafHex.length) | 0]);
        vines.push(g);
      }
      // 花：绳上每隔几段开一朵
      if (i % 4 === 1) {
        const rs = 0.036 + vrng() * 0.022;
        const b = new three.IcosahedronGeometry(rs, 0);
        FC.place(b, px, py + 0.012, pz, 1, vrng() * 6.28);
        FC.tintGeo(b, bloomHex[(vrng() * bloomHex.length) | 0]);
        blooms.push(b);
      }
    }
    // 绳头收尾：一小簇叶
    for (let k = 0; k < 3; k++) {
      const s = 0.06 + vrng() * 0.03;
      const g = new three.ConeGeometry(s, s * 2.0, 3);
      FC.place(g, bx + (vrng() - .5) * 0.10, by - 0.04 - k * 0.03, bz + (vrng() - .5) * 0.10,
               1, vrng() * 6.28, vrng() * 0.6);
      FC.tintGeo(g, leafHex[(vrng() * leafHex.length) | 0]);
      vines.push(g);
    }
  });

  /* 坐板两侧下垂的两缕花藤（从板角垂到地面附近） */
  [-1, 1].forEach(sgn => {
    const ex = W_(sgn * (seatW / 2 + 0.10), 0);
    const dropY = seatY - 0.42;
    for (let i = 0; i < 7; i++) {
      const t = i / 6;
      const g = new three.ConeGeometry(0.05 + vrng() * 0.03, 0.16, 3);
      FC.place(g, ex[0] + (vrng() - .5) * 0.07, seatY - t * 0.42, ex[1] + (vrng() - .5) * 0.07,
               1, vrng() * 6.28, vrng() * 0.7);
      FC.tintGeo(g, leafHex[(vrng() * leafHex.length) | 0]);
      vines.push(g);
      if (i === 2 || i === 5) {
        const b = new three.IcosahedronGeometry(0.04 + vrng() * 0.02, 0);
        FC.place(b, ex[0] + (vrng() - .5) * 0.09, seatY - t * 0.42 - 0.04, ex[1] + (vrng() - .5) * 0.09,
                 1, vrng() * 6.28);
        FC.tintGeo(b, bloomHex[(vrng() * bloomHex.length) | 0]);
        blooms.push(b);
      }
    }
  });

  /* ⚠️ 花藤/花必须用**专用材质**：FC.matVertex 是按参数缓存的，
     {rough:.92} 与秋千坐板是同一个材质对象，若在它上面注入季节染色，
     会连带把坐板的颜色也按季节改掉。这里直接 new 出独立材质。 */
  const vineMat = new FC.THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: .92, metalness: 0
  });
  const bloomMat = new FC.THREE.MeshStandardMaterial({
    vertexColors: true, flatShading: true, roughness: .78, metalness: 0
  });
  const mv = new three.Mesh(FC.mergeGeos(vines), vineMat);
  mv.castShadow = true;
  this.group.add(mv);
  const mb = new three.Mesh(FC.mergeGeos(blooms), bloomMat);
  mb.castShadow = true;
  this.group.add(mb);
  // 花与叶共享季节染色（离地较高，用 leaf / flower 通道）
  FC.applySeason(vineMat, 'leaf');
  FC.applySeason(bloomMat, 'flower');

  /* ⚠️ 秋千坐板**固定不动**：早先版本让坐板极轻微地上下摆动，
     但用户明确要求"不要一直上上下下的动来动去，固定住"。
     所以这里不再注册任何摆动动画，只保留静态造型。 */
  this.swingInfo = { x: S.x, z: S.z, seatY, ry: S.ry, baseY };
  this.swingVines = mv;
};

/* ============================================================
   新地标③：池塘木栈台（伸进水面，可以走到水上看鱼）
   ============================================================ */
FC.Terrain.prototype.buildDock = function () {
  const three = FC.THREE;
  const D = FC.DOCK;
  const P = FC.POND;
  const woods = [];
  const rng = FC.rng(5503);

  const zc = D.z, half = D.w / 2;
  const x0 = D.x0, x1 = D.x1;
  const nPlank = Math.round((x1 - x0) / 0.30);

  /* --- 桥面木板：横向一条条铺 --- */
  for (let i = 0; i < nPlank; i++) {
    const t = i / (nPlank - 1);
    const x = x0 + (x1 - x0) * t;
    // 岸这头略高、水那头略低，做出"伸出去"的感觉
    const y = D.deckY + 0.10 * (1 - t) + (rng() - .5) * 0.012;
    const g = new three.BoxGeometry(0.26, 0.065, D.w);
    FC.place(g, x, y, zc, 1, 0);
    FC.tintGeo(g, i % 3 === 0 ? '#8f7248' : (i % 3 === 1 ? '#836741' : '#9a7d50'));
    woods.push(g);
  }
  // 两条纵梁
  [-1, 1].forEach(sgn => {
    FC.strut(woods, x0, D.deckY + 0.02, zc + sgn * (half - 0.20),
             x1, D.deckY + 0.02, zc + sgn * (half - 0.20), 0.075, '#6f5637');
  });
  /* --- 立柱：水里的要伸到塘底 --- */
  const postXs = [x0 + 0.35, (x0 + x1) / 2, x1 - 0.30];
  postXs.forEach(px => {
    [-1, 1].forEach(sgn => {
      const pz = zc + sgn * (half - 0.16);
      const pTop = D.deckY + 0.02;
      const pd = Math.hypot(px - P.x, pz - P.z);
      // 塘底高度（跟 terrainHeight 的池底公式保持一致：exp 凹陷）
      const bottom = FC.terrainHeight(px, pz);
      const top = pTop - 0.12;
      FC.strut(woods, px, Math.min(bottom - 0.05, top - 0.6), pz, px, top, pz, 0.085, '#65502f');
    });
  });
  // 出水口那头加两根斜撑（视觉上"撑住伸出去的部分"）
  [[x1 - 0.30, -1], [x1 - 0.30, 1]].forEach(([px, sgn]) => {
    const pz = zc + sgn * (half - 0.16);
    const mid = (x0 + x1) / 2;
    FC.strut(woods, px, D.deckY - 0.05, pz, mid, D.deckY + 0.30, zc + sgn * (half - 0.16), 0.055, '#6a5238');
  });

  /* --- 靠岸一侧的小木阶（从岸上走下去） --- */
  for (let s = 0; s < 3; s++) {
    const sx = x0 - 0.34 * (s + 1);
    const sy = FC.terrainHeight(sx, zc) + 0.06;
    const g = new three.BoxGeometry(0.34, 0.10, D.w * 0.72);
    FC.place(g, sx, sy, zc, 1, 0);
    FC.tintGeo(g, '#8a6c46');
    woods.push(g);
  }

  const mw = new three.Mesh(FC.mergeGeos(woods), FC.matVertex({ rough: .9 }));
  mw.castShadow = true; mw.receiveShadow = true;
  this.group.add(mw);

  this.dockInfo = { x0, x1, z: zc, deckY: D.deckY + 0.10, w: D.w };
};

/* ============================================================
   新地标④：小径尽头的指路木牌
   一块斜插的木板，上面用钉头拼出四个方向的暗示（抽象，不写字）。
   ============================================================ */
FC.Terrain.prototype.buildSign = function () {
  const three = FC.THREE;
  const S = FC.SIGN;
  const baseY = FC.terrainHeight(S.x, S.z);
  const woods = [], heads = [];
  const rng = FC.rng(5504);

  // 立柱
  FC.strut(woods, S.x, baseY, S.z, S.x, baseY + 1.72, S.z, 0.075, '#6f5637');
  // 顶部箭头板（朝小径方向）
  const board = new three.Mesh(new three.BoxGeometry(0.92, 0.22, 0.055), FC.mat('#8a6c46', { rough: .88 }));
  board.position.set(S.x + 0.42, baseY + 1.48, S.z + 0.05);
  board.rotation.z = 0.045;
  board.rotation.y = -0.34;
  board.castShadow = true;
  this.group.add(board);
  // 箭头尖（一个三角，指向东）
  const tip = new three.Mesh(new three.ConeGeometry(0.11, 0.20, 3), FC.mat('#8a6c46', { rough: .88 }));
  tip.position.set(S.x + 0.90, baseY + 1.48, S.z - 0.09);
  tip.rotation.set(0, -0.34, -Math.PI / 2);
  tip.castShadow = true;
  this.group.add(tip);
  // 钉头：在板上钉一排小点（暗示刻了字）
  for (let i = 0; i < 11; i++) {
    const t = i / 10;
    const g = new three.SphereGeometry(0.017, 5, 4);
    FC.place(g, S.x + 0.10 + t * 0.56, baseY + 1.48 + (rng() - .5) * 0.03, S.z + 0.085 - t * 0.06, 1, 0);
    heads.push(g);
  }
  // 底部的加固斜撑
  FC.strut(woods, S.x, baseY + 0.55, S.z, S.x + 0.30, baseY + 0.05, S.z, 0.04, '#65502f');

  const mw = new three.Mesh(FC.mergeGeos(woods), FC.matVertex({ rough: .9 }));
  mw.castShadow = true;
  this.group.add(mw);
  const mh = new three.Mesh(FC.mergeGeos(heads), FC.matBasic('#2a2622', 1, { rough: .5, metal: .6 }));
  this.group.add(mh);

  this.signInfo = { x: S.x, y: baseY, z: S.z };
};

/* ============================================================ */
FC.Terrain.prototype.update = function (dt, env) {
  this.time += dt;

  /* --- 昼夜判据 ---
     ⚠️ 不能用 ambIntensity 判"白天"：各天气环境光基准差很大
        （晴天 0.34 / 雨 0.42 / 雾 0.5 / 夜 0.33），晴天白天会被误判成夜晚，
        水面直接全黑 —— 站在亮绿草地上看就是一潭墨。
        改用 dayTime 写回的"有效日光强度" env.cur.sunIntensity：
        它是唯一真正反映"此刻天有多亮"的量（白天≈2.4，夜里≈0.1）。 */
  const sunEff = env.cur.sunIntensity;
  const day = FC.clamp(sunEff / 1.75, 0, 1);        // 0=夜 1=白天
  const night = 1 - day;

  if (this.waterMat) {
    const u = this.waterMat.uniforms;
    u.uTime.value = this.time;
    u.uRain.value = env.cur.rain;
    u.uSky.value.copy(env.cur.skyMid);
    // 浅水：白天偏亮的青绿（能透出塘底），夜里压深
    u.uShallow.value.set('#3d6b62').lerp(new FC.THREE.Color(env.cur.fogColor), 0.18)
      .multiplyScalar(FC.lerp(0.42, 1.0, day));
    // 深水：白天深青，入夜再暗一档
    u.uDeep.value.set('#22504a').multiplyScalar(FC.lerp(0.30, 1.0, day));
  }
  if (this.riverMat) {
    const u = this.riverMat.uniforms;
    u.uTime.value = this.time;
    u.uRain.value = env.cur.rain;
    u.uSky.value.copy(env.cur.skyMid);
    // 天色：白天清亮绿松石，入夜压暗
    u.uDeep.value.set('#1e5a50').lerp(new FC.THREE.Color('#0b1a1c'), night * 0.88);
    u.uLite.value.set('#6fb096').lerp(new FC.THREE.Color('#16302c'), night * 0.82);

    /* 黄昏（暮色）：太阳低垂、天光转暖时，河面要"接住"这片暖霞。
       判据 = 主光偏暖（r 明显大于 b）且强度中等 → 判定为黄昏/斜阳。
       命中时把 uSun（暖色增益）抬起，河面碎金会明显变亮变暖。 */
    const sc = env.cur.sunColor;
    const warm = FC.clamp((sc.r / Math.max(sc.b, 1e-3) - 1.05) / 1.6, 0, 1);
    const lowSun = FC.clamp(1 - env.cur.sunElev / 20, 0, 1);
    u.uSun.value = warm * lowSun * FC.clamp(env.cur.sunIntensity / 1.6, 0, 1);
    // 黄昏时天光反射色也拉暖一点（天在河里是暖橙，而不是白天那种冷蓝）
    if (u.uSun.value > 0.02) {
      u.uSky.value.lerp(new FC.THREE.Color('#ffb877'), u.uSun.value * 0.5);
    }
  }
  /* 桥上石灯：与屋檐灯同一条"天色暗度"曲线 */
  if (this.bridgeLamps) {
    const dark = FC.clamp(1 - env.cur.sunIntensity / 1.9, 0, 1);
    const duskBoost = FC.clamp(1 - env.cur.sunIntensity / 2.05, 0, 1);
    const base = Math.max(dark, duskBoost * 0.55);
    for (let i = 0; i < this.bridgeLamps.length; i++) {
      const L = this.bridgeLamps[i];
      const f = base * (0.95 + 0.05 * Math.sin(this.time * 3.9 + L.phase));
      L.glassMat.emissiveIntensity = f * 4.6;
      L.glow.material.opacity = f * 1.0;
      const gs = 1.5 + f * 1.5;
      L.glow.scale.set(gs, gs, 1);
      if (L.light) L.light.intensity = f * 2.4;
    }
  }

  /* --- 井水：涟漪 + 跟随天色/天气 --- */
  if (this.wellWaterMat) {
    const u = this.wellWaterMat.uniforms;
    u.uTime.value = this.time;
    u.uRain.value = env.cur.rain;
    u.uSun.value = day;
    u.uSky.value.copy(env.cur.skyMid);
    // 井水不见天光，白天也只亮一档；夜里压得很深
    u.uLite.value.set('#27585c').multiplyScalar(FC.lerp(0.34, 1.0, day));
    u.uDeep.value.set('#0e2a2c').multiplyScalar(FC.lerp(0.42, 1.0, day));
  }

  /* --- 水井辘轳：慢慢转，吊桶随绳上下（像是刚有人打过水） --- */
  if (this.wellAxis && this.wellRope) {
    const t = this.time;
    this.wellAxis.rotation.x = t * 0.34;
    const bob = Math.sin(t * 0.5) * 0.16;
    this.wellRope.position.y = this.wellRopeBaseY - 0.12 + bob * 0.5;
    this.wellRope.scale.y = 1 + bob * 0.34;
    if (this.wellBucket) {
      this.wellBucket.position.y = this.wellBucketBaseY + bob;
      this.wellBucket.rotation.z = Math.sin(t * 0.5) * 0.06;
    }
  }

  /* --- 秋千：固定不动 ---
     ⚠️ 早先版本让坐板轻微上下摆动，用户明确要求"固定住"，
        所以这里不再做任何动画，秋千保持静止。 */
};
