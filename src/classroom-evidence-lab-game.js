import {getStudy,emptyDraft,update,revealWorked,grade,auditionPlan} from './classroom-evidence-lab-model.js';
import {scheduleClassroomEvidence} from './classroom-evidence-lab-audio.js';
import {drawClassroomEvidenceLab,hitClassroomEvidenceLab} from './classroom-evidence-lab-scene.js';

const q=id=>document.getElementById('cel-'+id), canvas=q('canvas');
const fixed=matchMedia('(forced-colors: active)');
const studies=[...document.querySelectorAll('[data-cel-study]')],views=[...document.querySelectorAll('[data-cel-view]')];
const stations={observe:'观察台',coach:'练习台',check:'复测台'};
const ways={observe:['coach'],coach:['observe','check'],check:['coach']};
const marks={attack:'起音',sustain:'延续',silence:'休止'};
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch=m=>names[m%12]+(Math.floor(m/12)-1);
const cell=t=>t===null?'未选':'第 '+(t+1)+' 格';
const p=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const t=(id,text)=>{const n=q(id);if(n.textContent!==text)n.textContent=text;};
const workedSeen=new Set();
const scopeText={diagnostic:'原题写谱',observed:'虚构作答',exercise:'所选练习短谱'};
let study,draft,station,next,evidenceTick,exercise,beatTick,response,worked,viewpoint,cursor,projection,ctx,handle,pending=false,serial=0;
const writtenExercise=()=>study.exercises.find(e=>e.id===draft.exercise);
const selectedExercise=()=>study.exercises.find(e=>e.id===exercise);
const allowed=()=>ways[station].filter(s=>s==='observe'||s==='coach'&&station==='check'||s==='coach'&&draft.evidence!==null||s==='check'&&draft.evidence!==null&&draft.exercise!==null);
function fill(id,items,label,v){
 const d=q(id),rows=[['',label],...items.map(([key,label])=>[String(key),label])];
 if(d.options.length!==rows.length||rows.some(([k,label],i)=>d.options[i]?.value!==k||d.options[i]?.text!==label))d.replaceChildren(...rows.map(([k,label])=>new Option(label,k)));
 d.value=v===null||v===undefined?'':String(v);
}
function draftText(){
 const d=q('draft'),count=draft.responses.filter(v=>v!==null).length;
 Object.assign(d.dataset,{evidence:draft.evidence??'',exercise:draft.exercise??'',answered:String(count),assisted:String(draft.assisted)});
 d.replaceChildren(p('p','已引用：'+cell(draft.evidence)+'。已写练习：'+(writtenExercise()?.label??'未写')+'。新题已填 '+count+' / '+study.ticks+' 格。'),
 p('p',draft.assisted?'本页已看过此新题示范，修订仍属于示范后练习。':'尚未查看此新题的示范。'));
}
function describe(notes){
 const list=p('ul','');
 for(const n of notes)list.append(p('li',pitch(n.midi)+'：第 '+(n.atTick+1)+' 格起音，持续 '+(n.endTick-n.atTick)+' 格。'));
 return list;
}
function materials(){
 const diag=q('diagnostic'), answer=p('ol','');
 for(const mark of study.observed)answer.append(p('li',marks[mark]));
 diag.replaceChildren(p('p','原题音符（没有音符覆盖的格子为空）：'),describe(study.diagnostic),
 p('p','虚构的书面作答（从第 1 格开始）：'),answer,
 p('p','虚构记录总览：'+study.coarse.matched+' / '+study.coarse.total+' 格与原题一致。这不是你的成绩，也不标出错误格。'));
 const selected=selectedExercise(),pre=q('exercise-preview');
 pre.replaceChildren(selected?p('p',selected.label):p('p','先选择练习短谱。'));
 if(selected)pre.append(describe(selected.notes));
 const fresh=q('fresh'),items=p('ol','');
 for(const r of draft.responses)items.append(p('li',marks[r]??'未填写'));
 fresh.replaceChildren(p('p','新题音符：'),describe(study.fresh),p('p','自己写下的 8 格：'),items);
 const out=q('worked');
 out.hidden=!worked;q('reveal').setAttribute('aria-expanded',String(Boolean(worked)));
 if(worked){const l=p('ol','');for(const v of worked)l.append(p('li',marks[v]));out.replaceChildren(p('p','示范，不计作独立填写；你的格子未被改变。'),l);}
 else out.replaceChildren();
}
function enable(){
 q('go').disabled=!allowed().includes(next);
 q('write-evidence').disabled=station!=='observe'||evidenceTick===null||evidenceTick===draft.evidence;
 q('write-exercise').disabled=station!=='coach'||!selectedExercise()||draft.exercise===exercise;
 q('write-response').disabled=station!=='check'||beatTick===null||draft.responses[beatTick]===response;
 q('reveal').disabled=station!=='check'||Boolean(worked);
 q('check').disabled=station!=='check';
 const playing=pending||Boolean(handle);
 q('play-printed').disabled=station!=='observe'||playing;
 q('play-observed').disabled=station!=='observe'||playing;
 q('play-exercise').disabled=station!=='coach'||!selectedExercise()||playing;
 q('stop').disabled=!playing;
}
function paint(){
 const focus=document.activeElement===canvas;
 projection=null;
 if(!fixed.matches){
  canvas.hidden=false;
  try{projection=drawClassroomEvidenceLab(canvas,study,{station,destination:next,viewpoint,
    evidenceTick,beatTick,exercise,draft,focus:focus?cursor:null,allowedStations:allowed()});}catch{}
  if(projection?.available&&Array.isArray(projection.targets)){
   q('fallback').hidden=true;
   if(q('stage-keys'))q('stage-keys').hidden=false;
   return;
  }
 }
 canvas.hidden=true;q('fallback').hidden=false;
 if(q('stage-keys'))q('stage-keys').hidden=true;
 if(focus)q('station').focus({preventScroll:true});
}
function refresh(){
 for(const id of Object.keys(stations))q(id+'-panel').hidden=station!==id;
 if(!allowed().includes(next))next=null;
 const ticks=Array.from({length:study.ticks},(_,i)=>[i,cell(i)]);
 fill('station',allowed().map(id=>[id,stations[id]]),'选择下一站，再确认到达',next);
 fill('evidence',ticks,'选一格作为证据',evidenceTick);
 fill('exercise',study.exercises.map(x=>[x.id,x.label]),'先选择练习',exercise);
 fill('beat',ticks,'选择新题格位',beatTick);
 fill('response',Object.entries(marks),'不填写／清空此格',response);
 t('arrival','当前位置：'+stations[station]);
 materials();draftText();enable();paint();
}
function audioState(state,copy){q('audio-status').dataset.state=state;t('audio-status',copy);}
function resetResult(){const n=q('result');n.hidden=true;delete n.dataset.pass;n.replaceChildren();}
function stop(copy='已停止试听。'){
 const was=Boolean(handle||pending);serial++;pending=false;const old=handle;handle=null;old?.stop();
 if(was)audioState('stopped',copy);
 return was;
}
function load(id){
 const s=getStudy(id);if(!s)return;
 stop();study=s;draft=emptyDraft(id);
 if(workedSeen.has(id))draft=revealWorked(id,draft).draft;
 station='observe';next=evidenceTick=exercise=beatTick=response=worked=cursor=null;viewpoint='walk';
 for(const n of studies)n.setAttribute('aria-pressed',String(n.dataset.celStudy===id));
 for(const n of views)n.setAttribute('aria-pressed',String(n.dataset.celView===viewpoint));
 t('brief',s.title+'。核对虚构记录中的一个差异片段，写下一项后续练习，再独立填写同目标的新题。');
 resetResult();audioState('idle','本次还没有播放。');refresh();t('status','比较原题和虚构记录。');
}
function select(kind,value){
 if(kind==='station'&&allowed().includes(value)){next=value;cursor={kind,value};q('station').value=value;t('status','仅预选 '+stations[value]+'，尚未到达。');}
 else if(kind==='tick'&&Number.isInteger(value)&&value>=0&&value<study.ticks&&station!=='coach'){
  cursor={kind,value};
  if(station==='observe'){evidenceTick=value;q('evidence').value=String(value);t('status','预选 '+cell(value)+'，尚未引用。');}
  else{beatTick=value;response=draft.responses[value];q('beat').value=String(value);q('response').value=response??'';t('status','预选 '+cell(value)+'，尚未改答案。');}
 }else return;
 enable();paint();
}
function write(action,copy){
 const changed=update(study.id,draft,action);
 if(!changed||changed===draft)return;
 draft=changed;resetResult();refresh();t('status',copy);
}
q('station').addEventListener('change',()=>{const v=q('station').value;if(v)select('station',v);else{next=null;enable();paint();}});
q('go').addEventListener('click',()=>{
 if(!allowed().includes(next))return;
 stop('离开工作台，试听已停止。');station=next;next=cursor=null;
 refresh();q('arrival').focus();t('status','已到达 '+stations[station]+'。');
});
q('evidence').addEventListener('change',()=>{const v=q('evidence').value;if(v!=='')select('tick',Number(v));else{evidenceTick=null;enable();paint();}});
q('write-evidence').addEventListener('click',()=>{
 if(station==='observe'&&evidenceTick!==null)write({type:'evidence',value:evidenceTick},'引用已写下，不是成绩。');
});
q('exercise').addEventListener('change',()=>{stop('换练习后停止旧试听。');exercise=q('exercise').value||null;refresh();});
q('write-exercise').addEventListener('click',()=>{
 if(station==='coach'&&selectedExercise())write({type:'exercise',value:exercise},'练习选择已写下；请在新题台自行填写。');
});
q('beat').addEventListener('change',()=>{
 const v=q('beat').value;
 if(v!=='')select('tick',Number(v));else{beatTick=null;response=null;refresh();}
});
q('response').addEventListener('change',()=>{response=q('response').value||null;enable();});
q('write-response').addEventListener('click',()=>{
 if(station==='check'&&beatTick!==null)write({type:'response',tick:beatTick,value:response},'第 '+(beatTick+1)+' 格已'+(response?'填写。':'清空。'));
});
q('reveal').addEventListener('click',()=>{
 if(station!=='check'||worked)return;
 const shown=revealWorked(study.id,draft);workedSeen.add(study.id);draft=shown.draft;worked=shown.answers;
 resetResult();refresh();q('worked').focus();t('status','已打开示范；没有替你填写，新题结果将标记为看过示范。');
});
q('check').addEventListener('click',()=>{
 if(station!=='check')return;
 const g=grade(study.id,draft),n=q('result');
 const head=g.passed?'通过本次书面核对（未看本页示范）。':g.complete?'还需复核下列条件。':'请先写证据、练习并填完新题。';
 const rows=[p('p',head)];
 for(const [key,label] of Object.entries({evidence:'引用了真实差异',exercise:'练习包含所需对照',freshExact:'新题的八格填写',independent:'未看本页此题示范'})){
  const line=p('p',label+'：'+(g[key]?'符合':'未达成'));Object.assign(line.dataset,{criterion:key,ok:String(g[key])});rows.push(line);
 }
 rows.push(p('p','这是虚构案例的书面核对，并非真人学生或教师能力评价。'));
 n.replaceChildren(...rows);n.hidden=false;n.dataset.pass=String(g.passed);n.focus();
});
async function play(scope){
 if(pending||handle||scope==='exercise'&&station!=='coach'||scope!=='exercise'&&station!=='observe')return;
 const plan=auditionPlan(study.id,scope,selectedExercise()?.id),A=globalThis.AudioContext??globalThis.webkitAudioContext;
 if(!A||!plan){audioState('unavailable','暂不能试听，可继续阅读短谱。');return;}
 const token=++serial;pending=true;audioState('pending','正在准备试听。');enable();
 try{
  if(!ctx||ctx.state==='closed'){
   ctx=new A({latencyHint:'interactive'});const instance=ctx;
   instance.addEventListener?.('statechange',()=>{if(ctx===instance&&handle&&instance.state!=='running'){stop('声音设备中断，未继续播放。');enable();}});
  }
  if(ctx.state!=='running')await ctx.resume();
  if(serial!==token)return;
  if(ctx.state!=='running')throw Error('unavailable');
  pending=false;handle=scheduleClassroomEvidence(ctx,plan,{onEnd:r=>{
   if(r!=='ended'||serial!==token)return;
   handle=null;audioState('complete',scopeText[scope]+'已播完。不计为评分。');enable();
  }});
  if(!handle)throw Error('invalid plan');
  audioState('playing','正在播放'+scopeText[scope]+'。');enable();
 }catch{if(serial===token){stop();audioState('unavailable','未能播放，可继续阅读短谱。');enable();}}
}
q('play-printed').addEventListener('click',()=>play('diagnostic'));
q('play-observed').addEventListener('click',()=>play('observed'));
q('play-exercise').addEventListener('click',()=>play('exercise'));
q('stop').addEventListener('click',()=>{stop();enable();});
q('reset').addEventListener('click',()=>load(study.id));
canvas.addEventListener('click',e=>{
 if(!e.isTrusted||e.button!==0||!projection)return;
 const r=canvas.getBoundingClientRect(),hit=hitClassroomEvidenceLab(projection,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
 if(hit)select(hit.kind,hit.value);
});
canvas.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowLeft','ArrowRight'].includes(e.key))return;
 const items=projection?.targets.filter(x=>x.kind==='station'?allowed().includes(x.value):x.kind==='tick'&&station!=='coach')??[];
 if(!items.length)return;
 const i=items.findIndex(x=>x.kind===cursor?.kind&&x.value===cursor?.value),delta=e.key==='ArrowRight'?1:-1;
 const pick=items[i<0?(delta>0?0:items.length-1):(i+items.length+delta)%items.length];
 e.preventDefault();select(pick.kind,pick.value);
});
for(const x of [canvas]){x.addEventListener('focus',paint);x.addEventListener('blur',paint);}
for(const n of studies)n.addEventListener('click',()=>{if(n.dataset.celStudy!==study.id)load(n.dataset.celStudy);});
for(const n of views)n.addEventListener('click',()=>{viewpoint=n.dataset.celView;for(const v of views)v.setAttribute('aria-pressed',String(v===n));paint();});
fixed.addEventListener?.('change',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
else window.addEventListener('resize',paint);
function quit(){if(stop('页面不在前台，试听已停止。'))enable();}
document.addEventListener('visibilitychange',()=>{if(document.hidden)quit();});
window.addEventListener('pagehide',quit);
window.addEventListener('pageshow',e=>{if(e.persisted)load('guide');});
load('guide');
