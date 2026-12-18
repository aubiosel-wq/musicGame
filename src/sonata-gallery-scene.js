import {CELLS,ROOMS} from './sonata-gallery-model.js';
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((k,v,i)=>k+v*b[i],0),unit=a=>a.map(v=>v/Math.hypot(...a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const eye=[-2.2,10.5,-22.2],fwd=unit(sub([0,3.45,6],eye)),right=unit(cross([0,1,0],fwd)),up=cross(fwd,right);
const xs=[-9.4,-6.77,-4.12,0,4.12,6.77,9.4],cx=[-6.82,0,6.82],band=['120,239,212','255,177,110','185,180,255'];
const pos=i=>[xs[i],.57,i===3?6.12:(i===0||i===6?4.34:5.2)];
export function sonataProject(w,h){
 const scale=Math.min(w*1.04,h*2.42);
 return p=>{const d=sub(p,eye),z=Math.max(.22,dot(d,fwd));return[w*.50+scale*dot(d,right)/z,h*.49-scale*dot(d,up)/z,z];};
}
export const sonataSlotPoint=(P,i)=>{const [x,y,z]=pos(i);return P([x,y+.21,z]);};
function path(ctx,pts,fill,ink,width=1){
 ctx.beginPath();ctx.moveTo(pts[0][0],pts[0][1]);for(const [x,y]of pts.slice(1))ctx.lineTo(x,y);
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}if(ink){ctx.strokeStyle=ink;ctx.lineWidth=width;ctx.stroke();}
}
const poly=(ctx,P,p,f,s,w)=>path(ctx,p.map(P),f,s,w);
function glow(ctx,[x,y],rad,rgb,max){
 const g=ctx.createRadialGradient(x,y,0,x,y,rad);g.addColorStop(0,'rgba('+rgb+','+max+')');g.addColorStop(1,'rgba('+rgb+',0)');
 ctx.fillStyle=g;ctx.fillRect(x-rad,y-rad,rad*2,rad*2);
}
function tag(ctx,[x,y],text,size,color,offset=0){
 ctx.fillStyle=color;ctx.font='650 '+size+'px ui-monospace,monospace';ctx.textAlign='center';ctx.fillText(text,x,y+offset);
}
const curve=(x,z,w,h,y)=>[ [x-w,0,z],...Array.from({length:33},(_,i)=>{const a=Math.PI*(1-i/32);return[x+w*Math.cos(a),y+h*Math.sin(a),z];}),[x+w,0,z]];
function room(ctx,P,w,h){
 const paint=(p,f,ink,sz)=>poly(ctx,P,p,f,ink,sz);
 const g=ctx.createLinearGradient(0,0,0,h);g.addColorStop(0,'#16252a');g.addColorStop(.60,'#2c4d51');g.addColorStop(1,'#293841');
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);glow(ctx,[w*.49,h*.3],w*.57,'119,189,195',.29);
 paint([[-16,0,-6],[16,0,-6],[16,0,23],[-16,0,23]],'#384f53','#b0cace68');
 for(let x=-16;x<=16;x++)paint([[x,.02,-6],[x,.02,23]],null,'#bbdeda22',.7);
 for(let z=-6;z<=23;z++)paint([[-16,.02,z],[16,.02,z]],null,'#c0dedc27',.7);
 for(let i=0;i<ROOMS.length;i++){
  const x=cx[i],width=i===1?2.34:4.40,color=ROOMS[i].color;
  for(const z of [16.8,13.37,9.7]){
   const arch=curve(x,z,width,3.66,3.11);
   if(z===16.8){
    paint(arch,'#1b3239',color+'39',.9);
    const inner=curve(x,z-.08,width*.83,3.28,3.1);
    paint(inner,color+'13',color+'5b',.9);
    for(let s=-4;s<=4;s++){
     const lx=x+s*.14*width;
     paint([[lx,.45,z-.09],[lx,5.88+1.25*Math.cos(s*.25),z-.09]],null,color+'2b',.8);
    }
   }
   paint(arch,null,'#24343e',Math.max(5,w*.016));
   paint(arcShadow(arch),null,color+'52',1.05);
   paint(arch,null,color+(z<10?'a6':'54'),z<10?1.75:.91);
  }
  const gr=curve(x,8.95,width-.15,3.64,3.14);
  for(const end of [0,gr.length-1]){
   const [u,,z]=gr[end];
   glow(ctx,P([u,2.42,z]),Math.max(13,w*.035),band[i],.54);
   paint([[u,2.39,z],[u-.087,2.52,z],[u,2.75,z],[u+.10,2.52,z]],color,null);
  }
  const q=P([x,6.15,9.45]);
  tag(ctx,q,'0'+(i+1)+'  /  '+ROOMS[i].en,Math.max(6,Math.min(13,w*.012)),color);
 }
 // Inlaid path: the rooms are joined visibly instead of presented as unrelated buttons.
 const center=xs.map((x,i)=>[x,.033,pos(i)[2]]);
 paint(center,null,'#b9d7c94e',Math.max(5,w*.024));
 paint(center,null,'#304747',Math.max(4,w*.018));
 paint(center,null,'#b9d7c976',1.05);
}
const arcShadow=points=>points.map(([x,y,z])=>[x,y-.058,z-.17]);
function drawSlot(ctx,P,w,data,i){
 const [x,y,z]=pos(i),room=CELLS[i].room,c=ROOMS[room].color,selected=data?.selected===i,playing=data?.playing===i;
 const card=data?.board[i],pass=data?.results?.[i]?.pass,checked=Boolean(data?.results?.[i]);
 const f=(a,b,d)=>[x+a,y+b,z+d];
 const paint=(p,g,k,weight)=>poly(ctx,P,p,g,k,weight);
 const front=[f(-1.05,-.09,-.85),f(1.05,-.09,-.85),f(1.05,-.47,-.85),f(-1.05,-.47,-.85)];
 const top=[f(-1.05,-.09,-.85),f(1.05,-.09,-.85),f(1.05,-.09,.83),f(-1.05,-.09,.83)];
 const side=[f(1.05,-.09,.83),f(1.05,-.09,-.85),f(1.05,-.47,-.85),f(1.05,-.47,.83)];
 if(selected||playing)glow(ctx,P([x,y+.12,z]),Math.max(14,w*.084),band[room],playing?.43:.26);
 paint(front,'#304752',c+(selected?'d9':'56'),1.1);
 paint(side,'#233e47',c+'65',.9);
 paint(top,data?.board[i]?'#526c6f':'#40585d',c+(selected?'f1':'a1'),selected?1.8:1.05);
 const panel=[f(-.58,.18,-.1),f(.58,.18,-.1),f(.58,1.03,.15),f(-.58,1.03,.15)];
 paint(panel,card?'#567178':'#2e464f',checked?(pass?'#c4f3b7':'#ffb8a0'):c,selected?1.5:1);
 const q=P(f(0,.47,.01)),m=P(f(0,-.31,-.86));
 const font=Math.max(8,Math.min(15,w*.015));
 tag(ctx,q,card||'·',font,card?'#fff7e8':c,2);
 tag(ctx,m,CELLS[i].id,Math.max(7,Math.min(11,w*.012)),c,3);
}
function hoverSlot(P,x,y,w){
 return xs.map((_,i)=>{const p=sonataSlotPoint(P,i);return {i,d:Math.hypot((p[0]-x)*.94,p[1]-y)};})
  .sort((a,b)=>a.d-b.d).find(v=>v.d<Math.max(15,Math.min(49,w*.071)))?.i;
}
export function mountGallery(canvas,select,place){
 let ctx,bg,bgc;
 try{ctx=canvas.getContext('2d',{alpha:false});bg=canvas.ownerDocument.createElement('canvas');bgc=bg.getContext('2d',{alpha:false});}catch{}
 if(!ctx||!bgc){canvas.dataset.sgRenderer='unavailable';return{available:false,render(){}};}
 const win=canvas.ownerDocument.defaultView;let w=0,h=0,dpr=0,P=sonataProject(1,1),data=null;
 function repaint(){
  const b=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(b.width)),nh=Math.max(1,Math.round(b.height)),d=Math.max(1,Math.min(win.devicePixelRatio||1,1.65,1500/nw));
  if(w!==nw||h!==nh||dpr!==d){
   w=nw;h=nh;dpr=d;P=sonataProject(w,h);bg.width=canvas.width=Math.round(w*d);bg.height=canvas.height=Math.round(h*d);
   ctx.setTransform(d,0,0,d,0,0);bgc.setTransform(d,0,0,d,0,0);room(bgc,P,w,h);
  }
  ctx.drawImage(bg,0,0,w,h);
  for(const i of [3,1,2,4,5,0,6])drawSlot(ctx,P,w,data,i);
 }
 function target(e){const r=canvas.getBoundingClientRect();return hoverSlot(P,e.clientX-r.left,e.clientY-r.top,w);}
 canvas.addEventListener('click',e=>{const i=target(e);if(i!=null)select(i);});
 canvas.addEventListener('dragover',e=>{if(target(e)!=null){e.preventDefault();e.dataTransfer.dropEffect='copy';}});
 canvas.addEventListener('drop',e=>{const i=target(e);if(i==null)return;e.preventDefault();const id=e.dataTransfer.getData('text/plain');place(i,id);});
 new win.ResizeObserver(repaint).observe(canvas);
 win.addEventListener('resize',repaint);canvas.dataset.sgRenderer='perspective';
 return{available:true,render(s){data=s;repaint();}};
}
