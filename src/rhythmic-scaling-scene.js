// One physical time axis shared by both tracks. Camera depth only offsets
// faces along z, not the front-edge timing coordinates or grading.
const P={paper:'#f9f0df',soft:'#d2dbd7',gold:'#f1ca93',aqua:'#9de0cb',ink:'#152628',grid:'#537374',beat:'#779592',bar:'#a9b7a0'};



// Do not invent coordinates for later edits whose preceding duration is unknown.
function sequence(segments,values){
  let step=0;
  const out=[];
  for(const [i,segment] of segments.entries()){
    const n=values[i];
    if(!Number.isSafeInteger(n)||n<1)break;
    out.push({index:i,kind:segment.kind,from:step,to:step+n});
    step+=n;
  }
  return out;
}
export function projectRhythmicScaling(w,h,study,view={}){
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<220||h<350||
    !Number.isFinite(study?.stepMs)||study.stepMs<=0||!Array.isArray(study.segments)||study.segments.length!==5||
    !Number.isSafeInteger(study.stepsPerBeat)||!Number.isSafeInteger(study.beatsPerBar)||
    study.stepsPerBeat<1||study.beatsPerBar<1)return null;
  const bar=study.stepsPerBeat*study.beatsPerBar;
  const values=view.pending?.caseId===study.id?view.pending.steps??[]:[];
  const reference=sequence(study.segments,study.segments.map(s=>s.steps));
  const draft=sequence(study.segments,values);
  const written=sequence(study.segments,view.draft?.caseId===study.id?view.draft.steps??[]:[]);
  const widest=Math.max(24,Math.ceil(study.segments.length*Math.max(...study.stepOptions)/bar)*bar);
  const end=view.overview?widest:Math.ceil(24/bar)*bar;
  const left=19,right=w-26,stepWidth=(right-left)/end;
  const gap=5,box=(w-2*10-gap*4)/5;
  const tiles=study.segments.map((s,index)=>({index,kind:s.kind,x:10+index*(box+gap),y:h-63,w:box,h:50}));
  const top=view.camera==='top',depth=top?5:Math.min(17,w*.062);
  const sourceY=h*.354,draftY=h*.575,clickY=h*.756;
  const plan=view.plan?.caseId===study.id?view.plan:null;
  const t=Number.isFinite(view.clockMs)?view.clockMs:null;
  const clickSteps=plan?.events.filter(e=>e.role==='click').map(e=>({
    x:(e.atMs-study.leadMs)/study.stepMs,
    strong:!!e.accent,
    playing:t!==null&&e.atMs<=t&&t<e.endMs,
  }))??[];
  const activeMs=Number.isFinite(view.cursorMs)?view.cursorMs:t;
  const clock=activeMs===null?null:(activeMs-study.leadMs)/study.stepMs;
  const active=view.opened&&view.editing&&box>=44;
  return {w,h,end,left,right,stepWidth,bar,sourceY,draftY,clickY,depth,top,reference,draft,written,tiles,values,clickSteps,clock,
    opened:!!view.opened,active,targets:active?tiles:[],focus:view.focus??null,source:view.source??null,tempoOnly:plan?.source==='tempo-only',changed:view.changed};
}
export function hitRhythmicScaling(p,x,y){
  if(!Number.isFinite(x)||!Number.isFinite(y))return null;
  return p?.targets.find(r=>r.x<=x&&x<r.x+r.w&&r.y<=y&&y<r.y+r.h)??null;
}
function poly(ctx,pts,fill,edge){
  ctx.beginPath();ctx.moveTo(...pts[0]);for(const q of pts.slice(1))ctx.lineTo(...q);ctx.closePath();ctx.fillStyle=fill;ctx.fill();
  if(edge){ctx.strokeStyle=edge;ctx.lineWidth=1;ctx.stroke();}
}
function line(ctx,pts,color,width=1,dash=[]){
  ctx.beginPath();ctx.setLineDash(dash);ctx.moveTo(...pts[0]);for(const q of pts.slice(1))ctx.lineTo(...q);
  ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();ctx.setLineDash([]);
}
function label(ctx,t,x,y,color=P.soft,size=12,align='center',max=800){
  ctx.fillStyle=color;ctx.font='675 '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(t,x,y,max);
}
function disk(ctx,x,y,r,color){ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=color;ctx.fill();}
function xAt(p,t){return p.left+p.stepWidth*t;}
function deck(ctx,p,y){
  const {left:l,right:r,depth:d}=p;
  poly(ctx,[[l-3,y-12],[r+3,y-12],[r+d*.6+3,y-12-d],[l+d*.6-3,y-12-d]],'#27494a','#60807b');
  poly(ctx,[[l-3,y-12],[r+3,y-12],[r+3,y+14],[l-3,y+14]],'#173333','#577778');
  poly(ctx,[[r+3,y-12],[r+d*.6+3,y-12-d],[r+d*.6+3,y+1],[r+3,y+14]],'#102d31','#496768');
  line(ctx,[[l,y+13],[r,y+13]],'#73948c');
}
function blocks(ctx,p,timeRows,y,style){
  const {depth:d}=p;
  for(const row of timeRows){
    if(row.from>=p.end)break;
    const x=xAt(p,row.from)+.65, r=xAt(p,Math.min(row.to,p.end))-.65;
    const rest=row.kind==='rest',dX=d*.6,now=p.clock!==null&&row.from<=p.clock&&p.clock<row.to;
    const active=now&&(style==='reference'?p.source==='reference':p.source==='draft'||p.source==='tempo-only');
    const palette=style==='reference'
      ?{front:active?'#d8aa6f':'#9b754e',top:active?'#ffdd9e':'#e0bd89',edge:'#f5d2a4'}
      :{front:active?'#63b9a5':'#4c8f84',top:active?'#9deed4':'#8bcab3',edge:'#ade4d4'};
    if(rest){
      ctx.setLineDash([3,2]);
      ctx.strokeStyle=active?P.paper:palette.edge;ctx.lineWidth=1;ctx.strokeRect(x,y-9,Math.max(1,r-x),18);
      ctx.setLineDash([]);
      if(r-x>18)label(ctx,String(row.index+1),(x+r)/2,y+1,palette.edge,10,'center',r-x-4);
    }else{
      poly(ctx,[[x,y-9],[r,y-9],[r,y+9],[x,y+9]],palette.front,palette.edge);
      poly(ctx,[[x,y-9],[r,y-9],[r+dX,y-9-d*.64],[x+dX,y-9-d*.64]],palette.top,palette.edge);
      if(r-x>12)label(ctx,String(row.index+1),(x+r)/2,y+.5,P.ink,10,'center',r-x-3);
    }
  }
}
function backdrop(ctx,p,study){
  const {w,h,left:l,right:r,sourceY:a,draftY:b,clickY:c}=p;
  const sky=ctx.createLinearGradient(0,0,w*.42,h);sky.addColorStop(0,'#314f4e');sky.addColorStop(.62,'#223f41');sky.addColorStop(1,'#1a3234');
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  poly(ctx,[[0,18],[w*.20,3],[w*.79,3],[w,18],[w,42],[0,42]],'#1c3839','#698783');
  label(ctx,'同一时间尺 · 两层音值轨',w/2,26,P.gold,13,'center',w-24);
  poly(ctx,[[l-5,a+9],[r+6,a+9],[w,b+42],[0,b+42]],'#294a4a','#577676');
  for(let i=0;i<=p.end;i++){
    const x=xAt(p,i),bar=i%p.bar===0,beat=i%study.stepsPerBeat===0;
    line(ctx,[[x,a+13],[x,c+9]],bar?P.bar:beat?P.beat:P.grid,bar?1.25:1,bar?[]:beat?[3,4]:[1,4]);
    if(beat)line(ctx,[[x,a-26],[x,a-20]],bar?P.gold:P.beat,bar?1.6:1);
    if(bar)label(ctx,String(i/p.bar+1),x,a-36,P.gold,10);
  }
  label(ctx,'小节',p.w/2,a-57,P.soft,10);
  label(ctx,'原谱层',l,a+34,P.gold,12,'left');
  label(ctx,p.changed?'待写改写层':'已写改写层',l,b+34,P.aqua,12,'left');
  label(ctx,p.tempoOnly?'对照拍线 · 只改拍速':'参照拍线 · 原速',l,c-11,p.tempoOnly?P.gold:P.aqua,10.5,'left');
  deck(ctx,p,a);deck(ctx,p,b);
  line(ctx,[[l,c+4],[r,c+4]],'#65938e',1);
  const custom=p.clickSteps.filter(e=>e.x>=0&&e.x<=p.end);
  for(let i=0;i<=p.end;i+=study.stepsPerBeat)disk(ctx,xAt(p,i),c+4,i%p.bar===0?3.2:2,P.beat);
  for(const e of custom)disk(ctx,xAt(p,e.x),c+4,e.playing?5:e.strong?3.7:2.5,p.tempoOnly?P.gold:P.aqua);
}
function tiles(ctx,p,study){
  for(const r of p.tiles){
    const {x,y,w,h}=r,focused=r.index===p.focus,has=Number.isSafeInteger(p.values[r.index]);
    ctx.fillStyle=focused?'#426663':has?'#355856':'#254247';
    ctx.fillRect(x,y,w,h);
    ctx.strokeStyle=focused?P.gold:has?P.aqua:P.beat;ctx.lineWidth=focused?2:1;ctx.strokeRect(x+.5,y+.5,w-1,h-1);
    const n=String(r.index+1),rest=study.segments[r.index].kind==='rest';
    label(ctx,n+' '+(rest?'休':'音'),x+w/2,y+15,rest?P.gold:P.paper,11,'center',w-4);
    label(ctx,!p.opened?'待开谱':has?p.values[r.index]+' 格':'未选',x+w/2,y+35,p.opened?P.aqua:P.soft,10,'center',w-4);
  }
}
export function drawRhythmicScaling(ctx,p,study){
  if(!ctx||!p)return;
  backdrop(ctx,p,study);
  if(p.opened){
    blocks(ctx,p,p.reference,p.sourceY,'reference');
    if(p.changed&&p.written.length){
      for(const row of p.written){
        if(row.from>=p.end)break;
        line(ctx,[[xAt(p,row.from),p.draftY+12],[xAt(p,Math.min(row.to,p.end)),p.draftY+12]],P.soft,2,[2,3]);
      }
    }
    blocks(ctx,p,p.changed?p.draft:p.written,p.draftY,'draft');
    if(p.clock!==null&&p.clock>=0&&p.clock<=p.end){
      const x=xAt(p,p.clock);
      line(ctx,[[x,p.sourceY-25],[x,p.clickY+11]],P.paper,1.5);
    }
    if((p.changed?p.draft:p.written).at(-1)?.to>p.end){
      label(ctx,'还有时值 → 使用全轨视窗',p.right,p.draftY+32,P.gold,10,'right',p.w*.62);
    }
  }else{
    label(ctx,'展开工作谱后查看原音符与休止',p.w/2,p.sourceY,P.paper,12,'center',p.w-34);
  }
  tiles(ctx,p,study);
}
