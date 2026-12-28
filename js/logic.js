// 折光小岛 · 纯逻辑层（无平台依赖，可在 Node 中直接测试）
// 网格坐标：行 r 自上而下 0..8，列 c 自左而右 0..6。
// 光路点使用「格心单位坐标」：格子 (r,c) 的中心为 [r, c]，便于渲染时统一换算成像素。
// v4.0 扩展符号：
//   S=金色光源（任意色光晶均可点亮）; r/g/b=红/绿/蓝光源（向同色光晶供光）
//   T=任意色光晶; 1/2/3=红/绿/蓝光晶（只接受同色光，S 的金光不能点亮）
//   P/Q 与 U/V 为两对星门：光束进入其一，从另一扇同方向传出，光路分为两段
// v5.0「月潮」扩展符号：
//   C / D = 月潮镜（不可点击，每走一步自动翻面：奇数相位时 C/D 初始朝向取反）
//   M = 望月门（仅满月相位 phase=2 开启，其余相位阻挡光束）
//   N = 弦月门（仅上弦/下弦相位 phase=1 或 3 开启，其余相位阻挡光束）
//   phase = 0..3（新月/上弦/满月/下弦），由当前步数 moves % 4 得出

const SOURCE_COLORS = { S: 'gold', r: 'red', g: 'green', b: 'blue' };
const TARGET_COLORS = { T: null, '1': 'red', '2': 'green', '3': 'blue' };
const PORTAL_PAIRS = [['P', 'Q'], ['U', 'V']];

function mirrorSymbol(ch) {
  return (ch === 'A' || ch === 'C') ? '/' : '\\';
}

function isTideChar(ch) {
  return ch === 'C' || ch === 'D';
}

function isGateChar(ch) {
  return ch === 'M' || ch === 'N';
}

// 月门在给定月相下是否开启：M=望月门(满月 2)，N=弦月门(上弦 1 / 下弦 3)
function gateOpen(ch, phase) {
  const ph = ((phase | 0) % 4 + 4) % 4;
  if (ch === 'M') return ph === 2;
  if (ch === 'N') return ph === 1 || ph === 3;
  return false;
}

function normPhase(phase) {
  return ((phase | 0) % 4 + 4) % 4;
}

function cellKey(r, c) {
  return r + ',' + c;
}

function parseLevel(level) {
  const rows = level.rows;
  const H = rows.length;
  const W = rows[0].length;
  const cells = [];
  const mirrors = [];
  const targets = [];
  const sources = [];
  const tide = [];
  const gates = [];
  let source = null;
  const portalCells = {};
  for (let r = 0; r < H; r++) {
    const row = rows[r];
    const line = [];
    for (let c = 0; c < W; c++) {
      const ch = row.charAt(c);
      line.push(ch);
      if (ch === 'A' || ch === 'B') {
        mirrors.push({ r: r, c: c, init: mirrorSymbol(ch) });
      } else if (Object.prototype.hasOwnProperty.call(TARGET_COLORS, ch)) {
        targets.push({ r: r, c: c, key: cellKey(r, c), color: TARGET_COLORS[ch] });
      } else if (Object.prototype.hasOwnProperty.call(SOURCE_COLORS, ch)) {
        const src = { r: r, c: c, color: SOURCE_COLORS[ch] };
        sources.push(src);
        if (!source) source = { r: r, c: c };
      } else if (isTideChar(ch)) {
        tide.push({ r: r, c: c, key: cellKey(r, c), init: mirrorSymbol(ch) });
      } else if (isGateChar(ch)) {
        gates.push({ r: r, c: c, key: cellKey(r, c), ch: ch });
      } else if (ch === 'P' || ch === 'Q' || ch === 'U' || ch === 'V') {
        portalCells[ch] = { r: r, c: c, ch: ch };
      }
    }
    cells.push(line);
  }
  // 星门配对：P↔Q、U↔V；portalMap 记录每扇门传送到哪一扇门
  const portals = [];
  const portalMap = {};
  for (let i = 0; i < PORTAL_PAIRS.length; i++) {
    const a = portalCells[PORTAL_PAIRS[i][0]];
    const b = portalCells[PORTAL_PAIRS[i][1]];
    if (!a || !b) continue;
    portals.push({ a: a, b: b, pair: i });
    portalMap[cellKey(a.r, a.c)] = { r: b.r, c: b.c };
    portalMap[cellKey(b.r, b.c)] = { r: a.r, c: a.c };
  }
  // 共鸣镜：成对联动，点任一面两面一起转。links 为 [[keyA, keyB], ...]，key 形如 "r,c"。
  const linkGroups = [];
  const groupOf = {};
  if (Array.isArray(level.links)) {
    const mirrorKeys = {};
    for (let i = 0; i < mirrors.length; i++) mirrorKeys[cellKey(mirrors[i].r, mirrors[i].c)] = true;
    const seen = {};
    for (let g = 0; g < level.links.length; g++) {
      const raw = level.links[g];
      if (!Array.isArray(raw)) continue;
      const keys = [];
      for (let j = 0; j < raw.length; j++) {
        const k = raw[j];
        if (typeof k === 'string' && mirrorKeys[k] && !seen[k] && keys.indexOf(k) < 0) keys.push(k);
      }
      if (keys.length < 2) continue;
      const gi = linkGroups.length;
      linkGroups.push(keys);
      for (let j = 0; j < keys.length; j++) {
        groupOf[keys[j]] = gi;
        seen[keys[j]] = true;
      }
    }
  }
  return {
    id: level.id,
    name: level.name,
    hint: level.hint,
    par: level.par,
    H: H,
    W: W,
    rows: rows,
    cells: cells,
    mirrors: mirrors,
    targets: targets,
    sources: sources,
    source: source,
    tide: tide,
    gates: gates,
    hasTide: tide.length > 0 || gates.length > 0,
    portals: portals,
    portalMap: portalMap,
    linkGroups: linkGroups,
    groupOf: groupOf
  };
}

function initialStates(parsed) {
  const states = {};
  for (let i = 0; i < parsed.mirrors.length; i++) {
    const m = parsed.mirrors[i];
    states[cellKey(m.r, m.c)] = m.init;
  }
  return states;
}

function flipSymbol(sym) {
  return sym === '/' ? '\\' : '/';
}

function popcount(x) {
  let n = 0;
  while (x) {
    n += x & 1;
    x >>= 1;
  }
  return n;
}

/**
 * 每次「操作」可翻转的镜子集合：普通镜子是单个 key，共鸣镜是整组 key。
 * 顺序按镜子在网格中的出现顺序稳定排列，便于求解器枚举与提示。
 */
function actionsOf(parsed) {
  const actions = [];
  const handled = {};
  const groupOf = parsed.groupOf || {};
  const groups = parsed.linkGroups || [];
  for (let i = 0; i < parsed.mirrors.length; i++) {
    const m = parsed.mirrors[i];
    const key = cellKey(m.r, m.c);
    if (handled[key]) continue;
    const gi = Object.prototype.hasOwnProperty.call(groupOf, key) ? groupOf[key] : -1;
    if (gi >= 0 && groups[gi]) {
      const keys = groups[gi].slice();
      for (let k = 0; k < keys.length; k++) handled[keys[k]] = true;
      actions.push({ key: keys[0], keys: keys, group: gi });
    } else {
      handled[key] = true;
      actions.push({ key: key, keys: [key], group: -1 });
    }
  }
  return actions;
}

// 点击某面镜子时，实际需要一起翻转的 key 列表（普通镜子 1 个，共鸣镜 2 个）
function flipKeysFor(parsed, key) {
  if (parsed && parsed.groupOf && parsed.linkGroups) {
    const gi = Object.prototype.hasOwnProperty.call(parsed.groupOf, key) ? parsed.groupOf[key] : -1;
    if (gi >= 0 && parsed.linkGroups[gi]) return parsed.linkGroups[gi].slice();
  }
  if (parsed && parsed.mirrors) {
    for (let i = 0; i < parsed.mirrors.length; i++) {
      if (cellKey(parsed.mirrors[i].r, parsed.mirrors[i].c) === key) return [key];
    }
  }
  return [];
}

// 从 baseStates 出发，执行 actions 中 mask 选中的操作，返回新 states
function applyActionMask(parsed, baseStates, mask) {
  const actions = actionsOf(parsed);
  const st = {};
  for (let i = 0; i < parsed.mirrors.length; i++) {
    const m = parsed.mirrors[i];
    const k = cellKey(m.r, m.c);
    st[k] = baseStates && baseStates[k] ? baseStates[k] : mirrorSymbol(parsed.cells[m.r][m.c]);
  }
  for (let i = 0; i < actions.length; i++) {
    if (!((mask >> i) & 1)) continue;
    const keys = actions[i].keys;
    for (let j = 0; j < keys.length; j++) {
      st[keys[j]] = flipSymbol(st[keys[j]]);
    }
  }
  return st;
}

// 反射：屏幕坐标下 r 向下、c 向右
// "/" 镜面： (dr,dc) -> (-dc,-dr)     "\" 镜面： (dr,dc) -> (dc,dr)
function reflect(sym, dir) {
  const dr = dir[0];
  const dc = dir[1];
  if (sym === '/') return [-dc, -dr];
  return [dc, dr];
}

/**
 * 追踪全部光源（支持棱镜分光、星门传送、三色光谱）。
 * @param {object} parsed parseLevel 的返回值
 * @param {object} states { "r,c": '/' | '\\' }
 * @returns {{paths:number[][][], segments:object[], lit:object, litCount:number, allLit:boolean}}
 *   segments: [{ pts:number[][], color:'gold'|'red'|'green'|'blue', source:number }]
 */
function traceLevel(parsed, states, phase) {
  const H = parsed.H;
  const W = parsed.W;
  const cells = parsed.cells;
  const ph = normPhase(phase || 0);
  const tideOdd = (ph % 2) === 1;
  const targetByKey = {};
  const targets = parsed.targets;
  for (let i = 0; i < targets.length; i++) targetByKey[targets[i].key] = targets[i];

  let sources = parsed.sources;
  if (!sources || !sources.length) {
    sources = parsed.source ? [{ r: parsed.source.r, c: parsed.source.c, color: 'gold' }] : [];
  }
  const portalMap = parsed.portalMap || {};
  const segments = [];
  const lit = {};
  const litColors = {};
  let litCount = 0;

  for (let si = 0; si < sources.length; si++) {
    const src = sources[si];
    const srcColor = src.color || 'gold';
    const queue = [{ r: src.r, c: src.c, dir: [0, 1] }];
    const expanded = {};
    let guard = 0;

    while (queue.length > 0 && guard < 256) {
      guard++;
      const item = queue.shift();
      const startKey = item.r + ',' + item.c + ',' + item.dir[0] + ',' + item.dir[1];
      if (expanded[startKey]) continue;
      expanded[startKey] = true;

      let r = item.r;
      let c = item.c;
      let dr = item.dir[0];
      let dc = item.dir[1];
      let pts = [[r, c]];
      const seen = {};
      let steps = 0;

      while (steps < 300) {
        steps++;
        const stateKey = r + ',' + c + ',' + dr + ',' + dc;
        if (seen[stateKey]) break;
        seen[stateKey] = true;

        const nr = r + dr;
        const nc = c + dc;

        // 出界：画到棋盘边缘为止
        if (nr < 0 || nr >= H || nc < 0 || nc >= W) {
          pts.push([r + dr * 0.5, c + dc * 0.5]);
          break;
        }

        const ch = cells[nr][nc];

        if (ch === '#') {
          // 撞上礁石：画到礁石边缘
          pts.push([r + dr * 0.5, c + dc * 0.5]);
          break;
        }

        if (ch === 'A' || ch === 'B' || isTideChar(ch)) {
          pts.push([nr, nc]);
          let sym;
          if (isTideChar(ch)) {
            sym = mirrorSymbol(ch);
            if (tideOdd) sym = flipSymbol(sym);
          } else {
            sym = states[cellKey(nr, nc)] || mirrorSymbol(ch);
          }
          const next = reflect(sym, [dr, dc]);
          dr = next[0];
          dc = next[1];
          r = nr;
          c = nc;
          continue;
        }

        if (ch === '*') {
          // 分光棱镜：向两侧垂直方向各分出一束（颜色不变）
          pts.push([nr, nc]);
          queue.push({ r: nr, c: nc, dir: [-dc, dr] });
          queue.push({ r: nr, c: nc, dir: [dc, -dr] });
          break;
        }

        if (Object.prototype.hasOwnProperty.call(TARGET_COLORS, ch)) {
          pts.push([nr, nc]);
          const key = cellKey(nr, nc);
          const tg = targetByKey[key];
          const req = tg ? tg.color : TARGET_COLORS[ch];
          // T 接受任意色；1/2/3 只接受同色光（金光不能点亮三色光晶）
          if (req === null || req === undefined || req === srcColor) {
            if (!lit[key]) {
              lit[key] = true;
              litColors[key] = srcColor;
              litCount++;
            } else if (litColors[key] !== 'mixed' && litColors[key] !== srcColor) {
              litColors[key] = 'mixed';
            }
          }
          break;
        }

        if (Object.prototype.hasOwnProperty.call(portalMap, cellKey(nr, nc))) {
          // 星门：当前段画到入口，下一段从另一扇门中心沿原方向继续
          pts.push([nr, nc]);
          const other = portalMap[cellKey(nr, nc)];
          segments.push({ pts: pts, color: srcColor, source: si });
          pts = [[other.r, other.c]];
          r = other.r;
          c = other.c;
          continue;
        }

        if (isGateChar(ch)) {
          if (!gateOpen(ch, ph)) {
            pts.push([r + dr * 0.5, c + dc * 0.5]);
            break;
          }
          pts.push([nr, nc]);
          r = nr;
          c = nc;
          continue;
        }

        // 空地 / 星门残门（未配对时视作阻挡） / 其他
        if (ch === 'P' || ch === 'Q' || ch === 'U' || ch === 'V') break;
        r = nr;
        c = nc;
      }

      if (pts.length >= 2) segments.push({ pts: pts, color: srcColor, source: si });
    }
  }

  const paths = [];
  for (let i = 0; i < segments.length; i++) paths.push(segments[i].pts);
  const allLit = targets.length > 0 && litCount === targets.length;
  return { paths: paths, segments: segments, lit: lit, litColors: litColors, litCount: litCount, allLit: allLit, phase: ph };
}

function starsForMoves(moves, par) {
  if (moves <= par) return 3;
  if (moves <= par + 2) return 2;
  return 1;
}

function pathLength(pts) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) {
    const dr = pts[i][0] - pts[i - 1][0];
    const dc = pts[i][1] - pts[i - 1][1];
    len += Math.sqrt(dr * dr + dc * dc);
  }
  return len;
}

/**
 * 提示：从当前镜面状态出发，找「还需的操作次数最少」以及其中一步该点的镜子。
 * 思路：按操作枚举（普通镜 1 面；共鸣镜 2 面一起算 1 步），关卡操作数 ≤ 11，最多 2048 次光路追踪。
 * @returns {{key:string, keys:string[], remaining:number}|null}
 */
function stateBitsKey(parsed, states, phase) {
  let key = String(normPhase(phase));
  const ms = parsed.mirrors;
  for (let i = 0; i < ms.length; i++) {
    const k = cellKey(ms[i].r, ms[i].c);
    const s = states && states[k] ? states[k] : mirrorSymbol(parsed.cells[ms[i].r][ms[i].c]);
    key += s === '/' ? '1' : '0';
  }
  return key;
}

// 执行一步操作：翻转 action 对应镜面（含共鸣组），月相自动推进 1 格；月潮镜由相位推导，不写入 states
function applyMove(parsed, states, action) {
  const next = {};
  for (const k in states) if (Object.prototype.hasOwnProperty.call(states, k)) next[k] = states[k];
  const keys = action.keys || [action.key];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k in next) next[k] = flipSymbol(next[k]);
  }
  return next;
}

/**
 * 月潮关卡的最短解搜索：状态 = 普通镜面组合 + 月相（0..3）。
 * 每步自动推进月相，最短步数由 BFS 保证；返回的 actions 为 Action 对象数组。
 * maxDepth 默认 14，maxNodes 默认 200000，避免异常关卡卡死。
 */
function bfsSolve(parsed, startStates, startPhase, maxDepth, maxNodes) {
  const startPh = normPhase(startPhase || 0);
  const actions = actionsOf(parsed);
  const limit = maxDepth == null ? 14 : maxDepth;
  const cap = maxNodes == null ? 200000 : maxNodes;
  if (traceLevel(parsed, startStates, startPh).allLit) return { remaining: 0, actions: [] };
  const visited = {};
  const startKey = stateBitsKey(parsed, startStates, startPh);
  visited[startKey] = true;
  // 队列节点：{ st, ph, depth, first, path }
  const queue = [{ st: startStates, ph: startPh, depth: 0, first: null, path: [] }];
  let head = 0;
  let nodes = 0;
  while (head < queue.length && nodes < cap) {
    const cur = queue[head++];
    nodes++;
    if (cur.depth >= limit) continue;
    for (let i = 0; i < actions.length; i++) {
      const act = actions[i];
      const nst = applyMove(parsed, cur.st, act);
      const nph = (cur.ph + 1) % 4;
      const nk = stateBitsKey(parsed, nst, nph);
      if (visited[nk]) continue;
      visited[nk] = true;
      const first = cur.first || act;
      const npath = cur.path.concat([act]);
      if (traceLevel(parsed, nst, nph).allLit) {
        return { remaining: cur.depth + 1, actions: npath };
      }
      queue.push({ st: nst, ph: nph, depth: cur.depth + 1, first: first, path: npath });
    }
  }
  return null;
}

function findHint(parsed, states, phase) {
  const actions = actionsOf(parsed);
  if (parsed.hasTide) {
    const sol = bfsSolve(parsed, states, phase || 0);
    if (!sol || !sol.actions.length) return null;
    const first = sol.actions[0];
    return { key: first.key, keys: (first.keys || [first.key]).slice(), remaining: sol.remaining };
  }
  const n = actions.length;
  let best = null;
  const total = 1 << n;
  for (let mask = 0; mask < total; mask++) {
    const flips = popcount(mask);
    if (best && flips >= best.length) continue;
    const st = applyActionMask(parsed, states, mask);
    if (traceLevel(parsed, st).allLit) {
      const chosen = [];
      for (let i = 0; i < n; i++) {
        if ((mask >> i) & 1) chosen.push(actions[i]);
      }
      best = chosen;
    }
  }
  if (!best || !best.length) return null;
  return { key: best[0].key, keys: best[0].keys.slice(), remaining: best.length };
}

module.exports = {
  cellKey: cellKey,
  mirrorSymbol: mirrorSymbol,
  isTideChar: isTideChar,
  isGateChar: isGateChar,
  gateOpen: gateOpen,
  normPhase: normPhase,
  applyMove: applyMove,
  bfsSolve: bfsSolve,
  stateBitsKey: stateBitsKey,
  flipSymbol: flipSymbol,
  popcount: popcount,
  actionsOf: actionsOf,
  flipKeysFor: flipKeysFor,
  applyActionMask: applyActionMask,
  parseLevel: parseLevel,
  initialStates: initialStates,
  reflect: reflect,
  traceLevel: traceLevel,
  starsForMoves: starsForMoves,
  pathLength: pathLength,
  findHint: findHint
};