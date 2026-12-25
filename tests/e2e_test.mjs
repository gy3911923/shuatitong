import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const CHROME = process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const PORT = 9339;
const PROFILE = path.join(ROOT, 'data', 'cdp-profile-' + Date.now());
const URL = 'file:///' + path.join(ROOT, '刷题通_离线版.html').replace(/\\/g, '/');
const proc = spawn(CHROME, [
  '--headless=new', '--disable-gpu', '--no-sandbox', '--no-first-run',
  '--remote-debugging-port=' + PORT, '--user-data-dir=' + PROFILE,
  '--window-size=390,844', 'about:blank'
], { stdio: 'ignore' });

const sleep = ms => new Promise(r => setTimeout(r, ms));
let target;
for (let i = 0; i < 40; i++) {
  try {
    const r = await fetch('http://127.0.0.1:' + PORT + '/json');
    const list = await r.json();
    target = list.find(x => x.type === 'page');
    if (target) break;
  } catch {}
  await sleep(250);
}
if (!target) { proc.kill(); throw new Error('Chrome CDP 未启动'); }

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
let seq = 0; const pending = new Map(); const errors = [];
ws.onmessage = e => {
  const m = JSON.parse(e.data);
  if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.text + ' ' + (m.params.exceptionDetails.exception?.description || ''));
  if (m.id && pending.has(m.id)) { const { res, rej } = pending.get(m.id); pending.delete(m.id); m.error ? rej(new Error(JSON.stringify(m.error))) : res(m.result); }
};
const send = (method, params = {}) => new Promise((res, rej) => {
  const id = ++seq; pending.set(id, { res, rej });
  ws.send(JSON.stringify({ id, method, params }));
});
const ev = async expr => {
  const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error('JS异常: ' + (r.exceptionDetails.exception?.description || r.exceptionDetails.text));
  return r.result.value;
};
const click = async sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)throw new Error('找不到 '+${JSON.stringify(sel)});e.click();return true})()`);
const tap = async sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e)throw new Error('找不到 '+${JSON.stringify(sel)});const mk=t=>Object.assign(new Event(t,{bubbles:true,cancelable:true}),{touches:t==='touchend'?[]:[{clientX:120,clientY:120}]});e.dispatchEvent(mk('touchstart'));e.dispatchEvent(mk('touchend'));e.click();return true})()`);
const txt = async sel => ev(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});return e?e.textContent.trim():''})()`);
const assert = (cond, msg) => { if (!cond) throw new Error('断言失败: ' + msg); console.log('  ✓', msg); };

try {
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await send('Page.navigate', { url: URL });
  for (let i = 0; i < 40; i++) { if (await ev('!!document.querySelector(".bank-card")')) break; await sleep(150); }

  console.log('[1] 首页与题库');
  assert((await ev('document.querySelectorAll(".bank-card").length')) === 3, '首页显示 3 个独立题库');
  assert((await txt('#ab-title')) === '刷题通', '标题为刷题通');
  assert((await ev('document.body.innerText')).includes('两种人考试题库'), '显示两种人题库');
  assert((await ev('document.querySelector("#view").scrollHeight')) > 400, '首页内容完整渲染');

  console.log('[2] 进入题库详情');
  await click('.bank-card');
  assert((await ev('document.querySelectorAll(".mode").length')) === 6, '6 种练习模式入口齐全');
  assert((await txt('.chip[data-v="single"]')).includes('50') && (await txt('.chip[data-v="multiple"]')).includes('50') && (await txt('.chip[data-v="judge"]')).includes('50'), '题型筛选芯片显示各题型题量');

  console.log('[2.5] 顺序练习按题号与题型分组');
  assert(await ev('qsOfBank("bank_liangzhongren").slice(0,6).map(q=>q.num).join(",")==="1,2,3,4,5,6" && qsOfBank("bank_liangzhongren").length===150'), '题库按题号 1..150 排好，不再按哈希乱序');
  await click('[data-act="mode"][data-m="order"]');
  assert(await ev('PRACTICE.queue.length===150 && PRACTICE.queue.slice(0,10).every((u,i)=>qById(u).num===i+1)'), '顺序练习从第 1 题起按题号连续出题');
  assert(await ev('(()=>{const o=["single","multiple","judge"],t=PRACTICE.queue.map(u=>qById(u).type);return !t.some((x,i)=>i>0&&o.indexOf(x)<o.indexOf(t[i-1]))})()'), '顺序练习按单选→多选→判断分组，题型不来回跳');
  await click('#ab-back');
  await click('.bank-card');

  console.log('[3] 即时判题与翻题状态保留');
  await click('[data-act="mode"][data-m="order"]');
  assert(await ev('!!document.querySelector(".quiz-wrap")'), '进入全屏练习视图');
  assert((await txt('.quiz-top')).includes('第 1 / 150 题'), '一屏一题，显示第 1/150 题');
  assert((await ev('document.querySelectorAll(".opt").length')) >= 2, '题目选项正常渲染');
  // 关闭自动下一题，确保后续手动翻题断言稳定
  await ev('S.settings.autoNext=false;S.settings.instant=true;save()');
  assert((await ev('qById(PRACTICE.queue[0]).type')) === 'single', '首题为单选题');
  await click('[data-act="pick"]');
  assert(await ev('!!document.querySelector(".fb")'), '单选点选后立即判题，无需再点提交');
  assert(await ev('!!document.querySelector(".opt.right")'), '即时判题后标出正确选项');
  assert(await ev('!!document.querySelector("[data-act=\\"ask-ai\\"]")'), '即时判题后出现按需 AI 入口');
  await click('[data-act="next-q"]');
  assert((await txt('.quiz-top')).includes('第 2 /'), '可正常进入下一题');
  await click('[data-act="prev-q"]');
  assert((await txt('.quiz-top')).includes('第 1 /'), '可返回上一题');
  assert(await ev('!!document.querySelector(".fb")'), '返回上一题后判题结果与解析仍在（状态未清空）');
  assert(await ev('!!document.querySelector(".opt.right")'), '返回上一题后正确选项标记仍在');
  await click('[data-act="answer-sheet"]');
  assert((await ev('document.querySelectorAll(".sheet-num.ok,.sheet-num.no").length')) >= 1, '答题卡反映本题已作答状态');
  await click('[data-act="sheet-close"]');

  console.log('[4] 多选提交与自动下一题');
  const multiIdx = await ev('PRACTICE.queue.findIndex(u=>qById(u).type==="multiple")');
  await click('[data-act="answer-sheet"]');
  await click(`[data-act="sheet-jump"][data-i="${multiIdx}"]`);
  assert((await ev('qById(PRACTICE.queue[PRACTICE.idx]).type')) === 'multiple', '答题卡跳转到多选题');
  await click('[data-act="pick"]');
  assert(await ev('!document.querySelector(".fb")'), '多选点选不立即判题');
  assert(await ev('document.querySelectorAll(".opt.sel").length') === 1, '多选选中态生效');
  await click('[data-act="submit-q"]');
  assert(await ev('!!document.querySelector(".fb")'), '多选提交后显示判题结果');
  await click('#ab-back');
  assert((await ev('!!localStorage.getItem("shuatitong_v2")')) === true, '退出练习时保存本轮进度');
  await click('[data-act="resume-practice"]');
  assert((await txt('.quiz-top')).includes(`第 ${multiIdx + 1} /`), '首页「继续上次练习」恢复到退出时的题号');
  assert(await ev('!!document.querySelector(".fb")'), '恢复会话后已判题状态保留');
  await ev('S.settings.autoNext=true;save()');
  const sjIdx = await ev('PRACTICE.queue.findIndex((u,i)=>["single","judge"].includes(qById(u).type)&&!ansState(i).answered)');
  const sjAns = await ev(`qById(PRACTICE.queue[${sjIdx}]).answer[0]`);
  const sjWrong = await ev(`Object.keys(qById(PRACTICE.queue[${sjIdx}]).options).find(k=>!qById(PRACTICE.queue[${sjIdx}]).answer.includes(k))`);
  await click('[data-act="answer-sheet"]');
  await click(`[data-act="sheet-jump"][data-i="${sjIdx}"]`);
  await click(`[data-act="pick"][data-k="${sjWrong}"]`);
  await sleep(1000);
  assert((await txt('.quiz-top')).includes(`第 ${sjIdx + 1} /`), '答错停留当前题，不自动跳过');
  await click('[data-act="answer-sheet"]');
  await click('[data-act="sheet-jump"][data-i="' + (await ev('PRACTICE.queue.findIndex((u,i)=>["single","judge"].includes(qById(u).type)&&!ansState(i).answered)')) + '"]');
  const autoIdx = await ev('PRACTICE.idx');
  const autoAns = await ev('qById(PRACTICE.queue[PRACTICE.idx]).answer[0]');
  await click(`[data-act="pick"][data-k="${autoAns}"]`);
  await sleep(1000);
  assert((await txt('.quiz-top')).includes(`第 ${autoIdx + 2} /`), '答对后约 0.8 秒自动切下一题');
  await click('#ab-back');

  console.log('[4.5] 选项零位移与末位重练独立状态');
  await click('[data-act="tab"][data-tab="bank"]');
  await click('.bank-card');
  await click('[data-act="mode"][data-m="order"]');
  await ev('S.settings.autoNext=false;S.settings.instant=true;save()');
  const optPos = () => ev('JSON.stringify([...document.querySelectorAll("#quiz-body .opt")].map(o=>Math.round(o.getBoundingClientRect().top*10)/10))');
  const p0 = await optPos();
  const qlen0 = await ev('PRACTICE.queue.length');
  const wrongK = await ev('Object.keys(qById(PRACTICE.queue[0]).options).find(k=>!qById(PRACTICE.queue[0]).answer.includes(k))');
  await click(`[data-act="pick"][data-k="${wrongK}"]`);
  assert((await optPos()) === p0, '单选点选判题前后所有选项纵向位置零位移');
  assert((await ev('PRACTICE.queue.length')) === qlen0 + 1, '答错后题单末尾追加重练槽位');
  const retryIdx = await ev('PRACTICE.queue.length - 1');
  assert(await ev('!ansState(' + retryIdx + ').answered'), '末尾重练槽位初始为未答状态');
  assert((await txt('.fb')).includes('并排到本轮末尾重练'), '首次答错提示将排到末尾重练');
  await click('[data-act="answer-sheet"]');
  await click(`[data-act="sheet-jump"][data-i="${retryIdx}"]`);
  assert((await txt('.actionbar')).includes('提交答案'), '末尾重练题目显示提交答案按钮');
  assert(await ev('!document.querySelector(".fb")'), '末尾重练题目不预先显示答案与解析');
  const rightK = await ev('qById(PRACTICE.queue[PRACTICE.idx]).answer[0]');
  const p1 = await optPos();
  await click(`[data-act="pick"][data-k="${rightK}"]`);
  assert((await optPos()) === p1, '重练点选判题前后所有选项纵向位置零位移');
  assert(await ev('ansState(PRACTICE.idx).answered&&ansState(PRACTICE.idx).correct'), '末尾重练题目可重新作答并判对');
  assert((await txt('.fb')).includes('末位重练答对'), '重练答对显示专属反馈文案');
  await click('#ab-back');

  console.log('[4.6] 错题本连续答对 3 次移出');
  const w1 = await ev('allQuestions().find(q=>S.wrong[q.uid]&&S.wrong[q.uid].right_streak===1).uid');
  assert(!!w1, '答错后重练答对 1 次仍在错题本，连续计数为 1');
  await click('[data-act="tab"][data-tab="wrong"]');
  assert((await txt('.pad')).includes('连续答对 1 / 3 次'), '错题本条目显示连续答对 1 / 3 次');
  await click(`[data-act="single-wrong"][data-uid="${w1}"]`);
  await click(`[data-act="pick"][data-k="${await ev(`qById("${w1}").answer[0]`)}"]`);
  assert(await ev(`!!S.wrong["${w1}"]&&S.wrong["${w1}"].right_streak===2`), '连续答对 2 次仍在错题本，不提前移出');
  assert((await txt('.fb')).includes('连续答对 2 / 3 次'), '第 2 次答对提示连续答对 2 / 3 次');
  await click('#ab-back');
  await click('[data-act="tab"][data-tab="wrong"]');
  await click(`[data-act="single-wrong"][data-uid="${w1}"]`);
  await click(`[data-act="pick"][data-k="${await ev(`qById("${w1}").answer[0]`)}"]`);
  assert(await ev(`!S.wrong["${w1}"]`), '连续答对 3 次后自动移出错题本');
  assert((await txt('.fb')).includes('已连续答对 3 次，自动移出错题本'), '第 3 次答对提示已移出错题本');
  const w2 = await ev('allQuestions().find(q=>["single","judge"].includes(q.type)&&!S.wrong[q.uid]).uid');
  const w2Wrong = await ev(`Object.keys(qById("${w2}").options).find(k=>!qById("${w2}").answer.includes(k))`);
  const w2Right = await ev(`qById("${w2}").answer[0]`);
  await click('#ab-back');
  await ev(`startPractice({title:'错题测试',bankId:'all',queue:['${w2}'],mode:'wrong_redo'})`);
  await click(`[data-act="pick"][data-k="${w2Wrong}"]`);
  assert(await ev(`!!S.wrong["${w2}"]&&S.wrong["${w2}"].right_streak===0`), '答错自动进入错题本，连续答对计数为 0');
  await ev(`startPractice({title:'错题测试',bankId:'all',queue:['${w2}'],mode:'wrong_redo'})`);
  await click(`[data-act="pick"][data-k="${w2Right}"]`);
  assert(await ev(`!!S.wrong["${w2}"]&&S.wrong["${w2}"].right_streak===1`), '错题答对 1 次累计到 1 / 3');
  await ev(`startPractice({title:'错题测试',bankId:'all',queue:['${w2}'],mode:'wrong_redo'})`);
  await click(`[data-act="pick"][data-k="${w2Wrong}"]`);
  assert(await ev(`S.wrong["${w2}"].right_streak===0&&S.wrong["${w2}"].wrong_count===2`), '中间答错一次，连续答对计数清零且错误次数累加');
  await click('#ab-back');

  console.log('[5] 每日一练');
  await click('[data-act="tab"][data-tab="home"]');
  await click('[data-act="daily-start"]');
  assert((await txt('#ab-title')) === '每日一练', '点击每日一练立即进入练习');
  assert(await ev('!!document.querySelector(".quiz-wrap")'), '每日一练题目正常渲染');
  const dailyQueue = await ev('JSON.stringify(PRACTICE.queue)');
  await click('#ab-back');
  await click('[data-act="tab"][data-tab="home"]');
  await click('[data-act="daily-start"]');
  assert((await txt('#ab-title')) === '每日一练', '当日再次点击每日一练不卡住');
  assert((await ev('JSON.stringify(PRACTICE.queue)')) === dailyQueue, '当日固定题单保持一致');
  await click('#ab-back');

  console.log('[6] 模拟考试逐题流程');
  await click('[data-act="tab"][data-tab="bank"]');
  await click('.bank-card');
  await click('[data-act="mode"][data-m="exam"]');
  assert((await txt('#ab-title')) === '模拟考试', '进入模考组卷页');
  await ev('document.getElementById("ex-count").value="5";document.getElementById("ex-mins").value="2"');
  await click('[data-act="exam-start"]');
  assert((await txt('.quiz-top')).includes('第 1 / 5 题'), '模考逐题显示第 1/5 题');
  assert(await ev('!!document.getElementById("ex-timer")'), '倒计时正常');
  await click('[data-act="exam-pick"]');
  await click('[data-act="exam-next"]');
  assert((await txt('.quiz-top')).includes('第 2 / 5 题'), '模考可翻到下一题');
  await click('[data-act="exam-prev"]');
  assert((await ev('document.querySelectorAll("#quiz-body .opt.sel").length')) === 1, '模考返回上一题保留已选答案');
  await click('[data-act="exam-sheet"]');
  assert((await ev('document.querySelectorAll(".sheet-num").length')) === 5, '模考试卷答题卡 5 题');
  await click('[data-act="exam-hand"]');
  assert(await ev('!!document.querySelector("[data-act=\\"exam-confirm\\"]")'), '交卷二次确认弹窗');
  await click('[data-act="exam-confirm"]');
  assert((await ev('document.body.innerText')).includes('逐题复盘'), '交卷后显示成绩与逐题复盘');
  await ev(`S.wrong["${w2}"].right_streak=2;save();EXAM={queue:["${w2}"],answers:{"${w2}":qById("${w2}").answer},idx:0,marks:{}};finishExam(true)`);
  assert(await ev(`!S.wrong["${w2}"]`), '模考答对同样累计连续次数，达到 3 次移出错题本');
  assert((await ev('document.body.innerText')).includes('已移出错题本'), '模考逐题复盘标出已移出错题本');

  console.log('[7] 错题、统计与设置');
  await click('#ab-back');
  await click('[data-act="tab"][data-tab="wrong"]');
  assert((await ev('document.body.innerText')).includes('错题'), '错题本页面可打开');
  await click('[data-act="tab"][data-tab="stats"]');
  assert((await ev('document.querySelectorAll(".stat").length')) === 6, '统计页 6 项指标渲染');
  await click('[data-act="tab"][data-tab="settings"]');
  assert((await ev('document.querySelectorAll("[data-act=\\"pref-toggle\\"]").length')) === 2, '设置页含即时判题与自动下一题开关');

  console.log('[8] 系统返回键 / 手势层级栈');
  await ev(`window.AndroidBridge={
    backState:0,exited:false,installed:false,dlUrl:'',lastApi:'',opened:'',
    setBackState(v){this.backState=v},
    requestExit(){this.exited=true},
    getAppVersion(){return '4.0.0'},
    checkUpdateAsync(api){this.lastApi=api;setTimeout(()=>window.__updateChecked(JSON.stringify({ok:true,has_update:true,version:'4.1.0',current:'4.0.0',notes:'回归测试版本',published_at:'2026-12-25T00:00:00Z',url:'https://github.com/example/shuatitong/releases/tag/v4.1.0',apk_url:'https://example.com/v4.1.0.apk',apk_size:75000})),5)},
    downloadApkAsync(u){this.dlUrl=u;setTimeout(()=>{window.__updateProgress(50);window.__updateDownloaded(JSON.stringify({ok:true,size:75000}))},5)},
    canInstall(){return true},installApk(){this.installed=true;return true},
    openUrl(u){this.opened=u;return true}
  };syncBackState();`);
  const sysBack = async () => ev(`(()=>{ if(window.AndroidBridge.backState===1){window.__androidBack();return 'nav'} window.AndroidBridge.requestExit();return 'exit' })()`);
  assert((await ev('window.AndroidBridge.backState')) === 1, '设置页向原生报告可返回');
  assert((await sysBack()) === 'nav', '设置页按系统返回不退出程序');
  assert((await txt('#ab-title')) === '刷题通', '系统返回回到首页');
  assert((await ev('window.AndroidBridge.backState')) === 0, '首页向原生报告已是根页面');
  await click('[data-act="import-open"]');
  assert((await ev('window.AndroidBridge.backState')) === 1, '导入引导面板打开时可返回状态升为 1');
  assert((await sysBack()) === 'nav', '系统返回优先关闭弹层');
  assert((await ev('!document.querySelector("#sheet").classList.contains("on")')), '导入引导面板已关闭');
  await click('[data-act="go-banks"]');
  await click('.bank-card');
  assert((await sysBack()) === 'nav', '题库详情页系统返回不退出');
  assert((await txt('#ab-title')) === '题库', '题库详情返回到题库列表');
  await click('.bank-card');
  await click('[data-act="mode"][data-m="order"]');
  assert((await sysBack()) === 'nav', '练习页系统返回不退出');
  assert((await ev('!!S.session&&!PRACTICE')), '练习页系统返回保存会话');
  await click('[data-act="tab"][data-tab="home"]');
  await click('[data-act="resume-practice"]');
  await click('[data-act="answer-sheet"]');
  assert((await sysBack()) === 'nav', '答题卡打开时系统返回只关闭答题卡');
  assert((await ev('!!PRACTICE&&!document.querySelector("#sheet").classList.contains("on")')), '关闭答题卡后仍在练习页');
  assert((await sysBack()) === 'nav', '练习页再按系统返回退出练习');
  await click('[data-act="tab"][data-tab="home"]');
  assert((await ev('window.AndroidBridge.backState')) === 0, '回到首页后栈状态复位');
  assert((await sysBack()) === 'exit', '仅首页触发退出请求');
  assert((await ev('window.AndroidBridge.exited')) === true, '首页二次返回调用原生退出');
  assert((await ev('getComputedStyle(document.body).overscrollBehavior')) === 'none', '禁用过度滚动避免手势误触');

  console.log('[8.5] 题库返回层级与删除题库');
  await click('.bank-card');
  assert(await ev('UI.bank==="bank_liangzhongren"&&window.AndroidBridge.backState===1'), '从首页进入题库详情后向原生报告可返回');
  assert((await sysBack()) === 'nav', '题库详情侧滑返回不退出程序');
  assert(await ev('UI.bank===null&&UI.tab==="home"'), '题库详情系统返回回到主页面');
  await click('[data-act="tab"][data-tab="bank"]');
  assert((await ev('window.AndroidBridge.backState')) === 1, '题库标签页向原生报告可返回');
  assert((await sysBack()) === 'nav', '题库标签页侧滑返回不退出程序');
  assert(await ev('UI.tab==="home"'), '题库标签页系统返回回到首页');
  const swipeOpen = sel => ev(`(()=>{const wrap=document.querySelector(${JSON.stringify(sel)});const card=wrap.querySelector('.bank-card');const mk=(t,x)=>Object.assign(new Event(t,{bubbles:true,cancelable:true}),{touches:t==='touchend'?[]:[{clientX:x,clientY:120}]});card.dispatchEvent(mk('touchstart',330));card.dispatchEvent(mk('touchmove',285));card.dispatchEvent(mk('touchmove',200));card.dispatchEvent(mk('touchend',200));return wrap.classList.contains('open')})()`);
  assert(await swipeOpen('.bank-swipe[data-id="bank_liangzhongren"]'), '题库卡片向左滑动展开右侧删除按钮');
  await sleep(250);
  assert(await ev('(()=>{const w=document.querySelector(".bank-swipe.open");const c=w.querySelector(".bank-card").getBoundingClientRect();const d=w.querySelector(".bank-del").getBoundingClientRect();return Math.round(c.right-d.left)===0&&Math.round(d.right-c.right)===84&&d.width>=80&&d.right<=innerWidth})()'), '左滑后卡片左移露出右侧 84px 删除区');
  // 真机路径复现：手指点在「删除」按钮上（touchstart → touchend → click），不得触发进入题库
  await ev(`(()=>{const d=document.querySelector('.bank-swipe.open .bank-del');const mk=t=>Object.assign(new Event(t,{bubbles:true,cancelable:true}),{touches:t==='touchend'?[]:[{clientX:340,clientY:120}]});d.dispatchEvent(mk('touchstart'));d.dispatchEvent(mk('touchend'));d.click();return true})()`);
  assert((await ev('UI.bank===null')) && (await ev('document.getElementById("modal").classList.contains("on")')), '点按删除按钮不进入题库详情，直接弹确认框');
  assert((await txt('#modal')).includes('删除题库') && (await txt('#modal')).includes('两种人考试题库'), '点删除弹出二次确认');
  await click('[data-act="modal-close"]');
  assert((await ev('allBanks().length')) === 3, '取消确认不删除题库');
  assert(await ev('UI.bank===null'), '取消后仍停留在题库列表');
  assert(await swipeOpen('.bank-swipe[data-id="bank_liangzhongren"]'), '取消后卡片可再次左滑');
  await tap('.bank-swipe.open .bank-card');
  assert(await ev('UI.bank===null && !document.querySelector(".bank-swipe.open")'), '卡片展开时点卡片仅收回，不进入题库');
  await swipeOpen('.bank-swipe[data-id="bank_liangzhongren"]');
  await tap('.bank-swipe.open .bank-del');
  assert((await ev('UI.bank===null')) && (await ev('document.getElementById("modal").classList.contains("on")')), '展开后点删除按钮弹出确认框而不是进入题库');
  await click('[data-act="bank-del-confirm"]');
  assert((await ev('allBanks().length')) === 2 && (await ev('allQuestions().length')) === 40, '确认删除内置题库后题库与题目从列表移除');
  assert(await ev('!S.banks.length&&S.hiddenBanks["bank_liangzhongren"]===1'), '内置题库删除记为隐藏，保留恢复入口');
  assert((await ev('document.body.innerText')).includes('已删除'), '删除后给出提示');
  await click('[data-act="tab"][data-tab="settings"]');
  assert((await ev('document.body.innerText')).includes('已删除的内置题库'), '设置页出现恢复内置题库入口');
  await click('[data-act="restore-banks"]');
  assert((await ev('allBanks().length')) === 3 && (await ev('allQuestions().length')) === 190, '恢复后内置题库与 190 题回到列表');
  await click('[data-act="tab"][data-tab="home"]');
  await ev(`(()=>{S.extra=S.extra||[];S.banks=S.banks||[];return importText('临时测试.json',JSON.stringify([{question:'测试题一',options:{A:'甲',B:'乙'},answer:'A'},{question:'测试题二',options:{A:'甲',B:'乙'},answer:'B'}]))})()`);
  assert((await ev('allBanks().length===4&&allQuestions().length===192')), '导入新题库后为 4 个题库 192 题');
  const customId = await ev('S.banks[0].id');
  await ev(`S.session={queue:[allQuestions().find(q=>q.bank_id==="${customId}").uid],idx:0,title:'临时'};save();render()`);
  assert(await swipeOpen(`.bank-swipe[data-id="${customId}"]`), '导入题库卡片同样可左滑');
  await tap('.bank-swipe.open .bank-del');
  await click('[data-act="bank-del-confirm"]');
  assert(await ev('allBanks().length===3&&allQuestions().length===190'), '删除导入题库连同其题目一并移除');
  assert(await ev('S.banks.length===0&&S.extra.length===0&&!S.session'), '导入题库删除后清理题目、题库条目与失效会话');
  assert((await ev('document.body.innerText')).includes('79 题') === false, '页面不残留已删除题库');

  console.log('[8.6] 题库导入：格式引导、校验报告、分享直达');
  await ev('UI.tab="home";render()');
  await click('[data-act="import-open"]');
  assert(await ev('document.getElementById("sheet").classList.contains("on")'), '打开导入引导面板');
  const g0 = await ev('document.getElementById("sheet-body").innerText');
  assert(g0.includes('① 认识格式') && g0.includes('每题必须有题干和标准答案'), '导入面板先给出三步引导');
  assert(g0.includes('"question"') && g0.includes('"answer"') && g0.includes('复制 JSON 模板'), 'JSON 标签展示标准示例与复制模板入口');
  await click('[data-act="imp-tab"][data-k="csv"]');
  const gc = await txt('#imp-guide');
  assert(gc.includes('选项A') && gc.includes('复制 CSV 模板'), 'CSV 标签给出表头与模板');
  await click('[data-act="imp-tab"][data-k="txt"]');
  const gt = await txt('#imp-guide');
  assert(gt.includes('答案：A') && gt.includes('判断题'), 'TXT 标签给出题干/选项/答案示例');
  await click('[data-act="imp-tab"][data-k="rules"]');
  const gr = await txt('#imp-guide');
  assert(gr.includes('支持的格式') && gr.includes('用其他应用打开') && gr.includes('2MB') && gr.includes('填空/简答'), '清洗规则说明支持格式、大小上限与微信转发方法');
  await click('[data-act="imp-tab"][data-k="json"]');
  await click('[data-act="imp-fill"][data-k="json"]');
  assert(await ev('!document.getElementById("imp-paste-box").hidden && document.getElementById("imp-txt").value.includes("配电变压器")'), '「填入示例试试」将示例填入粘贴框');
  await click('[data-act="imp-paste-go"]');
  await sleep(150);
  assert(await ev('allBanks().length===4 && allQuestions().length===193'), '粘贴 JSON 示例导入为新题库（3 题）');
  const sampleBank = await ev('S.banks[0].id');
  assert(await ev(`UI.bank==="${sampleBank}" && UI.tab==="bank"`), '导入成功后进入新题库详情');
  const impTypes = await ev(`(()=>{const q=allQuestions().filter(x=>x.bank_id==="${sampleBank}");return q.map(x=>x.type+":"+x.answer.join("")).join(",")})()`);
  assert(impTypes === 'single:A,multiple:ABC,judge:B', '三种题型与答案归一正确');
  const rep = await ev(`(()=>{const r=importText('校验.json',JSON.stringify([{question:'有效题',options:{A:'甲',B:'乙'},answer:'A'},{question:'缺答案题',options:{A:'甲',B:'乙'}},{question:'越界答案',options:{A:'甲',B:'乙'},answer:'C'},{question:'有效题',options:{A:'甲',B:'乙'},answer:'A'},{question:'填空不支持',type:'fill',answer:'x'}]));return JSON.stringify({count:r.count,skipped:r.skipped.map(s=>s.reason)})})()`);
  const rp = JSON.parse(rep);
  assert(rp.count === 1 && rp.skipped.length === 4, '导入逐题校验：有效 1 题，跳过 4 题');
  assert(rp.skipped.some(x => x.includes('缺少标准答案')) && rp.skipped.some(x => x.includes('不在选项中')) && rp.skipped.some(x => x.includes('重复')) && rp.skipped.some(x => x.includes('填空')), '跳过原因覆盖缺答案/越界/重复/不支持题型');
  await ev('S.banks.slice().forEach(b=>deleteBank(b.id));UI.tab="home";render()');
  assert(await ev('allBanks().length===3 && allQuestions().length===190'), '导入测试后清理题库回到基线');
  await click('[data-act="import-open"]');
  await click('[data-act="imp-paste-toggle"]');
  await ev(`document.getElementById('imp-txt').value='[{"question":"只有题干"}]'`);
  await click('[data-act="imp-paste-go"]');
  assert(await ev('document.getElementById("sheet").classList.contains("on") && !document.getElementById("imp-err").hidden && document.getElementById("imp-err").innerText.includes("缺少标准答案")'), '无效题库在面板内报错并指出具体原因');
  await click('[data-act="sheet-close"]');
  const csvRes = JSON.parse(await ev(`(()=>{const r=importText('CSV模板.csv',IMP_CSV_SAMPLE);return JSON.stringify({n:r.count,skip:r.skipped.length,types:allQuestions().filter(q=>q.bank_id===r.bankId).map(q=>q.type+':'+q.answer.join('')).join(',')})})()`));
  assert(csvRes.n === 3 && csvRes.skip === 0 && csvRes.types === 'single:A,multiple:ABC,judge:B', 'CSV 模板可解析出单选/多选/判断三题');
  await ev('S.banks.slice().forEach(b=>deleteBank(b.id));UI.tab="home";render()');
  const txtRes = JSON.parse(await ev(`(()=>{const r=importText('TXT模板.txt',IMP_TXT_SAMPLE);return JSON.stringify({n:r.count,skip:r.skipped.length,types:allQuestions().filter(q=>q.bank_id===r.bankId).map(q=>q.type+':'+q.answer.join('')).join(',')})})()`));
  assert(txtRes.n === 3 && txtRes.skip === 0 && txtRes.types === 'single:A,multiple:ABC,judge:B', 'TXT 模板可解析出单选/多选/判断三题');
  await ev('S.banks.slice().forEach(b=>deleteBank(b.id));UI.tab="home";render()');
  assert(await ev('allBanks().length===3 && allQuestions().length===190'), '模板测试后清理题库回到基线');
  await ev(`window.AndroidBridge.takeSharedFiles=()=>JSON.stringify([{name:'微信转发题库.json',mime:'application/json',kind:'text',content:JSON.stringify([{question:'微信分享题一',options:{A:'甲',B:'乙'},answer:'A',type:'single'},{question:'微信分享题二',options:{A:'对',B:'错'},answer:'对',type:'judge'}])}]);window.__androidShareIncoming();`);
  await sleep(120);
  assert(await ev('allBanks().length===4 && allQuestions().length===192'), '微信转发 JSON 直接导入为新题库（2 题）');
  assert(await ev('UI.tab==="bank" && UI.bank===S.banks[0].id && document.getElementById("ab-title").textContent==="微信转发题库"'), '分享导入后直接打开新题库');
  await ev('S.banks.slice().forEach(b=>deleteBank(b.id));UI.tab="home";render()');
  assert(await ev('allBanks().length===3 && allQuestions().length===190'), '分享测试后清理回基线');
  await ev(`window.AndroidBridge.takeSharedFiles=()=>JSON.stringify([{name:'配电题库.xlsx',mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',kind:'unsupported',reason:'binary-format'}]);window.__androidShareIncoming();`);
  await sleep(80);
  const unsup = await txt('#modal');
  assert(unsup.includes('无法直接导入') && unsup.includes('Excel') && unsup.includes('查看格式说明'), '转发 Excel 等二进制文件给出可执行的转换指引');
  await click('[data-act="import-open"]');
  assert(await ev('document.getElementById("sheet").classList.contains("on") && !document.getElementById("modal").classList.contains("on")'), '从失败提示可一键进入格式说明');
  await click('#sheet-mask');
  await ev(`window.AndroidBridge.takeSharedFiles=()=>JSON.stringify([{name:'坏题库.json',kind:'text',content:'{bad json'}]);window.__androidShareIncoming();`);
  await sleep(80);
  assert((await txt('#modal')).includes('无法直接导入') && (await txt('#modal')).includes('JSON 语法有误'), '转发格式错误的文件提示具体解析原因');
  await click('[data-act="modal-close"]');

  console.log('[9] GitHub Releases 更新模块');
  await click('[data-act="tab"][data-tab="settings"]');
  assert((await ev('document.body.innerText')).includes('版本与更新'), '设置页含版本与更新卡片');
  assert((await ev('!!document.querySelector("[data-act=\\"update-check\\"]")')), '含手动检查更新按钮');
  assert((await ev('!!document.querySelector("[data-act=\\"update-auto\\"]")')), '含自动检查开关');
  await click('[data-act="update-auto"]');
  assert((await ev('S.settings.autoUpdate')) === false, '自动检查开关可关闭');
  await click('[data-act="update-auto"]');
  assert((await ev('S.settings.autoUpdate')) === true, '自动检查开关可开启');
  await click('[data-act="update-check"]');
  await sleep(120);
  assert((await ev('document.body.innerText')).includes('发现新版本 v4.1.0'), '发现新版本弹窗正确显示');
  assert((await ev('window.AndroidBridge.lastApi')).includes('api.github.com/repos/'), '检查请求指向 GitHub Releases API');
  assert((await txt('#up-download')) === '浏览器下载', '外部模式更新按钮为浏览器下载');
  await click('#up-download');
  await sleep(120);
  assert((await ev('window.AndroidBridge.opened')) === 'https://example.com/v4.1.0.apk', '更新包交由系统浏览器下载');
  assert((await ev('document.body.innerText')).includes('完成后按系统提示覆盖安装'), '提示覆盖安装且学习数据保留');
  assert((await ev('!window.AndroidBridge.dlUrl&&!window.AndroidBridge.installed')), '应用内不下载不安装，无需安装未知应用权限');


  console.log('[10] AI 配置：无内置密钥、自动识别模型、错误诊断');
  assert(await ev('typeof AI_DEFAULT_KEY==="undefined" && typeof AI_PRESET_KEYS==="undefined" && typeof AI_FALLBACK_MODELS==="undefined"'), '安装包不内置默认密钥、预设密钥表与私有回退模型表');
  assert(await ev('S.settings.preset==="custom" && S.settings.base==="" && S.settings.model==="" && S.settings.key===""'), '新装默认 AI 配置为空（自定义），不含任何默认接口或 Key');
  assert(await ev('aiNormBase(" https://api.deepseek.com/v1/chat/completions/ ")==="https://api.deepseek.com/v1" && aiNormBase("https://api.deepseek.com")==="https://api.deepseek.com/v1" && aiNormBase("api.deepseek.com/v1/models")==="https://api.deepseek.com/v1"'), '地址自动规范化：去多余路径、补 /v1、补协议');
  assert(await ev(`aiKeyClean(' "test-key-123"\\n')==='test-key-123'`), 'Key 自动清理引号、空格与换行');
  assert(await ev(`(()=>{const t={settings:{preset:'legacy_private',base:'https://legacy.example.com/v1',model:'legacy-model',key:'legacy-key'}};aiMigrateSettings(t);return t.settings.preset==='custom'&&t.settings.base===''&&t.settings.model===''&&t.settings.key===''})()`), '旧版内置私有预设（含默认 Key）启动时自动清空为未配置状态');
  assert(await ev(`(()=>{const t={settings:{preset:'custom',base:' https://api.deepseek.com/v1/chat/completions ',model:'deepseek-chat',key:'"test-key"\\n'}};aiMigrateSettings(t);return t.settings.base==='https://api.deepseek.com/v1'&&t.settings.key==='test-key'})()`), '自定义配置仅做地址与 Key 规范化，不注入默认 Key');

  await click('[data-act="tab"][data-tab="settings"]');
  await sleep(60);
  assert(await ev('document.getElementById("ai-preset").value==="custom"'), '设置页默认预设为自定义接口');
  assert(await ev('document.getElementById("ai-base").value==="" && document.getElementById("ai-model").value==="" && document.getElementById("ai-key").value===""'), '设置页地址、模型、Key 表单默认为空');
  assert((await ev('document.getElementById("ai-status").textContent')).includes('未配置 Key'), '状态摘要提示未配置 Key');
  assert(await ev('document.querySelectorAll("#ai-chips .chip").length===0'), '未配置时不内置任何模型芯片');

  await ev('(()=>{const s=document.getElementById("ai-preset");s.value="deepseek";s.dispatchEvent(new Event("change",{bubbles:true}));})()');
  assert(await ev('document.getElementById("ai-base").value==="https://api.deepseek.com/v1" && document.getElementById("ai-model").value==="deepseek-chat" && document.getElementById("ai-key").value===""'), '套用公共预设只带地址与默认模型，不自动填充 Key');

  await ev(`(()=>{const p=document.getElementById('ai-preset');p.value='custom';
    document.getElementById('ai-base').value='https://api.example.com/v1';
    document.getElementById('ai-key').value='test-key';
    document.getElementById('ai-model').value='';
  })()`);
  await ev(`window.__aiMock={calls:[],mode:'models'};
  window.AndroidBridge.aiHttpAsync=function(method,url,auth,body){
    window.__aiMock.calls.push({method:method,url:url,auth:auth,body:body||''});
    const m=window.__aiMock.mode;
    const send=o=>setTimeout(()=>window.__aiHttpDone(JSON.stringify(o)),5);
    if(m==='models'){
      const ids=['chat-a','chat-b','seedream-a','seedream-b','chat-c','chat-d','chat-e','chat-f','chat-g','chat-h'];
      return send({status:200,ok:true,body:JSON.stringify({data:ids.map(id=>({id:id}))})});
    }
    if(m==='ok')return send({status:200,ok:true,body:JSON.stringify({choices:[{message:{content:'OK'},finish_reason:'stop'}]})});
    if(m==='401')return send({status:401,ok:false,body:JSON.stringify({error:{message:'Invalid token (request id: x)'}})});
    if(m==='404url')return send({status:404,ok:false,body:JSON.stringify({error:{message:'Invalid URL (POST /v1/chat/completions/chat/completions)'}})});
    if(m==='504')return send({status:504,ok:false,body:'<html>504 Gateway Time-out</html>'});
    send({status:500,ok:false,body:'err'});
  };`);

  await click('[data-act="ai-fetch-models"]');
  await sleep(80);
  let lastCall = await ev('JSON.stringify(window.__aiMock.calls[window.__aiMock.calls.length-1])');
  let lc = JSON.parse(lastCall);
  assert(lc.method === 'GET' && lc.url === 'https://api.example.com/v1/models' && lc.auth === 'Bearer test-key', '获取模型列表使用 GET /models 并携带用户填写的 Bearer Key');
  const chipsAfter = await ev('[...document.querySelectorAll("#ai-chips .chip")].map(e=>e.dataset.m)');
  assert(chipsAfter.length === 8 && chipsAfter.includes('chat-h') && !chipsAfter.some(m => /seedream/i.test(m)), '自动识别模型列表并过滤 2 个图像模型');
  assert((await ev('document.getElementById("ai-status").textContent')).includes('已识别 8 个对话模型') && (await ev('document.getElementById("ai-status").textContent')).includes('已过滤 2 个图像模型'), '状态区展示识别数量与过滤说明');
  await click('#ai-chips .chip[data-m="chat-h"]');
  assert(await ev('document.getElementById("ai-model").value==="chat-h"'), '点选模型芯片回填模型名');
  assert((await ev('document.getElementById("ai-status").textContent')).includes('已选择模型：chat-h'), '点选芯片后提示保存生效');

  await ev('S.settings.instant=false;save();window.__aiMock.mode="ok";window.__aiMock.calls=[];');
  await click('[data-act="ai-save"]');
  await sleep(100);
  lc = JSON.parse(await ev('JSON.stringify(window.__aiMock.calls[window.__aiMock.calls.length-1])'));
  assert(lc.method === 'POST' && lc.url === 'https://api.example.com/v1/chat/completions' && lc.auth === 'Bearer test-key' && JSON.parse(lc.body).model === 'chat-h', '保存并验证向 /chat/completions 发送所选模型与用户 Key');
  assert((await ev('document.getElementById("ai-status").textContent')).includes('连接正常') && (await ev('document.getElementById("ai-status").textContent')).includes('chat-h 可用'), '测试连接成功显示可用与耗时');
  assert(await ev('S.settings.model==="chat-h" && S.settings.base==="https://api.example.com/v1" && S.settings.key==="test-key" && S.settings.instant===false'), '保存 AI 配置不覆盖即时判题等已有练习设置');

  await ev('window.__aiMock.mode="401";');
  await click('[data-act="ai-test"]');
  await sleep(80);
  let stTxt = await ev('document.getElementById("ai-status").textContent');
  assert(stTxt.includes('401 密钥无效') && stTxt.includes('Key 与当前接口地址不匹配'), '401 错误给出密钥不匹配的诊断与处理建议');
  await ev('window.__aiMock.mode="404url";');
  await click('[data-act="ai-test"]');
  await sleep(80);
  stTxt = await ev('document.getElementById("ai-status").textContent');
  assert(stTxt.includes('404 接口地址错误') && stTxt.includes('/v1'), '404 错误区分为接口地址写错并提示 /v1 规则');
  await ev('window.__aiMock.mode="504";');
  await click('[data-act="ai-test"]');
  await sleep(80);
  stTxt = await ev('document.getElementById("ai-status").textContent');
  assert(stTxt.includes('504 上游超时') && stTxt.includes('稍后重试'), '504 错误提示上游超时与稍后重试');

  await ev('window.__aiMock.mode="ok";window.__aiMock.calls=[];');
  const ar = JSON.parse(await ev(`aiAnalyze({preset:'custom',base:'https://api.example.com/v1',model:'chat-h',key:'test-key'},'测试提示').then(r=>JSON.stringify(r))`));
  assert(ar.model === 'chat-h' && ar.text === 'OK' && ar.fallback === '', '按需分析仅请求当前配置的接口与模型，不再依赖私有模型回退');
  await ev('S.settings.instant=true;save();window.__aiMock.mode="models";');

  assert(errors.length === 0, '全程无 JS 异常' + (errors.length ? ': ' + errors.join(' | ') : ''));
  console.log('\nE2E PASS | 390x844 手机视口 | 即时判题 + 翻题状态保留 + 每日一练 + 模考 + 错题统计 + 返回层级栈 + GitHub更新');
} finally {
  ws.close(); proc.kill();
}
