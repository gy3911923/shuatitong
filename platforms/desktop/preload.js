/* 桌面壳预加载脚本：把与 Android 同名的 AndroidBridge 暴露给页面（contextIsolation 开启，不暴露 Node） */
const { contextBridge, ipcRenderer } = require('electron');

let VERSION = '0.0.0';
try { VERSION = String(ipcRenderer.sendSync('st:version') || '0.0.0'); } catch { /* 兜底 */ }

contextBridge.exposeInMainWorld('AndroidBridge', {
  getAppVersion: () => VERSION,
  setBackState: n => ipcRenderer.send('st:back-state', !!n),
  requestExit: () => {},
  openUrl: u => { ipcRenderer.send('st:open-url', String(u || '')); return true; },
  copyText: t => { ipcRenderer.send('st:copy-text', String(t == null ? '' : t)); return true; },
  saveBackup: t => { ipcRenderer.send('st:save-backup', String(t == null ? '' : t)); return true; },
  takeSharedFiles: () => '[]',
  checkUpdateAsync: api => ipcRenderer.send('st:check-update', String(api || '')),
  aiHttpAsync: (m, u, a, b) => ipcRenderer.send('st:ai-http', [String(m || ''), String(u || ''), String(a || ''), String(b || '')])
});
