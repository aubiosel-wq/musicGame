// Original observation console. The painter has no access to take events or grades.
const AX={seam:{label:'交接处',ink:'#f6d697'},rest:{label:'保护休止',ink:'#bde2df'}};
const INK='#f8ead7';
const c01=(n,a,b)=>Math.min(b,Math.max(a,n));
const sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((n,v,i)=>n+v*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const unit=a=>a.map(v=>v/Math.hypot(...a));
function optics(w){
 const eye=[.86,4.7,9.8],f=unit(sub([0,.16,.77],eye)),r=unit(cross(f,[0,1,0])),u=cross(r,f);
 function raw(x,y,z){const v=sub([x,y,z],eye),d=dot(f,v);return [dot(r,v)/d,-dot(u,v)/d,d];}
 const edges=[];
 for(const x of [-4.4,4.4])for(const y of [0,1.65])for(const z of [-.85,1.94])edges.push(raw(x,y,z));
 const xx=edges.map(p=>p[0]),yy=edges.map(p=>p[1]),l=Math.min(...xx),rgt=Math.max(...xx),t=Math.min(...yy),b=Math.max(...yy);
 const k=Math.min(Math.min(w-22,650)/(rgt-l),119/(b-t)),ax=(w-(l+rgt)*k)/2,ay=35+(119-(b-t)*k)*.55-t*k;
 return (x,y,z)=>{const q=raw(x,y,z);return {x:ax+q[0]*k,y:ay+q[1]*k,d:q[2]};};
}
function tag(kind,value,x,y,w,anchor){
 const h=44;return {kind,value,x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2,anchor};
}
export function projectEnsembleObservationBench(w,h,study,view={}){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<218||h<515||!Number.isInteger(study?.ticks)||study.ticks<1||
    study.takes?.join('')!=='ABCD'||!study.score?.rest)return null;
 const P=optics(w),locked=view.draft?.locked===true,selected=study.takes.includes(view.take)?view.take:null;
 const axis=Object.hasOwn(AX,view.axis)?view.axis:null,deck=[],labels=[];
 const pad=(w-34)/4,wTag=Math.min(100,pad-2),x0=(w-(4*wTag+3*6))/2;
 for(const [i,value] of study.takes.entries()){
  const x=-3.22+i*(6.44/3),z=.48;
  const anchor=P(x,.81,z);
  deck.push({x,z,at:anchor,value});
  labels.push(tag('take',value,x0+wTag/2+i*(wTag+6),188,wTag,anchor));
 }
 const span=Math.min((w-24)/2,155);
 labels.push(tag('axis','seam',w/2-span/2-3,246,span,null),tag('axis','rest',w/2+span/2+3,246,span,null));
 const a=43,b=w-15,rail=t=>a+(b-a)*c01(t,0,study.ticks)/study.ticks;
 const observed=view.review?.observed,shown=locked&&selected!==null&&view.review?.study===study.id&&view.review.take===selected&&
  ['inspection','audio'].includes(view.review.mode)&&Number.isInteger(observed?.atTick)&&Number.isInteger(observed?.endTick)&&
  observed.atTick>=0&&observed.endTick<=study.ticks&&observed.endTick>observed.atTick;
 const review=shown?{atTick:observed.atTick,endTick:observed.endTick,mode:view.review.mode}:null;
 return {w,h,P,locked,selected,axis,deck,labels,targets:locked?labels:[],rail,a,b,review};
}
export function hitEnsembleObservationBench(p,x,y){
 if(!p?.locked||!Number.isFinite(x)||!Number.isFinite(y))return null;
 return p.targets.find(t=>x>=t.left&&x<t.right&&y>=t.top&&y<t.bottom)??null;
}
function line(c,a,color,width=1,dash=[]){
 c.setLineDash(dash);c.beginPath();
 for(const [i,q] of a.entries())i?c.lineTo(q.x??q[0],q.y??q[1]):c.moveTo(q.x??q[0],q.y??q[1]);
 c.strokeStyle=color;c.lineWidth=width;c.stroke();if(dash.length)c.setLineDash([]);
}
function shape(c,a,ink,edge){
 c.beginPath();for(const [i,q] of a.entries())i?c.lineTo(q.x??q[0],q.y??q[1]):c.moveTo(q.x??q[0],q.y??q[1]);
 c.closePath();c.fillStyle=ink;c.fill();if(edge){c.lineWidth=1;c.strokeStyle=edge;c.stroke();}
}
function box(c,x,y,w,h,ink,edge){
 c.beginPath();c.roundRect(x,y,w,h,6);c.fillStyle=ink;c.fill();
 if(edge){c.strokeStyle=edge;c.lineWidth=1;c.stroke();}
}
function text(c,s,x,y,ink=INK,size=12,align='center',max=undefined){
 c.font='680 '+size+'px system-ui,sans-serif';c.fillStyle=ink;c.textBaseline='middle';c.textAlign=align;
 if(max===undefined)c.fillText(s,x,y);else c.fillText(s,x,y,max);
}
function fill(c,x,y,w,h,ink){c.fillStyle=ink;c.fillRect(x,y,w,h);}
function rack(c,p){
 const {w,h,P}=p;
 const sky=c.createLinearGradient(0,0,0,h);sky.addColorStop(0,'#303c44');sky.addColorStop(.42,'#55605c');sky.addColorStop(1,'#243744');
 fill(c,0,0,w,h,sky);
 const S=(v,ink,edge)=>shape(c,v.map(q=>P(...q)),ink,edge);
 S([[-4.36,0,-.78],[4.36,0,-.78],[4.36,1.65,-.78],[-4.36,1.65,-.78]],'#61564e','#a89075');
 for(let x=-4.19;x<4.28;x+=.38)line(c,[P(x,.04,-.77),P(x,1.60,-.77)],'#c2b29655');
 S([[-4.36,0,-.78],[4.36,0,-.78],[4.36,0,1.82],[-4.36,0,1.82]],'#525a59','#ad9b82');
 S([[-4.36,.03,1.55],[4.36,.03,1.55],[4.36,-.10,1.55],[-4.36,-.10,1.55]],'#3d4b4e','#a49982');
 for(const x of [-4.2,4.2]){
  const q=P(x,1.24,-.38),g=c.createRadialGradient(q.x,q.y,1,q.x,q.y,Math.min(53,w*.19));
  g.addColorStop(0,'#f5d28c58');g.addColorStop(1,'#f5d28c00');fill(c,q.x-53,q.y-53,106,106,g);
 }
 for(const t of p.deck.slice().sort((a,b)=>b.at.d-a.at.d)){
  const {x,z}=t,a=x-.74,b=x+.74,n=z-.41,f=z+.40;
  S([[a,0,f],[b,0,f],[b,.64,f],[a,.64,f]],'#454d59','#a2937d');
  S([[a,.64,n],[b,.64,n],[b,.64,f],[a,.64,f]],'#a4967e','#d5bd99');
  S([[a+.10,.66,f-.03],[b-.10,.66,f-.03],[b-.10,.94,n+.17],[a+.10,.94,n+.17]],'#33434e','#b3a289');
  const a0=P(x-.43,.17,f+.003),b0=P(x+.43,.17,f+.003);
  line(c,[a0,b0],'#d6bc91',1.18);
  const q=P(x,.83,z);text(c,t.value,q.x,q.y,'#f8e1b9',11.1);
 }
 text(c,'同一把时间尺 · 四份匿名模拟片段',w/2,17,'#f5d7a5',12.6,'center',w-20);
}
function labels(c,p,view){
 const active=view.play?.scope==='take'?view.play.take:null;
 for(const t of p.labels){
  const chosen=p.locked&&(t.kind==='take'?t.value===p.selected:t.value===p.axis);
  const title=t.kind==='take'?'片段 '+t.value:AX[t.value].label;
  const edge=t.kind==='axis'?AX[t.value].ink:'#b9ada2';
  if(t.anchor)line(c,[t.anchor,[t.x,t.top]],'#d6c3a090',1.13);
  box(c,t.left,t.top+3,t.w,t.h,'#202f36');
  box(c,t.left,t.top,t.w,t.h,chosen?'#f1d39f':p.locked?'#37515a':'#38474e',edge);
  text(c,title,t.x,t.y-5,chosen?'#322e2e':INK,12.6,'center',t.w-7);
  const word=t.kind==='take'?(active===t.value?'呈现中':chosen?'已预选':'匿名编号'):(chosen?'已预选':'写观察的依据');
  text(c,p.locked?word:(t.kind==='take'?'未呈现':'先锁定标准'),t.x,t.y+10,chosen?'#484038':'#e2d6c5',10.3,'center',t.w-5);
 }
}
function marker(c,x,y,color,finding){
 if(finding==='met')shape(c,[[x-4.1,y-4.1],[x+4.1,y-4.1],[x+4.1,y+4.1],[x-4.1,y+4.1]],'#2b3c45',color);
 else if(finding==='miss')shape(c,[[x,y-5],[x+5,y+3.5],[x-5,y+3.5]],'#2b3c45',color);
 else text(c,'?',x,y,color,12,'center');
}
function ledger(c,p,study,draft){
 const {w,h,a,b,rail}=p;
 box(c,8,278,w-16,h-286,'#2c3d46','#a89b88');
 text(c,'公开谱面',16,292,'#f6d697',11.5,'left');
 text(c,'同一格点，不能用颜色替人判断',w-15,292,'#ddd9d1',9.6,'right',w-110);
 const valid=t=>Number.isInteger(t)&&t>=0&&t<=study.ticks;
 const bar=(start,end,y,height,color)=>{
  if(valid(start)&&valid(end)&&end>start)fill(c,rail(start),y-height/2,rail(end)-rail(start),height,color);
 };
 const noteY=318,rubricY=345,rowY=381,pitchColor='#d3dcca';
 const {notes,rest,bandCue}=study.score;
 const divisions=study.ticks>8?3:2;
 for(let t=0;t<=study.ticks;t+=divisions){
  const x=rail(t);line(c,[[x,307],[x,rowY+3*23+12]],'#a9b0ab46',1);
  text(c,String(t),x,noteY+12,'#dbdfd9',9.2);
 }
 for(const [i,n] of notes.entries()){
  bar(n.atTick,n.endTick,noteY,5,pitchColor);
  if(n.join==='attack')line(c,[[rail(n.atTick),noteY-7],[rail(n.atTick),noteY+5]],'#eae7d5',1.45);
  else if(i>0){
   const x=rail(n.atTick);c.beginPath();c.moveTo(x-8,noteY-4);
   c.quadraticCurveTo(x,noteY-12,x+8,noteY-4);c.strokeStyle='#eae7d5';c.lineWidth=1.2;c.stroke();
  }
 }
 const ra=rail(rest.atTick),rb=rail(rest.endTick);
 line(c,[[ra,noteY],[rb,noteY]],AX.rest.ink,1.55,[3,2]);
 const cue=rail(bandCue.atTick);
 shape(c,[[cue,noteY-6],[cue+4,noteY],[cue,noteY+6],[cue-4,noteY]],'#e6cfa5','#314656');
 text(c,'准则',17,rubricY,'#e2d9c9',10.7,'left');
 line(c,[[a,rubricY],[b,rubricY]],'#899487',.95);
 const seam=draft?.criteria?.seam,quiet=draft?.criteria?.rest;
 if(valid(seam?.tick))marker(c,rail(seam.tick),rubricY,AX.seam.ink,'met');
 if(valid(quiet?.atTick)&&valid(quiet?.endTick)&&quiet.endTick>quiet.atTick){
  const x=rail(quiet.atTick),y=rail(quiet.endTick);
  line(c,[[x,rubricY+6],[y,rubricY+6]],AX.rest.ink,1.35);
  line(c,[[x,rubricY+3],[x,rubricY+9]],AX.rest.ink,1.1);
  line(c,[[y,rubricY+3],[y,rubricY+9]],AX.rest.ink,1.1);
 }
 text(c,'我写的观察 · 方=符合 / 三角=未符合 / ?=不足',16,361,'#eadccc',10.1,'left',w-32);
 for(const [i,take] of study.takes.entries()){
  const y=rowY+i*23,o=draft?.observations?.[take];
  if(take===p.selected&&p.locked)fill(c,13,y-10,w-26,20,'#455359');
  text(c,take,21,y,INK,11.7);
  line(c,[[a,y],[b,y]],'#aab6ad80',1);
  if(!p.locked)continue;
  for(const [field,offset] of [['seam',-3],['rest',4]]){
   const m=o?.[field];
   if(!['met','miss','unknown'].includes(m?.finding))continue;
   if(valid(m.tick))marker(c,rail(m.tick),y+offset,AX[field].ink,m.finding);
   else if(m.finding==='unknown')marker(c,field==='seam'?32:38,y+offset,AX[field].ink,'unknown');
  }
 }
 const y=h-27;
 const note=p.review?(p.review.mode==='audio'?'已播放片段的记录覆盖':'静默查阅 · 记录覆盖'):'尚未显示该片段的记录覆盖';
 text(c,note,16,h-45,'#d5e3da',10.8,'left',w-28);
 line(c,[[a,y],[b,y]],'#84908f',1,[3,4]);
 if(p.review){
  const x=rail(p.review.atTick),end=rail(p.review.endTick);
  line(c,[[x,y],[end,y]],'#d7e5ce',3.2);
  line(c,[[x,y-5],[x,y+5]],'#d7e5ce',1.1);
  line(c,[[end,y-5],[end,y+5]],'#d7e5ce',1.1);
 }
}
export function drawEnsembleObservationBench(c,p,study,view={}){
 if(!p)return;
 c.save();rack(c,p);labels(c,p,view);ledger(c,p,study,view.draft);c.restore();
}
