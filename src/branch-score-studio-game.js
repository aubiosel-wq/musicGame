import {ROUTES,STATES,CUES,TICK_SEC,BEAT,BAR,newPolicy,planRoute,assessRoute} from './branch-score-studio-model.js';
import {scheduleScore} from './branch-score-studio-audio.js';
import {mountBranch} from './branch-score-studio-scene.js';

const $=id=>document.getElementById(id),controls=[...document.querySelectorAll('[data-policy]')];
const status=$('bs-run'), clock=$('bs-clock'), grade=$('bs-grade'), eventList=$('bs-log');
const entered={a:null,b:null};
const clockText=document.createTextNode('');
clock.append(clockText);
let journalTrace=null,journalCount=-1,journalDone=false;
function setClock(text){if(clockText.data!==text)clockText.data=text;}
function clearJournal(){
 journalTrace=null;journalCount=-1;journalDone=false;eventList.replaceChildren();
}
let current=newPolicy(),ctx=null,active=null,raf=null,epoch=0,muting=false;
let scene=null,latest=-1;
const local=Object.freeze({
 trip:'触发警报',watch:'巡视请求',ping:'现场确认',clear:'撤回/解除',queued:'排队',
 'conflict-drop':'冲突弃置','repeat-suppressed':'重复被拦截','out-of-window':'越出路线终点，未安排',
 'stale-cue':'旧遭遇提示，未安排','invalid-cue-window':'当刻不符合短句条件','cue-muted':'短句关掉',
 'canceled-pending':'已取消尚未发声请求','cleared-before-playing':'未进入警戒，无解除声',
 'superseded-release':'新遭遇使旧解除失效','canceled-tail':'后续短句已撤销'
});
function notice(key,text){status.dataset.state=key;status.textContent=text;}
function feedback(key,text){grade.dataset.state=key;grade.textContent=text;}
function refreshReceipts(){
 $('bs-receipts').replaceChildren(...Object.entries(ROUTES).map(([id,r])=>{
  const cell=document.createElement('div'),label=document.createElement('b'),copy=document.createElement('span');
  cell.className='bs-receipt';cell.dataset.receipt=id;label.textContent=r.title+' · ';
  copy.textContent=entered[id]?'已完成当前规则的实走：'+r.hint:'尚未完成。'+r.hint;
  cell.append(label,copy);
  if(entered[id]){
   const inspect=document.createElement('button');
   inspect.type='button';inspect.dataset.inspected=id;inspect.textContent='复查事件';
   inspect.disabled=Boolean(active)||muting;
   inspect.addEventListener('click',()=>{
    if(active||muting||!entered[id])return;
    notice('complete','正在复查 '+r.title+' 的已完成事件。');
    view(entered[id],entered[id].end,true);
   });
   cell.append(inspect);
  }
  return cell;
 }));
 $('bs-check').disabled=!entered.a||!entered.b||Boolean(active)||muting;
}
function fields(){
 $('bs-fields').disabled=Boolean(active)||muting;
 for(const b of document.querySelectorAll('[data-walk]')){
  b.setAttribute('aria-pressed',String(active?.trace.id===b.dataset.walk));
 }
 refreshReceipts();
}
function view(trace,t,done=false){
 const {state}=trace.transitions.filter(m=>m.t<=t).at(-1);
 const bar=1+Math.floor(t/BAR), beat=1+Math.floor(t% BAR/BEAT);
 scene?.render({id:trace.id,t,state,done,policy:current});
 // The accessible label changes at a beat head, not at each animation tick.
 // The transport and 3D scene above still use the exact AudioContext-derived tick.
 const head=t-t%BEAT;
 setClock(done?'路线 '+trace.id.toUpperCase()+' 完成 · 终点刻 '+trace.end+' 不发声':
  '第 '+bar+' 小节 · 第 '+beat+' 拍 · 拍头刻 '+Math.max(0,head)+' / '+STATES[state].name);
 const events=trace.log.filter(e=>e.t<=t && (e.kind==='world'||(e.kind!=='queued'&&local[e.kind])));
 const cues=trace.notes.filter(e=>e.t<=t&&e.lane==='cue');
 const count=events.length+cues.length;
 if(journalTrace===trace&&journalCount===count&&journalDone===done)return;
 journalTrace=trace;journalCount=count;journalDone=done;
 const ordered=[...events.map(e=>[e.t,(local[e.kind==='world'?e.type:e.kind]||e.kind)+(e.id?' / '+e.id:'')]),
  ...cues.map(e=>[e.t,'短句音符 · MIDI '+e.pitch+' / '+e.id])].sort((a,b)=>a[0]-b[0]);
 const rows=(done?ordered:ordered.slice(-8)).map(([t,s])=>{const li=document.createElement('li');li.textContent='刻 '+t+' · '+s;return li;});
 eventList.replaceChildren(...rows);
 eventList.scrollTop=done?0:eventList.scrollHeight;
}
function stop(reason='试听已停止；未完成的部分不入验收。',complete=false){
 epoch++;muting=false;
 if(raf!==null){cancelAnimationFrame(raf);raf=null;}
 const prev=active;active=null;
 if(prev){
  prev.player.stop();
  if(complete){entered[prev.trace.id]=prev.trace;view(prev.trace,prev.trace.end,true);}
 }
 if(!complete)setClock('等待下一次进场。');
 notice(complete?'complete':'idle',reason);fields();
}
function tick(id){
 if(epoch!==id||document.hidden||!active)return;
 const a=active,now=ctx.currentTime;
 if(now>=a.player.endAt){stop(ROUTES[a.trace.id].title+' 已走完。',true);return;}
 const t=Math.max(0,Math.floor((now-a.player.anchor)/TICK_SEC));
 if(t!==latest){latest=t;view(a.trace,t);}
 raf=requestAnimationFrame(()=>tick(id));
}
async function walk(id){
 const route=ROUTES[id];if(!route||document.hidden)return;
 stop();
 entered[id]=null;feedback('ready','');clearJournal();
 const token=epoch;muting=true;fields();notice('loading','正在启用本地合成声音。');
 try{
  const C=window.AudioContext||window.webkitAudioContext;
  if(!C)throw Error('no Web Audio');
  ctx??=new C();
  await ctx.resume();
  if(token!==epoch||document.hidden)return;
  if(ctx.state!=='running')throw Error('Audio context not running');
  const trace=planRoute(route,current), player=scheduleScore(ctx,trace);
  active={trace,player};muting=false;latest=-1;fields();
  notice('playing',route.title+' 行进中。可停止或转入另一条路线。');tick(token);
 }catch{
  if(token===epoch){stop('暂不能播放。规则仍可编辑，但未生成任何通过记录。');}
 }
}
function reset(){
 stop('规则已修改。请重新走过两条路线。');
 entered.a=entered.b=null;clearJournal();feedback('ready','');refreshReceipts();
 scene?.render({id:null,t:0,state:'calm',done:false,policy:current});
}
function onScene(id){
 if(Object.hasOwn(ROUTES,id)){walk(id);return;}
 if(active||muting||!['priority','repeat'].includes(id))return;
 const next=id==='priority'?(current.priority==='safety'?'latest':'safety'):(current.repeat==='once'?'each':'once');
 current={...current,[id]:next};$('bs-'+id).value=next;reset();
}
scene=mountBranch($('bs-scene'),onScene);
if(!scene)$('bs-fallback').hidden=false;
scene?.render({id:null,t:0,state:'calm',done:false,policy:current});
const cue=$('bs-cue');
for(const [id,c] of Object.entries(CUES)){
 const o=document.createElement('option');o.value=id;o.textContent=c.name;cue.append(o);
}
for(const x of controls){
 x.value=current[x.dataset.policy];x.addEventListener('change',()=>{current={...current,[x.dataset.policy]:x.value};reset();});
}
$('bs-policy').addEventListener('submit',e=>e.preventDefault());
for(const b of document.querySelectorAll('[data-walk]'))b.addEventListener('click',()=>walk(b.dataset.walk));
$('bs-stop').addEventListener('click',()=>stop());
$('bs-check').addEventListener('click',()=>{
 if(active||muting||!entered.a||!entered.b)return;
 const pair=Object.entries(entered).map(([id,trace])=>({id,...assessRoute(trace)}));
 const bad=pair.flatMap(t=>t.checks.filter(x=>!x.pass).map(x=>t.id.toUpperCase()+' / '+x.label));
 feedback(bad.length?'retry':'pass',bad.length
  ?'尚未满足：'+bad.join('、')+'。用两条路线的事件记录回查，不要只听轨尾。'
  :'通过：两次实走都保持拍位、分歧优先级和短句边界。');
});
function leave(){
 stop('离开时已停止音频。');
 if(ctx&&ctx.state!=='closed')void ctx.suspend().catch(()=>{});
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
window.addEventListener('pagehide',leave);
refreshReceipts();
