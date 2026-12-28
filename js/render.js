// 折光小岛 · 渲染层（纯 Canvas 2D 绘制，无图片 / 无音频素材）
// 所有坐标使用「设计坐标」：宽固定 375，高按屏幕比例换算（designH = cssH / cssW * 375）

const LEVELS = require('./levels.js');
const ACHV = require('./achv.js');
const CHALLENGE = require('./challenge.js');
const TIDE = require('./tide.js');
const LORE = require('./lore.js');

const C = {
  ink: '#ECF3FF',
  sub: '#93A9CE',
  dim: '#61759A',
  gold: '#FFD98A',
  goldHi: '#FFF3D0',
  goldDeep: '#F0AE48',
  cyan: '#7FE7FF',
  violet: '#B9A5FF',
  panelTop: '#182A4C',
  panelBot: '#0D1830'
};

// 4.0 光束 / 光源 / 光晶调色板（金 S 万能；红 r / 绿 g / 蓝 b 只点亮同色光晶 1/2/3）
const PAL = {
  gold: { rgb: '255,198,96', glow: '255,208,110', hi: '#FFF9E3', mid: '#FFD678', deep: '#EE9F36', core: '#FFFBE9', emblem: '#FFE4A8', dark: '#2B3E66' },
  red: { rgb: '255,108,128', glow: '255,116,136', hi: '#FFE1E6', mid: '#FF8294', deep: '#D64C62', core: '#FFEDF0', emblem: '#FF9FAE', dark: '#45202C' },
  green: { rgb: '96,232,152', glow: '100,238,160', hi: '#E0FFEA', mid: '#6FE3A1', deep: '#2FA76B', core: '#F0FFF5', emblem: '#9AF0BF', dark: '#123B2A' },
  blue: { rgb: '110,174,255', glow: '110,178,255', hi: '#E2F0FF', mid: '#7DB9FF', deep: '#3E7CD8', core: '#F0F7FF', emblem: '#A8CEFF', dark: '#16294C' }
};
const SOURCE_COLORS = { S: 'gold', r: 'red', g: 'green', b: 'blue' };
const TARGET_COLORS = { T: 'gold', '1': 'red', '2': 'green', '3': 'blue' };
const PORTAL_COLORS = [
  { ring: '#8FF3E6', rgb: '120,240,225' },
  { ring: '#FFD08A', rgb: '255,200,120' }
];
// 六章主题背景（0 标题/日常，1–6 对应章节）
const THEMES = [
  { top: '#040814', mid: '#09142C', bot: '#0F1F3F', a: '96,126,255', b: '64,132,255' },
  { top: '#050A17', mid: '#0A1830', bot: '#122447', a: '255,196,120', b: '72,140,255' },
  { top: '#050B18', mid: '#0A1B32', bot: '#112B49', a: '120,208,255', b: '64,168,255' },
  { top: '#08081A', mid: '#141333', bot: '#1A1C4A', a: '168,130,255', b: '110,96,255' },
  { top: '#030F14', mid: '#082027', bot: '#0C2C36', a: '80,224,220', b: '40,170,210' },
  { top: '#0D0716', mid: '#1C1030', bot: '#261844', a: '255,120,170', b: '150,96,255' },
  { top: '#0E0A08', mid: '#1C1620', bot: '#2A2030', a: '255,190,100', b: '255,130,80' },
  { top: '#040818', mid: '#0E1838', bot: '#1A1F4A', a: '190,176,255', b: '112,164,255' }
];

const FONT_SANS = '"PingFang SC","Hiragino Sans GB","Microsoft YaHei","Noto Sans CJK SC",sans-serif';
const FONT_SERIF = '"STKaiti","KaiTi","Kaiti SC","Songti SC","Noto Serif CJK SC",serif';

function clamp(v, a, b) {
  return v < a ? a : v > b ? b : v;
}
function lerp(a, b, t) {
  return a + (b - a) * t;
}
function hexA(hex, a) {
  const h = String(hex || '').replace('#', '');
  if (h.length !== 6) return 'rgba(160,200,255,' + a + ')';
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return 'rgba(' + r + ',' + g + ',' + b + ',' + a + ')';
}
function easeOutCubic(t) {
  const p = 1 - clamp(t, 0, 1);
  return 1 - p * p * p;
}
function easeOutBack(t) {
  const x = clamp(t, 0, 1) - 1;
  return 1 + 2.70158 * x * x * x + 1.70158 * x * x;
}
function formatUnlockDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  if (isNaN(d.getTime())) return '';
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
}

// 圆角矩形路径（不直接依赖 ctx.roundRect）
function rr(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

function starPath(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const ang = -Math.PI / 2 + (i * Math.PI) / 5;
    const rad = i % 2 === 0 ? r : r * 0.46;
    const x = cx + Math.cos(ang) * rad;
    const y = cy + Math.sin(ang) * rad;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
}

// 四芒星闪光
function sparkle(ctx, x, y, r, alpha) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#FFF8E4';
  ctx.beginPath();
  ctx.moveTo(x, y - r);
  ctx.quadraticCurveTo(x + r * 0.14, y - r * 0.14, x + r, y);
  ctx.quadraticCurveTo(x + r * 0.14, y + r * 0.14, x, y + r);
  ctx.quadraticCurveTo(x - r * 0.14, y + r * 0.14, x - r, y);
  ctx.quadraticCurveTo(x - r * 0.14, y - r * 0.14, x, y - r);
  ctx.fill();
  ctx.restore();
}

function makeStars() {
  // 确定性伪随机，保证每次打开星空位置一致
  let seed = 20261219;
  function rnd() {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const list = [];
  for (let i = 0; i < 58; i++) {
    list.push({
      nx: rnd(),
      ny: rnd() * 0.86,
      r: 0.6 + rnd() * 1.1,
      base: 0.22 + rnd() * 0.5,
      spd: 0.5 + rnd() * 1.3,
      ph: rnd() * 6.283
    });
  }
  return list;
}

function createRenderer(platform) {
  const ctx = platform.ctx;
  const stars = makeStars();
  let view = null;
  let gridW = 7, gridH = 9;
  let lastArgs = null;
  let a11y = { reducedMotion: false, highContrast: false, colorBlind: false };
  function setA11y(s) {
    const o = s || {};
    a11y = { reducedMotion: !!o.reducedMotion, highContrast: !!o.highContrast, colorBlind: !!o.colorBlind };
  }

  function computeView(cssW, cssH, dpr, safeTop) {
    const W = 375;
    const H = (cssH / cssW) * W;
    const unit = W / cssW;
    const scale = (cssW * dpr) / W;
    const padTop = Math.max(14, safeTop * unit + 8);

    const hudY = padTop + 2;
    // 右上角是抖音小游戏胶囊按钮（约 padTop+32 以下），HUD 右侧信息整体下移避开
    const hudBottom = padTop + 88;
    const availH = H - hudBottom - 106;
    let cell = Math.min((W - 32) / gridW, availH / gridH, 50);
    if (cell < 30) cell = 30;
    const boardW = cell * gridW;
    const boardH = cell * gridH;
    const boardX = (W - boardW) / 2;
    const boardY = hudBottom + Math.max(4, (availH - boardH) * 0.5);
    const boardBottom = boardY + boardH;
    const hintY = boardBottom + 24;
    // 底部五键：选关 / 撤销 / 提示 / 重来 / 音效
    const btnW = 65;
    const btnH = 36;
    const btnGap = 5;
    const btnY = boardBottom + 42;
    const bx = (W - (btnW * 5 + btnGap * 4)) / 2;

    // 开始页（矮屏 H < 730 使用紧凑布局：缩小标题与插画，给摘要/进度条/页脚留出空间）
    const titleCompact = H < 730;
    const titleY = titleCompact ? padTop + H * 0.2 + 8 : padTop + H * 0.205 + 16;
    const ctaY = titleCompact ? H * 0.632 : H * 0.688;
    const pillW = 66;
    const pillH = 26;
    const pillGap = 5;
    const pillY = titleCompact ? ctaY + 136 : ctaY + 146;
    const pillX = (W - (pillW * 5 + pillGap * 4)) / 2;
    // 进度摘要位于「玩法 / 徽章 / 周试炼」与页脚之间
    const pillBottom = pillY + pillH;
    const titleFootY = H - 24;
    const summaryTight = !titleCompact && (titleFootY - pillBottom < 40);
    const notesBtn = { x: 14, y: padTop + 44, w: 34, h: 34 };
    const title = {
      compact: titleCompact,
      tagY: padTop + 22,
      titleY: titleY,
      titleSize: titleCompact ? 54 : 62,
      titleSpread: titleCompact ? 64 : 74,
      subY: titleCompact ? titleY + 45 : titleY + 54,
      artBaseY: titleCompact ? padTop + H * 0.52 : padTop + H * 0.545,
      artScale: titleCompact ? 0.82 : 1,
      chainOffset: titleCompact ? 32 : 42,
      cta: { x: (W - 214) / 2, y: ctaY, w: 214, h: 52 },
      daily: { x: (W - 214) / 2, y: ctaY + (titleCompact ? 58 : 62), w: 214, h: 34 },
      select: { x: (W - 108) / 2, y: ctaY + (titleCompact ? 98 : 106), w: 108, h: 32 },
      rules: { x: pillX, y: pillY, w: pillW, h: pillH },
      achv: { x: pillX + pillW + pillGap, y: pillY, w: pillW, h: pillH },
      challenge: { x: pillX + (pillW + pillGap) * 2, y: pillY, w: pillW, h: pillH },
      weekly: { x: pillX + (pillW + pillGap) * 3, y: pillY, w: pillW, h: pillH },
      tide: { x: pillX + (pillW + pillGap) * 4, y: pillY, w: pillW, h: pillH },
      notes: notesBtn,
      summaryY: titleCompact ? pillBottom + 14 : (summaryTight ? pillBottom + 6 : pillBottom + 18),
      summarySize: titleCompact ? 11 : (summaryTight ? 10.5 : 12),
      barY: titleCompact ? pillBottom + 24 : (summaryTight ? pillBottom + 12 : pillBottom + 30),
      barH: titleCompact ? 4 : (summaryTight ? 3 : 5),
      barW: 150,
      footY: titleCompact ? H - 20 : (summaryTight ? H - 13 : titleFootY)
    };
    {
      const cNodes = LEVELS.CHAPTERS || [];
      const chainY = title.artBaseY + (title.chainOffset || 42);
      const nodeGap = 36;
      const nodeStart = 187.5 - ((Math.max(cNodes.length, 1) - 1) * nodeGap) / 2;
      title.chainY = chainY;
      title.nodes = cNodes.map(function (chp, ni) {
        return { x: nodeStart + ni * nodeGap - 16, y: chainY - 15, w: 32, h: 40, chapter: ni };
      });
    }

    // 标题页 / 结局页左上角声音开关；右上角设置入口
    const soundBtn = { x: 14, y: padTop + 4, w: 34, h: 34 };
    const settingsBtn = { x: W - 48, y: padTop + 4, w: 34, h: 34 };

    // 过关面板
    const cw = 302;
    const ch = 264;
    const cpx = (W - cw) / 2;
    const cpy = (H - ch) / 2 - 14;
    const clear = {
      x: cpx, y: cpy, w: cw, h: ch,
      titleY: cpy + 52,
      starsY: cpy + 108,
      starX: [cpx + 108, cpx + 151, cpx + 194],
      msgY: cpy + 148,
      bestY: cpy + 167,
      btn: { x: W / 2 - 88, y: cpy + 186, w: 176, h: 46 }
    };

    // 选关面板（六章分两页，每页 3 章 × 10 关，5 列 × 2 行 / 章）
    const sw = 322;
    const sh = 442;
    const spx = (W - sw) / 2;
    const spy = (H - sh) / 2 - 8;
    const gx = spx + (sw - 300) / 2;
    const selPages = [];
    const CHAPTERS = LEVELS.CHAPTERS || [];
    const perPage = 3;
    const pageCount = Math.max(1, Math.ceil(CHAPTERS.length / perPage));
    for (let page = 0; page < pageCount; page++) {
      const btns = [];
      const chapters = [];
      let sy = spy + 58;
      for (let slot = 0; slot < perPage; slot++) {
        const ci = page * perPage + slot;
        if (ci >= CHAPTERS.length) break;
        const chp = CHAPTERS[ci];
        chapters.push({ x: gx + 2, right: gx + 298, y: sy + 8, name: chp.label, color: chp.color, from: chp.from, to: chp.to });
        sy += 20;
        for (let k = 0; k < 10; k++) {
          const col = k % 5;
          const row = Math.floor(k / 5);
          btns.push({ x: gx + col * 62, y: sy + row * 46, w: 52, h: 41, chapter: ci, levelIndex: chp.from - 1 + k });
        }
        sy += 41 * 2 + 5;
        if (slot < perPage - 1) sy += 6;
      }
      selPages.push({ btns: btns, chapters: chapters });
    }
    const select = {
      x: spx, y: spy, w: sw, h: sh, titleY: spy + 28,
      pages: selPages,
      btns: selPages[0].btns,
      chapters: selPages[0].chapters,
      prev: { x: spx + 14, y: spy + 14, w: 30, h: 28 },
      next: { x: spx + sw - 44, y: spy + 14, w: 30, h: 28 },
      pageLabelY: spy + 47,
      home: { x: W / 2 - 102, y: spy + sh - 46, w: 94, h: 34 },
      close: { x: W / 2 + 8, y: spy + sh - 46, w: 94, h: 34 }
    };

    // 本地成就墙（16 枚徽章 4 列 × 4 行 + 统计 + 成就海报）
    const aw = 322;
    const ah = 540;
    const apx = (W - aw) / 2;
    const apy = (H - ah) / 2 - 8;
    const acw = 68, ach = 76, acgx = 7, acgy = 8;
    const agx = apx + (aw - (acw * 4 + acgx * 3)) / 2;
    const achvCards = [];
    for (let i = 0; i < ACHV.LIST.length; i++) {
      const col = i % 4;
      const row = Math.floor(i / 4);
      achvCards.push({ x: agx + col * (acw + acgx), y: apy + 80 + row * (ach + acgy), w: acw, h: ach });
    }
    const achv = {
      x: apx, y: apy, w: aw, h: ah,
      titleY: apy + 26,
      subY: apy + 45,
      statsY: apy + 64,
      cards: achvCards,
      share: { x: W / 2 - 96, y: apy + ah - 118, w: 192, h: 40 },
      close: { x: W / 2 - 60, y: apy + ah - 62, w: 120, h: 32 }
    };

    // 玩法说明面板（8 条：星门传送 + 三色光谱）
    const rw = 312;
    const rh = 492;
    const rpx = (W - rw) / 2;
    const rpy = (H - rh) / 2 - 8;
    const rulesRows = [];
    for (let i = 0; i < 8; i++) rulesRows.push(rpy + 84 + i * 43.5);
    const rules = {
      x: rpx, y: rpy, w: rw, h: rh,
      titleY: rpy + 30,
      subY: rpy + 54,
      rows: rulesRows,
      close: { x: W / 2 - 66, y: rpy + rh - 42, w: 132, h: 34 }
    };

    // 新机关解锁卡（第 31 / 41 关首次进入时弹出）
    const mw = 306;
    const mh = 352;
    const mpx = (W - mw) / 2;
    const mpy = (H - mh) / 2 - 10;
    const mechanic = {
      x: mpx, y: mpy, w: mw, h: mh,
      titleY: mpy + 44,
      subY: mpy + 72,
      artY: mpy + 140,
      line1Y: mpy + 194,
      line2Y: mpy + 220,
      line3Y: mpy + 246,
      btn: { x: W / 2 - 96, y: mpy + 276, w: 192, h: 44 }
    };

    // 每周试炼面板
    const ww = 312;
    const wh = 366;
    const wpx = (W - ww) / 2;
    const wpy = (H - wh) / 2 - 8;
    const weekly = {
      x: wpx, y: wpy, w: ww, h: wh,
      titleY: wpy + 32,
      subY: wpy + 55,
      card: { x: wpx + 18, y: wpy + 72, w: ww - 36, h: 138 },
      nameY: wpy + 100,
      hintY: wpy + 124,
      rule1Y: wpy + 154,
      rule2Y: wpy + 176,
      statsY: wpy + 234,
      streakY: wpy + 255,
      start: { x: W / 2 - 108, y: wpy + 272, w: 216, h: 46 },
      close: { x: W / 2 - 60, y: wpy + 326, w: 120, h: 30 }
    };

    // 每周试炼战报面板（结算后可复制分享文案）
    const rpw = 316;
    const rph = 468;
    const rpx2 = (W - rpw) / 2;
    const rpy2 = (H - rph) / 2 - 8;
    const report = {
      x: rpx2, y: rpy2, w: rpw, h: rph,
      titleY: rpy2 + 34,
      subY: rpy2 + 58,
      card: { x: rpx2 + 18, y: rpy2 + 76, w: rpw - 36, h: 270 },
      brandY: rpy2 + 100,
      issueY: rpy2 + 124,
      nameY: rpy2 + 154,
      starsY: rpy2 + 192,
      movesY: rpy2 + 230,
      bestY: rpy2 + 252,
      streakY: rpy2 + 280,
      footY: rpy2 + 316,
      toastY: rpy2 + 359,
      copy: { x: W / 2 - 158, y: rpy2 + 372, w: 148, h: 44 },
      image: { x: W / 2 + 10, y: rpy2 + 372, w: 148, h: 44 },
      done: { x: W / 2 - 66, y: rpy2 + 426, w: 132, h: 30 }
    };

    // 星辉试炼面板（12 道 9×11 大棋盘大师关，4 列 × 3 行）
    const cwv = 324, chv = 492;
    const cpxv = (W - cwv) / 2, cpyv = (H - chv) / 2 - 8;
    const chCards = [];
    for (let i = 0; i < 12; i++) {
      const col = i % 4, row = Math.floor(i / 4);
      chCards.push({ x: cpxv + 18 + col * 72, y: cpyv + 84 + row * 116, w: 66, h: 104, index: i });
    }
    const challenge = {
      x: cpxv, y: cpyv, w: cwv, h: chv,
      titleY: cpyv + 32, subY: cpyv + 56, cards: chCards,
      close: { x: W / 2 - 62, y: cpyv + chv - 46, w: 124, h: 34 }
    };

    // 5.0 灯塔手记面板（七页：序 + 六章）
    const nww = 322, nhh = Math.min(520, H - 28);
    const npxx = (W - nww) / 2, npyy = (H - nhh) / 2 - 4;
    const noteCards = [];
    for (let i = 0; i < LORE.notes.length; i++) {
      noteCards.push({ x: npxx + 12, y: npyy + 68 + i * 58, w: nww - 24, h: 54, index: i });
    }
    const notes = {
      x: npxx, y: npyy, w: nww, h: nhh,
      titleY: npyy + 28, subY: npyy + 50,
      cards: noteCards,
      close: { x: W / 2 - 60, y: npyy + nhh - 39, w: 120, h: 30 }
    };

    // 5.0 月潮回廊面板（14 道月相潮汐专家关，2 列 × 7 行）
    const twv = 326, thv = Math.min(502, H - 36);
    const tpxv = (W - twv) / 2, tpyv = (H - thv) / 2 - 4;
    const tiCards = [];
    for (let i = 0; i < TIDE.levels.length; i++) {
      const col = i % 2, row = Math.floor(i / 2);
      tiCards.push({ x: tpxv + 12 + col * 155, y: tpyv + 86 + row * 52, w: 147, h: 47, index: i });
    }
    const tide = {
      x: tpxv, y: tpyv, w: twv, h: thv,
      titleY: tpyv + 32, subY: tpyv + 56, cards: tiCards,
      close: { x: W / 2 - 62, y: tpyv + thv - 44, w: 124, h: 34 }
    };

    // 设置面板（音量 / 触感 / 可访问性）
    const stw = 312, sth = 408;
    const stx = (W - stw) / 2, sty = (H - sth) / 2 - 8;
    const toggleDefs = [
      { key: 'haptics', label: '触感震动' },
      { key: 'reducedMotion', label: '减少动效' },
      { key: 'highContrast', label: '高对比模式' },
      { key: 'colorBlind', label: '色弱增强角标' }
    ];
    const settingsToggles = [];
    for (let ti = 0; ti < toggleDefs.length; ti++) {
      const col = ti % 2, row = Math.floor(ti / 2);
      settingsToggles.push({
        key: toggleDefs[ti].key, label: toggleDefs[ti].label,
        x: stx + 24 + col * (126 + 12), y: sty + 216 + row * 52, w: 126, h: 44
      });
    }
    const settings = {
      x: stx, y: sty, w: stw, h: sth,
      titleY: sty + 30, subY: sty + 51,
      muteLabelY: sty + 78,
      mute: { x: stx + stw - 88, y: sty + 64, w: 64, h: 28 },
      sfxLabelY: sty + 118, sfxTrack: { x: stx + 24, y: sty + 134, w: stw - 48, h: 14 },
      musicLabelY: sty + 170, musicTrack: { x: stx + 24, y: sty + 186, w: stw - 48, h: 14 },
      toggles: settingsToggles,
      close: { x: W / 2 - 62, y: sty + 362, w: 124, h: 32 }
    };

    // 六章序章叙事卡（首次进入章节 / 标题岛屿节点回看）
    const sw2 = 312, sh2 = 430;
    const spx2 = (W - sw2) / 2, spy2 = (H - sh2) / 2 - 6;
    const story = {
      x: spx2, y: spy2, w: sw2, h: sh2,
      tagY: spy2 + 30, titleY: spy2 + 62, subY: spy2 + 88,
      sealY: spy2 + 136, nodeY: spy2 + 188, nodeLabelY: spy2 + 204,
      lineYs: [spy2 + 232, spy2 + 258, spy2 + 284],
      btn: { x: W / 2 - 104, y: spy2 + 312, w: 208, h: 44 },
      close: { x: W / 2 - 62, y: spy2 + 368, w: 124, h: 32 }
    };

    // 结局页
    const finTitleY = padTop + H * 0.1;
    const finArtBaseY = padTop + H * 0.52;
    const finale = {
      titleY: finTitleY,
      subY: finTitleY + 44,
      artBaseY: finArtBaseY,
      statsY: finArtBaseY + 94,
      stats2Y: finArtBaseY + 122,
      again: { x: (W - 200) / 2, y: H - 146, w: 200, h: 50 },
      select: { x: (W - 120) / 2, y: H - 88, w: 120, h: 36 },
      footY: H - 24
    };

    return {
      W: W, H: H, scale: scale, padTop: padTop,
      hudY: hudY, hudBottom: hudBottom,
      boardX: boardX, boardY: boardY, cell: cell, boardW: boardW, boardH: boardH, boardBottom: boardBottom,
      hintY: hintY,
      btnSelect: { x: bx, y: btnY, w: btnW, h: btnH },
      btnUndo: { x: bx + (btnW + btnGap), y: btnY, w: btnW, h: btnH },
      btnHint: { x: bx + (btnW + btnGap) * 2, y: btnY, w: btnW, h: btnH },
      btnReset: { x: bx + (btnW + btnGap) * 3, y: btnY, w: btnW, h: btnH },
      btnSound: { x: bx + (btnW + btnGap) * 4, y: btnY, w: btnW, h: btnH },
      soundBtn: soundBtn,
      settingsBtn: settingsBtn,
      title: title,
      clear: clear,
      select: select,
      achv: achv,
      rules: rules,
      mechanic: mechanic,
      weekly: weekly,
      challenge: challenge,
      tide: tide,
      notes: notes,
      settings: settings,
      story: story,
      report: report,
      finale: finale,
      gridW: gridW, gridH: gridH
    };
  }

  function resize(cssW, cssH, dpr, safeTop) {
    lastArgs = [cssW, cssH, dpr, safeTop];
    view = computeView(cssW, cssH, dpr, safeTop);
    return view;
  }

  // 4.2：按关卡棋盘尺寸重算布局（7×9 主线 / 9×11 星辉试炼），不重建 canvas
  function setGrid(w, h) {
    const nw = w > 0 ? w : 7, nh = h > 0 ? h : 9;
    if (nw === gridW && nh === gridH) return view;
    gridW = nw; gridH = nh;
    if (lastArgs) view = computeView(lastArgs[0], lastArgs[1], lastArgs[2], lastArgs[3]);
    return view;
  }

  function txt(str, x, y, opt) {
    const o = opt || {};
    const weight = o.weight || 500;
    const size = o.size || 14;
    const family = o.serif ? FONT_SERIF : FONT_SANS;
    ctx.font = weight + ' ' + size + 'px ' + family;
    ctx.textAlign = o.align || 'left';
    ctx.textBaseline = o.baseline || 'middle';
    if (o.alpha != null) ctx.globalAlpha = o.alpha;
    ctx.fillStyle = o.color || C.ink;
    if (o.maxWidth) ctx.fillText(str, x, y, o.maxWidth);
    else ctx.fillText(str, x, y);
    if (o.alpha != null) ctx.globalAlpha = 1;
  }


  // ================= 4.4 视觉基础：遮罩 / 面板 / 玻璃卡片 / 光尘 =================
  function drawDim(pe, strength) {
    const a = (strength == null ? 0.68 : strength) * pe;
    const rg = ctx.createRadialGradient(187.5, view.H * 0.43, 20, 187.5, view.H * 0.46, view.H * 0.74);
    rg.addColorStop(0, 'rgba(14,30,64,' + (a * 0.82) + ')');
    rg.addColorStop(0.55, 'rgba(4,9,24,' + a + ')');
    rg.addColorStop(1, 'rgba(1,3,10,' + Math.min(0.96, a * 1.18) + ')');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, view.W, view.H);
  }

  function panelAccent(o, a) {
    if (o && o.accentHex) return hexA(o.accentHex, a);
    return 'rgba(' + ((o && o.accent) || '150,200,255') + ',' + a + ')';
  }

  // 4.4 统一玻璃面板：投影 + 纵向渐变 + 顶部高光 + 章节色角光 + 双描边 + 圆角括线 + 顶部菱形饰
  function drawPanel(x, y, w, h, r, opt) {
    const o = opt || {};
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 38;
    ctx.shadowOffsetY = 16;
    rr(ctx, x, y, w, h, r);
    const g = ctx.createLinearGradient(0, y - 10, 0, y + h);
    g.addColorStop(0, '#233E6E');
    g.addColorStop(0.38, '#172E57');
    g.addColorStop(1, '#0A1730');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();

    ctx.save();
    rr(ctx, x, y, w, h, r);
    ctx.clip();
    const topG = ctx.createLinearGradient(0, y, 0, y + h * 0.42);
    topG.addColorStop(0, 'rgba(255,255,255,0.13)');
    topG.addColorStop(0.32, 'rgba(190,220,255,0.045)');
    topG.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = topG;
    ctx.fillRect(x, y, w, h * 0.46);
    const rg = ctx.createRadialGradient(x + w * 0.78, y + h * 0.02, 0, x + w * 0.78, y + h * 0.02, w * 0.74);
    rg.addColorStop(0, panelAccent(o, 0.17));
    rg.addColorStop(1, panelAccent(o, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(x, y, w, h * 0.72);
    const rg2 = ctx.createRadialGradient(x + w * 0.1, y + h, 0, x + w * 0.1, y + h, w * 0.68);
    rg2.addColorStop(0, 'rgba(84,136,255,0.11)');
    rg2.addColorStop(1, 'rgba(84,136,255,0)');
    ctx.fillStyle = rg2;
    ctx.fillRect(x, y + h * 0.3, w, h * 0.7);
    ctx.fillStyle = 'rgba(255,255,255,0.07)';
    ctx.fillRect(x + r, y + 1.1, w - r * 2, 0.8);
    ctx.restore();

    rr(ctx, x, y, w, h, r);
    ctx.strokeStyle = panelAccent(o, 0.44);
    ctx.lineWidth = 1.25;
    ctx.stroke();
    rr(ctx, x + 2, y + 2, w - 4, h - 4, Math.max(0, r - 2));
    ctx.strokeStyle = 'rgba(255,255,255,0.08)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 四角括线（贴合圆角弧度）
    const off = 7;
    const cl = Math.min(15, w * 0.07);
    ctx.save();
    ctx.strokeStyle = panelAccent(o, 0.6);
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    const corners = [[x + off, y + off, 1, 1], [x + w - off, y + off, -1, 1], [x + off, y + h - off, 1, -1], [x + w - off, y + h - off, -1, -1]];
    for (let i = 0; i < corners.length; i++) {
      const cc = corners[i];
      ctx.beginPath();
      ctx.moveTo(cc[0] + cc[2] * cl, cc[1]);
      ctx.lineTo(cc[0], cc[1]);
      ctx.lineTo(cc[0], cc[1] + cc[3] * cl);
      ctx.stroke();
    }
    ctx.restore();

    if (o.ornament !== false) {
      ctx.save();
      ctx.translate(x + w / 2, y + 1);
      ctx.rotate(Math.PI / 4);
      ctx.shadowColor = panelAccent(o, 0.8);
      ctx.shadowBlur = 8;
      ctx.fillStyle = panelAccent(o, 0.9);
      ctx.fillRect(-2.4, -2.4, 4.8, 4.8);
      ctx.restore();
    }
  }

  function drawGlassCard(x, y, w, h, r, opt) {
    const o = opt || {};
    const tint = o.tint || '150,200,255';
    const a = o.alpha == null ? 1 : o.alpha;
    ctx.save();
    rr(ctx, x, y, w, h, r);
    const g = ctx.createLinearGradient(0, y, 0, y + h);
    g.addColorStop(0, 'rgba(' + tint + ',' + (0.12 * a) + ')');
    g.addColorStop(1, 'rgba(' + tint + ',' + (0.035 * a) + ')');
    ctx.fillStyle = g;
    ctx.fill();
    if (!o.skipBorder) {
      ctx.strokeStyle = 'rgba(' + tint + ',' + (o.borderA == null ? 0.30 : o.borderA) * a + ')';
      ctx.lineWidth = o.lineWidth || 1;
      ctx.stroke();
    }
    ctx.save();
    rr(ctx, x, y, w, h, r);
    ctx.clip();
    const hg = ctx.createLinearGradient(0, y, 0, y + Math.min(16, h * 0.3));
    hg.addColorStop(0, 'rgba(255,255,255,' + (0.11 * a) + ')');
    hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(x, y, w, Math.min(16, h * 0.3));
    ctx.restore();
    ctx.restore();
  }

  // 4.4 漂浮光尘（确定式伪随机，不依赖 Math.random，减少动效时静止）
  function drawMotes(t, x0, y0, w, h, count, seed, opt) {
    const o = opt || {};
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < count; i++) {
      const k = i + (seed || 0) * 17.3;
      const px = x0 + ((Math.sin(k * 12.9898) * 43758.5453) % 1 + 1) % 1 * w + Math.sin(t * (0.22 + (i % 5) * 0.05) + k) * (o.drift || 10);
      const fy = ((Math.cos(k * 7.233) * 24634.6345) % 1 + 1) % 1;
      const py = y0 + ((fy - t * (0.012 + (i % 4) * 0.006) * (o.speed || 1)) % 1 + 1) % 1 * h + Math.sin(t * 0.6 + k * 2) * (o.wave || 4);
      const tw = 0.45 + 0.55 * Math.sin(t * (0.9 + (i % 6) * 0.17) + k * 3);
      const r = (o.size || 1.5) * (0.55 + ((i * 37) % 10) / 10);
      const al = (o.alpha == null ? 0.4 : o.alpha) * clamp(tw, 0.15, 1);
      const col = i % 3 === 0 ? '255,224,150' : (i % 3 === 1 ? '170,220,255' : '214,236,255');
      const gg = ctx.createRadialGradient(px, py, 0, px, py, r * 4.2);
      gg.addColorStop(0, 'rgba(' + col + ',' + al + ')');
      gg.addColorStop(0.35, 'rgba(' + col + ',' + al * 0.35 + ')');
      gg.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = gg;
      ctx.beginPath();
      ctx.arc(px, py, r * 4.2, 0, 6.2832);
      ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,' + (al * 0.85) + ')';
      ctx.beginPath();
      ctx.arc(px, py, r * 0.55, 0, 6.2832);
      ctx.fill();
    }
    ctx.restore();
  }

  // ================= 背景 =================
  function drawBackground(t, themeIndex) {
    const W = view.W;
    const H = view.H;
    const th = THEMES[themeIndex || 0] || THEMES[0];
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, th.top);
    g.addColorStop(0.5, th.mid);
    g.addColorStop(1, th.bot);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // 两团缓慢漂移的星云色晕（章节主题色）
    const n1x = W * 0.78 + Math.sin(t * 0.18) * 14;
    const n1y = H * 0.14 + Math.cos(t * 0.15) * 10;
    const rg = ctx.createRadialGradient(n1x, n1y, 0, n1x, n1y, 250);
    rg.addColorStop(0, 'rgba(' + th.a + ',0.17)');
    rg.addColorStop(1, 'rgba(' + th.a + ',0)');
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, W, H);
    const n2x = W * 0.16 + Math.cos(t * 0.13 + 1.2) * 16;
    const n2y = H * 0.72 + Math.sin(t * 0.17 + 0.6) * 12;
    const rg2 = ctx.createRadialGradient(n2x, n2y, 0, n2x, n2y, 210);
    rg2.addColorStop(0, 'rgba(' + th.b + ',0.12)');
    rg2.addColorStop(1, 'rgba(' + th.b + ',0)');
    ctx.fillStyle = rg2;
    ctx.fillRect(0, 0, W, H);
    // 4.4 左上冷色第三层星云，拉开背景纵深
    const n3x = W * 0.14 + Math.sin(t * 0.11 + 2.1) * 12;
    const n3y = H * 0.3 + Math.cos(t * 0.09 + 0.4) * 10;
    const rg3 = ctx.createRadialGradient(n3x, n3y, 0, n3x, n3y, 190);
    rg3.addColorStop(0, 'rgba(86,138,255,0.075)');
    rg3.addColorStop(1, 'rgba(86,138,255,0)');
    ctx.fillStyle = rg3;
    ctx.fillRect(0, 0, W, H);

    for (let i = 0; i < stars.length; i++) {
      const s = stars[i];
      const x = s.nx * W;
      const y = s.ny * H;
      const a = s.base + Math.sin(t * s.spd + s.ph) * 0.32;
      ctx.globalAlpha = clamp(a, 0.05, 1);
      ctx.fillStyle = i % 7 === 0 ? '#FFE9B8' : (i % 11 === 0 ? 'rgb(' + th.a + ')' : '#CFE1FF');
      ctx.fillStyle2 = null;
      ctx.beginPath();
      ctx.arc(x, y, s.r, 0, 6.2832);
      ctx.fill();
      // 4.4 亮星十字星芒
      if (!a11y.highContrast && (s.r > 1.28 || i % 17 === 0)) {
        ctx.globalAlpha = clamp(a, 0.05, 1) * 0.42;
        ctx.strokeStyle = '#DCEBFF';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(x - s.r * 3.4, y); ctx.lineTo(x + s.r * 3.4, y);
        ctx.moveTo(x, y - s.r * 3.4); ctx.lineTo(x, y + s.r * 3.4);
        ctx.stroke();
      }
    }
    ctx.globalAlpha = 1;
    // 4.4 偶尔划过的流星（约 11 秒一轮，只占前 10% 周期）
    if (!a11y.highContrast && t > 0) {
      const cyc = ((t + 3.4) % 11) / 11;
      if (cyc < 0.1) {
        const sp = cyc / 0.1;
        const sx = W * (0.08 + sp * 0.58);
        const sy = H * (0.07 + sp * 0.21);
        const ex = sx - 56, ey = sy - 21;
        const msg = ctx.createLinearGradient(sx, sy, ex, ey);
        msg.addColorStop(0, 'rgba(255,255,255,' + (0.9 * Math.sin(sp * Math.PI)) + ')');
        msg.addColorStop(1, 'rgba(160,200,255,0)');
        ctx.strokeStyle = msg;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();
        ctx.fillStyle = 'rgba(255,255,255,' + (0.9 * Math.sin(sp * Math.PI)) + ')';
        ctx.beginPath();
        ctx.arc(sx, sy, 1.6, 0, 6.2832);
        ctx.fill();
      }
    }

    const sg = ctx.createRadialGradient(W / 2, H + 40, 0, W / 2, H + 40, 360);
    sg.addColorStop(0, 'rgba(' + th.b + ',0.17)');
    sg.addColorStop(1, 'rgba(' + th.b + ',0)');
    ctx.fillStyle = sg;
    ctx.fillRect(0, H * 0.55, W, H * 0.45);
    if (a11y.highContrast) {
      ctx.fillStyle = 'rgba(1,4,12,0.34)';
      ctx.fillRect(0, 0, W, H);
    }
  }

  // ================= 小岛插画（开始页 / 结局页）=================
  function drawIsland(cx, baseY, t, lit) {
    ctx.save();
    ctx.translate(cx, baseY);

    // 海面微光
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const seaG = ctx.createRadialGradient(-58, 6, 0, -58, 6, 170);
    seaG.addColorStop(0, 'rgba(255,205,110,' + (0.1 + 0.1 * lit) + ')');
    seaG.addColorStop(1, 'rgba(255,205,110,0)');
    ctx.fillStyle = seaG;
    ctx.fillRect(-240, -160, 480, 320);
    ctx.restore();

    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      const y = 22 + i * 12;
      for (let x = -150 + i * 16; x <= 150 - i * 16; x += 8) {
        const yy = y + Math.sin(x * 0.05 + t * (1.1 + i * 0.25) + i) * 2.2;
        if (x === -150 + i * 16) ctx.moveTo(x, yy);
        else ctx.lineTo(x, yy);
      }
      ctx.strokeStyle = 'rgba(130,180,255,' + (0.13 - i * 0.025) + ')';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }

    // 4.4 海面金色倒影（灯塔下方随波轻摆的碎光）
    if (!a11y.highContrast) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 12; i++) {
        const ry = 34 + i * 10.5;
        const rw = 52 - i * 2.6;
        const rx = -58 + Math.sin(t * (1.1 + i * 0.05) + i * 0.9) * (4 + i * 0.7);
        const ra = (0.22 - i * 0.014) * (0.62 + 0.38 * Math.sin(t * 1.9 + i * 0.8));
        rr(ctx, rx - rw / 2, ry, rw, 2.2, 1.1);
        ctx.fillStyle = 'rgba(255,214,130,' + Math.max(0, ra) + ')';
        ctx.fill();
      }
      ctx.restore();
    }

    // 远处的小岛
    ctx.beginPath();
    ctx.moveTo(-170, 14);
    ctx.quadraticCurveTo(-120, -6, -60, 8);
    ctx.quadraticCurveTo(-10, 18, 30, 14);
    ctx.closePath();
    ctx.fillStyle = 'rgba(12,26,54,0.85)';
    ctx.fill();

    // 4.4 右侧远岛与微光，平衡地平线构图
    ctx.beginPath();
    ctx.moveTo(112, 16);
    ctx.quadraticCurveTo(142, 2, 170, 7);
    ctx.quadraticCurveTo(196, 12, 218, 16);
    ctx.closePath();
    ctx.fillStyle = 'rgba(11,24,50,0.82)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,170,255,0.10)';
    ctx.lineWidth = 0.8;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,214,130,0.7)';
    ctx.beginPath();
    ctx.arc(162, 5.5, 1.3, 0, 6.2832);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(162, 5.5);
    ctx.lineTo(162, 0.5);
    ctx.strokeStyle = 'rgba(255,214,130,0.45)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 主岛
    ctx.beginPath();
    ctx.moveTo(-158, 18);
    ctx.bezierCurveTo(-120, 2, -96, -12, -52, -14);
    ctx.bezierCurveTo(-16, -16, 20, -14, 56, -10);
    ctx.bezierCurveTo(94, -6, 124, 2, 156, 18);
    ctx.closePath();
    const ig = ctx.createLinearGradient(0, -18, 0, 20);
    ig.addColorStop(0, '#122748');
    ig.addColorStop(1, '#091328');
    ctx.fillStyle = ig;
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,170,255,0.28)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // 4.4 岛脊月光高光
    ctx.beginPath();
    ctx.moveTo(-150, 15);
    ctx.bezierCurveTo(-116, 0, -94, -13, -52, -15);
    ctx.bezierCurveTo(-16, -17, 20, -15, 56, -11);
    ctx.bezierCurveTo(92, -7, 122, 1, 150, 15);
    const rimG = ctx.createLinearGradient(-150, 0, 150, 0);
    rimG.addColorStop(0, 'rgba(150,200,255,0)');
    rimG.addColorStop(0.32, 'rgba(180,220,255,0.42)');
    rimG.addColorStop(0.62, 'rgba(190,225,255,0.30)');
    rimG.addColorStop(1, 'rgba(150,200,255,0)');
    ctx.strokeStyle = rimG;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    // 岛身暗面折线，增加体积感
    ctx.strokeStyle = 'rgba(80,130,210,0.12)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-112, 8); ctx.quadraticCurveTo(-82, 2, -50, 3);
    ctx.moveTo(-30, 4); ctx.quadraticCurveTo(28, 7, 76, 3);
    ctx.stroke();
    // 草丛与暖色小径
    ctx.fillStyle = '#0F2547';
    for (let bi = 0; bi < 5; bi++) {
      const bx = -18 + bi * 18, by = -11 + (bi % 2) * 1.5;
      ctx.beginPath(); ctx.arc(bx, by, 4.4 - (bi % 3) * 0.7, 0, 6.2832); ctx.fill();
    }
    for (let pi = 0; pi < 7; pi++) {
      const ppx = -92 + pi * 8.5 + Math.sin(pi * 1.3) * 1.6;
      const ppy = -6 + pi * 1.9;
      ctx.fillStyle = pi % 2 ? 'rgba(255,214,130,0.22)' : 'rgba(255,224,160,0.14)';
      ctx.beginPath(); ctx.ellipse(ppx, ppy, 2.6, 1.1, 0.1, 0, 6.2832); ctx.fill();
    }

    // 松树
    const pines = [[14, -12, 11], [32, -11, 9], [104, -6, 9]];
    for (let i = 0; i < pines.length; i++) {
      const p = pines[i];
      ctx.fillStyle = '#0E2140';
      ctx.beginPath();
      ctx.moveTo(p[0], p[1] - p[2] * 1.9);
      ctx.lineTo(p[0] - p[2], p[1]);
      ctx.lineTo(p[0] + p[2], p[1]);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#132B50';
      ctx.beginPath();
      ctx.moveTo(p[0], p[1] - p[2] * 2.3);
      ctx.lineTo(p[0] - p[2] * 0.7, p[1] - p[2] * 0.7);
      ctx.lineTo(p[0] + p[2] * 0.7, p[1] - p[2] * 0.7);
      ctx.closePath();
      ctx.fill();
    }

    // 小木屋
    const hx = 56;
    const hy = -10;
    ctx.fillStyle = '#162D52';
    ctx.fillRect(hx, hy - 22, 34, 24);
    ctx.fillStyle = '#1E3A66';
    ctx.beginPath();
    ctx.moveTo(hx - 5, hy - 22);
    ctx.lineTo(hx + 17, hy - 38);
    ctx.lineTo(hx + 39, hy - 22);
    ctx.closePath();
    ctx.fill();
    // 4.4 烟囱与炊烟（夜晚有人居住的暖意）
    ctx.fillStyle = '#1B3762';
    ctx.fillRect(hx + 25, hy - 37, 5, 11);
    ctx.save();
    for (let si = 0; si < 3; si++) {
      const sp = (t * 0.22 + si * 0.33) % 1;
      const sx = hx + 27.5 + Math.sin(sp * 4.2 + si) * 4;
      const sy = hy - 41 - sp * 24;
      ctx.globalAlpha = (1 - sp) * 0.22;
      ctx.fillStyle = '#C8DCFF';
      ctx.beginPath(); ctx.arc(sx, sy, 2.4 + sp * 4.2, 0, 6.2832); ctx.fill();
    }
    ctx.restore();
    // 屋顶月光描边
    ctx.strokeStyle = 'rgba(160,205,255,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(hx + 1, hy - 24);
    ctx.lineTo(hx + 17, hy - 37.5);
    ctx.lineTo(hx + 33, hy - 24);
    ctx.stroke();
    // 窗
    const winGlow = lit > 0.5 ? '#FFD67E' : 'rgba(150,180,230,0.35)';
    ctx.fillStyle = winGlow;
    ctx.fillRect(hx + 7, hy - 16, 8, 8);
    ctx.fillRect(hx + 21, hy - 16, 8, 8);
    if (lit > 0.5) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const wg = ctx.createRadialGradient(hx + 18, hy - 12, 0, hx + 18, hy - 12, 34);
      wg.addColorStop(0, 'rgba(255,205,110,0.35)');
      wg.addColorStop(1, 'rgba(255,205,110,0)');
      ctx.fillStyle = wg;
      ctx.fillRect(hx - 20, hy - 50, 80, 78);
      ctx.restore();
    }

    // 灯塔
    const lx = -58;
    const lb = -14;
    // 灯室光晕
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lg = ctx.createRadialGradient(lx, lb - 92, 0, lx, lb - 92, 120);
    lg.addColorStop(0, 'rgba(255,214,130,' + (0.34 + 0.1 * Math.sin(t * 2)) + ')');
    lg.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.fillStyle = lg;
    ctx.fillRect(lx - 130, lb - 220, 260, 250);

    // 旋转光束（4.4：外圈柔光 + 中层光束 + 内芯高光 + 灯室星芒）
    ctx.translate(lx, lb - 92);
    ctx.rotate(t * 0.32 + 0.5);
    const bgWide = ctx.createLinearGradient(0, 0, 236, 0);
    bgWide.addColorStop(0, 'rgba(255,220,140,0.13)');
    bgWide.addColorStop(0.55, 'rgba(255,220,140,0.05)');
    bgWide.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = bgWide;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(236, -56); ctx.lineTo(236, 48); ctx.closePath(); ctx.fill();
    const bgWide2 = ctx.createLinearGradient(0, 0, -236, 0);
    bgWide2.addColorStop(0, 'rgba(255,220,140,0.10)');
    bgWide2.addColorStop(0.55, 'rgba(255,220,140,0.04)');
    bgWide2.addColorStop(1, 'rgba(255,220,140,0)');
    ctx.fillStyle = bgWide2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-236, -56); ctx.lineTo(-236, 48); ctx.closePath(); ctx.fill();
    const bg = ctx.createLinearGradient(0, 0, 190, 0);
    bg.addColorStop(0, 'rgba(255,224,150,0.30)');
    bg.addColorStop(1, 'rgba(255,224,150,0)');
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(190, -34);
    ctx.lineTo(190, 30);
    ctx.closePath();
    ctx.fill();
    const bg2 = ctx.createLinearGradient(0, 0, -190, 0);
    bg2.addColorStop(0, 'rgba(255,224,150,0.22)');
    bg2.addColorStop(1, 'rgba(255,224,150,0)');
    ctx.fillStyle = bg2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-190, -34);
    ctx.lineTo(-190, 30);
    ctx.closePath();
    ctx.fill();
    // 内芯窄束
    const bgCore = ctx.createLinearGradient(0, 0, 170, 0);
    bgCore.addColorStop(0, 'rgba(255,248,220,0.34)');
    bgCore.addColorStop(1, 'rgba(255,248,220,0)');
    ctx.fillStyle = bgCore;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(170, -12); ctx.lineTo(170, 12); ctx.closePath(); ctx.fill();
    const bgCore2 = ctx.createLinearGradient(0, 0, -170, 0);
    bgCore2.addColorStop(0, 'rgba(255,248,220,0.26)');
    bgCore2.addColorStop(1, 'rgba(255,248,220,0)');
    ctx.fillStyle = bgCore2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-170, -12); ctx.lineTo(-170, 12); ctx.closePath(); ctx.fill();
    // 灯室星芒
    const flare = ctx.createRadialGradient(0, 0, 0, 0, 0, 26);
    flare.addColorStop(0, 'rgba(255,252,235,0.95)');
    flare.addColorStop(0.3, 'rgba(255,224,150,0.55)');
    flare.addColorStop(1, 'rgba(255,210,120,0)');
    ctx.fillStyle = flare;
    ctx.beginPath(); ctx.arc(0, 0, 26, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgba(255,240,200,0.55)';
    ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(-30, 0); ctx.lineTo(30, 0); ctx.moveTo(0, -30); ctx.lineTo(0, 30); ctx.stroke();
    ctx.restore();
    // 4.4 灯室旋转照射时在塔身外缘的冷暖对比高光
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const sweep = (Math.sin(t * 0.32 + 0.5) + 1) / 2;
    const sideG = ctx.createLinearGradient(lx - 18, 0, lx + 18, 0);
    sideG.addColorStop(0, 'rgba(255,220,150,' + (0.05 + 0.12 * (1 - sweep)) + ')');
    sideG.addColorStop(0.5, 'rgba(255,255,255,0)');
    sideG.addColorStop(1, 'rgba(180,225,255,' + (0.05 + 0.12 * sweep) + ')');
    ctx.fillStyle = sideG;
    ctx.fillRect(lx - 19, lb - 76, 38, 78);
    ctx.restore();

    // 塔身（下宽上窄）
    ctx.beginPath();
    ctx.moveTo(lx - 17, lb);
    ctx.lineTo(lx - 10, lb - 74);
    ctx.lineTo(lx + 10, lb - 74);
    ctx.lineTo(lx + 17, lb);
    ctx.closePath();
    const tg = ctx.createLinearGradient(lx - 17, 0, lx + 17, 0);
    tg.addColorStop(0, '#D7E3F7');
    tg.addColorStop(0.55, '#F4F8FF');
    tg.addColorStop(1, '#A9BFE2');
    ctx.fillStyle = tg;
    ctx.fill();

    // 塔身条纹（裁剪在塔身内）
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(lx - 17, lb);
    ctx.lineTo(lx - 10, lb - 74);
    ctx.lineTo(lx + 10, lb - 74);
    ctx.lineTo(lx + 17, lb);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = '#3D63B4';
    const bands = [-62, -40, -18];
    for (let i = 0; i < bands.length; i++) {
      ctx.beginPath();
      ctx.moveTo(lx - 20, lb + bands[i] + 9);
      ctx.lineTo(lx + 20, lb + bands[i] + 9);
      ctx.lineTo(lx + 20, lb + bands[i] + 19);
      ctx.lineTo(lx - 20, lb + bands[i] + 19);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 小门
    ctx.fillStyle = '#2A477F';
    ctx.beginPath();
    ctx.moveTo(lx - 4.5, lb);
    ctx.lineTo(lx - 4.5, lb - 11);
    ctx.arc(lx, lb - 11, 4.5, Math.PI, 0);
    ctx.lineTo(lx + 4.5, lb);
    ctx.closePath();
    ctx.fill();

    // 观景台
    ctx.fillStyle = '#223E74';
    rr(ctx, lx - 13, lb - 79, 26, 6, 2);
    ctx.fill();
    // 灯室
    ctx.fillStyle = '#FFE2A0';
    rr(ctx, lx - 8, lb - 95, 16, 16, 3);
    ctx.fill();
    ctx.fillStyle = '#FFF8E0';
    rr(ctx, lx - 4, lb - 92, 8, 10, 2);
    ctx.fill();
    // 塔顶
    ctx.fillStyle = '#2F559E';
    ctx.beginPath();
    ctx.moveTo(lx - 11, lb - 95);
    ctx.lineTo(lx, lb - 109);
    ctx.lineTo(lx + 11, lb - 95);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,220,255,0.45)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(lx - 10, lb - 95.5);
    ctx.lineTo(lx, lb - 108);
    ctx.stroke();
    // 栏杆细线
    ctx.strokeStyle = 'rgba(190,220,255,0.45)';
    ctx.lineWidth = 0.7;
    ctx.beginPath();
    ctx.moveTo(lx - 13, lb - 84);
    ctx.lineTo(lx - 10, lb - 79);
    ctx.moveTo(lx - 5, lb - 84);
    ctx.lineTo(lx - 5, lb - 79);
    ctx.moveTo(lx + 5, lb - 84);
    ctx.lineTo(lx + 5, lb - 79);
    ctx.moveTo(lx + 13, lb - 84);
    ctx.lineTo(lx + 10, lb - 79);
    ctx.stroke();
    // 塔尖闪光
    sparkle(ctx, lx, lb - 110, 3.4 + Math.sin(t * 3) * 0.8, 0.85);

    // 悬浮的小光晶
    const gems = [[-12, -152, 6.5, 0.25], [34, -176, 5.5, 0.55], [86, -142, 7, 0.8]];
    for (let i = 0; i < gems.length; i++) {
      const gm = gems[i];
      const on = clamp(lit * 1.6 - (1 - gm[3]) * 0.9, 0, 1);
      const gx2 = gm[0];
      const gy2 = gm[1] + Math.sin(t * 1.4 + i * 1.7) * 4;
      ctx.save();
      ctx.globalAlpha = 0.35 + 0.65 * on;
      ctx.fillStyle = on > 0.4 ? '#FFD886' : '#3C537C';
      ctx.beginPath();
      ctx.moveTo(gx2, gy2 - gm[2] * 1.25);
      ctx.lineTo(gx2 + gm[2] * 0.85, gy2 - gm[2] * 0.3);
      ctx.lineTo(gx2 + gm[2] * 0.55, gy2 + gm[2] * 0.8);
      ctx.lineTo(gx2, gy2 + gm[2] * 1.15);
      ctx.lineTo(gx2 - gm[2] * 0.55, gy2 + gm[2] * 0.8);
      ctx.lineTo(gx2 - gm[2] * 0.85, gy2 - gm[2] * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      if (on > 0.5) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const gmG = ctx.createRadialGradient(gx2, gy2, 0, gx2, gy2, gm[2] * 3.2);
        gmG.addColorStop(0, 'rgba(255,220,140,' + (0.32 * on) + ')');
        gmG.addColorStop(1, 'rgba(255,220,140,0)');
        ctx.fillStyle = gmG;
        ctx.fillRect(gx2 - gm[2] * 3.4, gy2 - gm[2] * 3.4, gm[2] * 6.8, gm[2] * 6.8);
        ctx.restore();
        sparkle(ctx, gx2 + gm[2] * 0.6, gy2 - gm[2] * 0.9, gm[2] * 0.8, 0.5 + 0.3 * Math.sin(t * 3 + i));
      }
    }

    // 4.4 岛周漂浮光尘
    if (!a11y.highContrast) drawMotes(t, -188, -215, 376, 245, 18, 5, { alpha: 0.42, size: 1.45, drift: 9, wave: 5 });

    ctx.restore();
  }

  // ================= 棋盘元素 =================
  function drawTile(x, y, cell, isEmpty, row, col) {
    if (a11y.highContrast) {
      rr(ctx, x + 2, y + 2, cell - 4, cell - 4, cell * 0.22);
      ctx.fillStyle = 'rgba(8,16,34,0.7)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(180,215,255,0.3)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
    } else {
      // 4.4 玻璃立体格：纵向渐变 + 交替明暗 + 顶部内高光 + 底部内阴影
      rr(ctx, x + 2, y + 2, cell - 4, cell - 4, cell * 0.22);
      const alt = ((row || 0) + (col || 0)) % 2 === 0 ? 0 : 1;
      const tg = ctx.createLinearGradient(0, y + 2, 0, y + cell - 2);
      tg.addColorStop(0, 'rgba(165,205,255,' + (alt ? 0.085 : 0.105) + ')');
      tg.addColorStop(0.5, 'rgba(110,160,245,' + (alt ? 0.05 : 0.062) + ')');
      tg.addColorStop(1, 'rgba(60,108,205,' + (alt ? 0.032 : 0.04) + ')');
      ctx.fillStyle = tg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(155,195,255,' + (alt ? 0.11 : 0.15) + ')';
      ctx.lineWidth = 1;
      ctx.stroke();
      // 顶部内高光短线
      ctx.strokeStyle = 'rgba(255,255,255,0.11)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(x + cell * 0.28, y + 3.6);
      ctx.lineTo(x + cell * 0.72, y + 3.6);
      ctx.stroke();
    }
    if (isEmpty) {
      if (a11y.highContrast) {
        ctx.beginPath();
        ctx.arc(x + cell / 2, y + cell / 2, 1.3, 0, 6.2832);
        ctx.fillStyle = 'rgba(150,190,255,0.22)';
        ctx.fill();
      } else {
        // 空位微星点，增加棋盘细节而不喧宾夺主
        ctx.save();
        ctx.translate(x + cell / 2, y + cell / 2);
        ctx.rotate(Math.PI / 4);
        ctx.fillStyle = 'rgba(165,205,255,0.20)';
        ctx.fillRect(-1.3, -1.3, 2.6, 2.6);
        ctx.restore();
      }
    }
  }

  function drawRock(x, y, cell) {
    const cx = x + cell / 2;
    const cy = y + cell / 2;
    // 4.4 立体礁石：底部接触阴影 + 三块多面岩体 + 月光切面高光 + 苔藓微光
    ctx.fillStyle = 'rgba(3,8,20,0.6)';
    ctx.beginPath();
    ctx.ellipse ? ctx.ellipse(cx, cy + cell * 0.31, cell * 0.34, cell * 0.115, 0, 0, 6.2832) : ctx.arc(cx, cy + cell * 0.3, cell * 0.2, 0, 6.2832);
    ctx.fill();
    // 主岩块
    const rockG = ctx.createLinearGradient(cx - cell * 0.1, cy - cell * 0.1, cx + cell * 0.08, cy + cell * 0.32);
    rockG.addColorStop(0, '#34527F');
    rockG.addColorStop(0.52, '#22395F');
    rockG.addColorStop(1, '#0E1C36');
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.32, cy + cell * 0.27);
    ctx.lineTo(cx - cell * 0.28, cy + cell * 0.10);
    ctx.lineTo(cx - cell * 0.13, cy - cell * 0.02);
    ctx.lineTo(cx + cell * 0.06, cy + cell * 0.00);
    ctx.lineTo(cx + cell * 0.24, cy + cell * 0.10);
    ctx.lineTo(cx + cell * 0.32, cy + cell * 0.25);
    ctx.closePath();
    ctx.fillStyle = rockG;
    ctx.fill();
    ctx.strokeStyle = 'rgba(140,180,245,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
    // 左侧受光切面
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.28, cy + cell * 0.10);
    ctx.lineTo(cx - cell * 0.13, cy - cell * 0.02);
    ctx.lineTo(cx - cell * 0.02, cy + cell * 0.12);
    ctx.lineTo(cx - cell * 0.15, cy + cell * 0.27);
    ctx.closePath();
    ctx.fillStyle = 'rgba(128,172,238,0.20)';
    ctx.fill();
    // 右侧小岩块
    ctx.beginPath();
    ctx.moveTo(cx + cell * 0.02, cy + cell * 0.22);
    ctx.lineTo(cx + cell * 0.10, cy + cell * 0.06);
    ctx.lineTo(cx + cell * 0.25, cy + cell * 0.09);
    ctx.lineTo(cx + cell * 0.27, cy + cell * 0.24);
    ctx.closePath();
    ctx.fillStyle = '#1B3154';
    ctx.fill();
    // 顶部月缘高光
    ctx.strokeStyle = 'rgba(178,215,255,0.55)';
    ctx.lineWidth = 1.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.26, cy + cell * 0.08);
    ctx.lineTo(cx - cell * 0.13, cy - cell * 0.015);
    ctx.lineTo(cx + cell * 0.04, cy + cell * 0.005);
    ctx.stroke();
    // 裂纹与苔点
    ctx.strokeStyle = 'rgba(8,18,38,0.5)';
    ctx.lineWidth = 0.8;
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.04, cy + cell * 0.10);
    ctx.lineTo(cx + cell * 0.02, cy + cell * 0.24);
    ctx.moveTo(cx + cell * 0.12, cy + cell * 0.12);
    ctx.lineTo(cx + cell * 0.17, cy + cell * 0.21);
    ctx.stroke();
    ctx.fillStyle = 'rgba(110,205,190,0.34)';
    ctx.beginPath(); ctx.arc(cx - cell * 0.19, cy + cell * 0.19, 1.5, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(cx - cell * 0.14, cy + cell * 0.22, 1.0, 0, 6.2832); ctx.fill();
  }

  function drawSource(cx, cy, cell, t, colorName) {
    const col = colorName || 'gold';
    const pal = PAL[col] || PAL.gold;
    // 光晕（按光源颜色）
    const hg = ctx.createRadialGradient(cx, cy - cell * 0.12, 0, cx, cy - cell * 0.12, cell * 0.95);
    hg.addColorStop(0, 'rgba(' + pal.glow + ',' + (0.34 + 0.06 * Math.sin(t * 2.2)) + ')');
    hg.addColorStop(1, 'rgba(' + pal.glow + ',0)');
    ctx.fillStyle = hg;
    ctx.fillRect(cx - cell * 1.1, cy - cell * 1.2, cell * 2.2, cell * 2.4);

    // 4.4 灯塔基座与倒影光晕
    const baseG = ctx.createRadialGradient(cx, cy + cell * 0.33, 0, cx, cy + cell * 0.33, cell * 0.36);
    baseG.addColorStop(0, 'rgba(' + pal.glow + ',0.26)');
    baseG.addColorStop(1, 'rgba(' + pal.glow + ',0)');
    ctx.fillStyle = baseG;
    ctx.beginPath();
    ctx.ellipse ? ctx.ellipse(cx, cy + cell * 0.33, cell * 0.36, cell * 0.13, 0, 0, 6.2832) : ctx.arc(cx, cy + cell * 0.33, cell * 0.2, 0, 6.2832);
    ctx.fill();
    ctx.fillStyle = '#1B3157';
    rr(ctx, cx - cell * 0.18, cy + cell * 0.28, cell * 0.36, cell * 0.075, cell * 0.035);
    ctx.fill();
    ctx.strokeStyle = 'rgba(190,220,255,0.3)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 塔身
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.15, cy + cell * 0.32);
    ctx.lineTo(cx - cell * 0.1, cy - cell * 0.06);
    ctx.lineTo(cx + cell * 0.1, cy - cell * 0.06);
    ctx.lineTo(cx + cell * 0.15, cy + cell * 0.32);
    ctx.closePath();
    const tg = ctx.createLinearGradient(cx - 8, 0, cx + 8, 0);
    tg.addColorStop(0, '#BCD0EE');
    tg.addColorStop(0.5, '#F4F8FF');
    tg.addColorStop(1, '#9BB4DB');
    ctx.fillStyle = tg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 0.8;
    ctx.stroke();

    // 蓝色条纹
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.15, cy + cell * 0.32);
    ctx.lineTo(cx - cell * 0.1, cy - cell * 0.06);
    ctx.lineTo(cx + cell * 0.1, cy - cell * 0.06);
    ctx.lineTo(cx + cell * 0.15, cy + cell * 0.32);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = col === 'gold' ? '#4B74C8' : pal.deep;
    ctx.fillRect(cx - cell * 0.2, cy + cell * 0.06, cell * 0.4, cell * 0.085);
    ctx.fillRect(cx - cell * 0.2, cy + cell * 0.21, cell * 0.4, cell * 0.085);
    ctx.restore();

    // 灯室（按光源颜色发光）
    ctx.fillStyle = pal.mid;
    rr(ctx, cx - cell * 0.105, cy - cell * 0.2, cell * 0.21, cell * 0.15, cell * 0.04);
    ctx.fill();
    ctx.fillStyle = pal.core;
    rr(ctx, cx - cell * 0.045, cy - cell * 0.175, cell * 0.09, cell * 0.1, 2);
    ctx.fill();

    // 塔顶
    ctx.fillStyle = '#2F4F92';
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.14, cy - cell * 0.2);
    ctx.lineTo(cx, cy - cell * 0.33);
    ctx.lineTo(cx + cell * 0.14, cy - cell * 0.2);
    ctx.closePath();
    ctx.fill();

    // 4.1：给三色光源加字母角标（不靠颜色单独编码，色弱玩家也能与规则里的 r/g/b 对上）
    if (col !== 'gold') {
      const tag = col === 'red' ? 'r' : (col === 'green' ? 'g' : 'b');
      const tx = cx - cell * 0.3;
      const ty = cy + cell * 0.29;
      const tr = Math.max(a11y.colorBlind ? 8 : 6, cell * (a11y.colorBlind ? 0.17 : 0.14));
      ctx.save();
      ctx.beginPath();
      ctx.arc(tx, ty, tr, 0, 6.2832);
      ctx.fillStyle = 'rgba(5,12,28,0.92)';
      ctx.fill();
      ctx.strokeStyle = a11y.colorBlind ? '#FFFFFF' : pal.mid;
      ctx.lineWidth = a11y.colorBlind ? 1.8 : 1.2;
      ctx.stroke();
      ctx.font = '700 ' + Math.max(a11y.colorBlind ? 10 : 8.5, cell * (a11y.colorBlind ? 0.23 : 0.2)) + 'px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = pal.hi;
      ctx.fillText(tag, tx, ty + 0.5);
      ctx.restore();
    }

    // 4.4 灯室十字星芒与呼吸光斑
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const lampY = cy - cell * 0.135;
    const lf = ctx.createRadialGradient(cx, lampY, 0, cx, lampY, cell * 0.42);
    lf.addColorStop(0, 'rgba(255,250,230,' + (0.5 + 0.15 * Math.sin(t * 3.1)) + ')');
    lf.addColorStop(0.35, 'rgba(' + pal.glow + ',' + (0.3 + 0.1 * Math.sin(t * 2.2)) + ')');
    lf.addColorStop(1, 'rgba(' + pal.glow + ',0)');
    ctx.fillStyle = lf;
    ctx.beginPath(); ctx.arc(cx, lampY, cell * 0.42, 0, 6.2832); ctx.fill();
    ctx.strokeStyle = 'rgba(255,246,220,' + (0.38 + 0.18 * Math.sin(t * 2.6)) + ')';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.34, lampY); ctx.lineTo(cx + cell * 0.34, lampY);
    ctx.moveTo(cx, lampY - cell * 0.3); ctx.lineTo(cx, lampY + cell * 0.24);
    ctx.stroke();
    ctx.restore();
    sparkle(ctx, cx, cy - cell * 0.33, cell * 0.09 + Math.sin(t * 3) * 1.2, 0.9);
  }

  function drawCrystal(cx, cy, cell, lit, t, idx, now, litAt, colorName, tagColor) {
    const col = colorName || 'gold';
    const pal = PAL[col] || PAL.gold;
    const r = cell * 0.235;
    if (lit) {
      // 光晕（按目标颜色）
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const pulse = 0.42 + 0.08 * Math.sin(t * 2.4 + idx * 1.3);
      const hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 1.02);
      hg.addColorStop(0, 'rgba(' + pal.glow + ',' + pulse + ')');
      hg.addColorStop(0.55, 'rgba(' + pal.glow + ',' + pulse * 0.4 + ')');
      hg.addColorStop(1, 'rgba(' + pal.glow + ',0)');
      ctx.fillStyle = hg;
      ctx.fillRect(cx - cell * 1.05, cy - cell * 1.05, cell * 2.1, cell * 2.1);
      // 十字辉光
      const rayG = ctx.createLinearGradient(cx - cell * 0.56, cy, cx + cell * 0.56, cy);
      rayG.addColorStop(0, 'rgba(' + pal.glow + ',0)');
      rayG.addColorStop(0.5, 'rgba(255,255,255,0.42)');
      rayG.addColorStop(1, 'rgba(' + pal.glow + ',0)');
      ctx.strokeStyle = rayG;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx - cell * 0.56, cy); ctx.lineTo(cx + cell * 0.56, cy);
      ctx.moveTo(cx, cy - cell * 0.52); ctx.lineTo(cx, cy + cell * 0.52);
      ctx.stroke();
      ctx.restore();
    }

    // 晶体轮廓
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.3);
    ctx.lineTo(cx + r * 0.95, cy - r * 0.32);
    ctx.lineTo(cx + r * 0.58, cy + r * 0.82);
    ctx.lineTo(cx, cy + r * 1.18);
    ctx.lineTo(cx - r * 0.58, cy + r * 0.82);
    ctx.lineTo(cx - r * 0.95, cy - r * 0.32);
    ctx.closePath();
    const g = ctx.createLinearGradient(cx, cy - r * 1.3, cx, cy + r * 1.2);
    if (lit) {
      g.addColorStop(0, pal.hi);
      g.addColorStop(0.45, pal.mid);
      g.addColorStop(1, pal.deep);
      ctx.fillStyle = g;
    } else {
      g.addColorStop(0, pal.dark);
      g.addColorStop(1, '#141F36');
      ctx.fillStyle = g;
    }
    ctx.fill();
    ctx.strokeStyle = lit ? pal.core : 'rgba(' + pal.rgb + ',0.46)';
    ctx.lineWidth = lit ? 1.5 : 1.1;
    ctx.stroke();

    // 4.4 宝石切面明暗（左亮右暗）+ 镜面高光带
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.3);
    ctx.lineTo(cx + r * 0.95, cy - r * 0.32);
    ctx.lineTo(cx + r * 0.58, cy + r * 0.82);
    ctx.lineTo(cx, cy + r * 1.18);
    ctx.lineTo(cx - r * 0.58, cy + r * 0.82);
    ctx.lineTo(cx - r * 0.95, cy - r * 0.32);
    ctx.closePath();
    ctx.clip();
    ctx.fillStyle = lit ? 'rgba(255,255,255,0.20)' : 'rgba(190,220,255,0.055)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.3); ctx.lineTo(cx - r * 0.95, cy - r * 0.32); ctx.lineTo(cx - r * 0.4, cy + r * 0.3); ctx.lineTo(cx, cy - r * 0.05);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = lit ? 'rgba(4,10,24,0.16)' : 'rgba(3,8,20,0.24)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.05); ctx.lineTo(cx + r * 0.42, cy + r * 0.28); ctx.lineTo(cx + r * 0.58, cy + r * 0.82); ctx.lineTo(cx, cy + r * 1.18); ctx.lineTo(cx - r * 0.12, cy + r * 0.5);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = lit ? 'rgba(255,255,255,0.62)' : 'rgba(200,225,255,0.16)';
    ctx.lineWidth = Math.max(0.9, r * 0.12);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.48, cy - r * 0.62);
    ctx.lineTo(cx - r * 0.66, cy - r * 0.18);
    ctx.stroke();
    ctx.restore();

    // 切面线
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.3);
    ctx.lineTo(cx - r * 0.4, cy + r * 0.3);
    ctx.lineTo(cx, cy + r * 1.18);
    ctx.moveTo(cx, cy - r * 1.3);
    ctx.lineTo(cx + r * 0.42, cy + r * 0.28);
    ctx.lineTo(cx, cy + r * 1.18);
    ctx.moveTo(cx - r * 0.95, cy - r * 0.32);
    ctx.lineTo(cx + r * 0.95, cy - r * 0.32);
    ctx.strokeStyle = lit ? 'rgba(255,255,255,0.55)' : 'rgba(' + pal.rgb + ',0.2)';
    ctx.lineWidth = 0.9;
    ctx.stroke();

    if (lit) {
      // 4.4 晶核：白热小菱形 + 核心星芒
      ctx.save();
      ctx.translate(cx, cy + r * 0.08);
      ctx.rotate(Math.PI / 4);
      const cg = ctx.createLinearGradient(-r * 0.24, -r * 0.24, r * 0.24, r * 0.24);
      cg.addColorStop(0, '#FFFFFF');
      cg.addColorStop(1, pal.core);
      ctx.fillStyle = cg;
      ctx.shadowColor = pal.glow;
      ctx.shadowBlur = 8;
      ctx.fillRect(-r * 0.22, -r * 0.22, r * 0.44, r * 0.44);
      ctx.restore();
      sparkle(ctx, cx, cy + r * 0.06, r * 0.7 + 0.2 * Math.sin(t * 2.8 + idx), 0.55 + 0.25 * Math.sin(t * 2.4 + idx));
      // 右上角小闪光
      sparkle(ctx, cx + r * 0.95, cy - r * 1.05, r * 0.72, 0.45 + 0.35 * Math.sin(t * 3 + idx));
      // 上升的小光点
      for (let j = 0; j < 3; j++) {
        const p = (t * 0.32 + j * 0.33 + idx * 0.17) % 1;
        const px = cx + Math.sin(t * 1.6 + j * 2.1 + idx) * cell * 0.17;
        const py = cy - r * 1.2 - p * cell * 0.7;
        ctx.globalAlpha = (1 - p) * 0.7;
        ctx.fillStyle = pal.hi;
        ctx.beginPath();
        ctx.arc(px, py, 1.5, 0, 6.2832);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      // 刚被点亮时的扩散光环
      if (litAt && now - litAt < 520) {
        const p2 = (now - litAt) / 520;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(' + pal.glow + ',' + (1 - p2) * 0.75 + ')';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(cx, cy, cell * (0.28 + p2 * 0.8), 0, 6.2832);
        ctx.stroke();
        ctx.restore();
      }
    } else {
      // 未点亮时在晶体中心嵌一颗目标色的小色核，便于分辨三色光晶
      ctx.save();
      ctx.globalAlpha = 0.88;
      ctx.fillStyle = pal.mid;
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.42, r * 0.26, 0, 6.2832);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 0.7;
      ctx.stroke();
      ctx.restore();
    }

    // 4.1：三色光晶右下角显示 1/2/3 角标（按目标本色，不随被什么光照亮而变化）；金晶 T 不加
    if (tagColor && PAL[tagColor]) {
      const tpal = PAL[tagColor];
      const num = tagColor === 'red' ? '1' : (tagColor === 'green' ? '2' : '3');
      const tx = cx + cell * 0.3;
      const ty = cy + cell * 0.29;
      const tr = Math.max(a11y.colorBlind ? 8 : 6, cell * (a11y.colorBlind ? 0.17 : 0.14));
      ctx.save();
      if (a11y.colorBlind) {
        ctx.beginPath();
        ctx.arc(tx, ty, tr + 2.2, 0, 6.2832);
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 0.9;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(tx, ty, tr, 0, 6.2832);
      ctx.fillStyle = 'rgba(5,12,28,0.92)';
      ctx.fill();
      ctx.strokeStyle = a11y.colorBlind ? '#FFFFFF' : (lit ? tpal.hi : tpal.mid);
      ctx.lineWidth = a11y.colorBlind ? 1.8 : 1.2;
      ctx.stroke();
      ctx.font = '700 ' + Math.max(a11y.colorBlind ? 10 : 8.5, cell * (a11y.colorBlind ? 0.23 : 0.2)) + 'px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = lit ? '#FFFFFF' : tpal.hi;
      ctx.fillText(num, tx, ty + 0.5);
      ctx.restore();
    }
  }

  function drawPrism(cx, cy, cell, t) {
    const r = cell * 0.33;
    // 光晕
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.85);
    hg.addColorStop(0, 'rgba(160,170,255,' + (0.24 + 0.05 * Math.sin(t * 2)) + ')');
    hg.addColorStop(1, 'rgba(160,170,255,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(cx - cell * 0.9, cy - cell * 0.9, cell * 1.8, cell * 1.8);
    ctx.restore();

    // 三角棱镜
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 1.05);
    ctx.lineTo(cx + r * 1.05, cy + r * 0.82);
    ctx.lineTo(cx - r * 1.05, cy + r * 0.82);
    ctx.closePath();
    const g = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    g.addColorStop(0, '#93ECFF');
    g.addColorStop(0.5, '#C9BDFF');
    g.addColorStop(1, '#FFC9E4');
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = g;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.strokeStyle = 'rgba(236,248,255,0.85)';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // 内部高光
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.62);
    ctx.lineTo(cx + r * 0.34, cy + r * 0.28);
    ctx.lineTo(cx - r * 0.12, cy + r * 0.28);
    ctx.closePath();
    ctx.fillStyle = 'rgba(255,255,255,0.42)';
    ctx.fill();

    // 一点彩虹反光
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const a = 0.32 + 0.2 * Math.sin(t * 2.6);
    ctx.strokeStyle = 'rgba(255,240,190,' + a + ')';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.62, cy + r * 0.72);
    ctx.lineTo(cx + r * 0.02, cy - r * 0.86);
    ctx.stroke();
    // 4.4 右侧色散三束（红/绿/蓝），暗示分光机制
    const fan = [['255,130,150', -0.2], ['150,240,190', 0.02], ['150,190,255', 0.24]];
    for (let fi = 0; fi < 3; fi++) {
      const fg = ctx.createLinearGradient(cx + r * 0.4, cy + r * 0.4, cx + r * 1.25, cy + r * (0.5 + fan[fi][1] * 2.2));
      fg.addColorStop(0, 'rgba(' + fan[fi][0] + ',' + (0.42 + 0.16 * Math.sin(t * 2.2 + fi)) + ')');
      fg.addColorStop(1, 'rgba(' + fan[fi][0] + ',0)');
      ctx.strokeStyle = fg;
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + r * 0.42, cy + r * 0.36);
      ctx.lineTo(cx + r * 1.25, cy + r * (0.48 + fan[fi][1] * 2.4));
      ctx.stroke();
    }
    ctx.restore();
    // 底座投影 + 棱线
    ctx.fillStyle = 'rgba(4,10,24,0.42)';
    ctx.beginPath();
    ctx.ellipse ? ctx.ellipse(cx, cy + r * 0.86, r * 0.86, r * 0.2, 0, 0, 6.2832) : ctx.arc(cx, cy + r * 0.86, r * 0.3, 0, 6.2832);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.98);
    ctx.lineTo(cx + r * 0.02, cy + r * 0.78);
    ctx.stroke();
  }

  // 星门：P↔Q（青），U↔V（暖金）；成对出现，光束从一扇进入、从另一扇同方向射出
  function drawPortal(cx, cy, cell, t, pairIndex, glyph, phase) {
    const pc = PORTAL_COLORS[pairIndex % PORTAL_COLORS.length];
    const r = cell * 0.37;
    ctx.save();
    // 外光晕
    ctx.globalCompositeOperation = 'lighter';
    const hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.82);
    hg.addColorStop(0, 'rgba(' + pc.rgb + ',' + (0.2 + 0.05 * Math.sin(t * 2.5 + phase * 1.6)) + ')');
    hg.addColorStop(1, 'rgba(' + pc.rgb + ',0)');
    ctx.fillStyle = hg;
    ctx.fillRect(cx - cell * 0.9, cy - cell * 0.9, cell * 1.8, cell * 1.8);
    ctx.restore();

    ctx.save();
    ctx.translate(cx, cy);
    // 4.4 中央涡流：径向渐变代替平涂暗核 + 柔光外环
    const coreG = ctx.createRadialGradient(-r * 0.22, -r * 0.24, 1, 0, 0, r * 0.88);
    coreG.addColorStop(0, 'rgba(255,255,255,0.26)');
    coreG.addColorStop(0.32, 'rgba(' + pc.rgb + ',0.34)');
    coreG.addColorStop(0.72, 'rgba(' + pc.rgb + ',0.12)');
    coreG.addColorStop(1, 'rgba(4,12,26,0.88)');
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.84, 0, 6.2832);
    ctx.fillStyle = coreG;
    ctx.fill();
    ctx.strokeStyle = 'rgba(' + pc.rgb + ',0.42)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(' + pc.rgb + ',0.16)';
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.02, 0, 6.2832);
    ctx.stroke();
    // 旋转虚线外环
    ctx.save();
    ctx.rotate(t * (phase ? -0.85 : 0.85) + phase * 1.3);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, 6.2832);
    ctx.strokeStyle = 'rgba(' + pc.rgb + ',0.7)';
    ctx.lineWidth = 1.7;
    ctx.setLineDash([cell * 0.14, cell * 0.1]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    // 内旋涡弧
    ctx.save();
    ctx.rotate(-t * (phase ? -1.5 : 1.5));
    ctx.strokeStyle = 'rgba(' + pc.rgb + ',0.82)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 0.3, 2.3);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.62, 3.44, 5.44);
    ctx.stroke();
    ctx.restore();
    // 游走的小光点（两颗反向公转 + 外圈微光）
    const ang = t * 1.8 + phase * 2.1;
    ctx.beginPath();
    ctx.arc(Math.cos(ang) * r * 0.58, Math.sin(ang) * r * 0.58, Math.max(1, cell * 0.045), 0, 6.2832);
    ctx.fillStyle = pc.ring;
    ctx.fill();
    const ang2 = -t * 1.25 + phase * 0.7;
    ctx.beginPath();
    ctx.arc(Math.cos(ang2) * r * 0.72, Math.sin(ang2) * r * 0.72, Math.max(0.8, cell * 0.035), 0, 6.2832);
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fill();
    // 左下高光弧
    ctx.strokeStyle = 'rgba(255,255,255,0.38)';
    ctx.lineWidth = 1.1;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.84, Math.PI * 0.62, Math.PI * 0.94);
    ctx.stroke();
    ctx.restore();

    txt(glyph, cx, cy + 0.5, { size: Math.max(9, cell * 0.24), weight: 700, color: pc.ring, align: 'center' });
  }

  function drawMirror(cx, cy, cell, angle, scale, glow, hint, gold, t, linkColor) {
    // 底盘：共鸣镜使用紫色/暖橙双环标记，和普通镜子一眼区分
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.365, 0, 6.2832);
    ctx.fillStyle = linkColor ? 'rgba(196,170,255,0.105)' : 'rgba(120,196,255,0.075)';
    ctx.fill();
    ctx.strokeStyle = linkColor || 'rgba(140,214,255,0.26)';
    ctx.lineWidth = linkColor ? 1.35 : 1;
    ctx.stroke();
    if (linkColor) {
      ctx.save();
      ctx.strokeStyle = linkColor;
      ctx.globalAlpha = 0.42 + 0.14 * Math.sin(t * 2.8);
      ctx.lineWidth = 1;
      ctx.setLineDash([2.2, 2.6]);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.435, 0, 6.2832);
      ctx.stroke();
      ctx.restore();
    }

    // 提示（提示按钮）：金色光环 + 闪光，告诉玩家「转这一面」
    if (gold > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.64);
      gg.addColorStop(0, 'rgba(255,214,130,' + 0.36 * gold + ')');
      gg.addColorStop(1, 'rgba(255,214,130,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(cx - cell * 0.66, cy - cell * 0.66, cell * 1.32, cell * 1.32);
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,226,156,' + (0.45 + 0.45 * gold) + ')';
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.arc(cx, cy, cell * (0.43 + 0.035 * Math.sin(t * 5)), 0, 6.2832);
      ctx.stroke();
      // 指向镜子的金色小箭头
      const ay = cy - cell * (0.7 + 0.05 * Math.sin(t * 5));
      ctx.fillStyle = 'rgba(255,226,156,' + (0.75 + 0.25 * gold) + ')';
      ctx.beginPath();
      ctx.moveTo(cx - cell * 0.11, ay - cell * 0.1);
      ctx.lineTo(cx + cell * 0.11, ay - cell * 0.1);
      ctx.lineTo(cx, ay + cell * 0.09);
      ctx.closePath();
      ctx.fill();
      sparkle(ctx, cx + cell * 0.33, cy - cell * 0.32, cell * 0.11, 0.6 + 0.35 * Math.sin(t * 6));
    }

    // 光晕
    if (glow > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const hg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.6);
      hg.addColorStop(0, 'rgba(127,231,255,' + 0.3 * glow + ')');
      hg.addColorStop(1, 'rgba(127,231,255,0)');
      ctx.fillStyle = hg;
      ctx.fillRect(cx - cell * 0.62, cy - cell * 0.62, cell * 1.24, cell * 1.24);
      ctx.restore();
    }

    // 4.4 镜面：深蓝金属托壳 + 渐变玻璃 + 高光镜条 + 轴心铆钉 + 双端封头
    const len = cell * 0.58;
    const th = cell * 0.12;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.scale(scale, scale);
    // 金属托壳
    ctx.shadowColor = 'rgba(127,231,255,0.95)';
    ctx.shadowBlur = 14;
    rr(ctx, -len / 2 - 2.4, -th / 2 - 2.2, len + 4.8, th + 4.4, (th + 4.4) / 2);
    const caseG = ctx.createLinearGradient(0, -th / 2 - 2.2, 0, th / 2 + 2.2);
    caseG.addColorStop(0, '#2C6FA0');
    caseG.addColorStop(0.5, '#123B63');
    caseG.addColorStop(1, '#0A2442');
    ctx.fillStyle = caseG;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = gold > 0.01 ? 'rgba(255,226,156,0.85)' : (linkColor ? hexA(linkColor, 0.7) : 'rgba(150,225,255,0.62)');
    ctx.lineWidth = 1;
    ctx.stroke();
    // 高光玻璃
    const mg = ctx.createLinearGradient(0, -th / 2, 0, th / 2);
    mg.addColorStop(0, '#7ED9FA');
    mg.addColorStop(0.28, '#F4FDFF');
    mg.addColorStop(0.55, '#D6F7FF');
    mg.addColorStop(1, '#69C9EE');
    ctx.fillStyle = mg;
    rr(ctx, -len / 2 + 1.2, -th / 2 + 1.3, len - 2.4, th - 2.6, (th - 2.6) / 2);
    ctx.fill();
    // 镜面反光条
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(1, th * 0.15);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-len * 0.28, -th * 0.16);
    ctx.lineTo(len * 0.22, -th * 0.16);
    ctx.stroke();
    // 两端封头 + 内芯
    for (let ei = 0; ei < 2; ei++) {
      const ex = ei === 0 ? -len / 2 + th * 0.1 : len / 2 - th * 0.1;
      ctx.beginPath(); ctx.arc(ex, 0, th * 0.56, 0, 6.2832);
      ctx.fillStyle = '#E4F9FF'; ctx.fill();
      ctx.strokeStyle = '#3A98C4'; ctx.lineWidth = 0.9; ctx.stroke();
      ctx.beginPath(); ctx.arc(ex, 0, th * 0.2, 0, 6.2832);
      ctx.fillStyle = gold > 0.01 ? '#F2B550' : '#2A7CA8'; ctx.fill();
    }
    // 轴心铆钉
    ctx.beginPath(); ctx.arc(0, 0, th * 0.26, 0, 6.2832);
    ctx.fillStyle = '#1B5580'; ctx.fill();
    ctx.strokeStyle = 'rgba(220,248,255,0.65)'; ctx.lineWidth = 0.8; ctx.stroke();
    ctx.restore();

    // 新手提示环
    if (hint > 0.01) {
      const rr2 = cell * (0.34 + 0.06 * Math.sin(t * 4.5));
      ctx.strokeStyle = 'rgba(255,220,150,' + 0.65 * hint + ')';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(cx, cy, rr2, 0, 6.2832);
      ctx.stroke();
    }

    // 共鸣镜角标：两个相连的小圆点（成对旋转）
    if (linkColor) {
      const lx = cx + cell * 0.265;
      const ly = cy - cell * 0.275;
      ctx.save();
      ctx.strokeStyle = linkColor;
      ctx.fillStyle = linkColor;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.arc(lx - 2.4, ly, 2.0, 0, 6.2832);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(lx + 2.4, ly, 2.0, 0, 6.2832);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(lx - 0.6, ly);
      ctx.lineTo(lx + 0.6, ly);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ================= 5.0 月潮：月相 / 月潮镜 / 月门 =================
  const TIDE_PHASE_NAMES = ['新月', '上弦', '满月', '下弦'];
  const TIDE_PHASE_HINTS = ['月门闭合', '弦月门开', '望月门开', '弦月门开'];
  function tidePhaseOf(g) {
    return g && g.parsed && g.parsed.hasTide ? (((g.moves | 0) % 4) + 4) % 4 : 0;
  }
  // 画一枚月相小图标：0 新月（暗盘描边）1 上弦（右半亮）2 满月（全亮）3 下弦（左半亮）
  function drawMoonPhase(cx, cy, r, ph, colOn, colOff) {
    const on = colOn || '#FFE4A8';
    const off = colOff || 'rgba(200,214,255,0.24)';
    const p = ((ph % 4) + 4) % 4;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 6.2832);
    ctx.fillStyle = off;
    ctx.fill();
    if (p === 0) {
      ctx.strokeStyle = hexA('#C9D8FF', 0.62);
      ctx.lineWidth = Math.max(0.8, r * 0.16);
      ctx.stroke();
    } else if (p === 2) {
      ctx.fillStyle = on;
      ctx.shadowColor = hexA(on, 0.75);
      ctx.shadowBlur = r * 1.6;
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      ctx.beginPath();
      if (p === 1) ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2);
      else ctx.arc(cx, cy, r, Math.PI / 2, Math.PI * 1.5);
      ctx.closePath();
      ctx.fillStyle = on;
      ctx.shadowColor = hexA(on, 0.6);
      ctx.shadowBlur = r * 1.3;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }
  function drawTideMark(cx, cy, cell, t, phase) {
    ctx.save();
    // 淡紫虚线环：与普通镜 / 共鸣镜一眼区分
    ctx.strokeStyle = 'rgba(196,176,255,' + (0.42 + 0.14 * Math.sin(t * 2.6)) + ')';
    ctx.lineWidth = 1.15;
    ctx.setLineDash([2.6, 2.8]);
    ctx.lineDashOffset = -t * 5;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.44, 0, 6.2832);
    ctx.stroke();
    ctx.setLineDash([]);
    // 右上角小月牙徽记
    const mx = cx + cell * 0.28, my = cy - cell * 0.3, mr = cell * 0.105;
    drawMoonPhase(mx, my, mr, phase, '#FFE9B8', 'rgba(120,110,190,0.55)');
    // 左下角自动翻面小箭头（矢量弧 + 箭头）
    const ax = cx - cell * 0.285, ay = cy + cell * 0.285, ar = cell * 0.085;
    ctx.strokeStyle = 'rgba(214,204,255,0.86)';
    ctx.lineWidth = 1.25;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(ax, ay, ar, -Math.PI * 0.82, Math.PI * 0.55);
    ctx.stroke();
    const aa = Math.PI * 0.55;
    const ex = ax + Math.cos(aa) * ar, ey = ay + Math.sin(aa) * ar;
    ctx.beginPath();
    ctx.moveTo(ex - 1.8, ey - 2.6);
    ctx.lineTo(ex + 2.2, ey + 0.9);
    ctx.lineTo(ex - 2.4, ey + 2.4);
    ctx.closePath();
    ctx.fillStyle = 'rgba(214,204,255,0.9)';
    ctx.fill();
    ctx.restore();
  }
  function drawGate(cx, cy, cell, t, ch, open, phase) {
    const gold = '#FFE4A8';
    const violet = '#B7A8FF';
    const col = open ? gold : '#8892C4';
    ctx.save();
    // 门底暗幕
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.34, 0, 6.2832);
    ctx.fillStyle = open ? 'rgba(255,214,130,0.16)' : 'rgba(10,14,34,0.72)';
    ctx.fill();
    if (open) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const gg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.62);
      gg.addColorStop(0, 'rgba(255,220,150,' + (0.32 + 0.1 * Math.sin(t * 3.2)) + ')');
      gg.addColorStop(1, 'rgba(255,220,150,0)');
      ctx.fillStyle = gg;
      ctx.fillRect(cx - cell * 0.64, cy - cell * 0.64, cell * 1.28, cell * 1.28);
      ctx.restore();
    }
    // 双柱 + 拱门
    const px = cell * 0.29, pw = cell * 0.075, top = cy - cell * 0.24, bot = cy + cell * 0.3;
    ctx.fillStyle = open ? 'rgba(255,228,168,0.9)' : 'rgba(122,132,186,0.78)';
    rr(ctx, cx - px - pw / 2, top, pw, bot - top, pw / 2); ctx.fill();
    rr(ctx, cx + px - pw / 2, top, pw, bot - top, pw / 2); ctx.fill();
    ctx.strokeStyle = open ? 'rgba(255,228,168,0.95)' : 'rgba(140,150,206,0.72)';
    ctx.lineWidth = Math.max(1.4, cell * 0.06);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(cx, top + cell * 0.02, px, Math.PI, 0);
    ctx.stroke();
    // 中央月徽：M 满月圆盘 / N 月牙
    const r = cell * 0.145;
    if (ch === 'M') {
      ctx.beginPath();
      ctx.arc(cx, cy + cell * 0.025, r, 0, 6.2832);
      ctx.fillStyle = open ? gold : 'rgba(120,130,186,0.42)';
      if (open) { ctx.shadowColor = 'rgba(255,214,130,0.9)'; ctx.shadowBlur = cell * 0.24; }
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = open ? '#FFF6DC' : 'rgba(160,170,220,0.6)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      if (open) {
        ctx.fillStyle = 'rgba(198,140,62,0.4)';
        ctx.beginPath(); ctx.arc(cx - r * 0.32, cy - r * 0.16, r * 0.22, 0, 6.2832); ctx.fill();
        ctx.beginPath(); ctx.arc(cx + r * 0.22, cy + r * 0.28, r * 0.16, 0, 6.2832); ctx.fill();
      }
    } else {
      drawMoonPhase(cx, cy + cell * 0.025, r, 1, open ? gold : 'rgba(120,130,186,0.42)', 'rgba(16,22,48,0.9)');
      ctx.strokeStyle = open ? '#FFF6DC' : 'rgba(160,170,220,0.56)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(cx, cy + cell * 0.025, r, 0, 6.2832);
      ctx.stroke();
    }
    // 关闭：斜向锁杠 + 虚线封条
    if (!open) {
      ctx.strokeStyle = 'rgba(150,160,214,0.86)';
      ctx.lineWidth = Math.max(1.6, cell * 0.07);
      ctx.beginPath();
      ctx.moveTo(cx - cell * 0.21, cy + cell * 0.24);
      ctx.lineTo(cx + cell * 0.21, cy - cell * 0.2);
      ctx.stroke();
      ctx.strokeStyle = hexA(violet, 0.42);
      ctx.lineWidth = 1;
      ctx.setLineDash([2, 2.4]);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * 0.44, 0, 6.2832);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = hexA(gold, 0.75 + 0.2 * Math.sin(t * 4));
      const sx = cx + cell * 0.24, sy = cy - cell * 0.25;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 3.2); ctx.quadraticCurveTo(sx + 1, sy - 0.8, sx + 3.2, sy);
      ctx.quadraticCurveTo(sx + 1, sy + 0.8, sx, sy + 3.2); ctx.quadraticCurveTo(sx - 1, sy + 0.8, sx - 3.2, sy);
      ctx.quadraticCurveTo(sx - 1, sy - 0.8, sx, sy - 3.2); ctx.fill();
    }
    // 角标字母（色弱 / 高对比下也能区分 M/N）
    ctx.font = '700 ' + Math.max(7, cell * 0.15) + 'px ' + FONT_SANS;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = open ? hexA(gold, 0.92) : 'rgba(176,186,230,0.72)';
    ctx.fillText(ch, cx, cy + cell * 0.385);
    ctx.restore();
  }
  function drawTideHudBadge(phase, x, y, t) {
    const names = TIDE_PHASE_NAMES, hints = TIDE_PHASE_HINTS;
    ctx.save();
    // 四枚小月相
    for (let i = 0; i < 4; i++) {
      const px = x + 6 + i * 13;
      const active = i === phase;
      if (active) {
        ctx.beginPath();
        ctx.arc(px, y, 7.2 + 1.1 * Math.sin(t * 3.4), 0, 6.2832);
        ctx.strokeStyle = 'rgba(255,226,156,' + (0.5 + 0.25 * Math.sin(t * 3.4)) + ')';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      drawMoonPhase(px, y, 4.2, i, active ? '#FFE4A8' : 'rgba(190,206,244,0.55)', 'rgba(20,32,62,0.72)');
    }
    txt(names[phase] + ' · ' + hints[phase], x + 57, y, { size: 10.5, color: phase === 0 ? '#A7B7DA' : '#FFE4A8', weight: 600 });
    ctx.restore();
  }

  // ================= 光束 =================
  function pathMeta(pxPts) {
    const cum = [0];
    let total = 0;
    for (let i = 1; i < pxPts.length; i++) {
      const dx = pxPts[i][0] - pxPts[i - 1][0];
      const dy = pxPts[i][1] - pxPts[i - 1][1];
      total += Math.sqrt(dx * dx + dy * dy);
      cum.push(total);
    }
    return { cum: cum, total: total };
  }

  function pointAt(pxPts, meta, dist) {
    const d = clamp(dist, 0, meta.total);
    for (let i = 1; i < pxPts.length; i++) {
      if (d <= meta.cum[i] || i === pxPts.length - 1) {
        const segLen = meta.cum[i] - meta.cum[i - 1];
        const t = segLen > 0 ? (d - meta.cum[i - 1]) / segLen : 0;
        return [
          lerp(pxPts[i - 1][0], pxPts[i][0], t),
          lerp(pxPts[i - 1][1], pxPts[i][1], t)
        ];
      }
    }
    return pxPts[pxPts.length - 1];
  }

  function strokePartial(pxPts, meta, frac, width, style) {
    const limit = meta.total * clamp(frac, 0, 1);
    if (limit <= 0.01) return;
    ctx.beginPath();
    ctx.moveTo(pxPts[0][0], pxPts[0][1]);
    for (let i = 1; i < pxPts.length; i++) {
      if (meta.cum[i] <= limit) {
        ctx.lineTo(pxPts[i][0], pxPts[i][1]);
      } else {
        const segLen = meta.cum[i] - meta.cum[i - 1];
        const t = segLen > 0 ? (limit - meta.cum[i - 1]) / segLen : 0;
        ctx.lineTo(lerp(pxPts[i - 1][0], pxPts[i][0], t), lerp(pxPts[i - 1][1], pxPts[i][1], t));
        break;
      }
    }
    ctx.lineWidth = width;
    ctx.strokeStyle = style;
    ctx.stroke();
  }

  function drawBeams(trace, reveal, t, solved) {
    const cell = view.cell;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    const boost = solved ? 1.25 : 1;
    const segs = (trace.segments && trace.segments.length)
      ? trace.segments
      : (trace.paths || []).map(function (p) { return { pts: p, color: 'gold' }; });
    for (let i = 0; i < segs.length; i++) {
      const seg = segs[i];
      const pts = seg.pts;
      if (!pts || pts.length < 2) continue;
      const pal = PAL[seg.color] || PAL.gold;
      const pxPts = [];
      for (let k = 0; k < pts.length; k++) {
        pxPts.push([
          view.boardX + (pts[k][1] + 0.5) * cell,
          view.boardY + (pts[k][0] + 0.5) * cell
        ]);
      }
      const meta = pathMeta(pxPts);
      strokePartial(pxPts, meta, reveal, cell * 0.72, 'rgba(' + pal.rgb + ',' + 0.036 * boost + ')');
      strokePartial(pxPts, meta, reveal, cell * 0.44, 'rgba(' + pal.rgb + ',' + 0.085 * boost + ')');
      strokePartial(pxPts, meta, reveal, cell * 0.2, 'rgba(' + pal.rgb + ',' + (seg.color === 'gold' ? 0.19 : 0.23) * boost + ')');
      strokePartial(pxPts, meta, reveal, cell * 0.085, 'rgba(' + pal.glow + ',' + 0.68 * boost + ')');
      strokePartial(pxPts, meta, reveal, cell * 0.042, 'rgba(255,251,240,0.98)');

      // 4.4 端点光斑：突出光束终点与入光口
      if (reveal >= 0.999) {
        const ends = [pxPts[0], pxPts[pxPts.length - 1]];
        for (let ei = 0; ei < 2; ei++) {
          const ep = ends[ei];
          const er = cell * (0.34 + 0.04 * Math.sin(t * 3 + i + ei));
          const eg = ctx.createRadialGradient(ep[0], ep[1], 0, ep[0], ep[1], er);
          eg.addColorStop(0, 'rgba(255,252,240,' + (0.55 * boost) + ')');
          eg.addColorStop(0.4, 'rgba(' + pal.glow + ',' + (0.3 * boost) + ')');
          eg.addColorStop(1, 'rgba(' + pal.glow + ',0)');
          ctx.fillStyle = eg;
          ctx.beginPath(); ctx.arc(ep[0], ep[1], er, 0, 6.2832); ctx.fill();
        }
      }
      // 流动光点
      if (reveal >= 0.999) {
        for (let d = 0; d < 2; d++) {
          const dist = ((t * 0.26 + d * 0.5 + i * 0.19) % 1) * meta.total;
          const p = pointAt(pxPts, meta, dist);
          ctx.fillStyle = pal.core;
          ctx.beginPath();
          ctx.arc(p[0], p[1], cell * 0.058, 0, 6.2832);
          ctx.fill();
          ctx.fillStyle = 'rgba(' + pal.glow + ',0.36)';
          ctx.beginPath();
          ctx.arc(p[0], p[1], cell * 0.14, 0, 6.2832);
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  // 4.1：异色光被彩晶挡下时，在彩晶右上角画一个小 ×，避免玩家误以为「光穿过去但没点亮」
  function drawBlockedMarks(g, t) {
    const trace = g.trace;
    const parsed = g.parsed;
    if (!trace || !trace.segments || !parsed || !parsed.cells) return;
    const cell = view.cell;
    const seen = {};
    for (let i = 0; i < trace.segments.length; i++) {
      const seg = trace.segments[i];
      const pts = seg.pts;
      if (!pts || pts.length < 2) continue;
      const last = pts[pts.length - 1];
      const r = Math.round(last[0]);
      const c = Math.round(last[1]);
      if (r < 0 || r >= parsed.H || c < 0 || c >= parsed.W) continue;
      const ch = parsed.cells[r][c];
      if ((ch === '1' || ch === '2' || ch === '3') && TARGET_COLORS[ch] !== seg.color) {
        seen[r + ',' + c] = true;
      }
    }
    const keys = Object.keys(seen);
    if (!keys.length) return;
    const pulse = 0.82 + 0.18 * Math.sin(t * 4.2);
    for (let i = 0; i < keys.length; i++) {
      const p = keys[i].split(',');
      const cx = view.boardX + (+p[1] + 0.5) * cell + cell * 0.27;
      const cy = view.boardY + (+p[0] + 0.5) * cell - cell * 0.27;
      const rr2 = Math.max(5.5, cell * 0.13);
      ctx.save();
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(cx, cy, rr2, 0, 6.2832);
      ctx.fillStyle = 'rgba(84,14,26,0.94)';
      ctx.fill();
      ctx.strokeStyle = '#FF9AAE';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.strokeStyle = '#FFE7EC';
      ctx.lineWidth = Math.max(1.3, cell * 0.032);
      ctx.lineCap = 'round';
      const q = rr2 * 0.36;
      ctx.beginPath();
      ctx.moveTo(cx - q, cy - q);
      ctx.lineTo(cx + q, cy + q);
      ctx.moveTo(cx + q, cy - q);
      ctx.lineTo(cx - q, cy + q);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ================= 棋盘总绘 =================
  function drawBoard(g, now, t) {
    const cell = view.cell;
    const parsed = g.parsed;
    const bx = view.boardX;
    const by = view.boardY;
    const trace = g.trace;
    const reveal = a11y.reducedMotion ? 1 : (g.trace && g.revealedAt ? easeOutCubic((now - g.revealedAt) / 420) : 1);
    const phase = tidePhaseOf(g);

    // 4.4 棋盘玻璃底衬：外发光 + 纵向渐变 + 内井 + 双描边 + 四角金色括线
    ctx.save();
    if (a11y.highContrast) {
      rr(ctx, bx - 5, by - 5, view.boardW + 10, view.boardH + 10, cell * 0.34);
      ctx.fillStyle = 'rgba(2,7,18,0.72)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(170,215,255,0.45)';
      ctx.lineWidth = 1;
      ctx.stroke();
    } else {
      const fx = bx - 9, fy = by - 9, fw = view.boardW + 18, fh = view.boardH + 18, fr = cell * 0.38;
      ctx.shadowColor = 'rgba(70,150,255,0.22)';
      ctx.shadowBlur = 26;
      rr(ctx, fx, fy, fw, fh, fr);
      const fg = ctx.createLinearGradient(0, fy, 0, fy + fh);
      fg.addColorStop(0, 'rgba(44,80,140,0.62)');
      fg.addColorStop(0.18, 'rgba(20,42,82,0.68)');
      fg.addColorStop(1, 'rgba(7,16,36,0.78)');
      ctx.fillStyle = fg;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(150,200,255,0.34)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      // 内井阴影
      rr(ctx, bx - 3, by - 3, view.boardW + 6, view.boardH + 6, cell * 0.3);
      ctx.fillStyle = 'rgba(3,8,20,0.42)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(140,190,255,0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      // 顶边高光
      ctx.strokeStyle = 'rgba(255,255,255,0.18)';
      ctx.lineWidth = 0.9;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(fx + cell * 0.6, fy + 1.6);
      ctx.lineTo(fx + fw - cell * 0.6, fy + 1.6);
      ctx.stroke();
      // 四角括线
      ctx.strokeStyle = 'rgba(255,220,150,0.55)';
      ctx.lineWidth = 1.4;
      const bo = 6, bl = Math.min(13, cell * 0.32);
      const bcs = [[fx + bo, fy + bo, 1, 1], [fx + fw - bo, fy + bo, -1, 1], [fx + bo, fy + fh - bo, 1, -1], [fx + fw - bo, fy + fh - bo, -1, -1]];
      for (let bi = 0; bi < 4; bi++) {
        const bc = bcs[bi];
        ctx.beginPath();
        ctx.moveTo(bc[0] + bc[2] * bl, bc[1]);
        ctx.lineTo(bc[0], bc[1]);
        ctx.lineTo(bc[0], bc[1] + bc[3] * bl);
        ctx.stroke();
      }
    }
    ctx.restore();

    // 逐格绘制
    for (let r = 0; r < parsed.H; r++) {
      for (let c = 0; c < parsed.W; c++) {
        const ch = parsed.cells[r][c];
        const x = bx + c * cell;
        const y = by + r * cell;
        if (ch === '#') {
          drawRock(x, y, cell);
          continue;
        }
        drawTile(x, y, cell, ch === '.' || SOURCE_COLORS[ch] || TARGET_COLORS[ch] || ch === 'P' || ch === 'Q' || ch === 'U' || ch === 'V' || ch === 'C' || ch === 'D' || ch === 'M' || ch === 'N', r, c);
        const cx = x + cell / 2;
        const cy = y + cell / 2;
        if (ch === 'S' || ch === 'r' || ch === 'g' || ch === 'b') {
          drawSource(cx, cy, cell, t, SOURCE_COLORS[ch]);
        } else if (ch === 'P' || ch === 'Q') {
          drawPortal(cx, cy, cell, t, 0, ch, ch === 'Q' ? 1 : 0);
        } else if (ch === 'U' || ch === 'V') {
          drawPortal(cx, cy, cell, t, 1, ch, ch === 'V' ? 1 : 0);
        } else if (ch === '*') {
          drawPrism(cx, cy, cell, t);
        } else if (ch === 'A' || ch === 'B') {
          const key = r + ',' + c;
          let angle = g.states[key] === '/' ? -Math.PI / 4 : Math.PI / 4;
          let scale = 1;
          let glow = 0.55;
          const anim = g.mirrorAnims && g.mirrorAnims[key];
          if (anim) {
            const p = clamp((now - anim.at) / 190, 0, 1);
            const e = easeOutCubic(p);
            angle = lerp(anim.from, anim.to, e);
            scale = 1 + 0.16 * Math.sin(p * Math.PI);
            glow = 0.55 + (1 - p) * 0.9;
          }
          let hint = 0;
          if (g.moves === 0 && typeof parsed.id === 'number' && parsed.id <= 2 && !g.hintUsed && !g.hintKey) {
            hint = 0.55 + 0.35 * Math.sin(t * 3.2);
          }
          const gi = parsed.groupOf && Object.prototype.hasOwnProperty.call(parsed.groupOf, key) ? parsed.groupOf[key] : -1;
          const linkColor = gi >= 0 ? ['#D4C2FF', '#FFC98A', '#9FE9FF'][gi % 3] : null;
          const hk = g.hintKeys || [];
          let gold = 0;
          if (g.hintKey === key || hk.indexOf(key) >= 0) gold = 0.62 + 0.38 * Math.sin(t * 5.2);
          drawMirror(cx, cy, cell, angle, scale, glow, hint, gold, t, linkColor);
        } else if (ch === 'C' || ch === 'D') {
          // 5.0 月潮镜：不可点击，每步过后自动翻面（奇数相位取反）
          const sym = (phase % 2 === 1) ? (ch === 'C' ? '\\' : '/') : (ch === 'C' ? '/' : '\\');
          const angle = sym === '/' ? -Math.PI / 4 : Math.PI / 4;
          const pulse = 0.66 + 0.12 * Math.sin(t * 2.4 + r * 0.6 + c * 0.4);
          // 淡紫托底光晕
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const tg = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.58);
          tg.addColorStop(0, 'rgba(170,150,255,' + (0.22 * pulse) + ')');
          tg.addColorStop(1, 'rgba(170,150,255,0)');
          ctx.fillStyle = tg;
          ctx.fillRect(cx - cell * 0.6, cy - cell * 0.6, cell * 1.2, cell * 1.2);
          ctx.restore();
          drawMirror(cx, cy, cell, angle, 1, pulse, 0, 0, t, null);
          drawTideMark(cx, cy, cell, t, phase);
        } else if (ch === 'M' || ch === 'N') {
          const open = ch === 'M' ? phase === 2 : (phase === 1 || phase === 3);
          drawGate(cx, cy, cell, t, ch, open, phase);
        }
      }
    }

    // 首关手势引导 / 第 21 关共鸣镜引导
    const guideL1 = parsed.id === 1 && g.mode !== 'daily' && g.moves === 0 && !g.pendingClearAt && parsed.mirrors.length && !g.hintUsed;
    const firstLinkKey = parsed.linkGroups && parsed.linkGroups.length ? parsed.linkGroups[0][0] : null;
    let guideLinkKey = firstLinkKey;
    if (guideLinkKey && parsed.linkGroups[0].length > 1) {
      // 优先把引导气泡锚在更靠上的那面共鸣镜，避免挡住底部相邻光晶
      const rowOf = function (k) { return +k.split(',')[0]; };
      for (let li = 1; li < parsed.linkGroups[0].length; li++) {
        const cand = parsed.linkGroups[0][li];
        if (rowOf(cand) < rowOf(guideLinkKey)) guideLinkKey = cand;
      }
    }
    const guideLink = parsed.id === 21 && !!guideLinkKey && g.mode !== 'daily' && g.moves === 0 && !g.pendingClearAt && !g.hintUsed;
    if (guideL1 || guideLink) {
      let mr, mc, label;
      if (guideLink) {
        const pp = guideLinkKey.split(',');
        mr = +pp[0]; mc = +pp[1];
        label = '点共鸣镜 · 两面一起转';
      } else {
        mr = parsed.mirrors[0].r; mc = parsed.mirrors[0].c;
        label = '轻点镜子';
      }
      const mx = bx + (mc + 0.5) * cell;
      const my = by + (mr + 0.5) * cell;
      const bounce = Math.sin(t * 3.6) * 2.6;
      ctx.save();
      ctx.font = '600 12px ' + FONT_SANS;
      const tw = ctx.measureText(label).width + 22;
      const px = clamp(mx - tw / 2, 6, view.W - tw - 6);
      const pyAbove = my - cell * 1.06 + bounce;
      const below = pyAbove < view.boardY - 4;
      const py = below ? my + cell * 0.78 + bounce : pyAbove;
      ctx.shadowColor = 'rgba(255,190,90,0.55)';
      ctx.shadowBlur = 14;
      rr(ctx, px, py, tw, 24, 12);
      ctx.fillStyle = 'rgba(255,224,152,0.95)';
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.beginPath();
      if (below) {
        ctx.moveTo(mx - 5, py + 1);
        ctx.lineTo(mx + 5, py + 1);
        ctx.lineTo(mx, py - 7);
      } else {
        ctx.moveTo(mx - 5, py + 23);
        ctx.lineTo(mx + 5, py + 23);
        ctx.lineTo(mx, py + 30);
      }
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#2B1B04';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(label, px + tw / 2, py + 12.5);
      ctx.restore();
    }

    // 光晶（先画底光，再叠光束）
    for (let i = 0; i < parsed.targets.length; i++) {
      const tg = parsed.targets[i];
      const cx = bx + (tg.c + 0.5) * cell;
      const cy = by + (tg.r + 0.5) * cell;
      const lit = !!(trace && trace.lit[tg.key]);
      const lc = trace && trace.litColors ? trace.litColors[tg.key] : null;
      const drawCol = lit && PAL[lc] ? lc : (tg.color || 'gold');
      drawCrystal(cx, cy, cell, lit, t, i, now, g.solvedAt || 0, drawCol, tg.color || null);
    }

    // 4.4 棋盘上方缓慢漂浮的光尘
    if (!a11y.highContrast) drawMotes(t, bx, by, view.boardW, view.boardH, 12, 13, { alpha: 0.26, size: 1.1, drift: 7, wave: 3, speed: 0.7 });

    // 光束
    if (trace) drawBeams(trace, reveal, t, trace.allLit);
    // 异色光被彩晶挡住的小 × 标记
    drawBlockedMarks(g, t);

    // 点缀粒子（已点亮光晶的星屑再叠一层，让光晶在光束之上更亮）
    for (let i = 0; i < parsed.targets.length; i++) {
      const tg = parsed.targets[i];
      const lit = !!(trace && trace.lit[tg.key]);
      if (!lit) continue;
      const cx = bx + (tg.c + 0.5) * cell;
      const cy = by + (tg.r + 0.5) * cell;
      sparkle(ctx, cx + cell * 0.2, cy - cell * 0.26, cell * 0.085, 0.4 + 0.3 * Math.sin(t * 2.6 + i));
    }

    // 键盘光标（仅在使用方向键后显示）
    if (g.kbCursor) {
      const kx = bx + g.kbCursor.c * cell;
      const ky = by + g.kbCursor.r * cell;
      ctx.save();
      rr(ctx, kx + 2, ky + 2, cell - 4, cell - 4, cell * 0.22);
      ctx.fillStyle = 'rgba(255,224,152,0.10)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,224,152,0.95)';
      ctx.lineWidth = 2;
      ctx.stroke();
      const arm = Math.min(8, cell * 0.22);
      ctx.strokeStyle = '#FFF3D0';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(kx + 6, ky + 6 + arm); ctx.lineTo(kx + 6, ky + 6); ctx.lineTo(kx + 6 + arm, ky + 6);
      ctx.moveTo(kx + cell - 6 - arm, ky + 6); ctx.lineTo(kx + cell - 6, ky + 6); ctx.lineTo(kx + cell - 6, ky + 6 + arm);
      ctx.moveTo(kx + 6, ky + cell - 6 - arm); ctx.lineTo(kx + 6, ky + cell - 6); ctx.lineTo(kx + 6 + arm, ky + cell - 6);
      ctx.moveTo(kx + cell - 6 - arm, ky + cell - 6); ctx.lineTo(kx + cell - 6, ky + cell - 6); ctx.lineTo(kx + cell - 6, ky + cell - 6 - arm);
      ctx.stroke();
      ctx.restore();
    }

    // 点击涟漪
    if (g.ripples && g.ripples.length) {
      for (let i = 0; i < g.ripples.length; i++) {
        const rp = g.ripples[i];
        const p = (now - rp.at) / 380;
        if (p >= 1) continue;
        const cx = bx + (rp.c + 0.5) * cell;
        const cy = by + (rp.r + 0.5) * cell;
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.strokeStyle = 'rgba(140,230,255,' + (1 - p) * 0.55 + ')';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, cell * (0.2 + p * 0.5), 0, 6.2832);
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  // ================= HUD 与底部按钮 =================
  function drawIconGrid(x, y, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    for (let i = 0; i < 4; i++) {
      const ox = x + (i % 2) * 6.5;
      const oy = y + Math.floor(i / 2) * 6.5;
      rr(ctx, ox, oy, 4.6, 4.6, 1.2);
      ctx.stroke();
    }
  }

  function drawIconReset(x, y, color, t) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, 5.2, -Math.PI * 0.42, Math.PI * 1.25);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x + 5.6, y - 4.6);
    ctx.lineTo(x + 5.8, y - 0.6);
    ctx.lineTo(x + 2.0, y - 1.6);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function drawIconHint(x, y, color) {
    // 小灯泡
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y - 1.6, 3.7, 0, 6.2832);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 2.0, y + 1.0);
    ctx.lineTo(x - 1.3, y + 4.2);
    ctx.lineTo(x + 1.3, y + 4.2);
    ctx.lineTo(x + 2.0, y + 1.0);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x - 6.0, y - 4.6);
    ctx.lineTo(x - 4.6, y - 3.6);
    ctx.moveTo(x + 6.0, y - 4.6);
    ctx.lineTo(x + 4.6, y - 3.6);
    ctx.moveTo(x, y - 7.4);
    ctx.lineTo(x, y - 6.1);
    ctx.stroke();
  }

  function drawIconUndo(x, y, color) {
    // 回转箭头
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x + 0.4, y + 0.8, 4.6, -Math.PI * 0.95, Math.PI * 0.75);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - 5.4, y - 0.6);
    ctx.lineTo(x - 1.6, y - 3.4);
    ctx.lineTo(x - 1.2, y + 1.2);
    ctx.closePath();
    ctx.fill();
  }

  function drawIconSound(x, y, color, muted) {
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    // 喇叭
    ctx.beginPath();
    ctx.moveTo(x - 6.2, y - 1.8);
    ctx.lineTo(x - 3.2, y - 1.8);
    ctx.lineTo(x + 0.4, y - 4.6);
    ctx.lineTo(x + 0.4, y + 4.6);
    ctx.lineTo(x - 3.2, y + 1.8);
    ctx.lineTo(x - 6.2, y + 1.8);
    ctx.closePath();
    ctx.fill();
    if (!muted) {
      ctx.beginPath();
      ctx.arc(x + 1.2, y, 3.1, -0.72, 0.72);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x + 1.2, y, 5.4, -0.72, 0.72);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.moveTo(x + 2.4, y - 3.0);
      ctx.lineTo(x + 6.4, y + 3.0);
      ctx.moveTo(x + 6.4, y - 3.0);
      ctx.lineTo(x + 2.4, y + 3.0);
      ctx.stroke();
    }
  }

  // 标题页 / 结局页左上角的圆形声音开关
  function drawSoundRound(rect, muted, t) {
    const cx = rect.x + rect.w / 2;
    const cy = rect.y + rect.h / 2;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, rect.w / 2, 0, 6.2832);
    ctx.fillStyle = 'rgba(140,180,255,0.09)';
    ctx.fill();
    ctx.strokeStyle = muted ? 'rgba(160,200,255,0.22)' : 'rgba(255,214,130,0.42)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    drawIconSound(cx, cy, muted ? '#7E92B5' : '#FFE0A0', muted);
    ctx.restore();
  }

  function drawButton(rect, label, icon, opts) {
    const o = opts || {};
    const r = rect.h / 2;
    ctx.save();
    if (o.primary) {
      // 4.4 主按钮：底部厚度投影 + 外发光 + 三层金色渐变 + 顶部玻璃高光 + 流光扫过
      rr(ctx, rect.x, rect.y + 2.2, rect.w, rect.h, r);
      ctx.fillStyle = 'rgba(120,66,10,0.55)';
      ctx.fill();
      const g = ctx.createLinearGradient(rect.x, rect.y, rect.x, rect.y + rect.h);
      g.addColorStop(0, '#FFF3CE');
      g.addColorStop(0.42, '#FFD785');
      g.addColorStop(0.75, '#F4B34E');
      g.addColorStop(1, '#E39A36');
      rr(ctx, rect.x, rect.y, rect.w, rect.h, r);
      ctx.shadowColor = 'rgba(255,190,90,0.55)';
      ctx.shadowBlur = o.pulse ? 18 + 8 * Math.sin(o.pulse) : 16;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = g;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.strokeStyle = 'rgba(255,252,238,0.85)';
      ctx.lineWidth = 1.25;
      ctx.stroke();
      // 裁剪内高光与流光
      ctx.save();
      rr(ctx, rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2, r - 1);
      ctx.clip();
      const gloss = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h * 0.5);
      gloss.addColorStop(0, 'rgba(255,255,255,0.56)');
      gloss.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gloss;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h * 0.5);
      if (o.pulse != null) {
        const frac = ((o.pulse * 0.27) % 1.4 + 1.4) % 1.4 - 0.2;
        const sx = rect.x + rect.w * frac;
        const band = ctx.createLinearGradient(sx - 26, 0, sx + 26, 0);
        band.addColorStop(0, 'rgba(255,255,255,0)');
        band.addColorStop(0.5, 'rgba(255,255,255,0.42)');
        band.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = band;
        ctx.beginPath();
        ctx.moveTo(sx - 16, rect.y); ctx.lineTo(sx + 12, rect.y);
        ctx.lineTo(sx - 10, rect.y + rect.h); ctx.lineTo(sx - 38, rect.y + rect.h);
        ctx.closePath();
        ctx.fill();
      }
      // 底部内阴影（厚度感）
      const lip = ctx.createLinearGradient(0, rect.y + rect.h * 0.72, 0, rect.y + rect.h);
      lip.addColorStop(0, 'rgba(140,74,10,0)');
      lip.addColorStop(1, 'rgba(140,74,10,0.28)');
      ctx.fillStyle = lip;
      ctx.fillRect(rect.x, rect.y + rect.h * 0.72, rect.w, rect.h * 0.28);
      ctx.restore();
      const size = o.size || 18;
      ctx.font = '700 ' + size + 'px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.shadowColor = 'rgba(255,250,230,0.55)';
      ctx.shadowBlur = 1.2;
      ctx.shadowOffsetY = 1;
      ctx.fillStyle = '#2B1B04';
      ctx.fillText(label, rect.x + rect.w / 2, rect.y + rect.h / 2 + 1);
    } else {
      // 4.4 次按钮：玻璃底 + 顶部高光 + 轻投影
      ctx.shadowColor = 'rgba(0,0,0,0.28)';
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      rr(ctx, rect.x, rect.y, rect.w, rect.h, r);
      const baseFill = o.fill || 'rgba(140,180,255,0.09)';
      ctx.fillStyle = baseFill;
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.save();
      rr(ctx, rect.x, rect.y, rect.w, rect.h, r);
      ctx.clip();
      const bg = ctx.createLinearGradient(0, rect.y, 0, rect.y + rect.h);
      bg.addColorStop(0, 'rgba(255,255,255,0.14)');
      bg.addColorStop(0.45, 'rgba(255,255,255,0.03)');
      bg.addColorStop(1, 'rgba(0,0,0,0.10)');
      ctx.fillStyle = bg;
      ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
      ctx.restore();
      rr(ctx, rect.x, rect.y, rect.w, rect.h, r);
      ctx.strokeStyle = o.stroke || 'rgba(160,200,255,0.28)';
      ctx.lineWidth = 1.1;
      ctx.stroke();
      // 上沿高光弧
      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      const hiY = rect.y + 1.7;
      const inset = Math.min(rect.w * 0.22, rect.h * 0.8);
      ctx.moveTo(rect.x + inset, hiY);
      ctx.lineTo(rect.x + rect.w - inset, hiY);
      ctx.stroke();
      const size = o.size || 13.5;
      ctx.font = '600 ' + size + 'px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = o.color || '#CFE0FF';
      const cy = rect.y + rect.h / 2 + 0.5;
      if (icon && label) {
        const iconW = 12;
        const iconGap = 4;
        const totalW = iconW + iconGap + ctx.measureText(label).width;
        const startX = rect.x + rect.w / 2 - totalW / 2;
        const ic = o.color || '#CFE0FF';
        const cxi = startX + 6;
        if (icon === 'grid') drawIconGrid(startX + 0.6, cy - 4.8, ic);
        else if (icon === 'reset') drawIconReset(cxi, cy, ic, o.t || 0);
        else if (icon === 'hint') drawIconHint(cxi, cy, ic);
        else if (icon === 'undo') drawIconUndo(cxi, cy, ic);
        else if (icon === 'sound') drawIconSound(cxi, cy, ic, !!o.muted);
        ctx.textAlign = 'left';
        ctx.fillStyle = o.color || '#CFE0FF';
        ctx.fillText(label, startX + iconW + iconGap, cy);
      } else {
        ctx.fillText(label || '', rect.x + rect.w / 2, cy);
      }
    }
    ctx.restore();
  }

  // ================= 5.1 六章专属场景（HUD 章徽 + 棋盘上方场景带） =================
  function sceneWave(y, amp, phase, col, lw, x0, x1) {
    const a = x0 || 0, b = x1 || 375;
    ctx.beginPath();
    for (let x = a; x <= b; x += 6) {
      const yy = y + Math.sin(x * 0.038 + phase) * amp;
      if (x === a) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.strokeStyle = col;
    ctx.lineWidth = lw || 1;
    ctx.stroke();
  }
  function miniMirror(x, y, h, ang, col) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    const w = h * 0.36;
    ctx.fillStyle = 'rgba(200,246,255,0.16)';
    rr(ctx, -w / 2, -h / 2, w, h, w * 0.34); ctx.fill();
    ctx.strokeStyle = hexA(col, 0.92);
    ctx.lineWidth = 1.4;
    rr(ctx, -w / 2, -h / 2, w, h, w * 0.34); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.65)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(-w * 0.14, -h * 0.32);
    ctx.lineTo(w * 0.14, h * 0.32);
    ctx.stroke();
    ctx.restore();
  }
  function drawChapterEmblem(ci, cx, cy, t, rad) {
    const CHS = LEVELS.CHAPTERS || [];
    const CH = CHS[ci] || { color: '#C9C2FF', glyph: '月' };
    const col = CH.color || '#C9C2FF';
    const r = rad || 20;
    ctx.save();
    // 外发光
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const gg = ctx.createRadialGradient(cx, cy, r * 0.25, cx, cy, r * 1.9);
    gg.addColorStop(0, hexA(col, 0.30));
    gg.addColorStop(0.55, hexA(col, 0.10));
    gg.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = gg;
    ctx.fillRect(cx - r * 2.1, cy - r * 2.1, r * 4.2, r * 4.2);
    ctx.restore();
    // 底盘
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, 6.2832);
    const bg = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
    bg.addColorStop(0, 'rgba(15,27,58,0.94)');
    bg.addColorStop(1, 'rgba(5,11,28,0.97)');
    ctx.fillStyle = bg;
    ctx.fill();
    // 内部微场景
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r - 1.4, 0, 6.2832);
    ctx.clip();
    const sway = Math.sin(t * 1.2) * 1.2;
    if (ci === 0) {
      // 微光：灯塔 + 双光束
      const gy = cy + 9;
      ctx.strokeStyle = 'rgba(255,228,168,0.30)';
      ctx.lineWidth = 1;
      sceneWave(gy + 2, 1.1, t * 1.4, 'rgba(255,228,168,0.32)', 0.9, cx - 20, cx + 20);
      ctx.beginPath();
      ctx.moveTo(cx - 8, gy + 1); ctx.quadraticCurveTo(cx - 2, gy - 3, cx + 4, gy + 1); ctx.closePath();
      ctx.fillStyle = 'rgba(46,62,104,0.95)'; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx - 4.2, gy); ctx.lineTo(cx - 2.6, cy - 6); ctx.lineTo(cx + 2.6, cy - 6); ctx.lineTo(cx + 4.2, gy);
      ctx.closePath(); ctx.fillStyle = 'rgba(238,244,255,0.86)'; ctx.fill();
      ctx.fillStyle = hexA(col, 0.8);
      ctx.fillRect(cx - 3.6, cy - 1.5, 7.2, 2.4);
      ctx.fillRect(cx - 3.1, cy + 3.2, 6.2, 2.2);
      ctx.fillStyle = '#FFE9B0';
      ctx.shadowColor = 'rgba(255,224,150,0.95)'; ctx.shadowBlur = 7;
      ctx.fillRect(cx - 1.8, cy - 10, 3.6, 4);
      ctx.shadowBlur = 0;
      ctx.beginPath();
      ctx.moveTo(cx - 2, cy - 8.4); ctx.lineTo(cx - 18, cy - 12 + sway * 0.5); ctx.lineTo(cx - 18, cy - 4); ctx.closePath();
      ctx.fillStyle = 'rgba(255,228,168,0.22)'; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(cx + 2, cy - 8.4); ctx.lineTo(cx + 18, cy - 12 - sway * 0.5); ctx.lineTo(cx + 18, cy - 4); ctx.closePath();
      ctx.fillStyle = 'rgba(255,228,168,0.16)'; ctx.fill();
    } else if (ci === 1) {
      // 镜廊：双镜对望 + 折线光
      miniMirror(cx - 8.5, cy + 1, 20, -0.58, col);
      miniMirror(cx + 8.5, cy - 1, 20, 0.58, col);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,232,170,0.9)';
      ctx.lineWidth = 1.4;
      ctx.shadowColor = 'rgba(255,224,150,0.8)'; ctx.shadowBlur = 4;
      ctx.beginPath();
      ctx.moveTo(cx - 19, cy - 7);
      ctx.lineTo(cx - 8.5, cy + 1);
      ctx.lineTo(cx + 8.5, cy - 1);
      ctx.lineTo(cx + 19, cy + 7);
      ctx.stroke();
      ctx.restore();
      sparkle(ctx, cx - 8.5, cy + 1, 2.4, 0.85);
      sparkle(ctx, cx + 8.5, cy - 1, 2.4, 0.85);
    } else if (ci === 2) {
      // 星海：星座 + 潮汐弧
      const pts = [[cx - 15, cy + 3], [cx - 8, cy - 6], [cx - 1, cy + 1], [cx + 7, cy - 8], [cx + 15, cy + 2]];
      ctx.strokeStyle = hexA(col, 0.55);
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      pts.forEach((q, i) => i ? ctx.lineTo(q[0], q[1]) : ctx.moveTo(q[0], q[1]));
      ctx.stroke();
      pts.forEach((q, i) => {
        const tw = 0.7 + 0.3 * Math.sin(t * 2.2 + i * 1.3);
        ctx.beginPath(); ctx.arc(q[0], q[1], i === 3 ? 2.3 : 1.6, 0, 6.2832);
        ctx.fillStyle = hexA('#F6F0FF', tw); ctx.fill();
      });
      sceneWave(cy + 10, 1.6, t * 1.1, hexA(col, 0.32), 0.9, cx - 20, cx + 20);
      sceneWave(cy + 13.5, 1.4, t * 1.1 + 1.2, 'rgba(150,190,255,0.22)', 0.8, cx - 20, cx + 20);
      sparkle(ctx, cx + 7, cy - 8, 3.2, 0.85);
    } else if (ci === 3) {
      // 星门：双环 + 光桥
      const drawRing = (x, cyy, rx, ry) => {
        ctx.save();
        ctx.shadowColor = hexA(col, 0.8); ctx.shadowBlur = 5;
        ctx.strokeStyle = hexA(col, 0.92); ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.ellipse(x, cyy, rx, ry, 0, 0, 6.2832); ctx.stroke();
        ctx.strokeStyle = 'rgba(230,255,250,0.55)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.ellipse(x, cyy, rx * 0.55, ry * 0.62, 0, 0, 6.2832); ctx.stroke();
        ctx.restore();
      };
      drawRing(cx - 9.5, cy + 1, 5.4, 10.5);
      drawRing(cx + 9.5, cy + 1, 5.4, 10.5);
      ctx.strokeStyle = 'rgba(255,232,170,0.78)';
      ctx.lineWidth = 1;
      ctx.setLineDash([1.5, 2]);
      ctx.beginPath();
      ctx.moveTo(cx - 9.5, cy - 9.5);
      ctx.quadraticCurveTo(cx, cy - 17, cx + 9.5, cy - 9.5);
      ctx.stroke();
      ctx.setLineDash([]);
      const dx = ((t * 10) % 19);
      ctx.beginPath(); ctx.arc(cx - 9.5 + dx, cy - 13.5 - Math.sin((dx / 19) * Math.PI) * 2.4, 1.4, 0, 6.2832);
      ctx.fillStyle = '#FFE9B0'; ctx.fill();
      ctx.strokeStyle = 'rgba(160,200,255,0.35)'; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(cx - 18, cy + 12); ctx.lineTo(cx + 18, cy + 12); ctx.stroke();
    } else if (ci === 4) {
      // 光谱：棱镜 + RGB
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(cx, cy - 12); ctx.lineTo(cx + 11, cy + 10); ctx.lineTo(cx - 11, cy + 10); ctx.closePath();
      const pg = ctx.createLinearGradient(cx - 10, cy, cx + 10, cy + 10);
      pg.addColorStop(0, 'rgba(255,255,255,0.34)'); pg.addColorStop(1, 'rgba(255,180,210,0.2)');
      ctx.fillStyle = pg; ctx.fill();
      ctx.strokeStyle = 'rgba(255,240,250,0.9)'; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.restore();
      ctx.strokeStyle = 'rgba(255,255,255,0.86)'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.moveTo(cx - 19, cy - 3); ctx.lineTo(cx - 3, cy + 1); ctx.stroke();
      const rays = [[cx + 5, cy - 5, cx + 19, cy - 10, '#FF8A9A'], [cx + 5, cy + 1, cx + 19, cy + 1, '#7CF0B0'], [cx + 5, cy + 5, cx + 19, cy + 10, '#7DBAFF']];
      rays.forEach((q, i) => {
        ctx.strokeStyle = q[4]; ctx.lineWidth = 1.5; ctx.globalAlpha = 0.85;
        ctx.beginPath(); ctx.moveTo(q[0], q[1]); ctx.lineTo(q[2], q[3]); ctx.stroke();
        ctx.globalAlpha = 1;
      });
      sparkle(ctx, cx + 14, cy - 6, 2.2, 0.8);
    } else if (ci === 5) {
      // 群岛：六岛灯火 + 满月
      ctx.save();
      ctx.shadowColor = 'rgba(255,224,150,0.8)'; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.arc(cx + 10, cy - 7, 4.6, 0, 6.2832); ctx.fillStyle = '#FFE8B0'; ctx.fill();
      ctx.restore();
      const xs = [cx - 15, cx - 8, cx - 1, cx + 6, cx + 12];
      ctx.strokeStyle = hexA(col, 0.6); ctx.lineWidth = 0.9;
      ctx.beginPath();
      xs.forEach((x, i) => { const yy = cy + 6 - (i % 2) * 1.8; if (i) ctx.lineTo(x, yy); else ctx.moveTo(x, yy); });
      ctx.stroke();
      xs.forEach((x, i) => {
        const yy = cy + 10 - (i % 2) * 1.4;
        ctx.beginPath(); ctx.moveTo(x - 4, yy); ctx.quadraticCurveTo(x, yy - 3.4, x + 4, yy); ctx.closePath();
        ctx.fillStyle = 'rgba(44,58,98,0.95)'; ctx.fill();
        ctx.beginPath(); ctx.arc(x, yy - 3.2, 1.1 + 0.25 * Math.sin(t * 2.4 + i), 0, 6.2832);
        ctx.fillStyle = '#FFE4A8'; ctx.fill();
      });
      sceneWave(cy + 13.5, 1.2, t, 'rgba(255,213,138,0.3)', 0.8, cx - 20, cx + 20);
    } else {
      // 月潮徽记：环月四相
      ctx.save();
      ctx.shadowColor = 'rgba(255,224,150,0.8)'; ctx.shadowBlur = 8;
      drawMoonPhase(cx, cy - 1, 9.5, 2, '#FFE6A8', 'rgba(30,38,78,0.9)');
      ctx.restore();
      ctx.strokeStyle = 'rgba(196,176,255,0.45)';
      ctx.lineWidth = 0.9;
      ctx.setLineDash([2, 2.4]);
      ctx.beginPath(); ctx.arc(cx, cy - 1, 14.5, Math.PI * 0.12, Math.PI * 0.88, true); ctx.stroke();
      ctx.setLineDash([]);
      const ps = [[cx - 14, cy + 3, 1], [cx - 6, cy + 10, 3], [cx + 6, cy + 10, 2], [cx + 14, cy + 3, 0]];
      ps.forEach((q) => drawMoonPhase(q[0], q[1], 2.3, q[2], '#E4D8FF', 'rgba(20,28,62,0.9)'));
    }
    ctx.restore();
    // 环与菱形饰
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.2832);
    ctx.strokeStyle = hexA(col, 0.82); ctx.lineWidth = 1.5; ctx.stroke();
    ctx.beginPath(); ctx.arc(cx, cy, r - 3.1, 0, 6.2832);
    ctx.strokeStyle = hexA(col, 0.22); ctx.lineWidth = 0.8; ctx.stroke();
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(cx, cy - r - 4.2); ctx.lineTo(cx + 3, cy - r); ctx.lineTo(cx, cy - r + 4.2); ctx.lineTo(cx - 3, cy - r); ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  function drawChapterBand(ci, y0, h, t) {
    const CHS = LEVELS.CHAPTERS || [];
    const CH = CHS[ci] || { color: '#FFD58A' };
    const col = CH.color || '#FFD58A';
    const u = h / 86;
    const base = y0 + h - 2;
    const sway = Math.sin(t * 1.1) * 3;
    ctx.save();
    // 背景柔光（左右对称）
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const rg = ctx.createRadialGradient(187.5, base - h * 0.35, 4, 187.5, base - h * 0.35, 190);
    rg.addColorStop(0, hexA(col, 0.10));
    rg.addColorStop(1, hexA(col, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(0, y0, 375, h);
    ctx.restore();

    if (ci === 0) {
      // 第一章·微光：灯塔小岛、旋转光束、帆船与海鸥
      const lx = 300, lb = base - 4 * u;
      // 光束
      const bAng = Math.sin(t * 0.55) * 0.16;
      ctx.save();
      ctx.translate(lx, lb - 44 * u);
      ctx.rotate(bAng);
      const lg = ctx.createLinearGradient(0, 0, -245, 0);
      lg.addColorStop(0, 'rgba(255,232,168,0.26)');
      lg.addColorStop(0.7, 'rgba(255,224,150,0.07)');
      lg.addColorStop(1, 'rgba(255,224,150,0)');
      ctx.fillStyle = lg;
      ctx.beginPath(); ctx.moveTo(0, -3 * u); ctx.lineTo(-245, -20); ctx.lineTo(-245, 20); ctx.lineTo(0, 3 * u); ctx.closePath(); ctx.fill();
      ctx.restore();
      ctx.save();
      ctx.translate(lx, lb - 44 * u);
      ctx.rotate(-bAng * 0.9 + 0.06);
      const rg2 = ctx.createLinearGradient(0, 0, 88, 0);
      rg2.addColorStop(0, 'rgba(255,232,168,0.22)'); rg2.addColorStop(1, 'rgba(255,224,150,0)');
      ctx.fillStyle = rg2;
      ctx.beginPath(); ctx.moveTo(0, -2.6 * u); ctx.lineTo(88, -13); ctx.lineTo(88, 13); ctx.lineTo(0, 2.6 * u); ctx.closePath(); ctx.fill();
      ctx.restore();
      // 远岛与灯塔
      ctx.beginPath();
      ctx.moveTo(lx - 40, lb + 2); ctx.quadraticCurveTo(lx - 16, lb - 9 * u, lx + 8, lb - 2 * u);
      ctx.quadraticCurveTo(lx + 26, lb - 7 * u, lx + 44, lb + 2); ctx.closePath();
      ctx.fillStyle = 'rgba(16,28,56,0.88)'; ctx.fill();
      ctx.strokeStyle = hexA(col, 0.30); ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(lx - 7.5 * u, lb - 4 * u); ctx.lineTo(lx - 4.8 * u, lb - 44 * u);
      ctx.lineTo(lx + 4.8 * u, lb - 44 * u); ctx.lineTo(lx + 7.5 * u, lb - 4 * u); ctx.closePath();
      ctx.fillStyle = 'rgba(232,240,255,0.82)'; ctx.fill();
      ctx.fillStyle = 'rgba(120,150,205,0.6)';
      ctx.beginPath(); ctx.moveTo(lx - 6.4 * u, lb - 17 * u); ctx.lineTo(lx - 5.6 * u, lb - 25 * u); ctx.lineTo(lx + 5.6 * u, lb - 25 * u); ctx.lineTo(lx + 6.4 * u, lb - 17 * u); ctx.closePath(); ctx.fill();
      ctx.beginPath(); ctx.moveTo(lx - 5.1 * u, lb - 34 * u); ctx.lineTo(lx - 4.8 * u, lb - 44 * u); ctx.lineTo(lx + 4.8 * u, lb - 44 * u); ctx.lineTo(lx + 5.1 * u, lb - 34 * u); ctx.closePath(); ctx.fill();
      ctx.fillStyle = 'rgba(30,46,86,0.9)';
      ctx.fillRect(lx - 6 * u, lb - 47 * u, 12 * u, 3 * u);
      ctx.fillStyle = '#FFE9B0';
      ctx.shadowColor = 'rgba(255,224,150,0.95)'; ctx.shadowBlur = 10;
      ctx.fillRect(lx - 3.4 * u, lb - 44 * u, 6.8 * u, 7 * u);
      ctx.shadowBlur = 0;
      ctx.beginPath(); ctx.moveTo(lx - 5 * u, lb - 47 * u); ctx.lineTo(lx, lb - 55 * u); ctx.lineTo(lx + 5 * u, lb - 47 * u); ctx.closePath();
      ctx.fillStyle = 'rgba(255,228,168,0.9)'; ctx.fill();
      // 海面与倒影
      sceneWave(base - 7 * u, 2.4 * u, t * 1.5, 'rgba(255,228,168,0.28)', 1);
      sceneWave(base - 2 * u, 1.8 * u, t * 1.2 + 1.4, 'rgba(150,190,255,0.20)', 1);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const refl = ctx.createLinearGradient(0, base - 12 * u, 0, base + 2);
      refl.addColorStop(0, 'rgba(255,224,150,0.20)'); refl.addColorStop(1, 'rgba(255,224,150,0)');
      ctx.fillStyle = refl;
      ctx.beginPath(); ctx.ellipse(lx, base - 4 * u, 15 * u, 8 * u, 0, 0, 6.2832); ctx.fill();
      ctx.restore();
      // 小帆船
      const bx = 60 + sway;
      ctx.strokeStyle = 'rgba(214,228,255,0.72)'; ctx.lineWidth = 1.2;
      ctx.beginPath(); ctx.moveTo(bx, base - 20 * u); ctx.lineTo(bx, base - 5 * u); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(bx + 1, base - 19 * u); ctx.lineTo(bx + 11 * u, base - 7 * u); ctx.lineTo(bx + 1, base - 7 * u); ctx.closePath();
      ctx.fillStyle = 'rgba(220,232,255,0.30)'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(bx - 10 * u, base - 5 * u); ctx.quadraticCurveTo(bx, base - 1 * u, bx + 12 * u, base - 5 * u); ctx.closePath();
      ctx.fillStyle = 'rgba(18,30,60,0.92)'; ctx.fill();
      ctx.beginPath(); ctx.arc(bx + 1, base - 20 * u, 1.6, 0, 6.2832); ctx.fillStyle = '#FFE9B0'; ctx.fill();
      // 海鸥
      ctx.strokeStyle = 'rgba(220,232,255,0.5)'; ctx.lineWidth = 1;
      [[118, 20], [136, 27], [152, 17]].forEach((q, i) => {
        const gx = q[0] + Math.sin(t * 0.9 + i) * 3, gy = y0 + q[1] * u;
        ctx.beginPath(); ctx.moveTo(gx - 5, gy); ctx.quadraticCurveTo(gx - 2, gy - 3.4, gx, gy); ctx.quadraticCurveTo(gx + 2, gy - 3.4, gx + 5, gy); ctx.stroke();
      });
    } else if (ci === 1) {
      // 第二章·镜廊：五面拱顶立镜纵深 + 浮游碎镜
      const xs = [40, 110, 187.5, 265, 335];
      const hs = [48, 62, 70, 62, 48];
      const ws = [26, 32, 38, 32, 26];
      xs.forEach((x, i) => {
        const hh = hs[i] * u, ww = ws[i] * u, by = base - 3 * u;
        const ty = by - hh;
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x - ww / 2, by);
        ctx.lineTo(x - ww / 2, ty + ww * 0.5);
        ctx.quadraticCurveTo(x - ww / 2, ty, x, ty - ww * 0.16);
        ctx.quadraticCurveTo(x + ww / 2, ty, x + ww / 2, ty + ww * 0.5);
        ctx.lineTo(x + ww / 2, by);
        ctx.closePath();
        const mg = ctx.createLinearGradient(x - ww / 2, ty, x + ww / 2, by);
        mg.addColorStop(0, 'rgba(160,235,255,0.13)');
        mg.addColorStop(0.5, 'rgba(60,130,190,0.08)');
        mg.addColorStop(1, 'rgba(160,235,255,0.05)');
        ctx.fillStyle = mg; ctx.fill();
        ctx.strokeStyle = hexA(col, i === 2 ? 0.62 : 0.4);
        ctx.lineWidth = i === 2 ? 1.6 : 1.2;
        ctx.stroke();
        // 镜面斜光
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(x - ww / 2, by);
        ctx.lineTo(x - ww / 2, ty + ww * 0.5);
        ctx.quadraticCurveTo(x - ww / 2, ty, x, ty - ww * 0.16);
        ctx.quadraticCurveTo(x + ww / 2, ty, x + ww / 2, ty + ww * 0.5);
        ctx.lineTo(x + ww / 2, by);
        ctx.closePath();
        ctx.clip();
        ctx.strokeStyle = 'rgba(230,250,255,0.34)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x - ww * 0.7, by); ctx.lineTo(x + ww * 0.25, ty); ctx.stroke();
        ctx.strokeStyle = 'rgba(230,250,255,0.16)';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(x - ww * 0.1, by); ctx.lineTo(x + ww * 0.8, ty + 8); ctx.stroke();
        ctx.restore();
        // 顶饰光点
        ctx.beginPath(); ctx.arc(x, ty - ww * 0.16, 1.7, 0, 6.2832);
        ctx.fillStyle = hexA(col, 0.7 + 0.25 * Math.sin(t * 2 + i)); ctx.fill();
        ctx.restore();
      });
      sceneWave(base - 1 * u, 1.6 * u, t * 1.2, hexA(col, 0.24), 1);
      // 浮游碎镜
      [[88, 20, 1], [288, 16, -1], [176, 12, 0.6]].forEach((q, i) => {
        const fx = q[0] + Math.sin(t * 0.8 + i) * 4, fy = y0 + q[1] * u;
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(q[2] * 0.7);
        ctx.fillStyle = hexA(col, 0.18); ctx.strokeStyle = hexA(col, 0.55); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, -4); ctx.lineTo(3.2, 0); ctx.lineTo(0, 4); ctx.lineTo(-3.2, 0); ctx.closePath();
        ctx.fill(); ctx.stroke(); ctx.restore();
      });
      sparkle(ctx, 187.5, y0 + 17 * u, 4, 0.7);
    } else if (ci === 2) {
      // 第三章·星海：星座连线、星潮、浮游星母
      const pts = [[22, 52], [62, 30], [104, 46], [148, 20], [194, 42], [238, 24], [282, 44], [326, 26], [356, 40]];
      ctx.strokeStyle = hexA(col, 0.32);
      ctx.lineWidth = 1;
      ctx.beginPath();
      pts.forEach((q, i) => { const yy = base - (86 - q[1]) * u; if (i) ctx.lineTo(q[0], yy); else ctx.moveTo(q[0], yy); });
      ctx.stroke();
      pts.forEach((q, i) => {
        const yy = base - (86 - q[1]) * u;
        const tw = 0.55 + 0.4 * Math.sin(t * 2 + i * 1.1);
        ctx.beginPath(); ctx.arc(q[0], yy, i % 2 ? 2.2 : 1.6, 0, 6.2832);
        ctx.fillStyle = hexA('#F4EEFF', tw); ctx.fill();
        if (i === 3 || i === 7) sparkle(ctx, q[0], yy, 5, 0.75);
      });
      // 星潮波纹
      sceneWave(base - 12 * u, 3 * u, t * 1.4, hexA(col, 0.30), 1.2);
      sceneWave(base - 6 * u, 2.4 * u, t * 1.2 + 1.2, 'rgba(150,190,255,0.22)', 1);
      sceneWave(base - 1 * u, 1.8 * u, t * 1.0 + 2.2, 'rgba(150,190,255,0.16)', 1);
      // 浮游星母（水母状星灯）
      [[48, 20], [322, 22]].forEach((q, i) => {
        const jx = q[0] + Math.sin(t * 0.8 + i * 2) * 4, jy = y0 + q[1] * u + Math.cos(t * 1.1 + i) * 2;
        ctx.save();
        ctx.strokeStyle = hexA(col, 0.55); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(jx, jy, 5.5, Math.PI, 0); ctx.stroke();
        for (let k = -1; k <= 1; k++) {
          ctx.strokeStyle = hexA(col, 0.28);
          ctx.beginPath(); ctx.moveTo(jx + k * 3, jy + 0.5); ctx.quadraticCurveTo(jx + k * 3 + Math.sin(t * 2 + k) * 2, jy + 8, jx + k * 4, jy + 15 * u); ctx.stroke();
        }
        ctx.beginPath(); ctx.arc(jx, jy - 1, 2, 0, 6.2832); ctx.fillStyle = hexA('#F4EEFF', 0.6 + 0.25 * Math.sin(t * 2.6 + i)); ctx.fill();
        ctx.restore();
      });
    } else if (ci === 3) {
      // 第四章·星门：双环石柱、光桥与潮汐
      const gy = base - 3 * u;
      const portals = [104, 271];
      portals.forEach((x, i) => {
        const cyy = gy - 22 * u, rx = 12 * u, ry = 22 * u;
        // 石柱
        ctx.fillStyle = 'rgba(20,44,68,0.9)';
        ctx.fillRect(x - rx - 5 * u, gy - 10 * u, 4 * u, 10 * u);
        ctx.fillRect(x + rx + 1 * u, gy - 10 * u, 4 * u, 10 * u);
        // 环
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const pg = ctx.createRadialGradient(x, cyy, 1, x, cyy, ry * 1.2);
        pg.addColorStop(0, hexA(col, 0.22)); pg.addColorStop(1, hexA(col, 0));
        ctx.fillStyle = pg; ctx.fillRect(x - ry * 1.4, cyy - ry * 1.4, ry * 2.8, ry * 2.8);
        ctx.restore();
        ctx.save();
        ctx.strokeStyle = hexA(col, 0.72); ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(x, cyy, rx, ry, 0, 0, 6.2832); ctx.stroke();
        ctx.strokeStyle = 'rgba(230,255,250,0.42)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(x, cyy, rx * 0.66, ry * 0.74, 0, 0, 6.2832); ctx.stroke();
        ctx.strokeStyle = hexA(col, 0.34); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(x, cyy, rx * 0.34, ry * 0.42, 0, 0, 6.2832); ctx.stroke();
        // 旋转光点
        const ang = t * 1.4 + i * Math.PI;
        ctx.beginPath(); ctx.arc(x + Math.cos(ang) * rx * 0.85, cyy + Math.sin(ang) * ry * 0.85, 2, 0, 6.2832);
        ctx.fillStyle = '#FFF6E0'; ctx.fill();
        ctx.restore();
        // 倒影
        ctx.save(); ctx.globalCompositeOperation = 'lighter';
        const refl = ctx.createLinearGradient(0, gy, 0, base + 2);
        refl.addColorStop(0, hexA(col, 0.22)); refl.addColorStop(1, hexA(col, 0));
        ctx.fillStyle = refl;
        ctx.beginPath(); ctx.ellipse(x, base - 4 * u, rx * 1.1, 7 * u, 0, 0, 6.2832); ctx.fill();
        ctx.restore();
      });
      // 光桥
      ctx.strokeStyle = hexA('#FFE9B0', 0.56);
      ctx.lineWidth = 1.3;
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(104, gy - 44 * u);
      ctx.quadraticCurveTo(187.5, gy - 66 * u, 271, gy - 44 * u);
      ctx.stroke();
      ctx.setLineDash([]);
      const k = (t * 0.22) % 1;
      const bx = 104 + (271 - 104) * k;
      const by = gy - 44 * u - Math.sin(k * Math.PI) * 11 * u;
      ctx.beginPath(); ctx.arc(bx, by, 2.2, 0, 6.2832); ctx.fillStyle = '#FFF6E0'; ctx.fill();
      [[52, 22], [328, 18], [187.5, 14]].forEach((q, i) => {
        const fx = q[0] + Math.sin(t * 0.7 + i) * 3, fy = y0 + q[1] * u;
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(t * 0.4 + i);
        ctx.strokeStyle = hexA(col, 0.55); ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, -4.5); ctx.lineTo(3, 0); ctx.lineTo(0, 4.5); ctx.lineTo(-3, 0); ctx.closePath(); ctx.stroke();
        ctx.restore();
      });
      sceneWave(base - 1 * u, 1.8 * u, t * 1.3, hexA(col, 0.22), 1);
    } else if (ci === 4) {
      // 第五章·光谱：棱镜分光 + 三色潮汐
      const px = 187.5, py = base - 40 * u;
      // 入射白光
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.72)';
      ctx.lineWidth = 3.6;
      ctx.shadowColor = 'rgba(255,255,255,0.7)'; ctx.shadowBlur = 10;
      ctx.beginPath(); ctx.moveTo(0, base - 46 * u); ctx.lineTo(px - 24 * u, py + 2 * u); ctx.stroke();
      ctx.restore();
      // 三色扇面
      const rays = [
        { ex: 375, ey: base - 68 * u, col: '255,120,140', a: 0.22 },
        { ex: 375, ey: base - 42 * u, col: '120,240,180', a: 0.20 },
        { ex: 375, ey: base - 14 * u, col: '120,180,255', a: 0.22 }
      ];
      rays.forEach((r, i) => {
        const gx = px + 26 * u, gy = py + 4 * u;
        const lg = ctx.createLinearGradient(gx, gy, r.ex, r.ey);
        lg.addColorStop(0, 'rgba(' + r.col + ',0.38)');
        lg.addColorStop(0.5, 'rgba(' + r.col + ',' + (r.a * 0.8) + ')');
        lg.addColorStop(1, 'rgba(' + r.col + ',0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.moveTo(gx, gy - 2.4 * u);
        ctx.lineTo(r.ex, r.ey - 8 * u);
        ctx.lineTo(r.ex, r.ey + 8 * u);
        ctx.lineTo(gx, gy + 2.4 * u);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(' + r.col + ',0.72)';
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(r.ex, r.ey); ctx.stroke();
      });
      // 棱镜
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(px, py - 12 * u); ctx.lineTo(px + 26 * u, py + 22 * u); ctx.lineTo(px - 26 * u, py + 22 * u); ctx.closePath();
      const pg = ctx.createLinearGradient(px - 24, py, px + 24, py + 22);
      pg.addColorStop(0, 'rgba(255,255,255,0.34)'); pg.addColorStop(0.5, 'rgba(255,190,220,0.20)'); pg.addColorStop(1, 'rgba(160,210,255,0.18)');
      ctx.fillStyle = pg; ctx.fill();
      ctx.strokeStyle = 'rgba(255,244,250,0.92)'; ctx.lineWidth = 1.8; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(px - 4, py - 4 * u); ctx.lineTo(px - 10 * u, py + 16 * u); ctx.stroke();
      ctx.restore();
      // 三色潮汐波纹
      sceneWave(base - 11 * u, 2.6 * u, t * 1.3, 'rgba(255,130,150,0.32)', 1.2);
      sceneWave(base - 6 * u, 2.4 * u, t * 1.2 + 1.2, 'rgba(120,240,180,0.30)', 1.2);
      sceneWave(base - 1 * u, 2 * u, t * 1.1 + 2.2, 'rgba(120,180,255,0.32)', 1.2);
      // 彩色晶石
      [[46, 32], [76, 44], [318, 34], [334, 46]].forEach((q, i) => {
        const c = i % 3 === 0 ? '255,140,160' : (i % 3 === 1 ? '120,240,180' : '130,190,255');
        const fx = q[0] + Math.sin(t * 0.7 + i) * 3, fy = y0 + q[1] * u;
        ctx.save(); ctx.translate(fx, fy); ctx.rotate(Math.sin(t * 0.4 + i) * 0.2);
        ctx.fillStyle = 'rgba(' + c + ',0.20)'; ctx.strokeStyle = 'rgba(' + c + ',0.72)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(0, -6); ctx.lineTo(4.2, 0); ctx.lineTo(0, 6); ctx.lineTo(-4.2, 0); ctx.closePath();
        ctx.fill(); ctx.stroke(); ctx.restore();
      });
      sparkle(ctx, px + 8, py - 2 * u, 4, 0.8);
    } else if (ci === 5) {
      // 第六章·群岛：六月与六岛灯链
      const mx = 304, my = y0 + 24 * u, mr = 12.5 * u;
      // 满月
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const mg = ctx.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 2.6);
      mg.addColorStop(0, 'rgba(255,230,170,0.34)'); mg.addColorStop(1, 'rgba(255,230,170,0)');
      ctx.fillStyle = mg; ctx.fillRect(mx - mr * 2.7, my - mr * 2.7, mr * 5.4, mr * 5.4);
      ctx.restore();
      ctx.beginPath(); ctx.arc(mx, my, mr, 0, 6.2832); ctx.fillStyle = '#FFE9B8'; ctx.fill();
      ctx.fillStyle = 'rgba(190,150,90,0.28)';
      ctx.beginPath(); ctx.arc(mx - mr * 0.35, my - mr * 0.2, mr * 0.28, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + mr * 0.25, my + mr * 0.3, mr * 0.2, 0, 6.2832); ctx.fill();
      // 六岛
      const isl = [[34, 11], [82, 15], [131, 10], [196, 17], [243, 12], [340, 15]];
      const lights = [];
      isl.forEach((q, i) => {
        const ix = q[0], ih = q[1] * u, iy = base - 2 * u;
        ctx.beginPath();
        ctx.moveTo(ix - 20, base + 1); ctx.quadraticCurveTo(ix - 8, iy - ih, ix, iy - ih + 1 * u);
        ctx.quadraticCurveTo(ix + 10, iy - ih * 0.7, ix + 22, base + 1); ctx.closePath();
        ctx.fillStyle = 'rgba(18,28,58,0.9)'; ctx.fill();
        ctx.strokeStyle = hexA(col, 0.26); ctx.lineWidth = 0.9; ctx.stroke();
        // 小灯塔
        const lh = 11 * u;
        ctx.fillStyle = 'rgba(236,242,255,0.82)';
        ctx.fillRect(ix - 1.8 * u, iy - ih - lh, 3.6 * u, lh);
        const on = 0.6 + 0.4 * Math.sin(t * 2 + i * 0.9);
        ctx.beginPath(); ctx.arc(ix, iy - ih - lh - 1.5, 1.8 + 0.4 * on, 0, 6.2832);
        ctx.fillStyle = hexA('#FFE4A8', 0.55 + 0.4 * on); ctx.fill();
        lights.push([ix, iy - ih - lh - 1.5]);
      });
      // 灯链弧线
      ctx.save();
      ctx.strokeStyle = 'rgba(255,224,150,0.5)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([2.5, 3.5]);
      for (let i = 0; i < lights.length - 1; i++) {
        const a = lights[i], b = lights[i + 1];
        ctx.beginPath(); ctx.moveTo(a[0], a[1]);
        ctx.quadraticCurveTo((a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 9 * u, b[0], b[1]);
        ctx.stroke();
      }
      ctx.restore();
      // 海面与月影
      sceneWave(base - 1 * u, 1.9 * u, t * 1.3, hexA(col, 0.26), 1.1);
      ctx.save(); ctx.globalCompositeOperation = 'lighter';
      const refl = ctx.createLinearGradient(0, base - 13 * u, 0, base + 2);
      refl.addColorStop(0, 'rgba(255,230,170,0.22)'); refl.addColorStop(1, 'rgba(255,230,170,0)');
      ctx.fillStyle = refl;
      ctx.beginPath(); ctx.ellipse(mx, base - 4 * u, 15 * u, 7 * u, 0, 0, 6.2832); ctx.fill();
      ctx.restore();
      [[118, 14], [224, 12], [268, 18]].forEach((q, i) => sparkle(ctx, q[0], y0 + q[1] * u, 3.4, 0.45 + 0.35 * Math.sin(t * 2 + i)));
    } else {
      // 月潮：大月、潮汐与四相
      const mx = 298, my = y0 + h * 0.44, mr = 20 * u;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const mg = ctx.createRadialGradient(mx, my, mr * 0.2, mx, my, mr * 2.4);
      mg.addColorStop(0, 'rgba(220,208,255,0.28)'); mg.addColorStop(0.5, 'rgba(255,230,170,0.10)'); mg.addColorStop(1, 'rgba(220,208,255,0)');
      ctx.fillStyle = mg; ctx.fillRect(mx - mr * 2.5, my - mr * 2.5, mr * 5, mr * 5);
      ctx.restore();
      ctx.beginPath(); ctx.arc(mx, my, mr, 0, 6.2832); ctx.fillStyle = '#FFE9C0'; ctx.fill();
      ctx.fillStyle = 'rgba(186,160,110,0.30)';
      ctx.beginPath(); ctx.arc(mx - mr * 0.32, my - mr * 0.18, mr * 0.26, 0, 6.2832); ctx.fill();
      ctx.beginPath(); ctx.arc(mx + mr * 0.26, my + mr * 0.28, mr * 0.18, 0, 6.2832); ctx.fill();
      // 四相弧
      for (let i = 0; i < 4; i++) {
        const ang = Math.PI * (0.95 + i * 0.22);
        const qx = 150 + Math.cos(ang) * 95, qy = my + Math.sin(ang) * 22 + 6;
        drawMoonPhase(qx, qy, 4.2 + i * 0.4, i, '#FFE4A8', 'rgba(26,34,72,0.9)');
      }
      sceneWave(base - 12 * u, 3.4 * u, t * 1.5, 'rgba(196,176,255,0.32)', 1.3);
      sceneWave(base - 6 * u, 2.8 * u, t * 1.3 + 1.3, 'rgba(140,170,255,0.24)', 1.1);
      sceneWave(base - 1 * u, 2.2 * u, t * 1.1 + 2.3, 'rgba(196,176,255,0.18)', 1);
    }
    ctx.restore();
  }
  function drawChapterScene(g, t) {
    if (!g || !g.parsed) return;
    const CHS = LEVELS.CHAPTERS || [];
    let ci = -1;
    if (g.mode === 'levels' && typeof g.parsed.id === 'number') ci = clamp(Math.floor((g.parsed.id - 1) / 10), 0, CHS.length - 1);
    else if (g.mode === 'tide') ci = CHS.length;
    if (ci < 0) return;
    ctx.save();
    ctx.globalAlpha = a11y.highContrast ? 0.6 : 1;
    if (g.mode === 'tide') drawChapterEmblem(ci, 277, view.hudY + 29, t, 18);
    else drawChapterEmblem(ci, 246, view.hudY + 30, t);
    const gap = view.boardY - view.hudBottom - 2;
    if (gap >= 42) {
      const bh = Math.min(88, gap);
      const by = view.hudBottom + (gap - bh) * 0.35;
      drawChapterBand(ci, by, bh, t);
    }
    ctx.restore();
  }

  function drawHUD(g) {
    const lv = g.parsed;
    const total = LEVELS.length;
    // 4.4 HUD 章节色标：左侧发光竖条 + 标题投影
    let accHex = '#9FE1FF';
    if (g.mode === 'daily') accHex = '#FFD98A';
    else if (g.mode === 'weekly') accHex = '#8FE9E2';
    else if (g.mode === 'challenge') accHex = '#E9C987';
    else if (g.mode === 'tide') accHex = '#C9C2FF';
    else if (LEVELS.CHAPTERS && LEVELS.CHAPTERS.length) {
      const chIdx = Math.max(0, Math.min(LEVELS.CHAPTERS.length - 1, Math.floor(((lv.id || 1) - 1) / 10)));
      accHex = LEVELS.CHAPTERS[chIdx].color || accHex;
    }
    ctx.save();
    const barX = 13.5, barTop = view.hudY + 6, barH = 44;
    const barG = ctx.createLinearGradient(0, barTop, 0, barTop + barH);
    barG.addColorStop(0, hexA(accHex, 0.95));
    barG.addColorStop(0.55, hexA(accHex, 0.5));
    barG.addColorStop(1, hexA(accHex, 0));
    ctx.shadowColor = hexA(accHex, 0.7);
    ctx.shadowBlur = 8;
    rr(ctx, barX - 1.2, barTop, 2.4, barH, 1.2);
    ctx.fillStyle = barG;
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.beginPath();
    ctx.arc(barX, barTop + 0.5, 2.6, 0, 6.2832);
    ctx.fillStyle = accHex;
    ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.shadowColor = 'rgba(2,6,16,0.7)';
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    if (g.mode === 'daily') {
      txt('每日一光 · ' + g.daily.label, 24, view.hudY + 12, { size: 12.5, color: C.sub });
      txt('今日之题', 24, view.hudY + 38, { size: 25, weight: 700, color: C.ink });
    } else if (g.mode === 'weekly') {
      txt('每周试炼 · 第 ' + g.weekly.issue + ' 期 · ' + g.weekly.label, 24, view.hudY + 12, { size: 12.5, color: C.sub });
      txt('试炼 · ' + lv.name, 24, view.hudY + 38, { size: 25, weight: 700, color: C.ink });
    } else if (g.mode === 'challenge') {
      txt('星辉试炼 · 第 ' + (g.challengeIndex + 1) + ' / 12 关 · 9×11 大棋盘', 24, view.hudY + 12, { size: 12.5, color: '#E9C987' });
      txt(lv.name, 24, view.hudY + 38, { size: 25, weight: 700, color: C.ink });
    } else if (g.mode === 'tide') {
      txt('月潮回廊 · 第 ' + (g.tideIndex + 1) + ' / ' + TIDE.levels.length + ' 道 · ' + lv.W + '×' + lv.H + ' 月相试炼', 24, view.hudY + 12, { size: 12.5, color: '#C9C2FF' });
      txt(lv.name, 24, view.hudY + 38, { size: 25, weight: 700, color: C.ink });
    } else {
      txt('第 ' + lv.id + ' 关 / 共 ' + total + ' 关 · ' + lv.chapterName, 24, view.hudY + 12, { size: 12.5, color: C.sub });
      txt(lv.name, 24, view.hudY + 38, { size: 25, weight: 700, color: C.ink });
    }
    ctx.restore();

    // 三星（放在胶囊按钮下方）
    for (let i = 0; i < 3; i++) {
      const sx = 300.5 + i * 22;
      const sy = view.hudY + 55;
      starPath(ctx, sx, sy, 8.6);
      if (i < g.starsNow) {
        const sg = ctx.createLinearGradient(sx, sy - 8, sx, sy + 8);
        sg.addColorStop(0, '#FFECB8');
        sg.addColorStop(1, '#F3B24B');
        ctx.save();
        ctx.shadowColor = 'rgba(255,200,100,0.75)';
        ctx.shadowBlur = 8;
        ctx.fillStyle = sg;
        ctx.fill();
        ctx.restore();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.045)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,220,150,0.3)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }
    if (g.hintUsed) {
      txt('步数 ' + g.moves + ' · 已用提示（最高 2 星）', 353, view.hudY + 78, { size: 12.5, color: '#E9C27F', align: 'right' });
    } else {
      txt('步数 ' + g.moves + ' · 三星 ≤ ' + lv.par + ' 步', 353, view.hudY + 78, { size: 12.5, color: C.sub, align: 'right' });
    }

    if (g.mode === 'tide' && lv && lv.hasTide) {
      drawTideHudBadge(tidePhaseOf(g), 21, view.hudY + 78, 0);
    }

    // 光晶点亮进度（颜色随目标色变化，一眼看出还差哪几枚）
    const targets = lv.targets || [];
    if (targets.length) {
      const litCount = g.trace && typeof g.trace.litCount === 'number' ? g.trace.litCount : 0;
      txt('光晶 ' + litCount + '/' + targets.length, 22, view.hudY + 65, { size: 10.5, color: litCount === targets.length ? '#FFE4A8' : C.sub });
      for (let i = 0; i < targets.length && i < 10; i++) {
        const tg = targets[i];
        const isLit = !!(g.trace && g.trace.lit && g.trace.lit[tg.key]);
        const lc = g.trace && g.trace.litColors ? g.trace.litColors[tg.key] : null;
        const col = (isLit && PAL[lc]) ? lc : (tg.color || 'gold');
        const pal = PAL[col] || PAL.gold;
        const px = 92 + i * 10.5;
        const py = view.hudY + 65;
        ctx.beginPath();
        ctx.arc(px, py, 5.6, 0, 6.2832);
        ctx.fillStyle = 'rgba(6,14,32,0.5)';
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(px, py - 4);
        ctx.lineTo(px + 3.2, py);
        ctx.lineTo(px, py + 4);
        ctx.lineTo(px - 3.2, py);
        ctx.closePath();
        if (isLit) {
          ctx.fillStyle = pal.mid;
          ctx.fill();
          ctx.strokeStyle = pal.core;
          ctx.lineWidth = 0.7;
          ctx.stroke();
        } else {
          ctx.strokeStyle = 'rgba(' + pal.rgb + ',0.55)';
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }
    }
  }

  // 每日一光按钮内部底部：近 7 天打卡点（点亮金色实心 / 未点亮暗色空心 / 今天浅色描边）
  function drawDailyDots(rect, g) {
    const rec = Array.isArray(g.dailyRecent) ? g.dailyRecent : [];
    const gap = 13;
    const cy = rect.y + rect.h - 6;
    const x0 = rect.x + rect.w / 2 - gap * 3;
    for (let i = 0; i < 7; i++) {
      const item = rec[i] || { cleared: false, isToday: i === 6 };
      const cx = x0 + i * gap;
      if (item.isToday) {
        ctx.beginPath();
        ctx.arc(cx, cy, 3.6, 0, 6.2832);
        ctx.strokeStyle = 'rgba(255,243,208,0.55)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, 2.1, 0, 6.2832);
      if (item.cleared) {
        ctx.fillStyle = '#FFD98A';
        ctx.fill();
      } else {
        ctx.strokeStyle = 'rgba(255,229,174,0.3)';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
  }

  // 六岛灯链：标题岛 / 结局页海面上的六章进度环
  function drawChapterChain(g, y, t) {
    const CHAPTERS = LEVELS.CHAPTERS || [];
    if (!CHAPTERS.length) return;
    const gap = 36;
    const startX = 187.5 - ((CHAPTERS.length - 1) * gap) / 2;
    let allCleared = true;
    for (let a = 0; a < g.progressList.length; a++) { if (!g.progressList[a]) { allCleared = false; break; } }
    const curCh = allCleared ? -1 : clamp(Math.floor(((g.nextLevelId || 1) - 1) / 10), 0, CHAPTERS.length - 1);
    // 岛屿间的航线
    ctx.beginPath();
    ctx.moveTo(startX, y);
    ctx.lineTo(startX + (CHAPTERS.length - 1) * gap, y);
    ctx.strokeStyle = 'rgba(160,200,255,0.13)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let i = 0; i < CHAPTERS.length; i++) {
      const chp = CHAPTERS[i];
      let stars = 0;
      for (let id = chp.from; id <= chp.to; id++) {
        const rec = g.progressList && g.progressList[id - 1];
        if (rec) stars += rec.stars || 0;
      }
      const maxS = (chp.to - chp.from + 1) * 3;
      const ratio = maxS ? clamp(stars / maxS, 0, 1) : 0;
      const px = startX + i * gap;
      const glow = 0.55 + 0.25 * Math.sin(t * 2 + i * 0.9);
      const isCur = i === curCh;
      if (isCur) {
        ctx.save();
        ctx.beginPath();
        ctx.arc(px, y, 12.5 + 1.6 * Math.sin(t * 3.2), 0, 6.2832);
        ctx.strokeStyle = hexA(chp.color, 0.34 + 0.2 * Math.sin(t * 3.2));
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.restore();
      }
      if (stars > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const hg = ctx.createRadialGradient(px, y, 0, px, y, 17);
        hg.addColorStop(0, hexA(chp.color, 0.32 * glow));
        hg.addColorStop(1, hexA(chp.color, 0));
        ctx.fillStyle = hg;
        ctx.fillRect(px - 18, y - 18, 36, 36);
        ctx.restore();
      }
      // 进度环
      ctx.beginPath();
      ctx.arc(px, y, 9.2, 0, 6.2832);
      ctx.strokeStyle = 'rgba(160,200,255,0.16)';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      if (ratio > 0) {
        ctx.beginPath();
        ctx.arc(px, y, 9.2, -Math.PI / 2, -Math.PI / 2 + ratio * 6.2832);
        ctx.strokeStyle = chp.color;
        ctx.lineWidth = 2;
        ctx.lineCap = 'round';
        ctx.stroke();
        ctx.lineCap = 'butt';
      }
      // 中心菱形灯标
      ctx.save();
      ctx.translate(px, y);
      ctx.rotate(Math.PI / 4);
      rr(ctx, -3.3, -3.3, 6.6, 6.6, 1.4);
      ctx.fillStyle = stars > 0 ? chp.color : 'rgba(14,28,52,0.9)';
      ctx.fill();
      ctx.strokeStyle = hexA(chp.color, stars > 0 ? 0.9 : 0.5);
      ctx.lineWidth = 0.9;
      ctx.stroke();
      ctx.restore();
      // 章名
      txt(chp.name, px, y + 18.5, { size: 8, color: stars > 0 ? chp.color : C.dim, align: 'center' });
      if (stars >= maxS) sparkle(ctx, px + 7.5, y - 7.5, 2.2, 0.5 + 0.3 * glow);
    }
  }

  // ================= 开始页 =================
  function drawTitle(g, now, t) {
    const tv = view.title;
    drawBackground(t);

    // 先统计主线进度：小岛亮度与进度条随星数一起变亮
    let clearedCount = 0;
    let bestStars = 0;
    for (let i = 0; i < g.progressList.length; i++) {
      const rec = g.progressList[i];
      if (rec) {
        clearedCount++;
        bestStars += rec.stars || 0;
      }
    }
    const maxStars = LEVELS.length * 3;
    if (bestStars > maxStars) bestStars = maxStars;
    const islandLit = 0.3 + 0.7 * (maxStars ? bestStars / maxStars : 0);

    // 4.4 月亮与月晕（在标题后方，拉开夜空层次）
    ctx.save();
    const mnX = 316, mnY = tv.compact ? 88 : (tv.titleY - 70), mnR = tv.compact ? 16 : 22;
    const halo = ctx.createRadialGradient(mnX, mnY, mnR * 0.4, mnX, mnY, mnR * 4.6);
    halo.addColorStop(0, 'rgba(210,228,255,0.22)');
    halo.addColorStop(0.35, 'rgba(160,198,255,0.08)');
    halo.addColorStop(1, 'rgba(120,170,255,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(mnX, mnY, mnR * 4.6, 0, 6.2832); ctx.fill();
    const mg2 = ctx.createRadialGradient(mnX - mnR * 0.35, mnY - mnR * 0.4, 1, mnX, mnY, mnR);
    mg2.addColorStop(0, '#FFFDF2');
    mg2.addColorStop(0.55, '#E6EEFF');
    mg2.addColorStop(1, '#A9C1EA');
    ctx.fillStyle = mg2;
    ctx.beginPath(); ctx.arc(mnX, mnY, mnR, 0, 6.2832); ctx.fill();
    // 月面环形山（低对比，不抢标题）
    ctx.fillStyle = 'rgba(120,150,205,0.20)';
    ctx.beginPath(); ctx.arc(mnX + mnR * 0.28, mnY - mnR * 0.2, mnR * 0.22, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(mnX - mnR * 0.3, mnY + mnR * 0.28, mnR * 0.16, 0, 6.2832); ctx.fill();
    ctx.beginPath(); ctx.arc(mnX + mnR * 0.12, mnY + mnR * 0.46, mnR * 0.11, 0, 6.2832); ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(187.5, tv.artBaseY);
    ctx.scale(tv.artScale || 1, tv.artScale || 1);
    ctx.translate(-187.5, -tv.artBaseY);
    drawIsland(187.5, tv.artBaseY, t, islandLit);
    ctx.restore();
    drawChapterChain(g, tv.artBaseY + (tv.chainOffset || 42), t);

    // 顶部小标签
    ctx.save();
    const tag = 'TRAE × 抖音小游戏 · 原创作品';
    ctx.font = '600 11.5px ' + FONT_SANS;
    const tw = ctx.measureText(tag).width + 26;
    rr(ctx, (375 - tw) / 2, tv.tagY - 12, tw, 24, 12);
    const tagG = ctx.createLinearGradient(0, tv.tagY - 12, 0, tv.tagY + 12);
    tagG.addColorStop(0, 'rgba(170,205,255,0.16)');
    tagG.addColorStop(1, 'rgba(100,145,235,0.06)');
    ctx.fillStyle = tagG;
    ctx.fill();
    ctx.strokeStyle = 'rgba(170,208,255,0.30)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,220,150,0.75)';
    ctx.beginPath(); ctx.arc((375 - tw) / 2 + 11, tv.tagY + 0.5, 1.8, 0, 6.2832); ctx.fill();
    ctx.fillStyle = C.sub;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, 187.5, tv.tagY + 1);
    ctx.restore();

    // 标题（逐字排布 + 金色渐变 + 辉光）
    const chars = ['折', '光', '小', '岛'];
    const titleSize = tv.titleSize || 62;
    const titleSpread = tv.titleSpread || 74;
    ctx.save();
    ctx.font = '700 ' + titleSize + 'px ' + FONT_SERIF;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tg = ctx.createLinearGradient(0, tv.titleY - titleSize * 0.58, 0, tv.titleY + titleSize * 0.58);
    tg.addColorStop(0, '#FFF7E2');
    tg.addColorStop(0.55, '#FFDD97');
    tg.addColorStop(1, '#F0AE4C');
    // 4.4 字底阴影，拉开字与夜空的前后层次
    ctx.fillStyle = 'rgba(4,9,22,0.72)';
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 3;
    for (let i = 0; i < chars.length; i++) ctx.fillText(chars[i], 187.5 + (i - 1.5) * titleSpread, tv.titleY);
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = tg;
    ctx.shadowColor = 'rgba(255,186,86,0.62)';
    ctx.shadowBlur = titleSize * 0.4;
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], 187.5 + (i - 1.5) * titleSpread, tv.titleY);
    }
    // 第二遍轻微高光（不模糊，提升字面质感）
    ctx.shadowBlur = 0;
    const gloss = ctx.createLinearGradient(0, tv.titleY - titleSize * 0.5, 0, tv.titleY);
    gloss.addColorStop(0, 'rgba(255,255,255,0.42)');
    gloss.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gloss;
    for (let i = 0; i < chars.length; i++) ctx.fillText(chars[i], 187.5 + (i - 1.5) * titleSpread, tv.titleY);
    ctx.restore();

    // 副标题 + 两侧金线饰
    txt('用镜子，把光折回每一座熄灭的灯', 187.5, tv.subY, { size: 14.5, color: '#B4C8E8', align: 'center' });
    ctx.save();
    const ornL = ctx.createLinearGradient(24, 0, 62, 0);
    ornL.addColorStop(0, 'rgba(255,214,130,0)');
    ornL.addColorStop(1, 'rgba(255,214,130,0.55)');
    ctx.strokeStyle = ornL; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(24, tv.subY); ctx.lineTo(62, tv.subY); ctx.stroke();
    const ornR = ctx.createLinearGradient(313, 0, 351, 0);
    ornR.addColorStop(0, 'rgba(255,214,130,0.55)');
    ornR.addColorStop(1, 'rgba(255,214,130,0)');
    ctx.strokeStyle = ornR;
    ctx.beginPath(); ctx.moveTo(313, tv.subY); ctx.lineTo(351, tv.subY); ctx.stroke();
    ctx.fillStyle = 'rgba(255,224,160,0.75)';
    sparkle(ctx, 62, tv.subY, 2.4, 0.55);
    sparkle(ctx, 313, tv.subY, 2.4, 0.55);
    sparkle(ctx, 45, tv.subY, 1.6, 0.35);
    sparkle(ctx, 330, tv.subY, 1.6, 0.35);
    ctx.restore();

    // 主按钮：继续 / 开始 / 全部通关后的重温
    const nextLv = g.nextLevelId || 1;
    const hasProgress = g.hasProgress;
    const allCleared = clearedCount >= LEVELS.length;
    const ctaLabel = allCleared ? '重温 · 群岛之心' : (hasProgress ? '继续 · 第 ' + nextLv + ' 关' : '开始点亮');
    drawButton(tv.cta, ctaLabel, null, { primary: true, size: 19, pulse: t * 2.6 });

    // 每日一光入口
    let dLabel;
    if (g.dailyClearedToday) dLabel = '今日已点亮 · 连续 ' + (g.dailyStreakAlive || 1) + ' 天';
    else dLabel = '每日一光 · ' + g.daily.label;
    drawButton(tv.daily, dLabel, null, {
      size: 13,
      fill: g.dailyClearedToday ? 'rgba(140,230,190,0.10)' : 'rgba(255,214,130,0.10)',
      stroke: g.dailyClearedToday ? 'rgba(150,235,200,0.42)' : 'rgba(255,214,130,0.42)',
      color: g.dailyClearedToday ? '#A9EFD3' : '#FFE5AE'
    });
    if (!g.dailyClearedToday) {
      ctx.beginPath();
      ctx.arc(tv.daily.x + 24, tv.daily.y + tv.daily.h / 2, 3.2, 0, 6.2832);
      ctx.fillStyle = '#FFD98A';
      ctx.fill();
    }
    drawDailyDots(tv.daily, g);

    drawButton(tv.select, '选关', 'grid', { size: 13 });
    drawButton(tv.rules, '玩法', null, { size: 10.8 });
    drawButton(tv.achv, '徽章 ' + (g.achvCount || 0) + '/' + ACHV.TOTAL, null, {
      size: 10.8,
      fill: g.achvCount ? 'rgba(255,214,130,0.08)' : 'rgba(140,180,255,0.06)',
      stroke: g.achvCount ? 'rgba(255,214,130,0.32)' : 'rgba(160,200,255,0.2)',
      color: g.achvCount ? '#FFE5AE' : '#AFC2E2'
    });
    const chDone = g.challengeCount || 0;
    drawButton(tv.challenge, '星辉 ' + chDone + '/12', null, {
      size: 10.8,
      fill: chDone ? 'rgba(233,201,135,0.10)' : 'rgba(140,180,255,0.06)',
      stroke: chDone ? 'rgba(233,201,135,0.38)' : 'rgba(160,200,255,0.2)',
      color: chDone ? '#FFE0A0' : '#AFC2E2'
    });
    const wLabel = g.weekly.cleared ? '周试炼 ' + g.weekly.stars + '★' : '周试炼';
    drawButton(tv.weekly, wLabel, null, {
      size: 10.8,
      fill: g.weekly.cleared ? 'rgba(140,230,190,0.10)' : 'rgba(140,180,255,0.06)',
      stroke: g.weekly.cleared ? 'rgba(150,235,200,0.42)' : 'rgba(160,200,255,0.2)',
      color: g.weekly.cleared ? '#A9EFD3' : '#AFC2E2'
    });
    const tideDone = typeof g.tideCount === 'number' ? g.tideCount : 0;
    drawButton(tv.tide, '月潮 ' + tideDone + '/' + TIDE.levels.length, null, {
      size: 10.8,
      fill: tideDone ? 'rgba(190,170,255,0.14)' : 'rgba(150,160,255,0.07)',
      stroke: tideDone ? 'rgba(200,184,255,0.5)' : 'rgba(170,180,255,0.24)',
      color: tideDone ? '#E2D9FF' : '#B9C4EA'
    });

    // 进度摘要（进度统计在页面开头已完成，避免重复遍历）
    txt('已通关 ' + clearedCount + '/' + LEVELS.length + ' 关 · 最佳 ' + bestStars + '/' + maxStars + ' 星', 187.5, tv.summaryY, { size: tv.summarySize, color: C.sub, align: 'center' });

    // 细进度条：按 Y/90 填充，0 星时保留空槽
    const barX = 187.5 - tv.barW / 2;
    const barR = tv.barH / 2;
    rr(ctx, barX, tv.barY, tv.barW, tv.barH, barR);
    ctx.fillStyle = 'rgba(140,180,255,0.12)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(160,200,255,0.22)';
    ctx.lineWidth = 1;
    ctx.stroke();
    if (bestStars > 0) {
      const fillW = Math.max(tv.barH, (tv.barW * bestStars) / maxStars);
      rr(ctx, barX, tv.barY, fillW, tv.barH, barR);
      const bg = ctx.createLinearGradient(barX, 0, barX + tv.barW, 0);
      bg.addColorStop(0, '#FFE9B8');
      bg.addColorStop(1, '#F0AE48');
      ctx.fillStyle = bg;
      ctx.fill();
    }

    txt(LEVELS.length + ' 关 · ' + (LEVELS.length * 3) + ' 星 · 月潮 14 道 · 每日一光 · 每周试炼', 187.5, tv.footY, { size: 11.2, color: C.dim, align: 'center' });

    drawSoundRound(view.soundBtn, g.audioMuted, t);
    drawButton(view.settingsBtn, '设', null, { size: 12, fill: 'rgba(140,180,255,0.08)', stroke: 'rgba(160,200,255,0.22)', color: C.sub });
    drawButton(tv.notes, '记', null, { size: 12, fill: 'rgba(190,176,255,0.10)', stroke: 'rgba(200,184,255,0.34)', color: '#E2D9FF' });
    {
      const nn = g.noteCount || 1;
      ctx.beginPath();
      ctx.arc(tv.notes.x + tv.notes.w - 3, tv.notes.y + 3, 7, 0, 6.2832);
      ctx.fillStyle = '#6D5BD0';
      ctx.fill();
      ctx.strokeStyle = 'rgba(230,222,255,0.8)';
      ctx.lineWidth = 1;
      ctx.stroke();
      txt(String(nn), tv.notes.x + tv.notes.w - 3, tv.notes.y + 3.5, { size: 7.5, weight: 700, color: '#FFF6E4', align: 'center' });
    }
  }

  // ================= 结局页 =================
  function drawFinale(g, now, t) {
    const fv = view.finale;
    drawBackground(t, 6);
    drawIsland(187.5, fv.artBaseY, t, 1);
    drawChapterChain(g, fv.artBaseY + 42, t);

    // 标题
    ctx.save();
    ctx.font = '700 50px ' + FONT_SERIF;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const tg = ctx.createLinearGradient(0, fv.titleY - 30, 0, fv.titleY + 30);
    tg.addColorStop(0, '#FFF7E2');
    tg.addColorStop(1, '#F2B755');
    ctx.fillStyle = tg;
    ctx.shadowColor = 'rgba(255,186,86,0.5)';
    ctx.shadowBlur = 20;
    ctx.fillText('群岛重明', 187.5, fv.titleY);
    ctx.restore();
    txt('六十座小岛的光，都回来了', 187.5, fv.subY, { size: 14, color: '#A9BEE0', align: 'center' });

    // 统计
    let totalStars = 0;
    let totalMoves = 0;
    for (let i = 0; i < g.progressList.length; i++) {
      const rec = g.progressList[i];
      if (rec) {
        totalStars += rec.stars || 0;
        totalMoves += rec.moves || 0;
      }
    }
    // 星星行
    txt('★ ' + totalStars + ' / ' + LEVELS.length * 3 + ' 星', 187.5, fv.statsY, { size: 21, weight: 700, color: '#FFE4A8', align: 'center' });
    txt('总共旋转了 ' + totalMoves + ' 次镜子', 187.5, fv.stats2Y, { size: 13, color: C.sub, align: 'center' });

    drawButton(fv.again, '再玩一次', null, { primary: true, size: 18, pulse: t * 2.6 });
    drawButton(fv.select, '选关', 'grid', { size: 13.5 });
    txt('感谢游玩 · 折光小岛', 187.5, fv.footY, { size: 11.5, color: C.dim, align: 'center' });
    drawSoundRound(view.soundBtn, g.audioMuted, t);
    drawButton(view.settingsBtn, '设', null, { size: 12, fill: 'rgba(140,180,255,0.08)', stroke: 'rgba(160,200,255,0.22)', color: C.sub });

    // 漂浮星屑
    for (let i = 0; i < 12; i++) {
      const px = ((i * 73 + t * (8 + (i % 4) * 3)) % 420) - 20;
      const py = ((i * 97 + t * (14 + (i % 3) * 5)) % (view.H + 30)) - 15;
      sparkle(ctx, px, py, 2.4 + (i % 3), 0.18 + 0.2 * Math.sin(t * 2 + i));
    }
  }

  // ================= 过关面板 =================
  function drawClearOverlay(g, now, t) {
    const cv = view.clear;
    const info = g.clearInfo;
    if (!info) return;
    const p = clamp((now - g.overlayAt) / 230, 0, 1);
    const pe = easeOutCubic(p);
    drawDim(pe, 0.62);

    ctx.save();
    ctx.translate(187.5, cv.y + cv.h / 2);
    const sc = 0.92 + 0.08 * pe;
    ctx.scale(sc, sc);
    ctx.globalAlpha = pe;
    ctx.translate(-187.5, -(cv.y + cv.h / 2));

    // 面板（4.4 玻璃面板）
    drawPanel(cv.x, cv.y, cv.w, cv.h, 24, { accent: '255,214,130' });

    // 标题
    ctx.font = '700 30px ' + FONT_SERIF;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFE4A8';
    const clearTitle = info.isLast ? '群岛重明！' : (info.tide ? '月潮点亮！' : (info.challenge ? '星辉点亮！' : (info.chapterDone ? '章节通关！' : (info.daily ? '今日点亮！' : (info.weekly ? '试炼完成！' : '点亮！')))));
    ctx.fillText(clearTitle, 187.5, cv.titleY);

    // 三颗星依次弹出
    for (let i = 0; i < 3; i++) {
      const st = (now - g.overlayAt) / 1000 - 0.18 - i * 0.13;
      const sp = clamp(st / 0.3, 0, 1);
      if (sp <= 0) continue;
      const scale = easeOutBack(sp);
      const sx = cv.starX[i];
      const sy = cv.starsY;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.scale(scale, scale);
      starPath(ctx, 0, 0, 17);
      if (i < info.stars) {
        const sg = ctx.createLinearGradient(0, -17, 0, 17);
        sg.addColorStop(0, '#FFEFBF');
        sg.addColorStop(1, '#F2AE45');
        ctx.fillStyle = sg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,246,220,0.8)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,220,150,0.28)';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      ctx.restore();
    }

    // 文案
    let msg;
    if (info.weekly) {
      msg = info.hintUsed
        ? '连续试炼 ' + info.streak + ' 周 · 用了提示 · 共 ' + info.moves + ' 步（目标 ' + info.par + ' 步）'
        : '连续试炼 ' + info.streak + ' 周 · 用了 ' + info.moves + ' 步（目标 ' + info.par + ' 步）';
    } else if (info.daily) {
      msg = '连续点亮 ' + info.streak + ' 天 · 用了 ' + info.moves + ' 步';
    } else if (info.hintUsed) {
      msg = '用了提示 · 共 ' + info.moves + ' 步（最优 ' + info.par + ' 步）';
    } else {
      msg = '用了 ' + info.moves + ' 步 · 最优 ' + info.par + ' 步';
      if (info.stars === 3) msg = info.moves === info.par ? '最优解！' + info.moves + ' 步点亮' : '完美！用了 ' + info.moves + ' 步点亮';
    }
    txt(msg, 187.5, cv.msgY, { size: info.weekly ? 12.5 : 14, color: '#C6D8F6', align: 'center' });
    if (info.newBest) {
      txt(info.weekly ? '本周新纪录' : '新纪录', 187.5, cv.bestY, { size: 11.5, color: '#8FE7C8', align: 'center' });
    } else if (info.chapterDone) {
      txt('第 ' + info.chapterNo + ' 章 · ' + info.chapterName + '全关点亮', 187.5, cv.bestY, { size: 11.5, color: '#8FE7C8', align: 'center' });
    }

    // 按钮
    const btnLabel = info.weekly ? '查看战报 ›' : (info.daily ? '回到首页' : (info.tide ? (info.tideLast ? '完成月潮 · 返回' : '下一道月潮  ›') : (info.challenge ? (info.challengeLast ? '完成试炼 · 返回' : '下一试炼  ›') : (info.isLast ? '查看结局' : ((info.chapterDone && info.chapterNo < (LEVELS.CHAPTERS || []).length) ? '查看章节尾声  ›' : '下一关  ›')))));
    drawButton(cv.btn, btnLabel, null, { primary: true, size: 17.5 });
    ctx.restore();
  }

  // ================= 选关面板 =================
  function drawSelectOverlay(g, now, t) {
    const sv = view.select;
    const p = clamp((now - g.selectAt) / 180, 0, 1);
    const pe = easeOutCubic(p);
    drawDim(pe, 0.66);

    ctx.save();
    ctx.globalAlpha = pe;
    drawPanel(sv.x, sv.y, sv.w, sv.h, 24, { accent: '150,200,255' });

    txt('选择关卡', 187.5, sv.titleY, { size: 20, weight: 700, color: C.ink, align: 'center' });

    const CHAPTERS = LEVELS.CHAPTERS || [];
    const page = clamp(g.selectPage || 0, 0, Math.max(0, sv.pages.length - 1));
    const pageData = sv.pages[page] || { chapters: [], btns: [] };
    const hasPrev = page > 0;
    const hasNext = page < sv.pages.length - 1;
    drawButton(sv.prev, '‹', null, {
      size: 16,
      color: hasPrev ? '#CFE0FF' : '#465A7C',
      fill: hasPrev ? 'rgba(140,180,255,0.10)' : 'rgba(140,180,255,0.03)',
      stroke: hasPrev ? 'rgba(160,200,255,0.3)' : 'rgba(160,200,255,0.1)'
    });
    drawButton(sv.next, '›', null, {
      size: 16,
      color: hasNext ? '#CFE0FF' : '#465A7C',
      fill: hasNext ? 'rgba(140,180,255,0.10)' : 'rgba(140,180,255,0.03)',
      stroke: hasNext ? 'rgba(160,200,255,0.3)' : 'rgba(160,200,255,0.1)'
    });
    txt((page + 1) + ' / ' + sv.pages.length + ' 页', 187.5, sv.pageLabelY, { size: 10, color: C.dim, align: 'center' });

    for (let c = 0; c < pageData.chapters.length; c++) {
      const se = pageData.chapters[c];
      txt(se.name, se.x, se.y, { size: 11.5, weight: 600, color: se.color });
      let earned = 0;
      for (let i = se.from - 1; i < se.to; i++) {
        const rec = g.progressList[i];
        if (rec) earned += rec.stars || 0;
      }
      txt('★ ' + earned + ' / ' + (se.to - se.from + 1) * 3, se.right, se.y, { size: 10.5, color: C.dim, align: 'right' });
    }

    for (let bi = 0; bi < pageData.btns.length; bi++) {
      const b = pageData.btns[bi];
      const i = b.levelIndex != null ? b.levelIndex : bi;
      const lv = LEVELS[i];
      if (!lv) continue;
      const rec = g.progressList[i];
      const cur = g.scene === 'play' && g.mode !== 'daily' && g.levelIndex === i;
      const chColor = (CHAPTERS[b.chapter] && CHAPTERS[b.chapter].color) || '#CFE0FF';
      drawGlassCard(b.x, b.y, b.w, b.h, 12, {
        tint: cur || rec ? '255,214,130' : '150,190,255',
        alpha: cur ? 1.25 : (rec ? 0.9 : 0.86),
        borderA: cur ? 0.52 : (rec ? 0.34 : 0.20)
      });
      txt(String(lv.id), b.x + b.w / 2, b.y + 15, { size: 16, weight: 700, color: rec ? '#FFE4A8' : chColor, align: 'center' });
      // 三颗小星
      const earned = rec ? rec.stars || 0 : 0;
      for (let k = 0; k < 3; k++) {
        const sx = b.x + b.w / 2 + (k - 1) * 10.6;
        const sy = b.y + 30.5;
        starPath(ctx, sx, sy, 4.2);
        if (k < earned) {
          ctx.fillStyle = '#F6BD5E';
          ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.05)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(160,200,255,0.22)';
          ctx.lineWidth = 0.8;
          ctx.stroke();
        }
      }
    }

    drawButton(sv.home, '首页', null, { size: 13 });
    drawButton(sv.close, '返回', null, { size: 13 });
    ctx.restore();
  }

  // ================= 徽章面板 =================
  function drawMedalBadge(cx, cy, r, glyph, unlocked) {
    ctx.save();
    if (unlocked) {
      const mg = ctx.createLinearGradient(cx, cy - r, cx, cy + r);
      mg.addColorStop(0, '#FFEFBF');
      mg.addColorStop(1, '#EEA93F');
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 6.2832);
      ctx.fillStyle = mg;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,250,230,0.85)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r - 3.2, 0, 6.2832);
      ctx.strokeStyle = 'rgba(90,58,10,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.fillStyle = '#3A2404';
      ctx.font = '700 ' + Math.round(r * 0.95) + 'px ' + FONT_SERIF;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(glyph, cx, cy + 0.6);
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 6.2832);
      ctx.fillStyle = 'rgba(140,180,255,0.06)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,200,255,0.22)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 2]);
      ctx.stroke();
      ctx.setLineDash([]);
      // 小锁
      ctx.strokeStyle = 'rgba(160,190,235,0.5)';
      ctx.fillStyle = 'rgba(160,190,235,0.55)';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(cx, cy - 2.2, 2.6, Math.PI, 0);
      ctx.stroke();
      rr(ctx, cx - 4.2, cy - 2.0, 8.4, 6.6, 1.6);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawAchvOverlay(g, now, t) {
    const av = view.achv;
    const p = clamp((now - g.overlayAt) / 180, 0, 1);
    const pe = easeOutCubic(p);
    drawDim(pe, 0.66);

    ctx.save();
    ctx.globalAlpha = pe;
    drawPanel(av.x, av.y, av.w, av.h, 24, { accent: '255,214,130' });

    txt('本地成就墙', 187.5, av.titleY, { size: 20, weight: 700, color: '#FFE4A8', align: 'center' });
    txt('已点亮 ' + (g.achvCount || 0) + ' / ' + ACHV.TOTAL + ' 枚 · 每一枚都是岛屿重新亮起的证明', 187.5, av.subY, { size: 9.8, color: C.sub, align: 'center' });

    let totalStars = 0, clearedN = 0;
    for (let i = 0; i < g.progressList.length; i++) {
      const rec = g.progressList[i];
      if (rec) { totalStars += rec.stars || 0; if (rec.stars >= 1) clearedN++; }
    }
    const chDone = g.challengeCount || 0;
    txt('主线 ' + totalStars + '/' + (LEVELS.length * 3) + ' 星 · 通关 ' + clearedN + '/' + LEVELS.length + ' · 连续 ' + (g.dailyStreak || 0) + ' 天 · 星辉 ' + chDone + '/12', 187.5, av.statsY, { size: 9, color: '#9DB5DB', align: 'center' });

    const items = ACHV.summary(g.progress);
    for (let i = 0; i < av.cards.length && i < items.length; i++) {
      const card = av.cards[i];
      const a = items[i];
      drawGlassCard(card.x, card.y, card.w, card.h, 11, {
        tint: a.unlocked ? '255,214,130' : '150,190,255',
        alpha: a.unlocked ? 0.95 : 0.55,
        borderA: a.unlocked ? 0.42 : 0.16
      });
      const mx = card.x + card.w / 2;
      drawMedalBadge(mx, card.y + 23, 13.5, a.glyph, a.unlocked, t);
      txt(a.name, mx, card.y + 45, { size: 9.6, weight: 700, color: a.unlocked ? '#FFE4A8' : '#8298BD', align: 'center', maxWidth: card.w - 6 });
      txt(a.desc, mx, card.y + 58, { size: 6.9, color: a.unlocked ? '#BBD0F0' : '#63789C', align: 'center', maxWidth: card.w - 7 });
      if (a.unlocked) {
        const dateStr = formatUnlockDate(a.at);
        txt(dateStr ? ('解锁 ' + dateStr) : '已解锁', mx, card.y + 69, { size: 6.6, color: '#D8B36E', align: 'center', maxWidth: card.w - 6 });
      } else {
        txt('未解锁', mx, card.y + 69, { size: 6.6, color: '#53688D', align: 'center' });
      }
    }

    if (g.posterToastAt) {
      const age = now - g.posterToastAt;
      if (age >= 0 && age < 2600) {
        const alpha = Math.min(1, age / 160) * Math.min(1, (2600 - age) / 400);
        ctx.save();
        ctx.globalAlpha = pe * clamp(alpha, 0, 1);
        txt(g.posterToastOk ? '成就海报已保存 · 去分享给朋友吧' : '海报已生成 · 可截屏分享', 187.5, av.share.y - 11, {
          size: 10.5, color: g.posterToastOk ? '#8FE7C8' : '#E9C27F', align: 'center'
        });
        ctx.restore();
      }
    }

    drawButton(av.share, '保存成就海报', null, { primary: true, size: 14 });
    drawButton(av.close, '关闭', null, { size: 12.5 });
    ctx.restore();
  }

  // ================= 玩法说明面板 =================
  function drawRulesOverlay(g, now, t) {
    const rv = view.rules;
    const p = clamp((now - g.overlayAt) / 180, 0, 1);
    const pe = easeOutCubic(p);
    drawDim(pe, 0.66);

    ctx.save();
    ctx.globalAlpha = pe;
    drawPanel(rv.x, rv.y, rv.w, rv.h, 24, { accent: '150,200,255' });

    txt('玩法说明', 187.5, rv.titleY, { size: 20, weight: 700, color: C.ink, align: 'center' });
    txt('目标：让每一枚光晶都亮起来', 187.5, rv.subY, { size: 11.5, color: C.sub, align: 'center' });

    const rows = [
      { glyph: '→', color: '#FFE4A8', text: '光束向右出发，点亮全部光晶即过关' },
      { glyph: '/', color: '#9FE9FF', text: '点镜子 / 或 \\，光束转向 90°' },
      { glyph: '◈', color: '#CDBFFF', text: '棱镜把一束光分成两束垂直光' },
      { glyph: '⇄', color: '#D4C2FF', text: '共鸣镜成对：点一面，两面一起转' },
      { glyph: '门', color: '#8FE9E2', text: '星门 P↔Q / U↔V：进一扇，从另一扇同向出' },
      { glyph: '谱', color: '#FFA7BC', text: '红/绿/蓝光只亮同色光晶；异色会被挡住' },
      { glyph: '★', color: '#FFD98A', text: '步数 ≤ 目标得 3 星；用提示最高 2 星' },
      { glyph: '日', color: '#A9EFD3', text: '每日一光日更；每周试炼周一换星门三色综合题' }
    ];
    for (let i = 0; i < rows.length && i < rv.rows.length; i++) {
      const row = rows[i];
      const ry = rv.rows[i];
      ctx.beginPath();
      ctx.arc(rv.x + 38, ry, 13.5, 0, 6.2832);
      ctx.fillStyle = 'rgba(140,180,255,0.08)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,200,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      txt(row.glyph, rv.x + 38, ry + 0.5, { size: 12, weight: 700, color: row.color, align: 'center' });
      txt(row.text, rv.x + 60, ry + 0.5, { size: 10.6, color: '#C6D8F6' });
    }

    txt('电脑端：方向键/WASD 移动光标 · 空格/回车翻镜 · H 提示 · U 撤销 · P 设置', 187.5, rv.y + rv.h - 62, { size: 8.6, color: '#8FA8D0', align: 'center' });
    drawButton(rv.close, '知道了', null, { size: 13 });
    ctx.restore();
  }

  // ================= 新机关解锁卡（第 31 关星门 / 第 41 关三色光谱）=================
  function drawMechanicArt(kind, cx, cy, t) {
    ctx.save();
    if (kind === 'portal') {
      const lx = cx - 38;
      const rx = cx + 38;
      // 入射 / 出射光束
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.lineCap = 'round';
      const beamG = ctx.createLinearGradient(cx - 112, 0, lx, 0);
      beamG.addColorStop(0, 'rgba(255,204,120,0)');
      beamG.addColorStop(1, 'rgba(255,214,130,0.75)');
      ctx.strokeStyle = beamG;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(cx - 112, cy);
      ctx.lineTo(lx - 16, cy);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,246,220,0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(cx - 108, cy);
      ctx.lineTo(lx - 16, cy);
      ctx.stroke();
      const outG = ctx.createLinearGradient(rx, 0, cx + 112, 0);
      outG.addColorStop(0, 'rgba(143,243,230,0.8)');
      outG.addColorStop(1, 'rgba(143,243,230,0)');
      ctx.strokeStyle = outG;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.moveTo(rx + 16, cy);
      ctx.lineTo(cx + 112, cy);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(240,255,252,0.9)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(rx + 16, cy);
      ctx.lineTo(cx + 108, cy);
      ctx.stroke();
      // 流动光点
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.45 + i / 3) % 1;
        const px = cx - 106 + p * (lx - 14 - (cx - 106));
        ctx.fillStyle = 'rgba(255,244,214,0.95)';
        ctx.beginPath();
        ctx.arc(px, cy, 2.2, 0, 6.2832);
        ctx.fill();
        const px2 = rx + 16 + ((t * 0.45 + i / 3 + 0.2) % 1) * 90;
        ctx.fillStyle = 'rgba(190,255,246,0.9)';
        ctx.beginPath();
        ctx.arc(px2, cy, 2.2, 0, 6.2832);
        ctx.fill();
      }
      ctx.restore();
      drawPortal(lx, cy, 40, t, 0, 'P', 0);
      drawPortal(rx, cy, 40, t, 0, 'Q', 1);
      txt('进', lx, cy + 27, { size: 8.5, color: '#8FE9E2', align: 'center' });
      txt('出', rx, cy + 27, { size: 8.5, color: '#8FE9E2', align: 'center' });
    } else {
      // 三色光谱示意：红→1 / 绿→2 / 蓝→3
      const cols = ['red', 'green', 'blue'];
      const xs = [cx - 62, cx, cx + 62];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 3; i++) {
        const pal = PAL[cols[i]];
        const px = xs[i];
        const lg = ctx.createLinearGradient(px, cy - 24, px, cy + 28);
        lg.addColorStop(0, 'rgba(' + pal.rgb + ',0.85)');
        lg.addColorStop(1, 'rgba(' + pal.rgb + ',0.18)');
        ctx.strokeStyle = lg;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(px, cy - 17);
        ctx.lineTo(px, cy + 22);
        ctx.stroke();
        ctx.strokeStyle = 'rgba(255,255,255,0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(px, cy - 17);
        ctx.lineTo(px, cy + 22);
        ctx.stroke();
        const p = (t * 0.5 + i * 0.28) % 1;
        ctx.fillStyle = pal.core;
        ctx.beginPath();
        ctx.arc(px, cy - 16 + p * 36, 2.1, 0, 6.2832);
        ctx.fill();
      }
      ctx.restore();
      for (let i = 0; i < 3; i++) {
        const pal = PAL[cols[i]];
        const px = xs[i];
        // 光源小灯
        const sg = ctx.createRadialGradient(px, cy - 24, 0, px, cy - 24, 18);
        sg.addColorStop(0, 'rgba(' + pal.glow + ',0.5)');
        sg.addColorStop(1, 'rgba(' + pal.glow + ',0)');
        ctx.fillStyle = sg;
        ctx.fillRect(px - 20, cy - 44, 40, 40);
        ctx.beginPath();
        ctx.arc(px, cy - 24, 7.5, 0, 6.2832);
        ctx.fillStyle = pal.mid;
        ctx.fill();
        ctx.strokeStyle = pal.core;
        ctx.lineWidth = 1;
        ctx.stroke();
        txt(['r', 'g', 'b'][i], px, cy - 23.5, { size: 8.5, weight: 700, color: '#20140A', align: 'center' });
        // 同色光晶
        ctx.save();
        ctx.translate(px, cy + 28);
        ctx.beginPath();
        ctx.moveTo(0, -9.5);
        ctx.lineTo(7, -2.5);
        ctx.lineTo(4.2, 6);
        ctx.lineTo(0, 8.6);
        ctx.lineTo(-4.2, 6);
        ctx.lineTo(-7, -2.5);
        ctx.closePath();
        ctx.fillStyle = pal.mid;
        ctx.fill();
        ctx.strokeStyle = pal.core;
        ctx.lineWidth = 1.1;
        ctx.stroke();
        ctx.restore();
        txt(['1', '2', '3'][i], px, cy + 28.5, { size: 8, weight: 700, color: '#1A1206', align: 'center' });
      }
    }
    ctx.restore();
  }

  function drawMechanicOverlay(g, now, t) {
    const mv = view.mechanic;
    const info = g.mechanic;
    if (!info) return;
    const p = clamp((now - g.overlayAt) / 200, 0, 1);
    const pe = easeOutCubic(p);
    drawDim(pe, 0.74);

    ctx.save();
    ctx.translate(187.5, mv.y + mv.h / 2);
    const sc = 0.94 + 0.06 * pe;
    ctx.scale(sc, sc);
    ctx.globalAlpha = pe;
    ctx.translate(-187.5, -(mv.y + mv.h / 2));

    drawPanel(mv.x, mv.y, mv.w, mv.h, 24, { accent: info.kind === 'portal' ? '143,233,226' : '255,167,188' });

    txt(info.kind === 'portal' ? '新机关 · 星门' : '新机制 · 三色光谱', 187.5, mv.titleY, { size: 23, weight: 700, color: info.kind === 'portal' ? '#9FF3EA' : '#FFC2D0', align: 'center', serif: true });
    txt(info.sub || '', 187.5, mv.subY, { size: 11.5, color: C.sub, align: 'center' });

    drawMechanicArt(info.kind, 187.5, mv.artY, t);

    txt(info.line1 || '', 187.5, mv.line1Y, { size: 12.5, weight: 600, color: '#E6F0FF', align: 'center' });
    txt(info.line2 || '', 187.5, mv.line2Y, { size: 11.5, color: '#BFD3F2', align: 'center' });
    txt(info.line3 || '', 187.5, mv.line3Y, { size: 11.5, color: '#9FB6DA', align: 'center' });

    drawButton(mv.btn, '知道了，开始探索', null, { primary: true, size: 16, pulse: t * 2.6 });
    ctx.restore();
  }

  // ================= 每周试炼面板 =================
  function drawWeeklyOverlay(g, now, t) {
    const wv = view.weekly;
    const p = clamp((now - g.overlayAt) / 180, 0, 1);
    const pe = easeOutCubic(p);
    drawDim(pe, 0.66);

    ctx.save();
    ctx.globalAlpha = pe;
    drawPanel(wv.x, wv.y, wv.w, wv.h, 24, { accent: '255,214,130' });

    txt('每周试炼', 187.5, wv.titleY, { size: 20, weight: 700, color: C.ink, align: 'center' });
    txt(g.weekly.label + ' · 第 ' + g.weekly.issue + ' 期 · 星门/三色/共鸣镜综合', 187.5, wv.subY, { size: 11.5, color: C.sub, align: 'center' });

    // 本周专家题卡片
    const cd = wv.card;
    drawGlassCard(cd.x, cd.y, cd.w, cd.h, 16, { tint: '255,214,130', alpha: 0.66, borderA: 0.42 });
    txt('「' + (g.weekly.level ? g.weekly.level.name : '') + '」', 187.5, wv.nameY, { size: 25, weight: 700, color: '#FFE4A8', align: 'center', serif: true });
    txt(g.weekly.level ? g.weekly.level.hint : '', 187.5, wv.hintY, { size: 11.5, color: '#A9BEE0', align: 'center' });
    txt('目标：' + (g.weekly.parsed ? g.weekly.parsed.par : 0) + ' 步内点亮全部光晶', 187.5, wv.rule1Y, { size: 12, color: '#C6D8F6', align: 'center' });
    txt('综合专家题 · 唯一最优解 · 提示上限 2 星', 187.5, wv.rule2Y, { size: 11.5, color: '#9FE9D3', align: 'center' });

    if (g.weekly.cleared) {
      const st = '★★★'.slice(0, g.weekly.stars) + '☆☆☆'.slice(0, 3 - g.weekly.stars);
      txt('本周最佳：' + g.weekly.moves + ' 步 · ' + st, 187.5, wv.statsY, { size: 13, weight: 700, color: '#FFE4A8', align: 'center' });
    } else {
      txt('本周最佳：尚未挑战', 187.5, wv.statsY, { size: 13, color: '#C6D8F6', align: 'center' });
    }
    txt('连续试炼 ' + g.weekly.streak + ' 周 · 累计通关 ' + g.weekly.totalWeeks + ' 期', 187.5, wv.streakY, { size: 12, color: C.sub, align: 'center' });

    drawButton(wv.start, g.weekly.cleared ? '再次挑战本周试炼' : '开始本周试炼', null, { primary: true, size: 16.5, pulse: t * 2.6 });
    drawButton(wv.close, '返回', null, { size: 13 });
    ctx.restore();
  }

  // ================= 每周试炼战报 =================
  function drawReportOverlay(g, now, t) {
    const rv = view.report;
    const info = g.clearInfo;
    if (!info) return;
    const p = clamp((now - g.overlayAt) / 200, 0, 1);
    const pe = easeOutCubic(p);
    drawDim(pe, 0.72);

    ctx.save();
    ctx.translate(187.5, rv.y + rv.h / 2);
    const sc = 0.94 + 0.06 * pe;
    ctx.scale(sc, sc);
    ctx.globalAlpha = pe;
    ctx.translate(-187.5, -(rv.y + rv.h / 2));

    drawPanel(rv.x, rv.y, rv.w, rv.h, 24, { accent: '255,214,130' });

    txt('试炼战报', 187.5, rv.titleY, { size: 21, weight: 700, color: C.ink, align: 'center' });
    txt(info.weekLabel + ' · 第 ' + info.issue + ' 期', 187.5, rv.subY, { size: 11.5, color: C.sub, align: 'center' });

    // 战报卡片
    const cd = rv.card;
    drawGlassCard(cd.x, cd.y, cd.w, cd.h, 18, { tint: '255,214,130', alpha: 0.86, borderA: 0.42 });

    txt('折 光 小 岛', 187.5, rv.brandY, { size: 12, weight: 700, color: '#FFD98A', align: 'center' });
    txt('每周试炼 · 第 ' + info.issue + ' 期', 187.5, rv.issueY, { size: 12, color: C.sub, align: 'center' });
    txt('「' + info.levelName + '」', 187.5, rv.nameY, { size: 27, weight: 700, color: '#FFE4A8', align: 'center', serif: true });

    // 三颗星
    const starXs = [135, 187.5, 240];
    for (let i = 0; i < 3; i++) {
      const sx = starXs[i];
      const sy = rv.starsY;
      starPath(ctx, sx, sy, 14.5);
      if (i < info.stars) {
        const sg = ctx.createLinearGradient(0, sy - 15, 0, sy + 15);
        sg.addColorStop(0, '#FFEFBF');
        sg.addColorStop(1, '#F2AE45');
        ctx.fillStyle = sg;
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,246,220,0.8)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.04)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,220,150,0.28)';
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
    }

    txt(info.moves + ' 步点亮 · 目标 ' + info.par + ' 步', 187.5, rv.movesY, { size: 14.5, weight: 700, color: '#ECF3FF', align: 'center' });
    if (info.newBest) {
      txt('本周新纪录', 187.5, rv.bestY, { size: 12, weight: 700, color: '#8FE7C8', align: 'center' });
    } else {
      txt(info.hintUsed ? '已用提示 · 最高 2 星' : '本周最佳已记录', 187.5, rv.bestY, { size: 11.5, color: C.sub, align: 'center' });
    }
    txt('连续试炼 ' + info.streak + ' 周 · 累计通关 ' + info.totalWeeks + ' 期', 187.5, rv.streakY, { size: 12.5, color: '#C6D8F6', align: 'center' });

    let totalStars = 0;
    for (let i = 0; i < g.progressList.length; i++) {
      if (g.progressList[i]) totalStars += g.progressList[i].stars || 0;
    }
    txt('主线 ' + totalStars + '/' + (LEVELS.length * 3) + ' 星 · 徽章 ' + (g.achvCount || 0) + '/' + ACHV.TOTAL + ' · 每周一换新题', 187.5, rv.footY, { size: 11, color: C.sub, align: 'center' });

    if (g.shareToastAt) {
      const age = now - g.shareToastAt;
      if (age >= 0 && age < 2600) {
        const alpha = Math.min(1, age / 160) * Math.min(1, (2600 - age) / 400);
        ctx.save();
        ctx.globalAlpha = pe * clamp(alpha, 0, 1);
        const toastMsg = g.shareToastKind === 'image' ? (g.shareToastOk ? '战报图片已保存 · 去分享给朋友吧' : '战报图片已生成 · 可长按或截屏分享') : (g.shareToastOk ? '已复制战报文案 · 去分享给朋友吧' : '战报文案已生成 · 可截屏分享');
        txt(toastMsg, 187.5, rv.toastY, {
          size: 11.5,
          color: g.shareToastOk ? '#8FE7C8' : '#E9C27F',
          align: 'center'
        });
        ctx.restore();
      }
    }

    drawButton(rv.copy, '复制文案', null, { primary: true, size: 14.5 });
    drawButton(rv.image, g.shareImageBusy ? '生成中…' : '保存战报图', null, { size: 14.5, fill: 'rgba(140,230,190,0.10)', stroke: 'rgba(150,235,200,0.42)', color: '#A9EFD3' });
    drawButton(rv.done, '返回首页', null, { size: 13 });
    ctx.restore();
  }

  // ================= 徽章解锁提示 =================
  function drawAchvToast(g, now) {
    const toast = g.achvToast;
    if (!toast) return;
    const age = now - toast.at;
    const DUR = 3000;
    if (age < 0 || age > DUR) return;
    const alpha = Math.min(1, age / 220) * Math.min(1, (DUR - age) / 420);
    const names = toast.names || [];
    const text = names.length > 1 ? names[0] + ' 等 ' + names.length + ' 枚' : (names[0] || '');
    const label = '新徽章 · ' + text;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.font = '700 12.5px ' + FONT_SANS;
    const tw = ctx.measureText(label).width;
    const w = Math.min(view.W - 32, tw + 56);
    const h = 32;
    const x = (view.W - w) / 2;
    const slide = (1 - easeOutCubic(clamp(age / 260, 0, 1))) * -10;
    // 结局页标题更靠上：徽章提示条移到顶部标签位置，避免遮住副标题
    const y = (g.scene === 'finale' ? view.title.tagY - 16 : view.padTop + 112) + slide;
    ctx.shadowColor = 'rgba(0,0,0,0.45)';
    ctx.shadowBlur = 14;
    rr(ctx, x, y, w, h, 16);
    ctx.fillStyle = 'rgba(32,24,10,0.92)';
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,214,130,0.6)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + 18, y + h / 2, 8, 0, 6.2832);
    ctx.fillStyle = '#F4B657';
    ctx.fill();
    txt('章', x + 18, y + h / 2 + 0.5, { size: 9, weight: 700, color: '#3A2404', align: 'center', serif: true });
    txt(label, x + 32, y + h / 2 + 0.5, { size: 12.5, weight: 700, color: '#FFE4A8' });
    ctx.restore();
  }

  // ================= 星辉试炼面板 =================
  function drawChallengeOverlay(g, now, t) {
    const cv = view.challenge;
    const p = clamp((now - g.overlayAt) / 180, 0, 1);
    const pe = easeOutCubic(p);
    drawDim(pe, 0.68);
    ctx.save();
    ctx.globalAlpha = pe;
    ctx.translate(0, (1 - pe) * 12);
    drawPanel(cv.x, cv.y, cv.w, cv.h, 22, { accent: '233,201,135' });
    txt('星辉试炼', 187.5, cv.titleY, { size: 22, weight: 700, color: '#FFE6B0', align: 'center' });
    let doneN = 0, starsN = 0;
    for (let i = 0; i < 12; i++) {
      const rec = g.progress.challenge && g.progress.challenge.best ? g.progress.challenge.best[String(i)] : null;
      if (rec && rec.stars >= 1) { doneN++; starsN += rec.stars; }
    }
    txt('9×11 大棋盘 · 大师难度 · 已点亮 ' + doneN + '/12 · ' + starsN + '/36 星', 187.5, cv.subY, { size: 10.8, color: '#9DB5DB', align: 'center' });
    for (let i = 0; i < cv.cards.length; i++) {
      const cd = cv.cards[i];
      const lv = CHALLENGE.levels[i];
      const rec = g.progress.challenge && g.progress.challenge.best ? g.progress.challenge.best[String(i)] : null;
      const done = rec && rec.stars >= 1;
      drawGlassCard(cd.x, cd.y, cd.w, cd.h, 12, {
        tint: done ? '233,201,135' : '150,190,255',
        alpha: done ? 1.05 : 0.72,
        borderA: done ? 0.42 : 0.20
      });
      txt('S' + (i + 1), cd.x + cd.w / 2, cd.y + 20, { size: 14, weight: 700, color: done ? '#FFE6B0' : '#CFE0FF', align: 'center' });
      txt(lv.name.split(' · ')[0], cd.x + cd.w / 2, cd.y + 40, { size: 9.5, color: '#9DB5DB', align: 'center' });
      txt(lv.name.split(' · ')[1] || '', cd.x + cd.w / 2, cd.y + 54, { size: 9.5, color: '#7F97BE', align: 'center' });
      txt('目标 ' + lv.par + ' 步', cd.x + cd.w / 2, cd.y + 73, { size: 9, color: '#8FA8D0', align: 'center' });
      const st = done ? ('★★★'.slice(0, rec.stars) + '☆☆☆'.slice(0, 3 - rec.stars)) : '☆☆☆';
      txt(st, cd.x + cd.w / 2, cd.y + 90, { size: 10.5, color: done ? '#FFD98A' : '#5D7194', align: 'center' });
    }
    drawButton(cv.close, '关闭', null, { size: 13 });
    ctx.restore();
  }

  // ================= 月潮回廊面板 =================
  function drawTideOverlay(g, now, t) {
    const tv = view.tide;
    const p = clamp((now - (g.overlayAt || now)) / 180, 0, 1);
    const pe = easeOutCubic(p);
    drawDim(pe, 0.7);
    ctx.save();
    ctx.globalAlpha = pe;
    ctx.translate(0, (1 - pe) * 12);
    drawPanel(tv.x, tv.y, tv.w, tv.h, 22, { accent: '190,176,255' });

    // 标题两侧的月相小饰
    drawMoonPhase(tv.x + 42, tv.titleY, 6.2, 0, '#C9C2FF', 'rgba(22,28,60,0.92)');
    drawMoonPhase(tv.x + 56, tv.titleY, 4.2, 2, '#FFE4A8', 'rgba(170,160,240,0.3)');
    drawMoonPhase(tv.x + tv.w - 42, tv.titleY, 6.2, 2, '#FFE4A8', 'rgba(170,160,240,0.45)');
    drawMoonPhase(tv.x + tv.w - 56, tv.titleY, 4.2, 1, '#FFE4A8', 'rgba(22,28,60,0.92)');
    ctx.save();
    ctx.shadowColor = 'rgba(160,150,255,0.6)';
    ctx.shadowBlur = 16;
    txt('月潮回廊', 187.5, tv.titleY, { size: 22, weight: 700, color: '#EDE6FF', align: 'center', serif: true });
    ctx.restore();

    let doneN = 0, starsN = 0;
    for (let i = 0; i < TIDE.levels.length; i++) {
      const rec = g.progress.tide && g.progress.tide.best ? g.progress.tide.best[String(i)] : null;
      if (rec && rec.stars >= 1) { doneN++; starsN += rec.stars; }
    }
    txt('14 道月相试炼 · 月潮镜每步自动翻面 · 已点亮 ' + doneN + '/14 · ' + starsN + '/42 星', 187.5, tv.subY, { size: 10.2, color: '#A9B8E0', align: 'center' });

    // 卡片间淡月潮装饰线
    ctx.strokeStyle = 'rgba(190,176,255,0.16)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(tv.x + 18, tv.subY + 12);
    ctx.lineTo(tv.x + tv.w - 18, tv.subY + 12);
    ctx.stroke();

    for (let i = 0; i < tv.cards.length; i++) {
      const cd = tv.cards[i];
      const lv = TIDE.levels[i];
      const rec = g.progress.tide && g.progress.tide.best ? g.progress.tide.best[String(i)] : null;
      const done = rec && rec.stars >= 1;
      const cur = g.scene === 'play' && g.mode === 'tide' && g.tideIndex === i;
      drawGlassCard(cd.x, cd.y, cd.w, cd.h, 12, {
        tint: cur ? '255,224,160' : (done ? '190,176,255' : '140,170,235'),
        alpha: cur ? 1.22 : (done ? 0.98 : 0.72),
        borderA: cur ? 0.62 : (done ? 0.42 : 0.20)
      });
      // 序号徽章（圆底 + 两位数字）
      const bx2 = cd.x + 19, by2 = cd.y + cd.h / 2;
      ctx.beginPath();
      ctx.arc(bx2, by2, 11, 0, 6.2832);
      ctx.fillStyle = done ? 'rgba(190,176,255,0.22)' : (cur ? 'rgba(255,224,160,0.2)' : 'rgba(140,170,235,0.12)');
      ctx.fill();
      ctx.strokeStyle = cur ? 'rgba(255,224,160,0.7)' : (done ? 'rgba(200,188,255,0.6)' : 'rgba(150,180,235,0.3)');
      ctx.lineWidth = 1;
      ctx.stroke();
      txt((i + 1 < 10 ? '0' : '') + (i + 1), bx2, by2 + 0.5, { size: 9.5, weight: 700, color: cur ? '#FFE4A8' : (done ? '#E2D9FF' : '#B8C8EA'), align: 'center' });
      // 名称（过长的用短名）
      const shortName = lv.name.replace(' · ', '·');
      txt(shortName, cd.x + 35, cd.y + 15, { size: 10.4, weight: 600, color: cur ? '#FFE9B8' : (done ? '#E8E2FF' : '#D2DEF6') });
      // 星
      const earned = done ? rec.stars : 0;
      for (let k = 0; k < 3; k++) {
        const sx = cd.x + 38.5 + k * 9.5, sy = cd.y + 32.5;
        starPath(ctx, sx, sy, 3.5);
        if (k < earned) ctx.fillStyle = '#F6BD5E';
        else ctx.fillStyle = 'rgba(255,255,255,0.05)';
        ctx.fill();
        if (k >= earned) {
          ctx.strokeStyle = 'rgba(170,190,240,0.26)';
          ctx.lineWidth = 0.7;
          ctx.stroke();
        }
      }
      txt('目标 ' + lv.par + ' 步', cd.x + cd.w - 9, cd.y + 32.5, { size: 9, color: done ? '#C9C2FF' : '#8FA8D0', align: 'right' });
    }
    drawButton(tv.close, '关闭', null, { size: 13 });
    ctx.restore();
  }

  // ================= 5.0 世界叙事：章节尾声 / 灯塔手记 =================
  function chapterHasClearRender(g, ci) {
    const chp = (LEVELS.CHAPTERS || [])[ci];
    if (!chp || !g.progress || !g.progress.levels) return false;
    for (let id = chp.from; id <= chp.to; id++) {
      const rec = g.progress.levels[String(id)];
      if (rec && rec.stars >= 1) return true;
    }
    return false;
  }
  function noteUnlocked(g, i) {
    if (i === 0) return true;
    return chapterHasClearRender(g, i - 1);
  }
  function drawEpilogueOverlay(g, now, t) {
    const sv = view.story;
    if (!g.epilogue) return;
    const CHAPTERS = LEVELS.CHAPTERS || [];
    const ci = clamp(g.epilogue.chapter || 0, 0, Math.max(0, CHAPTERS.length - 1));
    const chp = CHAPTERS[ci] || { label: '尾声', name: '群岛', color: '#FFE4A8' };
    const ep = LORE.epilogues[ci] || LORE.epilogues[0];
    const p = clamp((now - (g.overlayAt || now)) / 240, 0, 1);
    const pe = easeOutCubic(p);
    drawDim(pe, 0.74);
    ctx.save();
    ctx.globalAlpha = pe;
    ctx.translate(0, (1 - pe) * 12);
    drawPanel(sv.x, sv.y, sv.w, sv.h, 24, { accentHex: chp.color });
    txt('尾声 · EPILOGUE · ' + (ci + 1) + ' / ' + CHAPTERS.length, 187.5, sv.tagY, { size: 10.5, weight: 600, color: '#9DB2D8', align: 'center' });
    txt(chp.label, 187.5, sv.titleY, { size: 25, weight: 700, color: '#FFE4A8', serif: true, align: 'center' });
    txt('「' + (chp.sub || chp.name) + '」', 187.5, sv.subY, { size: 12.5, color: chp.color, align: 'center' });
    // 月徽印章
    ctx.save();
    ctx.strokeStyle = hexA(chp.color, 0.42);
    ctx.lineWidth = 1;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(187.5, sv.sealY, 27, 0, 6.2832);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
    drawMoonPhase(187.5, sv.sealY, 17, 2, '#FFE4A8', 'rgba(40,48,86,0.9)');
    ctx.save();
    ctx.globalAlpha = 0.55;
    sparkle(ctx, 187.5 - 24, sv.sealY - 15, 4.2, 0.9);
    sparkle(ctx, 187.5 + 26, sv.sealY + 10, 3.2, 0.75);
    ctx.restore();
    // 引号与正文（两行）
    txt('“', sv.x + 44, sv.lineYs[0] - 10, { size: 30, color: hexA(chp.color, 0.36), serif: true });
    for (let i = 0; i < Math.min(2, ep.lines.length); i++) {
      txt(ep.lines[i], 187.5 - 8, sv.lineYs[i], { size: 11.6, color: i === 0 ? '#DCE8FB' : '#B8CAE8', align: 'center' });
    }
    drawButton(sv.btn, '继续旅程  ›', null, { size: 15 });
    drawButton(sv.close, '返回选关', null, { size: 12 });
    ctx.restore();
  }
  function drawNotesOverlay(g, now, t) {
    const nv = view.notes;
    const p = clamp((now - (g.overlayAt || now)) / 200, 0, 1);
    const pe = easeOutCubic(p);
    drawDim(pe, 0.72);
    ctx.save();
    ctx.globalAlpha = pe;
    ctx.translate(0, (1 - pe) * 12);
    drawPanel(nv.x, nv.y, nv.w, nv.h, 22, { accent: '190,176,255' });
    drawMoonPhase(nv.x + 34, nv.titleY, 6.2, 0, '#C9C2FF', 'rgba(22,28,60,0.92)');
    drawMoonPhase(nv.x + nv.w - 34, nv.titleY, 6.2, 2, '#FFE4A8', 'rgba(22,28,60,0.92)');
    ctx.save();
    ctx.shadowColor = 'rgba(160,150,255,0.55)';
    ctx.shadowBlur = 14;
    txt('灯塔手记', 187.5, nv.titleY, { size: 21, weight: 700, color: '#EDE6FF', align: 'center', serif: true });
    ctx.restore();
    let unlocked = 0;
    for (let i = 0; i < LORE.notes.length; i++) if (noteUnlocked(g, i)) unlocked++;
    txt('七页守灯札记 · 已解锁 ' + unlocked + '/' + LORE.notes.length, 187.5, nv.subY, { size: 10.2, color: '#A9B8E0', align: 'center' });
    const CHAPTERS = LEVELS.CHAPTERS || [];
    for (let i = 0; i < nv.cards.length && i < LORE.notes.length; i++) {
      const cd = nv.cards[i];
      const note = LORE.notes[i];
      const open = noteUnlocked(g, i);
      const col = note.chapter >= 0 && CHAPTERS[note.chapter] ? CHAPTERS[note.chapter].color : '#FFE4A8';
      drawGlassCard(cd.x, cd.y, cd.w, cd.h, 11, {
        tint: open ? '190,176,255' : '120,140,190',
        alpha: open ? 0.9 : 0.45,
        borderA: open ? 0.30 : 0.12
      });
      // 页码圆徽
      ctx.beginPath();
      ctx.arc(cd.x + 19, cd.y + 27, 10.5, 0, 6.2832);
      ctx.fillStyle = open ? hexA(col, 0.14) : 'rgba(130,150,200,0.08)';
      ctx.fill();
      ctx.strokeStyle = open ? hexA(col, 0.55) : 'rgba(140,160,210,0.2)';
      ctx.lineWidth = 1;
      ctx.stroke();
      txt((i + 1 < 10 ? '0' : '') + (i + 1), cd.x + 19, cd.y + 27.5, { size: 8.8, weight: 700, color: open ? col : '#7F92B8', align: 'center' });
      if (open) {
        txt(note.label, cd.x + 36, cd.y + 15.5, { size: 10.8, weight: 600, color: '#EFEAFF' });
        txt(note.lines[0], cd.x + 36, cd.y + 31, { size: 9.2, color: '#C6D5EE' });
        txt(note.lines[1], cd.x + 36, cd.y + 44.5, { size: 9.2, color: '#A9BCDD' });
      } else {
        txt(note.label, cd.x + 36, cd.y + 17, { size: 10.5, weight: 600, color: '#8FA1C6' });
        txt('尚未点亮本章灯火 · 解锁后翻开', cd.x + 36, cd.y + 35, { size: 9.3, color: '#7388B0' });
        // 小锁
        ctx.strokeStyle = 'rgba(150,168,215,0.5)';
        ctx.lineWidth = 1.3;
        rr(ctx, cd.x + cd.w - 26, cd.y + 20, 10, 8, 2); ctx.stroke();
        ctx.beginPath(); ctx.arc(cd.x + cd.w - 21, cd.y + 20, 3.4, Math.PI, 0); ctx.stroke();
      }
    }
    drawButton(nv.close, '关闭', null, { size: 13 });
    ctx.restore();
  }

  // ================= 设置面板 =================
  function drawSettingsOverlay(g, now, t) {
    const sv = view.settings;
    const st = g.settings || {};
    const p = clamp((now - (g.overlayAt || now)) / 180, 0, 1);
    const pe = easeOutCubic(p);
    drawDim(pe, 0.7);
    ctx.save();
    ctx.globalAlpha = pe;
    drawPanel(sv.x, sv.y, sv.w, sv.h, 24, { accent: '150,200,255' });

    txt('设置', 187.5, sv.titleY, { size: 21, weight: 700, color: '#FFE4A8', align: 'center' });
    txt('音量 · 触感 · 可访问性', 187.5, sv.subY, { size: 10.5, color: C.sub, align: 'center' });

    txt('全静音（音效与音乐）', sv.x + 24, sv.muteLabelY, { size: 12, color: '#D4E2FA' });
    drawButton(sv.mute, g.audioMuted ? '已静音' : '正常', null, {
      size: 11,
      fill: g.audioMuted ? 'rgba(255,167,188,0.14)' : 'rgba(140,230,190,0.12)',
      stroke: g.audioMuted ? 'rgba(255,167,188,0.5)' : 'rgba(140,230,190,0.45)',
      color: g.audioMuted ? '#FFB3C6' : '#A9EFD3'
    });

    function slider(label, value, track, colLabel, colFill, kind) {
      txt(label, sv.x + 24, label === '音效音量' ? sv.sfxLabelY : sv.musicLabelY, { size: 12, color: '#D4E2FA' });
      txt(Math.round(value * 100) + '%', sv.x + sv.w - 24, label === '音效音量' ? sv.sfxLabelY : sv.musicLabelY, { size: 12, weight: 700, color: colLabel, align: 'right' });
      rr(ctx, track.x, track.y, track.w, track.h, track.h / 2);
      ctx.fillStyle = 'rgba(140,180,255,0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(160,200,255,0.22)';
      ctx.lineWidth = 1;
      ctx.stroke();
      const fw = Math.max(track.h, track.w * clamp(value, 0, 1));
      rr(ctx, track.x, track.y, fw, track.h, track.h / 2);
      ctx.fillStyle = colFill;
      ctx.fill();
      const kx = track.x + track.w * clamp(value, 0, 1);
      ctx.beginPath();
      ctx.arc(clamp(kx, track.x + track.h / 2, track.x + track.w - track.h / 2), track.y + track.h / 2, track.h / 2 + 2.5, 0, 6.2832);
      ctx.fillStyle = '#F4F8FF';
      ctx.fill();
      ctx.strokeStyle = 'rgba(10,20,40,0.6)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }
    slider('音效音量', typeof st.sfx === 'number' ? st.sfx : 0.8, sv.sfxTrack, '#FFE4A8', '#F2B755', 'sfx');
    slider('音乐音量', typeof st.music === 'number' ? st.music : 0.55, sv.musicTrack, '#9FE9FF', '#5FB7E8', 'music');

    for (let i = 0; i < sv.toggles.length; i++) {
      const tg = sv.toggles[i];
      const on = tg.key === 'haptics' ? st.haptics !== false : !!st[tg.key];
      drawGlassCard(tg.x, tg.y, tg.w, tg.h, 12, {
        tint: on ? '140,230,190' : '150,190,255',
        alpha: on ? 0.9 : 0.5,
        borderA: on ? 0.42 : 0.18
      });
      txt(tg.label, tg.x + 12, tg.y + tg.h / 2 + 0.5, { size: 10.8, color: on ? '#DFF8EC' : '#9DB5DB' });
      txt(on ? '开' : '关', tg.x + tg.w - 12, tg.y + tg.h / 2 + 0.5, { size: 11, weight: 700, color: on ? '#8FE7C8' : '#6E83A8', align: 'right' });
    }

    txt('修改即时生效并自动保存 · 色弱增强会放大光源/光晶角标', 187.5, sv.y + sv.h - 65, { size: 8.8, color: '#7F97BE', align: 'center' });
    drawButton(sv.close, '完成', null, { size: 12.5 });
    ctx.restore();
  }

  // ================= 六章序章叙事卡 =================
  function drawStoryOverlay(g, now, t) {
    const sv = view.story;
    const info = g.story;
    if (!info) return;
    const CHAPTERS = LEVELS.CHAPTERS || [];
    const ci = clamp(info.chapter || 0, 0, Math.max(0, CHAPTERS.length - 1));
    const chp = CHAPTERS[ci];
    if (!chp) return;
    const p = clamp((now - (g.overlayAt || now)) / 240, 0, 1);
    const pe = easeOutCubic(p);
    drawDim(pe, 0.72);

    ctx.save();
    ctx.globalAlpha = pe;
    drawPanel(sv.x, sv.y, sv.w, sv.h, 24, { accentHex: chp.color });

    txt('序章 · PROLOGUE · ' + (ci + 1) + ' / ' + CHAPTERS.length, 187.5, sv.tagY, { size: 10.5, weight: 600, color: '#8FA8D0', align: 'center' });
    txt(chp.label, 187.5, sv.titleY, { size: 25, weight: 700, color: '#FFE4A8', serif: true, align: 'center' });
    txt('「' + (chp.sub || chp.name) + '」', 187.5, sv.subY, { size: 12.5, color: chp.color, align: 'center' });

    // 章印：发光圆环 + 章节字形
    ctx.save();
    const sy = sv.sealY;
    const sg = ctx.createRadialGradient(187.5, sy, 0, 187.5, sy, 52);
    sg.addColorStop(0, hexA(chp.color, 0.28));
    sg.addColorStop(1, hexA(chp.color, 0));
    ctx.fillStyle = sg;
    ctx.fillRect(187.5 - 54, sy - 54, 108, 108);
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.arc(187.5, sy, 25 + 1.5 * Math.sin(t * 2.4), 0, 6.2832);
    ctx.strokeStyle = hexA(chp.color, 0.55);
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();
    ctx.beginPath();
    ctx.arc(187.5, sy, 22, 0, 6.2832);
    ctx.fillStyle = 'rgba(12,24,46,0.9)';
    ctx.fill();
    ctx.strokeStyle = hexA(chp.color, 0.8);
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = chp.color;
    ctx.font = '700 22px ' + FONT_SERIF;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(chp.glyph || String(chp.id), 187.5, sy + 1);

    // 六岛节点：当前章高亮，已点亮章实心
    const gap = 32;
    const startX = 187.5 - ((CHAPTERS.length - 1) * gap) / 2;
    ctx.beginPath();
    ctx.moveTo(startX, sv.nodeY);
    ctx.lineTo(startX + (CHAPTERS.length - 1) * gap, sv.nodeY);
    ctx.strokeStyle = 'rgba(160,200,255,0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let i = 0; i < CHAPTERS.length; i++) {
      const nx = startX + i * gap;
      const cc = CHAPTERS[i];
      let lit = 0;
      for (let id = cc.from; id <= cc.to; id++) { const rec = g.progressList && g.progressList[id - 1]; if (rec) lit += rec.stars || 0; }
      const done = lit >= (cc.to - cc.from + 1) * 3;
      const active = i === ci;
      if (active) {
        ctx.beginPath();
        ctx.arc(nx, sv.nodeY, 9.5 + 1.2 * Math.sin(t * 3), 0, 6.2832);
        ctx.strokeStyle = hexA(cc.color, 0.55);
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(nx, sv.nodeY, active ? 5.2 : 3.8, 0, 6.2832);
      ctx.fillStyle = active ? cc.color : (done || lit > 0 ? hexA(cc.color, 0.55) : 'rgba(140,180,255,0.14)');
      ctx.fill();
      if (active) {
        ctx.strokeStyle = '#0B1528';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      txt(cc.name, nx, sv.nodeLabelY, { size: 8, color: active ? cc.color : (lit > 0 ? '#A9BEE0' : C.dim), align: 'center' });
    }

    const lines = chp.story || [];
    for (let li = 0; li < 3; li++) {
      txt(lines[li] || '', 187.5, sv.lineYs[li], { size: 13, color: '#D4E2FA', align: 'center', serif: true });
    }

    const fromTitle = info.from === 'title';
    drawButton(sv.btn, fromTitle ? '查看本章关卡  ›' : '继续点亮  ›', null, { primary: true, size: 16, pulse: t * 2.4 });
    drawButton(sv.close, fromTitle ? '返回' : '开始挑战', null, { size: 12.5 });
    ctx.restore();
  }

  // ================= 主绘制入口 =================
  function draw(g, now) {
    if (!view) return;
    const t = a11y.reducedMotion ? 0 : now / 1000;
    ctx.setTransform(view.scale, 0, 0, view.scale, 0, 0);
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';

    if (g.scene === 'title') {
      drawTitle(g, now, t);
    } else if (g.scene === 'finale') {
      drawFinale(g, now, t);
    } else {
      // play
      const themeIdx = g.mode === 'tide' ? 7 : (g.mode === 'challenge' ? 6 : ((g.mode === 'levels' && g.parsed && typeof g.parsed.id === 'number') ? Math.floor((g.parsed.id - 1) / 10) + 1 : 0));
      drawBackground(t, themeIdx);
      drawChapterScene(g, t);
      drawHUD(g);
      drawBoard(g, now, t);
      txt(g.parsed.hint, 187.5, view.hintY, { size: g.mode === 'tide' ? 13 : 14, color: '#9DB5DB', align: 'center', alpha: 0.95 });
      drawButton(view.btnSelect, g.mode === 'levels' ? '选关' : '返回', g.mode === 'levels' ? 'grid' : null, { size: 13 });
      const canUndo = g.history && g.history.length > 0;
      drawButton(view.btnUndo, '撤销', 'undo', {
        size: 13,
        color: canUndo ? '#CFE0FF' : '#5D7194',
        stroke: canUndo ? undefined : 'rgba(160,200,255,0.12)',
        fill: canUndo ? undefined : 'rgba(140,180,255,0.04)'
      });
      drawButton(view.btnHint, '提示', 'hint', { size: 13, color: g.hintUsed ? '#FFE0A0' : '#CFE0FF', stroke: g.hintUsed ? 'rgba(255,214,130,0.45)' : undefined });
      drawButton(view.btnReset, '重来', 'reset', { size: 13, t: t });
      drawButton(view.btnSound, '设置', 'sound', { size: 13, muted: g.audioMuted, color: g.audioMuted ? '#7E92B5' : '#CFE0FF' });

      // 开场淡入
      if (g.startedAt) {
        const fp = clamp((now - g.startedAt) / 320, 0, 1);
        if (fp < 1) {
          ctx.fillStyle = 'rgba(4,8,20,' + (1 - fp) + ')';
          ctx.fillRect(0, 0, view.W, view.H);
        }
      }
    }

    if (g.overlay === 'clear') drawClearOverlay(g, now, t);
    if (g.overlay === 'select') drawSelectOverlay(g, now, t);
    if (g.overlay === 'achv') drawAchvOverlay(g, now, t);
    if (g.overlay === 'rules') drawRulesOverlay(g, now, t);
    if (g.overlay === 'mechanic') drawMechanicOverlay(g, now, t);
    if (g.overlay === 'weekly') drawWeeklyOverlay(g, now, t);
    if (g.overlay === 'report') drawReportOverlay(g, now, t);
    if (g.overlay === 'challenge') drawChallengeOverlay(g, now, t);
    if (g.overlay === 'tide') drawTideOverlay(g, now, t);
    if (g.overlay === 'notes') drawNotesOverlay(g, now, t);
    if (g.overlay === 'epilogue') drawEpilogueOverlay(g, now, t);
    if (g.overlay === 'settings') drawSettingsOverlay(g, now, t);
    if (g.overlay === 'story') drawStoryOverlay(g, now, t);

    // 开机淡入
    if (g.bootAt) {
      const bp = clamp((now - g.bootAt) / 420, 0, 1);
      if (bp < 1) {
        ctx.fillStyle = 'rgba(3,6,14,' + (1 - bp) + ')';
        ctx.fillRect(0, 0, view.W, view.H);
      }
    }

    drawAchvToast(g, now);
  }

  return { resize: resize, setGrid: setGrid, setA11y: setA11y, draw: draw, getView: function () { return view; } };
}

module.exports = { createRenderer: createRenderer };