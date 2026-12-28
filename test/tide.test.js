// 5.0 月潮回廊专项测试：14 关唯一最优、BFS 提示一致、月潮镜不可点击、月门状态参与光路
const assert = require('assert');
const TIDE = require('../js/tide.js');
const logic = require('../js/logic.js');

let pass = 0;
function check(cond, msg) {
  if (!cond) { console.error('FAIL ' + msg); process.exitCode = 1; throw new Error(msg); }
  pass++;
}

const summary = [];
check(TIDE.levels.length === 14, 'should have 14 levels');
check(TIDE.totalPar === TIDE.levels.reduce((a, l) => a + l.par, 0), 'totalPar matches sum');
const ids = {};
for (const lv of TIDE.levels) {
  check(!ids[lv.id], 'duplicate id ' + lv.id);
  ids[lv.id] = true;
  const p = logic.parseLevel(lv);
  check(p.hasTide === true, lv.id + ' hasTide');
  check(p.tide.length >= 1, lv.id + ' has tide mirrors');
  const init = logic.initialStates(p);
  // 月潮镜不在可点击 mirrors / states 中
  for (const t of p.tide) {
    check(!(t.key in init), lv.id + ' tide key not in initialStates: ' + t.key);
    check(logic.flipKeysFor(p, t.key).length === 0, lv.id + ' tide mirror not clickable: ' + t.key);
  }
  // 初始未通关（普通关卡不该开局即亮）
  check(logic.traceLevel(p, init, 0).allLit === false, lv.id + ' not solved at start');
  // BFS 最优解吻合 par
  const sol = logic.bfsSolve(p, init, 0, lv.par + 3, 400000);
  check(!!sol, lv.id + ' bfs returns solution');
  check(sol.remaining === lv.par, lv.id + ' bfs remaining=' + sol.remaining + ' par=' + lv.par);
  check(sol.actions.length === lv.par, lv.id + ' bfs action count matches par');
  // 逐步模拟：普通镜翻转 + moves 推导月相
  let st = Object.assign({}, init);
  let moves = 0;
  let trace = null;
  for (const act of sol.actions) {
    st = logic.applyMove(p, st, act);
    moves++;
    trace = logic.traceLevel(p, st, moves % 4);
  }
  check(moves === lv.par && trace.allLit === true, lv.id + ' simulated solution lights all targets');
  // 提示函数与 BFS 同步；中途提示也正确
  const h0 = logic.findHint(p, init, 0);
  check(!!h0 && h0.remaining === lv.par, lv.id + ' initial hint remaining matches par');
  const st1 = logic.applyMove(p, init, sol.actions[0]);
  const h1 = logic.findHint(p, st1, 1);
  check(!!h1 && h1.remaining === lv.par - 1, lv.id + ' mid hint remaining=' + (h1 && h1.remaining) + ' expected ' + (lv.par - 1));
  // 月门：有门的关卡在最优路径中至少有一扇门打开并参与光路
  if (p.gates.length) {
    let openOnPath = 0;
    const visited = {};
    for (const seg of trace.segments) for (const pt of seg.pts) if (Number.isInteger(pt[0]) && Number.isInteger(pt[1])) visited[pt[0] + ',' + pt[1]] = true;
    for (const g of p.gates) {
      check(visited[g.key] === true, lv.id + ' gate ' + g.ch + ' should lie on optimal beam path at ' + g.key);
      if (logic.gateOpen(g.ch, moves % 4)) openOnPath++;
    }
    check(openOnPath >= 1, lv.id + ' at least one gate open on path');
    // 最终相位若门关闭则不可能在路径上：上述断言已隐含
  }
  // 校验最优解唯一性（对可操作镜组合枚举；状态包括普通镜组合 + 相位）
  const acts = logic.actionsOf(p);
  check(acts.length <= 12, lv.id + ' actions <= 12');
  let best = Infinity, bestCount = 0;
  const total = 1 << acts.length;
  for (let mask = 0; mask < total; mask++) {
    const cnt = logic.popcount(mask);
    if (cnt > lv.par) continue;
    const s2 = logic.applyActionMask(p, init, mask);
    if (logic.traceLevel(p, s2, cnt % 4).allLit) {
      if (cnt < best) { best = cnt; bestCount = 1; }
      else if (cnt === best) bestCount++;
    }
  }
  check(best === lv.par, lv.id + ' brute best=' + best + ' par=' + lv.par);
  check(bestCount === 1, lv.id + ' unique optimal subset count=' + bestCount);
  summary.push(lv.id + ' ' + lv.name + ' par ' + lv.par + ' tide ' + p.tide.length + ' gate ' + p.gates.length + ' links ' + p.linkGroups.length + ' portals ' + p.portals.length);
}
console.log(summary.join('\n'));
console.log('月潮回廊测试通过：' + TIDE.levels.length + ' 关 / 总 par ' + TIDE.totalPar + ' / 断言 ' + pass + ' 项');