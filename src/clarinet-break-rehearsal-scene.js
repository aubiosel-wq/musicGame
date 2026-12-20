// Original miniature stage. Its two pitch terraces share one time axis.
// Only deliberately opened score data and the player's own preselection/draft
// enter this renderer; the grading rubric and targets never do.
const STATIONS=Object.freeze([
 {id:'score',label:'读谱架'},
 {id:'bench',label:'两音试听桥'},
 {id:'log',label:'练习单'},
]);
const PITCH=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const pitch=m=>PITCH[m%12]+(Math.floor(m/12)-1);
const roomNames={slur:'连奏',reattack:'重起',rest:'留空'};
const palette={
 bg:'#143034',well:'#0d2426',line:'#52716e',faint:'#385453',ink:'#edf6ed',soft:'#b7cfcd',
 gold:'#e9cf93',teal:'#a9dedf',step:'#f4e4aa',plate:'#244546',
 darkGold:'#765b39',darkTeal:'#376462',shadow:'#091c20'
};
const off={available:false,targets:[]};

export function projectClarinetBreakRehearsal(width,height,study,view={}){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<245||height<330||
  !Number.isInteger(study?.ticks)||study.ticks<3||!Array.isArray(study.windows)||
  study.windows.length!==3||!Array.isArray(study.cards))return off;
 const w=width,h=height,over=view.camera==='overhead';
 const allowed=Array.isArray(view.allowedStations)?view.allowedStations:[];
 const opened=study.cards.find(c=>c.id===view.openedCard)??null;
 const windowId=study.windows.some(v=>v.id===view.windowId)?view.windowId:null;
 const written=study.cards.flatMap(c=>c.notes.map(n=>n.writtenMidi));
 const heard=study.cards.flatMap(c=>c.notes.map(n=>n.concertMidi));
 const min=Math.min(...written,...heard)-1,max=Math.max(...written,...heard)+1;
 if(!Number.isFinite(min)||!Number.isFinite(max)||max<=min)return off;
 const dock=8,step=(w-dock*2)/3,tw=Math.min(104,step-10),x0=30,x1=w-26;
 const grid={x0,x1,n:study.ticks,range:max-min,min,max,depth:over?10:16,
  tracks:[{top:110,end:h*.49,field:'writtenMidi',label:'写音',ink:palette.gold,shade:palette.darkGold},
   {top:h*.51,end:h-87,field:'concertMidi',label:'实音',ink:palette.teal,shade:palette.darkTeal}]};
 const xAt=t=>x0+t/study.ticks*(x1-x0);
 const stationPlates=STATIONS.map((s,i)=>({
  ...s,selected:s.id===view.destination,current:s.id===view.station,legal:allowed.includes(s.id),
  rect:{x:dock+(i+.5)*step-tw/2,y:47,w:tw,h:44}
 }));
 const windowPlates=study.windows.map((s,i)=>({...s,label:'第 '+(i+1)+' 窗',
  selected:s.id===windowId,authored:view.draft?.caseId===study.id&&view.draft?.card===opened?.id&&view.draft?.window===s.id,
  rect:{x:dock+(i+.5)*step-tw/2,y:h-61,w:tw,h:44},a:xAt(s.fromTick),b:xAt(s.toTick)
 }));
 const windowActive=Boolean(opened&&view.station!=='score');
 const targets=[
  ...stationPlates.filter(s=>s.legal).map(s=>({kind:'station',value:s.id,...s.rect})),
  ...(windowActive?windowPlates.map(s=>({kind:'window',value:s.id,...s.rect})):[])
 ];
 return {available:true,targets,w,h,grid,opened,windowActive,windowId,stations:stationPlates,windows:windowPlates,over};
}

export function hitClarinetBreakRehearsal(projection,x,y){
 if(!projection?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 return projection.targets.find(q=>x>=q.x&&x<q.x+q.w&&y>=q.y&&y<q.y+q.h)??null;
}
function line(ctx,color,width,...points){
 ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();
}
function face(ctx,color,...points){
 ctx.beginPath();ctx.moveTo(...points[0]);for(let i=1;i<points.length;i++)ctx.lineTo(...points[i]);ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
function label(ctx,value,x,y,color=palette.ink,size=12,align='left'){
 ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.font='600 '+size+'px system-ui,sans-serif';ctx.fillText(value,x,y);
}
function plate(ctx,r,text,state){
 ctx.fillStyle=state.active?'#3b5143':state.legal?palette.plate:'#213437';ctx.fillRect(r.x,r.y,r.w,r.h);
 ctx.strokeStyle=state.active?palette.step:state.legal?palette.soft:palette.line;ctx.lineWidth=state.active?2:1;
 ctx.strokeRect(r.x+.5,r.y+.5,r.w-1,r.h-1);
 if(state.legal)line(ctx,state.active?palette.step:palette.line,1,[r.x+7,r.y+r.h-6],[r.x+r.w-7,r.y+r.h-6]);
 label(ctx,text,r.x+r.w/2,r.y+19,state.legal||state.active?palette.ink:palette.soft,12,'center');
 if(state.tag)label(ctx,state.tag,r.x+r.w/2,r.y+33,palette.step,9,'center');
}
function hall(ctx,p){
 const {w,h,grid:g}=p,sky=ctx.createLinearGradient(0,0,0,h);
 sky.addColorStop(0,palette.bg);sky.addColorStop(.72,palette.well);sky.addColorStop(1,'#173a3b');
 ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
 face(ctx,'#1b3a3b',[0,35],[w*.31,7],[w*.69,7],[w,35],[w,117],[0,117]);
 line(ctx,palette.line,1,[8,34],[w*.33,9],[w*.67,9],[w-8,34]);
 for(let i=1;i<7;i++){
  const x=i*w/7;
  line(ctx,palette.faint,1,[w/2+(x-w/2)*.54,9],[x,38]);
 }
 label(ctx,'单簧管 · 两音练习',w/2,27,palette.gold,12,'center');
 const back=h-87;
 face(ctx,'#193537',[g.x0+g.depth,back-15],[g.x1-g.depth,back-15],[w,h],[0,h]);
 for(let i=0;i<=g.n;i++){
  const x=g.x0+(g.x1-g.x0)*i/g.n;
  line(ctx,palette.faint,.8,[x,back-15],[w/2+(x-w/2)*1.27,h]);
 }
 for(const s of p.stations)
  plate(ctx,s.rect,s.label,{active:s.selected||s.current,legal:s.legal||s.current,tag:s.current?'到站':s.selected?'预选':''});
}
function tracks(ctx,p,view){
 const {grid:g,windows}=p,dx=g.depth,xAt=t=>g.x0+t/g.n*(g.x1-g.x0);
 const skyY=(r,m)=>r.end-6-((m-g.min)/g.range)*(r.end-r.top-18);
 for(const r of g.tracks){
  ctx.fillStyle=palette.well;ctx.fillRect(g.x0,r.top,g.x1-g.x0,r.end-r.top);
  face(ctx,r.shade,[g.x0,r.end],[g.x1,r.end],[g.x1+dx,r.end+8],[g.x0+dx,r.end+8]);
  face(ctx,palette.shadow,[g.x0+dx,r.end+8],[g.x1+dx,r.end+8],[g.x1+dx,r.end+11],[g.x0+dx,r.end+11]);
  for(let midi=g.min;midi<=g.max;midi++)if((midi-g.min)%2===0)line(ctx,palette.faint,.7,[g.x0,skyY(r,midi)],[g.x1,skyY(r,midi)]);
  for(let t=0;t<=g.n;t++){
   const x=xAt(t);line(ctx,(windows.some(win=>win.fromTick===t||win.toTick===t)?palette.line:palette.faint),.8,[x,r.top],[x,r.end+1]);
  }
  label(ctx,r.label,6,r.top+11,r.ink,11);
  if(!p.opened)continue;
  const ns=p.opened.notes;
  for(const window of windows){
   if(window.selected) {
    ctx.fillStyle='rgba(242,218,145,.10)';ctx.fillRect(window.a,r.top,window.b-window.a,r.end-r.top);
    line(ctx,palette.step,1,[window.a,r.top],[window.a,r.end]);line(ctx,palette.step,1,[window.b,r.top],[window.b,r.end]);
   }
   const pair=ns.filter(n=>n.atTick>=window.fromTick&&n.endTick<=window.toTick);
   const join=p.opened.joins.find(j=>j.windowId===window.id)?.connection;
   if(pair.length!==2)continue;
   const [a,b]=pair,lo=xAt(a.endTick),hi=xAt(b.atTick),ay=skyY(r,a[r.field]),by=skyY(r,b[r.field]);
   if(join==='rest'&&hi>lo){
    ctx.setLineDash([2,3]);line(ctx,palette.soft,1,[lo,ay],[hi,by]);ctx.setLineDash([]);
   }else if(join==='slur'){
    const ax=xAt((a.atTick+a.endTick)/2),bx=xAt((b.atTick+b.endTick)/2);
    ctx.beginPath();ctx.moveTo(ax,ay-5);ctx.quadraticCurveTo((ax+bx)/2,Math.min(ay,by)-16,bx,by-5);
    ctx.strokeStyle=r.ink;ctx.lineWidth=1.3;ctx.stroke();
   }else if(join==='reattack'){
    line(ctx,r.ink,1,[hi,by-7],[hi,by-12]);line(ctx,r.ink,1,[hi+3,by-7],[hi+3,by-12]);
   }
   if(window.selected&&r.field==='writtenMidi'&&roomNames[join])
    label(ctx,roomNames[join],(window.a+window.b)/2,r.top+6,r.ink,9,'center');
  }
  for(const n of ns){
   const from=xAt(n.atTick),to=xAt(n.endTick),y=skyY(r,n[r.field]);
   face(ctx,r.shade,[from,y+3],[to-1,y+3],[to+2,y+6],[from+3,y+6]);
   ctx.fillStyle=r.ink;ctx.fillRect(from,y-4,Math.max(1,to-from-1),7);
   ctx.fillStyle=palette.well;ctx.fillRect(from+2,y-2,1.4,2.8);
   const active=windows.find(win=>win.selected);
   if(active&&n.atTick>=active.fromTick&&n.endTick<=active.toTick)
    label(ctx,pitch(n[r.field]),(from+to)/2,y+11,r.ink,9,'center');
  }
 }
 if(p.opened&&Number.isFinite(view.clockTick)&&view.clockTick>=0&&view.clockTick<=g.n){
  const x=xAt(view.clockTick);
  for(const r of g.tracks)line(ctx,'#f7faf0',1,[x,r.top],[x,r.end]);
 }
 for(const win of windows){
  if(!p.opened)continue;
  const midpoint=(win.a+win.b)/2,c=win.rect.x+win.rect.w/2;
  line(ctx,win.selected?palette.step:palette.line,1,[midpoint,g.tracks[1].end+12],[c,win.rect.y-3]);
  plate(ctx,win.rect,win.label,{active:win.selected,legal:p.windowActive,tag:win.authored?'已写':win.selected?'预选':''});
 }
 if(!p.opened)label(ctx,'先到读谱架，打开一张谱卡',p.w/2,p.h-39,palette.soft,12,'center');
}

export function drawClarinetBreakRehearsal(canvas,study,view={}){
 if(!canvas?.getBoundingClientRect)return off;
 const rect=canvas.getBoundingClientRect();
 const p=projectClarinetBreakRehearsal(rect.width,rect.height,study,view);
 if(!p.available)return p;
 let ctx;try{ctx=canvas.getContext('2d');}catch{return off;}
 if(!ctx)return off;
 const raw=canvas.ownerDocument?.defaultView?.devicePixelRatio??globalThis.devicePixelRatio??1;
 const dpr=Number.isFinite(raw)?Math.min(2,Math.max(1,raw)):1;
 const width=Math.round(p.w*dpr),height=Math.round(p.h*dpr);
 if(canvas.width!==width)canvas.width=width;
 if(canvas.height!==height)canvas.height=height;
 ctx.setTransform(dpr,0,0,dpr,0,0);
 hall(ctx,p);tracks(ctx,p,view);
 return p;
}
