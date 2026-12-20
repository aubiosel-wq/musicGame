import {NODES,ROOMS,PLACE,PATHS,WORLD,SOLIDS,initialCourt,courtMove,courtAdvance,courtPosition,courtCancel,courtReturn,courtDoor} from './teacher-preparation-court-model.js';
import {projectTeacherPreparationCourt,hitTeacherPreparationCourt,drawTeacherPreparationCourt} from './teacher-preparation-court-scene.js';
const $=k=>document.getElementById('tpc-'+k);
const ui=Object.fromEntries(['position','status','moves','enter','preview','stop','controls','stage-keys','fallback','canvas'].map(k=>[k,$(k)]));
const buttons=[...ui.moves.querySelectorAll('button[data-direction]')];
const observeEntry=document.querySelector('#eob-open'), observeRoot=document.querySelector('#eob-root');
const courtBase=document.querySelector('#tpc-base'), courtSkip=document.querySelector('.tpc-skip');
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const wording={up:'向内走',down:'返回廊口',left:'向左走',right:'向右走'};
const passage={bench:'备课桌',class:'课堂备课廊',rehearsal:'排练核对廊',rote:'课堂近门',echo:'课堂内门',loop:'排练近门',choir:'排练内门'};
const map={
 floor:WORLD,waypoints:Object.entries(NODES).map(([id,position])=>({id,position})),
 edges:Object.entries(PATHS).flatMap(([from,adj])=>Object.values(adj).filter(to=>from<to).map(to=>({from,to,path:[NODES[from],NODES[to]]}))),
 doors:Object.entries(ROOMS).map(([id,room])=>({id,position:room.portal,label:room.title})),
 obstacles:SOLIDS,
};
let state=initialCourt(),frame=0,ctx,pendingDoor=null;
try{ctx=ui.canvas.getContext('2d');}catch{/* The native directions use the same graph. */}
function say(text){if(ui.status.textContent!==text)ui.status.textContent=text;}
function view(now){
 const door=courtDoor(state),returning=state.motion?.returning===true;
 return {
  at:state.at,position:courtPosition(state,now),moving:!!state.motion,returning,
  returnPath:returning?[NODES[state.at],courtPosition(state,state.motion.started)]:null,
  moves:state.motion?[]:Object.entries(PATHS[state.at]).map(([direction,id])=>({id,direction,label:passage[id],position:NODES[id]})),
  door:door?{id:state.at,label:door.title,position:door.portal}:null,reducedMotion:reduced.matches,
 };
}
function renderAt(now){
 const usable=!!ctx&&!forced.matches, displaced=!usable&&document.activeElement===ui.canvas;
 ui.canvas.hidden=!usable;ui['stage-keys'].hidden=!usable;ui.fallback.hidden=usable;
 ui.canvas.tabIndex=usable?0:-1;
 if(displaced&&!document.hidden)ui.controls.focus({preventScroll:true});
 if(!usable)return;
 const {width:w,height:h}=ui.canvas.getBoundingClientRect();
 if(w<=0||h<=0)return;
 const d=Math.min(devicePixelRatio||1,2),cw=Math.round(w*d),ch=Math.round(h*d);
 if(ui.canvas.width!==cw||ui.canvas.height!==ch){ui.canvas.width=cw;ui.canvas.height=ch;}
 ctx.setTransform(d,0,0,d,0,0);
 const v=view(now);
 drawTeacherPreparationCourt(ctx,projectTeacherPreparationCourt(w,h,map,v),map,v);
}
function sync(now){
 const room=courtDoor(state),moving=state.motion,returning=moving?.returning===true;
 ui.canvas.dataset.motion=returning?'returning':moving?'outward':'stationary';
 ui.position.textContent='当前位置：'+(returning?'沿原路返回'+passage[state.at]:moving?passage[moving.from]+' → '+passage[moving.to]:passage[state.at]);
 for(const b of buttons){
  const k=b.dataset.direction,target=PATHS[state.at][k];b.disabled=!!moving||!target;b.hidden=!target;
  b.textContent=wording[k]+(target?' · '+passage[target]:'');
 }
 ui.stop.disabled=!moving||returning;
 ui.stop.textContent=returning?'正在沿原路返回…':'取消并沿原路返回';
 observeEntry.hidden=!!moving||state.at!=='rehearsal';
 if(room){
  ui.enter.href=room.file;ui.enter.textContent='进入'+room.title;ui.enter.hidden=false;
  ui.preview.textContent=room.blurb+' 进入后按教室自己的方式开始，不带上旧草稿或成绩。';
 }else{
  ui.enter.hidden=true;ui.enter.removeAttribute('href');
  ui.preview.textContent=returning?'回到出发处后才能重新选路。':moving?'步行到位后才能打开对应房门。':PLACE[state.at]?.[1]??'尚未走到门口。';
 }
 renderAt(now);
}
function animate(now){
 frame=0;
 if(!state.motion)return;
 if(document.hidden){interrupt('页面不可见，行走已停止。');return;}
 const prev=state;state=courtAdvance(state,now);
 if(state===prev){renderAt(now);frame=requestAnimationFrame(animate);return;}
 sync(now);const room=courtDoor(state);
 say(prev.motion.returning?'已沿原路回到'+passage[state.at]+'。':
  room?'已到'+room.title+'门前。进入需另点确认。':'已到'+passage[state.at]+'。');
}
function move(k,actor){
 if(document.hidden||!observeRoot.hidden)return;
 const now=performance.now(),prev=state,owned=document.activeElement===actor;
 const next=courtMove(state,k,now,{instant:!ctx||forced.matches||reduced.matches});
 if(!next)return;
 pendingDoor=null;state=next;sync(now);
 // Moving disables used direction buttons. Keep focus in native controls
 // rather than leaving it on a disabled button or hiding it with the scene.
 if(owned&&actor!==ui.canvas)ui.controls.focus({preventScroll:true});
 if(next.motion){say('正从'+passage[prev.at]+'走向'+passage[next.motion.to]+'。');frame=requestAnimationFrame(animate);}
 else{const door=courtDoor(next);say(door?'已到'+door.title+'门前；可选择进入。':'已到'+passage[next.at]+'。');}
}
function stop(){
 if(!state.motion||state.motion.returning||document.hidden)return;
 const now=performance.now(),owned=document.activeElement===ui.stop;
 const next=courtReturn(state,now,{instant:!ctx||forced.matches||reduced.matches});
 if(!next)return;
 pendingDoor=null;state=next;sync(now);
 if(owned&&!document.hidden)ui.controls.focus({preventScroll:true});
 if(state.motion){
  say('正在沿已走过的路返回'+passage[state.at]+'。');
  // The already queued outbound frame now draws the exact return state.
  if(!frame)frame=requestAnimationFrame(animate);
 }else{
  cancelAnimationFrame(frame);frame=0;say('已回到'+passage[state.at]+'。');
 }
}
function interrupt(message){
 if(!state.motion)return false;
 const owned=document.activeElement===ui.stop;
 cancelAnimationFrame(frame);frame=0;pendingDoor=null;state=courtCancel(state);
 sync(performance.now());if(owned&&!document.hidden)ui.controls.focus({preventScroll:true});
 say(message);return true;
}
function reset(){
 cancelAnimationFrame(frame);frame=0;pendingDoor=null;state=initialCourt();sync(performance.now());say('回到备课桌；没有带回任何教室进度。');
}
for(const b of buttons)b.addEventListener('click',()=>move(b.dataset.direction,b));
ui.stop.addEventListener('click',stop);
ui.enter.addEventListener('click',e=>{const door=courtDoor(state);if(!door||ui.enter.getAttribute('href')!==door.file)e.preventDefault();});
const arrow={ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right'};
for(const node of [ui.controls,ui.canvas])node.addEventListener('keydown',event=>{
 if(event.repeat||event.ctrlKey||event.metaKey||event.altKey)return;
 if(Object.hasOwn(arrow,event.key)){
  event.preventDefault();move(arrow[event.key],event.target);return;
 }
 if(event.key==='Escape'&&state.motion){event.preventDefault();stop();}
 if(event.target===ui.canvas&&event.key==='Enter'&&courtDoor(state)){event.preventDefault();ui.enter.focus();}
});
for(const type of ['pointerdown','pointercancel'])ui.canvas.addEventListener(type,()=>{pendingDoor=null;});
ui.canvas.addEventListener('pointerup',event=>{
 pendingDoor=null;
 if(ui.canvas.hidden||state.motion||!event.isTrusted||event.isPrimary===false||event.button!==0)return;
 const r=ui.canvas.getBoundingClientRect(),now=performance.now(),v=view(now);
 const hit=hitTeacherPreparationCourt(projectTeacherPreparationCourt(r.width,r.height,map,v),event.clientX-r.left,event.clientY-r.top);
 if(hit?.kind==='walk'){
  const item=v.moves.find(x=>x.id===hit.value||x.direction===(hit.direction??hit.value));
  if(item)move(item.direction,ui.canvas);
 }else if(hit?.kind==='door'&&v.door?.id===hit.value){
  // On touch the compatibility mouse focus can occur after pointerup.
  // Prepare focus at the matching trusted click, after that default action.
  pendingDoor={id:hit.value,x:event.clientX,y:event.clientY};
 }
});
ui.canvas.addEventListener('click',event=>{
 const pick=pendingDoor;pendingDoor=null;
 if(!pick||!event.isTrusted||event.button!==0||ui.canvas.hidden||state.motion||
    Math.abs(event.clientX-pick.x)>2||Math.abs(event.clientY-pick.y)>2||
    view(performance.now()).door?.id!==pick.id)return;
 ui.enter.focus();say('门已选中，仍需明确进入。');
});
window.addEventListener('pageshow',event=>{if(event.persisted)reset();});
window.addEventListener('pagehide',reset);
document.addEventListener('visibilitychange',()=>{if(document.hidden)interrupt('页面不可见，行走已停止。');});
function preferencesChanged(){
 if(!interrupt('显示偏好已改变；行走停止，留在出发处。'))renderAt(performance.now());
}
reduced.addEventListener?.('change',preferencesChanged);
forced.addEventListener?.('change',preferencesChanged);
if(globalThis.ResizeObserver)new ResizeObserver(()=>renderAt(performance.now())).observe(ui.canvas);
else window.addEventListener('resize',()=>renderAt(performance.now()));
sync(performance.now());

let observationBench=null, observationLoading=false, observationVisit=0;
function closeObservationBench(returnFocus=false){
 observationVisit++;
 if(!observationBench||observeRoot.hidden)return;
 observationBench.hide();courtBase.hidden=false;
 observeEntry.setAttribute('aria-expanded','false');
 courtSkip.href='#tpc-controls';courtSkip.textContent='跳到内院导航';
 sync(performance.now());
 if(returnFocus&&!observeEntry.hidden)observeEntry.focus();
}
observeEntry.addEventListener('click',async()=>{
 if(observationLoading||!observeRoot.hidden||state.motion||state.at!=='rehearsal')return;
 observationLoading=true;const nonce=++observationVisit,openingAt=state;
 observeEntry.setAttribute('aria-busy','true');
 try{
  if(!observationBench){
   const {mountEnsembleObservationBench}=await import('./rehearsal-rubric-game.js');
   observationBench=mountEnsembleObservationBench(observeRoot,{back:()=>closeObservationBench(true)});
  }
  if(nonce!==observationVisit||openingAt!==state||document.hidden||state.motion||state.at!=='rehearsal')return;
  courtBase.hidden=true;observeEntry.setAttribute('aria-expanded','true');
  courtSkip.href='#eob-transport';courtSkip.textContent='跳到合奏反馈台';
  observationBench.show();
 }catch{
  if(nonce!==observationVisit||openingAt!==state||document.hidden)return;
  closeObservationBench();courtBase.hidden=false;observeEntry.focus();
  say('暂时不能打开合奏反馈台；内院四间练习不受影响。');
 }finally{observationLoading=false;observeEntry.removeAttribute('aria-busy');}
});
function coldObservationBench(){closeObservationBench();observationBench?.resetVisit();}
addEventListener('pagehide',coldObservationBench);
addEventListener('pageshow',e=>{if(e.persisted)coldObservationBench();});
