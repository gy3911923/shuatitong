/* 刷题通 · 核心状态与首页/题库模块 */
const STATE_KEY='shuatitong_v2';
/* 仅保留通用 OpenAI 兼容服务商预设；安装包内不内置任何默认 Key、私有接口地址或私有模型列表 */
const PRESETS={
 custom:['',''],
 deepseek:['https://api.deepseek.com/v1','deepseek-chat'],
 kimi:['https://api.moonshot.cn/v1','moonshot-v1-8k'],
 qwen:['https://dashscope.aliyuncs.com/compatible-mode/v1','qwen-plus'],
 openai:['https://api.openai.com/v1','gpt-4o-mini'],
 ollama:['http://127.0.0.1:11434/v1','qwen2.5:7b']
};
const AI_PRESET_LABEL={custom:'自定义接口',deepseek:'DeepSeek 官方',kimi:'Kimi / Moonshot',qwen:'通义千问 DashScope',openai:'OpenAI',ollama:'本地 Ollama'};
function aiNormBase(raw){
 let s=String(raw||'').trim().replace(/\s+/g,'');
 if(!s)return '';
 if(!/^https?:\/\//i.test(s))s='https://'+s;
 s=s.replace(/\/+$/,'');
 s=s.replace(/\/(?:chat\/completions|completions|models)$/i,'').replace(/\/+$/,'');
 try{const u=new URL(s);if(!u.pathname||u.pathname==='/')s=u.origin+'/v1'}catch(e){}
 return s.replace(/\/+$/,'');
}
function aiKeyClean(k){return String(k==null?'':k).replace(/^[\s"'`]+|[\s"'`]+$/g,'').replace(/[\s\u200b\ufeff]+/g,'')}
function aiMigrateSettings(st0){
 const st=st0.settings||{};
 let preset=st.preset||'custom',base=st.base||'',model=st.model||'',key=st.key||'';
 /* 旧版内置的非公共预设（含默认 Key）一律清空，避免安装包与旧本机数据继续携带默认接口/密钥 */
 if(!PRESETS[preset]){preset='custom';base='';model='';key='';}
 const old=base+'|'+model+'|'+key+'|'+preset;
 base=aiNormBase(base);
 key=aiKeyClean(key);
 st0.settings=Object.assign({},st,{preset:preset,base:base,model:model,key:key});
 return old!==(base+'|'+model+'|'+key+'|'+preset);
}
const PROMPT_V='v2';
const TYPE_NAME={single:'单选题',multiple:'多选题',judge:'判断题',fill:'填空题',short:'简答题'};
let S=loadState();
try{if(aiMigrateSettings(S))save()}catch(e){}
let UI={tab:'home',bank:null,type:'',search:'',page:1,wrongBank:'all',rangeFrom:'',rangeTo:''};
let PRACTICE=null, EXAM=null, EXAM_TIMER=null;

function loadState(){
 const def={attempts:[],wrong:{},fav:{},notes:{},extra:[],banks:[],aiCache:{},
  settings:{preset:'custom',base:'',model:'',key:''},
  exams:[],session:null,examDraft:null,daily:null,streak:{last:'',days:0}};
 try{
  const d=JSON.parse(localStorage.getItem(STATE_KEY));
  if(!d)return def;
  const m=Object.assign({},def,d);
  m.settings=Object.assign({},def.settings,d.settings||{});
  aiMigrateSettings(m);
  return m;
 }catch(e){return def}
}
function save(){try{localStorage.setItem(STATE_KEY,JSON.stringify(S))}catch(e){toast('本机存储空间不足')}}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function sha(s){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619)}return (h>>>0).toString(16).padStart(8,'0')}
function today(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function fmtTime(iso){return String(iso||'').slice(0,16).replace('T',' ')}
function fmtSec(s){s=Math.max(0,s);return String(Math.floor(s/60)).padStart(2,'0')+':'+String(s%60).padStart(2,'0')}
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
function same(a,b){const x=(a||[]).slice().sort().join(''),y=(b||[]).slice().sort().join('');return !!x&&x===y}

function hiddenBank(id){return !!(S.hiddenBanks&&S.hiddenBanks[id])}
function allBanks(){return (window.__BANKS__||[]).concat(S.banks||[]).filter(b=>!hiddenBank(b.id))}
function bankById(id){return allBanks().find(b=>b.id===id)||null}
function allQuestions(){const h=S.hiddenBanks||{};return (window.__BANK__||[]).concat(S.extra||[]).filter(q=>!h[q.bank_id])}
function qById(uid){return allQuestions().find(q=>q.uid===uid)||null}
function qsOfBank(bankId){return allQuestions().filter(q=>q.bank_id===bankId).sort((a,b)=>(a.num||0)-(b.num||0))}
function bankOfQ(q){const b=bankById(q&&q.bank_id);return b?b.name:'自定义题库'}
function seenUids(){return new Set(S.attempts.map(a=>a.uid))}
function wrongOf(uid){return S.wrong[uid]||null}
function markStreak(){
 const t=today();if(S.streak.last===t)return;
 if(S.streak.last){const d=(new Date(t)-new Date(S.streak.last))/86400000;S.streak.days=d<=1.5?(S.streak.days||0)+1:1}
 else S.streak.days=1;
 S.streak.last=t;save();
}

const ACTIONS={};
document.addEventListener('click',e=>{
 const el=e.target.closest('[data-act]');if(!el)return;
 const fn=ACTIONS[el.dataset.act];if(fn){e.preventDefault();fn(el,e)}
});
document.addEventListener('change',e=>{
 const el=e.target.closest('[data-chg]');if(!el)return;
 const fn=ACTIONS[el.dataset.chg];if(fn){e.preventDefault();fn(el,e)}
});
document.addEventListener('input',e=>{
 const el=e.target.closest('[data-inp]');if(!el)return;
 const fn=ACTIONS[el.dataset.inp];if(fn){fn(el,e)}
});

function toast(msg){const el=document.getElementById('toast');el.textContent=msg;el.classList.add('on');clearTimeout(toast._t);toast._t=setTimeout(()=>el.classList.remove('on'),2200)}
function modal(html){const el=document.getElementById('modal');el.innerHTML='<div class="modal-box">'+html+'</div>';el.classList.add('on');syncBackState()}
function closeModal(){document.getElementById('modal').classList.remove('on');syncBackState()}
ACTIONS['modal-close']=()=>closeModal();
document.getElementById('modal').addEventListener('click',e=>{if(e.target.id==='modal')closeModal()});
function sheet(html){const el=document.getElementById('sheet');document.getElementById('sheet-body').innerHTML=html;el.classList.add('on');syncBackState()}
function closeSheet(){document.getElementById('sheet').classList.remove('on');syncBackState()}
document.getElementById('sheet-mask').addEventListener('click',closeSheet);
ACTIONS['sheet-close']=()=>closeSheet();

/* ---------- 返回层级（与 Android 系统返回键 / 手势共用同一状态机） ---------- */
function canGoBack(){
 if(document.getElementById('modal').classList.contains('on'))return true;
 if(document.getElementById('sheet').classList.contains('on'))return true;
 if(EXAM||PRACTICE||UI.bank)return true;
 return UI.tab!=='home';
}
function syncBackState(){
 if(window.AndroidBridge&&window.AndroidBridge.setBackState){
  try{window.AndroidBridge.setBackState(canGoBack()?1:0)}catch(e){}
 }
}
function handleBack(){
 if(document.getElementById('modal').classList.contains('on')){closeModal();return true}
 if(document.getElementById('sheet').classList.contains('on')){closeSheet();return true}
 if(EXAM){
  modal('<h3>退出考试？</h3><div class="note">当前作答草稿会保留，可稍后重新组卷；退出即放弃本次考试计时。</div><div class="modal-acts"><button class="btn line" data-act="modal-close">继续考试</button><button class="btn danger" id="ab-exit-ok">退出</button></div>');
  document.getElementById('ab-exit-ok').onclick=()=>{closeModal();stopExamTimer();EXAM=null;UI.bank=null;UI.tab='home';render()};
  return true;
 }
 if(PRACTICE){
  S.session=PRACTICE;cancelAutoNext();PRACTICE=null;save();
  UI.tab=UI.bankFrom||'home';UI.bank=null;render();toast('已保存本轮进度，可在首页继续');return true;
 }
 if(UI.bank){
  UI.bank=null;UI.tab=UI.bankFrom||'bank';render();return true;
 }
 if(UI.tab!=='home'){UI.tab='home';render();return true}
 return false;
}
window.__androidBack=()=>{const consumed=handleBack();syncBackState();return consumed};

function tabBar(on){
 document.getElementById('tabbar').hidden=!!on;
 document.getElementById('view').classList.toggle('no-tab',!!on);
 document.querySelectorAll('#tabbar button').forEach(b=>b.classList.toggle('on',b.dataset.tab===UI.tab));
}
function setBar(title,opts){
 opts=opts||{};
 document.getElementById('ab-title').textContent=title;
 document.getElementById('ab-back').hidden=!opts.back;
 document.getElementById('ab-settings').hidden=!!opts.hideSettings;
 const pill=document.getElementById('ab-bank');
 pill.textContent=opts.bank||'';
 pill.hidden=!opts.bank;
}
ACTIONS['ab-back']=()=>{if(!handleBack()){if(window.AndroidBridge&&window.AndroidBridge.requestExit)window.AndroidBridge.requestExit();else toast('已在首页，再按一次返回可退出')}};
ACTIONS['ab-settings']=()=>{UI.tab='settings';render()};
ACTIONS['tab']=el=>{
 if(PRACTICE){S.session=PRACTICE;cancelAutoNext();PRACTICE=null;save()}
 if(EXAM){S.examDraft=EXAM;stopExamTimer()}
 EXAM=null;UI.bank=null;UI.tab=el.dataset.tab;render();
};

function render(){
 if(PRACTICE){renderPracticeScreen();syncBackState();return}
 if(EXAM){renderExamScreen();syncBackState();return}
 tabBar(false);
 if(UI.tab==='home')renderHome();
 else if(UI.tab==='bank')renderBanks();
 else if(UI.tab==='wrong')renderWrong();
 else if(UI.tab==='stats')renderStats();
 else if(UI.tab==='settings')renderSettings();
 else renderHome();
 syncBackState();
}

/* ---------- 首页 ---------- */
function renderHome(){
 tabBar(false);
 setBar('刷题通',{bank:allBanks().length+' 个题库'});
 const qs=allQuestions();
 const seen=seenUids();
 const doneToday=S.attempts.filter(a=>a.answered_at&&a.answered_at.slice(0,10)===today()).length;
 const wrongN=Object.keys(S.wrong).length;
 const favN=Object.keys(S.fav).length;
 let h='<div class="pad">';
 h+='<div class="hero"><div class="ht">欢迎回来，开始今日练习</div><div class="hs">'+today()+' · 本地离线题库，零广告</div>'+
  '<div class="hm"><div><b>'+(S.streak.days||0)+'</b><span>连续打卡天</span></div><div><b>'+doneToday+'</b><span>今日已答</span></div><div><b>'+wrongN+'</b><span>待复习错题</span></div></div>'+
  '<div class="row"><button class="btn block" data-act="daily-start">✦ 每日一练（错题优先 + 新题）</button></div></div>';
 if(S.session&&S.session.queue&&S.session.queue.length&&S.session.idx<S.session.queue.length){
  h+='<div class="card tight" style="border-left:4px solid var(--blue)"><div class="row between"><div><b style="font-size:13px">继续上次练习</b><div class="sub">'+esc(S.session.title||'刷题')+' · 第 '+(S.session.idx+1)+' / '+S.session.queue.length+' 题</div></div>'+
   '<button class="btn ghost sm" data-act="resume-practice">继续</button></div></div>';
 }
 h+='<div class="quick-grid">'+
  '<button class="quick" data-act="go-banks"><i>▦</i><span>题库</span></button>'+
  '<button class="quick" data-act="go-wrong"><i>★</i><span>错题本</span></button>'+
  '<button class="quick" data-act="go-fav"><i>♡</i><span>收藏夹</span></button>'+
  '<button class="quick" data-act="go-stats"><i>▤</i><span>统计</span></button></div>';
 h+='<div class="sec-h">我的题库 <span class="sub">点卡片进入练习 · 左滑可删除</span></div>';
 allBanks().forEach(b=>{h+=bankSwipeHtml(b,seen)});
 h+='<div class="card tight"><div class="row between"><div><b style="font-size:13px">导入新题库</b><div class="sub">先看格式说明与示例 · 支持微信转发文件直达导入</div></div>'+
  '<button class="btn ghost sm" data-act="import-open">导入</button></div></div>';
 h+='</div>';
 document.getElementById('view').innerHTML=h;
}
ACTIONS['go-banks']=()=>{UI.tab='bank';render()};
ACTIONS['go-wrong']=()=>{UI.tab='wrong';render()};
ACTIONS['go-stats']=()=>{UI.tab='stats';render()};
ACTIONS['go-fav']=()=>{if(!Object.keys(S.fav).length){toast('暂无收藏题目');return}startPractice({title:'收藏练习',bankId:'all',queue:Object.keys(S.fav),mode:'fav'})};
ACTIONS['daily-start']=()=>startDaily();
ACTIONS['resume-practice']=()=>resumeSession();
ACTIONS['open-bank']=el=>{
 const wrap=el.closest('.bank-swipe');
 if(wrap&&wrap.classList.contains('open')){closeBankSwipe(wrap);return}
 UI.bankFrom=UI.tab;UI.bank=el.dataset.id;UI.type='';UI.search='';UI.page=1;renderBankDetail();
};

/* ---------- 题库卡片：左滑露出右侧删除，确认后删除题库及其学习记录 ---------- */
const BANK_SWIPE_W=84;
const BANK_SWIPE_CLICK_GUARD=360;
function bankSwipeHtml(b,seen){
 const bq=qsOfBank(b.id),bn=bq.filter(q=>seen.has(q.uid)).length,bw=bq.filter(q=>S.wrong[q.uid]).length;
 const pct=bq.length?Math.round(bn/bq.length*100):0;
 return '<div class="bank-swipe" data-id="'+esc(b.id)+'"><div class="bank-actions"><button class="bank-del" data-act="bank-del" data-id="'+esc(b.id)+'">删除</button></div>'+
  '<div class="bank-card" data-act="open-bank" data-id="'+esc(b.id)+'"><div class="bank-ico">▤</div><div class="bank-main">'+
  '<div class="bank-name">'+esc(b.name)+'</div><div class="bank-desc">'+esc(b.desc||'')+'</div>'+
  '<div class="pbar"><i style="width:'+pct+'%"></i></div>'+
  '<div class="stat-mini"><span>共 '+bq.length+' 题</span><span>已做 '+bn+'</span><span>错题 '+bw+'</span><span>掌握 '+pct+'%</span></div>'+
  '</div><span style="color:var(--muted);font-size:18px">›</span></div></div>';
}
function closeBankSwipe(el){if(!el)return;el.classList.remove('open');const c=el.querySelector('.bank-card');if(c){c.style.transition='';c.style.transform=''}}
function closeAllBankSwipes(except){document.querySelectorAll('.bank-swipe.open').forEach(el=>{if(el!==except)closeBankSwipe(el)})}
let BANK_SW=null;
let BANK_SW_SUPPRESS_UNTIL=0;
/* 横向拖动结束后浏览器仍会补发一次 click（落在已回到原位的卡片上），需吞掉 */
document.addEventListener('click',e=>{
 if(Date.now()<BANK_SW_SUPPRESS_UNTIL){BANK_SW_SUPPRESS_UNTIL=0;e.preventDefault();e.stopPropagation()}
},true);
document.addEventListener('touchstart',e=>{
 BANK_SW_SUPPRESS_UNTIL=0; /* 新的触摸手势开始，上一次手势的 click 抑制立即失效，避免吞掉随后真实点按 */
 const el=e.target.closest('.bank-swipe');
 if(!el){closeAllBankSwipes();BANK_SW=null;return}
 const t=e.touches&&e.touches[0];
 if(!t){BANK_SW=null;return}
 /* 触点落在「删除」按钮上：不参与滑动，原样交给 click 处理（修复点删除反而进入题库） */
 if(e.target.closest('.bank-del')){BANK_SW=null;return}
 closeAllBankSwipes(el);
 BANK_SW={el:el,x0:t.clientX,y0:t.clientY,dx:0,lock:'',open:el.classList.contains('open')};
},{passive:true});
document.addEventListener('touchmove',e=>{
 if(!BANK_SW)return;
 const t=e.touches&&e.touches[0];if(!t)return;
 const dx=t.clientX-BANK_SW.x0,dy=t.clientY-BANK_SW.y0;
 if(!BANK_SW.lock){
  if(Math.abs(dx)<8&&Math.abs(dy)<8)return;
  BANK_SW.lock=Math.abs(dx)>Math.abs(dy)?'x':'y';
 }
 if(BANK_SW.lock!=='x')return;
 if(e.cancelable)e.preventDefault();
 const base=BANK_SW.open?-BANK_SWIPE_W:0;
 const v=Math.max(-BANK_SWIPE_W,Math.min(0,base+dx));
 BANK_SW.dx=v;
 const c=BANK_SW.el.querySelector('.bank-card');
 if(c){c.style.transition='none';c.style.transform='translateX('+v+'px)'}
},{passive:false});
document.addEventListener('touchend',()=>{
 const sw=BANK_SW;BANK_SW=null;
 if(!sw||!sw.el)return;
 if(sw.lock!=='x')return; /* 纯点按（无横向位移）：保持原状，交给 click */
 BANK_SW_SUPPRESS_UNTIL=Date.now()+BANK_SWIPE_CLICK_GUARD;
 const c=sw.el.querySelector('.bank-card');
 if(c){c.style.transition='';c.style.transform=''}
 if(sw.dx<=-BANK_SWIPE_W*0.5)sw.el.classList.add('open');else sw.el.classList.remove('open');
});
document.addEventListener('touchcancel',()=>{
 const sw=BANK_SW;BANK_SW=null;
 if(sw&&sw.el&&sw.lock==='x'){const c=sw.el.querySelector('.bank-card');if(c){c.style.transition='';c.style.transform=''}}
});
document.addEventListener('click',e=>{if(!e.target.closest('.bank-swipe'))closeAllBankSwipes()});

/* ---------- 题库列表与详情 ---------- */
function renderBanks(){
 tabBar(false);setBar('题库',{bank:allBanks().length+' 个'});
 let h='<div class="pad"><div class="sub" style="margin:2px 2px 10px">按来源独立成库 · 左滑卡片可删除 · 导入前先看格式说明</div>';
 allBanks().forEach(b=>{h+=bankSwipeHtml(b,seenUids())});
 h+='<button class="btn ghost block" data-act="import-open">＋ 导入新题库</button></div>';
 document.getElementById('view').innerHTML=h;
 syncBackState();
}

/* 删除题库：内置题库记入隐藏表（可在设置页恢复），导入题库连同题目与学习记录一并清除 */
function deleteBank(id){
 const b=bankById(id);if(!b)return 0;
 const uids=new Set(qsOfBank(id).map(q=>q.uid));
 if(b.builtin){S.hiddenBanks=S.hiddenBanks||{};S.hiddenBanks[id]=1}
 else{S.banks=(S.banks||[]).filter(x=>x.id!==id)}
 S.extra=(S.extra||[]).filter(q=>q.bank_id!==id);
 uids.forEach(u=>{delete S.wrong[u];delete S.fav[u];delete S.notes[u]});
 S.attempts=(S.attempts||[]).filter(a=>!uids.has(a.uid));
 ['session','examDraft','daily'].forEach(k=>{const x=S[k];if(x&&x.queue&&x.queue.some(u=>uids.has(u)))S[k]=null});
 if(PRACTICE&&PRACTICE.queue&&PRACTICE.queue.some(u=>uids.has(u)))PRACTICE=null;
 if(EXAM&&EXAM.queue&&EXAM.queue.some(u=>uids.has(u))){stopExamTimer();EXAM=null}
 if(UI.bank===id)UI.bank=null;
 if(typeof examCfg!=='undefined'&&examCfg.bankId===id)examCfg.bankId='all';
 save();
 return uids.size;
}
ACTIONS['bank-del']=el=>{
 const b=bankById(el.dataset.id);if(!b)return;
 const n=qsOfBank(b.id).length;
 modal('<h3>删除题库？</h3><div class="note">将删除「'+esc(b.name)+'」及其 '+n+' 道题目，相关作答记录、错题、收藏与笔记一并清除，无法撤销。'+(b.builtin?'内置题库删除后可在设置页恢复。':'')+'</div>'+
  '<div class="modal-acts"><button class="btn line" data-act="modal-close">取消</button><button class="btn danger" data-act="bank-del-confirm" data-id="'+esc(b.id)+'">确认删除</button></div>');
};
ACTIONS['bank-del-confirm']=el=>{
 const id=el.dataset.id,name=(bankById(id)||{}).name||'题库';
 deleteBank(id);closeModal();
 UI.tab=UI.tab==='bank'?'bank':'home';UI.bank=null;render();
 toast('已删除「'+name+'」');
};
ACTIONS['restore-banks']=()=>{
 const n=Object.keys(S.hiddenBanks||{}).length;if(!n){toast('没有已删除的内置题库');return}
 S.hiddenBanks={};save();renderSettings();toast('已恢复 '+n+' 个内置题库');
};

function renderBankDetail(){
 const b=bankById(UI.bank);if(!b){UI.tab='bank';renderBanks();return}
 tabBar(true);setBar(b.name,{back:true,bank:qsOfBank(b.id).length+' 题'});
 const bq=qsOfBank(b.id),seen=seenUids();
 const done=bq.filter(q=>seen.has(q.uid)).length;
 const wrong=bq.filter(q=>S.wrong[q.uid]).length;
 const fav=bq.filter(q=>S.fav[q.uid]).length;
 let h='<div class="pad">';
 h+='<div class="card"><div class="row between"><div><b style="font-size:15px">'+esc(b.name)+'</b><div class="sub">'+esc(b.desc||'')+'</div></div></div>'+
  '<div class="stats-grid" style="margin-top:12px"><div class="stat"><b>'+bq.length+'</b><span>题目总量</span></div><div class="stat"><b>'+done+'</b><span>已作答</span></div><div class="stat"><b class="red">'+wrong+'</b><span>当前错题</span></div></div></div>';
 h+='<div class="sec-h">选择练习模式</div><div class="mode-grid">'+
  modeTile('order','✎','顺序练习','按题号逐题')+
  modeTile('random','⤨','随机练习','打乱顺序')+
  modeTile('recite','◉','背题模式','直接看答案')+
  modeTile('wrong','★','错题重做',''+wrong+' 道')+
  modeTile('fav','♡','收藏练习',''+fav+' 道')+
  modeTile('exam','⏱','模拟考试','限时计时')+
  '</div>';
 h+='<div class="card"><div class="sec-h" style="margin:0 0 10px">练习范围</div>'+
  '<div class="row wrap" style="margin-bottom:10px">'+
  ['','single','multiple','judge'].map(t=>{const n=t?bq.filter(q=>q.type===t).length:bq.length;return '<button class="chip '+(UI.type===t?'on':'')+'" data-act="set-type" data-v="'+t+'">'+(t?TYPE_NAME[t]:'全部题型')+' '+n+'</button>'}).join('')+
  '</div><div class="grid2"><label class="field">起始题号<input type="number" id="range-from" min="1" value="'+esc(UI.rangeFrom)+'" placeholder="不限" data-inp="range-inp"></label>'+
  '<label class="field">结束题号<input type="number" id="range-to" min="1" value="'+esc(UI.rangeTo)+'" placeholder="不限" data-inp="range-inp"></label></div>'+
  '<div class="sub" style="margin-top:8px">范围设置对「顺序 / 随机 / 背题 / 模考」生效</div></div>';
 h+='<div class="sec-h">题库内浏览 <span class="sub">共 '+bq.length+' 题</span></div>';
 h+='<div class="card tight"><input class="input" id="bank-search" placeholder="搜索题干关键词" value="'+esc(UI.search)+'" data-inp="bank-search"><div id="browse-list">'+browseHtml(b)+'</div></div>';
 h+='</div>';
 document.getElementById('view').innerHTML=h;
 syncBackState();
}
function modeTile(m,ico,title,sub){return '<button class="mode" data-act="mode" data-m="'+m+'"><i>'+ico+'</i><span>'+title+'</span><small>'+sub+'</small></button>'}
function browseHtml(b){
 const kw=UI.search.trim();
 let list=qsOfBank(b.id);
 if(kw)list=list.filter(q=>q.stem.includes(kw));
 if(UI.type)list=list.filter(q=>q.type===UI.type);
 const per=20,pages=Math.max(1,Math.ceil(list.length/per));
 UI.page=Math.min(UI.page,pages);
 const pageList=list.slice((UI.page-1)*per,UI.page*per);
 if(!pageList.length)return '<div class="empty">没有匹配的题目</div>';
 let h=pageList.map(q=>'<div class="item"><div class="s"><span class="qnum" style="color:var(--blue)">'+q.num+'.</span> '+esc(q.stem)+'</div>'+
  '<div class="m"><span class="tag gray">'+esc(TYPE_NAME[q.type]||q.type)+'</span><span>答案 '+esc(q.answer.join(''))+'</span>'+
  (S.wrong[q.uid]?'<span class="tag red">错 '+S.wrong[q.uid].wrong_count+' 次</span>':'')+
  (S.fav[q.uid]?'<span class="tag orange">已收藏</span>':'')+
  (seenUids().has(q.uid)?'':'<span class="tag">未做</span>')+'</div>'+
  '<div class="acts"><button class="btn ghost sm" data-act="single-q" data-uid="'+esc(q.uid)+'">练这题</button>'+
  '<button class="btn line sm" data-act="toggle-fav" data-uid="'+esc(q.uid)+'">'+(S.fav[q.uid]?'取消收藏':'收藏')+'</button></div></div>').join('');
 if(pages>1){h+='<div class="row between" style="margin-top:8px"><button class="btn line sm" data-act="bpage" data-v="'+(UI.page-1)+'" '+(UI.page<=1?'disabled':'')+'>上一页</button>'+
  '<span class="sub">'+UI.page+' / '+pages+'</span><button class="btn line sm" data-act="bpage" data-v="'+(UI.page+1)+'" '+(UI.page>=pages?'disabled':'')+'>下一页</button></div>'}
 return h;
}
ACTIONS['set-type']=el=>{UI.type=el.dataset.v;UI.page=1;renderBankDetail()};
ACTIONS['bpage']=el=>{UI.page=parseInt(el.dataset.v)||1;renderBankDetail();document.getElementById('view').scrollTop=0};
ACTIONS['toggle-fav']=el=>{const uid=el.dataset.uid;if(S.fav[uid])delete S.fav[uid];else S.fav[uid]=1;save();toast(S.fav[uid]?'已收藏':'已取消收藏');if(PRACTICE){const b=document.querySelector('.quiz-top [data-act="toggle-fav"]');if(b)b.textContent=S.fav[uid]?'★ 已藏':'☆ 收藏';return}if(UI.bank)renderBankDetail();else render()};
ACTIONS['single-q']=el=>{startPractice({title:'单题练习',bankId:UI.bank,queue:[el.dataset.uid],mode:'single'})};
ACTIONS['mode']=el=>{
 const m=el.dataset.m,b=bankById(UI.bank);if(!b)return;
 if(m==='exam'){UI.examBank=b.id;renderExamSetup();return}

 let list=qsOfBank(b.id).map(q=>q.uid);
 if(m==='wrong')list=list.filter(u=>S.wrong[u]);
 else if(m==='fav')list=list.filter(u=>S.fav[u]);
 else{
  const from=parseInt(UI.rangeFrom)||1,to=parseInt(UI.rangeTo)||999999;
  list=qsOfBank(b.id).filter(q=>q.num>=from&&q.num<=to).map(q=>q.uid);
  if(UI.type)list=list.filter(u=>(qById(u)||{}).type===UI.type);
  if(m==='random')list=shuffle(list);
 }
 if(!list.length){toast('该条件下没有题目');return}
 startPractice({title:b.name+' · '+({'order':'顺序练习','random':'随机练习','recite':'背题模式','wrong':'错题重做','fav':'收藏练习'}[m]),bankId:b.id,queue:list,mode:m,recite:m==='recite'});
};
function refreshBrowse(){const box=document.getElementById('browse-list'),b=bankById(UI.bank);if(box&&b)box.innerHTML=browseHtml(b)}
ACTIONS['bank-search']=el=>{UI.search=el.value;UI.page=1;refreshBrowse()};
ACTIONS['range-inp']=el=>{if(el.id==='range-from')UI.rangeFrom=el.value;else UI.rangeTo=el.value};
