import {getStudy,emptyDraft,update,grade,auditionPlan} from './javanese-gong-cycle-model.js';
import {createJavaneseGongCycleTransport} from './javanese-gong-cycle-audio.js';
import {projectJavaneseGongCycle,drawJavaneseGongCycle,hitJavaneseGongCycle} from './javanese-gong-cycle-scene.js';

const $=id=>document.getElementById('jgc-'+id);
const label=(id,str)=>{const el=$(id);if(el&&el.textContent!==str)el.textContent=str;};
const make=(tag,name='')=>{const el=document.createElement(tag);el.textContent=name;return el;};
const stations={score:'读谱台',observe:'呈现台',check:'核对席'};
const versions={a:'甲',b:'乙'};
const roles={pulse:'拍钟',marker:'小结构提示',gong:'大锣提示'};
const fields=[['version','take','依据的候选'],['markerBeat','marker','内部结构提示拍'],
  ['gongBeat','terminal','周期收束拍'],['pickupBeat','entry','间歇后恢复的原谱拍'],
  ['nextBeat','next','推定的下一轮进入'],['basis','basis','回接判断的依据']];
const canvas=$('canvas'),stage=$('stage-shell'),forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const cases=[...document.querySelectorAll('[data-jgc-case]')];
const st={study:null,draft:null,station:'score',destination:'',opened:false,stamp:false,result:null,
  receipts:{},run:null,last:null,epoch:0,raf:null,context:null,projection:null,hover:null};
const audio=createJavaneseGongCycleTransport(()=>abort('声音中断，本次不算完整呈现。'));
const status=str=>label('status',str);
const mediaStatus=str=>label('audio-status',str);
const mode=()=>$('visual-only').checked?'visual':'audio';
const allowed=()=>st.opened?Object.keys(stations):['score'];
const current=id=>st.opened&&st.station===id;
const proofKey=(scope,id)=>scope+':'+id;
const hasProof=(scope,id)=>st.receipts[proofKey(scope,id)]===mode();
function canCheck(){
  return current('check')&&!st.run&&st.stamp&&fields.every(([key])=>st.draft[key]!==null)
    &&hasProof('full','a')&&hasProof('full','b')&&hasProof('return',st.draft.version);
}
function showProof(){
  const word=(scope,id)=>hasProof(scope,id)?'已呈现':'未完整呈现';
  label('proof','甲完整片段：'+word('full','a')+'；乙完整片段：'+word('full','b')+
    '；甲回接片段：'+word('return','a')+'；乙回接片段：'+word('return','b')+'。');
  $('check').disabled=!canCheck();
}
function selectOptions(id,items){
  $(id).replaceChildren(new Option('未选',''),...items.map(o=>new Option(o.label,o.id)));
  $(id).value='';
}
function setOptions() {
  const study=st.study;
  const picks=Object.entries(versions).map(([id,label])=>({id,label}));
  const beats=Array.from({length:study.beats},(_,i)=>({id:i+1,label:'第 '+(i+1)+' 拍'}));
  selectOptions('station',Object.entries(stations).map(([id,label])=>({id,label})));
  selectOptions('return-version',picks);selectOptions('take',picks);
  for(const id of ['marker','terminal','entry'])selectOptions(id,beats);
  selectOptions('next',[...beats,{id:study.beats+1,label:'第 '+(study.beats+1)+' 拍（连续编号）'}]);
  selectOptions('basis',study.basisOptions);
}
function showDraft() {
  const d=st.draft, box=$('draft'), list=make('ul');
  for(const [key,,name] of fields){
    const value=d[key];
    const tag=value===null?'未写入':key==='version'?versions[value]:key==='basis'?st.study.basisOptions.find(b=>b.id===value)?.label:String(value);
    list.append(make('li',name+'：'+tag));
  }
  box.replaceChildren(list);showProof();
}
function clearResult(){
  st.result=null;
  const out=$('result');out.hidden=true;out.replaceChildren();delete out.dataset.passed;
}
function showStation(focus=false) {
  for(const id of Object.keys(stations))$(id+'-panel').hidden=id!==st.station;
  label('arrival',stations[st.station]);
  $('go').disabled=!allowed().includes(st.destination)||st.destination===st.station;
  for(const row of $('station').options)if(row.value)row.disabled=!allowed().includes(row.value);
  $('read').disabled=st.opened||st.station!=='score';
  $('read-stamp').disabled=st.stamp||!current('observe')||!!st.run;
  $('stop').disabled=!st.run;
  for(const id of ['play-a','play-b'])$(id).disabled=!current('observe')||!!st.run;
  $('play-return').disabled=!current('observe')||!!st.run||!versions[$('return-version').value];
  $('return-version').disabled=!current('observe')||!!st.run;
  showProof();paint();
  if(focus)$('arrival').focus();
}
function choose(id) {
  if(id!==''&&!allowed().includes(id))return;
  st.destination=id;$('station').value=id;
  $('go').disabled=!allowed().includes(id)||id===st.station;
  paint();
}
function travel(){
  if(!allowed().includes(st.destination)||st.destination===st.station)return;
  if(st.run)abort('离开呈现台，本次不算完整呈现。');
  st.station=st.destination;status('已到达'+stations[st.station]+'。');showStation(true);
}
function openScore() {
  if(st.station!=='score'||st.opened)return;
  st.opened=true;
  const s=st.study,task=make('p','本案一轮 '+s.beats+' 拍，固定拍钟 '+s.tickMs+' 毫秒／拍。请比较第 '+s.question.interiorBeat+' 拍附近的内部提示与整轮收束。');
  $('spec').replaceChildren(make('h4','已打开工作谱'),task,make('p','甲和乙是独立候选，不以提示次数判定。带间歇的呈现会跳过未提供的源拍；下一轮位置只推定、不播放。'));
  status('已打开工作谱；可前往呈现台。');showStation();
}
function openStamp() {
  if(!current('observe')||st.stamp||st.run)return;
  const {sourceLabel,lastHeardBeat,resumeBeat,pauseMs}=st.study.evidence;
  st.stamp=true;
  const stamp=$('stamp');
  stamp.replaceChildren(make('h4',sourceLabel),
    make('p','间歇前最后提供：原谱第 '+lastHeardBeat+' 拍。间歇后首先恢复：原谱第 '+resumeBeat+' 拍。'),
    make('p','此片段的间歇长 '+pauseMs+' 毫秒。该时长不是缺失的原谱拍数，也不是你的反应时间。'));
  stamp.dataset.opened='true';
  status('已打开原谱位置记录；恢复的源拍与下一轮进入是两项不同判断。');showStation();
}
function timelineClear() {
  st.last=null;const box=$('event-timeline');
  box.hidden=true;box.replaceChildren();label('playhead','呈现时钟待命。');
}
function showTimeline(run) {
  const box=$('event-timeline'),d=run.plan,list=make('ol');
  const heading=make('h4',versions[d.version]+(d.scope==='full'?' · 完整片段':' · 带间歇的回接片段'));
  for(const e of d.events){
    const li=make('li','原谱第 '+e.beat+' 拍 · '+roles[e.role]+' · '+e.atMs+' 至 '+e.endMs+' 毫秒');
    Object.assign(li.dataset,{id:e.id,role:e.role,beat:String(e.beat),atMs:String(e.atMs),endMs:String(e.endMs),startSample:String(e.startSample),endSample:String(e.endSample)});
    list.append(li);
  }
  box.replaceChildren(heading,list);box.hidden=false;
}
function transportStop() {
  st.run=null;st.epoch++;
  if(st.raf!==null){cancelAnimationFrame(st.raf);st.raf=null;}
  audio.stop();
}
function abort(reason='已停止，本次不算完整呈现。') {
  if(!st.run)return;
  transportStop();timelineClear();mediaStatus(reason);showStation();
}
function finish(run) {
  // An uninterrupted Web Audio source can finish even if rendering misses frames.
  // Visual-only review still needs its own recorded frame coverage.
  const sourceCompleted=run.mode==='audio'?run.sound?.completed():
    run.bins.size===run.totalBins&&run.heard.size===run.plan.events.length;
  const eligible=sourceCompleted&&mode()===run.mode;
  if(eligible)st.receipts[proofKey(run.plan.scope,run.plan.version)]=run.mode;
  transportStop();st.last=run;
  mediaStatus(eligible?'本片段已完整呈现。':'本片段结束，但观察间隔有跳过。本次不算完整呈现。');
  showStation();
}
function watch(now,token) {
  st.raf=null;const run=st.run;
  if(!run||st.epoch!==token)return;
  if(document.hidden||!current('observe')){abort('页面离开前台，本次不算完整呈现。');return;}
  const t=run.mode==='visual'?now-run.start:run.sound?.elapsedMs?.();
  if(!Number.isFinite(t)){abort('呈现时钟中断。本次未形成记录。');return;}
  if(t>=0){
    const plan=run.plan;
    if(t<plan.durationMs){
      run.bins.add(Math.floor(t/140));
      for(const e of plan.events)if(t>=e.atMs&&t<e.endMs)run.heard.add(e.id);
    }
    run.clock=Math.min(t,plan.durationMs);
    const paused=plan.pause&&t>=plan.pause.startMs&&t<plan.pause.endMs;
    const beat=plan.events.findLast(e=>e.role==='pulse'&&e.atMs<=t)?.beat;
    const live=plan.events.filter(e=>e.atMs<=t&&t<e.endMs&&e.role!=='pulse').map(e=>roles[e.role]);
    label('playhead',paused?'来源间歇 · 不补猜遗漏的源拍。':beat?
      '原谱第 '+beat+' 拍'+(live.length?' · '+live.join('、'):'')+'。':'等待本片段的第一个拍钟。');
    paint();
  }
  if(t>=run.plan.durationMs&&(run.mode==='visual'||run.sound?.completed())){finish(run);return;}
  st.raf=requestAnimationFrame(ts=>watch(ts,token));
}
async function play(id,scope) {
  if(!current('observe')||st.run||document.hidden||!versions[id])return;
  const plan=auditionPlan(st.study.id,id,scope);if(!plan)return;
  const token=++st.epoch;
  const run=st.run={plan,mode:mode(),start:performance.now(),sound:null,clock:null,bins:new Set(),heard:new Set(),
    totalBins:Math.ceil(plan.durationMs/140),visible:false};
  timelineClear();mediaStatus(run.mode==='visual'?'正在只呈现拍位与事件。':'正在准备中性合成声。');showStation();
  if(run.mode==='audio'){
    try{run.sound=await audio.start(plan);}catch{if(st.run===run&&st.epoch===token)abort('未能启动声音。也可改用只看拍和事件，再完整呈现两份。');return;}
    if(st.run!==run||st.epoch!==token)return;
    if(!run.sound){abort('声音未启动。');return;}mediaStatus('正在呈现中性合成声。');
  }
  run.visible=true;showTimeline(run);paint();
  st.raf=requestAnimationFrame(t=>watch(t,token));
}
function write() {
  if(!current('check')||st.run)return;
  let next=st.draft;
  for(const [key,id] of fields){
    const raw=$(id).value, value=!raw?null:key==='version'||key==='basis'?raw:Number(raw);
    if(value===null){status('先把六项都预选，再明确写入。草稿没有改变。');return;}
    next=update(st.study.id,next,{type:key,value});if(!next){status('有一个选择无效，草稿没有改变。');return;}
  }
  if(fields.every(([key])=>st.draft[key]===next[key])){status('草稿没有改变。');return;}
  st.draft=next;clearResult();showDraft();paint();status('已写入草稿；可以继续比较或核对。');
}
function check() {
  if(!canCheck())return;
  const answer=grade(st.study.id,st.draft);
  if(!answer?.complete)return;
  const rows=[['phase','候选版本区分内部分句与周期收束'],
    ['marker','内部提示的源拍'],['terminal','最大锣的周期末端'],['pickup','间歇后恢复的源拍'],
    ['evidence','回接依据来自原谱位置记录'],['nextCycle','下一轮第一拍的连续编号']];
  const out=$('result'), title=make('h4','本次交班核对'),list=make('ol');
  title.tabIndex=-1;
  for(const [key,name] of rows){const li=make('li',name+(answer[key]?'：符合':'：需调整'));li.dataset.check=key;list.append(li);}
  const stamp=st.study.evidence, projection=st.study.nextEntry;
  out.replaceChildren(title,list,make('p','原谱位置记录：间歇后回到第 '+stamp.resumeBeat+
    ' 拍。下一轮第 '+projection.localBeat+' 拍的连续编号是 '+projection.unwrappedBeat+'，这是推定，未播放。'));
  out.dataset.passed=String(answer.passed);out.hidden=false;st.result=answer;
  title.focus();paint();
}
function modalityChanged() {
  if(st.run)abort('已切换呈现方式；请用同一种方式重新完成。');
  st.receipts={};timelineClear();clearResult();showStation();
}
function reset(id) {
  const study=getStudy(id);if(!study)return;
  transportStop();
  Object.assign(st,{study,draft:emptyDraft(id),opened:false,stamp:false,station:'score',destination:'',receipts:{},last:null,hover:null});
  label('brief',study.brief);$('visual-only').checked=false;
  for(const b of cases)b.setAttribute('aria-pressed',String(b.dataset.jgcCase===id));
  setOptions();$('spec').replaceChildren();$('stamp').replaceChildren();delete $('stamp').dataset.opened;
  clearResult();timelineClear();showDraft();mediaStatus('尚未呈现。');status('请先打开工作谱。');showStation();
}
function paint() {
  if(!st.context||!st.study||canvas.hidden)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w<=0||h<=0)return;
  const dpr=Math.min(devicePixelRatio||1,1.5,1280/w),pw=Math.max(1,Math.round(w*dpr)),ph=Math.max(1,Math.round(h*dpr));
  if(canvas.width!==pw)canvas.width=pw;if(canvas.height!==ph)canvas.height=ph;
  st.context.setTransform(pw/w,0,0,ph/h,0,0);
  const visible=st.run?.visible?st.run:st.last;
  const view={station:st.station,destination:st.destination,allowedStations:allowed(),opened:st.opened,
    camera:$('camera').value,draft:st.draft,result:st.result,plan:visible?.plan??null,
    clockMs:st.run?.visible?visible.clock:null,reducedMotion:reduced.matches,focus:st.hover};
  st.projection=projectJavaneseGongCycle(w,h,st.study,view);
  drawJavaneseGongCycle(st.context,st.projection,st.study);
}
function renderer() {
  const focused=document.activeElement===canvas;
  try{st.context=forced.matches?null:canvas.getContext('2d');}catch{st.context=null;}
  canvas.hidden=!st.context;$('fallback').hidden=!!st.context;$('stage-keys').hidden=!st.context;
  $('camera').disabled=!st.context;stage.dataset.renderer=st.context?'canvas':'native';stage.dataset.ready='true';stage.setAttribute('aria-busy','false');
  label('visual-status',st.context?'双环场景已就绪，原生事件表仍可用。':'无需画布；原生事件表可完成同一练习。');
  if(!st.context){st.projection=null;if(focused)$('stage-title').focus();}paint();
}
function hit(e) {
  if(canvas.hidden||!st.projection)return null;
  const b=canvas.getBoundingClientRect();
  if(!b.width||!b.height)return null;
  return hitJavaneseGongCycle(st.projection,(e.clientX-b.left)*canvas.clientWidth/b.width,(e.clientY-b.top)*canvas.clientHeight/b.height);
}
function listen(media,handler){if(media.addEventListener)media.addEventListener('change',handler);else media.addListener?.(handler);}
for(const b of cases)b.addEventListener('click',()=>{if(b.dataset.jgcCase!==st.study.id)reset(b.dataset.jgcCase);});
$('station').addEventListener('change',e=>choose(e.target.value));$('go').addEventListener('click',travel);
$('read').addEventListener('click',openScore);$('read-stamp').addEventListener('click',openStamp);
$('play-a').addEventListener('click',()=>void play('a','full'));$('play-b').addEventListener('click',()=>void play('b','full'));
$('play-return').addEventListener('click',()=>void play($('return-version').value,'return'));
$('return-version').addEventListener('change',()=>showStation());$('stop').addEventListener('click',()=>abort());
$('visual-only').addEventListener('change',modalityChanged);$('write').addEventListener('click',write);
$('check').addEventListener('click',check);$('reset').addEventListener('click',()=>reset(st.study.id));
$('camera').addEventListener('change',paint);listen(forced,renderer);listen(reduced,paint);window.addEventListener('resize',paint);
canvas.addEventListener('click',e=>{const dest=hit(e);if(dest?.kind==='station')choose(dest.value);});
canvas.addEventListener('pointermove',e=>{const h=hit(e);if(h?.value!==st.hover?.value){st.hover=h;canvas.style.cursor=h?'pointer':'';paint();}});
canvas.addEventListener('pointerleave',()=>{st.hover=null;canvas.style.cursor='';paint();});
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);
document.addEventListener('visibilitychange',()=>{if(document.hidden)abort('页面离开前台，本次不算完整呈现。');});
window.addEventListener('pagehide',()=>abort());
reset('guide');renderer();
