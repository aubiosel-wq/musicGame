import { getStudy, emptyDraft, update, grade, auditionPlan } from './organ-stop-coupler-model.js';
import { createOrganCouplerTransport } from './organ-stop-coupler-audio.js';
import { projectOrganStopCoupler, drawOrganStopCoupler, hitOrganStopCoupler } from './organ-stop-coupler-scene.js';

const $ = id => document.getElementById('osc-' + id);
const section = {reference:'开柜说明',console:'联接台',review:'对照席'};
const stations = Object.keys(section);
const scopeNames = {mix:'合响',target:'目标轨',isolated:'隔离轨'};
const divisionNames = {great:'主键盘',swell:'表情键盘',pedal:'脚键盘'};
const divisionName = id => divisionNames[id] ?? id;
const buttons = [...document.querySelectorAll('[data-osc-case]')];
const canvas = $('canvas'), stage = $('stage-shell');
const forced = matchMedia('(forced-colors: active)'), reduced = matchMedia('(prefers-reduced-motion: reduce)');

const state = {study:null,caseChoice:null,draft:null,opened:false,station:'reference',destination:'',proof:{},
  registration:0,probeRevision:0,active:null,last:null,epoch:0,raf:null,ctx:null,projection:null,hover:null};
const transport = createOrganCouplerTransport(() => interrupt('声音播放被中断，本次未计入呈现。'));
const label = (id,value) => { const el=$(id); if(el && el.textContent!==value) el.textContent=value; };
const status = value => label('status',value);
const audioStatus = value => label('audio-status',value);
const node = (tag,value='') => { const n=document.createElement(tag); n.textContent=value; return n; };
const opt = (value,title) => new Option(title,value);
const selected = id => $(id)?.value ?? '';
const modality = () => $('visual-only').checked ? 'visual' : 'audio';
const allowed = () => state.opened ? stations : ['reference'];
const current = station => state.station===station && state.opened;
const tickValue = value => Number.isFinite(value) ? value*state.study.tickMs : null;
const duration = plan => plan.durationMs ?? tickValue(plan.ticks ?? state.study.ticks);

function listOptions(id,items,keep='') {
  const field=$(id);
  field.replaceChildren(opt('','未选'),...items.map(item=>opt(String(item.id),item.label??String(item.id))));
  field.value=Array.from(field.options).some(option=>option.value===String(keep))?String(keep):'';
}
function tagKey(key) {
  return key.label ?? (divisionName(key.division)+' · '+key.id+' · MIDI '+key.midi);
}
function numeric(raw) {
  if (!/^-?\d+$/.test(raw)) return null;
  const n=Number(raw);
  return Number.isSafeInteger(n)?n:null;
}
function fromControl(id) {
  const selectedValue=selected(id);
  return selectedValue||null;
}
function probeOptions(study) {
  if (Array.isArray(study.probes)) return study.probes;
  return study.stops.map(s=>({id:s.id,label:'临时隔离 '+s.label}));
}
function renderSpec() {
  const box=$('spec'); box.replaceChildren();
  if(!state.opened)return;
  const study=state.study, dia=study.diagnostic;
  box.append(node('h3','乐句和登记规格'));
  if(dia?.target) box.append(node('p','本案以'+divisionName(dia.target)+'的按键为对照目标。'));
  const keys=node('ul');
  for(const k of study.keys) {
    const item=node('li',tagKey(k)+'；拍位 ['+k.start+'，'+k.end+')');
    Object.assign(item.dataset,{key:k.id,division:k.division,midi:String(k.midi),start:String(k.start),end:String(k.end)});
    keys.append(item);
  }
  box.append(keys,node('h3','音栓与联键'));
  const routes=node('ul');
  for(const s of study.stops) {
    const textOffset=(s.offset>=0?'+':'')+s.offset;
    routes.append(node('li',s.label+'：'+divisionName(s.division)+'，移位 '+textOffset+' 半音。'));
  }
  for(const c of study.couplers) routes.append(node('li',c.label+'：按'+divisionName(c.trigger)+'的键触发'+divisionName(c.donor)+'的已开音栓。'));
  box.append(routes);
  const sources=node('ul');
  const citations=[['undergrad','旧金山音乐学院管风琴本科课程'],['mechanism','BYU OrganTutor · 同度联接'],['pitches','BYU 音栓培训资料']];
  for(const [id,name] of citations){
    const href=study.source?.[id];
    if(typeof href!=='string'||!href.startsWith('https://'))continue;
    const item=node('li'), link=node('a',name);
    link.href=href;link.rel='noopener noreferrer';item.append(link);sources.append(item);
  }
  if(sources.children.length)box.append(node('h3','资料来源'),sources);
}
function showDraft() {
  const {study,draft:d}=state;
  const out=$('draft'), ul=node('ul');
  const names=(ids,rows)=>ids.length?ids.map(id=>rows.find(x=>x.id===id)?.label??id).join('、'):'均未启用';
  ul.append(node('li','已开音栓：'+names(d.stops,study.stops)));
  ul.append(node('li','已开联键：'+names(d.couplers,study.couplers)));
  ul.append(node('li','临时隔离：'+(probeOptions(study).find(item=>item.id===d.probe)?.label??d.probe??'未写入')+'（不改实际登记）'));
  ul.append(node('li','观察记录：'+(d.key===null?'未写入':tagKey(study.keys.find(k=>k.id===d.key)??{id:d.key,division:'未知',midi:'?'}))+
    '；证据音高 '+(d.midi===null?'未写入':'MIDI '+d.midi)));
  out.replaceChildren(ul);
}
function hasProof(scope) {
  const p=state.proof[scope];
  return p?.modality===modality() && p.registration===state.registration &&
    (scope==='target'||p.probe===state.probeRevision);
}
const completeDraft = () => state.draft.probe!==null && state.draft.key!==null && state.draft.midi!==null;
function showProof() {
  label('proof','目标轨：'+(hasProof('target')?'已呈现':'未完整呈现')+'；当前隔离轨：'+
    (hasProof('isolated')?'已呈现':'未完整呈现')+'。');
  $('check').disabled=!current('review') || !!state.active || !completeDraft() || !hasProof('target') || !hasProof('isolated');
}
function clearResult() {
  const out=$('result');out.hidden=true;delete out.dataset.passed;out.replaceChildren();
}
function showStation(focus=false) {
  for(const id of stations) $(id+'-panel').hidden=id!==state.station;
  label('arrival',section[state.station]);
  $('go').disabled=!allowed().includes(state.destination) || state.station===state.destination;
  $('read').disabled=state.station!=='reference'||state.opened;
  for(const item of $('station').options)if(item.value)item.disabled=!allowed().includes(item.value);
  for(const scope of Object.keys(scopeNames))$('play-'+scope).disabled=!current('review')||!!state.active||(scope==='isolated'&&state.draft.probe===null);
  $('stop').disabled=!state.active;
  showProof();
  paint();
  if(focus)$('arrival').focus();
}
function chooseStation(value) {
  if(!allowed().includes(value) && value!=='')return;
  state.destination=value;
  $('station').value=value;
  $('go').disabled=!allowed().includes(value)||state.station===value;
  paint();
}
function go() {
  if(!allowed().includes(state.destination)||state.destination===state.station)return;
  if(state.active)interrupt('已离开核听席；本次未计入完整呈现。');
  state.station=state.destination;
  status('已到达'+section[state.station]+'。');
  showStation(true);
}
function read() {
  if(state.station!=='reference'||state.opened)return;
  state.opened=true;renderSpec();showStation();status('已打开乐谱和音栓说明。');
}
function fromPanel(id) {
  if(!state.opened || state.active)return false;
  const panel=$(id).closest?.('.osc-panel');
  return !panel || panel.id==='osc-'+state.station+'-panel';
}
function inputs() {
  const s=state.study;
  listOptions('station',stations.map(id=>({id,label:section[id]})),state.destination);
  listOptions('stop-choice',s.stops);
  listOptions('coupler-choice',s.couplers);
  listOptions('probe',probeOptions(s));
  listOptions('witness-key',s.keys.map(k=>({id:k.id,label:tagKey(k)})));
  if($('witness-midi').tagName==='SELECT') {
    const options=Array.from({length:128},(_,i)=>({id:i,label:'MIDI '+i}));
    listOptions('witness-midi',options);
  } else $('witness-midi').value='';
}
function setRegistration(type,value) {
  if(!current('console')||state.active)return;
  const key=fromControl(type+'-choice');
  if(!key){status('请先预选这一项，再明确启用或停用。');return;}
  const list=type==='stop'?state.draft.stops:state.draft.couplers;
  if(list.includes(key)===value){status('登记没有变更。');return;}
  const next=update(state.study.id,state.draft,{type,id:key,value});
  if(!next)return;
  state.draft=next;state.registration++;
  state.proof={};clearTimeline();clearResult();showDraft();showStation();status('已写入实际登记。');
}
function writeProbe() {
  if(!fromPanel('probe-write'))return;
  const value=fromControl('probe');
  if(!value){status('请先预选隔离对象，再写入临时隔离。');return;}
  if(value===state.draft.probe){status('临时隔离没有变更。');return;}
  const next=update(state.study.id,state.draft,{type:'probe',value});
  if(!next){status('隔离选择不可用。');return;}
  state.draft=next;state.probeRevision++;
  delete state.proof.isolated;
  if(state.last?.scope==='isolated')clearTimeline();
  clearResult();showDraft();showStation();status('已写入临时隔离；实际音栓和联键不变。');
}
function writeWitness() {
  if(!fromPanel('witness-write'))return;
  const key=fromControl('witness-key'), midi=numeric(selected('witness-midi'));
  if(key===null||midi===null){status('请填写一个按键与整数 MIDI 音高后再写证据。');return;}
  if(key===state.draft.key&&midi===state.draft.midi){status('观察记录没有变更。');return;}
  let next=update(state.study.id,state.draft,{type:'key',value:key});
  if(next)next=update(state.study.id,next,{type:'midi',value:midi});
  if(!next){status('请选择有效的按键和音高；证据没有变更。');return;}
  state.draft=next;clearResult();showDraft();showStation();status('已记下按键和证据音高，实际登记不变。');
}
function clearTimeline() {
  state.last=null;
  const area=$('event-timeline');
  area.replaceChildren();area.hidden=true;label('playhead','呈现时钟待命。');
}
function showTimeline(run) {
  const area=$('event-timeline'), entries=node('ol');
  for(const e of run.plan.events){
    const stop=state.study.stops.find(x=>x.id===e.stopId)?.label??e.stopId;
    const keys=Array.isArray(e.keys)?e.keys.join(','):String(e.keys??'');
    const li=node('li',divisionName(e.division)+' · '+stop+' · 按键 '+keys+' · MIDI '+e.midi+' · ['+e.atMs+'，'+e.endMs+') ms');
    Object.assign(li.dataset,{stopId:e.stopId,division:e.division,keys,midi:String(e.midi),atMs:String(e.atMs),endMs:String(e.endMs)});
    entries.append(li);
  }
  area.replaceChildren(entries.children.length?entries:node('p','当前音栓和隔离选择没有发声事件。'));
  area.hidden=false;
}
function stopPlayback() {
  state.active=null;state.epoch++;
  if(state.raf!==null){cancelAnimationFrame(state.raf);state.raf=null;}
  transport.stop();
}
function interrupt(message='已停止；本次未计入完整呈现。') {
  if(!state.active)return;
  stopPlayback();clearTimeline();audioStatus(message);showStation();
}
function finish(run) {
  const covered=run.bins.size===run.nBins && run.eventsSeen.size===run.plan.events.length;
  const recorded=covered && run.modality===modality() && run.registration===state.registration &&
    (run.scope==='target'||run.scope==='isolated'&&run.probe===state.probeRevision);
  if(recorded)state.proof[run.scope]={modality:run.modality,registration:run.registration,probe:run.probe};
  stopPlayback();state.last=run;
  audioStatus(!covered?'呈现结束，但没有完整观察本次时间范围。':recorded?scopeNames[run.scope]+'已完整呈现。':'合响呈现结束；核对仍需要目标和隔离两次专门呈现。');
  showStation();
}
function tick(stamp, token) {
  state.raf=null;
  const run=state.active;
  if(!run||token!==state.epoch)return;
  if(document.hidden||!current('review')){interrupt('核听中断；本次未计入完整呈现。');return;}
  const t=run.modality==='visual'?stamp-run.start:run.sound?.elapsedMs?.();
  if(!Number.isFinite(t)){interrupt('呈现时钟不可用。');return;}
  if(t>=0){
    if(t<run.duration){
      run.bins.add(Math.floor(t/160));
      run.plan.events.forEach((e,i)=>{if(t>=e.atMs&&t<e.endMs)run.eventsSeen.add(i);});
    }
    run.clockMs=Math.min(run.duration,t);
    label('playhead',scopeNames[run.scope]+' · '+Math.floor(run.clockMs)+' 毫秒');
    paint();
  }
  if(t>=run.duration){finish(run);return;}
  state.raf=requestAnimationFrame(next=>tick(next,token));
}
async function playScope(scope) {
  if(!current('review')||state.active||document.hidden||(scope==='isolated'&&state.draft.probe===null))return;
  const plan=auditionPlan(state.study.id,state.draft,scope), length=plan&&duration(plan);
  if(!(Number.isFinite(length)&&length>0))return;
  document.dispatchEvent(new CustomEvent('overtone-organ-audition',{detail:'original'}));
  const token=++state.epoch;
  const run=state.active={plan,scope,modality:modality(),registration:state.registration,probe:state.probeRevision,
    start:performance.now(),duration:length,nBins:Math.ceil(length/160),bins:new Set,eventsSeen:new Set,clockMs:null,sound:null,presented:false};
  clearTimeline();audioStatus(run.modality==='visual'?'正在只呈现时间表。':'正在准备声音。');showStation();
  if(run.modality==='audio'){
    try{run.sound=await transport.start(plan);}catch{if(state.active===run&&token===state.epoch)interrupt('未能启动声音；可以只看排程并重新呈现两轨。');return;}
    if(state.active!==run||token!==state.epoch)return;
    if(!run.sound){interrupt('声音没有启动。');return;}
    audioStatus('正在播放。');
  }
  run.presented=true;showTimeline(run);paint();
  state.raf=requestAnimationFrame(t=>tick(t,token));
}
function check() {
  if(!current('review') || state.active || !completeDraft() || !hasProof('target') || !hasProof('isolated'))return;
  const answer=grade(state.study.id,state.draft);
  if(!answer?.complete)return;
  const fields=[['base','目标键盘的音高与时点'],['routing','同音背后的管列来源'],['donor','隔离对象'],['loss','消失音的证据'],['preserved','独立声部的保留']];
  const output=$('result'), title=node('h3','本次核对结果'), list=node('ul');
  title.tabIndex=-1;
  for(const [id,name] of fields){
    const item=node('li',name+(answer[id]?'：符合':'：需调整'));
    item.dataset.check=id;list.append(item);
  }
  output.replaceChildren(title,list);output.dataset.passed=String(answer.passed);output.hidden=false;title.focus();
}
function switchModality() {
  if(state.active)interrupt('呈现方式已改变；请用相同方式重新呈现目标和隔离。');
  state.proof={};clearTimeline();clearResult();showStation();
}
function reset(id) {
  // Signed public HTML calls the second button transfer; the reconstructed model calls it held.
  const study=getStudy(id)??(id==='transfer'?getStudy('held'):null);
  if(!study)return;
  stopPlayback();
  Object.assign(state,{study,caseChoice:id,draft:emptyDraft(study.id),opened:false,station:'reference',destination:'',proof:{},
    registration:0,probeRevision:0,last:null,hover:null});
  for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.oscCase===id));
  $('visual-only').checked=false;label('brief',study.brief);inputs();clearResult();clearTimeline();renderSpec();showDraft();
  audioStatus('尚未呈现。');status('请先打开本案资料。');showStation();
}
function paint() {
  if(!state.ctx||!state.study||canvas.hidden)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;if(w<2||h<2)return;
  const scale=Math.min(globalThis.devicePixelRatio||1,1.5,1280/w);
  const pw=Math.max(1,Math.round(w*scale)),ph=Math.max(1,Math.round(h*scale));
  if(canvas.width!==pw)canvas.width=pw;
  if(canvas.height!==ph)canvas.height=ph;
  const live=state.active?.presented?state.active:state.last;
  const view={station:state.station,destination:state.destination,allowedStations:allowed(),opened:state.opened,
    stopId:fromControl('stop-choice'),couplerId:fromControl('coupler-choice'),keyId:fromControl('witness-key'),
    probeId:fromControl('probe'),draft:state.draft,plan:live?.plan??null,clockMs:state.active?.presented?(live?.clockMs??null):null,
    camera:selected('camera')||'side',focus:state.hover,reducedMotion:reduced.matches};
  state.ctx.setTransform(pw/w,0,0,ph/h,0,0);
  state.projection=projectOrganStopCoupler(w,h,state.study,view);
  drawOrganStopCoupler(state.ctx,state.projection,state.study,view);
}
function renderer() {
  const focus=document.activeElement===canvas;
  try{state.ctx=forced.matches?null:canvas.getContext('2d');}catch{state.ctx=null;}
  canvas.hidden=!state.ctx;$('fallback').hidden=!!state.ctx;$('stage-keys').hidden=!state.ctx;
  $('camera').disabled=!state.ctx;
  stage.dataset.renderer=state.ctx?'canvas':'native';stage.dataset.ready='true';stage.setAttribute('aria-busy','false');
  label('visual-status',state.ctx?'空间台已就绪；原生音栓台同样可用。':'原生音栓台已就绪，可完成全部操作。');
  if(!state.ctx){state.projection=null;if(focus)$('stage-title').focus();}
  paint();
}
function hitTest(event) {
  if(canvas.hidden||!state.projection)return null;
  const b=canvas.getBoundingClientRect();
  if(!b.width||!b.height)return null;
  return hitOrganStopCoupler(state.projection,(event.clientX-b.left)*canvas.clientWidth/b.width,
    (event.clientY-b.top)*canvas.clientHeight/b.height);
}
function viaScene(hit) {
  if(!hit)return;
  if(hit.kind==='station'){chooseStation(hit.value);return;}
  const field={stop:'stop-choice',coupler:'coupler-choice',key:'witness-key',probe:'probe'}[hit.kind];
  if(!field||!Array.from($(field).options).some(opt=>opt.value===String(hit.value)))return;
  $(field).value=hit.value;paint();
}
function listenMedia(media,fn){
  if(media.addEventListener)media.addEventListener('change',fn);else media.addListener?.(fn);
}

$('station').addEventListener('change',e=>chooseStation(e.target.value));
$('go').addEventListener('click',go);
$('read').addEventListener('click',read);
for(const b of buttons)b.addEventListener('click',()=>{if(b.dataset.oscCase!==state.caseChoice)reset(b.dataset.oscCase);});
for(const type of ['stop','coupler']){
  $(type+'-enable').addEventListener('click',()=>setRegistration(type,true));
  $(type+'-disable').addEventListener('click',()=>setRegistration(type,false));
}
for(const name of ['stop-choice','coupler-choice','probe','witness-key','camera'])$(name).addEventListener('change',paint);
$('probe-write').addEventListener('click',writeProbe);
$('witness-write').addEventListener('click',writeWitness);
for(const scope of Object.keys(scopeNames))$('play-'+scope).addEventListener('click',()=>void playScope(scope));
$('stop').addEventListener('click',()=>interrupt());
$('visual-only').addEventListener('change',switchModality);
$('check').addEventListener('click',check);
$('reset').addEventListener('click',()=>reset(state.caseChoice));
canvas.addEventListener('click',e=>viaScene(hitTest(e)));
canvas.addEventListener('pointermove',e=>{
  const h=hitTest(e);
  if(h?.kind===state.hover?.kind && h?.value===state.hover?.value)return;
  state.hover=h;canvas.style.cursor=h?'pointer':'';paint();
});
canvas.addEventListener('pointerleave',()=>{state.hover=null;canvas.style.cursor='';paint();});
listenMedia(forced,renderer);listenMedia(reduced,paint);window.addEventListener('resize',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt('画面离开前台；本次未计入完整呈现。');});
window.addEventListener('pagehide',()=>interrupt());
document.addEventListener('overtone-organ-audition',e=>{if(e.detail==='octave')interrupt('已切换到八度联键管路台；本次未计入呈现。');});
reset(buttons[0]?.dataset.oscCase??'guide');
renderer();
