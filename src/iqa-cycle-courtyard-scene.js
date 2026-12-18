import {COUNT} from './iqa-cycle-courtyard-model.js';
const INK={dum:'#ffcc94',tak:'#b9e7e3',ornament:'#e1d0ed',empty:'#677085'};
export function courtLayout(w,h){
 const rx=Math.min(w*.382,h*.64),ry=h*.273,cx=w*.5,cy=h*.51;
 const dx=rx*.625,dy=ry*.63;
 const pad=Math.max(10,Math.min(16,rx*.106));
 const points=Array.from({length:COUNT},(_,i)=>{
  const t=-Math.PI/2+i*2*Math.PI/COUNT;
  return {i,x:cx+rx*Math.cos(t),y:cy+ry*Math.sin(t),r:pad};
 });
 return {cx,cy,rx,ry,dx,dy,points};
}
function ellipse(c,x,y,rx,ry,fill,stroke=null,width=1){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);
 if(fill){c.fillStyle=fill;c.fill();}
 if(stroke){c.lineWidth=width;c.strokeStyle=stroke;c.stroke();c.lineWidth=1;}
}
function label(c,x,y,t,shade,size=13){
 c.fillStyle=shade;c.font='780 '+size+'px system-ui,sans-serif';
 c.textAlign='center';c.textBaseline='middle';c.fillText(t,x,y);
}
export function mountCourt(canvas,react){
 let c;try{c=canvas.getContext('2d',{alpha:false});}catch{/* native equivalent */}
 if(!c)return null;
 let state=null,raf=0,discard=false,down;
 function renderFrame(){
  raf=0;if(!state||discard||canvas.hidden||canvas.ownerDocument.hidden)return;
  const r=canvas.getBoundingClientRect(),w=r.width,h=r.height;
  if(w<1||h<1)return;
  const d=Math.min(devicePixelRatio||1,2),W=Math.round(w*d),H=Math.round(h*d);
  if(canvas.width!==W)canvas.width=W;if(canvas.height!==H)canvas.height=H;
  c.setTransform(W/w,0,0,H/h,0,0);
  const {cx,cy,rx,ry,dx,dy,points}=courtLayout(w,h);
  const base=c.createLinearGradient(0,0,0,h);
  base.addColorStop(0,'#24324b');base.addColorStop(.61,'#344d58');base.addColorStop(1,'#1d2b3d');
  c.fillStyle=base;c.fillRect(0,0,w,h);
  const glow=c.createRadialGradient(cx,cy-ry*.5,4,cx,cy,Math.max(w*.55,h*.71));
  glow.addColorStop(0,'#ddb97f60');glow.addColorStop(1,'#5c685700');
  c.fillStyle=glow;c.fillRect(0,0,w,h);
  for(let i=0;i<20;i++){
   const center=(i+.5)*w/20;
   const side=12+w/44;
   c.beginPath();c.moveTo(center-side,h*.25);c.lineTo(center-side,h*.13);c.quadraticCurveTo(center,h*.035,center+side,h*.13);
   c.lineTo(center+side,h*.25);c.strokeStyle='#b9a79945';c.stroke();
  }
  ellipse(c,cx,cy+h*.042,rx*1.14,ry*1.14,'#17233696');
  ellipse(c,cx,cy+ry*.17,rx*1.09,ry*1.05,'#4b3e45','#805961');
  const stone=c.createLinearGradient(0,cy-ry,0,cy+ry);
  stone.addColorStop(0,'#867778');stone.addColorStop(.54,'#4a515a');stone.addColorStop(1,'#3a3e4f');
  ellipse(c,cx,cy,rx*1.09,ry*1.08,stone,'#ac9486',1.3);
  ellipse(c,cx,cy,rx,ry,null,'#e2caa36c',1.2);
  ellipse(c,cx,cy+ry*.22,dx,dy,'#543a3b','#94776c',1.5);
  ellipse(c,cx,cy+ry*.13,dx*.83,dy*.79,'#6f4746');
  // The annulus is the playable rim; use a separate material rather than a
  // dark guide line across an otherwise continuous skin. Nothing encodes a hit answer.
  const hoop=c.createLinearGradient(0,cy-dy,0,cy+dy);
  hoop.addColorStop(0,'#66505b');hoop.addColorStop(.48,'#43394e');hoop.addColorStop(1,'#302936');
  ellipse(c,cx,cy,dx,dy,hoop,'#f7d8a7',2);
  const head=c.createRadialGradient(cx-dx*.17,cy-dy*.14,1,cx,cy,dx*.70);
  head.addColorStop(0,'#e1b88d');head.addColorStop(.65,'#ba9675');head.addColorStop(1,'#997664');
  ellipse(c,cx,cy,dx*.66,dy*.66,head,'#dabe99',1.5);
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6;
   ellipse(c,cx+Math.cos(a)*dx*.91,cy+Math.sin(a)*dy*.89,2.1,1.8,'#352f40','#cfbcab',.7);
  }
  label(c,cx,cy-2,'DUM', '#292435',Math.min(22,w*.055));
  label(c,cx,cy-dy*.82,'TAK', '#fff0d2',Math.min(17,w*.035));
  for(const {i,x,y,r} of points){
   const mark=state.draft[i],swatch=INK[mark||'empty'],chosen=i===state.at;
   ellipse(c,x,y+3,r+.1,r*.78,'#241e2b','#414659');
   ellipse(c,x,y,r,r,mark?swatch:'#34394c',chosen?'#fff0bd':swatch,chosen?2.2:1);
   if(chosen)ellipse(c,x,y,r+3,r+3,null,'#232431',1.8);
   label(c,x,y,mark==='ornament'?'·':mark==='dum'?'D':mark==='tak'?'T':String(i+1),mark?'#27242b':'#efdfd3',
    Math.max(9,Math.min(13,r*.85)));
  }
  label(c,cx,cy+ry*1.26,'16 subdivisions  /  8 quarter beats','#f7e5ce',Math.min(13,w*.038));
 }
 const soon=()=>{if(!raf&&state&&!discard&&!canvas.hidden&&!canvas.ownerDocument.hidden)raf=requestAnimationFrame(renderFrame);};
 function hit(e){
  const r=canvas.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,g=courtLayout(r.width,r.height);
  const nearest=g.points.map(p=>({...p,d:Math.hypot(x-p.x,y-p.y)})).sort((a,b)=>a.d-b.d)[0];
  if(nearest.d<=nearest.r+2)return {kind:'slot',i:nearest.i};
  const radial=Math.hypot((x-g.cx)/g.dx,(y-g.cy)/g.dy);
  if(radial<=1.06)return {kind:radial<=.66?'dum':'tak'};
  return null;
 }
 const press=e=>{const p=hit(e);down=p&&e.isPrimary&&e.button===0?{...p,x:e.clientX,y:e.clientY,id:e.pointerId}:null;};
 const cancel=()=>{down=null;};
 const move=e=>{if(down?.id===e.pointerId&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>9)cancel();};
 const release=e=>{const p=hit(e),prior=down;cancel();if(p&&prior?.id===e.pointerId&&p.kind===prior.kind&&p.i===prior.i)react(p);};
 const handlers={pointerdown:press,pointermove:move,pointerup:release,pointercancel:cancel,pointerleave:cancel};
 for(const [n,fn] of Object.entries(handlers))canvas.addEventListener(n,fn);
 const obs=new ResizeObserver(soon);obs.observe(canvas);
 return {
  update(next){state=next;soon();},cancel(){if(raf)cancelAnimationFrame(raf);raf=0;},restore:soon,
  dispose(){discard=true;obs.disconnect();if(raf)cancelAnimationFrame(raf);for(const [n,fn] of Object.entries(handlers))canvas.removeEventListener(n,fn);},
 };
}
