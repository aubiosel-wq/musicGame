import {fit} from './sync-conform-lab-model.js';
const eye=[1.5,8.8,-17.1],center=[0,2,1.1],dot=(a,b)=>a.reduce((q,n,i)=>q+n*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(center.map((n,i)=>n-eye[i])),r=unit(cross([0,1,0],f)),u=cross(f,r);
export function project(w,h,pt){
 const a=pt.map((n,i)=>n-eye[i]),s=Math.min(w/15.9,h/10.25)*Math.hypot(...eye)/Math.max(2,dot(a,f));
 return [w*.5+s*dot(a,r),h*.53-s*dot(a,u)];
}
const xs=t=>-6.14+t*.72,rows=[{z:3.04,y:3.20},{z:-.18,y:1.99},{z:-3.58,y:.94}];
export const eventPoint=(i,t)=>[xs(t),rows[i].y,rows[i].z];
export function mountConform(canvas,fallback,select){
 let g;try{g=canvas.getContext('2d');}catch{/* native fallback */}
 if(!g){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
 const layer=document.createElement('canvas'),bg=layer.getContext('2d');
 let w=0,h=0,d=1,c,choice,active=0,cursor=null,hits=[];
 const p=xyz=>project(w,h,xyz);
 function poly(ctx,pts,ink,stroke=0){
  ctx.beginPath();pts.map(p).forEach((a,i)=>i?ctx.lineTo(...a):ctx.moveTo(...a));
  if(stroke){ctx.strokeStyle=ink;ctx.lineWidth=stroke;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
  else{ctx.closePath();ctx.fillStyle=ink;ctx.fill();}
 }
 function box(ctx,x,y,z,a,b,e,pal){
  const q=[[x-a,y,z-e],[x+a,y,z-e],[x+a,y,z+e],[x-a,y,z+e]],t=q.map(([x,y,z])=>[x,y+b,z]);
  poly(ctx,[q[0],q[1],t[1],t[0]],pal[1]);poly(ctx,[q[1],q[2],t[2],t[1]],pal[2]);poly(ctx,t,pal[0]);
 }
 function glow(ctx,loc,s,ink){
  const [a,b]=p(loc),r=ctx.createRadialGradient(a,b,0,a,b,s);r.addColorStop(0,ink);r.addColorStop(1,'transparent');
  ctx.fillStyle=r;ctx.fillRect(a-s,b-s,s*2,s*2);
 }
 function words(ctx,loc,t,ink,k){
  ctx.fillStyle=ink;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 '+k+'px ui-monospace,sans-serif';ctx.fillText(t,...p(loc));
 }
 function staticRoom(ctx){
  const a=ctx.createLinearGradient(0,0,0,h);a.addColorStop(0,'#233949');a.addColorStop(.52,'#526e76');a.addColorStop(1,'#344e59');ctx.fillStyle=a;ctx.fillRect(0,0,w,h);
  poly(ctx,[[-17,0,-10],[17,0,-10],[17,0,10],[-17,0,10]],'#39515b');
  for(let i=-16;i<17;i+=.75)poly(ctx,[[i,.01,-9],[i,.01,10]],'#a8bfbd56',.72);
  for(let j=-9;j<10;j+=.60)poly(ctx,[[-17,.01,j],[17,.01,j]],'#a1bbaa4d',.7);
  for(const x of [-7.3,7.3]){
   box(ctx,x,.05,5.35,.19,6.45,.33,['#829da1','#576770','#597782']);
   glow(ctx,[x,5.30,5.01],Math.max(23,w*.14),'#b7ebc980');
   poly(ctx,[[x,4.74,5.00],[x,5.86,5.00]],'#d8f5d5',1.7);
  }
  poly(ctx,[[-7.3,6.5,5.35],[-4.62,7.25,5.35],[4.62,7.25,5.35],[7.3,6.5,5.35]],'#b5d1c5a0',1.2);
  for(const [i,{z,y}] of rows.entries()){
   box(ctx,0,.05,z,6.56,y-.27,1.02,['#698393','#487080','#537583']);
   box(ctx,0,y-.22,z,6.71,.16,1.08,['#9aadae','#6d8191','#819d9f']);
   for(let t=0;t<=16;t++){
    const x=xs(t);poly(ctx,[[x,y-.055,z-.83],[x,y-.055,z+.83]],t%4?'#536d747e':'#32454c',t%4?.63:1.1);
    if(t%4===0)words(ctx,[x,y-.03,z-.56],t+'s','#243d4a',Math.max(8,Math.min(13,w*.026)));
   }
   words(ctx,[-3.37,y-.04,z+.68],['画轨参考','原始录音','草稿映射'][i],'#334c56',Math.max(8,Math.min(13,w*.026)));
  }
 }
 function render(){
  if(!w||!h)return;g.setTransform(d,0,0,d,0,0);
  if(bg)g.drawImage(layer,0,0,w,h);else staticRoom(g);
  hits=[];if(!c)return;
  const fs=Math.max(9,Math.min(16,w*.032)),pairs=choice?.pairs??[];
  for(const [i,x] of c.picture.entries()){
   const at=eventPoint(0,x.at),[a,b,z]=at,sel=i===active;
   if(sel)glow(g,at,Math.max(12,w*.077),'#f7deb5a0');
   box(g,a,b-.03,z,.34,.22,.35,sel?['#ffe0a9','#977f65','#967f6b']:['#cad5c7','#708e87','#8ba097']);
   words(g,at,x.label,'#30383a',fs);
   hits.push({kind:'picture',value:i,at:p(at),x:Math.max(13,w*.044),y:Math.max(12,h*.044)});
  }
  const transform=choice?.mode?fit(c,choice,choice.mode):null;
  for(const peak of c.peaks){
   const at=eventPoint(1,peak.at),[x,y,z]=at,i=pairs.indexOf(peak.id),span=peak.pulses.length;
   for(const d of peak.pulses)poly(g,[[x+d*1.25,y,z+.27],[x+d*1.25,y+.18+span*.075,z+.27]],'#daeeda',1.4);
   box(g,x,y-.03,z,.33,.13,.27,i===active?['#f6D7a9','#8b735f','#a58b73']:['#a9c8bf','#627f7a','#739791']);
   words(g,at,peak.id,'#273b3b',fs);
   if(i>=0)poly(g,[eventPoint(0,c.picture[i].at),[x,y+.29,z]],i===active?'#ffe5ac':'#d6f0da91',i===active?1.5:1);
   hits.push({kind:'peak',value:peak.id,at:p(at),x:Math.max(12,w*.041),y:Math.max(12,h*.043)});
   if(transform){
    const t=transform.transform(peak.at);
    if(t>=0&&t<=c.gateAt){
     const q=eventPoint(2,t),[u,v]=p(q);g.beginPath();g.arc(u,v,Math.max(3,w*.010),0,Math.PI*2);
     g.fillStyle=i>=0?'#e9edb0':'#b6cecb';g.fill();g.strokeStyle='#394b4d';g.lineWidth=1;g.stroke();
     if(i>=0)words(g,[q[0],q[1]+.31,q[2]],peak.id,'#fff5d1',fs);
    }
   }
  }
  if(cursor!==null&&cursor>=0&&cursor<=c.gateAt){
   const points=rows.map((_,i)=>eventPoint(i,cursor));poly(g,points,'#ffe9b7b4',1.35);
  }
 }
 function resize(){
  const a=canvas.getBoundingClientRect();w=a.width;h=a.height;if(!w||!h)return;
  d=Math.min(2,Math.max(1,devicePixelRatio||1));canvas.width=layer.width=Math.round(w*d);canvas.height=layer.height=Math.round(h*d);
  if(bg){bg.setTransform(d,0,0,d,0,0);staticRoom(bg);}render();
 }
 canvas.addEventListener('click',e=>{
  const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;let best,min=1;
  for(const h of hits){
   const d=Math.hypot((x-h.at[0])/h.x,(y-h.at[1])/h.y);if(d<min){min=d;best=h;}
  }
  if(best)select(best.kind,best.value);
 });
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
 resize();return {paint(s,a,i,t){c=s;choice=a;active=i;cursor=t;render();}};
}
