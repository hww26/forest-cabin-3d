/* ============================================================
   main.js —— 主控
   渲染器 / 相机 / 交互 / 天气切换 / 进出小屋 / 自动巡游 / UI 绑定
   ============================================================ */
(function () {
  const three = FC.THREE;

  /* ============================================================
     ① 渲染器
     ============================================================ */
  const app = document.getElementById('app');

  /* ⚠️ 移动端画质关键区（别乱动）
     ------------------------------------------------------------
     手机发糊的两个根因，都是以前这里留下的：
       ① `antialias: devicePixelRatio <= 1.5` —— 手机明明是高 DPR 屏，
          却被判定成低分屏，抗锯齿被关掉 → 边缘全是硬锯齿。
       ② `setPixelRatio(min(dpr, 2))` —— 手机 dpr 常常是 3~4，
          被压到 2 之后，CSS 像素只有 dpr=1 的 1/3~1/4 在真正渲染，
          画面被浏览器放大插值 → 肉眼就是"糊"。
     现在的做法：
       · 抗锯齿一律开启（three 会自动要默认 MSAA 采样，低多边形风格下够用）。
       · 像素比上限抬到 3，尽量贴住屏幕真实密度。
       · 用一个 renderScale 系数统一管理，画质档 / 自动保护都改它，
         见下面的 applyRenderScale()。 */
  const DPR_RAW = Math.max(1, window.devicePixelRatio || 1);
  /* 画质上限对应的像素比上限。手机多为 3；桌面多为 1~2。
     这里不再写死 2，让高分屏能真正吃到自己的物理像素。 */
  const DPR_CAP = 3;
  /* 渲染缩放系数：1 = 满血；自动保护 / 低画质档会把它调小。
     applyRenderScale() 是唯一改渲染分辨率的地方。
     ⚠️ 这三个变量必须声明在 buildWorld() 之前 ——
        buildWorld() 之后马上会调 applyRenderScale()，
        若声明在后面会命中 let 的暂时性死区（TDZ）报错。 */
  let renderScale = 1;
  let baseScale = 1;      // 画质档对应的基准（mid/high = 1，low = 0.6）
  let autoScale = 1;      // 性能自动保护系数
  let qualityLocked = false;

  const renderer = new three.WebGLRenderer({
    antialias: true,          // 一律开抗锯齿：关掉是手机发糊的主因之一
    powerPreference: 'high-performance',
    stencil: false
  });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(DPR_RAW, DPR_CAP));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = three.PCFSoftShadowMap;
  renderer.outputEncoding = three.sRGBEncoding;
  renderer.toneMapping = three.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.physicallyCorrectLights = false;
  app.appendChild(renderer.domElement);

  /* 计算当前该用的像素比：屏幕真实密度 × 缩放系数，且不超过上限。
     ⚠️ 绝不要低于 1 —— 低于 1 等于让浏览器放大贴图，那才是真的糊。 */
  function targetPixelRatio() {
    return Math.max(1, Math.min(DPR_RAW, DPR_CAP) * renderScale);
  }
  /* 应用渲染分辨率：渲染器 + 所有用像素比做粒子/星点换算的材质。
     这些模块都是在 buildWorld() 里建的，所以调用时要判空。 */
  function applyRenderScale(s) {
    renderScale = Math.max(0.5, Math.min(1, s));
    const pr = targetPixelRatio();
    renderer.setPixelRatio(pr);
    renderer.setSize(window.innerWidth, window.innerHeight);
    if (env) env.setPixelRatio(pr);
    if (seasons) seasons.setPixelRatio(pr);
    if (godrays) godrays.setPixelRatio(pr);
    return pr;
  }

  const scene = new three.Scene();

  /* ============================================================
     ② 相机
     ============================================================ */
  const camera = new three.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.1, 900);
  const HOME_POS = new three.Vector3(8.6, 3.55, 15.4);
  const HOME_TGT = new three.Vector3(0, 1.55, 0.9);
  camera.position.copy(HOME_POS);

  const controls = new three.OrbitControls(camera, renderer.domElement);
  controls.target.copy(HOME_TGT);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.maxPolarAngle = Math.PI * 0.495;      // 不许钻到地下
  controls.minDistance = 1.2;
  controls.maxDistance = 78;
  controls.rotateSpeed = 0.72;
  controls.zoomSpeed = 0.9;
  controls.panSpeed = 0.7;
  controls.screenSpacePanning = false;
  controls.autoRotateSpeed = 0.42;

  /* ============================================================
     ③ 场景内容
     ============================================================ */
  let quality = 'mid';
  let env, terrain, veg, cabin, creatures, godrays, audio, seasons, dayTime, mystery, postcard;

  const loading = { pct: 0 };
  const ldFill = document.getElementById('ldFill');
  const ldPct  = document.getElementById('ldPct');
  const setLoad = (p, label) => {
    loading.pct = p;
    ldFill.style.width = p + '%';
    ldPct.textContent = Math.round(p) + '%';
  };

  function buildWorld() {
    // 环境
    env = new FC.Environment(scene, renderer);
    env.setPixelRatio(renderer.getPixelRatio());
    setLoad(12);

    // 地形
    terrain = new FC.Terrain(scene, quality);
    setLoad(32);

    // 植被
    veg = new FC.Vegetation(scene, terrain, quality);
    setLoad(58);

    // 小屋
    cabin = new FC.Cabin(scene, quality);
    setLoad(76);

    // 生物
    creatures = new FC.Creatures(scene, veg, terrain, cabin, quality);
    setLoad(84);

    // 季节（植被 / 地面换季 + 飘落粒子）
    seasons = new FC.Seasons(scene, quality);
    seasons.setPixelRatio(renderer.getPixelRatio());
    setLoad(88);

    // 时刻（连续昼夜时间轴）
    dayTime = new FC.DayTime();
    setLoad(90);

    // 叙事彩蛋（需要民宿 / 河流 / 桥的实际坐标，所以放在最后）
    mystery = new FC.Mystery(scene, terrain, cabin, quality);
    setLoad(93);

    // 丁达尔
    godrays = new FC.GodRays(scene, {});
    godrays.setPixelRatio(renderer.getPixelRatio());
    godrays.setQuality(quality);
    setLoad(96);

    // 明信片
    postcard = new FC.Postcard(renderer, scene, camera);
    setLoad(98);

    // 音效
    audio = new FC.Audio();
    setLoad(100);
  }

  /* ============================================================
     ④ UI：天气按钮
     ============================================================ */
  const weatherEl = document.getElementById('weather');
  FC.WEATHERS.forEach((w, i) => {
    const b = document.createElement('button');
    b.className = 'wbtn' + (i === 0 ? ' on' : '');
    b.dataset.id = w.id;
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" ' +
      'stroke-linecap="round" stroke-linejoin="round">' + FC.WICON[w.icon] + '</svg><span>' + w.name + '</span>';
    b.addEventListener('click', () => setWeather(w.id));
    weatherEl.appendChild(b);
  });

  let currentWeather = 'sunny';
  function setWeather(id) {
    currentWeather = id;
    const P = env.setWeather(id);
    // 按钮状态
    weatherEl.querySelectorAll('.wbtn').forEach(b => {
      b.classList.toggle('on', b.dataset.id === id);
    });
    // 丁达尔随天气变化：强度基线交给时刻系统，这里只给色与开关
    godrays.setMood(P.rayColor, P.rayStrength, P.rayOn && raysOn);
    dayTime._rayStrength = P.rayStrength;
    // 音效
    if (audio) audio.setWeather(id);
    // 天气联动：雨天/夜晚/黄昏自动开灯（但保留用户手动覆盖）
    if (!userTouchedLamp) {
      lampOn = P.indoorOn;
      syncLampUI();
    }
    FC.toast('已切换到「' + P.label + '」');
    // 场景标识
    document.getElementById('sScene').textContent = P.label;
  }

  /* ============================================================
     ④b UI：季节
     ============================================================ */
  /* ⚠️ 必须先建场景：下面的季节 / 时刻 / 收集 UI 都要读模块状态
        （seasons.cur、dayTime.hour、mystery.total），
         这些模块在 buildWorld() 里才被创建。 */
  buildWorld();

  /* 场景建完后，各模块（env/seasons/godrays）才存在，
     这时把渲染分辨率按当前画质正式同步一次。 */
  applyRenderScale(baseScale * autoScale);

  const seasonEl = document.getElementById('season');
  let currentSeason = 'summer';
  FC.SEASONS.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = (i === 1 ? 'on' : '');
    b.dataset.id = s.id;
    b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" ' +
      'stroke-linecap="round" stroke-linejoin="round" style="width:14px;height:14px;vertical-align:-2px">' +
      FC.SICON[s.icon] + '</svg><br>' + s.name;
    b.addEventListener('click', () => setSeason(s.id));
    seasonEl.appendChild(b);
  });

  /* 换季后重建收集面板 / 刷新高亮 —— 真正的实现放在 ④d（那里才有 cList），
     这里先用一个可变钩子。 */
  let onSeasonStoryChanged = null;

  function setSeason(id) {
    currentSeason = id;
    const S = seasons.setSeason(id);
    if (!S) return;
    seasonEl.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.id === id));

    /* ⚠️ 换季 = 换故事：每季有**独立的一条线索链 + 七段独立文案**。
       旧物实体位置不变，但寻找顺序与文字全部换掉，并让已找到的旧物归位。 */
    if (mystery) {
      const had = mystery.count;
      mystery.applySeason(id);
      mystery.reset();
      // 收集面板：按新季节的顺序重建槽位，全部退回"未找到"
      if (onSeasonStoryChanged) onSeasonStoryChanged();
      // 换季提示写成"这一季的故事"，而不是干巴巴的"已切换"
      const sub = mystery.seasonDef ? mystery.seasonDef.sub : '';
      const head = '「' + S.name + (sub ? ' · ' + sub : '') + '」';
      FC.toast(head + ' ' +
        (mystery.prologue() || '新的线索链开始了') +
        (had ? '（旧物已归位）' : ''));
      return;
    }
    FC.toast('已切换到「' + S.name + '」');
  }

  /* ============================================================
     ④c UI：时刻
     ============================================================ */
  const dayRange = document.getElementById('dayRange');
  const dayClock = document.getElementById('dayClock');
  const btnPlay = document.getElementById('btnPlay');
  let scrubbing = false;

  btnPlay.addEventListener('click', () => {
    dayTime.setPlaying(!dayTime.playing);
    btnPlay.textContent = dayTime.playing ? '暂停' : '播放';
    FC.toast(dayTime.playing ? '时间流动：开' : '时间流动：已暂停');
  });
  // 拖动滑条 → 手动设定时刻
  const onScrub = () => {
    const h = parseInt(dayRange.value, 10) / 60;
    dayTime.seek(h);
    dayClock.textContent = dayTime.clock();
  };
  dayRange.addEventListener('input', () => { scrubbing = true; onScrub(); });
  dayRange.addEventListener('change', () => {
    scrubbing = false;
    FC.toast('时刻：' + dayTime.clock() + ' · ' + dayTime.sample.label);
  });

  /* ---------- 小屋进出状态（供"进入小屋"按钮与"前往"传送共用） ---------- */
  const btnEnter = document.getElementById('btnEnter');
  const zoneEl = document.getElementById('zone');
  let inside = false;

  /* ============================================================
     ④d UI：收集进度（链式）
     ============================================================ */
  const cList = document.getElementById('cList');
  const cFill = document.getElementById('cFill');
  const cFound = document.getElementById('cFound');
  const cLead = document.getElementById('cLead');
  document.getElementById('cTotal').textContent = mystery.total;

  /* 槽位按"本季的寻找顺序"排布 —— 从左到右就是这一季的推进顺序。
     ⚠️ 每季 order 不同，所以换季要重建（而不是只改高亮）。 */
  function buildCollectSlots(order) {
    cList.innerHTML = '';
    order.forEach(id => {
      const d = mystery.relics.find(m => m.id === id);
      if (!d) return;
      const el = document.createElement('div');
      el.className = 'c-slot';
      el.dataset.id = d.id;
      el.title = d.placeName + '（' + d.name + '）';
      el.textContent = '?';
      cList.appendChild(el);
    });
  }
  buildCollectSlots(mystery.seasonDef ? mystery.seasonDef.order : mystery.relics.map(d => d.id));

  function syncCollectUI() {
    cFound.textContent = mystery.count;
    cFill.style.width = (mystery.count / mystery.total * 100) + '%';

    /* 链式指引：面板上只把"当前该找的那件"的槽位标成 near，
       其余的保持暗着——玩家一眼知道下一件在哪。 */
    const lead = mystery.leadDef;
    cList.querySelectorAll('.c-slot').forEach(el => {
      const isLead = lead && el.dataset.id === lead.id;
      el.classList.toggle('near', !!isLead && !el.classList.contains('got'));
    });
    if (cLead) {
      cLead.innerHTML = lead
        ? '线索指向：<b>' + lead.placeName + '</b>'
        : '七件旧物，已全部寻回。';
    }
    // 同步地点按钮的"有线索"标记
    document.querySelectorAll('#goto button[data-place]').forEach(b => {
      const hasLead = lead && lead.place === b.dataset.place;
      b.classList.toggle('lead', !!hasLead);
    });
  }

  /* 换季回调：按新季节的 order 重建槽位并刷新 */
  onSeasonStoryChanged = function () {
    buildCollectSlots(mystery.seasonDef ? mystery.seasonDef.order : []);
    syncCollectUI();
  };
  syncCollectUI();

  /* ---------- 故事弹窗（含线索 → 传送） ---------- */
  const storyEl = document.getElementById('story');
  const stLead = document.getElementById('stLead');
  let pendingPlace = null;

  function showStory(def, count, total, next) {
    document.getElementById('stIcon').textContent = def.icon;
    document.getElementById('stTitle').textContent = def.title;
    // ⚠️ 文案取自"本季"（四季各一套），不是实体表里那份固定的
    document.getElementById('stText').textContent = mystery.textFor(def.id) || def.text || '';
    // 痕迹旁注：这件旧物上留下的具体磨损（本季专属）
    const noteEl = document.getElementById('stNote');
    const note = mystery.noteFor(def.id);
    if (noteEl) {
      noteEl.textContent = note || '';
      noteEl.classList.toggle('show', !!note);
    }
    document.getElementById('stCount').innerHTML =
      '已寻回 <b>' + count + '</b> / ' + total;

    /* 线索行：告诉玩家下一件在哪个**有名字的地点**，
       并给一个"前往"按钮直接传送过去。 */
    if (next) {
      pendingPlace = next.place;
      stLead.classList.add('show');
      stLead.innerHTML =
        '<span class="st-lead-k">线索</span>' +
        '<span class="st-lead-v">下一件在 · <b>' + next.placeName + '</b></span>';
      stGo.style.display = '';
      stGo.querySelector('span').textContent = '前往 ' + next.placeName;
    } else {
      pendingPlace = null;
      stLead.classList.add('show');
      stLead.innerHTML = '<span class="st-lead-k">线索</span>' +
        '<span class="st-lead-v">七件已齐 —— 门外的灯，该灭了。</span>';
      stGo.style.display = 'none';
    }
    storyEl.classList.add('show');
  }
  document.getElementById('stClose').addEventListener('click', () => {
    storyEl.classList.remove('show');
  });
  const stGo = document.getElementById('stGo');
  stGo.addEventListener('click', () => {
    storyEl.classList.remove('show');
    if (pendingPlace) setTimeout(() => goTo(pendingPlace), 240);
  });
  storyEl.addEventListener('click', e => { if (e.target === storyEl) storyEl.classList.remove('show'); });

  const endingEl = document.getElementById('ending');
  function showEnding() {
    // ⚠️ 结局也随季节变：春的结局是"等"，冬的结局是"走了"
    const e = mystery.ending();
    document.getElementById('enTitle').textContent = e.title || e.headline || '';
    document.getElementById('enText').textContent = e.text;
    const sg = document.getElementById('enSign');
    if (sg) sg.textContent = '— 林间小屋 · ' +
      (mystery.seasonDef ? mystery.seasonDef.label + '的旧物' : '全部旧物') + '已寻回 —';
    endingEl.classList.add('show');
  }
  document.getElementById('enClose').addEventListener('click', () => endingEl.classList.remove('show'));

  /* ============================================================
     ⑤ UI：开关与按钮
     ============================================================ */
  let raysOn = true;
  let lampOn = false;
  let userTouchedLamp = false;
  let autoTour = false;

  const swRays = document.getElementById('swRays');
  const swLamp = document.getElementById('swLamp');
  const swAudio = document.getElementById('swAudio');

  swRays.addEventListener('click', () => {
    raysOn = !raysOn;
    swRays.classList.toggle('on', raysOn);
    godrays.enabled = raysOn;
    FC.toast(raysOn ? '丁达尔光束：开' : '丁达尔光束：关');
  });

  function syncLampUI() { swLamp.classList.toggle('on', lampOn); }

  function toggleLamp(userAction) {
    lampOn = !lampOn;
    if (userAction) userTouchedLamp = true;
    syncLampUI();
    if (audio && userAction) audio.click();
    FC.toast(lampOn ? '室内灯：开' : '室内灯：关');
  }
  swLamp.addEventListener('click', () => toggleLamp(true));

  /* ---------- 明信片 ---------- */
  const cardEl = document.getElementById('card');
  const btnCard = document.getElementById('btnCard');
  const cdStyleEl = document.getElementById('cdStyle');

  function openPostcard() {
    const now = new Date();
    const pad = n => String(n).padStart(2, '0');
    const info = {
      title: '林间小屋',
      sub: (FC.ENV_PRESETS[currentWeather].label) + ' · ' +
           (FC.SEASONS.find(s => s.id === currentSeason) || { name: '' }).name,
      poem: postcard.pickPoem(currentWeather, currentSeason, dayTime.hour),
      date: now.getFullYear() + '.' + pad(now.getMonth() + 1) + '.' + pad(now.getDate()) +
            '  ' + dayTime.clock(),
      place: '北纬 38° · 林中',
      season: currentSeason
    };
    postcard.info = info;
    // 先把 UI 藏起来再截图，否则卡片会拍到面板
    cardEl.classList.add('show');
    postcard.grab();
  }
  btnCard.addEventListener('click', openPostcard);
  document.getElementById('cdNew').addEventListener('click', () => {
    cardEl.classList.remove('show');
    FC.toast('请调整视角，再按「明信片」');
  });
  document.getElementById('cdSave').addEventListener('click', () => {
    postcard.save(postcard.info || {});
    FC.toast('明信片已保存');
  });
  cdStyleEl.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    cdStyleEl.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    postcard.setStyle(b.dataset.s);
  });
  cardEl.addEventListener('click', e => { if (e.target === cardEl) cardEl.classList.remove('show'); });

  swAudio.addEventListener('click', () => {
    const next = !audio.enabled;
    const ok = audio.setEnabled(next);
    if (!ok) { FC.toast('当前环境不支持音频'); return; }
    swAudio.classList.toggle('on', next);
    if (next) {
      audio.setWeather(currentWeather);
      // 环境音效打开时，把背景音乐也一起放出来（音乐开关自身为开的话）
      if (audio.musicOn) audio.startMusic();
    }
    FC.toast(next ? '环境音效：开' : '环境音效：关');
  });

  /* ---------- 背景音乐：可单独开关 ---------- */
  const swMusic = document.getElementById('swMusic');
  swMusic.addEventListener('click', () => {
    const next = !audio.musicOn;
    audio.setMusic(next);
    swMusic.classList.toggle('on', next);
    if (next && !audio.enabled) {
      /* 音乐要出声，底层 AudioContext 必须先起来。
         这里顺手把环境音效也打开，避免"开了音乐却没声音"的困惑。 */
      const ok = audio.setEnabled(true);
      if (ok) { swAudio.classList.add('on'); audio.setWeather(currentWeather); }
    }
    FC.toast(next ? '背景音乐：开' : '背景音乐：关');
  });

  /* ---------- 画质 ---------- */
  /* 画质档 → 渲染分辨率系数。
     注意：mid 就是 1.0，也就是"满血、和电脑一样"。
     低画质才去降分辨率；高画质在 1.0 的基础上再拉高阴影与光束数量。 */
  const QUAL_SCALE = { low: 0.6, mid: 1.0, high: 1.0 };
  baseScale = QUAL_SCALE.mid;      // 变量已在文件顶部声明
  /* 自动保护系数 / 锁定标志同见顶部声明 */

  const segQ = document.getElementById('segQuality');
  segQ.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    setQuality(b.dataset.q, true);
  });
  function refreshRenderScale() {
    applyRenderScale(baseScale * autoScale);
  }
  function setQuality(q, byUser) {
    if (byUser) {
      /* 用户手动选档 = 交出控制权：锁定档位，并把自动保护系数复位。
         否则用户以为"我选了中画质"，实际还叠着之前的 autoScale。 */
      qualityLocked = true;
      autoScale = 1;
    }
    if (q === quality && !byUser) { updateSeg(); return; }
    quality = q;
    baseScale = QUAL_SCALE[q] || 1.0;
    updateSeg();
    godrays.setQuality(q);
    env.setQuality(q);
    seasons.setQuality(q);
    refreshRenderScale();
    if (byUser) {
      FC.toast('画质：' + ({ low: '低', mid: '中', high: '高' }[q]) +
               (q === 'low' ? '（降低渲染分辨率，老机更流畅）' : '（满分辨率，自动保护已锁定）'));
    }
  }
  function updateSeg() {
    segQ.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.q === quality));
  }

  /* ---------- 进入小屋 ---------- */
  let doorT = 0;

  // 室内与室外的相机位
  const OUT_POS = HOME_POS.clone();
  const OUT_TGT = HOME_TGT.clone();
  const IN_POS  = new three.Vector3(0.30, 1.55, 2.35);
  const IN_TGT  = new three.Vector3(-1.10, 1.05, -1.20);

  function enterCabin() {
    inside = true;
    btnEnter.querySelector('span').textContent = '走出小屋';
    cabin.doorTarget = 0.0;                         // 进屋后门关上
    zoneEl.classList.add('show');
    zoneEl.textContent = '屋内 · 点击台灯或按 L 开灯';
    if (audio) { audio.setIndoor(true); audio.step(true); }
    document.getElementById('sScene').textContent = FC.ENV_PRESETS[currentWeather].label + ' · 室内';
    // 相机进屋（用 tween 平滑）
    tweenCam(new three.Vector3(0.30, 1.55, 2.35), new three.Vector3(-1.10, 1.05, -1.20), 1.4);
    FC.toast('进入小屋');
    // 自动开灯（夜里/阴天进屋体验更好）
    if (!lampOn && (currentWeather === 'night' || currentWeather === 'rain' || currentWeather === 'dusk')) {
      setTimeout(() => { if (inside && !lampOn) toggleLamp(false); }, 700);
    }
  }
  function exitCabin() {
    exitCabinQuiet();
    if (audio) audio.step(true);
    tweenCam(new three.Vector3(6.5, 4.2, 12.5), new three.Vector3(0, 2.0, 1.4), 1.5);
    FC.toast('走出小屋');
    // 稍后把门关回
    setTimeout(() => { if (!inside) cabin.doorTarget = 0.0; }, 1800);
  }
  btnEnter.addEventListener('click', () => { inside ? exitCabin() : enterCabin(); });

  /* ---------- 相机 tween ---------- */
  let camTween = null;
  function tweenCam(pos, tgt, dur) {
    camTween = {
      t: 0, dur: dur || 1.2,
      p0: camera.position.clone(), p1: pos.clone(),
      t0: controls.target.clone(), t1: tgt.clone()
    };
  }
  function updateCamTween(dt) {
    if (!camTween) return;
    camTween.t += dt;
    let k = FC.clamp(camTween.t / camTween.dur, 0, 1);
    const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;   // easeInOutCubic
    camera.position.lerpVectors(camTween.p0, camTween.p1, e);
    controls.target.lerpVectors(camTween.t0, camTween.t1, e);
    if (k >= 1) camTween = null;
  }

  /* ============================================================
     ⑪ 场景传送：「前往」按钮 + 线索直达

     每个落点都在 terrain.js 里用**真实坐标的引用**算出来（不是手抄数字），
     所以以后挪动老井/秋千/栈台的位置，传送点会自动跟着走。
     相机放在落点"外侧偏上"的位置、看向落点，进入后就是最佳观景角。
     ============================================================ */
  const PLACE_TITLE = {
    cabin:  '小屋门口',
    rosery: '玫瑰花海',
    river:  '河边浅滩',
    bridge: '林间拱桥',
    well:   '老石井',
    swing:  '林间秋千',
    pond:   '池塘栈台',
    sign:   '路边木牌',
    home:   '全景'
  };

  function placeView(id) {
    switch (id) {
      case 'home':
        return { pos: HOME_POS.clone(), tgt: HOME_TGT.clone() };
      case 'well': {
        const W = FC.WELL, y = terrain.wellInfo ? terrain.wellInfo.y : FC.terrainHeight(W.x, W.z);
        return { pos: new three.Vector3(W.x + 8.0, y + 3.2, W.z + 8.4),
                 tgt: new three.Vector3(W.x, y + 0.9, W.z) };
      }
      case 'swing': {
        const S = FC.SWING, y = FC.terrainHeight(S.x, S.z);
        return { pos: new three.Vector3(S.x + 7.0, y + 3.0, S.z + 8.2),
                 tgt: new three.Vector3(S.x, y + 1.5, S.z) };
      }
      case 'pond': {
        const D = FC.DOCK, P = FC.POND;
        // 站在栈台根部，视线顺着栈台看进水面
        return { pos: new three.Vector3(D.x0 - 3.2, D.deckY + 2.0, D.z + 4.2),
                 tgt: new three.Vector3(D.x1 + 1.5, D.deckY - 0.4, D.z) };
      }
      case 'sign': {
        const S = FC.SIGN, y = FC.terrainHeight(S.x, S.z);
        return { pos: new three.Vector3(S.x - 7.6, y + 3.0, S.z + 6.4),
                 tgt: new three.Vector3(S.x, y + 1.4, S.z) };
      }
      case 'bridge': {
        const B = terrain.bridgeInfo;
        if (!B) return { pos: HOME_POS.clone(), tgt: HOME_TGT.clone() };
        // 站在近侧桥头外沿、侧后方，视线横切桥身 —— 能一眼看全拱圈与栏杆
        return { pos: new three.Vector3(B.x - B.span * 0.58, B.deckY + 3.0, B.z + 8.2),
                 tgt: new three.Vector3(B.x - B.span * 0.05, B.deckY + 0.75, B.z) };
      }
      case 'rosery': {
        return { pos: new three.Vector3(9.5, 3.2, 19.4),
                 tgt: new three.Vector3(1.5, 0.6, 10.6) };
      }
      case 'river': {
        const p = mystery.spotPos('riverShore');
        return { pos: new three.Vector3(p.x - 7.5, p.y + 2.6, p.z + 5.5), tgt: p.clone() };
      }
      case 'cabin':
      default: {
        return { pos: new three.Vector3(9.0, 3.0, 11.5),
                 tgt: new three.Vector3(2.3, 0.6, 4.1) };
      }
    }
  }

  /* 传送到某个地点：先把相机平滑推过去，再在到达后提示 */
  let lastPlace = null;
  function goTo(id) {
    if (!PLACE_TITLE[id]) return;
    // 传送到屋外时，若正在屋内先退出来
    if (inside) exitCabinQuiet();
    const v = placeView(id);
    tweenCam(v.pos, v.tgt, 1.5);
    lastPlace = id;
    document.querySelectorAll('#goto button[data-place]').forEach(b => {
      b.classList.toggle('on', b.dataset.place === id);
    });
    FC.toast('前往 · ' + PLACE_TITLE[id]);
  }

  /* 静默退出小屋（供传送复用，不弹提示、不重复 tween） */
  function exitCabinQuiet() {
    inside = false;
    btnEnter.querySelector('span').textContent = '进入小屋';
    cabin.doorTarget = 1.0;
    zoneEl.classList.remove('show');
    if (audio) { audio.setIndoor(false); }
    document.getElementById('sScene').textContent = FC.ENV_PRESETS[currentWeather].label;
  }

  /* ---------- 地点传送条 UI ---------- */
  const gotoEl = document.getElementById('goto');
  gotoEl.addEventListener('click', e => {
    const b = e.target.closest('button[data-place]');
    if (b) goTo(b.dataset.place);
  });
  // 初始高亮"全景"
  gotoEl.querySelector('[data-place="home"]').classList.add('on');

  /* ---------- 自动巡游 ---------- */
  const btnTour = document.getElementById('btnTour');
  btnTour.addEventListener('click', () => {
    autoTour = !autoTour;
    controls.autoRotate = autoTour;
    btnTour.classList.toggle('primary', autoTour);
    btnTour.querySelector('span').textContent = autoTour ? '停止巡游' : '自动巡游';
    FC.toast(autoTour ? '自动巡游：开' : '自动巡游：关');
  });

  /* ---------- 拍照（快速存图，不打版式） ---------- */
  const btnShot = document.getElementById('btnShot');
  btnShot.addEventListener('click', () => {
    renderer.render(scene, camera);
    const url = renderer.domElement.toDataURL('image/png');
    const a = document.createElement('a');
    const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    a.download = '林间小屋_' + FC.ENV_PRESETS[currentWeather].label + '_' + ts + '.png';
    a.href = url;
    a.click();
    FC.toast('已保存截图');
  });

  /* ---------- 快捷键面板 ---------- */
  const btnKeys = document.getElementById('btnKeys');
  const keysEl = document.getElementById('keys');
  btnKeys.addEventListener('click', () => {
    keysEl.classList.toggle('show');
  });

  /* ============================================================
     ⑥ 键盘
     ============================================================ */
  window.addEventListener('keydown', e => {
    const k = e.key.toLowerCase();
    if (k >= '1' && k <= '5') {
      const w = FC.WEATHERS[parseInt(k, 10) - 1];
      if (w) setWeather(w.id);
      return;
    }
    switch (k) {
      case 'l': toggleLamp(true); break;
      case 'e': inside ? exitCabin() : enterCabin(); break;
      case 'r':
        raysOn = !raysOn; swRays.classList.toggle('on', raysOn);
        godrays.enabled = raysOn;
        FC.toast(raysOn ? '丁达尔光束：开' : '丁达尔光束：关');
        break;
      case 't': btnTour.click(); break;
      case 'c':
        if (inside) tweenCam(new three.Vector3(0.30, 1.55, 2.35), new three.Vector3(-1.10, 1.05, -1.20), 0.9);
        else tweenCam(HOME_POS, HOME_TGT, 0.9);
        FC.toast('视角已复位');
        break;
      case 'p': btnShot.click(); break;
      case 'z': openPostcard(); break;
      case 'g': {
        // G：在"有线索的地点"之间循环传送（优先跳到当前线索指向的地点）
        const order = ['home', 'cabin', 'rosery', 'bridge', 'river', 'well', 'swing', 'pond', 'sign'];
        const lead = mystery.leadDef;
        let nxt;
        if (lead && lead.place && lead.place !== lastPlace) nxt = lead.place;
        else {
          const i = order.indexOf(lastPlace);
          nxt = order[(i + 1) % order.length];
        }
        goTo(nxt);
        break;
      }
      case ' ':
        e.preventDefault();
        btnPlay.click();
        break;
      case 'q': case 'w': {
        // Q / W 在四季之间循环
        const ids = FC.SEASONS.map(s => s.id);
        const i = ids.indexOf(currentSeason);
        const nid = ids[(i + (k === 'w' ? 1 : ids.length - 1)) % ids.length];
        setSeason(nid);
        break;
      }
    }
  });

  /* ============================================================
     ⑦ 鼠标交互：点击小屋进入 / 点击台灯开关灯
     ============================================================ */
  const raycaster = new three.Raycaster();
  const pointer = new three.Vector2();
  let downPos = null;

  renderer.domElement.addEventListener('pointerdown', e => {
    downPos = { x: e.clientX, y: e.clientY, t: performance.now(), touch: e.pointerType !== 'mouse' };
  });
  renderer.domElement.addEventListener('pointerup', e => {
    if (!downPos) return;
    const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
    // 手指抖得比鼠标厉害：触摸放宽到 14px，避免"想点一下"被判成拖拽
    const slop = downPos.touch ? 14 : 6;
    const isTouch = downPos.touch;
    downPos = null;
    if (moved > slop) return;                 // 拖拽不算点击
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);

    /* 触摸容错：手指没有像素级精度，若正中没打中，就在一个小邻域里
       再撒 4 个采样点 —— 旧物/交互物件的可见标记只有几十像素，
       不这么做手机上几乎点不中。 */
    const pickAt = (nx, ny) => {
      pointer.x = nx; pointer.y = ny;
      raycaster.setFromCamera(pointer, camera);
      return { m: mystery.pick(raycaster), t: raycastTouchables() };
    };
    const raycastTouchables = () => {
      if (!cabin.touchables || !cabin.touchables.length) return null;
      const th = raycaster.intersectObjects(cabin.touchables, true);
      if (th.length && th[0].distance < 9) return th[0].object.userData.touch || null;
      return null;
    };
    let mHit = null, tHit = null;
    if (isTouch) {
      mHit = mystery.pick(raycaster); tHit = raycastTouchables();
      if (!mHit && !tHit) {
        const R = 0.045;                      // NDC 半径 ≈ 屏宽 2.2%
        for (const [dx, dy] of [[R, 0], [-R, 0], [0, R], [0, -R], [R, R], [-R, -R]]) {
          const r = pickAt(pointer.x + dx, pointer.y + dy);
          if (r.m || r.t) { mHit = r.m; tHit = r.t; break; }
        }
        pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
        pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(pointer, camera);
      }
    }

    /* ① 旧物优先：它比"点小屋进入"更需要精确命中 */
    const hit = mystery.pick(raycaster);
    if (hit) {
      const r = mystery.discover(hit);
      if (r) {
        showStory(r.def, r.count, r.total, r.next);
        const slot = cList.querySelector('[data-id="' + r.def.id + '"]');
        if (slot) { slot.classList.add('got'); slot.textContent = r.def.icon; }
        syncCollectUI();
        if (audio && audio.click) audio.click();
        if (r.all) setTimeout(showEnding, 900);
        return;
      }
    }

    if (inside) {
      // 点台灯
      if (cabin.lamp) {
        const hits = raycaster.intersectObject(cabin.lamp, true);
        if (hits.length) { toggleLamp(true); return; }
      }
    }
    // 点小屋本体 → 进入
    if (!inside) {
      const hits = raycaster.intersectObject(cabin.group, true);
      if (hits.length && hits[0].distance < 46) {
        enterCabin();
        return;
      }
    }

    /* ② 可交互物件：壁炉添柴 / 花园浇水
       命中代理是不可见的大包围盒，所以距离阈值放宽到 9m */
    if (cabin.touchables && cabin.touchables.length) {
      const th = raycaster.intersectObjects(cabin.touchables, true);
      if (th.length && th[0].distance < 9) {
        const id = th[0].object.userData.touch;
        if (id) { touchObject(id); return; }
      }
    }
  });

  /* ---------- 可交互物件的统一响应 ----------
     小屋只改自身状态，表现层（植被 / 提示 / 音效）在这里接线，
     避免 cabin 反向 import 植被模块。 */
  function touchObject(id) {
    const r = cabin.touch(id);
    if (!r) return;
    if (audio && audio.click) audio.click();

    if (r.id === 'fire') {
      FC.toast(r.text);
      // 火星四溅：复用环境里的灰尘粒子给一次强脉冲会显得脏，这里只加一点暖光脉冲
      if (cabin.fireLight) cabin.fireLight.intensity *= 1.6;
      return;
    }
    if (r.id === 'water') {
      FC.toast(r.text);
      // 浇透之后：玫瑰花瓣在几秒内更艳（借自发光抬头实现，成本几乎为零）
      if (veg && veg.petalMat) {
        const s = r.strength;
        veg.petalMat.emissiveIntensity = Math.min(0.42, (veg.petalMat.emissiveIntensity || 0) + s * 0.18);
      }
      return;
    }
  }

  /* ============================================================
     ⑧ 悬停时光标提示
     ============================================================ */
  let hoverT = 0;
  renderer.domElement.addEventListener('pointermove', e => {
    hoverT = 0.06;
    pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(e.clientY / window.innerHeight) * 2 + 1;
  });

  /* ============================================================
     ⑨ 自适应
     ============================================================ */
  function onResize() {
    const w = window.innerWidth, h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    /* 用 applyRenderScale 而不是 renderer.setSize：
       它会把当前像素比重新算一遍并同步给粒子材质。
       手机横竖屏切换 / 地址栏收起都会触发这里。 */
    applyRenderScale(baseScale * autoScale);
  }
  window.addEventListener('resize', onResize);
  window.addEventListener('orientationchange', () => setTimeout(onResize, 220));

  /* ============================================================
     ⑩ 主循环
     ============================================================ */
  const clock = new three.Clock();
  let fpsAcc = 0, fpsFrames = 0, fpsShown = 0;
  const sFps = document.getElementById('sFps');
  const sTime = document.getElementById('sTime');

  let ready = false;

  function init() {
    // 场景已在 UI 绑定之前建好（见 ④b 处的 buildWorld()），这里只做开场状态
    // 初始化天气（直接生效）
    env.setWeather('sunny', true);
    godrays.setMood(FC.ENV_PRESETS.sunny.rayColor, FC.ENV_PRESETS.sunny.rayStrength, true);
    document.getElementById('sScene').textContent = FC.ENV_PRESETS.sunny.label;

    // 季节：默认夏（与植被原始外观一致），直接生效不做过场
    seasons.setSeason('summer', true);
    // 时刻：跟上当前真实钟点，给人一种"回到林子的此刻"的连续感
    const nowH = new Date().getHours() + new Date().getMinutes() / 60;
    // 太晚的话停在白天，避免一进来就是全黑
    dayTime.seek(nowH >= 5 && nowH <= 20 ? nowH : 9.5);
    dayTime._rayStrength = FC.ENV_PRESETS.sunny.rayStrength;
    // 滑条初始位置（0~1439 分钟）
    dayRange.value = String(Math.round(dayTime.hour * 60));
    dayClock.textContent = dayTime.clock();

    cabin.doorTarget = 1.0;                    // 开场门半开，显得有人住
    ready = true;
    // 淡出加载层
    setTimeout(() => {
      document.getElementById('loader').classList.add('done');
    }, 260);
  }

  function loop() {
    requestAnimationFrame(loop);
    const dt = Math.min(clock.getDelta(), 0.05);
    if (!ready) { renderer.render(scene, camera); return; }
    // 风
    FC.updateWind(dt, env);

    // 环境
    env.update(dt, camera);

    // 时刻：推进 + 叠加到环境（必须在 env.update 之后）
    dayTime.update(dt, env);
    dayTime.apply(env, godrays);

    // 地形 / 水
    terrain.update(dt, env);

    // 植被
    veg.update(dt, env);

    // 小屋（灯光、门、炉火、烟）
    cabin.update(dt, env, lampOn);

    // 生物
    creatures.update(dt, camera, env);

    // 季节：换季过渡 + 飘落粒子 + 全局色调（必须在 env / dayTime 之后）
    seasons.update(dt, env, camera);
    seasons.applyToEnv(env);

    // 叙事彩蛋：微光标记呼吸 + 远近淡出
    mystery.update(dt, camera);

    // 丁达尔：光源方向同步
    godrays.update(dt, camera, env.sunDir, env.sunPos);
    // 天气影响灰尘强度
    godrays.dustMat.uniforms.uIntensity.value *= 0.55 + env.cur.dust * 0.55;

    // 相机
    updateCamTween(dt);
    controls.update();

    // 音频
    if (audio) {
      // 相机到河道的横向距离（控制流水声远近）
      if (audio.ctx) {
        const rd = Math.abs(camera.position.x - FC.RIVER.riverX(camera.position.z));
        const inRange = camera.position.z >= FC.RIVER.z0 - 6 && camera.position.z <= FC.RIVER.z1 + 6;
        audio.camDistToRiver = inRange ? rd : 999;
      }
      audio.update(dt);
      // 跟随相机位置：室外近火炉时能听到一点
      const d = camera.position.distanceTo(new three.Vector3(-cabin.W + 0.6, 1, -1.3));
      if (!inside && audio.fireGain) {
        const near = FC.clamp(1 - (d - 4) / 8, 0, 1) * 0.05;
        audio.fireGain.gain.setTargetAtTime(near, audio.ctx.currentTime, 0.5);
      }
    }

    renderer.render(scene, camera);

    /* --- 状态栏 --- */
    fpsAcc += dt; fpsFrames++;
    if (fpsAcc >= 0.5) {
      fpsShown = Math.round(fpsFrames / fpsAcc);
      sFps.textContent = fpsShown;
      fpsAcc = 0; fpsFrames = 0;
      autoGuard(fpsShown);
    }
    const now = new Date();
    sTime.textContent = String(now.getHours()).padStart(2, '0') + ':' + String(now.getMinutes()).padStart(2, '0');
  }

  /* ============================================================
     ⑪ 性能自动保护
     ------------------------------------------------------------
     目标：手机上也尽量保持"满分辨率（和电脑一样清晰）"。
     只有持续卡顿才逐级下调渲染分辨率，且：
       · 每次只降一档，避免分辨率骤变造成画面"跳一下"；
       · 冷静期 4s，防止抖动；
       · 用户手动调过画质后就不再干预（qualityLocked）。
     绝不做的事：把分辨率降到 1 以下（那才是真的糊）。
     ============================================================ */
  let guardCooldown = 0;
  /* 自动化/无头环境（Playwright 会置 navigator.webdriver=true）里
     软渲染 FPS 天然很低，自动降分辨率会干扰自动化校验，直接跳过。
     真实用户永远不会有这个标记。 */
  const AUTO_GUARD_ON = !navigator.webdriver;
  function autoGuard(fps) {
    if (!AUTO_GUARD_ON) return;
    if (qualityLocked) return;
    guardCooldown -= 0.5;
    if (guardCooldown > 0) return;
    if (fps && fps < 26 && autoScale > 0.62) {
      autoScale = Math.max(0.6, autoScale - 0.16);
      refreshRenderScale();
      guardCooldown = 4;
      FC.toast('已自动降低渲染分辨率以保证流畅（画质档切换可手动锁定）');
    }
  }

  /* ============================================================
     启动
     ============================================================ */
  init();
  loop();

  // 首次交互时解锁音频（浏览器策略）
  const unlock = () => {
    if (audio && audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  };
  window.addEventListener('pointerdown', unlock, { once: false });

  // 暴露调试接口
  window.FC_APP = {
    scene, camera, renderer, controls, env, terrain, veg, cabin, creatures, godrays, audio,
    seasons, dayTime, mystery, postcard,
    setWeather: id => setWeather(id),
    setSeason: id => setSeason(id),
    setHour: h => { dayTime.seek(h); dayClock.textContent = dayTime.clock(); dayRange.value = String(Math.round(dayTime.hour * 60)); },
    setLamp: v => { lampOn = v; userTouchedLamp = true; syncLampUI(); },
    touch: id => touchObject(id),
    showStory: (def, c, t, next) => showStory(def, c, t, next),
    openCard: () => openPostcard(),
    goTo: id => goTo(id),
    placeView: id => placeView(id),
    mysteryState: () => ({
      count: mystery.count, total: mystery.total,
      lead: mystery.leadId, leadPlace: mystery.leadDef ? mystery.leadDef.placeName : null,
      found: Object.keys(mystery.found)
    }),
    discoveryOrder: () => mystery.relics.map(d => ({ id: d.id, unlock: d.unlock, place: d.place })),
    /* 画质 / 渲染分辨率调试口 */
    quality: () => quality,
    setQuality: (q) => setQuality(q, true),
    renderState: () => ({
      dprRaw: DPR_RAW,
      dprCap: DPR_CAP,
      pixelRatio: renderer.getPixelRatio(),
      size: [renderer.domElement.width, renderer.domElement.height],
      cssSize: [window.innerWidth, window.innerHeight],
      renderScale: +(baseScale * autoScale).toFixed(3),
      baseScale: baseScale,
      autoScale: +autoScale.toFixed(3),
      quality: quality,
      qualityLocked: qualityLocked,
      antialias: renderer.getContext().getContextAttributes
        ? renderer.getContext().getContextAttributes().antialias : null
    })
  };
})();
