import {getStudy,emptyDraft,update,grade,auditionPlan} from './vibraphone-damping-studio-model.js';
import {createVibraphoneDampingAudio} from './vibraphone-damping-studio-audio.js';
import {projectVibraphoneDamping,hitVibraphoneDamping,drawVibraphoneDamping} from './vibraphone-damping-studio-scene.js';

const $=id=>document.getElementById('vds-'+id),canvas=$('canvas'),audio=createVibraphoneDampingAudio();
const forced=matchMedia('(forced-colors: active)');
const drafts={guide:emptyDraft('guide'),transfer:emptyDraft('transfer')};
const effects={spot:'局部一条',pedal:'全局清音',idle:'当时无对象',blank:'空槽',invalid:'未完整'};
let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
let id='guide',study=getStudy(id),draft=drafts[id],slot=0,pending=null,unlocked=false,trace=false;
let fit=null,barPage=0,tickPage=0,focus=null,pointer=null,playing=null,version=0,rows=[],actions=[];
const say=(n,s)=>{if(n.textContent!==s)n.textContent=s;};
const put=(n,k,v)=>{const s=String(v??'');if(n.dataset[k]!==s)n.dataset[k]=s;};
const select=(list,val)=>list.find(x=>x.id===val);
const active=()=>pending??draft.actions[slot];
const isBlank=a=>a.type===null&&a.bar===null&&a.tick===null;
function draw(){
 if(!ctx||canvas.hidden||forced.matches)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const dpr=Math.min(2,Math.max(1,devicePixelRatio||1)),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 ctx.setTransform(bw/w,0,0,bh/h,0,0);
 fit=projectVibraphoneDamping(w,h,study,{barPage,tickPage});
 drawVibraphoneDamping(ctx,fit,study,draft,{pending:active(),focus,report:trace?grade(id,draft):null});
}
function useCanvas(){
 const available=Boolean(ctx&&!forced.matches);canvas.hidden=!available;$('fallback').hidden=available;$('stage-keys').hidden=!available;
 if(available)draw();
}
function clearResult(){
 const n=$('result');
 for(const k of ['pass','release','spot','pedal','technique','actions'])delete n.dataset[k];
 n.textContent='';$('feedback').replaceChildren();
}
function drawScore(){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 485 145');svg.setAttribute('aria-hidden','true');
 const el=(tag,attrs,word)=>{
  const e=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
  if(word!==undefined)e.textContent=word;svg.append(e);return e;
 };
 const x=t=>72+385*t/study.maxTick;
 for(let t=0;t<=study.maxTick;t++){
  const at=x(t);
  el('line',{x1:at,x2:at,y1:24,y2:131,stroke:'#91a0a2','stroke-width':t%2?.55:1});
  el('text',{x:at,y:20,'text-anchor':'middle',fill:'#e6d8c4','font-size':11},t);
 }
 for(const [i,n] of study.notes.entries()){
  const y=31+i*19,a=x(n.startTick),b=x(n.endTick);
  el('text',{x:10,y:y+11,fill:'#dbdfd3','font-size':11},n.part==='anchor'?'底音':'旋律');
  const mark=el('rect',{x:a,y,width:b-a,height:14,rx:3,fill:n.part==='anchor'?'#96c4cf':'#e5ca96'});
  put(mark,'midi',n.midi);put(mark,'start',n.startTick);put(mark,'targetEnd',n.endTick);
  el('text',{x:a+6,y:y+11,fill:'#26343e','font-size':10},n.pitch);
 }
 $('score').replaceChildren(svg);
}
function setup(){
 slot=0;pending=null;trace=false;focus=null;barPage=0;tickPage=0;
 $('action').replaceChildren(...Array.from({length:study.actionSlots},(_,i)=>new Option('第 '+(i+1)+' 槽',i)));
 $('tool').replaceChildren(new Option('未选',''),...study.actionTypes.map(a=>new Option(a.label,a.id)));
 $('bar').replaceChildren(new Option('未选',''),...study.bars.map(b=>new Option(b.pitch,b.id)));
 $('tick').replaceChildren(new Option('未选',''),...study.actionTicks.map(t=>new Option(t+' 刻 / '+(t*study.tickMs)+' ms',t)));
 rows=study.notes.map((n,i)=>{
  const row=document.createElement('li');put(row,'note',i);put(row,'noteId',n.id);put(row,'midi',n.midi);
  put(row,'start',n.startTick);put(row,'targetEnd',n.endTick);return row;
 });
 $('rows').replaceChildren(...rows);
 actions=Array.from({length:study.actionSlots},(_,i)=>{
  const row=document.createElement('li');put(row,'action',i);return row;
 });
 $('actions').replaceChildren(...actions);
 drawScore();
}
function description(a){
 if(!a.type)return '未选止音方式';
 const name=a.type==='spot'?'槌止 '+(select(study.bars,a.bar)?.pitch??'未选琴条'):'踏板整体清音';
 return name+(a.tick===null?'，未选刻。':'，'+a.tick+' 刻。');
}
function reflect(){
 const a=active();
 $('action').value=slot;$('tool').value=a.type??'';$('bar').value=a.bar??'';$('tick').value=a.tick??'';
 $('bar').disabled=a.type!=='spot';
 $('commit').disabled=!pending||!a.type||a.tick===null||(a.type==='spot'&&a.bar===null);
 $('remove').disabled=isBlank(draft.actions[slot]);
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));
 $('transfer').disabled=!unlocked;
 $('reference').disabled=$('mute').checked;$('play-draft').disabled=$('mute').checked;$('stop').disabled=playing===null;
 put($('audio'),'active',playing!==null);put($('audio'),'mode',playing);
 $('trace').setAttribute('aria-pressed',String(trace));say($('trace'),trace?'隐藏实际轨迹':'查看实际轨迹');
 const name='第 '+(slot+1)+' 槽 · '+description(a)+(pending?' 只是预选。':'');say($('selection'),name);say($('preview'),name);
 say($('brief'),study.title+' · 一刻 '+study.tickMs+' ms。底音保持到目标结束，旋律各按自己的结束刻。共有 '+study.actionSlots+' 个动作槽，不必写满。');
 const g=trace?grade(id,draft):null;
 for(const [i,n] of study.notes.entries()){
  const row=rows[i],a=g?.notes[i];if(trace){put(row,'actualEnd',a.actualEndTick);put(row,'releaseType',a.releaseType);}
  else{delete row.dataset.actualEnd;delete row.dataset.releaseType;}
  const heard=!trace?'':a.actualEndTick===null?'；没有写入的动作止住余音（试听有界）。':'；实际到 '+a.actualEndTick+' 刻（'+effects[a.releaseType]+'）。';
  say(row,n.pitch+' · '+(n.part==='anchor'?'底音':'旋律')+' · 谱面 '+n.startTick+'→'+n.endTick+' 刻'+heard);
 }
 for(const [i,row] of actions.entries()){
  const written=draft.actions[i],report=g?.actions[i];
  for(const key of ['type','bar','tick'])put(row,key,written[key]);
  if(trace){put(row,'effect',report.effect);put(row,'endedIds',report.endedIds.join(','));put(row,'endedBars',report.endedBars.join(','));}
  else{delete row.dataset.effect;delete row.dataset.endedIds;delete row.dataset.endedBars;}
  const witness=trace&&report.effect!=='blank'
   ?' 实际：'+(report.endedBars.length?report.endedBars.map(b=>select(study.bars,b).pitch).join('、'):effects[report.effect])+'。':'';
  say(row,(i+1)+' · '+(isBlank(written)?'空槽。':description(written))+witness);
 }
 if(trace){
  const tails=g.notes.filter(n=>n.actualEndTick===null).length;
  say($('trace-status'),tails?('仍有 '+tails+' 条余音没有被动作止住；试听最后的结束只是有限播放边界。'):
    '已显示每条琴音实际被哪类动作止住；这不是验收结果。');
 }else say($('trace-status'),'');
 draw();
}
function stop(message){
 version++;audio.stop();playing=null;if(message)say($('audio'),message);reflect();
}
function use(next){
 if(next===id)return;stop();id=next;study=getStudy(id);draft=drafts[id];
 setup();clearResult();reflect();say($('audio'),'换谱后未播放，两份草稿分别保留。');
}
function edit(change){
 pending={...active(),...change};if(pending.type!=='spot')pending.bar=null;
 reflect();
}
function setSlot(index){
 slot=index;pending=null;focus=null;reflect();
}
function pick(hit){
 if(hit.kind==='page'){
  if(hit.axis==='bars')barPage=Math.max(0,Math.min(fit.barPages-1,fit.barPage+hit.value));
  else tickPage=Math.max(0,Math.min(fit.tickPages-1,fit.tickPage+hit.value));
  focus=null;draw();return;
 }
 focus=hit;edit(hit.kind==='bar'?{type:'spot',bar:hit.value}:{tick:hit.value});
}
function commit(remove=false){
 if(!remove&&$('commit').disabled)return;
 if(remove&&isBlank(draft.actions[slot]))return;
 if(playing==='draft')stop('旧草稿播放已停止。写入后可主动试听新稿。');
 if(remove)draft=update(id,draft,{kind:'clear',index:slot});
 else{
  const before=pending;
  const step=(draft,kind,value)=>update(id,draft,{kind,index:slot,value});
  draft=step(step(step(draft,'type',before.type),'bar',before.bar),'tick',before.tick);
 }
 drafts[id]=draft;pending=null;trace=false;clearResult();reflect();
}
function focusDock(){
 const a=active(),next=!$('commit').disabled?$('commit'):!a.type?$('tool'):a.type==='spot'&&a.bar===null?$('bar'):$('tick');
 next.focus({preventScroll:true});$('controls').scrollIntoView({block:'nearest'});
}
function listen(mode){
 if($('mute').checked||document.hidden)return;
 stop();
 const plan=auditionPlan(id,mode,draft),token=version,caption=mode==='fixed'?'固定谱面':'实际草稿';
 if(mode==='draft'){trace=true;reflect();}
 playing=mode;say($('audio'),'准备试听：'+caption+'。');reflect();
 audio.play(plan,({completed})=>{
  if(token!==version)return;playing=null;reflect();
  say($('audio'),completed?'试听结束：'+caption+'。这不代表核对已完成。':'试听中断，未自动继续。');
 }).then(started=>{if(started&&token===version&&playing===mode)say($('audio'),'正在播放：'+caption+'。');})
 .catch(()=>{if(token===version){playing=null;reflect();say($('audio'),'声音不可用，仍可查看固定谱面和实际轨迹。');}});
}
function review(){
 const g=grade(id,draft),n=$('result');
 for(const [k,b] of Object.entries({pass:g.pass,release:g.releasePass,spot:g.spotPass,pedal:g.pedalPass,technique:g.techniquePass,actions:g.actionsPass}))put(n,k,b);
 if(g.pass&&id==='guide')unlocked=true;
 say(n,g.pass?'每条琴音都在目标时刻以适当方式止住。':g.complete?'动作已写，但响时或用法还不成立。':'还缺少完整的止音动作。');
 const lines=[
  g.releasePass?'每条琴音实际结束时刻都正确。':'有琴音结束早了、晚了或没有被止住。可打开实际轨迹检查。',
  g.spotPass?'换音处用单条止音结束旋律。':'至少一处旋律没有以单条止音正确结束。',
  g.pedalPass?'底音最后由同一次踏板清音结束。':'底音需要在合适时刻用同一次踏板清音一起结束。',
  g.actionsPass?'没有多余、空打或过晚的动作。':'检查是否有无效的单条动作、额外的清音、过晚动作或缺项。',
 ];
 $('feedback').replaceChildren(...lines.map(s=>{const li=document.createElement('li');li.textContent=s;return li;}));reflect();
}
$('action').addEventListener('change',e=>setSlot(Number(e.currentTarget.value)));
$('tool').addEventListener('change',e=>edit({type:e.currentTarget.value||null}));
$('bar').addEventListener('change',e=>{
 const bar=e.currentTarget.value===''?null:Number(e.currentTarget.value),index=study.bars.findIndex(x=>x.id===bar);
 if(fit&&index>=0)barPage=Math.floor(index/fit.cap);edit({bar});
});
$('tick').addEventListener('change',e=>{
 const t=e.currentTarget.value===''?null:Number(e.currentTarget.value),index=study.actionTicks.indexOf(t);
 if(fit&&index>=0)tickPage=Math.floor(index/fit.cap);edit({tick:t});
});
$('commit').addEventListener('click',()=>commit());$('remove').addEventListener('click',()=>commit(true));
$('check').addEventListener('click',review);$('guide').addEventListener('click',()=>use('guide'));$('transfer').addEventListener('click',()=>{if(unlocked)use('transfer');});
$('reference').addEventListener('click',()=>listen('fixed'));$('play-draft').addEventListener('click',()=>listen('draft'));
$('stop').addEventListener('click',()=>stop('已停止试听。不会自动再播放。'));
$('trace').addEventListener('click',()=>{trace=!trace;reflect();});
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已解除静音；需要主动试听。'));
$('reset').addEventListener('click',()=>{stop();draft=drafts[id]=emptyDraft(id);setup();clearResult();reflect();say($('audio'),'本题草稿已清空。');});
$('return-controls').addEventListener('click',e=>{e.preventDefault();focusDock();});
function under(e){
 if(!fit)return null;
 const r=canvas.getBoundingClientRect();
 return hitVibraphoneDamping(fit,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 const t=e.isPrimary&&e.button===0?under(e):null;
 pointer=t?{id:e.pointerId,t,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const a=pointer,t=under(e);pointer=null;
 if(a&&a.id===e.pointerId&&t?.kind===a.t.kind&&t.value===a.t.value&&t.axis===a.t.axis&&Math.hypot(e.clientX-a.x,e.clientY-a.y)<13)pick(t);
});
for(const ev of ['pointercancel','pointerleave','blur'])canvas.addEventListener(ev,()=>{pointer=null;});
canvas.addEventListener('keydown',e=>{
 if(!fit)return;
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
  e.preventDefault();const group=e.key==='ArrowDown'||e.key==='ArrowUp'?fit.barsHit:fit.ticksHit;
  const step=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1,i=group.findIndex(t=>t.kind===focus?.kind&&t.value===focus?.value);
  focus=group[i<0?(step>0?0:group.length-1):(i+step+group.length)%group.length];draw();
 }else if(e.key==='PageUp'||e.key==='PageDown'){
  e.preventDefault();pick({kind:'page',axis:e.shiftKey?'bars':'ticks',value:e.key==='PageUp'?-1:1});
 }else if(e.key==='Enter'){e.preventDefault();if(focus)pick(focus);focusDock();}
});
window.addEventListener('resize',draw,{passive:true});if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(canvas);
forced.addEventListener?.('change',useCanvas);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing!==null)stop('切到后台，试听停止。');});
window.addEventListener('pagehide',()=>stop());for(const l of document.querySelectorAll('.vds-nav a'))l.addEventListener('click',()=>stop());
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&playing!==null&&!e.defaultPrevented&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.isComposing)stop('已停止试听。');});
setup();useCanvas();reflect();
