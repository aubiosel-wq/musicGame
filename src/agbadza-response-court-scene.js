const v=(a,b)=>a.map((n,i)=>n-b[i]), dot=(a,b)=>a.reduce((s,n,i)=>s+n*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]], unit=a=>a.map(n=>n/Math.hypot(...a));
const camera={court:[1.28,6.1,17.15],response:[-1.60,6.0,16.7]};
export function projectAgbadzaResponseCourt(w,h,study,view={}){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<248||h<420||study?.cycleTicks!==12) return {available:false,targets:[]};
 const value=view.viewpoint??view.look??view.mode, mode=value==='response'?'response':'court';
 const b={x:10,y:56,w:w-20,h:h-102};
 const eye=camera[mode],look=[0,2.06,-.02], f=unit(v(look,eye)),u=unit(cross(f,[0,1,0])),vv=cross(u,f);
 const raw=p=>{const d=v(p,eye),z=dot(d,f);return{x:dot(d,u)/z,y:-dot(d,vv)/z,z};};
 const ext=[];
 for(const x of [-4.18,4.18])for(const y of [-4.02,7.05])for(const z of [-1.45,2.42])ext.push(raw([x,y,z]));
 const xs=ext.map(p=>p.x),ys=ext.map(p=>p.y),x0=Math.min(...xs),x1=Math.max(...xs),y0=Math.min(...ys),y1=Math.max(...ys);
 const scale=Math.min((b.w-15)/(x1-x0),(b.h-14)/(y1-y0));
 const P=p=>{const q=raw(p);return{x:b.x+b.w*.5+(q.x-(x0+x1)/2)*scale,y:b.y+b.h*.5+(q.y-(y0+y1)/2)*scale-2.2,z:q.z};};
 const hits=Array.from({length:12},(_,i)=>{
   const c=i%4,r=Math.floor(i/4),world=[(c-1.5)*2.39,1.65-r*2.55,2.37],{x,y}=P(world);
   return {x:x-22,y:y-22,w:44,h:44,world,index:i,kind:'phase',value:i};
 });
 return {available:true,w,h,mode,bounds:b,point:P,targets:hits};
}export function hitAgbadzaResponseCourt(shape,x,y){
 if(!shape?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 const target=shape.targets.find(p=>x>=p.x&&x<p.x+p.w&&y>=p.y&&y<p.y+p.h);
 return target?{kind:'phase',value:target.index}:null;
}
const finite=Number.isFinite;
const phraseIndices=[0,1];
const WINDOW={early:'前窗',late:'后窗'};
const STROKE={open:'圆音',rim:'边音'};
const C={bell:'#f0c684',lead:'#d2b998',response:'#b8dfca',melody:'#b4c8dc',steps:'#bcaaa2'};
function chosen(s,view){
 const cycle=phraseIndices.includes(view.cycle)&&view.cycle<s.cycles?view.cycle:0;
 const index=Number.isInteger(view.phase)&&view.phase>=0&&view.phase<s.cycleTicks?view.phase:0;
 const row=view.draft?.caseId===s.id?view.draft.rows?.[cycle]:null;
 const window=row&&typeof row.window==='string'&&Object.hasOwn(WINDOW,row.window)?
   s.windowOptions?.find(w=>w?.id===row.window)??null:null;
 const hits=Array.isArray(row?.hits)?row.hits.filter(h=>h&&Number.isInteger(h.phase)&&h.phase>=0&&h.phase<s.cycleTicks&&Object.hasOwn(STROKE,h.tone)):[];
 return {cycle,index,window,hits};
}
function label(c,t,x,y,ink='#f4e8cf',size=11,align='left',weight=540){
 c.fillStyle=ink;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(t,x,y);
}
function rect(c,{x,y,w,h},ink,stroke){
 c.fillStyle=ink;c.fillRect(x,y,w,h);
 if(stroke){c.lineWidth=1;c.strokeStyle=stroke;c.strokeRect(x+.5,y+.5,w-1,h-1);}
}
function poly(c,p,ink){
 if(!p.length)return;
 c.beginPath();c.moveTo(p[0].x,p[0].y);for(const q of p.slice(1))c.lineTo(q.x,q.y);c.closePath();c.fillStyle=ink;c.fill();
}
function line(c,p,ink,width=1,dashes=[]){
 if(p.length<2)return;
 c.beginPath();c.moveTo(p[0].x,p[0].y);for(const q of p.slice(1))c.lineTo(q.x,q.y);
 c.strokeStyle=ink;c.lineWidth=width;c.setLineDash(dashes);c.stroke();c.setLineDash([]);
}
function dotAt(c,p,r,ink,edge=null){
 c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fillStyle=ink;c.fill();
 if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function paintCourt(c,s,study){
 const P=s.point,Q=(x,y,z)=>P([x,y,z]), cool=study.id==='transfer';
 const floor=cool?'#4b5c52':'#63664e', rear=cool?'#394f49':'#4c5a45';
 poly(c,[Q(-4.18,3.11,-1.45),Q(4.18,3.11,-1.45),Q(4.18,6.75,-1.45),Q(-4.18,6.75,-1.45)],rear);
 for(const x of [-4,-3.5,-3,-2.5,-2,-1.5,-1,-.5,0,.5,1,1.5,2,2.5,3,3.5,4])
  line(c,[Q(x,3.15,-1.43),Q(x,6.71,-1.43)],'#899b7d65',.75);
 poly(c,[Q(-4.18,3.11,-1.45),Q(4.18,3.11,-1.45),Q(4.18,3.11,2.16),Q(-4.18,3.11,2.16)],floor);
 poly(c,[Q(-4.18,3.11,2.16),Q(4.18,3.11,2.16),Q(4.18,2.83,2.16),Q(-4.18,2.83,2.16)],'#3a4f43');
 for(const x of [-4.06,-3.08,-2.10,-1.12,-.14,.84,1.82,2.8,3.78])
  line(c,[Q(x,3.12,-1.42),Q(x,3.12,2.12)],'#9aa28974',.84);
 for(const z of [-1.22,-.62,.06,.8,1.48,2.10])
  line(c,[Q(-4.15,3.125,z),Q(4.15,3.125,z)],'#9aa28967',.75);
 for(const x of [-4.0,3.93])poly(c,[Q(x-.11,3.12,-1.30),Q(x+.11,3.12,-1.30),
  Q(x+.11,6.72,-1.30),Q(x-.11,6.72,-1.30)],'#788d72');
 const deck=(x,y,z,r,d)=>[Q(x-r,y,z-d),Q(x+r,y,z-d),Q(x+r,y,z+d),Q(x-r,y,z+d)];
 const stands=[
  {k:'lead',text:'领鼓',x:-2.86,z:-.54,ink:'#806e52',y:4.16},
  {k:'bell',text:'固定钟线',x:-.63,z:-.72,ink:'#776c48',y:4.30},
  {k:'melody',text:'无词旋律',x:2.72,z:-.63,ink:'#526c70',y:4.25},
  {k:'response',text:'应鼓席',x:2.32,z:1.08,ink:'#4f6f5e',y:3.94},
 ];
 for(const r of stands){
  poly(c,deck(r.x,r.y,r.z,.58,.30),r.ink);
  poly(c,[Q(r.x-.58,r.y,r.z+.30),Q(r.x+.58,r.y,r.z+.30),Q(r.x+.58,3.13,r.z+.30),Q(r.x-.58,3.13,r.z+.30)],'#3a5248');
  line(c,[Q(r.x-.58,r.y,r.z+.30),Q(r.x+.58,r.y,r.z+.30)],C[r.k],1.14);
  const led=Q(r.x,r.y+.14,r.z+.06);
  dotAt(c,led,3.3,C[r.k],'#394e49');
  const head=Q(r.x,r.y+.52,r.z+.19);
  label(c,r.text,head.x,head.y+(r.k==='response'?7:0),C[r.k],10,'center',690);
 }
 const span=(phase)=>-3.68+7.36*(phase+.5)/12;
 // Public book-keeping strip, not a reproduction of dance or a sensor of live movement.
 poly(c,deck(-.25,3.14,1.13,2.70,.38),'#586852');
 const plot=(p,z)=>Q(span(p)*.64-.25,3.16,z);
 const row=(p)=>plot(p,.96);
 line(c,[plot(0,.96),plot(11,.96)],'#98baa7',1.0);
 for(let p=0;p<12;p++){
  const q=row(p);dotAt(c,q,study.stepPhases?.includes(p)?2.9:1.3,study.stepPhases?.includes(p)?C.steps:'#929d7d');
 }
 const bellSpan=(phase)=>Q(span(phase)*.83,5.73,-1.37);
 for(let p=0;p<12;p++){
  const q=bellSpan(p);
  dotAt(c,q,study.bellPhases?.includes(p)?2.65:1.1,study.bellPhases?.includes(p)?C.bell:'#96a784');
 }
 const f=Q(-2.79,3.25,1.23);label(c,'步点',f.x-3,f.y,C.steps,9.4,'right',680);
}
function cursor(study,view,current){
 // Listened-to source/lead/full scopes have no visual clock or lead reveal at all.
 const p=view.play;
 if(p?.scope!=='response'||!current.hits.length||!finite(p.elapsedMs)||!finite(study.tickMs)||study.tickMs<=0||
  p.elapsedMs<0||p.elapsedMs>=study.durationMs)return null;
 const slot=Math.floor(p.elapsedMs/study.tickMs);
 return Math.floor(slot/study.cycleTicks)===current.cycle?slot%study.cycleTicks:null;
}
export function drawAgbadzaResponseCourt(c,s,study,view={}){
 if(!c||!s?.available)return;
 const {w,h,bounds:b}=s, current=chosen(study,view), clock=cursor(study,view,current);
 const g=c.createLinearGradient(0,0,0,h);
 g.addColorStop(0,'#455a4b');g.addColorStop(.48,'#30483e');g.addColorStop(1,'#253b3c');
 c.fillStyle=g;c.fillRect(0,0,w,h);
 rect(c,{x:12,y:12,w:18,h:2},'#f1d099');
 label(c,s.mode==='response'?'从应鼓席看 · 同一拍格':'合奏庭 · 保持固定时间轴',36,13,'#f8ddb1',11.5,'left',730);
 label(c,'第 '+(current.cycle+1)+' 轮   ·   '+(current.window?'我写的窗：'+WINDOW[current.window.id]:'应答窗尚未写入'),12,34,'#e0e8d6',10.5);
 rect(c,b,'#293e39','#8c9d80');
 c.save();c.beginPath();c.rect(b.x+1,b.y+1,b.w-2,b.h-2);c.clip();
 paintCourt(c,s,study);
 const P=s.point,Q=(x,y,z)=>P([x,y,z]);
 poly(c,[Q(-4.15,-3.76,2.34),Q(4.14,-3.76,2.34),Q(4.14,2.49,2.34),Q(-4.15,2.49,2.34)],'#405e53');
 line(c,[Q(-4.15,2.49,2.34),Q(4.14,2.49,2.34)],'#8da998',1.25);
 for(let first=0;first<12;first+=4){
  const p=s.targets[first].world,y=p[1],z=p[2]+.006;
  line(c,[Q(-4.08,y,z),Q(4.06,y,z)],'#829d8c',1.0);
 }
 for(const cell of s.targets){
  const index=cell.index, stroke=current.hits.find(p=>p.phase===index), selected=index===current.index, live=clock===index;
  const inWindow=current.window&&index>=current.window.startPhase&&index<current.window.endPhase;
  const fill=selected?'#f0d3a4':stroke?'#456b59':inWindow?'#4c6451':'#354d47';
  rect(c,cell,fill,selected||live?'#fff2c5':stroke?'#b2dbc1':'#92a590');
  const mid=s.point(cell.world),color=selected?'#24382f':'#f2e6d0';
  label(c,''+index,mid.x,mid.y+(stroke?-8:0),color,11,'center',750);
  if(stroke)label(c,STROKE[stroke.tone],mid.x,mid.y+10,selected?'#2c4537':'#c7e7d3',9.5,'center',680);
  if(live)dotAt(c,{x:mid.x-14,y:mid.y-11},2.8,'#faf0bf');
 }
 c.restore();
 const footing=h-29;
 label(c,'实际写入才在牌上出现',12,footing,'#d8e6d5',9.5,'left',550);
 if(clock!==null)label(c,view.play.visual?'应鼓 · 静默':'只听已写应鼓',w-13,footing,'#f3d8a9',9.5,'right',660);
}
