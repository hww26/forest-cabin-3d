/* ============================================================
   audio.js —— 环境音效 + 背景音乐（纯 WebAudio 程序合成，零外部资源）
   ① 风：带通滤波的白噪声 + 慢速包络
   ② 雨：高通白噪声 + 随机"雨滴"脉冲
   ③ 炉火：低频噪声爆发 + 偶发噼啪
   ④ 鸟鸣：定时触发的短促 FM 音
   ⑤ 树梢沙沙：高通噪声 + 随风强弱起伏（阵风时更明显）
   ⑥ 河流：双层持续水声（低涌 + 高跳），按相机到河的距离衰减
   ⑦ 室内闷响感：切换场景时整体音量/滤波变化
   ⑧ 背景音乐：慢速弦垫 + 稀疏铃音，D 小调，遗憾而舒缓（可单独开关）
   ============================================================ */
FC.Audio = function () {
  this.ctx = null;
  this.enabled = false;
  this.master = null;
  this.masterGain = 0;
  this.weather = 'sunny';
  this.indoor = false;
  this.timer = 0;
  this.birdTimer = 3;
  this.crackleTimer = 1;
  this.camDistToRiver = 99;      // 由 main 每帧更新
  this.musicOn = true;           // 背景音乐开关（独立于环境音效）
};

FC.Audio.prototype.init = function () {
  if (this.ctx) return true;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return false;
  try {
    this.ctx = new AC();
  } catch (e) { return false; }

  const ctx = this.ctx;
  this.master = ctx.createGain();
  this.master.gain.value = 0;
  this.master.connect(ctx.destination);

  // 室内/室外用不同的滤波链
  this.outFilter = ctx.createBiquadFilter();
  this.outFilter.type = 'lowpass';
  this.outFilter.frequency.value = 20000;
  this.outFilter.Q.value = 0.4;
  this.outFilter.connect(this.master);
  this.indoorGain = ctx.createGain();
  this.indoorGain.gain.value = 1;
  this.indoorGain.connect(this.master);

  /* ---------- 噪声源（共用一段缓冲） ---------- */
  const len = ctx.sampleRate * 3;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  this.noiseBuf = buf;

  /* ---------- 风 ---------- */
  this.windSrc = ctx.createBufferSource();
  this.windSrc.buffer = buf; this.windSrc.loop = true;
  this.windBP = ctx.createBiquadFilter();
  this.windBP.type = 'bandpass'; this.windBP.frequency.value = 420; this.windBP.Q.value = 0.7;
  this.windGain = ctx.createGain(); this.windGain.gain.value = 0.0;
  this.windSrc.connect(this.windBP); this.windBP.connect(this.windGain); this.windGain.connect(this.outFilter);
  // 风包络调制（LFO）
  this.windLFO = ctx.createOscillator();
  this.windLFO.type = 'sine'; this.windLFO.frequency.value = 0.09;
  this.windLFOGain = ctx.createGain(); this.windLFOGain.gain.value = 0.035;
  this.windLFO.connect(this.windLFOGain); this.windLFOGain.connect(this.windGain.gain);
  this.windLFO.start();
  this.windSrc.start();

  /* ---------- 雨 ---------- */
  this.rainSrc = ctx.createBufferSource();
  this.rainSrc.buffer = buf; this.rainSrc.loop = true;
  this.rainHP = ctx.createBiquadFilter();
  this.rainHP.type = 'highpass'; this.rainHP.frequency.value = 1400;
  this.rainLP = ctx.createBiquadFilter();
  this.rainLP.type = 'lowpass'; this.rainLP.frequency.value = 7000;
  this.rainGain = ctx.createGain(); this.rainGain.gain.value = 0;
  this.rainSrc.connect(this.rainHP); this.rainHP.connect(this.rainLP);
  this.rainLP.connect(this.rainGain); this.rainGain.connect(this.outFilter);
  this.rainSrc.start();

  /* ---------- 炉火底噪 ---------- */
  this.fireSrc = ctx.createBufferSource();
  this.fireSrc.buffer = buf; this.fireSrc.loop = true;
  this.fireLP = ctx.createBiquadFilter();
  this.fireLP.type = 'lowpass'; this.fireLP.frequency.value = 380; this.fireLP.Q.value = 0.6;
  this.fireGain = ctx.createGain(); this.fireGain.gain.value = 0;
  this.fireSrc.connect(this.fireLP); this.fireLP.connect(this.fireGain);
  this.fireGain.connect(this.indoorGain);
  this.fireSrc.start();

  /* ---------- 树梢沙沙：高频噪声 + LFO 起伏（风大的天气更响） ---------- */
  this.leavesSrc = ctx.createBufferSource();
  this.leavesSrc.buffer = buf; this.leavesSrc.loop = true;
  this.leavesHP = ctx.createBiquadFilter();
  this.leavesHP.type = 'highpass'; this.leavesHP.frequency.value = 3200;
  this.leavesBP = ctx.createBiquadFilter();
  this.leavesBP.type = 'bandpass'; this.leavesBP.frequency.value = 5200; this.leavesBP.Q.value = 0.5;
  this.leavesGain = ctx.createGain(); this.leavesGain.gain.value = 0;
  this.leavesSrc.connect(this.leavesHP); this.leavesHP.connect(this.leavesBP);
  this.leavesBP.connect(this.leavesGain); this.leavesGain.connect(this.outFilter);
  // 沙沙的"阵风"起伏：两条不同频率的 LFO 叠加，听起来不机械
  this.leavesLFO1 = ctx.createOscillator();
  this.leavesLFO1.type = 'sine'; this.leavesLFO1.frequency.value = 0.13;
  this.leavesLFO1G = ctx.createGain(); this.leavesLFO1G.gain.value = 0.006;
  this.leavesLFO1.connect(this.leavesLFO1G); this.leavesLFO1G.connect(this.leavesGain.gain);
  this.leavesLFO1.start();
  this.leavesLFO2 = ctx.createOscillator();
  this.leavesLFO2.type = 'triangle'; this.leavesLFO2.frequency.value = 0.031;
  this.leavesLFO2G = ctx.createGain(); this.leavesLFO2G.gain.value = 0.004;
  this.leavesLFO2.connect(this.leavesLFO2G); this.leavesLFO2G.connect(this.leavesGain.gain);
  this.leavesLFO2.start();
  this.leavesSrc.start();

  /* ---------- 河流：低涌(200Hz 低通) + 高跳(1.2k 带通) 双层 ---------- */
  this.riverSrc = ctx.createBufferSource();
  this.riverSrc.buffer = buf; this.riverSrc.loop = true;
  this.riverSrc.playbackRate.value = 0.85;
  this.riverLP = ctx.createBiquadFilter();
  this.riverLP.type = 'lowpass'; this.riverLP.frequency.value = 260; this.riverLP.Q.value = 0.9;
  this.riverGain = ctx.createGain(); this.riverGain.gain.value = 0;
  this.riverSrc.connect(this.riverLP); this.riverLP.connect(this.riverGain);
  this.riverGain.connect(this.outFilter);
  // 高频层：水花/汩汩
  this.riverHiSrc = ctx.createBufferSource();
  this.riverHiSrc.buffer = buf; this.riverHiSrc.loop = true;
  this.riverHiSrc.playbackRate.value = 1.35;
  this.riverBP = ctx.createBiquadFilter();
  this.riverBP.type = 'bandpass'; this.riverBP.frequency.value = 1300; this.riverBP.Q.value = 0.6;
  this.riverHiGain = ctx.createGain(); this.riverHiGain.gain.value = 0;
  this.riverHiSrc.connect(this.riverBP); this.riverBP.connect(this.riverHiGain);
  this.riverHiGain.connect(this.outFilter);
  this.riverSrc.start();
  this.riverHiSrc.start();

  /* ---------- 背景音乐：一条独立的增益链 ----------
     ⚠️ musicGain 的**输出端**接在哪里有讲究：
        接 outFilter 会让室内低通闷音也作用在音乐上（进小屋像隔一层木板，很好听），
        但 wind/rain 那些噪声也进 outFilter，混在一起会糊。
        所以：musicGain → musicLP → musicBus → outFilter（与风雨同一条"室内"通路）。
     ⚠️ 初始化时 musicGain 是 0，必须由 main 在音频开启时调 setMusic(true)，
        否则音乐永远听不见。 */
  this.musicGain = ctx.createGain();
  this.musicGain.gain.value = 0;
  this.musicLP = ctx.createBiquadFilter();
  this.musicLP.type = 'lowpass';
  this.musicLP.frequency.value = 1600;
  this.musicLP.Q.value = 0.4;
  this.musicBus = ctx.createGain();
  this.musicBus.gain.value = 0.9;
  this.musicGain.connect(this.musicLP);
  this.musicLP.connect(this.musicBus);
  this.musicBus.connect(this.outFilter);

  this.enabled = true;
  return true;
};

FC.Audio.prototype.setEnabled = function (on) {
  if (on) {
    if (!this.init()) return false;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.startMusic();
  }
  this.enabled = on;
  return true;
};

/* 背景音乐单独开关（不影响风雨等环境音效） */
FC.Audio.prototype.setMusic = function (on) {
  this.musicOn = !!on;
  if (on) {
    if (!this.init()) return false;
    if (this.ctx.state === 'suspended') this.ctx.resume();
    this.startMusic();
  }
  return true;
};

/* 切换天气：调整各层的目标音量与滤波 */
FC.Audio.prototype.setWeather = function (id) {
  if (!this.ctx) return;
  this.weather = id;
  const t = this.ctx.currentTime;
  const set = (param, v, time) => { param.setTargetAtTime(v, this.ctx.currentTime, time || 0.6); };
  // 树梢沙沙基础音量：风越大越响
  const leaves = { sunny: 0.012, mist: 0.006, rain: 0.016, dusk: 0.010, night: 0.007 }[id] || 0.01;
  set(this.leavesGain.gain, leaves, 1.2);
  // 河流基础音量（实际还要乘上距离衰减，见 updateRiver）
  set(this.riverGain.gain, 0.10, 1.0);
  set(this.riverHiGain.gain, 0.05, 1.0);
  switch (id) {
    case 'sunny':
      set(this.windGain.gain, 0.055); set(this.rainGain.gain, 0.0);
      set(this.outFilter.frequency, 18000);
      break;
    case 'mist':
      set(this.windGain.gain, 0.028); set(this.rainGain.gain, 0.0);
      set(this.outFilter.frequency, 6000);
      break;
    case 'rain':
      set(this.windGain.gain, 0.11); set(this.rainGain.gain, 0.16);
      set(this.rainHP.frequency, 1100); set(this.outFilter.frequency, 9000);
      break;
    case 'dusk':
      set(this.windGain.gain, 0.045); set(this.rainGain.gain, 0.0);
      set(this.outFilter.frequency, 14000);
      break;
    case 'night':
      set(this.windGain.gain, 0.038); set(this.rainGain.gain, 0.0);
      set(this.outFilter.frequency, 9000);
      break;
  }
};

/* 进出室内：整体音量 + 低通（墙壁闷音） */
FC.Audio.prototype.setIndoor = function (on) {
  if (!this.ctx) return;
  this.indoor = on;
  const t = this.ctx.currentTime;
  this.outFilter.frequency.setTargetAtTime(on ? 1100 : 16000, t, 0.35);
  this.indoorGain.gain.setTargetAtTime(on ? 0.9 : 0.0, t, 0.35);
  this.fireGain.gain.setTargetAtTime(on ? 0.075 : 0.0, t, 0.4);
};

FC.Audio.prototype.update = function (dt) {
  if (!this.ctx || !this.enabled) {
    if (this.master) this.master.gain.value = FC.damp(this.master.gain.value, 0, 4, dt);
    return;
  }
  const mw = this.weather;
  const target = (mw === 'night') ? 0.5 : (mw === 'rain' ? 0.62 : 0.42);
  this.master.gain.value = FC.damp(this.master.gain.value, target, 2.2, dt);

  /* 炉火噼啪（仅室内） */
  if (this.indoor) {
    this.crackleTimer -= dt;
    if (this.crackleTimer <= 0) {
      this.crackleTimer = FC.rand(0.25, 1.6);
      this.crackle();
    }
  }
  /* 鸟鸣：晴天/黄昏/雾天清晨都叫；夜晚偶尔一声猫头鹰式的低鸣；雨天安静 */
  if (!this.indoor && mw !== 'rain') {
    const isOwl = (mw === 'night');
    this.birdTimer -= dt;
    if (this.birdTimer <= 0) {
      // 白天 2.5~9s 一叫；夜晚 9~20s 一声低鸣
      this.birdTimer = isOwl ? FC.rand(9, 20) : FC.rand(2.2, 7.5);
      this.chirp(isOwl);
    }
  }

  /* 河流：按相机到河的距离调音量（近响远轻，室内隔墙衰减） */
  this.updateRiver();

  /* ---------- 背景音乐：排期推进 ---------- */
  /* ⚠️ 排期必须在**音频整体开启**时才推进。否则关掉环境音效后，
     和声块仍在后台不断新建振荡器（听不见但吃 CPU/显存），
     再打开时会一次性涌出好几秒的叠音。 */
  if (this.musicGain) {
    const want = (this.enabled && this.musicOn) ? 1 : 0;
    this.musicGain.gain.value = FC.damp(this.musicGain.gain.value, want * 0.85, 1.6, dt);
    this.musicTimer = (this.musicTimer === undefined) ? 0.4 : this.musicTimer;
    if (want && this.musicGain.gain.value > 0.02) {
      this.musicTimer -= dt;
      if (this.musicTimer <= 0) this._musicBar();
      this.bellTimer = (this.bellTimer === undefined) ? 4.5 : this.bellTimer - dt;
      if (this.bellTimer <= 0) {
        this.bellTimer = FC.rand(5.5, 11.0);
        this._musicBell();
      }
    }
  }
};

/* ---------- 河流水声随距离衰减 ---------- */
FC.Audio.prototype.updateRiver = function () {
  if (!this.ctx) return;
  const d = this.camDistToRiver;
  // 8m 内全响，40m 外基本听不见（户外还能隐约听到，故不完全归零）
  const att = FC.clamp(1 - (d - 8) / 32, 0.08, 1);
  const indoorMul = this.indoor ? 0.35 : 1;
  const t = this.ctx.currentTime;
  this.riverGain.gain.setTargetAtTime(0.10 * att * indoorMul, t, 0.4);
  this.riverHiGain.gain.setTargetAtTime(0.05 * att * indoorMul, t, 0.4);
};

/* ============================================================
   ⑧ 背景音乐：遗憾、舒缓
   ------------------------------------------------------------
   做法完全合成，不加载任何音频文件：
     · 弦垫：四声部（D2 / A2 / D3 / F3 / A3）用三角波起音、
       正弦波做柔化，走一个很慢的 4 小节和声循环。
       和声第 4 小节用 C9 → 不是回到 D，而是悬着不解决 —— 这就是"遗憾"。
     · 铃音：从五声音阶里挑音，间隔 3~9 秒随机落一颗，
       带 4 秒以上的衰减尾巴，像屋檐外的风铃。
     · 整体走一条极慢的低通扫频，避免听腻。
   ============================================================ */
FC.Audio.prototype.startMusic = function () {
  /* 和声块与铃声的排期由 update() 里的计时器推进；
     这里只保证链已建好（在 init() 里建），并落第一块。 */
  if (!this.ctx || !this.musicGain) return;
  if (!this._musicStarted) {
    this._musicStarted = true;
    this._musicBar();
  }
};

/* ---------- 音乐：推进一个和声块（每 8 秒一块，慢得近乎静止） ---------- */
FC.Audio.prototype._musicBar = function () {
  const ctx = this.ctx, t = ctx.currentTime;
  const bar = this._musicBarIdx || 0;
  /* 四块和声：Dm → Bb → Gm → C9(悬而不决)
     ⚠️ 最后一块不回到主和弦，是刻意的 —— 留给听众一个没落地的地方。 */
  const NOTE = {
    D: 146.83, F: 174.61, A: 220.00, C: 261.63, E: 329.63,
    Bb: 116.54, G: 196.00, D3: 293.66, F3: 349.23, A2: 110.00,
    Bb2: 233.08, D4: 587.33, F2: 87.31, G2: 98.00
  };
  const BARS = [
    [NOTE.D, NOTE.A, NOTE.D3, NOTE.F3, NOTE.A2],       // Dm
    [NOTE.Bb, NOTE.F, NOTE.Bb2, NOTE.D3, NOTE.F3],     // Bb
    [NOTE.G, NOTE.D, NOTE.G2, NOTE.Bb2, NOTE.D3],      // Gm
    [NOTE.D, NOTE.F, NOTE.A, NOTE.C, NOTE.E]           // Dm7/C9 悬置
  ];
  const notes = BARS[bar % BARS.length];
  const dur = 8.0;

  notes.forEach((f, i) => {
    const o1 = ctx.createOscillator();
    o1.type = 'triangle';
    o1.frequency.value = f;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = f * 2.003;               // 轻微失谐，产生"弦的抖动"
    const g = ctx.createGain();
    const peak = 0.055 * (i === 0 ? 1.15 : 1);
    // 慢起慢落（正弦状的包络，避免任何"咔"声）
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + 2.6);
    g.gain.linearRampToValueAtTime(peak * 0.82, t + dur * 0.62);
    g.gain.linearRampToValueAtTime(0.0001, t + dur + 1.4);
    const det = ctx.createBiquadFilter();
    det.type = 'lowpass';
    det.frequency.value = 900 + i * 260;
    det.Q.value = 0.6;
    o1.connect(det); o2.connect(det); det.connect(g);
    g.connect(this.musicBus);
    o1.start(t); o2.start(t);
    o1.stop(t + dur + 1.6); o2.stop(t + dur + 1.6);
  });

  this._musicBarIdx = bar + 1;
  // 排下一块：8 秒后
  this.musicTimer = dur;
};

/* ---------- 音乐：一颗铃声（带很长的余韵） ---------- */
FC.Audio.prototype._musicBell = function () {
  const ctx = this.ctx, t = ctx.currentTime;
  // 五声音阶（D F G A C）+ 八度，挑一颗
  const PENT = [587.33, 698.46, 783.99, 880.00, 1046.50, 1174.66];
  const f = PENT[Math.floor(Math.random() * PENT.length)];
  const o = ctx.createOscillator();
  o.type = 'sine';
  o.frequency.value = f;
  const o2 = ctx.createOscillator();      // 泛音，让铃音有金属感
  o2.type = 'sine';
  o2.frequency.value = f * 2.76;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.030, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 4.4);
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(0.0001, t);
  g2.gain.linearRampToValueAtTime(0.008, t + 0.008);
  g2.gain.exponentialRampToValueAtTime(0.0001, t + 1.6);
  o.connect(g); o2.connect(g2); g.connect(this.musicBus); g2.connect(this.musicBus);
  o.start(t); o2.start(t);
  o.stop(t + 4.6); o2.stop(t + 1.8);
};

/* ---------- 单次音效 ---------- */
FC.Audio.prototype.crackle = function () {
  if (!this.ctx) return;
  const ctx = this.ctx, t = ctx.currentTime;
  const s = ctx.createBufferSource();
  s.buffer = this.noiseBuf;
  s.playbackRate.value = FC.rand(0.8, 2.2);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(FC.rand(0.02, 0.09), t + 0.004);
  g.gain.exponentialRampToValueAtTime(0.0005, t + FC.rand(0.05, 0.22));
  const f = ctx.createBiquadFilter();
  f.type = 'bandpass'; f.frequency.value = FC.rand(500, 2600); f.Q.value = 2.5;
  s.connect(f); f.connect(g); g.connect(this.indoorGain);
  s.start(t, Math.random() * 2, 0.4);
};

FC.Audio.prototype.chirp = function (owl) {
  if (!this.ctx) return;
  const ctx = this.ctx, t = ctx.currentTime;
  if (owl) {
    // 夜晚猫头鹰：低沉的两音"咕——咕"
    for (let i = 0; i < 2; i++) {
      const st = t + i * 0.42;
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.setValueAtTime(340, st);
      o.frequency.exponentialRampToValueAtTime(290, st + 0.22);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, st);
      g.gain.linearRampToValueAtTime(0.020, st + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0004, st + 0.38);
      o.connect(g); g.connect(this.outFilter);
      o.start(st); o.stop(st + 0.45);
    }
    return;
  }
  const notes = 2 + (Math.random() * 4 | 0);
  const base = 1800 + Math.random() * 1400;
  for (let i = 0; i < notes; i++) {
    const st = t + i * FC.rand(0.055, 0.14);
    const o = ctx.createOscillator();
    o.type = 'sine';
    const f0 = base * FC.rand(0.9, 1.35);
    o.frequency.setValueAtTime(f0, st);
    o.frequency.exponentialRampToValueAtTime(f0 * FC.rand(1.15, 1.7), st + 0.045);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, st);
    g.gain.linearRampToValueAtTime(FC.rand(0.010, 0.028), st + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0004, st + FC.rand(0.05, 0.13));
    o.connect(g); g.connect(this.outFilter);
    o.start(st); o.stop(st + 0.2);
  }
};

/* 开关室内灯时的轻微"咔哒" */
FC.Audio.prototype.click = function () {
  if (!this.ctx || !this.enabled) return;
  const ctx = this.ctx, t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'square';
  o.frequency.setValueAtTime(2600, t);
  o.frequency.exponentialRampToValueAtTime(400, t + 0.035);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.045, t);
  g.gain.exponentialRampToValueAtTime(0.0004, t + 0.06);
  o.connect(g); g.connect(this.master);
  o.start(t); o.stop(t + 0.09);
};

/* 脚步声（进屋/踏板上用） */
FC.Audio.prototype.step = function (soft) {
  if (!this.ctx || !this.enabled) return;
  const ctx = this.ctx, t = ctx.currentTime;
  const s = ctx.createBufferSource();
  s.buffer = this.noiseBuf;
  s.playbackRate.value = FC.rand(0.5, 0.9);
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.setValueAtTime(1400, t);
  f.frequency.exponentialRampToValueAtTime(300, t + 0.1);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(soft ? 0.05 : 0.09, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0004, t + 0.13);
  s.connect(f); f.connect(g); g.connect(this.master);
  s.start(t, Math.random() * 2, 0.2);
};
