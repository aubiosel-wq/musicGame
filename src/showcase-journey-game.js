import {JOURNEY_KEY,STOPS,readShowcase,newShowcase,nextShowcase} from './showcase-journey-model.js';
import {mountShowcase} from './showcase-journey-scene.js';
import {mountShowcasePresentation} from './showcase-journey-presentation.js';
import {createShowcaseWalk,showcaseWalkArrived,updateShowcaseWalk} from './showcase-walk-model.js';
import {TIE_DRAFT_KEY,belongsToTieDraft} from './showcase-tie-draft-model.js';
import {ARRANGEMENT_HANDOFF_KEY,belongsToArrangementHandoff,readArrangementHandoff} from './showcase-arrangement-handoff-model.js';
const $=id=>document.getElementById('sj-'+id);
const SOUNDCHECK='/showcase-soundcheck.html';
let state,available=true,preview=0,walk=createShowcaseWalk(null),frame=0,lastTime=null,lastScopeCheck=0;
let followEntryFocus=false,walkMessage=null;
const cards=[];
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const presentation=mountShowcasePresentation({
  stage:$('stage'),canvas:$('depth-canvas'),toggle:$('depth-toggle'),status:$('depth-status'),reduced,forced,
  supportsOverlay:()=>$('canvas').dataset.sjRenderer==='perspective',
  redraw:()=>paintWalk(),
});
const scene=mountShowcase($('canvas'),inspect,presentation.draw);
const gait=3.45; // world units per second; always sampled along the connected aisle
function fresh(){
  try{const saved=readShowcase(sessionStorage.getItem(JOURNEY_KEY));available=true;return saved;}
  catch{available=false;return null;}
}
function sameRoute(a,b){return a?.token===b?.token&&a?.done.length===b?.done.length;}
function canAnimate(){return !reduced.matches&&!forced.matches&&$('canvas').dataset.sjRenderer==='perspective'&&typeof requestAnimationFrame==='function';}
function fallback(){
  $('fallback').hidden=$('canvas').dataset.sjRenderer==='perspective'&&!forced.matches;
}
function stopFrame(){
  if(frame)cancelAnimationFrame(frame);
  frame=0;lastTime=null;lastScopeCheck=0;
}
function syncScope(){
  const previouslyAvailable=available,next=fresh();
  if(previouslyAvailable!==available||!sameRoute(state,next)){
    stopFrame();state=next;walk=createShowcaseWalk(state);walkMessage=null;followEntryFocus=false;
    preview=Math.min(state?.done.length||0,STOPS.length-1);render();return false;
  }
  return true;
}
function read(){
  const next=fresh();
  if(!sameRoute(state,next)){
    stopFrame();walk=createShowcaseWalk(next);walkMessage=null;followEntryFocus=false;
  }
  state=next;
  preview=Math.min(state?.done.length||0,STOPS.length-1);render();
}
function paintWalk(){
  const publicState={walking:'moving',paused:'stopped',cancelled:'stopped',arrived:'arrived'}[walk.status]??'idle';
  const properties={walkState:publicState,walkModelState:walk.status,walkDestination:walk.stopId??'',
    walkX:walk.position.x,walkZ:walk.position.z,walkDistance:walk.distance,walkTotal:walk.totalDistance,walkProgress:walk.progress};
  const canvas=$('canvas');
  for(const [name,value] of Object.entries(properties)){const str=String(value);if(canvas.dataset[name]!==str)canvas.dataset[name]=str;}
  scene.render({done:state?.done.length??0,preview,walk});
}
function reflectWalk(){
  const next=nextShowcase(state),canWalk=Boolean(next&&available);
  $('walk-controls').hidden=!canWalk;
  const moving=canWalk&&walk.status==='walking',arrived=canWalk&&showcaseWalkArrived(state,walk);
  $('walk').setAttribute('aria-disabled',String(!canWalk||moving));
  $('walk-stop').setAttribute('aria-disabled',String(!moving));
  const label=moving?'正在走向当前席位':walk.status==='paused'?'继续走到当前席位':arrived?'重新走到当前席位':'走到当前席位';
  if($('walk').textContent!==label)$('walk').textContent=label;
  if(moving)document.body.dataset.sjWalking='true';else delete document.body.dataset.sjWalking;
  const desc=canWalk?(walkMessage??('当前可以走到'+next.title+'门前。')):'';
  if($('walk-status').textContent!==desc)$('walk-status').textContent=desc;
  const paused=canWalk&&walk.status==='paused';
  $('map-arrival').hidden=!(arrived||paused);
  const mapMessage=arrived?('已到'+next.title+'门前；尚未进入。'):paused?'步行已暂停。':'';
  if($('map-message').textContent!==mapMessage)$('map-message').textContent=mapMessage;
  if(arrived||paused){
    $('map-entry').href=arrived?'#sj-enter':'#sj-walk';
    $('map-entry').textContent=arrived?'回到教室入口':'回到步行控制';
  }
  fallback();paintWalk();
}
function finishWalk(staticArrival=false){
  stopFrame();
  if(!syncScope()||!showcaseWalkArrived(state,walk))return;
  const name=STOPS[walk.station].title;
  walkMessage=(staticArrival?'未播放行走动画；已显示':'已到')+name+'门前。尚未进入教室，也未记完成。';
  reflectWalk();
  if(followEntryFocus&&document.activeElement===$('walk')&&!$('enter').hidden)$('enter').focus({preventScroll:true});
  followEntryFocus=false;
}
function showMap(){
  const canvas=$('canvas'),box=canvas.getBoundingClientRect();
  if(window.innerWidth<900&&(box.top<0||box.bottom>window.innerHeight))canvas.scrollIntoView({block:'nearest'});
}
function animation(t){
  frame=0;if(walk.status!=='walking')return;
  if(document.hidden){pauseWalk('已切到后台；步行已暂停。');return;}
  if(lastTime===null||t-lastScopeCheck>=120){if(!syncScope())return;lastScopeCheck=t;}
  if(lastTime===null)lastTime=t;
  const elapsed=Math.min(.055,Math.max(0,(t-lastTime)/1000));lastTime=t;
  if(elapsed>0)walk=updateShowcaseWalk(state,walk,{kind:'advance',distance:elapsed*gait});
  if(walk.arrived){finishWalk();return;}
  paintWalk();
  frame=requestAnimationFrame(animation);
}
function startWalk(){
  if(!syncScope()||!nextShowcase(state)||!available||document.hidden||walk.status==='walking')return;
  if(walk.status==='arrived'||walk.status==='cancelled')walk=updateShowcaseWalk(state,walk,{kind:'reset'});
  walk=updateShowcaseWalk(state,walk,{kind:'start'});
  if(walk.status!=='walking')return;
  followEntryFocus=document.activeElement===$('walk');
  if(!canAnimate()){
    walk=updateShowcaseWalk(state,walk,{kind:'advance',distance:walk.totalDistance});
    finishWalk(true);return;
  }
  walkMessage='正在沿通道走向'+STOPS[walk.station].title+'；不会自动进入。';
  reflectWalk();showMap();frame=requestAnimationFrame(animation);
}
function pauseWalk(message='步行已暂停。可以继续，或直接进入当前教室。'){
  if(walk.status!=='walking')return;
  stopFrame();walk=updateShowcaseWalk(state,walk,{kind:'stop'});walkMessage=message;
  followEntryFocus=false;reflectWalk();
}
function preferences(){
  presentation.preferences();
  if(walk.status==='walking'&&!canAnimate()){
    if(!syncScope())return;
    walk=updateShowcaseWalk(state,walk,{kind:'advance',distance:walk.totalDistance});
    finishWalk(true);
  }else{fallback();paintWalk();}
}
function inspect(idx){if(walk.status==='walking')followEntryFocus=false;preview=idx;render();}
function render(){
  const count=state?.done.length||0,next=nextShowcase(state),stop=STOPS[preview];
  $('context').textContent=next&&stop.id!==next.id?'预览席位 · 下一项仍是 '+next.title:next?'下一项排练':count===STOPS.length?'完成路线 · 回顾席位':'预览席位';
  $('title').textContent=stop.title+' · '+stop.verb;$('detail').textContent=stop.detail;
  $('progress').textContent=!available?'本浏览器不允许会话记录，仍可打开普通教室。':
    count===STOPS.length?'路线排练完成 · 3 / 3。本地路线记录不是证书。':'路线独立练习 '+count+' / '+STOPS.length;
  $('start').hidden=Boolean(state)||!available;
  const fallback=available?null:{...stop,href:'/'+stop.file};
  const current=next??fallback;
  $('enter').hidden=!current;
  const soundcheck=$('soundcheck');soundcheck.hidden=count!==STOPS.length;
  let own=null;
  if(count===STOPS.length)try{own=readArrangementHandoff(sessionStorage.getItem(ARRANGEMENT_HANDOFF_KEY),state,state.token);}catch{}
  soundcheck.href=own?SOUNDCHECK+'?showcase='+encodeURIComponent(state.token):SOUNDCHECK;
  soundcheck.textContent=own?'可选：带上配器去校音 →':'可选：最后校音 →';
  if(current){$('enter').href=current.href;$('enter').textContent=available?'进入 '+current.title+' →':'单独打开 '+current.title+' →';}
  else $('enter').removeAttribute('href');
  $('reset').disabled=!state;
  cards.forEach((button,i)=>{
    button.setAttribute('aria-pressed',String(i===preview));button.textContent='0'+(i+1)+' · '+STOPS[i].title+(i<count?' · 已完成':'');
  });
  reflectWalk();
}
for(const [i] of STOPS.entries()){
  const card=document.createElement('button');card.type='button';card.dataset.stop=String(i);
  card.addEventListener('click',()=>inspect(i));$('steps').append(card);cards.push(card);
}
function cleanDraft(owner){
  for(const [key,belongs] of [[TIE_DRAFT_KEY,belongsToTieDraft],[ARRANGEMENT_HANDOFF_KEY,belongsToArrangementHandoff]]){
    try{if(belongs(sessionStorage.getItem(key),owner))sessionStorage.removeItem(key);}
    catch{/* failure cannot remove any other route's data */}
  }
}
$('start').addEventListener('click',()=>{
  try{
    if(readShowcase(sessionStorage.getItem(JOURNEY_KEY))){read();return;}
    const bytes=crypto.getRandomValues(new Uint8Array(12)),token=Array.from(bytes,x=>x.toString(16).padStart(2,'0')).join('');
    const newRoute=newShowcase(token);
    sessionStorage.setItem(JOURNEY_KEY,JSON.stringify(newRoute));
    state=fresh();preview=0;walk=createShowcaseWalk(state);walkMessage=null;
  }catch{available=false;state=null;walk=createShowcaseWalk(state);walkMessage=null;}
  render();
  if(!$('enter').hidden)$('enter').focus({preventScroll:true});
});
$('reset').addEventListener('click',()=>{
  try{
    const current=readShowcase(sessionStorage.getItem(JOURNEY_KEY));
    if(current&&current.token===state?.token){
      sessionStorage.removeItem(JOURNEY_KEY);
      if(sessionStorage.getItem(JOURNEY_KEY)===null)cleanDraft(current.token);
    }
  }catch{available=false;}
  read();if(!$('start').hidden)$('start').focus({preventScroll:true});
});
$('walk').addEventListener('click',startWalk);
$('walk-stop').addEventListener('click',()=>{if(syncScope())pauseWalk();});
$('map-entry').addEventListener('click',event=>{
  event.preventDefault();
  if(walk.status==='paused'&&!$('walk-controls').hidden)$('walk').focus();
  else if(!$('enter').hidden)$('enter').focus();
});
document.addEventListener('focusin',event=>{
  if(walk.status==='walking'&&event.target!==$('walk'))followEntryFocus=false;
});
$('enter').addEventListener('click',event=>{
  if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
  const href=$('enter').getAttribute('href');
  if(!syncScope()||!href||$('enter').hidden||$('enter').getAttribute('href')!==href){
    event.preventDefault();
    return;
  }
  pauseWalk();
});
document.addEventListener('keydown',event=>{
  if(event.key!=='Escape'||event.defaultPrevented||event.ctrlKey||event.altKey||event.metaKey||event.isComposing||walk.status!=='walking'||
    event.target.closest?.('input,textarea,select,[contenteditable]:not([contenteditable="false"]),dialog[open]'))return;
  event.preventDefault();pauseWalk();
});
document.addEventListener('visibilitychange',()=>{
  if(document.hidden)pauseWalk('已切到后台；步行已暂停。');
  else paintWalk();
});
window.addEventListener('pagehide',()=>{
  pauseWalk('已离开场馆；步行已暂停。');presentation.leave();
});
window.addEventListener('pageshow',()=>{read();presentation.preferences();});
reduced.addEventListener?.('change',preferences);
forced.addEventListener?.('change',preferences);
read();
