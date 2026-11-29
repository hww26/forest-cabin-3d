/* ============================================================
   audio.js —— 环境音效 + 背景音乐（纯 WebAudio 程序合成，零外部资源）
   ① 风：带通滤波的白噪声 + 慢速包络
   ② 雨：高通白噪声 + 随机"雨滴"脉冲
   ③ 炉火：低频噪声爆发 + 偶发噼啪
   ④ 鸟鸣：定时触发的短促 FM 音
   ⑤ 树梢沙沙：高通噪声 + 随风强弱起伏（阵风时更明显）
   ⑥ 河流：双层持续水声（低涌 + 高跳），按相机到河的距离衰减
   ⑦ 室内闷响感：切换场景时整体音量/滤波变化
   ⑧ 背景音乐：16 小节完整曲式的钢琴/八音盒小品，A 小调，
      忧伤（下行叹息）又明亮（大调和弦 + 跳跃琶音），可单独开关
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
        所以：musicGain → masterOut → 室内滤波 → 主输出。
     ⚠️ 初始化时 musicGain 是 0，必须由 main 在音频开启时调 setMusic(true)，
        否则音乐永远听不见。

     音色处理链（这一轮重做）：
       musicGain ─┬──────────────────────────→ masterOut → outFilter
                  └→ musicSend → 混响 → musicReverbGain ┘
     · musicTone：低搁架轻轻抬一点中高频，让铃音/钢琴有"亮"，但不刺耳；
       再削掉 60Hz 以下，避免与河流低频打架。这比原来的 1600Hz 低通"开阔"得多。
     · 混响：程序生成一段 2.6 秒的指数衰减噪声脉冲，模拟森林/木屋的自然回声，
       让音符之间不是干巴巴的，而是像山谷里散开 —— 忧伤感主要来自这里。 */
  this.masterOut = ctx.createGain();
  this.masterOut.gain.value = 1;
  this.masterOut.connect(this.outFilter);

  this.musicGain = ctx.createGain();
  this.musicGain.gain.value = 0;

  this.musicTone = ctx.createBiquadFilter();
  this.musicTone.type = 'highshelf';
  this.musicTone.frequency.value = 2200;
  this.musicTone.gain.value = 2.6;
  const musicHP = ctx.createBiquadFilter();
  musicHP.type = 'highpass';
  musicHP.frequency.value = 62;
  musicHP.Q.value = 0.5;

  this.musicBus = ctx.createGain();
  this.musicBus.gain.value = 0.92;

  this.musicGain.connect(this.musicTone);
  this.musicTone.connect(musicHP);
  musicHP.connect(this.musicBus);
  this.musicBus.connect(this.masterOut);

  /* 混响支路 */
  const rvLen = Math.floor(ctx.sampleRate * 2.6);
  const rvBuf = ctx.createBuffer(2, rvLen, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const dd = rvBuf.getChannelData(ch);
    for (let i = 0; i < rvLen; i++) {
      dd[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rvLen, 2.4);
    }
  }
  this.musicSend = ctx.createGain();
  this.musicSend.gain.value = 0.42;
  this.musicConv = ctx.createConvolver();
  this.musicConv.buffer = rvBuf;
  this.musicReverbGain = ctx.createGain();
  this.musicReverbGain.gain.value = 0.55;
  this.musicSend.connect(this.musicConv);
  this.musicConv.connect(this.musicReverbGain);
  this.musicReverbGain.connect(this.masterOut);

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
     音符仍在后台不断新建振荡器（听不见但吃 CPU），
     再打开时会一次性涌出好几秒的叠音。 */
  if (this.musicGain) {
    const want = (this.enabled && this.musicOn) ? 1 : 0;
    this.musicGain.gain.value = FC.damp(this.musicGain.gain.value, want * 0.9, 1.6, dt);
    if (want && this.musicGain.gain.value > 0.02) {
      this._musicPump();
    } else if (!want) {
      /* 关掉时把下一次排期点重置，重新打开再从当下开始 */
      this.musicNext = 0;
      this._musicStarted = false;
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
   ⑧ 背景音乐：一首 16 小节的纯音乐小品
   ------------------------------------------------------------
   为什么重写：旧版只有"一块和声垫 + 随机铃声"，没有旋律线，
   所以听感单调、压得慌。现在改成有**曲式**的完整小品。

   曲式（每小节 2.4 秒，一轮 38.4 秒）：
     A 段（0-3 小节）i – v – VI – V   ：低回的下行叹息 —— "忧伤"
     B 段（4-7 小节）VI – VII – i – III：上行跳跃琶音，落在大调 —— "欢快"
     A' 段（8-11）  i – VII – VI – V  ：主歌加花，音区抬高一个八度
     B' 段（12-15） VI – VII – i – V  ：华彩爬到最高音再回落，
                                        最后停在属七不解决 → 无缝回 A 段
   同一个曲式连奏三遍，每遍**换一套音色织体**，所以不单一：
     第 1 遍：八音盒（清亮）+ 弦垫轻
     第 2 遍：钢琴（圆润）+ 弦垫厚
     第 3 遍：弦乐（绵长）+ 八音盒在上方加花
   和声全部用大调色彩的和弦（F/G/C/E7），只在低音与旋律落音上
   留小调的影子 —— 这就是"忧伤但欢快"的来源。
   ============================================================ */

/* 音名 → 频率，如 'A2' / 'C#4' / 'Bb3' */
FC._noteFreq = (function () {
  const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  return function (name) {
    const m = /^([A-G])(#|b)?(-?\d)$/.exec(name);
    if (!m) return 440;
    const n = SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0);
    const midi = 12 * (parseInt(m[3], 10) + 1) + n;
    return 440 * Math.pow(2, (midi - 69) / 12);
  };
})();

FC._MUSIC_BAR = 2.4;          // 一小节秒数（4 拍 × 0.6s）
FC._MUSIC_SCORE = [
  /* A 段：下行叹息 —— 忧伤（Am – Em – F – E7） */
  { bass: 'A2', chord: ['A3', 'C4', 'E4'], mel: [[0.0, 'E5', 1.2], [1.2, 'C5', 0.6], [1.8, 'A4', 0.6]] }, // Am
  { bass: 'E2', chord: ['G3', 'B3', 'E4'], mel: [[0.0, 'D5', 1.2], [1.2, 'B4', 0.6], [1.8, 'G4', 0.6]] }, // Em
  { bass: 'F2', chord: ['A3', 'C4', 'F4'], mel: [[0.0, 'C5', 1.2], [1.2, 'A4', 0.6], [1.8, 'C5', 0.6]] }, // F
  { bass: 'E2', chord: ['G#3', 'B3', 'D4'], mel: [[0.0, 'E5', 1.2], [1.2, 'D5', 0.6], [1.8, 'B4', 0.6]] }, // E7
  /* B 段：上行跳跃 —— 欢快（F – G – Am – C） */
  { bass: 'F2', chord: ['A3', 'C4', 'F4'], mel: [[0.0, 'F5', 0.6], [0.6, 'A5', 0.6], [1.2, 'C6', 0.6], [1.8, 'F5', 0.6]] },
  { bass: 'G2', chord: ['B3', 'D4', 'G4'], mel: [[0.0, 'D5', 0.6], [0.6, 'G5', 0.6], [1.2, 'B5', 0.6], [1.8, 'G5', 0.6]] },
  { bass: 'A2', chord: ['A3', 'C4', 'E4'], mel: [[0.0, 'C5', 0.6], [0.6, 'E5', 0.6], [1.2, 'A5', 1.2]] },
  { bass: 'C3', chord: ['C4', 'E4', 'G4'], mel: [[0.0, 'G4', 0.6], [0.6, 'C5', 0.6], [1.2, 'E5', 1.2]] },
  /* A' 段：主歌加花，整体抬高八度 */
  { bass: 'A2', chord: ['A3', 'C4', 'E4'], mel: [[0.0, 'A5', 1.2], [1.2, 'G5', 0.6], [1.8, 'E5', 0.6]] },
  { bass: 'G2', chord: ['B3', 'D4', 'G4'], mel: [[0.0, 'G5', 1.2], [1.2, 'F5', 0.6], [1.8, 'B4', 0.6]] },
  { bass: 'F2', chord: ['A3', 'C4', 'F4'], mel: [[0.0, 'A5', 1.2], [1.2, 'F5', 0.6], [1.8, 'A5', 0.6]] },
  { bass: 'E2', chord: ['G#3', 'B3', 'D4'], mel: [[0.0, 'G#5', 1.2], [1.2, 'B5', 0.6], [1.8, 'E5', 0.6]] },
  /* B' 段：华彩，爬到最高再回落（F – G – Am – E7） */
  { bass: 'F2', chord: ['A3', 'C4', 'F4'], mel: [[0.0, 'A5', 0.6], [0.6, 'C6', 0.6], [1.2, 'F6', 1.2]] },
  { bass: 'G2', chord: ['B3', 'D4', 'G4'], mel: [[0.0, 'B5', 0.6], [0.6, 'D6', 0.6], [1.2, 'G6', 1.2]] },
  { bass: 'A2', chord: ['A3', 'C4', 'E4'], mel: [[0.0, 'C6', 0.6], [0.6, 'E6', 0.6], [1.2, 'A5', 1.2]] },
  { bass: 'E2', chord: ['G#3', 'B3', 'D4'], mel: [[0.0, 'B5', 1.2], [1.2, 'A5', 0.6], [1.8, 'G#5', 0.6]] }
];

/* 三遍织体：决定旋律音色、弦垫厚度 */
FC._MUSIC_VOICES = [
  { mel: 'box',     pad: 0.55, counter: 0 },   // 第 1 遍：八音盒，清亮
  { mel: 'piano',   pad: 1.00, counter: 0 },   // 第 2 遍：钢琴，圆润厚实
  { mel: 'strings', pad: 0.70, counter: 1 }    // 第 3 遍：弦乐 + 上方八音盒加花
];

FC.Audio.prototype.startMusic = function () {
  if (!this.ctx || !this.musicGain) return;
  if (!this._musicStarted) {
    this._musicStarted = true;
    this._musicBarIdx = 0;
    this.musicNext = this.ctx.currentTime + 0.12;
    this._musicPump();
  }
};

/* 提前 0.7 秒把后面几小节的音符排进 WebAudio 时间轴。
   用"绝对时间"推进而不是每帧减 dt，避免掉帧累积成节奏漂移。
   ⚠️ 若页面被切到后台（rAF 暂停）导致 musicNext 落后太多，
      直接跳到当前时间重新开始，而不是把积压的小节一次性涌出来
      （否则恢复瞬间会有好几秒的音符叠在一起炸响）。 */
FC.Audio.prototype._musicPump = function () {
  if (!this.ctx || !this.musicNext) return;
  const now = this.ctx.currentTime;
  if (this.musicNext < now - 0.5) {
    this.musicNext = now + 0.05;
    this._musicBarIdx = 0;              // 从头开始一遍，听感上像"重新起了个头"
  }
  let guard = 0;
  while (this.musicNext < now + 0.7 && guard++ < 6) {
    this._musicBar(this.musicNext, this._musicBarIdx);
    this.musicNext += FC._MUSIC_BAR;
    this._musicBarIdx++;
  }
};

/* ---------- 单个音：一条振荡器 + 包络 ----------
   kind：box / piano / strings / pad / bass
   每个音的尾音都送到混响支路，音符之间自然散开。 */
FC.Audio.prototype._voice = function (f, t, dur, level, kind) {
  const ctx = this.ctx;
  if (!f || !level) return;
  const o1 = ctx.createOscillator();
  const o2 = ctx.createOscillator();
  const g = ctx.createGain();
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass';
  lp.Q.value = 0.5;

  let atk = 0.03, rel = 0.9, detune = 1.004, peak = 0.001;
  switch (kind) {
    case 'box':                       // 八音盒：快起、亮、衰减长
      o1.type = 'sine'; o2.type = 'sine'; o2.frequency.value = f * 3.01;
      atk = 0.006; rel = 0.85; detune = 1; peak = 0.085;
      lp.frequency.value = Math.min(9000, f * 9);
      break;
    case 'piano':                     // 钢琴：圆润，泛音丰富
      o1.type = 'triangle'; o2.type = 'sine'; o2.frequency.value = f * 2.002;
      atk = 0.012; rel = 0.7; detune = 1.0015; peak = 0.095;
      lp.frequency.value = Math.min(6500, f * 6.5);
      break;
    case 'strings':                   // 弦乐：慢起、微失谐、绵长
      o1.type = 'triangle'; o2.type = 'sawtooth'; o2.frequency.value = f;
      atk = 0.45; rel = 0.55; detune = 1.007; peak = 0.052;
      lp.frequency.value = 2600;
      break;
    case 'pad':                       // 弦垫：更慢更轻
      o1.type = 'triangle'; o2.type = 'sine'; o2.frequency.value = f * 2.004;
      atk = 0.9; rel = 0.6; detune = 1.006; peak = 0.030;
      lp.frequency.value = 2000;
      break;
    default:                          // 低音
      o1.type = 'sine'; o2.type = 'triangle'; o2.frequency.value = f;
      atk = 0.5; rel = 0.6; detune = 1.003; peak = 0.105;
      lp.frequency.value = 900;
      break;
  }
  o1.frequency.value = f;
  if (kind !== 'box' && kind !== 'piano') o2.frequency.value = f * detune;

  const T = t + dur;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peak, t + atk);
  g.gain.setTargetAtTime(peak * 0.62, t + atk, Math.max(0.3, dur * 0.35));
  g.gain.setTargetAtTime(0.0001, T, rel * 0.35);

  o1.connect(lp); o2.connect(lp); lp.connect(g);
  g.connect(this.musicBus);
  if (this.musicSend) g.connect(this.musicSend);
  const stopAt = T + rel + 0.4;
  o1.start(t); o2.start(t);
  o1.stop(stopAt); o2.stop(stopAt);
};

/* ---------- 排一个小节 ---------- */
FC.Audio.prototype._musicBar = function (t, idx) {
  if (!this.ctx) return;
  const bar = FC._MUSIC_SCORE[idx % FC._MUSIC_SCORE.length];
  const pass = Math.floor(idx / FC._MUSIC_SCORE.length) % FC._MUSIC_VOICES.length;
  const V = FC._MUSIC_VOICES[pass];
  const BAR = FC._MUSIC_BAR;
  const nf = FC._noteFreq;

  /* 低音：整小节铺底 */
  this._voice(nf(bar.bass), t, BAR * 0.95, 1.0, 'bass');

  /* 弦垫：整小节，厚度随织体变化 */
  bar.chord.forEach((nm, i) => {
    this._voice(nf(nm), t + 0.02 * i, BAR * 0.98, V.pad * (i === 0 ? 1.0 : 0.8), 'pad');
  });

  /* 旋律 */
  bar.mel.forEach(([on, nm, dur]) => {
    this._voice(nf(nm), t + on, dur, 1.0, V.mel);
  });

  /* 第三遍：上方八度加一朵八音盒回声，错开半拍，制造"空谷有回音" */
  if (V.counter) {
    bar.mel.forEach(([on, nm, dur], i) => {
      if (i % 2 === 0) this._voice(nf(nm) * 2, t + on + 0.3, dur * 0.8, 0.45, 'box');
    });
  }
};

/* 兼容旧调用：以前叫 _musicBell，现在是"忽然一颗高音"，偶尔加颗露珠 */
FC.Audio.prototype._musicBell = function () {
  if (!this.ctx) return;
  /* 用当前小节的调内音，避免出现不协和的音 */
  const idx = (this._musicBarIdx || 0) % FC._MUSIC_SCORE.length;
  const bar = FC._MUSIC_SCORE[idx];
  const nm = bar.mel[Math.floor(Math.random() * bar.mel.length)][1];
  const f = FC._noteFreq(nm) * 2;
  this._voice(f, this.ctx.currentTime, 1.6, 0.35, 'box');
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
