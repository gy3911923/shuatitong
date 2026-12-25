/* 刷题通 · 错题本、统计、设置、按需 AI、导入导出 */

/* ---------- 错题本 ---------- */
function renderWrong(){
 tabBar(false);setBar('错题本',{bank:Object.keys(S.wrong).length+' 道'});
 const ids=Object.keys(S.wrong).filter(u=>qById(u));
 let h='<div class="pad">';
 h+='<div class="row wrap" style="margin-bottom:10px"><button class="chip '+(UI.wrongBank==='all'?'on':'')+'" data-act="wb" data-v="all">全部</button>'+
  allBanks().map(b=>'<button class="chip '+(UI.wrongBank===b.id?'on':'')+'" data-act="wb" data-v="'+esc(b.id)+'">'+esc(b.name)+'</button>').join('')+'</div>';
 const list=ids.filter(u=>UI.wrongBank==='all'||(qById(u)||{}).bank_id===UI.wrongBank)
  .sort((a,b)=>(S.wrong[b].wrong_count||0)-(S.wrong[a].wrong_count||0));
 if(list.length){
  h+='<div class="row" style="margin-bottom:10px"><button class="btn block" data-act="wrong-redo" data-uids="'+esc(list.join(','))+'">错题重做（'+list.length+' 题 · 隐藏上次作答）</button></div>';
 }else h+='<div class="empty"><span class="eico">✦</span>当前筛选下暂无错题<br>答错自动归集，同一题连续答对 '+WRONG_CLEAR_STREAK+' 次自动移出（答错清零重计）</div>';
 list.forEach(uid=>{
  const q=qById(uid),w=S.wrong[uid];
  h+='<div class="item"><div class="s">'+esc(q.stem)+'</div>'+
   '<div class="m"><span class="tag gray">'+esc(TYPE_NAME[q.type]||q.type)+'</span><span class="tag red">错 '+w.wrong_count+' 次</span>'+
   '<span>连续答对 '+(w.right_streak||0)+' / '+WRONG_CLEAR_STREAK+' 次</span><span>最近 '+esc(fmtTime(w.last_wrong_at))+'</span></div>'+
   (q.reference?'<div class="sub" style="margin-top:5px">依据：'+esc(q.reference)+'</div>':'')+
   '<div class="acts"><button class="btn ghost sm" data-act="single-wrong" data-uid="'+esc(uid)+'">单题重做</button>'+
   '<button class="btn line sm" data-act="wrong-ai" data-uid="'+esc(uid)+'">AI 分析</button>'+
   '<button class="btn line sm" data-act="wrong-del" data-uid="'+esc(uid)+'">移出</button></div><div class="ai-slot"></div></div>';
 });
 h+='</div>';document.getElementById('view').innerHTML=h;
}
ACTIONS['wb']=el=>{UI.wrongBank=el.dataset.v;renderWrong()};
ACTIONS['wrong-redo']=el=>{const q=(el.dataset.uids||'').split(',').filter(Boolean);if(q.length)startPractice({title:'错题重做',bankId:'all',queue:q,mode:'wrong_redo'})};
ACTIONS['single-wrong']=el=>startPractice({title:'单题错题重做',bankId:'all',queue:[el.dataset.uid],mode:'wrong_redo'});
ACTIONS['wrong-del']=el=>{delete S.wrong[el.dataset.uid];save();renderWrong();toast('已移出错题本')};
ACTIONS['wrong-ai']=el=>{const q=qById(el.dataset.uid);if(q)askAI(q,[],el.closest('.item').querySelector('.ai-slot'))};

/* ---------- 统计 ---------- */
function renderStats(){
 tabBar(false);setBar('学习统计');
 const a=S.attempts,right=a.filter(x=>x.correct).length;
 const rate=a.length?Math.round(right/a.length*100):0;
 const byDay={};a.forEach(x=>{const d=(x.answered_at||'').slice(0,10);if(d)byDay[d]=(byDay[d]||0)+1});
 const days=[];for(let i=29;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');days.push([k,byDay[k]||0])}
 let h='<div class="pad"><div class="stats-grid">'+
  stat(allQuestions().length,'题目总量')+stat(a.length,'累计作答')+stat(rate+'%','总正确率')+
  stat(Object.keys(S.wrong).length,'当前错题','red')+stat(Object.keys(S.fav).length,'收藏题目')+stat(S.streak.days||0,'连续打卡')+
  '</div>';
 h+='<div class="card" style="margin-top:12px"><b style="font-size:14px">分题型正确率</b><div class="bar">';
 ['single','multiple','judge'].forEach(t=>{
  const sub=a.filter(x=>(qById(x.uid)||{}).type===t),r=sub.length?Math.round(sub.filter(x=>x.correct).length/sub.length*100):0;
  h+='<div class="c"><span class="v">'+r+'%</span><div class="b" style="height:'+Math.max(4,r)+'%"></div><span class="l">'+TYPE_NAME[t]+'('+sub.length+')</span></div>';
 });
 h+='</div></div>';
 const recent=a.slice(-14);
 h+='<div class="card"><b style="font-size:14px">最近 14 次作答</b><div class="bar">';
 recent.forEach((x,i)=>{const r=x.correct?100:0;h+='<div class="c"><div class="b" style="height:'+(x.correct?88:30)+'%;background:'+(x.correct?'var(--green)':'var(--red)')+'"></div><span class="l">'+(i+1)+'</span></div>'});
 if(!recent.length)h+='<div class="empty" style="padding:20px">暂无作答记录</div>';
 h+='</div></div>';
 h+='<div class="card"><b style="font-size:14px">各题库掌握度</b><div style="margin-top:10px">';
 const seen=seenUids();
 allBanks().forEach(b=>{const bq=qsOfBank(b.id),d=bq.filter(q=>seen.has(q.uid)).length,p=bq.length?Math.round(d/bq.length*100):0;
  h+='<div style="margin-bottom:10px"><div class="row between" style="font-size:12px"><span>'+esc(b.name)+'</span><span>'+d+'/'+bq.length+' · '+p+'%</span></div><div class="pbar"><i style="width:'+p+'%"></i></div></div>'});
 h+='</div></div>';
 h+='<div class="card"><b style="font-size:14px">近 30 天答题热力图</b><div class="heat" style="margin-top:10px">';
 days.forEach(([k,n])=>{const lv=n===0?0:n<=5?1:n<=15?2:n<=30?3:4;h+='<i class="'+(lv?'l'+lv:'')+'" title="'+k+'：'+n+' 题"></i>'});
 h+='</div><div class="sub" style="margin-top:8px">已考 '+ (S.exams||[]).length +' 次 · AI 缓存 '+Object.keys(S.aiCache).length+' 条</div></div></div>';
 document.getElementById('view').innerHTML=h;
}
function stat(v,l,cls){return '<div class="stat"><b class="'+(cls||'')+'">'+v+'</b><span>'+l+'</span></div>'}

/* ---------- 设置 ---------- */
function prefRow(k,title,desc){
 const on=S.settings[k]!==false;
 return '<div class="row between" style="padding:9px 0;border-bottom:1px solid var(--line)"><div style="flex:1;padding-right:10px"><b style="font-size:13px">'+title+'</b><div class="sub">'+desc+'</div></div>'+
  '<button class="chip '+(on?'on':'')+'" data-act="pref-toggle" data-k="'+k+'">'+(on?'已开启':'已关闭')+'</button></div>';
}
ACTIONS['pref-toggle']=el=>{
 const k=el.dataset.k,was=S.settings[k]!==false;
 S.settings[k]=!was;save();renderSettings();
 toast((was?'已关闭':'已开启')+'：'+(k==='instant'?'即时判题':'答对自动下一题'));
};
function renderSettings(){
 tabBar(false);setBar('设置');const st=S.settings;
 let h='<div class="pad"><div class="card"><div class="h2">练习设置</div><div class="sub">按题保存作答草稿，翻题与退出不丢失；模拟考试始终交卷后统一判分。</div>'+
  prefRow('instant','单选 / 判断选后立即判题','点选即出对错与解析，减少多余点击')+
  prefRow('autoNext','答对后自动下一题','判对后 0.8 秒切题；答错停留看解析，最后一题停留')+
  '</div><div class="card" id="ai-card"><div class="h2">按需 AI 分析</div><div class="sub">不常驻、不上传题库；仅在点按「AI 分析」并确认后发送当前单题。结果缓存本机，同题同模型不重复计费。</div>'+
  '<div id="ai-status" class="ai-status">'+aiStatusSummary(st)+'</div>'+
  '<label class="field">服务商预设<select id="ai-preset" data-chg="ai-preset">'+
  Object.keys(PRESETS).map(k=>'<option value="'+k+'" '+(st.preset===k?'selected':'')+'>'+esc(AI_PRESET_LABEL[k]||k)+'</option>').join('')+'</select></label>'+
  '<div style="margin-top:10px"><label class="field">Base URL<input id="ai-base" value="'+esc(st.base||'')+'" placeholder="https://api.deepseek.com/v1"></label>'+
  '<div class="sub" style="margin-top:4px">只填到 /v1 为止，不要带 /chat/completions；空地址、多余斜杠与路径会在保存时自动纠正。安装包不内置任何默认 Key，接口与密钥请自行填写。</div></div>'+
  '<div style="margin-top:10px"><label class="field">API Key（仅存本机）<input id="ai-key" type="password" value="'+esc(st.key||'')+'" placeholder="留空则 AI 功能不可用，刷题不受影响"></label></div>'+
  '<div style="margin-top:10px"><label class="field">模型名<input id="ai-model" list="ai-model-list" value="'+esc(st.model||'')+'" placeholder="deepseek-chat"></label>'+
  '<datalist id="ai-model-list">'+aiModelOptions(st)+'</datalist></div>'+
  '<div class="ai-chips" id="ai-chips">'+aiChipHtml(aiKnownChatModels(st.preset,st.model),st.model)+'</div>'+
  '<div class="row" style="margin-top:10px"><button class="btn ghost sm" data-act="ai-fetch-models">获取模型列表</button><button class="btn ghost sm" data-act="ai-test">测试连接</button></div>'+
  '<div class="row" style="margin-top:12px"><button class="btn" data-act="ai-save">保存并验证</button><button class="btn line" data-act="ai-clear">清空分析缓存</button></div></div>';
 h+='<div class="card"><div class="row between"><div><b style="font-size:14px">版本与更新</b>'+
  '<div class="sub" style="margin-top:4px">当前 v'+esc(appVersion())+' · GitHub Releases 检查，更新前提示、不强制、不上传学习数据</div></div></div>'+
  '<div class="row" style="margin-top:12px"><button class="btn ghost" data-act="update-check">检查更新</button>'+
  '<button class="btn line" data-act="update-auto">'+(S.settings.autoUpdate!==false?'自动检查：开':'自动检查：关')+'</button></div></div>';
 h+='<div class="card"><div class="row between"><div><b style="font-size:14px">题库导入说明</b><div class="sub" style="margin-top:4px">支持的格式、字段示例与清洗规则；微信转发文件也可直达导入</div></div><button class="btn ghost sm" data-act="import-open">查看</button></div></div>';
 h+='<div class="card"><b style="font-size:14px">学习数据备份</b><div class="sub" style="margin:6px 0 12px">包含作答记录、错题、收藏、笔记、导入题库与 AI 缓存</div>'+
  '<div class="row"><button class="btn ghost" data-act="backup-out">导出备份</button><button class="btn line" data-act="backup-in">导入备份</button></div></div>';
 const hb=Object.keys(S.hiddenBanks||{}).length;
 if(hb)h+='<div class="card"><b style="font-size:14px">已删除的内置题库</b><div class="sub" style="margin:6px 0 12px">当前隐藏 '+hb+' 个内置题库，恢复后可重新练习（删除时清除的记录不恢复）</div>'+
  '<button class="btn line" data-act="restore-banks">恢复内置题库</button></div>';
 h+='<div class="card"><b style="font-size:14px">危险操作</b><div class="sub" style="margin:6px 0 12px">清空学习记录不会删除内置题库</div>'+
  '<button class="btn danger" data-act="reset-all">清空全部学习记录</button></div></div>';
 document.getElementById('view').innerHTML=h;
}
ACTIONS['ai-preset']=el=>{
 const k=el.value,p=PRESETS[k]||['',''];
 const b=document.getElementById('ai-base'),m=document.getElementById('ai-model'),keyEl=document.getElementById('ai-key');
 if(b)b.value=p[0]||'';if(m)m.value=p[1]||'';
 if(keyEl)keyEl.value='';
 const list=aiKnownChatModels(k,p[1]||'');
 aiRenderChips(list,p[1]||'');aiRenderDatalist(list);
 setAiStatus('info','<b>已套用预设：'+esc(AI_PRESET_LABEL[k]||k)+'</b><br>'+(p[0]?'地址 '+esc(p[0])+'，默认模型 '+esc(p[1]||'请获取模型列表')+'。该预设不含密钥，请填写你自己的 API Key 后点「测试连接」或「保存并验证」。':'自定义接口：请填写 Base URL、模型名与 Key 后点「测试连接」。'));
};
ACTIONS['ai-save']=async()=>{
 const v=aiReadForm();aiFillForm(v);
 if(!v.base){setAiStatus('err','<b>缺少 Base URL</b><br>示例：https://api.deepseek.com/v1');return}
 if(!v.model){
  setAiStatus('busy','未填写模型，正在自动获取模型列表…');
  const list=await aiFetchModels(v);
  if(list.length)v.model=String((document.getElementById('ai-model')||{}).value||'').trim();
  if(!v.model){setAiStatus('err','<b>缺少模型名</b><br>请先点「获取模型列表」从返回的模型里选择，或手动填写后保存。');return}
 }
 S.settings=Object.assign({},S.settings,{preset:v.preset,base:v.base,model:v.model,key:v.key});
 aiFillForm(v);save();
 if(!v.key&&v.preset!=='ollama'&&!/localhost|127\.0\.0\.1/.test(v.base)){
  setAiStatus('err','<b>已保存，但缺少 API Key</b><br>AI 分析暂不可用，刷题等其他功能不受影响。');return;
 }
 setAiStatus('busy','<b>已保存到本机</b>　正在验证连接…');
 await aiTestRun(v);
};
ACTIONS['ai-fetch-models']=async()=>{
 const v=aiReadForm();aiFillForm(v);
 await aiFetchModels(v);
};
ACTIONS['ai-test']=async()=>{
 const v=aiReadForm();aiFillForm(v);
 await aiTestRun(v);
};
ACTIONS['ai-pick-model']=el=>{
 const m=el.dataset.m,inp=document.getElementById('ai-model');
 if(inp)inp.value=m;
 const box=document.getElementById('ai-chips');if(box)box.innerHTML=aiChipHtml(window.__AI_MODELS||aiKnownChatModels(S.settings.preset,m),m);
 setAiStatus('info','<b>已选择模型：'+esc(m)+'</b><br>点「保存并验证」保存并检测可用性。');
};
ACTIONS['ai-clear']=()=>{S.aiCache={};save();toast('分析缓存已清空')};
ACTIONS['backup-out']=()=>{
 const txt=JSON.stringify(S,null,2);
 if(window.AndroidBridge&&window.AndroidBridge.saveBackup&&window.AndroidBridge.saveBackup(txt)){toast('已保存到 Download/刷题通');return}
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([txt],{type:'application/json'}));
 a.download='刷题通_备份_'+today()+'.json';a.click();toast('备份已导出');
};
ACTIONS['backup-in']=()=>document.getElementById('file-backup').click();
ACTIONS['reset-all']=()=>modal('<h3>确认清空全部学习记录？</h3><div class="note">将清除作答记录、错题、收藏、笔记、AI 缓存与导入题库，且无法恢复。内置 190 题不受影响。</div>'+
 '<div class="modal-acts"><button class="btn line" data-act="modal-close">取消</button><button class="btn danger" data-act="reset-confirm">确认清空</button></div>');
ACTIONS['reset-confirm']=()=>{S=loadState();S.attempts=[];S.wrong={};S.fav={};S.notes={};S.extra=[];S.banks=[];S.hiddenBanks={};S.aiCache={};S.exams=[];S.session=null;S.examDraft=null;S.daily=null;save();closeModal();toast('已清空');UI.tab='home';render()};

/* ---------- 按需 AI：配置识别、错误归类、自动回退 ---------- */
const AI_IMAGE_RE=/seedream|seededit|dall-?e|flux|kolors|-image|image-gen/i;
function aiChatModels(list){return (list||[]).filter(m=>m&&!AI_IMAGE_RE.test(m))}
function aiKnownChatModels(preset,current){
 const arr=[];
 const cur=String(current||'').trim();
 if(cur&&!AI_IMAGE_RE.test(cur))arr.push(cur);
 return arr;
}
function aiModelOptions(st){
 return aiKnownChatModels(st.preset,st.model).map(m=>'<option value="'+esc(m)+'"></option>').join('');
}
function aiChipHtml(list,cur){
 return (list||[]).map(m=>'<button class="chip '+(m===cur?'on':'')+'" data-act="ai-pick-model" data-m="'+esc(m)+'">'+esc(m)+'</button>').join('');
}
function aiRenderChips(list,cur){
 window.__AI_MODELS=list||[];
 const box=document.getElementById('ai-chips');if(box)box.innerHTML=aiChipHtml(list,cur);
}
function aiRenderDatalist(list){
 const dl=document.getElementById('ai-model-list');
 if(dl)dl.innerHTML=(list||[]).map(m=>'<option value="'+esc(m)+'"></option>').join('');
}
function aiStatusSummary(st){
 return '<span class="sub">当前：'+esc(AI_PRESET_LABEL[st.preset]||'自定义接口')+' · '+esc(st.model||'未选模型')+' · '+(aiKeyClean(st.key)?'Key 已配置':'未配置 Key')+'</span>';
}
function setAiStatus(kind,html){
 const el=document.getElementById('ai-status');if(!el)return;
 el.className='ai-status '+kind;
 el.innerHTML=html;
}
function aiReadForm(){
 const g=id=>{const e=document.getElementById(id);return e?e.value:''};
 return {preset:g('ai-preset')||S.settings.preset,base:aiNormBase(g('ai-base')),model:String(g('ai-model')).trim(),key:aiKeyClean(g('ai-key'))};
}
function aiFillForm(v){
 const b=document.getElementById('ai-base'),k=document.getElementById('ai-key'),m=document.getElementById('ai-model'),p=document.getElementById('ai-preset');
 if(b&&b.value!==(v.base||''))b.value=v.base||'';
 if(k&&k.value!==(v.key||''))k.value=v.key||'';
 if(p&&v.preset)p.value=v.preset;
}
window.__aiHttpDone=function(raw){
 const cb=window.__aiHttpCb;
 if(typeof cb==='function')cb(raw);
};
function aiHttp(method,url,auth,body){
 return new Promise(resolve=>{
  let done=false;
  const finish=obj=>{if(done)return;done=true;window.__aiHttpCb=null;resolve(obj)};
  if(window.AndroidBridge&&typeof window.AndroidBridge.aiHttpAsync==='function'){
   window.__aiHttpCb=raw=>{
    let o;try{o=JSON.parse(raw)}catch(e){o={status:0,ok:false,error:'原生桥返回异常'}}
    finish(o);
   };
   try{window.AndroidBridge.aiHttpAsync(method,url,auth||'',body||'');return}catch(e){window.__aiHttpCb=null}
  }
  const headers={'Content-Type':'application/json'};
  if(auth)headers['Authorization']=auth;
  const opt={method:method,headers:headers};
  if(method!=='GET'&&body)opt.body=body;
  fetch(url,opt).then(r=>r.text().then(t=>finish({status:r.status,ok:r.ok,body:t})))
   .catch(e=>finish({status:0,ok:false,error:String(e&&e.message||e)}));
 });
}
function aiErrDetail(err){
 return err&&err.detail?'<div class="ai-detail">原始信息：'+esc(String(err.detail).slice(0,200))+'</div>':'';
}
function aiExtract(http){
 if(!http||!http.ok)return null;
 let j;try{j=JSON.parse(http.body||'{}')}catch(e){return null}
 if(j&&j.error)return null;
 const ch=j&&j.choices&&j.choices[0];
 return {txt:ch&&ch.message&&ch.message.content?String(ch.message.content).trim():'',reasoning:(ch&&ch.message&&ch.message.reasoning_content)||'',finish:(ch&&ch.finish_reason)||''};
}
function aiClassify(http){
 const status=(http&&http.status)||0,raw=(http&&http.body)||'',netErr=(http&&http.error)||'';
 let msg='';
 try{
  const j=JSON.parse(raw);
  if(j&&j.error)msg=j.error.message||JSON.stringify(j.error);
  else if(j&&j.message)msg=j.message;
  else msg=raw.slice(0,200);
 }catch(e){msg=raw.slice(0,200)}
 const low=(msg+' '+raw+' '+netErr).toLowerCase();
 if(status===401||status===403||/invalid token|unauthorized|incorrect api key|invalid api key|authentication/.test(low))
  return {title:'401 密钥无效',hint:'Key 与当前接口地址不匹配，或粘贴时带入了引号、空格、换行。请确认服务商预设、Base URL 与 Key 属于同一接口，重新粘贴一次后点「测试连接」。',detail:msg||netErr,retryable:false};
 if(status===404){
  if(/invalid url|\/chat\/completions\/|page not found|no route/.test(low))
   return {title:'404 接口地址错误',hint:'Base URL 应只填到 /v1（如 https://api.deepseek.com/v1），不能带 /chat/completions，也不能漏 /v1；保存时已自动纠正地址，请再点一次「测试连接」。',detail:msg,retryable:false};
  return {title:'404 模型或接口不存在',hint:'该模型名在当前接口下不存在。点「获取模型列表」从接口返回的模型中选择，不要手动填其他厂商的模型名。',detail:msg,retryable:true};
 }
 if(status===429||/rpm|rate limit|quota|insufficient/.test(low))
  return {title:'429 限流或额度不足',hint:'请求太频繁或该模型正在限流。稍等几秒重试，或换用响应更快的同系列模型；图像生成模型不用于文本分析（已从列表过滤）。',detail:msg,retryable:true};
 if(status>=500||/timeout|timed out|gateway/.test(low))
  return {title:(status>=500?status+' 上游超时':'请求超时'),hint:'模型响应过慢或网关抖动。可稍后重试；也可在设置里改选响应更快的模型。',detail:msg||netErr,retryable:true};
 if(!status)
  return {title:/timeout|timed out|socket/i.test(low)?'请求超时':'网络连接失败',hint:'无法连接接口地址。请检查设备联网与地址是否可访问（本机 Ollama 需同一网络）；应用仅在你确认后发送当前单题。',detail:netErr||msg,retryable:/timeout|timed out|socket/i.test(low)};
 return {title:'请求失败（HTTP '+status+'）',hint:'请查看原始信息；可先点「获取模型列表」确认地址与 Key 可用，再选列表中的模型。',detail:msg||raw.slice(0,180),retryable:status===408};
}
async function aiTestRun(form,quiet){
 const base=aiNormBase(form.base),key=aiKeyClean(form.key),model=String(form.model||'').trim();
 if(!base){setAiStatus('err','<b>缺少 Base URL</b><br>示例：https://api.deepseek.com/v1');return false}
 if(!key&&form.preset!=='ollama'&&!/localhost|127\.0\.0\.1/.test(base)){setAiStatus('err','<b>缺少 API Key</b><br>请填写该接口对应的 Key。');return false}
 if(!model){setAiStatus('err','<b>缺少模型名</b><br>点「获取模型列表」从返回的模型里选择一个。');return false}
 setAiStatus('busy','正在测试连接…（'+esc(AI_PRESET_LABEL[form.preset]||'自定义接口')+' · '+esc(model)+'）');
 const t0=Date.now();
 const body=JSON.stringify({model:model,temperature:0,max_tokens:24,messages:[{role:'user',content:'ping'}]});
 const http=await aiHttp('POST',base+'/chat/completions','Bearer '+(key||'ollama'),body);
 const ok=aiExtract(http);
 if(ok){setAiStatus('ok','<b>✓ 连接正常</b>　'+esc(model)+' 可用 · '+(Date.now()-t0)+' ms');return true}
 const err=aiClassify(http);
 setAiStatus('err','<b>✗ '+esc(err.title)+'</b><br>'+esc(err.hint)+aiErrDetail(err));
 return false;
}
async function aiFetchModels(form){
 const base=aiNormBase(form.base),key=aiKeyClean(form.key);
 if(!base){setAiStatus('err','<b>缺少 Base URL</b><br>示例：https://api.deepseek.com/v1');return []}
 if(!key&&!/localhost|127\.0\.0\.1/.test(base)){setAiStatus('err','<b>缺少 API Key</b><br>请填写对应接口的 Key 后再获取模型列表。');return []}
 setAiStatus('busy','正在从 '+esc(base)+' 获取模型列表…');
 const http=await aiHttp('GET',base+'/models','Bearer '+(key||'ollama'),'');
 if(!http.ok){const err=aiClassify(http);setAiStatus('err','<b>✗ '+esc(err.title)+'</b><br>'+esc(err.hint)+aiErrDetail(err));return []}
 let j;try{j=JSON.parse(http.body||'{}')}catch(e){j=null}
 const ids=(j&&Array.isArray(j.data)?j.data:[]).map(x=>x&&x.id).filter(Boolean);
 if(!ids.length){setAiStatus('err','<b>接口未返回模型列表</b><br>该服务可能不支持 /models；可手动填写模型名后点「测试连接」。');return []}
 const chat=ids.filter(m=>!AI_IMAGE_RE.test(m)),img=ids.filter(m=>AI_IMAGE_RE.test(m));
 const cur=String(form.model||'').trim();
 let pick=cur;
 if(!pick||chat.indexOf(pick)<0){
  pick=chat[0];
  const inp=document.getElementById('ai-model');if(inp)inp.value=pick;
 }
 aiRenderChips(chat,pick);aiRenderDatalist(chat);
 setAiStatus('ok','<b>✓ 已识别 '+chat.length+' 个对话模型</b>'+(img.length?'（已过滤 '+img.length+' 个图像模型：'+esc(img.join('、'))+'）':'')+'<br>点选芯片切换模型，再点「保存并验证」。');
 return chat;
}
async function aiAnalyze(st,prompt){
 const base=aiNormBase(st.base),key=aiKeyClean(st.key),model=String(st.model||'').trim();
 const body=JSON.stringify({model:model,temperature:0.2,max_tokens:1600,messages:[{role:'user',content:prompt}]});
 const http=await aiHttp('POST',base+'/chat/completions','Bearer '+(key||'ollama'),body);
 const hit=aiExtract(http);
 if(hit&&hit.txt)return {text:hit.txt,model:model,fallback:''};
 const err=hit?{title:'模型未返回正文',hint:'模型只返回了思考内容或空内容，请重试或换一个模型。',detail:'finish='+(hit.finish||'')+' reasoning='+((hit.reasoning||'').length),retryable:true}:aiClassify(http);
 err.model=model;
 const e=new Error(err.hint||'AI 请求失败');e.info=err;throw e;
}
function askAI(q,chosen,target){
 const st=S.settings;
 const out=target||document.getElementById('ai-out');if(!out)return;
 const key0=aiKeyClean(st.key);
 if(!key0&&st.preset!=='ollama'&&!/localhost|127\.0\.0\.1/.test(st.base||'')){
  modal('<h3>尚未配置 API Key</h3><div class="note">AI 分析为按需触发，需要先在「设置」填写密钥或点「测试连接」确认配置。未配置时全部刷题、错题、模考功能完整可用。</div>'+
   '<div class="modal-acts"><button class="btn line" data-act="modal-close">取消</button><button class="btn" data-act="ai-goto">去设置</button></div>');return;
 }
 const cacheKey=sha([q.uid,(q.answer||[]).join(''),st.base,st.model,PROMPT_V].join('|'));
 if(S.aiCache[cacheKey]){renderAI(out,S.aiCache[cacheKey],true,cacheKey);return}
 const payload={stem:q.stem,options:q.options,chosen:chosen||[],answer:q.answer,reference:q.reference||''};
 modal('<h3>确认发送当前单题给 AI？</h3><div class="note">服务商：<b>'+esc(AI_PRESET_LABEL[st.preset]||'自定义接口')+'</b>　模型：<b>'+esc(st.model)+'</b><br>仅发送本题题干、选项、你的选择、标准答案与依据条款；不上传题库，不做后台调用。结果缓存本机。</div>'+
  '<pre>'+esc(JSON.stringify(payload,null,2))+'</pre><div class="modal-acts"><button class="btn line" data-act="modal-close">取消</button><button class="btn" id="m-send">确认并分析</button></div>');
 document.getElementById('m-send').onclick=async()=>{
  const btn=document.getElementById('m-send');btn.textContent='分析中...';btn.disabled=true;
  const prompt='你是严谨的考试辅导老师。请只依据题目本身与给出的标准答案，输出固定四段，不要臆造法条编号：\n'+
   '【结论】正确选项是什么\n【错项辨析】为什么用户所选的选项错误（若用户答对则说明其余错项错在哪）\n'+
   '【正确项依据】为什么正确选项正确，结合题干关键词\n【关联知识点】本题考察的知识点与易混点\n\n'+
   '题目：'+q.stem+'\n选项：'+JSON.stringify(q.options)+'\n用户选择：'+(chosen||[]).join('')+
   '\n标准答案：'+(q.answer||[]).join('')+'\n已有依据：'+(q.reference||'无');
  try{
   const res=await aiAnalyze(st,prompt);
   S.aiCache[cacheKey]=res.text;save();closeModal();renderAI(out,res.text,false,cacheKey);
  }catch(e){
   closeModal();
   const info=(e&&e.info)||{title:'分析失败',hint:String((e&&e.message)||e),detail:''};
   out.innerHTML='<div class="ai-box ai-fail"><b>分析失败：'+esc(info.title||'请求失败')+'</b><br>'+esc(info.hint||'')+aiErrDetail(info)+
    '<div style="margin-top:8px"><button class="btn line sm" data-act="ai-goto">检查 AI 设置</button></div></div>';
  }
 };
}
function renderAI(el,txt,cached,key){
 el.innerHTML='<div class="ai-box"><div class="ai-hd"><span>✦ AI 按需分析'+(cached?'（本机缓存）':'')+'</span><button class="btn line sm" data-act="ai-bad" data-k="'+esc(key)+'">标记有误</button></div>'+esc(txt)+'</div>';
}
ACTIONS['ai-goto']=()=>{closeModal();UI.tab='settings';render()};
ACTIONS['ai-bad']=el=>{delete S.aiCache[el.dataset.k];save();toast('已清除本题缓存，下次点按可重新生成');const box=el.closest('.ai-box');if(box)box.remove()};
ACTIONS['ask-ai']=()=>{
 const P=PRACTICE,q=qById(P.queue[P.idx]);
 if(q)askAI(q,ansState(P.idx).chosen,document.getElementById('ai-out'));
};
ACTIONS['note-open']=()=>{
 const P=PRACTICE,uid=P.queue[P.idx];
 modal('<h3>本题笔记</h3><textarea class="input" id="note-txt" placeholder="记录易错点、记忆口诀…">'+esc(S.notes[uid]||'')+'</textarea>'+
  '<div class="modal-acts"><button class="btn line" data-act="modal-close">取消</button><button class="btn" id="note-save">保存笔记</button></div>');
 document.getElementById('note-save').onclick=()=>{const v=document.getElementById('note-txt').value.trim();if(v)S.notes[uid]=v;else delete S.notes[uid];save();closeModal();renderPracticeScreen();toast('笔记已保存')};
};

/* ---------- 题库导入（含格式说明引导、清洗校验、微信/系统分享解析） ---------- */
const IMP_JSON_SAMPLE=[
 {question:'配电变压器中性点直接接地的系统属于哪一种？',options:{A:'TN 系统',B:'TT 系统',C:'IT 系统',D:'TN-C-S 系统'},answer:'A',type:'single',analysis:'TN 系统电源中性点直接接地，设备外露可导电部分通过保护线接地。',reference:'GB 50054-2011'},
 {question:'下列属于防止间接接触电击的保护措施有？',options:{A:'保护接地',B:'保护接零',C:'等电位联结',D:'绝缘监察'},answer:'ABC',type:'multiple',analysis:'保护接地、保护接零与等电位联结均可降低接触电压。'},
 {question:'低压配电系统中，保护接地与保护接零可以在同一系统内混用。',options:{A:'正确',B:'错误'},answer:'B',type:'judge'}
];
const IMP_CSV_SAMPLE='题干,选项A,选项B,选项C,选项D,答案,题型,解析,依据\n配电变压器中性点直接接地的系统属于哪一种？,TN 系统,TT 系统,IT 系统,TN-C-S 系统,A,单选,……,GB 50054-2011\n下列属于防止间接接触电击的保护措施有？,保护接地,保护接零,等电位联结,绝缘监察,ABC,多选,……,\n低压配电系统中保护接地与保护接零可以在同一系统内混用。,正确,错误,,,B,判断,……,';
const IMP_TXT_SAMPLE='1. 配电变压器中性点直接接地的系统属于哪一种？\nA. TN 系统\nB. TT 系统\nC. IT 系统\nD. TN-C-S 系统\n答案：A\n解析：……\n依据：GB 50054-2011\n\n2. 下列属于防止间接接触电击的保护措施有？\nA. 保护接地\nB. 保护接零\nC. 等电位联结\nD. 绝缘监察\n答案：ABC\n解析：……\n\n3. 低压配电系统中，保护接地与保护接零可以在同一系统内混用。\nA. 正确\nB. 错误\n答案：B';
let IMP_TAB='json';

function impNormType(v,fallback){
 const s=String(v==null?'':v).toLowerCase().replace(/\s+/g,'');
 if(!s)return fallback||'';
 if(s.includes('multiple')||s.includes('多选')||s.includes('多项选择')||s.includes('不定项')||s.includes('checkbox')||s.includes('multi'))return 'multiple';
 if(s.includes('judge')||s.includes('判断')||s.includes('是非')||s.includes('truefalse')||s.includes('tf'))return 'judge';
 if(s.includes('fill')||s.includes('填空')||s.includes('short')||s.includes('简答')||s.includes('问答'))return 'unsupported';
 if(s.includes('single')||s.includes('单选')||s.includes('单项')||s.includes('radio')||s.includes('选择'))return 'single';
 return fallback||'';
}
const IMP_TRUE=['对','正确','是','√','t','true','y','yes','1','a'];
const IMP_FALSE=['错','错误','否','×','f','false','n','no','0','b'];
function impLooksBool(v){
 const s=String(v==null?'':v).trim().toLowerCase().replace(/\s+/g,'');
 return IMP_TRUE.includes(s)||IMP_FALSE.includes(s);
}
/* 仅用于题型推断：A/B 这类字母只有配合「正确/错误」选项时才算判断题，避免把单选题误判成判断 */
function impBoolWord(v){
 const s=String(v==null?'':v).trim().toLowerCase().replace(/\s+/g,'');
 return ['对','正确','是','√','错','错误','否','×','true','false'].includes(s);
}
function impNormOptions(raw){
 const out={};
 if(raw==null||raw==='')return out;
 if(Array.isArray(raw)){
  raw.forEach((v,i)=>{const k='ABCDEFGHIJ'[i];if(v!=null&&String(v).trim())out[k]=String(v).trim()});
  return out;
 }
 if(typeof raw==='object'){
  Object.keys(raw).forEach(k=>{
   const kk=String(k).trim().toUpperCase().replace(/[．.、\)）:：\s]/g,'');
   const m=kk.match(/^(?:选项|OPTION)?([A-J])$/);
   const key=m?m[1]:'';
   const v=raw[k];
   if(key&&v!=null&&String(v).trim())out[key]=String(v).trim();
  });
  const sorted={};Object.keys(out).sort().forEach(k=>sorted[k]=out[k]);return sorted;
 }
 const s=String(raw).trim().replace(/[Ａ-Ｊ]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-0xFEE0));
 const re=/(?:^|[\s\u3000])([A-J])\s*[．.、\)）:：]\s*/g;let m,marks=[];
 while((m=re.exec(s)))marks.push({k:m[1],start:m.index,end:re.lastIndex});
 for(let i=0;i<marks.length;i++){
  const end=marks[i+1]?marks[i+1].start:s.length;
  const val=s.slice(marks[i].end,end).trim();
  if(val)out[marks[i].k]=val;
 }
 const sorted={};Object.keys(out).sort().forEach(k=>sorted[k]=out[k]);return sorted;
}
function impNormAnswer(raw,type){
 let s=String(raw==null?'':raw).trim();
 if(!s)return [];
 const low=s.toLowerCase().replace(/\s+/g,'');
 if(type==='judge'){
  if(IMP_TRUE.includes(low))return ['A'];
  if(IMP_FALSE.includes(low))return ['B'];
 }
 s=s.toUpperCase().replace(/[Ａ-Ｊ]/g,ch=>String.fromCharCode(ch.charCodeAt(0)-0xFEE0));
 s=s.replace(/(?:正确答案|参考答案|答案)\s*[:：]?\s*/g,'').trim();
 if(type==='judge'){
  const l=s.toLowerCase().replace(/\s+/g,'');
  if(IMP_TRUE.includes(l))return ['A'];
  if(IMP_FALSE.includes(l))return ['B'];
 }
 const letters=s.match(/[A-J]/g);
 if(letters&&letters.length)return Array.from(new Set(letters)).sort();
 return [String(raw).trim()];
}
function impDetectFormat(name,txt){
 const low=String(name||'').toLowerCase(),t=String(txt||'').replace(/^\uFEFF/,'').trim();
 if(low.endsWith('.json'))return 'json';
 if(low.endsWith('.csv'))return 'csv';
 if(low.endsWith('.tsv'))return 'tsv';
 if(t.startsWith('[')||t.startsWith('{')){try{JSON.parse(t);return 'json'}catch(e){}}
 const first=(t.split(/\r?\n/)[0]||'');
 if(/题干|question|stem/i.test(first)&&/答案|answer/i.test(first)){
  if(first.includes('\t'))return 'tsv';
  if(first.includes(','))return 'csv';
 }
 return 'text';
}
function impParseJson(txt,bankName){
 let d;try{d=JSON.parse(String(txt).replace(/^\uFEFF/,''))}catch(e){throw new Error('JSON 语法有误：'+e.message)}
 let items=[],name=bankName;
 if(Array.isArray(d))items=d;
 else if(d&&Array.isArray(d.questions)){items=d.questions;if(d.name)name=String(d.name)}
 else if(d&&Array.isArray(d.banks)){items=d.banks.reduce((a,b)=>a.concat(b&&b.questions||[]),[]);if(d.banks[0]&&d.banks[0].name&&!d.name)name=String(d.banks[0].name)}
 else if(d&&Array.isArray(d.data))items=d.data;
 else throw new Error('JSON 顶层应为题目数组，或 { "name": "题库名", "questions": [...] }');
 return {items:items,name:name};
}
function impParseDelimited(txt,sep){
 const s=String(txt).replace(/^\uFEFF/,'');const rows=[];let row=[],cur='',q=false;
 for(let i=0;i<s.length;i++){
  const c=s[i];
  if(q){if(c==='"'){if(s[i+1]==='"'){cur+='"';i++}else q=false}else cur+=c}
  else if(c==='"'&&cur===''){q=true}
  else if(c===sep){row.push(cur.trim());cur=''}
  else if(c==='\r'||c==='\n'){
   if(c==='\r'&&s[i+1]==='\n')i++;
   row.push(cur.trim());cur='';
   if(row.some(x=>x!==''))rows.push(row);
   row=[];
  }else cur+=c;
 }
 if(cur!==''||row.length){row.push(cur.trim());if(row.some(x=>x!==''))rows.push(row)}
 return rows;
}
function impCsvToItems(rows){
 const head=(rows[0]||[]).map(h=>String(h||'').trim());
 const findHead=aliases=>head.findIndex(h=>{const l=h.toLowerCase().replace(/\s+/g,'');return aliases.some(a=>l.includes(a.toLowerCase()))});
 const iq=findHead(['题干','题目','问题','question','stem','title']);
 const ia=findHead(['答案','answer','correct']);
 if(iq<0||ia<0)throw new Error('第一行必须是表头，且包含「题干」和「答案」列（复制示例表头即可）');
 const it=findHead(['题型','类型','type']);
 const ian=findHead(['解析','analysis','explanation']);
 const ir=findHead(['依据','条款','出处','reference']);
 const iopts={};
 for(const k of 'ABCDEFGHIJ'){
  const idx=head.findIndex(h=>{const u=h.trim().toUpperCase();return u===k||u==='选项'+k||u==='OPTION'+k||u===k+'选项'});
  if(idx>=0)iopts[k]=idx;
 }
 if(!Object.keys(iopts).length)throw new Error('表头缺少选项列：请使用「选项A、选项B、选项C、选项D…」或「A、B、C、D」列');
 const out=[];
 for(let r=1;r<rows.length;r++){
  const row=rows[r];if(!row.some(x=>x))continue;
  const options={};Object.keys(iopts).forEach(k=>{const v=row[iopts[k]];if(v)options[k]=v});
  const typeRaw=it>=0?row[it]:'';
  out.push({question:row[iq],options:options,answer:row[ia],type:impNormType(typeRaw,''),analysis:ian>=0?row[ian]:'',reference:ir>=0?row[ir]:''});
 }
 return out;
}
function impParseText(txt){
 const clean=String(txt).replace(/^\uFEFF/,'').replace(/\r\n/g,'\n').replace(/\r/g,'\n');
 const blocks=clean.split(/\n(?=\s*(?:第\s*\d+\s*题|\d+\s*[．.、\)）]\s*))|\n\s*[-—]{3,}\s*\n/);
 const out=[];
 for(const raw of blocks){
  const lines=raw.split('\n').map(x=>x.trim().replace(/^#{1,6}\s*/,'').replace(/^>\s*/,'').replace(/\*\*/g,'').replace(/^[-*]\s+(?=[\u4e00-\u9fa5A-Za-z（(])/,'')).filter(Boolean);
  if(!lines.length)continue;
  let stem='',ans='',opts={},analysis='',reference='',type='',skill='',lastOpt='';
  const optRe=/^([A-J])\s*[．.、\)）:：]\s*(.*)$/;
  for(let rawLine of lines){
   const line=rawLine.replace(/^\d+\s*[．.、\)）]\s*/,'').replace(/^第\s*\d+\s*题\s*[．.、:：]?\s*/,'').trim();
   if(!line)continue;
   const ma=line.match(/^(?:正确答案|参考答案|答案)\s*[:：]?\s*(.*)$/);
   const mp=line.match(/^(?:答案)?解析\s*[:：]\s*(.*)$/);
   const mr=line.match(/^(?:依据|条款|出处)\s*[:：]\s*(.*)$/);
   const mt=line.match(/^(?:题型|类型)\s*[:：]\s*(.*)$/);
   if(ma&&ma[1].trim()!==''){ans=ma[1].trim();skill='ans';lastOpt='';continue}
   if(mp){analysis=mp[1].trim();skill='analysis';lastOpt='';continue}
   if(mr){reference=mr[1].trim();skill='reference';lastOpt='';continue}
   if(mt){type=mt[1].trim();skill='type';lastOpt='';continue}
   if(optRe.test(line)){
    // 同一行可能连写多个选项：A. xx  B. yy
    const re=/(?:^|\s)([A-J])\s*[．.、\)）:：]\s*/g;let m,marks=[];
    while((m=re.exec(line)))marks.push({k:m[1],start:m.index,end:re.lastIndex});
    if(marks.length){
     for(let i=0;i<marks.length;i++){
      const v=line.slice(marks[i].end,marks[i+1]?marks[i+1].start:line.length).trim();
      if(v)opts[marks[i].k]=v;
     }
     lastOpt=marks[marks.length-1].k;skill='opt';
     continue;
    }
   }
   if(skill==='opt'&&lastOpt){opts[lastOpt]=(opts[lastOpt]?opts[lastOpt]+' ':'')+line;continue}
   if(skill==='analysis'){analysis=(analysis?analysis+' ':'')+line;continue}
   if(skill==='reference'){reference=(reference?reference+' ':'')+line;continue}
   if(!stem){stem=line;skill='stem'}else if(skill==='stem'){stem+=' '+line}
  }
  if(stem||ans||Object.keys(opts).length)out.push({question:stem,options:opts,answer:ans,type:type,analysis:analysis,reference:reference});
 }
 return out;
}
function impNormalizeBatch(items,name,bid,skipped){
 const out=[],seen=new Set();
 (items||[]).forEach((it,idx)=>{
  if(!it||typeof it!=='object'){skipped.push({index:idx,reason:'不是有效的题目对象'});return}
  const stem=String(it.question!=null?it.question:(it.stem!=null?it.stem:(it['题干']!=null?it['题干']:'question' in it?it.question:''))).trim();
  if(!stem){skipped.push({index:idx,reason:'题干为空'});return}
  const rawType=it.type!=null?it.type:(it['题型']||'');
  let opts=impNormOptions(it.options!=null?it.options:(it['选项']!=null?it['选项']:''));
  const rawAns=it.answer!=null?it.answer:(it['答案']!=null?it['答案']:'');
  const ansEmpty=(rawAns==null)||(Array.isArray(rawAns)&&rawAns.length===0)||String(rawAns).trim()==='';
  if(ansEmpty){skipped.push({index:idx,reason:'缺少标准答案',stem:stem.slice(0,24)});return}
  let qtype=impNormType(rawType,'');
  if(qtype==='unsupported'){skipped.push({index:idx,reason:'暂不支持填空/简答题型，仅支持单选、多选、判断',stem:stem.slice(0,24)});return}
  const judgeOpts=Object.keys(opts).length===2&&!!opts.A&&!!opts.B&&/^(正确|对|√|是|true)$/i.test(opts.A)&&/^(错误|错|×|否|false)$/i.test(opts.B);
  if(!qtype&&(impBoolWord(rawAns)||judgeOpts))qtype='judge';
  if(qtype==='judge'&&(!opts.A||!opts.B)){opts=Object.assign({},opts);if(!opts.A)opts.A='正确';if(!opts.B)opts.B='错误'}
  const ans=impNormAnswer(rawAns,qtype);
  if(!ans.length){skipped.push({index:idx,reason:'答案无法识别',stem:stem.slice(0,24)});return}
  if(!Object.keys(opts).length){skipped.push({index:idx,reason:'缺少选项（需提供 A/B/C/D… 选项）',stem:stem.slice(0,24)});return}
  if(!qtype)qtype=ans.length>1?'multiple':'single';
  if(qtype==='judge'&&ans.length>1){skipped.push({index:idx,reason:'判断题只能有一个答案',stem:stem.slice(0,24)});return}
  const bad=ans.find(a=>!opts[a]);
  if(bad){skipped.push({index:idx,reason:'答案 '+bad+' 不在选项中',stem:stem.slice(0,24)});return}
  if(qtype==='single'&&ans.length>1)qtype='multiple';
  if(qtype==='single'&&ans.length!==1){skipped.push({index:idx,reason:'单选题只能有一个答案',stem:stem.slice(0,24)});return}
  const uid=sha(stem+'|'+JSON.stringify(opts));
  if(seen.has(uid)||qById(uid)){skipped.push({index:idx,reason:'与已有题目重复，已跳过',stem:stem.slice(0,24)});return}
  seen.add(uid);
  out.push({uid:uid,bank_id:bid,num:out.length+1,type:qtype,stem:stem,options:opts,answer:ans,
   analysis:String(it.analysis!=null?it.analysis:(it['解析']!=null?it['解析']:(it.explanation!=null?it.explanation:''))).trim(),
   reference:String(it.reference!=null?it.reference:(it['依据']!=null?it['依据']:'')).trim(),
   tags:Array.isArray(it.tags)?it.tags:[],source:name,source_loc:'import:'+(out.length+1),images:[]});
 });
 return out;
}
function importText(name,txt){
 const sourceName=String(name||'粘贴导入.txt');
 let bankName=sourceName.replace(/\.[^.]+$/,'');
 const fmt=impDetectFormat(sourceName,txt);
 let parsedItems=[];
 if(fmt==='json'){
  const r=impParseJson(txt,bankName);parsedItems=r.items;bankName=r.name||bankName;
 }else if(fmt==='csv'||fmt==='tsv'){
  const rows=impParseDelimited(txt,fmt==='tsv'?'\t':',');
  if(!rows.length)throw new Error('CSV 文件为空');
  parsedItems=impCsvToItems(rows);
 }else{
  parsedItems=impParseText(txt);
 }
 if(!parsedItems.length)throw new Error('未识别到题目：请按《格式说明》整理（支持 JSON、CSV、TXT / Markdown）');
 bankName=bankName.replace(/^\d{4}[-_]\d{2}[-_]\d{2}[-_ ]?/,'').trim()||('导入题库 '+today());
 const bid='b_'+sha(bankName+Date.now()).slice(0,8);
 const skipped=[];
 const valid=impNormalizeBatch(parsedItems,sourceName,bid,skipped);
 if(!valid.length){
  const first=skipped[0]?('第 '+(skipped[0].index+1)+' 题：'+skipped[0].reason):'没有可导入的题目';
  throw new Error('没有可导入的有效题目（如 '+first+'）');
 }
 S.extra=(S.extra||[]).concat(valid);
 S.banks=S.banks||[];
 S.banks.push({id:bid,name:bankName,desc:'导入于 '+today()+' · '+valid.length+' 题',source:sourceName,builtin:false,count:valid.length});
 save();
 return {bankId:bid,count:valid.length,name:bankName,skipped:skipped,total:parsedItems.length};
}

/* ---------- 导入引导界面 ---------- */
function impGuideHtml(tab){
 if(tab==='csv'){
  return '<div class="imp-lead"><b>CSV / TSV 表格</b> · 第一行必须是表头，支持的列名：<code>题干</code> <code>选项A</code>…<code>选项J</code>（或 <code>A</code>…<code>J</code>）<code>答案</code> <code>题型</code> <code>解析</code> <code>依据</code>。答案填字母，多选写 <code>ABC</code>；题型可写 单选/多选/判断，也可省略由程序判断。</div>'+
   '<pre class="imp-pre" id="imp-sample">'+esc(IMP_CSV_SAMPLE)+'</pre>'+
   '<div class="row wrap" style="margin-top:8px"><button class="btn ghost sm" data-act="imp-copy" data-k="csv">复制 CSV 模板</button><button class="btn line sm" data-act="imp-fill" data-k="csv">填入示例试试</button></div>'+
   '<div class="imp-tip">Excel 题库：在电脑上「另存为 → CSV UTF-8（逗号分隔）」，确认第一行是表头后再导入；含英文逗号的选项请用双引号包起来。</div>';
 }
 if(tab==='txt'){
  return '<div class="imp-lead"><b>TXT / Markdown 文本</b> · 每题以「1.」「2、」或「第1题」开头，选项每行一个（<code>A. 内容</code>），再写 <code>答案：A</code>，可选 <code>解析：</code> <code>依据：</code>。判断题可只写 <code>答案：对</code> 或 <code>答案：错</code>，不写选项时自动按 A 正确 / B 错误 处理。</div>'+
   '<pre class="imp-pre" id="imp-sample">'+esc(IMP_TXT_SAMPLE)+'</pre>'+
   '<div class="row wrap" style="margin-top:8px"><button class="btn ghost sm" data-act="imp-copy" data-k="txt">复制 TXT 模板</button><button class="btn line sm" data-act="imp-fill" data-k="txt">填入示例试试</button></div>'+
   '<div class="imp-tip">适合从 Word / 网页 / 公众号复制出来的文字题；带 <code>#</code>、<code>**</code>、<code>&gt;</code> 等 Markdown 标记会自动清理。</div>';
 }
 if(tab==='rules'){
  return '<div class="imp-rules">'+
   '<div class="imp-rule"><b>1. 支持的格式</b><span>JSON（推荐）、CSV、TSV、TXT、Markdown。文件编码 UTF-8（也兼容 GBK），单个文件不超过 2MB。应用内直接解析 Excel(.xlsx)、Word(.docx)、PDF、图片暂无内置能力，请先清洗为以上格式；把这类文件从微信转发过来时，应用会提示转换方法。</span></div>'+
   '<div class="imp-rule"><b>2. 每题必须有题干和标准答案</b><span><code>question</code>（题干）与 <code>answer</code>（答案）为必填；缺答案的题不会导入，也不会自动猜答案。单选题答案为一个字母，多选题为多个字母（如 <code>ABC</code> 或 <code>["A","B"]</code>），判断题答案可写 <code>对 / 错</code> 或 <code>A / B</code>。</span></div>'+
   '<div class="imp-rule"><b>3. 选项与题型</b><span>选项用 <code>options</code> 对象或 <code>A–J</code> 列；题型 <code>type</code> 支持 <code>single</code> 单选、<code>multiple</code> 多选、<code>judge</code> 判断（也可写中文），省略时按答案自动判断。判断题可省略选项，程序自动补「A 正确 / B 错误」。答案字母必须存在于选项中。</span></div>'+
   '<div class="imp-rule"><b>4. 校验与去重</b><span>导入时逐题校验：题干为空、缺答案、答案不在选项中、题型不支持（填空/简答）都会跳过并在导入报告中说明原因；题干与选项完全相同的题视为重复题自动跳过，不会覆盖已有题目。</span></div>'+
   '<div class="imp-rule"><b>5. 清洗步骤建议</b><span>Excel/Word 原题 → 去掉页眉页脚和解析混排 → 每题整理为「题干 + 选项 + 答案 + 解析 + 依据」→ 保存为 CSV UTF-8 或 JSON 数组 → 在手机端导入。本仓库 `importer/` 的 Python 清洗脚本可批量处理 xlsx/xls/docx/html/扫描件，导出 JSON 后可放到手机导入。</span></div>'+
   '<div class="imp-rule"><b>6. 从微信 / 文件管理器直接导入</b><span>在微信里打开题库文件 → 右上角「…」→「用其他应用打开」→ 选择「刷题通」；或在文件管理器长按文件 → 分享 → 刷题通。应用会读取文件并按上述规则直接导入为新题库，不需要先保存再手动找文件。</span></div>'+
   '</div>';
 }
 return '<div class="imp-lead"><b>JSON（推荐）</b> · 一个数组，每道题一个对象。必填 <code>question</code>（题干）、<code>answer</code>（答案）；建议同时给 <code>options</code>、<code>type</code>、<code>analysis</code>、<code>reference</code>。也可以写成 <code>{ "name": "题库名", "questions": [...] }</code> 给题库命名。</div>'+
  '<pre class="imp-pre" id="imp-sample">'+esc(JSON.stringify(IMP_JSON_SAMPLE,null,2))+'</pre>'+
  '<div class="row wrap" style="margin-top:8px"><button class="btn ghost sm" data-act="imp-copy" data-k="json">复制 JSON 模板</button><button class="btn line sm" data-act="imp-fill" data-k="json">填入示例试试</button></div>'+
  '<div class="imp-tip">字段说明：<code>question</code> 题干；<code>options</code> 选项对象（A–J）；<code>answer</code> 答案字母，多选写 <code>"ABC"</code>；<code>type</code> 可填 <code>single / multiple / judge</code> 或 单选/多选/判断；<code>analysis</code> 解析；<code>reference</code> 依据条款。字段名也兼容 题干/选项/答案/解析/依据 中文写法。</div>';
}
function impSheetHtml(){
 const tabs=[['json','JSON'],['csv','CSV 表格'],['txt','TXT 文本'],['rules','清洗规则']];
 return '<div class="sheet-h">导入题库 <button data-act="sheet-close">关闭</button></div>'+
  '<div class="imp-steps">'+
   '<div class="imp-step"><b>① 认识格式</b><span>题库先整理成 JSON / CSV / TXT / Markdown，每题必须有题干和标准答案。</span></div>'+
   '<div class="imp-step"><b>② 选文件或粘贴</b><span>支持从微信「用其他应用打开」直接转发到刷题通；单文件 ≤2MB。</span></div>'+
   '<div class="imp-step"><b>③ 自动校验并入库</b><span>导入后新建独立题库，不符合规则的题会被跳过并说明原因。</span></div>'+
  '</div>'+
  '<div class="imp-actions">'+
   '<label class="btn" for="file-import">选择文件导入</label>'+
   '<input type="file" id="file-import" accept=".json,.csv,.tsv,.txt,.md,application/json,text/plain,text/csv,text/markdown" hidden>'+
   '<button class="btn ghost" data-act="imp-paste-toggle">粘贴文本导入</button>'+
   '<div id="imp-paste-box" hidden>'+
    '<textarea class="input" id="imp-txt" placeholder="把整理好的 JSON / CSV / TXT 粘贴到这里，然后点「解析并导入」"></textarea>'+
    '<div id="imp-err" class="imp-err" hidden></div>'+
    '<div class="row" style="margin-top:8px"><button class="btn block" data-act="imp-paste-go">解析并导入</button><button class="btn line" data-act="imp-paste-toggle">收起</button></div>'+
   '</div>'+
  '</div>'+
  '<div class="imp-tabs">'+tabs.map(t=>'<button class="chip imp-tab '+(IMP_TAB===t[0]?'on':'')+'" data-act="imp-tab" data-k="'+t[0]+'">'+t[1]+'</button>').join('')+'</div>'+
  '<div id="imp-guide" class="imp-guide">'+impGuideHtml(IMP_TAB)+'</div>';
}
const IMP_TEMPLATES={json:JSON.stringify(IMP_JSON_SAMPLE,null,2),csv:IMP_CSV_SAMPLE,txt:IMP_TXT_SAMPLE};
ACTIONS['import-open']=()=>{
 closeModal();
 sheet(impSheetHtml());
 const body=document.getElementById('sheet-body');if(body)body.scrollTop=0;
};
ACTIONS['imp-tab']=el=>{
 IMP_TAB=el.dataset.k||'json';
 document.querySelectorAll('.imp-tab').forEach(b=>b.classList.toggle('on',b.dataset.k===IMP_TAB));
 const g=document.getElementById('imp-guide');if(g)g.innerHTML=impGuideHtml(IMP_TAB);
};
function impCopyText(text){
 try{if(window.AndroidBridge&&window.AndroidBridge.copyText&&window.AndroidBridge.copyText(text)){toast('已复制到剪贴板');return true}}catch(e){}
 const ta=document.createElement('textarea');ta.value=text;ta.setAttribute('readonly','');ta.style.position='fixed';ta.style.left='-9999px';document.body.appendChild(ta);
 ta.select();let ok=false;try{ok=document.execCommand('copy')}catch(e){}
 document.body.removeChild(ta);
 toast(ok?'已复制到剪贴板':'复制失败，请长按示例手动复制');
 return ok;
}
ACTIONS['imp-copy']=el=>{const k=el.dataset.k;impCopyText(IMP_TEMPLATES[k]||'')};
function impShowPaste(text){
 const box=document.getElementById('imp-paste-box');if(!box)return;
 box.hidden=false;
 const ta=document.getElementById('imp-txt');if(ta&&text!=null)ta.value=text;
 const err=document.getElementById('imp-err');if(err)err.hidden=true;
 if(box.scrollIntoView)box.scrollIntoView({block:'nearest'});
}
ACTIONS['imp-fill']=el=>{impShowPaste(IMP_TEMPLATES[el.dataset.k]||'');toast('示例已填入，点「解析并导入」试用')};
ACTIONS['imp-paste-toggle']=()=>{
 const box=document.getElementById('imp-paste-box');if(!box)return;
 const err=document.getElementById('imp-err');if(err)err.hidden=true;
 box.hidden=!box.hidden;
 if(!box.hidden&&box.scrollIntoView)box.scrollIntoView({block:'nearest'});
};
function impShowError(msg){
 const box=document.getElementById('imp-err');
 if(box){box.hidden=false;box.innerHTML='<b>导入失败：</b>'+esc(msg);if(box.scrollIntoView)box.scrollIntoView({block:'nearest'})}
 toast('导入失败：'+msg);
}
function openBankAfterImport(id){
 UI.tab='bank';UI.bankFrom='bank';UI.bank=id;renderBankDetail();
}
function showImportReport(r,opts){
 const sk=r.skipped||[];
 let h='<h3>导入完成</h3><div class="note">已导入「'+esc(r.name)+'」共 <b>'+r.count+'</b> 题'+(sk.length?'，跳过 '+sk.length+' 题。':'。')+'</div>';
 if(sk.length){
  h+='<div class="imp-skips">';
  sk.slice(0,20).forEach(s=>{h+='<div class="imp-skip"><span class="tag red">第 '+(s.index+1)+' 题</span><span>'+esc(s.reason)+(s.stem?'：'+esc(s.stem):'')+'</span></div>'});
  if(sk.length>20)h+='<div class="imp-skip">…另有 '+(sk.length-20)+' 题被跳过</div>';
  h+='</div><div class="note" style="margin-top:8px">按《格式说明》修正被跳过的题后可再次导入，已导入的题会自动去重。</div>';
 }
 h+='<div class="modal-acts"><button class="btn line" data-act="modal-close">留在当前页</button><button class="btn" data-act="imp-goto-bank" data-id="'+esc(r.bankId)+'">查看题库</button></div>';
 modal(h);
}
ACTIONS['imp-goto-bank']=el=>{closeModal();openBankAfterImport(el.dataset.id)};
function doImportFromSheet(name,txt){
 if(!txt||!String(txt).trim()){impShowError('文件或粘贴内容为空');return null}
 let r;try{r=importText(name,txt)}catch(e){impShowError(String(e&&e.message||e));return null}
 closeSheet();
 openBankAfterImport(r.bankId);
 if(r.skipped&&r.skipped.length)showImportReport(r);
 else toast('已导入「'+r.name+'」'+r.count+' 题');
 return r;
}
function impDecodeBytes(buf){
 const u8=new Uint8Array(buf);
 try{return new TextDecoder('utf-8',{fatal:true}).decode(u8).replace(/^\uFEFF/,'')}
 catch(e){
  try{return new TextDecoder('gbk').decode(u8)}catch(e2){return new TextDecoder('utf-8').decode(u8).replace(/^\uFEFF/,'')}
 }
}
function impReadFile(file){
 if(file.size>2*1024*1024)return Promise.reject(new Error('文件超过 2MB，请精简或拆分题库'));
 if(file.arrayBuffer)return file.arrayBuffer().then(impDecodeBytes);
 return file.text();
}
window.__androidImport=(name,txt)=>{doImportFromSheet(name,txt)};

/* ---------- 微信 / 文件管理器分享到本应用直接导入 ---------- */
function impSharedErrorHint(reason){
 if(reason==='binary-format')return '这是 Excel / Word / PDF 等二进制文件，应用内暂不直接解析。请在电脑端另存为 CSV（UTF-8）或按《格式说明》整理成 JSON 后再导入。';
 if(reason==='binary-content')return '文件内容不是文本题库，可能是图片、压缩包或改过后缀的二进制文件。';
 if(reason==='too-large')return '文件超过 2MB 上限，请拆分或精简后重试。';
 if(reason==='empty')return '文件内容为空。';
 return reason||'无法识别该文件。';
}
function impHandleShared(items){
 if(!items||!items.length)return;
 const results=[],errors=[];
 for(const it of items){
  const name=it.name||'分享题库.txt';
  if(it.kind==='unsupported'){errors.push({name:name,reason:impSharedErrorHint(it.reason==='binary-content'?'binary-content':'binary-format')});continue}
  if(it.kind==='error'){errors.push({name:name,reason:impSharedErrorHint(it.reason)});continue}
  try{results.push(importText(name,it.content))}
  catch(e){errors.push({name:name,reason:String(e&&e.message||e)})}
 }
 closeSheet();closeModal();
 if(results.length===1&&!errors.length){
  const r=results[0];openBankAfterImport(r.bankId);
  if(r.skipped&&r.skipped.length)showImportReport(r);else toast('已从分享文件导入「'+r.name+'」'+r.count+' 题');
  return;
 }
 if(results.length){
  let h='<h3>分享文件导入完成</h3><div class="note">成功导入 '+results.length+' 个题库：</div><div class="imp-skips">';
  results.forEach(r=>{h+='<div class="imp-skip"><span class="tag green">'+r.count+' 题</span><span>'+esc(r.name)+(r.skipped&&r.skipped.length?'（跳过 '+r.skipped.length+' 题）':'')+'</span></div>'});
  if(errors.length){errors.forEach(e=>{h+='<div class="imp-skip"><span class="tag red">失败</span><span>'+esc(e.name)+'：'+esc(e.reason)+'</span></div>'})}
  h+='</div><div class="modal-acts"><button class="btn line" data-act="modal-close">关闭</button><button class="btn" data-act="imp-goto-bank" data-id="'+esc(results[0].bankId)+'">查看题库</button></div>';
  modal(h);return;
 }
 const e=errors[0]||{name:'分享文件',reason:'不是可识别的题库文件'};
 modal('<h3>无法直接导入</h3><div class="note">「'+esc(e.name)+'」：'+esc(e.reason)+'</div>'+
  '<div class="imp-tip">应用内直接支持 <b>JSON / CSV / TSV / TXT / Markdown</b> 文本题库。也可以点下方「查看格式说明」，按示例整理后点击「选择文件并导入」。</div>'+
  '<div class="modal-acts"><button class="btn line" data-act="modal-close">知道了</button><button class="btn" data-act="import-open">查看格式说明</button></div>');
}
window.__androidShareIncoming=()=>{
 try{
  if(!window.AndroidBridge||!window.AndroidBridge.takeSharedFiles)return;
  const raw=window.AndroidBridge.takeSharedFiles();
  if(!raw||raw==='[]')return;
  impHandleShared(JSON.parse(raw));
 }catch(e){toast('读取分享文件失败：'+(e&&e.message||e))}
};
document.addEventListener('change',e=>{
 if(e.target.id==='file-import'){
  const f=e.target.files&&e.target.files[0];if(!f)return;
  const inp=e.target;
  impReadFile(f).then(t=>{inp.value='';doImportFromSheet(f.name,t)}).catch(err=>{inp.value='';impShowError(String(err&&err.message||err))});
 }
 if(e.target.id==='file-backup'){
  const f=e.target.files[0];if(!f)return;f.text().then(t=>{
   try{const d=JSON.parse(t);if(!d||!Array.isArray(d.attempts))throw new Error('不是有效的刷题通备份');
    S=Object.assign(loadState(),d);save();toast('备份已恢复');UI.tab='home';render();}catch(ex){toast('恢复失败：'+ex.message)}
  });
 }
});
ACTIONS['imp-paste-go']=()=>{
 const ta=document.getElementById('imp-txt');const v=ta?ta.value:'';
 doImportFromSheet('粘贴导入.txt',v);
};

/* ---------- 启动 ---------- */
(function init(){render();setTimeout(()=>{try{if(window.__androidShareIncoming)window.__androidShareIncoming()}catch(e){}},0)})();
