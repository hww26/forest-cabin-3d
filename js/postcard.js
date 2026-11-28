/* ============================================================
   postcard.js —— 明信片模式
   把渲染画面合成到一张带版式的卡片上：3 套版式 × 自动取景文字。

   设计要点：
   ⚠️ 直接在 <canvas> 上用 2D context 排版，不依赖任何字体文件或图片。
      中文字体用系统字体栈，配合"压暗 + 描边"保证叠在画面上也读得清。
   ⚠️ 诗句按"天气 + 季节 + 时刻"三层挑选，
      所以同一句话不会在四季都出现，卡片有变化。
   ============================================================ */

/* ---------- 诗句库：按 天气/季节/时刻 分类 ---------- */
FC.CARD_POEMS = {
  weather: {
    sunny: ['光穿过林梢\n落成细碎的金子', '晴日无事\n只听风过树梢'],
    mist:  ['雾起时\n森林把秘密都收起来了', '看不远\n正好看看近处'],
    rain:  ['雨落在屋顶\n是森林在轻声说话', '一场雨\n把整座林子洗得发亮'],
    dusk:  ['黄昏把光借给了河\n也借给了我', '傍晚的光\n总是走得特别慢'],
    night: ['灯亮着\n就是有人还在', '夜里听得见\n每一片叶子的呼吸']
  },
  season: {
    spring: ['春天是从一朵花开开始的', '万物刚醒\n声音都很轻'],
    summer: ['树荫浓得化不开\n正好午睡', '夏天把所有绿都用了出来'],
    autumn: ['秋天把整片林子\n染成了信纸的颜色', '叶子落下来的声音\n比风还轻'],
    winter: ['雪把声音都收走了\n只剩呼吸', '林子的冬天\n安静得像一封信']
  },
  hour: {
    dawn:  ['天刚亮\n世界还是软的', '第一缕光\n先照到了屋顶'],
    noon:  ['正午的林子\n连影子都躲起来了', '日头最高的时候\n最适合发呆'],
    dusk:  ['太阳落山之前\n再亮一次给我看', '把这一天的光\n收进口袋'],
    night: ['星星多得像撒出来的米', '夜里的小屋\n是森林的一盏灯']
  }
};

FC.CARD_QUOTES = [
  '风过林梢，万物皆有回响。',
  '此处可居，此处可忘。',
  '把日子过成一座小屋的样子。',
  '光来了又走，树一直都在。'
];

FC.Postcard = function (renderer, scene, camera) {
  this.renderer = renderer;
  this.scene = scene;
  this.camera = camera;
  this.style = 'classic';
  this.canvas = document.getElementById('cdCanvas');
  this.ctx = this.canvas.getContext('2d');
  this.shot = null;          // 缓存的渲染截图（Image）
};

/* ---------- 抓一帧干净的画面（不含 UI，UI 本来就在 DOM 层） ---------- */
FC.Postcard.prototype.grab = function () {
  this.renderer.render(this.scene, this.camera);
  const src = this.renderer.domElement;
  const url = src.toDataURL('image/png');
  const img = new Image();
  const self = this;
  img.onload = function () { self.shot = img; self.draw(); };
  img.src = url;
};

/* ---------- 取一句诗 ---------- */
FC.Postcard.prototype.pickPoem = function (weatherId, seasonId, hour) {
  const W = FC.CARD_POEMS.weather[weatherId];
  const S = FC.CARD_POEMS.season[seasonId];
  const H = FC.CARD_POEMS.hour[hour < 6 ? 'night' : hour < 9 ? 'dawn' : hour < 16 ? 'noon' : hour < 20 ? 'dusk' : 'night'];
  // 三种各取一半概率，保证四季/天气/时刻都有机会出现
  const r = Math.random();
  const pool = (r < 0.42 && W) ? W : (r < 0.78 && S) ? S : H;
  return (pool && pool.length) ? FC.pick(pool) : FC.pick(FC.CARD_QUOTES);
};

/* ---------- 绘制 ---------- */
FC.Postcard.prototype.draw = function (info) {
  if (!this.shot) return;
  info = info || this.info || {};
  const img = this.shot;
  const style = this.style;

  // 版式：竖版明信片比例 3:2
  const CW = 1200, CH = 800;
  this.canvas.width = CW; this.canvas.height = CH;
  const g = this.ctx;

  /* --- 底图：cover 裁切，铺满画布 --- */
  const s = Math.max(CW / img.width, CH / img.height);
  const dw = img.width * s, dh = img.height * s;
  g.drawImage(img, (CW - dw) / 2, (CH - dh) / 2, dw, dh);

  /* --- 按版式加暗角 / 色调 --- */
  if (style === 'film') {
    // 胶片：上下黑边 + 轻微暖调 + 颗粒
    const grad = g.createLinearGradient(0, 0, 0, CH);
    grad.addColorStop(0, 'rgba(230,200,150,0.10)');
    grad.addColorStop(1, 'rgba(20,16,10,0.22)');
    g.fillStyle = grad; g.fillRect(0, 0, CW, CH);
    g.fillStyle = 'rgba(12,11,9,0.92)';
    g.fillRect(0, 0, CW, 54); g.fillRect(0, CH - 54, CW, 54);
    // 齿孔
    g.fillStyle = 'rgba(255,255,255,0.16)';
    for (let x = 26; x < CW - 14; x += 34) {
      g.fillRect(x, 20, 18, 13);
      g.fillRect(x, CH - 33, 18, 13);
    }
  } else if (style === 'poem') {
    // 诗句版：大幅留白 + 中间压暗，字放中央
    const grad = g.createRadialGradient(CW / 2, CH * 0.62, CH * 0.18, CW / 2, CH * 0.62, CW * 0.72);
    grad.addColorStop(0, 'rgba(10,14,12,0.10)');
    grad.addColorStop(1, 'rgba(8,11,10,0.80)');
    g.fillStyle = grad; g.fillRect(0, 0, CW, CH);
  } else {
    // 经典：底部渐暗，左上留白
    const grad = g.createLinearGradient(0, CH * 0.42, 0, CH);
    grad.addColorStop(0, 'rgba(8,11,10,0)');
    grad.addColorStop(1, 'rgba(8,11,10,0.78)');
    g.fillStyle = grad; g.fillRect(0, 0, CW, CH);
    const tl = g.createRadialGradient(0, 0, 0, 0, 0, CW * 0.8);
    tl.addColorStop(0, 'rgba(8,11,10,0.44)');
    tl.addColorStop(1, 'rgba(8,11,10,0)');
    g.fillStyle = tl; g.fillRect(0, 0, CW, CH);
  }

  /* --- 边框 --- */
  g.strokeStyle = 'rgba(255,255,255,0.20)';
  g.lineWidth = style === 'film' ? 4 : 2;
  const inset = style === 'film' ? 66 : 26;
  g.strokeRect(inset, inset, CW - inset * 2, CH - inset * 2);

  /* --- 文字区 --- */
  const F = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
  const line1 = info.title || '林间小屋';
  const line2 = info.sub || '';
  const poemTxt = info.poem || '';
  const dateTxt = info.date || '';
  const placeTxt = info.place || '';

  // 文字阴影工具：让白字压在任何画面上都可读
  const shadow = () => { g.shadowColor = 'rgba(0,0,0,0.7)'; g.shadowBlur = 12; g.shadowOffsetY = 2; };
  const noShadow = () => { g.shadowColor = 'transparent'; g.shadowBlur = 0; g.shadowOffsetY = 0; };

  if (style === 'poem') {
    /* 诗句居中，大字 */
    g.textAlign = 'center';
    const lines = poemTxt.split('\n');
    const baseY = CH * 0.52;
    g.fillStyle = 'rgba(255,252,244,0.96)';
    shadow();
    g.font = '600 42px ' + F;
    lines.forEach((ln, i) => g.fillText(ln, CW / 2, baseY + i * 62));
    noShadow();
    // 落款
    g.fillStyle = 'rgba(255,215,150,0.85)';
    g.font = '400 20px ' + F;
    g.fillText(placeTxt + ' · ' + dateTxt, CW / 2, baseY + lines.length * 62 + 34);
  } else if (style === 'film') {
    /* 胶片：底部黑边上写字 */
    g.textAlign = 'left';
    const y = CH - 24;
    g.fillStyle = 'rgba(255,236,196,0.92)';
    g.font = '500 17px ' + F;
    g.fillText(line1 + (line2 ? ' · ' + line2 : ''), 30, y);
    g.textAlign = 'right';
    g.fillStyle = 'rgba(255,236,196,0.6)';
    g.font = '400 15px ' + F;
    g.fillText(dateTxt, CW - 30, y);
    // 顶部：诗句
    g.textAlign = 'left';
    g.fillStyle = 'rgba(255,246,228,0.88)';
    g.font = '400 16px ' + F;
    g.fillText(poemTxt.replace(/\n/g, '　'), 30, 36);
  } else {
    /* 经典：左下主标题 + 诗句 */
    g.textAlign = 'left';
    g.fillStyle = 'rgba(255,250,240,0.97)';
    shadow();
    g.font = '600 40px ' + F;
    g.fillText(line1, 62, CH - 138);
    g.font = '400 16px ' + F;
    g.fillStyle = 'rgba(255,235,200,0.82)';
    g.fillText(line2, 64, CH - 106);
    /* 分隔线 */
    noShadow();
    g.strokeStyle = 'rgba(255,215,150,0.5)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(64, CH - 84); g.lineTo(64 + 44, CH - 84); g.stroke();
    /* 诗句 */
    shadow();
    g.fillStyle = 'rgba(255,252,246,0.86)';
    g.font = '400 17px ' + F;
    const pl = poemTxt.split('\n');
    pl.forEach((ln, i) => g.fillText(ln, 64, CH - 54 + i * 27));
    /* 右上角日期 */
    noShadow();
    g.textAlign = 'right';
    g.fillStyle = 'rgba(255,235,200,0.72)';
    g.font = '400 15px ' + F;
    g.fillText(dateTxt, CW - 62, 74);
    g.font = '400 12px ' + F;
    g.fillStyle = 'rgba(255,235,200,0.42)';
    g.fillText(placeTxt, CW - 62, 96);
  }

  /* --- 右下角印章 --- */
  g.textAlign = 'center';
  const sx = CW - 74, sy = CH - 74;
  g.strokeStyle = 'rgba(255,120,90,0.72)';
  g.lineWidth = 2;
  g.strokeRect(sx - 22, sy - 22, 44, 44);
  g.fillStyle = 'rgba(255,120,90,0.82)';
  g.font = '500 15px ' + F;
  g.fillText('林', sx, sy - 3);
  g.fillText('居', sx, sy + 16);

  /* --- 胶片颗粒（末尾叠加，避免被上面的操作清掉） --- */
  if (style === 'film') {
    const id = g.getImageData(0, 0, CW, CH);
    const d = id.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (Math.random() - 0.5) * 16;
      d[i] += n; d[i + 1] += n; d[i + 2] += n;
    }
    g.putImageData(id, 0, 0);
  }
};

/* ---------- 对外：设版式 ---------- */
FC.Postcard.prototype.setStyle = function (s) {
  this.style = s;
  this.draw();
};

/* ---------- 对外：保存 ---------- */
FC.Postcard.prototype.save = function (info) {
  const a = document.createElement('a');
  const ts = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  a.download = '林间小屋_明信片_' + (info && info.season ? info.season : '') + '_' + ts + '.png';
  a.href = this.canvas.toDataURL('image/png');
  a.click();
};
