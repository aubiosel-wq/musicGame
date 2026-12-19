import { getCorridor, enterCorridor, getView, startMove, advanceMove, cancelMove, openDoor } from './pedal-practice-corridor-model.js';
import { projectPedalPracticeCorridor, hitPedalPracticeCorridor, drawPedalPracticeCorridor } from './pedal-practice-corridor-scene.js';

const get=k=>document.getElementById('ppc-'+k);
const put=(k,v)=>{const el=get(k);if(el&&el.textContent!==v)el.textContent=v;};
const canvas=get('canvas'),where=get('destination'), backButton=get('back');
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),forced=matchMedia('(forced-colors: active)');
const map=getCorridor(), permissible=new Set(['./sostenuto-select-studio.html','./damper-pedal-rail.html']);
let state=enterCorridor(), selected='', frame=0, since=0, walkToken=0, ctx, projection;
try{ctx=canvas.getContext('2d');}catch{/* native route below */}
function redraw(){
 if(!ctx||canvas.hidden)return;
 const {width,height}=canvas.getBoundingClientRect(),w=Math.round(width),h=Math.round(height);
 if(w<2||h<2)return;
 const dpr=Math.max(1,Math.min(1.65,devicePixelRatio||1,1440/w));
 if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
  canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
 }
 try{
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const view={state:getView(state),selected,reducedMotion:reduced.matches};
  projection=projectPedalPracticeCorridor(w,h,map,view);
  drawPedalPracticeCorridor(ctx,projection,map,view);
 }catch{
  // A drawing problem must not stop the route, change authorization, or
  // leave a stale hit map over the native controls.
  ctx=null;projection=null;canvas.hidden=true;get('fallback').hidden=false;
  if(get('stage-keys'))get('stage-keys').hidden=true;
 }
}
function controls(){
 const view=getView(state);
 if(!view.moves.some(x=>x.id===selected))selected='';
 where.value=selected;
 const move=get('move'),enter=get('enter');
 where.disabled=Boolean(view.moving)||!view.moves.length;
 move.disabled=Boolean(view.moving)||!selected;
 enter.disabled=Boolean(view.moving)||!view.door;
 put('enter',view.door?'进入'+view.door.label:'到相应门前才能进入');
 put('back',view.moving?'取消这一步':view.id==='entry'?'回学院':'往回走一步');
 put('location',view.moving?'正在沿长廊移动':view.label);
 put('route',view.door?'门已在你面前。你可以进入这间琴房，也可以原路返回。':
  view.moving?'走到下一处后，再选要去的方向。':'先选择下一步。选方向不会进入琴房。');
}
function initializeChoices(){
 const view=getView(state), options=[new Option('选择能走的方向',''),
  ...view.moves.map(n=>new Option(n.label,n.id))];
 where.replaceChildren(...options);
 const list=get('route-list');
 if(list){
  const entries=map.waypoints.map(point=>{
   const to=map.edges.filter(edge=>edge.from===point.id||edge.to===point.id)
    .map(edge=>map.waypoints.find(q=>q.id===(edge.from===point.id?edge.to:edge.from))?.label).filter(Boolean);
   const li=document.createElement('li');
   li.textContent=point.label+'：可走向 '+to.join('、')+'。';return li;
  });
  list.replaceChildren(...entries);
 }
 controls();redraw();
}
function choose(to){
 const view=getView(state);
 if(view.moving||!view.moves.some(x=>x.id===to))return;
 selected=to;controls();redraw();
 put('status','已选择「'+view.moves.find(x=>x.id===to).label+'」。再按继续前往。');
}
function arrive(){
 since=0;selected='';initializeChoices();
 put('status','已到'+getView(state).label+'。');
}
function go(pick=selected){
 const next=startMove(state,pick);
 if(!next)return;
 state=next;selected='';const token=++walkToken;initializeChoices();
 const movement=getView(state).moving;
 if(!movement)return;
 if(reduced.matches){state=advanceMove(state,movement.durationMs)??state;arrive();return;}
 since=performance.now();
 const render=now=>{
  if(token!==walkToken)return;
  const updated=advanceMove(state,Math.max(0,now-since));
  if(!updated){cancel();return;}
  state=updated;
  if(!getView(state).moving){arrive();return;}
  redraw();frame=requestAnimationFrame(render);
 };
 frame=requestAnimationFrame(render);
}
function cancel(){
 walkToken++;cancelAnimationFrame(frame);frame=0;
 const was=getView(state).moving;
 if(was){state=cancelMove(state)??state;selected='';initializeChoices();put('status','已停在'+getView(state).label+'。');}
}
function navigate(href){
 if(href!=='./index.html'&&!permissible.has(href))return;
 const a=document.createElement('a');a.href=href;
 a.rel='noreferrer noopener';a.referrerPolicy='no-referrer';
 document.body.append(a);a.click();a.remove();
}
function enter(event){
 if(!event.isTrusted)return;
 const view=getView(state);
 if(!view.door||view.moving)return;
 const href=openDoor(state,view.door.id);
 if(permissible.has(href))navigate(href);
}
where.addEventListener('change',()=>{if(where.value===''){selected='';controls();redraw();}else choose(where.value);});
get('move').addEventListener('click',()=>go());
get('enter').addEventListener('click',enter);
backButton.addEventListener('click',event=>{
 if(!event.isTrusted)return;
 const view=getView(state);
 if(view.moving){cancel();return;}
 if(view.id==='entry'){navigate('./index.html');return;}
 const previous=view.id==='junction'?'entry':'junction';
 if(view.moves.some(p=>p.id===previous))go(previous);
});
canvas.addEventListener('click',e=>{
 if(!projection||getView(state).moving)return;
 const r=canvas.getBoundingClientRect(),hit=hitPedalPracticeCorridor(projection,e.clientX-r.left,e.clientY-r.top);
 if(hit?.kind==='move')choose(hit.value);
 if(hit?.kind==='door'&&hit.value===getView(state).door?.id){
  get('enter').focus();put('status','已找到门。按进入打开这间琴房。');
 }
});
canvas.addEventListener('keydown',event=>{
 if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
 const moves=getView(state).moves;
 if(!moves.length)return;
 event.preventDefault();
 const i=moves.findIndex(m=>m.id===selected),delta=event.key==='ArrowLeft'?-1:1;
 choose(moves[i<0?0:(i+delta+moves.length)%moves.length].id);
});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&getView(state).moving){e.preventDefault();cancel();}});
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel();});
window.addEventListener('pagehide',cancel);
window.addEventListener('pageshow',e=>{
 if(!e.persisted)return;
 walkToken++;cancelAnimationFrame(frame);state=enterCorridor();selected='';initializeChoices();
 put('status','已回到长廊入口。没有沿用琴房的试听或草稿。');
});
function preference(){
 const hidden=!ctx||forced.matches;canvas.hidden=hidden;get('fallback').hidden=!hidden;
 if(get('stage-keys'))get('stage-keys').hidden=hidden;
 redraw();
}
reduced.addEventListener('change',()=>{
 const m=getView(state).moving;
 if(m&&reduced.matches){walkToken++;cancelAnimationFrame(frame);state=advanceMove(state,m.durationMs)??state;arrive();}
 else redraw();
});
forced.addEventListener('change',preference);
if(ctx&&typeof ResizeObserver==='function')new ResizeObserver(redraw).observe(canvas);
else window.addEventListener('resize',redraw);
initializeChoices();preference();
