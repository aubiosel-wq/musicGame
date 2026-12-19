import { getStudy, emptyDraft, update, grade, auditionPlan } from './row-mirror-gallery-model.js';
import { createRowMirrorTransport } from './row-mirror-gallery-audio.js';
import { projectRowMirrorGallery, hitRowMirrorGallery, drawRowMirrorGallery } from './row-mirror-gallery-scene.js';

const get=k=>document.getElementById('rmg-'+k);
const tell=(k,v)=>{const el=get(k);if(el&&el.textContent!==v)el.textContent=v;};
const canvas=get('canvas'),pos=get('slot'),tone=get('pitch'),register=get('register'),visual=get('visual-only');
const modeButtons=[...document.querySelectorAll('[data-study]')];
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
let ctx;try{ctx=canvas.getContext('2d');}catch{/* Native writing remains available */}
try{visual.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* No preference required */}

let id='guide',study=getStudy(id),draft=emptyDraft(id),selectedSlot=0,selectedPitch=null,currentRegister='home';
let active=null,prop=null,version=0,epoch=0,frame=0,projection;
const audio=createRowMirrorTransport(()=>{
 if(active){stop();tell('status','声音中断；没有留下可核对的播放。请手动重来。');}
});
const label=pc=>study.pitchClasses.find(n=>n.pitchClass===pc)?.label??'—';
const choices=(node,pairs,value)=>{
 node.replaceChildren(...pairs.map(([key,title])=>new Option(title,String(key))));
 node.value=String(value);
};
function draw(){
 if(!ctx||canvas.hidden)return;
 const {width,height}=canvas.getBoundingClientRect(),w=Math.round(width),h=Math.round(height);
 if(w<2||h<2)return;
 const dpr=Math.max(1,Math.min(1.65,devicePixelRatio||1,1440/w));
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 }
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const view={selectedSlot,selectedPitch,draft,play:active?.picture??null,reducedMotion:reduced.matches};
 projection=projectRowMirrorGallery(w,h,study,view);
 drawRowMirrorGallery(ctx,projection,study,view);
}
function proof(){
 const valid=prop?.version===version&&prop.visual===visual.checked;
 get('check').disabled=Boolean(active)||!grade(id,draft)?.complete||!valid;
 get('stop').disabled=!active;
 tell('play-proof',valid?(visual.checked?'当前序列已按顺序呈现，不算试听。':'当前写入的序列已完整播放。'):
  '只有当前草稿的完整呈现才可核对；原列播放不能代替。');
}
function stop(){
 epoch++;cancelAnimationFrame(frame);active=null;audio.stop();
 tell('playhead','音列步点待命。');proof();draw();
}
function invalidate(){
 stop();version++;prop=null;
 const el=get('result');el.hidden=true;el.replaceChildren();
 delete el.dataset.passed;delete el.dataset.modality;proof();
}
function sync(){
 pos.value=String(selectedSlot);tone.value=selectedPitch===null?'':String(selectedPitch);
 register.value=currentRegister;
 get('commit').disabled=selectedPitch===null||draft.cells[selectedSlot]===selectedPitch;
 get('clear').disabled=draft.cells[selectedSlot]===null;
 tell('status','已定位第 '+(selectedSlot+1)+' 位；'+(selectedPitch===null?'尚未预选音级。':'预选 '+label(selectedPitch)+'，写入才改草稿。'));
 draw();
}
function writeOut(){
 const source=get('source'),output=get('draft');
 function slots(row) {
  const list=document.createElement('ol');
  for(const [i,n] of row.entries()){
   const li=document.createElement('li');
   li.dataset.slot=String(i);if(n!==null)li.dataset.pitch=String(n);
   li.textContent='第 '+(i+1)+' 位：'+(n===null?'未写':label(n));list.append(li);
  }
  return list;
 }
 source.replaceChildren(slots(study.prime));
 output.replaceChildren(slots(draft.cells));
}
function choose(next){
 if(!['guide','transfer'].includes(next))return;
 id=next;study=getStudy(id);draft=emptyDraft(id);selectedSlot=0;selectedPitch=null;currentRegister='home';
 invalidate();
 for(const b of modeButtons)b.setAttribute('aria-pressed',String(b.dataset.study===id));
 choices(pos,Array.from({length:study.slotCount},(_,i)=>[i,'第 '+(i+1)+' 位']),0);
 choices(tone,[['','未预选'],...study.pitchClasses.map(n=>[n.pitchClass,n.label])],'');
 choices(register,study.registers.map(x=>[x.id,x.label]),currentRegister);
 tell('summary',study.title+'。'+study.operationRule+' 锚点：'+study.anchor.label+
  '。写的是音级；听到的八度选择不改变音级、顺序或判定。每位各占 '+study.stepMs+' 毫秒。');
 writeOut();sync();proof();
}
function selectPosition(n){
 if(!Number.isInteger(n)||n<0||n>=study.slotCount)return;
 selectedSlot=n;sync();
}
function selectPitch(n){
 if(n!==null&&(!Number.isInteger(n)||n<0||n>11))return;
 selectedPitch=n;sync();
}
function write(value){
 const next=update(id,draft,{index:selectedSlot,value});
 if(!next||next===draft)return;
 draft=next;invalidate();writeOut();sync();
 tell('status',value===null?'已清除此位。空白在试听中不会响。':'已写入第 '+(selectedSlot+1)+' 位。未自动试听。');
}
function advance(run){
 if(active!==run)return;
 const t=run.clock();
 if(!Number.isFinite(t)||document.hidden){
  stop();tell('status','播放中断；没有取得完整呈现。');return;
 }
 if(t<0){
  run.picture=null;tell('playhead','等待原定起音。');frame=requestAnimationFrame(()=>advance(run));return;
 }
 if(t>=run.plan.durationMs){
  const complete=run.eligible&&run.endWitness&&(!run.visual||run.visited.size===study.slotCount);
  if(run.scope==='draft'&&complete)prop={version:run.version,visual:run.visual};
  stop();
  tell('status',run.scope==='prime'?'原列播放结束，不计作草稿核对。':
   complete?'当前草稿完整呈现。':'未取得全部草稿位置的完整呈现。');return;
 }
 const index=Math.floor(t/run.plan.stepMs);
 const written=run.plan.events.find(e=>e.index===index);
 const actual=written&&t>=written.atMs&&t<written.endMs;
 if(index===study.slotCount-1)run.endWitness=true;
 run.picture=actual?{scope:run.scope,index}:null;
 if(!run.visual||actual||!written)run.visited.add(index);
 tell('playhead','演示第 '+(index+1)+' / '+study.slotCount+' 位'+(actual?'：'+label(written.pitchClass)+'。':written?'；本位 '+label(written.pitchClass)+' 已结束，等待下一位。':'；这一位未写入。'));
 draw();frame=requestAnimationFrame(()=>advance(run));
}
async function play(scope){
 const plan=auditionPlan(id,draft,scope,currentRegister),v=visual.checked;
 if(!plan||(!v&&!plan.events.length)){
  tell('status','草稿尚未写音级，所以不会播放声音。可分别看原型和纸面。');return;
 }
 stop();
 const token=epoch, run={scope,version,visual:v,plan,endWitness:false,visited:new Set(),eligible:grade(id,draft)?.complete===true,picture:null};
 active=run;proof();
 tell('status',v?'按顺序呈现，不记试听。':'正在开启声音…');
 try{
  if(v){const t0=performance.now();run.clock=()=>performance.now()-t0;}
  else{
   const sound=await audio.start(plan);
   if(token!==epoch||active!==run)return;
   if(!sound)throw Error('No playable audio');
   run.clock=sound.elapsedMs;
  }
  if(token!==epoch||active!==run||document.hidden){if(active===run)stop();return;}
  advance(run);
 }catch{
  if(active!==run)return;
  stop();tell('status','声音不可用。重试或显式选择按谱面查看。');
 }
}
function check(){
 if(get('check').disabled)return;
 const score=grade(id,draft),result=get('result'),h=document.createElement('h3'),ul=document.createElement('ul');
 h.textContent=(visual.checked?'谱面顺序核对':'软件音列核对')+' · '+(score.passed?'符合本题约束':'继续调整');
 for(const [title,pass] of [['十二个音级各出现一次',score.aggregate],['所要求的变形与逐位顺序',score.form],
  ['起始或终止锚点',score.anchor]]){
  const li=document.createElement('li');li.textContent=title+'：'+(pass?'符合':'需修订');ul.append(li);
 }
 const p=document.createElement('p');p.textContent='音列是有序的；用了同一组十二音不代表顺序正确。这里不评实际听力或作曲风格。';
 result.replaceChildren(h,ul,p);result.dataset.passed=String(score.passed);
 result.dataset.modality=visual.checked?'visual':'audio';result.hidden=false;h.tabIndex=-1;h.focus({preventScroll:true});
 h.scrollIntoView({block:'nearest'});
}
for(const b of modeButtons)b.addEventListener('click',()=>{if(b.dataset.study!==id)choose(b.dataset.study);});
pos.addEventListener('change',()=>selectPosition(Number(pos.value)));
tone.addEventListener('change',()=>selectPitch(tone.value===''?null:Number(tone.value)));
register.addEventListener('change',()=>{
 if(!study.registers.some(r=>r.id===register.value))return;
 currentRegister=register.value;invalidate();sync();tell('status','已更改试听音区；草稿音级与顺序未改。');
});
visual.addEventListener('change',invalidate);
get('commit').addEventListener('click',()=>{if(selectedPitch!==null)write(selectedPitch);});
get('clear').addEventListener('click',()=>write(null));
get('reset').addEventListener('click',()=>choose(id));
get('play-source').addEventListener('click',()=>play('prime'));
get('play-draft').addEventListener('click',()=>play('draft'));
get('stop').addEventListener('click',()=>{stop();tell('status','已停止；未播放完的这次不计入。');});
get('check').addEventListener('click',check);
canvas.addEventListener('click',event=>{
 if(!projection||active)return;
 const rect=canvas.getBoundingClientRect(),hit=hitRowMirrorGallery(projection,event.clientX-rect.left,event.clientY-rect.top);
 if(hit?.kind==='pitch')selectPitch(hit.value);
 if(hit?.kind==='slot')selectPosition(hit.value);
});
canvas.addEventListener('keydown',e=>{
 if(active||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
 e.preventDefault();
 if(e.key==='ArrowLeft'||e.key==='ArrowRight')selectPosition((selectedSlot+(e.key==='ArrowLeft'?11:1))%12);
 else selectPitch(selectedPitch===null?0:(selectedPitch+(e.key==='ArrowDown'?11:1))%12);
});
const leave=()=>{if(active){stop();tell('status','已离开本页。播放停止，可手动重来。');}};
window.addEventListener('pagehide',leave);
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
function prefs(){
 canvas.hidden=!ctx||forced.matches;get('fallback').hidden=!canvas.hidden;
 if(get('stage-keys'))get('stage-keys').hidden=canvas.hidden;
 draw();
}
forced.addEventListener('change',prefs);reduced.addEventListener('change',draw);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(draw).observe(canvas);
else window.addEventListener('resize',draw);
prefs();choose('guide');
