import {getStudy,emptyDraft,update,grade,auditionPlan} from './bass-pedal-point-model.js';
import {createBassPedalPointTransport} from './bass-pedal-point-audio.js';
import {projectBassPedalPoint,drawBassPedalPoint,hitBassPedalPoint} from './bass-pedal-point-scene.js';

const $=name=>document.getElementById('bp-'+name);
const make=(tag,s='')=>{const e=document.createElement(tag);e.textContent=s;return e;};
const setText=(id,s)=>{const e=$(id);if(e.textContent!==s)e.textContent=s;};
const plays=[...document.querySelectorAll('[data-bp-play]')];
const cases=[...document.querySelectorAll('[data-bp-case]')];
const sourceLabels={upper:'上方和声',a:'甲',b:'乙',draft:'低音稿'};
const required=['upper','a','b'], indices=[0,1,2];
const relationLabels={member:'属于',foreign:'不属于'};
const notes=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const note=p=>notes[p%12]+(Math.floor(p/12)-1);
const canvas=$('canvas'), shell=$('stage-shell');
const forced=matchMedia('(forced-colors:active)'),reduced=matchMedia('(prefers-reduced-motion:reduce)');
const state={study:null,pending:null,draft:null,opened:false,run:null,epoch:0,raf:null,
  context:null,projection:null,hover:null,shownPlan:null,sceneFromTake:false,receipts:new Map(),proofNodes:new Map()};
const transport=createBassPedalPointTransport(()=>cancel('声音中断。本次不算完整呈现。'));
const mode=()=>$('mode').checked?'visual':'audio';
const hasProof=source=>state.receipts.get(source)===mode();
const compared=()=>required.every(hasProof);
const signature=d=>[d.take,...d.relations,d.basis].join('|');
const pending=()=>signature(state.pending)!==signature(state.draft);
const media=s=>setText('media',s),status=s=>setText('status',s);
const playButton=key=>plays.find(b=>b.dataset.bpPlay===key);
const draftComplete=d=>!!grade(state.study.id,d)?.complete;

function clearResult(){
  $('result').replaceChildren();$('result').hidden=true;delete $('result').dataset.passed;
}
function identify(el,d){
  el.dataset.version=d.take??'';
  el.dataset.relations=d.relations.join(',');
  el.dataset.basis=d.basis??'';
}
function words(d){
  return '候选 '+(sourceLabels[d.take]??'未选')+' · 三段：'+d.relations.map(r=>relationLabels[r]??'未选').join(' / ')+
    ' · '+(state.study.basisOptions.find(b=>b.id===d.basis)?.label??'未选依据')+'。';
}
function sync(){
  const locked=!state.opened||!!state.run;
  $('open').disabled=state.opened||!!state.run;
  $('mode').disabled=!state.opened;
  $('version').disabled=locked;$('version').value=state.pending.take??'';
  $('boundary').disabled=locked;$('boundary').value=state.pending.basis??'';
  for(const i of indices){
    const field=$('members-'+i);
    field.disabled=locked;field.value=state.pending.relations[i]??'';
  }
  for(const name of required)playButton(name).disabled=locked;
  playButton('draft').disabled=locked||!draftComplete(state.draft);
  $('stop').disabled=!state.run;
  $('write').disabled=locked||!pending()||!draftComplete(state.pending);
  $('check').disabled=locked||pending()||!compared()||!draftComplete(state.draft);
  for(const [name,row] of state.proofNodes){
    const got=hasProof(name);
    row.dataset.complete=String(got);
    row.dataset.mode=got?mode():'';
    row.textContent=sourceLabels[name]+' · '+(got?(mode()==='visual'?'事件已呈现':'音频已呈现'):'待完整呈现');
  }
  identify($('pending'),state.pending);identify($('draft'),state.draft);
  setText('pending',state.opened?'待写入｜'+words(state.pending):'打开工作谱后可以开始预选。');
  setText('draft',draftComplete(state.draft)?'已写入｜'+words(state.draft):'未写入低音稿。');
  paint();
}
function fillField(id,options,label){
  $(id).replaceChildren(new Option('未选',''),...options.map(o=>new Option(label?.(o)??o.label,o.id)));
}
function fillProof(){
  const rows=required.map(name=>{
    const el=make('li');
    el.dataset.bpProof=name;state.proofNodes.set(name,el);return el;
  });
  $('proof').replaceChildren(...rows);
}
function openScore(){
  if(state.opened||state.run)return;
  state.opened=true;
  $('score-bass').hidden=false;
  setText('score-bass','本案固定低音：'+note(state.study.pedalPitch)+'。判断和声成员时比较音级，不要求出现在同一八度。');
  const rows=state.study.spans.map(s=>{
    const li=make('li',s.label+' · '+s.chord+' · '+s.pitches.map(note).join('、')+' · '+s.atMs+'–'+s.endMs+' ms');
    Object.assign(li.dataset,{span:String(s.id),chord:s.chord,pitches:s.pitches.join(',')});
    return li;
  });
  $('score').replaceChildren(...rows);
  status('原始和声与固定音高已展开。请分别呈现上方和声、甲、乙。');
  sync();
}
function edit(action){
  if(!state.opened||state.run)return;
  const next=update(state.study.id,state.pending,action);
  if(!next||signature(next)===signature(state.pending))return;
  state.pending=next;
  if(action.type==='take')state.sceneFromTake=true;
  clearResult();status('已预选；低音稿没有改变。');sync();
}
function commit(){
  if($('write').disabled)return;
  state.draft=state.pending;
  clearResult();status('已写入低音稿，可回放或对照完成后核对。');sync();
}
function check(){
  if($('check').disabled||!compared()||pending()||state.run)return;
  const result=grade(state.study.id,state.draft);
  if(!result?.complete)return;
  const heading=make('h4',result.passed?'低音稿通过核对':'低音稿有需要调整的地方');
  heading.tabIndex=-1;
  const rows=[
    ['continuity','低音一次起音，持续跨过两处接缝',result.continuity],
    ...indices.map(i=>['membership-'+i,'第 '+(i+1)+' 段的和声关系',result.membership[i]]),
    ['basis','以穿过不含它的中间和声为依据',result.basis],
  ];
  const list=make('ul');
  for(const [key,label,ok] of rows){
    const li=make('li',label+'：'+(ok?'符合':'需要调整'));li.dataset.check=key;list.append(li);
  }
  const out=$('result');
  out.replaceChildren(heading,list);out.dataset.passed=String(result.passed);out.hidden=false;heading.focus();
}
function clearTimeline(){
  state.shownPlan=null;
  $('timeline').replaceChildren();$('ledger').hidden=true;$('ledger').open=false;
}
function showTimeline(plan){
  state.shownPlan=plan;state.sceneFromTake=false;
  $('timeline').replaceChildren(...plan.events.map(e=>{
    const label=(e.role==='pedal'?'低音':'上方')+' '+note(e.pitch)+' · '+e.atMs+'–'+e.endMs+' ms';
    const li=make('li',label);
    Object.assign(li.dataset,{id:e.id,role:e.role,span:String(e.span??''),pitch:String(e.pitch),
      atMs:String(e.atMs),endMs:String(e.endMs),startSample:String(e.startSample),endSample:String(e.endSample)});
    return li;
  }));
  $('ledger').hidden=false;$('ledger').open=mode()==='visual';
}
function stopTransport(){
  state.epoch++;state.run=null;
  if(state.raf!==null){cancelAnimationFrame(state.raf);state.raf=null;}
  transport.stop();
}
function cancel(reason='已停止，本次没有新增对照记录。'){
  if(!state.run)return;
  stopTransport();clearTimeline();media(reason);sync();
}
function finish(run){
  const complete=run.mode==='audio'?run.audio?.completed():run.bins.size===run.totalBins&&run.eventsSeen.size===run.plan.events.length;
  const same=mode()===run.mode;
  if(complete&&same&&run.name!=='draft')state.receipts.set(run.name,run.mode);
  stopTransport();
  media(complete&&same?sourceLabels[run.name]+'呈现完成。':'观察有跳过，本次没有新增对照记录。');
  sync();
}
function watch(now,token){
  state.raf=null;
  const run=state.run;
  if(!run||state.epoch!==token)return;
  if(document.hidden){cancel('页面离开前台。本次不算完整呈现。');return;}
  const t=run.mode==='audio'?run.audio?.elapsedMs():now-run.started;
  if(!Number.isFinite(t)){cancel('呈现时钟中断，本次没有新增对照记录。');return;}
  if(t>=0&&t<run.plan.durationMs&&run.mode==='visual'){
    run.bins.add(Math.floor(t/140));
    for(const event of run.plan.events)if(event.atMs<=t&&t<event.endMs)run.eventsSeen.add(event.id);
  }
  run.clock=clampToPlan(t,run.plan.durationMs);paint();
  if(t>=run.plan.durationMs&&(run.mode==='visual'||run.audio?.completed())){finish(run);return;}
  state.raf=requestAnimationFrame(ts=>watch(ts,token));
}
const clampToPlan=(value,max)=>Math.max(-1,Math.min(value,max));
async function play(name){
  if(!state.opened||state.run||document.hidden||!Object.hasOwn(sourceLabels,name)||
     (name==='draft'&&!draftComplete(state.draft)))return;
  const plan=auditionPlan(state.study.id,name==='draft'?state.draft.take:name);
  if(!plan)return;
  const token=++state.epoch;
  const run=state.run={name,plan,mode:mode(),started:performance.now(),clock:-1,
    bins:new Set(),eventsSeen:new Set(),totalBins:Math.ceil(plan.durationMs/140),audio:null};
  clearTimeline();state.sceneFromTake=false;media('正在呈现'+sourceLabels[name]+'。');sync();
  if(run.mode==='audio'){
    try{run.audio=await transport.start(plan);}
    catch{if(state.run===run&&state.epoch===token)cancel('未能启动声音。可改用只看原始事件。');return;}
    if(state.run!==run||state.epoch!==token)return;
    if(!run.audio){cancel('声音未启动。');return;}
  }
  showTimeline(plan);paint();
  state.raf=requestAnimationFrame(t=>watch(t,token));
}
function modeChanged(){
  if(state.run)cancel('已换呈现方式；本次不计。');
  state.receipts.clear();clearTimeline();clearResult();sync();
}
function reset(id){
  const study=getStudy(id);
  if(!study)return;
  stopTransport();
  Object.assign(state,{study,pending:emptyDraft(id),draft:emptyDraft(id),opened:false,hover:null,sceneFromTake:false});
  state.receipts.clear();
  $('mode').checked=false;$('score-bass').hidden=true;$('score').replaceChildren();
  setText('brief',study.brief);
  for(const button of cases)button.setAttribute('aria-pressed',String(button.dataset.bpCase===id));
  fillField('version',study.takes);
  for(const i of indices)fillField('members-'+i,study.relationOptions,o=>relationLabels[o.id]);
  fillField('boundary',study.basisOptions);
  fillProof();clearTimeline();clearResult();media('尚未呈现。');status('请先展开原始和声。');sync();
}
function paint(){
  if(!state.context||!state.study||canvas.hidden)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w<=0||h<=0)return;
  const ratio=Math.min(devicePixelRatio||1,1.5,1280/w);
  const pw=Math.max(1,Math.round(w*ratio)),ph=Math.max(1,Math.round(h*ratio));
  if(canvas.width!==pw)canvas.width=pw;
  if(canvas.height!==ph)canvas.height=ph;
  state.context.setTransform(pw/w,0,0,ph/h,0,0);
  const choice=state.pending.take;
  const plan=state.run?.plan??(state.sceneFromTake?(hasProof(choice)?auditionPlan(state.study.id,choice):null):state.shownPlan);
  state.projection=projectBassPedalPoint(w,h,state.study,{opened:state.opened,editing:!state.run,
    camera:$('view').value,plan,clockMs:state.run?.clock,pending:state.pending,
    reducedMotion:reduced.matches,focus:state.hover});
  drawBassPedalPoint(state.context,state.projection,state.study);
}
function renderer(){
  try{state.context=forced.matches?null:canvas.getContext('2d');}catch{state.context=null;}
  canvas.hidden=!state.context;$('fallback').hidden=!!state.context;$('view').disabled=!state.context;
  shell.dataset.renderer=state.context?'canvas':'native';shell.dataset.ready='true';
  setText('stage-note',state.context?'桥上三张和声牌与候选牌可点；事件轨只显示实际呈现的凭据。':'不使用画布，工作台仍可完成同一练习。');
  if(!state.context)state.projection=null;
  paint();
}
function pick(e){
  if(canvas.hidden||!state.projection)return null;
  const r=canvas.getBoundingClientRect();
  if(!r.width||!r.height)return null;
  return hitBassPedalPoint(state.projection,(e.clientX-r.left)*canvas.clientWidth/r.width,(e.clientY-r.top)*canvas.clientHeight/r.height);
}
for(const b of cases)b.addEventListener('click',()=>{if(b.dataset.bpCase!==state.study.id)reset(b.dataset.bpCase);});
for(const b of plays)b.addEventListener('click',()=>void play(b.dataset.bpPlay));
$('open').addEventListener('click',openScore);
$('stop').addEventListener('click',()=>cancel());
$('write').addEventListener('click',commit);
$('check').addEventListener('click',check);
$('mode').addEventListener('change',modeChanged);
$('version').addEventListener('change',e=>edit({type:'take',value:e.target.value||null}));
$('boundary').addEventListener('change',e=>edit({type:'basis',value:e.target.value||null}));
for(const i of indices)$('members-'+i).addEventListener('change',e=>edit({type:'relation',index:i,value:e.target.value||null}));
$('reset').addEventListener('click',()=>reset(state.study.id));
$('view').addEventListener('change',paint);
canvas.addEventListener('click',e=>{
  const target=pick(e);
  if(target?.kind==='take')edit({type:'take',value:target.value});
  if(target?.kind==='span'){
    const old=state.pending.relations[target.value],value=old===null?'member':old==='member'?'foreign':null;
    edit({type:'relation',index:target.value,value});
  }
});
canvas.addEventListener('pointermove',e=>{
  const target=pick(e);
  if(state.hover?.kind!==target?.kind||state.hover?.value!==target?.value){
    state.hover=target;canvas.style.cursor=target?'pointer':'';paint();
  }
});
canvas.addEventListener('pointerleave',()=>{state.hover=null;canvas.style.cursor='';paint();});
forced.addEventListener?.('change',renderer);
reduced.addEventListener?.('change',paint);
window.addEventListener('resize',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel('页面离开前台。本次不算完整呈现。');});
window.addEventListener('pagehide',()=>cancel());
reset('guide');renderer();
