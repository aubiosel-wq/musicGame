const LANES = ['parent','upper','bass'];
const LOOKS = ['overview','first','second'];
const TITLES = {parent:'外层跨度',upper:'上声短组',bass:'低音短组'};
const CAMERAS = {overview:'概览',first:'近看一',second:'近看二'};
const VOICES = {upper:'#add9c3',bass:'#e4b2a0'};
const ROLES = {parent:'#f4d192',upper:'#ade2d0',bass:'#ebbda9'};
const Y = {parent:3.30,upper:2.23,bass:1.16};
const Z = {parent:-1.12,upper:-.42,bass:.34};
const SY = {upper:.38,bass:.08};
const SZ = {upper:.74,bass:1.63};
const restrict = (x,a,b)=>Math.max(a,Math.min(b,x));
const vec = (a,b)=>a.map((x,i)=>x-b[i]);
const dot = (a,b)=>a.reduce((sum,x,i)=>sum+x*b[i],0);
const cross = (a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit = a=>a.map(x=>x/Math.hypot(...a));
const finite = Number.isFinite;
function eventList(study){
 return [...(study.score?.upper??[]),...(study.score?.bass??[])].filter(e=>e&&typeof e.id==='string'&&['upper','bass'].includes(e.voice)&&finite(e.atTick)&&finite(e.endTick)&&e.endTick>e.atTick&&e.atTick>=0&&e.endTick<=study.ticks&&finite(e.midi));
}
function authoredGraph(study,value){
 const ids=new Map(eventList(study).map(e=>[e.id,e]));
 const row=(raw,k)=>({pins:[0,1,2].map(i=>ids.get(raw?.pins?.[i]?.id)??null),
  branch:['first','second'].includes(raw?.branch)?raw.branch:null,
  direction:k==='parent'&&['rise','fall'].includes(raw?.direction)?raw.direction:null});
 return {parent:row(value?.parent,'parent'),upper:row(value?.links?.upper,'upper'),bass:row(value?.links?.bass,'bass')};
}
function range(study,look,parent){
 const all=[0,study.ticks], slot=look==='first'?0:1, p=parent.pins;
 if(look==='overview') return {span:all,cited:false};
 const cited=!!(p[slot]&&p[slot+1]), mirror=look==='first'?[0,Math.ceil(study.ticks*.62)]:[Math.floor(study.ticks*.38),study.ticks];
 if(!cited) return {span:mirror,cited:false};
 const t1=p[slot].atTick,t2=p[slot+1].atTick;
 const size=Math.min(study.ticks,Math.max(8,Math.abs(t2-t1)+4));
 const a=restrict((t1+t2-size)/2,0,study.ticks-size);
 return {span:[a,a+size],cited:true};
}
const xmin=t=>t*.58;
export function nestedVoiceLinksWindow(study,view={}){
 if(!finite(study?.ticks)||study.ticks<=0)return null;
 const value=view.look??view.distance, look=LOOKS.includes(value)?value:'overview';
 const {span,cited}=range(study,look,authoredGraph(study,view.graph).parent);
 return {look,range:span,cited};
}
export function projectNestedVoiceLinks(w,h,study,view={}){
 if(!finite(w)||!finite(h)||w<230||h<404||!finite(study?.ticks)||study.ticks<=0) return {available:false,targets:[]};
 const {look,range:[a,b],cited}=nestedVoiceLinksWindow(study,view);
 const middle=xmin((a+b)/2), isNear=look!=='overview';
 const origin=[middle+(isNear?(look==='first'?2.6:-2.6):3.7),isNear?5.4:6.05,isNear?10.15:13.25];
 const center=[middle,1.52,.42], f=unit(vec(center,origin)), r=unit(cross(f,[0,1,0])), u=cross(r,f);
 const rel=(t,y,z)=>{
  const d=vec([xmin(t),y,z],origin), dep=dot(d,f);
  return {x:dot(d,r)/dep,y:-dot(d,u)/dep,depth:dep};
 };
 const clip={x:11,y:55,w:w-22,h:h-278};
 const bounds=[];
 for(const t of [a,b])for(const y of [-.21,3.76])for(const z of [-1.42,1.88])bounds.push(rel(t,y,z));
 const bx=bounds.map(p=>p.x), by=bounds.map(p=>p.y), lo=Math.min(...bx), hi=Math.max(...bx), top=Math.min(...by), bot=Math.max(...by);
 const fit=Math.min((clip.w-8)/(hi-lo),(clip.h-8)/(bot-top));
 const point=(t,y,z)=>{
  const p=rel(t,y,z);
  return {x:clip.x+clip.w*.5 + (p.x-(lo+hi)/2)*fit,y:clip.y+clip.h*.5+(p.y-(top+bot)/2)*fit,depth:p.depth};
 };
 const targets=[];
 const cw=Math.min(148,(w-24-12)/3), left=(w-3*cw-12)/2;
 function target(row,i,label,kind,value,index=null){
  const x=left+i*(cw+6), y=h-194+row*46;
  targets.push({x,y,w:cw,h:44,label,kind,value,index});
 }
 LANES.forEach((lane,row)=>[0,1,2].forEach(i=>target(row,i,({parent:'外',upper:'上',bass:'低'}[lane])+' '+(i+1),'lane',lane,i)));
 LOOKS.forEach((choice,i)=>target(3,i,CAMERAS[choice],'view',choice));
 return {available:true,w,h,look,range:[a,b],cited,point,clip,targets};
}
export function hitNestedVoiceLinks(shape,x,y){
 if(!shape?.available||!finite(x)||!finite(y))return null;
 const b=shape.targets.find(p=>x>=p.x&&x<p.x+p.w&&y>=p.y&&y<p.y+p.h);
 return !b?null:b.kind==='view'?{kind:'view',value:b.value}:{kind:'lane',value:b.value,index:b.index};
}
function txt(c,value,x,y,color='#f8ecd7',size=11,align='left',weight=520){
 c.fillStyle=color;c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillText(value,x,y);
}
function line(c,points,color,w=1,dash=[]){
 if(points.length<2) return;
 c.beginPath();c.moveTo(points[0].x,points[0].y);
 for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);
 c.strokeStyle=color;c.lineWidth=w;c.setLineDash(dash);c.stroke();c.setLineDash([]);
}
function poly(c,points,color){
 if(points.length===0)return;
 c.beginPath();c.moveTo(points[0].x,points[0].y);
 for(let i=1;i<points.length;i++)c.lineTo(points[i].x,points[i].y);
 c.closePath();c.fillStyle=color;c.fill();
}
function dotAt(c,p,r,fill,ring){
 c.beginPath();c.arc(p.x,p.y,r,0,Math.PI*2);c.fillStyle=fill;c.fill();
 if(ring){c.strokeStyle=ring;c.lineWidth=1;c.stroke();}
}
export function drawNestedVoiceLinks(c,shape,study,view={}){
 if(!c||!shape?.available)return;
 const {w,h,point:P,range:[a,b],clip,look,cited,targets}=shape, graph=authoredGraph(study,view.graph);
 const grad=c.createLinearGradient(0,0,0,h);
 grad.addColorStop(0,'#263b3a');grad.addColorStop(.58,'#152a30');grad.addColorStop(1,'#101f28');
 c.fillStyle=grad;c.fillRect(0,0,w,h);
 c.fillStyle='#749585';c.fillRect(11,12,17,2);
 txt(c,'原谱不动 · 分析可分层',35,13,'#f0d7a6',12,'left',720);
 const nice=x=>Number.isInteger(x)?x:x.toFixed(1);
 txt(c,(look==='overview'?'全段概览':cited?'按已写两端近看':'尚未写足端点 · 看原谱局部')+'  /  '+nice(a)+'–'+nice(b)+' 格',12,34,'#c2d5cb',11);
 c.fillStyle='#172828';c.fillRect(clip.x,clip.y,clip.w,clip.h);
 c.strokeStyle='#5b7b71';c.lineWidth=1;c.strokeRect(clip.x+.5,clip.y+.5,clip.w-1,clip.h-1);
 c.save();c.beginPath();c.rect(clip.x+1,clip.y+1,clip.w-2,clip.h-2);c.clip();
 const lanes=LANES;
 const face=(x1,x2,y,z,width=.24)=>[P(x1,y,z-width),P(x2,y,z-width),P(x2,y,z+width),P(x1,y,z+width)];
 const floor=face(a,b,-.11,.64,1.11);
 poly(c,floor,'#283b3a');
 poly(c,[P(a,-.11,1.75),P(b,-.11,1.75),P(b,-.27,1.75),P(a,-.27,1.75)],'#172628');
 for(const t of [a,b]){
  poly(c,[P(t,.04,-1.22),P(t,3.49,-1.22),P(t,3.49,-.96),P(t,.04,-.96)],'#47665e');
  line(c,[P(t,.07,-.96),P(t,3.49,-.96)],'#749487',1);
 }
 for(const k of lanes.slice().reverse()){
  const y=Y[k],z=Z[k];
  poly(c,face(a,b,y,z),'#4b6260');
  poly(c,[P(a,y,z+.24),P(b,y,z+.24),P(b,y-.11,z+.24),P(a,y-.11,z+.24)],'#273e40');
  line(c,[P(a,y,z+.24),P(b,y,z+.24)],'#75948a',1);
  txt(c,TITLES[k],P(a,y,z).x+4,P(a,y,z).y-11,ROLES[k],10.5,'left',710);
 }
 for(const s of study.anchors??[]){
  const x1=Math.max(a,s.startTick),x2=Math.min(b,s.endTick);
  if(!(x2>x1))continue;
  poly(c,face(x1,x2,-.05,.51,.91),'#657660');
  line(c,[P(x1,-.04,1.42),P(x2,-.04,1.42)],'#a8b1a0',1);
 }
 const minGap=w<480?4:2;
 for(let t=Math.ceil(a);t<=b;t++){
  const thick=t%minGap===0;
  line(c,[P(t,-.04,.18),P(t,-.04,1.79)],thick?'#8c9b8d':'#496360',thick?1.15:.7);
  if(thick&&t>a&&t<b){const q=P(t,-.08,1.80);txt(c,''+t,q.x,q.y+9,'#d8e2d8',9,'center');}
 }
 const events=eventList(study);
 function source(e,t=e.atTick){return P(t,SY[e.voice] + restrict((e.midi-(e.voice==='upper'?62:43))*.018,-.06,.30),SZ[e.voice]);}
 for(const voice of ['bass','upper']){
  const color=VOICES[voice];
  line(c,[P(a,SY[voice],SZ[voice]),P(b,SY[voice],SZ[voice])],color+'88',1,[2,3]);
  for(const e of events.filter(e=>e.voice===voice)){
   const l=Math.max(a,e.atTick),r=Math.min(b,e.endTick);if(!(r>l))continue;
   line(c,[source(e,l),source(e,r)],color,2.4);
   if(l===e.atTick)dotAt(c,source(e),2.5,color,'#213632');
  }
 }
 const marks=(lane,e)=>P(e.atTick,Y[lane]+.10,Z[lane]-.02);
 const slot=(lane,b)=>graph[lane].pins[b];
 function linkPoints(lane,leg){
  const s=slot(lane,leg),e=slot(lane,leg+1);
  return s&&e?[marks(lane,s),marks(lane,e)]:null;
 }
 for(const lane of ['upper','bass']){
  const v=graph[lane], branchIndex=LOOKS.indexOf(v.branch)-1;
  const ends=[v.pins[0],v.pins[2]], host=branchIndex>=0?[slot('parent',branchIndex),slot('parent',branchIndex+1)]:[];
  if(ends.every(Boolean)&&host.length===2&&host.every(Boolean)){
   const child=P((ends[0].atTick+ends[1].atTick)/2,Y[lane]+.10,Z[lane]-.02),
    parent=P((host[0].atTick+host[1].atTick)/2,Y.parent+.10,Z.parent-.02);
   line(c,[child,parent],ROLES[lane]+'bc',1.1,[2,4]);
  }
 }
 for(const lane of lanes.slice().reverse()){
  for(let s=0;s<2;s++){
   const leg=linkPoints(lane,s);if(!leg)continue;
   const mid=(slot(lane,s).atTick+slot(lane,s+1).atTick)/2;
   const arch=P(mid,Y[lane]+.34,Z[lane]-.02);
   line(c,[leg[0],arch,leg[1]],ROLES[lane],2.4);
  }
  for(let i=0;i<3;i++){
   const e=slot(lane,i);if(!e||e.atTick<a||e.atTick>b)continue;
   const p=marks(lane,e), selected=view.lane===lane&&view.index===i;
   line(c,[source(e),p],VOICES[e.voice]+'a3',1,[3,3]);
   dotAt(c,p,selected?5.5:4,ROLES[lane],VOICES[e.voice]);
   txt(c,e.id.toUpperCase(),p.x,p.y-11,VOICES[e.voice],9.5,'center',690);
  }
 }
 const playing=view.play, scope=playing?.scope, time=playing?.elapsedMs;
 const valid=finite(time)&&time>=0&&time<study.durationMs&&['all','upper','bass'].includes(scope)&&finite(study.tickMs)&&study.tickMs>0;
 if(valid){
  const t=time/study.tickMs;
  if(t>=a&&t<=b){
   for(const voice of ['bass','upper']){
    if(scope!=='all'&&scope!==voice)continue;
    const q=P(t,SY[voice]+.28,SZ[voice]);line(c,[P(t,-.11,SZ[voice]),q],'#fff0c0',2);
   }
  }
 }
 c.restore();
 const legend=h-209;
 txt(c,'原上声',12,legend,VOICES.upper,10,'left',690);
 txt(c,'原低音',w*.34,legend,VOICES.bass,10,'left',690);
 const status=valid?(playing.visual?'静默原谱时钟':'原谱时钟'):(graph.parent.direction==='rise'?'外层已写 · 上行':graph.parent.direction==='fall'?'外层已写 · 下行':'分析线不发声');
 txt(c,status,w-12,legend,'#e6dcc4',10,'right');
 for(const b of targets){
  const using=b.kind==='lane'?view.lane===b.value&&view.index===b.index:look===b.value,
   present=b.kind==='lane'&&!!slot(b.value,b.index);
  const shade=b.kind==='lane'?ROLES[b.value]:'#c3d6c6';
  c.fillStyle=using?shade:present?'#32483f':'#243734';
  c.fillRect(b.x,b.y,b.w,b.h);
  c.strokeStyle=using?'#fff0cb':shade+'bd';c.lineWidth=using?2:1;
  c.strokeRect(b.x+.5,b.y+.5,b.w-1,b.h-1);
  txt(c,b.label,b.x+b.w/2,b.y+(present?15:22),using?'#152423':'#f4e7cf',11.5,'center',700);
  if(present)txt(c,slot(b.value,b.index).id.toUpperCase(),b.x+b.w/2,b.y+31,using?'#293829':shade,10,'center',630);
 }
}
