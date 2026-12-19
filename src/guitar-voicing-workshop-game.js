import {getStudy,emptyDraft,update,grade,auditionPlan,fretToMidi} from './guitar-voicing-workshop-model.js';
import {createGuitarVoicingAudio} from './guitar-voicing-workshop-audio.js';
import {projectGuitarBoard,hitGuitarBoard,drawGuitarBoard} from './guitar-voicing-workshop-scene.js';

const $=id=>document.getElementById('gvw-'+id),canvas=$('canvas'),audio=createGuitarVoicingAudio();
const forced=matchMedia('(forced-colors: active)');
const draftByStudy={guide:emptyDraft('guide'),transfer:emptyDraft('transfer')};
const pitchName=m=>['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][m%12]+(Math.floor(m/12)-1);
const sides=['low','high'],nameSide={low:'A · 低把位',high:'B · 高把位'};
let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
let id='guide',study=getStudy(id),draft=draftByStudy[id],position='low',voice=0,pending=null,invPending=null;
let page=null,focus=null,fit=null,pointer=null,playing=null,version=0,unlocked=false;
const tabs=sides.map(side=>{
 const block=document.createElement('section'),title=document.createElement('h3'),list=document.createElement('ol');
 title.textContent=nameSide[side];block.append(title,list);$('rows').append(block);
 return Array.from({length:3},(_,i)=>{
  const item=document.createElement('li');item.dataset.position=side;item.dataset.voice=String(i);list.append(item);return item;
 });
});
const put=(n,k,v)=>{const s=String(v??'');if(n.dataset[k]!==s)n.dataset[k]=s;};
const say=(node,value)=>{if(node.textContent!==value)node.textContent=value;};
const known=()=>draft.voicings[position==='high'?1:0].notes[voice];
const picked=()=>pending??known();
const upperFret=()=>Math.max(...study.windows.map(w=>w.maxFret));
function score(){
 const root=$('score'),ns='http://www.w3.org/2000/svg';
 const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 460 110');svg.setAttribute('role','img');
 svg.setAttribute('aria-label','同一时刻起音：'+study.notes.map(n=>n.pitch).join('、')+'；每音 '+study.noteDurationMs+' 毫秒');
 const add=(name,attrs,content)=>{
  const e=document.createElementNS(ns,name);for(const [k,v] of Object.entries(attrs))e.setAttribute(k,v);
  if(content)e.textContent=content;svg.append(e);return e;
 };
 for(let i=0;i<5;i++)add('line',{x1:31,x2:433,y1:78-i*7,y2:78-i*7,stroke:'#7f6a65','stroke-width':.7});
 add('text',{x:36,y:70,'font-family':'serif','font-size':29,fill:'#483b48'},'𝄢');
 add('line',{x1:115,x2:115,y1:50,y2:78,stroke:'#836652','stroke-width':.8});
 add('line',{x1:422,x2:422,y1:50,y2:78,stroke:'#836652','stroke-width':.8});
 const staffStep=n=>'CDEFGAB'.indexOf(n.pitch[0])+Number(n.pitch.at(-1))*7-18;
 for(let j=10;j<=Math.max(...study.notes.map(staffStep));j+=2)
  add('line',{x1:139,x2:155,y1:78-j*3.5,y2:78-j*3.5,stroke:'#715a57','stroke-width':.8});
 for(const n of study.notes){
  const step=staffStep(n),y=78-step*3.5;
  const a=add('ellipse',{cx:147,cy:y,rx:5.2,ry:3.1,fill:'#614656',transform:'rotate(-13 147 '+y+')'});
  a.dataset.midi=n.midi;a.dataset.at=n.atMs;a.dataset.length=n.durationMs;
  if(n.pitch.includes('♭')||n.pitch.includes('♯'))add('text',{x:n.index%2?130:122,y:y+3,'font-size':11,fill:'#4f3943'},n.pitch.slice(1,-1));
 }

 add('text',{x:187,y:70,'font-size':13,fill:'#5a424a'},'三个实际音一起起音，时值相同');
 const list=document.createElement('ul');
 for(const n of study.notes){
  const li=document.createElement('li');put(li,'midi',n.midi);put(li,'at',n.atMs);put(li,'length',n.durationMs);
  li.textContent='音位 '+(n.index+1)+' · '+n.pitch+' · '+n.atMs+' ms 起音 / '+n.durationMs+' ms 持续';list.append(li);
 }
 root.replaceChildren(svg,list);
}
function draw(){
 if(!ctx||canvas.hidden||forced.matches)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const pixel=Math.max(1,Math.min(2,devicePixelRatio||1)),bw=Math.round(w*pixel),bh=Math.round(h*pixel);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 ctx.setTransform(bw/w,0,0,bh/h,0,0);
 const view={position,voice,page,pending,focus};fit=projectGuitarBoard(w,h,study,view);drawGuitarBoard(ctx,fit,study,draft,view);
}
function canvasAvailable(){
 const show=Boolean(ctx&&!forced.matches);canvas.hidden=!show;$('fallback').hidden=show;$('stage-keys').hidden=!show;
 if(show)draw();
}
function checkedReset(){
 const result=$('result');
 for(const key of ['pass','low','high','inversion'])delete result.dataset[key];
 result.textContent='';$('feedback').replaceChildren();
}
function noteSummary(value){
 if(value.string===null||value.fret===null)return '待预选一整对弦与品。';
 return '第 '+value.string+' 弦、第 '+value.fret+' 品 · 实音 '+pitchName(fretToMidi(value.string,value.fret));
}
function reflect(){
 const entry=known(),value=picked();
 $('position').value=position;$('voice').value=voice;
 $('string').value=value.string??'';$('fret').value=value.fret??'';
 $('inversion').value=invPending??draft.inversion??'';
 $('commit').disabled=!pending||value.string===null||value.fret===null;
 $('remove').disabled=entry.string===null&&entry.fret===null;
 $('commit-inversion').disabled=invPending===null;
 const mute=$('mute').checked;
 for(const control of ['reference','play-a','play-b'])$(control).disabled=mute;
 $('stop').disabled=playing===null;
 put($('audio'),'active',playing!==null);put($('audio'),'mode',playing);
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));$('transfer').disabled=!unlocked;
 const summary=nameSide[position]+'，音位 '+(voice+1)+'：'+noteSummary(value);
 say($('selection'),summary+(pending?'（未写入）':''));
 say($('preview'),summary+(pending?'；按写入才改变草稿。':''));
 const inversion=study.inversions.find(i=>i.id===draft.inversion);
 put($('inversion-written'),'value',draft.inversion);say($('inversion-written'),inversion?'已写：'+inversion.label+'。':'转位未写入。');
 for(let i=0;i<2;i++){
  for(const [j,row] of tabs[i].entries()){
   const n=draft.voicings[i].notes[j],midi=fretToMidi(n.string,n.fret);
   put(row,'string',n.string);put(row,'fret',n.fret);put(row,'midi',midi);
   say(row,'音位 '+(j+1)+' · '+(midi===null?'未写入':n.string+' 弦 / '+n.fret+' 品 / '+pitchName(midi)));
  }
 }
 const [a,b]=study.windows;
 say($('brief'),study.title+'。A 用 '+a.minFret+'–'+a.maxFret+' 品，B 用 '+b.minFret+'–'+b.maxFret+' 品。已用品位的最大跨度 '+a.maxSpan+' 品（空弦不计入跨度）。');
 draw();
}
function resetControls(){
 position='low';voice=0;pending=null;invPending=null;page=null;focus=null;
 $('voice').replaceChildren(...study.notes.map(n=>new Option('音位 '+(n.index+1)+' · '+n.pitch,n.index)));
 $('string').replaceChildren(new Option('未选',''),...study.strings.map(s=>new Option(s.label,s.id)));
 $('fret').replaceChildren(new Option('未选',''),...Array.from({length:upperFret()+1},(_,i)=>new Option(i===0?'0 空弦':i+' 品',i)));
 $('inversion').replaceChildren(new Option('未选',''),...study.inversions.map(v=>new Option(v.label,v.id)));
 score();
}
function stop(message){
 version++;audio.stop();playing=null;
 if(message)say($('audio'),message);
 reflect();
}
function use(next){
 if(next===id)return;
 stop();
 id=next;study=getStudy(next);draft=draftByStudy[next];
 resetControls();checkedReset();reflect();say($('audio'),'换题后未播放。两份草稿分别保留。');
}
function preselect(s,f,reveal=false){
 pending={string:s,fret:f};
 if(reveal&&Number.isInteger(f)&&fit)page=Math.floor(f/fit.count);
 focus=Number.isInteger(s)&&Number.isInteger(f)?{string:s,fret:f}:null;
 reflect();
}
function setPosition(value){
 position=value;pending=null;focus=null;page=null;reflect();
}
function setVoice(value){
 voice=value;pending=null;focus=null;reflect();
}
function commit(clear=false){
 if(!clear&&(!pending||pending.string===null||pending.fret===null))return;
 if(playing===position)stop('已停止旧版配位的试听；可以主动听新草稿。');
 const own=(kind,value)=>({kind,window:position,note:voice,value});
 const next=clear?{string:null,fret:null}:pending;
 draftByStudy[id]=draft=update(id,update(id,draft,own('string',next.string)),own('fret',next.fret));
 pending=null;focus=null;checkedReset();reflect();
}
function navigate(delta){
 if(!fit)return;
 page=Math.max(0,Math.min(fit.pages-1,fit.page+delta));focus=null;draw();
}
function returnControls(){
 const to=$('commit').disabled?$('string'):$('commit');to.focus({preventScroll:true});$('controls').scrollIntoView({block:'nearest'});
}
function play(mode){
 if($('mute').checked||document.hidden)return;
 stop();
 const plan=auditionPlan(id,mode,draft),own=version;
 if(plan.conflicts.length){
  say($('audio'),nameSide[mode]+'有同弦同时发音冲突（第 '+plan.conflicts.join('、')+' 弦）。这份配位不播放。');return;
 }
 if(!plan.events.length){say($('audio'),'尚无写入音符。试听不会补上遗漏的音。');return;}
 const name=mode==='fixed'?'固定谱面对照':nameSide[mode]+(plan.events.length<study.notes.length?'（只播放已写音，尚未配齐）':'');
 playing=mode;say($('audio'),'准备试听：'+name+'。');reflect();
 audio.play(plan,({completed})=>{
  if(own!==version)return;playing=null;
  say($('audio'),completed?'试听结束：'+name+'。试听不等于验收。':'试听中断，未自动继续。');reflect();
 }).then(started=>{if(started&&own===version&&playing===mode)say($('audio'),'正在播放：'+name+'。');}).catch(()=>{
  if(own!==version)return;playing=null;say($('audio'),'声音不可用，仍可根据谱面和弦品核对。');reflect();
 });
}
function review(){
 const g=grade(id,draft),result=$('result');
 for(const [key,value] of Object.entries({pass:g.pass,low:g.voicings[0].pass,high:g.voicings[1].pass,inversion:g.inversionPass}))put(result,key,value);
 if(g.pass&&id==='guide')unlocked=true;
 say(result,g.pass?'两种配位都符合固定谱面，转位正确。':g.complete?'核对出不符项。':'仍有音位或转位没有写入。');
 const lines=g.voicings.map(w=>{
  const lead=nameSide[w.window]+'：';
  if(!w.complete)return lead+'先写齐三处弦与品。';
  if(!w.noDoubleString)return lead+'第 '+w.conflicts.join('、')+' 弦在同一时刻被写了两次。将其中一音移到别的弦。';
  if(!w.pitchPass)return lead+'实音或八度不一致。核对音位 '+w.notes.filter(n=>!n.pitchMatch).map(n=>n.index+1).join('、')+'。';
  if(!w.windowPass)return lead+'有品位超出本题允许的把位。';
  if(!w.spanPass)return lead+'已按的品位跨度超出本题限制（空弦不计）。';
  return lead+'实音、弦号与把位限制均通过。';
 });
 lines.push(g.inversionPass?'所写转位与固定谱面的最低实音相符；两份配位仍各自核对。':draft.inversion===null?'还没有明确写入转位。':'比较固定谱面的最低实音与和弦根音；转位不按手放在哪个把位决定。');
 $('feedback').replaceChildren(...lines.map(s=>{const li=document.createElement('li');li.textContent=s;return li;}));reflect();
}
$('position').addEventListener('change',e=>setPosition(e.currentTarget.value));
$('voice').addEventListener('change',e=>setVoice(Number(e.currentTarget.value)));
$('string').addEventListener('change',e=>preselect(e.currentTarget.value===''?null:Number(e.currentTarget.value),picked().fret));
$('fret').addEventListener('change',e=>preselect(picked().string,e.currentTarget.value===''?null:Number(e.currentTarget.value),true));
$('commit').addEventListener('click',()=>commit());$('remove').addEventListener('click',()=>commit(true));
$('inversion').addEventListener('change',e=>{invPending=e.currentTarget.value||null;reflect();});
$('commit-inversion').addEventListener('click',()=>{
 if(invPending===null)return;draft=draftByStudy[id]=update(id,draft,{kind:'inversion',value:invPending});
 invPending=null;checkedReset();reflect();
});
$('check').addEventListener('click',review);
$('guide').addEventListener('click',()=>use('guide'));$('transfer').addEventListener('click',()=>{if(unlocked)use('transfer');});
$('reference').addEventListener('click',()=>play('fixed'));$('play-a').addEventListener('click',()=>play('low'));$('play-b').addEventListener('click',()=>play('high'));
$('stop').addEventListener('click',()=>stop('已停止试听。不会自动重新播放。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已解除静音，需主动试听。'));
$('reset').addEventListener('click',()=>{
 stop();draft=draftByStudy[id]=emptyDraft(id);resetControls();checkedReset();reflect();say($('audio'),'本题草稿已清空。');
});
$('return-controls').addEventListener('click',e=>{e.preventDefault();returnControls();});
function atPointer(e){
 if(!fit)return null;
 const r=canvas.getBoundingClientRect();return hitGuitarBoard(fit,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 const t=e.isPrimary&&e.button===0?atPointer(e):null;
 pointer=t?{key:e.pointerId,t,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const a=pointer,t=atPointer(e);pointer=null;
 if(!a||a.key!==e.pointerId||!t||t.kind!==a.t.kind||Math.hypot(e.clientX-a.x,e.clientY-a.y)>=14)return;
 if(t.kind==='page'&&t.value===a.t.value)navigate(t.value);
 else if(t.kind==='cell'&&t.string===a.t.string&&t.fret===a.t.fret)preselect(t.string,t.fret);
});
for(const k of ['pointercancel','pointerleave','blur'])canvas.addEventListener(k,()=>{pointer=null;});
canvas.addEventListener('keydown',e=>{
 if(!fit)return;
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
  e.preventDefault();
  const t=fit.cells.find(n=>n.string===focus?.string&&n.fret===focus?.fret);
  let row=t?.row??0,col=t?.col??0;
  if(t){
   if(e.key==='ArrowLeft')col=Math.max(0,col-1);
   if(e.key==='ArrowRight')col=Math.min(fit.frets.length-1,col+1);
   if(e.key==='ArrowUp')row=Math.max(0,row-1);
   if(e.key==='ArrowDown')row=Math.min(study.strings.length-1,row+1);
  }
  focus={string:study.strings[row].id,fret:fit.frets[col]};draw();
 }else if(e.key==='PageUp'||e.key==='PageDown'){e.preventDefault();navigate(e.key==='PageUp'?-1:1);}
 else if(e.key==='Enter'){
  e.preventDefault();if(focus)preselect(focus.string,focus.fret);returnControls();
 }
});
window.addEventListener('resize',draw,{passive:true});if(globalThis.ResizeObserver)new ResizeObserver(draw).observe(canvas);
forced.addEventListener?.('change',canvasAvailable);
document.addEventListener('visibilitychange',()=>{if(document.hidden&&playing!==null)stop('切到后台，试听停止。');});
window.addEventListener('pagehide',()=>stop());
for(const l of document.querySelectorAll('.gvw-nav a'))l.addEventListener('click',()=>stop());
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&playing!==null&&!e.defaultPrevented&&!e.ctrlKey&&!e.altKey&&!e.metaKey&&!e.isComposing)stop('已停止试听。');});
resetControls();canvasAvailable();reflect();
