import {LOW,chordAt,spaceAt,pitchName} from './jazz-comping-stand-model.js';
const corners=(x,z,w,d,h=0)=>[[x,z,h],[x+w,z,h],[x+w,z+d,h],[x,z+d,h]];
const midpoint=pts=>[pts.reduce((a,b)=>a+b[0],0)/pts.length,pts.reduce((a,b)=>a+b[1],0)/pts.length];
const inside=(point,poly)=>{
 let dir=0;
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],v=(b[0]-a[0])*(point[1]-a[1])-(b[1]-a[1])*(point[0]-a[0]);
  if(Math.abs(v)<.01)continue;
  if(dir&&Math.sign(v)!==dir)return false;
  dir=Math.sign(v);
 }
 return true;
};
export function projectedControls(w,h,n){
 const project=([x,z,lift=0])=>{
  const scale=.54+.45*z;
  return [w*.5+(x-.5)*w*.94*scale,h*(.20+.72*z-lift*scale)];
 };
 const shape=(x,z,ww,dd,lift=0)=>corners(x,z,ww,dd,lift).map(project);
 const slots=Array.from({length:n},(_,i)=>shape(.042+.916*i/n,.51,.916/n-.006,.142,.036));
 const keys=Array.from({length:12},(_,i)=>shape(.044+(i%6)*.152,.75+.111*Math.floor(i/6),.144,.089,.034));
 return {project,shape,slots,keys,slotCenters:slots.map(midpoint),keyCenters:keys.map(midpoint)};
}
export function mountStage(canvas,input,keyboard){
 let ctx=null;
 try{ctx=canvas.getContext('2d');}catch{}
 if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
 canvas.dataset.renderer='jazz-perspective';
 let view=null,hit=null;
 function render(data){
  view=data;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const n=data.brief.beats*2,g=projectedControls(w,h,n),{brief,base}=data;
  hit=g;
  const polygon=(p,fill,stroke)=>{
   ctx.beginPath();ctx.moveTo(...p[0]);p.slice(1).forEach(q=>ctx.lineTo(...q));ctx.closePath();
   ctx.fillStyle=fill;ctx.fill();
   if(stroke){ctx.lineWidth=1;ctx.strokeStyle=stroke;ctx.stroke();}
  };
  const box=(x,z,l,b,level,top,front,side,stroke=null)=>{
   const bottom=g.shape(x,z,l,b),p=g.shape(x,z,l,b,level);
   polygon([p[3],p[2],bottom[2],bottom[3]],front);
   polygon([p[1],bottom[1],bottom[2],p[2]],side);
   polygon(p,top,stroke);return p;
  };
  const text=(s,x,y,fill='#eee3cf',size=11,align='center')=>{
   ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillStyle=fill;ctx.font='600 '+size+'px ui-monospace,monospace';ctx.fillText(s,x,y);
  };
  const grad=ctx.createLinearGradient(0,0,0,h);grad.addColorStop(0,'#111329');grad.addColorStop(.56,'#202737');grad.addColorStop(1,'#0c1118');
  ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  for(const [x,light] of [[.26,'#8c6d9865'],[.77,'#d49c6972']]){
   const glow=ctx.createRadialGradient(w*x,h*.12,0,w*x,h*.12,h*.4);
   glow.addColorStop(0,light);glow.addColorStop(1,'#0000');
   ctx.fillStyle=glow;ctx.fillRect(0,0,w,h*.54);
   ctx.fillStyle='#f2d3a6';ctx.fillRect(w*x-11,h*.075,22,2);
   ctx.strokeStyle='#8b809c';ctx.strokeRect(w*x-16,h*.067,32,8);
  }
  box(.07,.05,.86,.235,.07,'#303044','#1d212d','#151a23','#76667e');
  for(const [x,title,c] of [[.30,'BASS','#7cb29b'],[.5,'SOLO','#d8b2f2'],[.70,'DRUM','#efc58e']]){
   const pos=g.project([x,.183,.1]);
   box(x-.07,.135,.14,.095,.066,c,'#33313b','#262836','#b0a5ab');
   text(title,pos[0],pos[1],c,w<360?8:10);
  }
  box(.002,.281,.996,.442,.031,'#243341','#101b24','#111827','#52696d');
  const x=i=>.042+.916*i/n;
  const cw=.916/n;
  for(let i=0;i<n;i++){
   const t=base+i,rest=spaceAt(brief,t),seg=chordAt(brief,t);
   const now=data.play===t,sel=data.at===t;
   polygon(g.slots[i],now?'#96d8c3':sel?'#d3ad78':rest?'#564568':i%2?'#1e3c42':'#2d4e51',sel?'#ffe4ae':now?'#defef4':'#5b767c');
   // Purple denotes a space cue printed on the lead sheet, not withheld chord answers.
   polygon(g.shape(x(i),.381,cw-.006,.112,.034),rest?'#8968a8':'#34384c',rest?'#bc9bd4':'#57647a');
   const pt=midpoint(g.slots[i]);
   text(String(t),pt[0],pt[1]+4,sel||now?'#142224':'#f3ece4',w<400?11:12);
   const pp=g.project([x(i)+cw*.47,.36,.037]);
   if(i===0||seg.at===t)text(seg.symbol,pp[0]+(seg.symbol.length>5?7:0),pp[1],'#ffdda6',w<360?9:11);
  }
  for(const [at,len,midi] of brief.lead){
   const a=Math.max(at,base),b=Math.min(at+len,base+n);
   if(b<=a)continue;
   const z=.423+(84-midi)*.0032;
   box(x(a-base),z,Math.max(.006,cw*(b-a)-.004),.018,.072,'#d7aaf5','#936eb2','#78609b');
  }
  for(const e of data.draft){
   const a=Math.max(e.at,base),b=Math.min(e.at+e.len,base+n);
   if(b<=a)continue;
   const selected=e.at===data.at;
   box(x(a-base),.657,cw*(b-a)-.007,.046,selected?.09:.067,selected?'#ffcf8c':'#d3a363','#855c35','#9a7349');
  }
  box(.008,.72,.984,.265,.022,'#343137','#161a23','#182029','#746a71');
  for(let i=0;i<12;i++){
   const p=LOW+12*data.bank+i,sel=data.pitches.includes(p);
   const key=g.keys[i],point=midpoint(key);
   polygon(key,sel?'#92e6c5':'#293d42',sel?'#e2ffed':'#648086');
   text(pitchName(p),point[0],point[1]+2,sel?'#182c25':'#e6efee',w<340?10:12);
  }
 }
 canvas.addEventListener('click',e=>{
  if(!hit||!view)return;
  const rect=canvas.getBoundingClientRect(),point=[(e.clientX-rect.left)*canvas.clientWidth/rect.width,(e.clientY-rect.top)*canvas.clientHeight/rect.height];
  const at=hit.slots.findIndex(p=>inside(point,p));
  if(at>=0){input('time',view.base+at);return;}
  const key=hit.keys.findIndex(p=>inside(point,p));
  if(key>=0)input('pitch',LOW+view.bank*12+key);
 });
 canvas.addEventListener('keydown',e=>{
  if(e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;
  if(['ArrowLeft','ArrowRight','Home','End','PageUp','PageDown'].includes(e.key)){e.preventDefault();keyboard(e.key);}
 });
 if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(view)render(view);}).observe(canvas);
 else window.addEventListener('resize',()=>{if(view)render(view);});
 return {render};
}
