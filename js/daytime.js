/* ============================================================
   daytime.js —— 光影时刻流动
   把"时刻"从离散的天气预设里抽出来，做成一条连续的时间轴：
     05:00 拂晓 → 07:00 日出 → 12:00 正午 → 18:00 黄昏 → 22:00 深夜

   设计要点：
   ⚠️ 不推翻 env.js 的天气系统。天气 = 阴晴雨雾（大气条件），
      时刻 = 太阳高度与色温（光照条件），两者是正交维度。
      做法：天气给一条"基础曲线"，时刻在它上面叠加太阳高度/色温/曝光修正。
      这样"雨天 + 黄昏"依然是雨天该有的灰调，只是光更低更暖。
   ⚠️ 太阳高度角决定一切：光柱仰角、shadow 长度、天空霞光都跟着它走。
      所以时刻系统的核心输出就是一个 sunElev 修正量。
   ============================================================ */

/* ---------- 关键帧：一整天的光照特征 ----------
   ⚠️ 太阳仰角不在这里改 —— 它由"日弧"直接算出来（见 apply）。
      因为各天气预设的基准仰角差异极大（晴 34°、雨 48°、黄昏 6.5°、夜 56°），
      用"统一偏移量"根本表达不出"落山入夜"：夜里加 -30° 也可能仍在地平线以上。
   lightMul：主光强度倍率
   warm：整体色温偏移量（0 冷 / 1 暖）
   exposureMul：曝光倍率
   hemiMul / ambMul：环境光倍率（夜里要把环境光抬起来，否则死黑） */
FC.DAY_KEYS = [
  { t: 0.0,  label: '深夜', lightMul: 0.22, warm: 0.10, exposureMul: 0.96,
    hemiMul: 0.42, ambMul: 1.05, skyDim: 0.30, starBoost: 1.0, lampAuto: 1 },
  { t: 5.0,  label: '拂晓', lightMul: 0.40, warm: 0.55, exposureMul: 0.98,
    hemiMul: 0.62, ambMul: 0.98, skyDim: 0.52, starBoost: 0.55, lampAuto: 1 },
  { t: 7.0,  label: '日出', lightMul: 0.84, warm: 0.92, exposureMul: 1.06,
    hemiMul: 0.88, ambMul: 0.94, skyDim: 0.84, starBoost: 0.10, lampAuto: 0.55 },
  { t: 9.5,  label: '上午', lightMul: 1.04, warm: 0.30, exposureMul: 1.03,
    hemiMul: 1.00, ambMul: 1.00, skyDim: 1.00, starBoost: 0,    lampAuto: 0 },
  { t: 12.0, label: '正午', lightMul: 1.10, warm: 0.04, exposureMul: 1.00,
    hemiMul: 1.05, ambMul: 1.02, skyDim: 1.06, starBoost: 0,    lampAuto: 0 },
  { t: 15.5, label: '午后', lightMul: 1.02, warm: 0.34, exposureMul: 1.02,
    hemiMul: 1.00, ambMul: 1.00, skyDim: 1.02, starBoost: 0,    lampAuto: 0 },
  { t: 18.0, label: '黄昏', lightMul: 0.82, warm: 1.00, exposureMul: 1.07,
    hemiMul: 0.86, ambMul: 0.96, skyDim: 0.76, starBoost: 0.22, lampAuto: 0.72 },
  { t: 20.0, label: '暮色', lightMul: 0.46, warm: 0.62, exposureMul: 1.00,
    hemiMul: 0.64, ambMul: 1.00, skyDim: 0.48, starBoost: 0.68, lampAuto: 1 },
  { t: 22.0, label: '夜晚', lightMul: 0.26, warm: 0.16, exposureMul: 0.98,
    hemiMul: 0.46, ambMul: 1.04, skyDim: 0.34, starBoost: 1.0, lampAuto: 1 },
  { t: 24.0, label: '深夜', lightMul: 0.22, warm: 0.10, exposureMul: 0.96,
    hemiMul: 0.42, ambMul: 1.05, skyDim: 0.30, starBoost: 1.0, lampAuto: 1 }
];

/* 环状插值：24:00 与 00:00 是同一帧，keys 首尾参数一致即可线性查表 */
FC.sampleDay = function (hour, out) {
  const K = FC.DAY_KEYS;
  const h = ((hour % 24) + 24) % 24;
  let i = 0;
  while (i < K.length - 2 && K[i + 1].t <= h) i++;
  const a = K[i], b = K[i + 1];
  const span = Math.max(1e-4, b.t - a.t);
  const t = FC.clamp((h - a.t) / span, 0, 1);
  const e = t * t * (3 - 2 * t);                 // smoothstep，避免关键帧处折角
  out.label      = e < 0.5 ? a.label : b.label;
  out.lightMul   = FC.lerp(a.lightMul,   b.lightMul,   e);
  out.warm       = FC.lerp(a.warm,       b.warm,       e);
  out.exposureMul= FC.lerp(a.exposureMul,b.exposureMul,e);
  out.hemiMul    = FC.lerp(a.hemiMul,    b.hemiMul,    e);
  out.ambMul     = FC.lerp(a.ambMul,     b.ambMul,     e);
  out.skyDim     = FC.lerp(a.skyDim,     b.skyDim,     e);
  out.starBoost  = FC.lerp(a.starBoost,  b.starBoost,  e);
  out.lampAuto   = FC.lerp(a.lampAuto,   b.lampAuto,   e);
  return out;
};

/* ---------- 日弧：由时刻直接算太阳高度角 ----------
   ⚠️ 这是时刻系统的核心 —— 仰角决定光柱方向、阴影长度、霞光位置。
   模型：把天气预设的 sunElev 当作"当天最大日高（正午太阳高度）"，
        日出 6:00 / 日落 18:00，中间用正弦弧：
            elev = maxElev * sin(π * (h - 6) / 12)     （6≤h≤18）
        夜间（18→6）太阳沉到地平线以下，用一条缓降曲线到 -14°：
            elev = -14 * sin(π * ((h-18+24)%24) / 12)   （确保夜里为负）
   这样无论天气基准是 6.5° 还是 56°，深夜一定在地平线下、正午一定最高。 */
FC.DAY_RISE = 6.0;
FC.DAY_SET  = 18.0;
FC.dayElev = function (hour, maxElev) {
  const h = ((hour % 24) + 24) % 24;
  if (h >= FC.DAY_RISE && h <= FC.DAY_SET) {
    return maxElev * Math.sin(Math.PI * (h - FC.DAY_RISE) / (FC.DAY_SET - FC.DAY_RISE));
  }
  // 夜间：从 18:00 往下走，00:00 左右最深，6:00 回到 0
  const nh = h > FC.DAY_SET ? (h - FC.DAY_SET) : (h + 24 - FC.DAY_SET);
  return -14 * Math.sin(Math.PI * nh / 12);
};

/* ---------- 暖 / 冷色温的两端 ---------- */
FC.DAY_WARM = new FC.THREE.Color('#ffd4a0');      // 晨曦 / 夕阳
FC.DAY_COOL = new FC.THREE.Color('#cfe0f4');      // 白昼 / 月光
FC.DAY_CLEAR = new FC.THREE.Color('#ffffff');

/* ============================================================ */
FC.DayTime = function (opts) {
  const three = FC.THREE;
  this.enabled = true;
  this.playing = true;
  this.hour = 9.5;                    // 起始时刻：上午，画面最讨喜
  this.speed = 24 / 180;              // 秒/小时 → 3 分钟走完一整天
  this.sample = {};
  FC.sampleDay(this.hour, this.sample);
  this._sun = new three.Color();
  this._rayStrength = 1.0;           // 由天气给的丁达尔强度基线（main 里同步）
  this.dayVis = 1;                   // 当前"太阳可见度"，光柱用它淡出
};

/* dt 为秒；返回是否推进了
   ⚠️ 需要 env 来跟踪"天气基线日光"（见下方 baseSun 说明） */
FC.DayTime.prototype.update = function (dt, env) {
  /* --- 跟踪天气基线日光强度 ---
     ⚠️⚠️ 绝不能拿 env.cur.sunIntensity 当归宿再写回去：
        那会被自己的上次输出乘一遍，形成指数正反馈（夜里几帧就归零、白天又跳变）。
         正确做法：自己维护一条只朝 env.tgt（纯天气值）阻尼的基线，
         与 env.update 用同一阻尼率 1.7，复刻"没被时刻系统改过"的那条曲线。 */
  if (env && env.tgt) {
    if (this.baseSun === undefined) this.baseSun = env.tgt.sunIntensity;
    this.baseSun = FC.damp(this.baseSun, env.tgt.sunIntensity, 1.7, dt);
    // 太阳主光用同一条基线（本项目里两者取同一个天气值）
    this.baseSol = this.baseSun;
  }
  if (!this.enabled || !this.playing) return false;
  this.hour = (this.hour + this.speed * dt) % 24;
  FC.sampleDay(this.hour, this.sample);
  return true;
};

/* 手动设定（0~24） */
FC.DayTime.prototype.seek = function (h) {
  this.hour = ((h % 24) + 24) % 24;
  FC.sampleDay(this.hour, this.sample);
  return this.hour;
};

FC.DayTime.prototype.setPlaying = function (v) {
  this.playing = !!v;
};

/* 时刻 → 显示字符串 "18:24" */
FC.DayTime.prototype.clock = function () {
  const h = Math.floor(this.hour);
  const m = Math.floor((this.hour - h) * 60);
  return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
};

/* ---------- 把时刻叠加到环境上 ----------
   ⚠️ 必须放在 env.update() 之后调用。

   ⚠️⚠️ 关键设计：不要修改 env.cur。
      env.cur 每帧都被 damp() 拉向 tgt（天气值），
      如果我们往 cur 里加偏移，下一帧会被拉掉一部分、再被加回来，
      形成 x = T + B/k 的正反馈 —— dt 越小数值越离谱。
      正确做法：读 env.cur（稳定的天气基线），
      把最终结果直接写进真实的 THREE 灯光/天空/uniform 对象。 */
FC.DayTime.prototype.apply = function (env, godrays) {
  if (!this.enabled) return;
  const s = this.sample;
  const c = env.cur;

  /* --- 先取"天气基线日光"，全程只用它、绝不回读被自己改过的 c.sunIntensity ---
     base：环境总光强的基准（天气值，经阻尼跟踪，不含时刻倍率）
     baseSol：太阳主光的基准（同样只朝天气目标阻尼） */
  const base = (this.baseSun !== undefined) ? this.baseSun : c.sunIntensity;
  const baseSol = (this.baseSol !== undefined) ? this.baseSol : c.sunIntensity;

  /* --- 太阳高度角：用日弧算，天气基准仰角 = 当天正午日高 ---
     光柱仰角、阴影长度、霞光位置全都由它决定 */
  const maxElev = FC.clamp(c.sunElev, 4, 70);
  const elev = FC.clamp(FC.dayElev(this.hour, maxElev), -18, 88);
  const el = elev * Math.PI / 180, az = c.sunAzi * Math.PI / 180;
  env.sunDir.set(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)).normalize();

  // 太阳落到地平线以下 → 强度必须收掉，否则会出现"地底下打上来的光"
  const below = FC.clamp(-elev / 10, 0, 1);
  const sunI = baseSol * s.lightMul * (1 - below * 0.92);

  /* --- 色温：暖/冷两端按 warm 值插值 ---
     ⚠️ 再 lerp 回天气原色 34%，保留天气自身的色相倾向
        （雨天本就灰蓝，不该被硬掰成暖黄） */
  const warmCol = FC.DAY_COOL.clone().lerp(FC.DAY_WARM, s.warm).lerp(FC.DAY_CLEAR, 0.34);
  this._sun.copy(c.sunColor).multiply(warmCol).lerp(c.sunColor, 0.30);

  /* --- 主光 ---
     ⚠️ 太阳落到地平线以下时，阴影贴图会从下方投上来（一片鬼影）。
        这里在 elev<-2 时直接关掉投影，由 hemi/amb 接管夜间照明。 */
  env.sun.color.copy(this._sun);
  env.sun.intensity = sunI;
  const dist = 78;
  env.sun.position.copy(env.sunDir).multiplyScalar(dist);
  env.sun.position.y = Math.max(env.sun.position.y, elev > 0 ? 6 : 1.2);
  env.sunPos.copy(env.sun.position);
  env.sun.castShadow = elev > 2;

  /* --- 关键联动：把"有效日光强度"写回 env.cur.sunIntensity ---
     ⚠️ 屋檐吊灯 / 桥灯 / 窗光 / 植被花色 全都靠 env.cur.sunIntensity
        反推"天色暗到什么程度"。时刻系统如果只改 env.sun.intensity，
        那些灯就不会跟着时刻亮灭（时间流到夜里灯还黑着）。
     这里用 base（天气基线，不含时刻倍率）按同样的倍率折算：
       env.cur.sunIntensity ≈ sunI + 环境底光 —— 
     用 max(sunI, base*0.05) 保证夜里留一点底值，别让 1/x 类判据炸掉。 */
  env.cur.sunIntensity = Math.max(sunI, base * 0.05);

  /* --- 环境光：夜里靠它把画面从"死黑"救回"暗而可辨" --- */
  env.hemi.intensity = c.hemiIntensity * s.hemiMul;
  env.amb.intensity  = c.ambIntensity * s.ambMul;
  env.fill.intensity = 0.30 * FC.clamp(c.hemiIntensity * s.hemiMul + c.ambIntensity * s.ambMul, 0, 1.5);

  /* --- 天空：夜里天空不能比地面亮 --- */
  const skyH = FC.lerp(s.skyDim, 1, 0.55);
  const skyM = FC.lerp(s.skyDim, 1, 0.35);
  const su = env.skyMat.uniforms;
  su.uTop.value.copy(c.skyTop).multiplyScalar(s.skyDim);
  su.uMid.value.copy(c.skyMid).multiplyScalar(skyM);
  su.uHoriz.value.copy(c.skyHorizon).multiplyScalar(skyH);
  su.uSunDir.value.copy(env.sunDir);
  su.uSunAmt.value = FC.clamp((sunI - 0.25) * 0.66, 0, 1.2);

  /* --- 曝光 --- */
  env.renderer.toneMappingExposure = c.exposure * s.exposureMul;

  /* --- 星空 / 萤火虫：按时刻重算，夜越深越多 --- */
  env.starMat.uniforms.uAmt.value = FC.clamp(c.star * 0.55 + s.starBoost * 0.62, 0, 1.15) * 0.9;
  env.ffMat.uniforms.uAmt.value = FC.clamp(c.firefly * 0.7 + s.starBoost * 0.55, 0, 1) * 0.85;

  /* --- 丁达尔跟着太阳走 ---
     ⚠️ 光柱只在太阳高于地平线时才有物理意义，
        太阳落下去后必须收干净，不然夜里还有光柱射下来会很怪。 */
  if (godrays) {
    const dayVis = FC.clamp((elev + 4) / 22, 0, 1);
    this.dayVis = dayVis;
    godrays.targetIntensity = (godrays.enabled ? 1 : 0) * dayVis * this._rayStrength;
  }

  /* --- 雾色随时刻偏移 ---
     ⚠️ 必须一并乘 skyDim：天气预设的 fogColor 是"白昼雾色"（晴 #cfdccc 很亮），
        夜里若只做暖色调偏，远景会是"亮灰绿的雾"→ 明显不是夜色。
     夜里再往天空色偏一点，让远山与天空连成一片。 */
  const fogD = FC.clamp(s.skyDim, 0.28, 1.12);
  env.scene.fog.color.copy(c.fogColor).multiply(warmCol).multiplyScalar(fogD).lerp(c.fogColor, 0.24);
  if (s.skyDim < 0.6) {
    // 入夜：雾色朝天空的深蓝靠
    env.scene.fog.color.lerp(su.uTop.value, (0.6 - s.skyDim) * 0.9);
  }
};

/* 供 UI 判断此刻该不该点灯 */
FC.DayTime.prototype.lampNeed = function () {
  return this.sample.lampAuto;
};
