import {getStudy,emptyDraft,startingDraft,update,grade,auditionPlan} from './phase-walk-studio-model.js';
import {createPhaseWalkTransport} from './phase-walk-studio-audio.js';
import {projectPhaseWalkStudio,hitPhaseWalkStudio,drawPhaseWalkStudio} from './phase-walk-studio-scene.js';
const $=id=>document.getElementById('pws-'+id),tell=(id,s)=>{const n=$(id);if(n&&n.textContent!==s)n.textContent=s;};
const canvas=$('canvas'),point=$('checkpoint'),lead=$('lead'),finishPick=$('finish'),visual=$('visual-only');
const modes=[...document.querySelectorAll('[data-study]')],reduce=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
let ctx;try{ctx=canvas.getContext('2d');}catch{/* native controls remain */}
try{visual.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* optional preference */}
let id='guide',study,draft,selectedCheckpoint=0,selectedLead=null,selectedFinish=null;
let projection,version=0,epoch=0,active=null,evidence=null,frame=0;
let baseline=null,checkedVersion=null;
const audio=createPhaseWalkTransport(()=>{if(active){stop();tell('status','声音中断，未完成的呈现不计。');}});
const pitches=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const cellLabel=n=>n===null?'休':pitches[n%12]+(Math.floor(n/12)-1);
const unit=n=>n===null?'未写':n===0?'0（对齐）':(n>0?'提前 ':'推后 ')+Math.abs(n)+' 个四分之一细分';
const selectOptions=(node,entries,selected=null)=>{
 node.replaceChildren(...entries.map(([v,t])=>new Option(t,v===null?'':String(v))));node.value=selected===null?'':String(selected);
};
function paint(){
 if(!ctx||canvas.hidden||!study)return;
 const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
 if(w<2||h<2)return;
 const ratio=Math.min(Math.max(devicePixelRatio||1,1),1.5,1280/w);
 const bw=Math.round(w*ratio),bh=Math.round(h*ratio);
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
 ctx.setTransform(ratio,0,0,ratio,0,0);
 const view={selectedCheckpoint,draft,baselineDraft:baseline,play:active?.picture??null,reducedMotion:reduce.matches};
 projection=projectPhaseWalkStudio(w,h,study,view);drawPhaseWalkStudio(ctx,projection,study,view);
}
function proof(){
 if(!draft)return;
 const valid=evidence?.version===version&&evidence.visual===visual.checked;
 $('check').disabled=Boolean(active)||!grade(id,draft)?.complete||!valid;
 $('stop').disabled=!active;
 tell('play-proof',valid?(visual.checked?'当前两轨已按时呈现，未记试听。':'当前两轨已完整播放。'):'核对前须完整呈现当前两轨；只听单轨不会代替对照。');
}
function stop(){
 epoch++;cancelAnimationFrame(frame);active=null;audio.stop();tell('playhead','两轨时间尺待命。');proof();if(draft)drawComparison();paint();
}
function invalidate(){
 stop();version++;evidence=null;const r=$('result');r.hidden=true;r.replaceChildren();
 delete r.dataset.passed;delete r.dataset.modality;checkedVersion=null;proof();drawComparison();
}
function drawComparison(){
 const pin=$('baseline-pin'),release=$('baseline-release');
 const same=baseline&&baseline.finish===draft.finish&&baseline.phases.every((v,i)=>v===draft.phases[i]);
 pin.disabled=checkedVersion!==version||Boolean(same)||Boolean(active);
 release.disabled=!baseline;
 $('compare').hidden=!baseline;
 tell('baseline-status',baseline?'已留下本案核对稿。当前写法'+(checkedVersion===version?'已核对。':'尚未核对。'):'尚未保留一份核对稿。');
 const rows=$('compare-rows');
 if(!baseline){if(rows.firstChild)rows.replaceChildren();return;}
 const kept=auditionPlan(id,baseline,'moving')?.checkpoints??[];
 const current=auditionPlan(id,draft,'moving')?.checkpoints??[];
 const times=n=>Number.isFinite(n)?n+' 毫秒':'无可比较时点';
 const list=document.createElement('ol');
 for(let i=0;i<study.modulationCycles;i++){
  const a=kept[i]?.movingBoundaryMs,b=current[i]?.movingBoundaryMs;
  const delta=Number.isFinite(a)&&Number.isFinite(b)?b-a:null;
  const li=document.createElement('li');li.dataset.checkpoint=String(i);
  li.dataset.baselineLead=String(baseline.phases[i]);
  if(draft.phases[i]!==null)li.dataset.currentLead=String(draft.phases[i]);
  if(Number.isFinite(a))li.dataset.baselineMs=String(a);
  if(Number.isFinite(b))li.dataset.currentMs=String(b);
  if(delta!==null)li.dataset.deltaMs=String(delta);
  const suffix=delta===null?'不可比较':delta===0?'不变':(delta<0?'提前 ':'推后 ')+Math.abs(delta)+' 毫秒';
  li.textContent='第 '+(i+1)+' 个交界'+(i===study.modulationCycles-1?'（着陆）':'')+'：保留 '+times(a)+'，当前 '+(draft.phases[i]===null?'未写':times(b))+'；'+suffix+'。';
  list.append(li);
 }
 rows.replaceChildren(list);
}
function snapBaseline(){
 if($('baseline-pin').disabled||checkedVersion!==version||active)return;
 const owned=document.activeElement===$('baseline-pin');
 baseline=Object.freeze({phases:Object.freeze([...draft.phases]),finish:draft.finish});
 drawComparison();paint();
 if(owned)$('baseline-title').focus({preventScroll:true});
}
function releaseBaseline(){
 if(!baseline)return;
 const owned=document.activeElement===$('baseline-release');
 baseline=null;drawComparison();paint();
 if(owned)$('baseline-title').focus({preventScroll:true});
}
function drawDraft(){
 const list=document.createElement('ol');
 for(const [i,n] of draft.phases.entries()){
  const li=document.createElement('li');li.dataset.checkpoint=String(i);
  if(n!==null)li.dataset.lead=String(n);
  li.textContent='第 '+(i+1)+' 个交界：'+unit(n);list.append(li);
 }
 const s=document.createElement('p');s.textContent='着陆后：'+(study.finishes.find(o=>o.id===draft.finish)?.label??'未写');
 $('draft').replaceChildren(list,s);
}
function sync(){
 point.value=String(selectedCheckpoint);lead.value=selectedLead===null?'':String(selectedLead);
 finishPick.value=selectedFinish===null?'':selectedFinish;
 $('commit').disabled=selectedLead===null||draft.phases[selectedCheckpoint]===selectedLead;
 $('clear').disabled=draft.phases[selectedCheckpoint]===null;
 $('commit-finish').disabled=selectedFinish===null||selectedFinish===draft.finish;
 paint();
}
function choose(next){
 if(!['guide','transfer'].includes(next))return;
 id=next;study=getStudy(next);draft=next==='guide'?startingDraft(next):emptyDraft(next);baseline=null;
 selectedCheckpoint=0;selectedLead=null;selectedFinish=null;
 for(const m of modes)m.setAttribute('aria-pressed',String(m.dataset.study===id));
 selectOptions(point,Array.from({length:study.modulationCycles},(_,i)=>[i,'第 '+(i+1)+' 个交界']),0);
 selectOptions(lead,[[null,'未预选'],...study.phaseOptions.map(n=>[n,unit(n)])]);
 selectOptions(finishPick,[[null,'未预选'],...study.finishes.map(x=>[x.id,x.label])]);
 tell('summary',study.title+'。'+study.brief+' 每个细分 '+study.stepMs+' 毫秒；提前为正、推后为负，两轨从同一起点出发。固定音型：'+study.cell.map(cellLabel).join('、')+'。'+
  (next==='guide'?'引导预置了尚未移相的底稿，改写后才是自己的安排。':''));
 invalidate();drawDraft();sync();tell('status','先定位交界及相位，再主动写入；未播放。');
}
function pick(value){
 if(!Number.isInteger(value)||value<0||value>=study.modulationCycles)return;
 selectedCheckpoint=value;selectedLead=draft.phases[value];sync();
 tell('status','已定位第 '+(selectedCheckpoint+1)+' 个交界。预选不等于写入。');
}
function author(action){
 const changed=update(id,draft,action);
 if(!changed||changed===draft)return;
 draft=changed;invalidate();drawDraft();sync();
 tell('status',action.type==='finish'?'已写入着陆后状态；未自动播放。':
  action.value===null?'已清除这个交界，未写的时间段不再补响。':'已写入当前交界；未自动播放。');
}
function describeCycle(label,at,rows){
 const current=rows.find(r=>Number.isFinite(r.startMs)&&Number.isFinite(r.endMs)&&at>=r.startMs&&at<r.endMs);
 if(!current)return label+'：此时无可呈现段。';
 return label+'：第 '+(current.index+1)+' 遍'+(current.voice==='moving'?
  '，本遍起点'+unit(current.startLeadMs===null?null:Math.round(current.startLeadMs/study.leadUnitMs)):'，原时间不变')+'。';
}
function advance(run){
 if(active!==run)return;
 const at=run.clock();
 if(!Number.isFinite(at)||document.hidden){stop();tell('status','呈现中断。');return;}
 if(at<0){run.picture=null;tell('playhead','等待原定起音。');}
 else if(at>=run.plan.durationMs){
  const complete=run.eligible&&run.required.every(x=>run.seen.has(x));
  if(run.scope==='both'&&complete)evidence={version:run.version,visual:run.visual};
  stop();
  tell('status',run.scope!=='both'?'单轨呈现已结束，不计作两轨对照。':
   complete?'本草稿的两轨已完整呈现。':'没有取得当前两轨的完整呈现。');return;
 }else{
  const {reference,moving}=run.plan.cycles;
  run.picture={scope:run.scope,elapsedMs:at,plan:run.plan};
  for(const rows of [reference,moving])for(const c of rows){
   if(Number.isFinite(c.startMs)&&Number.isFinite(c.endMs)&&at>=c.startMs&&at<c.endMs)run.seen.add(c.voice+':'+c.index);
  }
  const text=[run.scope!=='moving'?describeCycle('固定轨',at,reference):null,
   run.scope!=='reference'?describeCycle('移动轨',at,moving):null].filter(Boolean).join(' ');
  tell('playhead',text);
 }
 paint();frame=requestAnimationFrame(()=>advance(run));
}
async function play(scope){
 const plan=auditionPlan(id,draft,scope),v=visual.checked;
 if(!plan?.events?.length){tell('status','目前没有可完整呈现的写法。检查交界是否已填写或超出时间边界。');return;}
 stop();
 const token=epoch,required=[...plan.cycles.reference,...plan.cycles.moving]
  .filter(r=>Number.isFinite(r.startMs)&&Number.isFinite(r.endMs)).map(r=>r.voice+':'+r.index);
 const run={plan,scope,visual:v,version,required,seen:new Set(),picture:null,
  eligible:grade(id,draft)?.complete===true&&required.length===2*study.cycleCount};
 active=run;proof();$('baseline-pin').disabled=true;tell('status',v?'按实际时间呈现，不记试听。':'正在开启试听…');
 try{
  if(v){const t0=performance.now();run.clock=()=>performance.now()-t0;}
  else{
   const sound=await audio.start(plan);
   if(active!==run||epoch!==token)return;if(!sound)throw Error('No valid phase plan');
   run.clock=sound.elapsedMs;
  }
  if(active!==run||epoch!==token||document.hidden){if(active===run)stop();return;}
  advance(run);
 }catch{if(active!==run)return;stop();tell('status','声音不可用。请重试或明确切换到仅看两轨。');}
}
function check(){
 if($('check').disabled)return;
 const score=grade(id,draft),r=$('result');
 const h=document.createElement('h3'),l=document.createElement('ul'),p=document.createElement('p');
 h.textContent=(visual.checked?'时间图核对':'软件声响核对')+' · '+(score.passed?'符合本题过程':'继续调整');
 for(const [name,ok] of [['提前方向',score.direction],['连续的等量移动',score.uniform],['最终相位',score.landing],['着陆后回到原速度',score.lock],['两轨时序可完整呈现',score.timing]]){
  const li=document.createElement('li');li.textContent=name+'：'+(ok?'符合':'需调整');l.append(li);
 }
 p.textContent='只到相同终点，不等于走了相同过程。此题核对原创短动机的简化排程，不评真实演奏或完整课程。';
 r.replaceChildren(h,l,p);r.hidden=false;r.dataset.passed=String(score.passed);r.dataset.modality=visual.checked?'visual':'audio';
 checkedVersion=version;drawComparison();
 h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});
}
for(const b of modes)b.addEventListener('click',()=>{if(b.dataset.study!==id)choose(b.dataset.study);});
point.addEventListener('change',()=>pick(Number(point.value)));
lead.addEventListener('change',()=>{
 selectedLead=lead.value===''?null:Number(lead.value);sync();tell('status','相位已预选，按写入才改变。');});
finishPick.addEventListener('change',()=>{selectedFinish=finishPick.value||null;sync();});
$('commit').addEventListener('click',()=>{if(!$('commit').disabled)author({type:'phase',index:selectedCheckpoint,value:selectedLead});});
$('clear').addEventListener('click',()=>author({type:'phase',index:selectedCheckpoint,value:null}));
$('commit-finish').addEventListener('click',()=>{if(!$('commit-finish').disabled)author({type:'finish',value:selectedFinish});});
for(const scope of ['reference','moving','both'])$('play-'+scope).addEventListener('click',()=>void play(scope));
$('stop').addEventListener('click',()=>{stop();tell('status','已停止；未完成的这次不计入。');});
$('reset').addEventListener('click',()=>choose(id));$('check').addEventListener('click',check);
$('baseline-pin').addEventListener('click',snapBaseline);
$('baseline-release').addEventListener('click',releaseBaseline);
visual.addEventListener('change',invalidate);
canvas.addEventListener('click',e=>{
 if(active||!projection)return;
 const r=canvas.getBoundingClientRect(),hit=hitPhaseWalkStudio(projection,e.clientX-r.left,e.clientY-r.top);
 if(hit?.kind==='checkpoint')pick(hit.value);
});
canvas.addEventListener('keydown',e=>{
 if(active||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();
 pick(e.key==='Home'?0:e.key==='End'?study.modulationCycles-1:(selectedCheckpoint+(e.key==='ArrowLeft'?study.modulationCycles-1:1))%study.modulationCycles);
});
const leave=()=>{if(active){stop();tell('status','离开页面，试听已停止。');}};
window.addEventListener('pagehide',leave);document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
function prefs(){canvas.hidden=!ctx||forced.matches;$('fallback').hidden=!canvas.hidden;if($('stage-keys'))$('stage-keys').hidden=canvas.hidden;paint();}
forced.addEventListener('change',prefs);reduce.addEventListener('change',paint);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);else window.addEventListener('resize',paint);
prefs();choose('guide');
