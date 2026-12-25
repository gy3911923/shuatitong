/* 刷题通 · 逐题练习、按题作答状态、答题卡、模拟考试、每日一练
 * 设计对标：shiroha-quiz 的 practice.answerState[key] 按题草稿、单选/判断即时判题、
 * 判对延时自动下一题、保存退出继续本轮；EXAM-MASTER 的按题草稿与答题卡实时统计。
 */

let AUTO_NEXT_TIMER=null;
/* 错题本移出规则：同一题连续答对 3 次（答错一次即清零重计）才移出 */
const WRONG_CLEAR_STREAK=3;
function cancelAutoNext(){if(AUTO_NEXT_TIMER){clearTimeout(AUTO_NEXT_TIMER);AUTO_NEXT_TIMER=null}}
function instantEnabled(){return S.settings.instant!==false}
function autoNextEnabled(){return S.settings.autoNext!==false}
/* 作答状态按题位下标（queue index）存储：同一题末位重练时拥有独立状态，不串用 */
function ansState(i){
 const P=PRACTICE;if(!P)return {chosen:[],answered:false,revealed:false,correct:null};
 P.state=P.state||{};
 return P.state[i]||{chosen:[],answered:false,revealed:false,correct:null};
}
function setAnsState(i,patch){
 const P=PRACTICE;if(!P)return;
 P.state=P.state||{};
 P.state[i]=Object.assign(ansState(i),patch);
}
function normalizeSessionState(P){
 P.state=P.state||{};
 P.retry=P.retry||{};P.retryAt=P.retryAt||{};P.marks=P.marks||{};
 const keys=Object.keys(P.state);
 if(keys.some(k=>!/^\d+$/.test(k))){
  const old=P.state;P.state={};
  P.queue.forEach((u,i)=>{if(old[u])P.state[i]=old[u]});
 }
}

function startPractice(cfg){
 cancelAutoNext();
 const q=cfg.queue.filter(u=>!!qById(u));
 if(!q.length){toast('没有可练习的题目');return}
 if(EXAM){stopExamTimer();EXAM=null}
 PRACTICE={title:cfg.title||'刷题',bankId:cfg.bankId||'all',queue:q,idx:0,
  state:{},recite:!!cfg.recite,mode:cfg.mode||'free',marks:{},retry:{},retryAt:{},aiOut:'',
  startedAt:Date.now(),cfg:cfg};
 S.session=PRACTICE;save();
 UI.tab='practice';render();
}
function resumeSession(){
 if(S.session&&S.session.queue&&S.session.queue.length&&S.session.idx<S.session.queue.length){
  cancelAutoNext();
  PRACTICE=S.session;normalizeSessionState(PRACTICE);
  UI.tab='practice';render();
 }else startDaily();
}

function qFlagsHtml(P,uid){
 const isRetry=!!(P.retryAt&&P.retryAt[P.idx]);
 const cls='tag orange qflags'+(isRetry||P.marks[uid]?'':' empty');
 return '<span class="'+cls+'">'+(isRetry?'末位重练':'已标记')+'</span>';
}
function qStateHtml(P,st,ok){
 let txt='',cls='tag qstate';
 if(st.answered){txt=ok?'已答对':'已答错';cls+=' '+(ok?'green':'red')}
 else if(st.chosen.length){txt='已选待提交'}
 else cls+=' empty';
 return '<span class="'+cls+'">'+txt+'</span>';
}
function renderPracticeScreen(){
 const P=PRACTICE,n=P.queue.length,uid=P.queue[P.idx],q=qById(uid);
 tabBar(true);setBar(P.title,{back:true,bank:bankOfQ(q),hideSettings:true});
 const answered=P.queue.filter((u,i)=>ansState(i).answered).length;
 const prog=Math.round((P.recite?(P.idx+1):Math.max(P.idx,answered))/Math.max(1,n)*100);
 let h='<div class="quiz-wrap"><div class="quiz-head"><div class="quiz-top">'+
  '<span class="tag">'+(P.recite?'背题':TYPE_NAME[(q||{}).type]||'练习')+'</span>'+
  '<span class="sub" style="flex:1;text-align:center;font-weight:700;color:var(--ink)">第 '+(P.idx+1)+' / '+n+' 题</span>'+
  '<button class="btn ghost sm" style="min-height:32px;padding:0 9px" data-act="toggle-fav" data-uid="'+esc(uid)+'">'+(S.fav[uid]?'★ 已藏':'☆ 收藏')+'</button></div>'+
  '<div class="quiz-prog"><i style="width:'+prog+'%"></i></div></div>';
 h+='<div class="quiz-body" id="quiz-body">'+practiceBody()+'</div>';
 h+='<div class="actionbar">'+practiceBar()+'</div></div>';
 document.getElementById('view').innerHTML=h;
}
function practiceBody(){
 const P=PRACTICE,uid=P.queue[P.idx],q=qById(uid);
 if(!q){P.idx++;return practiceBody()}
 const st=ansState(P.idx),graded=st.answered||P.recite,ok=same(st.chosen,q.answer);
 let h='<div class="qmeta"><span class="tag gray">第 '+q.num+' 题</span><span class="tag gray">'+esc(TYPE_NAME[q.type]||q.type)+'</span>'+
  qFlagsHtml(P,uid)+qStateHtml(P,st,ok)+
  '<span class="sub qsrc">'+esc(q.source||'')+'</span></div>';
 h+='<div class="qstem"><span class="qnum">'+(P.idx+1)+'.</span>'+esc(q.stem)+'</div>';
 let oh='';
 for(const k of Object.keys(q.options||{})){
  let cls='opt';
  if(graded){if(q.answer.includes(k))cls+=' right';else if(st.chosen.includes(k))cls+=' wrong'}
  else if(st.chosen.includes(k))cls+=' sel';
  oh+='<div class="'+cls+'" data-act="pick" data-k="'+esc(k)+'"><span class="k">'+esc(k)+'</span><span class="t">'+esc(q.options[k])+'</span></div>';
 }
 h+='<div class="opts">'+oh+'</div><div id="q-tail">'+practiceTail(P,uid,q,st,graded,ok)+'</div><div style="height:12px"></div>';
 return h;
}
function practiceTail(P,uid,q,st,graded,ok){
 if(!graded){
  const tip=(q.type==='multiple')?'多选题：点选全部答案后点「提交答案」':
   (instantEnabled()?'点选后即时判分':'点选后点「提交答案」');
  return '<div class="sub" style="margin-top:10px;text-align:center">'+tip+'</div>';
 }
 const isRetry=!!(P.retryAt&&P.retryAt[P.idx]);
 let note='';
 if(!P.recite){
  const w=graded&&ok&&!st.cleared?S.wrong[uid]:null;
  if(ok){
   if(st.cleared)note='已连续答对 '+WRONG_CLEAR_STREAK+' 次，自动移出错题本';
   else if(w)note=(isRetry?'末位重练答对，已消除本轮错题；':'')+'错题本连续答对 '+w.right_streak+' / '+WRONG_CLEAR_STREAK+' 次，再答对 '+(WRONG_CLEAR_STREAK-w.right_streak)+' 次移出';
   else note='已计入统计';
  }else if(isRetry&&st.appended){
   note='重练仍答错，连续答对次数已清零，本题继续排到本轮末尾重练（每题每轮最多重练 2 次）';
  }else if(isRetry){
   note='重练仍答错，连续答对次数已清零；本轮重练次数已用完，错题保留在错题本';
  }else if(st.appended){
   note='已加入错题本，并排到本轮末尾重练；错题本需连续答对 '+WRONG_CLEAR_STREAK+' 次才移出';
  }else{
   note='已加入错题本（本轮重练次数已用完）；错题本需连续答对 '+WRONG_CLEAR_STREAK+' 次才移出';
  }
 }
 let h='<div class="fb '+(P.recite?'ok':(ok?'ok':'no'))+'"><b>'+(P.recite?'背题模式 · 正确答案 '+esc(q.answer.join('')):(ok?'✓ 回答正确':'✗ 回答错误，正确答案 '+esc(q.answer.join(''))))+'</b>'+
  (q.reference?'<div class="line"><em>依据条款：</em>'+esc(q.reference)+'</div>':'')+
  (q.analysis?'<div class="line"><em>解析：</em>'+esc(q.analysis)+'</div>':'')+
  (note?'<div class="line">'+note+'</div>':'')+'</div>';
 h+='<div class="row" style="margin-top:10px;flex-wrap:wrap"><button class="btn ghost sm" data-act="ask-ai">✦ AI 分析：为什么错 / 为什么对</button>'+
  '<button class="btn line sm" data-act="note-open">写笔记</button>'+
  (S.notes[uid]?'<span class="tag">有笔记</span>':'')+'</div>';
 h+='<div id="ai-out">'+P.aiOut+'</div>';
 return h;
}
function practiceBar(){
 const P=PRACTICE,n=P.queue.length,st=ansState(P.idx),last=P.idx+1>=n;
 let h='<button class="btn nav" data-act="prev-q" '+(P.idx<=0?'disabled':'')+'>上一题</button>';
 if(P.recite)h+='<button class="btn" data-act="next-q">'+(last?'完成':'下一题')+'</button>';
 else if(st.answered||st.revealed)h+='<button class="btn" data-act="next-q">'+(last?'完成本轮':'下一题')+'</button>';
 else h+='<button class="btn" data-act="submit-q" '+(st.chosen.length?'':'disabled')+'>提交答案</button>';
 h+='<button class="btn more" data-act="answer-sheet">答题卡</button>';
 return h;
}
/* 原地增量刷新：不销毁选项节点、不重置滚动位置，消除点选后的位移 */
function refreshPracticeLocal(){
 const P=PRACTICE;if(!P)return;
 const uid=P.queue[P.idx],q=qById(uid);
 if(!q)return;
 const st=ansState(P.idx),graded=st.answered||P.recite,ok=same(st.chosen,q.answer);
 const qf=document.querySelector('#quiz-body .qflags'),qs=document.querySelector('#quiz-body .qstate');
 if(qf){
  const isRetry=!!(P.retryAt&&P.retryAt[P.idx]);
  qf.className='tag orange qflags'+(isRetry||P.marks[uid]?'':' empty');
  qf.textContent=isRetry?'末位重练':'已标记';
 }
 if(qs){
  qs.className='tag qstate'+(st.answered?' '+(ok?'green':'red'):(st.chosen.length?'':' empty'));
  qs.textContent=st.answered?(ok?'已答对':'已答错'):(st.chosen.length?'已选待提交':'');
 }
 document.querySelectorAll('#quiz-body .opt').forEach(o=>{
  const k=o.dataset.k;o.classList.remove('sel','right','wrong');
  if(graded){if(q.answer.includes(k))o.classList.add('right');else if(st.chosen.includes(k))o.classList.add('wrong')}
  else if(st.chosen.includes(k))o.classList.add('sel');
 });
 const tail=document.getElementById('q-tail');
 if(tail)tail.innerHTML=practiceTail(P,uid,q,st,graded,ok);
 const bar=document.getElementById('view').querySelector('.actionbar');
 if(bar)bar.innerHTML=practiceBar();
 const answered=P.queue.filter((u,i)=>ansState(i).answered).length;
 const prog=Math.round((P.recite?(P.idx+1):Math.max(P.idx,answered))/Math.max(1,P.queue.length)*100);
 const pg=document.querySelector('.quiz-prog i');if(pg)pg.style.width=prog+'%';
}

/* 判分：写入作答记录、错题状态、即时反馈与自动下一题 */
function gradeCurrent(){
 const P=PRACTICE;if(!P)return;
 const uid=P.queue[P.idx],q=qById(uid),st=ansState(P.idx);
 if(!q||st.answered||st.revealed||!st.chosen.length)return;
 const ok=same(st.chosen,q.answer),t=new Date().toISOString();
 setAnsState(P.idx,{answered:true,correct:ok});
 S.attempts.push({uid:uid,bank_id:q.bank_id,mode:P.mode,chosen:st.chosen.slice(),correct:ok?1:0,answered_at:t});
 if(!ok){
  const w=S.wrong[uid]||{wrong_count:0,right_streak:0};
  w.wrong_count=(w.wrong_count||0)+1;w.right_streak=0;w.last_wrong_at=t;w.bank_id=q.bank_id;S.wrong[uid]=w;
  if((P.retry[uid]||0)<2){
   P.retry[uid]=(P.retry[uid]||0)+1;
   P.retryAt=P.retryAt||{};
   P.retryAt[P.queue.length]=P.retry[uid];
   P.queue.push(uid);
   setAnsState(P.idx,{appended:true});
  }
 }else if(S.wrong[uid]){
  const w=S.wrong[uid];w.right_streak=(w.right_streak||0)+1;
  if(w.right_streak>=WRONG_CLEAR_STREAK){delete S.wrong[uid];setAnsState(P.idx,{cleared:true})}
 }
 markStreak();P.aiOut='';S.session=P;save();
 refreshPracticeLocal();
 if(ok&&autoNextEnabled()&&P.idx<P.queue.length-1)scheduleAutoNext(P.idx,uid);
}
function scheduleAutoNext(idx,uid){
 cancelAutoNext();
 const P=PRACTICE;
 AUTO_NEXT_TIMER=setTimeout(()=>{
  AUTO_NEXT_TIMER=null;
  if(!PRACTICE||PRACTICE!==P||PRACTICE.idx!==idx||UI.tab!=='practice')return;
  const st=ansState(idx);
  if(st.answered&&st.correct===true&&!st.revealed)gotoPractice(idx+1);
 },800);
}

ACTIONS['pick']=el=>{
 const P=PRACTICE;if(!P)return;
 const uid=P.queue[P.idx],q=qById(uid),k=el.dataset.k,st=ansState(P.idx);
 if(!q||st.answered||st.revealed||P.recite)return;
 cancelAutoNext();
 const chosen=(q.type==='multiple')?(st.chosen.includes(k)?st.chosen.filter(x=>x!==k):st.chosen.concat(k).sort()):[k];
 setAnsState(P.idx,{chosen});S.session=P;save();
 if(instantEnabled()&&(q.type==='single'||q.type==='judge')){gradeCurrent();return}
 refreshPracticeLocal();
};
ACTIONS['submit-q']=()=>{cancelAutoNext();gradeCurrent()};
function gotoPractice(i){
 const P=PRACTICE;if(!P)return;
 cancelAutoNext();
 if(!Number.isInteger(i)||i<0||i>=P.queue.length)return;
 P.idx=i;P.aiOut='';S.session=P;save();
 renderPracticeScreen();
 document.getElementById('quiz-body').scrollTop=0;
}
ACTIONS['next-q']=()=>{const P=PRACTICE;if(!P)return;if(P.idx+1>=P.queue.length)finishPractice();else gotoPractice(P.idx+1)};
ACTIONS['prev-q']=()=>{const P=PRACTICE;if(!P||P.idx<=0)return;gotoPractice(P.idx-1)};
ACTIONS['answer-sheet']=()=>{
 const P=PRACTICE;if(!P)return;
 cancelAutoNext();
 const done=P.queue.filter((u,i)=>ansState(i).answered).length;
 let h='<div class="sheet-h">答题卡 <button data-act="sheet-close">关闭</button></div>'+
  '<div class="sub" style="margin-bottom:8px">已判 '+done+' / '+P.queue.length+' 题 · 未判 '+(P.queue.length-done)+' 题</div>'+
  '<div class="legend"><span><i style="background:var(--blue-soft);border:1px solid var(--blue)"></i>当前</span><span><i style="background:var(--green-soft)"></i>答对</span><span><i style="background:var(--red-soft)"></i>答错</span><span><i style="background:var(--blue-soft)"></i>已选</span><span><i style="background:#eef2f6"></i>未答</span><span><i style="background:var(--orange)"></i>标记</span></div><div class="sheet-grid">';
 P.queue.forEach((uid,i)=>{
  const st=ansState(i);
  const c=(st.answered?(st.correct?'ok':'no'):(st.chosen.length?'draft':''))+(P.idx===i?' cur':'');
  h+='<button class="sheet-num '+c+(P.marks[uid]?' mark':'')+'" data-act="sheet-jump" data-i="'+i+'">'+(i+1)+'</button>';
 });
 h+='</div>';sheet(h);
};
ACTIONS['sheet-jump']=el=>{closeSheet();gotoPractice(parseInt(el.dataset.i)||0)};
ACTIONS['mark-q']=()=>{
 const P=PRACTICE,uid=P.queue[P.idx];if(P.marks[uid])delete P.marks[uid];else P.marks[uid]=1;S.session=P;save();renderPracticeScreen();
};
function finishPractice(){
 cancelAutoNext();
 const P=PRACTICE;
 const graded=P.queue.map((u,i)=>ansState(i)).filter(s=>s.answered);
 const right=graded.filter(s=>s.correct).length;
 const wrongUids=Array.from(new Set(P.queue.filter((u,i)=>{const s=ansState(i);return s.answered&&!s.correct})));
 const lastCfg=P.cfg;
 PRACTICE=null;S.session=null;save();
 tabBar(true);setBar('本轮完成',{back:true,hideSettings:true});
 document.getElementById('view').innerHTML='<div class="pad"><div class="card" style="text-align:center;padding:26px 16px">'+
  '<div style="font-size:44px">'+(graded.length&&right>=graded.length*0.8?'🎉':'💪')+'</div><div class="h2" style="margin-top:8px">'+P.title+'</div>'+
  '<div class="sub">本轮已判 '+graded.length+' 题 · 答对 '+right+' 题 · 正确率 '+(graded.length?Math.round(right/graded.length*100):0)+'%'+
  (P.queue.length>graded.length?'（'+(P.queue.length-graded.length)+' 题未作答）':'')+'</div>'+
  '<div class="row" style="margin-top:16px;justify-content:center;flex-wrap:wrap"><button class="btn" data-act="practice-again">再练一轮</button>'+
  (wrongUids.length?'<button class="btn ghost" data-act="wrong-now" data-uids="'+esc(wrongUids.join(','))+'">只练错题</button>':'')+
  '<button class="btn line" data-act="go-home">返回首页</button></div></div></div>';
 ACTIONS['practice-again']=()=>startPractice(Object.assign({},lastCfg,{queue:lastCfg.queue.slice()}));
}
ACTIONS['practice-again']=()=>startDaily();
ACTIONS['go-home']=()=>{UI.tab='home';render()};
ACTIONS['wrong-now']=el=>{const q=(el.dataset.uids||'').split(',').filter(Boolean);if(q.length)startPractice({title:'错题复盘',bankId:'all',queue:q,mode:'wrong_redo'})};

/* ---------- 每日一练（今日固定题单，可随时继续或重做） ---------- */
function startDaily(){
 cancelAutoNext();
 const t=today();
 const valid=S.daily&&S.daily.date===t&&Array.isArray(S.daily.queue)&&S.daily.queue.length;
 if(valid){
  if(S.session&&S.session.mode==='daily'&&S.session.queue.join(',')===S.daily.queue.join(',')&&S.session.idx<S.session.queue.length){
   PRACTICE=S.session;normalizeSessionState(PRACTICE);
   UI.tab='practice';render();return;
  }
  startPractice({title:'每日一练',bankId:'all',queue:S.daily.queue.slice(),mode:'daily'});
  return;
 }
 const qs=allQuestions();
 const dueWrong=Object.keys(S.wrong).filter(u=>qById(u));
 const seen=seenUids();
 const fresh=qs.filter(q=>!seen.has(q.uid)).map(q=>q.uid);
 const review=qs.filter(q=>seen.has(q.uid)&&!S.wrong[q.uid]).map(q=>q.uid);
 const queue=shuffle(dueWrong).slice(0,5)
  .concat(shuffle(review).slice(0,2))
  .concat(shuffle(fresh).slice(0,23));
 if(!queue.length){toast('题库已全部完成，可错题重做或随机练习');return}
 S.daily={date:t,queue:queue.slice()};save();
 startPractice({title:'每日一练',bankId:'all',queue:queue,mode:'daily'});
}

/* ---------- 模拟考试 ---------- */
let examCfg={bankId:'all',count:20,mins:20,type:''};
function renderExamSetup(){
 if(UI.examBank){examCfg.bankId=UI.examBank;UI.examBank=null}
 tabBar(true);setBar('模拟考试',{back:true,hideSettings:true});
 const banks=allBanks();
 let h='<div class="pad"><div class="card"><div class="h2">组卷设置</div><div class="sub">逐题作答、答题卡跳转、限时交卷、自动判分</div>'+
  '<div style="margin-top:14px"><label class="field">选择题库<select id="ex-bank" data-chg="ex-cfg"><option value="all">全部题库（混合）</option>'+
  banks.map(b=>'<option value="'+esc(b.id)+'" '+(examCfg.bankId===b.id?'selected':'')+'>'+esc(b.name)+' ('+qsOfBank(b.id).length+'题)</option>').join('')+'</select></label></div>'+
  '<div class="grid2" style="margin-top:10px"><label class="field">题量<input type="number" id="ex-count" min="1" max="200" value="'+examCfg.count+'" data-chg="ex-cfg"></label>'+
  '<label class="field">时长（分钟）<input type="number" id="ex-mins" min="1" max="180" value="'+examCfg.mins+'" data-chg="ex-cfg"></label></div>'+
  '<div style="margin-top:10px"><label class="field">题型<select id="ex-type" data-chg="ex-cfg"><option value="">全部题型</option>'+
  ['single','multiple','judge'].map(t=>'<option value="'+t+'" '+(examCfg.type===t?'selected':'')+'>'+TYPE_NAME[t]+'</option>').join('')+'</select></label></div>'+
  '<button class="btn block" style="margin-top:16px" data-act="exam-start">开始考试</button></div>';
 if(S.exams&&S.exams.length){
  h+='<div class="sec-h">最近考试记录</div>'+S.exams.slice(-5).reverse().map(e=>'<div class="item"><div class="s">得分 '+e.score+' 分 · 答对 '+e.right+' / '+e.count+' 题</div><div class="m">'+esc(fmtTime(e.at))+'</div></div>').join('');
 }
 h+='</div>';document.getElementById('view').innerHTML=h;
 syncBackState();
}
ACTIONS['ex-cfg']=el=>{
 const id=el.id;
 if(id==='ex-bank')examCfg.bankId=el.value;
 else if(id==='ex-count')examCfg.count=Math.max(1,Math.min(200,parseInt(el.value)||20));
 else if(id==='ex-mins')examCfg.mins=Math.max(1,Math.min(180,parseInt(el.value)||20));
 else if(id==='ex-type')examCfg.type=el.value;
};
ACTIONS['exam-open']=()=>renderExamSetup();
ACTIONS['exam-start']=()=>{
 const sb=document.getElementById('ex-bank'),sc=document.getElementById('ex-count'),sm=document.getElementById('ex-mins'),st=document.getElementById('ex-type');
 if(sb)examCfg.bankId=sb.value;
 if(sc)examCfg.count=Math.max(1,Math.min(200,parseInt(sc.value)||20));
 if(sm)examCfg.mins=Math.max(1,Math.min(180,parseInt(sm.value)||20));
 if(st)examCfg.type=st.value;
 let pool=examCfg.bankId==='all'?allQuestions():qsOfBank(examCfg.bankId);
 if(examCfg.type)pool=pool.filter(q=>q.type===examCfg.type);
 pool=shuffle(pool.map(q=>q.uid)).slice(0,examCfg.count);
 if(!pool.length){toast('该条件下没有题目');return}
 if(PRACTICE){PRACTICE=null;S.session=null;save()}
 EXAM={bankId:examCfg.bankId,type:examCfg.type,queue:pool,answers:{},marks:{},idx:0,left:examCfg.mins*60,total:examCfg.mins*60,startedAt:Date.now()};
 S.examDraft=EXAM;save();
 startExamTimer();UI.tab='exam';renderExamScreen();
};
function startExamTimer(){
 stopExamTimer();
 EXAM_TIMER=setInterval(()=>{
  if(!EXAM)return stopExamTimer();
  EXAM.left--;
  const t=document.getElementById('ex-timer');if(t)t.textContent=fmtSec(EXAM.left);
  if(EXAM.left%5===0){S.examDraft=EXAM;save()}
  if(EXAM.left<=0){stopExamTimer();finishExam(true)}
 },1000);
}
function stopExamTimer(){if(EXAM_TIMER){clearInterval(EXAM_TIMER);EXAM_TIMER=null}}
function renderExamScreen(){
 const E=EXAM,n=E.queue.length,uid=E.queue[E.idx],q=qById(uid);
 tabBar(true);setBar('模拟考试',{back:true,bank:n+' 题 · 限时',hideSettings:true});
 let h='<div class="quiz-wrap"><div class="quiz-head"><div class="quiz-top">'+
  '<span class="sub">第 <b>'+(E.idx+1)+'</b> / '+n+' 题</span>'+
  '<span class="timer" id="ex-timer">'+fmtSec(E.left)+'</span>'+
  '<button class="btn ghost sm" style="min-height:32px" data-act="exam-sheet">答题卡</button></div>'+
  '<div class="quiz-prog"><i style="width:'+Math.round((E.idx+1)/n*100)+'%"></i></div></div>';
 h+='<div class="quiz-body" id="quiz-body"><div class="qmeta"><span class="tag gray">第 '+q.num+' 题</span><span class="tag gray">'+esc(TYPE_NAME[q.type]||q.type)+'</span>'+
  (E.marks[uid]?'<span class="tag orange">已标记</span>':'')+'<span class="sub qsrc">交卷后统一判分</span></div>'+
  '<div class="qstem"><span class="qnum">'+(E.idx+1)+'.</span>'+esc(q.stem)+'</div><div class="opts">';
 const ch=E.answers[uid]||[];
 for(const k of Object.keys(q.options||{})){
  h+='<div class="opt '+(ch.includes(k)?'sel':'')+'" data-act="exam-pick" data-k="'+esc(k)+'"><span class="k">'+esc(k)+'</span><span class="t">'+esc(q.options[k])+'</span></div>';
 }
 h+='</div><div style="height:12px"></div></div>';
 h+='<div class="actionbar"><button class="btn nav" data-act="exam-prev" '+(E.idx<=0?'disabled':'')+'>上一题</button>'+
  '<button class="btn ghost" data-act="exam-mark">'+(E.marks[uid]?'取消标记':'标记')+'</button>'+
  (E.idx+1>=n?'<button class="btn danger" data-act="exam-hand">交卷</button>':'<button class="btn" data-act="exam-next">下一题</button>')+
  '</div></div>';
 document.getElementById('view').innerHTML=h;
}
ACTIONS['exam-pick']=el=>{
 const E=EXAM;if(!E)return;
 const uid=E.queue[E.idx],q=qById(uid),k=el.dataset.k;
 let ch=(E.answers[uid]||[]).slice();
 if(q.type==='multiple')ch=ch.includes(k)?ch.filter(x=>x!==k):ch.concat(k).sort();else ch=[k];
 E.answers[uid]=ch;S.examDraft=E;save();
 document.querySelectorAll('#quiz-body .opt').forEach(o=>o.classList.toggle('sel',ch.includes(o.dataset.k)));
};
ACTIONS['exam-next']=()=>{EXAM.idx++;S.examDraft=EXAM;save();renderExamScreen();document.getElementById('quiz-body').scrollTop=0};
ACTIONS['exam-prev']=()=>{if(EXAM.idx<=0)return;EXAM.idx--;S.examDraft=EXAM;save();renderExamScreen();document.getElementById('quiz-body').scrollTop=0};
ACTIONS['exam-mark']=()=>{const uid=EXAM.queue[EXAM.idx];if(EXAM.marks[uid])delete EXAM.marks[uid];else EXAM.marks[uid]=1;S.examDraft=EXAM;save();renderExamScreen()};
ACTIONS['exam-sheet']=()=>{
 const E=EXAM;let h='<div class="sheet-h">答题卡 <button data-act="sheet-close">关闭</button></div>'+
  '<div class="legend"><span><i style="background:var(--blue-soft);border:1px solid var(--blue)"></i>当前</span><span><i style="background:var(--green-soft)"></i>已答</span><span><i style="background:#eef2f6"></i>未答</span><span><i style="background:var(--orange)"></i>标记</span></div><div class="sheet-grid">';
 E.queue.forEach((uid,i)=>{const c=E.idx===i?'cur':((E.answers[uid]||[]).length?'ok':'');h+='<button class="sheet-num '+c+(E.marks[uid]?' mark':'')+'" data-act="exam-jump" data-i="'+i+'">'+(i+1)+'</button>'});
 h+='</div><button class="btn danger block" style="margin-top:14px" data-act="exam-hand">交卷并查看成绩</button>';sheet(h);
};
ACTIONS['exam-jump']=el=>{closeSheet();EXAM.idx=parseInt(el.dataset.i)||0;S.examDraft=EXAM;save();renderExamScreen()};
ACTIONS['exam-hand']=()=>{
 const done=Object.keys(EXAM.answers).length,un=EXAM.queue.length-done;
 modal('<h3>确认交卷？</h3><div class="note">共 '+EXAM.queue.length+' 题，已作答 '+done+' 题'+(un?'，未作答 '+un+' 题（按错题处理）':'')+'。交卷后统一判分，错题自动进入错题本（连续答对 '+WRONG_CLEAR_STREAK+' 次移出）。</div>'+
  '<div class="modal-acts"><button class="btn line" data-act="modal-close">继续答题</button><button class="btn danger" data-act="exam-confirm">确认交卷</button></div>');
};
ACTIONS['exam-confirm']=()=>{closeModal();finishExam(false)};
function finishExam(auto){
 const E=EXAM;if(!E)return;
 stopExamTimer();closeSheet();closeModal();
 let right=0,t=new Date().toISOString(),cleared=[];
 E.queue.forEach(uid=>{
  const q=qById(uid);if(!q)return;
  const ch=E.answers[uid]||[],ok=same(ch,q.answer);if(ok)right++;
  S.attempts.push({uid:uid,bank_id:q.bank_id,mode:'exam',chosen:ch,correct:ok?1:0,answered_at:t});
  if(!ok){const w=S.wrong[uid]||{wrong_count:0,right_streak:0};w.wrong_count=(w.wrong_count||0)+1;w.right_streak=0;w.last_wrong_at=t;w.bank_id=q.bank_id;S.wrong[uid]=w}
  else if(S.wrong[uid]){const w=S.wrong[uid];w.right_streak=(w.right_streak||0)+1;if(w.right_streak>=WRONG_CLEAR_STREAK){delete S.wrong[uid];cleared.push(uid)}}
 });
 const score=Math.round(right/E.queue.length*100);
 S.exams=S.exams||[];S.exams.push({count:E.queue.length,right,score,at:t,snapshot:E.queue.map(u=>({uid:u,chosen:E.answers[u]||[]}))});
 EXAM=null;S.examDraft=null;markStreak();save();
 tabBar(true);setBar('考试成绩',{back:true,hideSettings:true});
 let h='<div class="pad"><div class="card" style="text-align:center;padding:22px 16px"><div style="font-size:42px;font-weight:800;color:'+(score>=60?'var(--green)':'var(--red)')+'">'+score+'</div>'+
  '<div class="sub">答对 '+right+' / '+E.queue.length+' 题'+(cleared.length?' · 连续答对 '+WRONG_CLEAR_STREAK+' 次移出错题本 '+cleared.length+' 题':'')+(auto?' · 时间到自动交卷':'')+'</div>'+
  '<div class="row" style="margin-top:14px;justify-content:center"><button class="btn ghost" data-act="go-home">返回首页</button><button class="btn line" data-act="exam-open">再考一次</button></div></div>';
 h+='<div class="sec-h">逐题复盘</div>';
 E.queue.forEach((uid,i)=>{
  const q=qById(uid);if(!q)return;const ch=E.answers[uid]||[],ok=same(ch,q.answer);
  h+='<div class="item"><div class="s"><span style="color:var(--blue)">'+(i+1)+'.</span> '+esc(q.stem)+'</div>'+
   '<div class="m"><span class="tag '+(ok?'green':'red')+'">'+(ok?'正确':'错误')+'</span>'+(cleared.includes(uid)?'<span class="tag green">连续答对 '+WRONG_CLEAR_STREAK+' 次 · 已移出错题本</span>':'')+'<span>你的答案：'+esc(ch.join('')||'未答')+'</span><span>正确答案：'+esc(q.answer.join(''))+'</span></div>'+
   (q.reference?'<div class="sub" style="margin-top:5px">依据：'+esc(q.reference)+'</div>':'')+
   (q.analysis?'<div class="sub" style="margin-top:3px">解析：'+esc(q.analysis)+'</div>':'')+
   '<div class="acts"><button class="btn ghost sm" data-act="review-ai" data-uid="'+esc(uid)+'" data-chosen="'+esc(ch.join(''))+'">✦ AI 分析</button></div><div class="ai-slot"></div></div>';
 });
 h+='</div>';document.getElementById('view').innerHTML=h;
}
ACTIONS['review-ai']=el=>{const q=qById(el.dataset.uid);if(q)askAI(q,el.dataset.chosen?el.dataset.chosen.split(''):[],el.closest('.item').querySelector('.ai-slot'))};
