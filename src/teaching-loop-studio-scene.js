const TRACKS=['pulse','backing','answer','score'],STATIONS=['teacher','learner'];
const LABEL={pulse:'拍点',backing:'伴奏',answer:'示范',score:'谱面',teacher:'讲台',learner:'练习桌'};
const INK={pulse:'#ffd59a',backing:'#a9dec5',answer:'#e3bfeb',score:'#acd7f0',teacher:'#e5bd86',learner:'#b9dcca'};
const C=(x,a,b)=>Math.max(a,Math.min(b,x));
const validTrack=x=>TRACKS.includes(x),validStation=x=>STATIONS.includes(x);
const namePitch=x=>Number.isInteger(x)?['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'][((x%12)+12)%12]+(Math.floor(x/12)-1):'';
function target(kind,value,left,top,w,h=44){return {kind,value,left,top,right:left+w,bottom:top+h,x:left+w/2,y:top+h/2,w,h};}
export function projectTeachingLoopStudio(w,h,study,view={}){
 if(!study||!Number.isFinite(w)||!Number.isFinite(h))return null;
 const tall=w>=452,n=tall?4:2,tw=Math.min(144,(w-27-(n-1)*8)/n),sw=Math.min(154,(w-27-22)/2),dd=w*.243,
  station=validStation(view.station)?view.station:'teacher',track=validTrack(view.track)?view.track:'pulse',targets=[];
 if(w>=220&&h>=392&&tw>=44&&sw>=44){
  for(const [i,id] of STATIONS.entries())targets.push(target('station',id,w/2+(i?dd:-dd)-sw/2,87,sw));
  for(const [i,id] of TRACKS.entries()){
   const left=(w-(n*tw+(n-1)*8))/2+(i%n)*(tw+8);
   targets.push(target('track',id,left,(tall?221:190)+Math.floor(i/n)*50,tw));
  }
 }
 return {w,h,targets,station,track,tall,rail:{left:30,right:w-17,top:303,bottom:h-13}};
}
export function hitTeachingLoopStudio(p,x,y){if(!Number.isFinite(x)||!Number.isFinite(y))return null;return p?.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)??null;}
function line(c,path,color,w=1){c.beginPath();c.moveTo(...path[0]);for(const a of path.slice(1))c.lineTo(...a);c.strokeStyle=color;c.lineWidth=w;c.stroke();}
function shape(c,path,fill,edge){c.beginPath();c.moveTo(...path[0]);for(const a of path.slice(1))c.lineTo(...a);c.closePath();c.fillStyle=fill;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}}
function rect(c,x,y,w,h,fill,edge){if(w<=0||h<=0)return;if(fill){c.fillStyle=fill;c.fillRect(x,y,w,h);}if(edge){c.strokeStyle=edge;c.lineWidth=1;c.strokeRect(x,y,w,h);}}
function text(c,label,x,y,color='#f8ead4',size=11,align='left',weight=650){c.font=weight+' '+size+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=color;c.fillText(label,x,y);}
function dot(c,x,y,r,color){c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fillStyle=color;c.fill();}
function light(c,x,y,r,color){const g=c.createRadialGradient(x,y,1,x,y,r);g.addColorStop(0,color);g.addColorStop(1,'#25343b00');rect(c,x-r,y-r,2*r,2*r,g);}
function staticStage(c,p,study){
 const {w,h}=p,desk=p.targets.filter(t=>t.kind==='station'),mid=w/2,change=study.id==='transfer';
 const g=c.createLinearGradient(0,0,0,h);g.addColorStop(0,change?'#26333f':'#3e333c');g.addColorStop(.5,change?'#435c62':'#514a51');g.addColorStop(1,'#1e303a');rect(c,0,0,w,h,g);
 light(c,w*.25,85,Math.min(125,w*.35),'#e2a66948');light(c,w*.75,108,Math.min(125,w*.35),'#75c6ad35');
 const floor=[[mid-w*.23,69],[mid+w*.23,69],[w-3,284],[3,284]];shape(c,floor,change?'#354e55':'#474a50','#ab998170');
 for(let i=0;i<=8;i++){let k=i/8;line(c,[[mid+w*(k-.5)*.45,69],[3+(w-6)*k,284]],i===4?'#c5ae8988':'#92a3a44c',i===4?1.5:1);}
 for(const [i,y] of [81,96,114,139,173,220,280].entries()){const k=(y-69)/215,f=w*(.23+k*.27)-3;line(c,[[mid-f,y],[mid+f,y]],i%3?'#8a978d55':'#c5ae8980');}
 for(const t of desk){
  const teacher=t.value==='teacher',x=t.x,y=t.top,b=t.w/2+6,m=teacher?'#9c704d':'#5e837c';
  shape(c,[[x-b,y+34],[x+b,y+34],[x+b+6,y+62],[x-b-6,y+62]],'#1f2e37','#a99681');
  shape(c,[[x-b-8,y+21],[x+b+8,y+21],[x+b,y+8],[x-b,y+8]],m,INK[t.value]);
  const top=teacher?49:57;
  shape(c,[[x-b*.72,top+23],[x+b*.72,top+23],[x+b*.57,top],[x-b*.57,top]],teacher?'#937455':'#26434b',INK[t.value]);
  line(c,[[x-b*.45,top+17],[x+b*.45,top+17]],teacher?'#f3d6a4':'#a4cfbf');
  if(teacher){line(c,[[x-b*.44,top+6],[x+b*.44,top+6]],'#f3d6a4');line(c,[[x-b*.42,top+11],[x+b*.45,top+11]],'#ebcb9c');}
  else{rect(c,x-2,top+4,4,8,'#9bccc0');}
 }
 rect(c,9,285,w-18,h-294,'#263a45','#8e8075');
}
const artCache=new WeakMap();
function backdrop(c,p,study){
 const {w,h}=p,d=Math.min(1.5,Math.max(1,c.getTransform?.().a||1));
 if(!c.canvas||typeof document==='undefined'||Math.ceil(w*d)*Math.ceil(h*d)>950000){staticStage(c,p,study);return;}
 let k=artCache.get(c.canvas);
 if(!k||k.w!==w||k.h!==h||k.d!==d||k.id!==study.id){
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(w*d);canvas.height=Math.ceil(h*d);
  const b=canvas.getContext('2d');if(!b){staticStage(c,p,study);return;}
  b.scale(d,d);staticStage(b,p,study);k={w,h,d,id:study.id,canvas};artCache.set(c.canvas,k);
 }
 c.drawImage(k.canvas,0,0,w*d,h*d,0,0,w,h);
}
function observed(study,play){
 const p=play?.plan,t=play?.elapsedMs,station=play?.station;
 if(!p||p.id!==study.id||p.station!==station||!validStation(station)||!Number.isFinite(t)||t<0||!Number.isFinite(p.loopMs)||p.loopMs<=0)return null;
 if(t>=p.durationMs)return play.completed&&t===p.durationMs?{station,visual:play.visual===true,completed:true,plan:p,tracks:new Set(),seam:false,cursor:null,cycle:null}:null;
 const audible=play.visual!==true&&Array.isArray(p.events)?p.events.filter(n=>validTrack(n.track)&&n.track!=='score'&&n.startMs<=t&&t<n.endMs):[];
 const inside=t<2*p.loopMs;
 return {station,visual:play.visual===true,plan:p,tracks:new Set(audible.map(e=>e.track)),seam:audible.some(e=>e.role==='seam'),
  cursor:inside?(t%p.loopMs)/p.tickMs:null,cycle:inside?Math.floor(t/p.loopMs)+1:null};
}
function cables(c,p,draft,a){
 const seats=p.targets.filter(t=>t.kind==='station'),tracks=p.targets.filter(t=>t.kind==='track');
 for(const d of seats)for(const [i,t] of tracks.entries()){
  const edges=draft?.matrix?.[d.value];if(!Array.isArray(edges)||!edges.includes(t.value))continue;
  const x=t.x+(d.value==='teacher'?-8:8),y=t.top+2,step=d.value==='teacher'?-1:1,dx=d.x+(i-1.5)*10,
   yy=155+i*5,lit=a?.station===d.value&&a.tracks.has(t.value),ink=INK[t.value],points=[[x,y],[x,yy+14],[dx+step*10,yy],[dx,146],[dx,128]];
  c.save();c.lineJoin='round';c.lineCap='round';if(t.value==='score')c.setLineDash?.([4,4]);
  line(c,points,'#182830d8',5);line(c,points,lit?ink:ink+'a8',lit?3:2);c.restore();
  dot(c,dx,147,lit?4.5:3.4,lit?ink:'#958d82');
 }
}
function ruler(c,p,study,view,live){
 const r=p.rail,N=study.sourceTicks,cut=view.draft?.cut;
 if(!Number.isInteger(N)||N<1||N>72)return;
 const x=t=>r.left+(r.right-r.left)*C(t,0,N)/N,y=r.top;
 text(c,'素材格尺',14,y-8,'#f1d6b1',10.5);text(c,live?.cycle?'循环 '+live.cycle+' / 2':study.meter,p.w-17,y-8,'#e1e3d4',10.5,'right');
 const labelStep=Math.max(2,Math.ceil(24*N/(r.right-r.left)));
 for(let k=0;k<=N;k++){
  line(c,[[x(k),y+14],[x(k),y+63]],k%labelStep===0||k===N?'#bdaf9180':'#778c885c',k%labelStep===0?1:.5);
  if(k===0||k===N||(k%labelStep===0&&N-k>=labelStep*.65))text(c,String(k),x(k),y+7,'#ebdcc4',9.1,'center');
 }
 for(const [span,yy,col,s] of [[study.pickup,y+24,'#a9dec5','引'],[study.tail,y+39,'#efd19d','尾']]){
  if(!Number.isInteger(span?.startTick)||!Number.isInteger(span?.endTick)||span.endTick<=span.startTick)continue;
  const l=x(span.startTick),q=x(span.endTick);rect(c,l,yy,Math.max(2,q-l),5,col);text(c,s,17,yy+2,col,9.6,'center');
 }
 if(Number.isInteger(cut?.startTick)&&Number.isInteger(cut?.endTick)&&cut.startTick<cut.endTick){
  const l=x(cut.startTick),q=x(cut.endTick),yy=y+57;
  line(c,[[l,yy-6],[l,yy],[q,yy],[q,yy-6]],'#fff2d2',1.8);text(c,'段',17,yy-2,'#fff2d2',9.6,'center');
  const paper=live&&Array.isArray(live.plan.scoreEvents)?live.plan.scoreEvents:[];
  if(paper.length)text(c,'谱',17,y+74,INK.score,9.6,'center');
  for(const s of paper){
   if(!Number.isFinite(s?.atTick)||!Number.isFinite(s?.ticks)||s.ticks<=0||s.atTick<0||s.atTick+s.ticks>cut.endTick-cut.startTick)continue;
   const l=x(cut.startTick+s.atTick),q=x(cut.startTick+s.atTick+s.ticks);rect(c,l,y+72,Math.max(1,q-l-1),4,INK.score);
   if(q-l>31)text(c,namePitch(s.midi),(l+q)/2,y+84,INK.score,9.1,'center');
  }
  if(live?.cursor!==null&&Number.isFinite(live?.cursor)){
   const k=cut.startTick+(view.reducedMotion?Math.floor(live.cursor):live.cursor),cx=x(k);
   line(c,[[cx,y+14],[cx,Math.min(r.bottom,y+76)]],live.seam?'#ffd18f':'#f2e6c9',1.6);
  }
 }
}
export function drawTeachingLoopStudio(c,p,study,view={}){
 if(!c||!p||!study||!p.targets.length)return p;
 c.save();backdrop(c,p,study);const a=observed(study,view.play);
 text(c,'教案双路',13,19,'#f5d2a2',12);text(c,a?(a.completed?'上次完成 · ':a.visual?'静默呈现 · ':'当前试听 · ')+LABEL[a.station]:'写入前不会改动线路',p.w-13,19,'#f2e8d0',10.7,'right');
 cables(c,p,view.draft,a);
 for(const t of p.targets){
  const desk=t.kind==='station',yes=t.value===(desk?p.station:p.track),col=INK[t.value];
  const hot=desk?a?.station===t.value&&a.tracks.size>0:a?.tracks.has(t.value);
  rect(c,t.left,t.top,t.w,t.h,yes?col:desk?'#293b43':'#263e4c',col);
  if(hot)dot(c,t.right-9,t.top+8,3.2,yes?'#355e65':'#ffe1a6');
  const label=LABEL[t.value];text(c,label,t.x,t.y-4,yes?'#233945':col,13,'center',770);
  let stamp;
  if(desk)stamp=a?.station===t.value?(a.completed?'呈现完成':a.visual?'静默呈现':'当前试听'):yes?'正在配线':'独立输出';
  else if(hot)stamp=a.seam&&t.value==='pulse'?'接缝提示':'当前发声';
  else if(t.value==='score')stamp='只传谱纸';
  else stamp='声音线路';
  text(c,stamp,t.x,t.y+11,yes?'#344b50':'#f4dfc6',9.4,'center');
 }
 ruler(c,p,study,view,a);c.restore();return p;
}
