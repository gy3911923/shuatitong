#!/usr/bin/env node
/* 把 app/ 前端源码合并为桌面壳使用的单文件 www/index.html（与 Android 打包流程同一套合并规则）。
 * 产物不提交仓库；构建时校验不含硬编码密钥。 */
const fs = require('fs');
const path = require('path');

const HERE = __dirname;
const ROOT = path.resolve(HERE, '..', '..');
const APP = path.join(ROOT, 'app');
const rd = n => fs.readFileSync(path.join(APP, n), 'utf8');

function main() {
  const verFile = path.join(ROOT, 'release', 'VERSION');
  const ver = fs.existsSync(verFile) ? fs.readFileSync(verFile, 'utf8').trim() : '';
  if (!ver) { console.error('ERROR: 缺少 release/VERSION'); process.exit(1); }

  const h = rd('index.html');
  const css = rd('mobile.css');
  const plat = rd('platform.js');
  const bank = rd('bank_data.js');
  const core = rd('core.js');
  const quiz = rd('quiz.js');
  const misc = rd('misc.js');
  const upd = rd('update.js');
  const cfg = rd('update_config.js').trimEnd() + '\nwindow.__UPDATE_EXTERNAL__ = true;\n';

  let out = h.replace('<link rel="manifest" href="manifest.json">', '');
  out = out.replace('<link rel="stylesheet" href="mobile.css">', '<style>' + css + '</style>');
  out = out.replace('<script src="platform.js"></script>',
    '<script>window.__APP_VERSION__=' + JSON.stringify(ver) + ';\n' + plat + '</script>');
  out = out.replace('<script src="bank_data.js"></script>', '<script>' + bank + '</script>');
  out = out.replace('<script src="update_config.js"></script>', '<script>' + cfg + '</script>');
  out = out.replace('<script src="core.js"></script>', '');
  out = out.replace('<script src="quiz.js"></script>', '');
  out = out.replace('<script src="misc.js"></script>', '');
  out = out.replace('<script src="update.js"></script>', '<script>' + core + '\n' + quiz + '\n' + misc + '\n' + upd + '</script>');

  if (/sk-[A-Za-z0-9]{16,}|ghp_[A-Za-z0-9]{20,}|github_pat_/.test(out)) {
    console.error('ERROR: 前端产物中检测到疑似密钥，已中止');
    process.exit(1);
  }

  const destDir = path.join(HERE, 'www');
  fs.mkdirSync(destDir, { recursive: true });
  const dest = path.join(destDir, 'index.html');
  fs.writeFileSync(dest, out, 'utf8');
  console.log('www/index.html bytes:', fs.statSync(dest).size);
}

main();
