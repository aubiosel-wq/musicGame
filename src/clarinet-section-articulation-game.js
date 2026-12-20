import { createClarinetSectionSession } from './clarinet-section-articulation-session.js';
import { createClarinetSectionTransport } from './clarinet-section-articulation-audio.js';
import { projectClarinetSectionArticulation, hitClarinetSectionArticulation,
 drawClarinetSectionArticulation } from './clarinet-section-articulation-scene.js';

export function clarinetSectionClockBin(study,elapsedMs){
 const ticks=study?.barTicks,tickMs=study?.tickMs;
 if(study?.meter!=='3/8'||!Number.isInteger(ticks)||ticks<=0||ticks%3!==0||
    !Number.isFinite(tickMs)||tickMs<=0||study.durationMs!==2*ticks*tickMs||
    !Number.isFinite(elapsedMs)||elapsedMs<0||elapsedMs>=study.durationMs)return null;
 return Math.floor(elapsedMs/(ticks/3*tickMs));
}

export function mountClarinetSection(root,{leave=()=>{}}={}){
 const $=key=>root.querySelector('#csr-'+key);
 const required=['transport','meter','meter-readout','back','brief','monitor','play-ref','play-self','play-all','quiet','stop','status','score',
  'follow','head-gate','shift','run-gate','write','undo','check','written','receipts','result','canvas','stage-keys','fallback'];
 const ui=Object.fromEntries(required.map(key=>[key,$(key)]));
 if(Object.values(ui).some(node=>!node))throw new Error('Incomplete section rehearsal controls');
 const s=createClarinetSectionSession(), forced=matchMedia('(forced-colors: active)'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const role={flute:'长笛席',principal:'单簧管首席',guides:'两席参考',self:'二席',all:'全台'};
 const notes=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
 const note=n=>notes[n%12]+(Math.trunc(n/12)-1);
 const describe=(v,u=' 格')=>v===null?'未写':v+u;
 const numberOrBlank=n=>n===''?null:Number(n);
 const columns={'follow':'anchor','head-gate':'headGate','run-gate':'runGate','shift':'shift'};
 const refChoice = () => ui.follow.value||null;
 const chosenRow = () => ({anchor:refChoice(),headGate:numberOrBlank(ui['head-gate'].value),
   runGate:numberOrBlank(ui['run-gate'].value),shift:numberOrBlank(ui.shift.value)});
 const unapplied = () => {const proposed=chosenRow(),current=s.view().draft[section];return Object.keys(proposed).some(k=>proposed[k]!==current[k]);};
 let open=false, section=0, pending=null, run=null, frame=0, drawing;
 try{drawing=ui.canvas.getContext('2d');}catch{/* Native controls remain complete. */}
 const transport=createClarinetSectionTransport({interrupted:()=>halt('声音中断，本轮未留下完整试听回执。')});
 const say=x=>{if(ui.status.textContent!==x)ui.status.textContent=x;};
 const clockCells=[...ui.meter.querySelectorAll('[data-csr-clock-bin]')];
 if(clockCells.length!==6||clockCells.some((n,i)=>Number(n.dataset.csrClockBin)!==i))throw Error('Incomplete public time ruler');
 let clockKey='', pressedCell=null;
 function setMeter(state,audible=null,bin=null){
  const mode=audible===null?null:audible?'audio':'visual';
  const key=state+'/'+mode+'/'+bin;if(key===clockKey)return;clockKey=key;
  ui.meter.dataset.state=state;
  if(mode===null)delete ui.meter.dataset.mode;else ui.meter.dataset.mode=mode;
  if(bin===null)delete ui.meter.dataset.bin;else ui.meter.dataset.bin=String(bin);
  const next=bin===null?null:clockCells[bin];
  if(next!==pressedCell){pressedCell?.removeAttribute('data-now');next?.setAttribute('data-now','');pressedCell=next;}
  ui['meter-readout'].textContent=state==='running'?
   (mode==='visual'?'静默 · ':'')+'第 '+(1+Math.floor(bin/3))+' 小节 · 八分位 '+(1+bin%3):
   state==='waiting'?(mode==='visual'?'静默 · 准备':'等待声音时钟'):
   state==='done'?(mode==='visual'?'静默时轴已走完':'公共时轴已走完'):'未开始';
 }

 function shape(){
  const r=ui.canvas.getBoundingClientRect(), state=s.view();
  return projectClarinetSectionArticulation(r.width,r.height,state.study,
   {bar:section,monitor:ui.monitor.value});
 }
 function paint(){
  if(!open)return;
  const c=ui.canvas;
  if(!drawing||forced.matches){
   const prior=document.activeElement===c;c.hidden=true;c.tabIndex=-1;ui['stage-keys'].hidden=true;ui.fallback.hidden=false;
   if(prior&&!document.hidden)ui.monitor.focus({preventScroll:true});return;
  }
  const prior=document.activeElement===c;
  // Measure the available board even when the previous size hid the canvas.
  const r=c.parentElement.getBoundingClientRect();
  const tooNarrow=r.width<216;
  c.hidden=tooNarrow;c.tabIndex=tooNarrow?-1:0;ui['stage-keys'].hidden=tooNarrow;ui.fallback.hidden=!tooNarrow;
  if(tooNarrow){if(prior&&!document.hidden)ui.monitor.focus({preventScroll:true});return;}
  const p=shape();if(!p?.available)return;
  const state=s.view(), d=Math.min(devicePixelRatio||1,2),w=Math.round(p.w*d),h=Math.round(p.h*d);
  if(c.width!==w||c.height!==h){c.width=w;c.height=h;}
  drawing.setTransform(d,0,0,d,0,0);
  drawClarinetSectionArticulation(drawing,p,state.study,{draft:state.draft,reducedMotion:reduced.matches,
   play:run?{id:state.study.id,elapsedMs:run.elapsed,running:true,visual:!run.ticket.audible}:null});
 }
 function hydrate(){
  const state=s.view(), row=state.draft[section];
  for(const [id,key] of Object.entries(columns))ui[id].value=row[key]===null?'':String(row[key]);
  ui.score.textContent='第 '+(section+1)+' 小节 · B♭ 单簧管写音：'+state.study.written[section].map(note).join('、')+'。起音格 0、8、12、16、20。';
  for(const b of root.querySelectorAll('[data-csr-bar]'))b.setAttribute('aria-pressed',String(Number(b.dataset.csrBar)===section));
 }
 function refresh(){
  const state=s.view(),row=state.draft[section],stems=state.referenceReceipts;
  const dirty=unapplied();
  ui.stop.disabled=!pending&&!run;ui.check.disabled=!state.checkAvailable||dirty;
  ui['play-self'].disabled=dirty;ui['play-all'].disabled=dirty;ui.undo.disabled=!dirty;
  for(const b of root.querySelectorAll('[data-csr-study]'))b.setAttribute('aria-pressed',String(b.dataset.csrStudy===state.study.id));
  ui.written.textContent='已写稿：参考 '+(role[row.anchor]||'未写')+'；首音 '+describe(row.headGate)+'；每个短音 '+describe(row.runGate)+'；起拍偏移 '+describe(row.shift)+'。';
  ui.receipts.textContent='参考呈现：'+(stems.length?stems.map(scope=>role[scope]).join('、'):'尚无')+
   '。当前全台稿：'+(state.currentDraftPresented?'已完整呈现':'尚无完整呈现回执')+'。';
  ui.brief.textContent=state.study.id==='guide'?
   '先分别比较两个实际声部：哪个与本席的相邻音程及谱上起点相合？再核对长度。':
   '节拍与谱格未变；参考关系和实际声音已变。先听写入依据，不要把强弱当答案。';
  if(!state.reviewed){ui.result.hidden=true;ui.result.replaceChildren();}else ui.result.hidden=dirty;
  paint();
 }
 function halt(message=''){
  transport.stop();s.cancel();cancelAnimationFrame(frame);pending=null;run=null;setMeter('idle');
  if(message)say(message);refresh();
 }
 function tick(){
  if(!open||document.hidden){halt('呈现已中断。');return;}
  const r=run;if(!r)return;
  const t=r.read();
  if(!Number.isFinite(t)){halt('声音时钟已停止，本轮不记回执。');return;}
  if(t>=r.ticket.plan.durationMs){
   s.finish(r.ticket,{sameNativeClock:r.ticket.audible,playedNaturally:true,elapsedMs:t,eventsScheduled:r.eventsScheduled});
   run=null;transport.stop();setMeter('done',r.ticket.audible);
   say(r.ticket.audible?'呈现结束。可重听同一版本。':'静默时间轴已结束，本轮没有试听回执。');
   refresh();return;
  }
  const bin=clarinetSectionClockBin(r.study,t);if(bin!==null)setMeter('running',r.ticket.audible,bin);
  r.elapsed=t;paint();frame=requestAnimationFrame(tick);
 }
 async function play(scope){
  if((scope==='self'||scope==='all')&&unapplied()){say('先写入或撤回当前选择。');return;}
  halt();const audible=!ui.quiet.checked,ticket=s.request(scope,{audible});
  if(!ticket){say('本席还没有可呈现的音；先写入时值或选择参考。');refresh();return;}
  pending=ticket;setMeter('waiting',audible);say(audible?'正在启动'+role[scope]+'。':'准备静默呈现；不记试听回执。');refresh();
  try{
   const begin=performance.now();
   const handle=audible?await transport.start(ticket.plan,()=>open&&pending===ticket&&!document.hidden):null;
   if(pending!==ticket||!open)return;
   if((audible&&!handle)||document.hidden){halt('声音未启动，本轮不记试听回执。');return;}
   pending=null;run={ticket,study:s.view().study,elapsed:-1,
    read:audible?handle.elapsedMs:()=>performance.now()-begin,
    eventsScheduled:audible?handle.eventsScheduled:0};
   say(audible?role[scope]+'正在呈现。':'静默呈现，不播放声音。');
   refresh();frame=requestAnimationFrame(tick);
  }catch{if(pending===ticket)halt('声音未能启动。可以继续看谱与写入，本轮未试听。');}
 }
 function monitor(value){
  if(!['guides','flute','principal'].includes(value))return;
  if(run||pending)halt();else setMeter('idle');
  ui.monitor.value=value;say('已选'+role[value]+'；没有播放，也没有写入参考席。');refresh();
 }
 for(const b of root.querySelectorAll('[data-csr-study]'))b.addEventListener('click',()=>{
  const next=b.dataset.csrStudy;if(s.view().study.id===next)return;
  halt();s.reset(next);section=0;ui.monitor.value='guides';hydrate();
  say('已切换材料，上一轮草稿与回执不带入。');refresh();
 });
 for(const b of root.querySelectorAll('[data-csr-bar]'))b.addEventListener('click',()=>{
  if(unapplied()){say('先写入或撤回当前选择，再翻小节。');return;}
  section=Number(b.dataset.csrBar);hydrate();refresh();
 });
 for(const id of Object.keys(columns))ui[id].addEventListener('change',()=>{
  if(pending||run)halt();
  say(unapplied()?'选择还没有写入。':'选择与已写稿一致。');refresh();
 });
 ui.undo.addEventListener('click',()=>{hydrate();say('未写选择已撤回，原稿不变。');refresh();});
 ui.monitor.addEventListener('change',()=>monitor(ui.monitor.value));
 ui['play-ref'].addEventListener('click',()=>void play(ui.monitor.value));
 ui['play-self'].addEventListener('click',()=>void play('self'));
 ui['play-all'].addEventListener('click',()=>void play('all'));
 ui.quiet.addEventListener('change',()=>halt(ui.quiet.checked?'只看公共时轴，不记录试听结果。':'声音可用时请主动呈现。'));
 ui.stop.addEventListener('click',()=>halt('已停止；未完成的呈现不计。'));
 ui.write.addEventListener('click',()=>{
  const wrote=s.writeBar(section,chosenRow());
  if(wrote==='written'){halt('已写入本小节。请用新稿重听全台；固定参考回执保留。');}
  else {say(wrote==='unchanged'?'与当前稿一致。':'所选项目未写入。');refresh();}
 });
 ui.check.addEventListener('click',()=>{
  if(unapplied())return;
  const g=s.check();if(!g)return;
  const line=document.createElement('p'),list=document.createElement('ul');
  line.textContent='两小节核对 · '+g.rows.filter(x=>x.passed).length+'/2';
  const fmt=(x)=>x?'吻合':'再检查';
  g.rows.forEach((x,i)=>{
   const li=document.createElement('li');
   li.textContent='第 '+(i+1)+' 小节：参考席 '+fmt(x.anchor)+'；首音长度 '+fmt(x.head)+'；短音长度 '+fmt(x.run)+'；起拍格 '+fmt(x.phase)+'。';
   list.append(li);
  });
  ui.result.replaceChildren(line,list);ui.result.hidden=false;ui.result.focus();
 });
 ui.canvas.addEventListener('click',event=>{
  if(!event.isTrusted||event.button!==0||ui.canvas.hidden)return;
  const r=ui.canvas.getBoundingClientRect();
  const hit=hitClarinetSectionArticulation(shape(),event.clientX-r.left,event.clientY-r.top);
  if(hit?.kind==='monitor')monitor(hit.value);
 });
 ui.canvas.addEventListener('keydown',event=>{
  if(event.repeat||event.ctrlKey||event.metaKey||event.altKey)return;
  const value={ArrowLeft:'flute',ArrowRight:'principal',ArrowUp:'guides'}[event.key];
  if(value){event.preventDefault();monitor(value);}
 });
 ui.back.addEventListener('click',()=>leave());
 document.addEventListener('visibilitychange',()=>{if(open&&document.hidden)halt('已离开视图；未完成的呈现不计。');});
 window.addEventListener('pagehide',()=>{if(open)halt();});
 forced.addEventListener?.('change',paint);reduced.addEventListener?.('change',paint);
 if(globalThis.ResizeObserver)new ResizeObserver(paint).observe(ui.canvas.parentElement);
 else window.addEventListener('resize',paint);
 return Object.freeze({
  show(){open=true;root.hidden=false;hydrate();refresh();ui.transport.focus();},
  hide(){open=false;halt();root.hidden=true;},
 });
}
