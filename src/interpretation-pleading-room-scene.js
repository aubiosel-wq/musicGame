import {pitchName} from './interpretation-pleading-room-model.js';
const rect=(x,z,l,w,h=0)=>[[x,z,h],[x+l,z,h],[x+l,z+w,h],[x,z+w,h]];
const mid=p=>[p.reduce((a,b)=>a+b[0],0)/p.length,p.reduce((a,b)=>a+b[1],0)/p.length];
function hit(point,poly){
 let sign=0;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],cross=(b[0]-a[0])*(point[1]-a[1])-(b[1]-a[1])*(point[0]-a[0]);
  if(Math.abs(cross)<1e-6)continue;
  if(sign&&sign!==Math.sign(cross))return false;
  sign=Math.sign(cross);
 }
 return true;
}
const controlNames={raw:'原始',gate:'统一收音',level:'统一增益'};
export function deskGeometry(w,h,brief,start){
 const project=([x,z,l=0])=>{
  const k=.58+.41*z;
  return [w*(.5+(x-.5)*k*.965),h*(.21+.70*z-l*k)];
 };
 const poly=(x,z,ww,d,l=0)=>rect(x,z,ww,d,l).map(project);
 const ticks=brief.beats*2,x=at=>.025+.95*(at-start)/ticks;
 const controls=Object.fromEntries(Object.keys(controlNames).map((key,i)=>{
  const spec=[.045+.306*i,.803,.296,.098,.082];
  const shape=poly(...spec);
  return [key,{spec,shape,point:mid(shape)}];
 }));
 const tiles={};
 for(const n of brief.notes){
  const a=Math.max(n.on,start),b=Math.min(n.on+n.written,start+ticks);if(b<=a)continue;
  const z=n.voice==='upper'?.405:.618;
  const spec=[x(a)+.006,z,x(b)-x(a)-.012,.137,.082];
  const shape=poly(...spec);
  tiles[n.id]={note:n,spec,shape,point:mid(shape)};
 }
 return {project,poly,ticks,x,controls,tiles};
}
export function mountDesk(canvas,choose){
 let ctx;
 try{ctx=canvas.getContext('2d');}catch{}
 if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
 canvas.dataset.renderer='evidence-perspective';
 let saved,desk;
 function render(v){
  saved=v;const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const dpr=Math.min(2,devicePixelRatio||1);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const g=deskGeometry(w,h,v.brief,v.start);desk=g;
  function shape(p,fill,stroke=null){
   ctx.beginPath();ctx.moveTo(...p[0]);for(const q of p.slice(1))ctx.lineTo(...q);ctx.closePath();
   ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
  }
  function box(x,z,l,b,level,top,face,side,edge=null){
   const p=g.poly(x,z,l,b,level),q=g.poly(x,z,l,b);
   shape([p[1],q[1],q[2],p[2]],side);shape([p[3],p[2],q[2],q[3]],face);shape(p,top,edge);return p;
  }
  function text(t,pt,c,size=11,align='center'){
   ctx.font='660 '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=c;ctx.fillText(t,...pt);
  }
  const room=ctx.createLinearGradient(0,0,w*.25,h);
  room.addColorStop(0,'#12162d');room.addColorStop(.5,'#40374c');room.addColorStop(1,'#101e29');
  ctx.fillStyle=room;ctx.fillRect(0,0,w,h);
  const glow=ctx.createRadialGradient(w*.51,h*.15,0,w*.51,h*.15,h*.6);
  glow.addColorStop(0,'#ffe1b460');glow.addColorStop(1,'#6c476000');ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
  box(.12,.045,.76,.725,.041,'#354654','#212c3a','#25303c','#778493');
  box(.095,.34,.81,.431,.047,'#293744','#1d2934','#222e39','#637d87');
  text('固定谱的两种演法',g.project([.5,.12,.142]),'#f7dfc6',w<360?13:16);
  for(const [x,id,color] of [[.33,'A','#8bddc6'],[.65,'B','#d8b2ed']]){
   const p=box(x-.1,.11,.2,.135,.069,v.playing?color:'#4b485d','#262b3a','#28293b','#a498ab');
   text(id,mid(p),v.playing?'#1a2827':color,14);
  }
  text('上声部',g.project([.20,.349,.067]),'#d2f1ed',w<360?10:12);
  text('低声部',g.project([.20,.558,.067]),'#fce1c3',w<360?10:12);
  for(let i=0;i<g.ticks;i++){
   const tick=v.start+i;const pos=g.project([g.x(tick)+.95/g.ticks*.47,.768,.053]);
   text(String(tick),pos,'#e5e5eb',w<360?9:10);
  }
  for(const tile of Object.values(g.tiles)){
   const [x,z,l,d,hi]=tile.spec,event=tile.note.id,selected=event===v.selected,
      sup=event===v.support,opp=event===v.counter;
   const upper=tile.note.voice==='upper',color=upper?'#4f7980':'#846a50';
   const tiles=box(x,z,l,d,hi,selected?'#e4c292':color,'#233847','#253441',selected?'#ffedcc':upper?'#87aeb3':'#b49b7f');
   text(pitchName(tile.note.pitch),mid(tiles),selected?'#2d2b2b':'#fff8ed',w<350?10:13);
   if(sup||opp){
    const p=g.project([x+l*.5,z+.03,hi+.043]);
    ctx.beginPath();ctx.arc(...p,7,0,Math.PI*2);ctx.fillStyle=sup&&opp?'#f1f0f6':sup?'#ffd69a':'#d4aff4';ctx.fill();
    text(sup&&opp?'2':sup?'＋':'−',p,'#272339',10);
   }
  }
  for(const [id,ctl] of Object.entries(g.controls)){
   const active=id===v.control,p=box(...ctl.spec,active?'#a7e8d8':'#3b4d59','#253240','#273848',active?'#e5fff5':'#839aa1');
   text(controlNames[id],mid(p),active?'#162b28':'#f5f3ee',w<360?10:13);
  }
 }
 canvas.addEventListener('click',e=>{
  if(!desk)return;
  const r=canvas.getBoundingClientRect(),p=[(e.clientX-r.left)*canvas.clientWidth/r.width,(e.clientY-r.top)*canvas.clientHeight/r.height];
  for(const [id,tile] of Object.entries(desk.tiles))if(hit(p,tile.shape)){choose('note',id);return;}
  for(const [id,tile] of Object.entries(desk.controls))if(hit(p,tile.shape)){choose('control',id);return;}
 });
 if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(saved)render(saved);}).observe(canvas);
 else window.addEventListener('resize',()=>{if(saved)render(saved);});
 return {render};
}
