const eye=[1.25,5.9,-15],target=[0,2.8,2.3],zBoard=-2;
const dot=(a,b)=>a.reduce((t,v,i)=>t+v*b[i],0),unit=v=>v.map(n=>n/Math.hypot(...v));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const forward=unit(target.map((n,i)=>n-eye[i])),right=unit(cross([0,1,0],forward)),up=cross(forward,right);
export function project(w,h,point){
 const v=point.map((n,i)=>n-eye[i]),s=Math.min(w/15.4,h/11.5)*Math.hypot(...eye)/Math.max(2,dot(v,forward));
 return [w*.50+s*dot(v,right),h*.56-s*dot(v,up)];
}
export const cellPoint=(i,n)=>[-4.62+i*1.32,.62+n*.72,zBoard];

export function mountWorkshop(canvas,fallback,edit){
 let g;
 try{g=canvas.getContext('2d');}catch{/* native controls */}
 if(!g){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
 const layer=document.createElement('canvas'),bg=layer.getContext('2d');
 let w=0,h=0,dpr=1,c,draft=[],active=null,stops=[];
 const p=point=>project(w,h,point);
 function poly(ctx,points,ink,line=0){
  ctx.beginPath();for(const [i,pt] of points.entries()){const a=p(pt);if(i)ctx.lineTo(...a);else ctx.moveTo(...a);}
  if(line){ctx.lineWidth=line;ctx.strokeStyle=ink;ctx.lineJoin='round';ctx.lineCap='round';ctx.stroke();}
  else {ctx.closePath();ctx.fillStyle=ink;ctx.fill();}
 }
 function light(ctx,point,size,ink){
  const [x,y]=p(point),grad=ctx.createRadialGradient(x,y,0,x,y,size);
  grad.addColorStop(0,ink);grad.addColorStop(1,'transparent');ctx.fillStyle=grad;ctx.fillRect(x-size,y-size,size*2,size*2);
 }
 function rectangle(x1,y1,x2,y2,z){return [[x1,y1,z],[x2,y1,z],[x2,y2,z],[x1,y2,z]];}
 function write(ctx,point,txt,color,font){
  ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='700 '+font+'px ui-monospace,monospace';ctx.fillText(txt,...p(point));
 }
 function floor(ctx){
  const grad=ctx.createLinearGradient(0,0,0,h);
  grad.addColorStop(0,'#141725');grad.addColorStop(.56,'#3e394d');grad.addColorStop(1,'#1f2b39');
  ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  for(let i=0;i<101;i++){
   const x=((i*197.674)%1000)/1000*w,y=((i*369.09)%1000)/1000*h;
   ctx.fillStyle=i%7===0?'#c7a98959':'#dabac226';ctx.fillRect(x,y,i%7===0?1.45:.7,i%7===0?1.45:.7);
  }
  poly(ctx,[[-18,0,-10],[18,0,-10],[18,0,11],[-18,0,11]],'#273443');
  for(let i=-17;i<18;i+=.76)poly(ctx,[[i,.01,-9],[i,.01,11]],'#7e8c9d40',.6);
  for(let z=-9;z<11;z+=.68)poly(ctx,[[-17,.01,z],[17,.01,z]],'#7e8c9d40',.6);
  for(const x of [-6.4,6.4]){
   poly(ctx,rectangle(x-.27,.1,x+.27,9,4),'#313248');
   poly(ctx,[[x-.28,.1,3.99],[x-.28,8.93,3.99]],'#ba9dbc70',1.2);
   light(ctx,[x,8.1,3.75],Math.max(32,w*.15),'#f7b88751');
   poly(ctx,[[x-.20,8.29,3.92],[x+.21,8.29,3.92]],'#ffe1b6',2);
  }
  poly(ctx,[[-6.4,8.96,4],[-3.8,9.99,4],[3.8,9.99,4],[6.4,8.96,4]],'#c79baa91',1.6);
  poly(ctx,rectangle(-5.39,.12,5.39,6.2,zBoard+.47),'#101d2d');
  poly(ctx,[[-5.39,.12,zBoard+.47],[-5.18,.06,zBoard],[5.18,.06,zBoard],[5.39,.12,zBoard+.47]],'#5b687b');
  poly(ctx,[[-5.39,.12,zBoard+.47],[-5.18,.06,zBoard],[-5.18,6.02,zBoard],[-5.39,6.2,zBoard+.47]],'#425368');
  poly(ctx,[[-5.39,6.2,zBoard+.47],[5.39,6.2,zBoard+.47],[5.18,6.02,zBoard],[-5.18,6.02,zBoard]],'#68758b');
  poly(ctx,rectangle(-5.18,.06,5.18,6.02,zBoard),'#1d2a3b');
  poly(ctx,[...rectangle(-5.18,.06,5.18,6.02,zBoard),[-5.18,.06,zBoard]],'#859ca9',1.2);
  for(let n=0;n<8;n++)poly(ctx,[[-4.9,cellPoint(0,n)[1],zBoard],[4.9,cellPoint(7,n)[1],zBoard]],n===0||n===7?'#84a1b26a':'#68889849',.6);
  for(let i=0;i<8;i++)poly(ctx,[[cellPoint(i,0)[0],.31,zBoard],[cellPoint(i,7)[0],5.83,zBoard]],i%2===0?'#b4b6ad8c':'#66869a90',i%2===0?1:.7);
 }
 function wing(x,label,on){
  const z=4.16,y=6.4,outer=rectangle(x-2.74,y-.20,x+2.74,y+2.33,z);
  poly(g,rectangle(x-2.78,y-.26,x+2.78,y+2.41,z+.36),'#555068');
  poly(g,outer,on?'#514354':'#2f3447');poly(g,[...outer,outer[0]],on?'#ffe5aa':'#b0a5be',on?1.75:.85);
  const point=(i,n)=>[x-2.22+i*.638,y+.22+n*.202,z-.02],line=[];
  for(let i=0;i<8;i++){
   const n=c?.a[i];const [px,py]=p(point(i,0));
   g.fillStyle='#b3aaba66';g.fillRect(px-.5,py,1,3);
   if(n!=null)line.push(point(i,n));
  }
  if(line.length>1)poly(g,line,'#f5cd9b9a',1.2);
  for(const q of line){
   const [px,py]=p(q);g.beginPath();g.arc(px,py,Math.max(2,w*.0055),0,Math.PI*2);
   g.fillStyle='#ffd9a5';g.fill();
  }
  write(g,[x,y+1.96,z],label,'#ffe8c4',Math.max(9,Math.min(14,w*.027)));
 }
 function draw(){
  if(!w||!h)return;
  g.setTransform(dpr,0,0,dpr,0,0);
  if(bg)g.drawImage(layer,0,0,w,h);else floor(g);
  wing(-3.16,'A / 主题',active==='A');wing(3.16,'A / 回归',active==='return');
  stops=[];const line=[];
  for(let i=0;i<8;i++){
   for(let n=0;n<8;n++){
    const q=cellPoint(i,n),[x,y]=p(q),set=draft[i]===n;
    if(set){light(g,q,Math.max(10,w*.038),'#9ad9b87c');line.push(q);}
    g.beginPath();g.arc(x,y,set?Math.max(3.8,w*.008):Math.max(1.25,w*.0029),0,Math.PI*2);
    g.fillStyle=set?'#d1ffcf':n===0||n===7?'#a3bdbf':'#72939e';g.fill();
    if(set){g.strokeStyle='#fff7c4';g.lineWidth=1;g.stroke();}
    stops.push({i,n,x,y});
   }
   write(g,[cellPoint(i,0)[0],.26,zBoard],i%2===0?String(i/2+1):'+','#cfdbde',Math.min(13,w*.033));
  }
  if(line.length>1)poly(g,line,'#b2fac888',1.25);
  write(g,[0,-.27,zBoard-.12],'B / 你的对比段',active==='B'?'#d5ffce':'#d0e3ea',Math.max(10,Math.min(17,w*.035)));
  if(active==='B')poly(g,[[-5.18,.06,zBoard],[-5.18,6.02,zBoard],[5.18,6.02,zBoard],[5.18,.06,zBoard]],'#c8f4d1',1.8);
 }
 function resize(){
  const box=canvas.getBoundingClientRect();w=box.width;h=box.height;if(!w||!h)return;
  dpr=Math.max(1,Math.min(2,devicePixelRatio||1));
  canvas.width=layer.width=Math.round(w*dpr);canvas.height=layer.height=Math.round(h*dpr);
  if(bg){bg.setTransform(dpr,0,0,dpr,0,0);floor(bg);}
  draw();
 }
 canvas.addEventListener('click',e=>{
  const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
  let best,dist=1;
  for(const s of stops){
   const v=Math.hypot((s.x-x)/Math.max(13,w*.044),(s.y-y)/Math.max(10,h*.031));
   if(v<dist){dist=v;best=s;}
  }
  if(best)edit(best.i,best.n);
 });
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
 resize();return {paint(study,values,section){c=study;draft=values;active=section;draw();}};
}
