import {ANCHOR,GATES} from './conducting-lab-model.js';

const dot=(a,b)=>a.reduce((m,n,i)=>m+n*b[i],0);
const sub=(a,b)=>a.map((v,i)=>v-b[i]);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=v=>v.map(n=>n/Math.hypot(...v));
const eye=[1.1,4.6,-12.6],front=unit(sub([0,2.5,4.9],eye)),right=unit(cross([0,1,0],front)),up=cross(front,right);
const BOARD=0.85, corner=(x,y)=>[x*4.8,2.8+y*2.29,BOARD];
const mint='#b8f7dd', amber='#ffd19e';
export function gestureCamera(w,h){
 const f=Math.min(w*1.38,h*2.88),cx=w*.50,cy=h*.50;
 return {
  project(p){const v=sub(p,eye),z=Math.max(.25,dot(v,front));return[cx+f*dot(v,right)/z,cy-f*dot(v,up)/z,z];},
  inverse(x,y){const sx=(x-cx)/f,sy=(cy-y)/f,dir=front.map((n,i)=>n+sx*right[i]+sy*up[i]);const t=(BOARD-eye[2])/dir[2];return[(eye[0]+t*dir[0])/4.8,(eye[1]+t*dir[1]-2.8)/2.29];},
 };
}
export const gateScreen=(camera,x,y)=>camera.project(corner(x,y));
function stroke(ctx,p,fill,ink,width=1){ctx.beginPath();ctx.moveTo(p[0][0],p[0][1]);for(const[x,y]of p.slice(1))ctx.lineTo(x,y);if(fill){ctx.fillStyle=fill;ctx.closePath();ctx.fill();}if(ink){ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke();}}
function glow(ctx,[x,y],r,rgb,a){
 const g=ctx.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,'rgba('+rgb+','+a+')');g.addColorStop(1,'rgba('+rgb+',0)');ctx.fillStyle=g;ctx.fillRect(x-r,y-r,2*r,2*r);
}
function disk(ctx,[x,y],r,ink,fill){ctx.beginPath();ctx.ellipse(x,y,r,r*.81,0,0,Math.PI*2);if(fill){ctx.fillStyle=fill;ctx.fill();}if(ink){ctx.strokeStyle=ink;ctx.lineWidth=1.15;ctx.stroke();}}
function background(ctx,P,w,h){
 const b=(world,fill,ink,width)=>stroke(ctx,world.map(P),fill,ink,width);
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#25394a');g.addColorStop(.5,'#435263');g.addColorStop(1,'#1f2937');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 glow(ctx,[w*.54,h*.39],w*.6,'187,144,118',.25);
 b([[-10,0,-3],[10,0,-3],[10,0,17],[-10,0,17]],'#484852','#d1a59870');
 for(let z=0;z<18;z++)b([[-12,.02,z],[12,.02,z]],null,'#cdad9c38',.7);
 for(let x=-11;x<12;x++)b([[x,.02,-3],[x,.02,18]],null,'#ceaf9f2d',.7);
 for(const z of [14,10,6]){
  const arch=[[-10,0,z],...Array.from({length:23},(_,i)=>{const a=Math.PI-i*Math.PI/22;return[10*Math.cos(a),3.7+4.4*Math.sin(a),z];}),[10,0,z]];
  b(arch,null,'#273143',w*.017);b(arch,null,'#a2a7b482',1.05);
 }
 for(const x of [-8.9,8.9])for(const z of [1,4,7,10,13]){const light=P([x,2.3,z]);glow(ctx,light,w*.04,'255,189,135',.60);}
 b([[-7.9,.09,5],[7.9,.09,5],[7.9,.09,13],[-7.9,.09,13]],'#55474d','#d4aa88a3',1.05);
 for(const z of [11.6,9.2,6.9])for(let id=0;id<7;id++){
  const x=(id-3)*2.05+(z===9.2?.36:0),f=z+.75;
  b([[x-.36,.14,z],[x+.36,.14,z],[x+.33,.78,f],[x-.31,.78,f]],'#675466','#b0848755');
  disk(ctx,P([x,1.68,f]),Math.max(2.3,w*.0051),'#e8c6ab77','#a98579');
  b([[x-.43,.19,f],[x+.43,.19,f],[x+.27,1.47,f],[x-.27,1.47,f]],'#374459','#7b90a269',.8);
  b([[x-.33,1.09,z-.30],[x+.33,1.09,z-.30],[x+.33,1.45,z-.13],[x-.33,1.45,z-.13]],'#b9aa9b','#f3caaa74',.8);
 }
 b([[-1.58,.04,-1],[1.58,.04,-1],[1.74,.04,1.65],[-1.74,.04,1.65]],'#70605b','#dcba9a90',1.4);
 for(const x of [-4.93,4.93])b([[x,.29,BOARD],[x,4.89,BOARD]],null,'#b3d3c466',1.1);
}
export function mountConductingScene(canvas,events){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.cdRenderer='unavailable';return{available:false,render(){},dispose(){}};}
 const win=canvas.ownerDocument.defaultView;
 let w=0,h=0,pixel=0,cam=gestureCamera(1,1),state=null,id=null;
 const render=()=>{
  const r=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height)),scale=Math.max(1,Math.min(win.devicePixelRatio||1,1.65,1450/nw));
  if(nw!==w||nh!==h||pixel!==scale){w=nw;h=nh;pixel=scale;cam=gestureCamera(w,h);bg.width=canvas.width=w*pixel;bg.height=canvas.height=h*pixel;ctx.setTransform(pixel,0,0,pixel,0,0);bgc.setTransform(pixel,0,0,pixel,0,0);background(bgc,cam.project,w,h);}
  ctx.drawImage(bg,0,0,w,h);if(!state)return;
  const gate=(x,y)=>gateScreen(cam,x,y);
  ctx.font=Math.max(8,Math.min(12,w*.015))+'px ui-monospace,monospace';ctx.textAlign='center';
  if(state.guided){
   const list=state.strokes??[];
   for(const key of [...new Set(list)]){
    const item=GATES[key],p=gate(item.x,item.y),next=state.next===key;
    if(next&&!state.reduced)glow(ctx,p,w*.073,'255,204,137',.59);
    disk(ctx,p,Math.max(w*.017,7),next?amber:'#ecceacaa',next?'#73574d80':'#403b4c62');ctx.fillStyle=next?amber:'#eedcbf';ctx.fillText(key==='one'?'1':key==='two'?'2':key==='three'?'3':key==='four'?'4':key,p[0],p[1]+4);
   }
   const next=GATES[state.next];if(next&&!state.reduced){const p=gate(state.pos[0],state.pos[1]);ctx.setLineDash([3,5]);stroke(ctx,[p,gate(next.x,next.y)],null,'#ffe3a77a',1.3);ctx.setLineDash([]);}
  }
  const anchor=gate(...ANCHOR);disk(ctx,anchor,Math.max(7,w*.014),mint,'#263b4b');
  if(!state.reduced&&state.trail?.length>1)stroke(ctx,state.trail.map(v=>gate(...v)),null,'#b9f3db70',Math.max(1,w*.004));
  const tip=gate(...state.pos),base=cam.project([.83,1.37,.29]);
  stroke(ctx,[base,tip],null,'#eeceaf70',Math.max(1.5,w*.0077));
  stroke(ctx,[base,tip],null,'#ffe3c6',Math.max(1.4,w*.0030));disk(ctx,tip,Math.max(3,w*.005),mint);
  if(state.sounding&&!state.reduced)glow(ctx,cam.project([0,2.4,7.2]),w*.26,'255,218,151',.23);
 };
 function location(e){const r=canvas.getBoundingClientRect();return cam.inverse(e.clientX-r.left,e.clientY-r.top);}
 function down(e){if(id!==null||e.button!==0||e.isPrimary===false||!state?.active)return;
  if(!events.down(location(e),e))return;id=e.pointerId;try{canvas.setPointerCapture(id);}catch{}}
 function move(e){if(id===e.pointerId)events.move(location(e),e);}
 function end(e){if(id===e.pointerId){id=null;events.end(e);}}
 const observer=win.ResizeObserver?new win.ResizeObserver(render):null;observer?.observe(canvas);if(!observer)win.addEventListener('resize',render);
 for(const [type,fn] of [['pointerdown',down],['pointermove',move],['pointerup',end],['pointercancel',end],['lostpointercapture',end]])canvas.addEventListener(type,fn);
 canvas.dataset.cdRenderer='perspective';
 return{available:true,render(next){state=next;canvas.dataset.active=String(next.active);canvas.dataset.cdGuides=next.guided?'visible':'hidden';canvas.dataset.cdMotion=next.reduced?'reduced':'normal';if(!next.active&&id!==null){try{canvas.releasePointerCapture(id);}catch{}id=null;}render();},dispose(){observer?.disconnect();if(!observer)win.removeEventListener('resize',render);
 for(const [type,fn] of [['pointerdown',down],['pointermove',move],['pointerup',end],['pointercancel',end],['lostpointercapture',end]])canvas.removeEventListener(type,fn);}};
}
