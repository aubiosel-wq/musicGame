import {getStudy,emptyDraft,update,grade,auditionPlan} from './guitar-sustain-atelier-model.js';
import {fretToMidi} from './guitar-voicing-workshop-model.js';
import {createGuitarSustainAudio} from './guitar-sustain-atelier-audio.js';
import {projectGuitarSustain,hitGuitarSustain,drawGuitarSustain} from './guitar-sustain-atelier-scene.js';

const $=id=>document.getElementById('gsa-'+id),canvas=$('canvas'),audio=createGuitarSustainAudio();
const forced=matchMedia('(forced-colors: active)');
const saved={guide:emptyDraft('guide'),transfer:emptyDraft('transfer')};
const names={bass:'低音',melody:'旋律'};
const pitchName=m=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][m%12]+(Math.floor(m/12)-1);
let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
let id='guide',study=getStudy(id),draft=saved[id],part=0,tool='position',pendingPosition=null,pendingRelease=null;
let page=null,focus=null,fit=null,pointer=null,playing=null,version=0,unlocked=false,trace=false;
const rows=Array.from({length:4},(_,i)=>{const li=document.createElement('li');li.dataset.note=String(i);$('rows').append(li);return li;});
const say=(n,v)=>{if(n.textContent!==v)n.textContent=v;};
const put=(n,k,v)=>{const s=String(v??'');if(n.dataset[k]!==s)n.dataset[k]=s;};
const selected=()=>draft.notes[part];
const chosen=()=>pendingPosition??selected();
const release=()=>pendingRelease??selected().releaseTick;
const midiFor=row=>fretToMidi(row.string,row.fret);
const clearCheck=()=>{
 const n=$('result');for(const key of ['pass','pitch','intent','actual','position','span'])delete n.dataset[key];
 n.textContent='';$('feedback').replaceChildren();
};
function draw(){
 if(!ctx||canvas.hidden||forced.matches)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(w<=0||h<=0)return;
 const dpr=Math.min(2,Math.max(1,devicePixelRatio||1)),bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 ctx.setTransform(bw/w,0,0,bh/h,0,0);
 fit=projectGuitarSustain(w,h,study,{tool,page});
 drawGuitarSustain(ctx,fit,study,draft,{note:part,tool,pendingPosition:chosen(),pendingRelease:release(),focus,report:trace?grade(id,draft):null});
}
function useCanvas(){
 const available=Boolean(ctx&&!forced.matches);canvas.hidden=!available;$('fallback').hidden=available;$('stage-keys').hidden=!available;
 if(available)draw();
}
function writeScore(){
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
 svg.setAttribute('viewBox','0 0 500 112');svg.setAttribute('aria-hidden','true');
 const make=(tag,attrs,t)=>{
  const n=document.createElementNS(ns,tag);
  for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
  if(t!==undefined)n.textContent=t;svg.append(n);return n;
 };
 const x=t=>78+393*t/study.maxTick;
 for(let t=0;t<=study.maxTick;t++){
  const at=x(t);
  make('line',{x1:at,x2:at,y1:17,y2:96,stroke:'#779398','stroke-width':t%2?.5:1});
  make('text',{x:at,y:13,fill:'#d5e4d9','text-anchor':'middle','font-size':9},t);
 }
 const list=document.createElement('ul');
 for(const [i,n] of study.notes.entries()){
  const y=n.part==='bass'?67:33,at=x(n.startTick),end=x(n.endTick);
  const mark=make('rect',{x:at,y,width:end-at,height:21,rx:4,fill:['#d9bb90','#a8cfc8','#dac4eb','#b4cfab'][i]});
  put(mark,'midi',n.midi);put(mark,'start',n.startTick);put(mark,'end',n.endTick);
  make('text',{x:at+5,y:y+14,fill:'#273745','font-family':'system-ui','font-size':11},n.pitch);
  const li=document.createElement('li');put(li,'midi',n.midi);put(li,'start',n.startTick);put(li,'end',n.endTick);
  li.textContent='音位 '+(i+1)+' · '+names[n.part]+' '+n.pitch+' · '+n.startTick+'→'+n.endTick+' 刻';list.append(li);
 }
 make('text',{x:18,y:80,fill:'#d7e2d8','font-size':11},'低音');
 make('text',{x:18,y:46,fill:'#d7e2d8','font-size':11},'旋律');
 $('score').replaceChildren(svg,list);
}
function render(){
 const chosenPosition=chosen(),shownRelease=release(),current=selected();
 $('note').value=part;$('tool').value=tool;$('string').value=chosenPosition.string??'';$('fret').value=chosenPosition.fret??'';
 $('release').value=shownRelease??'';
 $('commit-position').disabled=!pendingPosition||chosenPosition.string===null||chosenPosition.fret===null;
 $('commit-release').disabled=pendingRelease===null;
 $('stop').disabled=playing===null;$('reference').disabled=$('mute').checked;$('play-draft').disabled=$('mute').checked;
 put($('audio'),'active',playing!==null);put($('audio'),'mode',playing);
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));$('transfer').disabled=!unlocked;
 $('trace').setAttribute('aria-pressed',String(trace));say($('trace'),trace?'隐藏实际轨迹':'查看实际轨迹');
 const cursor=study.notes[part],midi=midiFor(chosenPosition);
 const feedback='音位 '+(part+1)+'（'+cursor.pitch+'）：'+(midi===null?'未选整对弦品':chosenPosition.string+' 弦 / '+chosenPosition.fret+' 品 / '+pitchName(midi))+
  (pendingPosition?'〔弦品待写〕':'')+'；'+(shownRelease===null?'未选松弦':shownRelease+' 刻松弦')+(pendingRelease!==null?'〔时点待写〕':'')+'。';
 say($('selection'),feedback);say($('preview'),feedback);
 say($('brief'),study.title+' · 一刻 '+study.tickMs+' ms。弦位练习：'+study.window.minFret+'–'+study.window.maxFret+' 品，同时跨度至多 '+study.window.maxSpan+' 品（空弦不计）。');
 const report=trace?grade(id,draft):null;
 for(const [i,n] of draft.notes.entries()){
  const row=rows[i],target=study.notes[i],played=midiFor(n),actual=report?.notes[i],end=actual?.actualEndTick;
  put(row,'string',n.string);put(row,'fret',n.fret);put(row,'start',target.startTick);put(row,'release',n.releaseTick);put(row,'midi',played);
  if(trace){put(row,'actualEnd',end);put(row,'clipped',actual?.clipped??false);}
  else{delete row.dataset.actualEnd;delete row.dataset.clipped;}
  const spec=played===null?'未写弦品':(n.string+' 弦 / '+n.fret+' 品 / '+pitchName(played));
  const plan=n.releaseTick===null?'未写松弦':'计划到 '+n.releaseTick+' 刻';
  const heard=!trace?'':Number.isFinite(end)?'；实际到 '+end+' 刻'+(actual.clipped?'（同弦新起音截断）':''):'；没有可响的区间。';
  say(row,'音位 '+(i+1)+' · '+target.startTick+' 刻起音 · '+spec+'；'+plan+heard);
 }
 const clips=report?.notes.filter(n=>n.clipped).length??0;
 say($('trace-status'),trace?(clips?'出现 '+clips+' 处同弦截断。虚线表示写了却没有发声的余音。':'已显示草稿的实际响时；这里不判断是否符合固定谱面。'):'');
 draw();
}
function inputStudy(){
 part=0;tool='position';pendingPosition=null;pendingRelease=null;page=null;focus=null;trace=false;
 $('note').replaceChildren(...study.notes.map((n,i)=>new Option((i+1)+' · '+names[n.part]+' '+n.pitch,i)));
 $('string').replaceChildren(new Option('未选',''),...study.strings.map(n=>new Option(n.label,n.id)));
 $('fret').replaceChildren(new Option('未选',''),...Array.from({length:16},(_,i)=>new Option(i===0?'0 空弦':i+' 品',i)));
 $('release').replaceChildren(new Option('未选',''),...study.releaseTicks.map(t=>new Option(t+' 刻 / '+t*study.tickMs+' ms',t)));
 writeScore();
}
function stop(message){
 version++;audio.stop();playing=null;if(message)say($('audio'),message);render();
}
function changeStudy(next){
 if(next===id)return;
 stop();id=next;study=getStudy(id);draft=saved[id];inputStudy();clearCheck();render();
 say($('audio'),'换谱后未播放；两份草稿分别保留。');
}
function setTool(next){tool=next;page=null;focus=null;render();}
function selectNote(i){part=i;pendingPosition=null;pendingRelease=null;focus=null;render();}
function pick(t){
 if(t.kind==='page'){page=Math.max(0,Math.min(fit.pages-1,fit.page+t.value));focus=null;draw();return;}
 if(t.kind==='string'||t.kind==='fret'){
  const old=chosen();pendingPosition={string:t.kind==='string'?t.value:old.string,fret:t.kind==='fret'?t.value:old.fret};
 }else if(t.kind==='release')pendingRelease=t.value;
 focus=t;render();
}
function store(kind){
 if(kind==='position'&&(!pendingPosition||pendingPosition.string===null||pendingPosition.fret===null))return;
 if(kind==='release'&&pendingRelease===null)return;
 if(playing==='draft')stop('已停止旧草稿的试听。写入后可主动试听。');
 const edit=(draft,kind,value)=>update(id,draft,{kind,note:part,value});
 if(kind==='position'){
  draft=edit(edit(draft,'string',pendingPosition.string),'fret',pendingPosition.fret);
  pendingPosition=null;
 }else{
  draft=edit(draft,'release',pendingRelease);pendingRelease=null;
 }
 saved[id]=draft;trace=false;clearCheck();render();
}
function returnControls(){
 const button=tool==='release'?$('commit-release'):$('commit-position');
 const select=tool==='release'?$('release'):$('string');
 (button.disabled?select:button).focus({preventScroll:true});$('controls').scrollIntoView({block:'nearest'});
}
function listen(mode){
 if($('mute').checked||document.hidden)return;
 stop();
 const plan=auditionPlan(id,mode,draft),token=version;
 if(mode==='draft'){trace=true;render();}
 if(!plan.events.length){say($('audio'),'还没有可实际发声的完整区间。先写弦品和松弦。');return;}
 const title=mode==='fixed'?'固定两声部谱面':('实际草稿'+(plan.events.length<study.notes.length?'（只播放已写、确实可响的区间）':''));
 playing=mode;say($('audio'),'准备试听：'+title+'。');render();
 audio.play(plan,({completed})=>{
  if(token!==version)return;playing=null;render();
  say($('audio'),completed?'试听结束：'+title+'。还需单独核对计划与实际。':'试听中断，没有自动继续。');
 }).then(started=>{if(started&&token===version&&playing===mode)say($('audio'),'正在播放：'+title+'。');})
  .catch(()=>{if(token===version){playing=null;render();say($('audio'),'声音不可用，可独立查看实际轨迹与谱面。');}});
}
function review(){
 const g=grade(id,draft),r=$('result');
 for(const [key,value] of Object.entries({pass:g.pass,pitch:g.pitchPass,intent:g.intentPass,actual:g.actualPass,position:g.positionPass,span:g.spanPass}))put(r,key,value);
 if(g.pass&&id==='guide')unlocked=true;
 say(r,g.pass?'实音、计划和实际响时都符合固定谱面。':g.complete?'草稿有不符项目。':'先写完四个音位的弦品和松弦。');
 const lines=[
  g.pitchPass?'四个实际音高一致。':'至少一个音位的实音、八度不符，或未写弦品。',
  g.intentPass?'四次计划松弦都符合固定时值。':'至少一个计划松弦刻不符。即使实际被截断后时值恰好相同，这一项也须改正。',
  g.actualPass?'四个实际响时都符合固定谱面。':'实际响时有差异。请按需打开实际轨迹，区分同弦截断、原计划较短或没有可响区间。',
  g.positionPass&&g.spanPass?'符合本题把位与同时按品跨度。':'把位或同时按品跨度尚未满足本题。'
 ];
 $('feedback').replaceChildren(...lines.map(s=>{const li=document.createElement('li');li.textContent=s;return li;}));render();
}
$('note').addEventListener('change',e=>selectNote(Number(e.currentTarget.value)));$('tool').addEventListener('change',e=>setTool(e.currentTarget.value));
$('string').addEventListener('change',e=>{
 pendingPosition={string:e.currentTarget.value===''?null:Number(e.currentTarget.value),fret:chosen().fret};render();
});
$('fret').addEventListener('change',e=>{
 const v=e.currentTarget.value===''?null:Number(e.currentTarget.value);
 pendingPosition={string:chosen().string,fret:v};
 if(fit&&tool==='position'&&v!==null)page=Math.floor(v/fit.count);render();
});
$('release').addEventListener('change',e=>{
 pendingRelease=e.currentTarget.value===''?null:Number(e.currentTarget.value);
 if(fit&&tool==='release'&&pendingRelease!==null)page=Math.floor(study.releaseTicks.indexOf(pendingRelease)/fit.count);
 render();
});
$('commit-position').addEventListener('click',()=>store('position'));$('commit-release').addEventListener('click',()=>store('release'));
$('guide').addEventListener('click',()=>changeStudy('guide'));$('transfer').addEventListener('click',()=>{if(unlocked)changeStudy('transfer');});
$('reference').addEventListener('click',()=>listen('fixed'));$('play-draft').addEventListener('click',()=>listen('draft'));
$('stop').addEventListener('click',()=>stop('已停止试听。不会自动重新播放。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已解除静音，需主动试听。'));
$('trace').addEventListener('click',()=>{trace=!trace;render();});$('check').addEventListener('click',review);
$('reset').addEventListener('click',()=>{stop();draft=saved[id]=emptyDraft(id);inputStudy();clearCheck();render();say($('audio'),'本题草稿已清空。');});
$('return-controls').addEventListener('click',e=>{e.preventDefault();returnControls();});
function getHit(e){
 if(!fit)return null;
 const r=canvas.getBoundingClientRect();return hitGuitarSustain(fit,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 const t=e.isPrimary&&e.button===0?getHit(e):null;
 pointer=t?{id:e.pointerId,t,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const a=pointer,t=getHit(e);pointer=null;
 if(a&&a.id===e.pointerId&&t?.kind===a.t.kind&&t.value===a.t.value&&Math.hypot(e.clientX-a.x,e.clientY-a.y)<13)pick(t);
});
for(const event of ['pointercancel','pointerleave','blur'])canvas.addEventListener(event,()=>{pointer=null;});
canvas.addEventListener('keydown',e=>{
 if(!fit)return;
 if(e.key==='ArrowLeft'||e.key==='ArrowRight'||e.key==='ArrowUp'||e.key==='ArrowDown'){
  e.preventDefault();const group=e.key==='ArrowUp'||e.key==='ArrowDown'?fit.stringTargets:fit.choiceTargets;
  const next=e.key==='ArrowUp'||e.key==='ArrowLeft'?-1:1,i=group.findIndex(t=>t.kind===focus?.kind&&t.value===focus?.value);
  focus=group[i<0?(next>0?0:group.length-1):(i+next+group.length)%group.length];draw();
 }else if(e.key==='PageUp'||e.key==='PageDown'){e.preventDefault();pick({kind:'page',value:e.key==='PageUp'?-1:1});}
 else if(e.key==='Enter'){e.preventDefault();if(focus)pick(focus);returnControls();}
});
window.addEventListener('resize',draw,{passive:true});if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(canvas);
forced.addEventListener?.('change',useCanvas);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing!==null)stop('切到后台，试听停止。');});
window.addEventListener('pagehide',()=>stop());for(const l of document.querySelectorAll('.gsa-nav a'))l.addEventListener('click',()=>stop());
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&playing!==null&&!e.defaultPrevented&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.isComposing)stop('已停止试听。');});
inputStudy();useCanvas();render();
