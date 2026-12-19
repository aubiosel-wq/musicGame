// Original cutaway grand-piano view. Snapshot input is the model's actual
// committed key set, not a solved target and not the sound extension report.
const lerp=(a,b,t)=>a+(b-a)*t;
const clamp=(x,lo,hi)=>Math.max(lo,Math.min(x,hi));
const black=new Set([1,3,6,8,10]);
const coords=(x,y)=>[x,y];
function quad(q,u,v){return[lerp(lerp(q[0][0],q[1][0],u),lerp(q[3][0],q[2][0],u),v),lerp(lerp(q[0][1],q[1][1],u),lerp(q[3][1],q[2][1],u),v)];}
function box(x,y,w,h){return{x,y,w,h,left:x-w/2,right:x+w/2,top:y-h/2,bottom:y+h/2};}
const palettes={
 guide:{bg:'#252b3b',haze:'#5f5057',wall:'#3d3647',wood:'#4b3843',lid:'#262531',floor:'#463d4a',brass:'#e4bf83',string:'#c3a177'},
 transfer:{bg:'#21303a',haze:'#4f605f',wall:'#344658',wood:'#446165',lid:'#26343f',floor:'#3a494f',brass:'#e0c189',string:'#bea991'},
};
function buildKeys(notes){
 const values=notes.map(n=>n.midi),a=Math.min(...values),b=Math.max(...values);
 let min=a-1,max=b+1;
 if(black.has(min%12))min--;
 if(black.has(max%12))max++;
 const whites=[];for(let i=min;i<=max;i++)if(!black.has(i%12))whites.push(i);
 const keys=whites.map((m,i)=>({m,lo:i/whites.length,hi:(i+1)/whites.length,black:false}));
 for(let m=min+1;m<max;m++)if(black.has(m%12)){
  const below=keys.find(k=>!k.black&&k.m===m-1),u=below?.hi;
  if(u!==undefined)keys.push({m,lo:u-.31/whites.length,hi:u+.31/whites.length,black:true});
 }
 return keys;
}
export function projectSostenutoStudio(w,h,study,view={}){
 const tickCount=study.tickCount,raw=view.selectedTick??view.tick??0;
 const selectedTick=clamp(Number.isFinite(raw)?Math.round(raw):0,0,tickCount);
 const frame={x:9,y:9,w:Math.max(1,w-18),h:Math.max(120,h-234)};
 const fx=s=>frame.x+frame.w*s,fy=s=>frame.y+frame.h*s;
 const keyboard=[[fx(.145),fy(.57)],[fx(.866),fy(.50)],[fx(.942),fy(.726)],[fx(.073),fy(.814)]];
 const deck=[[fx(.218),fy(.20)],[fx(.766),fy(.12)],[fx(.866),fy(.50)],[fx(.145),fy(.57)]];
 const key=(u,v)=>quad(keyboard,u,v),wire=(u,v)=>quad(deck,u,v);
 const keys=buildKeys(study.notes);
 const amount=Math.min(w>=278?5:4,tickCount+1),gutter=4,edge=8;
 const first=clamp(selectedTick-Math.floor(amount/2),0,tickCount+1-amount),width=(w-2*edge-(amount-1)*gutter)/amount;
 const targets=width>=44?Array.from({length:amount},(_,j)=>({...box(edge+width/2+j*(width+gutter),h-28,width,44),kind:'tick',id:'tick-'+(first+j),value:first+j})):[];
 const rail={x0:51,x1:w-17,top:h-205,rowStart:h-177,rowH:Math.min(17,120/Math.max(1,study.notes.length))};
 const time=t=>rail.x0+(rail.x1-rail.x0)*clamp(t/tickCount,0,1);
 return {w,h,frame,fx,fy,keyboard,deck,key,wire,keys,rail,time,targets,selectedTick};
}
export function hitSostenutoStudio(p,x,y){
 return p.targets.find(a=>x>=a.left&&x<=a.right&&y>=a.top&&y<=a.bottom)??null;
}
function line(c,p,points,ink,width=.8){
 c.beginPath();for(const [i,[x,y]] of points.entries()){
  const a=p(x,y);if(i)c.lineTo(a[0],a[1]);else c.moveTo(a[0],a[1]);
 }
 c.strokeStyle=ink;c.lineWidth=width;c.stroke();
}
function poly(c,p,points,fill,edge,width=.85){
 c.beginPath();for(const [i,[x,y]] of points.entries()){
  const a=p(x,y);if(i)c.lineTo(a[0],a[1]);else c.moveTo(a[0],a[1]);
 }
 c.closePath();c.fillStyle=fill;c.fill();if(edge){c.strokeStyle=edge;c.lineWidth=width;c.stroke();}
}
function rr(c,x,y,w,h,r,fill,edge){
 c.beginPath();c.roundRect(x,y,w,h,r);if(fill){c.fillStyle=fill;c.fill();}if(edge){c.strokeStyle=edge;c.lineWidth=.84;c.stroke();}
}
function oval(c,x,y,rx,ry,fill,stroke){
 c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2);c.fillStyle=fill;c.fill();if(stroke){c.strokeStyle=stroke;c.lineWidth=.8;c.stroke();}
}
function tint(c,x,y,r,ink){
 const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,ink);g.addColorStop(1,ink.slice(0,7)+'00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);
}
function text(c,txt,x,y,font,ink='#f4e9dc',align='center',weight=680){
 c.font=weight+' '+font+'px system-ui,sans-serif';c.textAlign=align;c.textBaseline='middle';c.fillStyle=ink;c.fillText(txt,x,y);
}
function evidence(study,view){
 const d=view.draft??{},snap=view.snapshot;
 const capturedIds=d.pedal==='center'&&Number.isInteger(d.down)&&(!snap||snap.downTick===d.down)?new Set(snap?.capturedIds??view.capturedIds??[]):new Set();
 const played=view.play,ms=played?.elapsedMs??played?.ms;
 const actual=played?.plan?.id===study.id&&Number.isFinite(ms)&&ms>=0?played.plan.events.filter(e=>e.atMs<=ms&&ms<e.endMs):[];
 const plan=view.reviewedPlan;
 const reviewed=plan?.id===study.id&&Array.isArray(plan.events)?new Map(plan.events.map(n=>[n.id,n])):new Map();
 return {d,snap,capturedIds,actual,ms,playing:actual.length||Boolean(played?.plan),reviewed,played};
}
function theater(c,p,study,ev){
 const {w,h,frame:f,fx,fy,deck,keyboard,key,wire}=p,s=palettes[study.id]??palettes.guide;
 const g=c.createLinearGradient(0,0,w,h);g.addColorStop(0,'#30313a');g.addColorStop(.6,'#36343f');g.addColorStop(1,'#252b34');c.fillStyle=g;c.fillRect(0,0,w,h);
 c.save();c.beginPath();c.roundRect(f.x,f.y,f.w,f.h,7);c.clip();
 const interior=c.createLinearGradient(f.x,f.y,f.x+f.w,f.y+f.h);
 interior.addColorStop(0,s.bg);interior.addColorStop(1,s.haze);c.fillStyle=interior;c.fillRect(f.x,f.y,f.w,f.h);
 poly(c,coords,[[fx(0),fy(.0)],[fx(.28),fy(.12)],[fx(.282),fy(.72)],[fx(0),fy(.84)]],s.wall,'#a68a8a8a');
 for(let i=.023;i<.27;i+=.03)line(c,coords,[[fx(i),fy(i*.42)],[fx(i),fy(.84-i*.3)]],'#dfb2a446',.73);
 poly(c,coords,[[fx(.0),fy(.83)],[fx(.283),fy(.73)],[fx(.75),fy(.67)],[fx(1),fy(.82)],[fx(1),fy(1)],[fx(0),fy(1)]],s.floor,'#98778083');
 for(let i=-4;i<=4;i++)line(c,coords,[[fx(.52+i*.049),fy(.68)],[fx(.51+i*.145),fy(.998)]],'#d2aa9d3b',.67);
 for(const z of [.83,.89,.95])line(c,coords,[[fx(.02),fy(z)],[fx(.98),fy(z)]],'#dab09947',.74);
 tint(c,fx(.57),fy(.34),f.w*.34,study.id==='transfer'?'#b1d4bc48':'#e2af7f46');
 oval(c,fx(.55),fy(.874),f.w*.40,f.h*.051,'#232a388e');
 const foot='#614f56';
 poly(c,coords,[[fx(.143),fy(.74)],[fx(.209),fy(.718)],[fx(.186),fy(.927)],[fx(.161),fy(.936)]],foot,'#9d806f');
 poly(c,coords,[[fx(.837),fy(.70)],[fx(.900),fy(.696)],[fx(.924),fy(.887)],[fx(.895),fy(.913)]],foot,'#9d806f');
 const DECK=c.createLinearGradient(fx(.1),fy(.28),fx(.88),fy(.61));DECK.addColorStop(0,s.wood);DECK.addColorStop(.55,'#65504b');DECK.addColorStop(1,s.lid);
 poly(c,coords,deck,DECK,'#c19b87',1.2);
 poly(c,wire,[[.015,.12],[.982,.09],[.976,.94],[.016,.956]],'#4a4c59','#d7aa88',.77);
 for(let j=0;j<9;j++){
  const u=.035+j*.118;line(c,wire,[[u,.14],[u+.015,.945]],'#c6a38087',.55);
 }
 const pitches=new Map(p.keys.map(n=>[n.m,n]));
 const retained=new Set(study.notes.filter(n=>ev.capturedIds.has(n.id)).map(n=>n.midi));
 const realSound=new Set(ev.actual.map(n=>n.midi));
 const pressed=new Set(ev.actual.filter(n=>ev.ms<n.keyOffMs).map(n=>n.midi));
 for(const n of study.notes){
  const k=pitches.get(n.midi);if(!k)continue;const u=(k.lo+k.hi)/2;
  const selected=retained.has(n.midi),sound=realSound.has(n.midi),tone=selected?'#ffd08a':sound?'#b4f1dc':s.string;
  for(const off of [-.009,.008])line(c,wire,[[clamp(u+.045+off,.025,.98),.19],[u+off,.92]],tone,selected||sound?1.07:.72);
  const [cx,cy]=wire(u,.75);
  if(sound)tint(c,cx,cy,11,'#b5ebda92');
  if(selected)rr(c,cx-3.5,cy-2.5,7,5,1,'#ffd18b','#674a4c');
 }
 const base=keyboard.map(([x,y],i)=>[x,y+(i>=2?6:3)]);
 poly(c,coords,base,s.lid,'#bb9481',1.05);
 for(const k of p.keys){
  const end=k.black ? .58 : 1,hold=pressed.has(k.m),cap=retained.has(k.m),start=k.black?-.018:0;
  const fill=hold?(k.black?'#628482':'#b0d9c2'):cap?(k.black?'#b59364':'#f1d49a'):(k.black?'#383743':'#e5d8be');
  poly(c,key,[[k.lo,start],[k.hi,start],[k.hi,end],[k.lo,end]],fill,k.black?'#93848d':'#9a847f',k.black ? .68 : .67);
  if(k.black)line(c,key,[[k.lo,.49],[k.hi,.486]],'#b0a0a2',.49);
 }
 // Pedals are distinct physical positions. A lit lever follows actual scoped
 // transport only, never a guess about the answer or a selected form value.
 const play=ev.played?.plan,at=ev.ms/study.tickMs;
 const lever=play&&play.downTick!=null&&play.downTick<=at&&at<play.liftTick?play.pedal:null;
 const modes=[['left',.38,'左'],['center',.50,'中'],['right',.62,'右']];
 for(const [id,x,name] of modes){
  const cx=fx(x),cy=fy(.908),hot=lever===id,stroke=id==='center'?'#f1c087':'#bba08c';
  line(c,coords,[[cx,fy(.815)],[cx,cy-(hot?0:2)]],stroke,1.35);
  oval(c,cx,cy+(hot?1:0),5.7,2.8,hot?'#f7d39f':id==='center'?'#bb966e':'#968279',stroke);
  text(c,name,cx,fy(.964),9.2,id==='center'?'#ffe2b8':'#dfc9c4');
 }
 c.restore();rr(c,f.x,f.y,f.w,f.h,7,null,'#b99988');
 text(c,study.id==='guide'?'选择延音 / 琴台剖面':'复拍迁移 / 琴台剖面',f.x+11,f.y+15,10.7,'#f7e2c5','left');
 if(ev.d.pedal==='center'&&Number.isInteger(ev.d.down))text(c,'第 '+ev.d.down+' 格快照',f.x+f.w-9,f.y+15,10.0,'#f8d9a8','right');
}
export function drawSostenutoStudio(c,p,study,view={}){
 const {w,h,selectedTick,rail:r,time}=p,ev=evidence(study,view);
 theater(c,p,study,ev);
 const warm='#efd0a2',low='#dbb58c',high='#bbbacf',tail='#9fe0d7';
 text(c,'时间格 / '+study.meter,14,r.top-17,10.2,warm,'left');
 const capture=ev.d.pedal==='center'&&Number.isInteger(ev.d.down);if(capture)text(c,'金点：下踩时在按',w-15,r.top-17,9.4,warm,'right');
 const pulse=study.meter==='6/8'?3:2,endRow=r.rowStart+(study.notes.length-1)*r.rowH;
 for(let i=0;i<=study.tickCount;i++){
  const x=time(i),major=i%pulse===0;
  line(c,coords,[[x,r.top],[x,endRow+5]],major?'#c3aba482':'#97878c53',major ? .81 : .52);
  if(major||i===study.tickCount)text(c,String(i),x,r.top-5,8.5,'#e0d1cb',i===0?'left':i===study.tickCount?'right':'center');
 }
 line(c,coords,[[time(selectedTick),r.top],[time(selectedTick),endRow+7]],'#e4d9e2b9',.84);
 for(const [type,label,ink] of [['down','下','#f1bc91'],['lift','抬','#cbd6eb']]){
  const tick=ev.d[type];if(!Number.isInteger(tick))continue;
  const x=time(tick),off=type==='down'?-4:4;
  c.save();c.setLineDash([3,3]);line(c,coords,[[x,r.top],[x,endRow+6]],ink,.84);c.restore();
  text(c,label,clamp(x+off,r.x0,r.x1),r.top+9,8.1,ink);
 }
 for(const [i,n] of study.notes.entries()){
  const y=r.rowStart+i*r.rowH,end=ev.reviewed.get(n.id),head=time(n.startTick),off=time(n.keyOffTick);
  line(c,coords,[[r.x0,y],[r.x1,y]],'#b3a3ad68',.68);
  text(c,n.pitch,r.x0-9,y,9.0,n.role==='low'?warm:'#f2e4df','right');
  rr(c,head,y-3,Math.max(2,off-head),5.4,1.7,n.role==='low'?low:high,null);
  if(ev.capturedIds.has(n.id))oval(c,r.x0-2,y,1.9,1.9,'#ffd095',null);
  if(end&&end.soundEndTick>n.keyOffTick){
   const stop=time(end.soundEndTick);line(c,coords,[[off,y+4],[stop,y+4]],tail,2.1);
   line(c,coords,[[stop,y+1],[stop,y+6]],tail,.83);
  }
  if(end&&end.soundEndTick===n.keyOffTick)line(c,coords,[[off,y+1],[off,y+5]],'#b7e1d9',.80);
 }
 if(ev.played?.plan&&Number.isFinite(ev.ms)&&ev.ms>=0){
  const seconds=ev.ms/study.tickMs,t=view.reducedMotion?Math.floor(seconds):seconds;
  line(c,coords,[[time(t),r.top],[time(t),endRow+7]],'#fff2cd',1.23);
 }
 const legendY=h-58;
 text(c,'手按',r.x0,legendY,9.15,'#ead1b7','left');
 const scope={center:'中踏板',right:'右踏板',dry:'不用踏板'}[view.reviewedPlan?.pedal];
 text(c,ev.reviewed.size?'青色：'+(scope??'已查看方案')+'的发声截止':'完成当前试听或查看后显示止音',w-14,legendY,8.9,'#c9dedb','right');
 for(const t of p.targets){
  const a=t.value===selectedTick;
  rr(c,t.left,t.top,t.w,t.h,5,a?'#ecccaa':'#424a59',a?'#ffe0bd':'#ad8a81');
  text(c,'第 '+t.value+' 格',t.x,t.y,10.2,a?'#2e2733':'#fff1e2');
 }
}
