import {FLOOR,DIVIDER,MARKS,CHOIR,neighbors} from './rehearsal-annex-model.js';

const floorMaterial=(surface,seam,border,wall,wallEdge)=>Object.freeze({surface,seam,border,wall,wallEdge});
export const MATERIALS=Object.freeze({
 practice:floorMaterial('#514042','#2b2937','#b98675','#594453','#a17c7a'),
 choir:floorMaterial('#4c4650','#292d3c','#a48479','#493e54','#9a7986'),
});
const X=(x,z,y=0)=>[x,z,y];
const clamp=(a,b,c)=>Math.max(b,Math.min(c,a));
export function camera(w,h,at){
 const focal=Math.min(w*1.06,h*1.32),x=at[0]*.42+.14,z=-11.95+.25*at[1],eyeY=8.10;
 const yaw=.085,c=Math.cos(yaw),s=Math.sin(yaw),pitch=.62,cp=Math.cos(pitch),sp=Math.sin(pitch);
 return ([a,b,y])=>{
  const rx=a-x,rz=b-z,dy=y-eyeY;
  const u=rx*c-rz*s,v=rz*c+rx*s,d=v*cp-dy*sp;
  return [w*.52+u*focal/d,h*.79-(dy*cp+v*sp)*focal/d];
 };
}
export function stageTargets(w,h,at,current,traveling=false){
 const p=camera(w,h,at),valid=traveling?[]:neighbors(current);
 return Object.values(MARKS).map(m=>({id:m.id,n:m.number,enabled:valid.includes(m.id),current:current===m.id,
  point:p(X(...m.pos,.07)),radius:clamp(w*.059,16,22)}));
}
const BENCH_PADS=Object.freeze([Object.freeze(['a',-5.17]),Object.freeze(['b',-3.02])]);
export function practiceTargets(w,h,state){
 if(!state||state.traveling||state.station!=='reed')return [];
 const p=camera(w,h,state.at);
 return BENCH_PADS.map(([key,x])=>({id:'reed-'+key,key,point:p(X(x,6.37,1.53)),
  radius:clamp(w*.046,12,17.5),enabled:state.activeKind!==key,active:state.activeKind===key}));
}
function polygon(ctx,p,pts,fill,line){
 ctx.beginPath();
 for(const [i,pt] of pts.entries())i?ctx.lineTo(...p(pt)):ctx.moveTo(...p(pt));
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(line){ctx.strokeStyle=line;ctx.stroke();}
}
function line(ctx,p,pts,color,width=1){ctx.lineWidth=width;polygon(ctx,p,pts,null,color);}
function slab(ctx,p,x,z,y,a,b,k,colors){
 const [front,side,top,edge]=colors;
 ctx.lineWidth=.9;
 polygon(ctx,p,[X(x,z,y),X(x+a,z,y),X(x+a,z,y+k),X(x,z,y+k)],front,edge);
 polygon(ctx,p,[X(x+a,z,y),X(x+a,z+b,y),X(x+a,z+b,y+k),X(x+a,z,y+k)],side,edge);
 polygon(ctx,p,[X(x,z,y+k),X(x+a,z,y+k),X(x+a,z+b,y+k),X(x,z+b,y+k)],top,edge);
}
function floor(ctx,p,x0,x1,m){
 const z0=FLOOR.z0,z1=FLOOR.z1;
 ctx.lineWidth=1;
 polygon(ctx,p,[X(x0,z0),X(x1,z0),X(x1,z1),X(x0,z1)],m.surface,m.border);
 ctx.beginPath();
 for(let i=0,x=x0+.08;x<x1-.02;i++,x+=.58){
  const next=Math.min(x+.58,x1-.02);
  ctx.moveTo(...p(X(x,z0+.02,.008)));ctx.lineTo(...p(X(x,z1-.02,.008)));
  for(let z=z0+.44+[0,.60,1.14][i%3];z<z1-.08;z+=2.05){
   ctx.moveTo(...p(X(x,z,.01)));ctx.lineTo(...p(X(next,z,.01)));
  }
 }
 ctx.strokeStyle=m.seam;ctx.lineWidth=.75;ctx.stroke();
}
function arch(ctx,p,c,z,h,m,inner){
 const path=(r)=>[X(c-r,z,.05),X(c-r,z,h-r*.56),X(c-r*.87,z,h-r*.24),X(c-r*.51,z,h-r*.04),
  X(c,z,h+r*.07),X(c+r*.51,z,h-r*.04),X(c+r*.87,z,h-r*.24),X(c+r,z,h-r*.56),X(c+r,z,.05)];
 ctx.lineWidth=1;polygon(ctx,p,path(.68),inner,m.wallEdge);
 ctx.strokeStyle='#b48e8d66';ctx.beginPath();
 for(let y=.24;y<h-.34;y+=.23){
  ctx.moveTo(...p(X(c-.59,z-.012,y)));ctx.lineTo(...p(X(c+.59,z-.012,y)));
 }
 ctx.stroke();
}
function wall(ctx,p,x0,x1,m){
 const z=8.45;
 ctx.lineWidth=1;
 polygon(ctx,p,[X(x0,z),X(x1,z),X(x1,z,4.66),X(x0,z,4.66)],m.wall,m.wallEdge);
 ctx.strokeStyle='#aa87965d';ctx.lineWidth=.65;ctx.beginPath();
 for(let x=x0+.2;x<x1;x+=.39){
  ctx.moveTo(...p(X(x,z-.016,.09)));ctx.lineTo(...p(X(x,z-.016,4.60)));
 }
 ctx.stroke();
 for(let x=x0+.93;x<x1-.88;x+=1.57)arch(ctx,p,x,z-.044,3.60,m,m===MATERIALS.choir?'#323b52':'#463b4d');
}
function lamp(ctx,p,x,z,y,w,shade){
 const [u,v]=p(X(x,z,y)),radius=clamp(w*.044,13,37);
 const glow=ctx.createRadialGradient(u,v,1.3,u,v,radius);
 glow.addColorStop(0,shade);glow.addColorStop(1,'#ebbc9d00');
 ctx.fillStyle=glow;ctx.fillRect(u-radius,v-radius,2*radius,2*radius);
 ctx.fillStyle='#f3c99b';ctx.fillRect(u-3.4,v-1,6.8,2);
}
function shadow(ctx,p,x,z,r){
 const at=p(X(x,z,.01)),end=p(X(x+r,z,.01)),d=Math.abs(end[0]-at[0]);
 ctx.beginPath();ctx.ellipse(at[0],at[1]+d*.18,d,d*.31,0,0,Math.PI*2);ctx.fillStyle='#1b1c2d99';ctx.fill();
}
function stool(ctx,p,x,z,seat=false){
 shadow(ctx,p,x,z,.42);
 slab(ctx,p,x-.21,z-.195,0,.42,.39,.30,seat?['#53434e','#3d394b','#9b7773','#987884']:['#65505b','#413c4b','#ac8477','#8f7182']);
}
function label(ctx,p,t,txt,color,s=11){
 const [x,y]=p(t);
 ctx.font='700 '+s+'px system-ui';ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(txt,x,y);
}
function singer(ctx,p,[x,z],i){
 const [u,v]=p(X(x,z,1.43)),[a,b]=p(X(x,z,.04));
 const coat=['#cea989','#8cbcac','#b7a7d1'][i],r=clamp(Math.abs(p(X(x+.30,z,1.43))[0]-u),4.1,8.9);
 shadow(ctx,p,x,z,.43);ctx.lineWidth=.8;
 polygon(ctx,pt=>pt,[[u-r*.55,v+r],[u-r,v+1.4*r],[a-r*.85,b],[a+r*.85,b],[u+r,v+1.4*r],[u+r*.55,v+r]],coat,'#f2dfcc');
 ctx.beginPath();ctx.arc(u,v,r,0,Math.PI*2);ctx.fillStyle=coat;ctx.fill();ctx.strokeStyle='#f5decd';ctx.stroke();
 label(ctx,pt=>pt,[u,v],['甲','乙','丙'][i],'#231f2d',r>6.3?9:8);
}
function architecture(ctx,p,w,h){
 const mist=ctx.createLinearGradient(0,0,0,h);
 mist.addColorStop(0,'#202133');mist.addColorStop(.52,'#423647');mist.addColorStop(1,'#222530');
 ctx.fillStyle=mist;ctx.fillRect(0,0,w,h);
 const fog=ctx.createRadialGradient(w*.5,h*.28,3,w*.53,h*.43,w*.53);
 fog.addColorStop(0,'#c58d6546');fog.addColorStop(1,'#d2a07100');ctx.fillStyle=fog;ctx.fillRect(0,0,w,h);
 floor(ctx,p,FLOOR.x0,0,MATERIALS.practice);floor(ctx,p,0,FLOOR.x1,MATERIALS.choir);
 wall(ctx,p,FLOOR.x0,0,MATERIALS.practice);wall(ctx,p,0,FLOOR.x1,MATERIALS.choir);
 for(const [x,m] of [[FLOOR.x0,MATERIALS.practice],[FLOOR.x1,MATERIALS.choir]]){
  polygon(ctx,p,[X(x,3.84),X(x,8.46),X(x,8.46,4.66),X(x,3.84,3.84)],m.wall,m.wallEdge);
  ctx.strokeStyle='#806476';ctx.lineWidth=.67;ctx.beginPath();
  for(let z=4.19;z<8.44;z+=.52){ctx.moveTo(...p(X(x,z,.06)));ctx.lineTo(...p(X(x,z,3.57)));}
  ctx.stroke();
 }
 const {half,near,far}=DIVIDER;
 // Break in this wall is the very same physical aperture used by floorAllows().
 slab(ctx,p,-half,far,0,half*2,8.47-far,2.75,['#443947','#514456','#9a7780','#ad7983']);
 slab(ctx,p,-half,FLOOR.z0,0,half*2,near-FLOOR.z0,2.13,['#4b3b4b','#544254','#95717e','#ae7d85']);
 for(const z of [near-.15,far]){
  slab(ctx,p,-.28,z,0,.56,.15,2.75,['#745967','#846477','#c8957d','#d7a88c']);
 }
 slab(ctx,p,-.28,near-.15,2.59,.56,far-near+.30,.16,['#715967','#7c5f6e','#c4977f','#d4a182']);
 const grip='#d4a87d';
 line(ctx,p,[X(-.53,near,.033),X(.53,near,.033),X(.53,far,.033),X(-.53,far,.033),X(-.53,near,.033)],grip,1.1);
 for(const x of [-5.51,-2.76,1.22,4.35,6.45])lamp(ctx,p,x,8.38,4.26,w,x<0?'#ffe0a86a':'#bcd5e568');
 lamp(ctx,p,0,3.54,2.55,w,'#ffe0a875');
 for(const y of [.17,.37]){
  const z=5.92+y*2;
  slab(ctx,p,.97,z,y-.12,5.85,.74,.12,['#614955','#523d55','#ac7d70','#c49581']);
 }
 // Lower timber piano desk, feet and a score stand identify the practice room.
 for(const x of [-5.3,-3.0])slab(ctx,p,x,6.55,0,.13,.35,.98,['#5d4654','#493c4c','#987064','#8d6976']);
 slab(ctx,p,-5.41,6.40,.97,2.62,.66,.22,['#423949','#342e3f','#8d6965','#b48274']);
 const rail=['#a49694','#6f666f','#e0c8af','#ae9893'];
 slab(ctx,p,-5.27,6.22,1.072,2.33,.24,.060,rail);
 for(let i=1;i<15;i++)line(ctx,p,[X(-5.27+i*.155,6.225,1.137),X(-5.27+i*.155,6.448,1.137)],'#544653',.70);
 polygon(ctx,p,[X(-4.41,6.77,1.22),X(-3.74,6.77,1.22),X(-3.76,6.82,1.61),X(-4.42,6.82,1.61)],'#cbb49d','#e8ccb0');
 stool(ctx,p,-4.14,5.80);for(const m of [MARKS.center,MARKS.right])stool(ctx,p,...m.pos,true);
 CHOIR.map((p,i)=>[p,i]).sort(([a],[b])=>b[1]-a[1]).forEach(([pt,i])=>singer(ctx,p,pt,i));
}
function markers(ctx,p,targets,state){
 const active=targets.filter(t=>t.enabled),here=p(X(...state.at,.13));
 // Stage overlay only: pads convey authored adjacency, never a pitch diagnosis or grade.
 if(!state.traveling)for(const t of active){
  ctx.save();ctx.setLineDash([3,5]);line(ctx,(x)=>x,[here,t.point],'#e4bc866b',1.16);ctx.restore();
 }
 for(const t of targets){
  if(t.current&&!state.traveling)continue;
  const [x,y]=t.point,r=t.enabled?10.7:4.2;
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=t.enabled?'#292f41':'#726475';ctx.fill();
  ctx.strokeStyle=t.enabled?'#f4cf9a':'#9a8890';ctx.lineWidth=t.enabled?1.5:.72;ctx.stroke();
  if(t.enabled)label(ctx,(v)=>v,t.point,t.n,'#f8e4bd',10);
 }
 ctx.beginPath();ctx.arc(...here,10,0,Math.PI*2);ctx.fillStyle='#f5ddae';ctx.fill();ctx.strokeStyle='#fff0d6';ctx.lineWidth=1.5;ctx.stroke();
 label(ctx,(v)=>v,here,'•','#292433',14);
 if(state.playing){
  const focus=p(X(...state.at,.4));
  ctx.beginPath();ctx.arc(...focus,16.5,0,Math.PI*2);ctx.strokeStyle='#acd8c8';ctx.lineWidth=1;ctx.stroke();
 }
}
function drawPracticePads(ctx,p,pads){
 for(const t of pads){
  const at=t.point,x=BENCH_PADS.find(([k])=>k===t.key)[1],r=t.radius*.79;
  line(ctx,(v)=>v,[p(X(x,6.37,1.16)),[at[0],at[1]+r*.7]],'#e9ba868c',1.02);
  ctx.beginPath();ctx.arc(...at,r,0,Math.PI*2);
  ctx.fillStyle=t.active?'#eac79b':'#353245';ctx.fill();
  ctx.strokeStyle=t.active?'#fff0d2':'#e2b88e';ctx.lineWidth=t.active?2.1:1.52;ctx.stroke();
  label(ctx,v=>v,at,t.key.toUpperCase(),t.active?'#2d2537':'#fff2d7',r>11?12:10);
 }
}
export function mountAnnex(canvas,move,arrow,preview=()=>{}){
 let ctx;
 try{ctx=canvas.getContext('2d',{alpha:false});}catch{/* native route stays available */}
 if(!ctx){canvas.dataset.renderer='unavailable';return null;}
 canvas.dataset.renderer='perspective';
 let state=null,press=null,suspended=false;
 function render(s=state){
  state=s;if(!s||canvas.hidden||suspended)return;
  const r=canvas.getBoundingClientRect(),w=r.width,h=r.height;
  if(!w||!h)return;
  const d=Math.min(devicePixelRatio||1,2,1600/w),a=Math.round(w*d),b=Math.round(h*d);
  if(canvas.width!==a)canvas.width=a;if(canvas.height!==b)canvas.height=b;
  ctx.setTransform(a/w,0,0,b/h,0,0);
  const p=camera(w,h,s.at);
  architecture(ctx,p,w,h);markers(ctx,p,stageTargets(w,h,s.at,s.current,s.traveling),s);
  drawPracticePads(ctx,p,practiceTargets(w,h,s));
 }
 function locate(e){
  if(!state||state.traveling||suspended)return null;
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  let near=null,best=Infinity;
  for(const t of [...stageTargets(r.width,r.height,state.at,state.current),...practiceTargets(r.width,r.height,state)]){
   if(!t.enabled)continue;
   const d=Math.hypot(t.point[0]-x,t.point[1]-y);
   if(d<t.radius&&d<best){best=d;near=t.id;}
  }
  return near;
 }
 const exceeds=e=>Math.hypot(e.clientX-press.x,e.clientY-press.y)>10;
 canvas.addEventListener('pointerdown',e=>{
  press=null;if(e.isPrimary===false||e.button!==0)return;
  const place=locate(e);if(place)press={place,p:e.pointerId,x:e.clientX,y:e.clientY};
 });
 canvas.addEventListener('pointermove',e=>{if(press?.p===e.pointerId&&exceeds(e))press=null;});
 for(const type of ['pointercancel','pointerleave'])canvas.addEventListener(type,e=>{if(press?.p===e.pointerId)press=null;});
 canvas.addEventListener('pointerup',e=>{
  if(press?.p!==e.pointerId)return;
  const place=!exceeds(e)&&locate(e)===press.place?press.place:null;press=null;
  if(place==='reed-a'||place==='reed-b')preview(place.at(-1));else if(place)move(place);
 });
 canvas.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing||e.repeat||!['ArrowLeft','ArrowRight'].includes(e.key))return;
  e.preventDefault();arrow(e.key==='ArrowRight');
 });
 if(typeof ResizeObserver==='function')new ResizeObserver(()=>render()).observe(canvas);
 else window.addEventListener('resize',()=>render());
 return {render,suspend(){suspended=true;press=null;},resume(){suspended=false;}};
}
