import {getStudy,emptyDraft,update,grade,auditionPlan,noteName,WRITABLE,RANGES} from './open-figured-bass-model.js';
import {makeOpenFiguredBassTransport} from './open-figured-bass-audio.js';
import {projectOpenFiguredBass,hitOpenFiguredBass,drawOpenFiguredBass} from './open-figured-bass-scene.js';

const names={all:'固定低音＋已写上声部',bass:'固定低音',upper:'已写上方声部',tenor:'男高 T',alto:'女低 A',soprano:'高声 S'};
const compareName={stage:'透视谱架',compare:'相邻两格的共用音高尺'};
const cause={
 figure:'低音上的数字音级不全，或加入了不属于该数字的音级。',
 crossing:'同一格声部发生重合或交越。',
 spacing:'这一对上方相邻声部超过八度。',
 overlap:'移动后的声部越过了相邻声部在前一格的位置。',
 leap:'一条上方声部相邻两格跳得超过七个半音。',
 parallel:'两个声部同向运动，并连续形成同类的纯五度或纯八度。',
 leading:'这处导音未在原声部上行半音。',
 seventh:'这处七音未由同一声部下行到本题指定和弦音。',
};
const infoLabels={figures:'实现固定低音上的数字',shape:'同格具体声部顺序和间距',overlap:'前后两格的声部越界',
 leap:'各上方声部的进行跨度',parallel:'同向平行五度／八度',tendency:'指定导音与七音解决'};
const element=(tag,s)=>{const e=document.createElement(tag);e.textContent=s;return e;};
const opt=(v,s)=>new Option(s,String(v??''));

export function mountOpenFiguredBass(root,{back}={}){
 const $=key=>root.querySelector('#obf-'+key), set=(key,s)=>{$(key).textContent=s;};
 const canvas=$('canvas'), forced=matchMedia('(forced-colors: active)'), reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const audio=makeOpenFiguredBassTransport(), views=[...root.querySelectorAll('[data-obf-view]')];
 const choices=[...root.querySelectorAll('[data-obf-study]')];
 let study,draft,slot=0,voice='tenor',mode='stage',shown=false;
 let ctx,shape,raf=0,revision=0,take=null,playView=null,receipts=new Set();
 const describe=n=>Number.isInteger(n)?noteName(n):'未写';
 function paint(){
  if(!shown||root.hidden)return;
  shape=null;
  if(!forced.matches){
   canvas.hidden=false;
   try{ctx??=canvas.getContext('2d');}catch{ctx=null;}
   if(ctx){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const view={slot,voice,mode,draft,play:playView,reducedMotion:reduce.matches};
    shape=projectOpenFiguredBass(w,h,study,view);
    if(shape&&shape.available!==false){
     const d=Math.min(globalThis.devicePixelRatio||1,2),x=Math.round(w*d),y=Math.round(h*d);
     if(canvas.width!==x)canvas.width=x;if(canvas.height!==y)canvas.height=y;
     ctx.setTransform(x/w,0,0,y/h,0,0);
     drawOpenFiguredBass(ctx,shape,study,view);
     $('fallback').hidden=true;$('stage-keys').hidden=false;
     return;
    }
   }
  }
  const heldFocus=!canvas.hidden&&document.activeElement===canvas;
  shape=null;canvas.hidden=true;$('fallback').hidden=false;$('stage-keys').hidden=true;
  if(heldFocus)$('slot').focus({preventScroll:true});
 }
 function sync(){
  $('slot').value=String(slot);
  $('voice').value=voice;
  $('pitch').value=String(draft.rows[slot][voice]??'');
  gate();
 }
 function gate(){$('write').disabled=$('pitch').value===String(draft.rows[slot][voice]??'');}
 function pair(){
  const out=$('pair');
  if(!out)return;
  const wanted=[slot-1,slot].filter(i=>i>=0);
  const rows=wanted.map(i=>{
   const c=study.slots[i],r=draft.rows[i];
   return '第 '+(i+1)+' 格 · B '+c.bassName+' · '+WRITABLE.map(k=>names[k]+' '+describe(r[k])).join('；')+'。';
  });
  if(out.matches('ul,ol'))out.replaceChildren(...rows.map(line=>element('li',line)));
  else out.replaceChildren(...rows.map(line=>element('p',line)));
 }
 function sheet(){
  $('draft').replaceChildren(...study.slots.map((cell,i)=>{
   const written=draft.rows[i];
   return element('li','第 '+(i+1)+' 格 ['+cell.atTick+', '+cell.endTick+') · B '+cell.bassName+' · '+WRITABLE.map(p=>names[p]+' '+describe(written[p])).join('；')+'。');
  }));
  pair();
  set('proof','当前这份谱实际播至尾声的选择：'+([...receipts].map(x=>names[x]).join('、')||'尚无')+'。静默时钟、预选与核读不会增加记录。');
  for(const b of views)b.setAttribute('aria-pressed',String(b.dataset.obfView===mode));
  paint();
 }
 function cancel(message){
  ++revision;audio.stop();if(raf)cancelAnimationFrame(raf);raf=0;
  take=playView=null;$('stop').disabled=true;set('clock','时间轴尚未开始。');
  if(message)set('status',message);
  paint();
 }
 function clear(){
  const el=$('result');el.hidden=true;el.replaceChildren();delete el.dataset.pass;delete el.dataset.complete;
 }
 function select(i,p){
  if(!Number.isInteger(i)||i<0||i>=study.slots.length||!WRITABLE.includes(p))return;
  const changed=voice!==p;slot=i;voice=p;
  if(changed)setPitches();
  sync();pair();paint();
  set('status','已定位第 '+(slot+1)+' 格 · '+names[voice]+'；没有写入，也没有发声。');
 }
 function setPitches(){
  const [lo,hi]=RANGES[voice];
  $('pitch').replaceChildren(opt(null,'未写／移除'),...Array.from({length:hi-lo+1},(_,i)=>opt(lo+i,describe(lo+i)+'（MIDI '+(lo+i)+'）')));
 }
 function load(id){
  cancel();study=getStudy(id);draft=emptyDraft(id);slot=0;voice='tenor';mode='stage';
  receipts=new Set();clear();
  $('slot').replaceChildren(...study.slots.map((s,i)=>opt(i,'第 '+(i+1)+' 格 · 起点 '+s.atTick)));
  $('voice').replaceChildren(...WRITABLE.map(p=>opt(p,names[p])));
  $('source').replaceChildren(...study.slots.map((s,i)=>element('li','第 '+(i+1)+' 格 ['+s.atTick+', '+s.endTick+') · '+s.bassName+' · '+s.figure.replace('#','♯')+'。')));
  for(const b of choices)b.setAttribute('aria-pressed',String(b.dataset.obfStudy===id));
  set('brief',study.title+' · '+study.key+' · '+study.meter+' · 每八分格 '+study.tickMs+' 毫秒。只固定低音与数字；高声不预填。');
  setPitches();sync();sheet();set('status','先听或读固定低音，再写出三条上声部。');
 }
 function write(){
  const value=$('pitch').value===''?null:Number($('pitch').value);
  const next=update(study.id,draft,{type:'pitch',slot,part:voice,value});
  if(!next||next===draft)return;
  cancel();draft=next;receipts=new Set();clear();sync();sheet();
  set('status','已'+(value===null?'移除':'写入 '+describe(value))+' · 第 '+(slot+1)+' 格 '+names[voice]+'。固定的低音、数字、起止不变。');
 }
 function check(){
  const g=grade(study.id,draft),r=$('result');
  if(!g)return;
  r.replaceChildren(element('h3',g.passed?'这份实现符合本题条件':g.submitted?'这份实现仍可复核':'先完成三条上方声部'));
  if(g.submitted){
   for(const [key,label] of Object.entries(infoLabels))r.append(element('p',label+'：'+(g[key]?'符合':'请复核')+'。'));
   const list=element('ul','');
   for(const issue of g.issues){
    const detail=cause[issue.tag];
    if(!detail)continue;
    const row=element('li','第 '+(issue.slot+1)+' 格'+(issue.parts?.length?' · '+issue.parts.map(x=>names[x]??x).join('／'):'')+'：'+detail);
    row.dataset.issue=issue.tag;list.append(row);
   }
   if(list.children.length)r.append(list);
  }else{
   const number=draft.rows.reduce((n,row)=>n+WRITABLE.filter(p=>row[p]===null).length,0);
   r.append(element('p','还有 '+number+' 个音未写。试听只呈现实际写入的音，不补齐草稿。'));
  }
  r.append(element('p','这里只核对本题的数字、声部与指定解决，不评真实演奏、审美或课程学分。'));
  r.dataset.pass=String(g.passed);r.dataset.complete=String(g.submitted);r.hidden=false;r.focus();
 }
 function chooseMode(to){
  if(!Object.hasOwn(compareName,to)||to===mode)return;
  mode=to;sheet();set('status','切到'+compareName[mode]+'；草稿、声音与计时不变。');
 }
 async function play(){
  if(!shown||root.hidden)return;
  const scope=$('scope').value,plan=auditionPlan(study.id,draft,scope);
  if(!plan)return;
  cancel();
  const ticket=revision,quiet=$('visual-only').checked;
  if(!quiet&&!plan.events.length){set('status','这个声部还没有写入音；没有启动声音。');return;}
  $('stop').disabled=false;
  set('status',quiet?'静默核读时钟，不播声音，也不记回执。':'正在准备本地声音……');
  function frame(){
   if(revision!==ticket||!take)return;
   const ms=take.elapsed();
   if(ms===null){cancel('呈现已中断，不记这轮播放。');return;}
   if(quiet&&ms>=plan.durationMs){cancel('静默时钟已经走完。');return;}
   if(ms>=0&&ms<plan.durationMs){
    const current=Math.floor(ms/study.tickMs),at=reduce.matches?current*study.tickMs:ms;
    playView={elapsedMs:at,scope,visual:quiet};
    set('clock',names[scope]+' · 第 '+(current+1)+' 八分格'+(quiet?' · 无声':'')+'。');
    paint();
   }
   raf=requestAnimationFrame(frame);
  }
  if(quiet){
   const start=performance.now();take={elapsed:()=>performance.now()-start};
   raf=requestAnimationFrame(frame);return;
  }
  try{
   const next=await audio.start(plan,done=>{
    if(revision!==ticket)return;
    if(done)receipts.add(scope);
    cancel(done?'当前选择已实际播到固定谱末。':'实际音频中断，没有播放完成记录。');sheet();
   });
   if(revision!==ticket)return;
   if(!next){cancel('没有开始音频。');return;}
   take=next;set('status','正在试听'+names[scope]+'。');raf=requestAnimationFrame(frame);
  }catch{
   if(revision===ticket)cancel('本机声音不可用；文字谱和静默时钟保留。');
  }
 }
 $('back').addEventListener('click',()=>back?.());
 for(const b of choices)b.addEventListener('click',()=>{if(b.dataset.obfStudy!==study.id)load(b.dataset.obfStudy);});
 for(const b of views)b.addEventListener('click',()=>chooseMode(b.dataset.obfView));
 $('slot').addEventListener('change',()=>select(Number($('slot').value),voice));
 $('voice').addEventListener('change',()=>select(slot,$('voice').value));
 $('pitch').addEventListener('change',gate);
 $('write').addEventListener('click',write);
 $('reset').addEventListener('click',()=>load(study.id));
 $('check').addEventListener('click',check);
 $('play').addEventListener('click',()=>void play());
 $('stop').addEventListener('click',()=>cancel('已停止；不增加回执，也不改变谱面。'));
 for(const id of ['scope','visual-only'])$(id).addEventListener('change',()=>cancel('已切换试听选择；需要主动按播放。'));
 canvas.addEventListener('click',e=>{
  if(!e.isTrusted||e.button!==0||!shape)return;
  const rect=canvas.getBoundingClientRect(),hit=hitOpenFiguredBass(shape,e.clientX-rect.left-canvas.clientLeft,e.clientY-rect.top-canvas.clientTop);
  if(hit?.kind==='slot')select(hit.value,voice);
  else if(hit?.kind==='voice')select(slot,hit.value);
 });
 canvas.addEventListener('keydown',e=>{
  if(e.altKey||e.metaKey||e.ctrlKey||e.repeat)return;
  const side={ArrowLeft:-1,ArrowRight:1}[e.key],height={ArrowDown:-1,ArrowUp:1}[e.key];
  if(side){e.preventDefault();select(Math.max(0,Math.min(study.slots.length-1,slot+side)),voice);}
  else if(height){e.preventDefault();select(slot,WRITABLE[Math.max(0,Math.min(2,WRITABLE.indexOf(voice)+height))]);}
 });
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('stop').disabled){e.preventDefault();cancel('已停止。');}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&shown)cancel('已切离页面，声音停止。');});
 forced.addEventListener?.('change',paint);reduce.addEventListener?.('change',paint);
 if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
 else window.addEventListener('resize',paint);
 $('scope').replaceChildren(...Object.keys(names).map(scope=>opt(scope,names[scope])));
 load('guide');
 return {show(){shown=true;root.hidden=false;sync();sheet();$('transport').focus();},
  hide(){shown=false;cancel();root.hidden=true;},resetVisit(){load('guide');}};
}
