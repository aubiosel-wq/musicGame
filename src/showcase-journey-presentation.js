// Painting quality is an optional, transient local view. This module never
// writes lesson state, creates an audio context, or chooses a route destination.
const CLASSIC='经典视图。可选立体灯光与布景，不改变路线。';
export function mountShowcasePresentation({stage,canvas,toggle,status,reduced,forced,supportsOverlay,redraw}){
 let opted=false,view=null,phase='classic',generation=0,painted=false;
 const blocked=()=>reduced.matches||forced.matches||!supportsOverlay();
 const reasons=()=>forced.matches?'使用高对比度系统视图。':
  reduced.matches?'已遵循减少动态效果偏好；保持经典视图。':
  !supportsOverlay()?'图形画布不可用，原生路线操作仍可用。':CLASSIC;
 function expose(value){
  if(painted===value)return;
  painted=value;canvas.hidden=!value;
  if(value)stage.dataset.depth='ready';else delete stage.dataset.depth;
 }
 function info(){
  toggle.disabled=blocked();toggle.setAttribute('aria-pressed',String(opted));
  toggle.textContent=opted?'返回经典视图':'启用沉浸布景';
  const message=blocked()?reasons():phase==='loading'?'正在准备可选的沉浸布景。':
   phase==='ready'?'沉浸布景已启用。席位、步行和练习入口不变。':
   phase==='lost'?'沉浸布景已暂停，经典路线仍可用；图形恢复后会继续。':
   phase==='unavailable'?'此浏览器未能开启沉浸布景，已保留经典视图。':CLASSIC;
  if(status.textContent!==message)status.textContent=message;
 }
 function reset(reason='classic'){
  generation++;opted=false;phase=reason;expose(false);
  if(view){
   view.destroy();view=null;
   const fresh=canvas.cloneNode(false);fresh.width=300;fresh.height=150;fresh.hidden=true;
   canvas.replaceWith(fresh);canvas=fresh;
  }
  info();
 }
 function notify(token,next){
  if(token!==generation||!opted)return;
  // Renderer callbacks are normally asynchronous; guard either behavior.
  queueMicrotask(()=>{
   if(token!==generation||!opted)return;
   if(next==='unavailable'){reset('unavailable');redraw();return;}
   if(next!=='ready'&&next!=='lost')return;
   phase=next;
   if(next==='lost')expose(false);
   info();redraw();
  });
 }
 async function start(){
  if(blocked()||document.hidden)return;
  const token=++generation;
  opted=true;phase='loading';info();
  try{
   const {mountShowcaseDepth}=await import('./showcase-journey-depth.js');
   if(generation!==token||!opted)return;
   if(blocked()||document.hidden){reset();redraw();return;}
   view=mountShowcaseDepth(canvas,{onState:next=>notify(token,next)});
   redraw();
  }catch{
   if(generation!==token||!opted)return;
   reset('unavailable');redraw();
  }
 }
 toggle.addEventListener('click',()=>{if(opted){reset();redraw();}else void start();});
 function draw(viewport){
  if(!opted||!view||blocked()||document.hidden||phase==='lost'){expose(false);return false;}
  try{
   const ok=view.render(viewport)===true;
   if(ok&&phase!=='ready'){phase='ready';info();}
   expose(ok);return ok;
  }catch{
   // Mutating view ownership during renderer's own paint would race loss.
   notify(generation,'unavailable');expose(false);return false;
  }
 }
 return {
  draw,
  preferences(){if(blocked()&&opted)reset();else info();},
  leave(){if(opted){reset();redraw();}},
 };
}
