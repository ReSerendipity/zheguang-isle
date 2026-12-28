// 折光小岛 · H5 单文件打包脚本
// 把 game/js 下的 CommonJS 模块打成一个完全自包含的 dist-h5/index.html（无任何外部依赖）
// 用法：node tools/bundle_h5.mjs
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const outDir = path.join(root, 'dist-h5');
const files = ['levels.js', 'daily.js', 'weekly.js', 'challenge.js', 'tide.js', 'lore.js', 'logic.js', 'platform.js', 'audio.js', 'achv.js', 'render.js', 'main.js'];

const parts = [];
parts.push('(function () {');
parts.push('  "use strict";');
parts.push('  var __modules = {};');
parts.push('  var __cache = {};');
parts.push('  function __require(p) {');
parts.push('    var id = String(p).replace(/^.*\\//, "");');
parts.push('    if (__cache[id]) return __cache[id].exports;');
parts.push('    var m = { exports: {} };');
parts.push('    __cache[id] = m;');
parts.push('    __modules[id](m, m.exports, __require);');
parts.push('    return m.exports;');
parts.push('  }');

for (const f of files) {
  const src = fs.readFileSync(path.join(root, 'js', f), 'utf8');
  if (src.includes('</' + 'script')) {
    throw new Error('module contains closing script tag: ' + f);
  }
  parts.push('  __modules["' + f + '"] = function (module, exports, require) {');
  parts.push(src);
  parts.push('  };');
}
parts.push('  __require("main.js");');
parts.push('})();');

const bundle = parts.join('\n');

const html = `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#040814">
<title>折光小岛 · 抖音小游戏（H5 体验版）</title>
<style>
  html, body {
    margin: 0;
    padding: 0;
    height: 100%;
    background: #03060e;
    background-image:
      radial-gradient(circle at 50% 16%, rgba(52, 92, 170, 0.34) 0%, rgba(10, 22, 50, 0.12) 36%, rgba(3, 6, 14, 0) 66%),
      radial-gradient(circle at 12% 82%, rgba(52, 110, 150, 0.16) 0%, rgba(3, 6, 14, 0) 52%),
      radial-gradient(circle at 88% 74%, rgba(112, 74, 170, 0.14) 0%, rgba(3, 6, 14, 0) 50%),
      linear-gradient(180deg, #07101f 0%, #03060e 72%);
    overflow: hidden;
    font-family: "PingFang SC", "Microsoft YaHei", sans-serif;
  }
  body {
    display: flex;
    align-items: center;
    justify-content: center;
    -webkit-user-select: none;
    user-select: none;
  }
  #stage {
    position: relative;
    width: min(100vw, 430px);
    height: 100vh;
    height: 100dvh;
    max-height: 860px;
    background: #050a17;
    overflow: hidden;
  }
  @media (min-width: 520px) and (min-height: 620px) {
    #stage {
      height: min(94dvh, 860px);
      border-radius: 30px;
      box-shadow: 0 34px 100px rgba(0, 0, 0, 0.78), 0 0 0 1px rgba(160, 200, 255, 0.24), 0 0 70px rgba(64, 126, 255, 0.14), inset 0 1px 0 rgba(255, 255, 255, 0.10);
    }
  }
  #game {
    display: block;
    width: 100%;
    height: 100%;
    touch-action: none;
    -webkit-tap-highlight-color: transparent;
    cursor: pointer;
  }
  #stage::after {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    box-shadow: inset 0 0 0 1px rgba(170, 205, 255, 0.08), inset 0 0 46px rgba(2, 5, 14, 0.42);
    border-radius: inherit;
  }
  /* 4.1：横屏手机 / 极矮窗口下，固定高度面板会被裁切，先提示转竖屏或调高窗口 */
  #rotate {
    display: none;
  }
  @media (max-height: 520px), (orientation: landscape) and (max-height: 650px) {
    #stage { display: none; }
    #rotate {
      display: flex;
      position: fixed;
      inset: 0;
      z-index: 10;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 10px;
      padding: 20px;
      text-align: center;
      color: #ECF3FF;
      background: radial-gradient(circle at 50% 36%, #14264A 0%, #060C1C 72%);
    }
    #rotate .phone {
      width: 34px;
      height: 56px;
      border: 2.5px solid #FFD98A;
      border-radius: 8px;
      box-shadow: 0 0 22px rgba(255, 205, 110, 0.35);
      position: relative;
    }
    #rotate .phone::after {
      content: "";
      position: absolute;
      left: 50%;
      bottom: 4px;
      width: 10px;
      height: 2px;
      margin-left: -5px;
      border-radius: 2px;
      background: #FFD98A;
    }
    #rotate h1 {
      margin: 6px 0 0;
      font-size: 21px;
      letter-spacing: 2px;
    }
    #rotate p {
      margin: 0;
      max-width: 300px;
      font-size: 13px;
      line-height: 1.7;
      color: #9FB4D8;
    }
  }
</style>
</head>
<body>
<div id="stage"><canvas id="game"></canvas></div>
<div id="rotate" role="alertdialog" aria-label="请竖屏游玩">
  <div class="phone" aria-hidden="true"></div>
  <h1>请竖屏游玩</h1>
  <p>《折光小岛》是竖屏光路解谜游戏，请把手机转回竖屏，或把窗口调高后再继续。</p>
</div>
<script>
${bundle}
</script>
</body>
</html>
`;

fs.mkdirSync(outDir, { recursive: true });
const outFile = path.join(outDir, 'index.html');
fs.writeFileSync(outFile, html, 'utf8');
console.log('打包完成：' + outFile + '（' + (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1) + ' KB）');