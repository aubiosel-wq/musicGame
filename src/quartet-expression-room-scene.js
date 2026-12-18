import {PARTS,ARTS,section} from './quartet-expression-room-model.js';
const eye=[1.6,8.6,-16.5],aim=[0,1.45,1],dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(aim.map((n,i)=>n-eye[i])),r=unit(cross([0,1,0],f)),u=cross(f,r);
export function project(w,h,xyz){
 const v=xyz.map((n,i)=>n-eye[i]),s=Math.min(w/16,h/10.35)*Math.hypot(...eye)/Math.max(2,dot(v,f));
 return [w*.5+s*dot(v,r),h*.55-s*dot(v,u)];
}
const xs=[-4.92,-1.64,1.64,4.92],zs=[2.26,-.93],ys=[2.02,1.66];
export const deskPoint=(p,z)=>[xs[p],ys[z],zs[z]];
export const leverPoint=art=>[xs[Object.keys(ARTS).indexOf(art)],1.03,-4.08];
export function mountQuartet(canvas,fallback,select){
 let g;try{g=canvas.getContext('2d');}catch{/* native controls */}
 if(!g){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
 const layer=document.createElement('canvas'),bg=layer.getContext('2d');
 let w=0,h=0,d=1,piece,draft,part=0,phrase=0,hits=[];
 const p=a=>project(w,h,a);
 function poly(ctx,pts,col,width=0){
  ctx.beginPath();pts.map(p).forEach((a,i)=>i?ctx.lineTo(...a):ctx.moveTo(...a));
  if(width){ctx.strokeStyle=col;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
  else{ctx.closePath();ctx.fillStyle=col;ctx.fill();}
 }
 function box(ctx,x,y,z,a,b,e,pal){
  const q=[[x-a,y,z-e],[x+a,y,z-e],[x+a,y,z+e],[x-a,y,z+e]],t=q.map(([x,y,z])=>[x,y+b,z]);
  poly(ctx,[q[0],q[1],t[1],t[0]],pal[1]);poly(ctx,[q[1],q[2],t[2],t[1]],pal[2]);poly(ctx,t,pal[0]);
 }
 function glow(ctx,at,s,col){
  const [x,y]=p(at),a=ctx.createRadialGradient(x,y,0,x,y,s);
  a.addColorStop(0,col);a.addColorStop(1,'transparent');ctx.fillStyle=a;ctx.fillRect(x-s,y-s,s*2,s*2);
 }
 function words(ctx,at,t,col,sz){
  ctx.fillStyle=col;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 '+sz+'px ui-monospace,sans-serif';ctx.fillText(t,...p(at));
 }
 function instrument(ctx,x,y,z,tone,p){
  const coordinates=[[-.73,.15],[-.97,.44],[-.69,.91],[-.34,1.03],[-.51,1.36],[-.30,1.64],[.30,1.64],[.51,1.36],[.34,1.03],[.69,.91],[.97,.44],[.73,.15],[.34,0],[-.34,0]];
  const size=p===3?1.08:p===2?.83:.72;
  const board=points=>points.map(([a,b])=>[x+a*size,y+b*size,z]);
  poly(ctx,board(coordinates),tone);
  poly(ctx,board([[-.14,1.43],[.14,1.43],[.10,2.42],[-.1,2.42]]),'#483443');
  poly(ctx,board([[0,.24],[0,2.45]]),'#fde0b3',1.1);
  poly(ctx,board([[-.45,.66],[.47,.66]]),'#4f3b4c',1.15);
  poly(ctx,board([[-.54,.74],[-.67,.52]]),'#775449',1);
  poly(ctx,board([[.52,.74],[.65,.51]]),'#775449',1);
 }
 function chamber(ctx){
  const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#211d31');sky.addColorStop(.53,'#63515c');sky.addColorStop(1,'#413b4e');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  poly(ctx,[[-15,0,-9],[15,0,-9],[15,0,10],[-15,0,10]],'#473f4c');
  for(let x=-14;x<15;x+=.76)poly(ctx,[[x,.01,-9],[x,.01,10]],'#ab908765',.72);
  for(let z=-9;z<10;z+=.61)poly(ctx,[[-15,.01,z],[15,.01,z]],'#ad8e8264',.64);
  for(const x of [-7.1,7.1]){
   box(ctx,x,.035,4.52,.23,6.77,.33,['#c1a293','#6b5865','#8b737c']);
   glow(ctx,[x,5.29,4.07],Math.max(21,w*.17),'#f9b98670');
   poly(ctx,[[x,4.81,4.14],[x,5.74,4.14]],'#ffd9b2',1.8);
  }
  poly(ctx,[[-7.1,6.8,4.52],[-5.1,7.84,4.52],[0,8.54,4.52],[5.1,7.84,4.52],[7.1,6.8,4.52]],'#e3aa9eaa',1.35);
  for(const z of [0,1]){
   box(ctx,0,.05,zs[z],6.51,ys[z]-.56,1.29,['#9b7880','#5c4e60','#735d6f']);
   box(ctx,0,ys[z]-.5,zs[z],6.68,.15,1.35,['#b99a93','#876a70','#9c7b7d']);
   for(const [i,x] of xs.entries()){
    box(ctx,x,ys[z]-.35,zs[z]+.22,1.28,.27,.64,['#64586e','#4d475a','#5f5268']);
    instrument(ctx,x,ys[z]-.02,zs[z]+.93,PARTS[i].color,i);
   }
  }
  box(ctx,0,.05,-4.07,6.55,.81,.83,['#786377','#4f4559','#6a5366']);
 }
 function draw(){
  if(!w||!h)return;
  g.setTransform(d,0,0,d,0,0);if(bg)g.drawImage(layer,0,0,w,h);else chamber(g);
  const sh=section(draft,part,phrase),font=Math.max(9,Math.min(15,w*.033));hits=[];
  for(const z of [0,1])for(const i of [0,1,2,3]){
   const at=deskPoint(i,z),[x,y,z0]=at,a=section(draft,i,z),sel=i===part&&z===phrase,lead=piece?.leads[z]===i;
   if(sel)glow(g,at,Math.max(12,w*.089),'#fce3ce9b');
   box(g,x,y-.16,z0,1.23,.16,.57,sel?['#ffe0b6','#9f7c72','#b68f78']:['#bca4a1','#7e687b','#987f84']);
   const t=['I','II','中','低'][i];
   words(g,[x,y,z0+.19],(z?'B':'A')+' '+t+' '+ARTS[a.art].mark,sel?'#302b36':'#3b2d40',font);
   if(lead)words(g,[x,y+.14,z0-.36],'主题','#4b3142',Math.max(8,font*.76));
   hits.push({kind:'desk',a:i,b:z,q:p(at),sx:Math.max(19,w*.075),sy:Math.max(13,h*.061)});
  }
  for(const art of Object.keys(ARTS)){
   const at=leverPoint(art),[x,y,z]=at,on=sh.art===art;
   box(g,x,y-.17,z,1.21,.17,.48,on?['#d8eac0','#7e8b76','#87977c']:['#a59da9','#6e667b','#8e8194']);
   words(g,at,ARTS[art].mark+' '+['原','短','持','连'][Object.keys(ARTS).indexOf(art)],'#2c2635',font);
   hits.push({kind:'art',a:art,q:p(at),sx:Math.max(20,w*.075),sy:Math.max(13,h*.051)});
  }
 }
 function resize(){
  const a=canvas.getBoundingClientRect();w=a.width;h=a.height;if(!w||!h)return;
  d=Math.max(1,Math.min(2,devicePixelRatio||1));
  canvas.width=layer.width=Math.round(w*d);canvas.height=layer.height=Math.round(h*d);
  if(bg){bg.setTransform(d,0,0,d,0,0);chamber(bg);}draw();
 }
 canvas.addEventListener('click',e=>{
  const a=canvas.getBoundingClientRect(),x=e.clientX-a.left,y=e.clientY-a.top;
  let best,dist=1;for(const hit of hits){
   const d=Math.hypot((hit.q[0]-x)/hit.sx,(hit.q[1]-y)/hit.sy);
   if(d<dist){dist=d;best=hit;}
  }if(best)select(best.kind,best.a,best.b);
 });
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
 resize();return {paint(c,a,i,j){piece=c;draft=a;part=i;phrase=j;draw();}};
}
