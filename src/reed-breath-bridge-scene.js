import {take} from './reed-breath-bridge-model.js';
const bright=['#efd3a6','#b6ddce'],dark=['#805f67','#315c63'], PAGE=8;
export const PAGE_SIZE=PAGE;
const point=(w,h,x,z,y=0)=>{
 const f=(6.1+z*.87)/6.1;
 return [w*.5+(x-3.5)*Math.min(w*.092,h*.22)*f,h*.29+z*h*.17-y*h*.051*f];
};
export function markAt(w,h,row,index){
 return point(w,h,index,row?2.6:1.15,.13);
}
export function laneLabelAt(w,h,row){
 const [x,y]=markAt(w,h,row,0);return [x,y-Math.min(16,w*.038)-11];
}
function poly(c,pts,fill,stroke=null){
 c.beginPath();pts.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.stroke();}
}
function led(c,x,y,text,color,font){
 c.fillStyle=color;c.font='750 '+font+'px system-ui,sans-serif';c.textAlign='center';c.textBaseline='middle';c.fillText(text,x,y);
}
function trail(c,[x,y],[a,b],color,width){
 c.beginPath();c.lineWidth=width;c.strokeStyle=color;c.moveTo(x,y);c.lineTo(a,b);c.stroke();c.lineWidth=1;
}
export function mountReedBridge(canvas,onSlot){
 let c;try{c=canvas.getContext('2d',{alpha:false});}catch{/* native editor */}
 if(!c)return null;
 let state,raf=0,down,dead=false;
 const schedule=()=>{if(!raf&&!dead&&state)raf=requestAnimationFrame(draw);};
 function draw(){
  raf=0;if(!state||dead)return;
  const {width:w,height:h}=canvas.getBoundingClientRect();if(w<=0||h<=0)return;
  const px=Math.min(2,devicePixelRatio||1);
  const wi=Math.round(w*px),hi=Math.round(h*px);
  if(canvas.width!==wi)canvas.width=wi;if(canvas.height!==hi)canvas.height=hi;
  c.setTransform(wi/w,0,0,hi/h,0,0);
  const p=(x,z,y)=>point(w,h,x,z,y);
  const bg=c.createLinearGradient(0,0,0,h);
  bg.addColorStop(0,'#1a1c2f');bg.addColorStop(.47,'#344a60');bg.addColorStop(1,'#162135');
  c.fillStyle=bg;c.fillRect(0,0,w,h);
  const fog=c.createRadialGradient(w*.49,h*.17,4,w*.49,h*.24,w*.64);
  fog.addColorStop(0,'#f2b69172');fog.addColorStop(1,'#e0a68900');
  c.fillStyle=fog;c.fillRect(0,0,w,h);
  const stone=c.createLinearGradient(0,h*.38,0,h*.94);
  stone.addColorStop(0,'#777379');stone.addColorStop(1,'#474a58');
  poly(c,[p(-.8,.25),p(7.8,.25),p(7.8,3.9),p(-.8,3.9)],stone,'#aea29e');
  for(const x of [-.5,1.5,3.5,5.5,7.5]){
   trail(c,p(x,.3,.02),p(x,3.88,.02),'#8b8790',1);
  }
  for(let z=.4;z<4;z+=.32)trail(c,p(-.78,z,.025),p(7.78,z,.025),'#3e415669',1);
  const corridor=p(3.5,.05,0);
  c.save();c.beginPath();c.rect(0,0,w,corridor[1]);c.clip();
  const rail='#c0948e';
  for(let k=-2;k<=9;k+=2){
   const pts=Array.from({length:13},(_,i)=>{
    const v=i*Math.PI/12;
    return [w*.08+k*w*.093+Math.cos(v)*w*.09,h*.21-Math.sin(v)*h*.18];
   });
   for(let i=1;i<pts.length;i++)trail(c,pts[i-1],pts[i],rail,1.5);
   trail(c,pts[0],[pts[0][0],corridor[1]],'#816c7f',2);
  }
  c.restore();
  const {round,draft,base,selection,play}=state,score=take(round,draft);
  for(let row=0;row<2;row++){
   const z=row?2.6:1.15,edge=row?2.96:1.51;
   poly(c,[p(-.4,z-.24,.15),p(7.4,z-.24,.15),p(7.4,edge,.15),p(-.4,edge,.15)],dark[row],bright[row]);
   poly(c,[p(-.4,edge,.15),p(7.4,edge,.15),p(7.4,edge,0),p(-.4,edge,0)],'#444352','#9c8a96');
   const lbl=laneLabelAt(w,h,row);led(c,...lbl,row?'乙':'甲','#fff1df',Math.max(10,Math.min(16,w*.033)));
   for(let k=0;k<PAGE;k++){
    const t=base+k;if(!score[t])continue;
    const [x,y]=markAt(w,h,row,k),has=draft[row].includes(t),nested=score[t].breaths[row],writtenRest=score[t].midi===null;
    const selected=t===selection.t&&row===selection.i,active=t===play;
    const f=Math.min(14,w*.034),b=Math.min(16,w*.038);
    poly(c,[[x-f,y-b+2],[x+f,y-b+2],[x+f+2,y+b-1],[x-f-2,y+b-1]],
     writtenRest?'#343848':nested?'#29263c':bright[row],selected?(writtenRest||nested?'#fff6b7':'#252033'):nested?'#cdad92':'#464257');
    if(selected){
     // Opposed inks keep selection readable over both the light tiles and the dark rail.
     trail(c,[x-f,y+b+2],[x+f,y+b+2],'#241f30',5);
     trail(c,[x-f,y+b+2],[x+f,y+b+2],'#fff6b7',2);
    }
    if(active)trail(c,[x-f,y-b-3],[x+f,y-b-3],'#ffffff',2.75);
    led(c,x,y,has?'＋':writtenRest?'休':nested?'·':String(t),writtenRest||nested?'#f1dbcc':'#2b2338',
      Math.max(10,Math.min(13,w*.032)));
   }
  }
  const u=p(3.5,3.72,0);
  led(c,u[0],u[1],'BRIDGE LANTERNS  /  '+(base+1)+'–'+Math.min(base+PAGE,round.end),'#e7d6d0',Math.max(8,Math.min(12,w*.024)));
 }
 function hit(e){
  if(!state)return null;
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.x,y=e.clientY-r.y;
  let best=null;
  for(let j=0;j<2;j++)for(let k=0;k<PAGE;k++){
   if(state.base+k>=state.round.end)continue;
   const [u,v]=markAt(r.width,r.height,j,k),d=Math.hypot(x-u,y-v);
   const limit=Math.min(20,(k===7?u-markAt(r.width,r.height,j,k-1)[0]:markAt(r.width,r.height,j,k+1)[0]-u)*.48);
   if(d<=limit&&(!best||d<best.d))best={i:j,t:state.base+k,d};
  }
  return best;
 }
 const press=e=>{const m=hit(e);down=m&&e.isPrimary&&e.button===0?{m,x:e.clientX,y:e.clientY,id:e.pointerId}:null;};
 const cancel=()=>{down=null;};
 const move=e=>{if(down?.id===e.pointerId&&Math.hypot(down.x-e.clientX,down.y-e.clientY)>9)cancel();};
 const lift=e=>{
  const a=down,b=hit(e);cancel();
  if(a?.id===e.pointerId&&b&&a.m.i===b.i&&a.m.t===b.t)onSlot(b.i,b.t);
 };
 const events={pointerdown:press,pointermove:move,pointerup:lift,pointerleave:cancel,pointercancel:cancel};
 for(const [type,handler] of Object.entries(events))canvas.addEventListener(type,handler);
 const observer=new ResizeObserver(schedule);observer.observe(canvas);
 return {
  render(next){state=next;schedule();},
  cancel(){if(raf)cancelAnimationFrame(raf);raf=0;},
  restore:schedule,
  dispose(){dead=true;observer.disconnect();if(raf)cancelAnimationFrame(raf);for(const [type,handler] of Object.entries(events))canvas.removeEventListener(type,handler);},
 };
}
