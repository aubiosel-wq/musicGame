// Original interpretive proof table. The only English source words are
// drawn from the signed short fragments. No grade or answer enters the scene.
const stations=[{id:'source',label:'原文桌'},{id:'review',label:'核实桌'}];
const P={sky:'#263240',shade:'#18222c',room:'#3b4955',floor:'#2b3845',wall:'#48525c',base:'#30404b',
 rule:'#6c8796',soft:'#bed0d8',ink:'#f5f0e4',gold:'#ecd19e',paper:'#dec9a2',char:'#252332',
 green:'#aed6c7',muted:'#68938c',blue:'#a9d9e0',shadow:'#151f2b',accent:'#fce0a9'};
const OFF={available:false,targets:[]};
const rect=(x,y,w,h)=>({x:x-w/2,y:y-h/2,w,h});
function plaques(items,w,y,max=98){
 const step=(w-16)/items.length,tw=Math.min(max,step-6);
 return items.map((item,i)=>({...item,hit:rect(8+(i+.5)*step,y,tw,44)}));
}
export function projectEnglishSourceCounterclaim(width,height,study,view={}){
 if(!Number.isFinite(width)||!Number.isFinite(height)||width<245||height<384||
  !Number.isFinite(study?.durationMs)||study.durationMs<=0||
  !Array.isArray(study.quotes)||study.quotes.length!==6||!Array.isArray(study.windows)||study.windows.length!==4||
  !Array.isArray(study.clips)||study.clips.length<2||study.clips.length>3)return OFF;
 const w=width,h=height,reading=view.station==='source',review=view.station==='review',over=view.camera==='overhead';
 const allowed=Array.isArray(view.allowedStations)?view.allowedStations:[];
 const routes=plaques(stations,w,68,112).map(s=>({...s,current:s.id===view.station,selected:s.id===view.destination,allowed:allowed.includes(s.id)}));
 const opened=reading?study.documents.find(x=>x.id===view.openedDocument)??null:null;
 const original=opened?.id==='print-6';
 const quotes=original?[...plaques(study.quotes.slice(0,3),w,h-100),...plaques(study.quotes.slice(3),w,h-43)]
  .map((q,i)=>({...q,index:i+1,selected:view.quoteId===q.id,written:Array.isArray(study.quoteFields)&&study.quoteFields.some(f=>view.draft?.[f.id]===q.id)})):[];
 const clip=study.clips.find(c=>c.id===view.sampleId)??null;
 const samples=review?plaques(study.clips,w,h-100).map(s=>({...s,selected:s.id===clip?.id})):[];
 const windows=review?plaques(study.windows,w,h-43,85).map((s,i)=>({...s,index:i+1,selected:s.id===view.windowId,written:s.id===view.draft?.window})):[];
 const given=view.visiblePlan;
 const plan=review&&clip&&given?.caseId===study.id&&given.clip===clip.id&&Array.isArray(given.events)?given:null;
 const targets=[...routes.filter(x=>x.allowed).map(s=>({kind:'station',value:s.id,...s.hit})),
  ...quotes.map(q=>({kind:'quote',value:q.id,...q.hit})),...samples.map(s=>({kind:'sample',value:s.id,...s.hit})),
  ...windows.map(s=>({kind:'window',value:s.id,...s.hit}))];
 return {available:true,targets,w,h,reading,review,over,routes,opened,original,quotes,samples,windows,clip,plan,
  chosenQuote:quotes.find(q=>q.selected)??null,focus:view.focus??null,x0:22,x1:w-24,depth:over?9:16};
}
export function hitEnglishSourceCounterclaim(p,x,y){
 if(!p?.available||!Number.isFinite(x)||!Number.isFinite(y))return null;
 return p.targets.find(t=>x>=t.x&&x<t.x+t.w&&y>=t.y&&y<t.y+t.h)??null;
}
function path(ctx,pts){
 ctx.beginPath();ctx.moveTo(...pts[0]);for(const p of pts.slice(1))ctx.lineTo(...p);
}
function edge(ctx,color,width,pts,dash=[]){
 ctx.setLineDash(dash);path(ctx,pts);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke();if(dash.length)ctx.setLineDash([]);
}
function poly(ctx,color,pts){path(ctx,pts);ctx.closePath();ctx.fillStyle=color;ctx.fill();}
function label(ctx,v,x,y,color=P.ink,size=12,align='center',max){
 ctx.fillStyle=color;ctx.textAlign=align;ctx.textBaseline='middle';ctx.font='600 '+size+'px system-ui,sans-serif';
 if(Number.isFinite(max))ctx.fillText(v,x,y,max);else ctx.fillText(v,x,y);
}
function plate(ctx,r,labelText,tag,selected=false,enabled=true){
 ctx.fillStyle=selected?'#514638':enabled?P.base:P.shade;ctx.fillRect(r.x,r.y,r.w,r.h);
 const x=r.x+r.w/2;ctx.strokeStyle=selected?P.accent:enabled?P.soft:P.rule;ctx.lineWidth=selected?1.8:1;
 ctx.strokeRect(r.x+.5,r.y+.5,r.w-1,r.h-1);
 label(ctx,labelText,x,r.y+(tag?15:22),enabled?P.ink:P.soft,12,'center',r.w-9);
 if(tag)label(ctx,tag,x,r.y+32,selected?P.accent:P.soft,9,'center',r.w-8);
}
function shell(ctx,p){
 const {w,h}=p,g=ctx.createLinearGradient(0,0,0,h);
 g.addColorStop(0,P.sky);g.addColorStop(.65,P.shade);g.addColorStop(1,P.floor);
 ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 poly(ctx,P.wall,[[0,34],[w*.36,8],[w*.64,8],[w,34],[w,102],[0,102]]);
 edge(ctx,P.rule,1,[[9,34],[w*.36,9],[w*.64,9],[w-9,34]]);
 for(let i=1;i<7;i++)edge(ctx,'#77909e75',1,[[w/2+(i*w/7-w/2)*.49,9],[i*w/7,34]]);
 label(ctx,'原文与声音的证据桌',w/2,27,P.gold,12);
 const floorY=h-125;
 poly(ctx,P.floor,[[w*.24,floorY],[w*.76,floorY],[w,h],[0,h]]);
 for(let i=0;i<7;i++)edge(ctx,P.wall,.8,[[w*.24+i*w*.52/6,floorY],[i*w/6,h]]);
 for(const s of p.routes)plate(ctx,s.hit,s.label,s.current?'到站':s.selected?'预选':'',s.selected||s.current,s.allowed||s.current);
}
function book(ctx,p){
 const {w,h,depth}=p,x=18,right=w-19,top=111,bottom=h-135;
 poly(ctx,P.shadow,[[x,top],[right,top],[right+depth,bottom+8],[x+depth,bottom+8]]);
 poly(ctx,'#927c62',[[x,bottom],[right,bottom],[right+depth,bottom+8],[x+depth,bottom+8]]);
 ctx.fillStyle=p.original?P.paper:'#424d55';ctx.fillRect(x,top,right-x,bottom-top);
 for(const xA of [x+10,right-10])edge(ctx,p.original?'#af9b7b':P.rule,.8,[[xA,top+12],[xA,bottom-9]]);
 if(!p.opened){label(ctx,'先明确打开一份证本',w/2,(top+bottom)/2,P.ink);return;}
 if(!p.original){label(ctx,p.opened.label,w/2,top+26,P.ink,13,'center',w-65);label(ctx,'此处没有展示原文短引',w/2,top+61,P.soft);return;}
 const q=p.chosenQuote;
 label(ctx,'已打开的原文',w/2,top+21,P.char,13,'center',w-58);
 if(q){
  const tokens=q.text.trim().split(/\s+/),usable=w-68,columns=Math.min(3,tokens.length),dx=usable/columns;
  edge(ctx,'#7d6b54',1,[[x+17,top+34],[right-17,top+34]]);
  for(const [i,word] of tokens.entries()){
   const xT=34+((i%columns)+.5)*dx,yT=top+62+Math.floor(i/columns)*35;
   label(ctx,String(i+1),xT,yT-10,'#58483c',8);
   label(ctx,word,xT,yT+5,P.char,11,'center',dx-6);
   edge(ctx,'#a58f72',.7,[[xT-dx*.43,yT+15],[xT+dx*.43,yT+15]]);
  }
  label(ctx,'引文 '+q.index+' · 还须明确写入',w/2,bottom-15,P.char,10,'center',w-57);
 }else label(ctx,'在下面预选一条完整短引',w/2,top+58,P.char,11,'center',w-58);
 for(const q of p.quotes)plate(ctx,q.hit,'引文 '+q.index,q.written?'已写到草稿':q.selected?'预选':'',q.selected);
}
function timeline(ctx,p,study,view){
 const {w,h,x0,x1}=p,top=118,bottom=h-136,dw=x1-x0;
 const unit=ms=>x0+Math.min(1,Math.max(0,ms/study.durationMs))*dw;
 poly(ctx,P.floor,[[x0,top],[x1,top],[x1+p.depth,bottom+8],[x0+p.depth,bottom+8]]);
 ctx.fillStyle=P.shade;ctx.fillRect(x0,top,dw,bottom-top);
 edge(ctx,P.rule,1,[[x0,top],[x1,top],[x1,bottom],[x0,bottom],[x0,top]]);
 const selected=p.windows.find(s=>s.selected);
 label(ctx,p.clip?p.clip.label:'先预选样本',w/2,top+17,P.gold,12,'center',w-47);
 for(const win of p.windows){
  const a=unit(win.startMs),b=unit(win.endMs);
  if(win===selected){ctx.fillStyle='#b7aad127';ctx.fillRect(a,top+27,b-a,bottom-top-35);}
  edge(ctx,win===selected?P.blue:P.rule,win===selected?1.15:.7,[[a,top+31],[a,bottom-16]],win===selected?[]:[2,4]);
  edge(ctx,win===selected?P.blue:P.rule,win===selected?1.15:.7,[[b,top+31],[b,bottom-16]],win===selected?[]:[2,4]);
 }
 if(p.plan){
  const events=p.plan.events.filter(e=>Number.isFinite(e.atMs)&&Number.isFinite(e.endMs)&&Number.isFinite(e.midi)&&e.endMs>e.atMs);
  const pitches=study.score.map(n=>n.midi).concat(events.map(e=>e.midi));
  const lo=Math.min(...pitches),hi=Math.max(...pitches),track=bottom-top-66;
  for(const ev of events){
   const a=unit(ev.atMs),b=unit(ev.endMs),y=top+42+(hi-ev.midi)*track/Math.max(1,hi-lo);
   const floor=y+10,atk=unit(ev.atMs+ev.attackMs),rel=unit(ev.endMs-ev.releaseMs),d=ev.gainDrop;
   const curve=[[a,floor],[atk,y]];
   let sustained=y;
   if(d&&Number.isFinite(d.fromMs)&&Number.isFinite(d.toMs)&&ev.gain>0){
    sustained=floor-10*Math.min(1,Math.max(0,d.gain/ev.gain));
    curve.push([unit(d.fromMs),y],[unit(d.toMs),sustained]);
   }
   curve.push([rel,sustained],[b,floor]);
   poly(ctx,P.muted,[[a,floor],[b,floor],[b+4,floor+4],[a+4,floor+4]]);
   poly(ctx,P.green,curve);
   edge(ctx,P.ink,1.15,[[a,y-2],[a,floor]]);
  }
  if(Number.isFinite(view.clockMs)&&view.clockMs>=0&&view.clockMs<=study.durationMs){
   const x=unit(view.clockMs);
   edge(ctx,'#ffeedb',1.1,[[x,top+28],[x,bottom-15]]);
  }
 }else label(ctx,'尚未明确呈现这个样本',w/2,top+62,P.soft,11,'center',w-63);
 label(ctx,'0',x0+2,bottom-7,P.soft,9,'left');
 label(ctx,study.durationMs+' ms',x1-3,bottom-7,P.soft,9,'right');
 for(const s of p.samples)plate(ctx,s.hit,s.label,s.selected?'预选':'',s.selected);
 for(const n of p.windows)plate(ctx,n.hit,n.id.toUpperCase(),n.written?'已写':n.selected?'预选':'',n.selected);
}
export function drawEnglishSourceCounterclaim(ctx,projection,study,view={}){
 if(!ctx||!projection?.available)return;
 const p=projection;shell(ctx,p);
 if(p.reading)book(ctx,p);
 if(p.review)timeline(ctx,p,study,view);
 const focus=p.targets.find(x=>x.kind===p.focus?.kind&&x.value===p.focus?.value);
 if(focus){ctx.strokeStyle=P.blue;ctx.lineWidth=2;ctx.strokeRect(focus.x+3,focus.y+3,focus.w-6,focus.h-6);}
}
