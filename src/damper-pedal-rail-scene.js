import {noteName} from './damper-pedal-rail-model.js';
const P=(...a)=>a,clip=(n,l,h)=>Math.min(h,Math.max(l,n));
const xOf=(tick,start)=>-8.9+1.48*(tick-start);
const zOf=n=>4.25+(n-44)*.37;
function project(w,h){
 const f=Math.min(w*1.06,h*1.93),a=.53,c=Math.cos(a),s=Math.sin(a);
 return ([x,y,z])=>{const Y=y-9.3,Z=z+17.85,D=Z*c-Y*s;return [w*.5+x*f/D,h*.82-(Y*c+Z*s)*f/D];};
}
export function railPoint(w,h,start,tick){return project(w,h)(P(xOf(tick,start),.53,.5));}
function surface(ctx,p,coords,fill,stroke=null,width=.86){
 ctx.beginPath();coords.forEach((q,i)=>{const [x,y]=p(q);i?ctx.lineTo(x,y):ctx.moveTo(x,y);});
 if(fill){ctx.closePath();ctx.fillStyle=fill;ctx.fill();}
 if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}
}
function box(c,p,x,y,z,w,h,d,a,b,top,stroke='#ac9c94'){
 surface(c,p,[P(x,y,z),P(x+w,y,z),P(x+w,y+h,z),P(x,y+h,z)],a,stroke);
 surface(c,p,[P(x+w,y,z),P(x+w,y,z+d),P(x+w,y+h,z+d),P(x+w,y+h,z)],b,stroke);
 surface(c,p,[P(x,y+h,z),P(x+w,y+h,z),P(x+w,y+h,z+d),P(x,y+h,z+d)],top,stroke);
}
function background(c,p,w,h){
 const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#202a3a');sky.addColorStop(.62,'#4b595f');sky.addColorStop(1,'#253544');
 c.fillStyle=sky;c.fillRect(0,0,w,h);
 const light=c.createRadialGradient(w*.53,h*.18,3,w*.52,h*.22,w*.6);
 light.addColorStop(0,'#f0ae8055');light.addColorStop(1,'#6e849400');c.fillStyle=light;c.fillRect(0,0,w,h);
 surface(c,p,[P(-11,0,-3),P(11,0,-3),P(11,0,22),P(-11,0,22)],'#394f5d','#86959b');
 for(let x=-11;x<=11;x+=1.15)surface(c,p,[P(x,.025,-3),P(x,.025,22)],null,'#5e6c74',.69);
 for(let z=-3;z<=22;z+=1.93)surface(c,p,[P(-11,.04,z),P(11,.04,z)],null,'#656f78',.75);
 box(c,p,-10.3,.05,17.7,20.6,.80,3.2,'#775e54','#5c5160','#8f7868','#b8a591');
 for(let i=0;i<15;i++){
  const x=-9.8+i*1.40;
  box(c,p,x,1.0,18.22,.44,.64,1.96,'#77736e','#53545c','#c6b4a5','#9b9592');
 }
}
function label(c,p,pt,text,color,size){
 const [x,y]=p(pt);c.textAlign='center';c.textBaseline='middle';c.font='740 '+size+'px system-ui';c.fillStyle=color;c.fillText(text,x,y);
}
function map(c,p,w,{brief,start,end,selected,draft,trace,active}){
 const xx=t=>xOf(t,start),font=clip(w*.027,8,14),wall=xx(end);
 const fieldEnd=Math.min(wall+.37,9.4);
 surface(c,p,[P(xx(start)-.35,.12,3.35),P(fieldEnd,.12,3.35),P(fieldEnd,.12,15.9),P(xx(start)-.35,.12,15.9)],'#3f5d68','#75999c');
 for(const part of brief.sections){
  if(part.at<start||part.at>end)continue;
  surface(c,p,[P(xx(part.at),.16,1.55),P(xx(part.at),.16,15.85)],null,part.pcs.length?'#d8ba8f':'#eadad1',1.42);
 }
 if(active!==null&&active>=start&&active<=end){
  surface(c,p,[P(xx(active),.21,1.50),P(xx(active),.21,15.88)],null,'#eaf3ca',2.25);
 }
 for(const n of trace.events){
  const z=zOf(n.midi),bar0=Math.max(n.on,start),bar1=Math.min(n.keyEnds,end),tail0=Math.max(n.keyEnds,start),tail1=Math.min(n.end,end);
  if(bar1>bar0){
   box(c,p,xx(bar0),.23,z,xx(bar1)-xx(bar0),.34,.48,'#99775f','#706270','#e3bb88','#cbb6a5');
   if(w>=370||bar0===selected)label(c,p,P(xx(bar0)+.28,.71,z+.22),noteName(n.midi),'#fff0d6',font);
  }
  if(tail1>tail0)box(c,p,xx(tail0),.23,z,xx(tail1)-xx(tail0),.23,.45,'#48787d','#395961','#90c6c1','#b9ddd6');
 }
 for(const span of trace.pedal.spans){
  const a=Math.max(start,span.from),b=Math.min(end,span.to);
  if(b>a)box(c,p,xx(a),.18,1.40,xx(b)-xx(a),.19,.64,'#5d626f','#505563','#99b9b9','#a8cbc7');
 }
 for(let i=start;i<=end;i++){
  const x=xx(i),at=i===selected,marker=draft.find(m=>m.tick===i);
  box(c,p,x-.29,.12,.25,.58,.35,.58,'#747568','#4e5b66',at?'#f8d89b':marker?marker.down?'#a8d4ca':'#ecc196':'#8a9e9f',at?'#fff1bd':'#b0aba7');
  if(w>395||i%2===0||at||marker)label(c,p,P(x,.57,.53),marker?(marker.down?'下':'抬'):String(i),'#27303a',font);
 }
}
export function mountRail(canvas,choose){
 let c;try{c=canvas.getContext('2d',{alpha:false});}catch{/* native */}
 if(!c){canvas.dataset.renderer='unavailable';return {render(){}};}
 canvas.dataset.renderer='perspective';
 const win=canvas.ownerDocument.defaultView,cache=canvas.ownerDocument.createElement('canvas');let back;
 try{back=cache.getContext('2d',{alpha:false});}catch{/* direct */}
 let w=0,h=0,dpr=0,p,state;
 function draw(){
  if(!state)return;
  const r=canvas.getBoundingClientRect(),nw=Math.max(1,Math.round(r.width)),nh=Math.max(1,Math.round(r.height)),nd=Math.min(win.devicePixelRatio||1,2,1600/nw);
  if(w!==nw||h!==nh||dpr!==nd){
   w=nw;h=nh;dpr=nd;p=project(w,h);canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);c.setTransform(dpr,0,0,dpr,0,0);
   if(back){cache.width=canvas.width;cache.height=canvas.height;back.setTransform(dpr,0,0,dpr,0,0);background(back,p,w,h);}
  }
  if(back)c.drawImage(cache,0,0,w,h);else background(c,p,w,h);
  map(c,p,w,state);
 }
 canvas.addEventListener('pointerdown',e=>{
  if(e.button!==0||e.isPrimary===false||!state)return;
  const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*w/r.width,y=(e.clientY-r.top)*h/r.height;
  let best=Math.max(13,Math.min(35,w*.052)),hit=null;
  for(let i=state.start;i<=state.end;i++){
   const [a,b]=railPoint(w,h,state.start,i),d=Math.hypot(x-a,y-b);if(d<best){best=d;hit=i;}
  }
  if(hit!==null){e.preventDefault();choose(hit);}
 });
 if(win.ResizeObserver)new win.ResizeObserver(draw).observe(canvas);else win.addEventListener('resize',draw);
 return {render(next){state=next;draw();}};
}
