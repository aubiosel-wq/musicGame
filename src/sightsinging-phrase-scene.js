// A stationary print rehearsal surface. Only manual selection changes the
// page; the renderer intentionally never consumes a playback or mic clock.
const limit=(x,a,b)=>Math.max(a,Math.min(x,b));
const lerp=(a,b,t)=>a+(b-a)*t;
const PALE='#f4d9ae',PAPER='#e9dac1',INK='#383449',EDGE='#ba9a91';
const tones={
 guide:{sky:'#202139',deep:'#343448',light:'#8a6b72',cloth:'#575065',floor:'#514758',back:'#65515f',lamp:'#eed3a6',accent:'#c2b5d8'},
 transfer:{sky:'#1f2b3a',deep:'#34485b',light:'#6e748d',cloth:'#535b73',floor:'#444b60',back:'#475874',lamp:'#e2d0ac',accent:'#a7cddd'},
};
const idOf=s=>typeof s==='object'?s?.id:s;
const box=(x,y,w,h)=>({x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2});
function fold(corners,u,v){
 const [lt,rt,rb,lb]=corners;
 return [lerp(lerp(lt[0],rt[0],u),lerp(lb[0],rb[0],u),v),lerp(lerp(lt[1],rt[1],u),lerp(lb[1],rb[1],u),v)];
}
function slotsFrom(study){
 return [...study.notes.map(n=>({...n,kind:'note'})),...study.rests.map(r=>({...r,kind:'rest'}))]
  .sort((a,b)=>a.atMs-b.atMs).map((e,index)=>({...e,sourceIndex:e.index,index}));
}
const letters=[0,0,1,1,2,3,3,4,4,5,5,6];
const staffStep=midi=>Math.floor(midi/12)*7+letters[midi%12]-37;
export function projectSightSingingPhrase(w,h,study,_view={}){
 const slots=slotsFrom(study),d=study.durationMs,frame={x:9,y:9,w:Math.max(1,w-18),h:Math.max(100,h-151)};
 const W=frame.w,H=frame.h,corners=[[frame.x+.177*W,frame.y+.17*H],[frame.x+.826*W,frame.y+.14*H],
  [frame.x+.928*W,frame.y+.79*H],[frame.x+.077*W,frame.y+.835*H]];
 const page=(u,v)=>fold(corners,u,v),u=ms=>.15+.77*limit(ms/d,0,1),staffY=midi=>.493-.043*staffStep(midi);
 const points=slots.map(s=>({...s,anchor:page(u(s.atMs),s.kind==='rest' ? .36 : staffY(s.midi))}));
 const targets=[];
 if(points.length&&W>=51*points.length&&H>=85){
  const stride=W/points.length;
  for(const s of points){
   const x=limit(s.anchor[0],frame.x+s.index*stride+24,frame.x+(s.index+1)*stride-24);
   const y=limit(page(u(s.atMs),.947)[1],frame.y+25,frame.y+H-25);
   targets.push({...box(x,y,44,44),kind:'slot',id:'world-'+s.id,value:s.id,index:s.index,place:'world',slot:s});
  }
 }
 const gap=5,tw=(w-18-(slots.length-1)*gap)/Math.max(1,slots.length);
 if(tw>=44)for(const s of slots){
  targets.push({...box(9+tw/2+s.index*(tw+gap),h-28,tw,44),kind:'slot',id:'pad-'+s.id,value:s.id,index:s.index,place:'pad',slot:s});
 }
 const rail={x0:20,x1:w-20,y:h-105};
 const railX=at=>rail.x0+(rail.x1-rail.x0)*limit(at/d,0,1);
 return {w,h,frame,corners,page,u,staffY,slots,points,targets,rail,railX};
}
export function hitSightSingingPhrase(p,x,y){
 return p.targets.find(t=>x>=t.left&&x<=t.right&&y>=t.top&&y<=t.bottom)??null;
}
function poly(c,p,pts,fill,stroke,width=.8,close=!!fill){
 c.beginPath();for(const [i,a] of pts.entries()){const b=p(a[0],a[1]);if(i)c.lineTo(b[0],b[1]);else c.moveTo(b[0],b[1]);}
 if(close)c.closePath();
 if(fill){c.fillStyle=fill;c.fill();}
 if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
const xy=(x,y)=>[x,y];
function rect(c,x,y,w,h,r,fill,stroke){
 c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=.88;c.stroke();}
}
function oval(c,x,y,rx,ry,angle,fill,stroke,width=.9){
 c.beginPath();c.ellipse(x,y,rx,ry,angle,0,2*Math.PI);
 if(fill){c.fillStyle=fill;c.fill();}if(stroke){c.strokeStyle=stroke;c.lineWidth=width;c.stroke();}
}
function text(c,s,x,y,px,ink,align='center',weight=680){
 c.font=weight+' '+px+'px system-ui,sans-serif';c.fillStyle=ink;c.textAlign=align;c.textBaseline='middle';c.fillText(s,x,y);
}
function shade(c,x,y,r,ink){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,ink);g.addColorStop(1,ink.slice(0,7)+'00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function atmos(c,p,study){
 const {w,h,frame:f,corners,page}=p,t=tones[study.id]??tones.guide;
 const grad=c.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#24293a');grad.addColorStop(.6,'#363340');grad.addColorStop(1,'#252939');c.fillStyle=grad;c.fillRect(0,0,w,h);
 c.save();c.beginPath();c.roundRect(f.x,f.y,f.w,f.h,7);c.clip();
 const wall=c.createLinearGradient(f.x,f.y,f.x+f.w,f.y+f.h);wall.addColorStop(0,t.sky);wall.addColorStop(1,t.deep);c.fillStyle=wall;c.fillRect(f.x,f.y,f.w,f.h);
 const fx=(s)=>f.x+s*f.w,fy=(s)=>f.y+s*f.h;
 poly(c,xy,[[fx(.02),fy(.03)],[fx(.277),fy(.117)],[fx(.277),fy(.67)],[fx(.02),fy(.837)]],t.back,t.light,.85);
 poly(c,xy,[[fx(.99),fy(.04)],[fx(.724),fy(.116)],[fx(.724),fy(.68)],[fx(.99),fy(.838)]],t.cloth,t.light,.85);
 for(let i=1;i<9;i++){
  const u=i/9;
  poly(c,xy,[[fx(lerp(.021,.268,u)),fy(lerp(.031,.116,u))],[fx(lerp(.021,.268,u)),fy(lerp(.835,.666,u))]],null,'#e7c6ad42',.68);
  poly(c,xy,[[fx(lerp(.989,.724,u)),fy(lerp(.041,.115,u))],[fx(lerp(.989,.724,u)),fy(lerp(.835,.68,u))]],null,'#dcc0c052',.65);
 }
 poly(c,xy,[[fx(.01),fy(.836)],[fx(.322),fy(.647)],[fx(.674),fy(.647)],[fx(.991),fy(.836)],[fx(.991),fy(.998)],[fx(.01),fy(.998)]],t.floor,t.light);
 for(let i=-4;i<=4;i++)poly(c,xy,[[fx(.5+i*.045),fy(.646)],[fx(.5+i*.142),fy(.998)]],null,'#cab3b057',.73);
 for(const y of [.81,.87,.95])poly(c,xy,[[fx(.015),fy(y)],[fx(.985),fy(y)]],null,'#d1b2a550',.65);
 if(study.id==='transfer')for(const x of [.15,.86])shade(c,fx(x),fy(.267),f.w*.15,'#a6bddc43');
 else shade(c,fx(.46),fy(.193),f.w*.22,'#dfb48a47');
 oval(c,fx(.50),fy(.942),f.w*.25,f.h*.046,.005,'#1c23317d');
 poly(c,xy,[[fx(.505),fy(.66)],[fx(.483),fy(.895)],[fx(.276),fy(.962)],[fx(.377),fy(.963)],[fx(.532),fy(.921)],[fx(.737),fy(.951)]],null,'#d4b299',2.0);
 poly(c,xy,[[fx(.5),fy(.70)],[fx(.524),fy(.909)]],null,'#836477',3.2);
 const under=corners.map(([x,y],i)=>[x+(i<2?0:4),y+7]);
 poly(c,xy,under,'#6e5361','#f0c49f',1);
 const paper=c.createLinearGradient(corners[0][0],corners[0][1],corners[2][0],corners[2][1]);
 paper.addColorStop(0,'#dfcbb0');paper.addColorStop(.38,'#f4e8d3');paper.addColorStop(1,'#dbc4af');
 poly(c,xy,corners,paper,'#f2d0af',1.25);
 poly(c,page,[[.018,.034],[.982,.034],[.982,.967],[.018,.967]],null,'#9f806f9c',.7,true);
 poly(c,page,[[.491,.035],[.495,.96]],null,'#ab8b7f65',.65);
 poly(c,page,[[.501,.037],[.505,.963]],null,'#fff7e66d',.71);
 for(const [u,v] of [[.043,.065],[.953,.065]]){
  const [x,y]=page(u,v);rect(c,x-3,y-5,6,11,2,'#756071','#b89b8f');
 }
 c.restore();rect(c,f.x,f.y,f.w,f.h,7,null,EDGE);
}
function showStaff(c,p,study){
 const {page,u,staffY,points}=p;
 const mag=limit(p.frame.w/285,.80,1.43);
 for(let j=0;j<5;j++)poly(c,page,[[.058,.493-j*.086],[.938,.493-j*.086]],null,'#5a52608a',.78*mag);
 const nm=page(.076,.48),g=6*mag;
 // Small, original treble-clef drawing plus the textual meter; the accessible
 // equivalent lists exact pitches and durations rather than relying on ink.
 c.beginPath();c.moveTo(nm[0]+.58*g,nm[1]-1.01*g);c.bezierCurveTo(nm[0]-1.15*g,nm[1]-2.49*g,nm[0]-1.25*g,nm[1]+.86*g,nm[0]+.43*g,nm[1]+.26*g);
 c.bezierCurveTo(nm[0]+2*g,nm[1]-.33*g,nm[0]-.52*g,nm[1]-.75*g,nm[0]-.31*g,nm[1]+.35*g);
 c.bezierCurveTo(nm[0]+.26*g,nm[1]+1.48*g,nm[0]+1.15*g,nm[1]+.72*g,nm[0]+.41*g,nm[1]-1.8*g);
 c.strokeStyle=INK;c.lineWidth=1.05*mag;c.stroke();
 const title=page(.139,.102);text(c,study.meter+'   原创练习谱',title[0],title[1],10.6*mag,INK,'left');
 for(const s of points){
  const U=u(s.atMs),V=s.kind==='rest' ? .356 : staffY(s.midi),[x,y]=page(U,V),ticks=s.durationMs/study.tickMs;
  if(s.kind==='rest'){
   const a=5.2*mag;
   poly(c,xy,[[x-a*.44,y-a],[x+a*.50,y-a*.25],[x-a*.18,y+a*.16],[x+a*.57,y+a*.57],[x-a*.05,y+a*.95]],null,INK,1.65*mag);
   if(ticks===3)oval(c,x+a*1.2,y+a*.3,1.1*mag,1.1*mag,0,INK,null);
  }else{
   const step=staffStep(s.midi);
   if(step<=-2)for(let down=-2;down>=step;down-=2){const v=.493-.043*down;poly(c,page,[[U-.027,v],[U+.027,v]],null,'#5a5260',.97*mag);}
   const headRx=4.6*mag,headRy=3.1*mag;
   oval(c,x,y,headRx,headRy,-.22,ticks>=4?PAPER:INK,INK,1.13*mag);
   poly(c,xy,[[x+headRx-.8,y],[x+headRx-.8,y-16.6*mag]],null,INK,1.08*mag);
   if(ticks===3)oval(c,x+headRx*1.75,y-.55,1.23*mag,1.23*mag,0,INK,null);
  }
  const [lx,ly]=page(U+.014,.773);
  text(c,s.kind==='rest'?'休止':s.pitch,lx,ly,10.3*mag,INK);
 }
}
export function drawSightSingingPhrase(c,p,study,view={}){
 atmos(c,p,study);showStaff(c,p,study);
 const skin=tones[study.id]??tones.guide,sel=idOf(view.selectedSlot);
 const {h,frame:f,rail:r,railX:x,slots}=p;
 const selected=t=>sel===t.id||sel===t.index;
 const end=study.durationMs,ticks=Math.round(end/study.tickMs),pulse=study.meter==='6/8'?3:2,first=slots[0]?.atMs??0,last=slots.at(-1)?.endMs??end;
 text(c,'时间尺 / 每格 '+study.tickMs+' 毫秒',r.x0,r.y-23,10.45,'#f4cead','left');
 poly(c,xy,[[r.x0,r.y],[r.x1,r.y]],null,'#c5b7b8',.9);
 for(let i=0;i<=ticks;i++){
  const X=x(i*study.tickMs),strong=i===0||i===ticks||i%pulse===0;
  poly(c,xy,[[X,r.y-2],[X,r.y+(strong?4:2)]],null,strong?'#d0bbb1':'#a79da5',.75);
 }
 if(first>0)text(c,'准备',(x(0)+x(first))/2,r.y+15,8.5,'#c8bdc6');
 if(last<end)text(c,'收尾',(x(last)+x(end))/2,r.y+15,8.5,'#c8bdc6');
 for(const s of slots){
  const left=x(s.atMs),right=x(s.endMs),width=right-left;
  if(s.kind==='rest'){
   c.save();c.setLineDash([3,2]);rect(c,left,r.y-8,Math.max(3,width),6,1,null,selected(s)?'#f5c79e':skin.accent);c.restore();
  }else rect(c,left,r.y-8,Math.max(3,width),6,1,selected(s)?PALE:skin.accent,null);
  text(c,s.kind==='rest'?'休':s.pitch,(left+right)/2,r.y+15,9,selected(s)?'#ffe6b5':'#e8dfe3');
 }
 for(const t of p.targets){
  const a=selected(t.slot);
  if(t.place==='world'){
   const [sx,sy]=t.slot.anchor;
   const vx=t.x-sx,vy=t.y-sy,len=Math.hypot(vx,vy);
   if(len>17)poly(c,xy,[[sx+vx*6/len,sy+vy*6/len],[t.x,t.y]],null,a?'#7e4d49':'#6b627695',a?1.13:.6);
   oval(c,t.x,t.y,9.1,9.1,0,a?'#6c4561':'#555062',a?'#fff2cc':'#efddc0');
   text(c,String(t.index+1),t.x,t.y,10,'#fff1db');
  }else{
   rect(c,t.left,t.top,t.w,t.h,5,a?'#edcda3':'#3a4355',a?'#ffe2bb':'#ad8c89');
   text(c,'谱位 '+(t.index+1),t.x,t.y-7,9.8,a?'#2b2634':'#fff0e6');
   text(c,t.slot.kind==='rest'?'休止':t.slot.pitch,t.x,t.y+8,10.5,a?'#2b2634':'#eadddf');
  }
 }
 text(c,study.id==='transfer'?'独立谱 / 不跟随播放':'引导谱 / 固定印刷位置',f.x+12,f.y+14,10.6,'#e9d8c7','left');
}
