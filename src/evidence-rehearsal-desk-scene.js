import {wrong,displayBeat} from './evidence-rehearsal-desk-model.js';
const eye=[1.55,8.6,-15.4],aim=[0,1.91,1],dot=(a,b)=>a.reduce((t,v,i)=>t+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(aim.map((n,i)=>n-eye[i])),r=unit(cross([0,1,0],f)),u=cross(f,r);
export function project(w,h,point){
 const v=point.map((a,i)=>a-eye[i]),s=Math.min(w/15.15,h/9.55)*Math.hypot(...eye)/Math.max(2,dot(v,f));
 return [w*.5+s*dot(v,r),h*.55-s*dot(v,u)];
}
const pos=t=>-5.05+2.51*t;
export const markPoint=n=>[pos(n/2),1.31,-2.99];
const keys=['focus','format','probe'];
export const optionPoint=k=>[-3.68+keys.indexOf(k)*3.68,.78,-4.95];
export function mountDesk(canvas,fallback,select){
 let g;
 try{g=canvas.getContext('2d');}catch{/* native fallback */}
 if(!g){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
 const layer=document.createElement('canvas'),bg=layer.getContext('2d');
 let w=0,h=0,d=1,c,data,opts,hits=[];
 const p=t=>project(w,h,t);
 function poly(ctx,pts,col,n=0){
  ctx.beginPath();pts.map(p).forEach((v,i)=>i?ctx.lineTo(...v):ctx.moveTo(...v));
  if(n){ctx.strokeStyle=col;ctx.lineWidth=n;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
  else{ctx.closePath();ctx.fillStyle=col;ctx.fill();}
 }
 function box(ctx,x,y,z,a,b,e,pal){
  const q=[[x-a,y,z-e],[x+a,y,z-e],[x+a,y,z+e],[x-a,y,z+e]],t=q.map(([x,y,z])=>[x,y+b,z]);
  poly(ctx,[q[0],q[1],t[1],t[0]],pal[1]);poly(ctx,[q[1],q[2],t[2],t[1]],pal[2]);poly(ctx,t,pal[0]);
 }
 function glow(ctx,at,s,col){
  const [x,y]=p(at),l=ctx.createRadialGradient(x,y,0,x,y,s);l.addColorStop(0,col);l.addColorStop(1,'transparent');
  ctx.fillStyle=l;ctx.fillRect(x-s,y-s,s*2,s*2);
 }
 function words(ctx,at,txt,color,sz){
  ctx.fillStyle=color;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 '+sz+'px ui-monospace,sans-serif';
  ctx.fillText(txt,...p(at));
 }
 const banks=[{z:2.29,y:2.28,word:'规则谱面'}, {z:-.59,y:1.53,word:'首次记录'}];
 function floor(ctx){
  const light=ctx.createLinearGradient(0,0,0,h);light.addColorStop(0,'#1c3046');light.addColorStop(.55,'#4f6677');light.addColorStop(1,'#35434f');
  ctx.fillStyle=light;ctx.fillRect(0,0,w,h);
  poly(ctx,[[-13,0,-10],[13,0,-10],[13,0,9],[-13,0,9]],'#3f4d59');
  for(let x=-14;x<14;x+=.92)poly(ctx,[[x,.01,-10],[x,.01,9]],'#9aaeb654',.7);
  for(let z=-9;z<10;z+=.69)poly(ctx,[[-14,.01,z],[14,.01,z]],'#b1a7a544',.7);
  for(const x of [-6.28,6.28]){
   box(ctx,x,.04,4.0,.17,6.05,.29,['#ccbca1','#74685d','#797d7c']);
   glow(ctx,[x,5.42,3.62],Math.max(18,w*.136),'#ffdcac68');
   poly(ctx,[[x,4.97,3.63],[x,5.77,3.63]],'#fee7b8',1.8);
  }
  poly(ctx,[[-6.28,6.08,4],[-2.9,7.2,4],[2.9,7.2,4],[6.28,6.08,4]],'#ccb8a394',1.3);
  for(const b of banks){
   box(ctx,0,.045,b.z,5.78,b.y-.06,.83,['#596477','#49535e','#65727b']);
   box(ctx,0,b.y-.02,b.z,5.95,.12,.89,['#b4a597','#76635f','#887e76']);
   for(let i=0;i<=8;i++){
    const x=pos(i/2);poly(ctx,[[x,b.y+.103,b.z-.73],[x,b.y+.103,b.z+.73]],i%2?'#52576066':'#444e57a3',i%2?.65:1.2);
   }
   words(ctx,[-3.75,b.y+.11,b.z+.59],b.word,'#283641',Math.max(9,Math.min(14,w*.029)));
  }
  box(ctx,0,.045,-2.99,5.85,1.08,.62,['#8a9da6','#586773','#65757c']);
  box(ctx,0,.045,-4.95,5.7,.57,.68,['#687c88','#53606d','#596f7a']);
 }
 function draw(){
  if(!w||!h)return;
  g.setTransform(d,0,0,d,0,0);if(bg)g.drawImage(layer,0,0,w,h);else floor(g);
  hits=[];const font=Math.max(9,Math.min(15,w*.032));
  if(c)for(const [j,events] of [c.base.notes,wrong(c,c.base)].entries()){
   const b=banks[j];
   for(const n of events){
    const left=pos(n.at),right=pos(n.at+n.dur);
    // Preserve the start/end marks physically; brass pins show distinct attacks.
    box(g,(left+right)/2,b.y+.105,b.z,(right-left)/2,.22,.31,j?['#88cbd1','#5f8f9b','#629aa2']:['#f0c493','#a4866f','#b59678']);
    box(g,left,b.y+.31,b.z,.044,.11,.33,['#f9ecbe','#a79275','#8e8077']);
   }
  }
  for(let k=0;k<8;k++){
   const at=markPoint(k),[x,y,z]=at,on=data?.marker===k/2;
   if(on)glow(g,at,Math.max(16,w*.07),'#d3f5db98');
   box(g,x,y-.16,z,.48,.16,.32,on?['#dfedbd','#78968b','#8da68d']:['#c1cbca','#6c7b83','#84969b']);
   words(g,at,displayBeat(k/2).replace(' ',''),'#243646',font);
   hits.push({name:'marker',value:k,at:p(at),rx:Math.max(15,w*.045),ry:Math.max(11,h*.044)});
  }
  for(const [i,k] of keys.entries()){
   const at=optionPoint(k),[x,y,z]=at,key=data?.[k],num=opts?.[k]?.findIndex(([n])=>n===key)??-1;
   box(g,x,y-.17,z,1.36,.17,.43,num>=0?['#e4cfa8','#7c7169','#887a6b']:['#9aaaa9','#687980','#70878d']);
   words(g,at,['反馈','记录','重试'][i]+' '+(num<0?'—':(num+1)),'#1f303f',font);
   hits.push({name:k,value:0,at:p(at),rx:Math.max(22,w*.09),ry:Math.max(13,h*.045)});
  }
 }
 function resize(){
  const box=canvas.getBoundingClientRect();w=box.width;h=box.height;if(!w||!h)return;
  d=Math.min(2,Math.max(1,devicePixelRatio||1));canvas.width=layer.width=Math.round(w*d);canvas.height=layer.height=Math.round(h*d);
  if(bg){bg.setTransform(d,0,0,d,0,0);floor(bg);}draw();
 }
 canvas.addEventListener('click',e=>{
  const a=canvas.getBoundingClientRect(),x=e.clientX-a.left,y=e.clientY-a.top;let slot,min=1;
  for(const t of hits){
   const d=Math.hypot((x-t.at[0])/t.rx,(y-t.at[1])/t.ry);
   if(d<min){slot=t;min=d;}
  }
  if(slot)select(slot.name,slot.value);
 });
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
 resize();return {paint(study,plan,options){c=study;data=plan;opts=options;draw();}};
}
