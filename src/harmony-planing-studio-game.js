import {getStudy,emptyDraft,update,grade,auditionPlan} from './harmony-planing-studio-model.js';
import {createHarmonyPlaningTransport} from './harmony-planing-studio-audio.js';
import {projectHarmonyPlaningStudio,hitHarmonyPlaningStudio,drawHarmonyPlaningStudio} from './harmony-planing-studio-scene.js';

const el=id=>document.getElementById('hps-'+id);
const tell=(id,s)=>{const e=el(id);if(e&&e.textContent!==s)e.textContent=s;};
const refs=Object.fromEntries([
 'canvas','take','voice','index','pitch','commit','clear','witness-index','witness-voice','witness-delta','witness-commit',
 'scope','play-strict','play-scale','stop','visual-only','check','reset','result','draft','fallback'
].map(id=>[id,el(id)]));
const canvas=refs.canvas,take=refs.take,voice=refs.voice,index=refs.index,pitch=refs.pitch,visual=refs['visual-only'];
const options=(n,values,at)=>{n.replaceChildren(...values.map(([v,l])=>new Option(l,v===null?'':String(v))));n.value=at===null?'':String(at);};
const val=n=>n.value===''?null:Number(n.value);
const cases=[...document.querySelectorAll('[data-study]')],reduce=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const takes=['strict','scale'],voices=['low','middle','top'],scopes=['all',...voices,'pedal'];
const label={strict:'A · 等半音',scale:'B · 等音阶级数',low:'下声部',middle:'中声部',top:'上声部（共用）',pedal:'固定低音',all:'整版与固定低音'};
const sharp=['C','C♯','D','E♭','E','F','F♯','G','G♯','A','B♭','B'],flat=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const named=n=>n===null?'未写':(study?.id==='transfer'?flat:sharp)[n%12]+(Math.floor(n/12)-1);
const signed=n=>n>0?'+'+n:String(n);
let ctx;try{ctx=canvas.getContext('2d');}catch{/* native inputs remain */}
try{visual.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* no preference needed */}
let id,study,draft,selectedTake='strict',selectedVoice='low',selectedIndex=1,preview=null,projection;
let revision=0,token=0,active=null,frame=0;
const proofs=new Map();
const transport=createHarmonyPlaningTransport(()=>{if(active){stop();tell('status','声音中断；未完成的呈现不计入。');}});
const stored=()=>selectedVoice==='top'?draft.top[selectedIndex-1]:draft[selectedTake][selectedVoice][selectedIndex-1];
const pos=i=>'第 '+(i+1)+' 站';
const editPositions=[[1,'第 2 站'],[2,'第 3 站'],[3,'第 4 站']];
function paint(){
 if(!ctx||canvas.hidden||!study)return;
 const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
 if(w<2||h<2)return;
 const dpr=Math.min(Math.max(devicePixelRatio||1,1),1.5,1400/w),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const view={selectedTake,selectedVoice,selectedIndex,draft,play:active?.picture??null,reducedMotion:reduce.matches};
 projection=projectHarmonyPlaningStudio(w,h,study,view);drawHarmonyPlaningStudio(ctx,projection,study,view);
}
function proof(){
 if(!draft)return;
 const missing=takes.filter(k=>proofs.get(k)?.revision!==revision||proofs.get(k)?.visual!==visual.checked);
 const s=grade(id,draft);
 refs.check.disabled=Boolean(active)||!s?.complete||draft.witness===null||missing.length>0;
 refs.stop.disabled=!active;
 const text=missing.length?'当前草稿仍需完整呈现：'+missing.map(k=>label[k]).join('、')+'。':
   visual.checked?'两版均已在静默模式下完整呈现，不记试听。':'两版均已完整播放。';
 tell('play-proof',text+(draft.witness===null?' 尚未写入 A − B 的差异证据。':''));
}
function stop(){
 token++;cancelAnimationFrame(frame);active=null;transport.stop();
 tell('playhead','共用时间尺待命。');proof();paint();
}
function hideResult(){
 refs.result.hidden=true;refs.result.replaceChildren();delete refs.result.dataset.passed;delete refs.result.dataset.modality;
}
function invalidate(){
 stop();revision++;proofs.clear();hideResult();proof();
}
function cueBundle(){
 const wi=val(refs['witness-index']),wv=refs['witness-voice'].value,wd=val(refs['witness-delta']);
 return Number.isInteger(wi)&&wi>=1&&wi<=3&&['low','middle'].includes(wv)&&Number.isInteger(wd)&&Math.abs(wd)<=12
  ?{index:wi,voice:wv,delta:wd}:null;
}
function witnessButton(){
 const w=cueBundle(),old=draft.witness;
 refs['witness-commit'].disabled=!w||Boolean(old&&old.index===w.index&&old.voice===w.voice&&old.delta===w.delta);
}
function writeOut(){
 const fragment=document.createDocumentFragment();
 for(const k of takes){
  const head=document.createElement('h3'),list=document.createElement('ol');head.textContent=label[k];
  for(let i=0;i<4;i++){
   const li=document.createElement('li'),part=i===0?study.anchor:[draft[k].low[i-1],draft[k].middle[i-1],draft.top[i-1]];
   li.dataset.take=k;li.dataset.index=String(i);
   voices.forEach((v,j)=>{if(part[j]!==null)li.dataset[v]=String(part[j]);});
   li.textContent=pos(i)+'：'+part.map((m,j)=>label[voices[j]]+' '+named(m)).join('，')
    +'；第 '+(study.startTicks[i]+1)+' 格起，'+study.lengthTicks[i]+' 格'+(i===0?'（固定起点）':'')+'。';
   list.append(li);
  }
  fragment.append(head,list);
 }
 const p=document.createElement('p');
 p.textContent=draft.witness?'已写证据：'+pos(draft.witness.index)+'，'+label[draft.witness.voice]+'，A − B = '+signed(draft.witness.delta)+' 半音。':'差异证据未写。';
 fragment.append(p);refs.draft.replaceChildren(fragment);
}
function sync(){
 take.value=selectedTake;voice.value=selectedVoice;index.value=String(selectedIndex);pitch.value=preview===null?'':String(preview);
 refs.commit.disabled=preview===null||preview===stored();refs.clear.disabled=stored()===null;
 witnessButton();paint();
}
function choose(next){
 if(!['guide','transfer'].includes(next))return;
 id=next;study=getStudy(next);draft=emptyDraft(id);selectedTake='strict';selectedVoice='low';selectedIndex=1;preview=null;
 for(const b of cases)b.setAttribute('aria-pressed',String(b.dataset.study===id));
 options(take,takes.map(k=>[k,label[k]]),'strict');options(voice,voices.map(k=>[k,label[k]]),'low');
 options(index,editPositions,1);options(refs.scope,scopes.map(k=>[k,label[k]]),'all');
 const [lo,hi]=study.pitchRange;
 options(pitch,[[null,'待选'],...Array.from({length:hi-lo+1},(_,i)=>[lo+i,named(lo+i)])],null);
 options(refs['witness-index'],[[null,'待选'],...editPositions],null);
 options(refs['witness-voice'],[[null,'待选'],['low',label.low],['middle',label.middle]],null);
 options(refs['witness-delta'],[[null,'待选'],...Array.from({length:25},(_,i)=>[i-12,signed(i-12)])],null);
 const describe=k=>label[k]+' '+study.ranges[k].map(named).join(' 至 ');
 tell('summary',study.title+'，'+study.meter+'，每格 '+study.tickMs+' 毫秒。'+study.brief+
  ' 本案为 '+study.scale.name+'，共用上声部每站'+(study.direction==='up'?'上行':'下行')+' 1 至 2 个音阶级数。选音池：'+study.topOptions.map(named).join('、')+'。'+
  voices.map(describe).join('；')+'。固定低音 '+named(study.pedalMidi)+' 跨全段。');
 invalidate();writeOut();sync();tell('status','选择站和声部，再写入音高。第 1 站的三音和固定低音不编辑。');
}
function select(k,v,i){
 if(!takes.includes(k)||!voices.includes(v)||!Number.isInteger(i)||i<1||i>3)return;
 selectedTake=k;selectedVoice=v;selectedIndex=i;preview=stored();sync();
 tell('status','已选 '+pos(i)+' · '+(v==='top'?label.top:label[k]+' '+label[v])+'，未写入。');
}
function author(value){
 const action=selectedVoice==='top'?{type:'top',index:selectedIndex,value}:
  {type:'voice',take:selectedTake,voice:selectedVoice,index:selectedIndex,value};
 const old=draft,next=update(id,draft,action);
 if(!next||next===old)return;
 draft=next;preview=stored();
 if(old.witness!==null){refs['witness-index'].value='';refs['witness-voice'].value='';refs['witness-delta'].value='';}
 invalidate();writeOut();sync();
 tell('status',value===null?'已清除该音，不会替补。':'已写入该音；未自动播放。');
}
function saveWitness(){
 const w=cueBundle();if(!w)return;
 const next=update(id,draft,{type:'witness',index:w.index,voice:w.voice,value:w.delta});
 if(!next||next===draft)return;
 draft=next;hideResult();writeOut();sync();proof();tell('status','已写入差异证据；核对前不会提示方向是否正确。');
}
function advance(run){
 if(active!==run)return;
 const at=run.clock();
 if(!Number.isFinite(at)||document.hidden){stop();tell('status','呈现中断。');return;}
 if(at<0){run.picture=null;tell('playhead','等待共用时间起点。');}
 else if(at>=run.plan.durationMs){
  const complete=run.ready&&run.seen.size===run.plan.events.length;
  if(complete)proofs.set(run.take,{revision:run.revision,visual:run.visual});
  stop();tell('status',complete?'当前这一版已完整呈现。':run.plan.scope!=='all'?'完成单独声部试听；不替代整版。':'当前草稿未完成；这次不计整版证据。');return;
 }else{
  run.picture={take:run.take,scope:run.plan.scope,elapsedMs:at,plan:run.plan,visual:run.visual};
  const events=run.plan.events.filter(e=>at>=e.atMs&&at<e.atMs+e.durationMs);
  for(const e of events)run.seen.add(e.id);
  tell('playhead',label[run.take]+' · 第 '+(Math.floor(at/study.tickMs)+1)+' 格：'+
   (events.length?events.map(e=>label[e.voice]+' '+named(e.midi)).join('、'):'休止')+'。'+(run.visual?'静默呈现。':''));
 }
 paint();frame=requestAnimationFrame(()=>advance(run));
}
async function play(k){
 const plan=auditionPlan(id,draft,k,refs.scope.value);
 if(!plan?.events.length){tell('status','这个范围尚无可呈现的音。');return;}
 stop();const stamp=token,v=visual.checked,run={plan,take:k,visual:v,revision,picture:null,seen:new Set(),ready:plan.scope==='all'&&grade(id,draft).complete};
 active=run;proof();tell('status',v?'按实时时间呈现，不记试听。':'正在开启声音…');
 try{
  if(v){const at=performance.now();run.clock=()=>performance.now()-at;}
  else{
   const result=await transport.start(plan);
   if(active!==run||token!==stamp)return;if(!result)throw Error('No valid voicing plan');
   run.clock=result.elapsedMs;
  }
  if(active!==run||token!==stamp||document.hidden){if(active===run)stop();return;}
  advance(run);
 }catch{if(active===run){stop();tell('status','声音不可用。可重试或主动选择只看。');}}
}
function check(){
 if(refs.check.disabled)return;
 const g=grade(id,draft),head=document.createElement('h3'),list=document.createElement('ul'),p=document.createElement('p');
 head.textContent=(visual.checked?'写法核对':'软件声响核对')+' · '+(g.passed?'符合本次和弦平移练习':'继续调整');
 for(const [k,text] of Object.entries({path:'共用上声部的方向与级进',range:'逐声部音区',order:'下、中、上各自的顺序',strictMotion:'A 按各声部的相同半音数平移',scaleMotion:'B 按各声部的相同音阶级数平移',witness:'A − B 差异证据'})){
  const n=document.createElement('li');n.textContent=text+'：'+(g[k]?'符合':'需调整');list.append(n);
 }
 p.textContent='证据核对的是当前写法。不同规则有时给出同样的和弦，零差异不构成本题所需的证据。';
 const e=refs.result;e.replaceChildren(head,list,p);e.hidden=false;e.dataset.passed=String(g.passed);e.dataset.modality=visual.checked?'visual':'audio';
 head.tabIndex=-1;head.focus({preventScroll:true});head.scrollIntoView({block:'nearest'});
}
for(const c of cases)c.addEventListener('click',()=>{if(c.dataset.study!==id)choose(c.dataset.study);});
take.addEventListener('change',()=>select(take.value,selectedVoice,selectedIndex));
voice.addEventListener('change',()=>select(selectedTake,voice.value,selectedIndex));
index.addEventListener('change',()=>select(selectedTake,selectedVoice,val(index)));
pitch.addEventListener('change',()=>{preview=val(pitch);sync();tell('status','只预选音高，未写入。');});
refs.commit.addEventListener('click',()=>{if(!refs.commit.disabled)author(preview);});
refs.clear.addEventListener('click',()=>author(null));
for(const k of ['witness-index','witness-voice','witness-delta'])refs[k].addEventListener('change',witnessButton);
refs['witness-commit'].addEventListener('click',saveWitness);
for(const k of takes)refs['play-'+k].addEventListener('click',()=>void play(k));
refs.stop.addEventListener('click',()=>{stop();tell('status','已停止；未完成的这次不计入。');});
refs.check.addEventListener('click',check);refs.reset.addEventListener('click',()=>choose(id));
visual.addEventListener('change',invalidate);
canvas.addEventListener('click',e=>{
 if(active||!projection)return;const r=canvas.getBoundingClientRect();
 const hit=hitHarmonyPlaningStudio(projection,e.clientX-r.left,e.clientY-r.top);
 if(hit?.kind==='slot')select(hit.take,hit.voice,hit.index);
});
canvas.addEventListener('keydown',e=>{
 if(active||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();
 if(e.key==='ArrowLeft'||e.key==='ArrowRight')select(selectedTake,selectedVoice,(selectedIndex+(e.key==='ArrowLeft'?1:3))%3+1);
 else{
  const racks=[['strict','low'],['strict','middle'],[selectedTake,'top'],['scale','middle'],['scale','low']];
  const r=racks.findIndex(([k,v])=>v===selectedVoice&&(v==='top'||k===selectedTake));
  const next=racks[(r+(e.key==='ArrowUp'?4:1))%5];select(...next,selectedIndex);
 }
});
const leave=()=>{if(active){stop();tell('status','离开页面，声音已停止。');}};
window.addEventListener('pagehide',leave);document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
function prefs(){canvas.hidden=!ctx||forced.matches;refs.fallback.hidden=!canvas.hidden;if(el('stage-keys'))el('stage-keys').hidden=canvas.hidden;paint();}
forced.addEventListener('change',prefs);reduce.addEventListener('change',paint);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);else window.addEventListener('resize',paint);
prefs();choose('guide');
