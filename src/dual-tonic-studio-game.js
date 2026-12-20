import {getStudy,emptyDraft,update,grade,auditionPlan} from './dual-tonic-studio-model.js';
import {createDualTonicTransport} from './dual-tonic-studio-audio.js';
import {projectDualTonicStudio,hitDualTonicStudio,drawDualTonicStudio} from './dual-tonic-studio-scene.js';
const $=id=>document.getElementById('dts-'+id),tell=(id,s)=>{const n=$(id);if(n&&n.textContent!==s)n.textContent=s;};
const canvas=$('canvas'),layer=$('layer'),slot=$('slot'),pitch=$('pitch'),start=$('start'),length=$('length'),visual=$('visual-only');
const modes=[...document.querySelectorAll('[data-study]')],reduce=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
let ctx;try{ctx=canvas.getContext('2d');}catch{/* use native controls instead */}
try{visual.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* no preference needed */}
let id='guide',study,draft,selectedLayer='a',selectedSlot=0,edit={midi:null,start:null,length:null};
let projection,version=0,epoch=0,active=null,frame=0;
const proofScopes=new Map();
const audio=createDualTonicTransport(()=>{if(active){stop();tell('status','声音中断；未完成的呈现不记入。');}});
const names=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const name=n=>n===null?'未写':names[n%12]+(Math.floor(n/12)-1);
const hd=i=>i.toUpperCase()+' 轨';
const selectOptions=(n,entries,value=null)=>{
 n.replaceChildren(...entries.map(([k,label])=>new Option(label,k===null?'':String(k))));n.value=value===null?'':String(value);
};
const parse=n=>n.value===''?null:Number(n.value);
function paint(){
 if(!ctx||canvas.hidden||!study)return;
 const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);if(w<2||h<2)return;
 const dpr=Math.min(Math.max(devicePixelRatio||1,1),1.5,1300/w),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const view={selectedLayer,selectedSlot,draft,play:active?.picture??null,reducedMotion:reduce.matches};
 projection=projectDualTonicStudio(w,h,study,view);drawDualTonicStudio(ctx,projection,study,view);
}
function proof(){
 if(!draft)return;
 const needed=['a','b','both'].filter(s=>{
  const x=proofScopes.get(s);return x?.version!==version||x?.visual!==visual.checked;
 });
 $('check').disabled=Boolean(active)||!grade(id,draft)?.complete||needed.length>0;$('stop').disabled=!active;
 tell('play-proof',needed.length?'尚需完整呈现 '+needed.map(s=>s==='both'?'两轨合听':hd(s)+'单独').join('、')+'。':
  visual.checked?'当前分轨和合轨均已完整按时呈现，不记试听。':'当前分轨和合轨都已完整播放。');
}
function stop(){
 epoch++;cancelAnimationFrame(frame);active=null;audio.stop();tell('playhead','共用时间尺待命。');proof();paint();
}
function invalidate(){
 stop();version++;proofScopes.clear();const r=$('result');r.hidden=true;r.replaceChildren();
 delete r.dataset.passed;delete r.dataset.modality;proof();
}
function writeOut(){
 const output=[];
 for(const k of ['a','b']){
  const h=document.createElement('h3'),l=document.createElement('ol');h.textContent=hd(k);
  for(const [i,e] of draft[k].entries()){
   const n=document.createElement('li');n.dataset.layer=k;n.dataset.slot=String(i);
   for(const field of ['midi','start','length'])if(e[field]!==null)n.dataset[field]=String(e[field]);
   n.textContent=study.slots[i].label+'：'+name(e.midi)+'；'+(e.start===null?'起点未写':'第 '+(e.start+1)+' 格起音')+
    '；'+(e.length===null?'时值未写':e.length+' 格');l.append(n);
  }
  output.push(h,l);
 }
 $('draft').replaceChildren(...output);
}
function sync(){
 layer.value=selectedLayer;slot.value=String(selectedSlot);pitch.value=edit.midi===null?'':String(edit.midi);
 start.value=edit.start===null?'':String(edit.start);length.value=edit.length===null?'':String(edit.length);
 const previous=draft[selectedLayer][selectedSlot];
 const complete=Object.values(edit).every(n=>n!==null)&&edit.start+edit.length<=study.tickCount;
 $('commit').disabled=!complete||Object.keys(edit).every(k=>edit[k]===previous[k]);
 $('clear').disabled=Object.values(previous).every(n=>n===null);paint();
}
function choose(next){
 if(!['guide','transfer'].includes(next))return;
 id=next;study=getStudy(next);draft=emptyDraft(id);selectedLayer='a';selectedSlot=0;edit={...draft.a[0]};
 for(const m of modes)m.setAttribute('aria-pressed',String(m.dataset.study===id));
 selectOptions(layer,study.layers.map(l=>[l.id,l.label+' · '+l.tonicName]),'a');
 selectOptions(slot,study.slots.map((x,i)=>[i,x.label]),0);
 const [lo,hi]=study.pitchRange;
 selectOptions(pitch,[[null,'待选'],...Array.from({length:hi-lo+1},(_,i)=>[lo+i,name(lo+i)])]);
 selectOptions(start,[[null,'待选'],...Array.from({length:study.tickCount},(_,i)=>[i,'第 '+(i+1)+' 格'])]);
 selectOptions(length,[[null,'待选'],...Array.from({length:study.maxLengthTicks},(_,i)=>[i+1,(i+1)+' 格'])]);
 tell('summary',study.title+'，'+study.meter+'，每格 '+study.tickMs+' 毫秒。'+study.brief+' 本案是 '+study.layers.map(l=>l.label+' '+l.tonicName+'（'+name(l.range[0])+' 至 '+name(l.range[1])+'）').join(' 和 ')+'。');
 invalidate();writeOut();sync();tell('status','选轨、音位、起点与时值，按写入才改变。');
}
function select(k,i){
 if(!['a','b'].includes(k)||!Number.isInteger(i)||i<0||i>=study.slots.length)return;
 selectedLayer=k;selectedSlot=i;edit={...draft[k][i]};sync();
 tell('status','已定位 '+hd(k)+' 的'+study.slots[i].label+'，未写入。');
}
function author(note){
 let next=draft;
 function one(type,value){next=update(id,next,{type,layer:selectedLayer,index:selectedSlot,value});}
 // Clear previous length before moving a note. Apply the validated edit
 // atomically, so one old incompatible field cannot clip the new event.
 one('length',null);one('midi',note.midi);one('start',note.start);one('length',note.length);
 if(!next||next===draft)return;
 const applied=next[selectedLayer][selectedSlot];
 if(!Object.keys(note).every(key=>applied[key]===note[key])){
  tell('status','未写入：请检查音高、起点与时值，原草稿不变。');return;
 }
 draft=next;invalidate();writeOut();sync();tell('status',note.midi===null?'已清除这个音位；不会补响。':'已写入当前音位；未自动播放。');
}
function advance(run){
 if(active!==run)return;
 const at=run.clock();
 if(!Number.isFinite(at)||document.hidden){stop();tell('status','呈现中断。');return;}
 if(at<0){run.picture=null;tell('playhead','等待共同起点。');}
 else if(at>=run.plan.durationMs){
  const complete=run.ready&&run.seen.size===run.plan.events.length;
  if(complete)proofScopes.set(run.scope,{version:run.version,visual:run.visual});
  stop();tell('status',complete?'这个范围已完整呈现。':'未取得完整草稿的呈现。');return;
 }else{
  run.picture={scope:run.scope,elapsedMs:at,plan:run.plan,visual:run.visual};
  const current=run.plan.events.filter(e=>at>=e.atMs&&at<e.atMs+e.durationMs);
  for(const e of current)run.seen.add(e.id);
  const piece=current.length?current.map(e=>hd(e.layer)+' '+name(e.midi)).join('、'):'休止';
  tell('playhead','第 '+(Math.floor(at/study.tickMs)+1)+' 格：'+piece+'。'+(run.visual?'静默呈现。':''));
 }
 paint();frame=requestAnimationFrame(()=>advance(run));
}
async function play(scope){
 const plan=auditionPlan(id,draft,scope),v=visual.checked;
 if(!plan?.events?.length){tell('status','尚无完整写入的音位可呈现。');return;}
 stop();const token=epoch,run={plan,scope,visual:v,version,picture:null,seen:new Set(),
  ready:grade(id,draft)?.complete===true};
 active=run;proof();tell('status',v?'按实际时间呈现，不记试听。':'正在开启声音…');
 try{
  if(v){const t0=performance.now();run.clock=()=>performance.now()-t0;}
  else{
   const result=await audio.start(plan);
   if(active!==run||epoch!==token)return;if(!result)throw Error('No valid dual-tonic plan');run.clock=result.elapsedMs;
  }
  if(active!==run||epoch!==token||document.hidden){if(active===run)stop();return;}
  advance(run);
 }catch{if(active!==run)return;stop();tell('status','声音不可用。可重试或主动选择仅看。');}
}
function check(){
 if($('check').disabled)return;
 const score=grade(id,draft),r=$('result'),h=document.createElement('h3'),l=document.createElement('ul'),p=document.createElement('p');
 h.textContent=(visual.checked?'写法核对':'软件声响核对')+' · '+(score.passed?'符合这段双调性练习':'继续调整');
 const witness=[['A 轨本身的主音、调色、趋向与声部音区',score.layers.a.tonality&&score.layers.a.range],
  ['B 轨本身的主音、调色、趋向与声部音区',score.layers.b.tonality&&score.layers.b.range],
  ['两轨各自的顺序和收束',score.layers.a.phrasing&&score.layers.b.phrasing],
  ['两个调中心不同',score.distinct],['两小节均相叠，且两轨都有独立进入的时刻',score.interaction]];
 for(const [name,ok] of witness){const li=document.createElement('li');li.textContent=name+'：'+(ok?'符合':'需调整');l.append(li);}
 p.textContent='两轨每小节同响 '+score.sharedTicks.join('、')+' 格。A/B 在另一轨延续中进入 '+score.splitAttacks.a+'/'+score.splitAttacks.b+' 次。这里核对写入与合成，不能证明真实听者一定听出两个调。';
 r.replaceChildren(h,l,p);r.hidden=false;r.dataset.passed=String(score.passed);r.dataset.modality=visual.checked?'visual':'audio';
 h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});
}
for(const m of modes)m.addEventListener('click',()=>{if(m.dataset.study!==id)choose(m.dataset.study);});
layer.addEventListener('change',()=>select(layer.value,selectedSlot));slot.addEventListener('change',()=>select(selectedLayer,parse(slot)));
for(const [field,n] of [['midi',pitch],['start',start],['length',length]])n.addEventListener('change',()=>{
 edit={...edit,[field]:parse(n)};sync();tell('status',edit.start!==null&&edit.length!==null&&edit.start+edit.length>study.tickCount?'这一音会超过两小节，请缩短或提前。':'只预选，未写入。');
});
$('commit').addEventListener('click',()=>{if(!$('commit').disabled)author(edit);});
$('clear').addEventListener('click',()=>author({midi:null,start:null,length:null}));
for(const scope of ['a','b','both'])$('play-'+scope).addEventListener('click',()=>void play(scope));
$('stop').addEventListener('click',()=>{stop();tell('status','已停止，未完成的这次不计入。');});
$('reset').addEventListener('click',()=>choose(id));$('check').addEventListener('click',check);
visual.addEventListener('change',invalidate);
canvas.addEventListener('click',e=>{
 if(active||!projection)return;const r=canvas.getBoundingClientRect();
 const hit=hitDualTonicStudio(projection,e.clientX-r.left,e.clientY-r.top);
 if(hit?.kind==='slot')select(hit.layer,hit.value);
});
canvas.addEventListener('keydown',e=>{
 if(active||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();
 if(e.key==='ArrowUp'||e.key==='ArrowDown'){
  const byHeight=[...study.layers].sort((a,b)=>b.range[0]-a.range[0]);
  select(byHeight[e.key==='ArrowUp'?0:1].id,selectedSlot);
 }else select(selectedLayer,(selectedSlot+(e.key==='ArrowLeft'?4:1))%study.slots.length);
});
const leave=()=>{if(active){stop();tell('status','离开页面，声音已停止。');}};
window.addEventListener('pagehide',leave);document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
function prefs(){canvas.hidden=!ctx||forced.matches;$('fallback').hidden=!canvas.hidden;if($('stage-keys'))$('stage-keys').hidden=canvas.hidden;paint();}
forced.addEventListener('change',prefs);reduce.addEventListener('change',paint);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);else window.addEventListener('resize',paint);
prefs();choose('guide');
