// Original three-chamber archive. The actor follows the controller's signed
// transit; coverage clips literal source time, never an inferred historical event.
const ST=[{id:'source',label:'档案收件柜'},{id:'media',label:'截段核验架'},{id:'review',label:'封套签发席'}];
const P={wall:'#44485f',sky:'#2c3143',well:'#202534',side:'#333950',floor:'#3e4356',shadow:'#1a202d',
  rail:'#798296',ink:'#f9efe6',paper:'#e2c194',muted:'#b5c6d0',teal:'#a8d9d6',water:'#679c9e',
  gold:'#f0d8a1',plate:'#394558',cut:'#586176',pale:'#ebdbb7'};
const OFF={available:false,targets:[]};
const rect=(x,y,w,h)=>({x:x-w/2,y:y-h/2,w,h});
const clamp=(a,lo,hi)=>Math.min(hi,Math.max(lo,a));
function cards(list,w,y,max=100){
 const n=list.length,step=(w-16)/Math.max(1,n),tw=Math.min(max,step-6);
 return list.map((v,i)=>({...v,hit:rect(8+(i+.5)*step,y,tw,44)}));
}
function transit(nodes,station,m){
 const actual=nodes.find(a=>a.id===station)??nodes[0];
 const a=nodes.find(n=>n.id===m?.from),b=nodes.find(n=>n.id===m?.to);
 if(!a||!b||Math.abs(a.index-b.index)!==1||!Number.isFinite(m.progress))return {x:actual.x,y:actual.y};
 const t=clamp(m.progress,0,1), bend=(a.y+b.y)/2+25;
 return {x:(1-t)*a.x+t*b.x,y:(1-t)*(1-t)*a.y+2*(1-t)*t*bend+t*t*b.y};
}
export function projectArchiveRevisionDispatch(w,h,study,view={}){
 if(!Number.isFinite(w)||!Number.isFinite(h)||w<245||h<388||!Array.isArray(study?.records)||
   !Array.isArray(study.windows)||!Array.isArray(study.sources))return OFF;
 const r=view.run?.caseId&&view.run.caseId!==study.id?null:view.run;
 const version=r?.version===2?2:1;
 const station=ST.some(s=>s.id===view.station)?view.station:'source',walk=view.motion;
 const allowed=Array.isArray(view.allowedStations)?view.allowedStations:[];
 const over=view.camera==='overhead',nodeY=126;
 const nodes=cards(ST,w,68,111).map((n,i)=>({...n,index:i,x:n.hit.x+n.hit.w/2,y:nodeY+(over?0:i===1?7:0),
   active:n.id===station,legal:allowed.includes(n.id),selected:n.id===view.destination}));
 const sources=station==='source'?cards(study.sources,w,h-47).map(s=>({...s,selected:s.id===view.sourceId,open:s.id===view.openedSource})):[];
 const media=study.records.filter(x=>x.version<=version);
 const visible=station==='media'?media:[];
 const placements=visible.length<=4?[cards(visible,w,h-47,100)]:[cards(visible.slice(0,4),w,h-101,87),cards(visible.slice(4),w,h-47,87)];
 const records=placements.flat().map((n,i)=>({...n,i:i+1,selected:n.id===view.recordId,open:n.id===view.openedRecord}));
 const windows=station==='review'?cards(study.windows,w,h-47,100).map((a,i)=>({...a,i:i+1,selected:a.id===view.windowId,written:a.id===r?.draft?.witness})):[];
 const rec=records.find(n=>n.id===view.recordId&&n.open)??null;
 const raw=view.visiblePlan;
 const live=rec&&raw?.record?.id===rec.id&&raw.record.fromMs===rec.fromMs&&raw.record.toMs===rec.toMs&&
   raw.sourcePlan?.caseId===study.id&&Array.isArray(raw.sourcePlan.events)?raw.sourcePlan:null;
 const nominal=Math.max(1,...study.records.map(x=>x.toMs),...study.windows.map(x=>x.endMs));
 const targets=walk?[]:[
   ...nodes.filter(s=>s.legal).map(s=>({kind:'station',value:s.id,...s.hit})),
   ...sources.map(s=>({kind:'source',value:s.id,...s.hit})),
   ...records.map(s=>({kind:'record',value:s.id,...s.hit})),
   ...windows.map(s=>({kind:'window',value:s.id,...s.hit}))
 ];
 return {available:true,w,h,version,station,over,nodes,person:transit(nodes,station,walk),
   sources,records,windows,rec,live,nominal,targets,draft:r?.draft??null,
   initial:r?.initial?.draft??null,revision:r?.revision?.draft??null,focus:view.focus??null};
}
export function hitArchiveRevisionDispatch(p,x,y){
 if(!p?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 return p.targets.find(q=>x>=q.x&&x<q.x+q.w&&y>=q.y&&y<q.y+q.h)??null;
}
function path(ctx,pts){ctx.beginPath();ctx.moveTo(...pts[0]);for(const q of pts.slice(1))ctx.lineTo(...q);}
function line(ctx,c,width,pts,dash=[]){
 ctx.setLineDash(dash);path(ctx,pts);ctx.strokeStyle=c;ctx.lineWidth=width;ctx.stroke();if(dash.length)ctx.setLineDash([]);
}
function polygon(ctx,c,pts){path(ctx,pts);ctx.closePath();ctx.fillStyle=c;ctx.fill();}
function label(ctx,v,x,y,c=P.ink,size=12,align='center',max){
 ctx.fillStyle=c;ctx.textAlign=align;ctx.textBaseline='middle';ctx.font='600 '+size+'px system-ui,sans-serif';
 if(Number.isFinite(max))ctx.fillText(v,x,y,max);else ctx.fillText(v,x,y);
}
function circle(ctx,x,y,a,b,fill,stroke){
 ctx.beginPath();ctx.ellipse(x,y,a,b,0,0,Math.PI*2);
 if(fill){ctx.fillStyle=fill;ctx.fill();}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.4;ctx.stroke();}
}
function plate(ctx,r,v,tag='',hot=false,legal=true){
 ctx.fillStyle=hot?'#5a5045':legal?P.plate:P.well;ctx.fillRect(r.x,r.y,r.w,r.h);
 ctx.strokeStyle=hot?P.gold:legal?P.muted:P.rail;ctx.lineWidth=hot?1.75:1;ctx.strokeRect(r.x+.5,r.y+.5,r.w-1,r.h-1);
 const x=r.x+r.w/2;
 label(ctx,v,x,r.y+(tag?15:22),legal?P.ink:P.muted,12,'center',r.w-9);
 if(tag)label(ctx,tag,x,r.y+32,hot?P.gold:P.muted,9,'center',r.w-8);
}
function hall(ctx,p){
 const {w,h,nodes}=p,g=ctx.createLinearGradient(0,0,0,h);
 g.addColorStop(0,P.sky);g.addColorStop(.63,P.well);g.addColorStop(1,P.floor);
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 polygon(ctx,P.wall,[[0,37],[w*.32,7],[w*.68,7],[w,37],[w,105],[0,105]]);
 line(ctx,P.rail,1,[[8,37],[w*.32,8],[w*.68,8],[w-8,37]]);
 for(let i=1;i<7;i++)line(ctx,'#95a1aa69',.8,[[w*.5+(i*w/7-w*.5)*.44,9],[i*w/7,37]]);
 label(ctx,'档案交班 · 第 '+p.version+' 批',w/2,27,P.gold,12);
 polygon(ctx,P.floor,[[w*.13,106],[w*.87,106],[w,151],[0,151]]);
 for(const n of nodes){
  const x=n.x;
  polygon(ctx,P.shadow,[[x-15,n.y-13],[x+12,n.y-13],[x+22,n.y+9],[x-5,n.y+9]]);
  line(ctx,n.active?P.teal:P.rail,1.1,[[x-14,n.y+1],[x+16,n.y+1]]);
  plate(ctx,n.hit,n.label,n.active?'在此':n.selected?'预选':'',n.active||n.selected,n.legal||n.active);
 }
 for(let i=1;i<nodes.length;i++){
  const a=nodes[i-1],b=nodes[i],bend=(a.y+b.y)/2+25;
  ctx.setLineDash([4,3]);ctx.beginPath();ctx.moveTo(a.x,a.y);
  ctx.quadraticCurveTo((a.x+b.x)/2,bend,b.x,b.y);ctx.lineWidth=1.4;ctx.strokeStyle=P.muted;ctx.stroke();ctx.setLineDash([]);
 }
 const actor=p.person;
 circle(ctx,actor.x,actor.y+3.5,7,3,P.shadow);
 circle(ctx,actor.x,actor.y-2,5,7,P.teal,P.ink);
}
function sheet(ctx,p,x,y,w,h,dark=false){
 const dp=p.over?8:14;
 polygon(ctx,P.shadow,[[x,y],[x+w,y],[x+w+dp,y+h+6],[x+dp,y+h+6]]);
 polygon(ctx,dark?'#526071':'#a2835f',[[x,y+h],[x+w,y+h],[x+w+dp,y+h+6],[x+dp,y+h+6]]);
 ctx.fillStyle=dark?P.side:P.paper;ctx.fillRect(x,y,w,h);
}
function intake(ctx,p){
 const {w,h}=p,top=165,bottom=h-110;
 sheet(ctx,p,18,top,w-41,bottom-top);
 const source=p.sources.find(q=>q.open);
 label(ctx,source?source.label:'先读所选来源',w/2,top+25,P.shadow,13,'center',w-64);
 if(source){
  const part=source.anchor?'锚点 '+String(source.anchor):'仅见其登记说明';
  label(ctx,part,w/2,top+51,P.shadow,11,'center',w-66);
  line(ctx,'#ae946f',1,[[34,top+66],[w-36,top+66]]);
 }
 for(const s of p.sources)plate(ctx,s.hit,s.label,s.open?'已读':s.selected?'预选':'',s.selected);
}
function stripe(ctx,x0,x1,y0,y1){
 if(x1<=x0)return;
 ctx.fillStyle=P.cut;ctx.fillRect(x0,y0,x1-x0,y1-y0);
 for(let d=x0-((y1-y0)*.65);d<x1;d+=7){
  const a=Math.max(x0,d),b=Math.min(x1,d+(y1-y0)*.65);
  if(b>a)line(ctx,'#abbaaf',.65,[[a,y1-(a-d)/.65],[b,y1-(b-d)/.65]]);
 }
}
function bench(ctx,p,study,view){
 const {w,h}=p,x0=22,x1=w-25,top=165,bottom=h-140,y0=top+46,y1=bottom-15;
 sheet(ctx,p,x0,top,x1-x0,bottom-top,true);
 const unit=ms=>x0+clamp(ms/p.nominal,0,1)*(x1-x0);
 const rec=p.rec;
 label(ctx,rec?rec.label:'先打开当前副本登记',w/2,top+14,P.ink,12,'center',w-49);
 if(rec){
  label(ctx,'范围 ['+rec.fromMs+', '+rec.toMs+') ms',w/2,top+32,P.gold,10,'center',w-48);
  const left=unit(rec.fromMs),right=unit(rec.toMs);
  stripe(ctx,x0,left,y0,y1);stripe(ctx,right,x1,y0,y1);
  ctx.fillStyle=P.well;ctx.fillRect(left,y0,right-left,y1-y0);
  for(const marker of study.windows){
   const a=unit(marker.startMs),b=unit(marker.endMs);
   if(b>a)line(ctx,P.rail,.7,[[a,y1+1],[b,y1+1]]);
  }
  if(p.live){
   const events=p.live.events.filter(e=>Number.isFinite(e.atMs)&&Number.isFinite(e.endMs)&&Number.isInteger(e.midi)&&
    e.atMs<rec.toMs&&e.endMs>rec.fromMs);
   const lo=Math.min(...events.map(e=>e.midi)),hi=Math.max(...events.map(e=>e.midi));
   ctx.save();ctx.beginPath();ctx.rect(left,y0,right-left,y1-y0);ctx.clip();
   for(const e of events){
    const a=unit(Math.max(rec.fromMs,e.atMs)),b=unit(Math.min(rec.toMs,e.endMs));
    const y=y0+4+(hi-e.midi)*(y1-y0-13)/Math.max(1,hi-lo);
    ctx.fillStyle=P.teal;ctx.fillRect(a,y,b-a,7);
    if(e.atMs>=rec.fromMs)line(ctx,P.ink,1.15,[[a,y-1],[a,y+8]]);
    const d=e.gainDrop;
    if(d&&d.toMs<rec.toMs&&e.gain>d.gain){
     const u=unit(Math.max(rec.fromMs,d.toMs)),v=unit(Math.min(rec.toMs,e.endMs));
     if(v>u){ctx.fillStyle=P.water;ctx.fillRect(u,y,v-u,7);}
    }
   }
   ctx.restore();
   if(events.length===0)label(ctx,'当前覆盖内未见事件',w/2,y0+12,P.ink,10,'center',w-53);
   if(Number.isFinite(view.clockMs)&&view.clockMs>=rec.fromMs&&view.clockMs<=rec.toMs){
    const x=unit(view.clockMs);line(ctx,P.ink,1.2,[[x,y0],[x,y1]]);
   }
  }else label(ctx,'登记范围可见；还没有观察事件',w/2,y0+11,P.ink,10,'center',w-54);
  label(ctx,'0',x0+2,bottom-6,P.muted,8,'left');
  label(ctx,p.nominal+' ms',x1-3,bottom-6,P.muted,8,'right');
 }else label(ctx,'先读，再明确呈现或观察',w/2,y0+11,P.muted,10,'center',w-56);
 for(const n of p.records)plate(ctx,n.hit,'副本 '+n.i,n.open?'已读':n.selected?'预选':'',n.selected);
}
function envelope(ctx,p,study){
 const w=p.w,wide=(w-61)/2;const top=169,bottom=p.h-112;
 const decision=d=>study.decisions.find(q=>q.id===d?.decision)?.label??'未写结论';
 const m=[{x:16,title:'第一份封套',d:p.initial,tag:p.initial?'原样保留':'尚未签发'},
  {x:w/2+9,title:p.version===2?'第二份封套':'当前草稿',d:p.revision??p.draft,tag:p.revision?'已签发':'草稿'}];
 for(const e of m){
  const mid=e.x+wide/2;sheet(ctx,p,e.x,top,wide,bottom-top);
  line(ctx,'#8d7356',1,[[e.x+12,top+39],[e.x+wide-12,top+39]],e.x<25?[4,3]:[]);
  label(ctx,e.title,mid,top+18,P.shadow,12,'center',wide-13);
  label(ctx,e.tag,mid,top+55,P.shadow,10,'center',wide-14);
  if(e.d)label(ctx,decision(e.d),mid,top+78,P.shadow,10,'center',wide-16);
 }
 for(const n of p.windows)plate(ctx,n.hit,'时间窗 '+n.i,n.written?'已写':n.selected?'预选':'',n.selected);
}
export function drawArchiveRevisionDispatch(ctx,p,study,view={}){
 if(!ctx||!p?.available)return;
 hall(ctx,p);
 if(p.station==='source')intake(ctx,p);
 if(p.station==='media')bench(ctx,p,study,view);
 if(p.station==='review')envelope(ctx,p,study);
 const f=p.targets.find(x=>x.kind===p.focus?.kind&&x.value===p.focus?.value);
 if(f){ctx.strokeStyle=P.teal;ctx.lineWidth=2;ctx.strokeRect(f.x+3,f.y+3,f.w-6,f.h-6);}
}
