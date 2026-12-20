import {getStudy,emptyDraft,update,grade,auditionPlan} from './rhythmic-scaling-model.js';
import {createRhythmicScalingTransport} from './rhythmic-scaling-audio.js';
import {projectRhythmicScaling,hitRhythmicScaling,drawRhythmicScaling} from './rhythmic-scaling-scene.js';

const $=id=>document.getElementById('rs-'+id);
const el=(tag,value='')=>{const node=document.createElement(tag);node.textContent=value;return node;};
const text=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value;};
const canvas=$('canvas'),shell=$('stage-shell');
const caseButtons=[...document.querySelectorAll('[data-rs-case]')];
const playButtons=[...document.querySelectorAll('[data-rs-play]')];
const mode=()=>$('mode').checked?'visual':'audio';
const labels={reference:'原谱',draft:'已写稿','tempo-only':'只改拍速对照'};
const force=matchMedia('(forced-colors: active)'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
const state={study:null,pending:null,draft:null,result:null,opened:false,context:null,run:null,shown:null,
  frame:null,projection:null,hover:null,focus:null,receipt:new Map()};
const transport=createRhythmicScalingTransport(()=>cancel('声音中断。本次没有完整呈现。'));
const notes=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const pitchName=n=>notes[n%12]+(Math.floor(n/12)-1);
const kindName=span=>span.kind==='rest'?'休止':'音符 '+pitchName(span.pitch);
const signature=d=>d.steps.join(',')+'|'+(d.basis??'');
const dirty=()=>signature(state.draft)!==signature(state.pending);
const enough=d=>d.steps.every(n=>n!==null);
const chunkSteps=d=>d.steps.map(n=>n===null?'未选':n+' 格').join(' / ');
const playBtn=name=>playButtons.find(b=>b.dataset.rsPlay===name);

function clearResult(){
  state.result=null;
  $('result').hidden=true;$('result').replaceChildren();delete $('result').dataset.passed;
}
function dataDraft(node,draft){
  node.dataset.steps=draft.steps.join(',');node.dataset.basis=draft.basis??'';
}
function choices(){
  for(const {id} of state.study.segments)$('step-'+id).value=String(state.pending.steps[id]??'');
  $('basis').value=state.pending.basis??'';
}
function sync(){
  const locked=!state.opened||!!state.run;
  $('open').disabled=state.opened;
  $('mode').disabled=!state.opened;
  $('basis').disabled=locked;
  for(const {id} of state.study.segments)$('step-'+id).disabled=locked;
  choices();
  $('stop').disabled=!state.run;
  $('write').disabled=locked||!dirty()||!enough(state.pending);
  $('check').disabled=locked||dirty()||!enough(state.draft)||state.draft.basis===null;
  playBtn('reference').disabled=locked;
  playBtn('draft').disabled=locked||!enough(state.draft);
  playBtn('tempo-only').hidden=!state.result?.passed;
  playBtn('tempo-only').disabled=locked||!state.result?.passed;
  if(state.run?.started!==null&&state.run?.started!==undefined)shell.dataset.playing=state.run.source;
  else delete shell.dataset.playing;
  dataDraft($('pending'),state.pending);
  dataDraft($('draft'),state.draft);
  const missing=state.pending.steps.filter(n=>n===null).length;
  const extra=missing?'还缺 '+missing+' 段时值。':state.pending.basis===null?'可以先回放；核对前还需选择依据并写入。':'';
  text('pending',state.opened?
    (dirty()?'待写入｜':'工作值｜')+chunkSteps(state.pending)+'。'+extra:'展开工作谱后才能选择时值。');
  text('draft',enough(state.draft)?'已写稿｜'+chunkSteps(state.draft)+'。':'未写入改写稿。');
  $('receipts').replaceChildren(...Object.keys(labels).map(k=>{
    const m=state.receipt.get(k)??'',item=el('li',labels[k]+' · '+(m==='audio'?'音频已呈现':m==='visual'?'事件时间线已呈现':'待呈现'));
    item.hidden=k==='tempo-only'&&!state.result?.passed;
    item.dataset.rsReceipt=k;item.dataset.completed=String(!!m);item.dataset.mode=m;
    return item;
  }));
  paint();
}
function fillChoices(){
  const fields=$('fields');
  fields.replaceChildren(...state.study.segments.map(s=>{
    const lbl=el('label',s.id+1+' · '+kindName(s)+'的改写时值');
    const select=el('select');select.id='rs-step-'+s.id;
    select.replaceChildren(new Option('未选',''),...state.study.stepOptions.map(n=>new Option(n+' 格',String(n))));
    select.addEventListener('change',()=>edit({type:'steps',index:s.id,value:select.value===''?null:Number(select.value)}));
    select.addEventListener('focus',()=>{state.focus=s.id;paint();});
    select.addEventListener('blur',()=>{if(state.focus===s.id)state.focus=null;paint();});
    lbl.append(select);return lbl;
  }));
  $('basis').replaceChildren(new Option('未选',''),...state.study.basisOptions.map(x=>new Option(x.label,x.id)));
}
function openScore(){
  if(state.opened)return;
  state.opened=true;
  const seq=auditionPlan(state.study.id,'reference').spans;
  $('score').replaceChildren(...seq.map(s=>{
    const li=el('li');
    li.append(el('strong',s.id+1+' · '+kindName(s)),el('span',s.steps+' 格 · 格 '+s.startStep+'–'+s.endStep));
    Object.assign(li.dataset,{segment:String(s.id),kind:s.kind,steps:String(s.steps),pitch:String(s.pitch??'')});
    return li;
  }));
  $('score').hidden=false;
  text('status','工作谱已展开。可比较原谱，也可从任一段开始填。');
  sync();
}
function edit(action){
  if(state.run||!state.opened)return;
  const next=update(state.study.id,state.pending,action);
  if(!next||signature(next)===signature(state.pending))return;
  state.pending=next;
  if(state.shown?.source==='tempo-only')clearTimeline();
  clearResult();state.receipt.delete('tempo-only');
  text('status','待写入的选项已调整；已写稿未改。');
  sync();
}
function write(){
  if($('write').disabled)return;
  state.draft=state.pending;
  if(state.shown?.source!=='reference')clearTimeline();
  state.receipt.delete('draft');state.receipt.delete('tempo-only');
  clearResult();
  text('status',state.draft.basis===null?'时值已写入，可回放。选好依据再写入，即可核对。':'改写稿已写入；可以播放或核对。');
  sync();
}
function check(){
  if($('check').disabled)return;
  const result=grade(state.study.id,state.draft);
  if(!result?.complete)return;
  const title=result.passed?(state.study.id==='guide'?'导练改写稿通过':'迁移改写稿通过'):'改写稿还需要调整';
  const heading=el('h4',title);heading.tabIndex=-1;
  const lines=state.study.segments.map(s=>{
    const ok=result.segments[s.id],item=el('li',(s.id+1)+' · '+kindName(s)+'：'+(ok?'符合比例':'还需按比例改写'));
    item.dataset.rsSegment=String(s.id);item.dataset.correct=String(ok);
    return item;
  });
  const basis=el('li',result.basis?'依据：对准了固定的公共节拍。':'依据：请比较每一段和固定的公共节拍。');
  basis.dataset.rsBasisResult=String(result.basis);
  const list=el('ul');list.append(...lines,basis);
  const out=$('result');
  out.replaceChildren(heading,list);
  if(!result.passed&&result.total&&!result.segments.every(Boolean))out.append(el('p','总时长碰巧正确，但各段之间的边界不都正确。'));
  if(result.passed)out.append(el('p','现在可对比只改拍速的版本。同一音长的毫秒数不代表音值写法相同。'));
  out.dataset.passed=String(result.passed);out.hidden=false;state.result=result;
  sync();heading.focus();
}
function clearTimeline(){
  state.shown=null;$('timeline').replaceChildren();$('ledger').hidden=true;$('ledger').open=false;
}
function showTimeline(plan){
  state.shown=plan;
  const noteRows=plan.spans.map(s=>({...s,role:s.kind,id:'segment-'+s.id,segment:s.id}));
  const clickRows=plan.events.filter(e=>e.role==='click');
  const rows=[...noteRows,...clickRows].sort((a,b)=>a.atMs-b.atMs||(a.role==='click'?-1:1));
  $('timeline').replaceChildren(...rows.map(r=>{
    const what=r.role==='click'?(r.accent?'小节首的节拍音':'节拍音'):kindName(r)+' · 段 '+(r.segment+1);
    const li=el('li',what+' · '+r.atMs+'–'+r.endMs+' ms'+(r.role==='click'?'':' · '+r.steps+' 格'));
    Object.assign(li.dataset,{atMs:String(r.atMs),endMs:String(r.endMs),role:r.role,
      pitch:String(r.pitch??''),id:r.id,segment:String(r.segment??'')});
    return li;
  }));
  text('timeline-head',labels[plan.source]+' · 本次每拍 '+plan.beatMs+' ms，开始的 '+plan.leadMs+' ms 为预备静音。休止段可能有公共节拍音，没有旋律声。');
  $('ledger').hidden=false;$('ledger').open=mode()==='visual';
}
function stopTransport(){
  state.run=null;
  if(state.frame!==null){cancelAnimationFrame(state.frame);state.frame=null;}
  transport.stop();
}
function cancel(message='已停止，本次没有完整呈现。'){
  if(!state.run)return;
  stopTransport();clearTimeline();text('media',message);sync();
}
function finish(run){
  if(state.run!==run)return;
  state.receipt.set(run.source,run.mode);
  stopTransport();
  text('media',labels[run.source]+(run.mode==='audio'?' · 音频播放完成。':' · 已显示完整事件时间线，未播放声音。'));
  sync();
}
function watch(now,run){
  state.frame=null;
  if(state.run!==run)return;
  if(document.hidden){cancel('页面离开前台。本次没有完整呈现。');return;}
  const t=run.mode==='audio'?run.audio?.elapsedMs():now-run.started;
  if(!Number.isFinite(t)){cancel('呈现时钟中断。');return;}
  // A delayed frame is not an interrupted audio output; natural source end
  // is measured by the AudioBufferSource callback, not by drawing coverage.
  if(t>=run.plan.durationMs&&(run.mode==='visual'||run.audio.completed())){finish(run);return;}
  run.clock=t;
  const display=reduce.matches?Math.floor((t-run.plan.leadMs)/run.plan.beatMs)*run.plan.beatMs+run.plan.leadMs:t;
  run.displayClock=t<run.plan.leadMs?-1:display;
  if(!reduce.matches||run.displayClock!==run.lastDraw){run.lastDraw=run.displayClock;paint();}
  state.frame=requestAnimationFrame(ts=>watch(ts,run));
}
async function play(source){
  const button=playBtn(source);
  if(!button||button.disabled||button.hidden||state.run||document.hidden)return;
  const plan=auditionPlan(state.study.id,source,state.draft);
  if(!plan)return;
  const run=state.run={source,plan,mode:mode(),clock:-1,audio:null,started:null,lastDraw:null};
  state.receipt.delete(source);clearTimeline();
  text('media','正在准备 '+labels[source]+'。');sync();
  if(run.mode==='audio'){
    try{run.audio=await transport.start(plan);}
    catch{if(state.run===run)cancel('未能启动声音。可改用只看事件。');return;}
    if(state.run!==run)return;
    if(!run.audio){cancel('没有启动声音。');return;}
  }
  run.started=performance.now();
  showTimeline(plan);text('media','正在呈现 '+labels[source]+'。');sync();
  state.frame=requestAnimationFrame(ts=>watch(ts,run));
}
function reset(id){
  const study=getStudy(id);
  if(!study)return;
  stopTransport();clearTimeline();clearResult();
  Object.assign(state,{study,pending:emptyDraft(id),draft:emptyDraft(id),opened:false,hover:null,focus:null});
  state.receipt.clear();
  $('score').replaceChildren();$('score').hidden=true;$('mode').checked=false;
  text('brief',study.brief);
  $('meter').replaceChildren(...[study.meter+' 拍',study.stepMs+' ms / 格',study.beatMs+' ms / 拍','时值比 '+study.ratio.num+'∶'+study.ratio.den].map(s=>el('span',s)));
  $('source').href=study.source.url;text('source',study.source.title);text('source-note',study.source.note);
  for(const b of caseButtons)b.setAttribute('aria-pressed',String(b.dataset.rsCase===id));
  fillChoices();text('media','尚未呈现。');text('status','请先展开原谱。');
  sync();
}
function paint(){
  if(!state.context||canvas.hidden||!state.study)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w<=0||h<=0)return;
  const scale=Math.min(devicePixelRatio||1,1.65,1480/w),pw=Math.max(1,Math.round(w*scale)),ph=Math.max(1,Math.round(h*scale));
  if(canvas.width!==pw)canvas.width=pw;
  if(canvas.height!==ph)canvas.height=ph;
  state.context.setTransform(pw/w,0,0,ph/h,0,0);
  state.projection=projectRhythmicScaling(w,h,state.study,{
    pending:state.pending,draft:state.draft,opened:state.opened,editing:!state.run,
    camera:$('view').value,overview:$('range').value==='overview',changed:dirty(),
    plan:state.run?.plan??state.shown,clockMs:state.run?.clock,cursorMs:state.run?.displayClock,source:state.run?.source,
    focus:state.hover??state.focus,
  });
  drawRhythmicScaling(state.context,state.projection,state.study);
}
function renderer(){
  try{state.context=force.matches?null:canvas.getContext('2d');}catch{state.context=null;}
  canvas.hidden=!state.context;$('fallback').hidden=!!state.context;
  $('view').disabled=$('range').disabled=!state.context;
  shell.dataset.renderer=state.context?'canvas2d':'native';shell.dataset.ready='true';
  text('stage-note',state.context?'斜看能看见两层轨道，俯看对齐起音边界；两者使用同一把时间尺。':'已使用原生控件；无需画布即可填写、播放和核对。');
  if(!state.context)state.projection=null;
  paint();
}
function pick(e){
  if(!state.projection||canvas.hidden)return null;
  const r=canvas.getBoundingClientRect();
  if(!r.width||!r.height)return null;
  return hitRhythmicScaling(state.projection,(e.clientX-r.left)*canvas.clientWidth/r.width,(e.clientY-r.top)*canvas.clientHeight/r.height);
}
for(const b of caseButtons)b.addEventListener('click',()=>{if(state.study?.id!==b.dataset.rsCase)reset(b.dataset.rsCase);});
for(const b of playButtons)b.addEventListener('click',()=>void play(b.dataset.rsPlay));
$('open').addEventListener('click',openScore);
$('reset').addEventListener('click',()=>reset(state.study.id));
$('stop').addEventListener('click',()=>cancel());
$('check').addEventListener('click',check);
$('write').addEventListener('click',write);
$('basis').addEventListener('change',()=>edit({type:'basis',value:$('basis').value||null}));
$('mode').addEventListener('change',()=>{
  if(state.run)cancel('已改变呈现方式；本次没有完整呈现。');
  state.receipt.clear();clearTimeline();text('media','已改变呈现方式。');sync();
});
$('view').addEventListener('change',paint);
$('range').addEventListener('change',paint);
canvas.addEventListener('click',e=>{const target=pick(e);if(target)$('step-'+target.index).focus();});
canvas.addEventListener('pointermove',e=>{
  const found=pick(e)?.index??null;
  if(found!==state.hover){state.hover=found;canvas.style.cursor=found===null?'':'pointer';paint();}
});
canvas.addEventListener('pointerleave',()=>{state.hover=null;canvas.style.cursor='';paint();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel('页面离开前台。本次没有完整呈现。');});
window.addEventListener('pagehide',()=>cancel());
window.addEventListener('resize',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);
force.addEventListener?.('change',renderer);reduce.addEventListener?.('change',paint);
reset('guide');renderer();
