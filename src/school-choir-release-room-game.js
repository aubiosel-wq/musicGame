import {getStudy,startingDraft,update,grade,rehearsalHint,auditionPlan} from './school-choir-release-room-model.js';
import {createChoirReleaseTransport} from './school-choir-release-room-audio.js';
import {projectSchoolChoirReleaseRoom,hitSchoolChoirReleaseRoom,drawSchoolChoirReleaseRoom} from './school-choir-release-room-scene.js';
const id=x=>document.getElementById('scr-'+x);
const ui=Object.fromEntries(['canvas','stage-keys','fallback','brief','section','closure','release','write','scope','play-before','play-draft','stop','visual-only',
 'playhead','proof','ledger','check','reset','result','status'].map(k=>[k,id(k)]));
const cases=[...document.querySelectorAll('[data-study]')];
const motion=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const scopeNames={all:'两排与下句',a:'甲声部',b:'乙声部','a-next':'甲声部与下句','b-next':'乙声部与下句'};
const labels={'vowel-tone':'合成元音段','release-marker':'收声标记','next-entry':'固定下句'};
let study,draft,field='closure',version=0,run=null,pending=false,frame=0,record=null;
const audio=createChoirReleaseTransport({interrupted:()=>stop('声音中断；未完成的呈现不记回执。')});
const set=(n,s)=>{if(n.textContent!==s)n.textContent=s;};
const element=(tag,s)=>{const e=document.createElement(tag);e.textContent=s;return e;};
const list=values=>{const x=document.createElement('ul');x.append(...values.map(s=>element('li',s)));return x;};
let ctx;
try{ctx=ui.canvas.getContext('2d');}catch{/* no spatial view; native editors remain */}
function project(w,h){
 return projectSchoolChoirReleaseRoom(w,h,study,{section:ui.section.value,field,draft});
}
function draw(){
 const visible=!!ctx&&!forced.matches;
 ui.canvas.hidden=!visible;ui['stage-keys'].hidden=!visible;ui.fallback.hidden=visible;
 ui.canvas.tabIndex=visible?0:-1;
 if(!visible)return;
 const {width,height}=ui.canvas.getBoundingClientRect();
 if(width<=0||height<=0)return;
 const ratio=Math.min(devicePixelRatio||1,2),w=Math.round(width*ratio),h=Math.round(height*ratio);
 if(ui.canvas.width!==w||ui.canvas.height!==h){ui.canvas.width=w;ui.canvas.height=h;}
 ctx.setTransform(ratio,0,0,ratio,0,0);
 drawSchoolChoirReleaseRoom(ctx,project(width,height),study,{section:ui.section.value,field,draft,
  play:run?{plan:run.plan,elapsedMs:run.elapsed,visual:run.visual,completed:!run.running}:null,reducedMotion:motion.matches});
}
function controls(){
 ui.stop.disabled=!pending&&!run?.running;
 ui.check.disabled=!record||pending||!!run?.running;
}
function stop(reason='已停止，本次未完成的呈现不记回执。'){
 version++;audio.stop();cancelAnimationFrame(frame);run=null;pending=false;
 set(ui.playhead,'未呈现。');ui.proof.replaceChildren();if(reason)set(ui.status,reason);controls();if(study)draw();
}
function proof(plan,completed=false){
 const noteLengths=plan.events.filter(e=>e.role==='vowel-tone').reduce((s,x)=>s+x.durationMs,0);
 const marks=plan.events.filter(e=>e.role!=='vowel-tone');
 const lastVowels=['a','b'].map(key=>plan.events.findLast(e=>e.section===key&&e.role==='vowel-tone')).filter(Boolean);
 const title=(completed?'已呈现：':'当前呈现：')+scopeNames[plan.scope]+' · '+(plan.version==='draft'?'当前稿':'原稿');
 ui.proof.replaceChildren(element('p',title+'；合成段累计 '+noteLengths+' ms。'),
  list([...lastVowels,...marks].map(e=>(scopeNames[e.section]??'下句')+' · '+(e.role==='vowel-tone'?'末段合成元音':labels[e.role])+' '+e.startMs+'–'+e.endMs+' ms')));
}
function ledger(){
 ui.ledger.replaceChildren(list([...study.sections.map(s=>{
  const d=draft[s.id];
  return s.title+'：谱面收声 '+s.writtenReleaseTick+' 格；当前元音止于 '+d.closureTick+' 格；当前收声 '+d.releaseTick+' 格。';
 }), '下句固定于 '+study.next.atTick+' 格进入，不随编辑改变。']));
}
function selector(){
 const s=study.sections.find(x=>x.id===ui.section.value);if(!s)return;
 for(const [key,values,now] of [['closure',s.closureOptions,draft[s.id].closureTick],['release',s.releaseOptions,draft[s.id].releaseTick]]){
  ui[key].replaceChildren(...values.map(n=>new Option(n+' 格',String(n))));ui[key].value=String(now);
 }
 draw();
}
function choose(k,reason='先听原稿或当前稿，再写入某一排的两个时间。'){
 stop('');study=getStudy(k);draft=startingDraft(k);record=null;
 ui.result.hidden=true;ui.result.replaceChildren();ui.section.value='a';ui.scope.value='all';field='closure';
 for(const b of cases)b.setAttribute('aria-pressed',String(b.dataset.study===k));
 set(ui.brief,study.title+' · '+study.meter+'。分清有音高段的结束、随后短收声标记和下一句起点。书面收声可以相同，也可以不同，以本案谱面为准。');
 selector();ledger();set(ui.status,reason);controls();
}
function write(){
 const name=ui.section.value;
 const row={closureTick:Number(ui.closure.value),releaseTick:Number(ui.release.value)};
 const next=update(study.id,draft,{type:'section',section:name,...row});
 if(!next){set(ui.status,'未写入。元音止点必须早于这一排的收声；旧稿没变。');return;}
 if(next[name].closureTick===draft[name].closureTick&&next[name].releaseTick===draft[name].releaseTick){set(ui.status,'这一排没有变化。');return;}
 stop('');draft=next;record=null;ui.result.hidden=true;ui.result.replaceChildren();
 ledger();controls();draw();set(ui.status,scopeNames[name]+'已写入。请重新呈现当前稿的两排与下句。');
}
async function play(v){
 const plan=auditionPlan(study.id,draft,{version:v,scope:ui.scope.value});
 if(!plan)return;
 stop('');pending=true;
 const own=version,visual=ui['visual-only'].checked;
 controls();set(ui.status,visual?'准备静默观察。':'准备本机试听。');
 try{
  const t=visual?performance.now():null;
  const clock=visual?{elapsedMs:()=>performance.now()-t}:await audio.start(plan,()=>own===version&&!document.hidden);
  if(own!==version)return;
  if(!clock||document.hidden){stop('未启动，无回执。');return;}
  run={plan,visual,running:true,elapsed:null,last:null,gap:false};pending=false;controls();proof(plan);
  function tick(){
   if(own!==version)return;
   if(document.hidden){stop('页面已离开，播放停止。');return;}
   const now=clock.elapsedMs();
   if(now===null||!Number.isFinite(now)){stop('失去播放时钟，未记回执。');return;}
   run.elapsed=Math.min(now,plan.durationMs);
   if(visual&&now>=0&&now<plan.durationMs){
    if(run.last===null?now>300:now-run.last>300)run.gap=true;
    run.last=now;
   }
   if(now>=plan.durationMs){
    if(visual&&(run.gap||plan.durationMs-(run.last??0)>300)){stop('时间轴未完整显示，不记静默预览。');return;}
    run.running=false;audio.stop();
    if(plan.version==='draft'&&plan.scope==='all')record=visual?'visual':'audio';
    set(ui.playhead,scopeNames[plan.scope]+' · '+(visual?'静默观察完成':'本机试听完成'));
    proof(plan,true);set(ui.status,record?'已有当前稿的双排与下句回执，可以核对。':'原稿或分段回放已结束，不替代当前稿整段回执。');
    controls();draw();
   }else{
    set(ui.playhead,scopeNames[plan.scope]+' · '+(now<0?'待起音':Math.floor(now/plan.tickMs)+' 格'));
    draw();frame=requestAnimationFrame(tick);
   }
  }
  frame=requestAnimationFrame(tick);
 }catch{if(own===version)stop('本机声音不可用，可以选择静默观察。');}
}
function check(){
 if(!record||pending||run?.running)return;
 const r=grade(study.id,draft);
 const rows=Object.entries(r.sections).map(([k,v])=>scopeNames[k]+'：'+(v.vowelWindow?'元音长度符合':'调整元音结束')+'；'+(v.release?'收声符合书面位置':'收声偏离原谱')+'；'+(v.nextClear?'没有压住下句':'收声覆盖下句入口'));
 rows.push(r.topology?'两排先后关系符合书面标记。':'两排先后关系不符合书面标记。');
 ui.result.replaceChildren(element('h3',r.passed?'当前稿的收尾符合委托':'还有一处收尾要重听'),list(rows),
  element('p',record==='visual'?'基于静默预览和写入位置，不声称听过。':'本机合成试听不评价咬字或真实声音。'));
 const hint=rehearsalHint(study.id,draft);
 if(hint){
  const prep=element('button','把试听准备为'+scopeNames[hint.scope]);prep.type='button';
  prep.addEventListener('click',()=>{ui.scope.value=hint.scope;ui['play-draft'].focus({preventScroll:true});ui['play-draft'].scrollIntoView({block:'nearest'});});
  ui.result.append(prep);
 }
 ui.result.hidden=false;ui.result.focus({preventScroll:true});ui.result.scrollIntoView({block:'nearest'});
}
for(const button of cases)button.addEventListener('click',()=>{if(study.id!==button.dataset.study)choose(button.dataset.study);});
ui.section.addEventListener('change',selector);
for(const k of ['closure','release'])ui[k].addEventListener('focus',()=>{field=k;draw();});
ui.write.addEventListener('click',write);ui['play-before'].addEventListener('click',()=>play('before'));ui['play-draft'].addEventListener('click',()=>play('draft'));
ui.stop.addEventListener('click',()=>stop());ui['visual-only'].addEventListener('change',()=>stop('呈现方式已选，下次主动试听才开始。'));
ui.check.addEventListener('click',check);ui.reset.addEventListener('click',()=>choose(study.id,'已恢复原稿，未自动播放。'));
ui.canvas.addEventListener('pointerup',event=>{
 if(ui.canvas.hidden)return;
 const r=ui.canvas.getBoundingClientRect(),target=hitSchoolChoirReleaseRoom(project(r.width,r.height),event.clientX-r.left,event.clientY-r.top);
 if(target?.kind==='section'&&['a','b'].includes(target.value)){ui.section.value=target.value;selector();}
 else if(target?.kind==='field'&&['closure','release'].includes(target.value)){field=target.value;draw();}
 if(target)set(ui.status,'只预选，未改动当前稿。');
});
ui.canvas.addEventListener('keydown',event=>{
 const k=event.key;if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Enter',' '].includes(k))return;
 event.preventDefault();
 if(k==='Enter'||k===' '){ui[field].focus();return;}
 if(k==='ArrowLeft'||k==='ArrowRight'){ui.section.value=k==='ArrowLeft'?'a':'b';selector();}
 else{field=k==='ArrowUp'?'closure':'release';draw();}
 set(ui.status,'只预选，未改动当前稿。');
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('页面已离开，试听停止。');});window.addEventListener('pagehide',()=>stop());
for(const m of [motion,forced])m.addEventListener?.('change',draw);
if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(ui.canvas);else window.addEventListener('resize',draw);
choose('guide');
