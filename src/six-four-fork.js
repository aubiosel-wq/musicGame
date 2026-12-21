import {
  SIX_FOUR_CASES, SIX_FOUR_OPTIONS, createSixFourDraft, evaluateSixFour, sixFourNoteName, sixFourPlan,
} from './six-four-fork-model.js';
import { playSixFour } from './six-four-fork-audio.js';
import { createSixFourScene } from './six-four-fork-scene.js';

const el=id=>document.getElementById('sf-'+id);
const text=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const pressed=(node,on)=>node.setAttribute('aria-pressed',String(on));
const cases=new Map(SIX_FOUR_CASES.map(item=>[item.id,item]));
const routeIds=['a','b'], stationIds=['bass','upper','kind'], scopes=['center','a','b'];
const stationTitle={bass:'低音轨',upper:'上方轨',kind:'句尾台'};
const purpose={
  bass:'从前序经中央到下一站：低音留在中央的音，还是按原方向继续走一级？',
  upper:'从中央到下一站，单看形成六度与四度的上方两声：二者是否分别下行到五度与三度？',
  kind:'把四组音合在一起看：是走向属和弦再到主和弦，还是在经过低音上连接同一类和声？',
};
const traceTitles=['前序','共用 6/4','下一站','末站'];
const scopeTitle={center:'中央一组音',a:'完整 A',b:'完整 B'};
const allOptions=Object.fromEntries(stationIds.map(id=>[id,new Map(SIX_FOUR_OPTIONS[id].map(x=>[x.id,x.label]))]));
const fresh=()=>({route:'a',station:'bass',draft:createSixFourDraft(),grade:null,first:null,heard:0});
const states=new Map([...cases.keys()].map(id=>[id,fresh()]));
const current=()=>states.get(caseId);
const scenario=()=>cases.get(caseId);
const activeRoute=()=>scenario().routes.find(item=>item.id===current().route);
const intro='点试听才发声。';
const app=el('app'), evidencePanel=el('evidence'), tracePanel=el('trace');
let caseId='guide', audio=null, active=null, audioState='idle', epoch=0;
const working=()=>audioState==='starting'||audioState==='playing';
const fallback=el('fallback');
const scene=createSixFourScene(el('stage'),{
  choose(id){if(routeIds.includes(id))chooseRoute(id);else if(stationIds.includes(id))chooseStation(id);},
  onMode(available){fallback.hidden=available;},
});

for(const id of cases.keys())el(id).addEventListener('click',()=>chooseCase(id));
for(const id of routeIds)el(id).addEventListener('click',()=>chooseRoute(id));
for(const id of stationIds){
  el(id).addEventListener('click',()=>chooseStation(id));
  const select=el('choice-'+id);
  for(const [value,label] of [['','尚未记录'],...allOptions[id]]){
    const option=document.createElement('option');
    option.value=value; option.textContent=label; select.append(option);
  }
  select.addEventListener('change',()=>{
    const state=current();
    if(state.station!==id)return;
    const value=select.value;
    if(value!==''&&!allOptions[id].has(value))return;
    const row=state.draft[state.route];
    if(row[id]===value)return;
    row[id]=value;state.grade=null;
    renderDraft();renderReceipt();
  });
}
for(const scope of scopes)el('play-'+scope).addEventListener('click',()=>listen(scope));
el('stop').addEventListener('click',()=>interrupt('已停止，未记为完整试听。'));
el('assess').addEventListener('click',()=>{
  const state=current(), grade=evaluateSixFour(caseId,state.draft);
  state.grade=grade;state.first??=grade;renderReceipt();
});
el('reset').addEventListener('click',()=>{
  interrupt('清空已停止旧试听。');
  states.set(caseId,fresh());
  transport('idle',intro);
  render();
});
el('hint').addEventListener('toggle',()=>{if(caseId!=='guide'&&el('hint').open)el('hint').open=false;});
addEventListener('pagehide',()=>interrupt('已离开，试听中止。'));
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)interrupt('页面已隐藏，试听中止。');
});

function chooseCase(id){
  if(id===caseId||!cases.has(id))return;
  interrupt('换例已停止旧试听。');
  caseId=id;
  if(id!=='guide')el('hint').open=false;
  transport('idle',intro);
  render();
}
function chooseRoute(id){
  const state=current();
  if(id===state.route||!routeIds.includes(id))return;
  interrupt('切换路线已停止旧试听。');
  state.route=id;render();
}
function chooseStation(id){
  const state=current();
  if(id===state.station||!stationIds.includes(id))return;
  state.station=id;render();
}

function transport(state,message,scope=''){
  audioState=state;
  const stop=el('stop'),status=el('audio');
  Object.assign(status.dataset,{state,scope,heard:String(current().heard)});
  for(const id of scopes)pressed(el('play-'+id),scope===id&&working());
  if(!working()&&document.activeElement===stop)el('play-'+(scope||'center')).focus({preventScroll:true});
  stop.disabled=!working();
  text(status,message);
}
function detachSource(){
  const last=active;active=null;
  if(!last)return;
  last.source.removeEventListener('ended',last.finish);
  try{last.stop();}catch{/* the transport is already invalidated */}
}
function interrupt(message){
  const scope=active?.scope||el('audio').dataset.scope;
  ++epoch;
  const pending=working();
  detachSource();
  if(pending)transport('stopped',message,scope);
}
async function listen(scope){
  const id=caseId, plan=sixFourPlan(id,scope), ticket=++epoch;
  detachSource();
  transport('starting','准备试听：'+scopeTitle[scope]+'。',scope);
  try{
    const Context=globalThis.AudioContext||globalThis.webkitAudioContext;
    if(!Context)throw new Error('Audio unavailable');
    if(!audio||audio.state==='closed'){
      const ctx=new Context();
      audio=ctx;
      ctx.addEventListener('statechange',()=>{
        if(ctx===audio&&audioState==='playing'&&ctx.state!=='running')interrupt('音频时钟暂停，未记为完整试听。');
      });
    }
    const ctx=audio;
    if(ctx.state!=='running')await ctx.resume();
    if(ticket!==epoch||caseId!==id)return;
    if(ctx.state!=='running'||document.hidden)throw new Error('Inactive playback');
    const handle=playSixFour(ctx,plan,{gain:.80});
    const finish=()=>{
      if(ticket!==epoch||caseId!==id||active?.source!==handle.source)return;
      if(ctx.state!=='running'||document.hidden){interrupt('试听被中断，未记为完整试听。');return;}
      active=null;current().heard++;
      transport('ended',scopeTitle[scope]+'已自然播完；试听不计分。',scope);
    };
    active={...handle,scope,finish};
    handle.source.addEventListener('ended',finish,{once:true});
    transport('playing','正在试听：'+scopeTitle[scope]+'。',scope);
  }catch{
    if(ticket!==epoch)return;
    detachSource();
    transport('unavailable','音频不可用。仍可从乐谱的音高轨迹核对这两条路线。',scope);
  }
}

function renderEvidence(){
  const {route,station}=current(), item=scenario();
  const voices=station==='bass'?[0]:station==='upper'?[2,3]:[0,1,2,3];
  Object.assign(evidencePanel.dataset,{route,station});
  text(el('evidence-title'),stationTitle[station]+' · '+route.toUpperCase());
  text(el('evidence-note'),purpose[station]);
  const fragment=document.createDocumentFragment();
  activeRoute().chords.forEach((chord,i)=>{
    const step=document.createElement('div'), when=document.createElement('small'), names=document.createElement('strong');
    step.className='sf-step';
    const notes=voices.map(voice=>chord[voice]), ms=i*item.slotMs;
    Object.assign(step.dataset,{step:String(i),ms:String(ms),midi:notes.join(','),center:String(i===1)});
    when.textContent=traceTitles[i]+' · '+ms+' ms';
    names.textContent=notes.map(midi=>sixFourNoteName(caseId,midi)).join(' / ');
    step.append(when,names);fragment.append(step);
  });
  tracePanel.replaceChildren(fragment);
  text(el('legend'),'记录路线 '+route.toUpperCase());
  for(const stationId of stationIds){
    const select=el('choice-'+stationId);
    select.closest('label').hidden=stationId!==station;
    select.disabled=stationId!==station;
    select.value=current().draft[route][stationId];
  }
}
function renderDraft(){
  const {route,draft}=current();
  for(const id of routeIds){
    const node=el('draft-'+id), row=draft[id];
    Object.assign(node.dataset,row,{current:String(route===id)});
    const entries=stationIds.map(key=>stationTitle[key]+'：'+(allOptions[key].get(row[key])||'未填'));
    text(node,id.toUpperCase()+' · '+entries.join('；')+'。');
  }
}
function renderReceipt(){
  const {grade,first}=current(), result=el('receipt');
  Object.assign(result.dataset,{state:grade?(grade.passed?'pass':'retry'):'idle',first:first?(first.passed?'pass':'retry'):''});
  el('grades').hidden=!grade;
  for(const id of routeIds){
    const score=grade?.rows.find(row=>row.id===id), target=el('grade-'+id);
    for(const key of [...stationIds,'pass'])target.dataset[key]=score?(score[key==='pass'?'passed':key]?'1':'0'):'';
    text(target,score?id.toUpperCase()+' · 低音证据'+(score.bass?'相符':'需核对')+'，上方证据'+(score.upper?'相符':'需核对')+'，功能'+(score.kind?'相符':'需核对')+'。':'');
  }
  text(el('feedback'),!grade?'从三处证据各填一项，再核对两条路线。':
    grade.passed?'两条路线都核对通过。中央音没变，后续的声部走向决定此处的作用。':
      '并非全对。回到不相符的证据站，逐项比较中央和下一站。');
  el('first').hidden=!first;
  text(el('first'),first?'本例首次提交：'+(first.passed?'通过':'需复核')+'。随后修改不覆盖首条回执。':'');
}
function render(){
  const state=current(), item=scenario();
  Object.assign(app.dataset,{case:caseId,route:state.route,station:state.station});
  for(const id of cases.keys())pressed(el(id),id===caseId);
  for(const id of routeIds)pressed(el(id),state.route===id);
  for(const id of stationIds)pressed(el(id),state.station===id);
  text(el('case-label'),item.key+' MAJOR / '+item.slotMs+' MS PER CHORD');
  text(el('center-detail'),'两路中央都是 '+item.routes[0].chords[1].map(midi=>sixFourNoteName(caseId,midi)).join(' / ')+'。单看这里不能判功能。');
  el('hint').hidden=caseId!=='guide';
  renderEvidence(); renderDraft(); renderReceipt();
  scene.render({route:activeRoute(),station:state.station});
}
render();
