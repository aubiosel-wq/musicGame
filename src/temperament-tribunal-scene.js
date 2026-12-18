import {RAIL_CENTS, cents, isLocked} from './temperament-tribunal-model.js';
const keys=['third','fifth'];
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
const corners=(x,z,w,d,y=0)=>[[x,z,y],[x+w,z,y],[x+w,z+d,y],[x,z+d,y]];
const mix=(p,q,u)=>[p[0]+(q[0]-p[0])*u,p[1]+(q[1]-p[1])*u];
export function railGeometry(w,h){
 const project=([x,z,lift=0])=>{
  const scale=.50+.50*z;
  return [w*(.50+(x-.50)*scale*.97),h*(.20+.70*z-lift*scale)];
 };
 const poly=(x,z,ww,d,y=0)=>corners(x,z,ww,d,y).map(project);
 const rails=Object.fromEntries(keys.map((key,i)=>{
  const z=.53+i*.225,a=project([.12,z,.076]),b=project([.88,z,.076]);
  return [key,{z,a,b,point:offset=>mix(a,b,clamp((offset+RAIL_CENTS)/(2*RAIL_CENTS),0,1))}];
 }));
 return {project,poly,rails};
}
export function mountTribunal(canvas,onAdjust){
 let ctx;
 try{ctx=canvas.getContext('2d');}catch{}
 if(!ctx){canvas.dataset.renderer='unavailable';return {render(){}};}
 canvas.dataset.renderer='3d-tribunal';
 let view=null,hits=null,held=null;
 function render(v){
  view=v;
  const w=canvas.clientWidth,h=canvas.clientHeight;if(!w||!h)return;
  const dpr=Math.min(2,devicePixelRatio||1);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);
  const g=railGeometry(w,h);hits=g.rails;
  const poly=(p,fill,stroke)=>{
   ctx.beginPath();ctx.moveTo(...p[0]);for(const q of p.slice(1))ctx.lineTo(...q);ctx.closePath();
   ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
  };
  const box=(x,z,l,b,level,colorA,colorB,colorC,edge=null)=>{
   const top=g.poly(x,z,l,b,level),base=g.poly(x,z,l,b);
   poly([top[1],base[1],base[2],top[2]],colorC);
   poly([top[3],top[2],base[2],base[3]],colorB);
   poly(top,colorA,edge);return top;
  };
  const line=(p,q,color,width=1)=>{
   ctx.beginPath();ctx.moveTo(...p);ctx.lineTo(...q);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
  };
  const text=(t,p,color,size,align='center')=>{
   ctx.font='650 '+size+'px ui-monospace,monospace';ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(t,...p);
  };
  const bg=ctx.createLinearGradient(0,0,w*.36,h);
  bg.addColorStop(0,'#0b1027');bg.addColorStop(.48,'#283744');bg.addColorStop(1,'#121e29');
  ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
  const halo=ctx.createRadialGradient(w*.52,h*.19,.2,w*.52,h*.19,h*.48);
  halo.addColorStop(0,'#f5d4a667');halo.addColorStop(1,'#554d5e00');
  ctx.fillStyle=halo;ctx.fillRect(0,0,w,h*.70);
  for(let i=0;i<9;i++){
   const x=-.26+i*.19;
   line(g.project([x,0,0]),g.project([x,1.12,0]),'#8298aa27');
  }
  for(let j=0;j<8;j++)line(g.project([-.4,j*.15,0]),g.project([1.4,j*.15,0]),'#8298aa2a');
  box(.18,.015,.64,.247,.125,'#3c4657','#202a37','#263244','#9b9e9c');
  const seat=g.project([.5,.15,.125]),title=[seat[0],Math.max(h*.07,seat[1]-.05*h)];
  text(v.brief.rootName+' · '+v.brief.root.toFixed(3)+' Hz',title,'#ffecd0',w<340?12:15);
  text('REFERENCE',g.project([.5,.234,.125]),'#d7c6b2',w<340?8:10);
  line(g.project([.5,.26,.125]),g.project([.25,.416,.05]),'#56c5b6',2);
  line(g.project([.5,.26,.125]),g.project([.768,.423,.05]),'#e3b875',2);
  box(.018,.35,.965,.56,.026,'#293747','#151e2a','#18242e','#7e8a9a');
  for(const key of keys){
   const rail=g.rails[key],z=rail.z;
   const lock=isLocked(v.brief,v.take,key),routed=v.view===key;
   const color=lock?'#aeabac':key==='third'?'#a8f0dc':'#ffd49a';
   const railBg=lock?'#333841':key==='third'?'#28515b':'#534537';
   box(.062,z-.067,.875,.142,.048,railBg,'#111b24','#1f2938',routed?color:'#677481');
   line(rail.a,rail.b,lock?'#979797':color,2.5);
   for(let i=0;i<=8;i++){
    const p=mix(rail.a,rail.b,i/8);
    line([p[0],p[1]+5],[p[0],p[1]+(i%4===0?15:10)],'#b2bcc6');
   }
   const offset=cents(v.pitches[key],v.brief.center[key]),q=rail.point(offset),x=.12+.76*clamp((offset+RAIL_CENTS)/(2*RAIL_CENTS),0,1);
   const heel=box(x-.044,z-.036,.088,.074,.125,color,'#414f52','#2e414b',routed?'#fff8ed':null);
   const hy=(heel[0][1]+heel[2][1])/2;
   text(lock?'锁':'◆',[q[0],hy],lock?'#282e38':'#162b30',w<340?9:12);
   const label=key==='third'?'III':'V',p=g.project([.073,z-.078,.06]);
   text(label+'  '+v.brief.names[key]+'  '+v.pitches[key].toFixed(3)+' Hz',p,color,w<340?11:13,'left');
   const lo=[rail.a[0],rail.a[1]+23],hi=[rail.b[0],rail.b[1]+23];
   text('−'+RAIL_CENTS,lo,'#e1e3e8',w<340?8:10);
   text('+'+RAIL_CENTS,hi,'#e1e3e8',w<340?8:10);
  }
  const stamp=g.project([.5,1.075,.041]);
  text((v.take==='a'?'DOSSIER A':'DOSSIER B')+(v.playing?'  ·  MONITOR ON':''),stamp,'#d3dbe1',w<340?9:12);
 }
 function pos(e){
  const r=canvas.getBoundingClientRect();
  return [(e.clientX-r.left)*canvas.clientWidth/r.width,(e.clientY-r.top)*canvas.clientHeight/r.height];
 }
 function apply(key,x){
  const rail=hits[key],u=clamp((x-rail.a[0])/(rail.b[0]-rail.a[0]),0,1);
  onAdjust(key,(2*u-1)*RAIL_CENTS);
 }
 canvas.addEventListener('pointerdown',e=>{
  if(!view||!hits||held||e.button!==0||!e.isPrimary)return;
  const [x,y]=pos(e);
  const key=keys.find(k=>{const r=hits[k];return x>=r.a[0]-9&&x<=r.b[0]+9&&Math.abs(y-r.a[1])<=25;});
  if(!key||isLocked(view.brief,view.take,key))return;
  held={id:e.pointerId,key};canvas.setPointerCapture(e.pointerId);apply(key,x);
 });
 canvas.addEventListener('pointermove',e=>{if(held?.id===e.pointerId)apply(held.key,pos(e)[0]);});
 const release=e=>{if(held?.id===e.pointerId)held=null;};
 for(const name of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(name,release);
 if(typeof ResizeObserver==='function')new ResizeObserver(()=>{if(view)render(view);}).observe(canvas);
 else window.addEventListener('resize',()=>{if(view)render(view);});
 return {render};
}
