import { getStudy,emptyDraft,update,grade,auditionPlan } from './teaching-loop-studio-model.js';
import { createTeachingLoopTransport,usableTeachingLoopAudio } from './teaching-loop-studio-audio.js';
import { drawTeachingLoopStudio,hitTeachingLoopStudio,projectTeachingLoopStudio } from './teaching-loop-studio-scene.js';
const $=name=>document.getElementById('clp-'+name);
const ui=Object.fromEntries(['canvas','stage-keys','fallback','brief','start','end','seam','station','track','write-loop','write-seam',
 'connect','disconnect','play-teacher','play-learner','stop','visual-only','playhead','proof','score','check','reset','status','result','packet'].map(k=>[k,$(k)]));
const motion=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const headings=[...document.querySelectorAll('[data-study]')];
const label={teacher:'讲台',learner:'练习桌',pulse:'拍点与接缝',backing:'伴奏',answer:'参考声音',score:'参考谱'};
const seamName={next:'循环起点一次',both:'结尾和新起点都加',none:'不加接缝提示'};
const letters=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
let study, draft, present=null, pending=null, frame=0, generation=0, receipts={teacher:null,learner:null};
const audio=createTeachingLoopTransport({interrupted:()=>stop('设备声音中断，未完成的输出不记回执。')});
let ctx;
try{ctx=ui.canvas.getContext('2d');}catch{/* native controls remain available */}
function setText(node,text){if(node.textContent!==text)node.textContent=text;}
function text(tag,value){const e=document.createElement(tag);e.textContent=value;return e;}
function list(values){const ul=document.createElement('ul');ul.append(...values.map(x=>text('li',x)));return ul;}
function options(node,entries,placeholder){
 node.replaceChildren();if(placeholder)node.append(new Option(placeholder,''));
 for(const [id,name] of entries)node.append(new Option(name,String(id)));
}
function interval(r){return '['+r.startTick+', '+r.endTick+')';}
function gradeAvailable(){return !!draft.cut&&draft.seam!=null&&!!receipts.teacher&&!!receipts.learner&&!pending&&!present?.running;}
function updateControls(){
 ui.stop.disabled=!pending&&!present?.running;
 ui.check.disabled=!gradeAvailable();
 ui['play-teacher'].disabled=ui['play-learner'].disabled=!draft.cut;
 ui.connect.disabled=draft.matrix[ui.station.value]?.includes(ui.track.value)??true;
 ui.disconnect.disabled=!(draft.matrix[ui.station.value]?.includes(ui.track.value));
}
function draw(){
 const usable=!!ctx&&!forced.matches;
 ui.canvas.hidden=!usable;ui.canvas.tabIndex=usable?0:-1;ui.fallback.hidden=usable;ui['stage-keys'].hidden=!usable;
 if(!usable)return;
 const {width,height}=ui.canvas.getBoundingClientRect();
 if(width<=0||height<=0)return;
 const ratio=Math.min(devicePixelRatio||1,2);
 const w=Math.round(width*ratio),h=Math.round(height*ratio);
 if(ui.canvas.width!==w||ui.canvas.height!==h){ui.canvas.width=w;ui.canvas.height=h;}
 ctx.setTransform(ratio,0,0,ratio,0,0);
 drawTeachingLoopStudio(ctx,projectTeachingLoopStudio(width,height,study,{station:ui.station.value,track:ui.track.value}),study,{station:ui.station.value,track:ui.track.value,draft,
  play:present?{plan:present.plan,station:present.plan.station,elapsedMs:present.elapsedMs,visual:present.visual,completed:!present.running}:null,
  reducedMotion:motion.matches});
}
function renderPacket(){
 const entries=[draft.cut?'截取 '+interval(draft.cut)+'，宽度 '+(draft.cut.endTick-draft.cut.startTick)+' 格':'截取未写入',
   '接缝：'+(seamName[draft.seam]??'未写入')];
 for(const station of ['teacher','learner']){
  const routes=draft.matrix[station].map(x=>label[x]).join('、')||'未接';
  const observed=receipts[station]==='audio'?' · 已完成软件试听':receipts[station]==='visual'?' · 已完成静默预览':' · 未完成试听或预览';
  entries.push(label[station]+'：'+routes+observed);
 }
 ui.packet.replaceChildren(list(entries));
 updateControls();draw();
}
function clearPreview(){
 ui.score.hidden=true;ui.score.replaceChildren();setText(ui.proof,'');
}
function stop(message='已停止；未完成的输出不记回执。'){
 generation++;audio.stop();cancelAnimationFrame(frame);pending=null;present=null;
 clearPreview();setText(ui.playhead,'未呈现。');
 if(message)setText(ui.status,message);
 if(draft)updateControls();
 if(study)draw();
}
function clearGrade(){ui.result.hidden=true;ui.result.replaceChildren();}
function setCase(id,reason='素材已就绪。先写入截取窗口，再接线。'){
 stop('');study=getStudy(id);draft=emptyDraft(id);receipts={teacher:null,learner:null};clearGrade();
 for(const button of headings)button.setAttribute('aria-pressed',String(button.dataset.study===id));
 setText(ui.brief,study.title+' · '+study.meter+'；需 '+study.loopTicks+' 格。保留完整弱起 '+interval(study.pickup)+' 和尾音 '+interval(study.tail)+'。图上「引」是弱起，「尾」是尾音，「段」是实际写入的窗口。');
 options(ui.start,study.starts.map(k=>[k,k+' 格']),'选起格');
 options(ui.end,study.ends.map(k=>[k,k+' 格']),'选终格');
 options(ui.seam,study.seamOptions.map(k=>[k,seamName[k]]),'选接缝');
 options(ui.track,study.tracks.map(x=>[x.id,label[x.id]]));
 ui.station.value='teacher';setText(ui.status,reason);renderPacket();
}
function same(a,b){return JSON.stringify(a)===JSON.stringify(b);}
function write(action,success){
 const next=update(study.id,draft,action);
 if(!next){setText(ui.status,'这次没有写入；请选有效的起格和终格，或选择要写入的接缝。');return false;}
 if(same(next,draft)){setText(ui.status,'已是这个写入状态，没有改动。');return false;}
 stop('');draft=next;receipts={teacher:null,learner:null};clearGrade();
 setText(ui.status,success);renderPacket();return true;
}
function showScore(score){
 ui.score.hidden=score.length===0;ui.score.replaceChildren();
 if(!score.length)return;
 const rows=score.map(e=>letters[e.midi%12]+(Math.floor(e.midi/12)-1)+' · 第 '+e.atTick+' 格起 · '+e.ticks+' 格'
   +(e.trimStart||e.trimEnd?'（截取）':''));
 ui.score.append(text('h3','这一路实际收到的参考谱'),list(rows));
}
function showRoutes(plan){
 const stems=[...new Set(plan.events.map(e=>label[e.track]))].join('、')||'无声音';
 const seams=plan.events.filter(e=>e.role==='seam');
 const interior=seams.filter(e=>e.startMs===plan.loopMs).length;
 setText(ui.proof,label[plan.station]+' · 声音线路：'+stems+' · 两轮共安排 '+seams.length+' 枚接缝提示，其中中间接缝 '+interior+' 枚 · 参考谱：'+(plan.scoreEvents.length?'已接入':'未接入')+'。');
 showScore(plan.scoreEvents);
}
async function preview(station){
 const plan=auditionPlan(study.id,draft,station);
 if(!plan||!draft.cut)return;
 stop('');const own=generation;
 const visual=ui['visual-only'].checked;
 if(!visual&&!usableTeachingLoopAudio(plan)){
  if(!plan.events.length){
   setText(ui.status,'这一路没有可播放的声音，未启动音频。可明确选择静默预览来检查已接入的参考谱。');
  }else setText(ui.status,'输出不符合本机试听条件。可检查接线，或使用静默预览。');
  return;
 }
 pending={station,own};
 setText(ui.status,visual?'准备静默预览。':'准备本机试听。');updateControls();
 try{
  const started=visual?performance.now():null;
  const clock=visual?{elapsedMs:()=>performance.now()-started}:await audio.start(plan,()=>own===generation&&!document.hidden);
  if(own!==generation)return;
  if(!clock||document.hidden){stop('未开始，不会记回执。');return;}
  pending=null;present={plan,visual,running:true,elapsedMs:null,seenLoops:0,visualLast:null,visualGap:false};
  showRoutes(plan);setText(ui.status,(visual?'静默预览':'试听')+label[station]+'。编辑桌选择不改变当前输出。');
  updateControls();
  function tick(){
   if(own!==generation)return;
   if(document.hidden){stop('页面已离开，未完成的输出不记回执。');return;}
   const elapsed=clock.elapsedMs();
   if(elapsed===null||!Number.isFinite(elapsed)){stop('播放时钟已停止，未完成的输出不记回执。');return;}
   present.elapsedMs=Math.min(plan.durationMs,elapsed);
   if(elapsed>=0&&elapsed<2*plan.loopMs){
    present.seenLoops|=elapsed<plan.loopMs?1:2;
    if(visual){
     if(present.visualLast===null?elapsed>350:elapsed-present.visualLast>350)present.visualGap=true;
     present.visualLast=elapsed;
    }
   }
   if(elapsed>=plan.durationMs){
    if(visual&&(present.seenLoops!==3||present.visualGap||2*plan.loopMs-(present.visualLast??0)>350)){
     stop('静默预览未完整显示两轮，不记回执。请重新开始。');return;
    }
    present.running=false;audio.stop();receipts[station]=visual?'visual':'audio';renderPacket();
    setText(ui.playhead,label[station]+' · 完成两轮'+(visual?'静默预览':'本机试听'));
    setText(ui.status,'两轮呈现结束。可核对当前材料，或继续检查另一张桌子。');
   }else{
    const cycle=elapsed<plan.loopMs?1:2;
    setText(ui.playhead,label[station]+' · '+(elapsed<0?'待起音':elapsed>=2*plan.loopMs?'收束中':'第 '+cycle+' 轮'));
    draw();frame=requestAnimationFrame(tick);
   }
  }
  frame=requestAnimationFrame(tick);
 }catch{if(own===generation)stop('本机声音不可用，可选择静默预览。');}
}
function checked(){
 if(!gradeAvailable())return;
 const result=grade(study.id,draft);
 if(!result)return;
 const parts={
  length:'循环格数符合委托',pickup:'弱起完整',tail:'尾音完整',seam:'接缝仅跟随新一轮标记',
  teacherAudio:'讲台保留拍点、伴奏与参考声音',teacherScore:'讲台保留参考谱',
  learnerAudio:'练习桌保留拍点与伴奏，不接入参考声音',learnerScore:'练习桌不接入参考谱'
 };
 ui.result.replaceChildren(text('h3',result.passed?'两路素材都符合这项备课委托':'素材还有可修订的地方'),
  list(Object.entries(parts).map(([k,name])=>(result[k]?'通过：':'待修订：')+name)),
  text('p',Object.values(receipts).includes('visual')?'这份核对含静默预览，不声称实际听过。':'本机软件试听已完成，不代表听者学习成效。'));
 ui.result.hidden=false;ui.result.focus({preventScroll:true});ui.result.scrollIntoView({block:'nearest'});
}
function choice(){
 updateControls();draw();
}
for(const b of headings)b.addEventListener('click',()=>{if(b.dataset.study!==study.id)setCase(b.dataset.study);});
ui.reset.addEventListener('click',()=>setCase(study.id,'本案已清空；没有继续播放。'));
ui['write-loop'].addEventListener('click',()=>{
 if(ui.start.value===''||ui.end.value===''){setText(ui.status,'先选择两个切点。');return;}
 write({type:'cut',startTick:Number(ui.start.value),endTick:Number(ui.end.value)},'已写入截取窗口；两路需要重新核对。');
});
ui['write-seam'].addEventListener('click',()=>{
 if(!ui.seam.value){setText(ui.status,'先选择一种接缝提示。');return;}
 write({type:'seam',value:ui.seam.value},'已写入接缝提示；两路需要重新核对。');
});
for(const k of ['connect','disconnect'])ui[k].addEventListener('click',()=>{
 const owned=document.activeElement===ui[k],station=ui.station.value,track=ui.track.value,enabled=k==='connect';
 if(write({type:'route',station,track,enabled},label[station]+(enabled?'已接入':'已断开')+label[track]+'；两路请重新核对。')
    &&owned&&!document.hidden)ui.track.focus({preventScroll:true});
});
for(const station of ['teacher','learner'])ui['play-'+station].addEventListener('click',()=>preview(station));
ui.stop.addEventListener('click',()=>stop());
ui['visual-only'].addEventListener('change',()=>stop('呈现方式已选择，下次主动试听才应用。'));
ui.check.addEventListener('click',checked);
for(const k of ['station','track'])ui[k].addEventListener('change',choice);
ui.canvas.addEventListener('pointerup',event=>{
 if(ui.canvas.hidden)return;
 const r=ui.canvas.getBoundingClientRect();
 const hit=hitTeachingLoopStudio(projectTeachingLoopStudio(r.width,r.height,study,{station:ui.station.value,track:ui.track.value}),event.clientX-r.left,event.clientY-r.top);
 if(['track','station'].includes(hit?.kind)){
  ui[hit.kind].value=hit.value;choice();
  setText(ui.status,'预选 '+label[hit.value]+'；尚未更改接线。');
 }
});
ui.canvas.addEventListener('keydown',event=>{
 const k=event.key;
 if(!['Enter',' ','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(k))return;
 event.preventDefault();
 if(k==='Enter'||k===' '){ui.station.focus();return;}
 if(k==='ArrowLeft'||k==='ArrowRight')ui.station.value=k==='ArrowLeft'?'teacher':'learner';
 else{
  const ids=study.tracks.map(t=>t.id),index=ids.indexOf(ui.track.value);
  ui.track.value=ids[(index+(k==='ArrowUp'?ids.length-1:1))%ids.length];
 }
 choice();setText(ui.status,'已预选当前桌或线路；尚未更改接线。');
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)stop('页面已离开，试听已停止。');});
window.addEventListener('pagehide',()=>stop());
for(const m of [motion,forced])m.addEventListener?.('change',()=>draw());
if(globalThis.ResizeObserver)new ResizeObserver(()=>draw()).observe(ui.canvas);
else window.addEventListener('resize',draw);
setCase('guide');
