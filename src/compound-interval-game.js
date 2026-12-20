import {getStudy,emptyDraft,update,grade,auditionPlan} from './compound-interval-model.js';
import {projectCompoundInterval,drawCompoundInterval,hitCompoundInterval} from './compound-interval-scene.js';
import {createCompoundIntervalTransport} from './compound-interval-audio.js';

const $=id=>document.getElementById('ci-'+id);
const text=(id,value)=>{$(id).textContent=value;};
const create=(tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;return e;};
const keys=['a-full','a-fold','b-full','b-fold'];
const fields=[
  ['fullNumber','full-number','原位度数'],['fullQuality','full-quality','原位性质'],
  ['foldedNumber','folded-number','折叠度数'],['foldedQuality','folded-quality','折叠性质'],
];
const stationButtons=[...document.querySelectorAll('[data-ci-station]')];
const caseButtons=[...document.querySelectorAll('[data-ci-case]')];
const canvas=$('canvas'),stage=$('stage');
const reduced=globalThis.matchMedia('(prefers-reduced-motion: reduce)');
const forced=globalThis.matchMedia('(forced-colors: active)');
const state={
  study:null,station:'a',view:'full',progress:0,liftRun:null,liftFrame:null,
  pending:null,draft:null,observed:new Map(),run:null,playFrame:null,hover:null,
  context:null,projection:null,pixelWidth:0,pixelHeight:0,
};
const mode=()=>$('visual').checked?'visual':'audio';
const key=(station=state.station,view=state.view)=>station+'-'+view;
const label=(station=state.station,view=state.view)=>'轨 '+station.toUpperCase()+' · '+(view==='fold'?'折叠位':'原位');
const received=k=>state.observed.get(k)===mode();
const allObserved=()=>keys.every(received);
const full=d=>Boolean(d)&&d.reason!==null&&fields.every(([field])=>d.a[field]!==null&&d.b[field]!==null);
const same=(a,b)=>a.reason===b.reason&&fields.every(([f])=>a.a[f]===b.a[f]&&a.b[f]===b.b[f]);
const transport=createCompoundIntervalTransport(()=>cancel('声音时钟中断；本次没有完成呈现。'));

function clearResult(){
  const r=$('result');r.hidden=true;delete r.dataset.passed;r.replaceChildren();
}
function renderWritten(){
  const out=$('draft'),qualities=state.study.options.qualities;
  const format=row=>fields.map(([f])=>f.endsWith('Quality')?qualities.find(q=>q.id===row[f])?.label:row[f]);
  for(const key of Object.keys(out.dataset))delete out.dataset[key];
  if(!full(state.draft)){out.textContent='尚未写入。';return;}
  out.dataset.caseId=state.study.id;
  out.dataset.reason=state.draft.reason;
  for(const t of ['a','b'])for(const [f] of fields)out.dataset[t+f[0].toUpperCase()+f.slice(1)]=String(state.draft[t][f]);
  const a=format(state.draft.a),b=format(state.draft.b);
  const reason=state.study.options.reasons.find(r=>r.id===state.draft.reason)?.label;
  out.textContent='已写入 A：'+a[0]+a[1]+' / '+a[2]+a[3]+'；B：'+b[0]+b[1]+' / '+b[2]+b[3]+'；依据：'+reason;
}
function renderNotes(){
  const out=$('transcript'),rows=$('notes');
  rows.replaceChildren();
  delete out.dataset.semitones;text('distance','');
  out.hidden=state.liftRun!==null||!received(key());
  if(out.hidden)return;
  const plan=auditionPlan(state.study.id,state.station,state.view);
  const pair=state.study.pairs.find(p=>p.id===state.station);
  const upper=state.view==='fold'?pair.foldedUpper:pair.upper;
  for(const e of plan.events){
    const note=e.id==='lower'?state.study.low:upper;
    const row=create('li',(e.id==='lower'?'底音 ':'上音 ')+note.name+' · MIDI '+e.midi);
    row.dataset.ciNote=e.id;row.dataset.midi=String(e.midi);row.dataset.note=note.name;
    rows.append(row);
  }
  const distance=plan.events[1].midi-plan.events[0].midi;
  out.dataset.semitones=String(distance);
  text('distance','这两个发声位置相距 '+distance+' 个半音。');
}
function renderReceipt(){
  const list=$('receipts');const old=new Map([...list.children].map(l=>[l.dataset.ciReceipt,l]));
  list.replaceChildren(...keys.map(id=>{
    const [station,view]=id.split('-');
    const row=old.get(id)??create('li');
    row.dataset.ciReceipt=id;row.dataset.completed=String(received(id));
    const saved=state.observed.get(id);
    if(saved)row.dataset.mode=saved;else delete row.dataset.mode;
    row.textContent=label(station,view)+'：'+(saved==='visual'?'只看事件已呈现':saved==='audio'?'合成音频已播完':'未完成');
    return row;
  }));
}
function renderElevation(){
  const lift=$('lift');
  const isFold=state.view==='fold';
  lift.setAttribute('aria-pressed',String(isFold));
  lift.textContent=isFold?'展开上音 +8ve':'折回上音 −8ve';
  lift.disabled=Boolean(state.liftRun);
  stage.dataset.view=state.view;
  stage.dataset.moving=String(Boolean(state.liftRun));
  text('level',state.liftRun?'升降中':isFold?'折叠位 · 底音不动':'原位 · 底音不动');
  text('low',state.study.low.name);
  for(const p of state.study.pairs)text('upper-'+p.id,state.liftRun?'升降中':(isFold?p.foldedUpper:p.upper).name);
}
function sync(){
  if(!state.study)return;
  stage.dataset.station=state.station;
  stage.dataset.playing=String(Boolean(state.run));
  for(const b of stationButtons)b.setAttribute('aria-pressed',String(state.station===b.dataset.ciStation));
  for(const b of caseButtons)b.setAttribute('aria-pressed',String(state.study.id===b.dataset.ciCase));
  renderElevation();
  $('play').disabled=Boolean(state.run||state.liftRun);
  $('stop').disabled=!state.run;
  const editing=allObserved()&&!state.run&&!state.liftRun;
  for(const pair of ['a','b'])for(const[f,slug]of fields){
    const select=$(pair+'-'+slug);
    select.value=state.pending[pair][f]??'';
    select.disabled=!editing;
  }
  $('reason').value=state.pending.reason??'';
  $('reason').disabled=!editing;
  $('write').disabled=!editing||!full(state.pending)||same(state.pending,state.draft);
  $('check').disabled=!editing||!full(state.draft)||!same(state.pending,state.draft);
  text('pending',same(state.pending,state.draft)?'': '选项已改动，尚未写入。');
  renderReceipt();renderNotes();renderWritten();paint();
}
function populateFields(){
  const groups=$('fields'),opts=state.study.options;
  groups.replaceChildren();
  const selectOptions=rows=>[
    new Option('未填',''),
    ...rows.map(x=>typeof x==='number'?new Option(x+' 度',String(x)):new Option(x.label,x.id)),
  ];
  for (const pair of ['a','b']){
    const set=create('fieldset');set.className='ci-field';
    const legend=create('legend','轨 '+pair.toUpperCase()),grid=create('div');grid.className='ci-features';
    for (const [f,slug,title] of fields){
      const row=create('label',title),control=create('select');
      control.id='ci-'+pair+'-'+slug;
      control.setAttribute('aria-label','轨 '+pair.toUpperCase()+' · '+title);
      const rows=f==='fullNumber'?opts.fullNumbers:f==='foldedNumber'?opts.foldedNumbers:opts.qualities;
      control.replaceChildren(...selectOptions(rows));
      control.addEventListener('change',()=>{
        if(control.disabled)return;
        const v=control.value===''?null:f.endsWith('Number')?Number(control.value):control.value;
        edit({type:'interval',pair,field:f,value:v});
      });
      row.append(control);grid.append(row);
    }
    set.append(legend,grid);groups.append(set);
  }
  $('reason').replaceChildren(...selectOptions(opts.reasons));
}
function edit(action){
  if(!allObserved()||state.run||state.liftRun)return;
  const newDraft=update(state.study.id,state.pending,action);
  if(!newDraft||same(newDraft,state.pending))return;
  state.pending=newDraft;clearResult();
  text('status','还没写入。');sync();
}
function write(){
  if($('write').disabled||!full(state.pending))return;
  state.draft=state.pending;clearResult();
  text('status','已写入，可以明示核对。');sync();
}
function check(){
  if($('check').disabled)return;
  const result=grade(state.study.id,state.draft);
  if(!result?.complete)return;
  const r=$('result'),list=create('ul');
  for(const pair of ['a','b'])for(const[f,,title]of fields)
    list.append(create('li','轨 '+pair.toUpperCase()+' · '+title+'：'+(result[pair][f]?'正确':'请复查')));
  list.append(create('li','两种写法的证据：'+(result.reason?'正确':'请比较字母位置和半音距离')));
  r.replaceChildren(create('h4',result.passed?'两轨核对通过':'可以再次对照'),list);
  r.dataset.passed=String(result.passed);r.hidden=false;
  text('status',result.passed?'模型推理记录通过。':'核对完成。可修改后再试。');
}
function stopRun(){
  state.run=null;
  if(state.playFrame!==null){cancelAnimationFrame(state.playFrame);state.playFrame=null;}
  transport.stop();
}
function cancel(message='已停止；本次没有完成呈现。'){
  if(!state.run)return false;
  stopRun();text('media',message);
  text('status','已完成的其它记录保留；当前呈现须重新开始。');sync();
  return true;
}
function finish(run){
  if(state.run!==run||run.station!==state.station||run.view!==state.view||run.practice!==state.study.id||run.mode!==mode())return;
  state.observed.set(key(run.station,run.view),run.mode);
  stopRun();
  text('media',label()+(run.mode==='audio'?' · 合成音频播完，已显示音符事件。':' · 已显示音符事件，没有播放声音。'));
  if(allObserved())text('status','四种位置都已完成呈现。可以写入答案。');
  sync();
}
function watch(now,run){
  state.playFrame=null;
  if(state.run!==run)return;
  if(document.hidden){cancel('已离开页面；本次呈现没有完成。');return;}
  const elapsed=run.mode==='audio'?run.audio?.elapsedMs():now-run.started;
  if(!Number.isFinite(elapsed)){cancel('呈现时钟中断；本次没有完成。');return;}
  if(elapsed>=run.plan.durationMs&&(run.mode==='visual'||run.audio.completed())){finish(run);return;}
  if(!reduced.matches){
    const id=run.plan.events.find(e=>e.atMs<=elapsed&&elapsed<e.endMs)?.id??null;
    if(id!==run.event){run.event=id;paint();}
  }
  state.playFrame=requestAnimationFrame(now=>watch(now,run));
}
async function play(){
  if(state.run||state.liftRun||document.hidden)return;
  const plan=auditionPlan(state.study.id,state.station,state.view);
  if(!plan)return;
  const run=state.run={
    station:state.station,view:state.view,practice:state.study.id,mode:mode(),
    plan,audio:null,started:null,event:null,
  };
  state.observed.delete(key());clearResult();
  text('status','呈现期间不可写入或核对。');text('media','正在准备'+label()+'。');sync();
  if(run.mode==='audio'){
    try{run.audio=await transport.start(plan);}
    catch{if(state.run===run)cancel('未能播放声音。也可切换为只看位置。');return;}
    if(state.run!==run)return;
    if(!run.audio){cancel('没有启动声音；本次没有完成呈现。');return;}
  }
  run.started=performance.now();
  text('media','正在呈现'+label()+'。');
  state.playFrame=requestAnimationFrame(now=>watch(now,run));
}
function station(id,fromCanvas=false){
  if(id!=='a'&&id!=='b')return;
  if(id!==state.station){
    const playing=cancel('已切换轨道；刚才的呈现未完成。');
    state.station=id;
    if(!playing)text('media','已选择'+label()+'；不会自动呈现。');
    sync();
  }
  if(fromCanvas)stationButtons.find(b=>b.dataset.ciStation===id)?.focus({preventScroll:true});
}
function settleLift(){
  if(state.liftFrame!==null){cancelAnimationFrame(state.liftFrame);state.liftFrame=null;}
  if(state.liftRun)state.progress=state.liftRun.to;
  state.liftRun=null;
}
function moveFrame(now,run){
  state.liftFrame=null;
  if(state.liftRun!==run)return;
  if(now-run.start>=280){settleLift();sync();return;}
  const p=Math.max(0,Math.min(1,(now-run.start)/280));
  const ease=p*p*(3-2*p);
  state.progress=run.from+(run.to-run.from)*ease;
  paint();state.liftFrame=requestAnimationFrame(now=>moveFrame(now,run));
}
function lift(fromCanvas=false){
  if(state.liftRun)return;
  const playing=cancel('已移动升降架；刚才的呈现未完成。');
  state.view=state.view==='full'?'fold':'full';
  const to=state.view==='fold'?1:0;
  if(!state.context||reduced.matches)state.progress=to;
  else{
    const run=state.liftRun={from:state.progress,to,start:performance.now()};
    state.liftFrame=requestAnimationFrame(now=>moveFrame(now,run));
  }
  if(!playing)text('media','上音已切换到'+(state.view==='fold'?'折叠位':'原位')+'。请手动呈现。');
  sync();
  if(fromCanvas)$('lift').focus({preventScroll:true});
}
function reset(id){
  const s=getStudy(id);
  if(!s)return;
  stopRun();settleLift();clearResult();
  Object.assign(state,{study:s,station:'a',view:'full',progress:0,pending:emptyDraft(id),draft:emptyDraft(id),hover:null});
  state.observed.clear();
  $('visual').checked=false;
  text('brief',s.title+'。'+s.brief);
  $('source').href=s.source.url;text('source',s.source.title);text('source-note',s.source.note);
  text('media','尚未呈现。');text('status','请先选择一个轨道和高度。');
  populateFields();sync();
}
function paint(){
  if(!state.context||canvas.hidden||!state.study)return;
  const w=canvas.clientWidth,h=canvas.clientHeight,ratio=Math.min(2,Math.max(1,globalThis.devicePixelRatio||1));
  if(w<=0||h<=0)return;
  const pW=Math.round(w*ratio),pH=Math.round(h*ratio);
  if(state.pixelWidth!==pW||state.pixelHeight!==pH){
    state.pixelWidth=pW;state.pixelHeight=pH;canvas.width=pW;canvas.height=pH;
  }
  const ctx=state.context;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  state.projection=projectCompoundInterval(w,h,state.study,{
    station:state.station,view:state.view,progress:state.progress,hover:state.hover,
    moving:Boolean(state.liftRun),event:state.run?.event??null,receipt:received(key()),reduced:reduced.matches,
  });
  drawCompoundInterval(ctx,state.projection);
}
function renderer(){
  let ctx=null;
  if(!forced.matches)try{ctx=canvas.getContext('2d');}catch{}
  state.context=ctx;
  if(!ctx){state.projection=null;settleLift();}
  canvas.hidden=!ctx;$('fallback').hidden=Boolean(ctx);
  stage.dataset.renderer=ctx?'canvas':'native';stage.dataset.ready='true';
  sync();
}
function targetAt(e){
  if(!state.projection||canvas.hidden)return null;
  const r=canvas.getBoundingClientRect();
  if(!r.width||!r.height)return null;
  const x=(e.clientX-r.left)*canvas.clientWidth/r.width,y=(e.clientY-r.top)*canvas.clientHeight/r.height;
  return hitCompoundInterval(state.projection,x,y)?.id??null;
}
for(const b of stationButtons)b.addEventListener('click',()=>station(b.dataset.ciStation));
for(const b of caseButtons)b.addEventListener('click',()=>{if(b.dataset.ciCase!==state.study.id)reset(b.dataset.ciCase);});
$('lift').addEventListener('click',()=>lift());
$('play').addEventListener('click',()=>void play());
$('stop').addEventListener('click',()=>cancel());
$('reset').addEventListener('click',()=>reset(state.study.id));
$('reason').addEventListener('change',()=>edit({type:'reason',value:$('reason').value||null}));
$('write').addEventListener('click',write);
$('check').addEventListener('click',check);
$('visual').addEventListener('change',()=>{
  cancel('已切换呈现方式；刚才的呈现没有完成。');
  state.observed.clear();clearResult();
  text('media','已切换呈现方式。请开始一份新的呈现记录。');
  text('status','草稿保留；须再次呈现四种位置才可以核对。');sync();
});
canvas.addEventListener('click',e=>{const id=targetAt(e);if(id==='lift')lift(true);else if(id)station(id,true);});
canvas.addEventListener('pointermove',e=>{
  const id=targetAt(e);if(state.hover===id)return;
  state.hover=id;canvas.style.cursor=id?'pointer':'';paint();
});
canvas.addEventListener('pointerleave',()=>{state.hover=null;canvas.style.cursor='';paint();});
document.addEventListener('visibilitychange',()=>{if(document.hidden){cancel('页面离开前台；本次未完成。');settleLift();sync();}});
window.addEventListener('pagehide',()=>{cancel();settleLift();});
window.addEventListener('resize',paint);
if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);
forced.addEventListener?.('change',renderer);
reduced.addEventListener?.('change',()=>{if(reduced.matches)settleLift();sync();});
canvas.addEventListener('contextlost',e=>{e.preventDefault();state.context=null;state.projection=null;settleLift();canvas.hidden=true;$('fallback').hidden=false;stage.dataset.renderer='native';sync();});
canvas.addEventListener('contextrestored',renderer);
reset('guide');renderer();
