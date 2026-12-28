// 折光小岛 · 徽章（成就）定义与进度同步（纯逻辑，无渲染/无平台依赖，可 Node 自测）
const LEVELS = require('./levels.js');
const CHAPTERS = LEVELS.CHAPTERS || [];

function starOf(progress, id) {
  const rec = progress && progress.levels && progress.levels[String(id)];
  return rec && typeof rec.stars === 'number' ? rec.stars : 0;
}

function chapterStars(progress, chapter) {
  let sum = 0;
  for (let id = chapter.from; id <= chapter.to; id++) sum += starOf(progress, id);
  return sum;
}

function stats(progress) {
  let totalStars = 0;
  let cleared = 0;
  for (let i = 0; i < LEVELS.length; i++) {
    const s = starOf(progress, LEVELS[i].id);
    if (s > 0) cleared++;
    totalStars += s;
  }
  const chStars = [];
  for (let c = 0; c < CHAPTERS.length; c++) chStars.push(chapterStars(progress, CHAPTERS[c]));
  const d = (progress && progress.daily && typeof progress.daily === 'object') ? progress.daily : {};
  const w = (progress && progress.weekly && typeof progress.weekly === 'object') ? progress.weekly : {};
  let weeklyCleared = 0;
  if (w.weeks && typeof w.weeks === 'object') weeklyCleared = Object.keys(w.weeks).length;
  return {
    totalStars: totalStars,
    cleared: cleared,
    chapterStars: chStars,
    dailyCleared: !!d.last,
    dailyStreak: typeof d.streak === 'number' ? d.streak : 0,
    weeklyCleared: weeklyCleared
  };
}

const LIST = [
  { id: 'first_light', name: '初光', glyph: '光', desc: '点亮第 1 关', test: function (p) { return starOf(p, 1) >= 1; } },
  { id: 'prism', name: '分光者', glyph: '棱', desc: '点亮第 4 关', test: function (p) { return starOf(p, 4) >= 1; } },
  { id: 'gate', name: '星门旅人', glyph: '门', desc: '点亮第 31 关', test: function (p) { return starOf(p, 31) >= 1; } },
  { id: 'spectrum', name: '光谱学者', glyph: '谱', desc: '点亮第 41 关', test: function (p) { return starOf(p, 41) >= 1; } },
  { id: 'ch1_full', name: '微光全星', glyph: '微', desc: '第一章 30 星', test: function (p) { return stats(p).chapterStars[0] === 30; } },
  { id: 'ch2_full', name: '镜廊全星', glyph: '廊', desc: '第二章 30 星', test: function (p) { return stats(p).chapterStars[1] === 30; } },
  { id: 'ch3_full', name: '星海全星', glyph: '星', desc: '第三章 30 星', test: function (p) { return stats(p).chapterStars[2] === 30; } },
  { id: 'ch4_full', name: '星门全星', glyph: '渡', desc: '第四章 30 星', test: function (p) { return stats(p).chapterStars[3] === 30; } },
  { id: 'ch5_full', name: '光谱全星', glyph: '虹', desc: '第五章 30 星', test: function (p) { return stats(p).chapterStars[4] === 30; } },
  { id: 'ch6_full', name: '群岛全星', glyph: '岛', desc: '第六章 30 星', test: function (p) { return stats(p).chapterStars[5] === 30; } },
  { id: 'daily_first', name: '每日一光', glyph: '日', desc: '首次点亮今日之题', test: function (p) { return stats(p).dailyCleared; } },
  { id: 'streak3', name: '三日不熄', glyph: '三', desc: '每日连续 3 天', test: function (p) { return stats(p).dailyStreak >= 3; } },
  { id: 'streak7', name: '七日灯塔', glyph: '七', desc: '每日连续 7 天', test: function (p) { return stats(p).dailyStreak >= 7; } },
  { id: 'weekly_first', name: '试炼先锋', glyph: '试', desc: '首次完成每周试炼', test: function (p) { return stats(p).weeklyCleared >= 1; } },
  { id: 'all_clear', name: '群岛重明', glyph: '明', desc: '通关全部 60 关', test: function (p) { return stats(p).cleared === LEVELS.length; } },
  { id: 'all_stars', name: '满岛星辉', glyph: '满', desc: '主线 180 星全满', test: function (p) { return stats(p).totalStars === LEVELS.length * 3; } }
];

const BY_ID = {};
for (let i = 0; i < LIST.length; i++) BY_ID[LIST[i].id] = LIST[i];

// ---------------- 每日一光 · 近 7 天打卡（纯逻辑） ----------------
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86400000;

function isDateStr(s) {
  return typeof s === 'string' && DATE_RE.test(s);
}

function shiftDateStr(dateStr, delta) {
  const p = dateStr.split('-');
  const d = new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]) + delta * DAY_MS);
  const m = d.getUTCMonth() + 1;
  const day = d.getUTCDate();
  return d.getUTCFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
}

function localToday() {
  const d = new Date();
  const m = d.getMonth() + 1;
  const day = d.getDate();
  return d.getFullYear() + '-' + (m < 10 ? '0' + m : m) + '-' + (day < 10 ? '0' + day : day);
}

// 写入某天完成记录：去重、按日期升序、裁剪到最近 7 天（只动 recent，不改 last/streak/stars/moves）
function recordDailyDay(daily, dateStr) {
  const d = daily && typeof daily === 'object' ? daily : {};
  if (!isDateStr(dateStr)) return d;
  const set = {};
  if (Array.isArray(d.recent)) {
    for (let i = 0; i < d.recent.length; i++) {
      if (isDateStr(d.recent[i])) set[d.recent[i]] = true;
    }
  } else if (isDateStr(d.last)) {
    // 旧存档没有 recent：last 是唯一确知的完成日，只把它带进来，不补造更早的历史
    set[d.last] = true;
  }
  set[dateStr] = true;
  const dates = Object.keys(set).sort();
  const cutoff = shiftDateStr(dates[dates.length - 1], -6);
  d.recent = dates.filter(function (s) { return s >= cutoff; }).slice(-7);
  return d;
}

// 返回 today-6 ~ today 共 7 天，每项 { date, cleared, isToday }
function recentDaily(progress, todayStr) {
  const today = isDateStr(todayStr) ? todayStr : localToday();
  const d = (progress && progress.daily && typeof progress.daily === 'object') ? progress.daily : {};
  const set = {};
  if (Array.isArray(d.recent)) {
    for (let i = 0; i < d.recent.length; i++) {
      if (isDateStr(d.recent[i])) set[d.recent[i]] = true;
    }
  }
  if (isDateStr(d.last)) set[d.last] = true;
  const out = [];
  for (let i = 6; i >= 0; i--) {
    const date = shiftDateStr(today, -i);
    out.push({ date: date, cleared: !!set[date], isToday: date === today });
  }
  return out;
}

function byId(id) {
  return BY_ID[id] || null;
}

// 把当前进度中已满足但尚未记录的徽章写入 progress.achv；返回本次新解锁的徽章 id 列表（按 LIST 顺序）
function sync(progress, now) {
  if (!progress.achv || typeof progress.achv !== 'object') progress.achv = {};
  const ts = typeof now === 'number' ? now : Date.now();
  const newly = [];
  for (let i = 0; i < LIST.length; i++) {
    const a = LIST[i];
    if (progress.achv[a.id]) continue;
    let ok = false;
    try { ok = !!a.test(progress); } catch (e) { ok = false; }
    if (ok) {
      progress.achv[a.id] = ts;
      newly.push(a.id);
    }
  }
  return newly;
}

function count(progress) {
  const got = (progress && progress.achv && typeof progress.achv === 'object') ? progress.achv : {};
  let n = 0;
  for (let i = 0; i < LIST.length; i++) if (got[LIST[i].id]) n++;
  return n;
}

function summary(progress) {
  const got = (progress && progress.achv && typeof progress.achv === 'object') ? progress.achv : {};
  return LIST.map(function (a) {
    return {
      id: a.id,
      name: a.name,
      glyph: a.glyph,
      desc: a.desc,
      unlocked: !!got[a.id],
      at: got[a.id] || 0
    };
  });
}

module.exports = {
  LIST: LIST,
  TOTAL: LIST.length,
  byId: byId,
  stats: stats,
  sync: sync,
  count: count,
  summary: summary,
  recordDailyDay: recordDailyDay,
  recentDaily: recentDaily
};