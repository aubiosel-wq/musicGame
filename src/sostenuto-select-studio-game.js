import { getStudy, emptyDraft, update, grade, auditionPlan } from './sostenuto-select-studio-model.js';
import { createSostenutoTransport } from './sostenuto-select-studio-audio.js';
import { projectSostenutoStudio, hitSostenutoStudio, drawSostenutoStudio } from './sostenuto-select-studio-scene.js';

const get=k=>document.getElementById('sos-'+k);
const put=(k,v)=>{const el=get(k);if(el&&el.textContent!==v)el.textContent=v;};
const canvas=get('canvas'),pedal=get('pedal'),tick=get('tick'),visual=get('visual-only');
const cases=[...document.querySelectorAll('[data-study]')];
const motion=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const modeName={dry:'无踏板',center:'中踏板',right:'右踏板'};
let ctx;try{ctx=canvas.getContext('2d');}catch{/* native equivalent */}
try{visual.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* no settings required */}
let id='guide',study=getStudy(id),draft=emptyDraft(id),selected=0,viewPlan=null,projection;
let active=null,proof=null,reviewed=null,frame=0,version=0,transportEpoch=0;
const audio=createSostenutoTransport(()=>{
 if(active){stop();put('status','声音中断，本次播放不能用于核对。可手动重来。');}
});
const opts=(el,pairs,v)=>{el.replaceChildren(...pairs.map(([k,label])=>new Option(label,String(k))));el.value=String(v);};
function snapshot(){
 if(!['center','right'].includes(draft.pedal)||draft.down===null)return {downTick:null,capturedIds:[],held:[]};
 // Seeing which keys were down does not require a reviewed lift. An
 // internal valid lift only exposes the model's onset snapshot; this
 // helper never replaces the draft or feeds playback/grade/evidence.
 const lift=study.liftTicks.includes(draft.lift)&&draft.lift>draft.down?draft.lift:study.liftTicks.find(t=>t>draft.down);
 const probe=lift===undefined?null:auditionPlan(id,update(id,draft,{type:'lift',value:lift}),'draft');
 return {downTick:draft.down,capturedIds:probe?.capturedIds??[],held:probe?.events.filter(n=>n.heldAtDown).map(n=>n.pitch)??[]};
}
function fit(){
 if(!ctx||canvas.hidden)return;
 const w=Math.round(canvas.getBoundingClientRect().width),h=Math.round(canvas.getBoundingClientRect().height);
 if(w<2||h<2)return;
 const dpr=Math.max(1,Math.min(1.65,devicePixelRatio||1,1440/w));
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 }
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const snap=snapshot();
 const view={selected,selectedTick:selected,tick:selected,draft,snapshot:snap,
  reviewedPlan:reviewed?.version===version?reviewed.plan:null,capturedIds:snap.capturedIds,play:active?.picture??null,reducedMotion:motion.matches,forcedColors:forced.matches};
 projection=projectSostenutoStudio(w,h,study,view);
 drawSostenutoStudio(ctx,projection,study,view);
}
function proofView(){
 const valid=Boolean(proof&&proof.version===version&&proof.visual===visual.checked);
 get('check').disabled=!grade(id,draft)?.complete||!valid||Boolean(active);
 get('stop').disabled=!active;
 put('play-proof',valid?(visual.checked?'当前琴谱播放过程已完整呈现，不记试听。':'当前方案已完整播放，可以核对。'):
   '只用当前方案的完整播放作核对；无踏板、中踏板和右踏板对比不代替当前方案。');
}
function stop(){
 transportEpoch++;cancelAnimationFrame(frame);active=null;audio.stop();
 proofView();put('playhead','时间尺待命。');fit();
}
function clearEvidence(){
 stop();version++;proof=null;reviewed=null;const res=get('result');res.hidden=true;res.replaceChildren();
 delete res.dataset.passed;delete res.dataset.modality;
 proofView();describe();fit();
}
function describe(){
 const table=get('ledger'),list=document.createElement('ul');
 const p=reviewed?.version===version?reviewed.plan:null;
 const notes=p?.events??study.notes;
 const retained=new Set(p?.capturedIds??[]);
 for(const n of notes){
  const item=document.createElement('li');
  item.textContent=n.pitch+'：第 '+n.startTick+' 格按键，第 '+n.keyOffTick+' 格离键。'+
    (Number.isInteger(n.soundEndTick)?'比较后的预计止音第 '+n.soundEndTick+' 格。':'完整播放任一方案后才列出预计止音。')+
    (retained.has(n.id)?' 中踏板按下时选留此键。':'');
  list.append(item);
 }
 const label=document.createElement('p');
 label.textContent=p?'刚完成的比较：'+modeName[p.pedal]+'。不改变当前写入。':'先查看固定琴键；完整播放后再列出预计止音。';
 table.replaceChildren(label,list);
 const snap=snapshot(),held=study.notes.filter(n=>snap.capturedIds.includes(n.id)).map(n=>n.pitch);
 put('snapshot',draft.pedal==='dry'?'无踏板草稿：沿用原谱的离键时刻。':snap.downTick===null?
  '先写入踏板与下踏格，才能看本次按下时的琴键。':
  modeName[draft.pedal]+' · 第 '+snap.downTick+' 格下踏时仍按着：'+(snap.held.join('、')||'无')+'。'+
  (draft.pedal==='center'?'本次中踏板选留：'+(held.join('、')||'无')+'。':'这不是中踏板的选择快照。'));
}
function controls(){
 tick.value=String(selected);
 get('commit-pedal').disabled=pedal.value===''||pedal.value===draft.pedal;
 get('down').disabled=draft.down===selected||!study.downTicks.includes(selected);
 get('lift').disabled=draft.lift===selected||!study.liftTicks.includes(selected);
 get('clear').disabled=draft.down!==selected&&draft.lift!==selected;
 get('prev').disabled=selected<=0;get('next').disabled=selected>=study.tickCount;
 put('draft','当前写法：'+(modeName[draft.pedal]??'未存踏板类型')+'；检视第 '+selected+' 格；下踏 '+(draft.down??'未写')+' ／ 抬踏 '+(draft.lift??'未写')+'。');
 proofView();fit();
}
function choose(next){
 if(!['guide','transfer'].includes(next))return;
 id=next;study=getStudy(id);draft=emptyDraft(id);selected=0;viewPlan=null;clearEvidence();
 for(const b of cases)b.setAttribute('aria-pressed',String(b.dataset.study===id));
 opts(tick,Array.from({length:study.tickCount+1},(_,i)=>[i,'第 '+i+' 格']),0);
 opts(pedal,[['','选择踏板'],...study.pedals.map(p=>[p.id,p.label])],'');
 put('mode-note',study.title+' · '+study.meter+' · 每格 '+study.tickMs+' 毫秒。琴键按下和离键不因踏板改变。');
 put('summary','低音至少连到第 '+study.goal.supportThroughTick+' 格，并在第 '+study.goal.leaveByTick+
   ' 格或之前收住。后到的高音仍按原谱短奏。本关同格依次处理离键、踏板、按键，不代指实琴踏板边界。');
 put('status','请选踏板，写入下踏和抬踏格；这里没有自动播放。');
 describe();controls();
}
function select(n){
 if(!Number.isInteger(n)||n<0||n>study.tickCount)return;
 selected=n;controls();
}
function write(type,value){
 const next=update(id,draft,{type,value});
 if(!next||next===draft)return;
 draft=next;viewPlan=auditionPlan(id,draft,'draft');
 clearEvidence();describe();controls();
 put('status','草稿已改变。旧试听不再用于核对新方案。');
}
function planFor(scope){
 if(scope==='draft'||scope==='dry')return auditionPlan(id,draft,scope);
 return auditionPlan(id,update(id,draft,{type:'pedal',value:scope}),'draft');
}
function step(run){
 if(active!==run)return;
 const elapsed=run.clock();
 if(!Number.isFinite(elapsed)||document.hidden){stop();put('status','这次播放中断，未作核对依据。');return;}
 if(elapsed>=run.plan.durationMs){
  if(run.exposed){
   reviewed={version:run.version,plan:run.plan};
   if(run.scope==='draft')proof={version:run.version,visual:run.visual};
  }
  stop();describe();put('status',run.scope==='draft'&&run.exposed?
   (run.visual?'当前谱面与止音已呈现。':'当前方案已播放完毕。'):'比较结束，不计当前方案的核对。');
  return;
 }
 const local=elapsed/study.tickMs,t=Math.floor(local);
 const release=Math.max(...study.notes.filter(n=>n.role==='low').map(n=>n.keyOffTick))*study.tickMs;
 if(elapsed>=release+study.tickMs*.15&&elapsed<study.goal.supportThroughTick*study.tickMs)run.exposed=true;
 run.picture={plan:run.plan,elapsedMs:elapsed,localMs:elapsed,tick:local,scope:run.scope};
 put('playhead','时间尺 · 第 '+t+' / '+study.tickCount+' 格。');
 fit();frame=requestAnimationFrame(()=>step(run));
}
async function play(scope){
 const plan=planFor(scope),isVisual=visual.checked;
 if(!plan){
  put('status','请先写下完整的踏板与接点；也可直接选择无踏板对比。');return;
 }
 stop();
 const token=transportEpoch,run={scope,version,plan,visual:isVisual,exposed:false,picture:null};
 active=run;proofView();put('status',isVisual?'正在呈现琴谱与止音时间。':'正在开启声音…');describe();
 try{
  if(isVisual){const time=performance.now();run.clock=()=>performance.now()-time;}
  else{
   const out=await audio.start(plan);
   if(token!==transportEpoch||active!==run)return;
   if(!out)throw Error('No audio');
   run.clock=out.elapsedMs;
  }
  if(token!==transportEpoch||active!==run||document.hidden){if(active===run)stop();return;}
  step(run);
 }catch{
  if(active!==run)return;
  stop();describe();put('status','声音不可用。可重试，或只核对琴谱与时间。');
 }
}
function check(){
 if(get('check').disabled)return;
 const g=grade(id,draft),res=get('result'),h=document.createElement('h3'),ul=document.createElement('ul');
 h.textContent=(visual.checked?'琴谱与时间核对 · ':'声音版软件核对 · ')+(g.passed?'符合本题':'继续修订');
 for(const [label,good] of [['踏板动作先后',g.ordered],['选择中踏板',g.mode],['选留按住的低音',g.capture],
  ['低音连到要求并按时收住',g.lowSupport],['后到高音保持原本短奏',g.upperClean]]){
  const li=document.createElement('li');li.textContent=label+'：'+(good?'符合':'需修订');ul.append(li);
 }
 const note=document.createElement('p');note.textContent='这是有界合成练习，不等于实体三角琴、踏板力度、音色或技术评判。';
 res.replaceChildren(h,ul,note);res.dataset.passed=String(g.passed);
 res.dataset.modality=visual.checked?'visual':'audio';res.hidden=false;h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});
}
for(const b of cases)b.addEventListener('click',()=>choose(b.dataset.study));
pedal.addEventListener('change',controls);
tick.addEventListener('change',()=>select(Number(tick.value)));
get('commit-pedal').addEventListener('click',()=>write('pedal',pedal.value||null));
get('down').addEventListener('click',()=>write('down',selected));
get('lift').addEventListener('click',()=>write('lift',selected));
get('clear').addEventListener('click',()=>{
 if(draft.down===selected)write('down',null);
 if(draft.lift===selected)write('lift',null);
});
get('prev').addEventListener('click',()=>select(selected-1));
get('next').addEventListener('click',()=>select(selected+1));
get('reset').addEventListener('click',()=>choose(id));
get('check').addEventListener('click',check);
visual.addEventListener('change',()=>clearEvidence());
for(const mode of ['draft','dry','center','right'])get('play-'+mode).addEventListener('click',()=>play(mode));
get('stop').addEventListener('click',()=>{stop();describe();put('status','已停止当前播放。');});
canvas.addEventListener('click',event=>{
 if(!projection||active)return;
 const r=canvas.getBoundingClientRect(),hit=hitSostenutoStudio(projection,event.clientX-r.left,event.clientY-r.top);
 if(hit?.kind==='tick')select(hit.value);
});
canvas.addEventListener('keydown',event=>{
 if(active||!['ArrowLeft','ArrowRight'].includes(event.key))return;
 event.preventDefault();select(selected+(event.key==='ArrowLeft'?-1:1));
});
function preference(){
 const nativeOnly=!ctx||forced.matches;
 canvas.hidden=nativeOnly;
 get('fallback').hidden=!nativeOnly;
 if(get('stage-keys'))get('stage-keys').hidden=nativeOnly;
 fit();
}
const leave=()=>{if(active){stop();put('status','离开页面已停止，需要手动重新开始。');}};
window.addEventListener('pagehide',leave);document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
forced.addEventListener('change',preference);motion.addEventListener('change',fit);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(fit).observe(canvas);
else window.addEventListener('resize',fit);
preference();choose('guide');
