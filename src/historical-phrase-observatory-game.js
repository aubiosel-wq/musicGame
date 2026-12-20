import {getStudy,emptyDraft,update,grade,auditionPlan,readAnchor} from './historical-phrase-observatory-model.js';
import {createHistoricalPhraseTransport} from './historical-phrase-observatory-audio.js';
import {projectHistoricalPhraseObservatory,hitHistoricalPhraseObservatory,drawHistoricalPhraseObservatory} from './historical-phrase-observatory-scene.js';

const el=id=>document.getElementById('hpo-'+id);
const say=(id,s)=>{const n=el(id);if(n&&n.textContent!==s)n.textContent=s;};
const canvas=el('canvas'),selectedInput=el('candidate'),slotInput=el('pin-slot'),visual=el('visual-only');
const modes=[...document.querySelectorAll('[data-study]')],reduced=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const hand={all:'双手',right:'右手谱表',left:'左手谱表'};
const CASES=['guide','transfer'], PAGE=4;
const PITCHES=['C','D♭','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const spelling=n=>n===null?'未选':(n%12===1&&study?.id==='transfer'?'C♯':PITCHES[n%12])+(Math.floor(n/12)-1);
const pairs=(n,a,v)=>{n.replaceChildren(...a.map(([id,name])=>new Option(name,id??'')));n.value=v??'';};
const value=n=>n.value||null;
let ctx;try{ctx=canvas.getContext('2d');}catch{/* include native score controls */}
try{visual.checked=JSON.parse(localStorage.getItem('overtone-academy-v1'))?.muted===true;}catch{}
let id,study,draft,score,selectedCandidate=null,range='full',zoomAnchor=null,markerPage=0,projection;
let epoch=0,rev=0,active=null,frame=0,controls;
const receipt=new Set();
const audio=createHistoricalPhraseTransport(()=>{if(active){stop();say('status','声音中断；这次不算完整呈现。');}});
const anchorBy=k=>study?.anchors.find(a=>a.id===k);
const position=k=>anchorBy(k)?.label??'未标记';
function paint(){
 if(!ctx||canvas.hidden||!study)return;
 const rect=canvas.getBoundingClientRect(),w=Math.round(rect.width),h=Math.round(rect.height);
 if(w<2||h<2)return;
 const dpr=Math.min(Math.max(devicePixelRatio||1,1),1.5,1350/w),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const c=range==='window'&&zoomAnchor?auditionPlan(id,'all',zoomAnchor):null;
 const view={range,window:c?{startTick:c.startTick,endTick:c.endTick}:null,markerPage,selectedCandidate,pins:draft.markers,score,
   play:active?.picture??null,reducedMotion:reduced.matches};
 projection=projectHistoricalPhraseObservatory(w,h,study,view);drawHistoricalPhraseObservatory(ctx,projection,study,view);
}
function clearGrade(){
 const n=el('result');n.replaceChildren();n.hidden=true;delete n.dataset.passed;delete n.dataset.modality;
}
function proof(){
 if(!draft)return;
 const marks=study.markerSlots.map(m=>draft.markers[m.id]);
 const required=marks.every(Boolean);
 const all=receipt.has('full');
 const local=required&&marks.every(x=>receipt.has(x));
 const complete=grade(id,draft)?.complete===true;
 el('check').disabled=Boolean(active)||!complete||(!all&&!local);
 el('stop').disabled=!active;
 say('play-proof',(all?'当前标记下已完整呈现双手全段。':local?'当前每个标记的双手片段均已完整呈现。':'请完整呈现双手全段，或逐个完整呈现当前标记的双手片段。')+
   (visual.checked?'静默模式不记作试听。':''));
}
function stop(){
 epoch++;cancelAnimationFrame(frame);active=null;audio.stop();say('playhead','时间尺待命。');proof();paint();
}
function invalidate(){
 stop();rev++;receipt.clear();clearGrade();proof();
}
function source(){
 const meta=study.source,n=el('source'),p=document.createElement('p'),reading=document.createElement('p');
 p.textContent=meta.edition+' · '+meta.mutopiaId+' · '+meta.rights+'。';
 const links=[[meta.recordUrl,'来源与授权'],[meta.scoreUrl,'打开本课所用谱页'],[meta.catalogueUrl,'对照作品目录']];
 const nav=document.createElement('ul');
 for(const [href,label] of links){
  const row=document.createElement('li'),a=document.createElement('a');
  a.href=href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=label;row.append(a);nav.append(row);
 }
 reading.textContent=meta.meterNote+' '+meta.renderNote;n.replaceChildren(p,nav,reading);
}
const description=e=>[hand[e.staff],spelling(e.midi)].join(' ');
function showScore(){
 const n=el('score-ledger'),h=document.createElement('h3'),l=document.createElement('dl');
 if(!selectedCandidate){h.textContent='先选一个谱位查看谱表证据';n.replaceChildren(h);return;}
 const a=readAnchor(id,selectedCandidate);
 if(!a){n.textContent='这一谱位没有可显示的资料。';return;}
 h.textContent=position(selectedCandidate);
 function add(label,labelValue){const k=document.createElement('dt'),v=document.createElement('dd');k.textContent=label;v.textContent=labelValue;l.append(k,v);}
 add('此处新起音',a.fresh.length?a.fresh.map(description).join('、'):'没有新起音');
 add('由之前延续',a.carried.length?a.carried.map(description).join('、'):'没有延续音');
 if(a.silent)add('这一位置','两手都没有正在响的音。');
 n.replaceChildren(h,l);
}
function renderPins(){
 const p=el('pins'), ul=document.createElement('ul');
 for(const slot of study.markerSlots){
  const n=document.createElement('li');n.dataset.slot=slot.id;
  if(draft.markers[slot.id])n.dataset.anchor=draft.markers[slot.id];
  n.textContent=slot.label+'：'+position(draft.markers[slot.id]);ul.append(n);
 }
 p.replaceChildren(ul);
}
function updateButtons(){
 const selectedSlot=value(slotInput);
 el('commit-pin').disabled=!selectedCandidate||!selectedSlot||draft.markers[selectedSlot]===selectedCandidate;
 el('clear-pin').disabled=!selectedSlot||!draft.markers[selectedSlot];
 el('view-window').disabled=!selectedCandidate;
 el('play-window').disabled=!selectedCandidate;
 el('view-full').setAttribute('aria-pressed',String(range==='full'));el('view-window').setAttribute('aria-pressed',String(range==='window'));
 const maxPages=Math.ceil(study.anchors.length/PAGE);el('page-prev').disabled=markerPage===0;el('page-next').disabled=markerPage>=maxPages-1;
 say('page-status','谱位 '+(markerPage+1)+' / '+maxPages+' 页'+(range==='window'&&zoomAnchor?'；放大：'+position(zoomAnchor):''));
 proof();paint();
}
function buildEvidence(){
 const host=el('evidence'), h=document.createElement('h2');h.textContent='写下可核对的证据';
 const make=(id,caption)=>{
  const l=document.createElement('label'),s=document.createElement('select'),span=document.createElement('span');
  s.id='hpo-'+id;span.textContent=caption;l.append(span,s);return [l,s];
 };
 const [cl,c]=make('claim','句末判断'),[kl,k]=make('witness-kind','证据方法'),[al,a]=make('witness-a','第一项'),[bl,b]=make('witness-b','第二项');
 const save=document.createElement('button');save.type='button';save.id='hpo-commit-evidence';save.textContent='写入判断与证据';
 const current=document.createElement('p');current.id='hpo-current-evidence';
 host.replaceChildren(h,cl,kl,al,bl,save,current);controls={c,k,a,b,al,bl,save};
 pairs(c,[[null,'待选'],...study.claims.map(x=>[x.id,x.label])],draft.claim);
 pairs(k,[[null,'待选'],...study.witnessKinds.map(x=>[x.id,x.label])],draft.witness?.kind??null);
 fillWitness(draft.witness?.values??[null,null]);
 for(const f of [c,a,b])f.addEventListener('change',refreshEvidence);
 k.addEventListener('change',()=>{fillWitness([null,null]);refreshEvidence();});
 save.addEventListener('click',()=>{
  const proposal=witnessProposal();if(!proposal||!value(c))return;
  const withClaim=update(id,draft,{type:'claim',value:value(c)});
  const next=update(id,withClaim,{type:'witness',kind:proposal.kind,values:proposal.values});
  if(!next||next===draft)return;
  draft=next;clearGrade();refreshEvidence();proof();say('status','已写入判断与证据，尚未核对。');
 });
 refreshEvidence();
}
function fillWitness(vals){
 const {k,a,b,al,bl}=controls,item=study.witnessKinds.find(x=>x.id===value(k));
 al.firstElementChild.textContent=item?.fields[0]??'第一项';bl.firstElementChild.textContent=item?.fields[1]??'第二项';
 const fullMidi=Array.from({length:88},(_,i)=>[i+21,spelling(i+21)]);
 const items=item?.values==='anchor'?study.anchors.map(x=>[x.id,x.label]):item?.values==='midi'?fullMidi:[];
 pairs(a,[[null,'待选'],...items],vals[0]===null?null:String(vals[0]));
 pairs(b,[[null,'待选'],...items],vals[1]===null?null:String(vals[1]));a.disabled=b.disabled=!item;
}
function witnessProposal(){
 const {k,a,b}=controls,item=study.witnessKinds.find(x=>x.id===value(k)),values=[value(a),value(b)];
 return !item||values.some(x=>!x)?null:{kind:item.id,values:item.values==='midi'?values.map(Number):values};
}
function refreshEvidence(){
 const w=witnessProposal(),c=value(controls.c),previous=draft.witness,at=study.witnessKinds.find(x=>x.id===previous?.kind);
 controls.save.disabled=!w||!c||Boolean(previous&&c===draft.claim&&previous.kind===w.kind&&previous.values.every((x,i)=>x===w.values[i]));
 if(!at){say('current-evidence','尚未写入判断和证据。');return;}
 say('current-evidence','已写入：'+(study.claims.find(x=>x.id===draft.claim)?.label??'未选')+'；'+at.label+'，'+
   previous.values.map(x=>at.values==='midi'?spelling(x):position(x)).join('、')+'。');
}
function choose(next){
 if(!CASES.includes(next))return;
 id=next;study=getStudy(next);draft=emptyDraft(next);score=auditionPlan(next,'all').events;
 selectedCandidate=null;range='full';zoomAnchor=null;markerPage=0;
 for(const b of modes)b.setAttribute('aria-pressed',String(b.dataset.study===id));
 pairs(selectedInput,[[null,'待选'],...study.anchors.map(x=>[x.id,x.label])],null);
 pairs(slotInput,study.markerSlots.map(x=>[x.id,x.label]),study.markerSlots[0].id);
 pairs(el('scope'),Object.entries(hand),'all');
 say('summary',study.title+'。'+study.description);
 source();buildEvidence();invalidate();showScore();renderPins();updateButtons();
 say('status','先选谱位，再明确写入标记；浏览和试听不会自动写入。');
}
function select(candidate){
 const a=anchorBy(candidate);
 selectedCandidate=a?.id??null;selectedInput.value=selectedCandidate??'';
 if(a)markerPage=Math.floor(study.anchors.indexOf(a)/PAGE);
 showScore();updateButtons();say('status',a?'已预选谱位，未写入标记。':'没有预选谱位。');
}
function pin(candidate){
 const slot=value(slotInput),next=update(id,draft,{type:'marker',slot,value:candidate});
 if(!next||next===draft)return;
 draft=next;invalidate();renderPins();buildEvidence();updateButtons();
 say('status',candidate?'已写入当前标记；请按当前标记重新取证。':'已清除当前标记。');
}
function frameAt(run){
 if(active!==run)return;
 const time=run.clock();
 if(!Number.isFinite(time)||document.hidden){stop();say('status','呈现中断。');return;}
 if(time<0){
  run.picture=null;say('playhead','等待共用时间起点。');
 }else if(time>=run.plan.durationMs){
  const enough=run.frames>1&&run.firstMs<=150&&run.lastMs>=run.plan.durationMs-150&&run.maxGap<=280;
  if(enough&&run.plan.scope==='all'&&run.revision===rev)receipt.add(run.plan.anchorId??'full');
  stop();say('status',enough?'这次范围已完整呈现。':'画面或播放时间不连续，未计这次。');return;
 }else{
  if(run.frames===0)run.firstMs=time;
  else run.maxGap=Math.max(run.maxGap,time-run.lastMs);
  run.lastMs=time;run.frames++;
  run.picture={plan:run.plan,elapsedMs:time,visual:run.visual};
  const tick=run.plan.startTick+time/study.quarterMs*study.ppq,span=tick-study.ppq;
  const measure=span<0?0:1+Math.floor(span/(study.ppq*study.quartersPerBar));
  const quarter=span<0?1:1+Math.floor(span/study.ppq)%study.quartersPerBar;
  say('playhead',(run.plan.anchorId?'回放 '+position(run.plan.anchorId):'回放全片段')+' · '+(measure?'第 '+measure+' 小节 · 第 '+quarter+' 个四分音符位置':'弱起')+' · '+hand[run.plan.scope]+(run.visual?' · 静默呈现':''));
 }
 paint();frame=requestAnimationFrame(()=>frameAt(run));
}
async function play(anchor){
 const plan=auditionPlan(id,el('scope').value,anchor);if(!plan)return;
 stop();const stamp=epoch,v=visual.checked;
 const run={plan,visual:v,revision:rev,picture:null,clock:null,frames:0,firstMs:Infinity,lastMs:-Infinity,maxGap:0};
 active=run;updateButtons();say('status',v?'按原谱时间坐标静默呈现。':'准备播放新合成的原谱时间示范。');
 try{
  if(v){const t=performance.now();run.clock=()=>performance.now()-t;}
  else{
   const response=await audio.start(plan);
   if(active!==run||epoch!==stamp)return;if(!response)throw Error('No valid score plan');
   run.clock=response.elapsedMs;
  }
  if(active!==run||epoch!==stamp||document.hidden){if(active===run)stop();return;}
  frameAt(run);
 }catch{if(active===run){stop();say('status','声音不可用。可重试或选择只看谱。');}}
}
function check(){
 if(el('check').disabled)return;
 const g=grade(id,draft), n=el('result'),h=document.createElement('h3'),l=document.createElement('ul');
 h.textContent=(visual.checked?'谱面证据核对':'软件试听与谱面证据核对')+' · '+(g.passed?'证据完整':'继续核对');
 for(const [title,ok] of [['标记的谱位',g.locationPass],['对应的句末判断',g.claimPass],['两项具体证据',g.witnessPass]]){
  const row=document.createElement('li');row.textContent=title+'：'+(ok?'符合':'需调整');l.append(row);
 }
 n.replaceChildren(h,l);n.hidden=false;n.dataset.passed=String(g.passed);n.dataset.modality=visual.checked?'visual':'audio';
 h.tabIndex=-1;h.focus({preventScroll:true});h.scrollIntoView({block:'nearest'});
}
for(const b of modes)b.addEventListener('click',()=>{if(b.dataset.study!==id)choose(b.dataset.study);});
selectedInput.addEventListener('change',()=>select(value(selectedInput)));
slotInput.addEventListener('change',updateButtons);
el('commit-pin').addEventListener('click',()=>{if(!el('commit-pin').disabled)pin(selectedCandidate);});
el('clear-pin').addEventListener('click',()=>{if(!el('clear-pin').disabled)pin(null);});
for(const [name,shift] of [['prev',-1],['next',1]])el('page-'+name).addEventListener('click',()=>{markerPage+=shift;updateButtons();});
el('view-full').addEventListener('click',()=>{range='full';zoomAnchor=null;updateButtons();});
el('view-window').addEventListener('click',()=>{
 if(!selectedCandidate)return;range='window';zoomAnchor=selectedCandidate;updateButtons();
});
el('scope').addEventListener('change',()=>{if(active)say('status','声部范围会在下次回放应用；当前回放不变。');});
el('play-full').addEventListener('click',()=>void play(null));
el('play-window').addEventListener('click',()=>{if(selectedCandidate)void play(selectedCandidate);});
el('stop').addEventListener('click',()=>{stop();say('status','已停止；未完成的这次不计入。');});
el('reset').addEventListener('click',()=>choose(id));visual.addEventListener('change',invalidate);el('check').addEventListener('click',check);
canvas.addEventListener('click',e=>{
 if(!projection)return;const r=canvas.getBoundingClientRect();
 const hit=hitHistoricalPhraseObservatory(projection,e.clientX-r.left,e.clientY-r.top);
 if(hit?.kind==='candidate')select(hit.value);
});
canvas.addEventListener('keydown',e=>{
 if(!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();
 const n=study.anchors.length,current=study.anchors.findIndex(x=>x.id===selectedCandidate);
 const i=current<0?Math.min(n-1,markerPage*PAGE):(current+(e.key==='ArrowRight'?1:n-1))%n;
 select(study.anchors[i].id);
});
const leave=()=>{if(active){stop();say('status','离开页面，声音已停止。');}};
window.addEventListener('pagehide',leave);document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();});
function prefs(){canvas.hidden=!ctx||forced.matches;el('fallback').hidden=!canvas.hidden;if(el('stage-keys'))el('stage-keys').hidden=canvas.hidden;paint();}
forced.addEventListener('change',prefs);reduced.addEventListener('change',paint);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);else window.addEventListener('resize',paint);
prefs();choose('guide');
