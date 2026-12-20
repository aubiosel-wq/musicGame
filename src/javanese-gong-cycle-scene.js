// Project a stylized listening court; no observed event is inferred from geometry.
const C={sky:'#233d36',dusk:'#192922',floor:'#30483b',stone:'#42644f',ledge:'#587a60',
  shadow:'#13221d',rim:'#c9a976',dim:'#7a947a',green:'#a9ebce',gold:'#f6cf8a',paper:'#f2eedb'};
const ST=Object.freeze([{id:'score',label:'读谱台'},{id:'observe',label:'呈现台'},{id:'check',label:'核对席'}]);
const TAU=2*Math.PI;
const hints={pulse:'拍钟',marker:'小结构提示',gong:'大锣提示'};
function path(ctx,points,closed=false){ctx.beginPath();ctx.moveTo(...points[0]);for(const p of points.slice(1))ctx.lineTo(...p);if(closed)ctx.closePath();}
function fill(ctx,color,points){path(ctx,points,true);ctx.fillStyle=color;ctx.fill();}
function line(ctx,color,width,points,dash=[]){ctx.setLineDash(dash);path(ctx,points);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();ctx.setLineDash([]);}
function text(ctx,value,x,y,color=C.paper,size=12,max=180){ctx.fillStyle=color;ctx.font='600 '+size+'px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(value,x,y,max);}
function disk(ctx,x,y,r,color,outline=null){ctx.beginPath();ctx.arc(x,y,r,0,TAU);ctx.fillStyle=color;ctx.fill();if(outline){ctx.strokeStyle=outline;ctx.lineWidth=1;ctx.stroke();}}
function ellipse(ctx,x,y,rx,ry,color,stroke=null,dash=[]){ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,TAU);if(color){ctx.fillStyle=color;ctx.fill();}if(stroke){ctx.setLineDash(dash);ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();ctx.setLineDash([]);}}
function pad(ctx,r,label,state){
  ctx.fillStyle=state==='active'?'#614d38':state==='preview'?'#435848':C.shadow;ctx.fillRect(r.x,r.y,r.w,r.h);
  ctx.lineWidth=state==='active'?2:1;ctx.strokeStyle=state==='locked'?C.ledge:state==='active'?C.gold:C.dim;
  ctx.strokeRect(r.x+.5,r.y+.5,r.w-1,r.h-1);
  text(ctx,label,r.x+r.w/2,r.y+(state==='active'||state==='preview'?16:22),state==='locked'?C.dim:C.paper,12,r.w-10);
  if(state==='active'||state==='preview')text(ctx,state==='active'?'所在位置':'仅预选',r.x+r.w/2,r.y+32,C.gold,9,r.w-10);
}
export function projectJavaneseGongCycle(w,h,study,view={}){
  if(!Number.isFinite(w)||!Number.isFinite(h)||w<238||h<425||!Number.isInteger(study?.beats)||study.beats<4)return null;
  const overhead=view.camera==='overhead',rx=Math.min(w*.405,h*.45),ry=Math.min(rx*(overhead?.68:.46),h*.22);
  const cx=w/2,cy=overhead?h*.49:h*.46,opened=!!view.opened;
  const p=(beat,inner=false,depth=0)=>{
    const a=(beat-1)/study.beats*TAU-Math.PI/2,scale=inner?.61:1;
    return [cx+rx*scale*Math.cos(a),cy+ry*scale*Math.sin(a)+depth];
  };
  const stations=ST.map((s,i)=>({kind:'station',value:s.id,label:s.label,x:10+i*(w-20)/3+3,y:48,
    w:(w-20)/3-6,h:44,active:s.id===view.station,selected:s.id===view.destination,allowed:view.allowedStations?.includes(s.id)}));
  const plan=view.station==='observe'&&view.plan?.caseId===study.id?view.plan:null;
  const time=Number.isFinite(view.clockMs)?view.clockMs:null, paused=!!(plan?.pause&&time!==null&&time>=plan.pause.startMs&&time<plan.pause.endMs);
  // During a source gap, hold the last visible source beat. Never count omitted beats from wall time.
  const audible=plan&&time!==null?plan.events.filter(e=>e.atMs<=time&&time<e.endMs):[];
  const passed=plan&&time!==null?plan.events.filter(e=>e.role==='pulse'&&e.atMs<=time):[];
  const tail=passed.at(-1)??null;
  const visualBeat=tail?(view.reducedMotion||paused?tail.beat:tail.beat+Math.max(0,Math.min(.88,(time-tail.atMs)/study.tickMs))):null;
  const partial=plan&&time!==null?plan.events.filter(e=>e.role!=='pulse'&&e.atMs<=time):[];
  const observed=time===null&&plan?plan.events.filter(e=>e.role!=='pulse'):partial;
  return {w,h,rx,ry,cx,cy,p,overhead,opened,stations,targets:stations.filter(s=>s.allowed),
    plan,time,paused,visualBeat,activeBeat:tail?.beat,observed,audible,station:view.station,draft:view.draft,
    result:view.result,focus:view.focus};
}
export function hitJavaneseGongCycle(projection,x,y){
  return projection?.targets.find(t=>Number.isFinite(x)&&Number.isFinite(y)&&x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h)??null;
}
function court(ctx,p){
  const {w,h,cx,cy,rx,ry}=p;
  const sky=ctx.createLinearGradient(0,0,0,h);sky.addColorStop(0,C.sky);sky.addColorStop(.48,C.dusk);sky.addColorStop(1,C.floor);
  ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
  fill(ctx,'#2a493e',[[0,26],[w*.29,5],[w*.7,5],[w,28],[w,110],[0,110]]);
  line(ctx,C.ledge,1,[[6,27],[w*.3,7],[w*.7,7],[w-6,28]]);
  text(ctx,'结构庭 · 双环观察',cx,26,C.gold,13,w-24);
  for(const s of p.stations)pad(ctx,s,s.label,s.active?'active':s.selected?'preview':s.allowed?'available':'locked');
  const far=cy+ry*.58, near=h+1;
  fill(ctx,'#294034',[[w*.13,far],[w*.87,far],[w,near],[0,near]]);
  for(let i=0;i<=8;i++){
    const a=i/8;line(ctx,'#56725b',.68,[[cx+(a-.5)*w*.67,far],[a*w,near]]);
  }
  for(let i=1;i<7;i++){const y=far+(i/7)**1.65*(near-far);line(ctx,'#496452',.75,[[0,y],[w,y]]);}
  ellipse(ctx,cx,cy+18,rx+12,ry+11,'#152821');
  ellipse(ctx,cx,cy+12,rx+6,ry+6,'#314d3e',C.ledge);
  ellipse(ctx,cx,cy,rx+5,ry+5,'#364f42',C.dim);
  ellipse(ctx,cx,cy,rx,ry,null,C.rim);
  ellipse(ctx,cx,cy,rx*.72,ry*.72,'#1d3329',C.ledge);
  ellipse(ctx,cx,cy,rx*.61,ry*.61,null,C.green,[3,4]);
}
export function drawJavaneseGongCycle(ctx,p,study){
  if(!ctx||!p)return;
  court(ctx,p);
  const {cx,cy,w,h,p:pt}=p;
  // All pre-observation outer ticks use the same size, including the terminal tick.
  for(let b=1;b<=study.beats;b++){
    const xy=pt(b);disk(ctx,...xy,study.beats===32?2.05:2.7,C.rim);
    const dot=pt(b,true);if(b%4===1)disk(ctx,...dot,1.5,'#789b83');
  }
  if(p.opened){
    const numberEvery=study.beats===32?8:4;
    for(let b=1;b<=study.beats;b+=numberEvery){const xy=pt(b);text(ctx,String(b),xy[0],xy[1]-11,C.paper,10,24);}
  }
  const checked=p.station==='check'&&p.result;
  if(p.station==='check'&&p.draft){
    for(const key of ['markerBeat','gongBeat']){
      const b=p.draft[key];if(Number.isInteger(b)&&b>=1&&b<=study.beats)disk(ctx,...pt(b),4,'#3c4131',C.gold);
    }
    const b=p.draft.pickupBeat;
    if(Number.isInteger(b)&&b>=1&&b<=study.beats)disk(ctx,...pt(b,true),5,'#1e3c32',C.green);
  }
  if(checked&&Number.isInteger(study.nextEntry?.localBeat)){
    const [x,y]=pt(study.nextEntry.localBeat,true);
    ellipse(ctx,x,y,8,6,null,C.green,[2,2]);
    text(ctx,'下一轮第 1 拍 · 推定，未播放',cx,h-132,C.green,11,w-24);
  }
  for(const e of p.observed){
    const [x,y]=pt(e.beat),fillColor=e.role==='gong'?C.gold:C.green;
    if(e.role==='gong'){
      line(ctx,fillColor,1,[[x,y-4],[x,y-13]]);
      ellipse(ctx,x,y-17,5.7,4.3,fillColor,C.shadow);
    }else fill(ctx,fillColor,[[x,y-8],[x+4,y-4],[x,y],[x-4,y-4]]);
  }
  if(p.visualBeat!==null){
    const dot=pt(Math.min(study.beats,p.visualBeat));
    if(!p.paused)disk(ctx,...dot,6,C.paper,C.shadow);
    else disk(ctx,...dot,5,C.shadow,C.green);
  }
  if(p.plan?.pause && Number.isFinite(p.activeBeat) && p.time>=p.plan.pause.endMs){
    disk(ctx,...pt(p.plan.pause.resumeBeat,true),5,C.green,C.shadow);
  }
  const active=[...new Set(p.audible.map(e=>hints[e.role]))].join('、');
  const title=p.paused?'来源间歇':p.station==='check'?'交班草稿':p.activeBeat?'原谱第 '+p.activeBeat+' 拍':p.plan?'所呈现的事件':'结构／接手';
  text(ctx,title,cx,cy-5,C.paper,13,w-45);
  text(ctx,p.paused?'不是对漏拍个数的推断':active||(!p.opened?'先打开工作谱':'同一份拍钟'),cx,cy+14,C.dim,10,w-42);
  text(ctx,'外环 · 结构提示',w*.31,h-80,C.gold,11,w*.45);
  text(ctx,'内环 · 接手声部',w*.69,h-80,C.green,11,w*.45);
  if(p.station==='observe'&&p.plan)
    text(ctx,(p.plan.version==='a'?'甲':'乙')+(p.plan.scope==='return'?' · 已选择回接片段':' · 已选择完整片段'),cx,h-48,C.paper,11,w-25);
  const focused=p.targets.find(s=>s.kind===p.focus?.kind&&s.value===p.focus?.value);
  if(focused){ctx.strokeStyle=C.green;ctx.lineWidth=2;ctx.strokeRect(focused.x+3,focused.y+3,focused.w-6,focused.h-6);}
}
