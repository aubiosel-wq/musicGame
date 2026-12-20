// Original cutaway desk. Written, authored and bass rails use a single x-time
// axis. The scene never evaluates a draft nor interpolates incomplete audio.
const ROOMS=[{id:'score',label:'原谱台'},{id:'divide',label:'分时台'},{id:'review',label:'回听席'}];
const EDGES=[{id:'start',label:'倚音起点'},{id:'resolve',label:'解决起点'},{id:'end',label:'整组终点'}];
const NAMES=['C','C♯','D','E♭','E','F','F♯','G','A♭','A','B♭','B'];
const P={night:'#211f2d',room:'#332a40',well:'#211e32',floor:'#352e42',rail:'#6f626e',sub:'#51485c',
 wine:'#a7798d',paper:'#e8c793',steel:'#b9dadb',water:'#a0d7ca',text:'#f6eee9',gray:'#cebed1',
 glow:'#fff0b0',shadow:'#19182b',tile:'#3e354d',edge:'#e4d8e8'};
const OFF={available:false,targets:[]};
const rect=(x,y,w,h)=>({x:x-w/2,y:y-h/2,w,h});
const pitch=m=>NAMES[((m%12)+12)%12]+(Math.floor(m/12)-1);

export function projectAppoggiaturaTimeAtelier(width,height,study,view={}){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<245||height<368||
    !Number.isInteger(study?.ticks)||study.ticks<1||!Number.isFinite(study.tickMs)||study.tickMs<=0)return OFF;
 const w=width,h=height,over=view.camera==='overhead',opened=Boolean(view.opened),divide=view.station==='divide'&&opened;
 const allowed=Array.isArray(view.allowedStations)?view.allowedStations:[];
 const spacing=(w-16)/3,sw=Math.min(114,spacing-10),x0=31,x1=w-18;
 const grid={x0,x1,count:study.ticks,depth:over?8:14,rows:[112,h*.437,h*.585]};
 const xAt=t=>x0+(x1-x0)*t/study.ticks;
 const stations=ROOMS.map((s,i)=>({...s,current:view.station===s.id,chosen:view.destination===s.id,
  legal:allowed.includes(s.id),hit:rect(8+(i+.5)*spacing,68,sw,44)}));
 const draft=view.draft?.caseId===study.id?view.draft:null;
 const max=study.ending?.start??study.ticks;
 const between=value=>Number.isInteger(value)&&value>=1&&value<=max;
 const selected=EDGES.some(b=>b.id===view.boundary)?view.boundary:null;
 const pending=divide&&selected&&between(view.pendingTick)?view.pendingTick:null;
 const boundaries=EDGES.map((b,i)=>({...b,chosen:b.id===selected,at:between(draft?.[b.id])?draft[b.id]:null,
  hit:rect(8+(i+.5)*spacing,h-39,sw,44)}));
 const nudges=[{id:'prev',label:'前一格',hit:rect(w*.19,h-94,Math.min(80,w*.25),44)},
  {id:'next',label:'后一格',hit:rect(w*.81,h-94,Math.min(80,w*.25),44)}];
 const events=opened&&view.plan?.caseId===study.id&&Array.isArray(view.plan.events)?
  view.plan.events.filter(n=>n.voice==='melody'&&Number.isFinite(n.atMs)&&Number.isFinite(n.endMs)&&
   n.endMs>n.atMs&&Number.isInteger(n.midi)).map((n,i)=>({
    midi:n.midi,start:(n.atMs-80)/study.tickMs,end:(n.endMs-80)/study.tickMs,ordinal:i
   })).filter(n=>n.start>=0&&n.end<=study.ticks):[];
 const targets=[
  ...stations.filter(s=>s.legal).map(s=>({kind:'station',value:s.id,...s.hit})),
  ...(divide?boundaries.map(b=>({kind:'boundary',value:b.id,...b.hit})):[]),
  ...(divide&&selected?nudges.map(n=>({kind:'step',value:n.id,...n.hit})):[])
 ];
 return {available:true,targets,w,h,grid,stations,boundaries,nudges,pending,opened,divide,over,events,
  draft,focus:view.focus??null,selected,xAt};
}

export function hitAppoggiaturaTimeAtelier(p,x,y){
 if(!p?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 return p.targets.find(r=>x>=r.x&&x<r.x+r.w&&y>=r.y&&y<r.y+r.h)??null;
}
function edge(ctx,color,width,pts,dash=[]){
 ctx.setLineDash(dash);ctx.beginPath();ctx.moveTo(...pts[0]);for(const a of pts.slice(1))ctx.lineTo(...a);
 ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();if(dash.length)ctx.setLineDash([]);
}
function polygon(ctx,color,pts){
 ctx.beginPath();ctx.moveTo(...pts[0]);for(const a of pts.slice(1))ctx.lineTo(...a);
 ctx.closePath();ctx.fillStyle=color;ctx.fill();
}
function caption(ctx,value,x,y,color=P.text,size=12,align='left'){
 ctx.fillStyle=color;ctx.font='600 '+size+'px system-ui,sans-serif';ctx.textAlign=align;ctx.textBaseline='middle';ctx.fillText(value,x,y);
}
function plate(ctx,r,text,tag,active=false,enabled=true){
 ctx.fillStyle=active?'#544458':enabled?P.tile:P.shadow;ctx.fillRect(r.x,r.y,r.w,r.h);
 ctx.strokeStyle=active?P.glow:enabled?P.edge:P.sub;ctx.lineWidth=active?1.8:1;ctx.strokeRect(r.x+.5,r.y+.5,r.w-1,r.h-1);
 const x=r.x+r.w/2;caption(ctx,text,x,r.y+(tag?15:r.h/2),enabled?P.text:P.gray,12,'center');
 if(tag)caption(ctx,tag,x,r.y+32,active?P.glow:P.gray,9,'center');
}
function room(ctx,p){
 const {w,h,grid:g}=p,grad=ctx.createLinearGradient(0,0,0,h);
 grad.addColorStop(0,P.room);grad.addColorStop(.59,P.night);grad.addColorStop(1,P.floor);
 ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
 polygon(ctx,'#45364c',[[0,33],[w*.33,7],[w*.67,7],[w,33],[w,99],[0,99]]);
 edge(ctx,P.rail,1,[[10,33],[w*.333,9],[w*.667,9],[w-10,33]]);
 for(let i=1;i<7;i++)edge(ctx,P.sub,.8,[[w*.5+(i*w/7-w*.5)*.53,9],[i*w/7,34]]);
 caption(ctx,'倚音 · 分时工作台',w/2,26,P.glow,12,'center');
 const end=g.rows[2]+22;
 polygon(ctx,P.floor,[[g.x0+g.depth,end],[g.x1+g.depth,end],[w,h],[0,h]]);
 for(let i=0;i<10;i++){
  const x=g.x0+(g.x1-g.x0)*i/9;edge(ctx,P.sub,.8,[[x,end],[w*.5+(x-w*.5)*1.15,h]]);
 }
 for(const s of p.stations)
  plate(ctx,s.hit,s.label,s.current?'到站':s.chosen?'预选':'',s.current||s.chosen,s.legal||s.current);
}
function block(ctx,p,n,y,tone,face,description=''){
 const {grid:g}=p,from=p.xAt(n.start),to=p.xAt(n.end);
 if(!(to>from))return;
 const top=y+4,bottom=y+17,right=to-.7;
 polygon(ctx,face,[[from,bottom],[right,bottom],[right+g.depth*.55,bottom+5],[from+g.depth*.55,bottom+5]]);
 ctx.fillStyle=tone;ctx.fillRect(from,top,Math.max(.7,right-from),bottom-top);
 // A vertical pale edge marks a true onset, even for two successive equal pitches.
 edge(ctx,P.text,1.3,[[from,top-1],[from,bottom]]);
 if(right-from>18&&Number.isInteger(n.midi))
  caption(ctx,pitch(n.midi),(from+right)/2,top+6,P.shadow,9,'center');
 if(description&&right-from>30)caption(ctx,description,(from+right)/2,top-8,tone,10,'center');
}
function stage(ctx,p,study,view){
 const {grid:g,w,h}=p,[score,real,bass]=g.rows;
 for(const [i,y] of g.rows.entries()){
  ctx.fillStyle=P.well;ctx.fillRect(g.x0,y,g.x1-g.x0,20);
  polygon(ctx,P.rail,[[g.x0,y+19],[g.x1,y+19],[g.x1+g.depth,y+27],[g.x0+g.depth,y+27]]);
  caption(ctx,['原谱','已写','低音'][i],g.x0-5,y+9,[P.paper,P.steel,P.water][i],10,'right');
 }
 if(!p.opened){caption(ctx,'先打开原谱时间',w/2,real+8,P.gray,12,'center');return;}
 const bars=new Set(study.barStarts),beats=new Set(study.beatStarts);
 const scale=g.count>18?4:Math.max(2,Math.ceil(g.count/8));
 for(let t=0;t<=g.count;t++){
  const x=p.xAt(t),strong=bars.has(t),beat=beats.has(t);
  edge(ctx,strong?P.edge:beat?P.rail:P.sub,strong?1.25:.7,[[x,score-6],[x,bass+22]],strong?[]:beat?[3,3]:[1,4]);
  if(t%scale===0||t===g.count)caption(ctx,String(t),x,bass+32,P.gray,8.5,'center');
 }
 const {owner}=study;
 block(ctx,p,study.prior,score,P.paper,'#876953','前音');
 block(ctx,p,owner,score,P.paper,'#876953','主音时格');
 block(ctx,p,study.ending,score,P.paper,'#876953','后续音');
 caption(ctx,'倚 '+pitch(owner.graceMidi),p.xAt(owner.start)+2,score-13,P.paper,9,'left');
 for(const n of study.bass)block(ctx,p,n,bass,P.water,'#577a6f');
 if(p.events.length)for(const n of p.events)block(ctx,p,n,real,P.steel,'#65828a');
 else caption(ctx,'未有完整可呈现的草稿时值',w/2,real+9,P.gray,11,'center');
 const markers=p.boundaries.filter(b=>b.at!==null);
 for(const b of markers){
  const x=p.xAt(b.at);edge(ctx,P.steel,1.4,[[x,real+21],[x,real+28]]);
 }
 if(p.pending!==null){
  const x=p.xAt(p.pending);
  edge(ctx,P.glow,1.45,[[x,real-8],[x,bass+24]], [4,3]);
  polygon(ctx,P.glow,[[x-3,real-8],[x+3,real-8],[x,real-2]]);
 }
 if(Number.isFinite(view.clockTick)&&view.clockTick>=0&&view.clockTick<=g.count){
  const x=p.xAt(view.clockTick);
  edge(ctx,'#ffefdb',1.1,[[x,score],[x,bass+25]]);
 }
}
function controls(ctx,p){
 if(!p.opened)return;
 if(p.divide&&p.selected){
  for(const n of p.nudges)plate(ctx,n.hit,n.label,'',false,true);
  caption(ctx,p.pending===null?'尚未选刻度':'预选第 '+p.pending+' 格',p.w/2,p.h-94,P.glow,11,'center');
 }
 for(const b of p.boundaries)
  plate(ctx,b.hit,b.label,b.at===null?'未写':'第 '+b.at+' 格',p.divide&&b.chosen,p.divide);
 if(!p.divide)
  caption(ctx,'改界线请到分时台',p.w/2,p.h-88,P.gray,11,'center');
}

export function drawAppoggiaturaTimeAtelier(canvas,study,view={}){
 if(!canvas?.getBoundingClientRect)return OFF;
 const box=canvas.getBoundingClientRect(),p=projectAppoggiaturaTimeAtelier(box.width,box.height,study,view);
 if(!p.available)return p;
 let ctx;try{ctx=canvas.getContext('2d');}catch{return OFF;}
 if(!ctx)return OFF;
 const raw=canvas.ownerDocument?.defaultView?.devicePixelRatio??globalThis.devicePixelRatio??1;
 const d=Number.isFinite(raw)?Math.min(2,Math.max(1,raw)):1;
 const width=Math.round(p.w*d),height=Math.round(p.h*d);
 if(canvas.width!==width)canvas.width=width;if(canvas.height!==height)canvas.height=height;
 ctx.setTransform(d,0,0,d,0,0);
 room(ctx,p);stage(ctx,p,study,view);controls(ctx,p);
 const focus=p.targets.find(x=>x.kind===p.focus?.kind&&x.value===p.focus?.value);
 if(focus){ctx.strokeStyle='#b8eceb';ctx.lineWidth=2;ctx.strokeRect(focus.x+3,focus.y+3,focus.w-6,focus.h-6);}
 return p;
}
