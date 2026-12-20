// Original perspective teaching diorama. Only permission-gated evidence can draw data.
const STATIONS=['tube','envelope'];
const TITLE={tube:'管路与分音',envelope:'起音与包络'};
const TONE={tube:'#f2be7a',envelope:'#96dde0'};
const A={tube:[-2.63,.38,1.33],envelope:[2.63,.38,1.33]};
const POSE={tube:{eye:[-5.8,5,10.1],look:[-.72,.44,.25]},envelope:{eye:[5.8,5,10.1],look:[.72,.44,.25]}};
const f=Number.isFinite,clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const unit=a=>a.map(v=>v/Math.hypot(...a));
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const station=v=>v?.station==='envelope'?'envelope':'tube';
function pointFor(w,h,id) {
 const {eye,look}=POSE[id],front=unit(sub(look,eye)),right=unit(cross(front,[0,1,0])),up=cross(right,front);
 const focus=Math.min(w*1.43,h*.80);
 return p=>{const d=sub(p,eye),z=dot(d,front),k=focus/z;return {x:w*.5+dot(d,right)*k,y:h*.294-dot(d,up)*k,z,k};};
}
export function projectBrassTrajectoryBridge(w,h,study,view={}) {
 if(!f(w)||!f(h)||w<200||h<310)return null;
 const id=station(view),p=pointFor(w,h,id),pw=clamp(w*.23,57,88);
 const targets=STATIONS.map(value=>{
  const at=p(A[value]),x=clamp(at.x-pw/2,4,w-pw-4),y=clamp(at.y-22,h*.295,h*.48);
  return {kind:'station',value,x,y,w:pw,h:44,at};
 });
 return {available:true,w,h,id,p,targets};
}
export function hitBrassTrajectoryBridge(shape,x,y) {
 if(!f(x)||!f(y))return null;
 const a=shape?.targets.find(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h);
 return a?{kind:a.kind,value:a.value}:null;
}
function plane(c,p,xyz,color,edge) {
 const q=xyz.map(p);
 c.beginPath();c.moveTo(q[0].x,q[0].y);
 for(const v of q.slice(1))c.lineTo(v.x,v.y);
 c.closePath();c.fillStyle=color;c.fill();
 if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function flat(c,p,data,color,edge,y=0) {
 const [x,z,w,d]=data;
 plane(c,p,[[x,y,z],[x+w,y,z],[x+w,y,z+d],[x,y,z+d]],color,edge);
}
function thread(c,points,color,width=1,dash=[]) {
 c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.beginPath();c.moveTo(points[0].x,points[0].y);
 for(const q of points.slice(1))c.lineTo(q.x,q.y);
 c.stroke();c.setLineDash([]);
}
function line(c,p,pts,color,width){thread(c,pts.map(p),color,width);}
function label(c,s,x,y,color='#f8ecdb',size=12,align='left'){
 c.font='600 '+size+'px system-ui,sans-serif';c.fillStyle=color;c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y);
}
function rectangle(c,x,y,w,h,color,edge){
 c.beginPath();
 if(typeof c.roundRect==='function')c.roundRect(x,y,w,h,Math.min(7,h/3));else c.rect(x,y,w,h);c.fillStyle=color;c.fill();
 if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function bench(c,p,id) {
 const x=id==='tube'?-3.65:1.60,z=-1.62, w=1.99,d=1.35, h=1.03,accent=TONE[id];
 flat(c,p,[x-.2,z-.22,w+.4,d+.44],'#10191b','#556366',.019);
 for(const a of [x,x+w])for(const b of [z,z+d])line(c,p,[[a,0,b],[a,h,b]],'#7d745e',4);
 plane(c,p,[[x,h,z+d],[x+w,h,z+d],[x+w,h-.22,z+d],[x,h-.22,z+d]],'#434342','#70675b');
 flat(c,p,[x,z,w,d],'#465354',accent,h);
 if(id==='tube'){
  // An unannotated spatial rack, not a diagram of the current sample.
  for(const y of [1.26,1.54,1.82]){
   const q=[[x+.19,y,z+.3],[x+.59,y,z+.3],[x+.59,y,z+.86],[x+1.74,y,z+.86]];
   line(c,p,q,'#252729',7);line(c,p,q,'#cda168',3);
  }
 }else{
  plane(c,p,[[x+.18,1.92,z+.31],[x+1.81,1.92,z+.31],[x+1.81,1.11,z+.31],[x+.18,1.11,z+.31]],'#162326','#8dc5c8');
  for(const y of [1.31,1.50,1.69])line(c,p,[[x+.28,y,z+.30],[x+1.71,y,z+.30]],'#3b5a5c',1);
 }
}
function room(c,s) {
 const {w,h,p,id,targets}=s;
 const g=c.createLinearGradient(0,0,0,h*.59);
 g.addColorStop(0,'#172a32');g.addColorStop(.62,'#283b3d');g.addColorStop(1,'#151d1f');
 c.fillStyle=g;c.fillRect(0,0,w,h);
 plane(c,p,[[-4.4,3.3,-2.9],[4.4,3.3,-2.9],[4.4,0,-2.9],[-4.4,0,-2.9]],'#303a3c','#636663');
 for(let i=-4;i<=4;i++)line(c,p,[[i,0,-2.88],[i,3.25,-2.88]],i%2?'#424d4c':'#53615d',1);
 flat(c,p,[-4.4,-2.9,8.8,6.3],'#2e3434','#647574');
 for(const z of [-2,-1,0,1,2,3])line(c,p,[[-4.4,.015,z],[4.4,.015,z]],'#505a55',1);
 for(const x of [-3,-2,-1,0,1,2,3])line(c,p,[[x,.015,-2.85],[x,.015,3.38]],'#444e4e',1);
 flat(c,p,[-3.1,.91,6.2,.81],'#212c2e','#6b7c71',.021);
 line(c,p,[A.tube.map((v,i)=>i===1?.025:v),A.envelope.map((v,i)=>i===1?.025:v)],'#a3a395',2);
 for(const other of [...STATIONS].sort((a,b)=>p(A[b]).z-p(A[a]).z))bench(c,p,other);
 const base=p([A[id][0],.014,2.38]);
 c.beginPath();c.ellipse(base.x,base.y,7.7,3.6,0,0,Math.PI*2);c.fillStyle=TONE[id];c.fill();
 rectangle(c,9,9,w-18,27,'#182225','#5a645d');label(c,'对照桥  /  '+TITLE[id],19,22);
 for(const b of targets){
  const on=id===b.value;
  thread(c,[b.at,{x:b.x+b.w/2,y:b.y+b.h/2}],'#9b9a87');
  rectangle(c,b.x,b.y,b.w,b.h,on?TONE[b.value]:'#20292c',TONE[b.value]);
  label(c,b.value==='tube'?'管路站':'包络站',b.x+b.w/2,b.y+22,on?'#1e2627':'#f8ecdb',12,'center');
 }
}
const track=(v)=>v&&[1,2].includes(v.fromLevel)&&[1,2].includes(v.toLevel)&&['steady','continuous','discrete'].includes(v.curve);
function board(c,s,study,v) {
 const {w,h,id}=s,y=h*.59, x0=57,x1=w-16, by=h-36;
 rectangle(c,8,y-4,w-16,h-y-4,'#172123','#586768');
 const good=study?.clock, dur=study?.durationMs;
 const clock=good&&f(dur)&&dur>0&&['startMs','moveMs','seamMs','endMs'].every(k=>f(good[k]))?good:null;
 const X=t=>x0+(x1-x0)*clamp(t/dur,0,1);
 const lanes=id==='tube'?['管路','分音']:['载音','起音'];
 const top=y+34, a=top+15, b=(top+by)*.5+12;
 label(c,'共同时尺',17,y+13,'#f4e9d9',12);
 label(c,'毫秒',x1,y+13,'#c8d4cd',11,'right');
 for(const yy of [a,b]){
  thread(c,[{x:x0,y:yy-8},{x:x1,y:yy-8}],'#48585b');
  thread(c,[{x:x0,y:yy+8},{x:x1,y:yy+8}],'#48585b');
 }
 for(const [i,yy] of [a,b].entries())label(c,lanes[i],17,yy,'#f0e5d1',12);
 if(clock){
  for(const t of [0,clock.startMs,clock.seamMs,clock.endMs,dur]){
   thread(c,[{x:X(t),y:top},{x:X(t),y:by}],t===clock.seamMs?'#8caaad':'#4d6064',1,[2,3]);
  }
  for(const t of [0,clock.seamMs,dur])label(c,String(t),X(t),by+12,'#cbd7d4',10,t===0?'left':t===dur?'right':'center');
 }
 const witness=v?.evidence;
 if(!clock||!witness){
  label(c,'证据未展开',w*.5,h-12,'#e4c592',11,'center');
  return;
 }
 const m=witness.mechanism;
 if(id==='tube'&&track(m?.tube)&&track(m?.partial)){
  for(const [i,ob] of [m.tube,m.partial].entries()){
   const yy=i?b:a, py=n=>yy+(n===1?7:-7),u=py(ob.fromLevel),d=py(ob.toLevel);
   const ms=ob.curve==='continuous'?clock.moveMs:clock.seamMs;
   thread(c,[{x:X(clock.startMs),y:u},{x:X(ms),y:u},{x:X(clock.seamMs),y:d},{x:X(clock.endMs),y:d}],i?'#99e6e4':'#ffd18d',3);
  }
 }else if(id==='envelope'&&Array.isArray(witness.events)){
  for(const e of witness.events){
   if(!f(e.atMs)||!f(e.endMs)||e.endMs<=e.atMs||e.atMs<0||e.endMs>dur)continue;
   const x=X(e.atMs),end=X(e.endMs);
   const attack=f(e.attackMs)?clamp(e.attackMs,0,(e.endMs-e.atMs)*.5):0;
   const release=f(e.releaseMs)?clamp(e.releaseMs,0,(e.endMs-e.atMs)*.5):0;
   thread(c,[{x,y:a+7},{x:X(e.atMs+attack),y:a-7},{x:X(e.endMs-release),y:a-7},{x:end,y:a+7}],'#a0d8d9',2.5);
   thread(c,[{x,y:b-8},{x,y:b+8}],'#ffd38f',3);
  }
 }
 if(!v?.reducedMotion&&f(v?.play?.elapsedMs)&&v.play.elapsedMs>=0&&v.play.elapsedMs<=dur){
  const x=X(v.play.elapsedMs);
  thread(c,[{x,y:top},{x,y:by}],'#fcf1df',1.5);
 }
 label(c,id==='tube'?'名义层位示意，不是实体尺寸':'按已调度门限示意，不是波形',w*.5,h-12,'#e4c592',11,'center');
}
export function drawBrassTrajectoryBridge(c,s,study,v={}) {
 if(!c||!s?.p)return;
 c.save();room(c,s);board(c,s,study,v);c.restore();
}
