import {getStudy,emptyDraft,update,grade,auditionPlan} from './hemiola-bridge-model.js';
import {createHemiolaBridgeTransport} from './hemiola-bridge-audio.js';
import {projectHemiolaBridge,drawHemiolaBridge,hitHemiolaBridge} from './hemiola-bridge-scene.js';

const $=id=>document.getElementById('hb-'+id);
const txt=(id,value)=>{if($(id).textContent!==value)$(id).textContent=value;};
const create=(tag,text='')=>{const el=document.createElement(tag);el.textContent=text;return el;};
const canvas=$('canvas'),stage=$('stage-shell');
const forced=matchMedia('(forced-colors: active)');
const cases=[...document.querySelectorAll('[data-hb-case]')], plays=[...document.querySelectorAll('[data-hb-play]')];
const sourceLabels=Object.freeze({score:'原谱',a:'甲',b:'乙',draft:'排练稿'});
const required=['score','a','b'];
const roleLabels=Object.freeze({pickup:'前引',study:'编辑区',return:'续拍'});
const fields=['take','returnBeat','basis'];
const selectIds=['take','return','basis'];
const signatures=d=>[d.take,d.marks.join(','),d.returnBeat,d.basis].join('|');
const state={study:null,pending:null,draft:null,opened:false,receipts:new Map(),run:null,raf:null,epoch:0,
  shownPlan:null,projection:null,context:null,hoverBeat:null,buttons:new Map(),proofNodes:new Map()};
const transport=createHemiolaBridgeTransport(()=>cancel('声音被中断。这次没有新增对照记录。'));
const modality=()=>$('visual').checked?'visual':'audio';
const compared=()=>required.every(key=>state.receipts.get(key)===modality());
const isPending=()=>signatures(state.draft)!==signatures(state.pending);
const describedMarks=marks=>marks.length?marks.join('、'):'无';
const playButton=id=>plays.find(b=>b.dataset.hbPlay===id);
const media=s=>txt('media',s);
const announce=s=>txt('status',s);

function clearFeedback(){
  const out=$('feedback');out.hidden=true;out.replaceChildren();delete out.dataset.passed;
}
function sync() {
  const disabled=!state.opened||!!state.run;
  $('open').disabled=state.opened||!!state.run;
  for(const id of required)playButton(id).disabled=disabled;
  playButton('draft').disabled=disabled||!state.draft.marks.length;
  $('stop').disabled=!state.run;
  $('visual').disabled=!state.opened;
  $('write').disabled=disabled||!isPending()||!grade(state.study.id,state.pending)?.complete;
  $('check').disabled=disabled||isPending()||!compared()||!grade(state.study.id,state.draft)?.complete;
  for(const id of selectIds)$(id).disabled=disabled;
  for(const [beat,button] of state.buttons){
    const marked=state.pending.marks.includes(beat);
    button.disabled=disabled;button.setAttribute('aria-pressed',String(marked));
    button.querySelector('.hb-mark-word').textContent=marked?'已放组首':'未放组首';
  }
  for(const [source,row] of state.proofNodes){
    const current=state.receipts.get(source)===modality();
    row.dataset.complete=String(current);
    row.textContent=sourceLabels[source]+' · '+(current?modality()==='visual'?'事件已呈现':'音频已呈现':'待呈现');
  }
  $('pending').dataset.marks=state.pending.marks.join(',');
  $('draft').dataset.marks=state.draft.marks.join(',');
  txt('pending','待写入的组首：'+describedMarks(state.pending.marks)+'。');
  txt('draft',state.draft.marks.length?'已写入：候选'+sourceLabels[state.draft.take]+'；组首 '+describedMarks(state.draft.marks)+'；预计在第 '+state.draft.returnBeat+' 拍接回。':'未写入排练稿。');
  paint();
}
function initProof(){
  state.proofNodes.clear();
  const rows=required.map(source=>{
    const row=create('li');row.dataset.hbProof=source;state.proofNodes.set(source,row);return row;
  });
  $('proof').replaceChildren(...rows);
}
function setSelect(id,items,label){
  $(id).replaceChildren(new Option('未选',''),...items.map(row=>new Option(label?.(row)??row.label,String(row.id))));
}
function choose(type,value){
  if(!state.opened||state.run)return;
  const draft=update(state.study.id,state.pending,{type,value});
  if(!draft||signatures(draft)===signatures(state.pending))return;
  state.pending=draft;clearFeedback();announce('标记已预选，排练稿没有改变。');sync();
}
function makeControls(){
  state.buttons.clear();
  $('beats').replaceChildren(...state.study.slots.map(beat=>{
    const button=create('button');button.type='button';button.dataset.hbBeat=String(beat);
    button.setAttribute('aria-label','第 '+beat+' 拍组首标记');button.append(create('strong','拍 '+beat));
    const stateWord=create('span');stateWord.className='hb-mark-word';
    button.append(stateWord);button.addEventListener('click',()=>choose('toggleMark',beat));
    state.buttons.set(beat,button);return button;
  }));
  setSelect('take',state.study.takes,row=>'候选'+sourceLabels[row.id]);
  setSelect('return',state.study.returnOptions);setSelect('basis',state.study.basisOptions);
}
function scoreRows(){
  const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
  return state.study.score.map(note=>{
    const {beat,bar,barBeat,pitch}=note,name=names[pitch%12]+(Math.floor(pitch/12)-1);
    const row=create('li',(beat<1?'前引 '+beat:'连续第 '+beat+' 拍')+' · '+(bar?'第 '+bar+' 小节第 '+barBeat+' 拍':'入拍前')+' · '+name);
    row.dataset.beat=String(beat);row.dataset.bar=String(bar);row.dataset.barBeat=String(barBeat);
    return row;
  });
}
function openScore(){
  if(state.opened||state.run)return;
  state.opened=true;$('score-head').hidden=false;
  $('score').replaceChildren(...scoreRows());
  announce('工作谱已打开。先逐份比较，再把自己的组首写入排练稿。');
  sync();
}
function clearTimeline(){
  state.shownPlan=null;$('timeline').replaceChildren();$('ledger-details').hidden=true;$('ledger-details').open=false;
}
function showTimeline(plan){
  state.shownPlan=plan;
  const rows=plan.events.map(e=>{
    const row=create('li',roleLabels[e.role]+' '+e.beat+' · '+(e.accent?'有重音':'无重音')+' · '+e.atMs+'–'+e.endMs+' ms');
    Object.assign(row.dataset,{id:e.id,beat:String(e.beat),accent:String(e.accent),role:e.role,atMs:String(e.atMs),endMs:String(e.endMs),
      startSample:String(e.startSample),endSample:String(e.endSample),bar:String(e.bar),barBeat:String(e.barBeat)});
    return row;
  });
  $('timeline').replaceChildren(...rows);$('ledger-details').hidden=false;$('ledger-details').open=modality()==='visual';
}
function stopTransport(){
  state.epoch++;state.run=null;
  if(state.raf!==null){cancelAnimationFrame(state.raf);state.raf=null;}
  transport.stop();
}
function cancel(reason='已停止。这次没有新增对照记录。'){
  if(!state.run)return;
  stopTransport();clearTimeline();media(reason);sync();
}
function finish(run){
  const complete=run.mode==='audio'?run.audio?.completed():run.bins.size===run.totalBins&&run.heard.size===run.plan.events.length;
  if(complete&&modeUnchanged(run)&&run.plan.source!=='draft')state.receipts.set(run.plan.source,run.mode);
  stopTransport();
  media(complete&&modeUnchanged(run)?sourceLabels[run.plan.source]+'呈现完成。':'观察间隔有跳过。这次没有新增对照记录。');
  sync();
}
const modeUnchanged=run=>modality()===run.mode;
function watch(now,token){
  state.raf=null;const run=state.run;
  if(!run||state.epoch!==token)return;
  if(document.hidden){cancel('页面离开前台。这次没有新增对照记录。');return;}
  const t=run.mode==='audio'?run.audio?.elapsedMs():now-run.started;
  if(!Number.isFinite(t)){cancel('呈现时钟中断。这次没有新增对照记录。');return;}
  if(t>=0){
    if(t<run.plan.durationMs){
      run.bins.add(Math.floor(t/140));
      const active=run.plan.events.find(e=>e.atMs<=t&&t<e.endMs);
      if(active)run.heard.add(active.id);
      run.beat=active?.beat??null;
    }
    paint();
  }
  if(t>=run.plan.durationMs&&(run.mode==='visual'||run.audio?.completed())){finish(run);return;}
  state.raf=requestAnimationFrame(ts=>watch(ts,token));
}
async function play(source){
  if(!state.opened||state.run||document.hidden||!Object.hasOwn(sourceLabels,source)||
     (source==='draft'&&!state.draft.marks.length))return;
  const plan=auditionPlan(state.study.id,source,state.draft);
  if(!plan)return;
  const token=++state.epoch;
  const run=state.run={plan,mode:modality(),started:performance.now(),bins:new Set(),heard:new Set(),
    totalBins:Math.ceil(plan.durationMs/140),beat:null,audio:null};
  clearTimeline();media('正在呈现'+sourceLabels[source]+'。');sync();
  if(run.mode==='audio'){
    try{run.audio=await transport.start(plan);}
    catch{if(state.run===run&&state.epoch===token)cancel('未能启动声音。可以改用只看事件再重新对照。');return;}
    if(state.run!==run||state.epoch!==token)return;
    if(!run.audio){cancel('未能启动声音。');return;}
  }
  showTimeline(plan);
  state.raf=requestAnimationFrame(t=>watch(t,token));
}
function commit(){
  if(!state.opened||state.run||!isPending()||!grade(state.study.id,state.pending)?.complete)return;
  state.draft=state.pending;clearFeedback();announce('已明确写入排练稿；可回放，互相对照后再核对。');sync();
}
function check(){
  if($('check').disabled||!state.opened||state.run||isPending()||!compared())return;
  const result=grade(state.study.id,state.draft);
  if(!result?.complete)return;
  const checks=[
    ['version','候选在固定节拍上体现重分组'],
    ['grouping','写下的六拍组首位置'],
    ['returnToBarline','重新落在下一书面小节的第一拍'],
    ['basis','判断基于重音位置，不是计数或改拍号']
  ];
  const title=create('h4',result.passed?'排练稿通过核对':'排练稿还有可调整的位置');
  title.tabIndex=-1;
  const list=create('ul');
  for(const [key,label] of checks){
    const item=create('li',label+'：'+(result[key]?'符合':'需要调整'));
    item.dataset.check=key;list.append(item);
  }
  const out=$('feedback');out.replaceChildren(title,list);out.dataset.passed=String(result.passed);out.hidden=false;
  title.focus();
}
function changeMode(){
  if(state.run)cancel('已切换呈现方式。请用同一种方式重新对照。');
  state.receipts.clear();clearTimeline();clearFeedback();sync();
}
function reset(id){
  const study=getStudy(id);if(!study)return;
  stopTransport();
  state.study=study;state.pending=emptyDraft(id);state.draft=emptyDraft(id);
  state.opened=false;state.receipts.clear();state.hoverBeat=null;
  $('visual').checked=false;$('score-head').hidden=true;$('score').replaceChildren();
  txt('brief',study.brief);
  for(const b of cases)b.setAttribute('aria-pressed',String(b.dataset.hbCase===id));
  makeControls();clearFeedback();clearTimeline();media('尚未呈现。');announce('请先打开本轮工作谱。');sync();
}
function paint(){
  if(!state.context||!state.study||canvas.hidden)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(w<=0||h<=0)return;
  const dpr=Math.min(devicePixelRatio||1,1.5,1280/w);
  const dw=Math.max(1,Math.round(w*dpr)),dh=Math.max(1,Math.round(h*dpr));
  if(canvas.width!==dw)canvas.width=dw;if(canvas.height!==dh)canvas.height=dh;
  state.context.setTransform(dw/w,0,0,dh/h,0,0);
  const sourceMarks=state.shownPlan?.events.filter(e=>e.role==='study'&&e.accent).map(e=>e.beat)??[];
  state.projection=projectHemiolaBridge(w,h,{
    opened:state.opened,view:$('view').value,editable:!state.run,
    pendingMarks:state.pending.marks,draftMarks:state.draft.marks,returnBeat:state.pending.returnBeat,sourceMarks,
    presented:!!state.shownPlan,playheadBeat:state.run?.beat??null,hoverBeat:state.hoverBeat
  });
  drawHemiolaBridge(state.context,state.projection);
}
function renderer(){
  try{state.context=forced.matches?null:canvas.getContext('2d');}catch{state.context=null;}
  canvas.hidden=!state.context;$('fallback').hidden=!!state.context;$('view').disabled=!state.context;
  stage.dataset.renderer=state.context?'canvas':'native';stage.dataset.ready='true';
  txt('stage-note',state.context?
    '琥珀三角是待写入的组首；薄荷圆点来自你明确打开的事件。拍石只做预选。':
    '原生拍位按钮、原谱和事件表保留相同的观察与编辑动作。');
  if(!state.context)state.projection=null;paint();
}
function hit(e){
  if(canvas.hidden||!state.projection)return null;
  const r=canvas.getBoundingClientRect();
  return hitHemiolaBridge(state.projection,(e.clientX-r.left)*canvas.clientWidth/r.width,(e.clientY-r.top)*canvas.clientHeight/r.height);
}
for(const button of cases)button.addEventListener('click',()=>{if(button.dataset.hbCase!==state.study.id)reset(button.dataset.hbCase);});
for(const button of plays)button.addEventListener('click',()=>void play(button.dataset.hbPlay));
for(const [i,id] of selectIds.entries())$(id).addEventListener('change',e=>{
  const raw=e.target.value;
  choose(fields[i],raw===''?null:id==='return'?Number(raw):raw);
});
$('open').addEventListener('click',openScore);$('stop').addEventListener('click',()=>cancel());
$('write').addEventListener('click',commit);$('check').addEventListener('click',check);
$('reset').addEventListener('click',()=>reset(state.study.id));$('visual').addEventListener('change',changeMode);
$('view').addEventListener('change',paint);
canvas.addEventListener('click',event=>{const pick=hit(event);if(pick)choose('toggleMark',pick.beat);});
canvas.addEventListener('pointermove',event=>{
  const beat=hit(event)?.beat??null;
  if(beat!==state.hoverBeat){state.hoverBeat=beat;canvas.style.cursor=beat?'pointer':'';paint();}
});
canvas.addEventListener('pointerleave',()=>{state.hoverBeat=null;canvas.style.cursor='';paint();});
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);
window.addEventListener('resize',paint);
if(forced.addEventListener)forced.addEventListener('change',renderer);else forced.addListener?.(renderer);
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel('页面离开前台。这次没有新增对照记录。');});
window.addEventListener('pagehide',()=>cancel());
initProof();reset('guide');renderer();

// The route fragment is only an orientation and focus target, not a receipt.
// Wait until native fragment navigation has settled before focusing on a cold
// visit; don't move focus a second time when restoring a live history entry.
const rhythmHeading=document.getElementById('rhythm-route');
function showRhythmArrival(){
  const marked=location.hash==='#rhythm-route';
  $('rhythm-arrival').hidden=!marked;
  $('return-tide').hidden=!marked;
  return marked;
}
function focusRhythmArrival(){
  if(location.hash!=='#rhythm-route'||$('rhythm-arrival').hidden)return;
  if(![null,document.body,rhythmHeading].includes(document.activeElement))return;
  rhythmHeading.focus({preventScroll:true});
  rhythmHeading.scrollIntoView({block:'nearest',behavior:'instant'});
}
showRhythmArrival();
window.addEventListener('pageshow',event=>{
  if(!event.persisted&&showRhythmArrival())requestAnimationFrame(focusRhythmArrival);
});
window.addEventListener('hashchange',()=>{
  if(showRhythmArrival())requestAnimationFrame(focusRhythmArrival);
});
