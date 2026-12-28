const CHALLENGE = require('../js/challenge.js');
// 折光小岛 4.0 · 逻辑自测（node test/logic.test.js）
// 校验：60 关格式/六章/初始未通关/最优步数==par/最优解唯一/机关参与；
//       60 道每日一光、8 道每周试炼同样逐题校验；
//       提示 findHint 初始 par，且按提示走恰好在 par 步内通关；
//       徽章 16 枚、每日打卡近 7 天、每周轮换与最佳战绩、星门/三色 API。
const path = require('path');
const LEVELS = require(path.join(__dirname, '..', 'js', 'levels.js'));
const DAILY = require(path.join(__dirname, '..', 'js', 'daily.js'));
const WEEKLY = require(path.join(__dirname, '..', 'js', 'weekly.js'));
const logic = require(path.join(__dirname, '..', 'js', 'logic.js'));
const achv = require(path.join(__dirname, '..', 'js', 'achv.js'));

let failed = 0;
function assert(cond, msg) {
  if (!cond) {
    failed++;
    console.error('  [FAIL] ' + msg);
  }
}

function solve(parsed) {
  const actions = logic.actionsOf(parsed);
  const n = actions.length;
  const init = logic.initialStates(parsed);
  let best = -1;
  let bestCount = 0;
  let bestMask = -1;
  const total = 1 << n;
  for (let mask = 0; mask < total; mask++) {
    const flips = logic.popcount(mask);
    if (best >= 0 && flips > best) continue;
    const res = logic.traceLevel(parsed, logic.applyActionMask(parsed, init, mask));
    if (res.allLit) {
      if (best < 0 || flips < best) {
        best = flips;
        bestCount = 1;
        bestMask = mask;
      } else if (flips === best) {
        bestCount++;
      }
    }
  }
  return { best: best, count: bestCount, mask: bestMask };
}

function checkBoard(parsed, errs, label) {
  if (parsed.H !== 9 || parsed.W !== 7) errs.push(label + ' 尺寸不是 7x9');
  if (parsed.rows.some(function (r) { return r.length !== 7; })) errs.push(label + ' 存在行长不为 7 的行');
  if (!parsed.source || !parsed.sources.length) errs.push(label + ' 缺少光源');
  if (parsed.targets.length < 1) errs.push(label + ' 缺少光晶');
  if (parsed.mirrors.length < 1) errs.push(label + ' 缺少镜子');
  for (let r = 0; r < parsed.H; r++) {
    for (let c = 0; c < parsed.W; c++) {
      const ch = parsed.cells[r][c];
      if ('.#AB*STPQUVrgb123'.indexOf(ch) < 0) errs.push(label + ' 非法字符 ' + ch + ' @' + r + ',' + c);
    }
  }
  const mirrorKeys = {};
  parsed.mirrors.forEach(function (m) { mirrorKeys[m.r + ',' + m.c] = true; });
  const groups = parsed.linkGroups || [];
  for (let g = 0; g < groups.length; g++) {
    if (groups[g].length !== 2) errs.push(label + ' 共鸣镜组长度应为 2');
    for (let i = 0; i < groups[g].length; i++) {
      if (!mirrorKeys[groups[g][i]]) errs.push(label + ' 共鸣镜不在镜子格：' + groups[g][i]);
    }
  }
  parsed.portals.forEach(function (pt, i) {
    if (pt.a.ch === pt.b.ch) errs.push(label + ' 星门对 #' + i + ' 字符重复');
  });
}

function followHints(parsed, startStates) {
  const states = {};
  Object.keys(startStates).forEach(function (k) { states[k] = startStates[k]; });
  const first = logic.findHint(parsed, states);
  let steps = 0;
  let cur = first;
  while (cur && steps < 40) {
    const keys = Array.isArray(cur.keys) && cur.keys.length ? cur.keys : (cur.key ? [cur.key] : []);
    if (!keys.length) return { ok: false, steps: steps, reason: '提示没有返回可操作镜子' };
    for (let i = 0; i < keys.length; i++) {
      if (!(keys[i] in states)) return { ok: false, steps: steps, reason: '提示了不存在的镜子 ' + keys[i] };
    }
    for (let i = 0; i < keys.length; i++) states[keys[i]] = logic.flipSymbol(states[keys[i]]);
    steps++;
    const res = logic.traceLevel(parsed, states);
    if (res.allLit) return { ok: true, steps: steps, remainingReported: cur.remaining };
    cur = logic.findHint(parsed, states);
  }
  return { ok: false, steps: steps, reason: '超过步数仍未通关' };
}

function targetCounts(parsed) {
  const cnt = { red: 0, green: 0, blue: 0, any: 0 };
  parsed.targets.forEach(function (t) { if (t.color === null) cnt.any++; else cnt[t.color]++; });
  return cnt;
}

console.log('折光小岛 4.0 · 关卡自测');
console.log('---------------------------------------------');
let totalPar = 0;
for (let i = 0; i < LEVELS.length; i++) {
  const lv = LEVELS[i];
  const parsed = logic.parseLevel(lv);
  const errs = [];
  if (lv.id !== i + 1) errs.push('关卡 id 不连续');
  checkBoard(parsed, errs, 'L' + lv.id);
  const initStates = logic.initialStates(parsed);
  const initRes = logic.traceLevel(parsed, initStates);
  const sol = solve(parsed);
  if (initRes.allLit) errs.push('初始状态已通关');
  // 前 10 关为手工关（L4/L7 初始会先亮 1 枚作为引导）；11 关起要求初始 0 点亮
  if (lv.id > 10 && initRes.litCount !== 0) errs.push('初始状态已点亮 ' + initRes.litCount + ' 枚光晶（应为 0）');
  if (sol.best !== lv.par) errs.push('par 不符：实测最优 ' + sol.best + '，声明 ' + lv.par);
  if (sol.count !== 1) errs.push('最优解不唯一：' + sol.count + ' 个');

  const cnt = targetCounts(parsed);
  const groups = parsed.linkGroups || [];

  // 章节专属机制校验
  if (lv.id <= 20) {
    if (groups.length) errs.push('第 1–20 关不应出现共鸣镜');
    if (parsed.portals.length) errs.push('第 1–20 关不应出现星门');
    if (parsed.sources.length !== 1 || parsed.sources[0].color !== 'gold') errs.push('第 1–20 关应为单金色光源');
    if (cnt.any !== parsed.targets.length) errs.push('第 1–20 关不应出现三色光晶');
  } else if (lv.id <= 30) {
    const wantPairs = lv.id >= 26 ? 2 : 1;
    if (groups.length !== wantPairs) errs.push('共鸣镜对应为 ' + wantPairs + ' 对（实际 ' + groups.length + ' 对）');
    if (parsed.portals.length || parsed.sources.length !== 1 || parsed.sources[0].color !== 'gold') errs.push('21–30 关应为单金色光源且无星门/三色');
    for (let ai = 0; ai < logic.actionsOf(parsed).length; ai++) {
      const act = logic.actionsOf(parsed)[ai];
      if (act.group < 0) continue;
      if (!((sol.mask >> ai) & 1)) errs.push('共鸣镜对未参与最优解：group=' + act.group);
      const without = sol.mask & ~(1 << ai);
      const st = logic.applyActionMask(parsed, initStates, without);
      const h = logic.findHint(parsed, st);
      if (!h || h.remaining !== 1 || !h.keys || h.keys.length !== 2) {
        errs.push('缺最后一步共鸣镜时提示应返回整组 2 个 key：' + JSON.stringify(h));
      }
    }
  } else if (lv.id <= 40) {
    const wantPortals = (lv.id >= 36 && lv.id <= 37) || lv.id >= 39 ? 2 : 1;
    if (parsed.portals.length !== wantPortals) errs.push('31–40 关星门对应为 ' + wantPortals + '（实际 ' + parsed.portals.length + '）');
    if (parsed.sources.length !== 1 || parsed.sources[0].color !== 'gold') errs.push('31–40 关应为单金色光源');
    if (cnt.any !== parsed.targets.length) errs.push('31–40 关不应出现三色光晶');
    const wantPairs = (lv.id >= 35 && lv.id !== 36 && lv.id !== 37) ? 1 : 0;
    if (groups.length !== wantPairs) errs.push('31–40 关共鸣镜对应为 ' + wantPairs + '（实际 ' + groups.length + '）');
  } else if (lv.id <= 50) {
    if (parsed.sources.length !== 3 || parsed.sources.map(function (s) { return s.color; }).sort().join(',') !== 'blue,green,red') errs.push('41–50 关应为红/绿/蓝三个光源');
    if (parsed.portals.length !== 0) errs.push('41–50 关不应出现星门');
    if (cnt.any !== 0) errs.push('41–50 关光晶应全部为三色光晶');
    if (lv.id <= 46 && (cnt.red !== 2 || cnt.green !== 2 || cnt.blue !== 2)) errs.push('41–46 关应为红/绿/蓝各 2 枚光晶');
    if (lv.id >= 47 && (cnt.red !== 3 || cnt.green !== 2 || cnt.blue !== 2)) errs.push('47–50 关应为 3 红 / 2 绿 / 2 蓝光晶');
    const wantPairs = lv.id >= 46 ? 1 : 0;
    if (groups.length !== wantPairs) errs.push('41–50 关共鸣镜对应为 ' + wantPairs + '（实际 ' + groups.length + '）');
  } else {
    if (parsed.sources.length !== 3 || parsed.sources.map(function (s) { return s.color; }).sort().join(',') !== 'blue,green,red') errs.push('51–60 关应为红/绿/蓝三个光源');
    if (parsed.portals.length < 1) errs.push('51–60 关至少应有 1 对星门');
    if (cnt.any !== 0) errs.push('51–60 关光晶应全部为三色光晶');
    if ((lv.id === 57 || lv.id === 59)) {
      if (cnt.red !== 3 || cnt.green !== 2 || cnt.blue !== 2) errs.push('57/59 关应为 3 红 / 2 绿 / 2 蓝光晶');
    } else if (cnt.red !== 2 || cnt.green !== 2 || cnt.blue !== 2) {
      errs.push('51–60 其余关应为红/绿/蓝各 2 枚光晶');
    }
    const wantPairs = lv.id >= 58 ? 2 : (lv.id >= 55 ? 1 : 0);
    if (groups.length !== wantPairs) errs.push('51–60 关共鸣镜对应为 ' + wantPairs + '（实际 ' + groups.length + '）');
  }

  // 通用机关参与校验：共鸣镜对、星门、棱镜都必须出现在唯一最优光路里
  if (sol.best >= 0) {
    const bestTrace = logic.traceLevel(parsed, logic.applyActionMask(parsed, initStates, sol.mask));
    const hit = {};
    bestTrace.segments.forEach(function (seg) {
      seg.pts.forEach(function (pt) { hit[Math.round(pt[0] * 100) / 100 + ',' + Math.round(pt[1] * 100) / 100] = true; });
    });
    const hitCell = function (r, c) { return !!hit[r + ',' + c]; };
    const acts = logic.actionsOf(parsed);
    for (let ai = 0; ai < acts.length; ai++) {
      if (acts[ai].group < 0) continue;
      if (!((sol.mask >> ai) & 1)) errs.push('共鸣镜对未参与最优解：group=' + acts[ai].group);
      const keys = logic.flipKeysFor(parsed, acts[ai].key);
      for (let ki = 0; ki < keys.length; ki++) {
        const rc = keys[ki].split(',');
        if (!hitCell(+rc[0], +rc[1])) errs.push('共鸣镜 ' + keys[ki] + ' 未被最优光路经过');
      }
    }
    parsed.portals.forEach(function (pt, pi) {
      if (!hitCell(pt.a.r, pt.a.c) || !hitCell(pt.b.r, pt.b.c)) errs.push('星门对 #' + pi + ' 未同时出现在最优光路中');
    });
    for (let r = 0; r < parsed.H; r++) for (let c = 0; c < parsed.W; c++) {
      if (parsed.cells[r][c] === '*' && !hitCell(r, c)) errs.push('棱镜 ' + r + ',' + c + ' 未被最优光路经过');
    }
    if (parsed.sources.length > 1) {
      const usedSources = {};
      bestTrace.segments.forEach(function (seg) { usedSources[seg.source] = true; });
      for (let si = 0; si < parsed.sources.length; si++) if (!usedSources[si]) errs.push('光源 #' + si + ' 未发出任何光束');
    }
  }

  // 提示：初始态 remaining 应为 par；按提示走应恰好 par 步通关
  const hint0 = logic.findHint(parsed, initStates);
  if (!hint0) errs.push('findHint 返回空');
  else {
    if (hint0.remaining !== lv.par) errs.push('提示剩余步数 ' + hint0.remaining + ' ≠ par ' + lv.par);
    const fh = followHints(parsed, initStates);
    if (!fh.ok) errs.push('按提示走失败：' + fh.reason);
    else if (fh.steps !== lv.par) errs.push('按提示走用了 ' + fh.steps + ' 步 ≠ par');
  }

  totalPar += lv.par;
  const status = errs.length === 0 ? 'OK  ' : 'FAIL';
  console.log(
    status + ' L' + String(lv.id).padStart(2, '0') + ' ' + lv.name +
    ' | 镜 ' + parsed.mirrors.length + ' 晶 ' + parsed.targets.length +
    ' 门 ' + parsed.portals.length + ' 源 ' + parsed.sources.length +
    ' | 最优 ' + sol.best + ' 步 (par ' + lv.par + ', 最优解 ' + sol.count + ' 个)' +
    ' | 提示 ' + (hint0 ? hint0.remaining + ' 步' : '无')
  );
  for (let k = 0; k < errs.length; k++) console.error('       - ' + errs[k]);
  if (errs.length) failed += errs.length;
}
assert(LEVELS.length === 60, '应有 60 关（实际 ' + LEVELS.length + '）');
assert(totalPar === 331, '60 关总最优步数应为 331（实际 ' + totalPar + '）');

// 章节
const CHAPTERS = LEVELS.CHAPTERS || [];
assert(CHAPTERS.length === 6, '应有六章（实际 ' + CHAPTERS.length + '）');
let chOk = CHAPTERS.length === 6;
for (let c = 0; c < CHAPTERS.length; c++) {
  const ch = CHAPTERS[c];
  for (let id = ch.from; id <= ch.to; id++) {
    const lv = LEVELS[id - 1];
    if (!lv || lv.id !== id) chOk = false;
  }
}
assert(chOk, '六章应完整覆盖 1–60 关');
assert(CHAPTERS.map(function (c) { return c.name; }).join(',') === '微光,镜廊,星海,星门,光谱,群岛', '章节名不符');

// 每日一光题池
console.log('---------------------------------------------');
console.log('每日一光题池（' + DAILY.levels.length + ' 题）');
assert(DAILY.EPOCH === '2026-12-19', '每日题池 EPOCH');
const seen = {};
let dailyOk = 0;
let dailyPar = 0;
for (let i = 0; i < DAILY.levels.length; i++) {
  const d = DAILY.levels[i];
  const parsed = logic.parseLevel({ id: 1000 + i, name: 'daily', hint: '', par: d.par, rows: d.rows, links: d.links });
  const errs = [];
  checkBoard(parsed, errs, 'D' + i);
  const initStates = logic.initialStates(parsed);
  const initRes = logic.traceLevel(parsed, initStates);
  const sol = solve(parsed);
  if (initRes.litCount !== 0) errs.push('初始已点亮 ' + initRes.litCount);
  if (sol.best !== d.par) errs.push('par 不符：实测最优 ' + sol.best + '，声明 ' + d.par);
  if (sol.count !== 1) errs.push('最优解不唯一：' + sol.count);
  if (d.par < 3 || d.par > 6) errs.push('每日难度 par 应在 3–6：' + d.par);
  const key = d.rows.join('|');
  if (seen[key]) errs.push('与第 ' + seen[key] + ' 题重复');
  seen[key] = i;
  if (errs.length) {
    console.error('  [FAIL] 每日题 #' + i + '：' + errs.join('；'));
    failed += errs.length;
  } else {
    dailyOk++;
  }
  dailyPar += d.par;
}
console.log('有效题目：' + dailyOk + ' / ' + DAILY.levels.length + '，总 par ' + dailyPar);
assert(dailyOk === DAILY.levels.length, '每日题池应全部有效');
assert(dailyPar === 297, '每日题总 par 应为 297（实际 ' + dailyPar + '）');
// 4.1：每日题池机制覆盖（不再全是金镜基础题）
(function () {
  let nLinks = 0, nColor = 0, nPortal = 0;
  DAILY.levels.forEach(function (d) {
    const p = logic.parseLevel({ id: 'DM', name: '', hint: '', par: d.par, rows: d.rows, links: d.links });
    if (p.linkGroups.length) nLinks++;
    if (p.sources.some(function (s) { return s.color !== 'gold'; })) nColor++;
    if (p.portals.length) nPortal++;
  });
  assert(nLinks === 17 && nColor === 9 && nPortal === 20, '每日题池机制覆盖不符：共鸣 ' + nLinks + ' / 三色 ' + nColor + ' / 星门 ' + nPortal);
})();

// 走错一步后的提示（含新机制关卡抽样）
console.log('---------------------------------------------');
const oops = [10, 16, 23, 29, 30, 34, 39, 44, 49, 53, 57, 59].map(function (id) { return LEVELS[id - 1]; });
for (let i = 0; i < oops.length; i++) {
  const parsed = logic.parseLevel(oops[i]);
  const initStates = logic.initialStates(parsed);
  const st = {};
  Object.keys(initStates).forEach(function (k) { st[k] = initStates[k]; });
  const m = parsed.mirrors[0];
  const keys = logic.flipKeysFor(parsed, m.r + ',' + m.c);
  keys.forEach(function (k) { st[k] = logic.flipSymbol(st[k]); });
  const fh = followHints(parsed, st);
  console.log((fh.ok ? 'OK  ' : 'FAIL') + ' 走错一步后的提示 L' + oops[i].id + ' → ' + (fh.ok ? fh.steps + ' 步通关' : fh.reason));
  assert(fh.ok, '走错一步后提示应可通关 L' + oops[i].id);
}

// 徽章系统（16 枚）
console.log('---------------------------------------------');
console.log('徽章条件');
assert(achv.TOTAL === 16 && achv.LIST.length === 16, '应有 16 枚徽章（实际 ' + achv.TOTAL + '）');
function makeProg(starsById) {
  const p = { levels: {}, daily: {}, weekly: { weeks: {} }, achv: {} };
  Object.keys(starsById || {}).forEach(function (id) { p.levels[id] = { stars: starsById[id], moves: 1 }; });
  return p;
}
(function () {
  const fresh = makeProg({});
  assert(achv.sync(fresh, 1000).length === 0, '新存档不应解锁徽章');
  assert(achv.count(fresh) === 0, '新存档徽章数应为 0');
  const p1 = makeProg({ 1: 3 });
  const n1 = achv.sync(p1, 2000);
  assert(n1.length === 1 && n1[0] === 'first_light', '只过 L1 应只解锁「初光」：' + n1.join(','));
  assert(achv.sync(p1, 3000).length === 0, '重复同步不应重复解锁');
  assert(p1.achv.first_light === 2000, '徽章应记录首次解锁时间');
  const p4 = makeProg({ 1: 1, 4: 1 });
  const n4 = achv.sync(p4, 4000);
  assert(n4.indexOf('first_light') >= 0 && n4.indexOf('prism') >= 0 && n4.length === 2, '过 L1+L4 应解锁初光与分光者');
  const pg = makeProg({ 31: 1 });
  const ng = achv.sync(pg, 4100);
  assert(ng.indexOf('gate') >= 0 && ng.length === 1, '过 L31 应只解锁星门旅人：' + ng.join(','));
  const ps = makeProg({ 41: 1 });
  const ns = achv.sync(ps, 4200);
  assert(ns.indexOf('spectrum') >= 0 && ns.length === 1, '过 L41 应只解锁光谱学者：' + ns.join(','));
  const ch1 = makeProg({});
  for (let id = 1; id <= 10; id++) ch1.levels[id] = { stars: 3 };
  const nc1 = achv.sync(ch1, 5000);
  assert(nc1.indexOf('ch1_full') >= 0, '第一章 10 关全三星应解锁微光全星');
  assert(nc1.indexOf('ch2_full') < 0, '不应误解锁第二章');
  const ch1Two = makeProg({});
  for (let id = 1; id <= 10; id++) ch1Two.levels[id] = { stars: 2 };
  assert(achv.sync(ch1Two, 6000).indexOf('ch1_full') < 0, '第一章非全三星不应解锁微光全星');
  for (let c = 0; c < 6; c++) {
    const p = makeProg({});
    for (let id = c * 10 + 1; id <= c * 10 + 10; id++) p.levels[id] = { stars: 3 };
    const n = achv.sync(p, 6100 + c);
    const wantId = ['ch1_full', 'ch2_full', 'ch3_full', 'ch4_full', 'ch5_full', 'ch6_full'][c];
    assert(n.indexOf(wantId) >= 0, '第 ' + (c + 1) + ' 章全三星应解锁 ' + wantId);
  }
  const pd = makeProg({});
  pd.daily = { last: '2026-12-19', streak: 2 };
  const nd = achv.sync(pd, 7000);
  assert(nd.indexOf('daily_first') >= 0 && nd.indexOf('streak3') < 0, '连续 2 天：解锁每日一光，不应解锁三日不熄');
  pd.daily.streak = 3;
  assert(achv.sync(pd, 7100).indexOf('streak3') >= 0, '连续 3 天应解锁三日不熄');
  pd.daily.streak = 7;
  const nd7 = achv.sync(pd, 7200);
  assert(nd7.indexOf('streak7') >= 0, '连续 7 天应解锁七日灯塔');
  const pw = makeProg({});
  pw.weekly.weeks['2026-12-14'] = { stars: 3, moves: 6, at: 1000 };
  const nw = achv.sync(pw, 7300);
  assert(nw.indexOf('weekly_first') >= 0, '完成一次每周试炼应解锁试炼先锋');
  const all = makeProg({});
  for (let id = 1; id <= 60; id++) all.levels[id] = { stars: 3 };
  all.daily = { last: '2026-12-19', streak: 7 };
  all.weekly.weeks['2026-12-14'] = { stars: 3, moves: 6, at: 1000 };
  const nAll = achv.sync(all, 8000);
  assert(nAll.length === 16 && achv.count(all) === 16, '全通关 180 星 + 每日 7 天 + 周试炼应解锁全部 16 枚徽章（实际 ' + nAll.length + '）');
  const sum = achv.summary(all);
  assert(sum.length === 16 && sum.every(function (a) { return a.unlocked; }), 'summary 应列出 16 枚均已解锁');
  assert(sum[0].name === '初光' && sum[15].name === '满岛星辉', '徽章顺序或名称不符');
  const st = achv.stats(all);
  assert(st.cleared === 60 && st.totalStars === 180 && st.dailyStreak === 7 && st.weeklyCleared === 1, 'stats 统计不符：' + JSON.stringify(st));
})();
console.log('徽章自测完成');

// 每日一光 · 近 7 天打卡
console.log('---------------------------------------------');
console.log('每日打卡（近 7 天）');
(function () {
  const empty = achv.recentDaily({ levels: {}, daily: {} }, '2026-12-19');
  assert(empty.length === 7, '空存档应返回 7 项');
  assert(empty[0].date === '2026-12-13' && empty[6].date === '2026-12-19', '空存档日期窗口应为 today-6..today');
  assert(empty.every(function (x) { return !x.cleared; }), '空存档不应有任何点亮日期');
  assert(empty[6].isToday && !empty[0].isToday && !empty[5].isToday, '仅最后一项 isToday');

  const legacy = achv.recentDaily({ levels: {}, daily: { last: '2026-12-17', streak: 4, stars: 3, moves: 8 } }, '2026-12-19');
  const legacyCleared = legacy.filter(function (x) { return x.cleared; }).map(function (x) { return x.date; });
  assert(legacyCleared.length === 1 && legacyCleared[0] === '2026-12-17', '旧存档只应把 last 当作已知完成日');
  const legacyOld = achv.recentDaily({ levels: {}, daily: { last: '2026-11-01' } }, '2026-12-19');
  assert(legacyOld.every(function (x) { return !x.cleared; }), '窗口外的 last 不应点亮');

  const d1 = {};
  ['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'].forEach(function (s) { achv.recordDailyDay(d1, s); });
  assert(d1.recent.join(',') === '2026-12-01,2026-12-02,2026-12-03,2026-12-04,2026-12-05', '连续写入应按升序保存');
  achv.recordDailyDay(d1, '2026-12-07');
  assert(d1.recent.length === 6 && d1.recent[5] === '2026-12-07', '不连续日期应只追加真实完成日');
  achv.recordDailyDay(d1, '2026-12-07');
  achv.recordDailyDay(d1, '2026-12-03');
  assert(d1.recent.length === 6, '重复调用应去重');
  const gapView = achv.recentDaily({ levels: {}, daily: d1 }, '2026-12-07');
  assert(gapView.length === 7 && gapView[6].date === '2026-12-07' && gapView[6].cleared, '今天的打卡应显示为已点亮');
  assert(gapView[5].date === '2026-12-06' && !gapView[5].cleared, '12-06 未完成应为未点亮');
  assert(gapView.filter(function (x) { return x.cleared; }).length === 6, '窗口内应只点亮 6 天');

  const d2 = {};
  for (let i = 25; i <= 30; i++) achv.recordDailyDay(d2, '2026-11-' + i);
  achv.recordDailyDay(d2, '2026-12-01');
  achv.recordDailyDay(d2, '2026-12-02');
  assert(d2.recent.length === 7, '最多保留 7 天');
  assert(d2.recent[0] === '2026-11-26' && d2.recent[6] === '2026-12-02', '应裁剪掉最早的 11-25');

  const d3 = {};
  ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02'].forEach(function (s) { achv.recordDailyDay(d3, s); });
  const cross = achv.recentDaily({ levels: {}, daily: d3 }, '2027-01-02');
  assert(cross.length === 7 && cross[0].date === '2026-12-27' && cross[6].date === '2027-01-02', '跨年窗口日期不符');
  const crossCleared = cross.filter(function (x) { return x.cleared; }).map(function (x) { return x.date; });
  assert(crossCleared.join(',') === '2026-12-30,2026-12-31,2027-01-01,2027-01-02', '跨年 cleared 不符');
  for (let i = 1; i < cross.length; i++) assert(cross[i - 1].date < cross[i].date, 'recentDaily 应按日期升序');

  const d4 = { last: '2026-12-18', streak: 2, stars: 3, moves: 9 };
  achv.recordDailyDay(d4, '2026-12-19');
  assert(d4.last === '2026-12-18' && d4.streak === 2 && d4.stars === 3 && d4.moves === 9, 'recordDailyDay 不应改动 last/streak/stars/moves');
  assert(d4.recent.join(',') === '2026-12-18,2026-12-19', '旧存档首次写入应把 last 作为已知完成日带入');
  const d5 = { last: '2026-10-01' };
  achv.recordDailyDay(d5, '2026-12-19');
  assert(d5.recent.join(',') === '2026-12-19', '超过 7 天的旧 last 应被裁剪');
  const d6 = { last: '2026-12-18' };
  achv.recordDailyDay(d6, '2026/12/19');
  assert(!d6.recent, '非法日期不应写入 recent');
})();
console.log('每日打卡自测完成');

// 每周试炼题池（8 道星门 / 三色 / 共鸣镜综合专家题）
console.log('---------------------------------------------');
console.log('每周试炼题池（' + WEEKLY.levels.length + ' 题）');
assert(WEEKLY.levels.length === 8, '每周试炼应有 8 道题');
assert(WEEKLY.EPOCH === '2026-12-14', '每周试炼 EPOCH 应为周一 2026-12-14');
(function () {
  const seenW = {};
  let weeklyOk = 0;
  let weeklyPar = 0;
  let weeklyLinkPairs = 0, weeklyPortal = 0, weeklyColor = 0;
  for (let i = 0; i < WEEKLY.levels.length; i++) {
    const w = WEEKLY.levels[i];
    const parsed = logic.parseLevel({ id: 'W' + (i + 1), name: w.name, hint: w.hint, par: w.par, rows: w.rows, links: w.links });
    const errs = [];
    checkBoard(parsed, errs, 'W' + (i + 1));
    const initStates = logic.initialStates(parsed);
    const initRes = logic.traceLevel(parsed, initStates);
    const sol = solve(parsed);
    if (initRes.litCount !== 0) errs.push('初始已点亮 ' + initRes.litCount);
    if (sol.best !== w.par) errs.push('par 不符：实测最优 ' + sol.best + '，声明 ' + w.par);
    if (sol.count !== 1) errs.push('最优解不唯一：' + sol.count + ' 个');
    if (w.par < 6 || w.par > 8) errs.push('周挑战难度 par 应在 6–8：' + w.par);
    const groups = parsed.linkGroups || [];
    if (groups.length > 2) errs.push('每周试炼共鸣镜对应为 0–2 对（实际 ' + groups.length + ' 对）');
    if (parsed.targets.length < 2) errs.push('周挑战光晶应 ≥ 2（实际 ' + parsed.targets.length + '）');
    weeklyLinkPairs += groups.length;
    if (parsed.portals && parsed.portals.length) weeklyPortal++;
    if (parsed.sources && parsed.sources.length >= 3) weeklyColor++;
    const actions = logic.actionsOf(parsed);
    const litCells = {};
    (sol.best >= 0) && logic.traceLevel(parsed, logic.applyActionMask(parsed, initStates, sol.mask)).segments.forEach(function (seg) {
      seg.pts.forEach(function (pt) { litCells[pt[0] + ',' + pt[1]] = true; });
    });
    for (let ai = 0; ai < actions.length; ai++) {
      if (actions[ai].group < 0) continue;
      if (!((sol.mask >> ai) & 1)) errs.push('共鸣镜对未参与最优解：group=' + actions[ai].group);
      const keys = logic.flipKeysFor(parsed, actions[ai].key);
      for (let ki = 0; ki < keys.length; ki++) {
        if (!litCells[keys[ki]]) errs.push('共鸣镜 ' + keys[ki] + ' 未被最优光路经过');
      }
    }
    const hint0 = logic.findHint(parsed, initStates);
    if (!hint0 || hint0.remaining !== w.par) errs.push('初始提示 remaining 应为 par');
    if (hint0) {
      const isGroup = parsed.groupOf && parsed.groupOf[hint0.key] >= 0;
      if (hint0.keys.length !== (isGroup ? 2 : 1)) errs.push('提示 keys 数量不符：' + JSON.stringify(hint0));
    }
    const fh = followHints(parsed, initStates);
    if (!fh.ok) errs.push('按提示走失败：' + fh.reason);
    else if (fh.steps !== w.par) errs.push('按提示走用了 ' + fh.steps + ' 步 ≠ par');
    const key = w.rows.join('|');
    if (seenW[key]) errs.push('与第 ' + seenW[key] + ' 题重复');
    seenW[key] = i;
    if (errs.length) {
      console.error('  [FAIL] 每周试炼 #' + (i + 1) + ' ' + w.name + '：' + errs.join('；'));
      failed += errs.length;
    } else {
      weeklyOk++;
    }
    weeklyPar += w.par;
  }
  console.log('有效题目：' + weeklyOk + ' / ' + WEEKLY.levels.length + '，总 par ' + weeklyPar);
  assert(weeklyOk === WEEKLY.levels.length, '每周试炼题池应全部有效');
  console.log('机制覆盖：星门 ' + weeklyPortal + ' 期，三色 ' + weeklyColor + ' 期，共鸣镜 ' + weeklyLinkPairs + ' 对');
  assert(weeklyPar === 50, '每周试炼总 par 应为 50（实际 ' + weeklyPar + '）');
  assert(weeklyPortal >= 4, '每周试炼星门题应 ≥ 4 期（实际 ' + weeklyPortal + '）');
  assert(weeklyColor >= 4, '每周试炼三色题应 ≥ 4 期（实际 ' + weeklyColor + '）');
  assert(weeklyLinkPairs >= 5, '每周试炼共鸣镜对总数应 ≥ 5（实际 ' + weeklyLinkPairs + '）');
})();

// 每周试炼日期轮换 / 最佳战绩 / 连续周数
(function () {
  const wi1 = WEEKLY.weekInfo('2026-12-19');
  assert(wi1.key === '2026-12-14' && wi1.end === '2026-12-20' && wi1.label === '12/14–12/20', '12-19 所属周信息不符：' + JSON.stringify(wi1));
  assert(wi1.issue === 1 && wi1.puzzleIndex === 0, '首周应为第 1 期第 0 题');
  const wiSun = WEEKLY.weekInfo('2026-12-20');
  assert(wiSun.key === '2026-12-14' && wiSun.issue === 1, '周日应归入同一周');
  const wi2 = WEEKLY.weekInfo('2026-12-21');
  assert(wi2.key === '2026-12-21' && wi2.label === '12/21–12/27' && wi2.issue === 2 && wi2.puzzleIndex === 1, '12-21 应为第 2 期第 1 题');
  const wiWrap = WEEKLY.weekInfo('2027-02-08');
  assert(wiWrap.issue === 9 && wiWrap.puzzleIndex === 0, '第 9 周应轮回到第 0 题');

  const prog = { weekly: { weeks: {} } };
  let s = WEEKLY.summary(prog, '2026-12-19');
  assert(!s.cleared && s.streak === 0 && s.totalWeeks === 0 && s.level.name === WEEKLY.levels[0].name, '空进度摘要不符');
  let r = WEEKLY.recordWeekly(prog.weekly, wi1.key, 2, 8, 1000);
  assert(r.newBest && r.streak === 1 && r.weeksCleared === 1, '首次记录：newBest/streak=1/total=1');
  r = WEEKLY.recordWeekly(prog.weekly, wi1.key, 3, 7, 2000);
  assert(r.newBest && prog.weekly.weeks[wi1.key].moves === 7 && prog.weekly.weeks[wi1.key].stars === 3, '更好成绩应刷新本周最佳');
  r = WEEKLY.recordWeekly(prog.weekly, wi1.key, 3, 9, 3000);
  assert(!r.newBest && prog.weekly.weeks[wi1.key].moves === 7, '更差成绩不应覆盖本周最佳');
  s = WEEKLY.summary(prog, '2026-12-19');
  assert(s.cleared && s.stars === 3 && s.moves === 7 && s.streak === 1 && s.totalWeeks === 1, '摘要应读取本周最佳');

  WEEKLY.recordWeekly(prog.weekly, wi2.key, 2, 8, 4000);
  s = WEEKLY.summary(prog, '2026-12-22');
  assert(s.cleared && s.streak === 2 && s.totalWeeks === 2, '连续两周完成：streak 应 2');
  s = WEEKLY.summary(prog, '2026-12-29');
  assert(!s.cleared && s.streak === 2 && s.totalWeeks === 2, '第三周未挑战时连续周数应保留 2');
  s = WEEKLY.summary(prog, '2027-01-05');
  assert(!s.cleared && s.streak === 0, '空一周后连续周数应归零');
  const wi3 = WEEKLY.weekInfo('2026-12-28');
  WEEKLY.recordWeekly(prog.weekly, wi3.key, 1, 10, 5000);
  s = WEEKLY.summary(prog, '2027-01-05');
  assert(s.streak === 3 && s.totalWeeks === 3, '跨周活跃连续数应为 3、累计 3');
  const many = { weeks: {} };
  for (let i = 0; i < 60; i++) {
    WEEKLY.recordWeekly(many, WEEKLY.shiftDateStr(WEEKLY.EPOCH, i * 7), 3, 7, i);
  }
  assert(Object.keys(many.weeks).length === 52, '最多保留 52 周（实际 ' + Object.keys(many.weeks).length + '）');
})();
console.log('每周试炼自测完成');

// 基础函数 & v4.0 新机制 API
console.log('---------------------------------------------');
assert(logic.starsForMoves(1, 1) === 3, 'starsForMoves par');
assert(logic.starsForMoves(3, 1) === 2, 'starsForMoves par+2');
assert(logic.starsForMoves(4, 1) === 1, 'starsForMoves par+3');
assert(logic.reflect('/', [0, 1]).join(',') === '-1,0', 'reflect / right -> up');
assert(logic.flipSymbol('/') === '\\' && logic.flipSymbol('\\') === '/', 'flipSymbol');
(function () {
  const lv = LEVELS[20];
  const parsed = logic.parseLevel(lv);
  const group = parsed.linkGroups[0];
  const k0 = group[0];
  const both = logic.flipKeysFor(parsed, k0);
  assert(both.length === 2 && both.indexOf(group[1]) >= 0, 'flipKeysFor 应返回整对共鸣镜');
  const init = logic.initialStates(parsed);
  const st0 = init[k0];
  const st1 = init[group[1]];
  const flipped = logic.applyActionMask(parsed, init, 1 << logic.actionsOf(parsed).findIndex(function (a) { return a.group === 0; }));
  assert(flipped[k0] === logic.flipSymbol(st0) && flipped[group[1]] === logic.flipSymbol(st1), 'applyActionMask 应同时翻转共鸣镜对');
  assert(logic.actionsOf(parsed).length === parsed.mirrors.length - 1, '一对共鸣镜应让操作数比镜子总数少 1');

  // 星门：光束从 P 进入，从 Q 同方向继续（分段）
  const gateLv = {
    id: 'G', name: 'gate', hint: '', par: 0,
    rows: [
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      'S.P...Q.'
    ]
  };
  // 上面 Q 在 col6 后，光从 S 行 8 向右经 P 后出界；换成竖向目标验证传送
  gateLv.rows = [
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '.......',
    '......T',
    'S.PQ...'
  ];
  const gp = logic.parseLevel(gateLv);
  const gr = logic.traceLevel(gp, logic.initialStates(gp));
  assert(gp.portals.length === 1, '应解析出 1 对星门');
  assert(gr.segments.length === 2, '穿过星门应分成 2 段光路（实际 ' + gr.segments.length + '）');
  assert(gr.litCount === 0 && !gr.allLit, 'Q 后方没有同排光晶，应未点亮 T');

  // 三色：红光照不亮绿晶，金光不点亮三色光晶
  const colorLv = {
    id: 'C', name: 'color', hint: '', par: 0,
    rows: [
      'r..1...',
      'g..2...',
      'b..3...',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......',
      '.......'
    ]
  };
  const cp = logic.parseLevel(colorLv);
  const cr = logic.traceLevel(cp, logic.initialStates(cp));
  assert(cp.sources.length === 3 && cr.allLit && cr.litCount === 3, '三色直射同色光晶应全部点亮');
  const swapRows = colorLv.rows.slice();
  swapRows[0] = 'r..2...';
  const cpBad = logic.parseLevel({ id: 'C2', name: 'bad', hint: '', par: 0, rows: swapRows });
  const crBad = logic.traceLevel(cpBad, logic.initialStates(cpBad));
  assert(!crBad.allLit && crBad.litCount === 2, '红光照绿晶不应点亮（实际 ' + crBad.litCount + '）');
  const goldLv = logic.parseLevel({ id: 'G2', name: 'gold', hint: '', par: 0, rows: ['S..1...', '.......', '.......', '.......', '.......', '.......', '.......', '.......', '.......'] });
  const grGold = logic.traceLevel(goldLv, logic.initialStates(goldLv));
  assert(!grGold.allLit && grGold.litCount === 0, '金光不能点亮红色光晶');
  const anyLv = logic.parseLevel({ id: 'A', name: 'any', hint: '', par: 0, rows: ['r..T...', '.......', '.......', '.......', '.......', '.......', '.......', '.......', '.......'] });
  assert(logic.traceLevel(anyLv, logic.initialStates(anyLv)).allLit, '三色光可点亮 T 任意光晶');
})();
// 4.2 星辉试炼题池（12 道 9×11 大棋盘大师关）
console.log('---------------------------------------------');
console.log('星辉试炼题池（' + CHALLENGE.levels.length + ' 题 · 9×11 大棋盘）');
assert(CHALLENGE.levels.length === 12, '星辉试炼应有 12 题（实际 ' + CHALLENGE.levels.length + '）');
(function () {
  const seenC = {};
  let ok = 0, parSum = 0, maxPar = 0, nPortal = 0, nColor = 0, nLinks = 0;
  for (let i = 0; i < CHALLENGE.levels.length; i++) {
    const lv = CHALLENGE.levels[i];
    const parsed = logic.parseLevel(lv);
    const errs = [];
    if (lv.id !== 'S' + (i + 1)) errs.push('id 应为 S' + (i + 1));
    if (parsed.W !== 9 || parsed.H !== 11) errs.push('棋盘应为 9×11（实际 ' + parsed.W + '×' + parsed.H + '）');
    if (lv.rows.length !== 11 || lv.rows.some(function (r) { return r.length !== 9; })) errs.push('行规格应为 11 行 × 9 列');
    let prismCount = 0;
    for (let rr = 0; rr < parsed.H; rr++) for (let cc = 0; cc < parsed.W; cc++) {
      const ch = parsed.cells[rr][cc];
      if ('SrgbT123ABPQUV*#.'.indexOf(ch) < 0) errs.push('非法字符 ' + ch + ' @' + rr + ',' + cc);
      if (ch === '*') prismCount++;
    }
    const initStates = logic.initialStates(parsed);
    const initRes = logic.traceLevel(parsed, initStates);
    if (initRes.litCount !== 0 || initRes.allLit) errs.push('初始应 0 点亮');
    const sol = solve(parsed);
    if (sol.best !== lv.par) errs.push('par 不符：实测最优 ' + sol.best + '，声明 ' + lv.par);
    if (sol.count !== 1) errs.push('最优解不唯一：' + sol.count + ' 个');
    if (lv.par < 8 || lv.par > 11) errs.push('大师关 par 应在 8–11：' + lv.par);
    if (parsed.targets.length < 3) errs.push('光晶应 ≥ 3（实际 ' + parsed.targets.length + '）');
    if (parsed.mirrors.length < 10) errs.push('镜子应 ≥ 10（实际 ' + parsed.mirrors.length + '）');
    // 机制参与校验：棱镜/星门/共鸣镜都必须在唯一最优光路里
    if (sol.best >= 0) {
      const tr = logic.traceLevel(parsed, logic.applyActionMask(parsed, initStates, sol.mask));
      const hit = {};
      tr.segments.forEach(function (seg) { seg.pts.forEach(function (pt) { hit[Math.round(pt[0] * 100) / 100 + ',' + Math.round(pt[1] * 100) / 100] = true; }); });
      parsed.portals.forEach(function (pt, pi) {
        if (!hit[pt.a.r + ',' + pt.a.c] || !hit[pt.b.r + ',' + pt.b.c]) errs.push('星门对 #' + pi + ' 未同时出现在最优光路');
      });
      for (let r = 0; r < parsed.H; r++) for (let cc = 0; cc < parsed.W; cc++) {
        if (parsed.cells[r][cc] === '*' && !hit[r + ',' + cc]) errs.push('棱镜 ' + r + ',' + cc + ' 未参与最优光路');
      }
      const acts = logic.actionsOf(parsed);
      for (let ai = 0; ai < acts.length; ai++) {
        if (acts[ai].group < 0) continue;
        if (!((sol.mask >> ai) & 1)) errs.push('共鸣镜对未参与最优解：group=' + acts[ai].group);
        const keys = logic.flipKeysFor(parsed, acts[ai].key);
        for (let ki = 0; ki < keys.length; ki++) if (!hit[keys[ki]]) errs.push('共鸣镜 ' + keys[ki] + ' 未出现在最优光路');
      }
      if (parsed.sources.length > 1) {
        const usedSources = {};
        tr.segments.forEach(function (seg) { usedSources[seg.source] = true; });
        for (let si = 0; si < parsed.sources.length; si++) if (!usedSources[si]) errs.push('光源 #' + si + ' 未发出光束');
      }
    }
    // 提示应正好给出 par 步解
    const h0 = logic.findHint(parsed, initStates);
    if (!h0 || h0.remaining !== lv.par) errs.push('初始提示 remaining 应为 par：' + JSON.stringify(h0));
    const fh = followHints(parsed, initStates);
    if (!fh.ok) errs.push('按提示走失败：' + fh.reason);
    else if (fh.steps !== lv.par) errs.push('按提示走用了 ' + fh.steps + ' 步 ≠ par');
    const key = lv.rows.join('|');
    if (seenC[key]) errs.push('与 S' + (seenC[key] + 1) + ' 重复');
    seenC[key] = i;
    if (parsed.portals.length) nPortal++;
    if (parsed.sources.some(function (s) { return s.color !== 'gold'; })) nColor++;
    if (parsed.linkGroups.length) nLinks++;
    if (errs.length) {
      console.error('  [FAIL] 星辉试炼 ' + lv.id + ' ' + lv.name + '：' + errs.join('；'));
      failed += errs.length;
    } else ok++;
    parSum += lv.par;
    if (lv.par > maxPar) maxPar = lv.par;
    console.log((errs.length ? 'FAIL' : 'OK  ') + ' ' + lv.id + ' ' + lv.name + ' | 棋盘 ' + parsed.W + '×' + parsed.H + ' | 镜 ' + parsed.mirrors.length + ' 晶 ' + parsed.targets.length + ' 门 ' + parsed.portals.length + ' 棱镜 ' + prismCount + ' 共鸣 ' + parsed.linkGroups.length + ' | 最优 ' + sol.best + ' 步（最优解 ' + sol.count + ' 个）');
  }
  console.log('有效题目：' + ok + ' / ' + CHALLENGE.levels.length + '，总 par ' + parSum + '，最高 par ' + maxPar + '，机制覆盖 星门 ' + nPortal + ' / 三色 ' + nColor + ' / 共鸣镜 ' + nLinks);
  assert(ok === CHALLENGE.levels.length, '星辉试炼题池应全部有效');
  assert(parSum === 110 && CHALLENGE.totalPar === 110, '星辉试炼总 par 应为 110（实际 ' + parSum + '）');
  assert(nPortal >= 5 && nColor >= 6 && nLinks >= 5, '星辉试炼机制覆盖不足：星门 ' + nPortal + ' / 三色 ' + nColor + ' / 共鸣镜 ' + nLinks);
})();

console.log('总最优步数：' + totalPar + '；关卡数：' + LEVELS.length + '；每日题：' + DAILY.levels.length + '；每周试炼：' + WEEKLY.levels.length + '（总 par ' + WEEKLY.levels.reduce(function (a, b) { return a + b.par; }, 0) + '）；星辉试炼：' + CHALLENGE.levels.length + '（总 par ' + CHALLENGE.totalPar + '）');
if (failed > 0) {
  console.error('自测失败：' + failed + ' 项');
  process.exit(1);
}
console.log('全部通过');