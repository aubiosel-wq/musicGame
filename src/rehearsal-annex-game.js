import {MARKS,neighbors,travel,position,roomAt,cueAt,preferredStep} from './rehearsal-annex-model.js';
import {mountAnnex} from './rehearsal-annex-scene.js';
import {loftAudio} from './choir-tuning-loft-audio.js';
const $=id=>document.getElementById('ra-'+id);
const reduce=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const rooms={practice:'练习厅',threshold:'隔音门洞',choir:'合唱阁楼'};
const sound=loftAudio(),nav=new Map();
let current='arrival',at=MARKS.arrival.pos,leg=null,raf=0,soundState='quiet',ticket=0;
const mode=node=>node.getAttribute('aria-disabled')==='true';
const disable=(node,on)=>node.setAttribute('aria-disabled',String(on));
const canvas=$('scene'),stage=mountAnnex(canvas,go,forward=>{
 const dest=preferredStep(current,forward);if(dest)go(dest);
});
const useStage=()=>Boolean(stage&&!forced.matches);
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}')?.muted===true;}catch{/* storage is optional */}
if($('muted').checked)$('sound').textContent='已按学院设置在本页静音。';
for(const m of Object.values(MARKS)){
 const li=document.createElement('li'),b=document.createElement('button');
 b.type='button';b.dataset.mark=m.id;b.textContent=m.number+' · '+m.label;
 b.addEventListener('click',()=>{if(!mode(b))go(m.id);});
 li.append(b);$('waypoints').append(li);nav.set(m.id,b);
}
function draw(){
 const area=roomAt(at),loc=rooms[area]+' · '+(leg?'步行中':MARKS[current].label);
 if($('location').textContent!==loc)$('location').textContent=loc;
 if(document.body.dataset.room!==area)document.body.dataset.room=area;
 stage?.render({at,current,traveling:!!leg,playing:soundState==='playing'});
}
function update(){
 const next=leg?[]:neighbors(current);
 for(const [id,button] of nav){
  disable(button,!next.includes(id));
  if(id===current)button.setAttribute('aria-current','location');else button.removeAttribute('aria-current');
 }
 const seat=!leg&&cueAt(at)!==null;
 disable($('audition'),!seat||soundState!=='quiet');
 disable($('stop'),soundState==='quiet');
 $('lesson').hidden=!seat;
 document.body.dataset.motion=leg?'walking':'still';
 draw();
}
function stop(msg='静音，未试听。'){
 ++ticket;sound.stop();soundState='quiet';$('sound').textContent=msg;update();
}
function finish(){
 if(!leg)return;
 cancelAnimationFrame(raf);raf=0;current=leg.to;at=leg.b;leg=null;
 const m=MARKS[current],area=rooms[roomAt(at)],named=neighbors(current).map(x=>MARKS[x].label);
 $('walk').textContent='已到'+area+'的'+m.label+'。可前往：'+named.join('、')+'。'+(cueAt(at)?'可选择试听。':'');
 update();
}
function go(to){
 if(leg)return;
 const next=travel(current,to);if(!next)return;
 if(soundState!=='quiet')stop('已经停止试听。另一处试听席需重新明确开始。');
 leg=next;$('walk').textContent='正向'+MARKS[to].label+'移动。';
 if(reduce.matches||!useStage()){finish();return;}
 const start=performance.now();update();
 function frame(stamp){
  if(leg!==next)return;
  const phase=(stamp-start)/next.ms;
  if(phase>=1){finish();return;}
  at=position(next,phase);draw();raf=requestAnimationFrame(frame);
 }
 raf=requestAnimationFrame(frame);
}
async function audition(){
 if(mode($('audition'))||leg||soundState!=='quiet')return;
 const cue=cueAt(at);if(!cue)return;
 if($('muted').checked){$('sound').textContent='本页已静音：没有启动试听。仍可步行或进入完整练习。';return;}
 const token=++ticket,label=MARKS[current].label;
 soundState='pending';$('sound').textContent='正在启用试听。';update();
 try{
  const started=await sound.play(cue,()=>{if(token===ticket)stop('试听结束：'+label+'。没有记录分数。');});
  if(token!==ticket||!started)return;
  soundState='playing';$('sound').textContent='正在听：'+label+'的原始合成双声部。';update();
 }catch{if(token===ticket)stop('声音不可用。仍可沿同一条路线步行或进入完整练习。');}
}
$('audition').addEventListener('click',audition);
$('stop').addEventListener('click',()=>{if(!mode($('stop')))stop('已停止试听。');});
$('muted').addEventListener('change',()=>{
 if($('muted').checked){
  if(soundState!=='quiet')stop('已停止试听；本页已静音。');
  else $('sound').textContent='本页已静音。';
 }else $('sound').textContent='本页已解除静音；按试听才会发声。';
});
function applyMode(){
 const live=useStage();canvas.hidden=!live;$('fallback').hidden=live;
 if(leg&&(reduce.matches||!live))finish();else update();
}
function interrupted(){
 if(leg){cancelAnimationFrame(raf);raf=0;at=MARKS[current].pos;leg=null;$('walk').textContent='行走已暂停，仍在'+MARKS[current].label+'。';}
 if(soundState!=='quiet')stop('已离开视图，试听已停止。');else update();
}
function hide(){stage?.suspend();interrupted();}
function show(){stage?.resume();applyMode();}
document.addEventListener('visibilitychange',()=>{if(document.hidden)hide();else show();});
window.addEventListener('pagehide',hide);
window.addEventListener('pageshow',show);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&soundState!=='quiet'&&!e.defaultPrevented&&!e.isComposing&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
  e.preventDefault();stop('已停止试听。');
 }
});
reduce.addEventListener?.('change',applyMode);forced.addEventListener?.('change',applyMode);
applyMode();
