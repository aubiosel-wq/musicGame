import {getStudy,emptyDraft,update,grade,auditionPlan} from './koto-release-studio-model.js';
import {createKotoReleaseAudio} from './koto-release-studio-audio.js';
import {KOTO_RELEASE_BANK_SIZE,projectKotoRelease,hitKotoRelease,drawKotoRelease} from './koto-release-studio-scene.js';

const $=id=>document.getElementById('krs-'+id),canvas=$('canvas'),audio=createKotoReleaseAudio();
const forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const captions={a:'A · 拨前已松回',b:'B · 拨后松回',fixed:'固定抬高基准'};
const prep=id=>({draft:emptyDraft(id),rev:{a:0,b:0},heard:{a:null,b:null}});
const cases={guide:prep('guide'),transfer:prep('transfer')};
const fields=[['string','string'],['start','startTick'],['reach','reachTick'],['damp','muteTick']];
const kinds=[['string','string'],['start','startTick'],['reach','reachTick'],['mute','muteTick']];
const railFields={start:'startTick',reach:'reachTick',damp:'muteTick'};
let id='guide',study=getStudy(id),take='a',rail='start',stringBank=1,timeBank=0,pending={},fit=null,pointer=null,unlocked=false;
let playback=null,version=0,raf=0,visual=null,proof=null;
let paintCards={};
let ctx;try{ctx=canvas.getContext('2d',{alpha:false});}catch{}
const state=()=>cases[id],draft=()=>state().draft,written=()=>draft().takes.find(t=>t.id===take);
const put=(node,k,v)=>{const s=String(v??'');if(node.dataset[k]!==s)node.dataset[k]=s;};
const say=(node,v)=>{if(node.textContent!==v)node.textContent=v;};
const railSlots=()=>rail==='damp'?study.muteSlots:study.releaseSlots;
const heard=t=>state().heard[t]===state().rev[t];
const bankFor=(list,value)=>Math.max(0,Math.floor(Math.max(0,list.indexOf(value))/KOTO_RELEASE_BANK_SIZE));
const byString=n=>study.strings.find(s=>s.id===n);
const tick=t=>t===null?'未写':'t'+t+' · '+t*study.tickMs+' ms';
const entry=(label,value)=>new Option(label,value??'');
const number=current=>current===''?null:Number(current);
function same(a,b){return fields.every(([,f])=>a[f]===b[f]);}
function hasEdits(row){return fields.some(([,f])=>row[f]!==null);}
function clearResult(){
 $('result').textContent='';
 for(const k of ['pass','a','b','reason'])delete $('result').dataset[k];
 $('feedback').replaceChildren();
}
function draw(){
 if(!ctx||canvas.hidden||forced.matches)return;
 const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
 const ratio=Math.min(2,Math.max(1,devicePixelRatio||1)),bw=Math.round(w*ratio),bh=Math.round(h*ratio);
 if(canvas.width!==bw)canvas.width=bw;if(canvas.height!==bh)canvas.height=bh;
 ctx.setTransform(bw/w,0,0,bh/h,0,0);
 const clock=playback?.clock?.now(),playMs=!reduced.matches&&Number.isFinite(clock)&&clock>=0?clock:null;
 const view={study,stringBank,timeBank,rail,selectedString:pending.string,selectedTick:pending[railFields[rail]],playMs,
  mode:playback?.mode??take,plan:playback?.plan??visual};
 fit=projectKotoRelease(w,h,view);drawKotoRelease(ctx,fit,view);
}
function stopFrames(){if(raf)cancelAnimationFrame(raf);raf=0;}
function animate(run){
 if(playback!==run)return;
 raf=0;draw();
 if(playback===run&&!document.hidden&&!reduced.matches&&!canvas.hidden)raf=requestAnimationFrame(()=>animate(run));
}
function useCanvas(){
 const active=Boolean(ctx&&!forced.matches);
 canvas.hidden=!active;$('fallback').hidden=active;$('stage-keys').hidden=!active;
 $('string-bank').disabled=!active;$('rail').disabled=!active;$('time-bank').disabled=!active;
 pointer=null;stopFrames();
 if(active){draw();if(playback?.clock&&!reduced.matches&&!document.hidden)animate(playback);}
}
function setTimeOptions(){
 const slots=railSlots(),n=Math.ceil(slots.length/KOTO_RELEASE_BANK_SIZE);timeBank=Math.max(0,Math.min(n-1,timeBank));
 $('time-bank').replaceChildren(...Array.from({length:n},(_,i)=>{
  const first=slots[i*KOTO_RELEASE_BANK_SIZE],last=slots[Math.min(slots.length-1,(i+1)*KOTO_RELEASE_BANK_SIZE-1)];
  return entry('t'+first+'–t'+last,i);
 }));
}
function textRow(label,y,events,s,add){
 add('text',{x:10,y:y+4,fill:'#e7e3d7','font-size':10},label);
 for(const ev of events){
  const z=ev.knots.map(k=>[37+298*k.atMs/s.durationMs,y-k.cents*.128]);
  const d=z.map(([x,y],i)=>(i?'L ':'M ')+x+' '+y).join(' ');
  add('path',{d,fill:'none',stroke:ev.voice==='main'?'#a4ead8':'#d4bfdd','stroke-width':2.6});
  const dot=add('circle',{cx:z[0][0],cy:z[0][1],r:3.1,fill:ev.voice==='main'?'#ffd4a4':'#d4bfdd'});
  for(const [key,value] of Object.entries({event:ev.id,string:ev.string,atMs:ev.atMs,durationMs:ev.durationMs}))put(dot,key,value);
 }
}
function summary(plan){
 const main=plan.events.filter(e=>e.voice==='main'),start=main[0].knots[0],end=main.at(-1).knots.at(-1);
 const actualEnd=main.at(-1).atMs+main.at(-1).durationMs,fullEnd=study.plucked.atMs+study.plucked.durationMs;
 return {count:main.length,start:start.cents,end:end.cents,approxStart:Math.round(start.hz),approxEnd:Math.round(end.hz),
  damped:actualEnd<fullEnd,actualEnd,fullEnd,cutMs:fullEnd-actualEnd};
}
function showTrajectories(){
 const ns='http://www.w3.org/2000/svg';
 for(const which of ['a','b']){
  const panel=paintCards[which],row=draft().takes.find(t=>t.id===which),plan=auditionPlan(id,which,draft()),d=summary(plan);
  if(panel.row===row)continue;panel.row=row;
  for(const [key,value] of Object.entries({startCents:d.start,endCents:d.end,mainAttacks:d.count,actualEndMs:d.actualEnd,fullEndMs:d.fullEnd,damped:d.damped,string:row.string,startTick:row.startTick,reachTick:row.reachTick,muteTick:row.muteTick}))put(panel.wrap,key,value);
  const svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 345 85');svg.setAttribute('aria-hidden','true');
  const add=(tag,attrs,t)=>{
   const element=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))element.setAttribute(k,v);if(t!==undefined)element.textContent=t;svg.append(element);return element;
  };
  const x=t=>37+298*t/study.durationMs;
  add('line',{x1:x(study.plucked.atMs),x2:x(study.plucked.atMs),y1:12,y2:72,stroke:'#cba37d','stroke-dasharray':'3 3'});
  if(d.damped){
   add('line',{x1:x(d.actualEnd),x2:x(d.fullEnd),y1:49,y2:49,stroke:'#e9b981','stroke-width':2,'stroke-dasharray':'4 3'});
   add('line',{x1:x(d.actualEnd),x2:x(d.actualEnd),y1:37,y2:57,stroke:'#f0bd88','stroke-width':2});
  }
  add('line',{x1:x(0),x2:x(study.durationMs),y1:49,y2:49,stroke:'#768a92'});
  add('line',{x1:x(0),x2:x(study.durationMs),y1:69,y2:69,stroke:'#768a92'});
  textRow('主弦',49,plan.events.filter(e=>e.voice==='main'),study,add);
  textRow('参照',69,plan.events.filter(e=>e.voice==='reference'),study,add);
  add('text',{x:x(0),y:81,fill:'#d6dfd7','font-size':9},'0 ms');
  add('text',{x:x(study.durationMs),y:81,fill:'#d6dfd7','font-size':9,'text-anchor':'end'},study.durationMs+' ms');
  panel.plot.replaceChildren(svg);
  say(panel.copy,(hasEdits(row)?'此版实际：':'还未写入；固定抬高：')+'主弦由 +'+d.start+' 到末响 +'+d.end+' 音分。'+
   (d.damped?'在 '+d.actualEnd+' ms 已止音，少了 '+d.cutMs+' ms 余音。':'余音持续至谱定的 '+d.actualEnd+' ms。')+'参照不变。');
 }
}
function setup(){
 $('take').replaceChildren(...['a','b'].map(t=>entry(captions[t],t)));
 $('string').replaceChildren(entry('未选',null),...study.strings.map(s=>entry(s.id+' · '+s.label+' / '+s.pitch,s.id)));
 say($('amount'),'+'+study.initial.cents+' 音分');put($('amount'),'cents',study.initial.cents);
 for(const key of ['start','reach','damp']){
  const slots=key==='damp'?study.muteSlots:study.releaseSlots;
  $(key).replaceChildren(entry(key==='damp'?'不止音':'未选',null),...slots.map(t=>entry(tick(t),t)));
 }
 $('string-bank').replaceChildren(...Array.from({length:Math.ceil(study.strings.length/KOTO_RELEASE_BANK_SIZE)},(_,i)=>{
  const left=study.strings[i*KOTO_RELEASE_BANK_SIZE].id,end=study.strings[Math.min(study.strings.length-1,(i+1)*KOTO_RELEASE_BANK_SIZE-1)].id;
  return entry(left+'–'+end+' 弦',i);
 }));
 stringBank=bankFor(study.strings.map(s=>s.id),study.plucked.string);timeBank=0;rail='start';setTimeOptions();
 const immutable=[['主弦',study.plucked],['参照弦',study.reference]];
 $('source').replaceChildren(...immutable.map(([label,note])=>{
  const li=document.createElement('li');put(li,'role',label==='主弦'?'main':'reference');put(li,'string',note.string);put(li,'atMs',note.atMs);put(li,'durationMs',note.durationMs);
  say(li,label+' '+note.string+' 弦 '+note.pitch+'：'+tick(note.startTick)+' 固定拨弦，到 t'+note.endTick+'。');return li;
 }));
 paintCards=Object.fromEntries(['a','b'].map(which=>{
  const wrap=document.createElement('section'),h=document.createElement('h3'),plot=document.createElement('div'),copy=document.createElement('p');
  put(wrap,'take',which);say(h,captions[which]);wrap.append(h,plot,copy);return [which,{wrap,plot,copy,row:null}];
 }));
 $('trajectories').replaceChildren(paintCards.a.wrap,paintCards.b.wrap);
 say($('brief'),study.title+' · '+study.meter+'，每格 '+study.tickMs+' ms。主弦预先抬高 +'+study.initial.cents+' 音分，两版都要回到 '+study.target.pitch+'；A 拨前已松回，B 拨后才开始松开，至少两格回落和两格余音。参照弦独立调到相同原音，只是本题设定。');
}
function reflect(){
 for(const [key,field] of fields)$(key).value=pending[field]??'';
 $('take').value=take;$('rail').value=rail;$('string-bank').value=stringBank;$('time-bank').value=timeBank;
 $('commit').disabled=same(pending,written());$('clear').disabled=!hasEdits(written());
 const mute=$('mute').checked;
 for(const key of ['reference','play-a','play-b'])$(key).disabled=mute;
 $('stop').disabled=!playback;
 $('guide').setAttribute('aria-pressed',String(id==='guide'));$('transfer').setAttribute('aria-pressed',String(id==='transfer'));$('transfer').disabled=!unlocked;
 const q=$('audio');put(q,'active',Boolean(playback));put(q,'mode',playback?.mode);
 const pp=$('play-proof');put(pp,'aComplete',heard('a'));put(pp,'bComplete',heard('b'));
 for(const k of ['mode','mainAttacks','startCents','endCents','actualEndMs','damped'])put(pp,k,proof?.[k]);
 say(pp,proof?.copy??'核对前请完整试听当前 A、B；固定参考不代替这两版。');
 const str=byString(pending.string);
 say($('selection'),captions[take]+' · '+(str?str.id+' 弦 '+str.pitch:'未选弦')+'；松开 '+tick(pending.startTick)+'，回原音 '+tick(pending.reachTick)+
  (pending.muteTick===null?'':'；另加止音 '+tick(pending.muteTick))+'。'+
  (same(pending,written())?'':'（待写入）'));
 visual=auditionPlan(id,take,draft());showTrajectories();draw();
}
function stop(message){
 version++;audio.stop();playback=null;stopFrames();if(message)say($('audio'),message);reflect();
}
function selectCase(next){
 if(next===id||(next==='transfer'&&!unlocked))return;
 stop('换谱后仅显谱面，不会自动播放。');id=next;study=getStudy(id);take='a';proof=null;pending={...written()};
 setup();clearResult();reflect();
}
function selectField(f,value){
 pending[f]=value;
 if(f==='string'&&value!==null)stringBank=bankFor(study.strings.map(s=>s.id),value);
 if(f===railFields[rail]&&value!==null)timeBank=bankFor(railSlots(),value);
 reflect();
}
function commit(changes){
 if(same(changes,written()))return;
 if(playback?.mode===take)stop('已停止先前版本；写入不会自动播放。');
 let d=draft();
 for(const [how,f] of kinds)d=update(id,d,{kind:how,take,value:changes[f]});
 const r=state();r.draft=d;r.rev[take]++;r.heard[take]=null;
 if(proof?.mode===take)proof=null;
 pending={...written()};clearResult();reflect();
}
async function play(mode){
 if($('mute').checked||document.hidden)return;
 stop();const plan=auditionPlan(id,mode,draft()),token=++version,here=id,rev=state().rev[mode];
 const run={mode,plan,clock:null};playback=run;proof=null;
 say($('audio'),'正在准备原创合成试听…');reflect();
 try{
  const clock=await audio.play(plan,({completed})=>{
   if(version!==token||playback!==run)return;
   playback=null;stopFrames();
   if(completed&&id===here&&!document.hidden&&!$('mute').checked&&mode!=='fixed'&&state().rev[mode]===rev)state().heard[mode]=rev;
   say($('audio'),completed?'试听已完整结束。':'试听中断，本遍不算完整。');reflect();
  });
  if(version!==token||playback!==run)return;
  if(!clock){stop('这次没有启动试听。');return;}
  run.clock=clock;const d=summary(plan);
  proof={mode,mainAttacks:d.count,startCents:d.start,endCents:d.end,actualEndMs:d.actualEnd,damped:d.damped,
   copy:captions[mode]+'：一次拨弦，起音约 '+d.approxStart+' Hz，末响约 '+d.approxEnd+' Hz；'+
    (d.damped?'另加止音截断余音。':'持续到谱定结束。')+'参照维持原音。'};
  say($('audio'),'正在试听 '+captions[mode]+'。');reflect();
  if(!canvas.hidden&&!reduced.matches&&!document.hidden)animate(run);
 }catch{if(version===token)stop('无法启动合成试听；仍可查看两版的音高轨迹。');}
}
function check(){
 clearResult();const result=$('result'),g=grade(id,draft());
 if(!g.complete||!heard('a')||!heard('b')){
  const reason=!g.complete?'incomplete':'listen';put(result,'pass',false);put(result,'reason',reason);
  say(result,reason==='incomplete'?'请写全两版的弦、松开和回到原音的时点。':'请完整听完当前两版；草稿修改、提前停止或固定参考不会替代这一遍。');
  return;
 }
 put(result,'pass',g.pass);put(result,'a',g.takes[0].pass);put(result,'b',g.takes[1].pass);put(result,'reason',g.pass?'pass':'review');
 if(g.pass&&id==='guide')unlocked=true;
 say(result,g.pass?(id==='guide'?'两版都回到原音，且保留谱定余音。现在可独立换弦。':'已核对这两条不同的路径。'):'有些动作与听到的结果尚未对齐。');
 $('feedback').replaceChildren(...g.takes.map(row=>{
  const li=document.createElement('li'),items=[];
  if(row.stringPass===false)items.push('松开的不是主弦');
  if(row.orderedPass===false)items.push('松开必须先于回到原音');
  if(row.targetPass===false)items.push('末响没有回到参照原音');
  if(row.timingPass===false||row.contourPass===false)items.push('比较固定拨弦与回落时点');
  if(row.durationPass===false)items.push('另加止音截短了谱定余音');
  if(!row.pass&&!items.length)items.push('复查起音、连续回落和余音');
  say(li,captions[row.id]+'：'+(items.length?items.join('；')+'。':'已对齐。'));return li;
 }));
 reflect();
}
function returnControls(){
 const target=$('commit').disabled?$('string'):$('commit');
 target.focus({preventScroll:true});$('controls').scrollIntoView({block:'nearest'});
}
for(const [key,field] of fields)$(key).addEventListener('change',e=>selectField(field,number(e.target.value)));
$('take').addEventListener('change',e=>{take=e.target.value;pending={...written()};if(pending.string!==null)stringBank=bankFor(study.strings.map(s=>s.id),pending.string);timeBank=bankFor(railSlots(),pending[railFields[rail]]);reflect();});
$('string-bank').addEventListener('change',e=>{stringBank=Number(e.target.value);reflect();});
$('time-bank').addEventListener('change',e=>{timeBank=Number(e.target.value);reflect();});
$('rail').addEventListener('change',e=>{rail=e.target.value;timeBank=bankFor(railSlots(),pending[railFields[rail]]);setTimeOptions();reflect();});
$('commit').addEventListener('click',()=>commit(pending));
$('clear').addEventListener('click',()=>commit(emptyDraft(id).takes.find(t=>t.id===take)));
$('guide').addEventListener('click',()=>selectCase('guide'));$('transfer').addEventListener('click',()=>selectCase('transfer'));
$('reference').addEventListener('click',()=>play('fixed'));$('play-a').addEventListener('click',()=>play('a'));$('play-b').addEventListener('click',()=>play('b'));
$('stop').addEventListener('click',()=>stop('已停止；没有自动恢复，也不算完整试听。'));
$('mute').addEventListener('change',()=>stop($('mute').checked?'已静音。':'已解除静音，需要手动试听。'));
$('check').addEventListener('click',check);
$('reset').addEventListener('click',()=>{stop('已清空本题两版。');cases[id]=prep(id);pending={...written()};proof=null;setup();clearResult();reflect();});
$('return-controls').addEventListener('click',e=>{e.preventDefault();returnControls();});
function hit(e){
 if(!fit)return;
 const r=canvas.getBoundingClientRect();
 return hitKotoRelease(fit,e.clientX-r.left-canvas.clientLeft,e.clientY-r.top-canvas.clientTop);
}
canvas.addEventListener('pointerdown',e=>{
 if(!e.isTrusted||!e.isPrimary||e.button!==0)return;
 const q=hit(e);pointer=q?{id:e.pointerId,kind:q.kind,value:q.value,x:e.clientX,y:e.clientY}:null;
});
canvas.addEventListener('pointerup',e=>{
 const a=pointer;pointer=null;if(!a||!e.isTrusted||!e.isPrimary||a.id!==e.pointerId||Math.hypot(e.clientX-a.x,e.clientY-a.y)>11)return;
 const q=hit(e);if(q?.kind===a.kind&&q.value===a.value)selectField(q.kind==='string'?'string':railFields[rail],q.value);
});
for(const event of ['pointerleave','pointercancel','blur'])canvas.addEventListener(event,()=>{pointer=null;});
canvas.addEventListener('keydown',e=>{
 if(!e.isTrusted||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey)return;
 const slots=railSlots(),field=railFields[rail],offset=e.key==='ArrowDown'||e.key==='ArrowRight'?1:-1;
 if(e.key==='ArrowUp'||e.key==='ArrowDown'){
  const values=study.strings.map(s=>s.id),i=values.indexOf(pending.string),first=stringBank*KOTO_RELEASE_BANK_SIZE;
  selectField('string',values[Math.min(values.length-1,Math.max(0,i<0?first:i+offset))]);
 }else if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
  const i=slots.indexOf(pending[field]),first=timeBank*KOTO_RELEASE_BANK_SIZE;
  selectField(field,slots[Math.min(slots.length-1,Math.max(0,i<0?first:i+offset))]);
 }else if(e.key==='Home'||e.key==='End')selectField(field,slots[e.key==='Home'?0:slots.length-1]);
 else if(e.key==='Enter')returnControls();else return;
 e.preventDefault();
});
forced.addEventListener('change',useCanvas);reduced.addEventListener('change',useCanvas);
document.addEventListener('visibilitychange',()=>{if(document.hidden){pointer=null;stop('页面已隐藏，试听停止。');}else draw();});
window.addEventListener('pagehide',()=>{pointer=null;stop('已离开，试听停止。');});
if(typeof ResizeObserver==='function')new ResizeObserver(draw).observe(canvas);else window.addEventListener('resize',draw);
pending={...written()};setup();reflect();useCanvas();
