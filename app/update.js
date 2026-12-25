/* 刷题通 · GitHub Releases 更新（自动检查 + 手动检查 + 下载安装，原生异步回调） */

const UPDATE_CFG = window.__UPDATE_CONFIG__ || {api:'',autoCheck:true};
const UPDATE_EXTERNAL = !!window.__UPDATE_EXTERNAL__;
let UPDATE_LAST = null;
let UPDATE_BUSY = false;

function appVersion(){
 try{return window.AndroidBridge.getAppVersion()}catch(e){return '本地预览'}
}
function hasNative(){return !!(window.AndroidBridge&&window.AndroidBridge.checkUpdateAsync)}

function checkUpdate(manual){
 const api=UPDATE_CFG.api||'';
 if(!hasNative()){
  if(manual)toast('更新功能仅在 Android 安装包内可用');
  return;
 }
 if(!api){if(manual)toast('尚未配置 GitHub 更新源');return}
 if(UPDATE_BUSY){if(manual)toast('正在检查更新，请稍候');return}
 UPDATE_BUSY=true;
 if(manual){
  modal('<h3>检查更新</h3><div class="note" id="up-status">正在连接 GitHub Releases…</div>'+
   '<div class="modal-acts"><button class="btn line" data-act="modal-close">取消</button></div>');
 }
 try{window.AndroidBridge.checkUpdateAsync(api)}
 catch(e){UPDATE_BUSY=false;if(manual){const b=document.getElementById('up-status');if(b)b.textContent='检查失败：'+e.message}}
}

window.__updateChecked=json=>{
 UPDATE_BUSY=false;
 let r;try{r=JSON.parse(json)}catch(e){r={ok:false,error:'解析更新结果失败'}}
 UPDATE_LAST=r;
 const box=document.getElementById('up-status');
 if(!r.ok){
  if(box)box.textContent='检查失败：'+(r.error||'网络不可用，请稍后重试');
  else if(S.settings.lastUpdateErr!==r.error){S.settings.lastUpdateErr=r.error;save()}
  return;
 }
 if(!r.has_update){
  if(box)box.textContent='当前已是最新版本 v'+esc(r.current)+'（GitHub 最新正式版 v'+esc(r.version)+'）';
  return;
 }
 if(box)closeModal();
 const key='v'+r.version;
 if(!box&&S.settings.lastUpdatePrompt===key)return;
 S.settings.lastUpdatePrompt=key;save();
 const notes=(r.notes||'暂无更新说明').trim().slice(0,600);
 const size=r.apk_size?(' · '+(r.apk_size/1048576).toFixed(1)+' MB'):'';
 modal('<h3>发现新版本 v'+esc(r.version)+'</h3>'+
  '<div class="note">当前 v'+esc(r.current)+' → v'+esc(r.version)+size+'<br>发布于 '+esc(String(r.published_at||'').slice(0,10))+'</div>'+
  (notes?'<div class="note" style="margin-top:8px;white-space:pre-wrap;max-height:170px;overflow:auto">'+esc(notes)+'</div>':'')+
  '<div id="up-progress" class="note" style="margin-top:8px" hidden></div>'+
  '<div class="modal-acts"><button class="btn line" data-act="modal-close">稍后</button>'+
  (r.url?'<button class="btn line" data-act="update-open-url">发布页</button>':'')+
  '<button class="btn" id="up-download">'+(UPDATE_EXTERNAL?'浏览器下载':'下载并安装')+'</button></div>');
 const btn=document.getElementById('up-download');
 if(!r.apk_url){btn.textContent='前往发布页';btn.onclick=()=>ACTIONS['update-open-url']();return}
 btn.onclick=()=>{if(UPDATE_EXTERNAL)openExternalDownload(r);else startUpdateDownload(r)};
};
/* 无敏感权限模式：不在应用内下载与安装，交由系统浏览器下载、系统安装器安装 */
function openExternalDownload(r){
 const url=r.apk_url||r.url;
 if(!url){toast('暂无下载地址');return}
 const ok=window.AndroidBridge&&window.AndroidBridge.openUrl&&window.AndroidBridge.openUrl(url);
 const box=document.getElementById('up-progress');
 if(box){box.hidden=false;box.textContent='已打开系统浏览器下载更新包，完成后按系统提示覆盖安装，学习数据保留';}
 if(!ok)toast('已复制下载地址，请在浏览器打开');
}

ACTIONS['update-check']=()=>checkUpdate(true);
ACTIONS['update-open-url']=()=>{
 const u=UPDATE_LAST&&UPDATE_LAST.url;
 if(u&&window.AndroidBridge&&window.AndroidBridge.openUrl)window.AndroidBridge.openUrl(u);
 else toast('暂无发布页地址');
};
ACTIONS['update-auto']=el=>{
 const was=S.settings.autoUpdate!==false;
 S.settings.autoUpdate=was?false:true;save();renderSettings();
 toast((S.settings.autoUpdate?'已开启':'已关闭')+'启动时自动检查更新');
};

function startUpdateDownload(r){
 const btn=document.getElementById('up-download'),box=document.getElementById('up-progress');
 if(!btn||UPDATE_BUSY)return;
 UPDATE_BUSY=true;
 btn.disabled=true;btn.textContent='下载中…';
 if(box){box.hidden=false;box.textContent='正在下载更新包 0%'}
 try{window.AndroidBridge.downloadApkAsync(r.apk_url)}
 catch(e){UPDATE_BUSY=false;btn.disabled=false;btn.textContent='重试下载';if(box)box.textContent='下载失败：'+e.message}
}
window.__updateProgress=pct=>{
 const box=document.getElementById('up-progress');
 if(box){box.hidden=false;box.textContent='正在下载更新包 '+pct+'%'}
};
window.__updateDownloaded=json=>{
 UPDATE_BUSY=false;
 let r;try{r=JSON.parse(json)}catch(e){r={ok:false,error:'解析下载结果失败'}}
 const btn=document.getElementById('up-download'),box=document.getElementById('up-progress');
 if(!r.ok){
  if(btn){btn.disabled=false;btn.textContent='重试下载'}
  if(box)box.textContent='下载失败：'+(r.error||'网络异常');
  return;
 }
 if(!window.AndroidBridge.canInstall()){
  if(box)box.textContent='更新包下载完成，正在跳转开启「安装未知应用」权限…';
  if(window.AndroidBridge.openInstallSettings())return;
 }
 if(!window.AndroidBridge.installApk()){
  if(btn){btn.disabled=false;btn.textContent='重试安装'}
  if(box)box.textContent='无法调起系统安装器，请在系统设置中允许本应用安装未知应用后重试';
 }else{
  if(btn)btn.textContent='已调起安装';
  if(box)box.textContent='已调起系统安装，完成后将覆盖当前版本，学习数据保留';
 }
};

/* 启动后静默检查一次，发现新版本才提示，且同一版本只提示一次 */
setTimeout(()=>{
 if(S.settings.autoUpdate!==false&&hasNative()&&UPDATE_CFG.api)checkUpdate(false);
},3500);
