const finite=Number.isFinite;
const resolvedIndex=(n,max)=>Number.isInteger(n)&&n>=0&&n<max?n:0;
const sub=(a,b)=>a.map((n,i)=>n-b[i]),dot=(a,b)=>a.reduce((r,n,i)=>r+n*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>a.map(n=>n/Math.hypot(...a));
const cameras={bench:[-2.38,4.65,16.9],path:[2.48,3.48,17.55]};
const valveSeats=[[-3.56,-3.24,2.03],[-.87,-3.24,1.98],[-3.56,-.67,1.96],[-.87,-.67,1.94]];
const partialY=i=>-2.80+2.65*i;
export function projectTrumpetLipSlur(w,h,study,view={}){
  const slots=study?.slots, valves=study?.valveOptions, partials=study?.partialOptions;
  if(!finite(w)||!finite(h)||w<248||h<420||!Array.isArray(slots)||slots.length<1||slots.length>5||
    !Array.isArray(valves)||valves.length!==4||!Array.isArray(partials)||partials.length!==4||!finite(study.ticks)||study.ticks<=0)
   return {available:false,targets:[]};
  const n=slots.length, value=view.viewpoint??view.look??view.mode, look=value==='path'?'path':'bench';
  const slot=resolvedIndex(view.slot??view.selectedSlot,n);
  const b={x:10,y:54,w:w-20,h:h-187};
  const camera=cameras[look],target=[0,1.21,0],f=unit(sub(target,camera)),m=unit(cross(f,[0,1,0])),up=cross(m,f);
  const raw=p=>{const q=sub(p,camera),d=dot(q,f);return{x:dot(q,m)/d,y:-dot(q,up)/d,d};};
  const nodes=[];for(const x of [-4.37,4.37])for(const y of [-4.15,5.95])for(const z of [-1.95,2.35])nodes.push(raw([x,y,z]));
  const a=nodes.map(k=>k.x),z=nodes.map(k=>k.y),lo=Math.min(...a),hi=Math.max(...a),top=Math.min(...z),bot=Math.max(...z);
  const fov=Math.min((b.w-18)/(hi-lo),(b.h-22)/(bot-top));
  const point=k=>{const p=raw(k);return{x:b.x+b.w/2+(p.x-(lo+hi)/2)*fov,y:b.y+b.h/2+(p.y-(top+bot)/2)*fov,z:p.d};};
  const hit=(v,k,value)=>{const {x,y}=point(v);return{x:x-22,y:y-22,w:44,h:44,kind:k,value,p:v};};
  const targets=[];
  for(let i=0;i<valves.length;i++)targets.push(hit(valveSeats[i],'valve',valves[i].id));
  for(let i=0;i<partials.length;i++)targets.push(hit([3.46,partialY(i),2.16],'partial',partials[i]));
  const sz=Math.min(n,3),sw=(w-26-(sz-1)*6)/sz;
  for(let i=0;i<n;i++)targets.push({kind:'slot',value:i,x:13+(i%sz)*(sw+6),y:h-103+Math.floor(i/sz)*48,w:sw,h:44});
  return {available:true,w,h,look,bounds:b,point,targets,slot};
}
export function hitTrumpetLipSlur(s,x,y){
 if(!s?.available||!finite(x)||!finite(y))return null;
 const t=s.targets.find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h);
 return t?{kind:t.kind,value:t.value}:null;
}
const TUBE=['#e8c18a','#b6d9d4','#dcb5a6','#c0c8e9'];
const ROUTES={open:'空阀',v2:'二阀',v23:'二三阀',v13:'一三阀'};
const JOIN={step:'已写 · 同次发音内离散更替',reattack:'已写 · 重新起音',glide:'已写 · 连续滑音对照'};
const depthFor=i=>-1.33+i*.83;
function rowAt(study,view,i){
 const v=view.draft?.caseId===study.id?view.draft.rows?.[i]:null;
 const valve=study.valveOptions.findIndex(it=>it.id===v?.valve),
  partial=study.partialOptions.indexOf(v?.partial), join=typeof v?.join==='string'&&Object.hasOwn(JOIN,v.join)?v.join:null;
 return {valve,partial,join};
}
function txt(c,t,x,y,color='#f4ecdc',size=11,align='left',weight=560){
 c.fillStyle=color;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y);
}
function box(c,{x,y,w,h},fill,stroke=null){
 c.fillStyle=fill;c.fillRect(x,y,w,h);
 if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.strokeRect(x+.5,y+.5,w-1,h-1);}
}
function poly(c,a,fill){
 if(!a.length)return;
 c.beginPath();c.moveTo(a[0].x,a[0].y);for(const p of a.slice(1))c.lineTo(p.x,p.y);c.closePath();c.fillStyle=fill;c.fill();
}
function line(c,a,ink,width=1,dashes=[]){
 if(a.length<2)return;
 c.beginPath();c.moveTo(a[0].x,a[0].y);for(const p of a.slice(1))c.lineTo(p.x,p.y);
 c.strokeStyle=ink;c.lineWidth=width;c.setLineDash(dashes);c.stroke();c.setLineDash([]);
}
function dotAt(c,p,r,ink,stroke=null){
 c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fillStyle=ink;c.fill();
 if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}
}
function ring(c,p,r,stroke){
 c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.strokeStyle=stroke;c.lineWidth=1.15;c.stroke();
}
function court(c,s,study,view,rows){
 const P=s.point,Q=(x,y,z)=>P([x,y,z]);
 const xAt=t=>-2.38+4.51*t/study.ticks;
 const back=study.id==='transfer'?'#414f62':'#4d5861';
 poly(c,[Q(-4.37,-4.14,-1.95),Q(4.37,-4.14,-1.95),Q(4.37,5.95,-1.95),Q(-4.37,5.95,-1.95)],back);
 for(let x=-4.18;x<4.3;x+=.57)line(c,[Q(x,-4.11,-1.92),Q(x,5.91,-1.92)],'#8c9caa6e',.68);
 poly(c,[Q(-4.37,-4.14,-1.92),Q(4.37,-4.14,-1.92),Q(4.37,-4.14,2.35),Q(-4.37,-4.14,2.35)],'#5e6f78');
 for(const z of [-1.70,-.98,-.26,.46,1.18,1.90,2.32])line(c,[Q(-4.32,-4.12,z),Q(4.32,-4.12,z)],'#97a4a56f',.82);
 for(const x of [-4.15,-3.28,-2.40,-1.53,-.65,.22,1.10,1.97,2.85,3.72])
  line(c,[Q(x,-4.11,-1.91),Q(x,-4.11,2.31)],'#7f989e80',.66);
 for(const side of [-4.18,4.11]){
  poly(c,[Q(side-.08,-4.12,-1.56),Q(side+.08,-4.12,-1.56),Q(side+.08,5.82,-1.56),Q(side-.08,5.82,-1.56)],'#8b9287');
 }
 const baseY=-3.94;
 for(let i=0;i<study.valveOptions.length;i++){
  const z=depthFor(i),bend=1.98-i*.10;
  const brass=[Q(-4.05,baseY,-1.43),Q(-3.35,baseY,z),Q(-2.26,baseY,z),
   Q(bend-.32,baseY,z),Q(bend,baseY+.26,z+.10),Q(bend+.53,baseY+.39,z+.10),
   Q(bend+.92,baseY+.28,-1.33)].filter(Boolean);
  line(c,brass,'#364249',5.2);line(c,brass,'#a18364',3.2);
  line(c,brass.map(p=>({x:p.x,y:p.y-.7})),'#e4bc84',.8);
  const cap=Q(bend+.93,baseY+.28,-1.33);dotAt(c,cap,i===0?4:2.55,'#e1b67e','#5b564e');
 }
 const shelfZ=-1.40;
 for(let i=0;i<study.partialOptions.length;i++){
  const y=partialY(i);
  line(c,[Q(xAt(0),y,shelfZ),Q(xAt(study.ticks),y,shelfZ)],'#a7bebd9e',.88,[4,4]);
  line(c,[Q(xAt(0),y,shelfZ),Q(xAt(0),y,.98)],'#95aaaa69',.72);
 }
 // Paths indicate what was written. The bend of a drawn connection is not a measurement of tubing or breath.
 const pathPoint=(tick,row)=>Q(xAt(tick),partialY(row.partial),depthFor(row.valve));
 for(let i=0;i<rows.length;i++){
  const r=rows[i], fixed=study.slots[i];
  if(r.valve<0||r.partial<0)continue;
  const next=rows[i+1], ramp=next?.join==='glide'&&next.valve>=0&&next.partial>=0&&finite(study.glideMs)&&finite(study.tickMs)&&study.tickMs>0;
  const endTick=ramp?Math.max(fixed.startTick,fixed.endTick-study.glideMs/study.tickMs):fixed.endTick;
  const a=pathPoint(fixed.startTick,r), e=pathPoint(endTick,r), tone=TUBE[r.valve];
  const previous=rows[i-1],old=study.slots[i-1], exists=!!old&&previous.valve>=0&&previous.partial>=0;
  if(exists&&r.join==='step'){
   const end=pathPoint(old.endTick,previous);
   line(c,[end,a],'#e3dfc4',2.0,previous.valve===r.valve?[]:[3,3]);
  }else if(exists&&r.join==='glide'){
   const t0=finite(study.glideMs)&&finite(study.tickMs)&&study.tickMs>0?
    Math.max(old.startTick,old.endTick-study.glideMs/study.tickMs):old.endTick;
   const from=pathPoint(t0,previous);
   line(c,[from,a],'#deb7ca',2.1,[2,3]);
  }else if(exists&&r.join==='reattack'){
   ring(c,pathPoint(old.endTick,previous),5.2,'#f2dac0');ring(c,a,5.2,'#f2dac0');
  }
  line(c,[a,e],'#304052',5.1);
  line(c,[a,e],tone,s.slot===i?3.8:2.55);
  dotAt(c,a,s.slot===i?4.5:3.0,tone,'#2b3d45');
 }
 const ri=rows[s.slot], index=study.slots[s.slot], x=Q(xAt((index.startTick+index.endTick)/2),5.7,.20);
 if(ri.valve>=0&&ri.partial>=0)txt(c,ROUTES[study.valveOptions[ri.valve].id]+' · '+study.partialOptions[ri.partial]+' 分音',x.x,x.y,'#f7e5bd',10.5,'center',690);
}
function strip(c,s,study,view,rows){
 const left=13,right=s.w-13,y=s.h-121,x=t=>left+(right-left)*t/study.ticks;
 line(c,[{x:left,y},{x:right,y}],'#91aab3',.8);
 for(const [i,n] of study.slots.entries()){
  const a=x(n.startTick),b=x(n.endTick),r=rows[i],ink=r.valve>=0&&r.partial>=0?TUBE[r.valve]:'#839aa8';
  line(c,[{x:a,y},{x:b,y}],ink,s.slot===i?3.8:2.2);
  const next=rows[i+1];
  if(next?.join==='reattack'&&r.valve>=0&&r.partial>=0&&next.valve>=0&&next.partial>=0)ring(c,{x:b,y},3.2,'#ffead0');
 }
 txt(c,'原谱时长',13,y-8,'#d6e5e6',8.7,'left',680);
 const p=view.play;
 if(p?.scope==='draft'&&rows.some(r=>r.valve>=0&&r.partial>=0)&&finite(p.elapsedMs)&&finite(study.tickMs)&&study.tickMs>0&&p.elapsedMs>=0&&p.elapsedMs<study.durationMs){
  const t=p.elapsedMs/study.tickMs,xp=x(view.reducedMotion?Math.floor(t):t);
  line(c,[{x:xp,y:y-7},{x:xp,y:y+8}],'#fff0c5',1.65);
 }
}
export function drawTrumpetLipSlur(c,s,study,view={}){
 if(!c||!s?.available)return;
 const {w,h,bounds:b}=s, rows=study.slots.map((n,i)=>rowAt(study,view,i)),current=rows[s.slot];
 const bg=c.createLinearGradient(0,0,0,h);
 bg.addColorStop(0,'#4a5b6b');bg.addColorStop(.53,'#364b5b');bg.addColorStop(1,'#263746');
 c.fillStyle=bg;c.fillRect(0,0,w,h);
 box(c,{x:12,y:12,w:19,h:2},'#f0cd98');
 txt(c,s.look==='path'?'沿管观察 · 阀路不随视角变':'斜看铜管台 · 管路与分音分开',38,13,'#ffdfad',11.7,'left',730);
 txt(c,current.join?JOIN[current.join]:'只显示实际写入的管路和分音',12,35,'#e3edea',10.4,'left',540);
 box(c,b,'#344756','#93a8ac');
 c.save();c.beginPath();c.rect(b.x+1,b.y+1,b.w-2,b.h-2);c.clip();
 court(c,s,study,view,rows);
 for(const t of s.targets)if(t.kind!=='slot'){
  const idx=t.kind==='valve'?study.valveOptions.findIndex(k=>k.id===t.value):study.partialOptions.indexOf(t.value);
  const selected=t.kind==='valve'?view.selectedValve===t.value:view.selectedPartial===t.value;
  const written=t.kind==='valve'?current.valve===idx:current.partial===idx;
  const accent=t.kind==='valve'?TUBE[idx]:'#e1d2ac';
  const label=t.kind==='valve'?ROUTES[t.value]:t.value+' 分音';
  box(c,t,selected?'#eacc9e':written?'#577067':'#3e5360',selected?'#fff2c5':accent);
  const p=s.point(t.p);
  txt(c,label||'',p.x,p.y-4,selected?'#283844':accent,10,'center',720);
  if(written)txt(c,'已写',p.x,p.y+12,selected?'#283844':'#e3ebdd',8.2,'center',650);
 }
 c.restore();
 strip(c,s,study,view,rows);
 for(const t of s.targets)if(t.kind==='slot'){
  const i=t.value,r=rows[i],k=study.slots[i], chosen=i===s.slot, complete=r.valve>=0&&r.partial>=0;
  box(c,t,chosen?'#ebcfa2':complete?'#486063':'#394d5b',chosen?'#fff3cd':complete?TUBE[r.valve]:'#94adb3');
  txt(c,(i+1)+' · '+k.writtenName,t.x+t.w/2,t.y+13,chosen?'#2b3a42':'#f5e5cb',10,'center',740);
  txt(c,complete?(ROUTES[study.valveOptions[r.valve].id]+' p'+study.partialOptions[r.partial]):'未写齐',t.x+t.w/2,t.y+31,chosen?'#374a4c':'#d9e8e7',9.0,'center',650);
 }
}
