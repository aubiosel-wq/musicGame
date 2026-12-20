import {getStudy,emptyDraft,update,auditionPlan,renderPCM,grade} from './sidechain-ducking-model.js';
import {makeSidechainDuckingTransport} from './sidechain-ducking-audio.js';
import {projectSidechainDucking,hitSidechainDucking,drawSidechainDucking} from './sidechain-ducking-scene.js';

const labels={cue:'外部 A',decoy:'外部 B',program:'节目自身',detector:'检测入口单独试听',mix:'实际混音输出',wet:'只听处理后的节目',
 dry:'只听未处理节目',foreground:'只听固定前景',off:'断开检测入口',silent:'控制信号不进混音',keyMix:'直接送控制信号进混音'};
const K=['attackMs','releaseMs','limitDb'];
const menu={attackMs:[40,80,120,220],releaseMs:[80,140,200,280,520],limitDb:[4,7,9,12]};
const input={attackMs:'attack',releaseMs:'release',limitDb:'limit'};
const ports=['cue','decoy','program','detector','mix'];
const textPort={cue:'外部 A 端口',decoy:'外部 B 端口',program:'节目声端口',detector:'检测器端口',mix:'最终混音端口'};
const scopeLabels=['mix','wet','dry','foreground','cue','decoy','detector'];
const fmt=n=>String(n??'');
const make=(tag,txt)=>{const n=document.createElement(tag);n.textContent=txt;return n;};
const opt=(n,txt)=>new Option(txt,fmt(n));

export function mountSidechainDucking(root,{back}={}){
 const $=id=>root.querySelector('#sdc-'+id),text=(id,s)=>{$(id).textContent=s;};
 const controls=[...root.querySelectorAll('[data-sdc-study]')],cameras=[...root.querySelectorAll('[data-sdc-view]')];
 const canvas=$('canvas'),forced=matchMedia('(forced-colors: active)'),reduce=matchMedia('(prefers-reduced-motion: reduce)');
 const audio=makeSidechainDuckingTransport();
 let study,draft,displayPlan,projection,viewpoint='stage',selectedPort=null,shown=false;
 let ctx,ticket=0,raf=0,running=null,playView=null,lastElapsed,receipts=new Set();
 function paint(){
  if(!shown||root.hidden)return;
  const focus=!canvas.hidden&&document.activeElement===canvas;
  projection=null;
  if(!forced.matches){
   canvas.hidden=false;
   try{ctx??=canvas.getContext('2d');}catch{ctx=null;}
   if(ctx){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const v={viewpoint,selectedPort,draft,plan:displayPlan,play:playView,reducedMotion:reduce.matches};
    projection=projectSidechainDucking(w,h,study,v);
    if(projection?.available){
     const d=Math.min(globalThis.devicePixelRatio||1,2),x=Math.round(w*d),y=Math.round(h*d);
     if(canvas.width!==x)canvas.width=x;
     if(canvas.height!==y)canvas.height=y;
     ctx.setTransform(x/w,0,0,y/h,0,0);
     drawSidechainDucking(ctx,projection,study,v);
     $('fallback').hidden=true;$('stage-keys').hidden=false;return;
    }
   }
  }
  projection=null;canvas.hidden=true;
  $('fallback').hidden=false;$('stage-keys').hidden=true;
  if(focus)$('source').focus({preventScroll:true});
 }
 function cancel(message){
  ticket++;audio.stop();if(raf)cancelAnimationFrame(raf);
  raf=0;running=playView=null;lastElapsed=null;
  $('stop').disabled=true;text('clock','处理时间轴尚未开始。');
  if(message)text('status',message);
  paint();
 }
 function list(id,lines){
  const out=$(id),tag=out.matches('ul,ol')?'li':'p';
  out.replaceChildren(...lines.map(s=>make(tag,s)));
 }
 function gate(){
  $('write-source').disabled=!$('source').value||$('source').value===fmt(draft.source);
  $('write-output').disabled=!$('key-output').value||$('key-output').value===fmt(draft.keyOutput);
  $('write-dynamics').disabled=K.some(k=>!$(input[k]).value)||K.every(k=>$(input[k]).value===fmt(draft[k]));
 }
 function sync(){
  $('source').value=fmt(draft.source);$('key-output').value=fmt(draft.keyOutput);
  for(const k of K)$(input[k]).value=fmt(draft[k]);gate();
 }
 function snapshot(){
  // No projection, focus, or uncommitted field edit changes the evidence.
  displayPlan=auditionPlan(study.id,draft,'mix');
 }
 const named=k=>study?.ports?.find(p=>(p.id??p.value)===k)?.label??labels[k];
 const part=k=>k==='mix'?labels.keyMix:named(k);

 function restoreView(){
  for(const e of cameras)e.setAttribute('aria-pressed',String(e.dataset.sdcView===viewpoint));
  const v=draft;
  list('draft',['检测入口：'+(part(v.source)??'未接线')+'。','控制信号直接送入节目混音：'+(part(v.keyOutput)??'未写')+'。',
   '向下过渡 '+(v.attackMs??'未写')+' ms · 恢复 '+(v.releaseMs??'未写')+' ms · 最大衰减 '+(v.limitDb??'未写')+' dB。']);
  const info=[];
  if(displayPlan?.complete){
   const p=displayPlan,runs=[];
   for(const block of p.detector){
    if(!block.active)continue;
    const last=runs.at(-1),end=block.atMs+p.blockMs;
    if(last&&last[1]===block.atMs)last[1]=end;else runs.push([block.atMs,end]);
   }
   info.push('从已选输入的上一完整组采样判定当前 20 ms；按相邻衰减值在 dB 域逐样本过渡。');
   info.push('当前探测为活动的时段（ms）：'+(runs.map(x=>'['+x[0]+', '+x[1]+')').join('、')||'无')+'。');
   info.push('控制信号：'+(p.audibleKey?'也被直接送至可听混音。':draft.keyOutput==='mix'?'已写直送，但控制入口已断开，没有可听控制成分。':'不直接进可听混音。'));
   for(const name of ['protection','recovery'])for(const span of study.windows[name]){
    const values=p.reduction.filter(k=>k.atMs>=span.startMs&&k.atMs<=span.endMs).map(k=>k.db);
    info.push((name==='protection'?'保护':'恢复')+' ['+span.startMs+', '+span.endMs+') ms，当前衰减 '+Math.min(...values).toFixed(1)+'–'+Math.max(...values).toFixed(1)+' dB。');
   }
  }else info.push('参数或接线还没写齐；未应用完整处理。不显示假定的波形或模板答案。');
  list('trace',info);
  text('proof','这份草稿实际播放到末尾：'+([...receipts].map(k=>named(k)).join('、')||'尚无')+'。听单轨不代表已把它送入混音。');
  paint();
 }
 function clearResult(){
  const el=$('result');el.hidden=true;el.replaceChildren();delete el.dataset.pass;
 }
 function load(id){
  cancel();study=getStudy(id);draft=emptyDraft(id);receipts=new Set();
  clearResult();viewpoint='stage';selectedPort=null;
  for(const e of controls)e.setAttribute('aria-pressed',String(e.dataset.sdcStudy===id));
  $('source').replaceChildren(opt(null,'尚未接线'),...(study.ports??['cue','decoy','program','off'].map(id=>({id}))).map(p=>opt(p.id??p.value,named(p.id??p.value))));
  $('key-output').replaceChildren(opt(null,'还未决定'),opt('silent',labels.silent),opt('mix',labels.keyMix));
  const ext=(study.ports??[{id:'cue'},{id:'decoy'}]).map(p=>p.id??p.value).filter(k=>['cue','decoy'].includes(k));
  $('scope').replaceChildren(...[...scopeLabels.slice(0,4),...ext,'detector'].map(s=>opt(s,named(s))));

  for(const k of K)$(input[k]).replaceChildren(opt(null,'未写'),...menu[k].map(n=>opt(n,n+(k==='limitDb'?' dB':' ms'))));
  text('brief',(study.title??(id==='guide'?'引导工单':'独立工单'))+' · '+study.durationMs+' ms。固定素材不换路；先区分谁触发、谁被压低、谁在混音里。');
  publicLedger();
  sync();snapshot();restoreView();text('status','选择检测输入，决定它是否直送输出，再写节目增益规则。');
 }
 function publicLedger(){
  const show=xs=>xs.map(q=>Array.isArray(q)?'['+q[0]+', '+q[1]+')':'['+(q.startMs??q.atMs)+', '+q.endMs+')').join('、');
  const described=[
   '前景需要空间：节目在保护窗衰减 6–10 dB，其他指定恢复窗的衰减不得超过 1.5 dB。时间基准是固定节目，单位毫秒。',
   '检测与混音是两条路径。保留固定可听前景；不要把用来触发的控制源直接送入正常混音。',
   '诊断单独听外部 A、外部 B 或检测入口，不会把该轨送到最终节目。试音数字不等于房间里的声压。',
  ];
  const p=study.windows.protection;
  const r=study.windows.recovery;
  if(Array.isArray(p)&&p.length)described.unshift('保护窗（ms）：'+show(p)+'。');
  if(Array.isArray(r)&&r.length)described.unshift('恢复窗（ms）：'+show(r)+'。');
  list('source-ledger',described);
 }
 function commit(actions){
  let next=draft;
  for(const action of actions){
   next=update(study.id,next,action);
   if(!next)return;
  }
  if(next===draft)return;
  cancel();draft=next;receipts=new Set();clearResult();
  sync();snapshot();restoreView();
  text('status','已写入；素材时钟和固定前景没有移动。需主动试听才会发声。');
 }
 function locate(port){
  if(!ports.includes(port))return;
  selectedPort=port;
  if(['cue','decoy','program'].includes(port))$('source').value=port;
  gate();paint();text('status','已定位'+(['cue','decoy'].includes(port)?named(port)+' 端口':textPort[port])+'；尚未接线或发声。');
 }
 function chooseView(to){
  if(!['stage','trace'].includes(to)||to===viewpoint)return;
  viewpoint=to;restoreView();text('status','只换观察角度，接线、参数与声音不变。');
 }
 function check(){
  const g=grade(study.id,draft),r=$('result');if(!g)return;
  const line=(tag,s,pass)=>{const n=make('p',s+'：'+(pass?'符合':'请复核')+'。');n.dataset.check=tag;n.dataset.ok=String(Boolean(pass));return n;};
  r.replaceChildren(make('h3',g.passed?'侧链让出了指定空间，并在空档恢复':g.complete?'核对接线路径和实际增益窗':'还有参数或接线未写'),
   ...(g.complete?[line('routing','使用符合工单的独立外部触发',g.routing),
    line('isolation','不把控制源直接混入节目',g.isolation),line('protection','应避让的节目窗衰减适当',g.protection),
    line('recovery','指定空档已恢复',g.recovery)]:[]),
   make('p','回执核对局部数字增益，不代表真实听感、响度、DAW 或设备认证。'));
  r.dataset.pass=String(g.passed);r.hidden=false;r.focus();
 }
 async function play(){
  if(!shown||root.hidden)return;
  const scope=$('scope').value,plan=auditionPlan(study.id,draft,scope);
  if(!plan)return;
  cancel();const v=ticket,quiet=$('visual-only').checked;
  $('stop').disabled=false;text('status',quiet?'静默观察信号时间；不生成试听回执。':'准备本地的实际数字声音。');
  function frame(){
   if(!running||v!==ticket)return;
   const t=running.elapsed(); // Exactly one authoritative read for this draw.
   if(t===null){cancel('试听未完整呈现。');return;}
   if(quiet&&t>=plan.durationMs){cancel('静默时间走完；没有试听回执。');return;}
   if(t>=0&&t<plan.durationMs){
    const value=reduce.matches?Math.floor(t/plan.blockMs)*plan.blockMs:t;
    if(lastElapsed!==value){
     lastElapsed=value;playView={scope,elapsedMs:value,visual:quiet};
     text('clock',named(scope)+' · '+Math.floor(value)+' ms'+(quiet?' · 静默':'')+'。');paint();
    }
   }
   raf=requestAnimationFrame(frame);
  }
  if(quiet){
   const start=performance.now();running={elapsed:()=>performance.now()-start};
   raf=requestAnimationFrame(frame);return;
  }
  try{
   const pcm=renderPCM(study.id,draft,scope);
   if(!(pcm instanceof Float32Array)){cancel('没有此可听轨道。');return;}
   const active=await audio.start(pcm,success=>{
    if(v!==ticket)return;
    if(success)receipts.add(scope);
    cancel(success?'当前数字试听播放结束。':'实际声音中断，无新回执。');restoreView();
   });
   if(v!==ticket)return;
   if(!active){cancel('这个监视选项当前无声，没有音频回执。');return;}
   running=active;text('status','正在播放：'+named(scope)+'。');raf=requestAnimationFrame(frame);
  }catch{if(v===ticket)cancel('此处的声音没有启动；线路图和文字检查仍可用。');}
 }
 for(const e of controls)e.addEventListener('click',()=>{if(study.id!==e.dataset.sdcStudy)load(e.dataset.sdcStudy);});
 for(const e of cameras)e.addEventListener('click',()=>chooseView(e.dataset.sdcView));
 for(const k of ['source','key-output',...Object.values(input)])$(k).addEventListener('change',gate);
 $('write-source').addEventListener('click',()=>commit([{type:'source',value:$('source').value}]));
 $('write-output').addEventListener('click',()=>commit([{type:'keyOutput',value:$('key-output').value}]));
 $('write-dynamics').addEventListener('click',()=>{if(K.every(k=>$(input[k]).value))commit(K.map(type=>({type,value:Number($(input[type]).value)})));});
 $('check').addEventListener('click',check);$('reset').addEventListener('click',()=>load(study.id));
 $('back').addEventListener('click',()=>back?.());
 $('play').addEventListener('click',()=>void play());
 $('stop').addEventListener('click',()=>cancel('试听已停止，没有增加回执。'));
 for(const k of ['scope','visual-only'])$(k).addEventListener('change',()=>cancel('试听选项变更；请主动重新播放。'));
 canvas.addEventListener('click',e=>{
  if(!e.isTrusted||e.button!==0||!projection)return;
  const rect=canvas.getBoundingClientRect(),hit=hitSidechainDucking(projection,e.clientX-rect.left-canvas.clientLeft,e.clientY-rect.top-canvas.clientTop);
  if(hit?.kind==='port')locate(hit.value);
 });
 canvas.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.repeat)return;
  const n={ArrowLeft:-1,ArrowRight:1,ArrowUp:-1,ArrowDown:1}[e.key];
  if(n){
   e.preventDefault();
   const physical=[...study.ports.filter(p=>p.id!=='off').map(p=>p.id),'detector','mix'],i=physical.indexOf(selectedPort);
   locate(physical[i<0?(n>0?0:physical.length-1):(i+n+physical.length)%physical.length]);
  }
 });
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('stop').disabled){e.preventDefault();cancel('已停止。');}});
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&shown)cancel('已切离可见页面，试听已停止。');});
 forced.addEventListener?.('change',paint);reduce.addEventListener?.('change',paint);
 if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
 else window.addEventListener('resize',paint);
 load('guide');
 return {show(){shown=true;root.hidden=false;restoreView();$('transport').focus();},
  hide(){shown=false;cancel();root.hidden=true;},
  resetVisit(){$('scope').value='mix';$('visual-only').checked=false;load('guide');}};
}
