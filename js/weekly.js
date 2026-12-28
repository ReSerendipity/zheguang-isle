// 折光小岛 · 「每周试炼」题池（8 期轮换，每周一 00:00 换题；星门 / 三色 / 共鸣镜综合专家题）
// 每道题均由构造式生成器产出并经操作级求解器验证：初始 0 点亮、唯一最优解、par 6–8、全部机制均参与最优光路。
// 8 期机制分布：星门 4 期、三色 4 期，其中 5 期含共鸣镜对（含终试全机制综合题）。
const DAY_MS = 86400000;

const EPOCH = '2026-12-14'; // 周一

const levels = [
  {
    "name": "星门·初潮",
    "hint": "星门折跃 + 分光棱镜，先规划跃迁落点",
    "par": 6,
    "rows": [
      "..P...T",
      ".......",
      "...B..*",
      ".....T.",
      "...AAAB",
      "....Q..",
      ".....#.",
      "S.B....",
      "......."
    ],
    "links": []
  },
  {
    "name": "星门·双钥",
    "hint": "星门、棱镜与一对共鸣镜同时登场",
    "par": 6,
    "rows": [
      ".....T.",
      ".....*A",
      "...T.B.",
      ".....QB",
      "....BA.",
      "......B",
      ".....AP",
      ".#.....",
      "S...B.#"
    ],
    "links": [
      [
        "8,4",
        "1,6"
      ]
    ]
  },
  {
    "name": "星门·远眺",
    "hint": "两扇星门接力，注意光束的出口方向",
    "par": 6,
    "rows": [
      "V..AT..",
      "...A*..",
      ".A....P",
      "#......",
      "S.A....",
      "BU.....",
      "Q......",
      ".#..T..",
      "..A...B"
    ],
    "links": []
  },
  {
    "name": "三色·初虹",
    "hint": "红绿蓝三束光，别让异色互相阻挡",
    "par": 6,
    "rows": [
      "1.*.A3.",
      "r.B....",
      ".2A#.*A",
      ".....3.",
      "g.*..B.",
      "..A21..",
      ".......",
      "b.....B",
      "..#...."
    ],
    "links": []
  },
  {
    "name": "三色·共颤",
    "hint": "三色光源 + 一对共鸣镜，双线并进",
    "par": 6,
    "rows": [
      "..#....",
      "r...A#.",
      ".A.A..B",
      "2*2....",
      "g..B...",
      "..3....",
      "3*BBB..",
      "bB.....",
      ".1.*..1"
    ],
    "links": [
      [
        "7,1",
        "6,2"
      ]
    ]
  },
  {
    "name": "星门·回响",
    "hint": "星门与两对共鸣镜，先拆解第一束光",
    "par": 6,
    "rows": [
      "A.A.P..",
      ".......",
      "AA.T...",
      "BBA*...",
      ".......",
      "QT.B...",
      "..#..#.",
      "S...B..",
      "......."
    ],
    "links": [
      [
        "3,0",
        "5,3"
      ],
      [
        "2,1",
        "2,0"
      ]
    ]
  },
  {
    "name": "三色·跃迁",
    "hint": "三色光源穿过两扇星门，重排整条光路",
    "par": 8,
    "rows": [
      "Q.....A",
      "r...PBB",
      ".2.*2..",
      ".......",
      "gU3AA.1",
      "3*B....",
      "..V.B..",
      "bB##...",
      "1....*A"
    ],
    "links": []
  },
  {
    "name": "万象·终试",
    "hint": "星门、三色与共鸣镜全机制终试",
    "par": 6,
    "rows": [
      ".......",
      "r....P.",
      ".Q....A",
      ".BAB.1.",
      "gBU....",
      "..3*..B",
      ".A*.V.#",
      "bB31..#",
      ".2..*.2"
    ],
    "links": [
      [
        "7,1",
        "2,6"
      ]
    ]
  }
];

function pad2(n) {
  return n < 10 ? '0' + n : '' + n;
}
function isDateStr(s) {
  return typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s);
}
function parseUtc(dateStr) {
  const p = dateStr.split('-');
  return Date.UTC(+p[0], +p[1] - 1, +p[2]);
}
function fmtUtc(ms) {
  const d = new Date(ms);
  return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
}
function shiftDateStr(dateStr, deltaDays) {
  return fmtUtc(parseUtc(dateStr) + deltaDays * DAY_MS);
}
function mondayOf(dateStr) {
  const ms = parseUtc(dateStr);
  const dow = new Date(ms).getUTCDay(); // 0 周天 .. 6 周六
  const off = (dow + 6) % 7;
  return fmtUtc(ms - off * DAY_MS);
}
function md(dateStr) {
  const p = dateStr.split('-');
  return +p[1] + '/' + +p[2];
}

// 返回某一天所属周的固定信息：key 为该周周一日期；issue 从 1 起；puzzleIndex 在 8 道题里轮换
function weekInfo(dateStr) {
  const day = isDateStr(dateStr) ? dateStr : EPOCH;
  const start = mondayOf(day);
  const idx = Math.round((parseUtc(start) - parseUtc(EPOCH)) / (7 * DAY_MS));
  const end = shiftDateStr(start, 6);
  const puzzleIndex = ((idx % levels.length) + levels.length) % levels.length;
  return {
    key: start,
    start: start,
    end: end,
    label: md(start) + '–' + md(end),
    index: idx,
    issue: Math.max(1, idx + 1),
    puzzleIndex: puzzleIndex
  };
}

// 读取某一周的当前最佳与连续试炼周数（当前周未挑战时，连续周数从上周往前算）
function summary(progress, todayStr) {
  const info = weekInfo(todayStr);
  const w = progress && progress.weekly && typeof progress.weekly === 'object' ? progress.weekly : {};
  const weeks = w.weeks && typeof w.weeks === 'object' ? w.weeks : {};
  const rec = weeks[info.key] || null;
  let cur = rec ? info.key : shiftDateStr(info.key, -7);
  let streak = 0;
  while (weeks[cur] && streak < 52) {
    streak++;
    cur = shiftDateStr(cur, -7);
  }
  return {
    key: info.key,
    start: info.start,
    end: info.end,
    label: info.label,
    issue: info.issue,
    puzzleIndex: info.puzzleIndex,
    level: levels[info.puzzleIndex],
    cleared: !!rec,
    stars: rec ? rec.stars : 0,
    moves: rec ? rec.moves : 0,
    streak: streak,
    totalWeeks: Object.keys(weeks).length
  };
}

// 记录一次本周试炼通关：保留本周最佳（星高优先、同步数少优先），更新连续周数，只保留最近 52 周
function recordWeekly(weekly, weekKey, stars, moves, now) {
  const w = weekly && typeof weekly === 'object' ? weekly : {};
  if (!w.weeks || typeof w.weeks !== 'object') w.weeks = {};
  let newBest = false;
  const prev = w.weeks[weekKey];
  if (!prev || stars > prev.stars || (stars === prev.stars && moves < prev.moves)) {
    w.weeks[weekKey] = {
      stars: stars,
      moves: moves,
      at: typeof now === 'number' ? now : 0
    };
    newBest = true;
  }
  w.last = weekKey;
  const keys = Object.keys(w.weeks).sort();
  if (keys.length > 52) {
    for (let i = 0; i < keys.length - 52; i++) delete w.weeks[keys[i]];
  }
  let streak = 0;
  let cur = weekKey;
  while (w.weeks[cur] && streak < 52) {
    streak++;
    cur = shiftDateStr(cur, -7);
  }
  w.streak = streak;
  return {
    newBest: newBest,
    streak: streak,
    weeksCleared: Object.keys(w.weeks).length,
    record: w.weeks[weekKey]
  };
}

module.exports = {
  EPOCH: EPOCH,
  levels: levels,
  weekInfo: weekInfo,
  summary: summary,
  recordWeekly: recordWeekly,
  mondayOf: mondayOf,
  shiftDateStr: shiftDateStr
};
