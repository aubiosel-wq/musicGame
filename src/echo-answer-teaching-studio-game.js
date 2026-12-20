import {getStudy,emptyDraft,update,getCue,grade,auditionPlan} from './echo-answer-teaching-studio-model.js';
import {createEchoAnswerTransport} from './echo-answer-teaching-studio-audio.js';
import {projectEchoAnswerTeachingStudio,hitEchoAnswerTeachingStudio,drawEchoAnswerTeachingStudio} from './echo-answer-teaching-studio-scene.js';

const el=id=>document.getElementById('erl-'+id);
const tell=(id,s)=>{const n=el(id);if(n&&n.textContent!==s)n.textContent=s;};
const canvas=el('canvas'),visual=el('visual-only'),cases=[...document.querySelectorAll('[data-study]')];
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const names=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'],note=n=>names[n%12]+(Math.floor(n/12)-1);
const spot=i=>'第 '+(i+1)+' 格',part={call:'共同提示',a:'A 答句',b:'B 答句'};
const sNum=id=>el(id).value===''?null:Number(el(id).value);
const options=(id,rows,v=null)=>{const n=el(id);n.replaceChildren(...rows.map(([x,label])=>new Option(label,x??'')));n.value=v===null?'':String(v);};
let ctx;try{ctx=canvas.getContext('2d');}catch{}
try{visual.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{}
let id,study,draft,activeTake='a',selectedStart=0,shape,frame=0,active=null,epoch=0,rev=0;
const completeProof=new Set();
const transport=createEchoAnswerTransport(()=>{if(active){stop();tell('status','声音中断，这一次不计入。');}});
const selectedNote=()=>draft.answers[activeTake].find(x=>x.at===selectedStart)??null;
function paint(){
 if(!ctx||canvas.hidden||!study)return;
 const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
 if(w<2||h<2)return;
 const d=Math.min(Math.max(devicePixelRatio||1,1),1.5,1360/w),bw=Math.round(w*d),bh=Math.round(h*d);
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
 ctx.setTransform(d,0,0,d,0,0);
 const view={activeTake,selectedStart,draft,play:active?.picture??null,reducedMotion:reduced.matches};
 shape=projectEchoAnswerTeachingStudio(w,h,study,view);drawEchoAnswerTeachingStudio(ctx,shape,study,view);
}
function proof(){
 if(!draft)return;
 const missing=['call','a','b'].filter(x=>!completeProof.has(x));
 el('check').disabled=Boolean(active)||!grade(id,draft).complete||missing.length>0;
 el('stop').disabled=!active;
 tell('proof',(missing.length?'当前版本还需完整呈现：'+missing.map(x=>part[x]).join('、')+'。':'当前版本的共同提示和两份独立答句都已完整呈现。')+
  (visual.checked?' 仅静默呈现，不记试听。':''));
}
function stop(){
 epoch++;cancelAnimationFrame(frame);active=null;transport.stop();tell('playhead','等待呈现。');proof();paint();
}
function invalidate(){
 stop();rev++;completeProof.clear();
 const n=el('result');n.hidden=true;n.replaceChildren();delete n.dataset.passed;delete n.dataset.modality;
 proof();
}
function chosenPool(){
 return [...el('pool').querySelectorAll('input:checked')].map(n=>Number(n.value)).sort((a,b)=>a-b);
}
function offered(){
 const p=document.createElement('p'),c=getCue(id,draft);
 p.textContent='已写入的共同教案：'+(c.entry===null?'未指定进入':spot(c.entry)+'进入')+'，可用音 '+(c.offered.length?c.offered.map(note).join('、'):'未写')+
  '；固定结尾 '+note(c.home)+'，'+spot(c.landing[0])+' 至第 '+c.landing[1]+' 格。两份答句共享这一页。';
 el('cue-text').replaceChildren(p);
}
function showDraft(){
 const e=el('draft'),fragment=document.createDocumentFragment();
 for(const k of ['a','b']){
  const head=document.createElement('h3'),list=document.createElement('ol');
  head.textContent=part[k]+'（本人写入，不是自动生成）';
  if(!draft.answers[k].length){
   const li=document.createElement('li');li.textContent='没有写入音符。';list.append(li);
  }
  for(const n of draft.answers[k]){
   const v=document.createElement('li');v.dataset.take=k;v.dataset.start=String(n.at);v.dataset.midi=String(n.midi);v.dataset.length=String(n.length);
   v.textContent=spot(n.at)+' 起 · '+note(n.midi)+' · '+n.length+' 格。';list.append(v);
  }
  fragment.append(head,list);
 }
 e.replaceChildren(fragment);
}
function cueSync(){
 const e=sNum('entry'),p=chosenPool();
 el('write-cue').disabled=e===draft.entry&&String(p)===String(draft.pool);
}
function draftGates(){
 const n=selectedNote(),len=sNum('length'),m=sNum('pitch');
 el('write').disabled=len===null||m===null||Boolean(n&&n.length===len&&n.midi===m);
 el('erase').disabled=!n;
}
function select(k,i){
 if(!['a','b'].includes(k)||!Number.isInteger(i)||i<study.barTicks||i>=study.ticks)return;
 activeTake=k;selectedStart=i;const n=selectedNote();
 el('take').value=k;el('start').value=String(i);el('length').value=n?.length??'';el('pitch').value=n?.midi??'';
 draftGates();paint();tell('status','只定位 '+part[k]+' '+spot(i)+'，没有写入或播放。');
}
function choose(next){
 if(!['guide','transfer'].includes(next))return;
 id=next;study=getStudy(id);draft=emptyDraft(id);
 activeTake='a';selectedStart=study.barTicks;
 for(const b of cases)b.setAttribute('aria-pressed',String(b.dataset.study===id));
 options('entry',[[null,'尚未选择'],...study.entryOptions.map(i=>[i,spot(i)])],null);
 options('take',[['a',part.a],['b',part.b]],'a');
 options('start',Array.from({length:study.ticks-study.barTicks},(_,i)=>[i+study.barTicks,spot(i+study.barTicks)]),study.barTicks);
 options('length',[[null,'待选'],...study.lengthOptions.map(n=>[n,n+' 格'])],null);
 options('pitch',[[null,'待选'],...study.pitchOptions.map(n=>[n,note(n)])],null);
 const inputs=study.pitchOptions.map(n=>{
  const l=document.createElement('label'),i=document.createElement('input');
  i.type='checkbox';i.value=String(n);i.addEventListener('change',cueSync);l.append(i,document.createTextNode(' '+note(n)));return l;
 });
 const legend=document.createElement('legend');legend.textContent='允许使用的音高';el('pool').replaceChildren(legend,...inputs);
 invalidate();offered();showDraft();draftGates();cueSync();paint();
 tell('brief',study.title+' · '+study.meter+'。先听固定提示，写一页只规定进入、可用音和结尾的教案；再亲自写两份不同答句。结尾固定 '+note(study.home)+'，两份都要留出不同的中间想法。');
 tell('status','选择某张桌子不决定播放范围；本游戏不会生成学生答句。');
}
function adopt(next,status){
 if(!next){tell('status','没有写入：该音越界或与原稿音符相叠。');return;}
 if(JSON.stringify(next)===JSON.stringify(draft))return;
 draft=next;invalidate();offered();showDraft();draftGates();cueSync();paint();tell('status',status);
}
function advance(run){
 if(active!==run)return;
 const t=run.clock();
 if(!Number.isFinite(t)||document.hidden){stop();tell('status','呈现中断。');return;}
 if(t<0){run.picture=null;tell('playhead','等待公共时间起点。');}
 else if(t>=run.plan.durationMs){
  const ok=run.frames>1&&run.last>=run.plan.durationMs-210&&run.gap<=350&&run.revision===rev;
  if(ok)completeProof.add(run.scope);
  stop();tell('status',ok?'当前这一项已完整呈现。':'未取得完整呈现。');return;
 }else{
  run.gap=Math.max(run.gap,run.frames?t-run.last:t);run.last=t;run.frames++;
  run.picture={scope:run.scope,plan:run.plan,elapsedMs:t,visual:run.visual};
  const i=Math.floor((t-run.plan.countMs)/study.tickMs);
  tell('playhead',part[run.scope]+' · '+(i<0?'公共预备':i<study.ticks?spot(i):'收束')+(run.visual?' · 静默呈现':''));
 }
 paint();frame=requestAnimationFrame(()=>advance(run));
}
async function play(scope){
 const plan=auditionPlan(id,draft,scope);
 if(!plan||scope!=='call'&&!plan.events.some(e=>e.role==='answer')){
  tell('status','这份答句没有实际写入的音。可先选共同提示。');return;
 }
 stop();const stamp=epoch,v=visual.checked,
  run={scope,plan,visual:v,revision:rev,picture:null,frames:0,last:0,gap:0};
 active=run;proof();tell('status',v?'只呈现时间，不播放声音。':'准备播放明确选中的范围。');
 try{
  if(v){const t=performance.now();run.clock=()=>performance.now()-t;}
  else{
   const receipt=await transport.start(plan);
   if(active!==run||epoch!==stamp)return;
   if(!receipt)throw Error('No valid plan');run.clock=receipt.elapsedMs;
  }
  if(active!==run||epoch!==stamp||document.hidden){if(active===run)stop();return;}
  advance(run);
 }catch{if(active===run){stop();tell('status','声音不可用，可重试或使用明确标注的静默模式。');}}
}
function check(){
 if(el('check').disabled)return;
 const g=grade(id,draft),r=el('result'),h=document.createElement('h3'),list=document.createElement('ul');
 h.textContent=(visual.checked?'静默写法核对':'本地合成与写法核对')+' · '+(g.passed?'符合共同提示练习':'继续调整');
 for(const [label,ok] of [['共同教案留出两类非主音选择',g.openPrompt],['A 的入点、音集、结尾和实际句形',g.a.passed],
   ['B 的入点、音集、结尾和实际句形',g.b.passed],['两份答句确实在中间出现不同起音／音高',g.different]]){
  const n=document.createElement('li');n.textContent=label+'：'+(ok?'符合':'需调整');list.append(n);
 }
 const p=document.createElement('p');p.textContent='核对的是本人写的两个草稿，不是生成答句、学生现场即兴或教学能力认证。';
 r.replaceChildren(h,list,p);r.hidden=false;r.dataset.passed=String(g.passed);r.dataset.modality=visual.checked?'visual':'audio';
 h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});
}
for(const b of cases)b.addEventListener('click',()=>{if(b.dataset.study!==id)choose(b.dataset.study);});
el('entry').addEventListener('change',cueSync);
el('write-cue').addEventListener('click',()=>{
 const a=update(id,draft,{type:'entry',value:sNum('entry')});
 adopt(update(id,a,{type:'pool',pitches:chosenPool()}),'一份部分提示已写入，共同用于 A 与 B；没有补写答句。');
});
el('take').addEventListener('change',()=>select(el('take').value,selectedStart));
el('start').addEventListener('change',()=>select(activeTake,sNum('start')));
for(const k of ['pitch','length'])el(k).addEventListener('change',draftGates);
el('write').addEventListener('click',()=>adopt(update(id,draft,{type:'put',answer:activeTake,at:selectedStart,length:sNum('length'),midi:sNum('pitch')}),'已写入选中答句，不自动试听。'));
el('erase').addEventListener('click',()=>adopt(update(id,draft,{type:'erase',answer:activeTake,at:selectedStart}),'已擦除选中位置。'));
for(const k of ['call','a','b'])el('play-'+k).addEventListener('click',()=>void play(k));
el('stop').addEventListener('click',()=>{stop();tell('status','已停止，未完整呈现不计。');});
el('check').addEventListener('click',check);el('reset').addEventListener('click',()=>choose(id));visual.addEventListener('change',invalidate);
canvas.addEventListener('click',e=>{
 if(!shape)return;const r=canvas.getBoundingClientRect(),h=hitEchoAnswerTeachingStudio(shape,e.clientX-r.left,e.clientY-r.top);
 if(h?.kind==='take')select(h.value,selectedStart);
 if(h?.kind==='position')select(h.take??activeTake,h.value);
});
canvas.addEventListener('keydown',e=>{
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
 e.preventDefault();const n=study.ticks-study.barTicks;
 select(activeTake,study.barTicks+(selectedStart-study.barTicks+n+(e.key==='ArrowRight'?1:-1))%n);
});
function prefs(){canvas.hidden=!ctx||forced.matches;if(el('fallback'))el('fallback').hidden=!canvas.hidden;if(el('stage-keys'))el('stage-keys').hidden=canvas.hidden;paint();}
forced.addEventListener('change',prefs);reduced.addEventListener('change',paint);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);else window.addEventListener('resize',paint);
const leave=()=>{if(active){stop();tell('status','离开页面，回放停止。');}};
window.addEventListener('pagehide',leave);document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
prefs();choose('guide');
