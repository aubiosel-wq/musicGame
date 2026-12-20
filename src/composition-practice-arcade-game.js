import {getArcade,enterArcade,getView,startMove,moveDirection,advanceMove,cancelMove,openDoor,getDirectLinks} from './composition-practice-arcade-model.js';
import {projectCompositionPracticeArcade,hitCompositionPracticeArcade,drawCompositionPracticeArcade} from './composition-practice-arcade-scene.js';
const $=id=>document.getElementById('cpa-'+id);
const tell=(id,s)=>{const n=$(id);if(n&&n.textContent!==s)n.textContent=s;};
const canvas=$('canvas'),directions={ArrowUp:'north',ArrowRight:'east',ArrowDown:'south',ArrowLeft:'west'};
const directionLabels={north:'北',east:'东',south:'南',west:'西'};
const forced=matchMedia('(forced-colors: active)'),reduced=matchMedia('(prefers-reduced-motion: reduce)');
const map=getArcade(),links=getDirectLinks(),doors=new Map(links.map(link=>[link.id,link]));
let ctx;try{ctx=canvas.getContext('2d');}catch{/* native movement remains available */}
let state=enterArcade(),frame=0,startAt=null,projection,view=getView(state),movesStamp='';
const buttons=new Map();
const plinthButton=$('plinth-open'), foyer=$('foyer'), plinthRoot=document.getElementById('gsp-root');
const skip=document.querySelector('.cpa-skip');
let plinth=null, openingPlinth=false;
function plinthEligible(){return view.id==='concourse'&&!view.moving;}
function closePlinth(restoreFocus=false){
 if(!plinth||plinthRoot.hidden)return;
 plinth.hide();foyer.hidden=false;plinthButton.setAttribute('aria-expanded','false');
 skip.href='#cpa-controls';skip.textContent='跳到长廊导航';
 if(restoreFocus&&plinthEligible())plinthButton.focus();
 paint();
}
plinthButton.addEventListener('click',async()=>{
 if(!plinthEligible()||openingPlinth||!plinthRoot.hidden)return;
 openingPlinth=true;const openingAt=state;
 try{
  if(!plinth){
   const lib=await import('./arcade-graphic-score-game.js');
   plinth=lib.mountGraphicScorePlinth(plinthRoot,{leave:()=>closePlinth(true)});
  }
  if(!plinthEligible()||openingAt!==state||document.hidden)return;
  foyer.hidden=true;plinthButton.setAttribute('aria-expanded','true');
  skip.href='#gsp-transport';skip.textContent='跳到图形谱试听';
  plinth.show();
 }catch{
  if(plinth)plinth.hide();foyer.hidden=false;
  plinthButton.setAttribute('aria-expanded','false');skip.href='#cpa-controls';skip.textContent='跳到长廊导航';
  tell('status','图形谱交接台暂时无法打开。');
 }finally{openingPlinth=false;}
});
function paint(){
 if(!ctx||canvas.hidden)return;
 const r=canvas.getBoundingClientRect(),w=Math.round(r.width),h=Math.round(r.height);
 if(w<2||h<2)return;
 const dpr=Math.min(Math.max(devicePixelRatio||1,1),1.65,1500/w);
 const bw=Math.round(w*dpr),bh=Math.round(h*dpr);
 if(canvas.width!==bw||canvas.height!==bh){canvas.width=bw;canvas.height=bh;}
 ctx.setTransform(dpr,0,0,dpr,0,0);
 projection=projectCompositionPracticeArcade(w,h,map,view);
 drawCompositionPracticeArcade(ctx,projection,map,view);
}
function writeState(){
 view=getView(state);
 // The data attributes describe movement only. They are not route grants.
 canvas.dataset.state=view.moving?'moving':'stationary';
 canvas.dataset.waypoint=view.id;
 canvas.dataset.x=view.position.x.toFixed(4);canvas.dataset.z=view.position.z.toFixed(4);
 canvas.dataset.segment=view.moving?String(view.moving.segmentIndex):'';
 if(!view.moving){
  tell('position','当前位置：'+view.label+'。'+(view.door?'已到门前，还没有进入。':''));
  $('enter').disabled=!view.door;$('enter').textContent=view.door?'进入 '+view.door.label+' →':'走到门前再进入';
 }else{
  const dst=map.waypoints.find(x=>x.id===view.moving.to);
  tell('position','正在沿走道前往 '+dst.label+'。');
  $('enter').disabled=true;$('enter').textContent='步行中，尚不能进入';
 }
 $('stop').disabled=!view.moving;plinthButton.hidden=!plinthEligible();
 const available=new Map(view.moves.map(v=>[v.direction,v]));
 const stamp=view.id+':'+(view.moving?'moving':Array.from(available.keys()).join(','));
 if(stamp!==movesStamp){
  movesStamp=stamp;
  for(const [d,b] of buttons){
   const actual=available.get(d);
   // Keep focusable controls in place. There is no duplicate activation on
   // the same release; unavailable buttons' listeners always check model.
   b.setAttribute('aria-disabled',String(!actual));
   b.textContent=actual?directionLabels[d]+' · '+actual.label:directionLabels[d]+' · 此处不通';
  }
 }
 paint();
}
function cancel(message){
 if(!view.moving)return;
 cancelAnimationFrame(frame);frame=0;startAt=null;
 state=cancelMove(state);writeState();tell('status',message);
}
function tick(t){
 if(!view.moving)return;
 if(document.hidden){cancel('页面已切到后台。步行取消，留在出发的位置。');return;}
 if(startAt===null)startAt=t;
 const next=advanceMove(state,Math.max(view.moving.elapsedMs,t-startAt));
 if(!next){cancel('这次步行中断，已返回出发位置。');return;}
 state=next;writeState();
 if(view.moving)frame=requestAnimationFrame(tick);
 else{frame=0;startAt=null;tell('status',view.door?'已到这扇门前。可主动进入或往回走。':'已到这里。可以选下一条走道。');}
}
function begin(next){
 if(!next||view.moving||document.hidden)return;
 state=next;writeState();tell('status','沿允许的走道移动，不自动打开房间。');
 if(reduced.matches||forced.matches||canvas.hidden){
  state=advanceMove(state,view.moving.durationMs);writeState();
  tell('status',view.door?'静态到达门前，尚未进入。':'静态到达目标位置。');return;
 }
 startAt=null;frame=requestAnimationFrame(tick);
}
for(const d of Object.values(directions)){
 const el=document.createElement('button');el.type='button';el.dataset.direction=d;
 el.addEventListener('click',()=>begin(moveDirection(state,d)));buttons.set(d,el);$('moves').append(el);
}
const directList=document.createElement('ul');
for(const link of links){
 const item=document.createElement('li'),a=document.createElement('a');
 a.textContent=link.label+' ↗';a.href=link.href;a.rel='noreferrer';item.append(a);directList.append(item);
}
$('direct-links').append(directList);
$('enter').addEventListener('click',()=>{
 if(!view.door||view.moving)return;
 const url=openDoor(state,view.door.id),allowed=doors.get(view.door.id);
 if(url&&allowed?.href===url)location.assign(url);
});
$('stop').addEventListener('click',()=>{cancel('已取消步行，回到原位置。');canvas.hidden?buttons.get('north')?.focus():canvas.focus();});
canvas.addEventListener('click',e=>{
 if(canvas.hidden||view.moving||!projection)return;
 const r=canvas.getBoundingClientRect(),hit=hitCompositionPracticeArcade(projection,e.clientX-r.left,e.clientY-r.top);
 if(hit?.kind==='move')begin(startMove(state,hit.value));
 else if(hit?.kind==='door'&&view.door?.id===hit.value){
  $('enter').focus({preventScroll:true});$('enter').scrollIntoView({block:'nearest'});
 }
});
canvas.addEventListener('keydown',e=>{
 const d=directions[e.key];
 if(d){e.preventDefault();if(!e.repeat)begin(moveDirection(state,d));}
 if(e.key==='Escape'&&view.moving){e.preventDefault();cancel('已取消步行，回到原位置。');}
});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel('页面已切到后台。步行取消，留在出发的位置。');});
function resetVisit(){
 closePlinth(false);plinth?.resetVisit();
 cancelAnimationFrame(frame);frame=0;startAt=null;
 state=enterArcade();writeState();tell('status','已回到长廊入口；没有保存游览或成绩。');
}
window.addEventListener('pagehide',resetVisit);
window.addEventListener('pageshow',event=>{if(event.persisted)resetVisit();});
function prefs(){
 const hide=!ctx||forced.matches;
 canvas.hidden=hide;$('fallback').hidden=!hide;if($('stage-keys'))$('stage-keys').hidden=hide;
 if(view.moving&&(hide||reduced.matches))cancel('显示偏好已改变。这次行走已取消，可重新选择。');
 writeState();
}
forced.addEventListener('change',prefs);reduced.addEventListener('change',prefs);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(paint).observe(canvas);else window.addEventListener('resize',paint);
prefs();
