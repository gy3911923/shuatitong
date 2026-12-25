/* 平台桥适配（各端共用）
 * - Android：系统注入 window.AndroidBridge，此处直接跳过；
 * - Windows 桌面壳（WebView2）：chrome.webview 存在时补一个同名的 AndroidBridge，把调用转成宿主消息；
 * - 浏览器直接打开（离线预览 / E2E）：两个都不存在，保持纯 Web 降级行为。 */
(function(){
  var w = window;
  if (w.AndroidBridge && typeof w.AndroidBridge.getAppVersion === 'function') return;
  if (!w.chrome || !w.chrome.webview || typeof w.chrome.webview.postMessage !== 'function') return;
  var VERSION = String(w.__APP_VERSION__ || '0.0.0');
  function post(fn, args){ try { w.chrome.webview.postMessage({ fn: fn, args: args || [] }); } catch (e) {} }
  w.AndroidBridge = {
    getAppVersion: function(){ return VERSION; },
    setBackState: function(n){ post('backState', [String(n)]); },
    requestExit: function(){},
    openUrl: function(u){ post('openUrl', [String(u || '')]); return true; },
    copyText: function(t){ post('copyText', [String(t == null ? '' : t)]); return true; },
    saveBackup: function(t){ post('saveBackup', [String(t == null ? '' : t)]); return true; },
    takeSharedFiles: function(){ return '[]'; },
    checkUpdateAsync: function(api){ post('checkUpdate', [String(api || '')]); },
    aiHttpAsync: function(m, u, a, b){ post('aiHttp', [String(m || ''), String(u || ''), String(a || ''), String(b || '')]); }
  };
})();
