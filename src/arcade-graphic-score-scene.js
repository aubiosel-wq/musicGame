// Original engraved plinth: physical X is always measured from west.
const KIND=Object.freeze({ring:'#dcaa79',drop:'#9cd8d5',grain:'#b8d698',arc:'#b6b9eb'});
const IDS=['p','q','r','s'];
const NOTES=['C','D♭','D','E♭','E','F','G♭','G','A♭','A','B♭','B'];
const bounded=(n,a,b)=>Number.isFinite(n)&&n>=a&&n<=b;
const note=n=>Number.isInteger(n)&&bounded(n,0,127)?NOTES[n%12]+(Math.floor(n/12)-1):'–';
const dirText=d=>d==='west-east'?'由西往东':d==='east-west'?'由东往西':'尚未写入';
const plateValid=p=>p&&IDS.includes(p.id)&&Object.hasOwn(KIND,p.kind)&&typeof p.label==='string'&&
 bounded(p.xWest,0,12)&&bounded(p.xEast,0,12)&&p.xWest<p.xEast&&bounded(p.depth,-1,1)&&bounded(p.height,0,1);
function fitBadges(centers,w) {
 const bw=Math.min(140,(w-38)/2), stations=[[w*.25,213],[w*.75,213],[w*.25,263],[w*.75,263]];
 let cost=Infinity, arrangement=[];
 function fit(n,used,pts,score){
  if(n===centers.length){if(score<cost){cost=score;arrangement=pts;}return;}
  for(let i=0;i<stations.length;i++){
   if(used.includes(i))continue;
   const [x,y]=stations[i],a=centers[n];
   fit(n+1,[...used,i],[...pts,{kind:'plate',value:a.id,x,y,w:bw,h:44,left:x-bw/2,right:x+bw/2,top:y-22,bottom:y+22,anchor:a.at}],
    score+(x-a.at[0])**2+.6*(y-a.at[1])**2);
  }
 }
 fit(0,[],[],0);return arrangement;
}
export function projectGraphicScorePlinth(w,h,study,view={}){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0||study?.width!==12||
    !Array.isArray(study.plates)||!['west-east','east-west'].includes(study.authorDirection))return null;
 const side=view.side==='east'?'east':'west',sign=side==='east'?-1:1,scale=Math.min(w-35,530)/12;
 const P=(x,z,y=0)=>[w/2+sign*(x-6)*scale*(1+sign*z*.062),132+sign*z*34-y*23];
 const plates=IDS.map(id=>study.plates.find(p=>p.id===id)).filter(plateValid);
 const available=w>=216&&h>=422&&plates.length>=3;
 const authored=study.authorDirection==='west-east'?[1,11]:[11,1];
 const arrow=authored.map(x=>P(x,0,3.10));
 const targets=available?fitBadges(plates.map(p=>({id:p.id,at:P((p.xWest+p.xEast)/2,p.depth,p.height+.05)})),w):[];
 return {w,h,side,sign,P,plates,arrow,available,targets,version:view.version==='b'?'b':'a',
  selected:plates.some(x=>x.id===view.selected)?view.selected:null};
}
export function hitGraphicScorePlinth(shape,x,y){
 if(!shape?.available||!bounded(x,0,shape.w)||!bounded(y,0,shape.h))return null;
 return shape.targets.find(t=>t.left<=x&&x<t.right&&t.top<=y&&y<t.bottom)??null;
}
function path(c,points){c.beginPath();c.moveTo(...points[0]);for(const p of points.slice(1))c.lineTo(...p);}
function line(c,a,col,width=1){path(c,a);c.strokeStyle=col;c.lineWidth=width;c.stroke();}
function poly(c,a,col,stroke){path(c,a);c.closePath();c.fillStyle=col;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.stroke();}}
function fill(c,x,y,w,h,col,stroke){if(w<=0||h<=0)return;c.fillStyle=col;c.fillRect(x,y,w,h);if(stroke){c.strokeStyle=stroke;c.lineWidth=1;c.strokeRect(x,y,w,h);}}
function txt(c,s,x,y,col='#f6ead7',fs=10.8,align='left',max=Infinity,weight=640){
 c.font=weight+' '+fs+'px system-ui,sans-serif';c.textBaseline='middle';c.textAlign=align;c.fillStyle=col;
 if(Number.isFinite(max))c.fillText(s,x,y,max);else c.fillText(s,x,y);
}
function symbol(c,k,x,y,f,ink){
 if(k==='ring'||k==='arc'){
  c.beginPath();c.arc(x,y,4,k==='ring'?0:Math.PI,2*Math.PI);c.strokeStyle=ink;c.lineWidth=1.4;c.stroke();
 }else if(k==='drop'){
  poly(c,[[x,y-5],[x+4,y],[x,y+4],[x-4,y]],f,ink);
 }else{
  line(c,[[x-4,y+3],[x+4,y+3]],ink,1.3);line(c,[[x-4,y],[x+4,y]],ink,1.3);line(c,[[x-4,y-3],[x+4,y-3]],ink,1.3);
 }
}
function world(c,p,study){
 const {P,w,h,sign}=p;
 const g=c.createLinearGradient(0,0,0,h);
 g.addColorStop(0,'#293a45');g.addColorStop(.48,'#526460');g.addColorStop(1,'#283844');
 fill(c,0,0,w,h,g);
 const glow=c.createRadialGradient(w*.5,116,1,w*.5,116,Math.min(w*.64,266));
 glow.addColorStop(0,'#d5b67440');glow.addColorStop(1,'#28384400');fill(c,0,0,w,294,glow);
 const quad=(x0,x1,z0,z1,y)=>[P(x0,z0,y),P(x1,z0,y),P(x1,z1,y),P(x0,z1,y)];
 const near=1.27*sign,far=-near;
 poly(c,[P(0,near,.04),P(12,near,.04),P(12,near,-.24),P(0,near,-.24)],'#3d413e','#a89272');
 poly(c,quad(0,12,-1.27,1.27,.04),'#617168','#c0ab87');
 for(let t=0;t<=12;t++)line(c,[P(t,-1.24,.055),P(t,1.24,.055)],t%2?'#bdb49b54':'#e1d4b39b',t%2?.64:1);
 const tickLabelZ=1.25*sign;
 for(let t=0;t<=12;t+=2){const [x,y]=P(t,tickLabelZ,.045);txt(c,String(t),x,y+10,'#f5e3c0',9.7,'center');}
 const order=p.plates.slice().sort((a,b)=>(a.depth-b.depth)*sign);
 for(const item of order){
  const {xWest:a,xEast:b,depth:z,height:ht,kind}=item,color=KIND[kind];
  const zz=z+.092*sign,z0=z-.092,z1=z+.092;
  for(const x of [a,b])line(c,[P(x,z,.06),P(x,z,ht-.06)],'#d4c09a',.9);
  poly(c,[P(a,zz,ht),P(b,zz,ht),P(b,zz,ht-.12),P(a,zz,ht-.12)],'#3a4b4c','#d4ba8c');
  poly(c,quad(a,b,z0,z1,ht),color,'#e6d2ac');
  const [x,y]=P((a+b)/2,z,ht+.05);
  symbol(c,kind,x,y,color,'#2f4148');
 }
 const [from,to]=p.arrow,s=Math.sign(to[0]-from[0]);
 line(c,[from,to],'#ffe0a3',1.7);
 poly(c,[to,[to[0]-s*9,to[1]-4.2],[to[0]-s*9,to[1]+4.2]],'#ffe0a3');
 txt(c,'西',P(0,0)[0],61,'#ffe4ac',10.8,'center');
 txt(c,'东',P(12,0)[0],61,'#ffe4ac',10.8,'center');
 txt(c,'地面刻线 · 从西数',w/2,73,'#e7ded0',9.8,'center',w-28);
 txt(c,p.side==='west'?'位于西侧':'位于东侧',10,15,'#f0dbb8',10.9);
 txt(c,'作者：'+dirText(study.authorDirection),w-10,15,'#ffe0a3',10.9,'right');
 for(const t of p.targets){
  const spec=p.plates.find(q=>q.id===t.value),color=KIND[spec.kind],active=t.value===p.selected;
  line(c,[t.anchor,[t.x,t.top]],active?'#f2d99e':color,active?1.45:1);
 }
 for(const t of p.targets){
  const spec=p.plates.find(q=>q.id===t.value),color=KIND[spec.kind],active=t.value===p.selected;
  fill(c,t.left+2,t.top+3,t.w,t.h,'#20303b88');
  fill(c,t.left,t.top,t.w,t.h,active?color:'#344952',active?'#ffedc7':color);
  txt(c,spec.id.toUpperCase()+' · '+spec.label,t.x,t.y-6,active?'#253840':'#faeed9',11.7,'center',t.w-11,750);
  const opts=Array.isArray(spec.allowedMidi)?spec.allowedMidi.map(note).join(' / '):'';
  txt(c,opts,t.x,t.y+10,active?'#2b4046':color,9.9,'center',t.w-10);
 }
}
function written(c,p,study,view){
 const {w,h}=p,v=view.draft?.[p.version],tbl=p.plates;
 const x=t=>32+(w-48)*t/12, startY=344;
 fill(c,8,298,w-16,h-307,'#293b46','#a29079');
 txt(c,p.version.toUpperCase()+' 版 · 已写时间',14,310,'#f5d8a0',10.8,'left',w*.47);
 txt(c,'写入方向：'+dirText(v?.direction),w-13,310,'#ded9cc',9.7,'right',w*.51);
 for(const t of [0,3,6,9,12]){
  line(c,[[x(t),startY-8],[x(t),startY+(tbl.length-1)*17+7]],'#9ba9a579',.8);
  txt(c,String(t),x(t),324,'#ded9cc',9.1,'center');
 }
 for(const [i,plate] of tbl.entries()){
  const y=startY+i*17,n=v?.notes?.[plate.id],color=KIND[plate.kind];
  txt(c,plate.id.toUpperCase(),15,y,color,10.4);
  line(c,[[x(0),y],[x(12),y]],'#697b7d',1);
  if(!n||!Number.isInteger(n.startTick)||!Number.isInteger(n.endTick)||!(n.startTick<n.endTick)||
    !bounded(n.startTick,0,11)||!bounded(n.endTick,1,12)||!Number.isInteger(n.midi))continue;
  const a=x(n.startTick),b=x(n.endTick);fill(c,a,y-4,b-a,8,color);
  line(c,[[a,y-6],[a,y+6]],'#f0e6cc',1.05);
  if(b-a>=23)txt(c,note(n.midi),(a+b)/2,y,'#243740',8.1,'center',b-a-2,720);
 }
 const playing=view.play;
 if(playing?.id===study.id&&playing.running!==false&&(!playing.version||playing.version===p.version)&&
    Number.isFinite(playing.elapsedMs)&&playing.elapsedMs>=0&&playing.elapsedMs<study.durationMs&&study.tickMs>0){
  const t=playing.elapsedMs/study.tickMs, px=x(view.reducedMotion?Math.floor(t):t);
  line(c,[[px,startY-8],[px,startY+(tbl.length-1)*17+7]],'#fff0ca',1.45);
 }
}
export function drawGraphicScorePlinth(c,shape,study,view={}){
 if(!c||!shape?.available||!study)return shape;
 c.save();world(c,shape,study);written(c,shape,study,view);c.restore();return shape;
}
