import {ROLES} from './stem-null-studio-model.js';

const v=(x,y,z)=>[x,y,z];
const clamp=(n,l,h)=>Math.max(l,Math.min(h,n));
function project(w,h){
 const f=Math.min(w*.63,h*1.05),a=-.22,s=Math.sin(a),c=Math.cos(a);
 return ([x,y,z])=>{
  const d=9.1+z*c+x*s,k=f/d;
  return [w*.51+(x*c-z*s)*k,h*.655+(z*.44-y)*k,d];
 };
}
const rectangle=(x,z,w,d,y)=>[v(x,y,z),v(x+w,y,z),v(x+w,y,z+d),v(x,y,z+d)];
const centers=c=>[...c.sources.map((s,i)=>({id:s.id,kind:'source',x:-3.8,z:.35+i*1.13,label:'盒 '+(i+1),hue:'#f6cc92'})),
 ...c.roles.map((r,i)=>({id:r,kind:'role',x:1.35,z:.35+i*1.13,label:ROLES[r].name,hue:ROLES[r].hue}))];
export function padPoints(w,h,c){
 const p=project(w,h);
 return centers(c).map(t=>{
  const pts=rectangle(t.x,t.z,2.12,.69,.50).map(p),[x,y]=p(v(t.x+1.06,.50,t.z+.345));
  return {...t,pts,cx:x,cy:y};
 });
}
function fitAt(a,b,n){return Math.max(0,Math.min(1,(n-a)/(b-a)));}
function path(ctx,pts,close=false){
 ctx.beginPath();
 pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
 if(close)ctx.closePath();
}
function face(ctx,pts,color,outline){
 path(ctx,pts,true);ctx.fillStyle=color;ctx.fill();
 if(outline){ctx.strokeStyle=outline;ctx.stroke();}
}
function inside(pts,x,y){
 let yes=false;
 for(let i=0,j=pts.length-1;i<pts.length;j=i++){
  const [ax,ay]=pts[i],[bx,by]=pts[j];
  if((ay>y)!==(by>y)&&x<(bx-ax)*(y-ay)/(by-ay)+ax)yes=!yes;
 }
 return yes;
}
export function mountStemScene(canvas,select){
 const ctx=canvas.getContext('2d');if(!ctx)return null;
 const win=canvas.ownerDocument.defaultView;
 let state=null,rect=null,pads=[];
 canvas.dataset.renderer='perspective';
 function draw(){
  if(!state)return;const {fixture:c,plan,selected,frame}=state;
  rect=canvas.getBoundingClientRect();
  const w=rect.width||1,h=rect.height||1,dpr=clamp(win.devicePixelRatio||1,1,2);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const p=project(w,h),shade=ctx.createLinearGradient(0,0,w,h);
  shade.addColorStop(0,'#172a33');shade.addColorStop(.47,'#325157');shade.addColorStop(1,'#102229');
  ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
  const lava=ctx.createRadialGradient(w*.49,h*.33,12,w*.5,h*.49,w*.49);
  lava.addColorStop(0,c.id==='guide'?'#c9a5423e':'#cabbf846');lava.addColorStop(1,'#25434800');
  ctx.fillStyle=lava;ctx.fillRect(0,0,w,h);
  ctx.lineWidth=1;
  for(let z=-3.3;z<=4;z+=.5){
   path(ctx,[p(v(-6.6,0,z)),p(v(6.6,0,z))]);ctx.strokeStyle='#a1c2c322';ctx.stroke();
  }
  for(let x=-6.4;x<=6.5;x+=.45){
   path(ctx,[p(v(x,0,-3.3)),p(v(x,0,4))]);ctx.strokeStyle='#c5c3a325';ctx.stroke();
  }
  const z=-2.1,screen=(x,y)=>p(v(x,1.02+(y-1.02)*.65,z));
  const panel=(a,b,u,t,color,outline)=>face(ctx,[screen(a,b),screen(u,b),screen(u,t),screen(a,t)],color,outline);
  panel(-3.95,1.01,3.96,3.45,'#253841','#9fb1ae7a');
  panel(-3.8,1.17,3.8,3.27,c.id==='guide'?'#3c2e29':'#2c2e4a','#bca67b');
  // Fixed mock picture: platform, moving light, and two keyed destinations.
  panel(-3.8,1.22,3.8,1.44,c.id==='guide'?'#76604b':'#4f5b7f');
  const [a,b]=c.shots.map(x=>x.frame),x=frame<a?-2.45+fitAt(0,a,frame)*2.3
   :frame<b?-.15+fitAt(a,b,frame)*2.05:1.9+fitAt(b,c.frames,frame)*.42;
  const f=c.gates.some(g=>frame>=g.from&&frame<g.to),lit=c.shots.some(s=>Math.abs(frame-s.frame)<=2);
  panel(-2.85,1.44,-2.44,2.42,'#5f5b54','#afa597');
  panel(2.32,1.44,2.77,2.67,'#555d70','#afbbb8');
  panel(x-.27,1.50,x+.27,1.91,lit?'#fff2ad':c.id==='guide'?'#c78f5c':'#b4b3ef');
  panel(x-.20,1.81,x+.16,1.89,'#fff3e8');
  const fx=frame/c.frames*7.5-3.75;
  panel(-3.75,1.07,3.75,1.14,'#2a3441');
  for(const g of c.gates)panel(g.from/c.frames*7.5-3.75,1.07,g.to/c.frames*7.5-3.75,1.14,'#aecef1');
  panel(fx-.05,1.03,fx+.05,1.17,'#fff4bd');
  const [sx,sy]=screen(-3.65,3.03);
  ctx.font='700 '+clamp(w*.023,10,16)+'px system-ui';ctx.fillStyle=f?'#afe6f8':'#eadbb4';
  ctx.fillText((f?'静场 ':'锁定画轨 ')+'F '+String(Math.round(frame)).padStart(3,'0'),Math.max(12,sx),Math.max(26,sy));
  pads=padPoints(w,h,c);
  for(const r of c.roles){
   const src=pads.find(u=>u.kind==='source'&&u.id===plan[r]?.source);
   const to=pads.find(u=>u.kind==='role'&&u.id===r);
   if(!src||!to)continue;
   ctx.beginPath();ctx.moveTo(src.cx,src.cy-3);ctx.bezierCurveTo(w*.48,src.cy-35,w*.49,to.cy-31,to.cx,to.cy-3);
   ctx.strokeStyle=ROLES[r].hue;ctx.lineWidth=2.6;ctx.stroke();ctx.lineWidth=1;
  }
  for(const t of pads){
   const active=t.kind==='source'&&selected===t.id;
   const linked=t.kind==='role'&&Boolean(plan[t.id]?.source);
   face(ctx,[v(t.x,.50,t.z+.69),v(t.x+2.12,.50,t.z+.69),v(t.x+2.12,.11,t.z+.69),v(t.x,.11,t.z+.69)].map(p),'#14262e','#586f6f');
   face(ctx,t.pts,active?'#907346':linked?'#476768':'#2c444b',active?'#ffe4ae':t.hue);
   ctx.font='750 '+clamp(w*.019,9,13)+'px system-ui';ctx.textAlign='center';
   ctx.fillStyle=active?'#fff7df':t.hue;ctx.fillText(t.label,t.cx,t.cy+4);ctx.textAlign='start';
  }
 }
 function click(e){
  if(!rect)return;
  const x=e.clientX-rect.left,y=e.clientY-rect.top;
  const t=pads.find(t=>inside(t.pts,x,y));if(t)select(t.kind,t.id);
 }
 canvas.addEventListener('click',click);
 const ro=typeof win.ResizeObserver==='function'?new win.ResizeObserver(draw):null;
 if(ro)ro.observe(canvas);else win.addEventListener('resize',draw);
 return {render(next){state=next;draw();},dispose(){ro?.disconnect();canvas.removeEventListener('click',click);win.removeEventListener('resize',draw);}};
}
