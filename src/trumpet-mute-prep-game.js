import {getStudy,emptyDraft,update,grade,auditionPlan} from './trumpet-mute-prep-model.js';
import {createTrumpetMutePrepTransport} from './trumpet-mute-prep-audio.js';
import {projectTrumpetMuteBench,hitTrumpetMuteBench,drawTrumpetMuteBench} from './trumpet-mute-bench-scene.js';

const q=id=>document.getElementById('tmb-'+id);
const text=(id,v)=>{const n=q(id);if(n&&n.textContent!==v)n.textContent=v;};
const option=(id,title)=>new Option(title,String(id??''));
const string=v=>String(v??'');
const names={open:'开口（无弱音器）',straight:'直式弱音器',cup:'杯式弱音器'};
const scopes={
 mix:'本稿小号与固定同伴',trumpet:'本稿小号独听',target:'只听本稿入奏音',ensemble:'只听固定同伴',
 'sample-open':'单音图例：开口','sample-straight':'单音图例：直式','sample-cup':'单音图例：杯式',
 'sample-quiet-open':'单音图例：开口减低音量（非弱音器）',
};
const access={mute:'mute',removeTick:'remove-tick',insertTick:'insert-tick',cue:'cue'};
const buttons={mute:'write-mute',removeTick:'write-remove',insertTick:'write-insert',cue:'write-cue'};
const nativeLabels={mute:'音色设置',removeTick:'取下时点',insertTick:'装入时点',cue:'同伴提示来源'};

export function createTrumpetMuteBench(onLeave){
 const root=q('root'),canvas=q('canvas');
 if(!root||!canvas)throw Error('Mute bench is unavailable');
 const sound=createTrumpetMutePrepTransport(()=>stop('声音已中断；本次没有完整播放回执。'));
 const forced=matchMedia('(forced-colors: active)'), reduced=matchMedia('(prefers-reduced-motion: reduce)');
 const studies=[...root.querySelectorAll('[data-tmb-study]')],views=[...root.querySelectorAll('[data-tmb-view]')];
 let active=false,quiet=false,study,draft,viewpoint='bench',committedPlan,playingPlan,play,ctx,projection;
 let epoch=0,raf=0,owned=null,heard=new Set();

 function lines(id,values){
  const n=q(id);if(!n)return;
  const tag=n.matches('ul,ol')?'li':'p';
  n.replaceChildren(...values.map(v=>Object.assign(document.createElement(tag),{textContent:v})));
 }
 function paint(){
  projection=null;
  if(!active)return;
  const hasFocus=document.activeElement===canvas;
  if(!forced.matches){
   canvas.hidden=false;
   try{ctx??=canvas.getContext('2d');}catch{ctx=null;}
   if(ctx){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const motion=playingPlan?.scope==='mix'||playingPlan?.scope==='trumpet';
    const state={viewpoint,selectedMute:q('mute').value||null,
     plan:playingPlan?.scope.startsWith('sample-')?null:committedPlan,
     play:motion?play:null,reducedMotion:reduced.matches};
    const candidate=projectTrumpetMuteBench(w,h,study,state);
    if(candidate?.available){
     const d=Math.min(devicePixelRatio||1,2),x=Math.round(w*d),y=Math.round(h*d);
     if(canvas.width!==x)canvas.width=x;
     if(canvas.height!==y)canvas.height=y;
     ctx.setTransform(x/w,0,0,y/h,0,0);projection=candidate;
     drawTrumpetMuteBench(ctx,candidate,study,state);
     q('fallback').hidden=true;q('stage-keys').hidden=false;return;
    }
   }
  }
  canvas.hidden=true;q('fallback').hidden=false;q('stage-keys').hidden=true;
  if(hasFocus)q('mute').focus({preventScroll:true});
 }
 function stop(message=''){
  ++epoch;sound.stop();if(raf)cancelAnimationFrame(raf);
  raf=0;owned=play=playingPlan=null;
  q('stop').disabled=true;text('clock','未播放。');
  if(message)text('status',message);
  paint();
 }
 function selected(type){
  const v=q(access[type]).value;
  if(!v)return null;
  return type==='removeTick'||type==='insertTick'?Number(v):v;
 }
 function enable(){
  for(const k of Object.keys(access))q(buttons[k]).disabled=selected(k)===draft[k];
  q('play').disabled=quiet;
  q('visual-only').setAttribute('aria-pressed',String(quiet));
 }
 function resetResult(){
  const n=q('result');n.hidden=true;delete n.dataset.pass;n.replaceChildren();
 }
 function refresh(){
  for(const k of Object.keys(access))q(access[k]).value=string(draft[k]);
  for(const b of studies)b.setAttribute('aria-pressed',String(b.dataset.tmbStudy===study.id));
  for(const b of views)b.setAttribute('aria-pressed',String(b.dataset.tmbView===viewpoint));
  committedPlan=auditionPlan(study.id,draft,'mix');
  const state=names[draft.mute]??'未写';
  const c=study.cues.find(x=>x.id===draft.cue)?.label??'未写';
  const when=x=>x==null?'未写':'第 '+x+' 格';
  const logged=(committedPlan?.actions??[]).map(a=>{
   return (a.id==='remove'?'取下':'装入')+'：'+when(a.atTick)+'开始，'+when(a.endTick)+'结束；'+(a.applied?'已完整执行':'没有完整执行')+'。';
  });
  const shows=[state+'；提示来源 '+c+'。',...logged];
  if(!logged.length)shows.push('取下及装入当前没有已写时点。');
  lines('draft',shows);
  text('proof',(quiet?'本轮选用无声路线。':'可播放提交前的草稿。')+
   ' 完整播放回执：'+(heard.size?[...heard].map(x=>scopes[x]).join('、'):'暂无')+'。回执不测真实听感或设备。');
  enable();paint();
 }
 function load(id){
  const s=getStudy(id);if(!s)return;
  stop();study=s;draft=emptyDraft(id);heard=new Set();viewpoint='bench';resetResult();
  q('mute').replaceChildren(option(null,'音色未写'),...Object.keys(names).map(key=>option(key,names[key])));
  const ticks=study.tickOptions;
  for(const field of ['remove-tick','insert-tick'])
   q(field).replaceChildren(option(null,'时点未写'),...ticks.map(x=>option(x,'第 '+x+' 格')));
  q('cue').replaceChildren(option(null,'提示未写'),...study.cues.map(c=>option(c.id,c.label)));
  const scoreGroup=Object.assign(document.createElement('optgroup'),{label:'本案时序和声部'});
  const samples=Object.assign(document.createElement('optgroup'),{label:'独立音色例 · 同一基频'});
  for(const [k,label] of Object.entries(scopes))(k.startsWith('sample-')?samples:scoreGroup).append(option(k,label));
  q('scope').replaceChildren(scoreGroup,samples);
  text('brief',study.title+' · 每格 '+study.tickMs+' 毫秒。初始 '+names[study.initialMute]+'，下次需要 '+names[study.targetMute]+'。');
  const scores=study.notes.map((n,i)=>'第 '+(i+1)+' 次吹奏：实音 '+n.concertName+'，写音 '+n.writtenName+'；第 '+n.atTick+' 格起至第 '+n.endTick+' 格起点。');
  lines('score',[
   ...scores,
   ...study.cues.map(c=>c.label+'在第 '+c.tick+' 格提示。'),
   '排练约定：'+study.readyCue.label+'在第 '+study.readyCue.tick+' 格的提示到来时已准备，包括同格刚完成；下次谱面时点不等待换件。',
  ]);
  lines('rule',[
   '方案需为取下留 '+study.operations.removeTicks+' 格、为装入留 '+study.operations.insertTicks+' 格，都是本题模型约定。',
   '只能在两次吹奏之间做完整动作。动作跨到原谱新音之后时不生效，不能移动入奏或在吹奏中补换。',
   '示例是数字音色调色，不是实物频谱，开口降音量也不等于换弱音器。',
  ]);
  refresh();text('status','可以按写定的计时单操作，或明确选择试听。');
 }
 function write(type){
  const v=selected(type),next=update(study.id,draft,{type,value:v});
  if(!next||next===draft)return;
  stop();draft=next;heard=new Set();resetResult();refresh();
  text('status','已写入'+nativeLabels[type]+'。原谱与同伴时钟没有改变。');
 }
 async function start(){
  if(!active||quiet||document.hidden)return;
  const scope=q('scope').value;
  const waitSample=scope.startsWith('sample-');
  if(!Object.hasOwn(scopes,scope))return;
  const plan=auditionPlan(study.id,draft,scope);
  if(!plan?.events?.length){text('status','暂无可播放的计划。');return;}
  stop();const token=epoch;
  playingPlan=plan;q('stop').disabled=false;text('clock','等候声音。');paint();
  try{
   const run=await sound.start(plan);
   if(token!==epoch)return;
   if(!active||document.hidden||!run){stop();return;}
   owned=run;text('status','试听：'+scopes[scope]+'。'+(waitSample?'示例保留原入奏位置，前段安静。':''));
   const frame=()=>{
    if(token!==epoch||owned!==run)return;
    if(!active||document.hidden){stop();return;}
    const elapsedMs=run.elapsedMs();
    if(elapsedMs==null){stop('声音中断。');return;}
    if(elapsedMs>=plan.durationMs){heard.add(scope);stop('完整播放已结束。');refresh();return;}
    text('clock',elapsedMs<0?'等候声音。':waitSample&&elapsedMs<plan.events[0].atMs?'等候示例音。':'播放中。');
    play=elapsedMs<0?null:{elapsedMs};
    if(play&&!reduced.matches&&(scope==='mix'||scope==='trumpet'))paint();
    raf=requestAnimationFrame(frame);
   };
   raf=requestAnimationFrame(frame);
  }catch{
   if(token===epoch)stop('声音不可用；仍可按谱检查，但不会记为听辨。');
  }
 }
 function check(){
  stop();
  const s=grade(study.id,draft),n=q('result');
  if(!s)return;
  const items=s.complete?[
   s.passed?'本稿满足这次原创排练约定。':'本稿仍有与排练约定不符的条件。',
   '写定音色：'+(s.identity?'正确。':'所选音色与指令不同。'),
   '动作：'+(s.ordered?'顺序可行。':'顺序重叠或不符合。')+' '+(s.rest?'完整放入休止。':'至少一个动作未能在休止中完成。'),
   '准备与提示：'+(s.readyByCue?'提示到来时已准备好。':'到指定提示时尚未准备好。')+' '+(s.cue?'提示来源正确。':'所记的提示来源不符。'),
   '原定入奏点：'+(s.atEntry?'实际音色符合原谱。':'实际音色不符合原谱；入奏时间没移动。'),
   '以上检查是软件练习，不是实体弱音器操作或真实听辨成绩。',
  ]:['先明确写入音色、取下和装入时点，以及约定提示来源。'];
  lines('result',items);n.dataset.pass=String(s.passed);n.hidden=false;n.focus();
 }

 for(const type of Object.keys(access)){
  q(access[type]).addEventListener('change',()=>{enable();paint();});
  q(buttons[type]).addEventListener('click',()=>write(type));
 }
 for(const b of studies)b.addEventListener('click',()=>{if(b.dataset.tmbStudy!==study.id)load(b.dataset.tmbStudy);});
 for(const b of views)b.addEventListener('click',()=>{
  viewpoint=b.dataset.tmbView;
  for(const item of views)item.setAttribute('aria-pressed',String(item===b));
  paint();text('status','仅换观察角度，没有写入或播放。');
 });
 q('scope').addEventListener('change',()=>stop('只更换试听对象，尚未播放。'));
 q('play').addEventListener('click',start);
 q('stop').addEventListener('click',()=>stop('已停止；未完成播放不会新增回执。'));
 q('visual-only').addEventListener('click',()=>{
  stop();quiet=!quiet;refresh();text('status',quiet?'无声编辑不生成播放回执。':'可主动试听，未自动播放。');
 });
 q('check').addEventListener('click',check);
 q('reset').addEventListener('click',()=>load(study.id));
 q('back').addEventListener('click',()=>onLeave(true));
 canvas.addEventListener('click',event=>{
  if(!projection||!event.isTrusted||event.button!==0)return;
  const r=canvas.getBoundingClientRect();
  const t=hitTrumpetMuteBench(projection,event.clientX-r.left-canvas.clientLeft,event.clientY-r.top-canvas.clientTop);
  if(t?.kind==='mute'){q('mute').value=t.value;enable();paint();text('status','仅预选工具；还没有写入。');}
  if(t?.kind==='stand')q('score').focus();
 });
 canvas.addEventListener('keydown',event=>{
  if(event.altKey||event.ctrlKey||event.metaKey||event.repeat)return;
  if(event.key==='ArrowLeft'||event.key==='ArrowRight'){
   event.preventDefault();viewpoint=event.key==='ArrowLeft'?'bench':'side';
   for(const item of views)item.setAttribute('aria-pressed',String(item.dataset.tmbView===viewpoint));
   paint();
  }
 });
 document.addEventListener('visibilitychange',()=>{if(active&&document.hidden)stop('切离页面后已停止。');});
 window.addEventListener('pagehide',()=>{if(active)stop();});
 window.addEventListener('pageshow',e=>{if(e.persisted&&active)onLeave(false);});
 forced.addEventListener?.('change',paint);reduced.addEventListener?.('change',paint);
 if(typeof ResizeObserver==='function') new ResizeObserver(paint).observe(canvas.parentElement);
 else window.addEventListener('resize',paint);
 return {
  enter(){
   if(active)return;
   active=true;quiet=false;root.hidden=false;load('guide');q('title').focus();
  },
  leave(){
   if(!active)return;
   stop();active=false;root.hidden=true;
   draft=committedPlan=playingPlan=projection=null;
   heard.clear();resetResult();
  },
 };
}
