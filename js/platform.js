// 折光小岛 · 平台适配层
// 同一份游戏代码同时运行在「抖音小游戏（tt 运行时）」与「H5 浏览器」中。
// 对上层只暴露：canvas / ctx / cssW / cssH / dpr / safeTop
//                 onTap(cb) / storageGet / storageSet / vibrate / raf / now

function createPlatform() {
  var isTT = typeof tt !== 'undefined' && tt && typeof tt.createCanvas === 'function';

  if (isTT) {
    var sys = {};
    try {
      sys = tt.getSystemInfoSync ? tt.getSystemInfoSync() || {} : {};
    } catch (e) {
      sys = {};
    }
    var canvas = tt.createCanvas();
    var cssW = sys.windowWidth || canvas.width || 375;
    var cssH = sys.windowHeight || canvas.height || 667;
    var dpr = Math.min(sys.pixelRatio || 1, 3);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    var ctx = canvas.getContext('2d');
    var safeTop = 0;
    try {
      if (sys.safeArea && typeof sys.safeArea.top === 'number') safeTop = sys.safeArea.top;
    } catch (e) {}

    return {
      isMiniGame: true,
      canvas: canvas,
      ctx: ctx,
      cssW: cssW,
      cssH: cssH,
      dpr: dpr,
      safeTop: safeTop,
      onTap: function (cb) {
        var lastAt = 0;
        var lastX = -999;
        var lastY = -999;
        tt.onTouchStart(function (evt) {
          var t =
            (evt.changedTouches && evt.changedTouches[0]) ||
            (evt.touches && evt.touches[0]);
          if (!t) return;
          var x = typeof t.clientX === 'number' ? t.clientX : (typeof t.x === 'number' ? t.x : t.screenX);
          var y = typeof t.clientY === 'number' ? t.clientY : (typeof t.y === 'number' ? t.y : t.screenY);
          // 去重：部分运行环境 / 模拟器会在极短时间内对同一点重复派发 touchstart，
          // 150ms 内同一位置的重复事件只响应一次，避免一次点击被当成两次
          var now = Date.now();
          if (now - lastAt < 150 && Math.abs(x - lastX) < 3 && Math.abs(y - lastY) < 3) return;
          lastAt = now;
          lastX = x;
          lastY = y;
          cb(x, y);
        });
      },
      onResize: null,
      onKey: null,
      storageGet: function (key) {
        try {
          var v = tt.getStorageSync(key);
          return typeof v === 'string' ? v : '';
        } catch (e) {
          return '';
        }
      },
      storageSet: function (key, value) {
        try {
          tt.setStorageSync(key, value);
        } catch (e) {}
      },
      clipboardSet: function (text) {
        try {
          if (tt.setClipboardData) {
            tt.setClipboardData({ data: String(text) });
            return true;
          }
        } catch (e) {}
        return false;
      },
      vibrate: function (kind) {
        try {
          if (tt.vibrateShort) tt.vibrateShort({ type: kind === 'heavy' || kind === 'success' ? 'heavy' : 'light' });
        } catch (e) {}
      },
      raf: function (cb) {
        if (typeof requestAnimationFrame === 'function') return requestAnimationFrame(cb);
        return setTimeout(function () { cb(Date.now()); }, 16);
      },
      now: function () {
        return Date.now();
      }
    };
  }

  // ---------- H5 浏览器 ----------
  var stage = document.getElementById('stage');
  var hCanvas = document.getElementById('game');
  var hCtx = hCanvas.getContext('2d');
  try { hCtx.imageSmoothingEnabled = true; hCtx.imageSmoothingQuality = 'high'; } catch (e) {}
  var size = { w: 375, h: 667, dpr: 1 };
  var resizeCbs = [];

  function measure() {
    var rect = stage.getBoundingClientRect();
    var w = Math.max(240, Math.round(rect.width));
    var h = Math.max(360, Math.round(rect.height));
    // 4.4 画质：1x 桌面屏也按 2x 超采样渲染，文字与光束边缘更锐利（上限 3x）
    var pd = Math.min(Math.max(window.devicePixelRatio || 1, 2), 3);
    size.w = w;
    size.h = h;
    size.dpr = pd;
    hCanvas.width = Math.round(w * pd);
    hCanvas.height = Math.round(h * pd);
  }
  measure();

  var hPlatform = {
    isMiniGame: false,
    canvas: hCanvas,
    ctx: hCtx,
    get cssW() { return size.w; },
    get cssH() { return size.h; },
    get dpr() { return size.dpr; },
    safeTop: 0,
    onTap: function (cb) {
      hCanvas.addEventListener('pointerdown', function (evt) {
        evt.preventDefault();
        var rect = hCanvas.getBoundingClientRect();
        var sx = rect.width ? (size.w / rect.width) : 1;
        var sy = rect.height ? (size.h / rect.height) : 1;
        cb((evt.clientX - rect.left) * sx, (evt.clientY - rect.top) * sy);
      }, { passive: false });
    },
    onResize: function (cb) {
      resizeCbs.push(cb);
      window.addEventListener('resize', function () {
        measure();
        for (var i = 0; i < resizeCbs.length; i++) resizeCbs[i]();
      });
    },
    onKey: function (cb) {
      if (typeof window === 'undefined' || !cb) return;
      window.addEventListener('keydown', function (evt) {
        if (evt.metaKey || evt.ctrlKey || evt.altKey) return;
        var k = evt.key || '';
        var map = {
          'ArrowUp': 'up', 'ArrowDown': 'down', 'ArrowLeft': 'left', 'ArrowRight': 'right',
          'w': 'up', 'W': 'up', 's': 'down', 'S': 'down', 'a': 'left', 'A': 'left', 'd': 'right', 'D': 'right',
          'Enter': 'enter', ' ': 'space', 'Spacebar': 'space', 'Escape': 'escape',
          'z': 'undo', 'Z': 'undo', 'u': 'undo', 'U': 'undo',
          'h': 'hint', 'H': 'hint', 'r': 'reset', 'R': 'reset',
          'm': 'mute', 'M': 'mute', 'p': 'settings', 'P': 'settings', '?': 'help'
        };
        var key = map[k];
        if (!key) return;
        evt.preventDefault();
        cb(key, evt);
      });
    },
    storageGet: function (key) {
      try {
        var v = window.localStorage.getItem(key);
        return v == null ? '' : String(v);
      } catch (e) {
        return '';
      }
    },
    storageSet: function (key, value) {
      try {
        window.localStorage.setItem(key, value);
      } catch (e) {}
    },
    clipboardSet: function (text) {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          var p = navigator.clipboard.writeText(String(text));
          if (p && p.catch) p.catch(function () {});
          return true;
        }
      } catch (e) {}
      try {
        var ta = document.createElement('textarea');
        ta.value = String(text);
        ta.setAttribute('readonly', 'readonly');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '0';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        ta.setSelectionRange(0, ta.value.length);
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return !!ok;
      } catch (e) {
        return false;
      }
    },
    vibrate: function (kind) {
      try {
        if (!navigator.vibrate) return;
        if (kind === 'success') navigator.vibrate([10, 28, 16]);
        else if (kind === 'heavy') navigator.vibrate(16);
        else navigator.vibrate(8);
      } catch (e) {}
    },
    raf: function (cb) {
      return window.requestAnimationFrame(cb);
    },
    now: function () {
      return Date.now();
    }
  };
  return hPlatform;
}

module.exports = { createPlatform: createPlatform };