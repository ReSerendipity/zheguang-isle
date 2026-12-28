// 折光小岛 4.0 · 主逻辑（状态机 + 输入 + 主循环）
// 模式：levels（60 关六章主线：微光/镜廊/星海/星门/光谱/群岛）
//       daily（每日一光：按本地日期从 60 题池取当日题）
//       weekly（每周试炼：按自然周从 8 道星门/三色/共鸣镜综合专家题池轮换，周一 00:00 更新）
//       v4.0 新机制：星门传送（P↔Q / U↔V）+ 三色光谱（r/g/b 光源，1/2/3 同色光晶）
const LEVELS = require('./levels.js');
const DAILY = require('./daily.js');
const WEEKLY = require('./weekly.js');
const CHALLENGE = require('./challenge.js');
const TIDE = require('./tide.js');
const LORE = require('./lore.js');
const logic = require('./logic.js');
const platformMod = require('./platform.js');
const renderMod = require('./render.js');
const audioMod = require('./audio.js');
const achv = require('./achv.js');

const STORAGE_KEY = 'zheguang_isle_v1';
const TOTAL = LEVELS.length;
const CHAPTERS = LEVELS.CHAPTERS || [];
const DAILY_TOTAL = DAILY.levels.length;
const HINT_STAR_CAP = 2; // 使用提示后本关最高 2 星

// 首次进入第四章 / 第五章时的新机关解锁卡
const MECHANIC_INFO = {
  portal: {
    kind: 'portal',
    levelId: 31,
    sub: '第四章 · 星门 全新机关',
    line1: '星门成对出现：P ↔ Q、U ↔ V。',
    line2: '光束进入一扇，就会从另一扇同方向射出。',
    line3: '把星门当作会瞬移的通道，重新安排光路吧。'
  },
  color: {
    kind: 'color',
    levelId: 41,
    sub: '第五章 · 光谱 全新机制',
    line1: '红 r / 绿 g / 蓝 b 三色光源登场。',
    line2: '彩晶只认同色光：1 红 · 2 绿 · 3 蓝（已标角标）。',
    line3: '异色光会被彩晶挡住；金色 T 是万能光晶。'
  }
};

function pad2(n) {
  return n < 10 ? '0' + n : '' + n;
}
function dateStrOf(d) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}
function todayStr() {
  return dateStrOf(new Date());
}
function shiftDate(dateStr, delta) {
  const p = dateStr.split('-');
  const t = Date.UTC(+p[0], +p[1] - 1, +p[2]) + delta * 86400000;
  const d = new Date(t);
  return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
}
function dailyIndexOf(dateStr) {
  const p = dateStr.split('-');
  const e = DAILY.EPOCH.split('-');
  const days = Math.round((Date.UTC(+p[0], +p[1] - 1, +p[2]) - Date.UTC(+e[0], +e[1] - 1, +e[2])) / 86400000);
  return ((days % DAILY_TOTAL) + DAILY_TOTAL) % DAILY_TOTAL;
}
function dailyLabel(dateStr) {
  const p = dateStr.split('-');
  const wd = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'][new Date(Date.UTC(+p[0], +p[1] - 1, +p[2])).getUTCDay()];
  return +p[1] + '/' + +p[2] + ' ' + wd;
}

const platform = platformMod.createPlatform();
const audio = audioMod.createAudio(platform);
const parsedLevels = LEVELS.map(function (lv) {
  const p = logic.parseLevel(lv);
  p.chapterName = '';
  p.chapterIndex = 0;
  for (let c = 0; c < CHAPTERS.length; c++) {
    if (lv.id >= CHAPTERS[c].from && lv.id <= CHAPTERS[c].to) {
      p.chapterName = CHAPTERS[c].name;
      p.chapterIndex = c;
    }
  }
  return p;
});
const parsedDaily = DAILY.levels.map(function (d, idx) {
  const p = logic.parseLevel({ id: 'D' + idx, name: '今日之题', hint: '每天一道新题 · 连续点亮，灯塔不熄', par: d.par, rows: d.rows, links: d.links });
  p.hint = '每天一道新题 · 连续点亮，灯塔不熄';
  return p;
});
const parsedWeekly = WEEKLY.levels.map(function (w, idx) {
  const p = logic.parseLevel({ id: 'W' + (idx + 1), name: w.name, hint: w.hint, par: w.par, rows: w.rows, links: w.links });
  p.hint = w.hint;
  return p;
});
const parsedChallenges = CHALLENGE.levels.map(function (lv) {
  return logic.parseLevel(lv);
});
const parsedTides = TIDE.levels.map(function (lv) {
  return logic.parseLevel(lv);
});
const renderer = renderMod.createRenderer(platform);

const g = {
  scene: 'title',
  mode: 'levels',
  overlay: null,
  overlayFrom: null,
  bootAt: 0,
  startedAt: 0,
  levelIndex: 0,
  challengeIndex: 0,
  challengeCount: 0,
  tideIndex: 0,
  tideCount: 0,
  tideStars: 0,
  epilogue: null,
  noteCount: 1,
  parsed: null,
  states: {},
  moves: 0,
  trace: null,
  starsNow: 3,
  revealedAt: 0,
  solvedAt: 0,
  pendingClearAt: 0,
  clearInfo: null,
  overlayAt: 0,
  selectAt: 0,
  selectPage: 0,
  mechanic: null,
  story: null,
  ripples: [],
  mirrorAnims: {},
  history: [],
  hintKey: null,
  hintKeys: [],
  hintUsed: false,
  hintAt: 0,
  achvToast: null,
  achvCount: 0,
  progress: { levels: {}, daily: {}, weekly: {}, challenge: { best: {} }, tide: { best: {} } },
  progressList: [],
  nextLevelId: 1,
  nextIndex: 0,
  hasProgress: false,
  audioMuted: false,
  settings: { sfx: 0.8, music: 0.55, haptics: true, reducedMotion: false, highContrast: false, colorBlind: false },
  kbCursor: null,
  shareToastKind: 'copy',
  shareImageBusy: false,
  posterToastAt: 0,
  posterToastOk: false,
  lastShareImage: '',
  daily: { date: '', index: 0, label: '', parsed: null },
  dailyClearedToday: false,
  dailyStreakAlive: 0,
  dailyRecent: [],
  weekly: {
    key: '',
    start: '',
    end: '',
    label: '',
    issue: 1,
    puzzleIndex: 0,
    level: null,
    parsed: null,
    cleared: false,
    stars: 0,
    moves: 0,
    streak: 0,
    totalWeeks: 0
  },
  shareToastAt: 0,
  shareToastOk: false,
  lastShareText: ''
};

function logEvent(msg) {
  try {
    if (typeof console !== 'undefined' && console.log) console.log('[zheguang] ' + msg);
  } catch (e) {}
}

// ---------------- 进度存取 ----------------
function refreshProgressList() {
  g.progressList = [];
  let any = false;
  let nextIdx = -1;
  for (let i = 0; i < TOTAL; i++) {
    const rec = g.progress.levels[String(LEVELS[i].id)];
    if (rec && typeof rec.stars === 'number' && rec.stars >= 1) {
      g.progressList.push({ stars: rec.stars, moves: typeof rec.moves === 'number' ? rec.moves : 0 });
      any = true;
    } else {
      g.progressList.push(null);
      if (nextIdx < 0) nextIdx = i;
    }
  }
  if (nextIdx < 0) nextIdx = TOTAL - 1;
  g.hasProgress = any;
  g.nextIndex = nextIdx;
  g.nextLevelId = LEVELS[nextIdx].id;
}

function refreshDaily() {
  const today = todayStr();
  const idx = dailyIndexOf(today);
  g.daily.date = today;
  g.daily.index = idx;
  g.daily.label = dailyLabel(today);
  g.daily.parsed = parsedDaily[idx];
  const d = g.progress.daily || {};
  g.dailyClearedToday = d.last === today;
  if (d.last === today) g.dailyStreakAlive = d.streak || 1;
  else if (d.last === shiftDate(today, -1)) g.dailyStreakAlive = d.streak || 0;
  else g.dailyStreakAlive = 0;
  g.dailyRecent = achv.recentDaily(g.progress, today);
}

function refreshChallenge() {
  if (!g.progress.challenge || typeof g.progress.challenge !== 'object') g.progress.challenge = { best: {} };
  if (!g.progress.challenge.best || typeof g.progress.challenge.best !== 'object') g.progress.challenge.best = {};
  let n = 0, stars = 0;
  for (let i = 0; i < CHALLENGE.levels.length; i++) {
    const r = g.progress.challenge.best[String(i)];
    if (r && r.stars >= 1) { n++; stars += r.stars; }
  }
  g.challengeCount = n;
  g.challengeStars = stars;
}

function refreshTide() {
  if (!g.progress.tide || typeof g.progress.tide !== 'object') g.progress.tide = { best: {} };
  if (!g.progress.tide.best || typeof g.progress.tide.best !== 'object') g.progress.tide.best = {};
  let n = 0, stars = 0;
  for (let i = 0; i < TIDE.levels.length; i++) {
    const r = g.progress.tide.best[String(i)];
    if (r && r.stars >= 1) { n++; stars += r.stars; }
  }
  g.tideCount = n;
  g.tideStars = stars;
}

function chapterHasClearIdx(ci) {
  const chp = CHAPTERS[ci];
  if (!chp) return false;
  for (let id = chp.from; id <= chp.to; id++) {
    const rec = g.progress && g.progress.levels ? g.progress.levels[String(id)] : null;
    if (rec && typeof rec.stars === 'number' && rec.stars >= 1) return true;
  }
  return false;
}

function refreshLore() {
  let n = 1; // 序页始终可读
  for (let ci = 0; ci < CHAPTERS.length; ci++) {
    if (chapterHasClearIdx(ci)) n++;
  }
  g.noteCount = n;
}

function refreshWeekly() {
  const s = WEEKLY.summary(g.progress, todayStr());
  g.weekly.key = s.key;
  g.weekly.start = s.start;
  g.weekly.end = s.end;
  g.weekly.label = s.label;
  g.weekly.issue = s.issue;
  g.weekly.puzzleIndex = s.puzzleIndex;
  g.weekly.level = s.level;
  g.weekly.parsed = parsedWeekly[s.puzzleIndex];
  g.weekly.cleared = s.cleared;
  g.weekly.stars = s.stars;
  g.weekly.moves = s.moves;
  g.weekly.streak = s.streak;
  g.weekly.totalWeeks = s.totalWeeks;
  return s;
}

function loadProgress() {
  let data = null;
  const raw = platform.storageGet(STORAGE_KEY);
  if (raw) {
    try {
      data = JSON.parse(raw);
    } catch (e) {
      data = null;
    }
  }
  if (!data || typeof data !== 'object' || !data.levels || typeof data.levels !== 'object') {
    data = { levels: {} };
  }
  if (!data.daily || typeof data.daily !== 'object') data.daily = {};
  if (!data.weekly || typeof data.weekly !== 'object') data.weekly = {};
  if (!data.weekly.weeks || typeof data.weekly.weeks !== 'object') data.weekly.weeks = {};
  if (!data.achv || typeof data.achv !== 'object') data.achv = {};
  if (!data.intro || typeof data.intro !== 'object') data.intro = {};
  if (!data.story || typeof data.story !== 'object') data.story = {};
  if (!data.story.seen || typeof data.story.seen !== 'object') data.story.seen = {};
  if (!data.challenge || typeof data.challenge !== 'object') data.challenge = { best: {} };
  if (!data.challenge.best || typeof data.challenge.best !== 'object') data.challenge.best = {};
  if (!data.tide || typeof data.tide !== 'object') data.tide = { best: {} };
  if (!data.tide.best || typeof data.tide.best !== 'object') data.tide.best = {};
  g.progress = data;
  g.audioMuted = !!data.muted;
  g.settings = normalizeSettings(data.settings);
  data.settings = normalizeSettings(g.settings);
  audio.setMuted(g.audioMuted);
  audio.setVolumes(g.settings.sfx, g.settings.music);
  if (renderer.setA11y) renderer.setA11y(g.settings);
  refreshProgressList();
  refreshDaily();
  refreshWeekly();
  refreshChallenge();
  refreshTide();
  refreshLore();
  syncAchievements(false);
}

function saveProgress() {
  platform.storageSet(STORAGE_KEY, JSON.stringify(g.progress));
}

// 同步徽章：把当前进度新满足的徽章写入存档；showToast=true 时弹出顶部提示
function syncAchievements(showToast) {
  const newly = achv.sync(g.progress, platform.now());
  g.achvCount = achv.count(g.progress);
  if (newly.length) {
    saveProgress();
    if (showToast) {
      const names = newly.map(function (id) {
        const a = achv.byId(id);
        return a ? a.name : id;
      });
      g.achvToast = { names: names, count: newly.length, at: platform.now() };
      logEvent('achv_unlock ids=' + newly.join(','));
    }
  }
  return newly;
}

// ---------------- 设置 / 触感 / 音量 ----------------
function clampNum(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }

function normalizeSettings(raw) {
  const r = (raw && typeof raw === 'object') ? raw : {};
  function num(v, def) { return typeof v === 'number' && isFinite(v) ? clampNum(v, 0, 1) : def; }
  return {
    sfx: num(r.sfx, 0.8),
    music: num(r.music, 0.55),
    haptics: r.haptics !== false,
    reducedMotion: !!r.reducedMotion,
    highContrast: !!r.highContrast,
    colorBlind: !!r.colorBlind
  };
}

function applySettings(persist) {
  g.settings = normalizeSettings(g.settings);
  g.progress.settings = normalizeSettings(g.settings);
  audio.setVolumes(g.settings.sfx, g.settings.music);
  if (renderer.setA11y) renderer.setA11y(g.settings);
  if (persist) saveProgress();
}

function haptic(kind) {
  if (!g.settings || g.settings.haptics === false) return;
  try { if (platform.vibrate) platform.vibrate(kind || 'light'); } catch (e) {}
}

function openSettings() {
  audio.unlock();
  g.overlay = 'settings';
  g.overlayFrom = g.scene;
  g.overlayAt = platform.now();
  audio.play('ui');
  logEvent('settings_open');
}

function closeSettings() {
  if (g.overlay === 'settings') {
    g.overlay = null;
    g.overlayFrom = null;
  }
  audio.play('ui');
  logEvent('settings_close');
}

function toggleSetting(key) {
  if (!(key in g.settings)) return;
  if (key === 'haptics') {
    g.settings.haptics = !g.settings.haptics;
    if (g.settings.haptics) haptic('light');
  } else {
    g.settings[key] = !g.settings[key];
  }
  applySettings(true);
  audio.play('toggle');
  logEvent('setting ' + key + '=' + (g.settings[key] ? 1 : 0));
}

function setSettingValue(key, val) {
  if (key === 'sfx' || key === 'music') {
    g.settings[key] = Math.round(clampNum(+val || 0, 0, 1) * 100) / 100;
  } else if (key in g.settings) {
    g.settings[key] = !!val;
  } else return;
  applySettings(true);
  logEvent('setting ' + key + '=' + g.settings[key]);
}

function toggleSound() {
  g.audioMuted = !g.audioMuted;
  g.progress.muted = g.audioMuted;
  audio.unlock();
  audio.setMuted(g.audioMuted);
  if (!g.audioMuted) audio.play('toggle');
  haptic('light');
  saveProgress();
  logEvent('sound muted=' + (g.audioMuted ? 1 : 0));
}

// ---------------- 关卡流程 ----------------
function retrace() {
  g.trace = logic.traceLevel(g.parsed, g.states, g.parsed.hasTide ? (g.moves % 4) : 0);
  const raw = logic.starsForMoves(g.moves, g.parsed.par);
  g.starsNow = g.hintUsed ? Math.min(raw, HINT_STAR_CAP) : raw;
  g.revealedAt = platform.now();
}

function resetAttemptCommon() {
  g.mechanic = null;
  g.epilogue = null;
  g.mirrorAnims = {};
  g.ripples = [];
  g.solvedAt = 0;
  g.pendingClearAt = 0;
  g.clearInfo = null;
  g.history = [];
  g.achvToast = null;
  g.hintKey = null;
  g.hintKeys = [];
  g.hintUsed = false;
  g.hintAt = 0;
  g.kbCursor = null;
  g.startedAt = platform.now();
}

// 首次进入 31 / 41 关时弹出新机关解锁卡（每个机制只弹一次，写入 progress.intro）
function maybeShowMechanic() {
  if (g.mode !== 'levels' || !g.parsed) return false;
  const id = g.parsed.id;
  let kind = null;
  if (id === 31) kind = 'portal';
  else if (id === 41) kind = 'color';
  if (!kind || !MECHANIC_INFO[kind]) return false;
  if (!g.progress.intro || typeof g.progress.intro !== 'object') g.progress.intro = {};
  if (g.progress.intro[kind]) return false;
  g.mechanic = MECHANIC_INFO[kind];
  g.overlay = 'mechanic';
  g.overlayFrom = 'play';
  g.overlayAt = platform.now();
  audio.play('hint');
  logEvent('mechanic_open kind=' + kind + ' level=' + id);
  return true;
}


// 六章序章叙事卡：首次进入某章时弹出；旧存档若该章已有通关记录则直接视为已读
// 标题页六岛节点可随时回看（from='title'，主按钮跳到本章选关页）
function chapterClearedAny(chp) {
  for (let id = chp.from; id <= chp.to; id++) {
    const rec = g.progress.levels[String(id)];
    if (rec && typeof rec.stars === 'number' && rec.stars >= 1) return true;
  }
  return false;
}

function openStory(chapterIndex, from) {
  const ci = Math.max(0, Math.min(CHAPTERS.length - 1, chapterIndex || 0));
  const chp = CHAPTERS[ci];
  if (!chp) return false;
  g.story = { chapter: ci, from: from || 'title' };
  g.overlay = 'story';
  g.overlayFrom = from || 'title';
  g.overlayAt = platform.now();
  audio.play('hint');
  logEvent('story_open ch=' + (ci + 1) + ' from=' + (from || 'title'));
  return true;
}

function maybeShowStory() {
  if (g.mode !== 'levels' || !g.parsed) return false;
  const ci = g.parsed.chapterIndex || 0;
  const chp = CHAPTERS[ci];
  if (!chp) return false;
  if (!g.progress.story || typeof g.progress.story !== 'object') g.progress.story = {};
  if (!g.progress.story.seen || typeof g.progress.story.seen !== 'object') g.progress.story.seen = {};
  const key = String(ci);
  if (g.progress.story.seen[key]) return false;
  if (chapterClearedAny(chp)) {
    g.progress.story.seen[key] = true;
    saveProgress();
    return false;
  }
  openStory(ci, 'play');
  return true;
}

function dismissStory(openChapter) {
  if (!g.story) {
    if (g.overlay === 'story') g.overlay = null;
    return false;
  }
  const ci = g.story.chapter;
  const from = g.story.from;
  if (!g.progress.story || typeof g.progress.story !== 'object') g.progress.story = {};
  if (!g.progress.story.seen || typeof g.progress.story.seen !== 'object') g.progress.story.seen = {};
  g.progress.story.seen[String(ci)] = true;
  saveProgress();
  g.story = null;
  if (g.overlay === 'story') {
    g.overlay = null;
    g.overlayFrom = null;
  }
  audio.play('ui');
  logEvent('story_close ch=' + (ci + 1) + ' from=' + from + ' openChapter=' + (openChapter ? 1 : 0));
  if (from === 'play') {
    maybeShowMechanic();
  } else if (openChapter && from === 'title') {
    openSelect();
    g.selectPage = ci >= 3 ? 1 : 0;
    const view = renderer.getView();
    if (view && view.select && view.select.pages && g.selectPage >= view.select.pages.length) g.selectPage = 0;
    g.selectAt = platform.now();
  }
  return true;
}

function dismissMechanic(silent) {
  if (!g.mechanic) {
    if (g.overlay === 'mechanic') g.overlay = null;
    return;
  }
  const kind = g.mechanic.kind;
  if (!g.progress.intro || typeof g.progress.intro !== 'object') g.progress.intro = {};
  g.progress.intro[kind] = true;
  saveProgress();
  g.mechanic = null;
  if (g.overlay === 'mechanic') {
    g.overlay = null;
    g.overlayFrom = null;
  }
  if (!silent) audio.play('ui');
  logEvent('mechanic_close kind=' + kind);
}

function startLevel(index) {
  if (index < 0) index = 0;
  if (index >= TOTAL) index = TOTAL - 1;
  g.mode = 'levels';
  g.levelIndex = index;
  g.parsed = parsedLevels[index];
  g.states = logic.initialStates(g.parsed);
  g.moves = 0;
  resetAttemptCommon();
  g.scene = 'play';
  g.overlay = null;
  g.overlayFrom = null;
  retrace();
  renderer.setGrid(g.parsed.W, g.parsed.H);
  g.starsNow = 3;
  logEvent('level_start id=' + g.parsed.id + ' name=' + g.parsed.name + ' par=' + g.parsed.par);
  if (maybeShowStory()) return;
  maybeShowMechanic();
}

function startDaily() {
  refreshDaily();
  g.mode = 'daily';
  g.levelIndex = -1;
  g.parsed = g.daily.parsed;
  g.states = logic.initialStates(g.parsed);
  g.moves = 0;
  resetAttemptCommon();
  g.scene = 'play';
  g.overlay = null;
  g.overlayFrom = null;
  retrace();
  renderer.setGrid(g.parsed.W, g.parsed.H);
  g.starsNow = 3;
  logEvent('daily_start date=' + g.daily.date + ' idx=' + g.daily.index + ' par=' + g.parsed.par);
}

function startWeekly() {
  refreshWeekly();
  g.mode = 'weekly';
  g.levelIndex = -1;
  g.parsed = g.weekly.parsed;
  g.states = logic.initialStates(g.parsed);
  g.moves = 0;
  resetAttemptCommon();
  g.scene = 'play';
  g.overlay = null;
  g.overlayFrom = null;
  retrace();
  renderer.setGrid(g.parsed.W, g.parsed.H);
  g.starsNow = 3;
  logEvent('weekly_start key=' + g.weekly.key + ' issue=' + g.weekly.issue + ' idx=' + g.weekly.puzzleIndex + ' par=' + g.parsed.par);
}

function startChallenge(index) {
  if (index < 0) index = 0;
  if (index >= CHALLENGE.levels.length) index = CHALLENGE.levels.length - 1;
  g.mode = 'challenge';
  g.challengeIndex = index;
  g.levelIndex = -1;
  g.parsed = parsedChallenges[index];
  g.states = logic.initialStates(g.parsed);
  g.moves = 0;
  resetAttemptCommon();
  g.scene = 'play';
  g.overlay = null;
  g.overlayFrom = null;
  retrace();
  renderer.setGrid(g.parsed.W, g.parsed.H);
  g.starsNow = 3;
  logEvent('challenge_start idx=' + index + ' id=' + g.parsed.id + ' par=' + g.parsed.par + ' grid=' + g.parsed.W + 'x' + g.parsed.H);
}

function startTide(index) {
  if (index < 0) index = 0;
  if (index >= TIDE.levels.length) index = TIDE.levels.length - 1;
  g.mode = 'tide';
  g.tideIndex = index;
  g.levelIndex = -1;
  g.parsed = parsedTides[index];
  g.states = logic.initialStates(g.parsed);
  g.moves = 0;
  resetAttemptCommon();
  g.scene = 'play';
  g.overlay = null;
  g.overlayFrom = null;
  retrace();
  renderer.setGrid(g.parsed.W, g.parsed.H);
  g.starsNow = 3;
  logEvent('tide_start idx=' + index + ' id=' + g.parsed.id + ' name=' + g.parsed.name + ' par=' + g.parsed.par + ' grid=' + g.parsed.W + 'x' + g.parsed.H);
}

function recordTideClear(index, stars, moves) {
  refreshTide();
  const key = String(index);
  const old = g.progress.tide.best[key];
  let newBest = false;
  if (!old || stars > old.stars || (stars === old.stars && moves < (old.moves || 999))) {
    g.progress.tide.best[key] = { stars: stars, moves: moves };
    newBest = true;
    saveProgress();
  }
  refreshTide();
  return { newBest: newBest, count: g.tideCount, stars: g.tideStars || 0 };
}

function recordChallengeClear(index, stars, moves) {
  refreshChallenge();
  const key = String(index);
  const old = g.progress.challenge.best[key];
  let newBest = false;
  if (!old || stars > old.stars || (stars === old.stars && moves < (old.moves || 999))) {
    g.progress.challenge.best[key] = { stars: stars, moves: moves };
    newBest = true;
    saveProgress();
  }
  refreshChallenge();
  return { newBest: newBest, count: g.challengeCount, stars: g.challengeStars || 0 };
}

function resetLevel() {
  // 4.1：重来只是重摆镜子，不洗掉「已用提示」的星级上限（否则看提示→重来即可骗回三星）
  const keepHintUsed = !!g.hintUsed;
  g.states = logic.initialStates(g.parsed);
  g.moves = 0;
  resetAttemptCommon();
  g.hintUsed = keepHintUsed;
  retrace();
  logEvent('level_reset id=' + g.parsed.id + ' hintUsed=' + (g.hintUsed ? 1 : 0));
}

// 撤销上一步（可连续撤回到本关起点）；不返还已使用提示的星级上限
function undoMove() {
  if (g.scene !== 'play' || g.overlay !== null || g.pendingClearAt > 0) return false;
  if (!g.history || !g.history.length) {
    audio.play('deny');
    return false;
  }
  const snap = g.history.pop();
  const changes = Array.isArray(snap.changes) ? snap.changes : (snap.key ? [{ key: snap.key, prev: snap.prev }] : []);
  if (!changes.length) return false;
  const now = platform.now();
  for (let i = changes.length - 1; i >= 0; i--) {
    const ch = changes[i];
    if (!(ch.key in g.states)) continue;
    const cur = g.states[ch.key];
    g.states[ch.key] = ch.prev;
    g.mirrorAnims[ch.key] = {
      from: cur === '/' ? -Math.PI / 4 : Math.PI / 4,
      to: ch.prev === '/' ? -Math.PI / 4 : Math.PI / 4,
      at: now
    };
    const parts = ch.key.split(',');
    g.ripples.push({ r: +parts[0], c: +parts[1], at: now });
    if (g.ripples.length > 6) g.ripples.shift();
  }
  g.moves = snap.moves;
  g.hintKey = null;
  g.hintKeys = [];
  g.hintAt = 0;
  haptic('light');
  audio.play('undo');
  retrace();
  logEvent('undo keys=' + changes.map(function (c) { return c.key; }).join('|') + ' moves=' + g.moves + ' lit=' + g.trace.litCount + '/' + g.parsed.targets.length + ' hintUsed=' + (g.hintUsed ? 1 : 0));
  return true;
}

function requestHint() {
  if (g.scene !== 'play' || g.overlay !== null || g.pendingClearAt > 0) return;
  g.hintUsed = true;
  const h = logic.findHint(g.parsed, g.states, g.parsed.hasTide ? (g.moves % 4) : 0);
  if (h) {
    g.hintKey = h.key;
    g.hintKeys = h.keys || [h.key];
    g.hintAt = platform.now();
    g.hintRemaining = h.remaining;
    haptic('light');
    audio.play('hint');
  } else {
    g.hintKey = null;
    g.hintKeys = [];
    audio.play('deny');
  }
  g.starsNow = Math.min(logic.starsForMoves(g.moves, g.parsed.par), HINT_STAR_CAP);
  logEvent('hint key=' + (h ? h.key : 'none') + ' keys=' + (h ? (h.keys || [h.key]).join('|') : '') + ' remaining=' + (h ? h.remaining : -1) + ' hintUsed=1');
}

function recordDailyClear(stars, moves) {
  const today = g.daily.date || todayStr();
  const yest = shiftDate(today, -1);
  let d = g.progress.daily && typeof g.progress.daily === 'object' ? g.progress.daily : {};
  achv.recordDailyDay(d, today);
  let newBest = false;
  if (d.last === today) {
    if (stars > (d.stars || 0) || (stars === (d.stars || 0) && moves < (d.moves || 999))) {
      d.stars = stars;
      d.moves = moves;
      newBest = true;
    }
    if (!d.streak) d.streak = 1;
  } else {
    d.streak = d.last === yest ? (d.streak || 0) + 1 : 1;
    d.last = today;
    d.stars = stars;
    d.moves = moves;
    newBest = true;
  }
  g.progress.daily = d;
  saveProgress();
  g.dailyClearedToday = true;
  g.dailyStreakAlive = d.streak;
  g.dailyRecent = achv.recentDaily(g.progress, today);
  return { streak: d.streak, newBest: newBest };
}

function recordWeeklyClear(stars, moves) {
  if (!g.progress.weekly || typeof g.progress.weekly !== 'object') g.progress.weekly = {};
  const wr = WEEKLY.recordWeekly(g.progress.weekly, g.weekly.key, stars, moves, platform.now());
  saveProgress();
  refreshWeekly();
  return wr;
}

function buildWeeklyShareText() {
  const totalStars = g.progressList.reduce(function (a, r) { return a + (r ? r.stars : 0); }, 0);
  const badgeCount = g.achvCount || achv.count(g.progress);
  if (g.clearInfo && g.clearInfo.weekly) {
    const c = g.clearInfo;
    const starText = '★★★'.slice(0, c.stars) + '☆☆☆'.slice(0, 3 - c.stars);
    return '折光小岛 · 每周试炼 第 ' + c.issue + ' 期「' + c.levelName + '」' +
      starText + '：' + c.moves + ' 步点亮（目标 ' + c.par + ' 步）' +
      (c.newBest ? ' · 本周新纪录' : '') +
      '｜连续试炼 ' + c.streak + ' 周，累计通关 ' + c.totalWeeks + ' 期' +
      '｜主线 ' + totalStars + '/' + (LEVELS.length * 3) + ' 星 · 徽章 ' + badgeCount + '/' + achv.TOTAL +
      '。每周一换的星门/三色/共鸣镜综合专家题，来挑战唯一最优解！';
  }
  const w = g.weekly;
  const nm = w.level ? w.level.name : '';
  const par = w.parsed ? w.parsed.par : (w.level ? w.level.par : 0);
  if (w.cleared) {
    const starText = '★★★'.slice(0, w.stars) + '☆☆☆'.slice(0, 3 - w.stars);
    return '折光小岛 · 每周试炼 第 ' + w.issue + ' 期「' + nm + '」' +
      starText + '：本周最佳 ' + w.moves + ' 步（目标 ' + par + ' 步）' +
      '｜连续试炼 ' + w.streak + ' 周' +
      '｜主线 ' + totalStars + '/' + (LEVELS.length * 3) + ' 星 · 徽章 ' + badgeCount + '/' + achv.TOTAL +
      '。每周一换的星门/三色/共鸣镜综合专家题，来挑战唯一最优解！';
  }
  return '折光小岛 · 每周试炼 第 ' + w.issue + ' 期「' + nm + '」' +
    '：本周专家题等你点亮 · 目标 ' + par + ' 步' +
    '｜主线 ' + totalStars + '/' + (LEVELS.length * 3) + ' 星 · 徽章 ' + badgeCount + '/' + achv.TOTAL +
    '。每周一换的星门/三色/共鸣镜综合专家题，来挑战唯一最优解！';
}

function copyWeeklyReport() {
  const text = buildWeeklyShareText();
  let ok = false;
  try {
    ok = platform.clipboardSet ? !!platform.clipboardSet(text) : false;
  } catch (e) {
    ok = false;
  }
  g.lastShareText = text;
  g.shareToastAt = platform.now();
  g.shareToastOk = ok;
  audio.play(ok ? 'ui' : 'deny');
  logEvent('weekly_share_copy chars=' + text.length + ' ok=' + (ok ? 1 : 0));
  return ok;
}

function toggleMirror(r, c) {
  const key = r + ',' + c;
  if (!(key in g.states)) return;
  const keys = logic.flipKeysFor(g.parsed, key);
  if (!keys.length) return;
  const now = platform.now();
  const prevLit = g.trace ? g.trace.litCount : 0;
  const changes = [];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (!(k in g.states)) continue;
    const prev = g.states[k];
    const next = logic.flipSymbol(prev);
    changes.push({ key: k, prev: prev });
    g.states[k] = next;
    g.mirrorAnims[k] = {
      from: prev === '/' ? -Math.PI / 4 : Math.PI / 4,
      to: next === '/' ? -Math.PI / 4 : Math.PI / 4,
      at: now
    };
    const parts = k.split(',');
    g.ripples.push({ r: +parts[0], c: +parts[1], at: now });
  }
  if (!changes.length) return;
  while (g.ripples.length > 6) g.ripples.shift();
  g.history.push({ changes: changes, moves: g.moves });
  if (g.history.length > 60) g.history.shift();
  g.moves++;
  g.hintKey = null;
  g.hintKeys = [];
  haptic('light');
  audio.play('tap');
  retrace();
  if (g.trace.litCount > prevLit) {
    audio.play('light');
    if (g.parsed.portals && g.parsed.portals.length) audio.play('portal');
    else if (g.parsed.sources && g.parsed.sources.length >= 3) audio.play('color');
  }
  logEvent('toggle r=' + r + ' c=' + c + ' keys=' + keys.join('|') + ' moves=' + g.moves + ' lit=' + g.trace.litCount + '/' + g.parsed.targets.length + ' solved=' + (g.trace.allLit ? 1 : 0));

  if (g.trace.allLit) {
    g.solvedAt = now;
    g.pendingClearAt = now + 780; // 过关后先让玩家看一眼完整光路，再弹出结算
    const raw = logic.starsForMoves(g.moves, g.parsed.par);
    const stars = g.hintUsed ? Math.min(raw, HINT_STAR_CAP) : raw;
    g.starsNow = stars;
    audio.play('clear');
    if (g.mode === 'daily') {
      const dr = recordDailyClear(stars, g.moves);
      g.clearInfo = {
        stars: stars,
        moves: g.moves,
        par: g.parsed.par,
        isLast: false,
        daily: true,
        newBest: dr.newBest,
        hintUsed: g.hintUsed,
        streak: dr.streak
      };
      g.clearInfo.newAchv = syncAchievements(true);
      logEvent('daily_clear moves=' + g.moves + ' stars=' + stars + ' streak=' + dr.streak + ' newBest=' + (dr.newBest ? 1 : 0));
    } else if (g.mode === 'weekly') {
      const wr = recordWeeklyClear(stars, g.moves);
      g.clearInfo = {
        stars: stars,
        moves: g.moves,
        par: g.parsed.par,
        isLast: false,
        daily: false,
        weekly: true,
        newBest: wr.newBest,
        hintUsed: g.hintUsed,
        streak: wr.streak,
        totalWeeks: wr.weeksCleared,
        issue: g.weekly.issue,
        weekKey: g.weekly.key,
        weekLabel: g.weekly.label,
        levelName: g.parsed.name
      };
      g.clearInfo.newAchv = syncAchievements(true);
      logEvent('weekly_clear key=' + g.weekly.key + ' moves=' + g.moves + ' stars=' + stars + ' streak=' + wr.streak + ' newBest=' + (wr.newBest ? 1 : 0) + ' total=' + wr.weeksCleared);
    } else if (g.mode === 'tide') {
      const tr = recordTideClear(g.tideIndex, stars, g.moves);
      g.clearInfo = {
        stars: stars,
        moves: g.moves,
        par: g.parsed.par,
        isLast: false,
        daily: false,
        weekly: false,
        tide: true,
        tideIndex: g.tideIndex,
        tideLast: g.tideIndex === TIDE.levels.length - 1,
        newBest: tr.newBest,
        hintUsed: g.hintUsed,
        count: tr.count,
        levelName: g.parsed.name
      };
      logEvent('tide_clear idx=' + g.tideIndex + ' moves=' + g.moves + ' stars=' + stars + ' newBest=' + (tr.newBest ? 1 : 0) + ' count=' + tr.count);
    } else if (g.mode === 'challenge') {
      const cr = recordChallengeClear(g.challengeIndex, stars, g.moves);
      g.clearInfo = {
        stars: stars,
        moves: g.moves,
        par: g.parsed.par,
        isLast: false,
        daily: false,
        weekly: false,
        challenge: true,
        challengeIndex: g.challengeIndex,
        challengeLast: g.challengeIndex === CHALLENGE.levels.length - 1,
        newBest: cr.newBest,
        hintUsed: g.hintUsed,
        count: cr.count,
        levelName: g.parsed.name
      };
      logEvent('challenge_clear idx=' + g.challengeIndex + ' moves=' + g.moves + ' stars=' + stars + ' newBest=' + (cr.newBest ? 1 : 0) + ' count=' + cr.count);
    } else {
      const id = String(g.parsed.id);
      const chp = CHAPTERS[g.parsed.chapterIndex] || null;
      let wasDone = false;
      if (chp) {
        wasDone = true;
        for (let cid = chp.from; cid <= chp.to; cid++) {
          if (!g.progress.levels[String(cid)]) { wasDone = false; break; }
        }
      }
      const old = g.progress.levels[id];
      let newBest = false;
      if (!old || stars > old.stars || (stars === old.stars && g.moves < (old.moves || 999))) {
        g.progress.levels[id] = { stars: stars, moves: g.moves };
        newBest = true;
      }
      if (newBest) saveProgress();
      refreshProgressList();
      let chapterDone = false;
      if (chp && !wasDone) {
        chapterDone = true;
        for (let cid = chp.from; cid <= chp.to; cid++) {
          if (!g.progress.levels[String(cid)]) { chapterDone = false; break; }
        }
      }
      g.clearInfo = {
        stars: stars,
        moves: g.moves,
        par: g.parsed.par,
        isLast: g.levelIndex === TOTAL - 1,
        daily: false,
        newBest: newBest,
        hintUsed: g.hintUsed,
        chapterDone: chapterDone,
        chapterNo: chp ? chp.id : 0,
        chapterName: chp ? chp.name : ''
      };
      refreshLore();
      g.clearInfo.newAchv = syncAchievements(true);
      logEvent('level_clear id=' + g.parsed.id + ' moves=' + g.moves + ' stars=' + stars + ' newBest=' + (newBest ? 1 : 0) + ' chapterDone=' + (chapterDone ? 1 : 0));
    }
    haptic('success');
  }
}

// ---------------- 覆盖层 / 场景切换 ----------------
function openSelect() {
  const idx = (g.mode === 'levels' && g.levelIndex >= 0) ? g.levelIndex : g.nextIndex;
  const v = renderer.getView();
  const pages = v && v.select && v.select.pages ? v.select.pages.length : 2;
  g.selectPage = Math.max(0, Math.min(pages - 1, Math.floor(idx / 30)));
  g.overlay = 'select';
  g.overlayFrom = g.scene;
  g.selectAt = platform.now();
}

function closeSelect() {
  g.overlay = null;
  g.overlayFrom = null;
}

function openAchv() {
  syncAchievements(false);
  g.overlay = 'achv';
  g.overlayFrom = g.scene;
  g.overlayAt = platform.now();
  logEvent('achv_open count=' + g.achvCount);
}

function openRules() {
  g.overlay = 'rules';
  g.overlayFrom = g.scene;
  g.overlayAt = platform.now();
  logEvent('rules_open');
}

function openNotes() {
  refreshLore();
  g.overlay = 'notes';
  g.overlayFrom = g.scene;
  g.overlayAt = platform.now();
  audio.play('ui');
  logEvent('notes_open unlocked=' + g.noteCount + '/' + LORE.notes.length);
}

function openEpilogue(ci) {
  g.epilogue = { chapter: ci };
  g.overlay = 'epilogue';
  g.overlayFrom = 'play';
  g.overlayAt = platform.now();
  audio.play('hint');
  logEvent('epilogue_open ch=' + (ci + 1));
}

function dismissEpilogue(mode) {
  if (g.overlay !== 'epilogue') return false;
  g.epilogue = null;
  g.overlay = null;
  g.overlayFrom = null;
  audio.play('ui');
  if (mode === 'select') { openSelect(); return true; }
  startLevel(g.levelIndex + 1);
  return true;
}

function openWeekly() {
  refreshWeekly();
  g.overlay = 'weekly';
  g.overlayFrom = g.scene;
  g.overlayAt = platform.now();
  logEvent('weekly_open key=' + g.weekly.key + ' cleared=' + (g.weekly.cleared ? 1 : 0));
}

function openChallenge() {
  refreshChallenge();
  g.overlay = 'challenge';
  g.overlayFrom = g.scene;
  g.overlayAt = platform.now();
  logEvent('challenge_open count=' + g.challengeCount);
}

function openTide() {
  refreshTide();
  g.overlay = 'tide';
  g.overlayFrom = g.scene;
  g.overlayAt = platform.now();
  logEvent('tide_open count=' + g.tideCount + ' stars=' + g.tideStars);
}

function goTitle() {
  g.overlay = null;
  g.overlayFrom = null;
  g.scene = 'title';
  g.mode = 'levels';
  g.epilogue = null;
  renderer.setGrid(7, 9);
  refreshDaily();
  refreshWeekly();
  refreshChallenge();
  refreshTide();
  refreshLore();
}

function advanceFromClear() {
  if (!g.clearInfo) return;
  audio.play('ui');
  if (g.clearInfo.tide) {
    if (!g.clearInfo.tideLast) startTide(g.tideIndex + 1);
    else { g.overlay = null; g.overlayFrom = null; goTitle(); }
    return;
  }
  if (g.clearInfo.challenge) {
    if (!g.clearInfo.challengeLast) startChallenge(g.challengeIndex + 1);
    else { g.overlay = null; g.overlayFrom = null; goTitle(); }
    return;
  }
  if (g.clearInfo.weekly) {
    g.overlay = 'report';
    g.overlayFrom = 'play';
    g.overlayAt = platform.now();
    g.shareToastAt = 0;
    g.shareToastOk = false;
    g.shareToastKind = 'copy';
    g.shareImageBusy = false;
    g.lastShareText = '';
    logEvent('weekly_report_open key=' + g.clearInfo.weekKey);
    return;
  }
  if (g.clearInfo.daily) {
    g.overlay = null;
    g.overlayFrom = null;
    goTitle();
    return;
  }
  if (g.clearInfo.isLast) {
    g.overlay = null;
    g.overlayFrom = null;
    g.scene = 'finale';
    g.mode = 'levels';
    audio.play('finale');
    logEvent('finale');
  } else if (g.clearInfo.chapterDone) {
    openEpilogue(g.clearInfo.chapterNo - 1);
  } else {
    startLevel(g.levelIndex + 1);
  }
}

function restartAll() {
  const keepDaily = g.progress.daily;
  const keepWeekly = g.progress.weekly;
  const keepMuted = g.progress.muted;
  const keepAchv = g.progress.achv;
  const keepChallenge = g.progress.challenge;
  const keepTide = g.progress.tide;
  const keepSettings = g.progress.settings;
  const keepStory = g.progress.story;
  g.progress = { levels: {} };
  if (keepSettings) g.progress.settings = keepSettings;
  if (keepStory) g.progress.story = keepStory;
  if (keepChallenge) g.progress.challenge = keepChallenge;
  if (keepTide) g.progress.tide = keepTide;
  if (keepDaily) g.progress.daily = keepDaily;
  if (keepWeekly) g.progress.weekly = keepWeekly;
  if (keepMuted != null) g.progress.muted = keepMuted;
  if (keepAchv) g.progress.achv = keepAchv;
  g.achvCount = achv.count(g.progress);
  saveProgress();
  refreshProgressList();
  refreshDaily();
  refreshWeekly();
  refreshChallenge();
  refreshTide();
  refreshLore();
  startLevel(0);
}

// ---------------- 分享图片（战报海报 / 成就墙海报） ----------------
function createOffscreenCanvas(w, h) {
  try {
    if (typeof document !== 'undefined' && document.createElement) {
      const cv = document.createElement('canvas');
      cv.width = w; cv.height = h;
      return cv;
    }
  } catch (e) {}
  try {
    if (typeof tt !== 'undefined' && tt && typeof tt.createCanvas === 'function') {
      const cv = tt.createCanvas();
      cv.width = w; cv.height = h;
      return cv;
    }
  } catch (e) {}
  return null;
}

function rrectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function drawPosterStar(ctx, cx, cy, R, fill, stroke) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 === 0 ? R : R * 0.45;
    const a = -Math.PI / 2 + i * Math.PI / 5;
    const px = cx + Math.cos(a) * rr, py = cy + Math.sin(a) * rr;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 2; ctx.stroke(); }
}

function paintPosterBase(ctx, w, h) {
  const bg = ctx.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#07132A');
  bg.addColorStop(0.55, '#10254B');
  bg.addColorStop(1, '#071020');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);
  // 星点（固定种子，保证每次生成一致）
  let seed = 20261220;
  function rnd() { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; }
  for (let i = 0; i < 110; i++) {
    const x = rnd() * w, y = rnd() * h, r = 0.6 + rnd() * 1.8;
    ctx.globalAlpha = 0.18 + rnd() * 0.55;
    ctx.fillStyle = i % 6 === 0 ? '#FFE6B0' : '#BFD6FF';
    ctx.beginPath(); ctx.arc(x, y, r, 0, 6.2832); ctx.fill();
  }
  ctx.globalAlpha = 1;
  // 星云光晕
  const g1 = ctx.createRadialGradient(w * 0.8, h * 0.12, 0, w * 0.8, h * 0.12, 260);
  g1.addColorStop(0, 'rgba(255,200,120,0.22)');
  g1.addColorStop(1, 'rgba(255,200,120,0)');
  ctx.fillStyle = g1; ctx.fillRect(0, 0, w, h);
  const g2 = ctx.createRadialGradient(w * 0.15, h * 0.82, 0, w * 0.15, h * 0.82, 250);
  g2.addColorStop(0, 'rgba(120,170,255,0.20)');
  g2.addColorStop(1, 'rgba(120,170,255,0)');
  ctx.fillStyle = g2; ctx.fillRect(0, 0, w, h);
  // 金色描边卡片
  rrectPath(ctx, 22, 22, w - 44, h - 44, 28);
  ctx.strokeStyle = 'rgba(255,214,130,0.48)';
  ctx.lineWidth = 2;
  ctx.stroke();
  rrectPath(ctx, 32, 32, w - 64, h - 64, 22);
  ctx.strokeStyle = 'rgba(160,200,255,0.18)';
  ctx.lineWidth = 1;
  ctx.stroke();
}

function posterFont(ctx, weight, size, serif) {
  ctx.font = weight + ' ' + size + 'px ' + (serif ? '"Songti SC","STSong","SimSun",serif' : '"PingFang SC","Microsoft YaHei","Noto Sans SC",sans-serif');
}

function buildWeeklyShareCanvas() {
  const w = 600, h = 840;
  const cv = createOffscreenCanvas(w, h);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  paintPosterBase(ctx, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  posterFont(ctx, 700, 22, false);
  ctx.fillStyle = '#FFD98A';
  ctx.fillText('折 光 小 岛', w / 2, 78);
  posterFont(ctx, 600, 17, false);
  ctx.fillStyle = '#9DB5DB';
  const wk = g.weekly;
  ctx.fillText('每周试炼 · 第 ' + wk.issue + ' 期 · ' + (wk.label || ''), w / 2, 112);

  ctx.strokeStyle = 'rgba(255,214,130,0.3)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(96, 138); ctx.lineTo(w - 96, 138); ctx.stroke();

  posterFont(ctx, 700, 50, true);
  ctx.fillStyle = '#FFE4A8';
  ctx.shadowColor = 'rgba(255,186,86,0.45)';
  ctx.shadowBlur = 18;
  ctx.fillText('「' + (wk.level ? wk.level.name : '每周试炼') + '」', w / 2, 208);
  ctx.shadowBlur = 0;

  // 三颗星
  const stars = wk.cleared ? wk.stars : 0;
  for (let i = 0; i < 3; i++) {
    const sx = w / 2 + (i - 1) * 74;
    if (i < stars) drawPosterStar(ctx, sx, 286, 30, '#F6C15B', 'rgba(255,246,220,0.9)');
    else drawPosterStar(ctx, sx, 286, 30, 'rgba(255,255,255,0.05)', 'rgba(255,220,150,0.32)');
  }

  const par = wk.parsed ? wk.parsed.par : (wk.level ? wk.level.par : 0);
  let totalStars = 0, clearedN = 0;
  for (let i = 0; i < g.progressList.length; i++) {
    const rec = g.progressList[i];
    if (rec) { totalStars += rec.stars || 0; if (rec.stars >= 1) clearedN++; }
  }
  posterFont(ctx, 700, 26, false);
  ctx.fillStyle = '#EEF5FF';
  ctx.fillText(wk.cleared ? (wk.moves + ' 步点亮全部光晶') : '本周专家题等你来点亮', w / 2, 356);
  posterFont(ctx, 500, 17, false);
  ctx.fillStyle = '#A9BEE0';
  ctx.fillText('目标 ' + par + ' 步 · 步数 ≤ 目标得 3 星 · 用提示最高 2 星', w / 2, 394);

  const rows = [
    ['连续试炼', (wk.streak || 0) + ' 周'],
    ['累计通关', (wk.totalWeeks || 0) + ' 期'],
    ['主线进度', totalStars + ' / ' + (LEVELS.length * 3) + ' 星'],
    ['已通关', clearedN + ' / ' + LEVELS.length + ' 关'],
    ['成就徽章', (g.achvCount || 0) + ' / ' + achv.TOTAL + ' 枚']
  ];
  const boxX = 64, boxY = 438, boxW = w - 128, rowH = 44;
  rrectPath(ctx, boxX, boxY, boxW, rows.length * rowH + 16, 18);
  ctx.fillStyle = 'rgba(140,180,255,0.06)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(160,200,255,0.22)';
  ctx.lineWidth = 1;
  ctx.stroke();
  for (let i = 0; i < rows.length; i++) {
    const ry = boxY + 26 + i * rowH;
    ctx.textAlign = 'left';
    posterFont(ctx, 500, 17, false);
    ctx.fillStyle = '#93AAD0';
    ctx.fillText(rows[i][0], boxX + 28, ry);
    ctx.textAlign = 'right';
    posterFont(ctx, 700, 19, false);
    ctx.fillStyle = '#FFE4A8';
    ctx.fillText(rows[i][1], boxX + boxW - 28, ry);
    if (i < rows.length - 1) {
      ctx.strokeStyle = 'rgba(160,200,255,0.1)';
      ctx.beginPath(); ctx.moveTo(boxX + 24, ry + 22); ctx.lineTo(boxX + boxW - 24, ry + 22); ctx.stroke();
    }
  }

  ctx.textAlign = 'center';
  posterFont(ctx, 600, 17, false);
  ctx.fillStyle = '#FFD98A';
  ctx.fillText('星门 · 三色 · 共鸣镜 综合专家题', w / 2, 716);
  posterFont(ctx, 500, 14, false);
  ctx.fillStyle = '#8FA8D0';
  ctx.fillText('每周一试 · 唯一最优解 · 纯 Canvas 手绘解谜', w / 2, 748);
  ctx.fillText('折光小岛 · ' + todayStr(), w / 2, 778);

  let dataUrl = '';
  try { dataUrl = cv.toDataURL('image/png'); } catch (e) { dataUrl = ''; }
  return { canvas: cv, dataUrl: dataUrl, width: w, height: h };
}

function buildAchvShareCanvas() {
  const w = 600, h = 900;
  const cv = createOffscreenCanvas(w, h);
  if (!cv) return null;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;
  paintPosterBase(ctx, w, h);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  posterFont(ctx, 700, 22, false);
  ctx.fillStyle = '#FFD98A';
  ctx.fillText('折 光 小 岛', w / 2, 72);
  posterFont(ctx, 700, 38, true);
  ctx.fillStyle = '#FFE4A8';
  ctx.fillText('本地成就墙', w / 2, 128);
  posterFont(ctx, 500, 16, false);
  ctx.fillStyle = '#9DB5DB';
  ctx.fillText('已点亮 ' + (g.achvCount || 0) + ' / ' + achv.TOTAL + ' 枚徽章 · 每一枚都是岛屿重新亮起的证明', w / 2, 168);

  let totalStars = 0, clearedN = 0;
  for (let i = 0; i < g.progressList.length; i++) {
    const rec = g.progressList[i];
    if (rec) { totalStars += rec.stars || 0; if (rec.stars >= 1) clearedN++; }
  }
  posterFont(ctx, 600, 15, false);
  ctx.fillStyle = '#C6D8F6';
  ctx.fillText('主线 ' + totalStars + '/' + (LEVELS.length * 3) + ' 星 · 通关 ' + clearedN + '/' + LEVELS.length + ' · 连续 ' + (g.dailyStreak || 0) + ' 天 · 星辉 ' + (g.challengeCount || 0) + '/12', w / 2, 200);

  const items = achv.summary(g.progress);
  const cols = 4, cw = 120, ch = 126, gx = 10, gy = 12;
  const startX = (w - (cols * cw + (cols - 1) * gx)) / 2;
  const startY = 232;
  for (let i = 0; i < items.length && i < 16; i++) {
    const col = i % cols, row = Math.floor(i / cols);
    const x = startX + col * (cw + gx), y = startY + row * (ch + gy);
    const a = items[i];
    rrectPath(ctx, x, y, cw, ch, 14);
    ctx.fillStyle = a.unlocked ? 'rgba(255,214,130,0.11)' : 'rgba(140,180,255,0.045)';
    ctx.fill();
    ctx.strokeStyle = a.unlocked ? 'rgba(255,214,130,0.45)' : 'rgba(160,200,255,0.16)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    const mx = x + cw / 2, my = y + 36;
    const mg = ctx.createRadialGradient(mx, my, 0, mx, my, 28);
    if (a.unlocked) { mg.addColorStop(0, '#FFF1CC'); mg.addColorStop(1, '#E6A744'); }
    else { mg.addColorStop(0, '#1B2D4E'); mg.addColorStop(1, '#101E38'); }
    ctx.beginPath(); ctx.arc(mx, my, 23, 0, 6.2832);
    ctx.fillStyle = mg; ctx.fill();
    ctx.strokeStyle = a.unlocked ? 'rgba(255,246,220,0.85)' : 'rgba(160,200,255,0.28)';
    ctx.lineWidth = 1.6; ctx.stroke();
    posterFont(ctx, 700, 20, true);
    ctx.fillStyle = a.unlocked ? '#3A2404' : '#61789E';
    ctx.fillText(a.glyph || '章', mx, my + 1);
    posterFont(ctx, 700, 12.5, false);
    ctx.fillStyle = a.unlocked ? '#FFE4A8' : '#8298BD';
    ctx.fillText(a.name, mx, y + 74, cw - 10);
    posterFont(ctx, 500, 8.6, false);
    ctx.fillStyle = a.unlocked ? '#BBD0F0' : '#63789C';
    ctx.fillText(a.desc, mx, y + 93, cw - 12);
    posterFont(ctx, 500, 8, false);
    ctx.fillStyle = a.unlocked ? '#D8B36E' : '#53688D';
    let dstr = '已解锁';
    if (a.unlocked && a.at) { const dd = new Date(a.at); dstr = '解锁 ' + (dd.getMonth() + 1) + '/' + dd.getDate(); }
    ctx.fillText(a.unlocked ? dstr : '未解锁', mx, y + 110);
  }

  posterFont(ctx, 600, 15, false);
  ctx.fillStyle = '#FFD98A';
  ctx.fillText('60 关 · 180 星 · 每日一光 · 每周试炼 · 星辉试炼', w / 2, 804);
  posterFont(ctx, 500, 12.5, false);
  ctx.fillStyle = '#8FA8D0';
  ctx.fillText('纯 Canvas 手绘解谜 · ' + todayStr(), w / 2, 840);

  let dataUrl = '';
  try { dataUrl = cv.toDataURL('image/png'); } catch (e) { dataUrl = ''; }
  return { canvas: cv, dataUrl: dataUrl, width: w, height: h };
}

function downloadShareDataUrl(built, filename) {
  try {
    if (typeof document !== 'undefined' && built.dataUrl) {
      const a = document.createElement('a');
      a.href = built.dataUrl;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { try { document.body.removeChild(a); } catch (e) {} }, 60);
      return true;
    }
  } catch (e) {}
  try {
    if (built.canvas && typeof tt !== 'undefined' && tt && typeof tt.saveImageToPhotosAlbum === 'function') {
      if (typeof built.canvas.toTempFilePath === 'function') {
        built.canvas.toTempFilePath({
          destWidth: built.width, destHeight: built.height,
          success: function (res) {
            try { tt.saveImageToPhotosAlbum({ filePath: res.tempFilePath, success: function () {}, fail: function () {} }); } catch (e) {}
          },
          fail: function () {}
        });
        return true;
      }
      if (typeof tt.canvasToTempFilePath === 'function') {
        tt.canvasToTempFilePath({
          canvas: built.canvas,
          success: function (res) {
            try { tt.saveImageToPhotosAlbum({ filePath: res.tempFilePath, success: function () {}, fail: function () {} }); } catch (e) {}
          },
          fail: function () {}
        });
        return true;
      }
    }
  } catch (e) {}
  return false;
}

function saveWeeklyReportImage() {
  if (g.shareImageBusy) return false;
  g.shareImageBusy = true;
  let ok = false;
  try {
    const built = buildWeeklyShareCanvas();
    if (built) {
      g.lastShareImage = built.dataUrl;
      ok = downloadShareDataUrl(built, '折光小岛-每周试炼-第' + g.weekly.issue + '期.png');
    }
  } catch (e) { ok = false; }
  g.shareImageBusy = false;
  g.shareToastAt = platform.now();
  g.shareToastKind = 'image';
  g.shareToastOk = !!ok;
  audio.play(ok ? 'star' : 'deny');
  if (ok) haptic('light');
  logEvent('weekly_share_image ok=' + (ok ? 1 : 0) + ' bytes=' + (g.lastShareImage ? g.lastShareImage.length : 0));
  return !!ok;
}

function saveAchievementPoster() {
  let ok = false;
  try {
    const built = buildAchvShareCanvas();
    if (built) {
      g.lastShareImage = built.dataUrl;
      ok = downloadShareDataUrl(built, '折光小岛-本地成就墙.png');
    }
  } catch (e) { ok = false; }
  g.posterToastAt = platform.now();
  g.posterToastOk = !!ok;
  audio.play(ok ? 'star' : 'deny');
  if (ok) haptic('light');
  logEvent('achv_poster ok=' + (ok ? 1 : 0) + ' bytes=' + (g.lastShareImage ? g.lastShareImage.length : 0));
  return !!ok;
}

// ---------------- H5 键盘操作 ----------------
function nearestMirrorCell() {
  const ms = (g.parsed && g.parsed.mirrors) ? g.parsed.mirrors : [];
  if (!ms.length) return null;
  const cr = (g.parsed.H - 1) / 2, cc = (g.parsed.W - 1) / 2;
  let best = ms[0], bd = 1e9;
  for (let i = 0; i < ms.length; i++) {
    const d = Math.abs(ms[i].r - cr) + Math.abs(ms[i].c - cc);
    if (d < bd) { bd = d; best = ms[i]; }
  }
  return { r: best.r, c: best.c };
}

function handleKey(key, evt) {
  if (key === 'settings') key = 'p';
  if (key === 'mute') key = 'm';
  audio.unlock();
  const view = renderer.getView();
  if (!view) return;
  const now = platform.now();
  if (g.overlay === 'story') {
    if (key === 'escape' || key === 'm') dismissStory(false);
    else if (key === 'enter' || key === 'space') dismissStory(true);
    return;
  }
  if (g.overlay === 'settings') {
    if (key === 'escape' || key === 'p') closeSettings();
    else if (key === 'm') toggleSound();
    return;
  }
  if (g.overlay === 'mechanic') {
    if (key === 'escape' || key === 'enter' || key === 'space') dismissMechanic();
    return;
  }
  if (g.overlay === 'clear') {
    if (key === 'enter' || key === 'space') advanceFromClear();
    return;
  }
  if (g.overlay === 'select') {
    if (key === 'escape') { closeSelect(); return; }
    if (now - g.selectAt < 220) return;
    const pages = view.select && view.select.pages ? view.select.pages.length : 1;
    if (key === 'left' || key === 'a') { if (g.selectPage > 0) { g.selectPage--; audio.play('ui'); g.selectAt = now; } return; }
    if (key === 'right' || key === 'd') { if (g.selectPage < pages - 1) { g.selectPage++; audio.play('ui'); g.selectAt = now; } return; }
    if (key === 'enter' || key === 'space') {
      const pageData = view.select.pages[g.selectPage] || view.select.pages[0];
      const first = pageData && pageData.btns && pageData.btns.length ? pageData.btns[0] : null;
      if (first) { audio.play('ui'); startLevel(first.levelIndex); }
      return;
    }
    if (key === 'home') { goTitle(); return; }
    return;
  }
  if (g.overlay === 'notes') {
    if (key === 'escape' || key === 'enter' || key === 'space') { closeSelect(); return; }
    return;
  }
  if (g.overlay === 'epilogue') {
    if (key === 'enter' || key === 'space') { dismissEpilogue('next'); return; }
    if (key === 'escape') { dismissEpilogue('select'); return; }
    return;
  }
  if (g.overlay === 'report') {
    if (key === 'escape' || key === 'enter' || key === 'space') { goTitle(); return; }
    if (key === 'c') { copyWeeklyReport(); return; }
    if (key === 'i') { saveWeeklyReportImage(); return; }
    return;
  }
  if (g.overlay === 'weekly') {
    if (key === 'escape') { closeSelect(); return; }
    if (key === 'enter' || key === 'space') { audio.play('ui'); startWeekly(); }
    return;
  }
  if (g.overlay === 'challenge' || g.overlay === 'tide' || g.overlay === 'achv' || g.overlay === 'rules') {
    if (key === 'escape' || key === 'enter' || key === 'space') { closeSelect(); return; }
    return;
  }
  if (key === 'help') { openRules(); return; }
  if (key === 'p') { openSettings(); return; }
  if (g.scene === 'title') {
    if (key === 'enter' || key === 'space') { audio.play('ui'); startLevel(g.nextIndex); }
    else if (key === 'm') toggleSound();
    else if (key === 'up' || key === 'down') {
      audio.play('ui');
      openStory(g.nextIndex >= 0 ? Math.floor(g.nextIndex / 10) : 0, 'title');
    }
    return;
  }
  if (g.scene === 'finale') {
    if (key === 'enter' || key === 'space') { audio.play('ui'); restartAll(); }
    else if (key === 'm') toggleSound();
    return;
  }
  if (g.pendingClearAt > 0) return;
  if (key === 'm') { toggleSound(); return; }
  if (key === 'undo') { undoMove(); return; }
  if (key === 'hint') { requestHint(); return; }
  if (key === 'reset') { audio.play('ui'); resetLevel(); return; }
  const dirs = { up: [-1, 0], down: [1, 0], left: [0, -1], right: [0, 1] };
  if (dirs[key]) {
    if (!g.kbCursor) {
      const nc = nearestMirrorCell();
      if (!nc) return;
      g.kbCursor = { r: nc.r, c: nc.c };
      audio.play('ui');
    } else {
      const d = dirs[key];
      const nr = clampNum(g.kbCursor.r + d[0], 0, g.parsed.H - 1);
      const nc2 = clampNum(g.kbCursor.c + d[1], 0, g.parsed.W - 1);
      if (nr !== g.kbCursor.r || nc2 !== g.kbCursor.c) {
        g.kbCursor = { r: nr, c: nc2 };
        audio.play('ui');
      }
    }
    logEvent('key_cursor r=' + g.kbCursor.r + ' c=' + g.kbCursor.c);
    return;
  }
  if (key === 'enter' || key === 'space') {
    if (!g.kbCursor) {
      const nc = nearestMirrorCell();
      if (!nc) return;
      g.kbCursor = { r: nc.r, c: nc.c };
    }
    const ch = g.parsed.cells[g.kbCursor.r][g.kbCursor.c];
    if (ch === 'A' || ch === 'B') toggleMirror(g.kbCursor.r, g.kbCursor.c);
    else audio.play('deny');
    return;
  }
}

// ---------------- 输入 ----------------
function inRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

// 4.1：小按钮的隐形触控热区（向 44px 靠拢，最多外扩 5px），视觉不变但更好点
function hitButton(x, y, r) {
  const px = Math.min(5, Math.max(0, (44 - r.w) / 2));
  const py = Math.min(5, Math.max(0, (44 - r.h) / 2));
  return x >= r.x - px && x <= r.x + r.w + px && y >= r.y - py && y <= r.y + r.h + py;
}

function handleTap(cssX, cssY) {
  audio.unlock();
  const view = renderer.getView();
  if (!view) return;
  const unit = view.W / platform.cssW;
  const x = cssX * unit;
  const y = cssY * unit;
  const now = platform.now();

  // 1) 覆盖层优先
  if (g.overlay === 'clear') {
    if (inRect(x, y, view.clear.btn)) advanceFromClear();
    return;
  }
  if (g.overlay === 'settings') {
    if (now - g.overlayAt < 200) return;
    const sv = view.settings;
    if (hitButton(x, y, sv.close) || !inRect(x, y, sv)) {
      closeSettings();
      return;
    }
    if (hitButton(x, y, sv.mute)) {
      toggleSound();
      return;
    }
    if (inRect(x, y, sv.sfxTrack)) {
      setSettingValue('sfx', (x - sv.sfxTrack.x) / sv.sfxTrack.w);
      audio.play('ui');
      return;
    }
    if (inRect(x, y, sv.musicTrack)) {
      setSettingValue('music', (x - sv.musicTrack.x) / sv.musicTrack.w);
      audio.play('ui');
      return;
    }
    for (let ti = 0; ti < sv.toggles.length; ti++) {
      if (hitButton(x, y, sv.toggles[ti])) {
        toggleSetting(sv.toggles[ti].key);
        return;
      }
    }
    return;
  }
  if (g.overlay === 'story') {
    if (now - g.overlayAt < 220) return;
    if (inRect(x, y, view.story.btn)) {
      dismissStory(true);
      return;
    }
    if (hitButton(x, y, view.story.close) || !inRect(x, y, view.story)) {
      dismissStory(false);
    }
    return;
  }
  if (g.overlay === 'mechanic') {
    if (now - g.overlayAt < 220) return;
    if (inRect(x, y, view.mechanic.btn) || !inRect(x, y, view.mechanic)) {
      dismissMechanic();
    }
    return;
  }
  if (g.overlay === 'notes') {
    if (now - g.overlayAt < 180) return;
    if (hitButton(x, y, view.notes.close) || !inRect(x, y, view.notes)) {
      audio.play('ui');
      closeSelect();
    }
    return;
  }
  if (g.overlay === 'epilogue') {
    if (now - g.overlayAt < 220) return;
    if (inRect(x, y, view.story.btn)) { dismissEpilogue('next'); return; }
    if (hitButton(x, y, view.story.close) || !inRect(x, y, view.story)) { dismissEpilogue('select'); return; }
    return;
  }
  if (g.overlay === 'tide') {
    if (now - g.overlayAt < 180) return;
    const tvv = view.tide;
    for (let i = 0; i < tvv.cards.length; i++) {
      if (hitButton(x, y, tvv.cards[i])) {
        audio.play('ui');
        startTide(i);
        return;
      }
    }
    if (hitButton(x, y, tvv.close) || !inRect(x, y, tvv)) {
      audio.play('ui');
      closeSelect();
    }
    return;
  }
  if (g.overlay === 'challenge') {
    if (now - g.overlayAt < 180) return;
    const cvv = view.challenge;
    for (let i = 0; i < cvv.cards.length; i++) {
      if (hitButton(x, y, cvv.cards[i])) {
        audio.play('ui');
        startChallenge(i);
        return;
      }
    }
    if (hitButton(x, y, cvv.close) || !inRect(x, y, cvv)) {
      audio.play('ui');
      closeSelect();
    }
    return;
  }
  if (g.overlay === 'weekly') {
    if (now - g.overlayAt < 180) return;
    if (inRect(x, y, view.weekly.start)) {
      audio.play('ui');
      startWeekly();
      return;
    }
    if (hitButton(x, y, view.weekly.close) || !inRect(x, y, view.weekly)) {
      audio.play('ui');
      closeSelect();
    }
    return;
  }
  if (g.overlay === 'report') {
    if (now - g.overlayAt < 180) return;
    if (inRect(x, y, view.report.copy)) {
      copyWeeklyReport();
      return;
    }
    if (inRect(x, y, view.report.image)) {
      saveWeeklyReportImage();
      return;
    }
    if (hitButton(x, y, view.report.done)) {
      audio.play('ui');
      goTitle();
      return;
    }
    return;
  }
  if (g.overlay === 'select') {
    // 面板弹出后的极短时间内忽略点击，避免快速连点误触/误关
    if (now - g.selectAt < 240) return;
    const sv = view.select;
    if (hitButton(x, y, sv.prev)) {
      if (g.selectPage > 0) {
        g.selectPage--;
        audio.play('ui');
      } else {
        audio.play('deny');
      }
      return;
    }
    if (hitButton(x, y, sv.next)) {
      if (g.selectPage < sv.pages.length - 1) {
        g.selectPage++;
        audio.play('ui');
      } else {
        audio.play('deny');
      }
      return;
    }
    const pageData = sv.pages[g.selectPage] || sv.pages[0];
    for (let i = 0; i < pageData.btns.length; i++) {
      if (hitButton(x, y, pageData.btns[i])) {
        audio.play('ui');
        startLevel(pageData.btns[i].levelIndex);
        return;
      }
    }
    if (hitButton(x, y, sv.home)) {
      audio.play('ui');
      goTitle();
      return;
    }
    if (hitButton(x, y, sv.close)) {
      audio.play('ui');
      closeSelect();
      return;
    }
    if (!inRect(x, y, sv)) {
      audio.play('ui');
      closeSelect();
    }
    return;
  }
  if (g.overlay === 'achv') {
    if (now - g.overlayAt < 180) return;
    if (inRect(x, y, view.achv.share)) {
      saveAchievementPoster();
      return;
    }
    if (hitButton(x, y, view.achv.close) || !inRect(x, y, view.achv)) {
      audio.play('ui');
      closeSelect();
    }
    return;
  }
  if (g.overlay === 'rules') {
    if (now - g.overlayAt < 180) return;
    if (hitButton(x, y, view.rules.close) || !inRect(x, y, view.rules)) {
      audio.play('ui');
      closeSelect();
    }
    return;
  }

  // 标题页 / 结局页：左上角声音开关（快捷静音），右上角设置
  if ((g.scene === 'title' || g.scene === 'finale') && hitButton(x, y, view.soundBtn)) {
    toggleSound();
    return;
  }
  if ((g.scene === 'title' || g.scene === 'finale') && hitButton(x, y, view.settingsBtn)) {
    openSettings();
    return;
  }

  if (g.scene === 'title') {
    if (hitButton(x, y, view.title.notes)) {
      openNotes();
      return;
    }
    const nodes = view.title.nodes || [];
    for (let ni = 0; ni < nodes.length; ni++) {
      if (inRect(x, y, nodes[ni])) {
        audio.play('ui');
        openStory(nodes[ni].chapter, 'title');
        return;
      }
    }
    if (inRect(x, y, view.title.cta)) {
      audio.play('ui');
      startLevel(g.nextIndex);
    } else if (hitButton(x, y, view.title.daily)) {
      audio.play('ui');
      startDaily();
    } else if (hitButton(x, y, view.title.select)) {
      audio.play('ui');
      openSelect();
    } else if (hitButton(x, y, view.title.rules)) {
      audio.play('ui');
      openRules();
    } else if (hitButton(x, y, view.title.achv)) {
      audio.play('ui');
      openAchv();
    } else if (hitButton(x, y, view.title.challenge)) {
      audio.play('ui');
      openChallenge();
    } else if (hitButton(x, y, view.title.weekly)) {
      audio.play('ui');
      openWeekly();
    } else if (hitButton(x, y, view.title.tide)) {
      audio.play('ui');
      openTide();
    }
    return;
  }

  if (g.scene === 'finale') {
    if (inRect(x, y, view.finale.again)) {
      audio.play('ui');
      restartAll();
    } else if (hitButton(x, y, view.finale.select)) {
      audio.play('ui');
      openSelect();
    }
    return;
  }

  // play
  if (g.pendingClearAt > 0) return; // 过关定格中，忽略点击
  if (hitButton(x, y, view.btnUndo)) {
    undoMove();
    return;
  }
  if (hitButton(x, y, view.btnReset)) {
    audio.play('ui');
    resetLevel();
    return;
  }
  if (hitButton(x, y, view.btnHint)) {
    requestHint();
    return;
  }
  if (hitButton(x, y, view.btnSound)) {
    openSettings();
    return;
  }
  if (hitButton(x, y, view.btnSelect)) {
    audio.play('ui');
    if (g.mode === 'daily' || g.mode === 'weekly') goTitle();
    else if (g.mode === 'challenge') openChallenge();
    else if (g.mode === 'tide') openTide();
    else openSelect();
    return;
  }
  if (x < view.boardX || x > view.boardX + view.boardW || y < view.boardY || y > view.boardY + view.boardH) return;
  const c = Math.floor((x - view.boardX) / view.cell);
  const r = Math.floor((y - view.boardY) / view.cell);
  if (r < 0 || r >= g.parsed.H || c < 0 || c >= g.parsed.W) return;
  const ch = g.parsed.cells[r][c];
  if (ch === 'A' || ch === 'B') toggleMirror(r, c);
}

// ---------------- 主循环 ----------------
function frame() {
  const now = platform.now();
  if (g.scene === 'play' && g.overlay === null && g.pendingClearAt > 0 && now >= g.pendingClearAt) {
    g.overlay = 'clear';
    g.overlayFrom = 'play';
    g.overlayAt = now;
    g.pendingClearAt = 0;
    audio.play('star');
    if (g.clearInfo && g.clearInfo.newAchv && g.clearInfo.newAchv.length) audio.play('achv');
    logEvent('overlay_clear id=' + g.parsed.id + ' stars=' + g.clearInfo.stars);
  }
  let mood = 'title';
  if (g.scene === 'finale') mood = 'finale';
  else if (g.scene === 'play') mood = g.mode === 'levels' ? 'play' : (g.mode === 'challenge' ? 'challenge' : 'daily');
  audio.tick(mood);
  renderer.draw(g, now);
  platform.raf(frame);
}

function applyResize() {
  renderer.resize(platform.cssW, platform.cssH, platform.dpr, platform.safeTop);
}

// ---------------- 启动 ----------------
g.bootAt = platform.now();
loadProgress();
applyResize();
if (platform.onResize) platform.onResize(applyResize);
platform.onTap(handleTap);
if (platform.onKey) platform.onKey(handleKey);
platform.raf(frame);

// 便于自动化测试（调试接口：读取状态 / 选关；不改变正常游玩逻辑）
(function () {
  var dbg = {
    game: g,
    startLevel: startLevel,
    startDaily: startDaily,
    startWeekly: startWeekly,
    startChallenge: startChallenge,
    openChallenge: openChallenge,
    startTide: startTide,
    openTide: openTide,
    openNotes: openNotes,
    openEpilogue: openEpilogue,
    dismissEpilogue: dismissEpilogue,
    getNotes: function () { return { unlocked: g.noteCount, total: LORE.notes.length, epilogue: g.epilogue }; },
    getTide: function () {
      return { count: g.tideCount, stars: g.tideStars || 0, total: TIDE.levels.length, totalPar: TIDE.totalPar, best: g.progress.tide ? g.progress.tide.best : {} };
    },
    getChallenge: function () {
      return { count: g.challengeCount, stars: g.challengeStars || 0, total: CHALLENGE.levels.length, totalPar: CHALLENGE.totalPar, best: g.progress.challenge ? g.progress.challenge.best : {} };
    },
    requestHint: requestHint,
    undoMove: undoMove,
    openAchv: openAchv,
    openRules: openRules,
    openWeekly: openWeekly,
    dismissMechanic: dismissMechanic,
    openStory: openStory,
    dismissStory: dismissStory,
    getStory: function () { return g.story; },
    getChapters: function () {
      const seen = (g.progress.story && g.progress.story.seen) || {};
      return CHAPTERS.map(function (chp, i) {
        return { id: chp.id, name: chp.name, label: chp.label, sub: chp.sub, glyph: chp.glyph, from: chp.from, to: chp.to, color: chp.color, story: chp.story, seen: !!seen[String(i)] };
      });
    },
    resetIntro: function () {
      g.progress.intro = {};
      saveProgress();
    },
    goTitle: goTitle,
    openSelect: openSelect,
    copyWeeklyReport: copyWeeklyReport,
    saveWeeklyReportImage: saveWeeklyReportImage,
    saveAchievementPoster: saveAchievementPoster,
    getShareImageDataURL: function (kind) {
      const built = kind === 'achv' ? buildAchvShareCanvas() : buildWeeklyShareCanvas();
      if (!built) return '';
      g.lastShareImage = built.dataUrl;
      return built.dataUrl;
    },
    openSettings: openSettings,
    closeSettings: closeSettings,
    toggleSetting: toggleSetting,
    setSetting: setSettingValue,
    getSettings: function () { return normalizeSettings(g.settings); },
    key: function (k) { handleKey(k, null); },
    toggleSound: toggleSound,
    getAchv: function () { return achv.summary(g.progress); },
    getWeekly: function () {
      return {
        key: g.weekly.key,
        issue: g.weekly.issue,
        label: g.weekly.label,
        puzzleIndex: g.weekly.puzzleIndex,
        cleared: g.weekly.cleared,
        stars: g.weekly.stars,
        moves: g.weekly.moves,
        streak: g.weekly.streak,
        totalWeeks: g.weekly.totalWeeks,
        levelName: g.weekly.level ? g.weekly.level.name : '',
        hint: g.weekly.level ? g.weekly.level.hint : '',
        par: g.weekly.parsed ? g.weekly.parsed.par : 0
      };
    },
    getShareText: function () { return buildWeeklyShareText(); },
    getView: function () { return renderer.getView(); },
    getPlatform: function () { return platform; },
    getAudio: function () { return audio; }
  };
  try {
    if (typeof globalThis !== 'undefined') globalThis.__ZHEGUANG__ = dbg;
  } catch (e) {}
  try {
    if (typeof window !== 'undefined') window.__ZHEGUANG__ = dbg;
  } catch (e) {}
})();