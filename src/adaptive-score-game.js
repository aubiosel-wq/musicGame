import { BRIEFS, LAYERS, STATES, ZONES, MODE_LABELS, emptyPolicy, evaluateTravel } from './adaptive-score-model.js';
import { mountJourney } from './adaptive-score-scene.js';
import { launchJourney } from './adaptive-score-audio.js';

const $=(id)=>document.getElementById('as-'+id);
const el={
  clock:$('clock'),sounding:$('sounding'),zones:$('zones'),brief:$('brief'),task:$('task'),guidance:$('guidance'),
  policy:$('policy'),matrix:$('matrix'),fade:$('fade'),mode:$('mode'),start:$('start'),mute:$('mute'),
  submit:$('submit'),reset:$('reset'),status:$('status'),log:$('log'),feedback:$('feedback'),
  result:$('result'),checks:$('checks'),
};
const tabs=Array.from(document.querySelectorAll('[data-case]'));
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let mode='guided',brief=BRIEFS[mode],policy=emptyPolicy(),recording=null,result=null,unlocked=false;
let audio,epoch=0,display='';
let waiting=false,preview=ZONES.find(({state})=>state===brief.initial).id;
const scene=mountJourney(document.querySelector('.as-canvas'),visit);
const status=(message)=>{el.status.textContent=message;};
try{el.mute.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* session only */}

function clearFeedback(){el.feedback.hidden=true;el.checks.replaceChildren();}
function setControls(running){
  el.policy.disabled=running;el.mode.disabled=running;el.start.disabled=waiting;
  el.start.textContent=waiting?'正在开启声音…':running?'停止音乐旅程':'启动音乐旅程';
}
function placeButtons(){
  for(const zone of ZONES){
    const b=document.createElement('button');
    b.type='button';b.className='as-button';b.dataset.zone=zone.id;b.style.setProperty('--zone',zone.color);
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
function stage(zone,queued=null,beatDown=false){
  scene.render({zone,queued,beatDown,reduced:reduced.matches});
  for(const b of el.zones.querySelectorAll('button')){
    b.setAttribute('aria-pressed',String(b.dataset.zone===zone));b.dataset.queued=String(b.dataset.zone===queued);
  }
}
function showLog(log){
  el.log.textContent=log.length?log.map(({state,bar,section})=>'第 '+(bar+1)+' 小节 · '+STATES[state]+' / '+section).join(' → '):
    '还没有听到转场。选择另一种状态并等待边界。';
}
function showFrame({last,queued,progress,log,zone}){
  const down=Boolean(last&&progress<.15);
  const renderKey=[last?.bar,zone,queued,down,log.length].join(':');
  if(renderKey===display)return;
  display=renderKey;stage(zone,queued,down);
  const current=last?'第 '+(last.bar+1)+' 小节 · '+STATES[last.state]+' / '+last.config.section:'准备起拍';
  el.clock.textContent=current+(queued?' · 等待交接':'');
  el.sounding.textContent=last?'当前发声层：'+
    (LAYERS.filter(({id})=>last.config.layers[id]).map(({title})=>title).join(' · ')||'无'):
    '当前发声层：等候起拍。';
  showLog(log);
  el.submit.disabled=el.mode.value!=='full'||!log.length;
}
function finish(){
  epoch++;waiting=false;
  if(recording){result=recording.stop();recording=null;}
  setControls(false);
  el.clock.textContent='已停止';el.sounding.textContent='当前发声层：尚未播放。';
  const last=result?.log.at(-1);
  stage(last?.zone??preview);
  if(result)showLog(result.log);
  el.submit.disabled=!result||result.mode!=='full'||!result.log.length;
}
function changeSetup(){
  result=null;el.submit.disabled=true;el.log.textContent='未开始。';
  clearFeedback();status('设置已更新。启动旅程试听。');
}
function select(name){
  if(!Object.hasOwn(BRIEFS,name)||(name==='transfer'&&!unlocked))return;
  finish();mode=name;brief=BRIEFS[name];policy=emptyPolicy();result=null;display='';
  preview=ZONES.find(({state})=>state===brief.initial).id;
  el.mode.value='full';el.clock.textContent='待出发';el.log.textContent='未开始。';
  el.submit.disabled=true;el.brief.textContent=brief.name;el.task.textContent=brief.body;
  el.guidance.hidden=name==='transfer';clearFeedback();setupEditor();stage(preview);
  for(const tab of tabs)tab.setAttribute('aria-pressed',String(tab.dataset.case===name));
  status('准备就绪。编排后启动音乐旅程。');
}
async function start(){
  if(recording){finish();status('旅程已停止。可检验结果或重来。');return;}
  if(waiting)return;
  if(el.mute.checked){status('本地点已静音，请先取消静音。');return;}
  const version=++epoch;waiting=true;result=null;display='';
  clearFeedback();el.submit.disabled=true;setControls(true);
  try{
    const Audio=window.AudioContext||window.webkitAudioContext;
    if(!Audio)throw new Error('Audio unavailable');
    audio??=new Audio({latencyHint:'interactive'});
    if(audio.state!=='running')await audio.resume();
    if(version!==epoch||document.hidden||el.mute.checked)return;
    if(audio.state!=='running')throw new Error('Audio not running');
    waiting=false;
    status('已启动：'+MODE_LABELS[el.mode.value]+'。选择目的地，聆听下一次交接。');
    recording=launchJourney(audio,brief,policy,el.mode.value,{
      onFrame:showFrame,onEnd:(trace,reason)=>{result=trace;recording=null;finish();
        status(reason==='late'?'浏览器错过小节调度，已停止而未抢拍。请重试。':'本段试听到达时限。');},
    });
    setControls(true);
  }catch{
    if(version===epoch){finish();status('无法启动浏览器音频。仍可编辑编排。');}
  }
}
function visit(id){
  const zone=ZONES.find((x)=>x.id===id);
  if(!zone)return;
  if(!recording){preview=id;stage(id);status('已预览 '+zone.title+'。音乐启动前不会记录转场。');return;}
  const action=recording.visit(id);
  if(action?.kind==='queued')status((action.replacing?'已替换待接请求。':'已排队。')+
    zone.title+' 将在第 '+(action.bar+1)+' 小节提交。');
  else if(action?.kind==='same')status(zone.title+' 与当前音乐同状态，无需换段。');
}
function grade(){
  finish();
  if(!result)return;
  const assessed=evaluateTravel(result.brief,result.policy,result.log,result.anchor,result.mode);
  el.feedback.hidden=false;
  el.result.textContent=assessed.passed?'通过 · 状态交接一致':'继续调整 · 任务条件尚未满足';
  el.checks.replaceChildren(...assessed.checks.map(({pass,label,detail})=>{
    const item=document.createElement('li');item.dataset.pass=String(pass);
    item.textContent=(pass?'通过：':'待调整：')+label+(!pass&&detail?'。'+detail:'');return item;
  }));
  if(assessed.passed&&mode==='guided'&&!unlocked){
    unlocked=true;tabs.find((b)=>b.dataset.case==='transfer').disabled=false;status('山道折返通过，夜行逆序已解锁。');
  }else status(assessed.passed?'本轮任务通过。':'旅程评价已更新。');
  el.result.focus();
}
el.start.addEventListener('click',start);
el.submit.addEventListener('click',grade);
el.reset.addEventListener('click',()=>select(mode));
el.mode.addEventListener('change',changeSetup);
el.mute.addEventListener('change',()=>{if(el.mute.checked)finish();status(el.mute.checked?'已静音。':'已取消静音。');});
el.fade.addEventListener('change',()=>{policy.fade=Number(el.fade.value);changeSetup();});
el.matrix.addEventListener('change',(event)=>{
  const target=event.target;
  if(target.dataset.section)policy[target.dataset.section].section=target.value;
  else if(target.dataset.state&&target.dataset.layer)policy[target.dataset.state].layers[target.dataset.layer]=target.checked;
  changeSetup();
});
for(const tab of tabs)tab.addEventListener('click',()=>select(tab.dataset.case));
document.addEventListener('visibilitychange',()=>{if(document.hidden){finish();status('离开页面时停止声音。');}});
window.addEventListener('pagehide',finish);
reduced.addEventListener('change',()=>{if(!recording)stage(preview);});
placeButtons();select('guided');
