const eye=[1.2,6.1,-17],aim=[0,2.78,1.1],dot=(a,b)=>a.reduce((t,v,i)=>t+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(aim.map((n,i)=>n-eye[i])),r=unit(cross([0,1,0],f)),u=cross(f,r);
export function project(w,h,pt){
 const a=pt.map((v,i)=>v-eye[i]),q=Math.min(w/15.2,h/9.7)*Math.hypot(...eye)/Math.max(2,dot(a,f));
 return [w*.5+q*dot(a,r),h*.56-q*dot(a,u)];
}
export const cardPoint=i=>[i<4?-2.78:-5.0,5.63-(i%4)*1.13,.32];
export const holePoint=i=>i===4?[4.75,4.77,-.84]:[1.74,1.33+i*1.17,-.84];
export const cutPoint=[3.92,.73,-1.28];
export function mountReadingRoom(canvas,fallback,select){
 let g;try{g=canvas.getContext('2d');}catch{/* HTML fallback */}
 if(!g){canvas.hidden=true;fallback.hidden=false;return {paint(){}};}
 const layer=document.createElement('canvas'),bg=layer.getContext('2d');
 let w=0,h=0,d=1,c,slot=0,draft,hits=[];
 const p=a=>project(w,h,a);
 function poly(ctx,pts,color,stroke=0){
  ctx.beginPath();pts.map(p).forEach((o,i)=>i?ctx.lineTo(...o):ctx.moveTo(...o));
  if(stroke){ctx.strokeStyle=color;ctx.lineWidth=stroke;ctx.lineCap='round';ctx.lineJoin='round';ctx.stroke();}
  else{ctx.closePath();ctx.fillStyle=color;ctx.fill();}
 }
 function rect(x,y,z,a,b){return [[x-a,y-b,z],[x+a,y-b,z],[x+a,y+b,z],[x-a,y+b,z]];}
 function box(ctx,x,y,z,a,b,e,pal){
  const q=[[x-a,y,z-e],[x+a,y,z-e],[x+a,y,z+e],[x-a,y,z+e]],t=q.map(([x,y,z])=>[x,y+b,z]);
  poly(ctx,[q[0],q[1],t[1],t[0]],pal[1]);poly(ctx,[q[1],q[2],t[2],t[1]],pal[2]);poly(ctx,t,pal[0]);
 }
 function words(ctx,at,t,col,sz){
  ctx.fillStyle=col;ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='700 '+sz+'px ui-monospace,sans-serif';
  ctx.fillText(t,...p(at));
 }
 function lamp(ctx,at,r,col){
  const [x,y]=p(at),a=ctx.createRadialGradient(x,y,0,x,y,r);
  a.addColorStop(0,col);a.addColorStop(1,'transparent');ctx.fillStyle=a;ctx.fillRect(x-r,y-r,r*2,r*2);
 }
 function tube(ctx,x,ghost=false){
  const y=.57,z=-.27,a=.61,top=6.12,parts=12;
  for(let i=0;i<parts;i++){
   const n=i*Math.PI/parts,m=(i+1)*Math.PI/parts;
   const l=x-a*Math.cos(n),r=x-a*Math.cos(m),u=z-a*Math.sin(n),v=z-a*Math.sin(m);
   const light=Math.round(45+(ghost?17:27)*Math.sin(n));
   poly(ctx,[[l,y,u],[r,y,v],[r,top,v],[l,top,u]],'hsl('+(ghost?147:42)+' '+(ghost?16:38)+'% '+light+'%)');
  }
  for(const y of [1,2.15,3.29,4.44,5.59]){
   const pts=Array.from({length:19},(_,i)=>{
    const a0=i*Math.PI/18;
    return [x-(a+.006)*Math.cos(a0),y+.023*Math.sin(i),z-(a+.008)*Math.sin(a0)];
   });
   poly(ctx,pts,ghost?'#2c4540':'#92744d',1.65);
  }
  if(!ghost)poly(ctx,[[x-.55,6.10,z-.3],[x+.50,6.12,z-.37],[x+.40,5.91,z-.44],[x-.33,5.96,z-.43]],'#5a433b');
 }
 function room(ctx){
  const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#19372f');sky.addColorStop(.55,'#53645b');sky.addColorStop(1,'#384940');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  poly(ctx,[[-14,0,-11],[14,0,-11],[14,0,10],[-14,0,10]],'#475448');
  for(let x=-14;x<15;x+=.84)poly(ctx,[[x,.01,-10],[x,.01,10]],'#9996815b',.8);
  for(let z=-10;z<10;z+=.58)poly(ctx,[[-14,.01,z],[14,.01,z]],'#a5a28a42',.65);
  for(const x of [-7.2,-5.9,5.9,7.2]){
   box(ctx,x,0,4.8,.13,7.95,.21,['#bfa378','#79654e','#617060']);
   poly(ctx,[[x,.1,4.52],[x,7.95,4.52]],'#d2b582',1);
  }
  lamp(ctx,[4.75,6,3.2],Math.max(21,w*.15),'#eac0878c');lamp(ctx,[-5.7,7,3.2],Math.max(17,w*.13),'#f6dfa36a');
  box(ctx,-3.88,.04,1.22,2.42,.63,1.7,['#a49574','#6b6b57','#5c6759']);
  poly(ctx,rect(-3.89,4.07,.71,2.53,2.37),'#a0936d');
  poly(ctx,rect(-3.89,4.07,.33,2.38,2.27),'#e8dcc0');
  poly(ctx,[[ -3.88,1.9,.32],[-3.88,6.30,.32]],'#af9f80',1);
  tube(ctx,4.75,true);tube(ctx,1.74);
  words(ctx,[1.74,6.37,-.3],'表面 / 四孔','#ffe9b6',Math.max(10,Math.min(16,w*.030)));
  words(ctx,[4.75,6.37,-.3],'背面 / 五孔','#e0f1d5',Math.max(10,Math.min(16,w*.030)));
 }
 function render(){
  if(!w||!h)return;
  g.setTransform(d,0,0,d,0,0);if(bg)g.drawImage(layer,0,0,w,h);else room(g);hits=[];
  const fs=Math.max(9,Math.min(16,w*.035));
  for(let i=0;i<8;i++){
   const at=cardPoint(i),[x,y,z]=at,lit=i===slot;
   if(lit)poly(g,rect(x,y,z-.014,.67,.43),'#feedd1');
   const val=c?.cells[i]??['—',0];
   words(g,at,val[0],lit?'#203e35':'#4c4439',fs*1.28);
   words(g,[x+.58,y-.1,z],String(val[1]),'#68533b',fs*.84);
   hits.push({type:'card',i,at:p(at),rx:Math.max(17,w*.056),ry:Math.max(10,h*.040)});
  }
  for(let i=0;i<5;i++){
   const at=holePoint(i),[x,y]=p(at),open=Boolean(draft?.mask&(1<<i)),rad=Math.max(5.8,w*.017);
   if(open)lamp(g,at,Math.max(13,w*.064),'#d1f2b4a0');
   g.beginPath();g.ellipse(x,y,rad,rad*.8,-.15,0,Math.PI*2);
   g.fillStyle=open?'#223f36':'#dfc493';g.fill();g.strokeStyle=open?'#ceefb2':'#645545';g.lineWidth=1.5;g.stroke();
   words(g,at,String(i+1),open?'#e4f8cb':'#3d443b',fs*.86);
   hits.push({type:'hole',i,at:[x,y],rx:Math.max(18,w*.063),ry:Math.max(11,h*.043)});
  }
  const [x,y,z]=cutPoint;
  box(g,x,y-.13,z,1.6,.13,.45,draft?.cut?['#ead9a8','#776c57','#8d775a']:['#ae9270','#725e52','#837057']);
  words(g,cutPoint,draft?.cut?'四孔分界 ✓':'标四孔分界','#24332d',fs);
  hits.push({type:'cut',i:0,at:p(cutPoint),rx:Math.max(24,w*.105),ry:Math.max(11,h*.038)});
 }
 function resize(){
  const a=canvas.getBoundingClientRect();w=a.width;h=a.height;if(!w||!h)return;
  d=Math.min(2,Math.max(1,devicePixelRatio||1));
  canvas.width=layer.width=Math.round(w*d);canvas.height=layer.height=Math.round(h*d);
  if(bg){bg.setTransform(d,0,0,d,0,0);room(bg);}render();
 }
 canvas.addEventListener('click',e=>{
  const a=canvas.getBoundingClientRect(),x=e.clientX-a.left,y=e.clientY-a.top;let q,min=1;
  for(const h of hits){const d=Math.hypot((x-h.at[0])/h.rx,(y-h.at[1])/h.ry);if(d<min){min=d;q=h;}}
  if(q)select(q.type,q.i);
 });
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
 resize();return {paint(study,n,s){c=study;slot=n;draft=s;render();}};
}
