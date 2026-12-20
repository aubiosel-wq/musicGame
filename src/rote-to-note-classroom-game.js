import {getStudy,emptyDraft,update,grade,auditionPlan} from './rote-to-note-classroom-model.js';
import {createRoteToNoteTransport} from './rote-to-note-classroom-audio.js';
import {projectRoteToNoteClassroom,hitRoteToNoteClassroom,drawRoteToNoteClassroom} from './rote-to-note-classroom-scene.js';
const el=id=>document.getElementById('rtc-'+id);
const say=(id,t)=>{const e=el(id);if(e&&e.textContent!==t)e.textContent=t;};
const canvas=el('canvas'),visual=el('visual-only'),cases=[...document.querySelectorAll('[data-study]')];
const reduce=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const kindName={attack:'起音',carry:'延续',rest:'休止'};
const scopeName={call:'听原始口令',pulse:'试听所选分组',readback:'回读自己写的谱'};
const pitchNames=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'],midi=n=>pitchNames[n%12]+(Math.floor(n/12)-1);
const at=t=>'第 '+(t+1)+' 格';
const span=n=>n+' 格';
const value=id=>el(id).value||null;
const num=id=>{const n=value(id);return n===null?null:Number(n);};
const options=(id,choices,to=null)=>{const n=el(id);n.replaceChildren(...choices.map(([v,label])=>new Option(label,v===null?'':String(v))));n.value=to===null?'':String(to);};
let ctx;try{ctx=canvas.getContext('2d');}catch{}
try{visual.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{}
let id,study,draft,selectedAt=0,selectedPulse=null,shape,active=null,frame=0,token=0,revision=0,referenceReady=false;
const ownProof=new Set(),assistedSeen=new Set();
const transport=createRoteToNoteTransport(()=>{if(active){stop();say('status','声音中断，这次不计入。');}});
const committed=()=>draft.tiles.find(t=>t.at===selectedAt)??null;
function paint(){
 if(!ctx||canvas.hidden||!study)return;
 const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
 if(w<2||h<2)return;
 const dpr=Math.min(Math.max(devicePixelRatio||1,1),1.5,1350/w),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
 ctx.setTransform(dpr,0,0,dpr,0,0);
 // The blind call is never passed to the view—not timing, events, or cursor.
 const view={draft,selectedAt,selectedPulse,play:active?.scope==='call'?null:active?.picture??null,reducedMotion:reduce.matches};
 shape=projectRoteToNoteClassroom(w,h,study,view);drawRoteToNoteClassroom(ctx,shape,study,view);
}
function proof(){
 if(!draft)return;
 const missing=['pulse','readback'].filter(k=>!ownProof.has(k));
 el('check').disabled=Boolean(active)||!referenceReady||missing.length>0||draft.pulse===null||draft.tiles.length===0;
 el('stop').disabled=!active;const reviewStop=el('stop-review');if(reviewStop)reviewStop.disabled=!active;
 el('play-call').disabled=visual.checked;
 el('score-assist').hidden=!visual.checked;
 say('play-proof',(!referenceReady?(visual.checked?'先主动打开读谱辅助。':'需要完整听过这一题的原始口令。'):'参考已准备。')+
  (missing.length?' 当前草稿还需要完整呈现：'+missing.map(k=>scopeName[k]).join('、')+'。':' 当前草稿的分组与写谱已分别完整呈现。')+
  (visual.checked?' 只记读谱辅助，不记听过。':assistedSeen.has(id)?' 本页已查看过这一题的读谱辅助。':''));
}
function stop(){
 token++;cancelAnimationFrame(frame);active=null;transport.stop();
 say('playhead','等待下一次呈现。');proof();paint();
}
function hideResult(){
 const n=el('result');n.hidden=true;n.replaceChildren();delete n.dataset.passed;delete n.dataset.modality;delete n.dataset.assistedSeen;
}
function clearReference(){
 const e=el('reference');e.hidden=true;e.replaceChildren();referenceReady=false;
}
function invalidateDraft(){
 stop();revision++;ownProof.clear();hideResult();proof();
}
function pulseSync(){
 el('pulse').value=selectedPulse===null?'':String(selectedPulse);
 el('write-pulse').disabled=selectedPulse===null||selectedPulse===draft.pulse;
 el('clear-pulse').disabled=draft.pulse===null;
}
function tileSync(){
 const k=value('kind'),len=num('ticks'),p=num('midi');
 el('midi').disabled=k!=='attack';
 const prev=committed(),same=prev&&prev.kind===k&&prev.ticks===len&&(k!=='attack'||prev.midi===p);
 el('write-tile').disabled=!(k&&len&&(k!=='attack'||p!==null))||Boolean(same);
 el('clear-tile').disabled=!prev;
}
function loadTile(){
 const prev=committed();el('at').value=String(selectedAt);
 el('kind').value=prev?.kind??'';el('ticks').value=prev?.ticks??'';el('midi').value=prev?.midi??'';
 tileSync();paint();
}
function showDraft(){
 const n=el('draft'),p=document.createElement('p'),list=document.createElement('ol'),cover=Array(study.ticks).fill(null);
 p.textContent='我的脉冲分组：'+(draft.pulse===null?'未写':draft.pulse+' 格一拍')+'。';
 for(const t of draft.tiles)for(let i=t.at;i<t.at+t.ticks;i++)cover[i]=t;
 for(const [i,t] of cover.entries()){
  const row=document.createElement('li');row.dataset.tick=String(i);
  if(!t){row.textContent=at(i)+'：空白，未写。';}
  else{
   row.dataset.kind=t.kind;row.dataset.origin=String(t.at);
   row.textContent=at(i)+'：'+(i===t.at?kindName[t.kind]+(t.kind==='attack'?' '+midi(t.midi):'')+'，'+span(t.ticks):'同一张 '+kindName[t.kind]+' 卡仍在延续')+'。';
  }
  list.append(row);
 }
 n.replaceChildren(p,list);
}
function selectAt(i){
 if(!Number.isInteger(i)||i<0||i>=study.ticks)return;
 selectedAt=i;loadTile();say('status','只定位 '+at(i)+'，未写入。');
}
function choose(next){
 if(!['guide','transfer'].includes(next))return;
 id=next;study=getStudy(next);draft=emptyDraft(next);selectedAt=0;selectedPulse=null;
 for(const t of cases)t.setAttribute('aria-pressed',String(t.dataset.study===next));
 options('pulse',[[null,'待选'],...study.pulseOptions.map(n=>[n,n+' 格一拍'])],null);
 options('at',Array.from({length:study.ticks},(_,i)=>[i,at(i)]),0);
 options('kind',[[null,'待选'],...Object.entries(kindName)],null);
 options('ticks',[[null,'待选'],...study.spanOptions.map(n=>[n,span(n)])],null);
 options('midi',[[null,'待选'],...Array.from({length:study.pitchMax-study.pitchMin+1},(_,i)=>{
  const n=study.pitchMin+i;return [n,midi(n)];
 })],null);
 say('brief',study.title+' · '+study.meter+' · 共两小节。先听口令，再写你听到的起音、延续与休止。这里要求在拍界前结束一张卡，跨过时另写延续卡；把没有声音的位置写成休止，不留空格。');
 clearReference();invalidateDraft();showDraft();pulseSync();loadTile();proof();
 say('status','可先听原始口令。看位置或选分组不会自动写入或播放。');
}
function adopt(action,status){
 const next=update(id,draft,action);
 if(!next){say('status','这张卡超出范围或与已有卡重叠；原稿保留。');return;}
 if(JSON.stringify(next)===JSON.stringify(draft))return;
 draft=next;invalidateDraft();showDraft();pulseSync();loadTile();say('status',status);
}
function assistedPrompt(){
 if(!visual.checked||active)return;
 const count=auditionPlan(id,null,'call'),n=el('reference'),head=document.createElement('h3'),list=document.createElement('ul');
 head.textContent='读谱辅助 · 明示原始口令（不是听辨）';
 const rows=Array(study.ticks).fill('休止');
 for(const e of count.events.filter(x=>x.role==='phrase')){
  const length=e.durationMs/study.tickMs;
  rows[e.atTick]='新起 '+midi(e.midi);
  for(let i=1;i<length;i++)rows[e.atTick+i]='延续 '+midi(e.midi);
 }
 for(const [i,label] of rows.entries()){const r=document.createElement('li');r.textContent=at(i)+'：'+label+'。';list.append(r);}
 n.replaceChildren(head,list);n.hidden=false;assistedSeen.add(id);referenceReady=true;proof();say('status','已打开读谱辅助，这不是独立听辨。');
}
function advance(run){
 if(active!==run)return;
 const now=run.clock();
 if(!Number.isFinite(now)||document.hidden){stop();say('status','呈现中断。');return;}
 if(now<0){
  run.picture=null;say('playhead',run.scope==='call'?'准备播放完整口令。':'等待正式起点。');
 }else if(now>=run.plan.durationMs){
  const continuous=run.frames>1&&run.last>=run.plan.durationMs-200&&run.maxGap<=350;
  if(continuous&&run.revision===revision){
   if(run.scope==='call'&&!run.visual)referenceReady=true;
   else if(run.scope!=='call')ownProof.add(run.scope);
  }
  stop();say('status',continuous?'这个范围已完整呈现。':'没有完整呈现，未计这次。');return;
 }else{
  run.maxGap=Math.max(run.maxGap,run.frames?now-run.last:now);run.frames++;run.last=now;
  if(run.scope==='call'){
   run.picture=null;say('playhead','原始口令播放中；谱面保持不显示答案。');
  }else{
   run.picture={scope:run.scope,plan:run.plan,elapsedMs:now,visual:run.visual};
   const tick=Math.floor((now-run.plan.countMs)/study.tickMs);
   say('playhead',(tick<0?'公共预备':tick>=study.ticks?'呈现收束':at(tick))+' · '+scopeName[run.scope]+(run.visual?' · 静默呈现':''));
  }
 }
 if(run.scope!=='call')paint();
 frame=requestAnimationFrame(()=>advance(run));
}
async function play(k){
 if(k==='call'&&visual.checked)return;
 if(k==='pulse'&&draft.pulse===null){say('status','先写入你的脉冲分组。');return;}
 if(k==='readback'&&draft.tiles.length===0){say('status','先写入至少一张谱卡。');return;}
 const plan=auditionPlan(id,k==='call'?null:draft,k);
 if(!plan)return;
 if(k!=='call'&&!plan.events.some(e=>e.role===(k==='pulse'?'pulse':'phrase'))){
  say('status','这一范围只有预备，尚没有可以回读的实际节点。');return;
 }
 stop();const stamp=token,v=visual.checked;
 const run={scope:k,plan,visual:v,revision,picture:null,frames:0,last:0,maxGap:0,clock:null};
 active=run;proof();say('status',v?'按写下的时间静默呈现。':'准备声音。');
 try{
  if(v){const t=performance.now();run.clock=()=>performance.now()-t;}
  else{
   const a=await transport.start(plan);
   if(active!==run||token!==stamp)return;
   if(!a)throw Error('Invalid rehearsal');
   run.clock=a.elapsedMs;
  }
  if(active!==run||token!==stamp||document.hidden){if(active===run)stop();return;}
  advance(run);
 }catch{if(active===run){stop();say('status','声音不可用，可重试；读谱辅助是另一种明确标注的练法。');}}
}
function check(){
 if(el('check').disabled)return;
 const g=grade(id,draft),n=el('result'),h=document.createElement('h3'),list=document.createElement('ul');
 h.textContent=(visual.checked?'读谱辅助核对':'软件听奏与写谱核对')+' · '+(g.passed?'符合本题':'继续修改');
 for(const [key,label] of Object.entries({pulse:'实际拍组',coverage:'实际写出休止，不留空',notation:'写出拍界',links:'延续前已有相接音',attacks:'实际新起音的位置',sounding:'实际响的音高与时值'})){
  const r=document.createElement('li');r.textContent=label+'：'+(g[key]?'符合':'需调整');list.append(r);
 }
 const bound=document.createElement('p');bound.textContent=(assistedSeen.has(id)?'本页曾打开本题的读谱辅助。':'')+'这是本题的写法与合成核对，不代表独立听辨或课堂学习的验收。';
 n.replaceChildren(h,list,bound);n.hidden=false;n.dataset.passed=String(g.passed);n.dataset.modality=visual.checked?'score-assisted':'audio';n.dataset.assistedSeen=String(assistedSeen.has(id));
 h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});
}
for(const button of cases)button.addEventListener('click',()=>{if(button.dataset.study!==id)choose(button.dataset.study);});
el('pulse').addEventListener('change',()=>{selectedPulse=num('pulse');pulseSync();paint();say('status','只预选脉冲，未写入。');});
el('write-pulse').addEventListener('click',()=>adopt({type:'pulse',value:selectedPulse},'已写入自己的分组；不自动播。'));
el('clear-pulse').addEventListener('click',()=>{selectedPulse=null;adopt({type:'pulse',value:null},'已清除分组。');});
el('at').addEventListener('change',()=>selectAt(num('at')));
for(const k of ['kind','ticks','midi'])el(k).addEventListener('change',tileSync);
el('write-tile').addEventListener('click',()=>{
 const kind=value('kind'),a={type:'tile',at:selectedAt,ticks:num('ticks'),kind};if(kind==='attack')a.midi=num('midi');
 adopt(a,'已写入这张谱卡；不自动播。');
});
el('clear-tile').addEventListener('click',()=>adopt({type:'erase',at:selectedAt},'已清空这张谱卡，不是写下休止。'));
for(const k of ['call','pulse','readback'])el('play-'+k).addEventListener('click',()=>void play(k));
const manualStop=()=>{stop();say('status','已停止，未完整呈现的本次不计入。');};
el('stop').addEventListener('click',manualStop);el('stop-review')?.addEventListener('click',manualStop);
el('score-assist').addEventListener('click',assistedPrompt);el('check').addEventListener('click',check);el('reset').addEventListener('click',()=>choose(id));
visual.addEventListener('change',()=>{clearReference();invalidateDraft();proof();});
canvas.addEventListener('click',e=>{
 if(!shape)return;const r=canvas.getBoundingClientRect(),h=hitRoteToNoteClassroom(shape,e.clientX-r.left,e.clientY-r.top);
 if(h?.kind==='position')selectAt(h.value);
 else if(h?.kind==='pulse'){selectedPulse=h.value;pulseSync();paint();say('status','只预选脉冲，未写入。');}
});
canvas.addEventListener('keydown',e=>{
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
 e.preventDefault();selectAt((selectedAt+study.ticks+(e.key==='ArrowRight'?1:-1))%study.ticks);
});
function prefs(){canvas.hidden=!ctx||forced.matches;el('fallback').hidden=!canvas.hidden;if(el('stage-keys'))el('stage-keys').hidden=canvas.hidden;paint();}
forced.addEventListener('change',prefs);reduce.addEventListener('change',paint);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);else window.addEventListener('resize',paint);
const leave=()=>{if(active){stop();say('status','离开页面，声音已停止。');}};
window.addEventListener('pagehide',leave);document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
prefs();choose('guide');
