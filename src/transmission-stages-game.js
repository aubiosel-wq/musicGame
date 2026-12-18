import {ROUTE,MARKS,neighbors,travel,position,arrivalAt,plans} from './transmission-stages-model.js';
import {mountTransmission} from './transmission-stages-scene.js';
import {wingSound} from './transmission-stages-audio.js';
const $=id=>document.getElementById('ts-'+id);
const audio=wingSound(),canvas=$('scene'),forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
let current=ROUTE[0],at=[...MARKS[current].pos],journey=null,frame=0,motionRev=0,playRev=0,playOwner=null,variant=null,busy=false,outOfView=document.hidden,inFrame=typeof IntersectionObserver!=='function';
const laneIds={reference:'gagaku',before:'noh-before',probe:'noh-probe'};
const variantButton=id=>$(laneIds[id]);
const adjacent=d=>ROUTE[ROUTE.indexOf(current)+d]??null;
const soundPlan=()=>plans(current,at,{moving:journey!==null});
const stage=mountTransmission(canvas,{onPick(action){
 if(action.kind==='waypoint')move(action.id);
},onStep(delta){move(adjacent(delta));}});
function draw(){
 if(!stage||canvas.hidden||!inFrame||outOfView)return;
 stage.render({point:[...at],current,moving:journey!==null,reachable:journey?[]:neighbors(current),station:journey===null?MARKS[current].station:null,variant});
}
function presentation(){
 const visual=!!stage&&!forced.matches;canvas.hidden=!visual;$('fallback').hidden=visual;
 if(!visual||outOfView||!inFrame)stage?.suspend();
 draw();if(visual&&!outOfView&&inFrame)stage.resume();
}
const updateVisual=()=>{
 if(journey&&(forced.matches||reduced.matches))arrive();
 presentation();
};
forced.addEventListener?.('change',updateVisual);reduced.addEventListener?.('change',updateVisual);
try{$('muted').checked=JSON.parse(localStorage.getItem('overtone-academy-v1')||'{}').muted===true;}catch{/* optional local preference */}
const shortcuts=Object.fromEntries(ROUTE.map(id=>[id,$('mark-'+id)]));
const plain={reference:'管絃 · 中立原片',before:'能乐 · 示例原态',probe:'能乐 · 同一局部变化后'};
function refresh(){
 const menu=soundPlan(),list=menu?.variants.map(v=>v.id)??[];
 $('location').textContent=journey?'从 '+MARKS[journey.from].label+' 前往 '+MARKS[journey.to].label+'。':'已到：'+MARKS[current].label+'。';
 $('station-prompt').textContent=menu?menu.cleanLabel:'在指定听位才可试听；走动不会自动发声。';
 for(const id of ROUTE){
  const b=shortcuts[id];if(!b)continue;
  b.setAttribute('aria-current',id===current?'location':'false');
  b.setAttribute('aria-disabled',String(!!journey||!neighbors(current).includes(id)));
 }
 for(const [id,d] of [['previous',-1],['next',1]]){
  const b=$(id),n=adjacent(d);
  b.setAttribute('aria-disabled',String(journey!==null||n===null));
  b.textContent=n?(d===1?'前往 ':'返回 ')+MARKS[n].label:(d===1?'没有下一处':'已经在入口');
 }
 for(const id of Object.keys(plain)){
  const b=variantButton(id);b.hidden=!list.includes(id);b.disabled=!list.includes(id);
  b.setAttribute('aria-pressed',String(variant===id));
 }
 $('room-gagaku').hidden=menu?.station!=='kangen';$('room-noh').hidden=menu?.station!=='noh';
 $('skip-motion').hidden=journey===null;$('skip-motion').disabled=journey===null;
 $('stop').disabled=!busy;
 draw();
}
function stop(notice='',returnFocus=false){
 ++playRev;audio.stop();busy=false;variant=null;
 if(returnFocus&&document.activeElement===$('stop')&&playOwner?.isConnected&&!playOwner.disabled&&!playOwner.hidden)playOwner.focus({preventScroll:true});
 playOwner=null;$('stop').disabled=true;
 if(notice)$('sound').textContent=notice;
 draw();
}
function stopWalking(notice='',giveFocus=false){
 if(!journey)return;
 const wasFocused=giveFocus&&document.activeElement===$('skip-motion');
 ++motionRev;if(frame)cancelAnimationFrame(frame);frame=0;
 journey=null;at=[...MARKS[current].pos];if(notice)$('state').textContent=notice;
 refresh();
 if(wasFocused)(adjacent(1)?$('next'):$('previous')).focus({preventScroll:true});
}
function arrive(){
 if(!journey)return;
 const wasFocused=document.activeElement===$('skip-motion'),l=journey,destination=position(l,1);
 if(arrivalAt(destination)!==l.to){stopWalking('没有到达下一个合法听位，已回到原处。',true);return;}
 ++motionRev;if(frame)cancelAnimationFrame(frame);frame=0;
 current=l.to;at=[...destination];journey=null;$('state').textContent='已到：'+MARKS[current].label+'。';
 refresh();
 if(wasFocused)(adjacent(1)?$('next'):$('previous')).focus({preventScroll:true});
}
function move(dest){
 if(journey||!dest)return;
 const leg=travel(current,dest);if(!leg)return;
 stop(busy?'已离开听位，试听停止。':'走动中保持静音。');
 journey=leg;$('state').textContent='正在移动。';refresh();
 if(!stage||forced.matches||reduced.matches||!inFrame||outOfView){arrive();return;}
 const now=performance.now(),rev=++motionRev;
 function advance(t){
  frame=0;
  if(rev!==motionRev||journey!==leg)return;
  if(outOfView){stopWalking('已停止移动，保留上次到达的位置。');return;}
  if(t-now>=leg.ms||!inFrame){arrive();return;}
  at=position(leg,Math.max(0,(t-now)/leg.ms));
  draw();frame=requestAnimationFrame(advance);
 }
 frame=requestAnimationFrame(advance);
}
async function listen(id,button){
 const menu=soundPlan(),selected=menu?.variants.find(x=>x.id===id);
 if(!selected||outOfView)return;
 stop();
 if($('muted').checked){$('sound').textContent='已静音。本走廊不会自动播放。';return;}
 const here=current,rev=playRev,label=selected.label||plain[id],engine=menu.station;
 busy=true;variant=id;playOwner=button;$('stop').disabled=false;$('sound').textContent='正在启动：'+label+'。';refresh();
 try{
  if(await audio.play(engine,selected.plan,()=>{
   if(rev===playRev&&current===here&&!journey){stop(label+'播放结束。',true);refresh();}
  })&&rev===playRev&&current===here&&!journey){
   $('sound').textContent='正在试听：'+label+'。';
  }
 }catch{if(rev===playRev){stop('不能启动音频。仍可浏览说明和进入对应课堂。',true);refresh();}}
}
for(const id of ROUTE)shortcuts[id]?.addEventListener('click',()=>move(id));
$('previous').addEventListener('click',()=>move(adjacent(-1)));
$('next').addEventListener('click',()=>move(adjacent(1)));
$('skip-motion').addEventListener('click',()=>{if(journey)arrive();});
for(const id of Object.keys(plain)){
 const b=variantButton(id);b.addEventListener('click',()=>listen(id,b));
}
$('stop').addEventListener('click',()=>{stop('已停止。',true);refresh();});
$('muted').addEventListener('change',()=>{if(busy){stop('已停止。');refresh();}});
addEventListener('keydown',e=>{
 if(e.key==='Escape'&&(busy||journey)){e.preventDefault();if(journey)stopWalking('已停止移动。',true);else{stop('已停止。',true);refresh();}}
});
const leave=()=>{
 if(outOfView)return;
 const notice=busy?'离开画面，试听已停止。':'尚未试听。';outOfView=true;stage?.suspend();
 stopWalking('已停止移动，保留上次到达的位置。');stop(notice);refresh();
};
document.addEventListener('visibilitychange',()=>{if(document.hidden)leave();else{outOfView=false;presentation();}});
addEventListener('pagehide',leave);
addEventListener('pageshow',()=>{outOfView=false;presentation();});
if(typeof IntersectionObserver==='function'&&stage)new IntersectionObserver(entries=>{
 const visible=entries.some(x=>x.isIntersecting);
 if(visible===inFrame)return;
 inFrame=visible;if(journey&&!visible)arrive();presentation();
},{threshold:0}).observe(canvas);
presentation();refresh();
