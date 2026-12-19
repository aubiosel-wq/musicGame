import {getStudy,emptyDraft,update,grade,auditionPlan} from './spectral-voicing-studio-model.js';
import {createSpectralVoicingTransport} from './spectral-voicing-studio-audio.js';
import {projectSpectralVoicingStudio,hitSpectralVoicingStudio,drawSpectralVoicingStudio} from './spectral-voicing-studio-scene.js';
const $=id=>document.getElementById('sva-'+id),tell=(id,s)=>{const n=$(id);if(n&&n.textContent!==s)n.textContent=s;};
const canvas=$('canvas'),seat=$('voice'),partial=$('partial'),pitch=$('pitch'),cents=$('cents'),visual=$('visual-only');
const modes=[...document.querySelectorAll('[data-study]')],reduce=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
let ctx;try{ctx=canvas.getContext('2d');}catch{/* native controls remain */}
try{visual.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{/* optional preference */}
let id='guide',study,draft,selectedVoice=0,chosen={partial:null,midi:null,cents:null};
let projection,version=0,epoch=0,active=null,frame=0,referenceProof=null,draftProof=null;
const audio=createSpectralVoicingTransport(()=>{if(active){stop();tell('status','声音中断；这次呈现没有记入核对。');}});
const names=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const title=n=>n===null?'未写':names[n%12]+(Math.floor(n/12)-1);
const cent=n=>n===null?'未写':(n>0?'+':'')+n+' 音分';
const frequency=(n,c)=>440*2**(((n-69)+c/100)/12);
const opts=(node,entries,value=null)=>{
 node.replaceChildren(...entries.map(([k,label])=>new Option(label,k===null?'':String(k))));node.value=value===null?'':String(value);
};
const parse=node=>node.value===''?null:Number(node.value);
function paint(){
 if(!ctx||canvas.hidden||!study)return;
 const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
 if(w<2||h<2)return;
 const ratio=Math.min(Math.max(devicePixelRatio||1,1),1.5,1280/w),bw=Math.round(w*ratio),bh=Math.round(h*ratio);
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
 ctx.setTransform(ratio,0,0,ratio,0,0);
 const view={selectedVoice,draft,play:active?.picture??null,reducedMotion:reduce.matches};
 projection=projectSpectralVoicingStudio(w,h,study,view);drawSpectralVoicingStudio(ctx,projection,study,view);
}
function proof(){
 if(!draft)return;
 const currentRef=referenceProof?.id===id&&referenceProof.visual===visual.checked;
 const currentDraft=draftProof?.version===version&&draftProof.visual===visual.checked;
 $('check').disabled=Boolean(active)||!grade(id,draft)?.complete||!currentRef||!currentDraft;
 $('stop').disabled=!active;
 tell('play-proof',currentRef&&currentDraft?(visual.checked?'两份计划都已呈现；只是看图，不记作试听。':'参考频谱和当前草稿都已完整播放。'):
  '核对前需完整呈现参考和当前草稿。只听基音或一对声音不能代替。');
}
function stop(){
 epoch++;cancelAnimationFrame(frame);active=null;audio.stop();tell('playhead','频谱尺待命。');proof();paint();
}
function invalid(ref=false){
 stop();version++;draftProof=null;if(ref)referenceProof=null;
 const r=$('result');r.hidden=true;r.replaceChildren();delete r.dataset.passed;delete r.dataset.modality;proof();
}
function writeOut(){
 const list=document.createElement('ol');
 for(const [i,e] of draft.voices.entries()){
  const li=document.createElement('li');li.dataset.voice=String(i);
  for(const k of ['partial','midi','cents'])if(e[k]!==null)li.dataset[k]=String(e[k]);
  const actual=e.midi!==null&&e.cents!==null?'；实际合成 '+frequency(e.midi,e.cents).toFixed(2)+' Hz':'';
  li.textContent=study.voices[i].label+'：'+(e.partial===null?'未声明分音':'第 '+e.partial+' 分音')+'；'+title(e.midi)+'；'+cent(e.cents)+actual;
  list.append(li);
 }
 $('draft').replaceChildren(list);
}
function sync(){
 seat.value=String(selectedVoice);partial.value=chosen.partial===null?'':String(chosen.partial);
 pitch.value=chosen.midi===null?'':String(chosen.midi);cents.value=chosen.cents===null?'':String(chosen.cents);
 const old=draft.voices[selectedVoice];
 $('commit').disabled=Object.values(chosen).some(v=>v===null)||Object.keys(chosen).every(k=>chosen[k]===old[k]);
 $('clear').disabled=Object.values(old).every(v=>v===null);
 $('compare').disabled=old.midi===null||old.cents===null;
 paint();
}
function choose(next){
 if(!['guide','transfer'].includes(next))return;
 id=next;study=getStudy(next);draft=emptyDraft(next);selectedVoice=0;chosen={partial:null,midi:null,cents:null};
 for(const m of modes)m.setAttribute('aria-pressed',String(m.dataset.study===id));
 opts(seat,study.voices.map(v=>[v.index,v.label+' · 目标第 '+v.targetPartial+' 分音']),0);
 opts(partial,[[null,'未预选'],...study.partials.map(n=>[n,'第 '+n+' 分音'])]);
 opts(pitch,[[null,'未预选'],...study.midiOptions.map(n=>[n,title(n)])]);
 if(cents.tagName==='SELECT')opts(cents,[[null,'未预选'],...study.centsOptions.map(n=>[n,cent(n)])]);
 else{cents.min=String(study.centsOptions[0]);cents.max=String(study.centsOptions.at(-1));cents.step='1';}
 tell('summary',study.title+'。'+study.brief+' 基音 '+study.fundamental.pitch+'；按谐波序数保留原来的八度与相对高低。');
 invalid(true);writeOut();sync();tell('status','先选声部及写法，按写入才改变；没有自动播放。');
}
function select(index){
 if(!Number.isInteger(index)||index<0||index>=study.voices.length)return;
 selectedVoice=index;chosen={...draft.voices[index]};sync();
 tell('status','已定位'+study.voices[index].label+'，预选不写入。');
}
function record(v){
 let next=draft;
 for(const k of ['partial','midi','cents'])next=update(id,next,{type:k,index:selectedVoice,value:v[k]});
 if(!next||next===draft)return;
 draft=next;invalid();writeOut();sync();tell('status',v.midi===null?'已清除当前声部，不会补音。':'已写入当前声部。没有自动播放。');
}
function advance(run){
 if(active!==run)return;
 const at=run.clock();
 if(!Number.isFinite(at)||document.hidden){stop();tell('status','呈现中断。');return;}
 if(at<0){run.picture=null;tell('playhead','等待原定起音。');}
 else if(at>=run.plan.durationMs){
  const complete=run.seen.size===run.plan.events.length;
  if(complete&&run.scope==='reference')referenceProof={id,visual:run.visual};
  if(complete&&run.scope==='draft'&&run.eligible)draftProof={version:run.version,visual:run.visual};
  stop();tell('status',complete?'这一次的计划已完整呈现。':'没有取得本次计划的完整呈现。');return;
 }else{
  run.picture={scope:run.scope,elapsedMs:at,plan:run.plan,visual:run.visual};
  const now=run.plan.events.filter(e=>at>=e.atMs&&at<e.endMs);
  for(const e of now)run.seen.add(e.id);
  const spoken=run.scope==='reference'?'正在呈现参考：'+now.map(e=>'第 '+e.partial+' 分音').join('、')+'。不公布写法。':
   run.scope==='compare'?(run.visual?'静默对照：两条计划同起同止，不记试听。':'参考和写入的两个声音同时起奏并叠放。此处不公布参考音高。'):
   run.scope==='fundamental'?'正在呈现固定基音。':
   now.map(e=>study.voices[e.index]?.label+' '+title(e.midi)+' '+cent(e.cents)).join('、')+' 正在呈现。';
  tell('playhead',now.length?spoken:'当前为无声段。');
 }
 paint();frame=requestAnimationFrame(()=>advance(run));
}
async function play(scope){
 const plan=auditionPlan(id,draft,scope,scope==='compare'?selectedVoice:undefined),v=visual.checked;
 if(!plan?.events?.length){tell('status','暂无可呈现的写法。请先写入当前声部。');return;}
 stop();const token=epoch,run={plan,scope,visual:v,version,picture:null,seen:new Set(),
  eligible:grade(id,draft)?.complete===true};
 active=run;proof();tell('status',v?'按计划呈现，不记试听。':'正在开启声音…');
 try{
  if(v){const t0=performance.now();run.clock=()=>performance.now()-t0;}
  else{
   const result=await audio.start(plan);
   if(active!==run||epoch!==token)return;if(!result)throw Error('No valid spectral plan');run.clock=result.elapsedMs;
  }
  if(active!==run||epoch!==token||document.hidden){if(active===run)stop();return;}
  advance(run);
 }catch{if(active!==run)return;stop();tell('status','声音不可用；可重试或主动改用仅看。');}
}
function check(){
 if($('check').disabled)return;
 const score=grade(id,draft),r=$('result'),h=document.createElement('h3'),l=document.createElement('ul'),p=document.createElement('p');
 h.textContent=(visual.checked?'写法核对':'软件声响核对')+' · '+(score.passed?'符合本题要求':'继续调整');
 for(const [name,ok] of [['声部声明的分音身份',score.partialIdentity],['最接近的平均律音与正确八度',score.register],
  ['音分的方向与修正',score.detuning],['实际合成的频率',score.frequency]]){
  const li=document.createElement('li');li.textContent=name+'：'+(ok?'符合':'需调整');l.append(li);
 }
 p.textContent='不同写法可能合成同一频率。本题仍要求以最近的平均律音作记谱基准。通过不证明能靠耳朵辨到音分精度。';
 r.replaceChildren(h,l,p);r.hidden=false;r.dataset.passed=String(score.passed);r.dataset.modality=visual.checked?'visual':'audio';
 h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});
}
for(const m of modes)m.addEventListener('click',()=>{if(m.dataset.study!==id)choose(m.dataset.study);});
seat.addEventListener('change',()=>select(parse(seat)));
for(const [name,node] of [['partial',partial],['midi',pitch],['cents',cents]])node.addEventListener('change',()=>{
 const value=parse(node);
 const allowed=name==='partial'?study.partials:name==='midi'?study.midiOptions:study.centsOptions;
 chosen={...chosen,[name]:allowed.includes(value)?value:null};sync();tell('status','已预选；按写入才改变草稿。');
});
for(const [key,step] of [['cents-down',-1],['cents-up',1]])$(key).addEventListener('click',()=>{
 const n=(chosen.cents??0)+step;
 if(study.centsOptions.includes(n)){chosen={...chosen,cents:n};sync();tell('status','已预选 '+cent(n)+'，按写入才改变当前声部。');}
});
$('commit').addEventListener('click',()=>{if(!$('commit').disabled)record(chosen);});
$('clear').addEventListener('click',()=>record({partial:null,midi:null,cents:null}));
for(const scope of ['fundamental','reference','draft'])$('play-'+scope).addEventListener('click',()=>void play(scope));
$('compare').addEventListener('click',()=>void play('compare'));
$('stop').addEventListener('click',()=>{stop();tell('status','已停止；未完成的这次不计入。');});
$('reset').addEventListener('click',()=>choose(id));$('check').addEventListener('click',check);
visual.addEventListener('change',()=>invalid(true));
canvas.addEventListener('click',e=>{
 if(active||!projection)return;
 const r=canvas.getBoundingClientRect(),hit=hitSpectralVoicingStudio(projection,e.clientX-r.left,e.clientY-r.top);
 if(hit?.kind==='voice')select(hit.value);
});
canvas.addEventListener('keydown',e=>{
 if(active||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();
 const n=study.voices.length;select(e.key==='Home'?0:e.key==='End'?n-1:(selectedVoice+(e.key==='ArrowLeft'?n-1:1))%n);
});
const leave=()=>{if(active){stop();tell('status','离开页面，声音已停止。');}};
window.addEventListener('pagehide',leave);document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
function prefs(){canvas.hidden=!ctx||forced.matches;$('fallback').hidden=!canvas.hidden;if($('stage-keys'))$('stage-keys').hidden=canvas.hidden;paint();}
forced.addEventListener('change',prefs);reduce.addEventListener('change',paint);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);else window.addEventListener('resize',paint);
prefs();choose('guide');
