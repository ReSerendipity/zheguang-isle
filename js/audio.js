// 折光小岛 · 合成音效与背景音乐（纯 WebAudio 合成，无任何外部音频文件）
// 兼容：H5（window.AudioContext / webkitAudioContext）与抖音小游戏（tt.createWebAudioContext）。
// 4.3：新增音效/音乐独立音量、轻量压缩器、星门/三色/章节/开关音效、挑战关配乐；
//       若运行环境不支持 WebAudio，则全部方法静默降级为空操作，不影响游戏逻辑。

function createAudio(platform) {
  var ctx = null;
  var master = null;
  var comp = null;
  var sfxBus = null;
  var musicBus = null;
  var muted = false;
  var unlocked = false;
  var failed = false;
  var nextNoteAt = 0;
  var stepIndex = 0;
  var sfxVol = 0.8;
  var musicVol = 0.55;

  function clamp01(v) {
    var n = typeof v === 'number' && isFinite(v) ? v : 0;
    return n < 0 ? 0 : (n > 1 ? 1 : n);
  }

  function mtof(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  function setGain(param, value, now) {
    if (!param) return;
    try {
      if (param.setTargetAtTime) param.setTargetAtTime(value, now, 0.03);
      else param.value = value;
    } catch (e) {
      try { param.value = value; } catch (e2) {}
    }
  }

  function applyGains(immediate) {
    if (!ctx) return;
    var now = ctx.currentTime || 0;
    try {
      if (immediate || !master.gain.setTargetAtTime) {
        master.gain.value = muted ? 0 : 0.9;
        sfxBus.gain.value = 0.62 * sfxVol;
        musicBus.gain.value = 0.62 * musicVol;
      } else {
        setGain(master.gain, muted ? 0 : 0.9, now);
        setGain(sfxBus.gain, 0.62 * sfxVol, now);
        setGain(musicBus.gain, 0.62 * musicVol, now);
      }
    } catch (e) {}
  }

  function build() {
    if (ctx || failed) return ctx;
    try {
      if (platform && platform.isMiniGame) {
        if (typeof tt !== 'undefined' && tt && typeof tt.createWebAudioContext === 'function') {
          ctx = tt.createWebAudioContext();
        }
      } else if (typeof window !== 'undefined') {
        var AC = window.AudioContext || window.webkitAudioContext;
        if (AC) ctx = new AC();
      }
      if (!ctx) {
        failed = true;
        return null;
      }
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      // 轻量总线压缩：多音叠加时防止破音，让小游戏外放更干净
      try {
        if (typeof ctx.createDynamicsCompressor === 'function') {
          comp = ctx.createDynamicsCompressor();
          comp.threshold.value = -18;
          comp.knee.value = 22;
          comp.ratio.value = 4;
          comp.attack.value = 0.004;
          comp.release.value = 0.24;
          master.connect(comp);
          comp.connect(ctx.destination);
        } else {
          master.connect(ctx.destination);
        }
      } catch (e) {
        comp = null;
        try { master.connect(ctx.destination); } catch (e2) {}
      }
      sfxBus = ctx.createGain();
      sfxBus.gain.value = 0.62 * sfxVol;
      sfxBus.connect(master);
      musicBus = ctx.createGain();
      musicBus.gain.value = 0.62 * musicVol;
      musicBus.connect(master);
    } catch (e) {
      ctx = null;
      failed = true;
    }
    return ctx;
  }

  function tone(bus, freq, startAt, dur, type, peak, glideTo) {
    try {
      if (!ctx || !bus) return;
      var o = ctx.createOscillator();
      var g = ctx.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(freq, startAt);
      if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, startAt + dur * 0.7);
      g.gain.setValueAtTime(0.0001, startAt);
      g.gain.exponentialRampToValueAtTime(peak || 0.12, startAt + 0.016);
      g.gain.exponentialRampToValueAtTime(0.0001, startAt + dur);
      o.connect(g);
      g.connect(bus);
      o.start(startAt);
      o.stop(startAt + dur + 0.04);
    } catch (e) {}
  }

  // 短促噪声感的风声：用快速下滑的三角波 + 高频泛音模拟
  function whoosh(bus, startAt, dur, f0, f1, peak) {
    tone(bus, f0, startAt, dur, 'sine', peak, f1);
    tone(bus, f0 * 1.5, startAt + 0.02, dur * 0.72, 'triangle', (peak || 0.1) * 0.45, f1 * 1.4);
  }

  // ---------------- 背景音乐：五声音阶琶音 + 低音铺底 ----------------
  // 0 表示休止。音高为 MIDI 值（A3=57, C4=60, D4=62, E4=64, G4=67, A4=69, C5=72, D5=74, E5=76）
  var MOODS = {
    title: {
      step: 0.86, dur: 2.1, peak: 0.075, padEvery: 16, padNote: 45, padPeak: 0.05,
      pattern: [57, 64, 69, 72, 67, 64, 62, 64, 57, 69, 72, 76, 74, 69, 67, 64]
    },
    play: {
      step: 0.64, dur: 1.3, peak: 0.052, padEvery: 16, padNote: 45, padPeak: 0.032,
      pattern: [69, 0, 72, 74, 0, 69, 76, 72, 0, 69, 67, 0, 64, 69, 0, 72]
    },
    daily: {
      step: 0.72, dur: 1.5, peak: 0.056, padEvery: 16, padNote: 50, padPeak: 0.036,
      pattern: [74, 0, 76, 72, 0, 69, 72, 0, 76, 74, 0, 69, 67, 64, 67, 0]
    },
    challenge: {
      step: 0.56, dur: 1.15, peak: 0.058, padEvery: 12, padNote: 52, padPeak: 0.038,
      pattern: [76, 0, 79, 76, 72, 0, 74, 76, 0, 79, 81, 0, 76, 74, 72, 0]
    },
    finale: {
      step: 0.78, dur: 2.4, peak: 0.08, padEvery: 8, padNote: 48, padPeak: 0.05,
      pattern: [57, 64, 69, 72, 76, 72, 69, 64]
    }
  };

  function tick(mood) {
    if (!ctx || muted || musicVol <= 0.001) {
      if (muted || musicVol <= 0.001) nextNoteAt = 0;
      return;
    }
    if (ctx.state && ctx.state !== 'running') return;
    var nowS = ctx.currentTime;
    if (!nextNoteAt || nextNoteAt < nowS - 1) nextNoteAt = nowS + 0.2;
    if (nowS < nextNoteAt) return;
    var cfg = MOODS[mood] || MOODS.title;
    var idx = stepIndex % cfg.pattern.length;
    var note = cfg.pattern[idx];
    var t0 = nowS + 0.02;
    try {
      if (note > 0) {
        tone(musicBus, mtof(note), t0, cfg.dur, 'sine', cfg.peak);
        // 轻轻叠一层高八度泛音，声音更通透
        tone(musicBus, mtof(note + 12), t0, cfg.dur * 0.6, 'sine', cfg.peak * 0.22);
      }
      if (cfg.padEvery && stepIndex % cfg.padEvery === 0) {
        tone(musicBus, mtof(cfg.padNote), t0, cfg.step * cfg.padEvery * 0.96, 'triangle', cfg.padPeak);
        tone(musicBus, mtof(cfg.padNote + 7), t0, cfg.step * cfg.padEvery * 0.9, 'sine', cfg.padPeak * 0.5);
      }
    } catch (e) {}
    stepIndex++;
    nextNoteAt = t0 + cfg.step * (0.95 + Math.random() * 0.1);
  }

  function play(name) {
    if (muted || sfxVol <= 0.001) return;
    if (!build()) return;
    if (ctx.state === 'suspended' && unlocked && ctx.resume) {
      try { ctx.resume(); } catch (e) {}
    }
    var t0 = ctx.currentTime + 0.012;
    try {
      if (name === 'ui') {
        tone(sfxBus, 600, t0, 0.09, 'triangle', 0.12, 820);
      } else if (name === 'toggle') {
        tone(sfxBus, 720, t0, 0.07, 'triangle', 0.1, 900);
      } else if (name === 'tap' || name === 'move') {
        tone(sfxBus, 470, t0, 0.11, 'triangle', 0.16, 700);
        tone(sfxBus, 1180, t0 + 0.015, 0.07, 'sine', 0.06);
        tone(sfxBus, 2350, t0 + 0.03, 0.05, 'sine', 0.025);
      } else if (name === 'hint') {
        tone(sfxBus, 660, t0, 0.16, 'sine', 0.11, 720);
        tone(sfxBus, 990, t0 + 0.1, 0.24, 'sine', 0.11);
        tone(sfxBus, 1320, t0 + 0.2, 0.3, 'sine', 0.06);
      } else if (name === 'light') {
        tone(sfxBus, 880, t0, 0.34, 'sine', 0.12);
        tone(sfxBus, 1320, t0 + 0.06, 0.42, 'sine', 0.1);
        tone(sfxBus, 1760, t0 + 0.12, 0.36, 'sine', 0.05);
      } else if (name === 'portal') {
        whoosh(sfxBus, t0, 0.32, 320, 1240, 0.11);
        tone(sfxBus, 1568, t0 + 0.19, 0.26, 'sine', 0.07);
        tone(sfxBus, 2093, t0 + 0.24, 0.2, 'sine', 0.035);
      } else if (name === 'color') {
        tone(sfxBus, 1046.5, t0, 0.3, 'sine', 0.075);
        tone(sfxBus, 1318.5, t0 + 0.05, 0.32, 'sine', 0.07);
        tone(sfxBus, 1568, t0 + 0.1, 0.36, 'sine', 0.06);
      } else if (name === 'chapter') {
        var cn = [392, 523.25, 659.25, 783.99];
        for (var ci = 0; ci < cn.length; ci++) {
          tone(sfxBus, cn[ci], t0 + ci * 0.09, 0.8, 'triangle', 0.075);
          tone(sfxBus, cn[ci] * 2, t0 + ci * 0.09, 0.5, 'sine', 0.024);
        }
      } else if (name === 'star') {
        tone(sfxBus, 1318.5, t0, 0.26, 'triangle', 0.09);
        tone(sfxBus, 1975.5, t0 + 0.03, 0.2, 'sine', 0.04);
      } else if (name === 'clear') {
        var notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        for (var i = 0; i < notes.length; i++) {
          tone(sfxBus, notes[i], t0 + i * 0.085, 0.62, 'triangle', 0.13);
          tone(sfxBus, notes[i] * 2, t0 + i * 0.085, 0.3, 'sine', 0.03);
        }
        tone(sfxBus, 1568, t0 + 0.44, 0.9, 'sine', 0.06);
      } else if (name === 'finale') {
        var chord = [261.63, 329.63, 392, 523.25, 659.25];
        for (var j = 0; j < chord.length; j++) {
          tone(sfxBus, chord[j], t0 + j * 0.07, 1.9, 'triangle', 0.09);
        }
        var arp = [523.25, 659.25, 783.99, 1046.5, 1318.5];
        for (var k = 0; k < arp.length; k++) {
          tone(sfxBus, arp[k], t0 + 0.55 + k * 0.11, 1.2, 'sine', 0.07);
        }
      } else if (name === 'undo') {
        tone(sfxBus, 420, t0, 0.1, 'triangle', 0.12, 320);
        tone(sfxBus, 300, t0 + 0.05, 0.12, 'sine', 0.07);
      } else if (name === 'achv') {
        var bell = [783.99, 987.77, 1174.66];
        for (var b = 0; b < bell.length; b++) {
          tone(sfxBus, bell[b], t0 + b * 0.085, 0.5, 'triangle', 0.085);
          tone(sfxBus, bell[b] * 2, t0 + b * 0.085, 0.32, 'sine', 0.028);
        }
      } else if (name === 'deny') {
        tone(sfxBus, 300, t0, 0.16, 'triangle', 0.12, 220);
      }
    } catch (e) {}
  }

  function unlock() {
    unlocked = true;
    if (!build()) return;
    if (ctx.state === 'suspended' && ctx.resume) {
      try {
        var p = ctx.resume();
        if (p && p.catch) p.catch(function () {});
      } catch (e) {}
    }
    applyGains(true);
    nextNoteAt = 0;
  }

  function setMuted(m) {
    muted = !!m;
    applyGains(false);
    nextNoteAt = 0;
    return muted;
  }

  function setVolumes(sfx, music) {
    sfxVol = clamp01(sfx);
    musicVol = clamp01(music);
    applyGains(false);
    nextNoteAt = 0;
    return getState();
  }

  function getState() {
    return {
      muted: muted,
      sfx: sfxVol,
      music: musicVol,
      unlocked: unlocked,
      supported: isSupported(),
      compressor: !!comp
    };
  }

  function isSupported() {
    return !failed && (!!ctx || typeof window !== 'undefined' || (typeof tt !== 'undefined' && tt && typeof tt.createWebAudioContext === 'function'));
  }

  return {
    unlock: unlock,
    play: play,
    tick: tick,
    setMuted: setMuted,
    setVolumes: setVolumes,
    getState: getState,
    isMuted: function () { return muted; },
    isSupported: isSupported
  };
}

module.exports = { createAudio: createAudio };