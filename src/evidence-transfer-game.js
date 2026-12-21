import { getStudy, getClip, getWitness, emptyDraft, update, grade } from './evidence-transfer-model.js';
import { createEvidenceTransferTransport } from './evidence-transfer-audio.js';
import { projectEvidenceTransfer, hitEvidenceTransfer, drawEvidenceTransfer } from './evidence-transfer-scene.js';

const $=id=>document.getElementById('et-'+id);
const stage=$('stage'), canvas=$('canvas');
const modeSwitch=$('visual'), reduced=matchMedia('(prefers-reduced-motion: reduce)'), forced=matchMedia('(forced-colors: active)');
const caseButtons=[...document.querySelectorAll('[data-et-case]')];
const benchButtons=[...document.querySelectorAll('[data-et-station]')];
const receipts=[...document.querySelectorAll('[data-et-receipt]')];
const stationShort={rhythm:'拍脉轨道',flute:'频带闸门',interval:'谱字升降台'};
const text=(id,value)=>{$(id).textContent=value;};
const create=(name,value)=>{const el=document.createElement(name);if(value!==undefined)el.textContent=value;return el;};
const state={
  study:null,bench:null,benches:new Map(),walk:null,walkFrame:null,
  run:null,playFrame:null,projection:null,ctx:null,hover:null,
};
const mode=()=>modeSwitch.checked?'visual':'audio';
const transport=createEvidenceTransferTransport(()=>cancel('播放设备暂停或中断；本次没有完成呈现。'));
const sameDraft=(a,b)=>Boolean(a&&b&&a.caseId===b.caseId&&a.stationId===b.stationId&&a.evidence===b.evidence&&a.claim===b.claim);
const definition=()=>state.study?.stations.find(row=>row.id===state.bench)??null;
const current=()=>state.bench?state.benches.get(state.bench):null;
const observed=(data,side)=>data?.presented.get(side)===mode();
const compared=data=>observed(data,'a')&&observed(data,'b');
const witnessFor=data=>data?.open&&data.examined.has(data.open)&&compared(data)
  ? getWitness(state.study.id,state.bench,data.open):null;
const canPresent=()=>Boolean(current()&&!state.walk&&!state.run);
const canInspect=data=>canPresent()&&compared(data)&&Boolean(data.pending.evidence);
const scopedWitness=data=>canInspect(data)&&data.open===data.pending.evidence&&data.examined.has(data.pending.evidence);
const canWrite=data=>scopedWitness(data)&&Boolean(data.pending.claim)&&!sameDraft(data.pending,data.written);
const canCheck=data=>scopedWitness(data)&&Boolean(data.written.claim)&&sameDraft(data.pending,data.written);

function benchData(station){
  const draft=emptyDraft(state.study.id,station);
  return {
    pending:draft,written:draft,presented:new Map(),examined:new Set(),open:null,
    reviewed:null,visualSide:null,
  };
}
function roundData() { state.benches=new Map(state.study.stations.map(row=>[row.id,benchData(row.id)])); }
function fillOptions(select,rows,value){
  select.replaceChildren(new Option('未选',''),...(rows??[]).map(o=>new Option(o.label,o.id)));
  select.value=value??'';
}
function refreshChoices(){
  const def=definition(),data=current();
  fillOptions($('evidence'),def?.evidenceOptions,data?.pending.evidence);
  fillOptions($('claim'),def?.claimOptions,data?.pending.claim);
}
function drawReceipts(data){
  for(const node of receipts){
    const side=node.dataset.etReceipt,value=observed(data,side);
    node.dataset.completed=String(value);
    if(value)node.dataset.mode=mode();else delete node.dataset.mode;
    node.textContent=side.toUpperCase()+(value?(mode()==='audio'?' · 合成音频播完':' · 已呈现无声事件'):' · 尚未呈现');
  }
}
function showStrip(data){
  const witness=witnessFor(data),strip=$('strip'),rows=$('strip-rows');
  rows.replaceChildren();text('strip-context','');text('strip-title','');
  strip.hidden=!witness;
  delete strip.dataset.evidence;delete strip.dataset.station;delete strip.dataset.case;
  if(!witness)return;
  strip.dataset.evidence=witness.id;strip.dataset.station=state.bench;strip.dataset.case=state.study.id;
  text('strip-title',witness.title);text('strip-context',witness.context);
  for(const row of witness.rows){
    const tr=create('tr'),key=create('th',row.label);key.scope='row';
    tr.append(key,create('td',row.a),create('td',row.b));rows.append(tr);
  }
}
function showVisual(data){
  const host=$('visual-sample'),list=$('visual-events');
  list.replaceChildren();text('visual-title','');
  const side=state.run?.mode==='visual'?state.run.side:data?.visualSide;
  const clip=mode()==='visual'&&side?getClip(state.study.id,state.bench,side):null;
  host.hidden=!clip;
  if(!clip)return;
  text('visual-title','样本 '+side.toUpperCase()+' · 事件窗口（毫秒），未播放声音');
  for(const {atMs,endMs}of clip.plan.events)list.append(create('li',atMs+'–'+endMs));
}
function showDraft(data){
  if(!data?.written?.evidence||!data.written.claim){
    text('draft','尚未写入。');return;
  }
  const def=definition(),ev=def.evidenceOptions.find(o=>o.id===data.written.evidence),
    cl=def.claimOptions.find(o=>o.id===data.written.claim);
  text('draft','本台记录：'+ev.label+' / '+cl.label+(sameDraft(data.pending,data.written)?'':'。已有未写入的改动。'));
}
function showResult(data){
  const el=$('result'),verdict=data?.reviewed;
  el.hidden=!verdict;el.replaceChildren();delete el.dataset.passed;
  if(!verdict)return;
  el.dataset.passed=String(verdict.passed);
  el.append(create('h4',verdict.passed?'本台证据与结论一致':'本台还需核对'));
  const list=create('ul');
  list.append(create('li',verdict.evidence?'所选证据轨能检验这项主张。':'当前证据轨不能单独检验这项主张。'),
    create('li',verdict.claim?'结论符合这两份复用材料。':'结论不符合这两份复用材料。'));
  el.append(list);
}
function paint(){
  if(!state.ctx||canvas.hidden||!state.study)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  const dpr=Math.min(2,devicePixelRatio||1),pw=Math.round(w*dpr),ph=Math.round(h*dpr);
  if(!pw||!ph)return;
  if(canvas.width!==pw||canvas.height!==ph){canvas.width=pw;canvas.height=ph;}
  state.ctx.setTransform(dpr,0,0,dpr,0,0);
  state.projection=projectEvidenceTransfer(w,h,{
    station:state.bench,walk:state.walk,hover:state.hover,
    witness:state.run||state.walk?null:witnessFor(current()),
    side:state.run?.side??null,playProgress:state.run?.progress??0,
  });
  drawEvidenceTransfer(state.ctx,state.projection);
}
function sync(){
  const data=current(),open=canPresent(),comp=compared(data);
  stage.dataset.station=state.bench??'';
  stage.dataset.walking=String(Boolean(state.walk));
  stage.dataset.playing=String(Boolean(state.run));
  if(state.run)stage.dataset.sample=state.run.side;else delete stage.dataset.sample;
  for(const b of benchButtons)b.setAttribute('aria-pressed',String(b.dataset.etStation===state.bench));
  for(const b of caseButtons)b.setAttribute('aria-pressed',String(b.dataset.etCase===state.study?.id));
  $('play-a').disabled=!open;$('play-b').disabled=!open;$('stop').disabled=!state.run;
  $('evidence').disabled=!open||!comp;$('open-evidence').disabled=!canInspect(data);
  $('claim').disabled=!open||!comp;$('write').disabled=!canWrite(data);
  $('check').disabled=!canCheck(data);$('reset').disabled=!data||Boolean(state.walk);
  $('evidence').value=data?.pending.evidence??'';$('claim').value=data?.pending.claim??'';
  text('location',state.walk?'前往 '+stationShort[state.walk.to]:state.bench?stationShort[state.bench]:'入口');
  drawReceipts(data);showStrip(data);showVisual(data);showDraft(data);showResult(data);paint();
}
function stopAudio(){
  if(state.playFrame!==null){cancelAnimationFrame(state.playFrame);state.playFrame=null;}
  state.run=null;transport.stop();
}
function cancel(message='已停止；本次没有完成呈现。'){
  if(!state.run)return false;
  stopAudio();
  text('media',message);
  text('status','其它已完成的素材记录保留；当前样本需重新呈现。');
  sync();return true;
}
function finish(run){
  if(state.run!==run||state.bench!==run.bench||state.study.id!==run.round||run.mode!==mode())return;
  const data=current();data.presented.set(run.side,run.mode);
  if(run.mode==='visual')data.visualSide=run.side;
  stopAudio();
  text('media','样本 '+run.side.toUpperCase()+(run.mode==='audio'?' · 合成音频播完。':' · 已呈现事件窗口，未播放声音。'));
  if(compared(data))text('status','两个样本已分别呈现。请选择并打开证据。');
  sync();
}
function watch(t,run){
  state.playFrame=null;
  if(state.run!==run)return;
  if(document.hidden){cancel('页面离开前台；本次未完成呈现。');return;}
  const elapsed=run.mode==='audio'?run.audio?.elapsedMs():t-run.started;
  if(!Number.isFinite(elapsed)){cancel('呈现时钟中断；本次未完成呈现。');return;}
  if(elapsed>=run.duration&&(run.mode==='visual'||run.audio.completed())){finish(run);return;}
  run.progress=Math.min(1,Math.max(0,elapsed/run.duration));
  if(!reduced.matches)paint();
  state.playFrame=requestAnimationFrame(t=>watch(t,run));
}
async function play(side){
  if(!canPresent()||document.hidden)return;
  const clip=getClip(state.study.id,state.bench,side);
  if(!clip)return;
  const data=current();
  data.presented.delete(side);data.examined.clear();data.open=null;data.visualSide=null;data.reviewed=null;
  const run=state.run={side,bench:state.bench,round:state.study.id,mode:mode(),
    duration:clip.plan.durationMs,started:null,audio:null,progress:0};
  text('media','准备样本 '+side.toUpperCase()+'。');text('status','呈现期间不能打开证据或核对。');sync();
  if(run.mode==='audio'){
    try{run.audio=await transport.start(clip);}
    catch{if(state.run===run)cancel('未能播放声音。可以选择只看呈现。');return;}
    if(state.run!==run)return;
    if(!run.audio){cancel('声音未启动；没有完成呈现。');return;}
  }
  run.started=performance.now();
  text('media','正在呈现 '+side.toUpperCase()+'。');
  state.playFrame=requestAnimationFrame(t=>watch(t,run));
}
function stopWalking(){
  if(state.walkFrame!==null){cancelAnimationFrame(state.walkFrame);state.walkFrame=null;}
  state.walk=null;
}
function arrive(id){
  stopWalking();state.bench=id;
  refreshChoices();
  text('route-status','抵达 '+stationShort[id]+'。');
  text('station-brief',definition()?.brief??'');
  text('media','不会自动播放。请明确选择 A 或 B。');
  text('status','本台只核对选定证据和结论。');
  sync();
}
function walkTo(id,canvasOrigin=false){
  if(!state.study.stations.some(row=>row.id===id))return;
  if(canvasOrigin)benchButtons.find(b=>b.dataset.etStation===id)?.focus({preventScroll:true});
  if(state.bench===id&&!state.walk)return;
  const interrupted=cancel('换站打断呈现；刚才的样本没有完成。');
  const old=state.bench;stopWalking();
  if(reduced.matches||!state.ctx){arrive(id);if(interrupted)text('media','换站打断呈现；刚才的样本没有完成。');return;}
  const inTransit=state.walk={from:old,to:id,progress:0,started:performance.now()};
  text('route-status','前往 '+stationShort[id]+'，到站后才能呈现。');sync();
  function move(t){
    if(state.walk!==inTransit)return;
    inTransit.progress=Math.min(1,Math.max(0,(t-inTransit.started)/360));
    if(inTransit.progress>=1){arrive(id);if(interrupted)text('media','换站打断呈现；刚才的样本没有完成。');return;}
    paint();state.walkFrame=requestAnimationFrame(move);
  }
  state.walkFrame=requestAnimationFrame(move);
}
function changeChoice(which,value){
  if(!canPresent()||!compared(current()))return;
  const data=current(),next=update(state.study.id,state.bench,data.pending,{type:which,value:value||null});
  if(!next||sameDraft(next,data.pending))return;
  if(which==='evidence')data.open=null;
  data.pending=next;data.reviewed=null;
  text('status',which==='evidence'?'已选证据轨；请选择打开。':'已改动结论，尚未写入。');sync();
}
function openStrip(){
  const data=current();
  if(!canInspect(data)||!getWitness(state.study.id,state.bench,data.pending.evidence))return;
  data.open=data.pending.evidence;data.examined.add(data.open);
  text('status','当前证据已打开。选好结论后再写入。');sync();
}
function write(){
  const data=current();
  if(!canWrite(data))return;
  data.written=data.pending;data.reviewed=null;
  text('status','已写入本台，尚未核对。');sync();
}
function check(){
  const data=current();
  if(!canCheck(data))return;
  const verdict=grade(state.study.id,state.bench,data.written);
  if(!verdict?.complete)return;
  data.reviewed=verdict;
  text('status',verdict.passed?'本台核对通过。可换到下一站。':'本台未通过。可以换证据轨或修正结论。');sync();
}
function resetBench(){
  if(!state.bench||state.walk)return;
  stopAudio();state.benches.set(state.bench,benchData(state.bench));refreshChoices();
  text('media','已清空本台。');text('status','其它工作台的完成记录未改动。');sync();
}
function resetRound(id){
  const study=getStudy(id);if(!study)return;
  stopWalking();stopAudio();state.study=study;state.bench=null;state.hover=null;
  modeSwitch.checked=false;roundData();refreshChoices();
  text('brief',study.brief);
  text('route-status','请选择一站。');text('station-brief','');
  text('media','尚未呈现。');text('status','');sync();
}
function changeMode(){
  stopAudio();roundData();refreshChoices();
  text('media',mode()==='visual'?'使用无声事件呈现。':'使用合成声音呈现。');
  text('status','已切换呈现方式；各站记录需按当前方式重新完成。');sync();
}
function renderer(){
  let ctx=null;
  if(!forced.matches)try{ctx=canvas.getContext('2d');}catch{}
  state.ctx=ctx;state.projection=null;canvas.hidden=!ctx;$('fallback').hidden=Boolean(ctx);
  stage.dataset.renderer=ctx?'canvas':'native';stage.dataset.ready='true';
  if((!ctx||reduced.matches)&&state.walk)arrive(state.walk.to);
  paint();
}
function targetEvent(e){
  if(!state.projection||canvas.hidden)return null;
  const region=canvas.getBoundingClientRect();
  return region.width>0&&region.height>0?hitEvidenceTransfer(state.projection,
    (e.clientX-region.left)*canvas.clientWidth/region.width,
    (e.clientY-region.top)*canvas.clientHeight/region.height):null;
}
for(const b of caseButtons)b.addEventListener('click',()=>{if(state.study.id!==b.dataset.etCase)resetRound(b.dataset.etCase);});
for(const b of benchButtons)b.addEventListener('click',()=>walkTo(b.dataset.etStation));
for(const side of ['a','b'])$('play-'+side).addEventListener('click',()=>void play(side));
$('stop').addEventListener('click',()=>cancel());
modeSwitch.addEventListener('change',changeMode);
$('evidence').addEventListener('change',()=>changeChoice('evidence',$('evidence').value));
$('claim').addEventListener('change',()=>changeChoice('claim',$('claim').value));
$('open-evidence').addEventListener('click',openStrip);
$('write').addEventListener('click',write);
$('check').addEventListener('click',check);
$('reset').addEventListener('click',resetBench);
canvas.addEventListener('click',e=>{const hit=targetEvent(e);if(hit)walkTo(hit.id,true);});
canvas.addEventListener('pointermove',e=>{
  const hover=targetEvent(e)?.id??null;
  if(hover===state.hover)return;
  state.hover=hover;canvas.style.cursor=hover?'pointer':'';paint();
});
canvas.addEventListener('pointerleave',()=>{state.hover=null;canvas.style.cursor='';paint();});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel('页面离开前台；本次未完成呈现。');});
window.addEventListener('pagehide',()=>{stopWalking();stopAudio();});
window.addEventListener('resize',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);
forced.addEventListener?.('change',renderer);
reduced.addEventListener?.('change',()=>{if(reduced.matches&&state.walk)arrive(state.walk.to);paint();});
resetRound('guide');renderer();
