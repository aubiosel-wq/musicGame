import { getStudy, referencePlan } from './sightsinging-phrase-model.js';
import { createSightSingingPhraseInput } from './sightsinging-phrase-input.js';
import { createSightsingingReference } from './sightsinging-pitch-studio-input.js';
import { projectSightSingingPhrase, hitSightSingingPhrase, drawSightSingingPhrase } from './sightsinging-phrase-scene.js';

import { makeSightsingingPhraseReview } from './sightsinging-phrase-review.js';
import { projectSightSingingReview, hitSightSingingReview, drawSightSingingReview } from './sightsinging-phrase-review-scene.js';

const get=k=>document.getElementById('sfp-'+k);
const tell=(k, message)=>{const node=get(k);if(node&&node.textContent!==message)node.textContent=message;};
const canvas=get('canvas'), reviewCanvas=get('review-canvas'), stages=[...document.querySelectorAll('[data-study]')];
const motion=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const reference=createSightsingingReference(),input=createSightSingingPhraseInput();
let id='guide',study=getStudy(id),selected='',state='idle',origin='',run=0,referencePlaying=false,ctx,projection;
const stamps=new Map();
let reviewData=null,reviewSlot='',reviewOpen=false,reviewCtx,reviewProjection;
try{ctx=canvas.getContext('2d');}catch{/* native alternative */}
try{reviewCtx=reviewCanvas?.getContext('2d');}catch{/* native review remains usable */}
const busy=()=>['requesting','preparing','capturing'].includes(state);
const slots=()=>[...study.notes.map(n=>({...n,kind:'note'})),...study.rests.map(n=>({...n,kind:'rest'}))]
 .sort((a,b)=>a.atMs-b.atMs);
const currentSlot=()=>slots().find(s=>s.id===selected);
const order=s=>Math.round((s.atMs-study.notes[0].atMs)/study.tickMs);
const length=s=>Math.round(s.durationMs/study.tickMs);
const option=(v,label)=>new Option(label,String(v));
const labels={requesting:'等待你在浏览器选择麦克风权限，尚未计时。',
 preparing:'等待稳定的本地输入，不播放参考音。',
 capturing:'现在是计时起点。先按谱上所标格数安静准备，再读唱。没有参考声或逐音提示。',
 unavailable:'没有得到可用且连续的本地输入。没有核对音高或休止，可以重试或继续无麦练习。',
 denied:'麦克风未授权。可继续无麦练习，它不计作读唱证据。',
 stopped:'本地输入已停止。这段没有被作为完整读唱核对。',
};
function redraw(){
 if(!ctx||canvas.hidden)return;
 const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
 if(w<2||h<2)return;
 const dpr=Math.min(1.65,Math.max(1,devicePixelRatio||1),1440/w);
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 }
 ctx.setTransform(dpr,0,0,dpr,0,0);
 const view={selectedSlot:selected,reducedMotion:motion.matches};
 projection=projectSightSingingPhrase(w,h,study,view);
 drawSightSingingPhrase(ctx,projection,study,view);
}
const reviewSlots=()=>reviewData?
 [...reviewData.notes.map(n=>({...n,kind:'note'})),...reviewData.rests.map(r=>({...r,kind:'rest'}))]
  .sort((a,b)=>a.startMs-b.startMs):[];
const approx=r=>r?'约 '+Math.round(r.fromMs)+'–'+Math.round(r.toMs)+' 毫秒':'未取得可靠边界';
function redrawReview(){
 if(!reviewOpen||!reviewData||!reviewCtx||reviewCanvas.hidden)return;
 const r=reviewCanvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
 if(w<2||h<2)return;
 const dpr=Math.min(1.65,Math.max(1,devicePixelRatio||1),1440/w);
 if(reviewCanvas.width!==Math.round(w*dpr)||reviewCanvas.height!==Math.round(h*dpr)){
  reviewCanvas.width=Math.round(w*dpr);reviewCanvas.height=Math.round(h*dpr);
 }
 reviewCtx.setTransform(dpr,0,0,dpr,0,0);
 const view={selectedSlot:reviewSlot,reducedMotion:motion.matches};
 reviewProjection=projectSightSingingReview(w,h,reviewData,view);
 drawSightSingingReview(reviewCtx,reviewProjection,reviewData,view);
}
function chooseReview(slot){
 if(!reviewOpen||busy())return;
 const r=reviewSlots().find(n=>n.id===slot);
 if(!r)return;
 reviewSlot=slot;get('review-slot').value=slot;
 const name=r.kind==='note'?r.pitch:'休止';
 tell('review-selection',name+' · 谱面 '+r.startMs+'–'+r.endMs+' 毫秒（从计时起点）。');
 const el=get('review-text'), list=document.createElement('ul');
 function line(label){const li=document.createElement('li');li.textContent=label;list.append(li);}
 if(r.kind==='note'){
  line('发声起点：'+approx(r.observedOnset)+'。');
  line('收声边界：'+approx(r.observedRelease)+'。');
  if(r.checks?.pitch!==null&&r.checks?.pitch!==undefined){
   line('音高：'+(r.checks.pitch?'符合本题范围':'本轮没有达到该音高的采样条件')+'；应发声处的连续证据：'+
     (r.checks.occupancy?'得到持续的周期音':'没有得到足够的连续周期音')+'。');
  }
 }else if(Number.isFinite(r.quietFrames)&&Number.isFinite(r.observedFrames)){
   line('休止窗的有效安静样本数：'+r.quietFrames+' / '+r.observedFrames+'。不是连续的实测边界。');
 }else line('没有取得可核对的休止证据。');
 el.replaceChildren(list);
 tell('review-next',reviewData.next?.text??'本轮软件证据符合本题约束。没有把测量范围当作实际声音边界。');
 redrawReview();
}
function toggleReview(open,restoreFocus=false){
 reviewOpen=Boolean(open&&reviewData&&!busy());
 const button=get('review-open'),panel=get('review-panel');
 if(!button||!panel)return;
 button.setAttribute('aria-expanded',String(reviewOpen));
 panel.hidden=!reviewOpen;
 tell('review-open',reviewOpen?'收起本轮对照':'展开本轮对照');
 if(reviewOpen){
  const items=reviewSlots();
  get('review-slot').replaceChildren(...items.map(r=>option(r.id,(r.kind==='note'?r.pitch:'休止')+' · '+r.startMs+' 毫秒')));
  chooseReview(items.some(r=>r.id===reviewSlot)?reviewSlot:items[0]?.id);
 }
 else if(restoreFocus)button.focus({preventScroll:true});
}
function resetReview(){
 reviewData=null;reviewSlot='';reviewProjection=null;toggleReview(false);
 if(get('review-desk'))get('review-desk').hidden=true;
 get('review-text')?.replaceChildren();
 get('review-slot')?.replaceChildren();
 if(reviewCanvas?.width)reviewCanvas.width=reviewCanvas.width;
 tell('review-selection','');tell('review-next','');
}
function setReview(report){
 resetReview();
 if(!report||!get('review-desk'))return;
 reviewData=makeSightsingingPhraseReview(id,report);
 if(reviewData)get('review-desk').hidden=false;
}
function reviewPreference(){
 if(!reviewCanvas)return;
 const nativeOnly=!reviewCtx||forced.matches;
 reviewCanvas.hidden=nativeOnly;
 if(get('review-fallback'))get('review-fallback').hidden=!nativeOnly;
 if(get('review-keys'))get('review-keys').hidden=nativeOnly;
 redrawReview();
}
function updateButtons(){
 get('capture').disabled=busy()||!input.available();
 get('reference').disabled=busy();
 const demo=get('demo-reference');
 if(demo){demo.hidden=id!=='guide';demo.disabled=busy()||id!=='guide';}
 get('stop').disabled=!busy()&&!referencePlaying;
 get('score-slot').disabled=busy();
 get('notation-value').disabled=busy();
 get('notation-commit').disabled=busy()||!selected||get('notation-value').value==='';
 get('notation-reset').disabled=busy();
 for(const button of stages)button.setAttribute('aria-pressed',String(button.dataset.study===id));
 const meter=get('capture-progress');meter.hidden=state!=='capturing';
 get('input-status').dataset.state=state;
 get('input-status').dataset.source=origin;
}
function status(next,source,text){
 state=next;origin=source;tell('input-status',text);updateButtons();
}
function cut(){
 run++;input.stop();reference.stop();referencePlaying=false;
 const bar=get('capture-progress');bar.value=0;bar.hidden=true;
}
function clearResult(){
 resetReview();
 const result=get('result');result.replaceChildren();
 delete result.dataset.status;delete result.dataset.modality;
 get('results').replaceChildren();
}
function showTitle(){
 const prep=study.notes[0].atMs/study.tickMs;
 tell('mode-note',study.title+' · '+study.meter+'。每格 '+study.tickMs+' 毫秒。开始信号后安静准备 '+prep+' 格，再按谱读唱。');
}
function score(){
 const ol=document.createElement('ol');
 for(const s of slots()){
  const li=document.createElement('li'), title=s.kind==='note'?s.pitch:'休止';
  li.dataset.slot=s.id;
  li.textContent=title+'：第 '+order(s)+' 格起，时长 '+length(s)+' 格。';
  ol.append(li);
 }
 get('score').replaceChildren(ol);
}
function selectSlot(slot){
 if(busy()||!slots().some(s=>s.id===slot))return;
 selected=slot;get('score-slot').value=slot;
 const row=currentSlot();
 tell('selection','已选谱位：'+(row.kind==='note'?row.pitch:'休止')+'。只选中，不播放、不采样。');
 get('notation-value').value=stamps.get(slot)??'';
 updateButtons();redraw();
}
function setCase(next){
 if(!['guide','transfer'].includes(next))return;
 cut();id=next;study=getStudy(id);selected='';stamps.clear();
 clearResult();tell('notation-result','');
 const all=slots();
 get('score-slot').replaceChildren(...all.map(s=>option(s.id,(s.kind==='note'?s.pitch:'休止')+' · 第 '+order(s)+' 格')));
 get('notation-value').replaceChildren(option('','选择时长'),...Array.from({length:8},(_,i)=>option(i+1,(i+1)+' 格')));
 showTitle();score();
 status('idle','',input.available()?'尚未开启麦克风。只有手动按开启才请求浏览器权限。':'本页不能稳定启用本地输入；仍可不使用麦克风读谱。');
 selectSlot(all[0].id);
}
function playReference(full){
 if(busy()||document.hidden||(full&&id!=='guide'))return;
 const plan=referencePlan(id);
 if(!plan?.events?.length)return;
 const referenceOnly=full?plan:{durationMs:540,events:[{...plan.events[0],atMs:0,durationMs:420}]};
 cut();const token=run;referencePlaying=true;
 status('idle','reference','准备播放参考；没有开启麦克风。');
 reference.play(referenceOnly,({completed})=>{
  if(token!==run)return;
  referencePlaying=false;
  status('idle','reference',completed?'参考结束。开始核对时不会再播放。':'参考已停止。');
 }).then(ok=>{
  if(ok&&token===run&&referencePlaying)tell('input-status','正在播放参考。没有开启麦克风。');
 }).catch(()=>{
  if(token===run){referencePlaying=false;status('idle','reference','无法试听。仍可在固定谱面上练习。');}
 });
}
function writeNotation(){
 if(busy())return;
 const row=currentSlot(),number=Number(get('notation-value').value);
 if(!row||!Number.isInteger(number)||number<1||number>8){
  tell('notation-result','先选择这一格的时长。');return;
 }
 stamps.set(row.id,number);
 tell('notation-result',(row.kind==='note'?row.pitch:'休止')+' · 你写入 '+number+' 格；'+
  (number===length(row)?'与纸谱相符。':'请再核对纸谱所写时长。')+' 这里只核对读谱，不计作读唱。');
}
function presentVerdict(report){
 if(!report){status('complete','microphone','本地输入不足，麦克风已停止。');return;}
 const pane=get('result'),header=document.createElement('h3');
 const label=report.status==='pass'?'符合本题范围':report.status==='retry'?'可再试一次':'输入不足以核对';
 header.textContent='本地乐句检查 · '+label;pane.replaceChildren(header);
 pane.dataset.status=report.status;pane.dataset.modality='microphone';
 const detail=get('results');detail.replaceChildren();
 const entries=[
  ['可靠连续采样',report.coverage],['音位与八度',report.pitch],['音符中有持续发声证据',report.occupancy],['开始发声',report.onset],
  ['结尾收声',report.release],['写定休止里的安静区间',report.rest],
 ];
 for(const [index,[key,ok]] of entries.entries()){
  const item=document.createElement('li');
  const judged=report.coverage&&(report.status==='retry'||report.status==='pass');
  const phrase=judged?(ok?'有符合范围的采样':'本轮尚未达到或仍不足'):
    index===0&&report.coverage?'时钟采样连续，但不能代替音高或发声证据':'未获得可靠结论';
  item.textContent=key+'：'+phrase;
  detail.append(item);
 }
 const warn=document.createElement('p');
 warn.textContent='软件只核对输入中的单音与时间窗，不辨认声源或歌手，不评音色或身体状态；连续同音是否再起音也不在本题内。';
 pane.append(warn);
 status('complete','microphone','这轮本地处理已结束，麦克风已停止。');
 setReview(report);
}
function capture(event){
 if(!event.isTrusted||busy()||document.hidden||!input.available())return;
 cut();const token=run,which=id;
 clearResult();
 void input.start(id,{
  onState(next){
   if(token!==run||id!==which)return;
   status(next,'microphone',labels[next]??'尚无本地输入结果。');
  },
  onProgress(ms){
   if(token!==run||state!=='capturing')return;
   get('capture-progress').value=Math.min(1,ms/study.durationMs);
  },
  onDone(report){
   if(token===run&&id===which)presentVerdict(report);
  },
 });
}
for(const b of stages)b.addEventListener('click',()=>setCase(b.dataset.study));
get('score-slot').addEventListener('change',()=>selectSlot(get('score-slot').value));
get('reference').addEventListener('click',()=>playReference(false));
get('demo-reference')?.addEventListener('click',()=>playReference(true));
get('capture').addEventListener('click',capture);
get('stop').addEventListener('click',()=>{cut();status('stopped','',labels.stopped);});
get('notation-value').addEventListener('change',updateButtons);
get('notation-commit').addEventListener('click',writeNotation);
get('notation-reset').addEventListener('click',()=>{
 stamps.clear();get('notation-value').value='';updateButtons();tell('notation-result','无麦读谱已清空，不影响读唱检查。');
});
canvas.addEventListener('click',event=>{
 if(!projection||busy())return;
 const r=canvas.getBoundingClientRect(),t=hitSightSingingPhrase(projection,event.clientX-r.left,event.clientY-r.top);
 if(t?.kind==='slot')selectSlot(t.value);
});
canvas.addEventListener('keydown',event=>{
 if(busy()||!['ArrowLeft','ArrowRight'].includes(event.key))return;
 event.preventDefault();
 const all=slots(),i=all.findIndex(s=>s.id===selected);
 selectSlot(all[(i+all.length+(event.key==='ArrowLeft'?-1:1))%all.length].id);
});
get('review-open')?.addEventListener('click',()=>toggleReview(!reviewOpen));
get('review-slot')?.addEventListener('change',()=>chooseReview(get('review-slot').value));
get('review-desk')?.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&reviewOpen){e.preventDefault();toggleReview(false,true);}
});
reviewCanvas?.addEventListener('click',e=>{
 if(!reviewProjection||!reviewOpen||busy())return;
 const r=reviewCanvas.getBoundingClientRect();
 const t=hitSightSingingReview(reviewProjection,e.clientX-r.left,e.clientY-r.top);
 if(t?.kind==='slot')chooseReview(t.value);
});
reviewCanvas?.addEventListener('keydown',e=>{
 if(!reviewOpen||busy()||!['ArrowLeft','ArrowRight'].includes(e.key))return;
 e.preventDefault();
 const list=reviewSlots(),i=list.findIndex(s=>s.id===reviewSlot);
 if(list.length)chooseReview(list[(i+list.length+(e.key==='ArrowLeft'?-1:1))%list.length].id);
});
if(reviewCtx&&typeof ResizeObserver==='function')new ResizeObserver(redrawReview).observe(reviewCanvas);
else window.addEventListener('resize',redrawReview);
function prefs(){
 const onlyNative=!ctx||forced.matches;
 canvas.hidden=onlyNative;get('fallback').hidden=!onlyNative;
 const keys=get('stage-keys');if(keys)keys.hidden=onlyNative;
 redraw();reviewPreference();
}
document.addEventListener('visibilitychange',()=>{
 if(document.hidden&&(busy()||referencePlaying)){cut();status('stopped','',labels.stopped);}
});
window.addEventListener('pagehide',()=>{if(busy()||referencePlaying){cut();status('stopped','',labels.stopped);}toggleReview(false);});
motion.addEventListener('change',()=>{redraw();redrawReview();});forced.addEventListener('change',prefs);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(redraw).observe(canvas);
else window.addEventListener('resize',redraw);
if(!input.available())tell('selection','没有使用麦克风。');
prefs();setCase('guide');
