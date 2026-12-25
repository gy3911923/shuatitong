/* 刷题通 · 桌面壳主进程（Electron，Windows / macOS / Linux 共用）
 * 只做四条原生边界：窗口与返回快捷键、文件与剪贴板、备份目录、更新检查与 AI 网络请求。
 * 所有业务逻辑都在 app/ 前端里，壳不承载任何题目或状态数据。 */
const { app, BrowserWindow, ipcMain, clipboard, shell, net, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

const APP_NAME = '刷题通';

let win = null;

function tzStamp() {
  const d = new Date();
  const p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}_${p(d.getHours())}${p(d.getMinutes())}`;
}

function sendToPage(fn, jsonStr) {
  if (!win || win.isDestroyed()) return;
  const js = `window.${fn} && window.${fn}(${JSON.stringify(String(jsonStr))})`;
  win.webContents.executeJavaScript(js).catch(() => {});
}

function cmpVer(a, b) {
  const x = String(a || '').split('.');
  const y = String(b || '').split('.');
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) {
    const p = parseInt(x[i] || '0', 10) || 0;
    const q = parseInt(y[i] || '0', 10) || 0;
    if (p !== q) return p < q ? -1 : 1;
  }
  return 0;
}

/* 更新检查：GitHub Releases 最新正式版；桌面资产优先 *win*.zip/.exe/.msi */
async function checkUpdate(api) {
  const fail = msg => JSON.stringify({ ok: false, error: msg });
  try {
    if (typeof api !== 'string' || !api.startsWith('https://api.github.com/repos/')) {
      return sendToPage('__updateChecked', fail('更新源地址不合法，必须指向 GitHub API'));
    }
    const r = await net.fetch(api, {
      headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'ShuaTiTong-Updater/' + app.getVersion() },
      signal: AbortSignal.timeout(20000)
    });
    const text = await r.text();
    if (!r.ok) return sendToPage('__updateChecked', fail('HTTP ' + r.status + '：' + text.slice(0, 240)));
    const rel = JSON.parse(text);
    if (rel.draft || rel.prerelease) return sendToPage('__updateChecked', fail('最新版本为预发布，已跳过'));
    const ver = String(rel.tag_name || '').replace(/^[vV]/, '');
    let dl = '', name = '', size = 0;
    if (Array.isArray(rel.assets)) {
      for (const a of rel.assets) {
        const n = String((a && a.name) || '').toLowerCase();
        if (n.endsWith('.apk')) continue;
        if ((n.endsWith('.zip') || n.endsWith('.exe') || n.endsWith('.msi')) && n.includes('win')) {
          dl = String(a.browser_download_url || '');
          name = String(a.name || '');
          size = Number(a.size) || 0;
          break;
        }
      }
    }
    const newer = ver.length > 0 && cmpVer(ver, app.getVersion()) > 0;
    const out = {
      ok: true,
      has_update: newer && dl.length > 0,
      has_release: newer,
      version: ver,
      current: app.getVersion(),
      notes: String(rel.body || ''),
      published_at: String(rel.published_at || ''),
      url: String(rel.html_url || ''),
      apk_url: dl,
      apk_name: name,
      apk_size: size
    };
    sendToPage('__updateChecked', JSON.stringify(out));
  } catch (err) {
    const m = err && (err.name === 'TimeoutError' || err.name === 'AbortError')
      ? '请求超时，请检查网络后重试'
      : String((err && err.message) || err);
    sendToPage('__updateChecked', fail(m));
  }
}

/* AI 请求：走 Chromium 网络栈，避开页面 CORS；45 秒超时 */
async function aiHttp(method, url, auth, body) {
  let out;
  try {
    if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) throw new Error('接口地址不合法');
    const get = String(method || '').toUpperCase() === 'GET';
    const headers = {};
    if (auth) headers['Authorization'] = String(auth);
    const init = { method: get ? 'GET' : 'POST', headers, signal: AbortSignal.timeout(45000) };
    if (!get) {
      headers['Content-Type'] = 'application/json';
      init.body = String(body || '');
    }
    const r = await net.fetch(url, init);
    const text = await r.text();
    out = JSON.stringify({ status: r.status, ok: r.ok, body: text });
  } catch (err) {
    const m = err && (err.name === 'TimeoutError' || err.name === 'AbortError')
      ? '请求超时（45 秒）'
      : String((err && err.message) || err);
    out = JSON.stringify({ status: 0, ok: false, error: m });
  }
  sendToPage('__aiHttpDone', out);
}

function saveBackup(text) {
  try {
    const dir = path.join(app.getPath('documents'), APP_NAME);
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, `${APP_NAME}_学习数据_${tzStamp()}.json`);
    fs.writeFileSync(file, String(text == null ? '' : text), 'utf8');
  } catch {
    /* 写入失败时静默，不影响答题 */
  }
}

function createWindow() {
  win = new BrowserWindow({
    width: 450,
    height: 900,
    minWidth: 380,
    minHeight: 600,
    title: APP_NAME,
    backgroundColor: '#ffffff',
    icon: path.join(__dirname, 'icon.png'),
    show: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: false
    }
  });
  win.setMenuBarVisibility(false);
  win.once('ready-to-show', () => win.show());

  // 外部链接一律交给系统浏览器；站内不弹新窗
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(String(url || ''))) shell.openExternal(url).catch(() => {});
    return { action: 'deny' };
  });

  // 桌面快捷键：Alt + ← 触发页面返回
  win.webContents.on('before-input-event', (ev, input) => {
    if (input.type === 'keyDown' && input.alt && input.key === 'ArrowLeft') {
      win.webContents.executeJavaScript('window.handleBack ? handleBack() : false').catch(() => {});
      ev.preventDefault();
    }
  });

  win.loadFile(path.join(__dirname, 'www', 'index.html'));
  win.on('closed', () => { win = null; });
}

function registerIpc() {
  ipcMain.on('st:version', e => { e.returnValue = app.getVersion(); });
  ipcMain.on('st:back-state', () => {});
  ipcMain.on('st:open-url', (_e, url) => {
    if (typeof url === 'string' && /^https?:\/\//i.test(url)) shell.openExternal(url).catch(() => {});
  });
  ipcMain.on('st:copy-text', (_e, text) => {
    try { clipboard.writeText(String(text == null ? '' : text)); } catch { /* 剪贴板被占用 */ }
  });
  ipcMain.on('st:save-backup', (_e, text) => saveBackup(text));
  ipcMain.on('st:check-update', (_e, api) => { checkUpdate(String(api || '')); });
  ipcMain.on('st:ai-http', (_e, args) => {
    const a = Array.isArray(args) ? args : [];
    aiHttp(String(a[0] || ''), String(a[1] || ''), String(a[2] || ''), String(a[3] || ''));
  });
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (win) { if (win.isMinimized()) win.restore(); win.focus(); }
  });
  app.whenReady().then(() => {
    Menu.setApplicationMenu(null);
    registerIpc();
    createWindow();
    app.on('activate', () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
  });
  app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
}
