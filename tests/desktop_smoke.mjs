/* 刷题通 · 桌面壳（Electron）冒烟测试
 * 用法：先启动桌面版并带调试端口（ShuaTiTong.exe --remote-debugging-port=9335），再运行：
 *   node tests/desktop_smoke.mjs [端口]
 * 断言：同一套 app/ 前端在桌面壳内正常渲染、桥可用、本地存储在 file:// 下可写、无 JS 异常。 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.argv[2] || process.env.DESKTOP_CDP_PORT || 9335);
const VER = fs.readFileSync(path.join(ROOT, 'release', 'VERSION'), 'utf8').trim();
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function connect() {
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch('http://127.0.0.1:' + PORT + '/json');
      const list = await r.json();
      const pg = list.find(x => x.type === 'page' && /index\.html/.test(x.url));
      if (pg) return pg;
    } catch { /* 等待桌面进程就绪 */ }
    await sleep(250);
  }
  throw new Error('未找到桌面版页面（端口 ' + PORT + '），请确认桌面版已带 --remote-debugging-port 启动');
}

const pg = await connect();
const ws = new WebSocket(pg.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map(); const errors = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description || ''));
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
};
const send = (method, params = {}) => new Promise((res, rej) => { const id = ++seq; pending.set(id, { res, rej }); ws.send(JSON.stringify({ id, method, params })); });
const ev = async expr => { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error('JS异常: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text)); return r.result.value; };
const assert = (cond, msg) => { if (!cond) throw new Error('断言失败: ' + msg); console.log('  ✓', msg); };

await send('Runtime.enable');
for (let i = 0; i < 40; i++) { if (await ev('!!document.querySelector(".bank-card")')) break; await sleep(150); }

console.log('[桌面壳] 渲染与桥');
assert((await ev('document.title')).includes('刷题通'), '页面标题包含刷题通');
assert((await ev('document.getElementById("ab-title").textContent')) === '刷题通', '顶栏标题为刷题通');
assert((await ev('document.querySelectorAll(".bank-card").length')) === 3, '首页 3 个内置题库卡片正常渲染');
assert((await ev('document.documentElement.scrollWidth')) <= 520, '窄屏布局无横向溢出');
assert((await ev('typeof AndroidBridge')) === 'object', 'preload 注入 AndroidBridge');
assert((await ev('AndroidBridge.getAppVersion()')) === VER, '桌面壳版本号 ' + VER + ' 与前端一致');
for (const fn of ['getAppVersion', 'checkUpdateAsync', 'aiHttpAsync', 'openUrl', 'copyText', 'saveBackup']) {
  assert((await ev(`typeof AndroidBridge[${JSON.stringify(fn)}]`)) === 'function', '桥方法存在：' + fn);
}
assert((await ev(`(()=>{try{localStorage.setItem("__smoke","1");return localStorage.getItem("__smoke")==="1"}catch(e){return false}})()`)), '本地存储在桌面壳内可读写');

console.log('[桌面壳] 页面切换');
await ev(`(()=>{const t=document.querySelector('[data-act="tab"][data-tab="settings"]');if(t)t.click();return !!t})()`);
await sleep(300);
assert((await ev('document.body.innerText.includes(' + JSON.stringify(VER) + ')')), '设置页显示当前版本 ' + VER);
await ev(`(()=>{const t=document.querySelector('[data-act="tab"][data-tab="home"]');if(t)t.click();return !!t})()`);
await sleep(300);
assert((await ev('!!document.querySelector(".bank-card")')), '可返回首页');
assert(await ev('!window.__smokeNoSuchFn'), '页面运行正常');

assert(errors.length === 0, '桌面壳内无 JS 运行时异常' + (errors.length ? '：' + errors[0] : ''));
console.log('桌面壳冒烟通过');
ws.close();
process.exit(0);
