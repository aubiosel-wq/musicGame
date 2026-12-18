const eye=[2.4,8.8,-15.7],aim=[0,1.6,1],dot=(a,b)=>a.reduce((q,v,i)=>q+v*b[i],0);
const unit=v=>v.map(n=>n/Math.hypot(...v)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const f=unit(aim.map((n,i)=>n-eye[i])),r=unit(cross([0,1,0],f)),u=cross(f,r);
export function project(w,h,p){
 const v=p.map((q,i)=>q-eye[i]),s=Math.min(w/15.3,h/9.4)*Math.hypot(...eye)/Math.max(2,dot(v,f));
 return [w*.5+s*dot(v,r),h*.53-s*dot(v,u)];
}
const bays=[{layer:'work',x:-3.5},{layer:'master',x:3.5}];
export const docPoint=(layer,i)=>[layer==='work'?-3.5:3.5,2.26,i===0?2.36:-.5];
export const routePoint=route=>[route==='hold'?-2.43:2.43,1.17,-4];
export function mountDesk(canvas,fall,pick){
 let g;try{g=canvas.getContext('2d');}catch{/* native fallback */}
 if(!g){canvas.hidden=true;fall.hidden=false;return {paint(){}};}
 const layer=document.createElement('canvas'),bg=layer.getContext('2d');
 let w=0,h=0,d=1,study,opened,draft,targets=[];
 const p=point=>project(w,h,point);
 function poly(c,pts,ink,stroke=0){
  c.beginPath();pts.map(p).forEach((q,i)=>i?c.lineTo(...q):c.moveTo(...q));
  if(stroke){c.strokeStyle=ink;c.lineWidth=stroke;c.lineCap='round';c.lineJoin='round';c.stroke();}
  else{c.closePath();c.fillStyle=ink;c.fill();}
 }
 function box(c,x,y,z,a,b,e,palette){
  const q=[[x-a,y,z-e],[x+a,y,z-e],[x+a,y,z+e],[x-a,y,z+e]],t=q.map(([x,y,z])=>[x,y+b,z]);
  poly(c,[q[0],q[1],t[1],t[0]],palette[1]);poly(c,[q[1],q[2],t[2],t[1]],palette[2]);poly(c,t,palette[0]);
 }
 function glow(c,o,s,color){
  const [x,y]=p(o),l=c.createRadialGradient(x,y,0,x,y,s);l.addColorStop(0,color);l.addColorStop(1,'transparent');
  c.fillStyle=l;c.fillRect(x-s,y-s,s*2,s*2);
 }
 function text(c,at,t,color,sz){
  c.textAlign='center';c.textBaseline='middle';c.font='700 '+sz+'px ui-monospace,sans-serif';
  c.fillStyle=color;c.fillText(t,...p(at));
 }
 function fixed(c){
  const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#242934');sky.addColorStop(.52,'#404d55');sky.addColorStop(1,'#333338');c.fillStyle=sky;c.fillRect(0,0,w,h);
  poly(c,[[-15,0,-9],[15,0,-9],[15,0,11],[-15,0,11]],'#323b43');
  for(let n=-15;n<16;n+=.82)poly(c,[[n,.01,-9],[n,.01,10]],'#717b805c',.7);
  for(let z=-9;z<11;z+=.71)poly(c,[[-15,.01,z],[15,.01,z]],'#82808455',.7);
  for(const {layer,x} of bays){
   const work=layer==='work';
   box(c,x,.04,.93,2.74,1.84,2.72,['#a68869','#625052','#76635a']);
   box(c,x,1.88,.93,2.90,.18,2.81,['#bca484','#7b5c49','#976d50']);
   for(let z=-1.7;z<3.5;z+=.22)poly(c,[[x-2.77,2.065,z],[x+2.77,2.065,z+.09]],'#78584037',.7);
   box(c,x,.08,4.1,2.46,4.23,.27,work?['#647783','#495660','#46535e']:['#8b7062','#5b4d4e','#625454']);
   for(let k=0;k<3;k++){
    poly(c,[[x-2.1,.9+k*.74,3.81],[x+2.13,.9+k*.74,3.81]],'#c6b4a578',1.1);
    for(let j=0;j<13;j++){
     const b=x-1.98+j*.31,y=.25+k*.74,l=.48+(.06*((j+k)%3));
     poly(c,[[b,y,3.8],[b+.19,y,3.8],[b+.19,y+l,3.8],[b,y+l,3.8]],['#9a8375','#748594','#5e6c7f','#bb9474'][(j+2*k)%4]);
    }
   }
   glow(c,[x,4.35,3.73],Math.max(15,w*.125),work?'#b2dbe27a':'#ffc79688');
   poly(c,[[x-1.9,4.36,3.73],[x+1.9,4.36,3.73]],work?'#b5d6d8':'#ffd09f',2);
   text(c,[x,3.77,3.68],work?'作品层 / WORK':'录音层 / MASTER','#f6e6ce',Math.max(11,Math.min(19,w*.033)));
  }
  poly(c,[[0,.07,4],[0,.07,-3.5]],'#dcb69179',1.3);
  box(c,0,.04,-4,4.66,.98,1.02,['#56666f','#3f464e','#4a5156']);
 }
 function draw(){
  if(!w||!h)return;g.setTransform(d,0,0,d,0,0);if(bg)g.drawImage(layer,0,0,w,h);else fixed(g);
  targets=[];
  for(const i of [0,1])for(const {layer} of bays){
   const at=docPoint(layer,i),[x,y,z]=at,key=study?.docs[layer][i]?.id??'—';
   const open=opened?.layer===layer&&opened.index===i,file=draft?.[layer].doc===key;
   if(open)glow(g,at,Math.max(13,w*.10),'#ffedbb98');
   box(g,x,y-.19,z,1.88,.19,.83,open?['#ffe0a8','#94734f','#a58057']:['#c5af8e','#87715e','#91785e']);
   poly(g,[[x-1.57,y+.016,z-.60],[x+1.57,y+.016,z-.60],[x+1.57,y+.016,z+.59],[x-1.57,y+.016,z+.59],[x-1.57,y+.016,z-.60]],file?'#283f4b':'#705842',file?2:1);
   text(g,at,key+(file?' •':''),'#282634',Math.max(10,Math.min(17,w*.036)));
   targets.push({layer,index:i,point:p(at),radius:Math.max(22,w*.096)});
  }
  for(const route of ['hold','advance']){
   const at=routePoint(route),yes=draft?.route===route,[x,y,z]=at;
   box(g,x,y-.16,z,1.81,.16,.64,yes?['#e5d0a9','#786b5f','#827b73']:['#6f7e84','#3e4e55','#596870']);
   text(g,at,route==='hold'?'暂缓':'下一步',yes?'#2d303a':'#fbf0d9',Math.max(11,Math.min(17,w*.038)));
   targets.push({route,point:p(at),radius:Math.max(22,w*.095)});
  }
 }
 function resize(){
  const a=canvas.getBoundingClientRect();w=a.width;h=a.height;if(!w||!h)return;
  d=Math.max(1,Math.min(2,devicePixelRatio||1));canvas.width=layer.width=Math.round(w*d);canvas.height=layer.height=Math.round(h*d);
  if(bg){bg.setTransform(d,0,0,d,0,0);fixed(bg);}draw();
 }
 canvas.addEventListener('click',e=>{
  const a=canvas.getBoundingClientRect(),x=e.clientX-a.left,y=e.clientY-a.top;
  let best,dist=1;for(const t of targets){
   const d=Math.hypot(t.point[0]-x,t.point[1]-y)/t.radius;
   if(d<dist){dist=d;best=t;}
  }if(best)pick(best);
 });
 if(typeof ResizeObserver!=='undefined')new ResizeObserver(resize).observe(canvas);else window.addEventListener('resize',resize);
 resize();return {paint(c,o,a){study=c;opened=o;draft=a;draw();}};
}
