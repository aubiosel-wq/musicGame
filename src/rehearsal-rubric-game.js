import { createTrial,getStudy,emptyDraft,update,grade,referencePlan,auditionPlan } from './rehearsal-rubric-model.js';
import { projectEnsembleObservationBench,hitEnsembleObservationBench,drawEnsembleObservationBench } from './rehearsal-rubric-scene.js';
import { makeRehearsalRubricTransport } from './rehearsal-rubric-audio.js';

const kinds={met:'符合此项',miss:'不符合此项',unknown:'证据不足'};
const axes={seam:'接缝起音',rest:'保护休止'};
const opt=(value,text)=>Object.assign(document.createElement('option'),{value:String(value??''),textContent:text});
const make=(tag,text)=>Object.assign(document.createElement(tag),{textContent:text});
const int=x=>x.value===''?null:Number(x.value);
const range=(a,b)=>'第 '+a+' 格起，第 '+b+' 格前';
export function mountEnsembleObservationBench(root,{back}={}) {
 const $=id=>root.querySelector('#eob-'+id);
 const modes=[...root.querySelectorAll('[data-eob-study]')];
 const audio=makeRehearsalRubricTransport(), canvas=$('canvas');
 const forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
 let ctx=null,shape=null,shown=false,part=null,job=0,frame=0,trial,study,draft,order=0,take='A',axis='seam',evidence=new Map();
 const set=(k,s)=>{const v=$(k);if(v&&v.textContent!==s)v.textContent=s;};
 const status=s=>set('status',s);
 const plan=()=>auditionPlan(trial,draft,take);
 const currentProof=()=>evidence.get(take);
 function fallback(){
  const owns=document.activeElement===canvas;
  canvas.hidden=$('stage-keys').hidden=true;$('fallback').hidden=false;shape=null;
  if(owns&&!document.hidden)$(draft.locked?'take':'seam-tick').focus({preventScroll:true});
 }
 function paint(){
  if(!shown||root.hidden)return;
  if(forced.matches){fallback();return;}
  canvas.hidden=false;
  try{ctx??=canvas.getContext('2d');}catch{ctx=null;}
  if(!ctx){fallback();return;}
  const w=canvas.clientWidth,h=canvas.clientHeight, proof=currentProof();
  const view={take,axis,draft,play:part?{scope:part.scope,take:part.take}:null,
    review:proof?{study:study.id,take,mode:proof.mode,observed:proof.observed}:null};
  shape=projectEnsembleObservationBench(w,h,study,view);
  if(!shape||shape.available===false){fallback();return;}
  $('stage-keys').hidden=false;$('fallback').hidden=true;canvas.tabIndex=draft.locked?0:-1;
  const d=Math.min(2,devicePixelRatio||1), x=Math.round(d*w),y=Math.round(d*h);
  if(canvas.width!==x)canvas.width=x;if(canvas.height!==y)canvas.height=y;
  ctx.setTransform(x/w,0,0,y/h,0,0);
  drawEnsembleObservationBench(ctx,shape,study,view);
 }
 function stop(s=''){
  job++;audio.stop();if(frame)cancelAnimationFrame(frame);frame=0;part=null;
  $('stop').disabled=true;set('playhead','呈现时钟未启动。');if(s)status(s);paint();
 }
 function clearResult(){
  $('result').hidden=true;$('result').replaceChildren();delete $('result').dataset.pass;
 }
 function currentForm(){
  $('take').value=take;$('axis').value=axis;
  const own=draft.observations?.[take]?.[axis]??null;
  $('finding').value=own?.finding??'';$('moment').value=String(own?.tick??'');
 }
 function sourceProof(){
  const proof=currentProof(),box=$('piece-text');
  if(!proof){box.hidden=true;box.replaceChildren();return;}
  const actual=plan(),obs=proof.observed;
  box.replaceChildren(make('p','素材 '+take+'：'+range(obs.atTick,obs.endTick)+'有材料。未覆盖的时段不可当成静音或错误。'),
   make('p',proof.mode==='inspection'?'已主动打开这份素材的实际事件记录；不记为试听。':'此素材的合成音频呈现已完整结束；不代表真实听辨。'));
  if(proof.inspected){
   const list=make('ul','');
   const rows=actual.events.map(n=>make('li',(n.role==='band'?'独立乐队提示':'合奏合成轨')+
     ' · MIDI '+n.midi+' · '+range(n.atTick,n.endTick)+'。'));
   if(!actual.events.some(n=>n.role==='ensemble'))rows.push(make('li','所观察时段的合奏轨没有活动事件。'));
   list.append(...rows);box.append(list);
  }
  box.hidden=false;
 }
 function reflect(){
  const k=Boolean(draft.locked),proof=currentProof();
  $('observe-group').hidden=!k;
  $('play-take').disabled=!k;
  $('lock').disabled=k||int($('seam-tick'))===null||!$('seam-relation').value||
   int($('rest-start'))===null||int($('rest-end'))===null||int($('rest-start'))>=int($('rest-end'));
  for(const label of ['seam-tick','seam-relation','rest-start','rest-end'])$(label).disabled=k;
  $('write-witness').disabled=!k||!proof||!$('finding').value||int($('moment'))===null;
  const rows=Object.entries(draft.observations??{}).flatMap(([t,entry])=>Object.entries(entry??{})
    .filter(([,v])=>v?.finding).map(([axis,v])=>make('li','素材 '+t+' · '+axes[axis]+' · '+kinds[v.finding]+' · 第 '+v.tick+' 格。')));
  const v=make('ul','');v.append(...rows);
  $('draft').replaceChildren(make('p',k?'依据已锁定；重新开案才会换准则。':'依据还没锁定。'),v);
  $('check').disabled=!k||rows.length!==8||evidence.size!==4;
  const n=[...evidence].filter(([,v])=>v.heard).map(([k])=>k);
  const insp=[...evidence].filter(([,v])=>v.inspected).map(([k])=>k);
  set('proof','完整合成呈现：'+(n.join('、')||'尚无')+'。主动查过记录：'+(insp.join('、')||'尚无')+'。两者都不是对谁听懂了的判定。');
  sourceProof();paint();
 }
 function drawScore(){
  const q=study.score;
  const list=$('score-text');
  const rows=q.notes.map(e=>make('li','合奏谱 · MIDI '+e.midi+' · '+range(e.atTick,e.endTick)+' · '+(e.join==='tie'?'延续同一音':'重新起音')+'。'));
  rows.push(make('li','谱面要求的保护休止：'+range(q.rest.atTick,q.rest.endTick)+'。'));
  rows.push(make('li','独立乐队提示 · MIDI '+q.bandCue.midi+' · '+range(q.bandCue.atTick,q.bandCue.endTick)+'。'));
  list.replaceChildren(...rows);
 }
 function load(id='guide',shuffle=0){
  stop();trial=createTrial(id,shuffle);study=getStudy(trial);draft=emptyDraft(trial);
  take='A';axis='seam';evidence=new Map();clearResult();
  const time=Array.from({length:study.ticks+1},(_,i)=>[i,'第 '+i+' 格（'+i*study.tickMs+' 毫秒）']);
  for(const k of ['seam-tick','rest-start','rest-end','moment']){
   $(k).replaceChildren(opt(null,'待选'),...time.map(args=>opt(...args)));
  }
  const list=Array.isArray(study.takes)?study.takes:['A','B','C','D'];
  $('take').replaceChildren(...list.map(x=>typeof x==='string'?x:x.label??x.id??x.take).map(x=>opt(x,'素材 '+x)));
  $('seam-relation').value='';$('axis').value=axis;
  for(const button of modes)button.setAttribute('aria-pressed',String(button.dataset.eobStudy===id));
  set('brief',study.title+' · '+study.meter+' · 每格 '+study.tickMs+' 毫秒。合计发声时长不能替代在具体时点核对两条标准。');
  drawScore();currentForm();status('对照原谱，先写入并锁定统一的两项准则。');reflect();
 }
 function lock(){
  if($('lock').disabled)return;
  let next=update(trial,draft,{type:'seam',tick:int($('seam-tick')),relation:$('seam-relation').value});
  if(next)next=update(trial,next,{type:'rest',atTick:int($('rest-start')),endTick:int($('rest-end'))});
  if(next)next=update(trial,next,{type:'lock'});
  if(!next?.locked){status('两个准则的时点必须在有效谱格内。');return;}
  stop();draft=next;reflect();$('take').focus();status('准则已经锁定；四份素材仍是原样。');
 }
 function selectTake(value){
  if(!draft.locked||!['A','B','C','D'].includes(value)||value===take)return;
  stop('已选素材 '+value+'，还没有自动呈现。');take=value;currentForm();reflect();
 }
 function selectAxis(value){
  if(!draft.locked||!Object.hasOwn(axes,value))return;
  axis=value;currentForm();reflect();
 }
 function attach(s, mode) {
  if(!s?.observed)return;
  const previous=evidence.get(s.take);
  evidence.set(s.take,{mode,observed:s.observed,heard:mode==='audio'||!!previous?.heard,inspected:mode==='inspection'||!!previous?.inspected});
 }
 function inspect(){
  const s=plan();
  if(!s)return;
  stop();attach(s,'inspection');reflect();status('展开本份素材的实际记录，不算试听。');
 }
 function witness(){
  if($('write-witness').disabled)return;
  const next=update(trial,draft,{type:'observe',take,axis,finding:$('finding').value,tick:int($('moment'))});
  if(!next){status('请引用有效谱格，而不是只选结果。');return;}
  draft=next;clearResult();reflect();status('已写入自己的观察，不自动决定得分。');
 }
 function check(){
  if($('check').disabled||evidence.size!==4)return;
  const r=grade(trial,draft),box=$('result');
  if(!r?.ready)return;
  const sentence=(pass,s)=>s+'：'+(pass?'符合原谱':'请回到公开原谱复核准则');
  box.replaceChildren(make('h3',r.passed?'两项准则与证据均吻合':'把准则、判断与时点分开复核'),
   make('p',sentence(r.criteria.seam,'接缝准则')),make('p',sentence(r.criteria.rest,'休止准则')));
  for(const [letter, row] of Object.entries(r.takes??{})){
   const li=make('p','素材 '+letter+' · '+Object.entries(row).map(([k,v])=>
    axes[k]+'：'+(v.rightFinding?'判断吻合':'请复核判断')+'，'+(v.rightWitness?'引用时点吻合':'引用时点不符')).join('；')+'。');
   box.append(li);
  }
  box.append(make('p','只给这两项准则的回馈；整体演奏、真人听辨、课堂学时均不在判定内。'));
  box.hidden=false;box.dataset.pass=String(r.passed);box.focus();
 }
 async function play(scope){
  if(!shown||root.hidden)return;
  const s=scope==='score'?referencePlan(trial):plan();
  if(!s)return;
  stop();
  const k=job, quiet=$('visual-only').checked;
  $('stop').disabled=false;
  status(quiet?'仅呈现时间轴，不记为试听。完整结束后可看实际材料范围。':'等待本地合成时钟。');
  const tick=()=>{
   if(job!==k||!part)return;
   const t=part.elapsed();
   if(t===null){stop('呈现中断，没有新增素材回执。');return;}
   if(quiet&&t>=s.durationMs){
    if(scope==='take')attach(s,'inspection');
    stop(scope==='take'?'静默时间轴结束；实际事件记录已打开，不记为试听。':'静默原谱结束。');reflect();return;
   }
   if(t>=0){
    const n=Math.floor(t/s.tickMs);
    set('playhead',(scope==='score'?'参考谱面':'素材 '+s.take)+' · 第 '+n+' 格');
   }
   frame=requestAnimationFrame(tick);
  };
  if(quiet){
   const start=performance.now();part={scope,take:s.take,elapsed:()=>performance.now()-start};paint();
   frame=requestAnimationFrame(tick);return;
  }
  try{
   const native=await audio.start(s,done=>{
    if(k!==job)return;
    if(done&&scope==='take')attach(s,'audio');
    stop(done?'合成音频已完整呈现。':'合成音频中断，本轮未完成。');reflect();
   });
   if(k!==job)return;
   if(!native){stop('本地声音没有开始。');return;}
   part={scope,take:s.take,elapsed:native.elapsed};paint();status('正在实际呈现。');
   frame=requestAnimationFrame(tick);
  }catch{if(job===k)stop('本地合成不可用；可用明确的记录检查及静默时间轴。');}
 }
 $('back').addEventListener('click',()=>back?.());
 $('lock').addEventListener('click',lock);
 $('inspect').addEventListener('click',inspect);
 $('write-witness').addEventListener('click',witness);
 $('check').addEventListener('click',check);
 $('stop').addEventListener('click',()=>stop('已停止；本次不增加回执。'));
 $('reset').addEventListener('click',()=>load(study.id,++order%4));
 $('play-score').addEventListener('click',()=>void play('score'));
 $('play-take').addEventListener('click',()=>void play('take'));
 $('take').addEventListener('change',()=>selectTake($('take').value));
 $('axis').addEventListener('change',()=>selectAxis($('axis').value));
 for(const k of ['seam-tick','seam-relation','rest-start','rest-end','finding','moment'])$(k).addEventListener('change',reflect);
 $('visual-only').addEventListener('change',()=>stop('已切换呈现方式。'));
 for(const button of modes)button.addEventListener('click',()=>{if(button.dataset.eobStudy!==study.id)load(button.dataset.eobStudy,0);});
 canvas.addEventListener('click',e=>{
  if(!draft.locked||!shape||!e.isTrusted||e.button!==0)return;
  const r=canvas.getBoundingClientRect(),hit=hitEnsembleObservationBench(shape,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
  if(hit?.kind==='take')selectTake(hit.value);
  else if(hit?.kind==='axis')selectAxis(hit.value);
 });
 canvas.addEventListener('keydown',e=>{
  if(!draft.locked||e.repeat||e.ctrlKey||e.altKey||e.metaKey)return;
  const d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
  if(d){e.preventDefault();const ts=['A','B','C','D'];selectTake(ts[(ts.indexOf(take)+d+ts.length)%ts.length]);}
  else if(['ArrowUp','ArrowDown'].includes(e.key)){e.preventDefault();selectAxis(axis==='seam'?'rest':'seam');}
 });
 root.addEventListener('keydown',e=>{if(e.key==='Escape'&&part){e.preventDefault();stop('已停止。');}});
 document.addEventListener('visibilitychange',()=>{if(shown&&document.hidden)stop('页面不可见，已停止。');});
 forced.addEventListener?.('change',paint);reduced.addEventListener?.('change',paint);
 if(typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas.parentElement);
 else window.addEventListener('resize',paint);
 load();
 return {
  show(){shown=true;root.hidden=false;reflect();$('transport').focus();},
  hide(){shown=false;stop();root.hidden=true;},
  resetVisit(){order=0;load();$('visual-only').checked=false;},
 };
}
