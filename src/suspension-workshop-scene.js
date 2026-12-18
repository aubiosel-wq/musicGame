import {pool,note} from './suspension-workshop-model.js';
const eye=[1.35,5.2,-16.2],aim=[0,2.45,1.2],dot=(a,b)=>a.reduce((r,n,i)=>r+n*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(aim.map((n,i)=>n-eye[i])),r=unit(cross([0,1,0],f)),u=cross(f,r);
export function project(w,h,xyz){
 const a=xyz.map((n,i)=>n-eye[i]),s=Math.min(w/15,h/9.9)*Math.hypot(...eye)/Math.max(dot(a,f),2);
 return [w*.5+s*dot(a,r),h*.58-s*dot(a,u)];
}
const xs=[-4.25,0,4.25],zs=[.9,-.3,.9];
export const notePoint=(i,n)=>[xs[i],1.22+n*.69,zs[i]];
export const tiePoint=[-2.15,.88,-1.9];
export function mountBridge(canvas,fallback,edit){
 let g;try{g=canvas.getContext('2d');}catch{/* native controls */}
 if(!g){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
 const layer=document.createElement('canvas'),bg=layer.getContext('2d');
 let w=0,h=0,d=1,c,s,hits=[];
 const p=xyz=>project(w,h,xyz);
 function poly(ctx,pts,col,width=0){
  ctx.beginPath();pts.map(p).forEach((a,i)=>i?ctx.lineTo(...a):ctx.moveTo(...a));
  if(width){ctx.strokeStyle=col;ctx.lineWidth=width;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
  else{ctx.closePath();ctx.fillStyle=col;ctx.fill();}
 }
 function box(ctx,x,y,z,a,b,e,pal){
  const pts=[[x-a,y,z-e],[x+a,y,z-e],[x+a,y,z+e],[x-a,y,z+e]],top=pts.map(([x,y,z])=>[x,y+b,z]);
  poly(ctx,[pts[0],pts[1],top[1],top[0]],pal[1]);poly(ctx,[pts[1],pts[2],top[2],top[1]],pal[2]);poly(ctx,top,pal[0]);
 }
 function glow(ctx,loc,k,ink){
  const [x,y]=p(loc),q=ctx.createRadialGradient(x,y,0,x,y,k);
  q.addColorStop(0,ink);q.addColorStop(1,'transparent');ctx.fillStyle=q;ctx.fillRect(x-k,y-k,k*2,k*2);
 }
 function words(ctx,loc,t,ink,sz){
  ctx.font='700 '+sz+'px ui-monospace,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=ink;ctx.fillText(t,...p(loc));
 }
 function architecture(ctx){
  const q=ctx.createLinearGradient(0,0,0,h);q.addColorStop(0,'#172740');q.addColorStop(.52,'#4e5c78');q.addColorStop(1,'#2a4056');
  ctx.fillStyle=q;ctx.fillRect(0,0,w,h);
  for(let i=0;i<70;i++){ctx.fillStyle=i%8?'#829db97c':'#ffe3ad93';ctx.fillRect(w*(i*.7539%1),h*.74*(i*.12931%1),i%8?.6:1.45,i%8?.6:1.45);}
  poly(ctx,[[-16,-.047,-11],[16,-.047,-11],[16,-.047,9],[-16,-.047,9]],'#2f4358');
  for(let x=-13;x<14;x+=.8)poly(ctx,[[x,-.04,-9],[x,-.04,8]],'#829bad59',.7);
  for(let z=-9;z<9;z+=.69)poly(ctx,[[-14,-.04,z],[14,-.04,z]],'#829bad59',.7);
  for(const i of [0,2,1]){
   const x=xs[i],z=zs[i],body=i===1?['#717a9c','#455771','#596b86']:['#687a93','#43586e','#526780'];
   box(ctx,x,.01,z,1.46,.43,1.03,['#a18b83','#5a6578','#775f72']);
   box(ctx,x,.43,z+.42,1.17,5.82,.70,body);
   box(ctx,x,6.25,z+.42,1.34,.14,.80,['#dfb699','#79677c','#9b7886']);
   for(let n=0;n<8;n++){
    const y=notePoint(i,n)[1];
    box(ctx,x,y-.19,z-.025,1.00,.075,.23,['#899ba8','#5a728d','#78809a']);
    poly(ctx,[[x-.85,y-.08,z-.27],[x+.85,y-.08,z-.27]],'#beccd965',1.1);
   }
   words(ctx,[x,6.51,z+.12],['准备','新小节强拍','解决'][i],'#ffedcf',Math.max(10,Math.min(15,w*.031)));
  }
  const run=[[-5.1,.52,-1.9],[-3,.70,-1.9],[-.5,.70,-1.9],[4.65,.52,-1.9]];
  poly(ctx,run,'#cfb49788',1.4);
  poly(ctx,[[-2.15,.03,4.7],[-2.15,6.3,4.7]],'#fad3a784',1.3);
  glow(ctx,[-2.15,5.3,4.61],Math.max(19,w*.12),'#fcd9aa53');
 }
 function draw(){
  if(!w||!h)return;
  g.setTransform(d,0,0,d,0,0);if(bg)g.drawImage(layer,0,0,w,h);else architecture(g);
  hits=[];
  const bank=c?pool(c):[],font=Math.max(9,Math.min(14,w*.030));
  const selections=s?.notes??[];
  for(const i of [0,2,1]){
   for(let n=0;n<8;n++){
    const q=notePoint(i,n),[x,y]=p(q),sel=selections[i]===bank[n]&&bank[n]!=null;
    if(sel)glow(g,q,Math.max(w*.066,13),'#c9fbe298');
    g.beginPath();g.arc(x-w*.016,y,sel?Math.max(3,w*.006):Math.max(1.8,w*.004),0,Math.PI*2);
    g.fillStyle=sel?'#d6ffcb':'#a5c1cf';g.fill();
    if(c)words(g,[q[0]+.35,q[1],q[2]],note(c,bank[n]),sel?'#f5ffe6':'#e0e9ee',font);
    hits.push({i,n,x,y});
   }
  }
  const a=bank.indexOf(selections[0]),b=bank.indexOf(selections[1]),e=bank.indexOf(selections[2]);
  if(a>=0&&b>=0){
   const [x,y,z]=notePoint(0,a),[a2,b2,z2]=notePoint(1,b);
   if(s.tie&&a===b){
    const line=Array.from({length:17},(_,k)=>{
     const t=k/16;return [x+(a2-x)*t,y+Math.sin(t*Math.PI)*.34,z+(z2-z)*t-.17];
    });
    poly(g,line,'#bff6cf',2.6);
   }else{
    g.setLineDash([4,4]);poly(g,[[x,y,z-.17],[a2,b2,z2-.17]],'#dcc6a590',1.1);g.setLineDash([]);
   }
  }
  if(b>=0&&e>=0)poly(g,[notePoint(1,b),notePoint(2,e)],'#bfdfea',1.65);
  const [x,y,z]=tiePoint;
  box(g,x,y-.12,z,1.36,.12,.41,s?.tie?['#b8dbbf','#606f69','#7d8a79']:['#877f8a','#5b5763','#716773']);
  words(g,tiePoint,s?.tie?'延音线：开':'延音线：关',s?.tie?'#293d3e':'#fff1e2',font);
  if(c){
   words(g,[-4.25,.44,-2.6],'低音 '+note(c,c.bass[0]),'#ffe8bd',font);
   words(g,[2.43,.44,-2.6],'低音 '+note(c,c.bass[1])+' 保持','#ffe8bd',font);
  }
 }
 function resize(){
  const b=canvas.getBoundingClientRect();w=b.width;h=b.height;if(!w||!h)return;
  d=Math.min(2,Math.max(1,devicePixelRatio||1));canvas.width=layer.width=Math.round(w*d);canvas.height=layer.height=Math.round(h*d);
  if(bg){bg.setTransform(d,0,0,d,0,0);architecture(bg);}draw();
 }
 canvas.addEventListener('click',e=>{
  const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top,[a,t]=p(tiePoint);
  if(Math.abs(a-x)<Math.max(20,w*.112)&&Math.abs(t-y)<Math.max(10,h*.03)){edit('tie');return;}
  let best,dist=1;for(const hit of hits){
   const v=Math.hypot((hit.x-x)/Math.max(16,w*.062),(hit.y-y)/Math.max(9,h*.034));
   if(v<dist){dist=v;best=hit;}
  }
  if(best)edit(best.i,best.n);
 });
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
 resize();return {paint(study,draft){c=study;s=draft;draw();}};
}
