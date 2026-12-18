import {MARKS,at,heard} from './duet-blocking-studio-model.js';
const P=(...a)=>a,clamp=(n,l,h)=>Math.min(h,Math.max(l,n));
const colors={a:'#e6bd91',b:'#9fcdd5'};
function view(w,h){
 const f=Math.min(w*1.50,h*1.95),a=.57,c=Math.cos(a),s=Math.sin(a);
 return ([x,y,z])=>{const dy=y-7.4,dz=z+14.1,d=dz*c-dy*s;return [w*.5+x*f/d,h*.76-(dy*c+dz*s)*f/d];};
}
export function markPoint(w,h,mark){const [x,z]=MARKS[mark];return view(w,h)(P(x,.14,z));}
function face(ctx,p,pts,fill,stroke=null,width=.85){
 ctx.beginPath();pts.forEach((pt,i)=>{const [x,y]=p(pt);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function box(c,p,x,y,z,w,h,d,front,right,top,line='#8f8190'){
 face(c,p,[P(x,y,z),P(x+w,y,z),P(x+w,y+h,z),P(x,y+h,z)],front,line);
 face(c,p,[P(x+w,y,z),P(x+w,y,z+d),P(x+w,y+h,z+d),P(x+w,y+h,z)],right,line);
 face(c,p,[P(x,y+h,z),P(x+w,y+h,z),P(x+w,y+h,z+d),P(x,y+h,z+d)],top,line);
}
function label(c,p,pt,t,color,size){
 const [x,y]=p(pt);c.fillStyle=color;c.font='765 '+size+'px system-ui';c.textAlign='center';c.textBaseline='middle';c.fillText(t,x,y);
}
function background(c,p,w,h,scene){
 const moon=c.createLinearGradient(0,0,0,h);moon.addColorStop(0,'#202637');moon.addColorStop(.63,scene.id==='guide'?'#4f4651':'#42485f');moon.addColorStop(1,'#273746');
 c.fillStyle=moon;c.fillRect(0,0,w,h);
 const haze=c.createRadialGradient(w*.53,h*.20,4,w*.52,h*.28,w*.58);
 haze.addColorStop(0,scene.id==='guide'?'#f2b08266':'#a1c6e854');haze.addColorStop(1,'#715e8500');c.fillStyle=haze;c.fillRect(0,0,w,h);
 face(c,p,[P(-5.8,.0,-.65),P(5.8,.0,-.65),P(5.8,.0,7.9),P(-5.8,.0,7.9)],'#556374','#a18b88',1.05);
 for(let x=-5.8;x<=5.8;x+=1.1)face(c,p,[P(x,.018,-.64),P(x,.018,7.88)],null,'#647182',.7);
 for(let z=-.60;z<7.9;z+=1.05)face(c,p,[P(-5.8,.030,z),P(5.8,.030,z)],null,'#6e7987',.66);
 face(c,p,[P(-5.8,.0,7.9),P(5.8,.0,7.9),P(5.8,4.55,7.9),P(-5.8,4.55,7.9)],'#4d4053','#967c84');
 for(let x=-5.75;x<=5.8;x+=.64)face(c,p,[P(x,.05,7.88),P(x,4.53,7.88)],null,'#684e64',1);
 for(const x of [-5.15,4.70]){
  box(c,p,x,0,6.9,.41,3.92,.45,'#5d4655','#453747','#9b7474');
  face(c,p,[P(x+.2,2.60,6.88),P(x+.2,3.39,6.88)],null,'#ffc790',2.25);
 }
 face(c,p,[P(-5.8,.06,-.65),P(5.8,.06,-.65)],null,'#d5ab8b',1.5);
}
function barrier(c,p,scene){
 const [x,X,z,Z]=scene.flat;
 box(c,p,x,.02,z,X-x,1.95,Z-z,'#71566a','#4f465b','#9f7890','#b2879e');
 for(let u=x+.16;u<X;u+=.25)face(c,p,[P(u,.10,z-.025),P(u,1.87,z-.025)],null,'#a67b89',.85);
}
function person(c,p,x,z,k,on,time,w){
 const [u,v]=p(P(x,1.30,z)),radius=clamp(w*.015,4.3,8.6),color=colors[k];
 face(c,p,[P(x-.18,.07,z),P(x,1.19,z),P(x+.18,.07,z)],on?color:'#677a8c',color,on?1.75:1.1);
 c.beginPath();c.arc(u,v,radius,0,Math.PI*2);c.fillStyle=color;c.fill();c.strokeStyle='#e6d7c0';c.lineWidth=on?1.75:.75;c.stroke();
 c.textAlign='center';c.textBaseline='middle';c.fillStyle='#243340';c.font='800 '+Math.max(8,radius+2)+'px system-ui';c.fillText(k.toUpperCase(),u,v);
}
// Show only the actively edited draft segment. No proposed locations, grade
// cues, or movement through a neutral fixed-score audition.
function draftLeg(c,p,s){
 if(!s.drawRoles)return;
 const d=s.plan;
 const leg=s.field==='reply'?(Number.isInteger(d.entry)?[s.scene.wing,MARKS[d.reply]]:null):
  s.field==='leadClose'?[MARKS[d.opening],MARKS[d.leadClose]]:
  s.field==='replyClose'?[MARKS[d.reply],MARKS[d.replyClose]]:null;
 if(!leg?.[0]||!leg[1])return;
 const pts=leg.map(([x,z])=>P(x,.10,z)),a=p(pts[0]),b=p(pts[1]);
 const dx=b[0]-a[0],dy=b[1]-a[1],distance=Math.hypot(dx,dy);
 if(distance<7)return;
 const ink='#ffe5bc';
 c.save();
 c.setLineDash([4,3]);
 face(c,p,pts,null,'#19242de6',3.45);
 face(c,p,pts,null,ink,1.5);
 c.setLineDash([]);
 if(distance>16){
  const ux=dx/distance,uy=dy/distance;
  const x=a[0]+.72*dx,y=a[1]+.72*dy;
  const arrow=[[x-ux*5-uy*3,y-uy*5+ux*3],[x,y],[x-ux*5+uy*3,y-uy*5-ux*3]];
  face(c,x=>x,arrow,null,'#19242de6',3.6);
  face(c,x=>x,arrow,null,ink,1.6);
 }
 c.restore();
}
function sceneStage(c,p,w,s){
 const q=s.scene,events=q.score.filter(n=>s.time>=n.at&&s.time<n.at+n.length);
 draftLeg(c,p,s);
 const positions=['a','b'].map(k=>({k,point:s.drawRoles?at(q,s.plan,k,s.time):null,active:events.some(n=>n.role===k)})).filter(x=>x.point);
 for(const [code,[x,z]] of Object.entries(MARKS)){
  const chosen=s.plan[s.field]===code;
  face(c,p,[P(x-.45,.13,z-.33),P(x+.45,.13,z-.33),P(x+.45,.13,z+.33),P(x-.45,.13,z+.33)],chosen?'#eac5a4':'#9aa8ad',chosen?'#ffdeb4':'#bdc3bd');
  label(c,p,P(x,.15,z),code,chosen?'#2c252f':'#1f2934',clamp(w*.028,8,13));
 }
 const [sx,sz]=q.seat;
 box(c,p,sx-.32,.0,sz-.21,.64,.44,.60,'#8a8177','#565866','#b7b1a6','#dfcdad');
 label(c,p,P(sx,.8,sz),'席','#ffe3bb',clamp(w*.028,9,14));
 if(s.drawRoles&&s.rays)for(const {k,point} of positions){
  const a=heard(q,s.plan,k,s.time);
  face(c,p,[P(sx,.60,sz),P(point[0],1.13,point[1])],null,a.blocked||a.body?'#e7a39766':'#d4f1d17d',1.2);
 }
 // Painter ordering relative to the screen, so a behind-screen role is visibly hidden.
 const objects=[...positions.map(r=>({n:r.point[1],draw:()=>person(c,p,...r.point,r.k,r.active,s.time,w)})),{n:q.flat[2],draw:()=>barrier(c,p,q)}];
 objects.sort((a,b)=>b.n-a.n).forEach(x=>x.draw());
}
export function mountDuet(canvas,choose){
 let c;try{c=canvas.getContext('2d',{alpha:false});}catch{/* native fallback */}
 if(!c){canvas.dataset.renderer='unavailable';return {render(){}};}
 canvas.dataset.renderer='perspective';
 const win=canvas.ownerDocument.defaultView,cache=canvas.ownerDocument.createElement('canvas');let bg;
 try{bg=cache.getContext('2d',{alpha:false});}catch{/* direct */}
 let w=0,h=0,dpr=0,p,state,backgroundId=null;
 function render(){
  if(!state)return;const r=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height)),nd=Math.min(win.devicePixelRatio||1,2,1600/nw);
  if(w!==nw||h!==nh||dpr!==nd){
   w=nw;h=nh;dpr=nd;p=view(w,h);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
   c.setTransform(dpr,0,0,dpr,0,0);if(bg){cache.width=canvas.width;cache.height=canvas.height;bg.setTransform(dpr,0,0,dpr,0,0);}
   backgroundId=null;
  }
  if(bg){
   if(backgroundId!==state.scene.id){background(bg,p,w,h,state.scene);backgroundId=state.scene.id;}
   c.drawImage(cache,0,0,w,h);
  }else background(c,p,w,h,state.scene);
  sceneStage(c,p,w,state);
 }
 function picked(e){
  const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*w/r.width,y=(e.clientY-r.top)*h/r.height;
  let best=Math.min(37,Math.max(15,w*.062)),hit=null;
  for(const id of Object.keys(MARKS)){
   const [a,b]=markPoint(w,h,id),d=Math.hypot(x-a,y-b);if(d<best){best=d;hit=id;}
  }
  return hit;
 }
 // Press only arms an edit. Let the browser cancel it for native pan/zoom.
 let armed=null;
 const moved=e=>Math.hypot(e.clientX-armed.x,e.clientY-armed.y)>12;
 canvas.addEventListener('pointerdown',e=>{
  armed=null;
  if(e.button!==0||e.isPrimary===false||!state)return;
  const mark=picked(e);
  if(mark)armed={pointer:e.pointerId,x:e.clientX,y:e.clientY,mark};
 });
 canvas.addEventListener('pointermove',e=>{
  if(armed?.pointer===e.pointerId&&moved(e))armed=null;
 });
 for(const type of ['pointercancel','pointerleave'])canvas.addEventListener(type,e=>{
  if(armed?.pointer===e.pointerId)armed=null;
 });
 canvas.addEventListener('pointerup',e=>{
  if(armed?.pointer!==e.pointerId)return;
  const mark=!moved(e)&&picked(e)===armed.mark?armed.mark:null;
  armed=null;
  if(mark)choose(mark);
 });
 if(win.ResizeObserver)new win.ResizeObserver(render).observe(canvas);else win.addEventListener('resize',render);
 return {render(next){state=next;render();}};
}
