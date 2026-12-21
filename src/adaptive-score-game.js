import {
  BRIEFS, COMMITMENT_CASES, LAYERS, STATES, ZONES, MODE_LABELS, emptyPolicy, evaluateTravel,
  commitmentReady, evaluateCommitment,
} from './adaptive-score-model.js';
import { mountJourney } from './adaptive-score-scene.js';
import { launchJourney } from './adaptive-score-audio.js';

const $=(id)=>document.getElementById('as-'+id);
const el={
  clock:$('clock'),sounding:$('sounding'),zones:$('zones'),brief:$('brief'),task:$('task'),guidance:$('guidance'),
  policy:$('policy'),matrix:$('matrix'),fade:$('fade'),mode:$('mode'),start:$('start'),mute:$('mute'),
  submit:$('submit'),reset:$('reset'),status:$('status'),log:$('log'),feedback:$('feedback'),
  result:$('result'),checks:$('checks'),
  dispatch:$('dispatch'),dispatchBoard:$('dispatch-board'),dispatchTrace:$('dispatch-trace'),
  dispatchLog:$('dispatch-log'),dispatchAction:$('dispatch-action'),dispatchCue:$('dispatch-cue'),
  dispatchSubmit:$('dispatch-submit'),intent:$('intent'),committed:$('committed'),liveContract:$('live-contract'),
  legend:$('route-legend'),transportNote:$('transport-note'),assessmentNote:$('assessment-note'),modeField:$('mode-field'),
};
const tabs=Array.from(document.querySelectorAll('[data-case]'));
const dispatchTabs=Array.from(document.querySelectorAll('[data-dispatch-case]'));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let mode='guided',brief=BRIEFS[mode],policy=emptyPolicy(),recording=null,result=null,unlocked=false;
let audio,epoch=0,display='',dispatchCase='cancel',shownFrame=null,shownRequests=-1;
let waiting=false,preview=ZONES.find(({state})=>state===brief.initial).id;
const scene=mountJourney(document.querySelector('.as-canvas'),visit);
const advanced=()=>mode==='dispatch';
const status=(message)=>{(advanced()?el.dispatchAction:el.status).textContent=message;};
const siteName=(id)=>ZONES.find(({id:choice})=>id===choice)?.title??'';
const barName=(bar)=>'第 '+(bar+1)+' 小节';
try{el.mute.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* session only */}

function clearFeedback(){el.feedback.hidden=true;el.checks.replaceChildren();}
function setControls(running){
  el.policy.disabled=running;el.mode.disabled=running;el.start.disabled=waiting;
  el.start.textContent=waiting?'正在开启声音…':running?(advanced()?'停止排练':'停止音乐旅程'):(advanced()?'启动改道排练':'启动音乐旅程');
}
function allowSubmit(allow){
  el.submit.disabled=!allow;
  el.dispatchSubmit.disabled=!allow||!advanced();
}
function placeButtons(){
  for(const [i,zone] of ZONES.entries()){
    const b=document.createElement('button');
    b.type='button';b.className='as-button';b.dataset.zone=zone.id;b.style.setProperty('--zone',zone.color);
    b.dataset.shortcut=String(i+1);
    b.textContent=zone.title+' · '+STATES[zone.state];
    b.addEventListener('click',()=>visit(zone.id));el.zones.append(b);
  }
}
function setupEditor(){
  el.fade.value=policy.fade===.5?'.5':String(policy.fade);
  el.matrix.replaceChildren(...Object.entries(STATES).map(([key,label])=>{
    const field=document.createElement('fieldset');field.className='as-state';
    const legend=document.createElement('legend');legend.textContent=label;field.append(legend);
    const section=document.createElement('label');section.textContent='横向段落';
    const select=document.createElement('select');select.dataset.section=key;
    select.setAttribute('aria-label',label+'段落');
    for(const id of ['A','B']){
      const option=document.createElement('option');option.value=id;option.textContent='段落 '+id;
      select.append(option);
    }
    select.value=policy[key].section;section.append(select);field.append(section);
    for(const layer of LAYERS){
      const item=document.createElement('label');item.className='as-layer';
      const input=document.createElement('input');input.type='checkbox';input.dataset.state=key;input.dataset.layer=layer.id;
      input.checked=policy[key].layers[layer.id];input.setAttribute('aria-label',label+'：'+layer.title);
      item.append(input,document.createTextNode(layer.title));field.append(item);
    }
    return field;
  }));
}
function stage(zone,queued=null,beatDown=false,committed=null){
  scene.render({zone,queued,beatDown,committed,dispatch:advanced(),reduced:reduced.matches});
  for(const b of el.zones.querySelectorAll('button')){
    b.setAttribute('aria-pressed',String(b.dataset.zone===zone));b.dataset.queued=String(b.dataset.zone===queued);
    if(advanced()){
      b.dataset.committed=String(b.dataset.zone===committed);
      b.setAttribute('aria-keyshortcuts',b.dataset.shortcut);
    }else{
      delete b.dataset.committed;b.removeAttribute('aria-keyshortcuts');
    }
  }
}
function showLog(log){
  el.log.textContent=log.length?log.map(({state,bar,section})=>'第 '+(bar+1)+' 小节 · '+STATES[state]+' / '+section).join(' → '):
    (advanced()?'还没有跨过状态交接点。同状态停留不记作换段。':'还没有到达转场。选择另一种状态并等待边界。');
}
function showSlot(node,entry,blank){
  if(!entry){node.textContent=blank;delete node.dataset.zone;delete node.dataset.bar;return;}
  node.dataset.zone=entry.zone;node.dataset.bar=String(entry.bar);
  node.textContent=siteName(entry.zone)+' · '+barName(entry.bar);
}
function showAdvancedBoard(last=null,committed=null,pending=null,stopped='尚未播放'){
  showSlot(el.liveContract,last,stopped);
  showSlot(el.committed,committed,'无待响交接');
  showSlot(el.intent,pending,'没有请求');
}
function describe(action){
  const name=siteName(action.zone);
  const held=action.committed?(' '+siteName(action.committed.zone)+' 已排到 '+barName(action.committed.bar)+'，先照常播放。'):'';
  switch(action.kind){
    case 'queued':
      return (action.replacing?'用 '+name+' 替换 '+siteName(action.superseded?.zone)+'。':name+' 已加入队列。')+
        ' 目标 '+barName(action.bar)+'。'+held;
    case 'cancelled':
      return '已撤回 '+siteName(action.superseded?.zone)+' 的待排请求。继续原音乐。'+held;
    case 'same': return name+' 与当前音乐同状态，不记录换段。'+held;
    case 'complete': return '排练接近尾声，这条请求未进入队列。';
    default: return '';
  }
}
function showRequests(requests){
  if(requests.length===shownRequests)return;
  shownRequests=requests.length;
  el.dispatchLog.replaceChildren(...requests.map((action)=>{
    const row=document.createElement('li');
    row.dataset.requestKind=action.kind;row.dataset.zone=action.zone;
    row.dataset.replacing=String(Boolean(action.replacing));
    if(Number.isInteger(action.bar))row.dataset.bar=String(action.bar);
    row.textContent=describe(action);
    return row;
  }));
}
function showFrame(frame){
  const {last,queued,progress,log,zone,requests=[],committed=null,pending=null}=frame;
  const down=Boolean(last&&progress<.15);
  const isDispatch=advanced();
  const ready=isDispatch?commitmentReady(frame):el.mode.value==='full'&&Boolean(log.length);
  const renderKey=[last?.bar,zone,queued,down,log.length,committed?.zone,committed?.bar,pending?.zone,pending?.bar,
    requests.length,ready].join(':');
  const before=shownFrame;shownFrame=frame;
  if(renderKey===display)return;
  display=renderKey;stage(zone,isDispatch?pending?.zone:queued,down,committed?.zone);
  const current=last?'第 '+(last.bar+1)+' 小节 · '+STATES[last.state]+' / '+last.config.section:'准备起拍';
  el.clock.textContent=current+(queued&&!isDispatch?' · 等待交接':'');
  el.sounding.textContent=last?'当前发声层：'+
    (LAYERS.filter(({id})=>last.config.layers[id]).map(({title})=>title).join(' · ')||'无'):
    '当前发声层：等候起拍。';
  showLog(log);
  if(isDispatch){
    showAdvancedBoard(last,committed,pending);showRequests(requests);
    if(committed&&committed.bar!==before?.committed?.bar){
      status(siteName(committed.zone)+' 已排程，'+barName(committed.bar)+' 才开始播放。');
    }else if(before?.committed&&last?.bar===before.committed.bar&&!committed){
      status(siteName(last.zone)+' 已抵达排定的小节。'+(pending?' 下一条请求仍待排程。':''));
    }
  }
  allowSubmit(ready);
}
function finish({invalidate=false}={}){
  epoch++;waiting=false;
  if(recording){result=recording.stop();recording=null;}
  if(invalidate&&advanced())result=null;
  setControls(false);
  el.clock.textContent='已停止';el.sounding.textContent='当前发声层：尚未播放。';
  const last=result?.log.at(-1);
  stage(advanced()?(shownFrame?.last?.zone??preview):(last?.zone??preview));
  if(result)showLog(result.log);
  if(advanced()){
    showAdvancedBoard(null,null,null,invalidate?'已中断 · 不计分':'已停止');
    if(result)showRequests(result.requests);
  }
  allowSubmit(Boolean(result&&(advanced()?commitmentReady(result):result.mode==='full'&&result.log.length)));
}
function changeSetup(){
  result=null;allowSubmit(false);el.log.textContent='未开始。';
  clearFeedback();status('设置已更新。启动旅程试听。');
}
function select(name){
  if((!Object.hasOwn(BRIEFS,name)&&name!=='dispatch')||(name==='transfer'&&!unlocked))return;
  finish();mode=name;brief=advanced()?COMMITMENT_CASES[dispatchCase]:BRIEFS[name];policy=emptyPolicy();
  if(advanced()){
    policy.calm.section=brief.section.calm;
    policy.tension.section=brief.section.tension;
    policy.calm.layers.bells=true;policy.tension.layers.edge=true;policy.fade=brief.fade[0];
  }
  result=null;display='';shownFrame=null;shownRequests=-1;
  preview=ZONES.find(({state})=>state===brief.initial).id;
  el.mode.value='full';el.clock.textContent='待出发';el.log.textContent='未开始。';
  allowSubmit(false);el.brief.textContent=brief.name;el.task.textContent=brief.body;
  el.guidance.hidden=name!=='guided';clearFeedback();setupEditor();
  document.body.dataset.asDispatch=String(advanced());
  for(const node of [el.dispatch,el.dispatchBoard,el.dispatchTrace,el.dispatchAction,el.dispatchSubmit]) node.hidden=!advanced();
  el.policy.hidden=el.modeField.hidden=el.status.hidden=advanced();
  el.legend.textContent=advanced()?'实线：当前 · 双线：已排程 · 虚线：待排程。地点按钮聚焦时，也可按 1、2、3 选站。':
    '实线到达当前地点；虚线表示排队，下个尚未安排的小节才交接。也可用上方地点按钮。';
  el.transportNote.textContent=advanced()?'排练放宽了预排时间，便于观察已排程和实际播放之间的间隔。浏览器时钟不证明你听见了声音。':
    '声音为原创合成配乐。对照试听不计分；锁定一种手法，可以听清另一种手法真正改变了什么。';
  el.assessmentNote.textContent=advanced()?'这里只核对请求、排程和声音时钟是否一致。不会判定你的听力或设备延迟。':
    '这里只评估任务指定的段落、层、状态顺序和时间约束。不评音乐风格、偏好或创意。';
  if(advanced()){
    el.dispatchCue.textContent=dispatchCase==='cancel'?
      '观景台出发。请求险桥，在它进入「已排程」前点回观景台，再等过目标小节。':
      '险桥出发。先请求观景台，再改避风室。避风室进入「已排程」后、抵达前点回险桥。';
    showAdvancedBoard();showRequests([]);
  }else if(el.dispatchLog.childElementCount)showRequests([]);
  stage(preview);
  for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.case===name));
  for(const tab of dispatchTabs)tab.setAttribute('aria-pressed',String(tab.dataset.dispatchCase===dispatchCase));
  setControls(false);
  status(advanced()?'准备就绪。启动排练后，等第一小节开始再试。':'准备就绪。编排后启动音乐旅程。');
}
async function start(){
  if(recording){
    finish();status(advanced()?(el.dispatchSubmit.disabled?'已停止。还没有经过核对所需的小节；可重新排练。':
      '已停止。可检验这轮排程，或重新开始。'):'旅程已停止。可检验结果或重来。');
    return;
  }
  if(waiting)return;
  if(el.mute.checked){status(advanced()?'本地点已静音。不会启动排程或计分。':'本地点已静音，请先取消静音。');return;}
  const version=++epoch;waiting=true;result=null;display='';
  clearFeedback();allowSubmit(false);setControls(true);
  if(advanced()){
    shownFrame=null;shownRequests=-1;showRequests([]);showAdvancedBoard();
    stage(ZONES.find(({state})=>state===brief.initial).id);
    el.log.textContent='未开始。';
  }
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw new Error('Audio unavailable');
    if(!audio){
      audio=new Audio({latencyHint:'interactive'});
      audio.addEventListener('statechange',()=>{
        if(advanced()&&recording&&audio.state!=='running'){
          finish({invalidate:true});status('音频时钟暂停。本轮不计分，请重新排练。');
        }
      });
    }
    if(audio.state!=='running')await audio.resume();
    if(version!==epoch||document.hidden||el.mute.checked)return;
    if(audio.state!=='running')throw new Error('Audio not running');
    waiting=false;
    status(advanced()?'排练时钟已启动。等第一小节开始，再选择要请求的地点。':
      '已启动：'+MODE_LABELS[el.mode.value]+'。选择目的地，聆听下一次交接。');
    recording=launchJourney(audio,brief,policy,el.mode.value,{
      onFrame:showFrame,onEnd:(trace,reason)=>{result=trace;recording=null;finish({invalidate:reason==='late'});
        status(reason==='late'?'浏览器错过小节调度，已停止而未抢拍。请重试。':'本段试听到达时限。');},
    });
    setControls(true);
  }catch{
    if(version===epoch){
      finish({invalidate:true});
      status(advanced()?'无法开启浏览器音频。仍可查看路线；本轮不记录、不计分。':'无法启动浏览器音频。仍可编辑编排。');
    }
  }
}
function visit(id){
  const zone=ZONES.find((x)=>x.id===id);
  if(!zone)return;
  if(!recording){preview=id;stage(id);status('已预览 '+zone.title+'。音乐启动前不会记录转场。');return;}
  const action=recording.visit(id);
  if(advanced()){
    if(action)status(describe(action));
  }else if(action?.kind==='queued')status((action.replacing?'已替换待接请求。':'已排队。')+
    zone.title+' 将在第 '+(action.bar+1)+' 小节提交。');
  else if(action?.kind==='same')status(zone.title+' 与当前音乐同状态，无需换段。');
}
function grade(){
  finish();
  if(!result)return;
  if(advanced()&&!commitmentReady(result))return;
  const assessed=advanced()?evaluateCommitment(result):evaluateTravel(result.brief,result.policy,result.log,result.anchor,result.mode);
  el.feedback.hidden=false;
  el.result.textContent=assessed.passed?(advanced()?'通过 · 调度与播放位置一致':'通过 · 状态交接一致'):
    '继续调整 · 任务条件尚未满足';
  el.checks.replaceChildren(...assessed.checks.map(({id,pass,label,detail})=>{
    const item=document.createElement('li');item.dataset.pass=String(pass);item.dataset.check=id;
    item.textContent=(pass?'通过：':'待调整：')+label+(!pass&&detail?'。'+detail:'');return item;
  }));
  if(assessed.passed&&mode==='guided'&&!unlocked){
    unlocked=true;tabs.find((b)=>b.dataset.case==='transfer').disabled=false;status('山道折返通过，夜行逆序已解锁。');
  }else status(assessed.passed?'本轮任务通过。':'旅程评价已更新。');
  el.result.focus();
}
el.start.addEventListener('click',start);
el.submit.addEventListener('click',grade);
el.dispatchSubmit.addEventListener('click',grade);
el.reset.addEventListener('click',()=>select(mode));
el.mode.addEventListener('change',changeSetup);
el.mute.addEventListener('change',()=>{
  if(el.mute.checked){
    finish({invalidate:true});if(advanced())clearFeedback();
  }
  status(el.mute.checked?(advanced()?'已静音，本轮不计分。':'已静音。'):'已取消静音。');
});
el.fade.addEventListener('change',()=>{policy.fade=Number(el.fade.value);changeSetup();});
el.matrix.addEventListener('change',(event)=>{
  const target=event.target;
  if(target.dataset.section)policy[target.dataset.section].section=target.value;
  else if(target.dataset.state&&target.dataset.layer)policy[target.dataset.state].layers[target.dataset.layer]=target.checked;
  changeSetup();
});
for(const tab of tabs)tab.addEventListener('click',()=>select(tab.dataset.case));
for(const tab of dispatchTabs)tab.addEventListener('click',()=>{
  dispatchCase=tab.dataset.dispatchCase;select('dispatch');
});
el.zones.addEventListener('keydown',(event)=>{
  if(!advanced()||!event.target.matches('button[data-zone]')||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.repeat)return;
  const index=['1','2','3'].indexOf(event.key);
  if(index<0)return;
  event.preventDefault();
  const button=el.zones.querySelectorAll('button')[index];button.focus();visit(button.dataset.zone);
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden){finish({invalidate:true});status(advanced()?'离开页面时停止排练，本轮不计分。':'离开页面时停止声音。');}
});
window.addEventListener('pagehide',()=>finish({invalidate:true}));
reduced.addEventListener('change',()=>{
  if(!recording)stage(preview);
  else if(shownFrame){display='';showFrame(shownFrame);}
});
placeButtons();select('guided');
