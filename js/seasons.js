/* ============================================================
   seasons.js —— 四季系统
   春（樱粉嫩绿）· 夏（浓荫）· 秋（金叶）· 冬（积雪）

   设计要点：
   ⚠️ 不是"重建植被" —— 整片森林是按质量等级合并成 1~2 个巨网格的，
      按季节重建一次要几百毫秒、还会把缓存的几何全部作废。
      这里改成给材质注入统一 uniform：
        · tint —— 乘性色偏（保住低多边形的顶点色层次）
        · wash —— 目标色混洗（做"绿 → 金黄"这种跨色相改造）
      改一个共享 uniform 对象，全场景植被/地面同时换季，零重建开销。
   ⚠️ 积雪同样走 shader：只给"朝上的面"上雪（normal.y），
      立面的墙、树干不会莫名其妙挂雪。
   ⚠️ 四季与天气是正交的两个维度 ——
      4 季 × 5 天气 = 20 种组合，互不干扰。
   ============================================================ */

/* ---------- 四季参数 ----------
   tint：乘性色偏。wash/washAmt：目标色混洗强度。
   ⚠️ 夏 = 原始外观（全部恒等），这样"夏 + 晴天"就是最初那版画面，
      不做任何改动，避免把已经调好的色调弄坏。 */
FC.SEASONS = [
  {
    id: 'spring', name: '春', icon: 'sprout',
    leaf:   { tint: '#f2ffe6', wash: '#9ed46a', washAmt: 0.16 },
    ground: { tint: '#f4ffe8', wash: '#8cc45e', washAmt: 0.10 },
    flower: { tint: '#ffdcec', wash: '#ffb6cf', washAmt: 0.22 },
    snow: 0,
    fall: { kind: 'petal', color: '#ffc3d8' },
    fogTint: '#e8f2df', exposure: 1.03, wind: 0.28
  },
  {
    id: 'summer', name: '夏', icon: 'leaf',
    leaf:   { tint: '#ffffff', wash: '#ffffff', washAmt: 0.0 },
    ground: { tint: '#ffffff', wash: '#ffffff', washAmt: 0.0 },
    flower: { tint: '#ffffff', wash: '#ffffff', washAmt: 0.0 },
    snow: 0,
    fall: { kind: 'none', color: '#ffffff' },
    fogTint: '#ffffff', exposure: 1.0, wind: 0.0
  },
  {
    id: 'autumn', name: '秋', icon: 'maple',
    leaf:   { tint: '#ffe8b8', wash: '#d69a2e', washAmt: 0.58 },
    ground: { tint: '#f6e6bc', wash: '#b8933c', washAmt: 0.26 },
    flower: { tint: '#ffd9c0', wash: '#d9723c', washAmt: 0.24 },
    snow: 0,
    fall: { kind: 'leaf', color: '#d99a34' },
    fogTint: '#f2e2c4', exposure: 1.02, wind: 0.62
  },
  {
    id: 'winter', name: '冬', icon: 'snowflake',
    leaf:   { tint: '#c8d6da', wash: '#8fa79e', washAmt: 0.46 },
    ground: { tint: '#dfe9f2', wash: '#e6eef7', washAmt: 0.30 },
    flower: { tint: '#dfe6ec', wash: '#c8d4e0', washAmt: 0.34 },
    snow: 0.86,
    fall: { kind: 'snow', color: '#ffffff' },
    fogTint: '#dfe9f4', exposure: 1.05, wind: 0.34
  }
];

FC.SICON = {
  sprout:    '<path d="M12 21v-8"/><path d="M12 13C12 9 9 6.4 5 6.4c0 4 3 6.6 7 6.6z"/><path d="M12 13c0-3.4 2.6-6 6-6 0 3.4-2.6 6-6 6z"/>',
  leaf:      '<path d="M4.5 19.5c9 3 15.5-5 15.5-15.5C10 .5 1.5 6.5 4.5 19.5z"/><path d="M4.5 19.5C8 15 12 12 17 10"/>',
  maple:     '<path d="M12 3l2.2 3.6L18 5.6l-1.2 3.8 3.4.6-2.6 2.6 2.2 2.6-3.6.4.4 3.6-3.4-1.6-1.8 3.4-2-3.4-3.4 1.6.4-3.6-3.6-.4 2.2-2.6L3.8 10l3.4-.6L6 5.6l3.8 1z"/>',
  snowflake: '<path d="M12 2v20M2 12h20M4.9 4.9l14.2 14.2M19.1 4.9L4.9 19.1"/>'
};

/* ============================================================ */
FC.Seasons = function (scene, quality) {
  const three = FC.THREE;
  this.scene = scene;
  this.quality = quality || 'mid';
  this.group = new three.Group();
  this.group.name = 'seasons';
  scene.add(this.group);

  this.id = 'summer';
  this.time = 0;

  /* ---------- 当前值 → 目标值（指数平滑） ---------- */
  this.cur = {
    leaf:   { tint: new three.Color(1, 1, 1), wash: new three.Color(1, 1, 1), washAmt: 0 },
    ground: { tint: new three.Color(1, 1, 1), wash: new three.Color(1, 1, 1), washAmt: 0 },
    flower: { tint: new three.Color(1, 1, 1), wash: new three.Color(1, 1, 1), washAmt: 0 },
    snow: 0, fogTint: new three.Color(1, 1, 1), exposure: 1, wind: 0
  };
  this.tgt = {
    leaf:   { tint: new three.Color(1, 1, 1), wash: new three.Color(1, 1, 1), washAmt: 0 },
    ground: { tint: new three.Color(1, 1, 1), wash: new three.Color(1, 1, 1), washAmt: 0 },
    flower: { tint: new three.Color(1, 1, 1), wash: new three.Color(1, 1, 1), washAmt: 0 },
    snow: 0, fogTint: new three.Color(1, 1, 1), exposure: 1, wind: 0
  };
  // washAmt 与 exposure 不参与颜色插值，单独保留原始值
  this._blend = 1;

  this.buildFall();
  this.setSeason('summer', true);
};

/* ============================================================
   飘落粒子（落叶 / 花瓣 / 雪）
   ------------------------------------------------------------
   ⚠️ 用 Points + 片元内旋转贴图坐标来实现"翻转飘落"，
      比 InstancedMesh 便宜一个数量级，也不占额外 draw call。
   ============================================================ */
FC.Seasons.prototype.buildFall = function () {
  const three = FC.THREE;
  const q = this.quality;
  const N = q === 'low' ? 420 : (q === 'mid' ? 900 : 1500);
  this.fallN = N;

  const pos = new Float32Array(N * 3);
  const seed = new Float32Array(N * 4);      // 相位, 速度变化, 尺寸, 自转相位
  const col = new Float32Array(N * 3);
  const rng = FC.rng(7788);

  for (let i = 0; i < N; i++) {
    // 环形分布在小屋四周，加一点密度偏置（空地更密，画面焦点处看得见）
    const a = rng() * Math.PI * 2;
    const r = 1.5 + Math.pow(rng(), 0.66) * 27;
    pos[i * 3] = Math.cos(a) * r;
    pos[i * 3 + 1] = rng() * 19;             // 0~19 高度
    pos[i * 3 + 2] = Math.sin(a) * r;
    seed[i * 4]     = rng();                 // 相位
    seed[i * 4 + 1] = 0.55 + rng() * 0.9;    // 速度变化
    seed[i * 4 + 2] = 0.6 + rng() * 1.5;     // 尺寸
    seed[i * 4 + 3] = rng() * 6.28;          // 自转相位
    // 每片颜色带轻微偏移，避免一片死色
    const t = rng();
    const c = new three.Color(1, 1, 1).offsetHSL((rng() - .5) * 0.06, (rng() - .5) * 0.18, (rng() - .5) * 0.22);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }

  const g = new three.BufferGeometry();
  g.setAttribute('position', new three.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new three.BufferAttribute(seed, 4));
  g.setAttribute('color', new three.BufferAttribute(col, 3));

  this.fallMat = new three.ShaderMaterial({
    uniforms: {
      uTime:  { value: 0 },
      uAmt:   { value: 0 },
      uPR:    { value: 1 },
      uColor: { value: new three.Color('#d99a34') },
      uWind:  { value: new three.Vector2(0.55, 0.2) },
      uStyle: { value: 0 },          // 0 = 树叶/花瓣（翻转飘落）  1 = 雪（直线缓落）
      uTop:   { value: 19.0 },
      uSize:  { value: 1.0 }
    },
    vertexShader: `
      attribute vec4 aSeed;
      attribute vec3 color;
      uniform float uTime, uPR, uAmt, uTop, uSize, uStyle;
      uniform vec2 uWind;
      varying float vA;
      varying vec3 vCol;
      varying float vRot;
      void main(){
        vec3 p = position;
        float sp = aSeed.y;
        // 垂直下落并循环
        float vy = mix(1.35, 0.62, uStyle) * sp;
        float y = mod(p.y - uTime * vy, uTop);
        p.y = y;
        // 水平摇曳：树叶大幅打转（左右摆 + 上下浮），雪是缓慢横飘
        float swA = mix(0.85, 0.42, uStyle);
        p.x += sin(uTime * 0.62 * sp + aSeed.x * 6.28) * swA;
        p.z += cos(uTime * 0.51 * sp + aSeed.x * 6.28) * swA;
        // 风把粒子整体带偏（越靠近地面偏移越小，做出"打旋落地"）
        p.xz += uWind * (uTop - y) * 0.055;
        vec4 mv = viewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        float sz = aSeed.z * uSize * mix(9.5, 4.6, uStyle);
        gl_PointSize = sz * uPR * (34.0 / -mv.z);
        // 越靠近地面、越靠近镜头越淡，避免糊脸
        float near = smoothstep(1.0, 6.0, -mv.z);
        vA = uAmt * near * (0.30 + 0.70 * smoothstep(-1.0, 3.0, y));
        vRot = uStyle < 0.5 ? (uTime * (0.9 + aSeed.y) + aSeed.w) : aSeed.w;
        vCol = color;
      }`,
    fragmentShader: `
      uniform vec3 uColor;
      uniform float uStyle;
      varying float vA;
      varying vec3 vCol;
      varying float vRot;
      void main(){
        if(vA < 0.012) discard;
        vec2 c = gl_PointCoord - 0.5;
        // 片元内旋转 → 无需额外几何就能让叶子"翻面"
        float s = sin(vRot), co = cos(vRot);
        vec2 rc = vec2(c.x * co - c.y * s, c.x * s + c.y * co);
        rc.x *= mix(0.55, 1.0, uStyle);        // 叶子压扁成椭圆，更像叶
        float d = length(rc);
        if(d > 0.5) discard;
        float a = pow(1.0 - d * 2.0, mix(0.9, 1.6, uStyle));
        gl_FragColor = vec4(vCol * uColor, a * vA);
      }`,
    transparent: true,
    depthWrite: false
  });

  this.fall = new three.Points(g, this.fallMat);
  this.fall.frustumCulled = false;
  this.fall.visible = false;
  this.group.add(this.fall);

  /* 地面薄雾/烟气：冬季早晨的冷雾由 env 的雾负责，这里只做贴地飘尘 */
  this.rot = new Float32Array(N);
};

/* ---------- 切换季节 ---------- */
FC.Seasons.prototype.setSeason = function (id, instant) {
  const S = FC.SEASONS.find(s => s.id === id);
  if (!S) return null;
  this.id = id;
  this.def = S;
  const t = this.tgt;
  ['leaf', 'ground', 'flower'].forEach(k => {
    t[k].tint.setStyle(S[k].tint);
    t[k].wash.setStyle(S[k].wash);
  });
  this._tgtWash = {
    leaf: S.leaf.washAmt, ground: S.ground.washAmt, flower: S.flower.washAmt
  };
  t.snow = S.snow;
  t.fogTint.setStyle(S.fogTint);
  t.exposure = S.exposure;

  // 粒子：类型变了立即切换，颜色跟着淡变
  const u = this.fallMat.uniforms;
  u.uStyle.value = S.fall.kind === 'snow' ? 1 : 0;
  u.uSize.value = S.fall.kind === 'snow' ? 0.75 : 1.0;
  if (S.fall.kind !== 'none') u.uColor.value.setStyle(S.fall.color);
  this.fall.visible = S.fall.kind !== 'none';

  if (instant) {
    ['leaf', 'ground', 'flower'].forEach(k => {
      this.cur[k].tint.copy(t[k].tint);
      this.cur[k].wash.copy(t[k].wash);
    });
    this.cur.snow = t.snow;
    this.cur.fogTint.copy(t.fogTint);
    this.cur.exposure = t.exposure;
    this._curWash = Object.assign({}, this._tgtWash);
  }
  return S;
};

/* ---------- 每帧 ---------- */
FC.Seasons.prototype.update = function (dt, env, camera) {
  const three = FC.THREE;
  this.time += dt;
  const L = 1.25;                                  // 换季过渡速度（比天气慢，像季节推移）
  const k = 1 - Math.exp(-L * dt);
  const c = this.cur, t = this.tgt;

  ['leaf', 'ground', 'flower'].forEach(n => {
    c[n].tint.lerp(t[n].tint, k);
    c[n].wash.lerp(t[n].wash, k);
  });
  c.snow = FC.damp(c.snow, t.snow, L, dt);
  c.fogTint.lerp(t.fogTint, k);

  // washAmt 单独平滑
  if (!this._curWash) this._curWash = Object.assign({}, this._tgtWash);
  ['leaf', 'ground', 'flower'].forEach(n => {
    this._curWash[n] = FC.damp(this._curWash[n], this._tgtWash[n], L, dt);
  });

  /* ---------- 写进共享 uniform ---------- */
  const U = FC.seasonUniforms;
  U.leaf.tint.value.copy(c.leaf.tint);
  U.leaf.wash.value.copy(c.leaf.wash);
  U.leaf.washAmt.value = this._curWash.leaf;
  U.ground.tint.value.copy(c.ground.tint);
  U.ground.wash.value.copy(c.ground.wash);
  U.ground.washAmt.value = this._curWash.ground;
  U.flower.tint.value.copy(c.flower.tint);
  U.flower.wash.value.copy(c.flower.wash);
  U.flower.washAmt.value = this._curWash.flower;
  U.snow.value = c.snow;

  /* ---------- 粒子 ---------- */
  if (this.fall.visible) {
    const fu = this.fallMat.uniforms;
    fu.uTime.value = this.time;
    fu.uAmt.value = this.def.fall.kind === 'snow' ? 0.80 : 0.62;
    fu.uWind.value.set(env.cur.windX + this.def.wind, env.cur.windZ * 0.6);
    // 粒子域跟随相机（只取整，避免抖动）
    this.fall.position.set(camera.position.x, 0, camera.position.z);
  }

  /* ---------- 季节对全局色调的轻微影响 ----------
     ⚠️ 只做"乘以天气值"的微调，不覆盖天气 ——
        否则四季会把已经调好的黄昏/夜景色调搞乱。
     这里直接写 scene.fog 与曝光，由 main 在 env.update 之后调用，
     顺序上晚于天气，所以能生效（env 不会再回头覆盖）。 */
  return { fogTint: c.fogTint, snow: c.snow };
};

/* 把季节的色调/曝光叠加到环境上
   ⚠️ 必须在 env.update() 与 daytime.apply() 之后调用 */
FC.Seasons.prototype.applyToEnv = function (env) {
  if (!this.def) return;
  const c = this.cur;
  /* 雾色：向季节色偏靠一点（春天的绿雾 / 秋天的暖雾 / 冬天的冷白）
     ⚠️ 混合权重按"当前有多暗"收窄 —— 夜里雾色已由时刻系统压暗，
        这里若仍按 0.16 强行拉向季节色（都是亮色），夜景会被拉灰。 */
  const lightness = FC.clamp(env.cur.sunIntensity / 2.0, 0, 1);
  const mixAmt = 0.16 * FC.lerp(0.25, 1.0, lightness);
  env.scene.fog.color.lerp(c.fogTint, mixAmt);
  // 曝光微调：晴天/明亮季节略提，冬天略提（雪反光），春秋基本不动
  env.renderer.toneMappingExposure *= FC.lerp(1, c.exposure, 0.55);
  // 冬季给地面一点额外的环境光（雪的反照），否则雪地会灰
  if (c.snow > 0.01) {
    env.hemi.intensity += c.snow * 0.16;
    env.amb.intensity += c.snow * 0.05;
  }
};

FC.Seasons.prototype.setQuality = function (q) {
  this.quality = q;
};

FC.Seasons.prototype.setPixelRatio = function (pr) {
  this.fallMat.uniforms.uPR.value = pr;
};
