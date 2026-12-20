// Projection and hit geometry are shared with the Canvas device, not the grading model.
const colors={sky:'#263d50',floor:'#162a34',rail:'#87e6cf',bronze:'#efc694',soft:'#bad0d8',paper:'#f9f3e9',
  dim:'#637e89',dark:'#182e38',block:'#31505e',edge:'#507582',front:'#284451'};
const relationLabels={member:'已标 · 属于',foreign:'已标 · 不属于'};
const names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
const note=p=>names[p%12]+(Math.floor(p/12)-1);
const clip=(t,min,max)=>Math.max(min,Math.min(t,max));

export function projectBassPedalPoint(w,h,study,view={}){
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<170||h<385||study?.spans?.length!==3||
     !Number.isFinite(study.spanMs)||study.spanMs<=0)return null;
  const margin=12,gap=7;
  const actionWidth=(w-2*margin-gap)/2, cardWidth=(w-2*margin-2*gap)/3;
  const takes=['a','b'].map((value,i)=>({kind:'take',value,x:margin+i*(actionWidth+gap),y:50,w:actionWidth,h:47}));
  const stations=study.spans.map((_,i)=>({kind:'span',value:i,x:margin+i*(cardWidth+gap),y:114,w:cardWidth,h:51}));
  const top=view.camera==='top';
  const depth=top?8:Math.min(18,w*.049);
  const from=25,to=w-25, laneW=(to-from)/3;
  const deckY=h*(top?.51:.5),railY=h*(top?.728:.70);
  const plan=view.plan?.caseId===study.id?view.plan:null;
  const time=Number.isFinite(view.clockMs)?view.clockMs:null;
  const current=Math.floor((time-study.leadMs)/study.spanMs);
  const activeSpan=plan&&time!==null&&current>=0&&current<3?current:null;
  const rails=plan?plan.events.filter(e=>e.role==='pedal').map(e=>{
    const ms=time===null?e.endMs:Math.min(time,e.endMs);
    if(ms<e.atMs)return null;
    // Boundary caps are physical route details, not gaps added to the sound.
    return {id:e.id,x0:from+laneW*(e.atMs-study.leadMs)/study.spanMs,
      x1:from+laneW*(ms-study.leadMs)/study.spanMs,
      endReached:ms>=e.endMs,created:e.atMs,done:e.endMs,span:e.span};
  }).filter(Boolean):[];
  return {w,h,top,depth,from,to,laneW,deckY,railY,takes,stations,rails,plan,activeSpan,time,
    opened:!!view.opened,pending:view.pending??null,targets:view.opened&&view.editing?[...takes,...stations]:[],
    focused:view.focus??null,reducedMotion:!!view.reducedMotion};
}

export function hitBassPedalPoint(projection,x,y){
  if(!Number.isFinite(x)||!Number.isFinite(y))return null;
  return projection?.targets.find(t=>t.x<=x&&x<t.x+t.w&&t.y<=y&&y<t.y+t.h)??null;
}

function poly(ctx,xy,fill,stroke=null){
  ctx.beginPath();ctx.moveTo(...xy[0]);
  for(const point of xy.slice(1))ctx.lineTo(...point);
  ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function line(ctx,xy,color,width=1,pattern=[]){
  ctx.beginPath();ctx.setLineDash(pattern);ctx.moveTo(...xy[0]);
  for(const point of xy.slice(1))ctx.lineTo(...point);
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();ctx.setLineDash([]);
}
function text(ctx,label,x,y,color,size=12,max=200){
  ctx.fillStyle=color;ctx.font='650 '+size+'px system-ui,sans-serif';ctx.textBaseline='middle';ctx.textAlign='center';
  ctx.fillText(label,x,y,max);
}
function disk(ctx,x,y,r,fill,stroke){
  ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
  if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
}
function pad(ctx,p,rect,title,sub,active){
  const {x,y,w,h}=rect,focus=p.focused?.kind===rect.kind&&p.focused?.value===rect.value;
  const edge=active||focus?colors.bronze:colors.dim;
  ctx.fillStyle=active?'#5b4e3b':'#294755';ctx.fillRect(x,y,w,h);
  ctx.strokeStyle=edge;ctx.lineWidth=active||focus?2:1;
  ctx.strokeRect(x+.5,y+.5,w-1,h-1);
  text(ctx,title,x+w/2,y+(sub?16:h/2),active?colors.bronze:colors.paper,12,w-8);
  if(sub)text(ctx,sub,x+w/2,y+34,p.opened?colors.soft:colors.dim,9.75,w-8);
}
function floor(ctx,p){
  const {w,h,from,to,deckY,railY,depth,laneW}=p;
  const sky=ctx.createLinearGradient(0,0,0,h);
  sky.addColorStop(0,colors.sky);sky.addColorStop(.65,'#243f4c');sky.addColorStop(1,colors.floor);
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  poly(ctx,[[0,25],[w*.29,5],[w*.71,5],[w,25],[w,44],[0,44]],'#213744',colors.edge);
  text(ctx,'和声桥 · 固定低音路径',w/2,25,colors.bronze,13,w-24);
  poly(ctx,[[from-3,deckY+17],[to+3,deckY+17],[w,h],[0,h]],'#263f48',colors.edge);
  for(let i=0;i<=9;i++){
    line(ctx,[[from+i*(to-from)/9,deckY+17],[i*w/9,h]],'#33515b',.85);
  }
  for(let i=1;i<=5;i++){
    const y=deckY+17+(h-deckY-17)*(i/6)**1.3;
    line(ctx,[[from-3-(from-3)*i/6,y],[to+3+(w-to-3)*i/6,y]],'#345761',.85);
  }
  for(let i=0;i<=3;i++){
    const x=from+i*laneW;
    line(ctx,[[x,deckY-depth],[x,railY+27]],colors.dim,1,[3,4]);
  }
}
function decks(ctx,p,study){
  for(let i=0;i<3;i++){
    const {from,laneW,deckY,depth,top}=p;
    const x=from+i*laneW+3,r=x+laneW-6,active=p.activeSpan===i;
    const dx=top?depth*.35:depth*.78;
    poly(ctx,[[x,deckY],[r,deckY],[r,deckY+19],[x,deckY+19]],active?'#52675a':colors.front,colors.edge);
    poly(ctx,[[x,deckY],[r,deckY],[r+dx,deckY-depth],[x+dx,deckY-depth]],active?'#476f63':colors.block,active?colors.rail:colors.edge);
    poly(ctx,[[r,deckY],[r+dx,deckY-depth],[r+dx,deckY+12],[r,deckY+19]],'#213946',colors.edge);
    const notes=study.spans[i].pitches;
    if(p.opened){
      text(ctx,study.spans[i].chord,(x+r)/2,deckY+10,colors.paper,12,laneW-13);
      text(ctx,notes.map(note).join(' '),(x+r)/2,deckY-35,colors.soft,10.5,laneW-12);
    }else{
      text(ctx,'和声 '+(i+1),(x+r)/2,deckY+10,colors.soft,11,laneW-11);
    }
  }
}
function rail(ctx,p,study) {
  const {from,to,railY,rails,laneW,w}=p;
  line(ctx,[[from,railY+3],[to,railY+3]],'#172b33',8);
  line(ctx,[[from,railY],[to,railY]],colors.dim,1,[5,5]);
  for(let i=0;i<=3;i++){
    const x=from+i*laneW;
    line(ctx,[[x,railY-9],[x,railY+10]],colors.dim);
  }
  for(const r of rails){
    // Two caps touching the same time coordinate show separate note events.
    const x0=clip(r.x0,from,to),x1=clip(r.x1,from,to);
    if(x1>x0)line(ctx,[[x0,railY+2],[x1,railY+2]],'#396f60',9);
    if(x1>x0)line(ctx,[[x0,railY],[x1,railY]],colors.rail,5);
    disk(ctx,x0,railY,4.9,colors.bronze,colors.dark);
    if(r.endReached)line(ctx,[[x1,railY-5],[x1,railY+5]],colors.paper,2);
    if(p.time!==null&&!p.reducedMotion&&!r.endReached)disk(ctx,x1,railY,5,colors.rail,colors.dark);
  }
  const title=p.opened?'低音轨 · 固定音高 '+note(study.pedalPitch):'打开工作谱查看固定音高';
  text(ctx,title,w/2,railY+35,colors.bronze,12,w-24);
  text(ctx,p.plan?.source==='upper'?'仅上方和声；低音轨无事件':
    rails.length?'圆帽＝起音，端线＝收音（示意）':'候选经主动呈现后才显示低音事件',w/2,railY+57,colors.soft,10.5,w-24);
}

export function drawBassPedalPoint(ctx,p,study){
  if(!ctx||!p)return;
  floor(ctx,p);
  for(const choice of p.takes){
    const name=choice.value==='a'?'候选甲':'候选乙',picked=p.pending?.take===choice.value;
    pad(ctx,p,choice,name,p.opened?(picked?'预选低音轨':'选择低音轨'):'待开谱',picked);
  }
  for(const field of p.stations){
    const v=field.value,rel=p.pending?.relations?.[v];
    pad(ctx,p,field,p.opened?study.spans[v].label:'和声位 '+(v+1),p.opened?(relationLabels[rel]??'未标关系'):'待开谱',!!rel);
  }
  decks(ctx,p,study);
  rail(ctx,p,study);
}
